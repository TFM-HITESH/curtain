import {
  ID_LIST_ATTRIBUTES,
  ID_NAME,
  KEPT_ATTRIBUTES,
  REMOVED_ELEMENTS,
  TEXT_ATTRIBUTES,
  TEXT_NAME,
  TOKEN,
  normalizeName,
} from "./rules.ts";

/**
 * Replacing user text with placeholders. The same text always gets the same
 * placeholder within one capture, so a project's name in the sidebar and in
 * its list response still match.
 */

export type Placeholders = Map<string, string>;

export function placeholderFor(text: string, known: Placeholders): string {
  const key = text.trim();
  let placeholder = known.get(key);
  if (placeholder === undefined) {
    placeholder = `Text ${String(known.size + 1)}`;
    known.set(key, placeholder);
  }
  return placeholder;
}

/** The rules as plain data, so they can be passed into the page. */
export const PAGE_RULES = {
  removed: REMOVED_ELEMENTS,
  kept: KEPT_ATTRIBUTES,
  text: TEXT_ATTRIBUTES,
  idLists: ID_LIST_ATTRIBUTES,
  textName: TEXT_NAME.source,
  token: TOKEN.source,
};

export interface PageScrub {
  /** The part of the page to keep. */
  readonly selector: string;
  /** More attributes that hold text on this site. */
  readonly textAttributes: readonly string[];
  readonly rules: typeof PAGE_RULES;
  readonly known: readonly (readonly [string, string])[];
}

export interface PageScrubResult {
  /** The scrubbed HTML, or `null` if nothing matched the selector. */
  readonly html: string | null;
  readonly known: [string, string][];
}

/**
 * Scrubs a copy of part of the current page and returns its HTML. It runs
 * inside the page during a capture, so it must not use anything from outside
 * itself: everything it needs comes in as arguments.
 */
export function scrubPage({
  selector,
  textAttributes,
  rules,
  known: knownEntries,
}: PageScrub): PageScrubResult {
  const known = new Map<string, string>(knownEntries);
  const textName = new RegExp(rules.textName);
  const token = new RegExp(rules.token);
  const placeholder = (text: string) => {
    const key = text.trim();
    let value = known.get(key);
    if (value === undefined) {
      value = `Text ${String(known.size + 1)}`;
      known.set(key, value);
    }
    return value;
  };
  const normalize = (name: string) =>
    name
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .replace(/^data-/, "")
      .toLowerCase();

  const source = document.querySelector(selector);
  if (!source) return { html: null, known: [...known] };
  const root = source.cloneNode(true) as Element;

  for (const element of root.querySelectorAll(rules.removed.join(","))) {
    element.remove();
  }

  // Text first, so attributes repeating it are recognised.
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT,
  );
  const comments: Node[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.COMMENT_NODE) comments.push(node);
    else if (node.nodeValue?.trim())
      node.nodeValue = placeholder(node.nodeValue);
    else
      node.nodeValue = node.nodeValue?.includes("\n") ? "\n" : node.nodeValue;
  }
  for (const comment of comments) comment.parentNode?.removeChild(comment);
  const texts = [...known.keys()].filter((text) => text.length >= 4);

  const scrubHref = (value: string): string | null => {
    let url: URL;
    try {
      url = new URL(value, location.href);
    } catch {
      return null;
    }
    if (url.origin !== location.origin) return null;
    const hash = url.hash.slice(1);
    return url.pathname + (hash && token.test(hash) ? `#${hash}` : "");
  };

  const scrubValue = (name: string, value: string): string | null => {
    if (value === "") return value;
    if (name === "href" || name === "xlink:href") return scrubHref(value);
    const isData = name.startsWith("data-");
    const isAria = name.startsWith("aria-");
    if (
      rules.text.includes(name) ||
      textAttributes.includes(name) ||
      ((isData || isAria) && textName.test(normalize(name)))
    ) {
      return placeholder(value);
    }
    if (rules.idLists.includes(name)) {
      return value.split(/\s+/).every((id) => token.test(id))
        ? value
        : placeholder(value);
    }
    const looksLikeText =
      /\s/.test(value) ||
      known.has(value.trim()) ||
      texts.some((text) => value.includes(text));
    return looksLikeText ? placeholder(value) : value;
  };

  for (const element of [root, ...root.querySelectorAll("*")]) {
    for (const { name, value } of [...element.attributes]) {
      const lower = name.toLowerCase();
      const allowed =
        rules.kept.includes(lower) ||
        lower.startsWith("data-") ||
        lower.startsWith("aria-");
      const scrubbed = allowed ? scrubValue(lower, value) : null;
      if (scrubbed === null) element.removeAttribute(name);
      else if (scrubbed !== value) element.setAttribute(name, scrubbed);
    }
  }

  return { html: root.outerHTML, known: [...known] };
}

/** Scrubs a parsed JSON response: only IDs, kinds and times keep their values. */
export function scrubJson(
  value: unknown,
  known: Placeholders,
  key = "",
): unknown {
  if (typeof value === "string") {
    if (value === "") return value;
    const name = normalizeName(key);
    if (!TEXT_NAME.test(name) && ID_NAME.test(name) && TOKEN.test(value)) {
      return value;
    }
    return placeholderFor(value, known);
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => scrubJson(item, known, key));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [
        TOKEN.test(name) ? name : placeholderFor(name, known),
        scrubJson(item, known, name),
      ]),
    );
  }
  return value;
}
