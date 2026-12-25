// @vitest-environment happy-dom
import type { ActionResult } from "@/platform";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WELCOME_TEXT } from "../strings";
import { renderWelcome, type WelcomeOptions } from "./welcome";

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function render(options: Partial<WelcomeOptions> = {}) {
  const setPin = vi.fn((): Promise<ActionResult> =>
    Promise.resolve({ ok: true }),
  );
  const done = vi.fn();
  document.body.append(
    renderWelcome({
      text: WELCOME_TEXT,
      pinSet: false,
      shortcut: null,
      setPin,
      done,
      ...options,
    }),
  );
  return { setPin, done };
}

const title = () => document.querySelector("h1")?.textContent;
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (node) =>
      node.textContent === name || node.getAttribute("aria-label") === name,
  );
const progress = () => document.querySelector("[role=progressbar]");
const pinTitle = () => document.querySelector("[data-pin-title]")?.textContent;

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function type(pin: string) {
  for (const char of pin) {
    const input = document.activeElement as HTMLInputElement;
    input.value = char;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

describe("renderWelcome", () => {
  it("starts with what Guest mode does", () => {
    render();
    expect(title()).toBe("Guest mode for ChatGPT");
    expect(progress()?.getAttribute("aria-valuenow")).toBe("1");
    expect(progress()?.getAttribute("aria-valuetext")).toBe("Step 1 of 4");
    expect(document.querySelectorAll("[data-segment][data-on]")).toHaveLength(
      1,
    );
    expect(document.body.textContent).toContain(WELCOME_TEXT.comingSoon);
  });

  it("plays a silent video for each theme, with a way to pause it", () => {
    render();
    const clips = [...document.querySelectorAll("video")];
    expect(clips.map((clip) => clip.getAttribute("data-logo"))).toEqual([
      "light",
      "dark",
    ]);
    expect(clips.every((clip) => clip.muted && clip.autoplay)).toBe(true);
    const pause = clips.map((clip) => vi.spyOn(clip, "pause"));
    const play = clips.map((clip) =>
      vi.spyOn(clip, "play").mockResolvedValue(undefined),
    );
    button("Pause video")?.click();
    for (const spy of pause) expect(spy).toHaveBeenCalledOnce();
    button("Play video")?.click();
    for (const spy of play) expect(spy).toHaveBeenCalledOnce();
    expect(button("Pause video")).toBeDefined();
  });

  it("shows a still instead when motion is reduced", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({
      matches: true,
    } as MediaQueryList);
    render();
    for (const clip of document.querySelectorAll("video"))
      expect(clip.autoplay).toBe(false);
    expect(button("Play video")).toBeDefined();
  });

  it("explains how it works, and that ChatGPT may still remember", () => {
    render();
    button("Get started")?.click();
    expect(title()).toBe("How it works");
    expect(document.querySelectorAll("[data-point]")).toHaveLength(3);
    expect(document.querySelector("[data-memory]")?.textContent).toBe(
      WELCOME_TEXT.memoryNote,
    );
    button("Continue")?.click();
    expect(title()).toBe(WELCOME_TEXT.pinTitle);
  });

  it("sets a PIN after it's typed twice, then moves on", async () => {
    const { setPin } = render({ start: 3 });
    expect(title()).toBe(WELCOME_TEXT.pinTitle);
    expect(progress()?.getAttribute("aria-valuenow")).toBe("3");
    await settle();
    expect(pinTitle()).toBe(WELCOME_TEXT.pinChoose);
    // Part of the page, not a dialog, and nothing to cancel.
    const group = document.querySelector("[data-pin-dialog]");
    expect(group?.getAttribute("role")).toBe("group");
    expect(group?.hasAttribute("aria-modal")).toBe(false);
    expect(button("Cancel")).toBeUndefined();

    type("1111");
    await vi.waitFor(() => {
      expect(pinTitle()).toBe(WELCOME_TEXT.pinConfirm);
    });
    type("2222");
    await vi.waitFor(() => {
      expect(document.querySelector("[role=alert]")?.textContent).toBe(
        WELCOME_TEXT.pinMismatch,
      );
    });
    expect(pinTitle()).toBe(WELCOME_TEXT.pinChoose);
    expect(setPin).not.toHaveBeenCalled();

    type("1234");
    await vi.waitFor(() => {
      expect(pinTitle()).toBe(WELCOME_TEXT.pinConfirm);
    });
    type("1234");
    await vi.waitFor(() => {
      expect(title()).toBe(WELCOME_TEXT.pinSetTitle);
      expect(document.querySelector("[role=status]")?.textContent).toContain(
        WELCOME_TEXT.pinSaved,
      );
    });
    expect(setPin).toHaveBeenCalledWith("1234");
    expect(document.activeElement).toBe(button("Continue"));

    button("Continue")?.click();
    expect(title()).toBe(WELCOME_TEXT.findTitle);
  });

  it("can skip the PIN", async () => {
    const { setPin } = render({ start: 3 });
    await settle();
    button("Skip for now")?.click();
    expect(title()).toBe(WELCOME_TEXT.findTitle);
    // Moving on puts focus on the new step's title.
    expect(document.activeElement).toBe(document.querySelector("h1"));
    expect(setPin).not.toHaveBeenCalled();
  });

  it("doesn't ask for a PIN that's already set", async () => {
    render({ start: 3, pinSet: true });
    await settle();
    expect(document.querySelector("[data-pin-dialog]")).toBeNull();
    expect(document.body.textContent).toContain(WELCOME_TEXT.pinAlreadySet);
    button("Continue")?.click();
    expect(title()).toBe(WELCOME_TEXT.findTitle);
  });

  it("stops the PIN boxes when leaving the step", async () => {
    render({ start: 3 });
    await settle();
    button("Skip for now")?.click();
    expect(document.querySelector("[data-pin-dialog]")).toBeNull();
  });

  it("shows the ways to turn it on, and closes with Done", () => {
    const { done } = render({ start: 4 });
    expect(progress()?.getAttribute("aria-valuenow")).toBe("4");
    const cards = [...document.querySelectorAll("[data-way] h2")].map(
      (node) => node.textContent,
    );
    expect(cards).toEqual([WELCOME_TEXT.toolbarTitle, WELCOME_TEXT.menuTitle]);
    button("Done")?.click();
    expect(done).toHaveBeenCalledOnce();
  });

  it("adds the shortcut once there is one", () => {
    render({ start: 4, shortcut: "Alt+Shift+G" });
    const line = document.querySelector("[data-shortcut]");
    expect(line?.textContent).toBe(
      "You can also press AltShiftG while you're on ChatGPT.",
    );
    expect(line?.querySelectorAll("kbd")).toHaveLength(3);
  });
});
