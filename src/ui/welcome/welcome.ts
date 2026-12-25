import videoDark from "@/assets/welcome/guest-mode-dark.webm";
import videoLight from "@/assets/welcome/guest-mode-light.webm";
import menuDark from "@/assets/welcome/menu-dark.webm";
import menuLight from "@/assets/welcome/menu-light.webm";
import toolbarDark from "@/assets/welcome/toolbar-dark.webm";
import toolbarLight from "@/assets/welcome/toolbar-light.webm";
import type { ActionResult } from "@/platform";
import { easeAway } from "../dom/ease-away";
import { h } from "../dom/h";
import { createPinDialog, type PinDialog } from "../pin/pin-dialog";
import { ICONS, icon } from "../popup/parts";
import { PIN_TEXT, type WelcomeText } from "../strings";

/**
 * The welcome page: four short steps, opened once after install and again
 * from Tutorial. Guest mode works whether or not it's finished.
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

interface Clips {
  readonly light: string;
  readonly dark: string;
  /** What the video shows, for screen readers. */
  readonly label: string;
  /** The moment to stand still on, for reduced motion. */
  readonly still: number;
  /** Plays once and waits, for videos that take turns. */
  readonly turn?: "first" | "waits";
}

function video(text: WelcomeText, { light, dark, label, still, turn }: Clips) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const plays = !reduced && turn !== "waits";
  // The stylesheet shows the one that matches the page's theme. Browsers hold
  // back a muted video that isn't on show, so only that one plays.
  const clips = (["light", "dark"] as const).map((theme) => {
    const clip = h("video", {
      src: theme === "light" ? light : dark,
      "data-logo": theme,
      "aria-hidden": "true",
      autoplay: plays,
      loop: turn === undefined,
      onPlay: () => {
        show(false);
      },
      onPause: () => {
        show(true);
      },
      playsinline: true,
    });
    // The attribute only counts in parsed HTML, and autoplay needs it.
    clip.muted = true;
    if (reduced) clip.currentTime = still;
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
  let paused = !plays;
  function show(next: boolean) {
    paused = next;
    toggle.setAttribute("aria-label", paused ? text.play : text.pause);
    toggle.replaceChildren(icon(paused ? ICONS.play : ICONS.pause, 16));
    figure.toggleAttribute("data-paused", paused);
  }
  const figure = h(
    "figure",
    { "data-video": true, "aria-label": label },
    clips,
    toggle,
  );
  show(!plays);
  return figure;
}

/** Plays videos one after the other, so only one moves at a time. */
function inTurn(figures: readonly HTMLElement[]) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  figures.forEach((figure, index) => {
    const others = figures.filter((other) => other !== figure);
    const next = figures[(index + 1) % figures.length];
    for (const clip of figure.querySelectorAll("video")) {
      clip.addEventListener("play", () => {
        for (const other of others)
          for (const playing of other.querySelectorAll("video"))
            playing.pause();
      });
      clip.addEventListener("ended", () => {
        if (reduced) return;
        for (const waiting of next?.querySelectorAll("video") ?? [])
          waiting.play().catch(() => undefined);
      });
    }
  });
}

/** Back, and the way on, side by side. */
function actions(text: WelcomeText, back: () => void, on: HTMLElement) {
  return h(
    "div",
    { "data-actions": true },
    h(
      "button",
      { type: "button", "data-quiet": true, onClick: back },
      text.back,
    ),
    on,
  );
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
    video(text, {
      light: videoLight,
      dark: videoDark,
      label: text.videoLabel,
      still: 7.5,
    }),
    h("p", { "data-note": true }, text.comingSoon),
  ];
}

function stepHow(
  text: WelcomeText,
  back: () => void,
  next: () => void,
): HTMLElement[] {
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
    actions(
      text,
      back,
      h(
        "button",
        { type: "button", "data-primary": true, onClick: next },
        text.continue,
      ),
    ),
  ];
}

