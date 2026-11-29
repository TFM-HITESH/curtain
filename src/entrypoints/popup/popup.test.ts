// @vitest-environment happy-dom
import { createGuestState, defaultState, startSession } from "@/core";
import { defineSite } from "@/engine";
import { messages, writeState, type ActionResult } from "@/platform";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { homeModel, openChatIn, startPopup } from "./popup";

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
      current: { site: "claude", host: "claude.ai" },
      healthy: { chatgpt: false, claude: true, gemini: false },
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
    button("Turn on guest mode")?.click();
    await settle();
    expect(turnOn).toHaveBeenCalledWith({}, expect.anything());
  });

  it("ignores a worker that can't be reached", async () => {
    vi.spyOn(messages, "send").mockRejectedValue(new Error("gone"));
    await startPopup({ activeUrl: () => Promise.resolve(null) });
    button("Turn on guest mode")?.click();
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
      button("Exit guest mode")?.click();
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

      button("Exit guest mode")?.click();
      await vi.waitFor(() => {
        expect(screen()).toBe("pin");
      });
      expect(document.activeElement?.getAttribute("aria-label")).toBe(
        "Digit 1",
      );

      button("Back")?.click();
      expect(screen()).toBe("home");
      expect(mode()).toBe("on");

      button("Exit guest mode")?.click();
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
      button("Exit guest mode")?.click();
      await vi.waitFor(() => {
        expect(document.querySelector("[data-pin-title]")?.textContent).toBe(
          "Too many tries",
        );
      });
    });

    it("stays put if the worker can't be reached", async () => {
      vi.spyOn(messages, "send").mockRejectedValue(new Error("gone"));
      await startPopup({ activeUrl: () => Promise.resolve(null) });
      button("Exit guest mode")?.click();
      await settle();
      expect(mode()).toBe("on");
    });

    it("stays put for other refusals", async () => {
      stopHandling = messages.handle({
        "guest/turn-off": () => ({ ok: false, reason: "guest-on" }),
      });
      await startPopup({ activeUrl: () => Promise.resolve(null) });
      button("Exit guest mode")?.click();
      await settle();
      expect(screen()).toBe("home");
      expect(mode()).toBe("on");
    });

    it("leaves the PIN screen when Guest mode ends elsewhere", async () => {
      stopHandling = messages.handle({
        "guest/turn-off": () => ({ ok: false, reason: "pin-required" }),
      });
      await startPopup({ activeUrl: () => Promise.resolve(null) });
      button("Exit guest mode")?.click();
      await vi.waitFor(() => {
        expect(screen()).toBe("pin");
      });
      // Other changes don't interrupt it.
      await writeState({ health: defaultState().health });
      expect(screen()).toBe("pin");
      await writeState({ prefs: { onboarded: true, colorScheme: "dark" } });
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
