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
  settings: [
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    "M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  ],
} as const;

/** The home header: Curtain's name, and Settings when it's offered. */
export function header(text: PopupText, onSettings?: () => void): HTMLElement {
  return h(
    "header",
    { "data-head": true },
    h("span", { "data-glyph": true }, icon(ICONS.glyph, 20)),
    h("span", { "data-brand": true }, text.brand),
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
  );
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
    h("h1", { "data-brand": true }, title),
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
