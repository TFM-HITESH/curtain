// @vitest-environment happy-dom
import {
  createGuestState,
  defaultPrefs,
  defaultState,
  startSession,
} from "@/core";
import { defineSite } from "@/engine";
import { messages, readState, writeState, type ActionResult } from "@/platform";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import {
  homeModel,
  markCounts,
  openChatIn,
  reportDetails,
  settingsModel,
  startPopup,
} from "./popup";

vi.mock("@/sites", async (original) => {
  const real = await original<typeof import("@/sites")>();
  const claude = defineSite({
    id: "claude",
    hosts: ["claude.ai"],
    title: "Claude",
    routes: { newChat: /^\/new$/, chat: /^\/chat\/([^/]+)/ },
    surfaces: [],
  });
  return {
    ...real,
    siteForHost: (hostname: string) => real.siteForHost(hostname, [claude]),
    siteIdForHost: (hostname: string) => real.siteIdForHost(hostname, [claude]),
  };
});

let stopHandling: (() => void) | undefined;

beforeEach(() => {
  fakeBrowser.reset();
  // The test browser has no manifest; the footer only needs a version.
  vi.spyOn(fakeBrowser.runtime, "getManifest").mockReturnValue({
    version: "1.0.0",
  } as never);
});

afterEach(() => {
  stopHandling?.();
  stopHandling = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const url = (href: string) => Promise.resolve(new URL(href));
const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (node) =>
      node.textContent === name || node.getAttribute("aria-label") === name,
  );
const screen = () =>
  document.querySelector("[data-screen]")?.getAttribute("data-screen");
const mode = () =>
  document.querySelector("[data-screen]")?.getAttribute("data-mode");

/** Clicks a link without following it, so the test stays offline. */
function openLink(link: Element | undefined) {
  link?.addEventListener(
    "click",
    (event) => {
      event.preventDefault();
    },
    { once: true },
  );
  link?.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true }),
  );
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function type(pin: string) {
  for (const char of pin) {
    const input = document.activeElement as HTMLInputElement;
    input.value = char;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

describe("homeModel", () => {
  it("counts the session's chats on every site while on", () => {
    let guest = startSession(1000, { site: "claude", chatId: "a" });
    guest = {
      ...guest,
      session: {
        ...guest.session,
        gemini: { ...guest.session.gemini, chats: ["b", "c"] },
      },
    };
    expect(homeModel({ ...defaultState(), guest }, null)).toEqual({
      kind: "on",
      startedAt: 1000,
      chats: 3,
    });
  });

  it("names the chat site in the tab and how each site is doing", () => {
    const state = defaultState();
    const model = homeModel(
      {
        ...state,
        health: {
          ...state.health,
          gemini: { missing: [], failures: ["render"], checkedAt: 1 },
          chatgpt: { missing: ["sidebar"], failures: [], checkedAt: 1 },
        },
      },
      new URL("https://claude.ai/chat/abc"),
    );
    expect(model).toEqual({
      kind: "off",
      current: { site: "claude" },
      healthy: { chatgpt: false, claude: true, gemini: false },
      marks: { chatgpt: 0, claude: 0, gemini: 0 },
      whatsNew: false,
    });
  });

  it("knows the sites before their definitions exist", () => {
    const model = homeModel(
      defaultState(),
      new URL("https://gemini.google.com/app"),
    );
    expect(model.kind === "off" && model.current?.site).toBe("gemini");
  });

  it("has no current site elsewhere", () => {
    for (const tab of [null, new URL("https://example.com/")]) {
      const model = homeModel(defaultState(), tab);
      expect(model.kind === "off" && model.current).toBeNull();
    }
  });
});

describe("openChatIn", () => {
  it("reads the chat open in a supported site's tab", () => {
    expect(openChatIn(new URL("https://claude.ai/chat/abc"))).toEqual({
      site: "claude",
      chatId: "abc",
    });
  });

  it("finds nothing on other pages", () => {
    expect(openChatIn(null)).toBeUndefined();
    expect(openChatIn(new URL("https://claude.ai/new"))).toBeUndefined();
    expect(openChatIn(new URL("https://example.com/chat/abc"))).toBeUndefined();
  });
});

describe("startPopup", () => {
  it("turns Guest mode on with the open chat, then shows it's on", async () => {
    const turnOn = vi.fn(async (): Promise<ActionResult> => {
      await writeState({
        guest: startSession(Date.now(), { site: "claude", chatId: "abc" }),
      });
      return { ok: true };
    });
    stopHandling = messages.handle({ "guest/turn-on": turnOn });
    await startPopup({ activeUrl: () => url("https://claude.ai/chat/abc") });
    expect(mode()).toBe("off");

    document.querySelector<HTMLButtonElement>("[role=switch]")?.click();
    await vi.waitFor(() => {
      expect(mode()).toBe("on");
    });
    expect(turnOn).toHaveBeenCalledWith(
      { openChat: { site: "claude", chatId: "abc" } },
      expect.anything(),
    );
  });

  it("turns on without a chat away from the chat sites", async () => {
    const turnOn = vi.fn((): ActionResult => ({ ok: true }));
    stopHandling = messages.handle({ "guest/turn-on": turnOn });
    await startPopup({ activeUrl: () => Promise.reject(new Error("no tab")) });
    button("Turn on Guest mode")?.click();
    await settle();
    expect(turnOn).toHaveBeenCalledWith({}, expect.anything());
  });

  describe("the first turn-on", () => {
    const firstTime = (): ActionResult => ({
      ok: false,
      reason: "intro-required",
    });

    it("explains Guest mode, then turns it on with the open chat", async () => {
      const turnOn = vi.fn(async ({ introduced }: { introduced?: boolean }) => {
        if (!introduced) return firstTime();
        await writeState({ guest: createGuestState(Date.now()) });
        return { ok: true as const };
      });
      stopHandling = messages.handle({ "guest/turn-on": turnOn });
      await startPopup({ activeUrl: () => url("https://claude.ai/chat/abc") });
      document.querySelector<HTMLButtonElement>("[role=switch]")?.click();
      await vi.waitFor(() => {
        expect(document.querySelector("[data-intro]")).not.toBeNull();
      });
      expect(document.querySelector("h2")?.textContent).toBe(
        "Turn on Guest mode",
      );
      expect(document.activeElement?.textContent).toBe("Turn on");

      button("Turn on")?.click();
      await vi.waitFor(() => {
        expect(mode()).toBe("on");
      });
      expect(turnOn).toHaveBeenLastCalledWith(
        { openChat: { site: "claude", chatId: "abc" }, introduced: true },
        expect.anything(),
      );
    });

    it("stays open while a PIN is set from it", async () => {
      stopHandling = messages.handle({
        "guest/turn-on": firstTime,
        "pin/set": async () => {
          await writeState({
            pin: {
              algo: "PBKDF2-SHA256",
              iterations: 1,
              salt: "c2FsdA==",
              hash: "aGFzaA==",
            },
          });
          return { ok: true };
        },
      });
      await startPopup({ activeUrl: () => Promise.resolve(null) });
      button("Turn on Guest mode")?.click();
      await vi.waitFor(() => {
        expect(button("Set a PIN")).toBeDefined();
      });
      button("Set a PIN")?.click();
      for (let step = 0; step < 2; step++) {
        type("1234");
        await settle();
      }
      await vi.waitFor(() => {
        expect(document.querySelector("[data-intro-pin]")?.textContent).toBe(
          "PIN set. Only you can exit.",
        );
      });
    });

    it("goes back home on Cancel or Back, with Guest mode off", async () => {
      stopHandling = messages.handle({ "guest/turn-on": firstTime });
      await startPopup({ activeUrl: () => Promise.resolve(null) });
      for (const label of ["Cancel", "Back"]) {
        button("Turn on Guest mode")?.click();
        await vi.waitFor(() => {
          expect(document.querySelector("[data-intro]")).not.toBeNull();
        });
        button(label)?.click();
        expect(document.querySelector("[data-intro]")).toBeNull();
        expect(mode()).toBe("off");
      }
    });
  });

  it("ignores a worker that can't be reached", async () => {
    vi.spyOn(messages, "send").mockRejectedValue(new Error("gone"));
    await startPopup({ activeUrl: () => Promise.resolve(null) });
    button("Turn on Guest mode")?.click();
    await settle();
    expect(mode()).toBe("off");
  });

  describe("exiting", () => {
    beforeEach(async () => {
      await writeState({ guest: createGuestState(Date.now()) });
    });

    it("exits straight away without a PIN", async () => {
      stopHandling = messages.handle({
        "guest/turn-off": async () => {
          await writeState({ guest: null });
          return { ok: true };
        },
      });
      await startPopup({ activeUrl: () => Promise.resolve(null) });
      expect(mode()).toBe("on");
      button("Exit Guest mode")?.click();
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
    });

    it("asks for the PIN, and goes back on Back", async () => {
      const turnOff = vi.fn(
        async ({ pin }: { pin?: string }): Promise<ActionResult> => {
          if (pin === undefined) return { ok: false, reason: "pin-required" };
          if (pin !== "1234")
            return { ok: false, reason: "wrong-pin", attemptsLeft: 4 };
          await writeState({ guest: null });
          return { ok: true };
        },
      );
      stopHandling = messages.handle({ "guest/turn-off": turnOff });
      await startPopup({ activeUrl: () => Promise.resolve(null) });

      button("Exit Guest mode")?.click();
      await vi.waitFor(() => {
        expect(screen()).toBe("pin");
      });
      expect(document.activeElement?.getAttribute("aria-label")).toBe(
        "Digit 1",
      );

      button("Back")?.click();
      expect(screen()).toBe("home");
      expect(mode()).toBe("on");

      button("Exit Guest mode")?.click();
      await vi.waitFor(() => {
        expect(screen()).toBe("pin");
      });
      type("9999");
      await vi.waitFor(() => {
        expect(document.querySelector("[role=alert]")?.textContent).toContain(
          "4 tries left",
        );
      });
      type("1234");
      await vi.waitFor(() => {
        expect(mode()).toBe("off");
      });
    });

    it("shows the lockout", async () => {
      stopHandling = messages.handle({
        "guest/turn-off": () => ({
          ok: false,
          reason: "locked-out",
          retryInMs: 24_000,
        }),
      });
      await startPopup({
        activeUrl: () => Promise.resolve(null),
        now: () => 0,
      });
      button("Exit Guest mode")?.click();
      await vi.waitFor(() => {
        expect(document.querySelector("[data-pin-title]")?.textContent).toBe(
          "Too many tries",
        );
      });
    });

    it("stays put if the worker can't be reached", async () => {
      vi.spyOn(messages, "send").mockRejectedValue(new Error("gone"));
      await startPopup({ activeUrl: () => Promise.resolve(null) });
      button("Exit Guest mode")?.click();
      await settle();
      expect(mode()).toBe("on");
    });

    it("stays put for other refusals", async () => {
      stopHandling = messages.handle({
        "guest/turn-off": () => ({ ok: false, reason: "guest-on" }),
      });
      await startPopup({ activeUrl: () => Promise.resolve(null) });
      button("Exit Guest mode")?.click();
      await settle();
      expect(screen()).toBe("home");
      expect(mode()).toBe("on");
    });

    it("leaves the PIN screen when Guest mode ends elsewhere", async () => {
      stopHandling = messages.handle({
        "guest/turn-off": () => ({ ok: false, reason: "pin-required" }),
      });
      await startPopup({ activeUrl: () => Promise.resolve(null) });
      button("Exit Guest mode")?.click();
      await vi.waitFor(() => {
        expect(screen()).toBe("pin");
      });
      // Other changes don't interrupt it.
      await writeState({ health: defaultState().health });
      expect(screen()).toBe("pin");
      await writeState({
        prefs: { ...defaultPrefs(), onboarded: true },
      });
      expect(screen()).toBe("pin");

      await writeState({ guest: null });
      expect(screen()).toBe("home");
      expect(mode()).toBe("off");
    });
  });

  it("updates when a site's health changes", async () => {
    await startPopup({ activeUrl: () => url("https://claude.ai/") });
    expect(document.querySelector("[data-notice]")).toBeNull();
    const { health } = defaultState();
    await writeState({
      health: {
        ...health,
        claude: { missing: ["sidebar"], failures: [], checkedAt: 1 },
      },
    });
    expect(document.querySelector("[data-notice]")).not.toBeNull();
  });

  it("clears the dot when What's new is opened", async () => {
    const set = vi.fn(async (request: object): Promise<ActionResult> => {
      const { prefs } = await readState();
      await writeState({ prefs: { ...prefs, ...request } });
      return { ok: true };
    });
    stopHandling = messages.handle({ "prefs/set": set });
    await writeState({ prefs: { ...defaultPrefs(), whatsNew: true } });
    await startPopup({ activeUrl: () => url("https://claude.ai/") });
    expect(document.querySelector("[data-news-dot]")).not.toBeNull();

    const whatsNew = () =>
      [...document.querySelectorAll("[role=menuitem]")].find((item) =>
        item.textContent.startsWith("What's new"),
      );
    openLink(whatsNew());
    await vi.waitFor(() => {
      expect(document.querySelector("[data-news-dot]")).toBeNull();
    });
    expect(set).toHaveBeenCalledWith({ whatsNew: false }, expect.anything());

    // Once it's gone, opening it again writes nothing.
    openLink(whatsNew());
    await settle();
    expect(set).toHaveBeenCalledOnce();
  });

  it("passes a time format through", async () => {
    await writeState({ guest: createGuestState(0) });
    await startPopup({
      activeUrl: () => Promise.resolve(null),
      formatTime: () => "noon",
    });
    expect(document.querySelector("[data-status-detail]")?.textContent).toBe(
      "Since noon",
    );
  });
});

describe("settingsModel", () => {
  it("reads the settings and counts marks on every site", () => {
    const state = defaultState();
    expect(
      settingsModel({
        ...state,
        marks: { chatgpt: ["a"], claude: ["b", "c"], gemini: [] },
      }),
    ).toEqual({
      pinSet: false,
      sites: { chatgpt: true, claude: true, gemini: true },
      showIndicator: true,
      theme: "system",
      marks: 3,
    });
  });
});

describe("settings", () => {
  const PIN = {
    algo: "PBKDF2-SHA256",
    iterations: 1,
    salt: "c2FsdA==",
    hash: "aGFzaA==",
  } as const;
  const title = () => document.querySelector("h1")?.textContent;
  const dialogTitle = () =>
    document.querySelector("[data-pin-title]")?.textContent;
  const alert = () => document.querySelector("[role=alert]")?.textContent;

  async function openSettings(options: Parameters<typeof startPopup>[0] = {}) {
    await startPopup({ activeUrl: () => Promise.resolve(null), ...options });
    button("Settings")?.click();
    expect(screen()).toBe("settings");
  }

  it("goes back home", async () => {
    await openSettings();
    button("Back")?.click();
    expect(screen()).toBe("home");
  });

  it("sends each setting to the worker and redraws from storage", async () => {
    const set = vi.fn(async (request: object): Promise<ActionResult> => {
      const { prefs } = await readState();
      await writeState({ prefs: { ...prefs, ...request } });
      return { ok: true };
    });
    const clear = vi.fn((): ActionResult => ({ ok: true }));
    stopHandling = messages.handle({ "prefs/set": set, "marks/clear": clear });
    await writeState({ marks: { chatgpt: ["a"], claude: [], gemini: [] } });
    await openSettings();

    button("Gemini")?.click();
    await vi.waitFor(() => {
      expect(set).toHaveBeenLastCalledWith(
        { sites: { gemini: false } },
        expect.anything(),
      );
    });
    document
      .querySelector<HTMLButtonElement>("[aria-labelledby=curtain-pill-label]")
      ?.click();
    await vi.waitFor(() => {
      expect(set).toHaveBeenLastCalledWith(
        { showIndicator: false },
        expect.anything(),
      );
    });
    button("Dark")?.click();
    await vi.waitFor(() => {
      expect(set).toHaveBeenLastCalledWith(
        { theme: "dark" },
        expect.anything(),
      );
    });
    await vi.waitFor(() => {
      expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    });
    expect(screen()).toBe("settings");

    button("Clear all")?.click();
    button("Clear all?")?.click();
    await settle();
    expect(clear).toHaveBeenCalledWith({}, expect.anything());
    await writeState({ prefs: defaultPrefs() });
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("keeps focus on the control that was used when it redraws", async () => {
    await openSettings();
    const claude = button("Claude");
    claude?.focus();
    await writeState({ prefs: { ...defaultPrefs(), showIndicator: false } });
    expect(button("Claude")).not.toBe(claude);
    expect(document.activeElement).toBe(button("Claude"));
  });

  it("goes home if Guest mode turns on meanwhile", async () => {
    await openSettings();
    await writeState({ guest: createGuestState(Date.now()) });
    expect(screen()).toBe("home");
    expect(mode()).toBe("on");
  });

  it("sets a PIN after asking for it twice", async () => {
    const set = vi.fn(async (): Promise<ActionResult> => {
      await writeState({ pin: PIN });
      return { ok: true };
    });
    stopHandling = messages.handle({ "pin/set": set });
    await openSettings();
    button("Set a PIN")?.click();
    expect(screen()).toBe("pin");
    expect(title()).toBe("Set a PIN");
    expect(dialogTitle()).toBe("Choose a PIN");

    type("1111");
    await vi.waitFor(() => {
      expect(dialogTitle()).toBe("Enter it again");
    });
    type("2222");
    await vi.waitFor(() => {
      expect(alert()).toBe("Those didn't match. Try again.");
    });
    expect(dialogTitle()).toBe("Choose a PIN");
    expect(set).not.toHaveBeenCalled();

    type("1234");
    await vi.waitFor(() => {
      expect(dialogTitle()).toBe("Enter it again");
    });
    type("1234");
    await vi.waitFor(() => {
      expect(screen()).toBe("settings");
    });
    expect(set).toHaveBeenCalledWith({ pin: "1234" }, expect.anything());
    expect(button("Change PIN")).toBeDefined();
  });

  it("changes a PIN after checking the current one", async () => {
    await writeState({ pin: PIN });
    const verify = vi.fn(({ pin }: { pin: string }): ActionResult =>
      pin === "1234"
        ? { ok: true }
        : { ok: false, reason: "wrong-pin", attemptsLeft: 4 },
    );
    const set = vi.fn((): ActionResult => ({ ok: true }));
    stopHandling = messages.handle({ "pin/verify": verify, "pin/set": set });
    await openSettings();
    button("Change PIN")?.click();
    expect(title()).toBe("Change PIN");
    expect(dialogTitle()).toBe("Enter your current PIN");
    type("0000");
    await vi.waitFor(() => {
      expect(alert()).toContain("4 tries left");
    });
    type("1234");
    await vi.waitFor(() => {
      expect(dialogTitle()).toBe("Choose a PIN");
    });
    type("5678");
    await vi.waitFor(() => {
      expect(dialogTitle()).toBe("Enter it again");
    });
    type("5678");
    await vi.waitFor(() => {
      expect(screen()).toBe("settings");
    });
    expect(set).toHaveBeenCalledWith(
      { pin: "5678", currentPin: "1234" },
      expect.anything(),
    );
  });

  it("removes a PIN with the current one", async () => {
    await writeState({ pin: PIN });
    const remove = vi.fn((): ActionResult => ({ ok: true }));
    stopHandling = messages.handle({ "pin/remove": remove });
    await openSettings();
    button("Remove PIN")?.click();
    expect(title()).toBe("Remove PIN");
    type("1234");
    await vi.waitFor(() => {
      expect(screen()).toBe("settings");
    });
    expect(remove).toHaveBeenCalledWith(
      { currentPin: "1234" },
      expect.anything(),
    );
  });

  it("shows a lockout that's already running when asking for the PIN", async () => {
    await writeState({ pin: PIN, lockout: { failures: 0, until: 30_000 } });
    await openSettings({ now: () => 0 });
    button("Remove PIN")?.click();
    expect(dialogTitle()).toBe("Too many tries");
  });

  it("goes back to settings on Cancel or Back", async () => {
    await writeState({ pin: PIN });
    await openSettings();
    button("Remove PIN")?.click();
    button("Cancel")?.click();
    expect(screen()).toBe("settings");
    button("Set a PIN")?.click();
    expect(button("Set a PIN")).toBeUndefined();
  });

  it("resets with the PIN, or after asking once more without one", async () => {
    const reset = vi.fn((): ActionResult => ({ ok: true }));
    stopHandling = messages.handle({ "data/reset": reset });
    await openSettings();
    button("Reset")?.click();
    button("Reset everything?")?.click();
    await settle();
    expect(reset).toHaveBeenLastCalledWith({}, expect.anything());

    await writeState({ pin: PIN });
    button("Reset")?.click();
    expect(title()).toBe("Reset Curtain");
    type("1234");
    await vi.waitFor(() => {
      expect(screen()).toBe("settings");
    });
    expect(reset).toHaveBeenLastCalledWith(
      { currentPin: "1234" },
      expect.anything(),
    );
  });

  it("closes a PIN screen in settings if Guest mode turns on", async () => {
    await openSettings();
    button("Set a PIN")?.click();
    await writeState({ guest: createGuestState(Date.now()) });
    expect(screen()).toBe("home");
  });

  it("uninstalls through the browser", async () => {
    const uninstall = vi.fn(() => Promise.reject(new Error("cancelled")));
    await openSettings({ uninstall });
    button("Uninstall Curtain")?.click();
    expect(uninstall).toHaveBeenCalledOnce();
  });
});

describe("chats shown in guest mode", () => {
  it("opens from home, clears a site and follows changes", async () => {
    const clear = vi.fn(async (): Promise<ActionResult> => {
      await writeState({ marks: { chatgpt: [], claude: [], gemini: [] } });
      return { ok: true };
    });
    stopHandling = messages.handle({ "marks/clear": clear });
    await writeState({
      marks: { chatgpt: [], claude: ["a", "b"], gemini: [] },
    });
    await startPopup({
      activeUrl: () => url("https://claude.ai/"),
      info: () => ({ id: "abc", version: "1.0.0" }),
    });
    expect(markCounts(await readState())).toEqual({
      chatgpt: 0,
      claude: 2,
      gemini: 0,
    });

    button("Chats shown in Guest mode2 chats")?.click();
    expect(screen()).toBe("marked");
    button("Clear")?.click();
    button("Clear?")?.click();
    await vi.waitFor(() => {
      expect(clear).toHaveBeenCalledWith({ site: "claude" }, expect.anything());
    });
    await vi.waitFor(() => {
      expect(document.body.textContent).toContain("ClaudeNone");
    });

    button("Back")?.click();
    expect(button("Chats shown in Guest modeNone")).toBeDefined();
  });

  it("goes home if Guest mode turns on meanwhile", async () => {
    await startPopup({ activeUrl: () => url("https://claude.ai/") });
    button("Chats shown in Guest modeNone")?.click();
    expect(screen()).toBe("marked");
    await writeState({ guest: createGuestState(Date.now()) });
    expect(screen()).toBe("home");
  });
});

describe("reporting a problem", () => {
  const BROWSER = { browser: "Chrome 142", os: "Linux" };

  it("builds the details from stored state", () => {
    const state = defaultState();
    expect(
      reportDetails(
        {
          ...state,
          prefs: {
            ...state.prefs,
            sites: { ...state.prefs.sites, claude: false },
          },
        },
        "gemini",
        "1.0.0",
        BROWSER,
      ),
    ).toEqual({
      version: "1.0.0",
      browser: "Chrome 142",
      os: "Linux",
      site: "gemini",
      health: state.health.gemini,
      pinSet: false,
      showIndicator: true,
      sitesOff: ["claude"],
    });
  });

  it("opens from the menu with the tab's site, and from the notice", async () => {
    const copy = vi.fn(() => Promise.resolve());
    const { health } = defaultState();
    await writeState({
      health: {
        ...health,
        claude: { missing: ["sidebar"], failures: [], checkedAt: 1 },
      },
    });
    await startPopup({
      activeUrl: () => url("https://claude.ai/"),
      browser: () => BROWSER,
      copy,
      info: () => ({ id: "abc", version: "2.0.0" }),
    });

    document.querySelector<HTMLButtonElement>("[aria-haspopup=menu]")?.click();
    button("Report a problem")?.click();
    expect(screen()).toBe("report");
    const checked = () =>
      [...document.querySelectorAll<HTMLInputElement>("input:checked")].map(
        (input) => input.value,
      );
    expect(checked()).toEqual(["claude"]);

    button("Back")?.click();
    button("Report this")?.click();
    expect(checked()).toEqual([
      "Something is missing, empty or looks broken",
      "claude",
    ]);
    expect(document.querySelector("pre")?.textContent).toBe(
      [
        "Curtain: 2.0.0",
        "Browser: Chrome 142 on Linux",
        "Site: Claude",
        "Page check: missing sidebar",
        "PIN set: no",
        "Pill: on",
        "Sites off: none",
      ].join("\n"),
    );
    button("Copy details")?.click();
    expect(copy).toHaveBeenCalledOnce();

    // Changes meanwhile don't disturb it; Guest mode starting closes it.
    await writeState({ marks: { chatgpt: ["a"], claude: [], gemini: [] } });
    expect(screen()).toBe("report");
    await writeState({ guest: createGuestState(Date.now()) });
    expect(screen()).toBe("home");
  });

  it("opens from the footer with no site away from the chat sites", async () => {
    await startPopup({ activeUrl: () => Promise.resolve(null) });
    document.querySelector<HTMLButtonElement>("footer button")?.click();
    expect(screen()).toBe("report");
    expect(document.querySelectorAll("input:checked")).toHaveLength(0);
  });
});

describe("focus between screens", () => {
  it("moves to a new screen's title and back to what opened it", async () => {
    await startPopup({ activeUrl: () => url("https://claude.ai/") });
    // The first draw leaves focus alone.
    expect(document.activeElement).toBe(document.body);

    const settingsButton = button("Settings");
    settingsButton?.focus();
    settingsButton?.click();
    expect(document.activeElement?.textContent).toBe("Settings");
    expect(document.activeElement?.tagName).toBe("H1");

    button("Back")?.click();
    expect(document.activeElement).toBe(button("Settings"));

    const row = button("Chats shown in Guest modeNone");
    row?.focus();
    row?.click();
    expect(document.activeElement?.tagName).toBe("H1");
    button("Back")?.click();
    expect(document.activeElement).toBe(
      button("Chats shown in Guest modeNone"),
    );
  });

  it("falls back to the title when the control that had focus is gone", async () => {
    await startPopup({ activeUrl: () => url("https://claude.ai/") });
    document.querySelector<HTMLButtonElement>("[role=switch]")?.focus();
    await writeState({ guest: createGuestState(Date.now()) });
    expect(mode()).toBe("on");
    expect(document.activeElement?.textContent).toBe("Curtain");
  });
});
