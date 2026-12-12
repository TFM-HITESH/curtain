import {
  SCHEMA_VERSION,
  createGuestState,
  defaultState,
  hashPin,
} from "@/core";
import { TOGGLE_COMMAND, messages, readState, writeState } from "@/platform";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { startWorker, type Worker } from "./worker";

const START = Date.UTC(2026, 10, 28, 12, 0, 0);
const FAST = { iterations: 1000 };

let clock = START;
let worker: Worker;
let openWelcome = vi.fn(() => Promise.resolve());
let openPopup = vi.fn(() => Promise.resolve());

/** The fake browser has no keyboard commands, so they're kept here. */
const commandListeners = new Set<(name: string) => void>();

async function launch() {
  worker = startWorker({
    now: () => clock,
    hashOptions: FAST,
    openWelcome,
    openPopup,
    version: () => "1.2.3",
  });
  await worker.ready;
}

async function setPin(pin: string) {
  await writeState({ pin: await hashPin(pin, FAST) });
}

/** Marks the first turn-on's explanation as seen. */
async function introduce() {
  await writeState({ prefs: { ...defaultState().prefs, introduced: true } });
}

beforeEach(async () => {
  fakeBrowser.reset();
  clock = START;
  openWelcome = vi.fn(() => Promise.resolve());
  openPopup = vi.fn(() => Promise.resolve());
  commandListeners.clear();
  vi.spyOn(fakeBrowser.commands.onCommand, "addListener").mockImplementation(
    (listener) => {
      commandListeners.add(listener);
    },
  );
  vi.spyOn(fakeBrowser.commands.onCommand, "removeListener").mockImplementation(
    (listener) => {
      commandListeners.delete(listener);
    },
  );
  await launch();
  await introduce();
});

afterEach(() => {
  worker.stop();
});

describe("startup", () => {
  it("sets up a fresh install", async () => {
    worker.stop();
    fakeBrowser.reset();
    await launch();
    expect(await readState(clock)).toEqual(defaultState());
    expect((await fakeBrowser.storage.local.get("schema"))["schema"]).toBe(
      SCHEMA_VERSION,
    );
  });

  it("leaves state from a newer version untouched", async () => {
    worker.stop();
    fakeBrowser.reset();
    await fakeBrowser.storage.local.set({ schema: 99, marks: "future format" });
    await launch();
    expect(await fakeBrowser.storage.local.get(["schema", "marks"])).toEqual({
      schema: 99,
      marks: "future format",
    });
  });
});

describe("turning Guest mode on", () => {
  it("starts a session at the current time", async () => {
    expect(await messages.send("guest/turn-on", {})).toEqual({ ok: true });
    expect((await readState(clock)).guest).toEqual(createGuestState(START));
  });

  it("includes the chat open in the sender's tab", async () => {
    await messages.send("guest/turn-on", {
      openChat: { site: "chatgpt", chatId: "open" },
    });
    expect((await readState(clock)).guest?.session.chatgpt.chats).toEqual([
      "open",
    ]);
  });

  it("does nothing if it's already on", async () => {
    await messages.send("guest/turn-on", {});
    clock += 60_000;
    await messages.send("guest/turn-on", {});
    expect((await readState(clock)).guest?.startedAt).toBe(START);
  });

  it("never asks for the PIN", async () => {
    await setPin("1234");
    expect(await messages.send("guest/turn-on", {})).toEqual({ ok: true });
  });
});

describe("the first turn-on", () => {
  beforeEach(async () => {
    await writeState({ prefs: defaultState().prefs });
  });

  it("asks for the explanation first", async () => {
    expect(await messages.send("guest/turn-on", {})).toEqual({
      ok: false,
      reason: "intro-required",
    });
    expect((await readState(clock)).guest).toBeNull();
  });

  it("turns on from the explanation and remembers it was seen", async () => {
    expect(
      await messages.send("guest/turn-on", {
        openChat: { site: "chatgpt", chatId: "open" },
        introduced: true,
      }),
    ).toEqual({ ok: true });
    const state = await readState(clock);
    expect(state.guest?.session.chatgpt.chats).toEqual(["open"]);
    expect(state.prefs.introduced).toBe(true);

    await messages.send("guest/turn-off", {});
    expect(await messages.send("guest/turn-on", {})).toEqual({ ok: true });
  });

  it("keeps the other settings", async () => {
    await messages.send("prefs/set", { showIndicator: false });
    await messages.send("guest/turn-on", { introduced: true });
    expect((await readState(clock)).prefs).toMatchObject({
      showIndicator: false,
      introduced: true,
    });
  });
});

