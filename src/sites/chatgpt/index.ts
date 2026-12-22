import { decodeChatGptIdTime } from "@/core";
import { defineSite } from "@/engine";

/**
 * ChatGPT. Chat and project IDs start with their creation time, so past
 * content is recognised from its ID alone, with no need for ChatGPT's data.
 *
 * The sidebar has Pinned, Projects and Recents sections. Each chat row holds
 * an element carrying the chat's ID; projects are expandable containers
 * holding their own chats. Search is a dialog listing chats in date groups.
 */

const CHAT_ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const chatLink = { href: new RegExp(`/c/(${CHAT_ID})`) };

// Items are matched without relying on their ancestors: the attributes are
// specific enough, and the engine also searches inside single elements.
// Every chat row, pinned, recent or in a project, holds this element with the
// chat's ID. The rows around it are marked differently in each section.
const CHAT_ROW = "[role=group][data-sidebar-archive-chatgpt-id]";

// Settings sections a guest may open, by the slug in their address.
const SETTINGS_ALLOWED = [
  "general-settings",
  "appearance",
  "voice",
  "keyboard-shortcuts",
];

// The profile menu opens from the avatar, at the bottom of the sidebar or in
// the rail beside it when the sidebar is closed. It's found by what it holds,
// Settings and Log out, not by where it opens from. Its items have no names in
// the markup, so they're told apart by their icons, which come from a sprite
// with stable names.
const PROFILE_MENU =
  '[role=menu]:has(use[href*="icon-gear"]):has(use[href*="icon-open-base-arrow-forward"])';
const profileItem = (icon: string) =>
  `${PROFILE_MENU} [role=menuitem]:has(use[href*="${icon}"])`;
const PROJECT = 'div[data-sidebar-project-container-id^="project:"]';
// A chat menu's Pin item, or Unpin for a pinned chat.
const PIN_ITEM = '[role=menuitem]:has(use[href*="icon-pin"])';

