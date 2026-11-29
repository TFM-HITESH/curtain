import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { setToolbarIcon, toolbarIconPaths } from "./toolbar";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("toolbarIconPaths", () => {
  it("picks the icon for the state and colour scheme", () => {
    expect(toolbarIconPaths({ on: false, colorScheme: "light" })).toEqual({
      16: "/icons/toolbar-off-light-16.png",
      32: "/icons/toolbar-off-light-32.png",
    });
    expect(toolbarIconPaths({ on: true, colorScheme: "dark" })).toEqual({
      16: "/icons/toolbar-on-dark-16.png",
      32: "/icons/toolbar-on-dark-32.png",
    });
  });
});

describe("setToolbarIcon", () => {
  it("sets the icon and its tooltip", async () => {
    const setIcon = vi
      .spyOn(fakeBrowser.action, "setIcon")
      .mockResolvedValue(undefined);
    const setTitle = vi
      .spyOn(fakeBrowser.action, "setTitle")
      .mockResolvedValue(undefined);
    await setToolbarIcon({
      on: true,
      colorScheme: "light",
      title: "Guest mode is on",
    });
    expect(setIcon).toHaveBeenCalledWith({
      path: toolbarIconPaths({ on: true, colorScheme: "light" }),
    });
    expect(setTitle).toHaveBeenCalledWith({ title: "Guest mode is on" });
  });
});
