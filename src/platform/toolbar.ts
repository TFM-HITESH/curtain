import type { ColorScheme } from "@/core";
import { browser } from "wxt/browser";

/**
 * The toolbar icon: an outline while Guest mode is off and filled while it's
 * on, in the browser's own icon grey for light or dark toolbars.
 */

export interface ToolbarIcon {
  readonly on: boolean;
  readonly colorScheme: ColorScheme;
  readonly title: string;
}

/** The icon files in `public/icons` for a state. */
export function toolbarIconPaths({
  on,
  colorScheme,
}: Pick<ToolbarIcon, "on" | "colorScheme">): Record<16 | 32, string> {
  const name = `/icons/toolbar-${on ? "on" : "off"}-${colorScheme}`;
  return { 16: `${name}-16.png`, 32: `${name}-32.png` };
}

export async function setToolbarIcon(icon: ToolbarIcon): Promise<void> {
  await Promise.all([
    browser.action.setIcon({ path: toolbarIconPaths(icon) }),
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
