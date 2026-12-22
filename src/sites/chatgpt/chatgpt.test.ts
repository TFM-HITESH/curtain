// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createGuestState,
  emptyMarks,
  visibilityRules,
  type GuestState,
  type Marks,
} from "@/core";
import {
  MARKED_ATTRIBUTE,
  createListWatcher,
  createMarkedChats,
  createMenuInjector,
  extractTimes,
  resolveTheme,
  showsPastContent,
  siteProblems,
  type ListWatcher,
} from "@/engine";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chatgpt } from ".";

/**
 * ChatGPT's definition against hand-written fixtures of its sidebar and
 * search dialog. The fixtures follow ChatGPT's real structure with made-up
 * text and IDs; their IDs are dated the day before Guest mode started, or an
 * hour after.
 */

const START = Date.UTC(2026, 10, 28, 12, 0, 0);
const NOW = START + 2 * 60 * 60 * 1000;

const ids = {
  pinnedOld: "6b0970c0-0000-8000-8000-000000000001",
  recentOld: "6b0970c0-0000-8000-8000-000000000002",
  recentNew: "6b0ad050-0000-8000-8000-000000000003",
  projectOld: "g-p-6b0970c0000000000000000000000001",
  projectNew: "g-p-6b0ad050000000000000000000000002",
  projectMixed: "g-p-6b0970c0000000000000000000000003",
  projectPinnedOld: "g-p-6b0970c0000000000000000000000004",
  projectChatOld: "6b0970c0-0000-8000-8000-000000000004",
  projectChatNew: "6b0ad050-0000-8000-8000-000000000005",
  mixedChatOld: "6b0970c0-0000-8000-8000-000000000006",
  mixedChatNew: "6b0ad050-0000-8000-8000-000000000007",
};

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) =>
  readFileSync(join(here, "fixtures", `${name}.html`), "utf8");

let watcher: ListWatcher | undefined;

afterEach(() => {
  watcher?.stop();
  watcher = undefined;
  document.body.replaceChildren();
});

function start(
  html: string,
  guest: GuestState = createGuestState(START),
  timeOf: (id: string) => number | null = () => null,
  marks: Marks = emptyMarks(),
) {
  document.body.innerHTML = html;
  watcher = createListWatcher(chatgpt, {
    now: () => NOW,
    timeOf,
    // Decide everything at once.
    schedule: (callback) => {
      callback();
    },
    budgetMs: Number.POSITIVE_INFINITY,
  });
  watcher.start(visibilityRules({ guest, marks }, "chatgpt"));
}

/** Every selector Curtain hides by default until it decides otherwise. */
const decided = chatgpt.surfaces.flatMap((surface) =>
  surface.kind === "filter"
    ? [surface.item]
    : surface.kind === "collapse-empty"
      ? [surface.group]
      : [],
);

/**
 * Whether an element shows in Guest mode. An element Curtain doesn't match
 * at all would show, so it can't pass for hidden just by lacking the mark.
 */
function shown(element: Element | null): boolean {
  if (!element) throw new Error("No such element in the fixture");
  const handled = decided.some((selector) => element.matches(selector));
  return !handled || element.hasAttribute("data-curtain-ok");
}

const row = (id: string) =>
  document.querySelector(`[data-sidebar-archive-chatgpt-id="${id}"]`);
const project = (id: string) =>
  document.querySelector(
    `div[data-sidebar-project-container-id="project:${id}"]`,
  );
const section = (heading: string) =>
  document.querySelector(
    `[data-app-action-sidebar-section-heading="${heading}"]`,
  );
const option = (id: string) => document.querySelector(`a[href="/c/${id}"]`);