describe("turning Guest mode off", () => {
  beforeEach(async () => {
    await messages.send("guest/turn-on", {});
  });

  it("does nothing if it's already off", async () => {
    await messages.send("guest/turn-off", {});
    expect(await messages.send("guest/turn-off", { pin: "0000" })).toEqual({
      ok: true,
    });
  });

  it("needs nothing when no PIN is set", async () => {
    expect(await messages.send("guest/turn-off", {})).toEqual({ ok: true });
    expect((await readState(clock)).guest).toBeNull();
  });

  it("asks for the PIN when one is set", async () => {
    await setPin("1234");
    expect(await messages.send("guest/turn-off", {})).toEqual({
      ok: false,
      reason: "pin-required",
    });
    expect((await readState(clock)).guest).not.toBeNull();
  });

  it("refuses a wrong PIN and counts it", async () => {
    await setPin("1234");
    expect(await messages.send("guest/turn-off", { pin: "0000" })).toEqual({
      ok: false,
      reason: "wrong-pin",
      attemptsLeft: 4,
    });
    expect((await readState(clock)).lockout.failures).toBe(1);
  });

  it("accepts the right PIN and clears the count", async () => {
    await setPin("1234");
    await messages.send("guest/turn-off", { pin: "0000" });
    expect(await messages.send("guest/turn-off", { pin: "1234" })).toEqual({
      ok: true,
    });
    const state = await readState(clock);
    expect(state.guest).toBeNull();
    expect(state.lockout).toEqual({ failures: 0, until: 0 });
  });

  it("blocks attempts for 30 seconds after five wrong ones", async () => {
    await setPin("1234");
    for (let i = 0; i < 4; i++) {
      await messages.send("guest/turn-off", { pin: "0000" });
    }
    expect(await messages.send("guest/turn-off", { pin: "0000" })).toEqual({
      ok: false,
      reason: "locked-out",
      retryInMs: 30_000,
    });

    clock += 10_000;
    expect(await messages.send("guest/turn-off", { pin: "1234" })).toEqual({
      ok: false,
      reason: "locked-out",
      retryInMs: 20_000,
    });

    clock += 20_000;
    expect(await messages.send("guest/turn-off", { pin: "1234" })).toEqual({
      ok: true,
    });
  });

  it("treats input that isn't a PIN as a wrong attempt", async () => {
    await setPin("1234");
    const result = await messages.send("guest/turn-off", { pin: "12345" });
    expect(result).toMatchObject({ ok: false, reason: "wrong-pin" });
  });
});

