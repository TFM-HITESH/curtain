import type { SiteTheme } from "../site/definition";

/**
 * Taking Curtain's look from the site.
 *
 * Where a site has design tokens, the CSS uses them directly, so the browser
 * keeps up with theme changes on its own. Each token gets a fallback read from
 * the live page, so a renamed token degrades to a close match instead of
 * breaking the look.
 */

export interface ResolvedTheme {
  readonly surface: string;
  readonly raised: string;
  readonly dialog: string;
  readonly text: string;
  readonly muted: string;
  readonly border: string;
  readonly font: string;
  readonly headingFont: string;
}

function isTransparent(color: string): boolean {
  return (
    color === "" ||
    color === "transparent" ||
    /^rgba\(.*,\s*0\)$/.test(color.replace(/\s+/g, " "))
  );
}

/** The first solid background from `<body>` up to `<html>`. */
/**
 * The page's main element. Early in a page's load there's no `<body>` yet,
 * so the root stands in until there is.
 */
function pageElement(doc: Document): Element {
  // The DOM types say there's always a body, but there isn't yet.
  const body = doc.body as HTMLElement | null;
  return body ?? doc.documentElement;
}

function pageBackground(doc: Document, view: Window): string {
  for (const element of new Set([pageElement(doc), doc.documentElement])) {
    const color = view.getComputedStyle(element).backgroundColor;
    if (!isTransparent(color)) return color;
  }
  return "Canvas";
}

function fontOf(doc: Document, view: Window, selector?: string): string {
  const element =
    (selector === undefined ? null : doc.querySelector(selector)) ??
    pageElement(doc);
  return view.getComputedStyle(element).fontFamily || "system-ui, sans-serif";
}

function token(name: string | undefined, fallback: string): string {
  return name === undefined ? fallback : `var(${name}, ${fallback})`;
}

export function resolveTheme(
  doc: Document,
  theme: SiteTheme = {},
): ResolvedTheme {
  const view = doc.defaultView ?? window;
  const surface = token(theme.surface, pageBackground(doc, view));
  const raised = token(theme.raised, surface);
  const text = token(
    theme.text,
    view.getComputedStyle(pageElement(doc)).color || "CanvasText",
  );
  const font = fontOf(doc, view, theme.fontFrom);
  return {
    surface,
    raised,
    dialog: token(theme.dialog, raised),
    text,
    muted: token(theme.muted, `color-mix(in srgb, ${text} 68%, ${surface})`),
    border: token(theme.border, `color-mix(in srgb, ${text} 16%, ${surface})`),
    font,
    headingFont:
      theme.headingFontFrom === undefined
        ? font
        : fontOf(doc, view, theme.headingFontFrom),
  };
}