describe("ChatGPT", () => {
  it("follows the definition rules", () => {
    expect(siteProblems(chatgpt)).toEqual([]);
  });

  it("reads chat IDs from chat and project-chat addresses", () => {
    const { chat } = chatgpt.routes;
    expect(chat.exec(`/c/${ids.recentOld}`)?.[1]).toBe(ids.recentOld);
    expect(chat.exec(`/g/${ids.projectOld}/c/${ids.projectChatOld}`)?.[1]).toBe(
      ids.projectChatOld,
    );
    expect(chat.exec(`/g/${ids.projectOld}/project`)).toBeNull();
    expect(chatgpt.routes.newChat.test("/")).toBe(true);
  });

  describe("sidebar", () => {
    it("shows only chats from the session", () => {
      start(fixture("sidebar"));
      expect(shown(row(ids.recentNew))).toBe(true);
      expect(shown(row(ids.recentOld))).toBe(false);
      expect(shown(row(ids.pinnedOld))).toBe(false);
    });

    it("shows a project made in the session, or holding a session chat", () => {
      start(fixture("sidebar"));
      expect(shown(project(ids.projectOld))).toBe(false);
      expect(shown(project(ids.projectPinnedOld))).toBe(false);
      expect(shown(project(ids.projectNew))).toBe(true);
      expect(shown(project(ids.projectMixed))).toBe(true);
      // Inside a project, only session chats show.
      expect(shown(row(ids.projectChatNew))).toBe(true);
      expect(shown(row(ids.mixedChatNew))).toBe(true);
      expect(shown(row(ids.mixedChatOld))).toBe(false);
      expect(shown(row(ids.projectChatOld))).toBe(false);
    });

    it("drops sections left empty, but keeps Projects for New project", () => {
      start(fixture("sidebar"));
      expect(shown(section("Pinned"))).toBe(false);
      expect(shown(section("Recents"))).toBe(true);
      // Projects is never treated as a group that empties, so its
      // "New project" button stays usable.
      const groups = chatgpt.surfaces.flatMap((surface) =>
        surface.kind === "collapse-empty" ? [surface.group] : [],
      );
      expect(groups.some((group) => section("Projects")?.matches(group))).toBe(
        false,
      );
    });

    it("hides the placeholders while more chats load, not the row loading them", () => {
      start(fixture("sidebar"));
      const removes = chatgpt.surfaces.flatMap((surface) =>
        surface.kind === "remove" ? [surface.match] : [],
      );
      const removed = (element: Element | null) =>
        removes.some((match) => element?.matches(match) === true);
      const loader = document.querySelector("[data-load-more]");
      expect(removed(loader?.querySelector("[role=status]") ?? null)).toBe(
        true,
      );
      expect(removed(loader)).toBe(false);
      expect(removed(loader?.parentElement ?? null)).toBe(false);
      // Nothing in a chat row goes, including its own status.
      for (const chat of document.querySelectorAll("[role=listitem] *"))
        if (chat.closest("[role=group]")) expect(removed(chat)).toBe(false);
      expect(
        document.querySelector("[role=group] [role=status]"),
      ).not.toBeNull();
    });

    it("shows chats the session already knows about", () => {
      const guest = createGuestState(START);
      start(fixture("sidebar"), {
        ...guest,
        session: {
          ...guest.session,
          chatgpt: { ...guest.session.chatgpt, chats: [ids.recentOld] },
        },
      });
      expect(shown(row(ids.recentOld))).toBe(true);
      expect(shown(row(ids.pinnedOld))).toBe(false);
    });
  });

  describe("search", () => {
    it("lists only session chats, and drops empty date groups", () => {
      start(fixture("search"));
      expect(shown(option(ids.recentNew))).toBe(true);
      expect(shown(option(ids.recentOld))).toBe(false);
      expect(shown(option(ids.pinnedOld))).toBe(false);
      const [today, yesterday] = document.querySelectorAll("li[role=group]");
      expect(shown(today ?? null)).toBe(true);
      expect(shown(yesterday ?? null)).toBe(false);
    });
  });
});

describe("ChatGPT's search, across every kind of result", () => {
  const response: unknown = JSON.parse(
    readFileSync(join(here, "fixtures", "library-response.json"), "utf8"),
  );
  const source = chatgpt.data?.[0];
  const times = new Map(
    source ? extractTimes(response, source.id ?? "id", source.createdAt) : [],
  );
  const result = (href: string) =>
    document.querySelector(`a[role=option][href^="${href}"]`);
  const removed = () =>
    chatgpt.surfaces
      .flatMap((surface) => (surface.kind === "remove" ? [surface.match] : []))
      .flatMap((match) => [...document.querySelectorAll(match)]);
  const visible = (element: Element | null) =>
    shown(element) && !removed().some((hidden) => hidden === element);

  it("shows chats, files and projects from the session", () => {
    start(
      fixture("search-all"),
      createGuestState(START),
      (id) => times.get(id) ?? null,
    );
    expect(visible(result(`/c/${ids.recentNew}`))).toBe(true);
    expect(
      visible(result("/library/file/libfile_00000000000000000000000000000002")),
    ).toBe(true);
    expect(visible(result(`/g/${ids.projectNew}/project`))).toBe(true);
  });

  it("hides older ones, files with no known time, and everything else", () => {
    start(
      fixture("search-all"),
      createGuestState(START),
      (id) => times.get(id) ?? null,
    );
    for (const href of [
      `/c/${ids.recentOld}`,
      "/library/file/libfile_00000000000000000000000000000001",
      "/library/file/libfile_00000000000000000000000000000009",
      `/g/${ids.projectOld}-garden/project`,
      "/library/d/",
      "/something-new/",
    ]) {
      const element = result(href);
      expect(element, href).not.toBeNull();
      expect(visible(element), href).toBe(false);
    }
  });
});

