import { beforeEach, describe, expect, it, vi } from "vitest";
import { browser } from "wxt/browser";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { activeTabUrl, canCheckForUpdate, checkForUpdate } from "./tabs";

beforeEach(() => {
  fakeBrowser.reset();
  vi.restoreAllMocks();
});

function activeTab(url: string | undefined) {
  // The query and update check have callback overloads that confuse the mock types.
  vi.spyOn(browser.tabs, "query").mockResolvedValue(
    (url === undefined ? [] : [{ url }]) as never,
  );
}

describe("activeTabUrl", () => {
  it("reads the active tab's address", async () => {
    activeTab("https://claude.ai/chat/abc");
    expect((await activeTabUrl())?.hostname).toBe("claude.ai");
    expect(browser.tabs.query).toHaveBeenCalledWith({
      active: true,
      currentWindow: true,
    });
  });

  it("returns nothing when the address is hidden or unreadable", async () => {
    activeTab(undefined);
    expect(await activeTabUrl()).toBeNull();
    activeTab("");
    expect(await activeTabUrl()).toBeNull();
    activeTab("not a url");
    expect(await activeTabUrl()).toBeNull();
  });
});

describe("canCheckForUpdate", () => {
  it("is true only where the browser can be asked", () => {
    expect(canCheckForUpdate()).toBe(true);
    // Firefox has no update check; it updates add-ons on its own.
    vi.spyOn(browser, "runtime", "get").mockReturnValue({} as never);
    expect(canCheckForUpdate()).toBe(false);
  });
});

describe("checkForUpdate", () => {
  it("passes on the store's answer", async () => {
    vi.spyOn(browser.runtime, "requestUpdateCheck").mockResolvedValue({
      status: "no_update",
    } as never);
    expect(await checkForUpdate()).toBe("no_update");
  });
});
