import type { SiteDefinition } from "../site/definition";
import { MODE_ATTRIBUTE, OK_ATTRIBUTE, guardCss } from "./guard-css";

/**
 * Puts the guard stylesheet in place and keeps it there.
 *
 * Installed at `document_start`, before the site renders anything. The mode
 * starts as `pending`, which hides like Guest mode, and switches once storage
 * answers. Sites rewrite `<html>` and `<head>` as they load, so the mode
 * attribute and the stylesheet are put back if anything removes them.
 *
 * Turning Guest mode on from off can fade: the browser takes a picture of the
 * page, Guest mode starts underneath, and the picture fades into it, so what
 * goes away fades out. It costs the same however much the page holds. A page
 * that loads in Guest mode, a tab in the background, a reader who prefers
 * reduced motion, or a browser without view transitions gets no fade.
 */

export type Mode = "pending" | "guest" | "off";

export interface SetModeOptions {
  /** Fade into the new mode, when turning Guest mode on from off. */
  readonly fade?: boolean;
}

export interface Concealer {
  readonly mode: Mode;
  setMode(mode: Mode, options?: SetModeOptions): void;
  /** Removes the stylesheet and the mode. Only for teardown and tests. */
  stop(): void;
}

/** The longest Guest mode waits for the browser to take its picture. */
export const FADE_LIMIT_MS = 1000;

export function installConcealer(
  site: SiteDefinition,
  doc: Document = document,
): Concealer {
  const root = doc.documentElement;
  let mode: Mode = "pending";
  /** The mode still on the page while the browser takes its picture. */
  let before: Mode | null = null;
  let fadeLimit: ReturnType<typeof setTimeout> | undefined;

  const style = doc.createElement("style");
  style.setAttribute("data-curtain-guard", "");
  style.textContent = guardCss(site);

  function apply() {
    const shown = before ?? mode;
    if (root.getAttribute(MODE_ATTRIBUTE) !== shown) {
      root.setAttribute(MODE_ATTRIBUTE, shown);
    }
    if (!style.isConnected) root.append(style);
  }

  function endFade() {
    before = null;
    clearTimeout(fadeLimit);
    fadeLimit = undefined;
  }

  /** Called once the picture is taken: the new mode goes on underneath it. */
  const fadeIn = () => {
    if (before === null) return;
    endFade();
    apply();
  };

  /** Whether someone is looking at this page, wants motion, and can have it. */
  function canFade(): boolean {
    const view = doc.defaultView;
    if (!view || !("startViewTransition" in doc)) return false;
    if (doc.visibilityState !== "visible") return false;
    return !view.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function fade(from: Mode) {
    before = from;
    fadeLimit = setTimeout(fadeIn, FADE_LIMIT_MS);
    try {
      doc.startViewTransition(fadeIn);
    } catch {
      fadeIn();
    }
  }

  apply();
  const observer = new MutationObserver(apply);
  observer.observe(root, {
    attributes: true,
    attributeFilter: [MODE_ATTRIBUTE],
    childList: true,
  });

  return {
    get mode() {
      return mode;
    },
    setMode(next, options = {}) {
      // Turning on often renders again straight away; the fade carries on.
      if (next === mode && before !== null) return;
      const fadeNow =
        options.fade === true &&
        next === "guest" &&
        mode === "off" &&
        canFade();
      const from = mode;
      endFade();
      mode = next;
      if (fadeNow) fade(from);
      apply();
    },
    stop() {
      endFade();
      observer.disconnect();
      style.remove();
      root.removeAttribute(MODE_ATTRIBUTE);
    },
  };
}

/** Allows an item to show. The only way anything becomes visible. */
export function reveal(element: Element): void {
  element.setAttribute(OK_ATTRIBUTE, "");
}

/** Hides an item again, for example when it stops belonging to the session. */
export function conceal(element: Element): void {
  element.removeAttribute(OK_ATTRIBUTE);
}