describe("ChatGPT's profile menu", () => {
  const icon = (item: Element | null | undefined) =>
    item?.querySelector("use")?.getAttribute("href")?.split("#codex-icon-")[1];
  const profileMenu = () => document.getElementById("radix-:r1:");

  it("gets Guest mode right after Settings", () => {
    document.body.innerHTML = fixture("profile-menu");
    const onSelect = vi.fn();
    const menus = createMenuInjector(chatgpt, () => ({
      label: "Guest mode",
      onSelect,
    }));
    menus.start();
    menus.refresh();

    const items = [
      ...(profileMenu()?.querySelectorAll("[role=menuitem]") ?? []),
    ];
    const ours = items.findIndex((item) =>
      item.hasAttribute("data-curtain-menu-item"),
    );
    expect(ours).toBeGreaterThan(0);
    expect(icon(items[ours - 1])).toMatch(/^gear/);
    expect(items[ours]?.textContent).toContain("Guest mode");
    (items[ours] as HTMLElement).click();
    expect(onSelect).toHaveBeenCalledOnce();
    // Only the profile menu gets it.
    expect(
      document.querySelector("#radix-\\:r9\\: [data-curtain-menu-item]"),
    ).toBeNull();
    // It opens from the sidebar's foot, not the rail.
    expect(
      document
        .querySelector('[aria-controls="radix-:r1:"]')
        ?.closest("[data-app-navigation-rail]"),
    ).toBeNull();
    menus.stop();
  });

  it("shows our icon at every size Settings has", () => {
    document.body.innerHTML = fixture("profile-menu");
    const menus = createMenuInjector(chatgpt, () => ({
      label: "Guest mode",
      icon: (doc: Document) => {
        const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("data-test-icon", "");
        return svg;
      },
      onSelect: vi.fn(),
    }));
    menus.start();
    const ours = profileMenu()?.querySelector("[data-curtain-menu-item]");
    const svgs = [...(ours?.querySelectorAll("svg") ?? [])];
    expect(svgs).toHaveLength(2);
    expect(svgs.every((svg) => svg.hasAttribute("data-test-icon"))).toBe(true);
    expect(ours?.querySelector("use")).toBeNull();
    menus.stop();
  });

  it("keeps only Settings and Help in Guest mode", () => {
    document.body.innerHTML = fixture("profile-menu");
    const removed = new Set(
      chatgpt.surfaces
        .flatMap((surface) =>
          surface.kind === "remove" ? [surface.match] : [],
        )
        .flatMap((match) => [...document.querySelectorAll(match)]),
    );
    const kept = [
      ...(profileMenu()?.querySelectorAll("[role=menuitem]") ?? []),
    ].filter((item) => !removed.has(item));
    expect(kept.map(icon)).toEqual(["gear-light-16", "help-light-20"]);
    // Another menu's sparkles item isn't touched.
    expect(
      [...removed].every(
        (item) => item.closest("[role=menu]") === profileMenu(),
      ),
    ).toBe(true);
  });
});

