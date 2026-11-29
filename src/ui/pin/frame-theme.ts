import type { ResolvedTheme } from "@/engine";

/**
 * Passing the site's look into the PIN frame.
 *
 * The frame is an extension page, so the site's CSS variables don't reach
 * it. The host side turns the site's tokens into plain colours and hands
 * them over in the frame's URL. The frame side accepts only values that look
 * like colours and font names, so a site can change how the dialog looks but
 * can't make it load anything.
 */

export interface FrameTheme {
  readonly bg: string;
  readonly text: string;
  readonly muted: string;
  readonly line: string;
  readonly font: string;
  readonly scheme: "light" | "dark";
}

const COLOR_KEYS = ["bg", "text", "muted", "line"] as const;

/** The computed form of a colour, which may use the site's variables. */
function concrete(doc: Document, color: string): string {
  const probe = doc.createElement("span");
  probe.style.setProperty("color", color);
  doc.documentElement.append(probe);
  const value = doc.defaultView?.getComputedStyle(probe).color ?? "";
  probe.remove();
  return value;
}

/** Whether an `rgb()` colour is dark. Anything unreadable counts as light. */
function isDark(color: string): boolean {
  const match = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(color);
  if (!match) return false;
  const [r, g, b] = match.slice(1).map(Number) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}

/** The site's look as plain values, read from the live page. */
export function frameTheme(doc: Document, theme: ResolvedTheme): FrameTheme {
  const bg = concrete(doc, theme.surface);
  return {
    bg,
    text: concrete(doc, theme.text),
    muted: concrete(doc, theme.muted),
    line: concrete(doc, theme.border),
    font: theme.font,
    scheme: isDark(bg) ? "dark" : "light",
  };
}

/** Adds the theme to the frame's URL. */
export function themeParams(theme: FrameTheme, params: URLSearchParams): void {
  for (const key of [...COLOR_KEYS, "font", "scheme"] as const) {
    if (theme[key] !== "") params.set(key, theme[key]);
  }
}

const COLOR =
  /^(?:#[\da-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([\d\s.,%/a-z-]*\))$/i;
const FONT = /^[\p{L}\p{N}\s,"'_-]{1,300}$/u;

/** Applies a theme read from the frame's URL. Unsafe values are skipped. */
export function applyFrameTheme(
  params: URLSearchParams,
  root: HTMLElement,
): void {
  const scheme = params.get("scheme") === "dark" ? "dark" : "light";
  root.setAttribute("data-theme", scheme);

  const set = (name: string, value: string | null, pattern: RegExp) => {
    if (value !== null && pattern.test(value))
      root.style.setProperty(name, value);
  };
  set("--color-bg", params.get("bg"), COLOR);
  set("--color-text", params.get("text"), COLOR);
  set("--color-text-muted", params.get("muted"), COLOR);
  set("--color-line", params.get("line"), COLOR);
  set("--font-ui", params.get("font"), FONT);
}
