import { svgImageUrl } from "../mimic/svg-url";
import { createGuard, type Guard } from "../safety/guard";
import type { IdSource, Selector, SiteDefinition } from "../site/definition";
import { readId } from "./read-id";

/**
 * The quiet marker on chats chosen to show in Guest mode.
 *
 * While Guest mode is off, every chat row whose chat is marked gets an
 * attribute, and a small stylesheet draws the marker from it in the site's
 * muted colour. Nothing is added inside the site's own markup, so its
 * rendering is never disturbed. Rows a list reuses for other chats are
 * checked again when their ID changes.
 */

/** The attribute on a marked chat's row. */
export const MARKED_ATTRIBUTE = "data-curtain-marked";

const STYLE_ATTRIBUTE = "data-curtain-marked-style";

export interface MarkedChatsOptions {
  readonly doc?: Document;
  readonly guard?: Guard;
  /** Builds the marker's icon. Without one, the marker is a small dot. */
  readonly icon?: (doc: Document) => SVGSVGElement;
}

export interface MarkedChats {
  /** Marks these chats, and keeps them marked as the page changes. */
  show(chatIds: ReadonlySet<string>): void;
  /** Removes every marker and stops watching. */
  stop(): void;
}

interface ChatRows {
  readonly selector: Selector;
  readonly idFrom: IdSource;
}

/** The name errors in markers are reported under. */
const FEATURE = "marked-chats";

function chatRowsOf(site: SiteDefinition): ChatRows[] {
  return site.surfaces.flatMap((surface): ChatRows[] => {
    if (surface.kind !== "filter") return [];
    const rows: ChatRows[] = [];
    if (surface.itemKind === "chat")
      rows.push({ selector: surface.item, idFrom: surface.idFrom });
    if (surface.chats)
      rows.push({
        selector: surface.chats.item,
        idFrom: surface.chats.idFrom,
      });
    return rows;
  });
}

/** Attributes that hold an ID, so a reused row is checked again. */
function idAttributes(rows: readonly ChatRows[]): string[] {
  const names = rows.map(({ idFrom }) =>
    "attribute" in idFrom ? idFrom.attribute : "href",
  );
  return [...new Set(names)];
}

function markerCss(site: SiteDefinition, iconUrl: string | null): string {
  const target = site.marker?.target;
  if (target === undefined) return "";
  const muted = site.theme?.muted;
  const color = muted ? `var(${muted}, currentColor)` : "currentColor";
  const shape = iconUrl
    ? `-webkit-mask:${iconUrl} center/contain no-repeat;mask:${iconUrl} center/contain no-repeat;`
    : "border-radius:50%;width:6px;height:6px;";
  return `[${MARKED_ATTRIBUTE}] :is(${target})::after{content:"";flex:none;align-self:center;display:inline-block;vertical-align:middle;width:14px;height:14px;margin-inline-start:6px;background:${color};opacity:.75;${shape}}`;
}

export function createMarkedChats(
  site: SiteDefinition,
  { doc = document, guard = createGuard(), icon }: MarkedChatsOptions = {},
): MarkedChats {
  const rows = chatRowsOf(site);
  const selector = rows.map((row) => row.selector).join(", ");
  let marked: ReadonlySet<string> = new Set();
  let observer: MutationObserver | null = null;
  let style: HTMLStyleElement | null = null;

  function idOf(element: Element): string | null {
    for (const row of rows) {
      if (element.matches(row.selector)) return readId(element, row.idFrom);
    }
    return null;
  }

  function update(element: Element) {
    const id = idOf(element);
    if (id !== null && marked.has(id))
      element.setAttribute(MARKED_ATTRIBUTE, "");
    else element.removeAttribute(MARKED_ATTRIBUTE);
  }

  function updateAll() {
    for (const element of doc.querySelectorAll(selector)) update(element);
    // Rows that no longer match any chat list keep no marker.
    for (const element of doc.querySelectorAll(`[${MARKED_ATTRIBUTE}]`)) {
      if (!element.matches(selector)) element.removeAttribute(MARKED_ATTRIBUTE);
    }
  }

  function relevant(records: readonly MutationRecord[]): boolean {
    return records.some((record) => {
      if (record.type === "attributes") return true;
      return [...record.addedNodes].some(
        (node) =>
          node instanceof Element &&
          (node.matches(selector) || node.querySelector(selector) !== null),
      );
    });
  }

  function ensureStyle() {
    if (style || !site.marker) return;
    const iconUrl = icon ? svgImageUrl(icon(doc)) : null;
    style = doc.createElement("style");
    style.setAttribute(STYLE_ATTRIBUTE, "");
    style.textContent = markerCss(site, iconUrl);
    doc.documentElement.append(style);
  }

  function stop() {
    observer?.disconnect();
    observer = null;
    style?.remove();
    style = null;
    marked = new Set();
    for (const element of doc.querySelectorAll(`[${MARKED_ATTRIBUTE}]`)) {
      element.removeAttribute(MARKED_ATTRIBUTE);
    }
  }

  return {
    show(chatIds) {
      guard.run(FEATURE, () => {
        if (rows.length === 0 || chatIds.size === 0) {
          stop();
          return;
        }
        marked = new Set(chatIds);
        ensureStyle();
        updateAll();
        if (observer) return;
        observer = new MutationObserver(
          guard.wrap(FEATURE, (records: MutationRecord[]) => {
            if (relevant(records)) updateAll();
          }),
        );
        observer.observe(doc.documentElement, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: idAttributes(rows),
        });
      });
    },
    stop() {
      guard.run(FEATURE, stop);
    },
  };
}
