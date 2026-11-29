import { SITE_IDS, type SiteId } from "@/core";
import type { UpdateCheck } from "@/platform";
import { h, s } from "../dom/h";
import { fill } from "../format";
import { SITE_NAMES, type PopupText } from "../strings";
import { siteLogo } from "./logos";

/**
 * The popup's home screen.
 *
 * While Guest mode is off, it shows the site you're on with the switch, or,
 * away from the chat sites, which sites Curtain works on. If a site seems to
 * have changed, a notice says so and offers a report. While Guest mode is
 * on, it shows only the status and Exit, because a guest might open it.
 */

export type HomeModel =
  | {
      readonly kind: "on";
      readonly startedAt: number;
      /** Chats that belong to the session, on every site. */
      readonly chats: number;
    }
  | {
      readonly kind: "off";
      /** The chat site in the current tab, if it is one. */
      readonly current: { readonly site: SiteId; readonly host: string } | null;
      /** Sites whose last check found nothing wrong. */
      readonly healthy: Readonly<Record<SiteId, boolean>>;
    };

export interface HomeActions {
  readonly turnOn: () => void;
  readonly exit: () => void;
  readonly checkForUpdate: () => Promise<UpdateCheck>;
}

export interface HomeOptions {
  readonly text: PopupText;
  readonly actions: HomeActions;
  /** Formats the time Guest mode started. */
  readonly formatTime?: (time: number) => string;
}

const REPORT_URL = "https://github.com/TFM-HITESH/curtain/issues/new";

/** A new site-change report with the site filled in. Nothing else is sent. */
export function reportUrl(site: SiteId): string {
  const params = new URLSearchParams({
    template: "site-change.yml",
    site: SITE_NAMES[site],
  });
  return `${REPORT_URL}?${params.toString()}`;
}

function icon(paths: readonly string[], size = 16) {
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
} as const;

export function header(text: PopupText): HTMLElement {
  return h(
    "header",
    { "data-head": true },
    h("span", { "data-glyph": true }, icon(ICONS.glyph, 20)),
    h("span", { "data-brand": true }, text.brand),
  );
}

function defaultFormatTime(time: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(time);
}

function onScreen(
  model: Extract<HomeModel, { kind: "on" }>,
  { text, actions, formatTime = defaultFormatTime }: HomeOptions,
) {
  const since = fill(text.since, { time: formatTime(model.startedAt) });
  const chats =
    model.chats === 1
      ? text.chatsOne
      : fill(text.chatsMany, { n: String(model.chats) });
  // "0 chats" says nothing useful, so it's left out until there's one.
  return [
    h(
      "div",
      { "data-status": true },
      h(
        "p",
        { "data-status-title": true },
        h("span", { "data-dot": true }),
        text.onStatus,
      ),
      h(
        "p",
        { "data-muted": true, "data-status-detail": true },
        model.chats > 0 ? `${since} · ${chats}` : since,
      ),
    ),
    h(
      "button",
      { type: "button", "data-primary": true, onClick: actions.exit },
      icon(ICONS.lock),
      text.exit,
    ),
    h("p", { "data-note": true }, text.onNote),
  ];
}

function notice(site: SiteId, { text, actions }: HomeOptions) {
  const name = SITE_NAMES[site];
  const result = h("p", { "data-muted": true, role: "status" });
  const check = h(
    "button",
    {
      type: "button",
      "data-small": true,
      onClick: () => {
        check.disabled = true;
        actions.checkForUpdate().then(
          (status) => {
            result.textContent =
              status === "update_available"
                ? text.updateAvailable
                : status === "no_update"
                  ? text.noUpdate
                  : text.updateThrottled;
          },
          () => {
            result.textContent = text.updateFailed;
            check.disabled = false;
          },
        );
      },
    },
    text.checkUpdate,
  );
  return h(
    "section",
    { "data-notice": true, "aria-labelledby": "curtain-notice-title" },
    h(
      "h2",
      { id: "curtain-notice-title", "data-notice-title": true },
      icon(ICONS.warning),
      fill(text.changedTitle, { site: name }),
    ),
    h("p", { "data-muted": true }, fill(text.changedBody, { site: name })),
    h(
      "div",
      { "data-notice-actions": true },
      h(
        "a",
        {
          href: reportUrl(site),
          target: "_blank",
          rel: "noreferrer",
          "data-small": true,
          "data-solid": true,
        },
        text.report,
      ),
      check,
    ),
    result,
  );
}

function offScreen(
  model: Extract<HomeModel, { kind: "off" }>,
  options: HomeOptions,
) {
  const { text, actions } = options;
  const { current } = model;

  if (!current) {
    return [
      h(
        "section",
        { "aria-labelledby": "curtain-works-on" },
        h("h2", { id: "curtain-works-on", "data-label": true }, text.worksOn),
        h(
          "ul",
          { "data-sites": true },
          SITE_IDS.map((site) => {
            const healthy = model.healthy[site];
            return h(
              "li",
              { "data-site-row": true },
              siteLogo(site),
              SITE_NAMES[site],
              h(
                "span",
                { "data-site-state": true, "data-warn": !healthy },
                icon(healthy ? ICONS.check : ICONS.warning, 14),
                healthy ? text.working : text.mayNeedUpdate,
              ),
            );
          }),
        ),
      ),
      h(
        "button",
        { type: "button", "data-secondary": true, onClick: actions.turnOn },
        text.turnOn,
      ),
      h("p", { "data-muted": true }, text.turnOnHint),
    ];
  }

  return [
    h("p", { "data-site": true }, siteLogo(current.site), current.host),
    !model.healthy[current.site] && notice(current.site, options),
    h(
      "div",
      { "data-card": true },
      h(
        "div",
        { "data-toggle-row": true },
        h(
          "h2",
          { id: "curtain-guest-title", "data-title": true },
          text.guestMode,
        ),
        h(
          "button",
          {
            type: "button",
            role: "switch",
            "aria-checked": "false",
            "aria-labelledby": "curtain-guest-title",
            "aria-describedby": "curtain-guest-body",
            "data-switch": true,
            onClick: actions.turnOn,
          },
          h("span"),
        ),
      ),
      h(
        "p",
        { id: "curtain-guest-body", "data-muted": true },
        text.guestModeBody,
      ),
    ),
  ];
}

export function renderHome(
  model: HomeModel,
  options: HomeOptions,
): HTMLElement {
  return h(
    "div",
    { "data-screen": "home", "data-mode": model.kind },
    header(options.text),
    h(
      "main",
      { "data-body": true },
      model.kind === "on"
        ? onScreen(model, options)
        : offScreen(model, options),
    ),
  );
}

/** The screen that asks for the PIN to exit, around the shared PIN dialog. */
export function renderPinScreen(
  text: PopupText,
  dialog: HTMLElement,
  onBack: () => void,
): HTMLElement {
  return h(
    "div",
    { "data-screen": "pin" },
    h(
      "header",
      { "data-head": true },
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
      h("span", { "data-brand": true }, text.exit),
    ),
    h(
      "main",
      { "data-body": true, "data-pin-screen": true },
      h("span", { "data-lock": true }, icon(ICONS.lock, 20)),
      dialog,
    ),
  );
}