export const chatgpt = defineSite({
  id: "chatgpt",
  hosts: ["chatgpt.com"],
  title: "ChatGPT",
  routes: {
    newChat: /^\/$/,
    // Chats inside a project live under /g/<project>/c/<id>.
    chat: new RegExp(`^/(?:g/g-p-[^/]+/)?c/(${CHAT_ID})`),
    // A project's page lists its chats. Its address may carry the project's
    // name after the ID.
    project: /^\/g\/(g-p-[0-9a-f]{32})(?:-[^/]*)?\/project(?:\/|$)/,
    // A guest can change how ChatGPT looks and sounds, and nothing else: no
    // account, billing, memory, archived chats, data or connected apps.
    settings: {
      pattern: /^\/settings\/([^/]+)/,
      allowed: SETTINGS_ALLOWED,
      fallback: "/settings/general-settings",
      panel: '[data-app-shell-active-page="true"] [data-settings-panel]',
    },
    // Scheduled tasks have no creation time anywhere, and the page names
    // nothing stable to match, so it's covered whole. Dot greets the owner by
    // name and is built from their chats and memories. Space (once Library)
    // is covered too: with its older items hidden the list looks empty, so
    // ChatGPT keeps loading page after page behind grey placeholder rows. A
    // single file's page stays open, for files made in the session.
    blocked: [
      /^\/scheduled(?:\/|$)/,
      /^\/dots(?:\/|$)/,
      /^\/(?:space|library)(?:\/(?!file\/)|$)/,
    ],
  },
  idTime: decodeChatGptIdTime,
  surfaces: [
    {
      kind: "filter",
      id: "chats",
      item: CHAT_ROW,
      itemKind: "chat",
      idFrom: { attribute: "data-sidebar-archive-chatgpt-id" },
    },
    {
      kind: "filter",
      id: "project-page-chats",
      // The chats listed on a project's own page.
      item: 'li:has(> a[href^="/g/g-p-"][href*="/c/"])',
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
      chats: {
        item: CHAT_ROW,
        idFrom: { attribute: "data-sidebar-archive-chatgpt-id" },
      },
    },
    {
      // Pinned and Recents go when they'd be left empty. The Projects section
      // holds "New project", so it always stays.
      kind: "collapse-empty",
      id: "sections",
      group:
        "section[data-app-action-sidebar-section]:not(:has([data-app-action-sidebar-project-create]))",
    },
    {
      // With past chats hidden, the sidebar's list is short, so the row at
      // its end that loads more stays in view and ChatGPT loads page after
      // page, showing placeholder rows each time. Only the placeholders go:
      // the row stays, so loading goes on and marked chats still turn up.
      // Rows announce other things in an empty status, which stays.
      kind: "remove",
      id: "sidebar-loading",
      match:
        "[data-app-action-sidebar-section] [role=list] > [role=listitem] [role=status]:has(> [aria-hidden=true])",
    },
    {
      // The other sections' buttons in Settings aren't rendered.
      kind: "remove",
      id: "settings-sections",
      match: `[data-settings-panel-slug]:not(${SETTINGS_ALLOWED.map(
        (slug) => `[data-settings-panel-slug="${slug}"]`,
      ).join(", ")})`,
    },
    {
      // The library (Space): images, files, pages and sites. Their IDs carry
      // no time, so creation times come from ChatGPT's own list response.
      // Every entry is matched, cards and list rows alike. Anything without
      // an ID on it, like a published site or a row holding its ID further
      // in, or without a known time, stays hidden.
      kind: "filter",
      id: "library",
      item: "[data-library-item]",
      itemKind: "item",
      idFrom: { attribute: "data-library-selection-id" },
    },
    {
      // The Images page's own images. They carry no ID or time, so none are
      // rendered. ChatGPT's public feed on the same page stays: each of its
      // images has a feed ID. Images in a chat aren't in a tab panel.
      kind: "remove",
      id: "your-images",
      match:
        "[role=tabpanel] [data-image-preview-tile]:not(:has([data-feed-image-id]))",
    },
    {
      // With the owner's images hidden, the list's end stays in view, so its
      // loading spinner never goes away. Panels of the public feed keep it.
      kind: "remove",
      id: "your-images-loading",
      match:
        "[role=tabpanel]:not(:has([data-feed-image-id])) [data-loading-indicator]",
    },
    // In Guest mode the profile menu keeps only Settings, Help and our Exit:
    // nothing that names the account, manages it or signs out.
    {
      kind: "remove",
      id: "account",
      match: `${PROFILE_MENU} [role=menuitem][aria-haspopup=menu]:has(img)`,
    },
    {
      // "Move to project" lists every project, with no IDs to date them by.
      // Only "New project" stays; the submenu is the one holding it.
      kind: "remove",
      id: "move-to-project",
      match:
        '[role=menu]:has(use[href*="icon-folder-badge-plus"]) [role=menuitem]:has(use[href*="icon-folder-light"])',
    },
    { kind: "remove", id: "upgrade", match: profileItem("icon-sparkles") },
    {
      kind: "remove",
      id: "personalization",
      match: profileItem("icon-personalization"),
    },
    { kind: "remove", id: "profile", match: profileItem("icon-person-circle") },
    {
      kind: "remove",
      id: "log-out",
      match: profileItem("icon-open-base-arrow-forward"),
    },
    {
      // The message box's "+" and "@" lists end with the owner's apps and
      // plugins. Apps show their logo as an image and ChatGPT's own tools an
      // icon, so that section keeps only items with an icon and no app ID.
      kind: "remove",
      id: "composer-apps",
      match:
        '[data-composer-overlay-floating-ui] [data-mention-section-id="plugins"] [data-list-navigation-item]:is([data-plugin-impression-id], :not(:has(svg)))',
    },
    {
      // The "+" list's skills section holds the owner's installed skills.
      kind: "remove",
      id: "composer-skills",
      match:
        '[data-composer-overlay-floating-ui] [data-mention-section-id="skills"]',
    },
    {
      // The sidebar and its More menu list ChatGPT's own pages as "builtin:"
      // destinations, followed by the owner's connected apps.
      kind: "remove",
      id: "sidebar-apps",
      match:
        '[data-sidebar-destination]:not([data-sidebar-destination^="builtin:"])',
    },
    {
      // The Skills page's Installed section, and the owner's skills wherever
      // they're listed: cards with a picture and a menu. Public skills in the
      // directory have neither.
      kind: "remove",
      id: "installed-skills",
      match:
        '[data-app-shell-active-page="true"] section:has(a[href*="collection=installed"]):not(:has(section)), [data-app-shell-active-page="true"] section [role=button]:has(img):has([aria-haspopup=menu])',
    },
    {
      // Work mode's project picker. Options carry the project's ID; "New
      // project" has none and stays.
      kind: "filter",
      id: "project-picker",
      item: '[data-slot=popover-content] [role=option][data-value^="g-p-"]',
      itemKind: "project",
      idFrom: { attribute: "data-value", match: /^(g-p-[0-9a-f]{32})$/ },
    },
    {
      // The "+" list's Projects entry opens a list of every project, with no
      // IDs to date them by, so both the entry and the list are hidden.
      kind: "remove",
      id: "composer-projects",
      match:
        '[data-composer-overlay-floating-ui] :is([data-mention-section-id="chatgpt-projects"], [data-mention-section-id="chatgpt-primary"] [data-list-navigation-item]:has(use[href*="icon-folder"]))',
    },
    {
      // Work mode's suggestions are made from the owner's past work.
      kind: "remove",
      id: "work-suggestions",
      match: "[data-work-onboarding-carousel]",
    },
    {
      // Work mode's Files menu lists recent files from the owner's Space, as
      // checkboxes above "Browse all". It has nothing else, so it's hidden
      // whole.
      kind: "remove",
      id: "work-files",
      match:
        '[role=menu]:has([role=menuitemcheckbox]:not([data-plugin-impression-id])):has(> [role=menuitem] use[href*="icon-arrow-up-right"])',
    },
    {
      // Work mode's plugins menu lists the owner's apps as checkboxes. Adding
      // one from the public directory stays.
      kind: "remove",
      id: "work-apps",
      match: "[role=menu] [role=menuitemcheckbox][data-plugin-impression-id]",
    },
    {
      // The sidebar's foot names the account and its plan, beside the avatar
      // that opens the profile menu. The names are hidden; the avatar stays,
      // since the menu leads to Settings and Exit.
      kind: "remove",
      id: "account-name",
      match:
        "[data-sidebar-navigation-root] div:has(> button[aria-haspopup=menu]:empty) > div:has(img) span:not(:has(*))",
    },
    {
      // The suggestions below the home screen's message box are personalised,
      // some linking to what the owner has been working on, so they aren't
      // rendered. A section holding the message box itself is never hidden.
      kind: "remove",
      id: "home-suggestions",
      match:
        "section:has([data-dismissible][data-composer-mode]):not(:has(form, textarea))",
    },
    {
      kind: "filter",
      id: "search",
      item: 'a[role=option][href*="/c/"]',
      itemKind: "chat",
      idFrom: chatLink,
    },
    {
      // Search also finds files and images, whose times come from the
      // library's own data, like Space's.
      kind: "filter",
      id: "search-files",
      item: 'a[role=option][href*="/library/file/"]',
      itemKind: "item",
      idFrom: { href: /\/library\/file\/(libfile_[A-Za-z0-9]+)/ },
    },
    {
      kind: "filter",
      id: "search-projects",
      item: 'a[role=option][href$="/project"]',
      itemKind: "project",
      idFrom: { href: /\/g\/(g-p-[0-9a-f]{32})/ },
    },
    {
      // Any other result, like a page, has no known time. Whatever else
      // search learns to find later is hidden too.
      kind: "remove",
      id: "search-other",
      match:
        '[role=listbox] a[role=option]:not([href*="/c/"], [href*="/library/file/"], [href$="/project"])',
    },
    {
      kind: "collapse-empty",
      id: "search-groups",
      group: "[role=listbox] li[role=group]",
    },
  ],
  // ChatGPT's own colour tokens, so the pill and cover follow its light and
  // dark themes as they change.
  theme: {
    surface: "--color-token-main-surface-primary",
    raised: "--color-surface-elevated-secondary",
    dialog: "--color-surface-elevated",
    text: "--color-token-text-primary",
    muted: "--color-token-text-tertiary",
    border: "--color-token-border-default",
  },
  // A past chat opened by its link is covered: the conversation and its
  // message box, in the page that's showing. ChatGPT keeps other pages
  // around in the background, so only the active one counts. The cover goes
  // in the container around the scrolling conversation, so it stays in
  // view. The header's title part names the chat, so it's hidden too.
  cover: {
    // A chat's thread and composer, or a project page's contents. Any other
    // blocked page, like Scheduled, is covered across its whole content
    // area, which doesn't scroll itself. Settings has its own handling.
    target: [
      '[data-app-shell-active-page="true"] [data-request-input-activity-root]',
      '[data-app-shell-active-page="true"] [data-chatgpt-project-conversation-drop-target]',
      '[data-app-shell-active-page="true"] [data-app-shell-focus-area]:not(:has([data-request-input-activity-root], [data-chatgpt-project-conversation-drop-target], [data-settings-panel]))',
    ].join(", "),
    newChatHref: "/",
    alsoHide: [
      "[data-app-shell-page-header] [data-app-shell-header-toolbar] > div:first-child",
    ],
  },
  // The pill sits just before the "Temporary chat" button, found by its icon.
  indicator: {
    // Next to Temporary chat on the home screen, or Share in a chat. Only one
    // of them shows at a time.
    anchor:
      'header[data-app-shell-titlebar] :is(button:has(use[href*="icon-incognito"]), [data-chat-share-button])',
  },
  menus: [
    {
      id: "profile",
      menu: PROFILE_MENU,
      // "Guest mode" is a copy of Settings, placed right after it.
      template: '[role=menuitem]:has(use[href*="icon-gear"])',
    },
    {
      id: "chat",
      // Each row's "…" menu. It opens outside the row, linked to the row's
      // button.
      menu: "[role=menu]",
      trigger: `${CHAT_ROW} button[aria-haspopup="menu"]`,
      // A copy of Pin (or Unpin), placed right after it.
      template: PIN_ITEM,
      chat: {
        item: CHAT_ROW,
        idFrom: { attribute: "data-sidebar-archive-chatgpt-id" },
      },
    },
    {
      id: "chat-header",
      // The menu in an open chat's header, for the chat open in the tab. Its
      // button's icon changes with the chat, so any menu button there counts.
      menu: "[role=menu]",
      trigger: 'header[data-app-shell-titlebar] button[aria-haspopup="menu"]',
      template: PIN_ITEM,
      chat: "open",
    },
  ],
  marker: { target: "a[data-interactive-row-link]" },
  data: [
    {
      url: /\/backend-api\/files\/library(?:\?|$)/,
      createdAt: "record_creation_time",
    },
  ],
  anchors: [
    { id: "sidebar", selector: "nav section[data-app-action-sidebar-section]" },
  ],
});
