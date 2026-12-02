import { plausibleIdTime, type IsVisible } from "@/core";
import type { SiteDefinition } from "../site/definition";

/**
 * Whether the page in a tab shows past content: a chat from outside the
 * session, a page that's never shown in Guest mode, or a settings section a
 * guest may not open. Such a page gets a neutral tab title and the cover.
 *
 * `isVisible` is `null` while Guest mode's state isn't known yet. A chat page
 * counts as past content until it is, so nothing shows early. `timeOf` gives
 * creation times read from the site's own data.
 */
/**
 * Whether the path is a settings section a guest may not open, such as
 * account or data controls.
 */
export function isDisallowedSettings(
  site: SiteDefinition,
  path: string,
): boolean {
  const settings = site.routes.settings;
  const section = settings?.pattern.exec(path)?.[1];
  return section !== undefined && !settings?.allowed.includes(section);
}

export function showsPastContent(
  site: SiteDefinition,
  path: string,
  isVisible: IsVisible | null,
  now: number,
  timeOf: (id: string) => number | null = () => null,
): boolean {
  if (site.routes.blocked?.some((pattern) => pattern.test(path))) return true;
  if (isDisallowedSettings(site, path)) return true;

  const chatId = site.routes.chat.exec(path)?.[1];
  if (!chatId) return false;
  if (isVisible === null) return true;

  const fromId = site.idTime ? plausibleIdTime(site.idTime, chatId, now) : null;
  const createdAt = fromId ?? timeOf(chatId);
  return !isVisible({ kind: "chat", id: chatId, createdAt });
}
