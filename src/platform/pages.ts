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
