/**
 * Where Curtain runs. This file imports nothing, so the build config can
 * read it for host access and content-script matches.
 */

/** Each site's host name, by site ID. */
export const SITE_HOSTS = {
  chatgpt: "chatgpt.com",
  claude: "claude.ai",
  gemini: "gemini.google.com",
} as const;

/** Where the extension runs. Used for host access and content scripts. */
export const MATCH_PATTERNS = [
  "https://chatgpt.com/*",
  "https://claude.ai/*",
  "https://gemini.google.com/*",
] as const;
