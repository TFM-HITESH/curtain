import type { ActionResult } from "@/platform";
import { h } from "../dom/h";
import { fill } from "../format";
import type { PinText } from "../strings";

/**
 * Asking for the PIN: four boxes, checked as soon as the fourth digit is in.
 *
 * Wrong tries clear the boxes and say how many are left. After too many, the
 * boxes are disabled until the lockout ends, with a countdown. Focus stays in
 * the dialog while it's open, and Escape cancels.
 */

export const PIN_LENGTH = 4;

export interface PinDialogOptions {
  readonly title: string;
  readonly body: string;
  readonly text: PinText;
  /** Checks the PIN and acts on it, for example by turning Guest mode off. */
  readonly submit: (pin: string) => Promise<ActionResult>;
  /** Called once: `true` after the PIN was accepted, `false` on cancel. */
  readonly onClose: (done: boolean) => void;
  /** Milliseconds left of a lockout that's already running. */
  readonly lockedForMs?: number;
  /** Something to say from the start, such as why it's asking again. */
  readonly message?: string;
  /**
   * Part of a page rather than a dialog over it: a labelled group with no
   * Cancel, and focus moves freely. The page offers its own way out.
   */
  readonly inline?: boolean;
  readonly now?: () => number;
}

export interface PinDialog {
  readonly element: HTMLElement;
  /** Moves focus to the first box that can take a digit. */
  focus(): void;
  /** Closes the dialog as if Cancel was pressed. */
  cancel(): void;
  /** Stops the countdown, if one is running. */
  destroy(): void;
}

const TITLE_ID = "curtain-pin-title";
const BODY_ID = "curtain-pin-body";

/** `24000` as `0:24`. */
export function formatWait(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const rest = seconds % 60;
  return `${String(Math.floor(seconds / 60))}:${rest < 10 ? "0" : ""}${String(rest)}`;
}