describe("session updates", () => {
  it("are ignored while Guest mode is off", async () => {
    await messages.send("session/add", {
      site: "chatgpt",
      kind: "chats",
      ids: ["a"],
    });
    expect((await readState(clock)).guest).toBeNull();
  });

  it("add valid IDs to the session", async () => {
    await messages.send("guest/turn-on", {});
    await messages.send("session/add", {
      site: "gemini",
      kind: "projects",
      ids: ["p1", "", "p1", "p2"],
    });
    expect((await readState(clock)).guest?.session.gemini.projects).toEqual([
      "p1",
      "p2",
    ]);
  });

  it("reject requests for unknown sites or sets", async () => {
    await messages.send("guest/turn-on", {});
    await expect(
      messages.send("session/add", {
        site: "bing" as "chatgpt",
        kind: "chats",
        ids: ["a"],
      }),
    ).rejects.toThrow("Invalid request.");
    await expect(
      messages.send("session/add", {
        site: "chatgpt",
        kind: "revealed" as "chats",
        ids: ["a"],
      }),
    ).rejects.toThrow("Invalid request.");
  });

  it("record created chats and measure the clock difference", async () => {
    await messages.send("guest/turn-on", {});
    clock += 5000;
    await messages.send("session/chat-created", {
      site: "chatgpt",
      chatId: "new",
      serverTime: clock + 2000,
    });
    const guest = (await readState(clock)).guest;
    expect(guest?.session.chatgpt.chats).toEqual(["new"]);
    expect(guest?.skewMs).toBe(2000);
  });

  it("reject an empty chat ID", async () => {
    await messages.send("guest/turn-on", {});
    await expect(
      messages.send("session/chat-created", {
        site: "chatgpt",
        chatId: "",
        serverTime: null,
      }),
    ).rejects.toThrow("Invalid request.");
  });

  it("record created chats without a time", async () => {
    await messages.send("guest/turn-on", {});
    await messages.send("session/chat-created", {
      site: "claude",
      chatId: "new",
      serverTime: null,
    });
    const guest = (await readState(clock)).guest;
    expect(guest?.session.claude.chats).toEqual(["new"]);
    expect(guest?.skewMs).toBeNull();
  });

  it("ignore created chats while Guest mode is off", async () => {
    await messages.send("session/chat-created", {
      site: "claude",
      chatId: "new",
      serverTime: null,
    });
    expect((await readState(clock)).guest).toBeNull();
  });

  it("don't lose updates sent from many tabs at once", async () => {
    await messages.send("guest/turn-on", {});
    const ids = Array.from({ length: 25 }, (_, i) => `chat-${String(i)}`);
    await Promise.all(
      ids.map((chatId) =>
        messages.send("session/chat-created", {
          site: "chatgpt",
          chatId,
          serverTime: null,
        }),
      ),
    );
    const chats = (await readState(clock)).guest?.session.chatgpt.chats ?? [];
    expect([...chats].sort()).toEqual([...ids].sort());
  });
});

describe("showing a past chat with the PIN", () => {
  it("isn't available without a PIN", async () => {
    await messages.send("guest/turn-on", {});
    expect(
      await messages.send("session/reveal", {
        site: "chatgpt",
        chatId: "old",
        pin: "1234",
      }),
    ).toEqual({ ok: false, reason: "no-pin" });
  });

  it("reveals the chat with the right PIN", async () => {
    await setPin("1234");
    await messages.send("guest/turn-on", {});
    expect(
      await messages.send("session/reveal", {
        site: "chatgpt",
        chatId: "old",
        pin: "1234",
      }),
    ).toEqual({ ok: true });
    expect((await readState(clock)).guest?.session.chatgpt.revealed).toEqual([
      "old",
    ]);
  });

  it("refuses a wrong PIN", async () => {
    await setPin("1234");
    await messages.send("guest/turn-on", {});
    const result = await messages.send("session/reveal", {
      site: "chatgpt",
      chatId: "old",
      pin: "9999",
    });
    expect(result).toMatchObject({ ok: false, reason: "wrong-pin" });
    expect((await readState(clock)).guest?.session.chatgpt.revealed).toEqual(
      [],
    );
  });

  it("does nothing while Guest mode is off", async () => {
    expect(
      await messages.send("session/reveal", {
        site: "chatgpt",
        chatId: "old",
        pin: "1234",
      }),
    ).toEqual({ ok: true });
  });
});

describe("marks", () => {
  it("can be set, unset and cleared while Guest mode is off", async () => {
    await messages.send("marks/set", {
      site: "claude",
      chatId: "a",
      marked: true,
    });
    await messages.send("marks/set", {
      site: "claude",
      chatId: "b",
      marked: true,
    });
    await messages.send("marks/set", {
      site: "claude",
      chatId: "a",
      marked: false,
    });
    expect((await readState(clock)).marks.claude).toEqual(["b"]);

    await messages.send("marks/set", {
      site: "gemini",
      chatId: "g",
      marked: true,
    });
    await messages.send("marks/clear", { site: "claude" });
    expect((await readState(clock)).marks).toEqual({
      chatgpt: [],
      claude: [],
      gemini: ["g"],
    });
    await messages.send("marks/clear", {});
    expect((await readState(clock)).marks.gemini).toEqual([]);
  });

  it("can't be changed while Guest mode is on", async () => {
    await messages.send("marks/set", {
      site: "claude",
      chatId: "a",
      marked: true,
    });
    await messages.send("guest/turn-on", {});
    expect(
      await messages.send("marks/set", {
        site: "claude",
        chatId: "b",
        marked: true,
      }),
    ).toEqual({ ok: false, reason: "guest-on" });
    expect(await messages.send("marks/clear", {})).toEqual({
      ok: false,
      reason: "guest-on",
    });
    expect((await readState(clock)).marks.claude).toEqual(["a"]);
  });
});