function stepPin(
  options: WelcomeOptions,
  back: () => void,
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
  function settled(name: string, message: string) {
    area.remove();
    heading.setAttribute("role", "status");
    heading.setAttribute("data-saved", "");
    heading.replaceChildren(
      h("span", { "data-point-icon": true }, icon(ICONS.check, 22)),
      title(name),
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
        settled(text.pinSetTitle, text.pinSaved);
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
    actions(text, back, skip),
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
  settled(text.pinAlreadySetTitle, text.pinAlreadySet);
  return step.filter((part) => part !== area);
}

function keys(shortcut: string): HTMLElement[] {
  return shortcut.split("+").map((key) => h("kbd", null, key.trim()));
}

/** A way to turn Guest mode on: what it looks like, and how. */
function way(media: HTMLElement, heading: string, body: string): HTMLElement {
  return h(
    "li",
    { "data-way": true },
    h("div", { "data-media": true }, media),
    h("h2", { "data-point-title": true }, heading),
    h("p", { "data-point-text": true }, body),
  );
}

function stepFind(
  { text, shortcut, done }: WelcomeOptions,
  back: () => void,
): HTMLElement[] {
  const toolbar = video(text, {
    light: toolbarLight,
    dark: toolbarDark,
    label: text.toolbarVideoLabel,
    still: 4.4,
    turn: "first",
  });
  const menu = video(text, {
    light: menuLight,
    dark: menuDark,
    label: text.menuVideoLabel,
    still: 2.4,
    turn: "waits",
  });
  inTurn([toolbar, menu]);
  const step: HTMLElement[] = [
    title(text.findTitle),
    h(
      "ul",
      { "data-ways": true },
      way(toolbar, text.toolbarTitle, text.toolbarText),
      way(menu, text.menuTitle, text.menuText),
    ),
  ];
  if (shortcut) {
    const [before, after] = text.shortcutText(KEYS_MARKER).split(KEYS_MARKER);
    step.push(h("p", { "data-shortcut": true }, before, keys(shortcut), after));
  }
  step.push(
    actions(
      text,
      back,
      h(
        "button",
        { type: "button", "data-primary": true, onClick: done },
        text.done,
      ),
    ),
    h("p", { "data-note": true }, text.again),
  );
  return step;
}

/** The old step leaves quickly; the new one arrives a little slower. */
const LEAVE_MS = 120;
const ARRIVE_MS = 260;
const SHIFT = 24;

function slide(from: number, to: number): Keyframe[] {
  const at = (x: number) => ({
    opacity: x === 0 ? 1 : 0,
    transform: `translateX(${String(x)}px)`,
  });
  return [at(from), at(to)];
}

export function renderWelcome(options: WelcomeOptions): HTMLElement {
  const { text } = options;
  let pinSet = options.pinSet;
  let pin: PinDialog | null = null;
  let current: WelcomeStep = options.start ?? 1;
  const label = h("span", { "data-step-label": true, "aria-hidden": "true" });
  const progress = h("div", {
    "data-progress": true,
    role: "progressbar",
    "aria-label": text.progress,
    "aria-valuemin": 1,
    "aria-valuemax": 4,
  });
  const segments = [1, 2, 3, 4].map(() => h("span", { "data-segment": true }));

  function contentOf(step: WelcomeStep): HTMLElement[] {
    const to = (next: WelcomeStep) => () => {
      go(next);
    };
    switch (step) {
      case 1:
        return stepIntro(text, to(2));
      case 2:
        return stepHow(text, to(1), to(3));
      case 3:
        return stepPin(
          {
            ...options,
            pinSet,
            setPin: async (value) => {
              const result = await options.setPin(value);
              // Coming back to this step says there's a PIN already.
              if (result.ok) pinSet = true;
              return result;
            },
          },
          to(2),
          to(4),
          (dialog) => {
            pin = dialog;
          },
        );
      case 4:
        return stepFind(options, to(3));
    }
  }

  function draw(step: WelcomeStep): HTMLElement {
    label.textContent = text.step(String(step));
    progress.setAttribute("aria-valuenow", String(step));
    progress.setAttribute("aria-valuetext", label.textContent);
    segments.forEach((segment, index) => {
      segment.toggleAttribute("data-on", index < step);
    });
    return h(
      "main",
      {
        "data-content": true,
        "data-step": String(step),
        "aria-labelledby": TITLE_ID,
      },
      contentOf(step),
    );
  }

  function go(step: WelcomeStep) {
    pin?.destroy();
    pin = null;
    const way = step > current ? 1 : -1;
    current = step;
    const old = content;
    easeAway(old, slide(0, -SHIFT * way), LEAVE_MS, () => {
      content = draw(step);
      old.replaceWith(content);
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!still && typeof content.animate === "function")
        content.animate(slide(SHIFT * way, 0), {
          duration: ARRIVE_MS,
          easing: "cubic-bezier(0.2, 0, 0, 1)",
        });
      // Moving on reads the new step's title, then the PIN step focuses its boxes.
      content.querySelector<HTMLElement>(`#${TITLE_ID}`)?.focus();
    });
  }

  progress.append(label, ...segments);
  let content = draw(current);
  return h(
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
}
