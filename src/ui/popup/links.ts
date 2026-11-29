import type { SiteId } from "@/core";
import { SITE_NAMES } from "../strings";

/**
 * Where the popup's links go. Everything lives on GitHub or the store; the
 * extension itself never loads any of it.
 */

const REPO = "https://github.com/TFM-HITESH/curtain";

export const LINKS = {
  help: `${REPO}#readme`,
  whatsNew: `${REPO}/releases`,
  source: REPO,
  privacy: `${REPO}/blob/main/PRIVACY.md`,
  suggest: `${REPO}/issues/new?template=feature-request.yml`,
} as const;

/** The store's review page. A published extension's ID is its store ID. */
export function rateUrl(extensionId: string): string {
  return `https://chromewebstore.google.com/detail/${encodeURIComponent(extensionId)}/reviews`;
}

/** A new site-change report with the site filled in. Nothing else is sent. */
export function reportUrl(site: SiteId): string {
  const params = new URLSearchParams({
    template: "site-change.yml",
    site: SITE_NAMES[site],
  });
  return `${REPO}/issues/new?${params.toString()}`;
}