describe("managing the PIN", () => {
  it("sets a first PIN without asking for one", async () => {
    expect(await messages.send("pin/set", { pin: "4821" })).toEqual({
      ok: true,
    });
    expect((await readState(clock)).pin?.algo).toBe("PBKDF2-SHA256");
  });

  it("needs the current PIN to change it", async () => {
    await setPin("1234");
    expect(await messages.send("pin/set", { pin: "4821" })).toEqual({
      ok: false,
      reason: "pin-required",
    });
    expect(
      await messages.send("pin/set", { pin: "4821", currentPin: "0000" }),
    ).toMatchObject({ ok: false, reason: "wrong-pin" });
    expect(
      await messages.send("pin/set", { pin: "4821", currentPin: "1234" }),
    ).toEqual({ ok: true });

    await messages.send("guest/turn-on", {});
    expect(await messages.send("guest/turn-off", { pin: "4821" })).toEqual({
      ok: true,
    });
  });

  it("rejects a PIN that isn't four digits", async () => {
    await expect(messages.send("pin/set", { pin: "12" })).rejects.toThrow(
      "A PIN must be exactly 4 digits.",
    );
  });

  it("needs the current PIN to remove it", async () => {
    await setPin("1234");
    expect(await messages.send("pin/remove", {})).toEqual({
      ok: false,
      reason: "pin-required",
    });
    expect(await messages.send("pin/remove", { currentPin: "1234" })).toEqual({
      ok: true,
    });
    expect((await readState(clock)).pin).toBeNull();
  });

  it("can't be changed while Guest mode is on", async () => {
    await messages.send("guest/turn-on", {});
    expect(await messages.send("pin/set", { pin: "4821" })).toEqual({
      ok: false,
      reason: "guest-on",
    });
    expect(await messages.send("pin/remove", {})).toEqual({
      ok: false,
      reason: "guest-on",
    });
  });
});

describe("site health", () => {
  it("records what a page found, even in Guest mode", async () => {
    await messages.send("guest/turn-on", {});
    clock += 1000;
    expect(
      await messages.send("health/report", {
        site: "gemini",
        missing: ["sidebar", "sidebar", ""],
        failures: ["menu"],
      }),
    ).toEqual({ ok: true });
    const { health } = await readState(clock);
    expect(health.gemini).toEqual({
      missing: ["sidebar"],
      failures: ["menu"],
      checkedAt: START + 1000,
    });
    expect(health.chatgpt.checkedAt).toBe(0);
  });

  it("replaces the previous report", async () => {
    await messages.send("health/report", {
      site: "claude",
      missing: ["sidebar"],
      failures: [],
    });
    await messages.send("health/report", {
      site: "claude",
      missing: [],
      failures: [],
    });
    expect((await readState(clock)).health.claude.missing).toEqual([]);
  });
});

describe("the colour scheme", () => {
  it("is stored when a page reports a new one", async () => {
    expect(
      await messages.send("appearance/color-scheme", { colorScheme: "dark" }),
    ).toEqual({ ok: true });
    expect((await readState(clock)).prefs.colorScheme).toBe("dark");
  });

  it("isn't written again when it hasn't changed", async () => {
    const set = vi.spyOn(fakeBrowser.storage.local, "set");
    await messages.send("appearance/color-scheme", { colorScheme: "light" });
    expect(set).not.toHaveBeenCalled();
    set.mockRestore();
  });

  it("must be light or dark", async () => {
    await expect(
      messages.send("appearance/color-scheme", {
        colorScheme: "purple" as "dark",
      }),
    ).rejects.toThrow("Invalid request.");
  });
});

