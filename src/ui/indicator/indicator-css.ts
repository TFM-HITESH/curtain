import type { ResolvedTheme } from "@/engine";

/** The attribute on the pill's wrapper. */
export const INDICATOR_ATTRIBUTE = "data-curtain-indicator";

const I = `[${INDICATOR_ATTRIBUTE}]`;
const D = "[data-curtain-indicator-details]";

/**
 * The pill's styles: a small ghost button in the site's colours and font.
 * Only attribute selectors are used, so nothing collides with the site's own
 * classes. The colours are the site's tokens, so the pill keeps up when the
 * site switches between light and dark.
 */
export function indicatorCss(theme: ResolvedTheme): string {
  return `
${I}, ${D} {
  --curtain-surface: ${theme.surface};
  --curtain-text: ${theme.text};
  --curtain-muted: ${theme.muted};
  --curtain-border: ${theme.border};
  font-family: ${theme.font};
}
${I} {
  display: inline-flex;
  align-items: center;
  flex: none;
}
${I}[data-curtain-indicator-fallback] {
  position: fixed;
  top: 12px;
  inset-inline-end: 12px;
  z-index: 2147483000;
}
${I} [data-curtain-indicator-pill] {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  margin: 0;
  padding: 0 10px 0 12px;
  border: 1px solid var(--curtain-border);
  border-radius: 9999px;
  background: transparent;
  color: var(--curtain-text);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
}
${I}[data-curtain-indicator-fallback] [data-curtain-indicator-pill] {
  background: var(--curtain-surface);
}
${I} [data-curtain-indicator-dot] {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #22c55e;
  box-shadow: 0 0 0 3px rgb(34 197 94 / 0.18);
}
${I} [data-curtain-indicator-label] {
  /* Trims the font's spare space above and below, so the letters sit in the
     exact middle like the dot and arrow. */
  text-box: trim-both cap alphabetic;
}
${I} [data-curtain-indicator-pill] svg {
  flex: none;
  color: var(--curtain-muted);
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
${I} [data-curtain-indicator-pill]:hover,
${I} [data-curtain-indicator-pill][aria-expanded="true"] {
  background: color-mix(in srgb, var(--curtain-text) 6%, var(--curtain-surface));
}
${I} [data-curtain-indicator-pill]:focus-visible,
${D} button:focus-visible {
  outline: 2px solid var(--curtain-text);
  outline-offset: 2px;
}
${D} {
  position: fixed;
  z-index: 2147483001;
  box-sizing: border-box;
  width: max-content;
  max-width: min(280px, calc(100vw - 16px));
  padding: 14px;
  border: 1px solid var(--curtain-border);
  border-radius: 16px;
  background: var(--curtain-surface);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.12);
  color: var(--curtain-text);
  animation: curtain-indicator-in 120ms ease-out;
}
${D} p {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--curtain-muted);
}
${D} button {
  /* On the right, like the actions in the site's own dialogs. */
  display: block;
  margin-left: auto;
  min-height: 32px;
  padding: 0 14px;
  border: 1px solid var(--curtain-border);
  border-radius: 9999px;
  background: transparent;
  color: var(--curtain-text);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
${D} button:hover {
  background: color-mix(in srgb, var(--curtain-text) 6%, transparent);
}
@keyframes curtain-indicator-in {
  from { opacity: 0; transform: translateY(-4px); }
}
@media (prefers-reduced-motion: no-preference) {
  ${I}[data-curtain-indicator-enter] {
    animation: curtain-indicator-in 200ms ease-out;
  }
}
@media (prefers-reduced-motion: reduce) {
  ${D} { animation: none; }
}
`;
}
