import { SITE_IDS, type SiteId, type Theme } from "@/core";
import { h } from "../dom/h";
import { SITE_NAMES, type PopupText } from "../strings";
import { siteLogo } from "./logos";
import { subHeader, toggle } from "./parts";

/**
 * The popup's settings. Only offered while Guest mode is off; the worker
 * refuses changes while it's on, too.
 */

export interface SettingsModel {
  readonly pinSet: boolean;
  readonly sites: Readonly<Record<SiteId, boolean>>;
  readonly showIndicator: boolean;
  readonly theme: Theme;
  /** Chats chosen to show in Guest mode, on every site. */
  readonly marks: number;
}

export interface SettingsActions {
  readonly back: () => void;
  readonly setPin: () => void;
  readonly changePin: () => void;
  readonly removePin: () => void;
  readonly setSite: (site: SiteId, on: boolean) => void;
  readonly setShowIndicator: (on: boolean) => void;
  readonly setTheme: (theme: Theme) => void;
  readonly clearMarks: () => void;
  readonly reset: () => void;
  readonly uninstall: () => void;
}

function group(id: string, label: string, ...children: Node[]) {
  return h(
    "section",
    { "data-group": true, "aria-labelledby": id },
    h("h2", { id, "data-label": true }, label),
    ...children,
  );
}

function row(...children: (Node | string)[]) {
  return h("div", { "data-row": true }, ...children);
}

function link(label: string, onClick: () => void) {
  return h("button", { type: "button", "data-link": true, onClick }, label);
}

/**
 * A button that asks once more before acting. The first press changes its
 * label; the second, while it's still showing, acts.
 */
function confirmLink(label: string, confirm: string, onConfirm: () => void) {
  let armed = false;
  const button = link(label, () => {
    if (armed) {
      onConfirm();
      return;
    }
    armed = true;
    button.textContent = confirm;
  });
  button.addEventListener("blur", () => {
    armed = false;
    button.textContent = label;
  });
  return button;
}

function hint(text: string) {
  return h("p", { "data-muted": true, "data-hint": true }, text);
}

export function renderSettings(
  model: SettingsModel,
  text: PopupText,
  actions: SettingsActions,
): HTMLElement {
  const themes: readonly [Theme, string][] = [
    ["system", text.themeSystem],
    ["light", text.themeLight],
    ["dark", text.themeDark],
  ];

  return h(
    "div",
    { "data-screen": "settings" },
    subHeader(text.settings, text, actions.back),
    h(
      "main",
      { "data-body": true, "data-settings": true },
      group(
        "curtain-pin-group",
        text.pinGroup,
        row(
          h("span", null, text.pinRow),
          h(
            "span",
            { "data-muted": true },
            model.pinSet ? text.pinOn : text.pinOff,
          ),
        ),
        model.pinSet
          ? row(
              link(text.changePin, actions.changePin),
              link(text.removePin, actions.removePin),
            )
          : row(link(text.setPin, actions.setPin)),
        hint(model.pinSet ? text.pinForgot : text.pinNone),
      ),
      group(
        "curtain-sites-group",
        text.sitesGroup,
        ...SITE_IDS.map((site) =>
          row(
            h(
              "span",
              { "data-site-name": true },
              siteLogo(site),
              SITE_NAMES[site],
            ),
            toggle({
              checked: model.sites[site],
              label: SITE_NAMES[site],
              onChange: (on) => {
                actions.setSite(site, on);
              },
            }),
          ),
        ),
        hint(text.sitesHint),
      ),
      group(
        "curtain-on-sites-group",
        text.onSitesGroup,
        row(
          h("span", { id: "curtain-pill-label" }, text.showPill),
          toggle({
            checked: model.showIndicator,
            labelledBy: "curtain-pill-label",
            describedBy: "curtain-pill-hint",
            onChange: actions.setShowIndicator,
          }),
        ),
        h(
          "p",
          { id: "curtain-pill-hint", "data-muted": true, "data-hint": true },
          text.showPillHint,
        ),
      ),
      group(
        "curtain-appearance-group",
        text.appearance,
        h(
          "div",
          { role: "group", "aria-label": text.theme, "data-segmented": true },
          themes.map(([theme, label]) =>
            h(
              "button",
              {
                type: "button",
                "aria-pressed": String(model.theme === theme),
                onClick: () => {
                  actions.setTheme(theme);
                },
              },
              label,
            ),
          ),
        ),
      ),
      group(
        "curtain-data-group",
        text.dataGroup,
        row(
          h("span", null, text.marksRow),
          model.marks > 0
            ? confirmLink(text.clearAll, text.confirmClear, actions.clearMarks)
            : h("span", { "data-muted": true }, text.marksNone),
        ),
        row(
          h("span", null, text.resetRow),
          // With a PIN, entering it is the confirmation.
          model.pinSet
            ? link(text.reset, actions.reset)
            : confirmLink(text.reset, text.confirmReset, actions.reset),
        ),
        hint(model.pinSet ? text.resetHintPin : text.resetHint),
      ),
      h(
        "button",
        { type: "button", "data-quiet": true, onClick: actions.uninstall },
        text.uninstall,
      ),
    ),
  );
}