describe("checking the PIN for a change", () => {
  it("needs a PIN to be set", async () => {
    expect(await messages.send("pin/verify", { pin: "1234" })).toEqual({
      ok: false,
      reason: "no-pin",
    });
  });

  it("passes the right PIN and counts wrong ones", async () => {
    await setPin("1234");
    expect(await messages.send("pin/verify", { pin: "1234" })).toEqual({
      ok: true,
    });
    expect(await messages.send("pin/verify", { pin: "0000" })).toEqual({
      ok: false,
      reason: "wrong-pin",
      attemptsLeft: 4,
    });
  });

  it("treats a missing PIN as wrong", async () => {
    await setPin("1234");
    expect(
      await messages.send("pin/verify", { pin: 1234 as unknown as string }),
    ).toMatchObject({ ok: false, reason: "wrong-pin" });
  });

  it("is refused while Guest mode is on", async () => {
    await setPin("1234");
    await messages.send("guest/turn-on", {});
    expect(await messages.send("pin/verify", { pin: "1234" })).toEqual({
      ok: false,
      reason: "guest-on",
    });
  });
});

describe("settings", () => {
  it("turns sites and the pill on and off, and picks a theme", async () => {
    expect(
      await messages.send("prefs/set", {
        sites: { gemini: false },
        showIndicator: false,
        theme: "dark",
      }),
    ).toEqual({ ok: true });
    const { prefs } = await readState(clock);
    expect(prefs.sites).toEqual({ chatgpt: true, claude: true, gemini: false });
    expect(prefs.showIndicator).toBe(false);
    expect(prefs.theme).toBe("dark");

    await messages.send("prefs/set", { sites: { gemini: true } });
    const after = (await readState(clock)).prefs;
    expect(after.sites.gemini).toBe(true);
    expect(after.showIndicator).toBe(false);
    expect(after.theme).toBe("dark");
  });

  it("rejects values that aren't settings", async () => {
    await expect(
      messages.send("prefs/set", { sites: { example: true } as never }),
    ).rejects.toThrow("Invalid request.");
    await expect(
      messages.send("prefs/set", { sites: { claude: "yes" } as never }),
    ).rejects.toThrow("Invalid request.");
    await expect(
      messages.send("prefs/set", { showIndicator: "no" as never }),
    ).rejects.toThrow("Invalid request.");
    await expect(
      messages.send("prefs/set", { theme: "sepia" as never }),
    ).rejects.toThrow("Invalid request.");
    await expect(
      messages.send("prefs/set", { whatsNew: "seen" as never }),
    ).rejects.toThrow("Invalid request.");
  });

  it("can't be changed while Guest mode is on", async () => {
    await messages.send("guest/turn-on", {});
    expect(
      await messages.send("prefs/set", { sites: { claude: false } }),
    ).toEqual({ ok: false, reason: "guest-on" });
    expect((await readState(clock)).prefs.sites.claude).toBe(true);
  });
});

describe("resetting", () => {
  async function customize() {
    await messages.send("appearance/color-scheme", { colorScheme: "dark" });
    await messages.send("prefs/set", { theme: "light", showIndicator: false });
    await messages.send("marks/set", {
      site: "claude",
      chatId: "a",
      marked: true,
    });
    const state = await readState(clock);
    await writeState({ prefs: { ...state.prefs, onboarded: true } });
  }

  it("removes the PIN, marks and settings, keeping what it learned", async () => {
    await customize();
    await setPin("1234");
    expect(
      await messages.send("data/reset", { currentPin: "0000" }),
    ).toMatchObject({ ok: false, reason: "wrong-pin" });
    expect(await messages.send("data/reset", { currentPin: "1234" })).toEqual({
      ok: true,
    });

    const state = await readState(clock);
    expect(state.pin).toBeNull();
    expect(state.lockout).toEqual({ failures: 0, until: 0 });
    expect(state.marks.claude).toEqual([]);
    expect(state.prefs).toEqual({
      ...defaultState().prefs,
      onboarded: true,
      colorScheme: "dark",
    });
  });

  it("needs no PIN when none is set", async () => {
    await customize();
    expect(await messages.send("data/reset", {})).toEqual({ ok: true });
    expect((await readState(clock)).prefs.theme).toBe("system");
  });

  it("is refused while Guest mode is on", async () => {
    await messages.send("guest/turn-on", {});
    expect(await messages.send("data/reset", {})).toEqual({
      ok: false,
      reason: "guest-on",
    });
  });
});