describe("ChatGPT's chat menus", () => {
  const chatId = "6b0970c0-0000-8000-8000-000000000002";

  it("get an item for the row's chat right after Pin", () => {
    document.body.innerHTML = fixture("chat-menu");
    const itemFor = vi.fn(() => ({
      label: "Show in Guest mode",
      icon: (doc: Document) =>
        doc.createElementNS("http://www.w3.org/2000/svg", "svg"),
      onSelect: vi.fn(),
    }));
    const menus = createMenuInjector(chatgpt, itemFor);
    menus.start();

    expect(itemFor).toHaveBeenCalledWith("chat", { chatId });
    expect(itemFor).not.toHaveBeenCalledWith("profile", expect.anything());
    const items = [
      ...document.querySelectorAll("#radix-row-menu > [role=menuitem]"),
    ];
    const ours = items.findIndex((item) =>
      item.hasAttribute("data-curtain-menu-item"),
    );
    expect(ours).toBe(1);
    expect(items[0]?.getAttribute("aria-keyshortcuts")).toBe("P");
    const element = items[ours];
    expect(element?.textContent.trim()).toBe("Show in Guest mode");
    expect(element?.hasAttribute("aria-keyshortcuts")).toBe(false);
    expect(element?.querySelectorAll("use")).toHaveLength(0);
    // The "Move to project" submenu has no Pin, so it's left alone.
    expect(
      document.querySelector("#radix-move-menu [data-curtain-menu-item]"),
    ).toBeNull();
    menus.stop();
  });

  it("keep only New project in Move to project, in Guest mode", () => {
    document.body.innerHTML = fixture("chat-menu");
    const removed = chatgpt.surfaces
      .flatMap((surface) => (surface.kind === "remove" ? [surface.match] : []))
      .flatMap((match) => [...document.querySelectorAll(match)]);
    const label = (item: Element) => item.textContent.trim();
    const move = [
      ...document.querySelectorAll("#radix-move-menu > [role=menuitem]"),
    ];
    expect(move.filter((item) => !removed.includes(item)).map(label)).toEqual([
      "New project",
    ]);
    // The chat's own menu keeps every item, Move to project included.
    for (const item of document.querySelectorAll(
      "#radix-row-menu > [role=menuitem]",
    ))
      expect(removed).not.toContain(item);
  });

  it("include the header menu of the chat open in the tab", () => {
    document.body.innerHTML = fixture("header-menu");
    const itemFor = vi.fn(() => ({
      label: "Show in Guest mode",
      icon: (doc: Document) =>
        doc.createElementNS("http://www.w3.org/2000/svg", "svg"),
      onSelect: vi.fn(),
    }));
    const menus = createMenuInjector(chatgpt, itemFor, {
      openChat: () => chatId,
    });
    menus.start();

    expect(itemFor).toHaveBeenCalledWith("chat-header", { chatId });
    expect(itemFor).not.toHaveBeenCalledWith("profile", expect.anything());
    const items = [
      ...document.querySelectorAll("[role=menu] > [role=menuitem]"),
    ];
    const ours = items.findIndex((item) =>
      item.hasAttribute("data-curtain-menu-item"),
    );
    // Rename comes first now; ours goes right after Pin.
    expect(ours).toBe(2);
    expect(items[1]?.getAttribute("aria-keyshortcuts")).toBe("P");
    const element = items[ours];
    expect(element?.textContent.trim()).toBe("Show in Guest mode");
    // Pin's shortcut stays Pin's.
    expect(element?.hasAttribute("aria-keyshortcuts")).toBe(false);
    // Our icon replaces both of the item's sizes.
    expect(element?.querySelectorAll("use")).toHaveLength(0);
    menus.stop();
  });

  it("leave the header menu alone away from a chat", () => {
    document.body.innerHTML = fixture("header-menu");
    const itemFor = vi.fn(() => null);
    const menus = createMenuInjector(chatgpt, itemFor, {
      openChat: () => null,
    });
    menus.start();
    expect(itemFor).not.toHaveBeenCalledWith("chat-header", expect.anything());
    expect(document.querySelector("[data-curtain-menu-item]")).toBeNull();
    menus.stop();
  });

  it("mark chosen chats in the sidebar, at the end of their link", () => {
    document.body.innerHTML = fixture("sidebar");
    const marked = createMarkedChats(chatgpt);
    marked.show(new Set([ids.pinnedOld, ids.projectChatOld]));
    const rows = [...document.querySelectorAll(`[${MARKED_ATTRIBUTE}]`)];
    expect(rows).toEqual([row(ids.pinnedOld), row(ids.projectChatOld)]);
    for (const element of rows) {
      expect(
        element.querySelector(chatgpt.marker?.target ?? "none"),
      ).not.toBeNull();
    }
    marked.stop();
  });

  it("show marked chats in Guest mode, with their project", () => {
    const marks = {
      ...emptyMarks(),
      chatgpt: [ids.recentOld, ids.projectChatOld],
    };
    start(fixture("sidebar"), createGuestState(START), () => null, marks);
    expect(shown(row(ids.recentOld))).toBe(true);
    expect(shown(row(ids.projectChatOld))).toBe(true);
    expect(shown(project(ids.projectOld))).toBe(true);
    expect(shown(row(ids.pinnedOld))).toBe(false);
  });
});

