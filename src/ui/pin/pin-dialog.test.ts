// @vitest-environment happy-dom
import type { ActionResult } from "@/platform";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PIN_TEXT } from "../strings";
import { createPinDialog, formatWait, type PinDialog } from "./pin-dialog";

let dialog: PinDialog | undefined;

afterEach(() => {
  dialog?.destroy();
  dialog = undefined;
  document.body.replaceChildren();
  vi.useRealTimers();
});

function make({
  submit = vi.fn(() => Promise.resolve<ActionResult>({ ok: true })),
  onClose = vi.fn(),
  lockedForMs,
  now,
}: {
  submit?: (pin: string) => Promise<ActionResult>;
  onClose?: (done: boolean) => void;
  lockedForMs?: number;
  now?: () => number;
} = {}) {
  dialog = createPinDialog({
    title: "Exit guest mode",
    body: "Enter your PIN.",
    text: PIN_TEXT,
    submit,
    onClose,
    ...(lockedForMs === undefined ? {} : { lockedForMs }),
    ...(now === undefined ? {} : { now }),
  });
  document.body.append(dialog.element);
  dialog.focus();
  return { dialog, submit, onClose };
}

const digits = () => [
  ...document.querySelectorAll<HTMLInputElement>("[data-pin-digit]"),
];
function digit(index: number): HTMLInputElement {
  const input = digits()[index];
  if (!input) throw new Error(`No box ${String(index)}`);
  return input;
}
const message = () => document.querySelector("[data-pin-message]");
const heading = () => document.querySelector("[data-pin-title]")?.textContent;
function cancel(): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>("[data-pin-cancel]");
  if (!button) throw new Error("No Cancel button");
  return button;
}

