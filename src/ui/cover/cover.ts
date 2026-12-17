import {
  COVER_ATTRIBUTE,
  PAST_ATTRIBUTE,
  resolveTheme,
  type CoverSpec,
  type SiteTheme,
} from "@/engine";
import { easeAway } from "../dom/ease-away";
import type { CoverText } from "../strings";
import { coverCss } from "./cover-css";

/**
 * The cover over a past chat or page: the only overlay Curtain ever shows.
 *
 * The guard stylesheet hides the chat area underneath as soon as the page is
 * marked as showing past content, before the cover itself even exists. The
 * cover then adds a calm, site-styled message with a way out. Sites re-render
 * their chat area as they load, so the cover moves to the current one.
 */

export interface CoverOptions {
  readonly spec: CoverSpec;
  /** The site's design tokens. */
  readonly theme?: SiteTheme | undefined;
  readonly text: CoverText;
  readonly onNewChat: () => void;
  readonly onExit: () => void;
  /** "Show this chat". Only offered while `setRevealable(true)`. */
  readonly onReveal?: () => void;
  readonly doc?: Document;
}

/** What's covered: a chat, which may be revealed, or another page. */
export type CoverKind = "chat" | "page";

export interface Cover {
  show(kind?: CoverKind): void;
  /** `easeOut` when Guest mode itself ends: it fades as the page returns. */
  hide(options?: { readonly easeOut?: boolean }): void;
  /** Offers "Show this chat" on a chat, which needs a PIN to be set. */
  setRevealable(revealable: boolean): void;
  readonly shown: boolean;
}

/** Leaving mirrors arriving: a plain fade. */
const FADE_FRAMES: Keyframe[] = [{ opacity: 1 }, { opacity: 0 }];

const LOCK_PATH =
  "M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z";

export function createCover({
  spec,
  theme,
  text,
  onNewChat,
  onExit,
  onReveal,
  doc = document,
}: CoverOptions): Cover {
  let element: HTMLElement | null = null;
  let style: HTMLStyleElement | null = null;
  let observer: MutationObserver | null = null;
  /** A chat area we made positioned, to undo on hide. */
  let positioned: HTMLElement | null = null;
  let revealable = false;
  /** Finishes the cover that's fading out, if there is one. */
  let leaving: (() => void) | null = null;
  let kind: CoverKind = "chat";
  let revealButton: HTMLButtonElement | null = null;
  let heading: HTMLElement | null = null;
  let body: HTMLElement | null = null;

  /** Fits the words and actions to what's covered. */
  function applyKind() {
    if (heading)
      heading.textContent = kind === "chat" ? text.heading : text.pageHeading;
    if (body) body.textContent = kind === "chat" ? text.body : text.pageBody;
    if (revealButton) revealButton.hidden = !(revealable && kind === "chat");
  }

  function button(label: string, onClick: () => void, kind?: string) {
    const node = doc.createElement("button");
    node.type = "button";
    node.textContent = label;
    if (kind) node.setAttribute(kind, "");
    node.addEventListener("click", onClick);
    return node;
  }

  function build(): HTMLElement {
    const root = doc.createElement("div");
    root.setAttribute(COVER_ATTRIBUTE, "");
    root.setAttribute("role", "region");
    root.setAttribute("aria-labelledby", "curtain-cover-heading");

    const panel = doc.createElement("div");
    panel.setAttribute("data-curtain-cover-panel", "");

    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("data-curtain-cover-icon", "");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("aria-hidden", "true");
    const path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", LOCK_PATH);
    svg.append(path);

    heading = doc.createElement("h2");
    heading.id = "curtain-cover-heading";
    heading.setAttribute("data-curtain-cover-heading", "");

    body = doc.createElement("p");
    body.setAttribute("data-curtain-cover-body", "");

    const actions = doc.createElement("div");
    actions.setAttribute("data-curtain-cover-actions", "");
    actions.append(
      button(text.newChat, onNewChat, "data-curtain-primary"),
      button(text.exit, onExit),
    );

    panel.append(svg, heading, body, actions);
    if (onReveal) {
      revealButton = button(text.reveal, onReveal, "data-curtain-link");
      panel.append(revealButton);
    }
    root.append(panel);
    applyKind();
    return root;
  }

  function restorePosition() {
    if (positioned) positioned.style.removeProperty("position");
    positioned = null;
  }

  /** Puts the cover in the current chat area, if there is one. */
  function place() {
    if (!element) return;
    const target = doc.querySelector<HTMLElement>(spec.target);
    if (!target || element.parentElement === target) return;
    // The look is read once the page has rendered enough to read it from.
    if (!style) {
      style = doc.createElement("style");
      style.setAttribute("data-curtain-cover-style", "");
      style.textContent = coverCss(resolveTheme(doc, theme));
      doc.documentElement.append(style);
    }
    restorePosition();
    const position = doc.defaultView?.getComputedStyle(target).position;
    // An empty value means the default, which is static.
    if (position === "static" || position === "") {
      target.style.setProperty("position", "relative");
      positioned = target;
    }
    target.append(element);
  }

  return {
    show(next = "chat") {
      leaving?.();
      doc.documentElement.setAttribute(PAST_ATTRIBUTE, "");
      kind = next;
      if (element) {
        applyKind();
        return;
      }
      element = build();
      place();
      observer = new MutationObserver(place);
      observer.observe(doc.documentElement, { childList: true, subtree: true });
    },
    hide({ easeOut = false } = {}) {
      doc.documentElement.removeAttribute(PAST_ATTRIBUTE);
      observer?.disconnect();
      observer = null;
      revealButton = null;
      heading = null;
      body = null;
      if (!element) {
        style?.remove();
        style = null;
        restorePosition();
        return;
      }
      const leavingElement = element;
      element = null;
      const remove = () => {
        leavingElement.remove();
        style?.remove();
        style = null;
        restorePosition();
        leaving = null;
      };
      if (easeOut) leaving = easeAway(leavingElement, FADE_FRAMES, 150, remove);
      else remove();
    },
    setRevealable(value) {
      revealable = value;
      applyKind();
    },
    get shown() {
      return element !== null;
    },
  };
}
