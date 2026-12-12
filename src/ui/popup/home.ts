import { SITE_IDS, type SiteId } from "@/core";
import type { UpdateCheck } from "@/platform";
import { h } from "../dom/h";
import { fill } from "../format";
import { SITE_NAMES, type PopupText } from "../strings";
import { LINKS, rateUrl } from "./links";
import { siteLogo } from "./logos";
import { moreMenu, type MenuItem } from "./menu";
import { ICONS, header, icon, infoTip, subHeader, toggle } from "./parts";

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
      /** Chats chosen to show in Guest mode, per site. */
      readonly marks: Readonly<Record<SiteId, number>>;
      /** An update brought something new, and "What's new" wasn't opened yet. */
      readonly whatsNew: boolean;
    };

export interface HomeActions {
  readonly turnOn: () => void;
  readonly exit: () => void;
  readonly openSettings: () => void;
  readonly openMarked: () => void;
  /** Opens Report a problem, starting with a site if one is known. */
  readonly report: (site?: SiteId) => void;
  /** Asks for an update, where the browser allows it. */
  readonly checkForUpdate: (() => Promise<UpdateCheck>) | null;
  /** "What's new" was opened, so its dot can go. */
  readonly seenWhatsNew: () => void;
}

export interface HomeOptions {
  readonly text: PopupText;
  readonly actions: HomeActions;
  /** Curtain's version, for the footer. */
  readonly version: string;
  /** Curtain's ID, which names its store page. */
  readonly extensionId: string;
  /** The welcome page, which Welcome tour reopens. */
  readonly welcomeUrl: string;
  /** Formats the time Guest mode started. */
  readonly formatTime?: (time: number) => string;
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
  const ask = actions.checkForUpdate;
  // Without a way to ask, as on Firefox, updates arrive on their own.
  const check =
    ask &&
    h(
      "button",
      {
        type: "button",
        "data-small": true,
        onClick: (event) => {
          const button = event.currentTarget as HTMLButtonElement;
          button.disabled = true;
          ask().then(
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
              button.disabled = false;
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
        "button",
        {
          type: "button",
          "data-small": true,
          "data-solid": true,
          onClick: () => {
            actions.report(site);
          },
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
        toggle({
          checked: false,
          labelledBy: "curtain-guest-title",
          describedBy: "curtain-guest-body",
          onChange: actions.turnOn,
        }),
      ),
      h(
        "p",
        { id: "curtain-guest-body", "data-muted": true },
        text.guestModeBody,
      ),
    ),
    shownInGuest(current.site, model.marks[current.site], options),
  ];
}

function shownInGuest(
  site: SiteId,
  count: number,
  { text, actions }: HomeOptions,
) {
  const name = SITE_NAMES[site];
  const label =
    count === 0
      ? fill(text.marksOnSiteNone, { site: name })
      : fill(count === 1 ? text.marksOnSiteOne : text.marksOnSiteMany, {
          n: String(count),
          site: name,
        });
  return h(
    "section",
    { "aria-labelledby": "curtain-shown-label" },
    h(
      "h2",
      { id: "curtain-shown-label", "data-label": true },
      text.shownInGuest,
      " ",
      infoTip("curtain-shown-tip", text.whatsThis, text.shownInGuestTip),
    ),
    h(
      "button",
      { type: "button", "data-nav-row": true, onClick: actions.openMarked },
      h("span", null, label),
      icon(ICONS.chevron),
    ),
  );
}

function menuGroups(
  { text, extensionId, welcomeUrl, actions }: HomeOptions,
  report: () => void,
): MenuItem[][] {
  return [
    [
      {
        label: text.whatsNew,
        href: LINKS.whatsNew,
        icon: ICONS.sparkle,
        onOpen: actions.seenWhatsNew,
      },
      { label: text.help, href: LINKS.help, icon: ICONS.help },
      { label: text.welcomeTour, href: welcomeUrl, icon: ICONS.video },
    ],
    [
      { label: text.reportProblem, onSelect: report, icon: ICONS.flag },
      { label: text.suggest, href: LINKS.suggest, icon: ICONS.bulb },
    ],
    [
      {
        label: text.source,
        href: LINKS.source,
        icon: ICONS.code,
        external: true,
      },
      {
        label: text.privacy,
        href: LINKS.privacy,
        icon: ICONS.shield,
        external: true,
      },
      {
        label: text.rate,
        href: rateUrl(extensionId),
        icon: ICONS.star,
        external: true,
      },
    ],
  ];
}

function footer({
  text,
  version,
  extensionId,
  actions,
}: HomeOptions): HTMLElement {
  const link = (label: string, href: string, onClick?: () => void) =>
    h(
      "a",
      {
        href,
        target: "_blank",
        rel: "noreferrer",
        ...(onClick ? { onClick } : {}),
      },
      label,
    );
  return h(
    "footer",
    { "data-foot": true },
    h(
      "span",
      { "data-foot-links": true },
      h(
        "button",
        {
          type: "button",
          onClick: () => {
            actions.report();
          },
        },
        text.reportProblem,
      ),
      link(text.helpShort, LINKS.help),
      link(text.rateShort, rateUrl(extensionId)),
    ),
    link(
      `${fill(text.version, { version })} · ${text.whatsNew}`,
      LINKS.whatsNew,
      actions.seenWhatsNew,
    ),
  );
}

export function renderHome(
  model: HomeModel,
  options: HomeOptions,
): HTMLElement {
  return h(
    "div",
    { "data-screen": "home", "data-mode": model.kind },
    // While Guest mode is on, only the status and Exit: a guest might open
    // this, so settings, the menu and the footer wait until it's off.
    model.kind === "off"
      ? header(
          options.text,
          options.actions.openSettings,
          moreMenu(
            options.text,
            menuGroups(options, () => {
              options.actions.report();
            }),
            model.whatsNew,
          ),
        )
      : header(options.text),
    h(
      "main",
      { "data-body": true },
      model.kind === "on"
        ? onScreen(model, options)
        : offScreen(model, options),
    ),
    model.kind === "off" && footer(options),
  );
}

/** A PIN screen in the popup, around the shared PIN dialog. */
export function renderPinScreen(
  title: string,
  text: PopupText,
  dialog: HTMLElement,
  onBack: () => void,
): HTMLElement {
  return h(
    "div",
    { "data-screen": "pin" },
    subHeader(title, text, onBack),
    h(
      "main",
      { "data-body": true, "data-pin-screen": true },
      h("span", { "data-lock": true }, icon(ICONS.lock, 20)),
      dialog,
    ),
  );
}

/** The first turn-on's explanation, under a header with Back. */
export function renderIntroScreen(
  text: PopupText,
  intro: HTMLElement,
  onBack: () => void,
): HTMLElement {
  return h(
    "div",
    { "data-screen": "intro" },
    subHeader(text.guestMode, text, onBack),
    h("main", { "data-body": true, "data-intro-screen": true }, intro),
  );
}
