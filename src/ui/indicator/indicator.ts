import { resolveTheme, type IndicatorSpec, type SiteTheme } from "@/engine";
import { easeAway } from "../dom/ease-away";
import type { IndicatorText } from "../strings";
import { INDICATOR_ATTRIBUTE, indicatorCss } from "./indicator-css";

/**
 * The quiet pill that shows Guest mode is on.
 *
 * It sits next to an element in the site's header, drawn with the site's own
 * tokens. Sites re-render their header as they load and navigate, so the pill
 * follows the anchor. If the anchor can't be found for a moment, the pill
 * becomes a small chip in the top corner instead, so the sign that Guest mode
 * is on never disappears. Clicking it explains Guest mode and offers a way out.
 */

export interface IndicatorOptions {
  /** Where the pill goes. Without one, it's always the corner chip. */
  readonly spec?: IndicatorSpec | undefined;
  /** The site's design tokens. */
  readonly theme?: SiteTheme | undefined;
  readonly text: IndicatorText;
  readonly onExit: () => void;
  readonly doc?: Document;
  /** How long to wait for the anchor before showing the corner chip. */
  readonly fallbackDelayMs?: number;
}

export type IndicatorPlacement = "anchored" | "fallback";

export interface Indicator {
  /** Shows the pill. With `easeIn`, it eases in, as when Guest mode turns on. */
  show(options?: { readonly easeIn?: boolean }): void;
  /** `easeOut` when Guest mode itself ends, mirroring `easeIn`. */
  hide(options?: { readonly easeOut?: boolean }): void;
  /** Where the pill is now, or `null` if it isn't on the page. */
  readonly placement: IndicatorPlacement | null;
}

const FALLBACK_ATTRIBUTE = "data-curtain-indicator-fallback";
const DETAILS_ID = "curtain-indicator-details";
const ENTER_ATTRIBUTE = "data-curtain-indicator-enter";
const SVG = "http://www.w3.org/2000/svg";
/** Leaving mirrors arriving: up a little as it fades. */
const EASE_OUT_FRAMES: Keyframe[] = [
  { opacity: 1, transform: "none" },
  { opacity: 0, transform: "translateY(-4px)" },
];

/** Long enough for a site to render its header on a normal load. */
export const FALLBACK_DELAY_MS = 2000;

/** Screen readers miss text added along with its live region, so it comes a moment later. */
const ANNOUNCE_DELAY_MS = 150;

