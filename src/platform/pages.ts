import { browser } from "wxt/browser";

/**
 * Curtain's own pages, by URL. Sites get the PIN page's address only from
 * here: it changes with each browser session, so they can't guess it.
 */
export function pinPageUrl(): string {
  return browser.runtime.getURL("/pin.html");
}

/** Curtain's ID and version, as the browser knows them. */
export function extensionInfo(): {
  readonly id: string;
  readonly version: string;
} {
  return {
    id: browser.runtime.id,
    version: browser.runtime.getManifest().version,
  };
}

/** The welcome page's address, for links that reopen it. */
export function welcomePageUrl(): string {
  return browser.runtime.getURL("/welcome.html");
}

/** Opens the welcome page in a new tab. Needs no permission. */
export async function openWelcomePage(): Promise<void> {
  await browser.tabs.create({ url: welcomePageUrl() });
}

/** Closes the tab this page is in. Needs no permission. */
export async function closeThisTab(): Promise<void> {
  const tab = await browser.tabs.getCurrent();
  if (tab?.id !== undefined) await browser.tabs.remove(tab.id);
}

/**
 * The keys set for a keyboard command, like "Alt+Shift+G", or `null` if the
 * command doesn't exist or has no keys.
 */
export async function commandShortcut(name: string): Promise<string | null> {
  // Firefox has no commands API until the manifest declares a command.
  const api = browser.commands as typeof browser.commands | undefined;
  if (!api) return null;
  const commands = await api.getAll();
  const shortcut = commands.find((command) => command.name === name)?.shortcut;
  // An unset shortcut is an empty string.
  return shortcut === undefined || shortcut === "" ? null : shortcut;
}

/**
 * Calls `listener` with the command's name when a keyboard command is
 * pressed. Register it as soon as the worker starts, or the press is missed.
 */
export function onCommand(listener: (name: string) => void): () => void {
  // Firefox has no commands API until the manifest declares a command.
  const api = browser.commands as typeof browser.commands | undefined;
  if (!api) return () => undefined;
  const handler = (name: string) => {
    listener(name);
  };
  api.onCommand.addListener(handler);
  return () => {
    api.onCommand.removeListener(handler);
  };
}

export type InstallReason = "install" | "update" | "other";

/**
 * Calls `listener` when Curtain is installed or updated. Register it as
 * soon as the worker starts, or the event is missed.
 */
export function onInstalled(
  listener: (reason: InstallReason, previousVersion?: string) => void,
): () => void {
  const handler = (details: {
    reason: string;
    previousVersion?: string | undefined;
  }) => {
    const reason =
      details.reason === "install" || details.reason === "update"
        ? details.reason
        : "other";
    listener(reason, details.previousVersion);
  };
  browser.runtime.onInstalled.addListener(handler);
  return () => {
    browser.runtime.onInstalled.removeListener(handler);
  };
}