describe("the welcome page", () => {
  type InstalledDetails = Parameters<
    Parameters<typeof fakeBrowser.runtime.onInstalled.addListener>[0]
  >[0];

  async function installed(details: Partial<InstalledDetails>) {
    await fakeBrowser.runtime.onInstalled.trigger(details);
    // The change runs on the worker's queue.
    await messages.send("marks/clear", {});
  }

  it("opens once, after the first install", async () => {
    await installed({ reason: "install" });
    expect(openWelcome).toHaveBeenCalledOnce();
    expect((await readState(clock)).prefs.onboarded).toBe(true);

    await installed({ reason: "install" });
    expect(openWelcome).toHaveBeenCalledOnce();
  });

  it("never opens on updates", async () => {
    await installed({ reason: "update", previousVersion: "0.1.0" });
    await installed({ reason: "chrome_update" as InstalledDetails["reason"] });
    expect(openWelcome).not.toHaveBeenCalled();
  });

  it("doesn't get in the way if it can't open", async () => {
    openWelcome.mockRejectedValueOnce(new Error("no tabs"));
    await installed({ reason: "install" });
    expect(await messages.send("guest/turn-on", {})).toEqual({ ok: true });
  });

  it("stops listening when the worker stops", async () => {
    worker.stop();
    await fakeBrowser.runtime.onInstalled.trigger({
      reason: "install",
    });
    expect(openWelcome).not.toHaveBeenCalled();
    await launch();
  });

  it("marks what's new after a minor or major update", async () => {
    await installed({ reason: "update", previousVersion: "1.1.4" });
    expect((await readState(clock)).prefs.whatsNew).toBe(true);
    expect(openWelcome).not.toHaveBeenCalled();

    await messages.send("prefs/set", { whatsNew: false });
    expect((await readState(clock)).prefs.whatsNew).toBe(false);

    await installed({ reason: "update", previousVersion: "0.9.0" });
    expect((await readState(clock)).prefs.whatsNew).toBe(true);
  });

  it("marks nothing after a patch or an unclear update", async () => {
    await installed({ reason: "update", previousVersion: "1.2.1" });
    await installed({ reason: "update" });
    await installed({ reason: "update", previousVersion: "1.1" });
    await installed({ reason: "install" });
    expect((await readState(clock)).prefs.whatsNew).toBe(false);
  });
});

describe("the keyboard shortcut", () => {
  async function press(name = TOGGLE_COMMAND) {
    for (const listener of commandListeners) listener(name);
    // The command runs on the worker's queue, so this waits for it.
    await messages.send("marks/clear", {});
  }

  it("turns Guest mode on", async () => {
    await press();
    expect((await readState(clock)).guest).toEqual(createGuestState(START));
    expect(openPopup).not.toHaveBeenCalled();
  });

  it("opens the popup while Guest mode is on, leaving it on", async () => {
    await setPin("1234");
    await messages.send("guest/turn-on", {});
    await press();
    await vi.waitFor(() => {
      expect(openPopup).toHaveBeenCalledOnce();
    });
    expect((await readState(clock)).guest).not.toBeNull();
  });

  it("opens the popup to explain Guest mode the first time", async () => {
    await writeState({ prefs: defaultState().prefs });
    await press();
    await vi.waitFor(() => {
      expect(openPopup).toHaveBeenCalledOnce();
    });
    expect((await readState(clock)).guest).toBeNull();
  });

  it("doesn't get in the way if the popup can't open", async () => {
    openPopup.mockRejectedValueOnce(new Error("no popup"));
    await messages.send("guest/turn-on", {});
    await press();
    await vi.waitFor(() => {
      expect(openPopup).toHaveBeenCalledOnce();
    });
    expect(await messages.send("guest/turn-off", {})).toEqual({ ok: true });
  });

  it("ignores other commands", async () => {
    await press("something-else");
    expect((await readState(clock)).guest).toBeNull();
  });

  it("stops listening when the worker stops", async () => {
    worker.stop();
    expect(commandListeners.size).toBe(0);
    await launch();
  });
});
