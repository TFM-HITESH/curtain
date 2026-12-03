import { plausibleIdTime, type IsVisible } from "@/core";
import type { SiteDefinition } from "../site/definition";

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

/**
 * Whether the page in a tab shows past content: a chat or project from
 * outside the session, a page that's never shown in Guest mode, or a settings
 * section a guest may not open. Such a page gets a neutral tab title and the
 * cover.
 *
 * `isVisible` is `null` while Guest mode's state isn't known yet. Chat and
 * project pages count as past content until it is, so nothing shows early.
 * `timeOf` gives creation times read from the site's own data.
 *
 * A project page is decided by the project alone, not the chats inside it,
 * which the page may not have listed yet. An older project holding a chosen
 * chat stays covered; the chat itself still shows in the sidebar.
 */
export function showsPastContent(
  site: SiteDefinition,
  path: string,
  isVisible: IsVisible | null,
  now: number,
  timeOf: (id: string) => number | null = () => null,
): boolean {
  if (site.routes.blocked?.some((pattern) => pattern.test(path))) return true;
  if (isDisallowedSettings(site, path)) return true;

  const createdAt = (id: string) =>
    (site.idTime ? plausibleIdTime(site.idTime, id, now) : null) ?? timeOf(id);

  const chatId = site.routes.chat.exec(path)?.[1];
  if (chatId) {
    if (isVisible === null) return true;
    return !isVisible({
      kind: "chat",
      id: chatId,
      createdAt: createdAt(chatId),
    });
  }

  const projectId = site.routes.project?.exec(path)?.[1];
  if (projectId) {
    if (isVisible === null) return true;
    return !isVisible({
      kind: "project",
      id: projectId,
      createdAt: createdAt(projectId),
      chats: [],
    });
  }
  return false;
}
