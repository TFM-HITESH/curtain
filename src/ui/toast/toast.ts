import { resolveTheme, type SiteTheme } from "@/engine";
import type { ToastText } from "../strings";
import { TOAST_ATTRIBUTE, toastCss } from "./toast-css";

/**
 * The notice that Guest mode just turned on.
 *
 * Turning on hides things at once, which can feel like nothing happened, so a
 * short notice says what did, with a way straight back out. It goes away by
 * itself, but waits while the pointer or focus is on it. It isn't announced:
 * the pill already tells screen readers that Guest mode is on.
 */

export interface ToastOptions {
  /** The site's design tokens. */
  readonly theme?: SiteTheme | undefined;
  readonly text: ToastText;
  readonly onExit: () => void;
  readonly doc?: Document;
  /** How long the toast stays. */
  readonly durationMs?: number;
}

export interface Toast {
  show(): void;
  hide(): void;
  readonly shown: boolean;
}

/** Long enough to read the toast and reach its button. */
export const TOAST_DURATION_MS = 4000;

export function createToast({
  theme,
  text,
  onExit,
  doc = document,
  durationMs = TOAST_DURATION_MS,
}: ToastOptions): Toast {
  let root: HTMLElement | null = null;
  let style: HTMLStyleElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Whether the pointer or focus is on the toast. */
  let held = { pointer: false, focus: false };

  function startTimer() {
    clearTimeout(timer);
    timer = setTimeout(hide, durationMs);
  }

  function hold(part: keyof typeof held, on: boolean) {
    held = { ...held, [part]: on };
    if (held.pointer || held.focus) clearTimeout(timer);
    else startTimer();
  }

  function build(): HTMLElement {
    const element = doc.createElement("div");
    element.setAttribute(TOAST_ATTRIBUTE, "");

    const message = doc.createElement("p");
    const title = doc.createElement("span");
    title.textContent = text.title;
    const detail = doc.createElement("span");
    detail.setAttribute("data-curtain-toast-detail", "");
    detail.textContent = ` · ${text.detail}`;
    message.append(title, detail);

    const exit = doc.createElement("button");
    exit.type = "button";
    exit.textContent = text.exit;
    exit.addEventListener("click", () => {
      hide();
      onExit();
    });

    element.append(message, exit);
    element.addEventListener("pointerenter", () => {
      hold("pointer", true);
    });
    element.addEventListener("pointerleave", () => {
      hold("pointer", false);
    });
    element.addEventListener("focusin", () => {
      hold("focus", true);
    });
    element.addEventListener("focusout", () => {
      hold("focus", false);
    });
    return element;
  }

  function hide() {
    clearTimeout(timer);
    timer = undefined;
    held = { pointer: false, focus: false };
    root?.remove();
    root = null;
    style?.remove();
    style = null;
  }

  return {
    show() {
      hide();
      style = doc.createElement("style");
      style.setAttribute("data-curtain-toast-style", "");
      style.textContent = toastCss(resolveTheme(doc, theme));
      doc.documentElement.append(style);
      root = build();
      // `<body>` doesn't exist yet early in a page's load.
      const body = doc.body as HTMLElement | null;
      (body ?? doc.documentElement).append(root);
      startTimer();
    },
    hide,
    get shown() {
      return root?.isConnected === true;
    },
  };
}
