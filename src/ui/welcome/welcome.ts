import { SITE_IDS } from "@/core";
import type { ActionResult } from "@/platform";
import { h } from "../dom/h";
import { createPinDialog, type PinDialog } from "../pin/pin-dialog";
import { siteLogo } from "../popup/logos";
import { ICONS, icon } from "../popup/parts";
import { PIN_TEXT, SITE_NAMES, type WelcomeText } from "../strings";

/**
 * The welcome page: three short steps, opened once after install and again
 * from Welcome tour. Guest mode works whether or not it's finished.
 *
 * 1. What Guest mode does, beside a short loop of it in use.
 * 2. An optional PIN, typed twice.
 * 3. The ways to turn it on.
 *
 * The pictures are stand-ins until the recording and screenshots from the
 * real sites are made.
 */

export type WelcomeStep = 1 | 2 | 3;

export interface WelcomeOptions {
  readonly text: WelcomeText;
  readonly pinSet: boolean;
  /** The keyboard shortcut, once there is one. Its card shows only then. */
  readonly shortcut: string | null;
  readonly setPin: (pin: string) => Promise<ActionResult>;
  readonly done: () => void;
  readonly start?: WelcomeStep;
}

const TITLE_ID = "curtain-welcome-title";
// Stands in for the keys in the shortcut text, which are drawn as elements.
const KEYS_MARKER = "{keys}";

function title(text: string) {
  return h("h1", { id: TITLE_ID, tabindex: -1, "data-title": true }, text);
}

function intro(text: string) {
  return h("p", { "data-eyebrow": true }, text);
}

function point(
  paths: readonly string[],
  heading: string,
  body: string,
): HTMLElement {
  return h(
    "li",
    { "data-point": true },
    h("span", { "data-point-icon": true }, icon(paths, 18)),
    h(
      "div",
      null,
      h("p", { "data-point-title": true }, heading),
      h("p", { "data-point-text": true }, body),
    ),
  );
}

/** A browser window with a chat site in it, drawn in grey boxes. */
function standInSite(): HTMLElement {
  const row = (width: number, past = true) =>
    h(
      "div",
      { "data-row": true, "data-past": past },
      h("span", { "data-line": true, style: `width:${String(width)}%` }),
    );
  return h(
    "div",
    { "data-browser": true, "aria-hidden": "true" },
    h(
      "div",
      { "data-browser-bar": true },
      h("span", { "data-lights": true }, h("span"), h("span"), h("span")),
      h("span", { "data-url": true }),
    ),
    h(
      "div",
      { "data-app": true },
      h(
        "div",
        { "data-side": true },
        h(
          "div",
          { "data-row": true, "data-keep": true },
          h("span", { "data-line": true, style: "width:70%" }),
        ),
        h("p", { "data-group": true, "data-past": true }),
        row(82),
        row(58),
        row(74),
        h("p", { "data-group": true, "data-past": true }),
        row(48),
        row(66),
        row(54),
        row(78),
      ),
      h(
        "div",
        { "data-main": true },
        h(
          "div",
          { "data-top": true },
          h(
            "span",
            { "data-pill": true },
            h("span", { "data-dot": true }),
            "Guest mode",
            icon(ICONS.chevronDown, 12),
          ),
        ),
        h("div", { "data-hello": true }),
        h("div", { "data-composer": true }),
      ),
    ),
  );
}

function video(text: WelcomeText): HTMLElement {
  const figure = h("figure", {
    "data-video": true,
    "aria-label": text.videoLabel,
  });
  const toggle = h("button", {
    type: "button",
    "data-video-toggle": true,
    "aria-label": text.pause,
    onClick: () => {
      const paused = !figure.hasAttribute("data-paused");
      figure.toggleAttribute("data-paused", paused);
      toggle.setAttribute("aria-label", paused ? text.play : text.pause);
      toggle.replaceChildren(icon(paused ? ICONS.play : ICONS.pause, 16));
    },
  });
  toggle.append(icon(ICONS.pause, 16));
  figure.append(
    standInSite(),
    h("span", { "data-tag": true }, text.standInVideo),
    toggle,
  );
  return h(
    "div",
    { "data-stage": true },
    figure,
    h("p", { "data-caption": true }, text.videoCaption),
  );
}

function stepOne(text: WelcomeText, next: () => void): HTMLElement[] {
  return [
    h(
      "div",
      { "data-copy": true },
      h(
        "div",
        { "data-heading": true },
        intro(text.introEyebrow),
        title(text.introTitle),
        h("p", { "data-lead": true }, text.introLead),
      ),
      h(
        "ul",
        { "data-points": true },
        point(ICONS.eyeOff, text.pointHideTitle, text.pointHideText),
        point(ICONS.plus, text.pointWorkTitle, text.pointWorkText),
        point(ICONS.undo, text.pointBackTitle, text.pointBackText),
      ),
      h(
        "p",
        { "data-note": true, "data-memory": true },
        icon(ICONS.info),
        text.memoryNote,
      ),
      h(
        "p",
        { "data-works": true },
        text.worksOn,
        SITE_IDS.map((site) =>
          h("span", { "data-chip": true }, siteLogo(site), SITE_NAMES[site]),
        ),
      ),
      h(
        "div",
        { "data-actions": true },
        h(
          "button",
          { type: "button", "data-primary": true, onClick: next },
          text.getStarted,
        ),
        h("span", { "data-note": true }, text.underAMinute),
      ),
    ),
    video(text),
  ];
}

