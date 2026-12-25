// @vitest-environment happy-dom
import { messages, writeState, type ActionResult } from "@/platform";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { startWelcome } from "./page";

let stopHandling: (() => void) | undefined;

beforeEach(() => {
  fakeBrowser.reset();
  // Without motion, each step replaces the last at once.
  vi.spyOn(window, "matchMedia").mockReturnValue({
    matches: true,
  } as MediaQueryList);
});

afterEach(() => {
  vi.restoreAllMocks();
  stopHandling?.();
  stopHandling = undefined;
  document.body.replaceChildren();
  document.documentElement.removeAttribute("data-theme");
});

describe("startWelcome", () => {
  it("shows the page in the chosen theme and closes the tab when done", async () => {
    const state = await import("@/platform").then((m) => m.readState());
    await writeState({ prefs: { ...state.prefs, theme: "dark" } });
    const close = vi.fn(() => Promise.reject(new Error("closed already")));
    await startWelcome({
      shortcut: () => Promise.reject(new Error("no commands")),
      close,
    });
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.querySelector("h1")?.textContent).toBe(
      "Guest mode for ChatGPT",
    );

    document.querySelectorAll<HTMLButtonElement>("[data-primary]")[0]?.click();
    document.querySelectorAll<HTMLButtonElement>("[data-primary]")[0]?.click();
    document.querySelector<HTMLButtonElement>("[data-ghost]")?.click();
    document.querySelectorAll<HTMLButtonElement>("[data-primary]")[0]?.click();
    expect(close).toHaveBeenCalledOnce();
  });

  it("sets the PIN through the worker", async () => {
    const set = vi.fn((): ActionResult => ({ ok: true }));
    stopHandling = messages.handle({ "pin/set": set });
    await startWelcome({ shortcut: () => Promise.resolve("Alt+Shift+G") });
    document.querySelector<HTMLButtonElement>("[data-primary]")?.click();
    document.querySelector<HTMLButtonElement>("[data-primary]")?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const pin of ["1234", "1234"]) {
      await vi.waitFor(() => {
        expect(document.activeElement?.getAttribute("aria-label")).toBe(
          "Digit 1",
        );
      });
      for (const char of pin) {
        const input = document.activeElement as HTMLInputElement;
        input.value = char;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    await vi.waitFor(() => {
      expect(set).toHaveBeenCalledWith({ pin: "1234" }, expect.anything());
    });
  });

  it("uses the browser's shortcut and tab by default", async () => {
    vi.spyOn(fakeBrowser.commands, "getAll").mockResolvedValue([] as never);
    await startWelcome();
    expect(document.querySelector("h1")).not.toBeNull();
  });
});
