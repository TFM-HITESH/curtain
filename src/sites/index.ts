import type { SiteDefinition } from "@/engine";
import { chatgpt } from "./chatgpt";
import { MATCH_PATTERNS, SITE_HOSTS } from "./hosts";

type SiteId = SiteDefinition["id"];

// Checks the host list covers exactly the known sites.
const hostsBySite: Record<SiteId, string> = SITE_HOSTS;

export { MATCH_PATTERNS, SITE_HOSTS };

/**
 * Every supported site. Adding a site means adding its folder and one entry
 * here; the engine needs no changes.
 */
export const sites: readonly SiteDefinition[] = [chatgpt];

/** The site running on a host name, if it's supported. */
export function siteForHost(
  hostname: string,
  registry: readonly SiteDefinition[] = sites,
): SiteDefinition | undefined {
  return registry.find((site) => site.hosts.includes(hostname));
}

/**
 * Which site a host name belongs to. Works before a site's definition
 * exists, so the popup can always name the site.
 */
export function siteIdForHost(
  hostname: string,
  registry: readonly SiteDefinition[] = sites,
): SiteId | undefined {
  const known = siteForHost(hostname, registry)?.id;
  if (known) return known;
  const entry = Object.entries(hostsBySite).find(
    ([, host]) => host === hostname,
  );
  return entry?.[0] as SiteId | undefined;
}
