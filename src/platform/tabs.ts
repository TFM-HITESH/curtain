import { browser } from "wxt/browser";

/**
 * The tab the popup was opened over. Its address is only visible on the chat
 * sites, through host access, so no `tabs` permission is needed.
 */
export async function activeTabUrl(): Promise<URL | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return null;
  try {
    return new URL(tab.url);
  } catch {
    return null;
  }
}

export type UpdateCheck = "update_available" | "no_update" | "throttled";

/**
 * Whether the browser can be asked for an update. Firefox can't: it updates
 * add-ons on its own.
 */
export function canCheckForUpdate(): boolean {
  return typeof browser.runtime.requestUpdateCheck === "function";
}

/** Asks the store whether a newer Curtain is out. */
export async function checkForUpdate(): Promise<UpdateCheck> {
  const { status } = await browser.runtime.requestUpdateCheck();
  return status;
}