function typeDigit(value: string) {
  const input = document.activeElement as HTMLInputElement;
  input.value += value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function type(pin: string) {
  for (const char of pin) typeDigit(char);
}

function key(target: Element, name: string, shiftKey = false) {
  const event = new KeyboardEvent("keydown", {
    key: name,
    shiftKey,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("formatWait", () => {
  it("shows minutes and seconds, rounding up", () => {
    expect(formatWait(24_000)).toBe("0:24");
    expect(formatWait(23_100)).toBe("0:24");
    expect(formatWait(5_000)).toBe("0:05");
    expect(formatWait(90_000)).toBe("1:30");
  });
});

describe("createPinDialog", () => {
  it("is a labelled modal dialog with four boxes and Cancel", () => {
    make();
    const element = document.querySelector("[role=dialog]");
    expect(element?.getAttribute("aria-modal")).toBe("true");
    expect(element?.getAttribute("aria-labelledby")).toBe("curtain-pin-title");
    expect(heading()).toBe("Exit guest mode");
    expect(digits().map((input) => input.getAttribute("aria-label"))).toEqual([
      "Digit 1",
      "Digit 2",
      "Digit 3",
      "Digit 4",
    ]);
    expect(digit(0).getAttribute("inputmode")).toBe("numeric");
    expect(cancel().textContent).toBe("Cancel");
    expect(document.activeElement).toBe(digit(0));
  });

  it("moves along as digits are typed and checks the fourth", async () => {
    const { submit, onClose } = make();
    typeDigit("1");
    expect(document.activeElement).toBe(digit(1));
    type("23");
    expect(submit).not.toHaveBeenCalled();
    typeDigit("4");
    expect(submit).toHaveBeenCalledWith("1234");
    expect(digit(0).disabled).toBe(true);
    await settle();
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it("ignores anything but digits", () => {
    make();
    typeDigit("a");
    expect(digit(0).value).toBe("");
    expect(document.activeElement).toBe(digit(0));
    typeDigit("7");
    expect(digit(0).value).toBe("7");
  });

  it("keeps only the newest digit typed into a full box", () => {
    make();
    digit(0).value = "1";
    digit(0).focus();
    typeDigit("5");
    expect(digit(0).value).toBe("5");
  });

  it("goes back with Backspace and moves with the arrow keys", () => {
    make();
    type("12");
    expect(document.activeElement).toBe(digit(2));
    expect(key(digit(2), "Backspace").defaultPrevented).toBe(true);
    expect(digit(1).value).toBe("");
    expect(document.activeElement).toBe(digit(1));

    // A box with a digit clears itself as usual.
    digit(0).focus();
    expect(key(digit(0), "Backspace").defaultPrevented).toBe(false);
    // The first box has nowhere to go back to.
    digit(0).value = "";
    expect(key(digit(0), "Backspace").defaultPrevented).toBe(false);

    key(digit(0), "ArrowRight");
    expect(document.activeElement).toBe(digit(1));
    key(digit(1), "ArrowLeft");
    expect(document.activeElement).toBe(digit(0));
    key(digit(0), "Enter");
    expect(document.activeElement).toBe(digit(0));
  });

  it("fills the boxes from a paste", () => {
    const { submit } = make();
    const paste = (text: string) => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", {
        value: { getData: () => text },
      });
      digit(0).dispatchEvent(event);
      return event;
    };

    expect(paste("no digits").defaultPrevented).toBe(true);
    expect(digit(0).value).toBe("");

    paste("1 2");
    expect(digits().map((input) => input.value)).toEqual(["1", "2", "", ""]);
    expect(document.activeElement).toBe(digit(2));
    expect(submit).not.toHaveBeenCalled();

    paste("PIN: 9876 5");
    expect(submit).toHaveBeenCalledWith("9876");
  });

  it("treats a paste without clipboard data as empty", () => {
    make();
    digit(0).dispatchEvent(
      new Event("paste", { bubbles: true, cancelable: true }),
    );
    expect(digit(0).value).toBe("");
  });

  it("clears and says how many tries are left after a wrong PIN", async () => {
    const results: ActionResult[] = [
      { ok: false, reason: "wrong-pin", attemptsLeft: 4 },
      { ok: false, reason: "wrong-pin", attemptsLeft: 1 },
    ];
    const { onClose } = make({
      submit: () => Promise.resolve(results.shift() ?? { ok: true }),
    });
    type("1111");
    await settle();
    expect(message()?.textContent).toBe("That's not it. 4 tries left.");
    expect(message()?.getAttribute("role")).toBe("alert");
    expect(digits().every((input) => input.value === "")).toBe(true);
    expect(digit(0).disabled).toBe(false);
    expect(document.activeElement).toBe(digit(0));
    expect(
      document.querySelector("[data-pin-digits]")?.hasAttribute("data-wrong"),
    ).toBe(true);

    typeDigit("2");
    expect(
      document.querySelector("[data-pin-digits]")?.hasAttribute("data-wrong"),
    ).toBe(false);
    type("222");
    await settle();
    expect(message()?.textContent).toBe("That's not it. 1 try left.");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("locks the boxes and counts down after too many tries", async () => {
    vi.useFakeTimers();
    let time = 0;
    const now = () => time;
    make({
      submit: () =>
        Promise.resolve({
          ok: false,
          reason: "locked-out",
          retryInMs: 2_000,
        }),
      now,
    });
    type("1111");
    vi.runAllTicks();
    await Promise.resolve();
    await Promise.resolve();

    expect(heading()).toBe("Too many tries");
    expect(message()?.textContent).toBe("Try again in 0:02");
    expect(message()?.getAttribute("role")).toBe("status");
    expect(digits().every((input) => input.disabled)).toBe(true);
    expect(document.activeElement).toBe(cancel());

    time = 1_000;
    vi.advanceTimersByTime(1_000);
    expect(message()?.textContent).toBe("Try again in 0:01");

    time = 2_000;
    vi.advanceTimersByTime(1_000);
    expect(heading()).toBe("Exit guest mode");
    expect(message()?.textContent).toBe("");
    expect(message()?.hasAttribute("role")).toBe(false);
    expect(digits().every((input) => !input.disabled)).toBe(true);
    expect(document.activeElement).toBe(digit(0));
  });

  it("starts locked when a lockout is already running", () => {
    vi.useFakeTimers();
    make({ lockedForMs: 24_000, now: () => 0 });
    expect(heading()).toBe("Too many tries");
    expect(message()?.textContent).toBe("Try again in 0:24");
    expect(document.activeElement).toBe(cancel());
    dialog?.focus();
    expect(document.activeElement).toBe(cancel());
  });

  it("lets them try again if the check fails", async () => {
    const { onClose } = make({ submit: () => Promise.reject(new Error("x")) });
    type("1234");
    await settle();
    expect(message()?.textContent).toBe("Something went wrong. Try again.");
    expect(digit(0).disabled).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes when there's nothing to ask for any more", async () => {
    const { onClose } = make({
      submit: () => Promise.resolve({ ok: false, reason: "no-pin" }),
    });
    type("1234");
    await settle();
    expect(onClose).toHaveBeenCalledWith(false);
  });

  it("checks only once at a time", () => {
    const submit = vi.fn(() => new Promise<ActionResult>(() => undefined));
    make({ submit });
    type("1234");
    digit(3).value = "5";
    digit(3).dispatchEvent(new Event("input", { bubbles: true }));
    expect(submit).toHaveBeenCalledOnce();
  });

  it("cancels with the button, Escape or cancel()", () => {
    const first = make();
    cancel().click();
    expect(first.onClose).toHaveBeenCalledWith(false);
    // Closing again does nothing.
    first.dialog.cancel();
    expect(first.onClose).toHaveBeenCalledOnce();

    document.body.replaceChildren();
    const second = make();
    const escape = key(digit(0), "Escape");
    expect(escape.defaultPrevented).toBe(true);
    expect(second.onClose).toHaveBeenCalledWith(false);

    document.body.replaceChildren();
    const third = make();
    third.dialog.cancel();
    expect(third.onClose).toHaveBeenCalledWith(false);
  });

  it("ignores an answer that comes after cancel", async () => {
    let answer: (result: ActionResult) => void = () => undefined;
    const { onClose } = make({
      submit: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    type("1234");
    cancel().click();
    answer({ ok: true });
    await settle();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledWith(false);
  });

  it("keeps Tab inside the dialog", () => {
    make();
    const button = cancel();
    button.focus();
    expect(key(button, "Tab").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(digit(0));

    expect(key(digit(0), "Tab", true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(button);

    // In the middle, Tab moves as usual.
    digit(1).focus();
    expect(key(digit(1), "Tab").defaultPrevented).toBe(false);
    expect(key(digit(1), "Tab", true).defaultPrevented).toBe(false);
  });

  it("skips disabled boxes when keeping Tab inside", () => {
    vi.useFakeTimers();
    make({ lockedForMs: 5_000, now: () => 0 });
    const button = cancel();
    expect(key(button, "Tab").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(button);
    expect(key(button, "Tab", true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(button);
  });
});
