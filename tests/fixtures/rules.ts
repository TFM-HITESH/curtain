/**
 * What a fixture may contain. The scrubber enforces these rules when a page
 * is captured, and the checker enforces them again on every committed
 * fixture, so personal data can't slip in either way.
 */

/** Every piece of user text becomes one of these. */
export const PLACEHOLDER = /^Text \d+$/;

/** Elements that are never kept. They hold code, styles or media, not structure. */
export const REMOVED_ELEMENTS = [
  "script",
  "style",
  "noscript",
  "template",
  "iframe",
  "link",
  "meta",
  "object",
  "embed",
  "canvas",
  "video",
  "audio",
  "source",
  "img",
  "picture",
];

/** Attributes kept besides `data-*` and `aria-*`. Anything else is dropped. */
export const KEPT_ATTRIBUTES = [
  "role",
  "id",
  "type",
  "tabindex",
  "href",
  "xlink:href",
  "hidden",
  "disabled",
  "open",
  "checked",
  "selected",
  "for",
  "viewbox",
  "width",
  "height",
  "xmlns",
];

/**
 * Kept attributes whose values are text people read. Other text attributes,
 * like `title` and `alt`, aren't kept at all.
 */
export const TEXT_ATTRIBUTES = [
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-roledescription",
  "aria-valuetext",
];

/** ARIA attributes that hold a list of element IDs. */
export const ID_LIST_ATTRIBUTES = [
  "aria-controls",
  "aria-labelledby",
  "aria-describedby",
  "aria-owns",
  "aria-activedescendant",
  "aria-details",
  "aria-flowto",
  "aria-errormessage",
];

/** Names (of JSON keys or data attributes) that hold text, such as `title` or `display_name`. */
export const TEXT_NAME =
  /(^|[_-])(label|title|name|text|content|description|summary|snippet|preview|email|message|query|prompt|instructions)$/;

/** JSON keys whose values may be kept: IDs, kinds and times. */
export const ID_NAME =
  /(^|[_-])(id|ids|uuid|key|type|kind|status|state|role|model|at|time|date)$/;

/** A value that could be an ID, a kind or a time: one short word without spaces. */
export const TOKEN = /^[^\s@]{1,128}$/;

export const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;

/** `createdAt` and `created-at` both become `created_at`. */
export function normalizeName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/^data-/, "")
    .toLowerCase();
}