function pinPreview(text: WelcomeText): HTMLElement {
  const box = (filled: boolean, active = false) =>
    h(
      "span",
      { "data-mini-digit": true, "data-active": active },
      filled ? "•" : "",
    );
  return h(
    "div",
    { "data-stage": true },
    h(
      "div",
      { "data-preview": true, "aria-hidden": "true" },
      h(
        "div",
        { "data-preview-head": true },
        icon(ICONS.lock),
        text.pinPreviewTitle,
      ),
      h(
        "div",
        { "data-preview-body": true },
        h("p", { "data-point-title": true }, text.pinPreviewPrompt),
        h(
          "div",
          { "data-mini-digits": true },
          box(true),
          box(true),
          box(false, true),
          box(false),
        ),
        h("p", { "data-note": true }, text.pinPreviewNote),
      ),
    ),
    h("p", { "data-caption": true }, text.pinPreviewCaption),
  );
}

function stepTwo(
  options: WelcomeOptions,
  next: () => void,
  track: (dialog: PinDialog | null) => void,
): HTMLElement[] {
  const { text } = options;
  const area = h("div", { "data-pin-area": true });
  const skip = h(
    "button",
    { type: "button", "data-ghost": true, onClick: next },
    text.skip,
  );
  const actions = h("div", { "data-actions": true }, skip);

  function choose(message?: string) {
    let first = "";
    const dialog = createPinDialog({
      title: text.pinChoose,
      body: text.pinHint,
      text: PIN_TEXT,
      inline: true,
      ...(message === undefined ? {} : { message }),
      submit: (pin) => {
        first = pin;
        return Promise.resolve({ ok: true });
      },
      onClose: () => {
        confirm(first);
      },
    });
    area.replaceChildren(dialog.element);
    track(dialog);
    dialog.focus();
  }

  function confirm(first: string) {
    let matched = true;
    const dialog = createPinDialog({
      title: text.pinConfirm,
      body: text.pinHint,
      text: PIN_TEXT,
      inline: true,
      submit: (pin) => {
        matched = pin === first;
        return matched ? options.setPin(pin) : Promise.resolve({ ok: true });
      },
      onClose: () => {
        if (!matched) {
          choose(text.pinMismatch);
          return;
        }
        track(null);
        area.replaceChildren(
          h(
            "p",
            { "data-saved": true, role: "status" },
            icon(ICONS.check),
            text.pinSaved,
          ),
        );
        skip.textContent = text.continue;
        skip.setAttribute("data-primary", "");
        skip.removeAttribute("data-ghost");
        skip.focus();
      },
    });
    area.replaceChildren(dialog.element);
    track(dialog);
    dialog.focus();
  }

  if (options.pinSet) {
    area.append(h("p", { "data-note": true }, text.pinAlreadySet));
    skip.textContent = text.continue;
    skip.setAttribute("data-primary", "");
    skip.removeAttribute("data-ghost");
  } else {
    queueMicrotask(() => {
      choose();
    });
  }

  return [
    h(
      "div",
      { "data-copy": true },
      h(
        "div",
        { "data-heading": true },
        intro(text.pinEyebrow),
        title(text.pinTitle),
        h("p", { "data-lead": true }, text.pinLead),
      ),
      area,
      actions,
      h(
        "p",
        { "data-note": true, "data-stored": true },
        icon(ICONS.shield),
        text.pinStored,
      ),
    ),
    pinPreview(text),
  ];
}

function keys(shortcut: string): HTMLElement[] {
  return shortcut.split("+").map((key) => h("kbd", null, key.trim()));
}

function card(
  number: number,
  picture: HTMLElement,
  heading: string,
  body: (string | Node)[],
  text: WelcomeText,
): HTMLElement {
  picture.append(h("span", { "data-tag": true }, text.standInShot));
  return h(
    "li",
    { "data-card": true },
    picture,
    h(
      "div",
      { "data-card-text": true },
      h("span", { "data-num": true, "aria-hidden": "true" }, String(number)),
      h(
        "div",
        null,
        h("h2", { "data-point-title": true }, heading),
        h("p", { "data-point-text": true }, ...body),
      ),
    ),
  );
}

