import { createGuestState, defaultPrefs, defaultState } from "@/core";
import { writeState, type ToolbarIcon } from "@/platform";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { startToolbarIcon } from "./toolbar";

let stop: () => void;
let setIcon: ReturnType<typeof vi.fn<(icon: ToolbarIcon) => Promise<void>>>;

function lastIcon(): ToolbarIcon | undefined {
  return setIcon.mock.lastCall?.[0];
}

beforeEach(() => {
  fakeBrowser.reset();
  setIcon = vi.fn<(icon: ToolbarIcon) => Promise<void>>(() =>
    Promise.resolve(),
  );
});

afterEach(() => {
  stop();
});

describe("startToolbarIcon", () => {
  it("shows the stored state as soon as it starts", async () => {
    await writeState({
      guest: createGuestState(Date.now()),
      prefs: { ...defaultPrefs(), onboarded: true },
    });
    stop = startToolbarIcon({ setIcon });
    await vi.waitFor(() => {
      expect(lastIcon()).toEqual({ on: true, title: "Guest mode is on" });
    });
  });

  it("follows Guest mode as it changes", async () => {
    stop = startToolbarIcon({ setIcon });
    await vi.waitFor(() => {
      expect(lastIcon()).toEqual({ on: false, title: "Curtain" });
    });

    await writeState({ guest: createGuestState(Date.now()) });
    await vi.waitFor(() => {
      expect(lastIcon()?.on).toBe(true);
    });

    await writeState({ guest: null });
    await vi.waitFor(() => {
      expect(lastIcon()).toEqual({ on: false, title: "Curtain" });
    });
  });

  it("ignores changes that don't affect the icon", async () => {
    stop = startToolbarIcon({ setIcon });
    await vi.waitFor(() => {
      expect(setIcon).toHaveBeenCalledOnce();
    });
    await writeState({ marks: defaultState().marks });
    await writeState({ prefs: { ...defaultPrefs(), theme: "dark" } });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(setIcon).toHaveBeenCalledOnce();
  });

  it("carries on if the icon can't be set", async () => {
    setIcon.mockRejectedValue(new Error("no action API"));
    stop = startToolbarIcon({ setIcon });
    await writeState({ guest: createGuestState(Date.now()) });
    await vi.waitFor(() => {
      expect(setIcon).toHaveBeenCalledTimes(2);
    });
  });

  it("stops following changes when stopped", async () => {
    stop = startToolbarIcon({ setIcon });
    await vi.waitFor(() => {
      expect(setIcon).toHaveBeenCalledOnce();
    });
    stop();
    await writeState({ guest: createGuestState(Date.now()) });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(setIcon).toHaveBeenCalledOnce();
  });
});
