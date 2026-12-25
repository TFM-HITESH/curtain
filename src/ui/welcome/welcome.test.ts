// @vitest-environment happy-dom
import type { ActionResult } from "@/platform";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WELCOME_TEXT } from "../strings";
import { renderWelcome, type WelcomeOptions } from "./welcome";

function reduceMotion(matches: boolean) {
  vi.spyOn(window, "matchMedia").mockReturnValue({
    matches,
  } as MediaQueryList);
}

// Without motion, each step replaces the last at once.
beforeEach(() => {
  reduceMotion(true);
});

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
    reduceMotion(false);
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

  it("plays the two ways in turn, one at a time", () => {
    reduceMotion(false);
    render({ start: 4 });
    const [toolbar, menu] = [...document.querySelectorAll("[data-way]")].map(
      (way) => [...way.querySelectorAll("video")],
    );
    if (!toolbar?.[0] || !menu?.[0]) throw new Error("Missing videos");
    expect(toolbar.every((clip) => clip.autoplay && !clip.loop)).toBe(true);
    expect(menu.some((clip) => clip.autoplay)).toBe(false);
    const play = vi.spyOn(menu[0], "play").mockResolvedValue(undefined);
    const pause = vi.spyOn(toolbar[0], "pause");
    toolbar[0].dispatchEvent(new Event("ended"));
    expect(play).toHaveBeenCalledOnce();
    menu[0].dispatchEvent(new Event("play"));
    expect(pause).toHaveBeenCalled();
  });

  it("goes back a step, and remembers a PIN set on the way", async () => {
    render({ start: 2 });
    button("Back")?.click();
    expect(title()).toBe(WELCOME_TEXT.introTitle);
    expect(button("Back")).toBeUndefined();
    button("Get started")?.click();
    button("Continue")?.click();
    await settle();
    for (const heading of [WELCOME_TEXT.pinConfirm, null]) {
      type("1234");
      await vi.waitFor(() => {
        if (heading) expect(pinTitle()).toBe(heading);
        else expect(title()).toBe(WELCOME_TEXT.pinSetTitle);
      });
    }
    button("Continue")?.click();
    expect(document.body.textContent).toContain(WELCOME_TEXT.again);
    button("Back")?.click();
    expect(title()).toBe(WELCOME_TEXT.pinAlreadySetTitle);
    expect(progress()?.getAttribute("aria-valuenow")).toBe("3");
    button("Back")?.click();
    expect(title()).toBe(WELCOME_TEXT.howTitle);
  });

  it("still offers a PIN on the way back if saving it failed", async () => {
    render({ start: 3, setPin: () => Promise.reject(new Error("offline")) });
    await settle();
    type("1234");
    await vi.waitFor(() => {
      expect(pinTitle()).toBe(WELCOME_TEXT.pinConfirm);
    });
    type("1234");
    await vi.waitFor(() => {
      expect(document.querySelector("[role=alert]")).not.toBeNull();
    });
    button("Skip for now")?.click();
    button("Back")?.click();
    expect(title()).toBe(WELCOME_TEXT.pinTitle);
  });

  it("eases from one step to the next", async () => {
    reduceMotion(false);
    render();
    button("Get started")?.click();
    // The old step can't be used while it leaves.
    expect(document.querySelector<HTMLElement>("main")?.inert).toBe(true);
    await vi.waitFor(() => {
      expect(title()).toBe(WELCOME_TEXT.howTitle);
    });
    expect(document.querySelectorAll("main")).toHaveLength(1);
    expect(document.activeElement).toBe(document.querySelector("h1"));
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
