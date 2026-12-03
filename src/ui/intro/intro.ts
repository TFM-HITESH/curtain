import type { ActionResult } from "@/platform";
import { h } from "../dom/h";
import { createPinDialog, type PinDialog } from "../pin/pin-dialog";
import { PIN_TEXT, type IntroText } from "../strings";

/**
 * What turning Guest mode on does, shown the first time it's turned on.
 *
 * Three short points, an offer to set a PIN while it matters most, and the
 * button that turns Guest mode on. Cancelling leaves it off. The PIN is
 * chosen and typed twice in place, then the dialog comes back with Turn on.
 * Focus stays in the dialog while it's open, and Escape cancels.
 */

export interface IntroOptions {
  readonly text: IntroText;
  /** Whether a PIN is already set, so there's no need to offer one. */
  readonly pinSet: boolean;
  readonly setPin: (pin: string) => Promise<ActionResult>;
  /** Turns Guest mode on. */
  readonly turnOn: () => Promise<ActionResult>;
  /** Called once: `true` after Guest mode turned on, `false` on cancel. */
  readonly onClose: (done: boolean) => void;
}

export interface Intro {
  readonly element: HTMLElement;
  /** Moves focus to the main button. */
  focus(): void;
  /** Closes as if Cancel was pressed. */
  cancel(): void;
}

const TITLE_ID = "curtain-intro-title";

export function createIntro({
  text,
  pinSet: alreadySet,
  setPin,
  turnOn: start,
  onClose,
}: IntroOptions): Intro {
  let closed = false;
  let starting = false;
  let pinSet = alreadySet;
  let justSet = false;
  let pinDialog: PinDialog | null = null;

  const element = h("div", {
    role: "dialog",
    "aria-modal": "true",
    "aria-labelledby": TITLE_ID,
    "data-pin-dialog": true,
    "data-intro": true,
    onKeydown: onKey,
  });

  function close(done: boolean) {
    if (closed) return;
    closed = true;
    pinDialog?.destroy();
    onClose(done);
  }

  function button(
    label: string,
    onClick: () => void,
    kind: "primary" | "secondary",
  ) {
    return h(
      "button",
      { type: "button", [`data-intro-${kind}`]: true, onClick },
      label,
    );
  }

  /** The points, the PIN offer and the buttons. */
  function overview() {
    pinDialog?.destroy();
    pinDialog = null;
    const message = h("p", { "data-pin-message": true });
    const turnOn = button(
      text.turnOn,
      () => {
        void go(message);
      },
      "primary",
    );
    const pin = pinSet
      ? h(
          "p",
          { "data-intro-pin": true, role: justSet ? "status" : null },
          justSet ? text.pinSet : text.pinAlreadySet,
        )
      : h(
          "div",
          { "data-intro-pin": true },
          h("p", null, text.pinOffer),
          button(text.setPin, choose, "secondary"),
        );
    element.replaceChildren(
      h("h2", { id: TITLE_ID, "data-pin-title": true }, text.title),
      h(
        "ul",
        { "data-intro-points": true },
        h("li", null, text.pointHide),
        h("li", null, text.pointSave),
        h("li", null, text.pointBack),
      ),
      pin,
      message,
      h(
        "div",
        { "data-intro-actions": true },
        button(
          text.cancel,
          () => {
            close(false);
          },
          "secondary",
        ),
        turnOn,
      ),
    );
    turnOn.focus();
  }

  async function go(message: HTMLElement) {
    if (starting || closed) return;
    starting = true;
    let result: ActionResult | null;
    try {
      result = await start();
    } catch {
      result = null;
    } finally {
      starting = false;
    }
    if (result?.ok) {
      close(true);
      return;
    }
    message.textContent = text.failed;
    message.setAttribute("role", "alert");
  }

  /** A PIN step in place, with a way back. */
  function pinStep(dialog: PinDialog) {
    pinDialog?.destroy();
    pinDialog = dialog;
    element.replaceChildren(
      dialog.element,
      h(
        "div",
        { "data-intro-actions": true },
        button(text.back, overview, "secondary"),
      ),
    );
    dialog.focus();
  }

  function choose(message?: string) {
    let first = "";
    pinStep(
      createPinDialog({
        title: text.pinChoose,
        body: text.pinHint,
        text: PIN_TEXT,
        inline: true,
        ...(message === undefined ? {} : { message }),
        submit: (value) => {
          first = value;
          return Promise.resolve({ ok: true });
        },
        onClose: () => {
          confirm(first);
        },
      }),
    );
  }

  function confirm(first: string) {
    let matched = true;
    pinStep(
      createPinDialog({
        title: text.pinConfirm,
        body: text.pinHint,
        text: PIN_TEXT,
        inline: true,
        submit: (value) => {
          matched = value === first;
          return matched ? setPin(value) : Promise.resolve({ ok: true });
        },
        onClose: (done) => {
          if (!done) return;
          if (!matched) {
            choose(text.pinMismatch);
            return;
          }
          pinSet = true;
          justSet = true;
          overview();
        },
      }),
    );
  }

  /** Keeps Tab inside the dialog and lets Escape cancel. */
  function onKey(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      close(false);
      return;
    }
    if (event.key !== "Tab") return;
    const stops = [
      ...element.querySelectorAll<HTMLElement>("button, input"),
    ].filter((stop) => !(stop as HTMLButtonElement).disabled);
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

  overview();

  return {
    element,
    focus() {
      (
        element.querySelector<HTMLElement>("[data-intro-primary]") ??
        element.querySelector<HTMLElement>("input")
      )?.focus();
    },
    cancel() {
      close(false);
    },
  };
}
