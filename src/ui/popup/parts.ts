import { h, s } from "../dom/h";
import type { PopupText } from "../strings";

/** Pieces shared by the popup's screens. */

export function icon(paths: readonly string[], size = 16): SVGSVGElement {
  return s(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    paths.map((d) => s("path", { d })),
  );
}

export const ICONS = {
  glyph: [
    "M6.2 10 7.6 4.8a1.6 1.6 0 0 1 2-1.1l2.4.7 2.4-.7a1.6 1.6 0 0 1 2 1.1L17.8 10",
    "M2.5 10.6h19",
    "M6.5 14.4h11a2.3 2.3 0 0 1 0 4.6h-11a2.3 2.3 0 0 1 0-4.6z",
  ],
  lock: ["M7 11V8a5 5 0 0 1 10 0v3", "M6 11h12v10H6z"],
  back: ["m15 6-6 6 6 6"],
  check: ["m5 12 5 5 9-10"],
  warning: ["M12 3 2 20h20L12 3z", "M12 10v4", "M12 17h.01"],
  // Small circles; the stroke fills them out into dots.
  more: [
    "M4.2 12a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0",
    "M11.2 12a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0",
    "M18.2 12a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0",
  ],
  info: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 11v5", "M12 8h.01"],
  chevron: ["m9 6 6 6-6 6"],
  chevronDown: ["m6 9 6 6 6-6"],
  external: ["M7 17 17 7", "M9 7h8v8"],
  sparkle: [
    "M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1",
  ],
  help: [
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
    "M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14",
    "M12 17h.01",
  ],
  eyeOff: [
    "M3 3l18 18M10.6 5.1A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7a13 13 0 0 1-3.1 4.3M6.6 6.6A13 13 0 0 0 2 12c1 2.5 5 7 10 7 1.6 0 3.1-.4 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2",
  ],
  plus: ["M12 5v14M5 12h14"],
  undo: ["M9 14 4 9l5-5", "M4 9h10.5a5.5 5.5 0 0 1 0 11H11"],
  puzzle: [
    "M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4h2a2 2 0 1 0 0-4H6V6h4z",
  ],
  pin: ["M12 17v5M9 3h6l-1 6 3 3v2H7v-2l3-3-1-6z"],
  pause: ["M9 6v12", "M15 6v12"],
  play: ["M8 5v14l11-7z"],
  video: ["M3 5h18v14H3z", "m10 9 5 3-5 3z"],
  flag: ["M5 21V4h11l-1.5 4L16 12H5"],
  bulb: [
    "M9 18h6M10 21h4",
    "M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.9V16h5v-.2c0-.8.4-1.5 1-1.9A6 6 0 0 0 12 3z",
  ],
  code: ["m8 7-5 5 5 5", "m16 7 5 5-5 5"],
  shield: ["M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3z"],
  star: [
    "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3z",
  ],
  settings: [
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    "M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  ],
} as const;

/**
 * The home header: Curtain's name, then Settings and the ⋯ menu when
 * they're offered.
 */
export function header(
  text: PopupText,
  onSettings?: () => void,
  menu?: HTMLElement,
): HTMLElement {
  return h(
    "header",
    { "data-head": true },
    h("span", { "data-glyph": true }, icon(ICONS.glyph, 20)),
    h("h1", { "data-brand": true, tabindex: -1 }, text.brand),
    onSettings &&
      h(
        "button",
        {
          type: "button",
          "data-icon-button": true,
          "aria-label": text.settings,
          onClick: onSettings,
        },
        icon(ICONS.settings, 18),
      ),
    menu,
  );
}

/**
 * An ⓘ button that explains something on hover or focus. Escape hides the
 * explanation until the pointer or focus moves away.
 */
export function infoTip(id: string, label: string, tip: string): HTMLElement {
  const button: HTMLElement = h(
    "button",
    {
      type: "button",
      "data-info": true,
      "aria-label": label,
      "aria-describedby": id,
      onKeydown: (event) => {
        if (event.key !== "Escape" || button.hasAttribute("data-dismissed"))
          return;
        event.preventDefault();
        event.stopPropagation();
        button.setAttribute("data-dismissed", "");
      },
      onBlur: () => {
        button.removeAttribute("data-dismissed");
      },
      onMouseleave: () => {
        button.removeAttribute("data-dismissed");
      },
    },
    icon(ICONS.info, 14),
    h("span", { id, role: "tooltip", "data-tip": true }, tip),
  );
  return button;
}

/** The header of a screen below home, with a way back. */
export function subHeader(
  title: string,
  text: PopupText,
  onBack: () => void,
): HTMLElement {
  return h(
    "header",
    { "data-head": true, "data-sub": true },
    h(
      "button",
      {
        type: "button",
        "data-icon-button": true,
        "aria-label": text.back,
        onClick: onBack,
      },
      icon(ICONS.back, 18),
    ),
    h("h1", { "data-brand": true, tabindex: -1 }, title),
  );
}

export interface ToggleOptions {
  readonly checked: boolean;
  readonly label?: string;
  readonly labelledBy?: string;
  readonly describedBy?: string;
  readonly onChange: (checked: boolean) => void;
}

/** A switch. It reports the new value; the screen redraws from state. */
export function toggle({
  checked,
  label,
  labelledBy,
  describedBy,
  onChange,
}: ToggleOptions): HTMLButtonElement {
  return h(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-checked": String(checked),
      "aria-label": label,
      "aria-labelledby": labelledBy,
      "aria-describedby": describedBy,
      "data-switch": true,
      onClick: () => {
        onChange(!checked);
      },
    },
    h("span"),
  );
}

/** A button styled as a link. */
export function link(label: string, onClick: () => void) {
  return h("button", { type: "button", "data-link": true, onClick }, label);
}

/**
 * A button that asks once more before acting. The first press changes its
 * label; the second, while it's still showing, acts.
 */
export function confirmLink(
  label: string,
  confirm: string,
  onConfirm: () => void,
) {
  let armed = false;
  const button = link(label, () => {
    if (armed) {
      onConfirm();
      return;
    }
    armed = true;
    button.textContent = confirm;
    button.setAttribute("data-armed", "");
  });
  button.addEventListener("blur", () => {
    armed = false;
    button.textContent = label;
    button.removeAttribute("data-armed");
  });
  return button;
}