describe("ChatGPT's project pages", () => {
  const oldProject = "g-p-6b0970c0000000000000000000000001";
  const newProject = "g-p-6b0ad050000000000000000000000002";
  const rules = () =>
    visibilityRules(
      { guest: createGuestState(START), marks: emptyMarks() },
      "chatgpt",
    );

  it("are found by their address, with or without the project's name", () => {
    const { project } = chatgpt.routes;
    expect(project?.exec(`/g/${oldProject}/project`)?.[1]).toBe(oldProject);
    expect(project?.exec(`/g/${oldProject}-garden-plans/project`)?.[1]).toBe(
      oldProject,
    );
    expect(project?.exec(`/g/${oldProject}/c/${ids.recentOld}`)).toBeNull();
    // A custom GPT isn't a project.
    expect(project?.exec("/g/g-abc123-helper/project")).toBeNull();
  });

  it("are covered when the project is from before the session", () => {
    const at = (id: string) => `/g/${id}-garden-plans/project`;
    expect(showsPastContent(chatgpt, at(oldProject), rules(), NOW)).toBe(true);
    expect(showsPastContent(chatgpt, at(newProject), rules(), NOW)).toBe(false);
  });

  it("are covered across their whole contents", () => {
    document.body.innerHTML = fixture("project-page");
    const target = document.querySelector(chatgpt.cover?.target ?? "none");
    expect(
      target?.hasAttribute("data-chatgpt-project-conversation-drop-target"),
    ).toBe(true);
    for (const selector of ["h1", "ol", "[data-chatgpt-composer]"]) {
      expect(target?.querySelector(selector)).not.toBeNull();
    }
  });

  it("list only session chats in a session project", () => {
    start(fixture("project-page"));
    const item = (id: string) =>
      document.querySelector(`a[href$="/c/${id}"]`)?.closest("li") ?? null;
    expect(shown(item("6b0970c0-0000-8000-8000-000000000008"))).toBe(false);
    expect(shown(item("6b0ad050-0000-8000-8000-000000000009"))).toBe(true);
  });
});

describe("ChatGPT's message box list", () => {
  const removed = () =>
    chatgpt.surfaces
      .flatMap((surface) => (surface.kind === "remove" ? [surface.match] : []))
      .flatMap((match) => [...document.querySelectorAll(match)]);

  it("doesn't render the owner's apps in Guest mode", () => {
    document.body.innerHTML = fixture("composer-menu");
    expect(
      removed().flatMap((element) => element.getAttribute("data-app") ?? []),
    ).toEqual(["calendar", "notes", "unlabelled"]);
  });

  it("doesn't render the owner's skills in Guest mode", () => {
    document.body.innerHTML = fixture("composer-menu");
    const skill = document.querySelector('[data-app="skill"]');
    expect(removed().some((element) => element.contains(skill))).toBe(true);
  });

  it("doesn't list the owner's projects", () => {
    document.body.innerHTML = fixture("composer-menu");
    for (const selector of [
      '[data-test="projects-entry"]',
      '[data-test="project"]',
    ]) {
      const element = document.querySelector(selector);
      expect(element).not.toBeNull();
      expect(removed().some((hidden) => hidden.contains(element))).toBe(true);
    }
  });

  it("keeps uploading files and ChatGPT's own tools", () => {
    document.body.innerHTML = fixture("composer-menu");
    const tools = [...document.querySelectorAll("[data-tool]")];
    expect(tools).toHaveLength(4);
    for (const tool of tools) expect(removed()).not.toContain(tool);
  });
});

