import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { openToolbarPopup, setToolbarIcon, toolbarIconPaths } from "./toolbar";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("toolbarIconPaths", () => {
  it("shows the logo, with a dot while Guest mode is on", () => {
    expect(toolbarIconPaths(false)).toEqual({
      16: "/icons/app-16.png",
      32: "/icons/app-32.png",
    });
    expect(toolbarIconPaths(true)).toEqual({
      16: "/icons/toolbar-on-16.png",
      32: "/icons/toolbar-on-32.png",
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
    await setToolbarIcon({ on: true, title: "Guest mode is on" });
    expect(setIcon).toHaveBeenCalledWith({ path: toolbarIconPaths(true) });
    expect(setTitle).toHaveBeenCalledWith({ title: "Guest mode is on" });
  });
});

describe("openToolbarPopup", () => {
  it("opens the popup, or passes on the browser's refusal", async () => {
    const openPopup = vi
      .spyOn(fakeBrowser.action, "openPopup")
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("no window"));
    await openToolbarPopup();
    expect(openPopup).toHaveBeenCalledOnce();
    await expect(openToolbarPopup()).rejects.toThrow("no window");
  });
});
