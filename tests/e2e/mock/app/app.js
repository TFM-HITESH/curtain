/**
 * A small fake chat app with the same kinds of surfaces as the real sites: a
 * sidebar of chats grouped by day, projects, search, an account menu, a
 * library loaded with `fetch`, and an archive page. Like the real sites, it
 * re-renders whole lists and portals menus to the end of <body>.
 *
 * Chats live in localStorage, so they survive a reload like they would on a
 * server. Their IDs carry no date, so new chats are only recognised by being
 * created in the tab.
 */

const STORE = "mock-chat";

const SEED = {
  chats: [
    { id: "c-old-today", title: "Trip plans", group: "Today" },
    { id: "c-old-yesterday", title: "Tax questions", group: "Yesterday" },
    {
      id: "c-old-project",
      title: "Roadmap draft",
      group: "Yesterday",
      project: "p-old",
    },
  ],
  projects: [{ id: "p-old", name: "Work" }],
  messages: {},
};

function load() {
  try {
    const saved = localStorage.getItem(STORE);
    if (saved) return JSON.parse(saved);
  } catch {
    // Start from the seed.
  }
  const seed = structuredClone(SEED);
  // `?many=3000` adds that many older chats, for the performance test.
  const many = Number(new URLSearchParams(location.search).get("many")) || 0;
  for (let i = 0; i < many; i++) {
    seed.chats.push({
      id: `c-old-many-${String(i)}`,
      title: `Older chat ${String(i)}`,
      group: "Previous 30 days",
    });
  }
  return seed;
}

const state = load();

function save() {
  localStorage.setItem(STORE, JSON.stringify(state));
}

const nav = document.querySelector("[data-sidebar]");
const view = document.querySelector("[data-view]");

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

function chatLink(chat, attribute) {
  return el("a", { href: `/c/${chat.id}`, [attribute]: "" }, chat.title);
}

function renderSidebar() {
  const projects = state.projects.map((project) =>
    el(
      "div",
      { "data-project": project.id },
      el("span", {}, project.name),
      ...state.chats
        .filter((chat) => chat.project === project.id)
        .map((chat) => chatLink(chat, "data-project-chat")),
    ),
  );
  const groups = ["Today", "Yesterday", "Previous 30 days"].map((group) =>
    el(
      "section",
      { "data-group": group },
      el("h3", {}, group),
      ...state.chats
        .filter((chat) => chat.group === group && !chat.project)
        .map((chat) => chatLink(chat, "data-chat-row")),
    ),
  );
  nav.replaceChildren(
    el("a", { href: "/", "data-new-chat": "" }, "New chat"),
    el("button", { type: "button", "data-open-search": "" }, "Search chats"),
    el("a", { href: "/library" }, "Library"),
    el("a", { href: "/archive" }, "Archive"),
    ...projects,
    ...groups,
  );
}

function composer(onSend) {
  const input = el("textarea", { name: "message", "aria-label": "Message" });
  const form = el(
    "form",
    { "data-composer": "" },
    input,
    el("button", { type: "submit" }, "Send"),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (text) onSend(text);
  });
  return form;
}

function newChatView() {
  document.title = "Mock Chat";
  return el(
    "main",
    { "data-thread": "" },
    el("h1", {}, "What can I help with?"),
    composer((text) => {
      const id = crypto.randomUUID();
      state.chats.unshift({ id, title: text.slice(0, 40), group: "Today" });
      state.messages[id] = [text];
      save();
      navigate(`/c/${id}`);
    }),
  );
}

function chatView(id) {
  const chat = state.chats.find((candidate) => candidate.id === id);
  if (!chat)
    return el("main", { "data-thread": "" }, el("h1", {}, "Not found"));
  document.title = `${chat.title} - Mock Chat`;
  const messages = (
    state.messages[id] ?? [`An earlier message in ${chat.title}`]
  ).map((text) => el("p", { "data-message": "" }, text));
  return el(
    "main",
    { "data-thread": "" },
    el("h1", {}, chat.title),
    ...messages,
    composer((text) => {
      state.messages[id] = [...(state.messages[id] ?? []), text];
      save();
      render();
    }),
  );
}

function libraryView() {
  document.title = "Library - Mock Chat";
  const list = el("ul", { "data-files": "" });
  const upload = el(
    "button",
    { type: "button", "data-upload": "" },
    "Upload a file",
  );
  const refresh = async () => {
    const response = await fetch("/api/library");
    const { files } = await response.json();
    list.replaceChildren(
      ...files.map((file) => el("li", { "data-file": file.id }, file.name)),
    );
  };
  upload.addEventListener("click", async () => {
    await fetch("/api/library", { method: "POST" });
    await refresh();
  });
  void refresh();
  return el(
    "main",
    { "data-thread": "" },
    el("h1", {}, "Library"),
    upload,
    list,
  );
}

function archiveView() {
  document.title = "Archive - Mock Chat";
  return el(
    "main",
    { "data-thread": "" },
    el("h1", {}, "Archived chats"),
    el("p", {}, "Every chat you archived."),
  );
}

function render() {
  renderSidebar();
  const path = location.pathname;
  const chatId = /^\/c\/([^/]+)$/.exec(path)?.[1];
  view.replaceChildren(
    chatId
      ? chatView(chatId)
      : path === "/library"
        ? libraryView()
        : path === "/archive"
          ? archiveView()
          : newChatView(),
  );
}

function navigate(path) {
  history.pushState(null, "", path);
  render();
}

document.addEventListener("click", (event) => {
  const link = event.target.closest?.("a[href^='/']");
  if (!link || event.defaultPrevented) return;
  event.preventDefault();
  closePopups();
  navigate(link.getAttribute("href"));
});
addEventListener("popstate", render);

// The account menu, portalled to the end of <body> like the real sites do.
const trigger = document.querySelector("[data-account] button");

function menuItem(name, label, icon) {
  const item = el(
    "div",
    { role: "menuitem", tabindex: "-1", "data-item": name },
    label,
  );
  if (icon) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#${icon}`);
    svg.append(use);
    item.prepend(svg);
  }
  item.addEventListener("click", closePopups);
  return item;
}

function openMenu() {
  const menu = el(
    "div",
    { role: "menu", id: "account-menu" },
    menuItem("settings", "Settings", "i-settings"),
    menuItem("help", "Help", "i-help"),
    menuItem("log-out", "Log out"),
  );
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closePopups();
  });
  document.body.append(menu);
  trigger.setAttribute("aria-expanded", "true");
}

function openSearch() {
  const options = state.chats.map((chat) =>
    el("a", { role: "option", href: `/c/${chat.id}` }, chat.title),
  );
  document.body.append(
    el(
      "div",
      { role: "dialog", "data-search": "", "aria-label": "Search chats" },
      el("input", { type: "search", "aria-label": "Search" }),
      el("div", { role: "listbox" }, ...options),
    ),
  );
}

function closePopups() {
  document.querySelector("[role=menu]")?.remove();
  document.querySelector("[data-search]")?.remove();
  trigger.setAttribute("aria-expanded", "false");
}

trigger.addEventListener("click", () => {
  if (document.querySelector("[role=menu]")) closePopups();
  else openMenu();
});
nav.addEventListener("click", (event) => {
  if (event.target.closest("[data-open-search]")) openSearch();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closePopups();
});

render();