describe("ChatGPT's Guest mode pill", () => {
  it("anchors on the Temporary chat button", () => {
    document.body.innerHTML = fixture("header");
    const anchor = chatgpt.indicator
      ? document.querySelectorAll(chatgpt.indicator.anchor)
      : [];
    expect(anchor).toHaveLength(1);
    expect(anchor[0]?.querySelector("use")?.getAttribute("href")).toContain(
      "icon-incognito",
    );
    // The pill goes before it, the default.
    expect(chatgpt.indicator?.position).toBeUndefined();
  });

  it("anchors on Share in a chat, where there's no Temporary chat", () => {
    document.body.innerHTML = fixture("chat-header");
    const anchor = chatgpt.indicator
      ? document.querySelectorAll(chatgpt.indicator.anchor)
      : [];
    expect(anchor).toHaveLength(1);
    expect(anchor[0]?.hasAttribute("data-chat-share-button")).toBe(true);
  });

  it("takes ChatGPT's own colours", () => {
    document.body.innerHTML = fixture("header");
    const theme = resolveTheme(document, chatgpt.theme);
    expect(theme.surface).toMatch(/^var\(--color-token-main-surface-primary,/);
    expect(theme.raised).toMatch(/^var\(--color-surface-elevated-secondary,/);
    expect(theme.dialog).toMatch(/^var\(--color-surface-elevated,/);
    expect(theme.text).toMatch(/^var\(--color-token-text-primary,/);
    expect(theme.muted).toMatch(/^var\(--color-token-text-tertiary,/);
    expect(theme.border).toMatch(/^var\(--color-token-border-default,/);
  });
});

describe("ChatGPT's cover", () => {
  const rules = visibilityRules(
    { guest: createGuestState(START), marks: emptyMarks() },
    "chatgpt",
  );
  const past = (path: string) =>
    showsPastContent(chatgpt, path, rules, NOW, () => null);

  it("treats an old chat as past, wherever it's opened from", () => {
    expect(past(`/c/${ids.recentOld}`)).toBe(true);
    expect(past(`/g/${ids.projectOld}/c/${ids.projectChatOld}`)).toBe(true);
    expect(past(`/c/${ids.recentNew}`)).toBe(false);
    expect(past("/")).toBe(false);
  });

  it("covers the conversation and its message box on the active page", () => {
    document.body.innerHTML = fixture("chat");
    const target = chatgpt.cover
      ? document.querySelectorAll(chatgpt.cover.target)
      : [];
    expect(target).toHaveLength(1);
    const area = target[0];
    expect(
      area
        ?.closest("[data-app-shell-active-page]")
        ?.getAttribute("data-app-shell-active-page"),
    ).toBe("true");
    expect(area?.querySelectorAll("[data-turn-key]")).toHaveLength(2);
    expect(area?.querySelector("form[data-chatgpt-composer]")).not.toBeNull();
    // The scrolling part is inside, so the cover doesn't scroll away with it.
    expect(area?.matches("[data-app-action-timeline-scroll]")).toBe(false);
    expect(
      area?.querySelector("[data-app-action-timeline-scroll]"),
    ).not.toBeNull();
    expect(chatgpt.cover?.newChatHref).toBe("/");
  });

  it("covers the Scheduled page whole, whatever is on it", () => {
    expect(past("/scheduled")).toBe(true);
    expect(past("/scheduled/")).toBe(true);
    expect(past("/scheduled-reports")).toBe(false);
    document.body.innerHTML = fixture("scheduled");
    const target = chatgpt.cover
      ? document.querySelectorAll(chatgpt.cover.target)
      : [];
    expect(target).toHaveLength(1);
    expect(target[0]?.querySelectorAll("[role=row]")).toHaveLength(2);
  });

  it("covers only the conversation or project, not the area around it", () => {
    for (const name of ["chat", "project-page", "settings"]) {
      document.body.innerHTML = fixture(name);
      const target = chatgpt.cover
        ? [...document.querySelectorAll(chatgpt.cover.target)]
        : [];
      for (const element of target)
        expect(element.hasAttribute("data-app-shell-focus-area")).toBe(false);
    }
  });

  it("hides the header's title, but not its other buttons", () => {
    document.body.innerHTML = fixture("chat");
    const hidden = (chatgpt.cover?.alsoHide ?? []).flatMap((selector) => [
      ...document.querySelectorAll(selector),
    ]);
    expect(hidden).toHaveLength(1);
    expect(hidden[0]?.textContent).toContain("title");
    expect(hidden[0]?.querySelector("button")).toBeNull();
  });
});

describe("ChatGPT's settings", () => {
  it("allows only how ChatGPT looks and sounds", () => {
    const settings = chatgpt.routes.settings;
    expect(settings?.allowed).toEqual([
      "general-settings",
      "appearance",
      "voice",
      "keyboard-shortcuts",
    ]);
    expect(settings?.pattern.exec("/settings/archived-chats")?.[1]).toBe(
      "archived-chats",
    );
    expect(settings?.fallback).toBe("/settings/general-settings");
  });

  it("hides every other section's button", () => {
    document.body.innerHTML = fixture("settings");
    const removed = new Set(
      chatgpt.surfaces
        .flatMap((surface) =>
          surface.kind === "remove" ? [surface.match] : [],
        )
        .flatMap((match) => [...document.querySelectorAll(match)]),
    );
    const kept = [
      ...document.querySelectorAll("[data-settings-panel-slug]"),
    ].filter((button) => !removed.has(button));
    expect(
      kept.map((button) => button.getAttribute("data-settings-panel-slug")),
    ).toEqual([
      "general-settings",
      "appearance",
      "voice",
      "keyboard-shortcuts",
    ]);
    expect(
      [...removed].some((element) =>
        element.matches('[data-settings-panel-slug="account"]'),
      ),
    ).toBe(true);
  });

  it("finds the panel on the active page, to hide before sending the guest on", () => {
    document.body.innerHTML = fixture("settings");
    const panel = chatgpt.routes.settings?.panel ?? "";
    const found = document.querySelectorAll(panel);
    expect(found).toHaveLength(1);
    expect(found[0]?.querySelector("h1")?.textContent).toBe("Account");
  });
});

describe("ChatGPT's Images page", () => {
  const removed = () =>
    chatgpt.surfaces
      .flatMap((surface) => (surface.kind === "remove" ? [surface.match] : []))
      .flatMap((match) => [...document.querySelectorAll(match)]);
  const tile = (name: string) =>
    document.querySelector(`[data-tile="${name}"]`);

  it("doesn't render the owner's own images in Guest mode", () => {
    document.body.innerHTML = fixture("images");
    expect(removed()).toContain(tile("own-1"));
    expect(removed()).toContain(tile("own-2"));
  });

  it("drops the spinner under the owner's images, not the feed's", () => {
    document.body.innerHTML = fixture("images");
    const loader = (name: string) =>
      document.querySelector(`[data-loader="${name}"]`);
    expect(removed()).toContain(loader("yours"));
    expect(removed()).not.toContain(loader("discover"));
  });

  it("keeps ChatGPT's public feed, and images in a chat", () => {
    document.body.innerHTML = fixture("images");
    for (const name of ["public-1", "public-2", "in-chat"]) {
      const element = tile(name);
      expect(element).not.toBeNull();
      for (const hidden of removed())
        expect(hidden === element || hidden.contains(element)).toBe(false);
    }
  });
});

describe("ChatGPT's library", () => {
  const response: unknown = JSON.parse(
    readFileSync(join(here, "fixtures", "library-response.json"), "utf8"),
  );
  const source = chatgpt.data?.[0];
  const times = new Map(
    source ? extractTimes(response, source.id ?? "id", source.createdAt) : [],
  );
  const item = (id: string) =>
    document.querySelector(`[data-library-selection-id="${id}"]`);

  it("reads creation times from the library's own response", () => {
    expect(
      source?.url.test(
        "https://chatgpt.com/backend-api/files/library?limit=50&cursor=abc",
      ),
    ).toBe(true);
    expect(
      source?.url.test(
        "https://chatgpt.com/backend-api/files/library/directories/path",
      ),
    ).toBe(false);
    expect(times.size).toBe(2);
  });

  it("shows only items made in the session, and hides what it can't date", () => {
    start(
      fixture("library"),
      createGuestState(START),
      (id) => times.get(id) ?? null,
    );
    expect(shown(item("libfile_00000000000000000000000000000002"))).toBe(true);
    expect(shown(item("libfile_00000000000000000000000000000001"))).toBe(false);
    expect(shown(item("page_00000000000000000000000000000003"))).toBe(false);
  });

  it("hides list rows and published sites, which carry no ID of their own", () => {
    start(
      fixture("library"),
      createGuestState(START),
      (id) => times.get(id) ?? null,
    );
    const rows = document.querySelectorAll('[data-library-item="true"]');
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(shown(row)).toBe(false);
  });
});

describe("ChatGPT's apps and skills", () => {
  const removed = () =>
    chatgpt.surfaces
      .flatMap((surface) => (surface.kind === "remove" ? [surface.match] : []))
      .flatMap((match) => [...document.querySelectorAll(match)]);
  const kept = (element: Element | null) =>
    element !== null && !removed().some((hidden) => hidden.contains(element));

  it("keeps ChatGPT's own pages in the More menu, not the owner's apps", () => {
    document.body.innerHTML = fixture("more-menu");
    const items = [...document.querySelectorAll("[role=menuitem]")];
    expect(items.filter(kept).map((item) => item.textContent.trim())).toEqual([
      "Images",
      "Sites",
      "Scheduled",
      "Maps",
      "Customize sidebar",
    ]);
  });

  it("hides the owner's skills on the Skills page, not the directory", () => {
    document.body.innerHTML = fixture("skills");
    expect(kept(document.querySelector('[data-test="installed"]'))).toBe(false);
    for (const card of document.querySelectorAll(
      '[data-test="installed-collection"] [role=button]',
    ))
      expect(kept(card)).toBe(false);
    expect(kept(document.querySelector('[data-test="directory"]'))).toBe(true);
    expect(kept(document.querySelector('[data-test="public-skill"]'))).toBe(
      true,
    );
    expect(kept(document.querySelector("[role=tablist]"))).toBe(true);
  });
});

describe("ChatGPT's project picker", () => {
  it("lists only projects made during the session, and New project", () => {
    start(fixture("project-picker"));
    const options = [...document.querySelectorAll("[role=option]")];
    expect(
      options.filter(shown).map((option) => option.getAttribute("data-value")),
    ).toEqual(["New project", "g-p-6b0ad0500000800080000000000000a1"]);
  });
});

describe("ChatGPT's Work mode", () => {
  const removed = () =>
    chatgpt.surfaces
      .flatMap((surface) => (surface.kind === "remove" ? [surface.match] : []))
      .flatMap((match) => [...document.querySelectorAll(match)]);
  const kept = (element: Element | null) =>
    element !== null && !removed().some((hidden) => hidden.contains(element));

  it("hides the owner's suggestions, files and apps", () => {
    document.body.innerHTML = fixture("work-mode");
    expect(
      kept(document.querySelector("[data-work-onboarding-carousel]")),
    ).toBe(false);
    expect(kept(document.querySelector('[data-test="files"]'))).toBe(false);
    for (const app of document.querySelectorAll(
      '[data-test="plugins"] [role=menuitemcheckbox]',
    ))
      expect(kept(app)).toBe(false);
  });

  it("keeps adding apps from the public directory", () => {
    document.body.innerHTML = fixture("work-mode");
    expect(kept(document.querySelector('[data-test="add"]'))).toBe(true);
    for (const item of document.querySelectorAll(
      '[data-test="directory"] [role=menuitem]',
    ))
      expect(kept(item)).toBe(true);
  });
});

describe("ChatGPT's account", () => {
  it("isn't named at the foot of the sidebar", () => {
    document.body.innerHTML = fixture("sidebar-footer");
    const removed = chatgpt.surfaces
      .flatMap((surface) => (surface.kind === "remove" ? [surface.match] : []))
      .flatMap((match) => [...document.querySelectorAll(match)]);
    const hidden = (element: Element | null) =>
      removed.some((match) => match.contains(element));
    expect(hidden(document.querySelector('[data-test="name"]'))).toBe(true);
    expect(hidden(document.querySelector('[data-test="plan"]'))).toBe(true);
    expect(hidden(document.querySelector("img"))).toBe(false);
    expect(hidden(document.querySelector("button"))).toBe(false);
  });

  it("covers Dot, which greets the owner by name", () => {
    for (const path of ["/dots", "/dots/home"])
      expect(showsPastContent(chatgpt, path, null, START)).toBe(true);
    expect(showsPastContent(chatgpt, "/dotsy", () => true, START)).toBe(false);
  });

  it("covers Space's lists but not a single file's page", () => {
    for (const path of ["/space", "/space/", "/space/d/x", "/library"])
      expect(showsPastContent(chatgpt, path, null, START), path).toBe(true);
    for (const path of [
      "/space/file/libfile_1",
      "/library/file/libfile_1",
      "/spaces",
    ])
      expect(
        showsPastContent(chatgpt, path, () => true, START),
        path,
      ).toBe(false);
  });
});

describe("ChatGPT's home screen", () => {
  const removed = () =>
    chatgpt.surfaces
      .flatMap((surface) => (surface.kind === "remove" ? [surface.match] : []))
      .flatMap((match) => [...document.querySelectorAll(match)]);

  it("doesn't render the personalised suggestions in Guest mode", () => {
    document.body.innerHTML = fixture("home");
    expect(removed()).toContain(document.querySelector("[data-suggestions]"));
  });

  it("never hides the message box, whatever sits next to it", () => {
    document.body.innerHTML = fixture("home");
    const box = document.querySelector("[contenteditable]");
    for (const element of removed()) expect(element.contains(box)).toBe(false);
  });
});
