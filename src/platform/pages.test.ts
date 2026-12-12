import { afterEach, describe, expect, it, vi } from "vitest";
import { browser } from "wxt/browser";
import { fakeBrowser } from "wxt/testing/fake-browser";
import {
  closeThisTab,
  commandShortcut,
  extensionInfo,
  onCommand,
  onInstalled,
  openWelcomePage,
  pinPageUrl,
  welcomePageUrl,
} from "./pages";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("pinPageUrl", () => {
  it("asks the browser for the PIN page's address", () => {
    const getURL = vi
      .spyOn(browser.runtime, "getURL")
      .mockReturnValue("chrome-extension://dynamic/pin.html");
    expect(pinPageUrl()).toBe("chrome-extension://dynamic/pin.html");
    expect(getURL).toHaveBeenCalledWith("/pin.html");
  });
});

describe("extensionInfo", () => {
  it("reads the ID and the manifest's version", () => {
    vi.spyOn(browser.runtime, "getManifest").mockReturnValue({
      version: "1.2.3",
    } as ReturnType<typeof browser.runtime.getManifest>);
    expect(extensionInfo()).toEqual({
      id: browser.runtime.id,
      version: "1.2.3",
    });
  });
});

describe("the welcome page", () => {
  it("has an address and opens in a new tab", async () => {
    vi.spyOn(browser.runtime, "getURL").mockReturnValue(
      "chrome-extension://abc/welcome.html",
    );
    expect(welcomePageUrl()).toBe("chrome-extension://abc/welcome.html");
    const create = vi
      .spyOn(browser.tabs, "create")
      .mockResolvedValue({} as never);
    await openWelcomePage();
    expect(create).toHaveBeenCalledWith({
      url: "chrome-extension://abc/welcome.html",
    });
  });
});

describe("closeThisTab", () => {
  it("removes the page's own tab, if it has one", async () => {
    const remove = vi.spyOn(browser.tabs, "remove").mockResolvedValue();
    vi.spyOn(browser.tabs, "getCurrent").mockResolvedValueOnce({
      id: 7,
    } as never);
    await closeThisTab();
    expect(remove).toHaveBeenCalledWith(7);
    vi.spyOn(browser.tabs, "getCurrent").mockResolvedValueOnce(undefined);
    await closeThisTab();
    expect(remove).toHaveBeenCalledOnce();
  });
});

describe("commandShortcut", () => {
  it("reads a command's keys, or nothing", async () => {
    vi.spyOn(browser.commands, "getAll").mockResolvedValue([
      { name: "toggle", shortcut: "Alt+Shift+G" },
      { name: "unset", shortcut: "" },
    ] as never);
    expect(await commandShortcut("toggle")).toBe("Alt+Shift+G");
    expect(await commandShortcut("unset")).toBeNull();
    expect(await commandShortcut("missing")).toBeNull();
  });

  it("finds nothing where there's no commands API, as on Firefox", async () => {
    vi.spyOn(browser, "commands", "get").mockReturnValue(undefined as never);
    expect(await commandShortcut("toggle")).toBeNull();
  });
});

describe("onCommand", () => {
  it("passes on commands, and stops when asked", () => {
    const add = vi
      .spyOn(browser.commands.onCommand, "addListener")
      .mockReturnValue();
    const remove = vi
      .spyOn(browser.commands.onCommand, "removeListener")
      .mockReturnValue();
    const listener = vi.fn();
    const stop = onCommand(listener);
    const handler = add.mock.calls[0]?.[0];
    handler?.("toggle", undefined);
    expect(listener).toHaveBeenCalledWith("toggle");
    stop();
    expect(remove).toHaveBeenCalledWith(handler);
  });

  it("listens for nothing where there's no commands API", () => {
    vi.spyOn(browser, "commands", "get").mockReturnValue(undefined as never);
    const stop = onCommand(vi.fn());
    expect(stop).not.toThrow();
  });
});

describe("onInstalled", () => {
  it("passes on installs and updates, and stops when asked", async () => {
    const listener = vi.fn();
    const stop = onInstalled(listener);
    await fakeBrowser.runtime.onInstalled.trigger({
      reason: "install",
    });
    await fakeBrowser.runtime.onInstalled.trigger({
      reason: "update",
      previousVersion: "1.0.0",
    });
    await fakeBrowser.runtime.onInstalled.trigger({
      reason: "chrome_update",
    });
    expect(listener.mock.calls).toEqual([
      ["install", undefined],
      ["update", "1.0.0"],
      ["other", undefined],
    ]);
    stop();
    await fakeBrowser.runtime.onInstalled.trigger({
      reason: "install",
    });
    expect(listener).toHaveBeenCalledTimes(3);
  });
});
