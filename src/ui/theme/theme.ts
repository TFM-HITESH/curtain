/**
 * Choosing light or dark for Curtain's own pages. "system" follows the
 * browser; the other two override it. The colours live in `theme.css`.
 */

export type ThemeChoice = "system" | "light" | "dark";

export const THEME_ATTRIBUTE = "data-theme";

export function applyTheme(choice: ThemeChoice, doc: Document = document) {
  const root = doc.documentElement;
  if (choice === "system") root.removeAttribute(THEME_ATTRIBUTE);
  else root.setAttribute(THEME_ATTRIBUTE, choice);
}
