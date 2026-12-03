// @vitest-environment happy-dom
import type { ActionResult } from "@/platform";
import { afterEach, describe, expect, it, vi } from "vitest";
import { INTRO_TEXT } from "../strings";
import { createIntro } from "./intro";

afterEach(() => {
  document.body.replaceChildren();
});

const ok = (): Promise<ActionResult> => Promise.resolve({ ok: true });

function make({
  pinSet = false,
  setPin = vi.fn(ok),
  turnOn = vi.fn(ok),
}: {
  pinSet?: boolean;
  setPin?: (pin: string) => Promise<ActionResult>;
  turnOn?: () => Promise<ActionResult>;
} = {}) {
  const onClose = vi.fn();
  const intro = createIntro({
    text: INTRO_TEXT,
    pinSet,
    setPin,
    turnOn,
    onClose,
  });
  document.body.append(intro.element);
  intro.focus();
  return { intro, setPin, turnOn, onClose };
}

const find = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent === label,
  );
const title = () => document.querySelector("[data-pin-title]")?.textContent;

function type(pin: string) {
  for (const char of pin) {
    const input = document.activeElement as HTMLInputElement;
    input.value = char;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function key(name: string, shiftKey = false) {
  document.activeElement?.dispatchEvent(
    new KeyboardEvent("keydown", { key: name, shiftKey, bubbles: true }),
  );
}

describe("createIntro", () => {
  it("explains Guest mode and focuses Turn on", () => {
    const { intro } = make();
    expect(intro.element.getAttribute("role")).toBe("dialog");
    expect(title()).toBe(INTRO_TEXT.title);
    expect(
      [...document.querySelectorAll("li")].map((item) => item.textContent),
    ).toEqual([
      INTRO_TEXT.pointHide,
      INTRO_TEXT.pointSave,
      INTRO_TEXT.pointBack,
    ]);
    expect(document.activeElement).toBe(find(INTRO_TEXT.turnOn));
  });

  it("turns Guest mode on and closes", async () => {
    const { turnOn, onClose } = make();
    find(INTRO_TEXT.turnOn)?.click();
    await settle();
    expect(turnOn).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it("stays open and says so when turning on fails", async () => {
    const { onClose } = make({
      turnOn: () => Promise.reject(new Error("worker gone")),
    });
    find(INTRO_TEXT.turnOn)?.click();
    await settle();
    expect(onClose).not.toHaveBeenCalled();
    const message = document.querySelector("[data-pin-message]");
    expect(message?.textContent).toBe(INTRO_TEXT.failed);
    expect(message?.getAttribute("role")).toBe("alert");
  });

  it("leaves Guest mode off on Cancel, Escape or cancel()", () => {
    const first = make();
    find(INTRO_TEXT.cancel)?.click();
    expect(first.onClose).toHaveBeenCalledWith(false);
    expect(first.turnOn).not.toHaveBeenCalled();

    document.body.replaceChildren();
    const second = make();
    key("Escape");
    expect(second.onClose).toHaveBeenCalledWith(false);

    document.body.replaceChildren();
    const third = make();
    third.intro.cancel();
    third.intro.cancel();
    expect(third.onClose).toHaveBeenCalledTimes(1);
  });

  it("sets a PIN in place, then comes back to Turn on", async () => {
    const { setPin } = make();
    find(INTRO_TEXT.setPin)?.click();
    expect(title()).toBe(INTRO_TEXT.pinChoose);
    type("1234");
    await settle();
    expect(title()).toBe(INTRO_TEXT.pinConfirm);
    type("1234");
    await settle();
    expect(setPin).toHaveBeenCalledWith("1234");
    expect(title()).toBe(INTRO_TEXT.title);
    const note = document.querySelector("[data-intro-pin]");
    expect(note?.textContent).toBe(INTRO_TEXT.pinSet);
    expect(note?.getAttribute("role")).toBe("status");
    expect(find(INTRO_TEXT.setPin)).toBeUndefined();
    expect(document.activeElement).toBe(find(INTRO_TEXT.turnOn));
  });

  it("asks again when the two PINs differ", async () => {
    const { setPin } = make();
    find(INTRO_TEXT.setPin)?.click();
    type("1234");
    await settle();
    type("4321");
    await settle();
    expect(setPin).not.toHaveBeenCalled();
    expect(title()).toBe(INTRO_TEXT.pinChoose);
    expect(document.querySelector("[data-pin-message]")?.textContent).toBe(
      INTRO_TEXT.pinMismatch,
    );
  });

  it("goes back from choosing a PIN without setting one", () => {
    const { setPin } = make();
    find(INTRO_TEXT.setPin)?.click();
    find(INTRO_TEXT.back)?.click();
    expect(title()).toBe(INTRO_TEXT.title);
    expect(find(INTRO_TEXT.setPin)).toBeDefined();
    expect(setPin).not.toHaveBeenCalled();
  });

  it("says a PIN is already set instead of offering one", () => {
    make({ pinSet: true });
    expect(document.querySelector("[data-intro-pin]")?.textContent).toBe(
      INTRO_TEXT.pinAlreadySet,
    );
    expect(find(INTRO_TEXT.setPin)).toBeUndefined();
  });

  it("keeps Tab inside the dialog", () => {
    make();
    const buttons = [...document.querySelectorAll<HTMLButtonElement>("button")];
    const last = buttons[buttons.length - 1];
    expect(document.activeElement).toBe(last);
    key("Tab");
    expect(document.activeElement).toBe(buttons[0]);
    key("Tab", true);
    expect(document.activeElement).toBe(last);
  });
});
