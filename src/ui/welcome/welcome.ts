import videoDark from "@/assets/welcome/guest-mode-dark.webm";
import videoLight from "@/assets/welcome/guest-mode-light.webm";
import menuDark from "@/assets/welcome/menu-dark.webp";
import menuLight from "@/assets/welcome/menu-light.webp";
import toolbarDark from "@/assets/welcome/toolbar-dark.webp";
import toolbarLight from "@/assets/welcome/toolbar-light.webp";
import type { ActionResult } from "@/platform";
import { h } from "../dom/h";
import { createPinDialog, type PinDialog } from "../pin/pin-dialog";
import { ICONS, icon } from "../popup/parts";
import { PIN_TEXT, type WelcomeText } from "../strings";

/**
 * The welcome page: four short steps, opened once after install and again
 * from Welcome tour. Guest mode works whether or not it's finished.
 *
 * 1. What Guest mode is, over a short video of it being turned on.
 * 2. How it works, in three points.
 * 3. An optional PIN, typed twice.
 * 4. The ways to turn it on.
 */

export type WelcomeStep = 1 | 2 | 3 | 4;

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

function point(
  paths: readonly string[],
  heading: string,
  body: string,
): HTMLElement {
  return h(
    "li",
    { "data-point": true },
    h("span", { "data-point-icon": true }, icon(paths, 22)),
    h(
      "div",
      null,
      h("p", { "data-point-title": true }, heading),
      h("p", { "data-point-text": true }, body),
    ),
  );
}

/** Where the video shows Guest mode on, as a still for reduced motion. */
const STILL_SECONDS = 7.5;

function video(text: WelcomeText): HTMLElement {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // The stylesheet shows the one that matches the page's theme. Browsers hold
  // back a muted video that isn't on show, so only that one plays.
  const clips = (["light", "dark"] as const).map((theme) => {
    const clip = h("video", {
      src: theme === "light" ? videoLight : videoDark,
      "data-logo": theme,
      "aria-hidden": "true",
      autoplay: !still,
      loop: true,
      playsinline: true,
    });
    // The attribute only counts in parsed HTML, and autoplay needs it.
    clip.muted = true;
    if (still) clip.currentTime = STILL_SECONDS;
    return clip;
  });
  const toggle = h("button", {
    type: "button",
    "data-video-toggle": true,
    onClick: () => {
      show(!paused);
      for (const clip of clips) {
        if (paused) clip.pause();
        else clip.play().catch(() => undefined);
      }
    },
  });
  let paused = still;
  function show(next: boolean) {
    paused = next;
    toggle.setAttribute("aria-label", paused ? text.play : text.pause);
    toggle.replaceChildren(icon(paused ? ICONS.play : ICONS.pause, 16));
    figure.toggleAttribute("data-paused", paused);
  }
  const figure = h(
    "figure",
    { "data-video": true, "aria-label": text.videoLabel },
    clips,
    toggle,
  );
  show(still);
  return figure;
}

function stepIntro(text: WelcomeText, next: () => void): HTMLElement[] {
  return [
    h(
      "div",
      { "data-heading": true },
      title(text.introTitle),
      h("p", { "data-lead": true }, text.introLead),
    ),
    h(
      "button",
      { type: "button", "data-primary": true, onClick: next },
      text.getStarted,
    ),
    video(text),
    h("p", { "data-note": true }, text.comingSoon),
  ];
}

function stepHow(text: WelcomeText, next: () => void): HTMLElement[] {
  return [
    title(text.howTitle),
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
      "button",
      { type: "button", "data-primary": true, onClick: next },
      text.continue,
    ),
  ];
}

function stepPin(
  options: WelcomeOptions,
  next: () => void,
  track: (dialog: PinDialog | null) => void,
): HTMLElement[] {
  const { text } = options;
  const heading = h(
    "div",
    { "data-heading": true },
    title(text.pinTitle),
    h("p", { "data-lead": true }, text.pinLead),
  );
  const area = h("div", { "data-pin-area": true });
  const skip = h(
    "button",
    { type: "button", "data-ghost": true, onClick: next },
    text.skip,
  );

  /** There's a PIN: the step says so, and Skip becomes Continue. */
  function settled(message: string) {
    area.remove();
    heading.setAttribute("role", "status");
    heading.setAttribute("data-saved", "");
    heading.replaceChildren(
      h("span", { "data-point-icon": true }, icon(ICONS.check, 22)),
      title(text.pinSetTitle),
      h("p", { "data-lead": true }, message),
    );
    skip.textContent = text.continue;
    skip.setAttribute("data-primary", "");
    skip.removeAttribute("data-ghost");
  }

  function choose(message?: string) {
    let first = "";
    const dialog = createPinDialog({
      title: text.pinChoose,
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
        settled(text.pinSaved);
        skip.focus();
      },
    });
    area.replaceChildren(dialog.element);
    track(dialog);
    dialog.focus();
  }

  const step = [
    heading,
    area,
    skip,
    h(
      "p",
      { "data-note": true, "data-stored": true },
      icon(ICONS.shield),
      text.pinStored,
    ),
  ];
  if (!options.pinSet) {
    queueMicrotask(() => {
      choose();
    });
    return step;
  }
  settled(text.pinAlreadySet);
  return step.filter((part) => part !== area);
}

function keys(shortcut: string): HTMLElement[] {
  return shortcut.split("+").map((key) => h("kbd", null, key.trim()));
}

/** A way to turn Guest mode on: a screenshot in each theme, and how. */
function way(
  light: string,
  dark: string,
  heading: string,
  body: string,
): HTMLElement {
  return h(
    "li",
    { "data-way": true },
    h("img", { src: light, alt: "", "data-logo": "light" }),
    h("img", { src: dark, alt: "", "data-logo": "dark" }),
    h("h2", { "data-point-title": true }, heading),
    h("p", { "data-point-text": true }, body),
  );
}

function stepFind({ text, shortcut, done }: WelcomeOptions): HTMLElement[] {
  const step: HTMLElement[] = [
    title(text.findTitle),
    h(
      "ul",
      { "data-ways": true },
      way(toolbarLight, toolbarDark, text.toolbarTitle, text.toolbarText),
      way(menuLight, menuDark, text.menuTitle, text.menuText),
    ),
  ];
  if (shortcut) {
    const [before, after] = text.shortcutText(KEYS_MARKER).split(KEYS_MARKER);
    step.push(h("p", { "data-shortcut": true }, before, keys(shortcut), after));
  }
  step.push(
    h(
      "button",
      { type: "button", "data-primary": true, onClick: done },
      text.done,
    ),
  );
  return step;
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
    "aria-valuemax": 4,
  });
  const segments = [1, 2, 3, 4].map(() => h("span", { "data-segment": true }));
  const content = h("main", {
    "data-content": true,
    "aria-labelledby": TITLE_ID,
  });

  function contentOf(step: WelcomeStep): HTMLElement[] {
    switch (step) {
      case 1:
        return stepIntro(text, () => {
          go(2);
        });
      case 2:
        return stepHow(text, () => {
          go(3);
        });
      case 3:
        return stepPin(
          options,
          () => {
            go(4);
          },
          (dialog) => {
            pin = dialog;
          },
        );
      case 4:
        return stepFind(options);
    }
  }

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
    content.replaceChildren(...contentOf(step));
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
