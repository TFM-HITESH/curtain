import { describe, expect, it, vi } from "vitest";
import { browser } from "wxt/browser";
import { uninstallSelf } from "./management";

describe("uninstallSelf", () => {
  it("asks the browser to confirm", async () => {
    const uninstall = vi
      .spyOn(browser.management, "uninstallSelf")
      .mockResolvedValue(undefined);
    await uninstallSelf();
    expect(uninstall).toHaveBeenCalledWith({ showConfirmDialog: true });
  });
});