export function createIndicator({
  spec,
  theme,
  text,
  onExit,
  doc = document,
  fallbackDelayMs = FALLBACK_DELAY_MS,
}: IndicatorOptions): Indicator {
  const view = doc.defaultView ?? window;
  let root: HTMLElement | null = null;
  let pill: HTMLButtonElement | null = null;
  let details: HTMLElement | null = null;
  let status: HTMLElement | null = null;
  let style: HTMLStyleElement | null = null;
  let observer: MutationObserver | null = null;
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
  let announceTimer: ReturnType<typeof setTimeout> | undefined;
  /** Finishes the pill that's easing out, if there is one. */
  let leaving: (() => void) | null = null;

  function container(): Element {
    // `<body>` doesn't exist yet early in a page's load.
    const body = doc.body as HTMLElement | null;
    return body ?? doc.documentElement;
  }

  function build(): HTMLElement {
    const element = doc.createElement("div");
    element.setAttribute(INDICATOR_ATTRIBUTE, "");

    const button = doc.createElement("button");
    button.type = "button";
    button.setAttribute("data-curtain-indicator-pill", "");
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", DETAILS_ID);
    button.title = text.tooltip;
    // A green dot says it's on; the arrow says it opens the way out.
    const dot = doc.createElement("span");
    dot.setAttribute("data-curtain-indicator-dot", "");
    const label = doc.createElement("span");
    label.setAttribute("data-curtain-indicator-label", "");
    label.textContent = text.label;
    button.append(dot, label, arrow());
    button.addEventListener("click", () => {
      if (details) close();
      else open();
    });

    element.append(button);
    pill = button;
    return element;
  }

  function arrow(): SVGSVGElement {
    const svg = doc.createElementNS(SVG, "svg");
    svg.setAttribute("width", "12");
    svg.setAttribute("height", "12");
    svg.setAttribute("viewBox", "0 0 12 12");
    svg.setAttribute("aria-hidden", "true");
    const path = doc.createElementNS(SVG, "path");
    path.setAttribute("d", "M3 4.5l3 3 3-3");
    svg.append(path);
    return svg;
  }

  function buildDetails(): HTMLElement {
    const element = doc.createElement("div");
    element.id = DETAILS_ID;
    element.setAttribute("data-curtain-indicator-details", "");
    element.setAttribute("role", "dialog");
    element.setAttribute("aria-label", text.label);

    const body = doc.createElement("p");
    body.textContent = text.details;

    const exit = doc.createElement("button");
    exit.type = "button";
    exit.textContent = text.exit;
    exit.addEventListener("click", () => {
      // The PIN dialog hands focus back to whatever had it, so make that the pill.
      close({ refocus: true });
      onExit();
    });

    element.append(body, exit);
    return element;
  }

  function ensureStyle() {
    if (style) return;
    const sheet = doc.createElement("style");
    const read = () => {
      sheet.textContent = indicatorCss(resolveTheme(doc, theme));
    };
    style = sheet;
    sheet.setAttribute("data-curtain-indicator-style", "");
    read();
    doc.documentElement.append(sheet);
    // The site's own styles may still be loading, so the look is read again.
    if (doc.readyState !== "complete")
      view.addEventListener("load", read, { once: true });
  }

  /** Opens the details below the pill, inside the viewport. */
  function open() {
    if (!pill || details) return;
    ensureStyle();
    details = buildDetails();
    const rect = pill.getBoundingClientRect();
    const right = Math.max(8, view.innerWidth - rect.right);
    details.style.setProperty("top", `${String(rect.bottom + 8)}px`);
    details.style.setProperty("right", `${String(right)}px`);
    container().append(details);
    pill.setAttribute("aria-expanded", "true");
    details.querySelector("button")?.focus();
    doc.addEventListener("keydown", onKeydown, true);
    doc.addEventListener("pointerdown", onPointerdown, true);
    view.addEventListener("resize", onViewChange);
    view.addEventListener("scroll", onViewChange, true);
  }

  function close({ refocus = false } = {}) {
    if (!details) return;
    details.remove();
    details = null;
    pill?.setAttribute("aria-expanded", "false");
    if (refocus) pill?.focus();
    doc.removeEventListener("keydown", onKeydown, true);
    doc.removeEventListener("pointerdown", onPointerdown, true);
    view.removeEventListener("resize", onViewChange);
    view.removeEventListener("scroll", onViewChange, true);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close({ refocus: true });
  }

  function onPointerdown(event: Event) {
    const target = event.target as Node | null;
    if (target && (details?.contains(target) || pill?.contains(target))) return;
    close();
  }

  const onViewChange = () => {
    close();
  };

  function anchored(anchor: Element) {
    if (!root) return;
    const before = spec?.position !== "after";
    const inPlace = before
      ? root.nextElementSibling === anchor
      : root.previousElementSibling === anchor;
    if (inPlace) return;
    ensureStyle();
    root.removeAttribute(FALLBACK_ATTRIBUTE);
    if (before) anchor.before(root);
    else anchor.after(root);
  }

  function fallback() {
    fallbackTimer = undefined;
    if (!root || root.isConnected) return;
    ensureStyle();
    root.setAttribute(FALLBACK_ATTRIBUTE, "");
    container().append(root);
  }

  /** Puts the pill next to the anchor, or in the corner if it's gone. */
  function place() {
    if (!root) return;
    const anchor = spec ? doc.querySelector(spec.anchor) : null;
    if (anchor) {
      clearTimeout(fallbackTimer);
      fallbackTimer = undefined;
      anchored(anchor);
      return;
    }
    // Still on the page, next to where the anchor was or in the corner.
    if (root.isConnected || fallbackTimer !== undefined) return;
    if (!spec) fallback();
    else fallbackTimer = setTimeout(fallback, fallbackDelayMs);
  }

  function announce() {
    status = doc.createElement("div");
    status.setAttribute("data-curtain-indicator-status", "");
    status.setAttribute("role", "status");
    // Visually hidden inline, so it never shows before the styles load, and
    // pinned, so it never makes the page taller and adds scrollbars.
    status.style.cssText =
      "position:fixed;top:0;left:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
    container().append(status);
    announceTimer = setTimeout(() => {
      if (status) status.textContent = text.announcement;
    }, ANNOUNCE_DELAY_MS);
  }

  return {
    show({ easeIn = false } = {}) {
      if (root) return;
      leaving?.();
      root = build();
      if (easeIn) {
        // Only once: the pill moves whenever the site redraws its header,
        // which would play the animation again.
        const element = root;
        element.setAttribute(ENTER_ATTRIBUTE, "");
        element.addEventListener(
          "animationend",
          () => {
            element.removeAttribute(ENTER_ATTRIBUTE);
          },
          { once: true },
        );
      }
      place();
      announce();
      observer = new MutationObserver(place);
      observer.observe(doc.documentElement, { childList: true, subtree: true });
    },
    hide({ easeOut = false } = {}) {
      observer?.disconnect();
      observer = null;
      clearTimeout(fallbackTimer);
      fallbackTimer = undefined;
      clearTimeout(announceTimer);
      close();
      status?.remove();
      status = null;
      if (!root) return;
      const element = root;
      const sheet = style;
      root = null;
      pill = null;
      style = null;
      const remove = () => {
        element.remove();
        sheet?.remove();
        leaving = null;
      };
      if (easeOut) leaving = easeAway(element, EASE_OUT_FRAMES, 150, remove);
      else remove();
    },
    get placement() {
      if (!root?.isConnected) return null;
      return root.hasAttribute(FALLBACK_ATTRIBUTE) ? "fallback" : "anchored";
    },
  };
}
