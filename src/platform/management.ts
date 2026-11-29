import { browser } from "wxt/browser";

/**
 * Uninstalls Curtain, after the browser's own confirmation. Needs no
 * permission. Settles when the person cancels.
 */
export async function uninstallSelf(): Promise<void> {
  await browser.management.uninstallSelf({ showConfirmDialog: true });
}
