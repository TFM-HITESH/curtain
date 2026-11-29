import { defineSite } from "@/engine";
import { MOCK_ORIGIN } from "./origin";

/**
 * The mock chat site's definition. It's written like a real one and uses
 * every kind of rule a real site needs, so the end-to-end tests exercise the
 * whole engine.
 */

const chatLink = { href: /\/c\/([^/?#]+)/ };

export const mockSite = defineSite({
  // The tests store their session under a real site's ID.
  id: "chatgpt",
  hosts: [new URL(MOCK_ORIGIN).hostname],
  title: "Mock Chat",
  routes: {
    newChat: /^\/$/,
    chat: /^\/c\/([^/]+)$/,
    blocked: [/^\/archive/],
  },
  surfaces: [
    {
      kind: "filter",
      id: "chats",
      item: "nav a[data-chat-row]",
      itemKind: "chat",
      idFrom: chatLink,
    },
    {
      kind: "filter",
      id: "projects",
      item: "[data-project]",
      itemKind: "project",
      idFrom: { attribute: "data-project" },
      chats: { item: "[data-project] a[data-project-chat]", idFrom: chatLink },
    },
    {
      kind: "filter",
      id: "search",
      item: "[data-search] a[role=option]",
      itemKind: "chat",
      idFrom: chatLink,
    },
    {
      kind: "filter",
      id: "library",
      item: "[data-file]",
      itemKind: "item",
      idFrom: { attribute: "data-file" },
    },
    {
      kind: "remove",
      id: "log-out",
      match: "[role=menuitem][data-item=log-out]",
    },
    { kind: "collapse-empty", id: "groups", group: "section[data-group]" },
  ],
  anchors: [{ id: "sidebar", selector: "nav[data-sidebar]" }],
  cover: { target: "main[data-thread]", newChatHref: "/" },
  indicator: { anchor: "header [data-temporary]" },
  menus: [
    {
      id: "account",
      menu: "[role=menu]",
      trigger: "[data-account] button[aria-haspopup=menu]",
      template: "[role=menuitem][data-item=settings]",
    },
  ],
  data: [{ url: /\/api\/library$/, createdAt: "created_at" }],
});
