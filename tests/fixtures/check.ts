import {
  EMAIL,
  ID_LIST_ATTRIBUTES,
  ID_NAME,
  KEPT_ATTRIBUTES,
  PLACEHOLDER,
  REMOVED_ELEMENTS,
  TEXT_ATTRIBUTES,
  TEXT_NAME,
  TOKEN,
  normalizeName,
} from "./rules.ts";

/**
 * Checks a fixture for anything that doesn't look scrubbed. Every committed
 * fixture is checked in CI, so a fixture edited by hand, or captured with a
 * scrubber that missed something, fails before it can be merged.
 */

// Node and NodeFilter constants, so this also runs outside a browser.
const SHOW_TEXT_AND_COMMENTS = 0x4 | 0x80;
const COMMENT_NODE = 8;

const isPlaceholder = (value: string) =>
  value === "" || PLACEHOLDER.test(value);

function attributeProblem(name: string, value: string): string | null {
  if (EMAIL.test(value)) return "looks like an email address";
  if (name === "href" || name === "xlink:href") {
    return /^[/#][^\s?]*$/.test(value) || value === ""
      ? null
      : "isn't a plain path on the site";
  }
  const isData = name.startsWith("data-");
  const isAria = name.startsWith("aria-");
  if (!KEPT_ATTRIBUTES.includes(name) && !isData && !isAria) {
    return "isn't an attribute fixtures keep";
  }
  const holdsText =
    TEXT_ATTRIBUTES.includes(name) ||
    ((isData || isAria) && TEXT_NAME.test(normalizeName(name)));
  if (holdsText) return isPlaceholder(value) ? null : "holds text";
  if (ID_LIST_ATTRIBUTES.includes(name)) {
    return value.split(/\s+/).every((id) => id === "" || TOKEN.test(id))
      ? null
      : "holds text";
  }
  if (/\s/.test(value) && !isPlaceholder(value)) return "holds text";
  return null;
}

/** Problems in a scrubbed HTML fixture, parsed into `root`. */
export function htmlProblems(root: Element): string[] {
  const problems: string[] = [];
  const doc = root.ownerDocument;
  const removed = new Set(REMOVED_ELEMENTS);
  for (const element of [root, ...root.querySelectorAll("*")]) {
    const tag = element.localName;
    if (removed.has(tag)) problems.push(`<${tag}> shouldn't be in a fixture`);
    for (const { name, value } of element.attributes) {
      const problem = attributeProblem(name.toLowerCase(), value);
      if (problem) problems.push(`<${tag} ${name}="${value}"> ${problem}`);
    }
  }
  const walker = doc.createTreeWalker(root, SHOW_TEXT_AND_COMMENTS);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue?.trim() ?? "";
    if (node.nodeType === COMMENT_NODE) {
      problems.push("comments shouldn't be in a fixture");
    } else if (!isPlaceholder(text)) {
      problems.push(`text "${text}" isn't a placeholder`);
    }
  }
  return problems;
}

/** Problems in a scrubbed JSON fixture. */
export function jsonProblems(value: unknown, key = "", path = "$"): string[] {
  if (typeof value === "string") {
    if (isPlaceholder(value)) return [];
    const name = normalizeName(key);
    const keepable =
      !TEXT_NAME.test(name) && ID_NAME.test(name) && TOKEN.test(value);
    return keepable ? [] : [`${path} holds text "${value}"`];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item: unknown, index) =>
      jsonProblems(item, key, `${path}[${String(index)}]`),
    );
  }
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).flatMap(([name, item]) => [
      ...(TOKEN.test(name) || isPlaceholder(name)
        ? []
        : [`${path} has the key "${name}", which looks like text`]),
      ...jsonProblems(item, name, `${path}.${name}`),
    ]);
  }
  return [];
}
