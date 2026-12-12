// @vitest-environment happy-dom
import type { ActionResult } from "@/platform";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WELCOME_TEXT } from "../strings";
import { renderWelcome, type WelcomeOptions } from "./welcome";

afterEach(() => {
  document.body.replaceChildren();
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
    expect(title()).toBe("Guest mode for your AI chats");
    expect(progress()?.getAttribute("aria-valuenow")).toBe("1");
    expect(progress()?.getAttribute("aria-valuetext")).toBe("Step 1 of 3");
    expect(document.querySelectorAll("[data-segment][data-on]")).toHaveLength(
      1,
    );
    expect(
      [...document.querySelectorAll("[data-chip]")].map(
        (chip) => chip.textContent,
      ),
    ).toEqual(["ChatGPT", "Claude", "Gemini"]);
    expect(document.body.textContent).toContain(WELCOME_TEXT.standInVideo);
  });

  it("says the assistant may still remember past chats", () => {
    render();
    expect(document.querySelector("[data-memory]")?.textContent).toBe(
      "The assistant may still remember past chats and use them in its answers. To stop that, turn off memory in the site's settings.",
    );
  });

  it("pauses and plays the loop", () => {
    render();
    const figure = document.querySelector("figure");
    button("Pause animation")?.click();
    expect(figure?.hasAttribute("data-paused")).toBe(true);
    button("Play animation")?.click();
    expect(figure?.hasAttribute("data-paused")).toBe(false);
    expect(button("Pause animation")).toBeDefined();
  });

  it("sets a PIN after it's typed twice, then moves on", async () => {
    const { setPin } = render();
    button("Get started")?.click();
    expect(title()).toBe("Protect exiting with a PIN");
    expect(progress()?.getAttribute("aria-valuenow")).toBe("2");
    await settle();
    expect(pinTitle()).toBe("Choose 4 digits");
    // Part of the page, not a dialog, and nothing to cancel.
    const group = document.querySelector("[data-pin-dialog]");
    expect(group?.getAttribute("role")).toBe("group");
    expect(group?.hasAttribute("aria-modal")).toBe(false);
    expect(button("Cancel")).toBeUndefined();

    type("1111");
    await vi.waitFor(() => {
      expect(pinTitle()).toBe("Type it again");
    });
    type("2222");
    await vi.waitFor(() => {
      expect(document.querySelector("[role=alert]")?.textContent).toBe(
        WELCOME_TEXT.pinMismatch,
      );
    });
    expect(pinTitle()).toBe("Choose 4 digits");
    expect(setPin).not.toHaveBeenCalled();

    type("1234");
    await vi.waitFor(() => {
      expect(pinTitle()).toBe("Type it again");
    });
    type("1234");
    await vi.waitFor(() => {
      expect(document.querySelector("[data-saved]")?.textContent).toBe(
        "PIN set.",
      );
    });
    expect(setPin).toHaveBeenCalledWith("1234");
    expect(document.activeElement).toBe(button("Continue"));

    button("Continue")?.click();
    expect(title()).toBe("Ways to turn it on");
  });

  it("can skip the PIN", async () => {
    const { setPin } = render({ start: 2 });
    await settle();
    button("Skip for now")?.click();
    expect(title()).toBe("Ways to turn it on");
    // Moving on puts focus on the new step's title.
    expect(document.activeElement).toBe(document.querySelector("h1"));
    expect(setPin).not.toHaveBeenCalled();
  });

  it("doesn't ask for a PIN that's already set", async () => {
    render({ start: 2, pinSet: true });
    await settle();
    expect(document.querySelector("[data-pin-dialog]")).toBeNull();
    expect(document.body.textContent).toContain(WELCOME_TEXT.pinAlreadySet);
    button("Continue")?.click();
    expect(title()).toBe("Ways to turn it on");
  });

  it("stops the PIN boxes when leaving the step", async () => {
    render({ start: 2 });
    await settle();
    button("Skip for now")?.click();
    expect(document.querySelector("[data-pin-dialog]")).toBeNull();
  });

  it("shows the ways to turn it on, and closes with Done", () => {
    const { done } = render({ start: 3 });
    expect(progress()?.getAttribute("aria-valuenow")).toBe("3");
    const cards = [...document.querySelectorAll("[data-card] h2")].map(
      (node) => node.textContent,
    );
    expect(cards).toEqual(["From your toolbar", "From each site's menu"]);
    button("Done")?.click();
    expect(done).toHaveBeenCalledOnce();
  });

  it("adds the shortcut once there is one", () => {
    render({ start: 3, shortcut: "Alt+Shift+G" });
    const cards = [...document.querySelectorAll("[data-card]")];
    expect(cards).toHaveLength(3);
    const text = cards[2]?.querySelector("[data-card-text] p")?.textContent;
    expect(text).toBe(
      "Press AltShiftG on any chat site and Guest mode turns on everywhere. Press it again to open Curtain and exit.",
    );
    expect(cards[2]?.querySelectorAll("[data-card-text] kbd")).toHaveLength(3);
  });
});
