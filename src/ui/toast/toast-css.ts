import type { ResolvedTheme } from "@/engine";

/** The attribute on the toast. */
export const TOAST_ATTRIBUTE = "data-curtain-toast";

const T = `[${TOAST_ATTRIBUTE}]`;

/**
 * The toast's styles: a small card at the top of the page in the site's own
 * colours and font, like the site's own notices. Only attribute selectors are
 * used, so nothing collides with the site's classes.
 */
export function toastCss(theme: ResolvedTheme): string {
  return `
${T} {
  --curtain-surface: ${theme.surface};
  --curtain-text: ${theme.text};
  --curtain-muted: ${theme.muted};
  --curtain-border: ${theme.border};
  position: fixed;
  top: 56px;
  left: 50%;
  z-index: 2147483000;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 12px;
  width: max-content;
  max-width: calc(100vw - 32px);
  min-height: 44px;
  padding: 6px 6px 6px 16px;
  border: 1px solid var(--curtain-border);
  border-radius: 16px;
  background: var(--curtain-surface);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.12);
  color: var(--curtain-text);
  font-family: ${theme.font};
  font-size: 14px;
  line-height: 1.4;
  transform: translateX(-50%);
  animation: curtain-toast-in 200ms ease-out;
}
${T} p {
  margin: 0;
}
${T} [data-curtain-toast-detail] {
  color: var(--curtain-muted);
}
${T} button {
  flex: none;
  min-height: 32px;
  margin: 0;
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
${T} button:hover {
  background: color-mix(in srgb, var(--curtain-text) 6%, transparent);
}
${T} button:focus-visible {
  outline: 2px solid var(--curtain-text);
  outline-offset: 2px;
}
@keyframes curtain-toast-in {
  from { opacity: 0; transform: translate(-50%, -6px); }
}
@media (prefers-reduced-motion: reduce) {
  ${T} { animation: none; }
}
`;
}
