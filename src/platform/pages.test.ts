import { describe, expect, it, vi } from "vitest";
import { browser } from "wxt/browser";
import { pinPageUrl } from "./pages";

describe("pinPageUrl", () => {
  it("asks the browser for the PIN page's address", () => {
    const getURL = vi
      .spyOn(browser.runtime, "getURL")
      .mockReturnValue("chrome-extension://dynamic/pin.html");
    expect(pinPageUrl()).toBe("chrome-extension://dynamic/pin.html");
    expect(getURL).toHaveBeenCalledWith("/pin.html");
  });
});