function stepThree(options: WelcomeOptions): HTMLElement[] {
  const { text, shortcut } = options;
  const toolbar = h(
    "div",
    { "data-shot": true, "aria-hidden": "true" },
    h(
      "div",
      { "data-win": true },
      h(
        "div",
        { "data-browser-bar": true },
        h("span", { "data-lights": true }, h("span"), h("span"), h("span")),
        h("span", { "data-url": true }),
        h("span", { "data-ring": true }, icon(ICONS.puzzle)),
      ),
      h(
        "div",
        { "data-ext-menu": true },
        h("p", { "data-ext-label": true }, text.extensions),
        h(
          "p",
          { "data-ext-item": true, "data-highlight": true },
          icon(ICONS.glyph),
          text.brand,
          h("span", { "data-pin-button": true }, icon(ICONS.pin, 14)),
        ),
        h(
          "p",
          { "data-ext-item": true, "data-muted": true },
          text.anotherExtension,
        ),
      ),
    ),
    h(
      "span",
      { "data-callout": true, style: "top:12px;right:18px" },
      text.toolbarPuzzle,
    ),
    h(
      "span",
      { "data-callout": true, style: "top:150px;right:22px" },
      text.toolbarPin,
    ),
  );

  const menu = h(
    "div",
    { "data-shot": true, "aria-hidden": "true" },
    h(
      "div",
      { "data-win": true },
      h(
        "div",
        { "data-s-side": true },
        h(
          "div",
          { "data-row": true, "data-keep": true },
          h("span", { "data-line": true, style: "width:70%" }),
        ),
        h(
          "div",
          { "data-row": true },
          h("span", { "data-line": true, style: "width:55%" }),
        ),
        h(
          "div",
          { "data-s-profile": true, "data-ring": true },
          h("span", { "data-avatar": true }),
        ),
      ),
      h(
        "div",
        { "data-s-menu": true },
        h(
          "p",
          { "data-s-item": true },
          h("span", { "data-line": true, style: "width:50%" }),
        ),
        h(
          "p",
          { "data-s-item": true, "data-highlight": true },
          icon(ICONS.glyph, 14),
          "Turn on Guest mode",
        ),
        h(
          "p",
          { "data-s-item": true },
          h("span", { "data-line": true, style: "width:40%" }),
        ),
      ),
    ),
    h(
      "span",
      { "data-callout": true, style: "bottom:12px;left:186px" },
      text.menuCallout,
    ),
  );

  const cards = [
    card(1, toolbar, text.toolbarTitle, [text.toolbarText], text),
    card(2, menu, text.menuTitle, [text.menuText], text),
  ];

  if (shortcut) {
    const [before = "", after = ""] = text
      .shortcutText(KEYS_MARKER)
      .split(KEYS_MARKER);
    cards.push(
      card(
        3,
        h(
          "div",
          { "data-shot": true, "aria-hidden": "true" },
          h("div", { "data-big-keys": true }, keys(shortcut)),
        ),
        text.shortcutTitle,
        [before, ...keys(shortcut), after],
        text,
      ),
    );
  }

  return [
    h(
      "div",
      { "data-find-head": true },
      h(
        "div",
        { "data-heading": true },
        intro(text.findEyebrow),
        title(text.findTitle),
      ),
      h(
        "div",
        { "data-actions": true },
        h("span", { "data-note": true }, text.closeTab),
        h(
          "button",
          { type: "button", "data-primary": true, onClick: options.done },
          text.done,
        ),
      ),
    ),
    h("ol", { "data-cards": true, "data-count": cards.length }, cards),
  ];
}

export function renderWelcome(options: WelcomeOptions): HTMLElement {
  const { text } = options;
  let pin: PinDialog | null = null;
  const label = h("span", { "data-step-label": true, "aria-hidden": "true" });
  const progress = h("div", {
    "data-progress": true,
    role: "progressbar",
    "aria-label": text.progress,
    "aria-valuemin": 1,
    "aria-valuemax": 3,
  });
  const segments = [1, 2, 3].map(() => h("span", { "data-segment": true }));
  const content = h("main", {
    "data-content": true,
    "aria-labelledby": TITLE_ID,
  });

  function go(step: WelcomeStep) {
    pin?.destroy();
    pin = null;
    label.textContent = text.step(String(step));
    progress.setAttribute("aria-valuenow", String(step));
    progress.setAttribute("aria-valuetext", label.textContent);
    segments.forEach((segment, index) => {
      segment.toggleAttribute("data-on", index < step);
    });
    content.setAttribute("data-step", String(step));
    content.replaceChildren(
      ...(step === 1
        ? stepOne(text, () => {
            go(2);
          })
        : step === 2
          ? stepTwo(
              options,
              () => {
                go(3);
              },
              (dialog) => {
                pin = dialog;
              },
            )
          : stepThree(options)),
    );
    // Moving on reads the new step's title, then the PIN step focuses its boxes.
    content.querySelector<HTMLElement>(`#${TITLE_ID}`)?.focus();
  }

  const page = h(
    "div",
    { "data-welcome": true },
    h(
      "header",
      { "data-bar": true },
      h("span", { "data-brand": true }, icon(ICONS.glyph, 22), text.brand),
      progress,
    ),
    content,
  );
  progress.append(label, ...segments);

  go(options.start ?? 1);
  return page;
}
