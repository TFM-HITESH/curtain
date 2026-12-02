import { decodeChatGptIdTime } from "@/core";
import { defineSite } from "@/engine";

/**
 * ChatGPT. Chat and project IDs start with their creation time, so past
 * content is recognised from its ID alone, with no need for ChatGPT's data.
 *
 * The sidebar has Pinned, Projects and Recents sections. Chats are rows
 * carrying a conversation key; projects are expandable containers holding
 * their own chats. Search is a dialog listing chats in date groups.
 */

const CHAT_ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const chatLink = { href: new RegExp(`/c/(${CHAT_ID})`) };

// Items are matched without relying on their ancestors: the attributes are
// specific enough, and the engine also searches inside single elements.
const CHAT_ROW = "[role=listitem][data-sidebar-chatgpt-conversation-key]";
const PROJECT = 'div[data-sidebar-project-container-id^="project:"]';

export const chatgpt = defineSite({
  id: "chatgpt",
  hosts: ["chatgpt.com"],
  title: "ChatGPT",
  routes: {
    newChat: /^\/$/,
    // Chats inside a project live under /g/<project>/c/<id>.
    chat: new RegExp(`^/(?:g/g-p-[^/]+/)?c/(${CHAT_ID})`),
  },
  idTime: decodeChatGptIdTime,
  surfaces: [
    {
      kind: "filter",
      id: "chats",
      item: CHAT_ROW,
      itemKind: "chat",
      idFrom: chatLink,
    },
    {
      kind: "filter",
      id: "projects",
      item: PROJECT,
      itemKind: "project",
      idFrom: {
        attribute: "data-sidebar-project-container-id",
        match: /^project:(g-p-[0-9a-f]{32})$/,
      },
      chats: { item: CHAT_ROW, idFrom: chatLink },
    },
    {
      // Pinned and Recents go when they'd be left empty. The Projects section
      // holds "New project", so it always stays.
      kind: "collapse-empty",
      id: "sections",
      group: `section[data-app-action-sidebar-section]:not(:has(${PROJECT}))`,
    },
    {
      kind: "filter",
      id: "search",
      item: 'a[role=option][href*="/c/"]',
      itemKind: "chat",
      idFrom: chatLink,
    },
    {
      kind: "collapse-empty",
      id: "search-groups",
      group: "[role=listbox] li[role=group]",
    },
  ],
  anchors: [
    { id: "sidebar", selector: "nav section[data-app-action-sidebar-section]" },
  ],
});
