import { describe, expect, it, vi } from "vitest";
import { browser } from "wxt/browser";
import { extensionInfo, pinPageUrl } from "./pages";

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
