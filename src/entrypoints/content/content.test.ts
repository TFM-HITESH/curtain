// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"enableIframePageLoading":true}}
import { createGuestState, defaultPrefs, startSession } from "@/core";
import { defineSite } from "@/engine";
import {
  messages,
  writeState,
  type ActionResult,
  type CurtainMessages,
} from "@/platform";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { startContent, type Content } from "./content";

const site = defineSite({
  id: "claude",
  hosts: ["claude.ai"],
  title: "Claude",
  routes: { newChat: /^\/new$/, chat: /^\/chat\/([^/]+)/ },
  surfaces: [
    {
      kind: "filter",
      id: "chats",
      item: "a[data-chat-row]",
      itemKind: "chat",
      idFrom: { href: /\/chat\/([^/?#]+)/ },
    },
  ],
});
const registry = [site];

let content: Content | undefined;

beforeEach(() => {
  fakeBrowser.reset();
});

afterEach(() => {
  content?.stop();
  content = undefined;
  vi.restoreAllMocks();
});

/** Lets every pending promise settle. */
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function mode() {
  return document.documentElement.getAttribute("data-curtain");
}

describe("startContent", () => {
  it("does nothing on unsupported sites", () => {
    content = startContent({ hostname: "example.com", registry });
    expect(content).toBeUndefined();
    expect(mode()).toBeNull();
  });

  it("hides straight away, before storage answers", () => {
    content = startContent({ hostname: "claude.ai", registry });
    expect(mode()).toBe("pending");
  });

  it("switches to off once storage says Guest mode is off", async () => {
    content = startContent({ hostname: "claude.ai", registry });
    await vi.waitFor(() => {
      expect(mode()).toBe("off");
    });
  });

  it("switches to guest once storage says Guest mode is on", async () => {
    await writeState({ guest: createGuestState(Date.now()) });
    content = startContent({ hostname: "claude.ai", registry });
    await vi.waitFor(() => {
      expect(mode()).toBe("guest");
    });
  });

  it("follows Guest mode as it changes", async () => {
    content = startContent({ hostname: "claude.ai", registry });
    await vi.waitFor(() => {
      expect(mode()).toBe("off");
    });
    await writeState({ guest: createGuestState(Date.now()) });
    expect(mode()).toBe("guest");
    await writeState({ guest: null });
    expect(mode()).toBe("off");
  });

  it("ignores changes to other keys", async () => {
    const started = startContent({ hostname: "claude.ai", registry });
    content = started;
    await vi.waitFor(() => {
      expect(mode()).toBe("off");
    });
    started?.concealer.setMode("guest");
    await writeState({ lockout: { failures: 1, until: 0 } });
    expect(mode()).toBe("guest");
  });

  it("doesn't let a slow first read undo a newer change", async () => {
    let finishRead: (value: Record<string, unknown>) => void = () => undefined;
    const slowRead = new Promise<Record<string, unknown>>((resolve) => {
      finishRead = resolve;
    });
    // `get` is overloaded, so the mock needs a cast to its promise form.
    const get = vi
      .spyOn(fakeBrowser.storage.local, "get")
      .mockReturnValueOnce(slowRead as never);
    content = startContent({ hostname: "claude.ai", registry });
    expect(get).toHaveBeenCalledOnce();
    await writeState({ guest: createGuestState(Date.now()) });
    expect(mode()).toBe("guest");

    // The first read finishes late, with the state from before the change.
    finishRead({});
    await settle();
    expect(mode()).toBe("guest");
  });

  it("waits for Guest mode's state before acting on marks", async () => {
    let finishRead: (value: Record<string, unknown>) => void = () => undefined;
    const slowRead = new Promise<Record<string, unknown>>((resolve) => {
      finishRead = resolve;
    });
    vi.spyOn(fakeBrowser.storage.local, "get").mockReturnValueOnce(
      slowRead as never,
    );
    content = startContent({ hostname: "claude.ai", registry });
    await writeState({ marks: { chatgpt: [], claude: ["a"], gemini: [] } });
    expect(mode()).toBe("pending");
    finishRead({});
    await settle();
    expect(mode()).toBe("off");
  });

  it("stays hidden if storage can't be read", async () => {
    const get = vi
      .spyOn(fakeBrowser.storage.local, "get")
      .mockRejectedValueOnce(new Error("unavailable"));
    content = startContent({ hostname: "claude.ai", registry });
    await settle();
    expect(get).toHaveBeenCalledOnce();
    expect(mode()).toBe("pending");
  });

  describe("with a sidebar", () => {
    beforeEach(() => {
      document.body.innerHTML = `
        <a data-chat-row href="/chat/session" id="session"></a>
        <a data-chat-row href="/chat/old" id="old"></a>
      `;
    });

    function shown(id: string) {
      return (
        document.getElementById(id)?.hasAttribute("data-curtain-ok") ?? false
      );
    }

    it("reveals only session chats once Guest mode is on", async () => {
      await writeState({
        guest: startSession(Date.now(), { site: "claude", chatId: "session" }),
      });
      content = startContent({ hostname: "claude.ai", registry });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      expect(shown("session")).toBe(true);
      expect(shown("old")).toBe(false);
    });

    it("shows a chat once it's marked", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      content = startContent({ hostname: "claude.ai", registry });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      expect(shown("old")).toBe(false);
      await writeState({
        marks: { chatgpt: [], claude: ["old"], gemini: [] },
      });
      expect(shown("old")).toBe(true);
    });

    it("stops deciding when Guest mode turns off", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      content = startContent({ hostname: "claude.ai", registry });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      await writeState({ guest: null });
      expect(mode()).toBe("off");
    });
  });

  describe("chats created in this tab", () => {
    type Created = CurtainMessages["session/chat-created"]["request"];

    function fakeNavigation(pathname: string) {
      const location = { pathname };
      const navigation = new EventTarget();
      return {
        win: { location, navigation } as unknown as Window,
        go(path: string, navigationType: string) {
          location.pathname = path;
          navigation.dispatchEvent(
            Object.assign(new Event("currententrychange"), { navigationType }),
          );
        },
      };
    }

    function captureCreated() {
      const created: Created[] = [];
      messages.handle({
        "session/chat-created": (request) => {
          created.push(request);
          return { ok: true };
        },
      });
      return created;
    }

    async function startOn(path: string) {
      const nav = fakeNavigation(path);
      content = startContent({
        hostname: "claude.ai",
        registry,
        navigation: { win: nav.win },
      });
      await vi.waitFor(() => {
        expect(mode()).not.toBe("pending");
      });
      return nav;
    }

    it("are reported while Guest mode is on", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      const created = captureCreated();
      const nav = await startOn("/new");
      nav.go("/chat/abc", "push");
      await vi.waitFor(() => {
        expect(created).toEqual([
          { site: "claude", chatId: "abc", serverTime: null },
        ]);
      });
    });

    it("aren't reported while Guest mode is off", async () => {
      const created = captureCreated();
      const nav = await startOn("/new");
      nav.go("/chat/abc", "push");
      await settle();
      expect(created).toEqual([]);
    });

    it("don't include chats opened by going back", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      const created = captureCreated();
      const nav = await startOn("/new");
      nav.go("/chat/old", "traverse");
      await settle();
      expect(created).toEqual([]);
    });

    it("fail quietly if the worker can't be reached", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      const nav = await startOn("/new");
      nav.go("/chat/abc", "push");
      await settle();
      expect(mode()).toBe("guest");
    });
  });

  describe("when something fails", () => {
    type Report = CurtainMessages["health/report"]["request"];

    function captureReports() {
      const reports: Report[] = [];
      messages.handle({
        "health/report": (request) => {
          reports.push(request);
          return { ok: true };
        },
      });
      return reports;
    }

    it("stops only the feature that failed and records it", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      const reports = captureReports();
      content = startContent({
        hostname: "claude.ai",
        registry,
        watcher: {
          schedule: () => {
            throw new Error("site changed");
          },
        },
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      document.body.insertAdjacentHTML(
        "beforeend",
        '<a data-chat-row href="/chat/late"></a>',
      );
      await vi.waitFor(() => {
        expect(reports.at(-1)?.failures).toEqual(["list-watcher"]);
      });
      expect(content?.guard.failed("list-watcher")).toBe(true);
      expect(mode()).toBe("guest");
    });

    it("goes back to hiding if it can't follow Guest mode", async () => {
      const broken = defineSite({
        ...site,
        surfaces: [
          {
            kind: "filter",
            id: "chats",
            item: "[data-chat-row",
            itemKind: "chat",
            idFrom: { href: /\/chat\/(\w+)/ },
          },
        ],
      });
      await writeState({ guest: createGuestState(Date.now()) });
      const reports = captureReports();
      content = startContent({ hostname: "claude.ai", registry: [broken] });
      await vi.waitFor(() => {
        expect(reports.at(-1)?.failures).toEqual(["render"]);
      });
      expect(mode()).toBe("pending");
    });
  });

  describe("site health", () => {
    it("reports anchors that are missing after the page loads", async () => {
      const withAnchors = defineSite({
        ...site,
        anchors: [
          { id: "sidebar", selector: "nav[data-sidebar]" },
          { id: "composer", selector: "[data-composer]" },
        ],
      });
      document.body.innerHTML = "<nav data-sidebar></nav>";
      const reports: CurtainMessages["health/report"]["request"][] = [];
      messages.handle({
        "health/report": (request) => {
          reports.push(request);
          return { ok: true };
        },
      });
      content = startContent({
        hostname: "claude.ai",
        registry: [withAnchors],
        health: { delayMs: 0, path: () => "/new" },
      });
      await vi.waitFor(() => {
        expect(reports).toEqual([
          { site: "claude", missing: ["composer"], failures: [] },
        ]);
      });
    });

    it("doesn't mind if the report can't be delivered", async () => {
      content = startContent({
        hostname: "claude.ai",
        registry,
        health: { delayMs: 0 },
      });
      await settle();
      await settle();
      expect(mode()).not.toBeNull();
    });
  });

  describe("tab title", () => {
    function onPath(pathname: string) {
      const location = { pathname };
      const navigation = new EventTarget();
      return {
        win: { location, navigation } as unknown as Window,
        go(path: string) {
          location.pathname = path;
          navigation.dispatchEvent(
            Object.assign(new Event("currententrychange"), {
              navigationType: "push",
            }),
          );
        },
      };
    }

    beforeEach(() => {
      document.title = "Trip plans - Claude";
    });

    it("is neutral on a chat page before Guest mode's state is known", () => {
      content = startContent({
        hostname: "claude.ai",
        registry,
        navigation: { win: onPath("/chat/old").win },
      });
      expect(document.title).toBe("Claude");
    });

    it("stays neutral on a past chat in Guest mode", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      content = startContent({
        hostname: "claude.ai",
        registry,
        navigation: { win: onPath("/chat/old").win },
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      expect(document.title).toBe("Claude");
    });

    it("comes back on a session chat", async () => {
      await writeState({
        guest: startSession(Date.now(), { site: "claude", chatId: "mine" }),
      });
      content = startContent({
        hostname: "claude.ai",
        registry,
        navigation: { win: onPath("/chat/mine").win },
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      expect(document.title).toBe("Trip plans - Claude");
    });

    it("follows navigation between chats", async () => {
      await writeState({
        guest: startSession(Date.now(), { site: "claude", chatId: "mine" }),
      });
      const nav = onPath("/chat/mine");
      content = startContent({
        hostname: "claude.ai",
        registry,
        navigation: { win: nav.win },
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      nav.go("/chat/old");
      expect(document.title).toBe("Claude");
      nav.go("/new");
      expect(document.title).toBe("Trip plans - Claude");
    });

    it("isn't touched while Guest mode is off", async () => {
      content = startContent({
        hostname: "claude.ai",
        registry,
        navigation: { win: onPath("/chat/old").win },
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
      expect(document.title).toBe("Trip plans - Claude");
    });
  });

  describe("settings a guest may not open", () => {
    const withSettings = defineSite({
      ...site,
      routes: {
        ...site.routes,
        settings: {
          pattern: /^\/settings\/([^/]+)/,
          allowed: ["general"],
          fallback: "/settings/general",
        },
      },
    });

    function at(pathname: string) {
      const location = { pathname };
      const navigation = new EventTarget();
      return {
        win: { location, navigation } as unknown as Window,
        go(path: string) {
          location.pathname = path;
          navigation.dispatchEvent(
            Object.assign(new Event("currententrychange"), {
              navigationType: "push",
            }),
          );
        },
      };
    }

    it("go to an allowed section in Guest mode, without a new history entry", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      const redirect = vi.fn();
      const nav = at("/settings/account");
      content = startContent({
        hostname: "claude.ai",
        registry: [withSettings],
        navigation: { win: nav.win },
        redirect,
      });
      await vi.waitFor(() => {
        expect(redirect).toHaveBeenCalledWith("/settings/general");
      });
      // The page counts as past content until it's gone, so it stays hidden.
      expect(document.documentElement.hasAttribute("data-curtain-past")).toBe(
        true,
      );

      redirect.mockClear();
      nav.go("/settings/general");
      expect(redirect).not.toHaveBeenCalled();
    });

    it("are left alone while Guest mode is off", async () => {
      const redirect = vi.fn();
      content = startContent({
        hostname: "claude.ai",
        registry: [withSettings],
        navigation: { win: at("/settings/account").win },
        redirect,
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
      expect(redirect).not.toHaveBeenCalled();
      expect(document.documentElement.hasAttribute("data-curtain-past")).toBe(
        false,
      );
    });
  });

  describe("cover", () => {
    const covered = defineSite({
      ...site,
      cover: { target: "main[data-thread]", newChatHref: "/new" },
    });

    function at(pathname: string) {
      const location = { pathname };
      const navigation = new EventTarget();
      return {
        win: { location, navigation } as unknown as Window,
        go(path: string) {
          location.pathname = path;
          navigation.dispatchEvent(
            Object.assign(new Event("currententrychange"), {
              navigationType: "push",
            }),
          );
        },
      };
    }

    function coverShown() {
      return document.querySelector("[data-curtain-cover]") !== null;
    }

    beforeEach(() => {
      document.body.innerHTML = "<main data-thread><p>Old chat</p></main>";
    });

    it("names a past project's page as a page", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      content = startContent({
        hostname: "claude.ai",
        registry: [
          defineSite({
            ...covered,
            routes: { ...covered.routes, project: /^\/project\/([^/]+)/ },
          }),
        ],
        navigation: { win: at("/project/old").win },
      });
      await vi.waitFor(() => {
        expect(
          document.querySelector("[data-curtain-cover] h2")?.textContent,
        ).toBe("This page is hidden");
      });
    });

    it("covers a past chat as soon as the page loads", () => {
      content = startContent({
        hostname: "claude.ai",
        registry: [covered],
        navigation: { win: at("/chat/old").win },
      });
      expect(coverShown()).toBe(true);
    });

    it("comes off a session chat and when Guest mode turns off", async () => {
      await writeState({
        guest: startSession(Date.now(), { site: "claude", chatId: "mine" }),
      });
      const nav = at("/chat/old");
      content = startContent({
        hostname: "claude.ai",
        registry: [covered],
        navigation: { win: nav.win },
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      expect(coverShown()).toBe(true);
      nav.go("/chat/mine");
      expect(coverShown()).toBe(false);
      nav.go("/chat/old");
      expect(coverShown()).toBe(true);

      await writeState({ guest: null });
      expect(coverShown()).toBe(false);
    });

    it("starts a new chat and exits Guest mode from its buttons", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      const turnOff = vi.fn(() => ({ ok: true as const }));
      messages.handle({ "guest/turn-off": turnOff });
      const navigate = vi.fn();
      content = startContent({
        hostname: "claude.ai",
        registry: [covered],
        navigation: { win: at("/chat/old").win },
        navigate,
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      const [newChat, exit] = document.querySelectorAll<HTMLButtonElement>(
        "[data-curtain-cover] button",
      );
      newChat?.click();
      expect(navigate).toHaveBeenCalledWith("/new");
      exit?.click();
      await vi.waitFor(() => {
        expect(turnOff).toHaveBeenCalledOnce();
      });
    });

    it("isn't used on sites without one", () => {
      content = startContent({
        hostname: "claude.ai",
        registry,
        navigation: { win: at("/chat/old").win },
      });
      expect(coverShown()).toBe(false);
    });
  });

  describe("site menu", () => {
    const withMenu = defineSite({
      ...site,
      menus: [
        {
          id: "user",
          menu: "[role=menu]",
          template: "[role=menuitem][data-kind=settings]",
        },
      ],
    });

    function at(pathname: string) {
      return {
        win: {
          location: { pathname },
          navigation: new EventTarget(),
        } as unknown as Window,
      };
    }

    function menuItem() {
      return document.querySelector<HTMLElement>("[data-curtain-menu-item]");
    }

    beforeEach(() => {
      document.body.innerHTML = `
        <div role="menu">
          <div role="menuitem" data-kind="settings"><svg></svg><span>Settings</span></div>
        </div>`;
    });

    it("offers Guest mode while it's off, and turns it on", async () => {
      const turnOn = vi.fn(() => ({ ok: true as const }));
      messages.handle({ "guest/turn-on": turnOn });
      content = startContent({
        hostname: "claude.ai",
        registry: [withMenu],
        navigation: at("/chat/abc"),
      });
      await vi.waitFor(() => {
        expect(menuItem()?.textContent).toBe("Guest mode");
      });
      menuItem()?.click();
      await vi.waitFor(() => {
        expect(turnOn).toHaveBeenCalledWith(
          { openChat: { site: "claude", chatId: "abc" } },
          expect.anything(),
        );
      });
    });

    it("turns on without an open chat from other pages", async () => {
      const turnOn = vi.fn(() => ({ ok: true as const }));
      messages.handle({ "guest/turn-on": turnOn });
      content = startContent({
        hostname: "claude.ai",
        registry: [withMenu],
        navigation: at("/new"),
      });
      await vi.waitFor(() => {
        expect(menuItem()).not.toBeNull();
      });
      menuItem()?.click();
      await vi.waitFor(() => {
        expect(turnOn).toHaveBeenCalledWith({}, expect.anything());
      });
    });

    it("explains Guest mode the first time it's turned on", async () => {
      messages.handle({
        "guest/turn-on": () => ({
          ok: false as const,
          reason: "intro-required" as const,
        }),
      });
      content = startContent({
        hostname: "claude.ai",
        registry: [withMenu],
        navigation: at("/chat/abc"),
        pinPage: () => "about:blank",
      });
      await vi.waitFor(() => {
        expect(menuItem()).not.toBeNull();
      });
      menuItem()?.click();
      const frame = () =>
        document.querySelector<HTMLIFrameElement>(
          "iframe[data-curtain-pin-frame]",
        );
      await vi.waitFor(() => {
        expect(frame()).not.toBeNull();
      });
      const params = new URL(frame()?.getAttribute("src") ?? "").searchParams;
      expect(params.get("purpose")).toBe("intro");
      expect(params.get("chat")).toBe("abc");
      expect(frame()?.title).toBe("Turn on Guest mode");

      // Setting a PIN from the explanation doesn't close it.
      await writeState({
        pin: {
          algo: "PBKDF2-SHA256",
          iterations: 1,
          salt: "c2FsdA==",
          hash: "aGFzaA==",
        },
      });
      await settle();
      expect(frame()).not.toBeNull();

      // Turning on from somewhere else, like the popup, closes it.
      await writeState({ guest: createGuestState(Date.now()) });
      await vi.waitFor(() => {
        expect(frame()).toBeNull();
      });
    });

    it("offers Exit guest mode while it's on", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      const turnOff = vi.fn(() => ({ ok: true as const }));
      messages.handle({ "guest/turn-off": turnOff });
      content = startContent({
        hostname: "claude.ai",
        registry: [withMenu],
        navigation: at("/new"),
      });
      await vi.waitFor(() => {
        expect(menuItem()?.textContent).toBe("Exit guest mode");
      });
      menuItem()?.click();
      await vi.waitFor(() => {
        expect(turnOff).toHaveBeenCalledOnce();
      });
    });

    it("offers nothing until Guest mode's state is known", () => {
      content = startContent({
        hostname: "claude.ai",
        registry: [withMenu],
        navigation: at("/new"),
      });
      expect(menuItem()).toBeNull();
    });

    it("reports a menu that has changed, once", async () => {
      const reports: CurtainMessages["health/report"]["request"][] = [];
      messages.handle({
        "health/report": (request) => {
          reports.push(request);
          return { ok: true };
        },
      });
      document.body.innerHTML =
        '<div role="menu"><div role="menuitem">Changed</div></div>';
      content = startContent({
        hostname: "claude.ai",
        registry: [withMenu],
        navigation: at("/new"),
      });
      await vi.waitFor(() => {
        expect(reports.at(-1)?.missing).toEqual(["menu:user"]);
      });
      document.body.insertAdjacentHTML("beforeend", "<p>more</p>");
      await settle();
      expect(reports.filter((r) => r.missing.length > 0)).toHaveLength(1);
    });
  });

  describe("chat menus and marks", () => {
    const withChatMenu = defineSite({
      ...site,
      menus: [
        {
          id: "chat",
          menu: "[role=menu]",
          template: "[role=menuitem]",
          chat: { item: "[data-row]", idFrom: { attribute: "data-row" } },
        },
      ],
      marker: { target: "a" },
    });

    const chatRow = () =>
      document.querySelector('a[data-chat-row][href="/chat/abc"]');
    const menuItem = () =>
      document.querySelector<HTMLElement>("[data-curtain-menu-item]");

    beforeEach(() => {
      document.body.innerHTML = `
        <a data-chat-row href="/chat/abc">Chat</a>
        <div data-row="abc">
          <div role="menu"><div role="menuitem"><svg></svg><span>Rename</span></div></div>
        </div>`;
    });

    it("offers marking a chat while Guest mode is off, and marks it", async () => {
      const setMark = vi.fn(
        async (request: CurtainMessages["marks/set"]["request"]) => {
          await writeState({
            marks: {
              chatgpt: [],
              claude: request.marked ? [request.chatId] : [],
              gemini: [],
            },
          });
          return { ok: true as const };
        },
      );
      messages.handle({ "marks/set": setMark });
      content = startContent({
        hostname: "claude.ai",
        registry: [withChatMenu],
      });
      await vi.waitFor(() => {
        expect(menuItem()?.textContent).toBe("Show in guest mode");
      });
      expect(chatRow()?.hasAttribute("data-curtain-marked")).toBe(false);

      menuItem()?.click();
      await vi.waitFor(() => {
        expect(menuItem()?.textContent).toBe("Don't show in guest mode");
      });
      expect(setMark).toHaveBeenCalledWith(
        { site: "claude", chatId: "abc", marked: true },
        expect.anything(),
      );
      expect(chatRow()?.hasAttribute("data-curtain-marked")).toBe(true);

      menuItem()?.click();
      await vi.waitFor(() => {
        expect(menuItem()?.textContent).toBe("Show in guest mode");
      });
      expect(chatRow()?.hasAttribute("data-curtain-marked")).toBe(false);
    });

    it("can't change marks, and shows no marker, while Guest mode is on", async () => {
      await writeState({
        guest: createGuestState(Date.now()),
        marks: { chatgpt: [], claude: ["abc"], gemini: [] },
      });
      content = startContent({
        hostname: "claude.ai",
        registry: [withChatMenu],
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      expect(menuItem()).toBeNull();
      expect(chatRow()?.hasAttribute("data-curtain-marked")).toBe(false);
      // The marked chat shows in the session.
      expect(chatRow()?.hasAttribute("data-curtain-ok")).toBe(true);
    });

    it("leaves a site that's turned off alone", async () => {
      await writeState({
        marks: { chatgpt: [], claude: ["abc"], gemini: [] },
        prefs: {
          ...defaultPrefs(),
          sites: { ...defaultPrefs().sites, claude: false },
        },
      });
      content = startContent({
        hostname: "claude.ai",
        registry: [withChatMenu],
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
      expect(menuItem()).toBeNull();
      expect(chatRow()?.hasAttribute("data-curtain-marked")).toBe(false);
    });
  });

  describe("PIN dialog", () => {
    const covered = defineSite({
      ...site,
      cover: { target: "main[data-thread]", newChatHref: "/new" },
    });
    const at = (pathname: string) => ({
      win: {
        location: { pathname },
        navigation: new EventTarget(),
      } as unknown as Window,
    });

    function frame() {
      return document.querySelector<HTMLIFrameElement>(
        "iframe[data-curtain-pin-frame]",
      );
    }
    function frameParams() {
      const src = frame()?.getAttribute("src") ?? "";
      return Object.fromEntries(new URL(src).searchParams);
    }
    function reveal() {
      return [
        ...document.querySelectorAll<HTMLButtonElement>(
          "[data-curtain-cover] button",
        ),
      ].find((button) => button.textContent === "Show this chat");
    }
    async function exitFromCover() {
      document
        .querySelectorAll<HTMLButtonElement>("[data-curtain-cover] button")[1]
        ?.click();
      await settle();
    }

    beforeEach(() => {
      document.body.innerHTML = "<main data-thread><p>Old chat</p></main>";
    });

    async function start(turnOff: ActionResult, pin = true) {
      const handler = vi.fn(() => turnOff);
      messages.handle({ "guest/turn-off": handler });
      await writeState({
        guest: createGuestState(Date.now()),
        pin: pin
          ? {
              algo: "PBKDF2-SHA256",
              iterations: 1,
              salt: "c2FsdA==",
              hash: "aGFzaA==",
            }
          : null,
      });
      content = startContent({
        hostname: "claude.ai",
        registry: [covered],
        navigation: at("/chat/old"),
        pinPage: () => "about:blank",
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      return handler;
    }

    it("isn't needed when no PIN is set", async () => {
      const turnOff = await start({ ok: true }, false);
      await exitFromCover();
      expect(turnOff).toHaveBeenCalledWith({}, expect.anything());
      expect(frame()).toBeNull();
      expect(reveal()?.hidden).toBe(true);
    });

    it("asks for the PIN when the worker wants it", async () => {
      await start({ ok: false, reason: "pin-required" });
      await exitFromCover();
      expect(frame()).not.toBeNull();
      expect(frame()?.title).toBe("Exit guest mode");
      expect(frameParams()).toMatchObject({ purpose: "exit", scheme: "light" });
      expect(frameParams()).not.toHaveProperty("chat");
    });

    it("asks during a lockout too, to show the countdown", async () => {
      await start({ ok: false, reason: "locked-out", retryInMs: 1000 });
      await exitFromCover();
      expect(frame()).not.toBeNull();
    });

    it("doesn't ask for other refusals or when the worker is unreachable", async () => {
      await start({ ok: false, reason: "guest-on" });
      await exitFromCover();
      expect(frame()).toBeNull();

      vi.spyOn(messages, "send").mockRejectedValue(new Error("gone"));
      await exitFromCover();
      expect(frame()).toBeNull();
    });

    it("offers Show this chat while a PIN is set, for the chat that's open", async () => {
      await start({ ok: true });
      expect(reveal()?.hidden).toBe(false);
      reveal()?.click();
      expect(frame()?.title).toBe("Show this chat");
      expect(frameParams()).toMatchObject({
        purpose: "reveal",
        site: "claude",
        chat: "old",
      });

      await writeState({ pin: null });
      expect(reveal()?.hidden).toBe(true);
    });

    it("closes the dialog when Guest mode ends some other way", async () => {
      await start({ ok: false, reason: "pin-required" });
      await exitFromCover();
      expect(frame()).not.toBeNull();
      await writeState({ guest: null });
      expect(frame()).toBeNull();
    });

    it("closes the dialog when the content script stops", async () => {
      await start({ ok: false, reason: "pin-required" });
      await exitFromCover();
      content?.stop();
      content = undefined;
      expect(frame()).toBeNull();
    });
  });

  describe("settings", () => {
    const full = defineSite({
      ...site,
      indicator: { anchor: "header [data-testid=incognito]" },
      menus: [
        {
          id: "user",
          menu: "[role=menu]",
          template: "[role=menuitem][data-kind=settings]",
        },
      ],
    });
    const pill = () => document.querySelector("[data-curtain-indicator-pill]");
    const menuItem = () => document.querySelector("[data-curtain-menu-item]");
    const off = (sites: Partial<Record<"claude", boolean>>, more = {}) => ({
      prefs: {
        ...defaultPrefs(),
        sites: { ...defaultPrefs().sites, ...sites },
        ...more,
      },
    });

    beforeEach(() => {
      document.body.innerHTML = `
        <header><button data-testid=incognito></button></header>
        <div role="menu">
          <div role="menuitem" data-kind="settings"><svg></svg><span>Settings</span></div>
        </div>`;
    });

    it("leaves a site that's turned off alone, even in Guest mode", async () => {
      const reports: unknown[] = [];
      messages.handle({
        "health/report": (request) => {
          reports.push(request);
          return { ok: true };
        },
      });
      await writeState({
        guest: createGuestState(Date.now()),
        ...off({ claude: false }),
      });
      content = startContent({
        hostname: "claude.ai",
        registry: [full],
        health: { delayMs: 0 },
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
      await settle();
      expect(pill()).toBeNull();
      expect(menuItem()).toBeNull();
      expect(reports).toEqual([]);
    });

    it("follows a site being turned off and back on", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      content = startContent({ hostname: "claude.ai", registry: [full] });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      await writeState(off({ claude: false }));
      expect(mode()).toBe("off");
      await writeState(off({}));
      expect(mode()).toBe("guest");
    });

    it("hides the pill when it's turned off", async () => {
      await writeState({
        guest: createGuestState(Date.now()),
        ...off({}, { showIndicator: false }),
      });
      content = startContent({ hostname: "claude.ai", registry: [full] });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      await settle();
      expect(pill()).toBeNull();

      await writeState(off({}));
      await vi.waitFor(() => {
        expect(pill()).not.toBeNull();
      });
    });
  });

  describe("Guest mode pill", () => {
    const withPill = defineSite({
      ...site,
      indicator: { anchor: "header [data-testid=incognito]" },
    });

    function pill() {
      return document.querySelector<HTMLElement>(
        "[data-curtain-indicator-pill]",
      );
    }

    beforeEach(() => {
      document.body.innerHTML =
        "<header><button data-testid=incognito></button></header>";
    });

    it("shows only while Guest mode is on", async () => {
      content = startContent({ hostname: "claude.ai", registry: [withPill] });
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
      expect(pill()).toBeNull();

      await writeState({ guest: createGuestState(Date.now()) });
      await vi.waitFor(() => {
        expect(pill()).not.toBeNull();
      });
      expect(pill()?.closest("header")).not.toBeNull();

      await writeState({ guest: null });
      await vi.waitFor(() => {
        expect(pill()).toBeNull();
      });
    });

    it("isn't shown before Guest mode's state is known", () => {
      content = startContent({ hostname: "claude.ai", registry: [withPill] });
      expect(pill()).toBeNull();
    });

    it("exits Guest mode from its details", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      const turnOff = vi.fn(() => ({ ok: true as const }));
      messages.handle({ "guest/turn-off": turnOff });
      content = startContent({ hostname: "claude.ai", registry: [withPill] });
      await vi.waitFor(() => {
        expect(pill()).not.toBeNull();
      });
      pill()?.click();
      document
        .querySelector<HTMLElement>("[data-curtain-indicator-details] button")
        ?.click();
      await vi.waitFor(() => {
        expect(turnOff).toHaveBeenCalledOnce();
      });
    });

    it("uses the corner chip on a site without an anchor", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      content = startContent({ hostname: "claude.ai", registry });
      await vi.waitFor(() => {
        expect(pill()).not.toBeNull();
      });
      expect(
        document.querySelector("[data-curtain-indicator-fallback]"),
      ).not.toBeNull();
    });

    it("is removed when the content script stops", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      content = startContent({ hostname: "claude.ai", registry: [withPill] });
      await vi.waitFor(() => {
        expect(pill()).not.toBeNull();
      });
      content?.stop();
      content = undefined;
      expect(pill()).toBeNull();
    });
  });

  describe("turning on", () => {
    function toast() {
      return document.querySelector<HTMLElement>("[data-curtain-toast]");
    }

    async function started() {
      content = startContent({ hostname: "claude.ai", registry });
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
    }

    it("fades, eases the pill in, and says so", async () => {
      const pictures: (() => void)[] = [];
      Object.assign(document, {
        startViewTransition: (update: () => void) => {
          pictures.push(update);
        },
      });
      await started();
      await writeState({ guest: createGuestState(Date.now()) });
      // The page stays as it is until the browser has its picture to fade.
      expect(mode()).toBe("off");
      pictures[0]?.();
      Reflect.deleteProperty(document, "startViewTransition");
      expect(mode()).toBe("guest");
      expect(toast()?.textContent).toContain("Guest mode on");
      expect(
        document.querySelector("[data-curtain-indicator-enter]"),
      ).not.toBeNull();
    });

    it("doesn't fade or say so on a page loaded in Guest mode", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      content = startContent({ hostname: "claude.ai", registry });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      expect(toast()).toBeNull();
      expect(document.querySelector("[data-curtain-indicator]")).not.toBeNull();
      expect(
        document.querySelector("[data-curtain-indicator-enter]"),
      ).toBeNull();
    });

    it("doesn't say so when a site is turned back on", async () => {
      await writeState({ guest: createGuestState(Date.now()) });
      const prefs = defaultPrefs();
      await writeState({
        prefs: { ...prefs, sites: { ...prefs.sites, claude: false } },
      });
      content = startContent({ hostname: "claude.ai", registry });
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
      await writeState({ prefs });
      expect(mode()).toBe("guest");
      expect(toast()).toBeNull();
    });

    it("says so only in the tab in front", async () => {
      vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
      await started();
      await writeState({ guest: createGuestState(Date.now()) });
      expect(mode()).toBe("guest");
      expect(toast()).toBeNull();
    });

    it("exits from the toast, and takes it away on exit", async () => {
      const turnOff = vi.fn(() => ({ ok: true as const }));
      messages.handle({ "guest/turn-off": turnOff });
      await started();
      await writeState({ guest: createGuestState(Date.now()) });
      toast()?.querySelector("button")?.click();
      await vi.waitFor(() => {
        expect(turnOff).toHaveBeenCalledOnce();
      });
      expect(toast()).toBeNull();

      await writeState({ guest: null });
      await writeState({ guest: createGuestState(Date.now()) });
      expect(toast()).not.toBeNull();
      await writeState({ guest: null });
      expect(toast()).toBeNull();
    });

    it("goes away by itself, and when the content script stops", async () => {
      content = startContent({
        hostname: "claude.ai",
        registry,
        toast: { durationMs: 10 },
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
      await writeState({ guest: createGuestState(Date.now()) });
      expect(toast()).not.toBeNull();
      await vi.waitFor(() => {
        expect(toast()).toBeNull();
      });

      await writeState({ guest: null });
      await writeState({ guest: createGuestState(Date.now()) });
      expect(toast()).not.toBeNull();
      content?.stop();
      content = undefined;
      expect(toast()).toBeNull();
    });
  });

  describe("creation times from the site's data", () => {
    const withData = defineSite({
      ...site,
      surfaces: [
        {
          kind: "filter",
          id: "library",
          item: "[data-file]",
          itemKind: "item",
          idFrom: { attribute: "data-file" },
        },
      ],
      data: [{ url: /\/api\/files/, createdAt: "created_at" }],
    });

    /** A page window whose messages reach the content script. */
    function pageWindow() {
      const target = new EventTarget();
      const postMessage = vi.fn();
      const win = Object.assign(target, {
        location: { pathname: "/new", origin: "https://claude.ai" },
        navigation: new EventTarget(),
        postMessage,
      });
      return {
        win: win as unknown as Window,
        postMessage,
        times(times: unknown) {
          target.dispatchEvent(
            Object.assign(new Event("message"), {
              data: { tag: "curtain-bridge", kind: "times", times },
              source: win,
              origin: "https://claude.ai",
            }),
          );
        },
      };
    }

    const shown = (id: string) =>
      document
        .querySelector(`[data-file="${id}"]`)
        ?.hasAttribute("data-curtain-ok");

    it("reveal items created in the session as their times arrive", async () => {
      const started = Date.now();
      await writeState({ guest: createGuestState(started) });
      document.body.innerHTML =
        '<div data-file="new"></div><div data-file="old"></div>';
      const page = pageWindow();
      content = startContent({
        hostname: "claude.ai",
        registry: [withData],
        navigation: { win: page.win },
        watcher: {
          schedule: (callback) => {
            callback();
          },
        },
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("guest");
      });
      expect(page.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "watch" }),
        "https://claude.ai",
      );
      expect(shown("new")).toBe(false);

      page.times([
        ["new", started + 5_000],
        ["old", started - 3_600_000],
      ]);
      expect(shown("new")).toBe(true);
      expect(shown("old")).toBe(false);
    });

    it("are kept but change nothing while Guest mode is off", async () => {
      document.body.innerHTML = '<div data-file="new"></div>';
      const page = pageWindow();
      content = startContent({
        hostname: "claude.ai",
        registry: [withData],
        navigation: { win: page.win },
      });
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
      page.times([["new", Date.now()]]);
      expect(mode()).toBe("off");
    });
  });

  describe("colour scheme", () => {
    function fakeScheme(dark: boolean) {
      const query = Object.assign(new EventTarget(), { matches: dark });
      vi.spyOn(window, "matchMedia").mockReturnValue(
        query as unknown as MediaQueryList,
      );
      return query;
    }

    function captureSchemes() {
      const reported: string[] = [];
      messages.handle({
        "appearance/color-scheme": ({ colorScheme }) => {
          reported.push(colorScheme);
          return { ok: true };
        },
      });
      return reported;
    }

    it("is reported when the page loads and when it changes", async () => {
      const query = fakeScheme(true);
      const reported = captureSchemes();
      content = startContent({ hostname: "claude.ai", registry });
      await vi.waitFor(() => {
        expect(reported).toEqual(["dark"]);
      });

      query.matches = false;
      query.dispatchEvent(new Event("change"));
      await vi.waitFor(() => {
        expect(reported).toEqual(["dark", "light"]);
      });

      content?.stop();
      content = undefined;
      query.dispatchEvent(new Event("change"));
      await settle();
      expect(reported).toEqual(["dark", "light"]);
    });

    it("doesn't matter if the report is lost", async () => {
      fakeScheme(false);
      content = startContent({ hostname: "claude.ai", registry });
      await settle();
      expect(content?.guard.failures).toEqual([]);
    });
  });
});