export function createPinDialog({
  title,
  body,
  text,
  submit,
  onClose,
  lockedForMs = 0,
  message: opening,
  inline = false,
  now = Date.now,
}: PinDialogOptions): PinDialog {
  let closed = false;
  let checking = false;
  let lockedUntil = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const heading = h("h2", { id: TITLE_ID, "data-pin-title": true }, title);
  const message = h("p", { "data-pin-message": true });

  const digits = Array.from({ length: PIN_LENGTH }, (_, index) =>
    h("input", {
      type: "text",
      inputmode: "numeric",
      autocomplete: "off",
      spellcheck: "false",
      "aria-label": fill(text.digit, { n: String(index + 1) }),
      "data-pin-digit": true,
      onInput: () => {
        onDigitInput(index);
      },
      onKeydown: (event) => {
        onDigitKey(index, event);
      },
      onFocus: () => {
        digits[index]?.select();
      },
      onPaste: (event) => {
        onPaste(event);
      },
    }),
  );
  const digitRow = h("div", { "data-pin-digits": true }, digits);

  const cancel = h(
    "button",
    {
      type: "button",
      "data-pin-cancel": true,
      onClick: () => {
        close(false);
      },
    },
    text.cancel,
  );

  const element = h(
    "div",
    {
      role: inline ? "group" : "dialog",
      "aria-modal": inline ? null : "true",
      "aria-labelledby": TITLE_ID,
      "aria-describedby": BODY_ID,
      "data-pin-dialog": true,
      "data-inline": inline,
      onKeydown: (event) => {
        if (!inline) onDialogKey(event);
      },
    },
    heading,
    h("p", { id: BODY_ID, "data-pin-body": true }, body),
    digitRow,
    message,
    !inline && h("div", { "data-pin-actions": true }, cancel),
  );

  function close(done: boolean) {
    if (closed) return;
    closed = true;
    stopTimer();
    onClose(done);
  }

  function pin(): string {
    return digits.map((digit) => digit.value).join("");
  }

  function clear() {
    for (const digit of digits) digit.value = "";
  }

  function setDisabled(disabled: boolean) {
    for (const digit of digits) digit.disabled = disabled;
  }

  function say(content: string, role: "alert" | "status" | null = null) {
    message.textContent = content;
    if (role) message.setAttribute("role", role);
    else message.removeAttribute("role");
  }

  function focusFirstEmpty() {
    (digits.find((digit) => digit.value === "") ?? digits[0])?.focus();
  }

  function onDigitInput(index: number) {
    const digit = digits[index];
    if (!digit) return;
    digit.value = digit.value.replace(/\D/g, "").slice(-1);
    if (digit.value === "") return;
    digitRow.removeAttribute("data-wrong");
    const next = digits[index + 1];
    if (next) next.focus();
    else void check();
  }

  function onDigitKey(index: number, event: KeyboardEvent) {
    const digit = digits[index];
    if (!digit) return;
    if (event.key === "Backspace" && digit.value === "") {
      const previous = digits[index - 1];
      if (previous) {
        event.preventDefault();
        previous.value = "";
        previous.focus();
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      digits[index - 1]?.focus();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      digits[index + 1]?.focus();
    }
  }

  function onPaste(event: ClipboardEvent) {
    event.preventDefault();
    const pasted = (event.clipboardData?.getData("text") ?? "")
      .replace(/\D/g, "")
      .slice(0, PIN_LENGTH);
    if (pasted === "") return;
    digits.forEach((digit, index) => {
      digit.value = pasted[index] ?? "";
    });
    if (pasted.length === PIN_LENGTH) void check();
    else focusFirstEmpty();
  }

  /** Keeps Tab inside the dialog and lets Escape cancel. */
  function onDialogKey(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      close(false);
      return;
    }
    if (event.key !== "Tab") return;
    const stops = [...digits, cancel].filter((stop) => !stop.disabled);
    const first = stops[0];
    const last = stops[stops.length - 1];
    const active = element.ownerDocument.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  async function check() {
    if (checking || closed || pin().length < PIN_LENGTH) return;
    checking = true;
    setDisabled(true);
    let result: ActionResult | null;
    try {
      result = await submit(pin());
    } catch {
      // The worker couldn't be reached. Nothing changed, so let them retry.
      result = null;
    } finally {
      checking = false;
    }
    // Cancel may have been pressed while the worker was checking.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (closed) return;
    if (result?.ok) {
      close(true);
      return;
    }
    clear();
    if (result === null) {
      say(text.failed, "alert");
    } else if (result.reason === "wrong-pin") {
      digitRow.setAttribute("data-wrong", "");
      say(
        result.attemptsLeft === 1
          ? text.wrongOne
          : fill(text.wrongMany, { n: String(result.attemptsLeft) }),
        "alert",
      );
    } else if (result.reason === "locked-out") {
      lock(result.retryInMs);
      return;
    } else {
      // No PIN any more, or Guest mode changed meanwhile: nothing to ask.
      close(false);
      return;
    }
    setDisabled(false);
    digits[0]?.focus();
  }

  function stopTimer() {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  }

  function lock(ms: number) {
    lockedUntil = now() + ms;
    heading.textContent = text.lockedTitle;
    setDisabled(true);
    cancel.focus();
    tick();
    stopTimer();
    timer = setInterval(tick, 1000);
  }

  function tick() {
    const left = lockedUntil - now();
    if (left > 0) {
      say(fill(text.lockedRetry, { time: formatWait(left) }), "status");
      return;
    }
    stopTimer();
    heading.textContent = title;
    say("");
    setDisabled(false);
    digits[0]?.focus();
  }

  if (opening !== undefined) say(opening, "alert");
  if (lockedForMs > 0) lock(lockedForMs);

  return {
    element,
    focus() {
      if (lockedUntil > now()) cancel.focus();
      else focusFirstEmpty();
    },
    cancel() {
      close(false);
    },
    destroy: stopTimer,
  };
}
