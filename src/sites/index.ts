import type { SiteDefinition } from "@/engine";

type SiteId = SiteDefinition["id"];

/** Where the extension runs. Used for host access and content scripts. */
export const MATCH_PATTERNS = [
  "https://chatgpt.com/*",
  "https://claude.ai/*",
  "https://gemini.google.com/*",
] as const;

/** Each site's host name. */
export const SITE_HOSTS = {
  chatgpt: "chatgpt.com",
  claude: "claude.ai",
  gemini: "gemini.google.com",
} as const satisfies Record<SiteId, string>;

/**
 * Every supported site. Adding a site means adding its folder and one entry
 * here; the engine needs no changes.
 */
export const sites: readonly SiteDefinition[] = [];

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
  const entry = Object.entries(SITE_HOSTS).find(
    ([, host]) => host === hostname,
  );
  return entry?.[0] as SiteId | undefined;
}
