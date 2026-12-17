import { browser } from "wxt/browser";

/**
 * The toolbar icon: Curtain's logo, with a green dot while Guest mode is on.
 */

export interface ToolbarIcon {
  readonly on: boolean;
  readonly title: string;
}

/** The icon files in `public/icons` for a state. */
export function toolbarIconPaths(on: boolean): Record<16 | 32, string> {
  const name = on ? "/icons/toolbar-on" : "/icons/app";
  return { 16: `${name}-16.png`, 32: `${name}-32.png` };
}

export async function setToolbarIcon(icon: ToolbarIcon): Promise<void> {
  await Promise.all([
    browser.action.setIcon({ path: toolbarIconPaths(icon.on) }),
    browser.action.setTitle({ title: icon.title }),
  ]);
}

/**
 * Opens the popup, as if the toolbar button were clicked. Browsers that
 * can't, or won't without a click, reject.
 */
export async function openToolbarPopup(): Promise<void> {
  await browser.action.openPopup();
}
