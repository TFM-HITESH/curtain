import {
  SITE_IDS,
  lockoutRemaining,
  type SiteId,
  type StorageState,
} from "@/core";
import {
  activeTabUrl,
  canCheckForUpdate,
  checkForUpdate,
  messages,
  onStateChanged,
  extensionInfo,
  readState,
  uninstallSelf,
  welcomePageUrl,
  type ActionResult,
  type StateChanges,
  type UpdateCheck,
} from "@/platform";
import { siteForHost, siteIdForHost } from "@/sites";
import {
  INTRO_TEXT,
  PIN_TEXT,
  POPUP_TEXT,
  createIntro,
  createPinDialog,
  applyTheme,
  renderHome,
  renderIntroScreen,
  renderPinScreen,
  PROBLEMS,
  browserInfo,
  renderMarked,
  renderReport,
  renderSettings,
  type HomeModel,
  type PinDialog,
  type ReportDetails,
  type SettingsModel,
} from "@/ui";

/**
 * The popup: the control that always works, even when a site changed and
 * the in-page menu item can't be found.
 *
 * It reads Guest mode's state, follows changes while it's open, and sends
 * every action to the background worker. Anything that needs the PIN, from
 * exiting to resetting, switches to a PIN screen first. Settings are only
 * offered while Guest mode is off.
 */

export interface PopupOptions {
  readonly doc?: Document;
  readonly now?: () => number;
  /** Only tests change these. */
  readonly activeUrl?: () => Promise<URL | null>;
  readonly updateCheck?: (() => Promise<UpdateCheck>) | null;
  readonly uninstall?: () => Promise<void>;
  readonly info?: () => { readonly id: string; readonly version: string };
  readonly browser?: () => { readonly browser: string; readonly os: string };
  readonly copy?: (text: string) => Promise<void>;
  readonly formatTime?: (time: number) => string;
}

function isHealthy(state: StorageState, site: SiteId): boolean {
  const { missing, failures } = state.health[site];
  return missing.length === 0 && failures.length === 0;
}

export function homeModel(state: StorageState, url: URL | null): HomeModel {
  if (state.guest) {
    const { session } = state.guest;
    return {
      kind: "on",
      startedAt: state.guest.startedAt,
      chats: SITE_IDS.reduce(
        (sum, site) => sum + session[site].chats.length,
        0,
      ),
    };
  }
  const site = url ? siteIdForHost(url.hostname) : undefined;
  const healthy = Object.fromEntries(
    SITE_IDS.map((id) => [id, isHealthy(state, id)]),
  ) as Record<SiteId, boolean>;
  return {
    kind: "off",
    current: site ? { site } : null,
    healthy,
    marks: markCounts(state),
    whatsNew: state.prefs.whatsNew,
  };
}

/** The chat open in the tab, so it stays visible once Guest mode starts. */
export function openChatIn(url: URL | null) {
  if (!url) return undefined;
  const site = siteForHost(url.hostname);
  const chatId = site?.routes.chat.exec(url.pathname)?.[1];
  return site && chatId ? { site: site.id, chatId } : undefined;
}

export function markCounts(state: StorageState): Record<SiteId, number> {
  return Object.fromEntries(
    SITE_IDS.map((site) => [site, state.marks[site].length]),
  ) as Record<SiteId, number>;
}

/** The details a report shares, from stored state. Nothing else goes in. */
export function reportDetails(
  state: StorageState,
  site: SiteId,
  version: string,
  { browser, os }: { readonly browser: string; readonly os: string },
): ReportDetails {
  return {
    version,
    browser,
    os,
    site,
    health: state.health[site],
    pinSet: state.pin !== null,
    showIndicator: state.prefs.showIndicator,
    sitesOff: SITE_IDS.filter((id) => !state.prefs.sites[id]),
  };
}

export function settingsModel(state: StorageState): SettingsModel {
  return {
    pinSet: state.pin !== null,
    sites: state.prefs.sites,
    showIndicator: state.prefs.showIndicator,
    theme: state.prefs.theme,
    marks: SITE_IDS.reduce((sum, site) => sum + state.marks[site].length, 0),
  };
}

/** How a screen arrives: from the right, from the left, or in place. */
type Enter = "forward" | "back" | "fade";

/** PIN screens belong to exiting, which happens while Guest mode is on, or to settings, which are only open while it's off. */
type Screen =
  | "home"
  | "intro"
  | "settings"
  | "marked"
  | "report"
  | "exit-pin"
  | "settings-pin";

interface PinStep {
  /** The screen's title, naming what the PIN is for. */
  readonly heading: string;
  readonly title: string;
  readonly body: string;
  readonly submit: (pin: string) => Promise<ActionResult>;
  /** Called once the PIN was accepted. */
  readonly done: () => void;
  /** Where Back and Cancel go. */
  readonly back: () => void;
  readonly message?: string;
  /** Milliseconds left of a lockout, for steps that check the stored PIN. */
  readonly lockedForMs?: number;
  readonly screen: "exit-pin" | "settings-pin";
}

const ignore = () => undefined;

export async function startPopup({
  doc = document,
  now = Date.now,
  activeUrl = activeTabUrl,
  updateCheck = canCheckForUpdate() ? checkForUpdate : null,
  uninstall = uninstallSelf,
  info = extensionInfo,
  browser = browserInfo,
  copy = (value) => navigator.clipboard.writeText(value),
  formatTime,
}: PopupOptions = {}): Promise<void> {
  const [state, url] = await Promise.all([
    readState(),
    activeUrl().catch(() => null),
  ]);
  let current = state;
  let screen: Screen = "home";
  /** Whether home was last drawn with Guest mode on, or `null` before then. */
  let homeOn: boolean | null = null;
  let pin: PinDialog | null = null;
  const text = POPUP_TEXT;
  const { id: extensionId, version } = info();

  /** Where focus was on home, to return there from the screen it opened. */
  let homeFocus = -1;

  /**
   * Shows a screen. Drawn again after a change, the control that had focus
   * gets it back. A new screen moves focus to its title, so it's announced,
   * and coming back home returns focus to what opened the screen.
   */
  function show(next: Screen, element: HTMLElement, enter?: Enter) {
    const controls = () => [
      ...doc.body.querySelectorAll<HTMLElement>("button, a, input"),
    ];
    const active =
      doc.activeElement instanceof HTMLElement
        ? controls().indexOf(doc.activeElement)
        : -1;
    const same = next === screen;
    if (screen === "home" && !same) homeFocus = active;
    pin?.destroy();
    pin = null;
    screen = next;
    // The stylesheet eases it in. Drawn again after a change, it stays still.
    const move = enter ?? (same ? null : next === "home" ? "back" : "forward");
    if (move) element.setAttribute("data-enter", move);
    doc.body.replaceChildren(element);

    const restore = same ? active : next === "home" ? homeFocus : -1;
    // The first draw, with nothing focused yet, leaves focus to the browser.
    const firstDraw = same && active < 0;
    const target =
      controls()[restore] ??
      (firstDraw ? undefined : doc.body.querySelector<HTMLElement>("h1"));
    target?.focus();
  }

  function home() {
    const on = current.guest !== null;
    const switched = homeOn !== on;
    homeOn = on;
    show(
      "home",
      renderHome(homeModel(current, url), {
        text,
        actions: {
          turnOn,
          exit,
          openSettings: settings,
          openMarked: marked,
          report,
          checkForUpdate: updateCheck,
          seenWhatsNew,
        },
        extensionId,
        tutorialUrl: welcomePageUrl(),
        ...(formatTime ? { formatTime } : {}),
      }),
      switched ? "fade" : undefined,
    );
  }

  function send(result: Promise<ActionResult>) {
    result.catch(ignore);
  }

  function seenWhatsNew() {
    // Only an update sets it, so most of the time there's nothing to write.
    if (current.prefs.whatsNew)
      send(messages.send("prefs/set", { whatsNew: false }));
  }

  function report(site?: SiteId) {
    const tabSite = homeModel(current, url);
    const start =
      site ?? (tabSite.kind === "off" ? (tabSite.current?.site ?? null) : null);
    show(
      "report",
      renderReport(
        {
          site: start,
          // Coming from the site-changed notice, the likely problem is known.
          ...(site === undefined ? {} : { problem: PROBLEMS[1] }),
          details: (chosen) =>
            reportDetails(current, chosen, version, browser()),
        },
        text,
        { back: home, copy },
      ),
    );
  }

  function marked() {
    show(
      "marked",
      renderMarked(markCounts(current), text, {
        back: home,
        clear: (site) => {
          send(messages.send("marks/clear", { site }));
        },
      }),
    );
  }

  function settings() {
    show(
      "settings",
      renderSettings(settingsModel(current), text, {
        back: home,
        setPin: () => {
          choosePin();
        },
        changePin: () => {
          withCurrentPin(text.changePin, (currentPin) => {
            choosePin(currentPin);
          });
        },
        removePin: () => {
          withCurrentPin(text.removePin, settings, (currentPin) =>
            messages.send("pin/remove", { currentPin }),
          );
        },
        setSite: (site, on) => {
          send(messages.send("prefs/set", { sites: { [site]: on } }));
        },
        setShowIndicator: (showIndicator) => {
          send(messages.send("prefs/set", { showIndicator }));
        },
        setTheme: (theme) => {
          send(messages.send("prefs/set", { theme }));
        },
        clearMarks: () => {
          send(messages.send("marks/clear", {}));
        },
        reset: () => {
          if (current.pin === null) send(messages.send("data/reset", {}));
          else
            withCurrentPin(text.resetRow, settings, (currentPin) =>
              messages.send("data/reset", { currentPin }),
            );
        },
        uninstall: () => {
          uninstall().catch(ignore);
        },
      }),
    );
  }

  function pinStep(step: PinStep) {
    const dialog = createPinDialog({
      title: step.title,
      body: step.body,
      text: PIN_TEXT,
      submit: step.submit,
      onClose: (accepted) => {
        if (accepted) step.done();
        else step.back();
      },
      lockedForMs: step.lockedForMs ?? 0,
      ...(step.message === undefined ? {} : { message: step.message }),
      now,
    });
    show(
      step.screen,
      renderPinScreen(step.heading, text, dialog.element, step.back),
    );
    pin = dialog;
    dialog.focus();
  }

  /**
   * Asks for the current PIN. With `action`, the PIN goes along with it and
   * `done` follows; without, the PIN is only checked, then handed to `done`.
   */
  function withCurrentPin(
    heading: string,
    done: (currentPin: string) => void,
    action?: (currentPin: string) => Promise<ActionResult>,
  ) {
    let entered = "";
    pinStep({
      heading,
      title: text.currentPinTitle,
      body: text.currentPinBody,
      lockedForMs: lockoutRemaining(current.lockout, now()),
      screen: "settings-pin",
      submit: (value) => {
        entered = value;
        return action
          ? action(value)
          : messages.send("pin/verify", { pin: value });
      },
      done: () => {
        done(entered);
      },
      back: settings,
    });
  }

  /** Asks for a new PIN twice, then saves it. */
  function choosePin(currentPin?: string, message?: string) {
    const heading = currentPin === undefined ? text.setPin : text.changePin;
    let first = "";
    pinStep({
      heading,
      title: text.newPinTitle,
      body: text.newPinBody,
      screen: "settings-pin",
      // Nothing to check yet: the new PIN is only kept until it's confirmed.
      submit: (value) => {
        first = value;
        return Promise.resolve({ ok: true });
      },
      done: () => {
        confirmPin(first);
      },
      back: settings,
      ...(message === undefined ? {} : { message }),
    });

    function confirmPin(firstPin: string) {
      let matched = true;
      pinStep({
        heading,
        title: text.confirmPinTitle,
        body: text.confirmPinBody,
        screen: "settings-pin",
        submit: (value) => {
          matched = value === firstPin;
          if (!matched) return Promise.resolve({ ok: true });
          return messages.send(
            "pin/set",
            currentPin === undefined
              ? { pin: value }
              : { pin: value, currentPin },
          );
        },
        done: () => {
          if (matched) settings();
          else choosePin(currentPin, text.pinMismatch);
        },
        back: settings,
      });
    }
  }

  function turnOn() {
    const openChat = openChatIn(url);
    messages
      .send("guest/turn-on", openChat ? { openChat } : {})
      .then((result) => {
        if (!result.ok && result.reason === "intro-required") intro();
      }, ignore);
  }

  /** The first turn-on explains Guest mode and offers a PIN first. */
  function intro() {
    const openChat = openChatIn(url);
    const dialog = createIntro({
      text: INTRO_TEXT,
      pinSet: current.pin !== null,
      setPin: (value) => messages.send("pin/set", { pin: value }),
      turnOn: () =>
        messages.send(
          "guest/turn-on",
          openChat ? { openChat, introduced: true } : { introduced: true },
        ),
      // Turning on redraws home through the state change.
      onClose: (done) => {
        if (!done) home();
      },
    });
    show(
      "intro",
      renderIntroScreen(text, dialog.element, () => {
        dialog.cancel();
      }),
    );
    dialog.focus();
  }

  function exit() {
    messages.send("guest/turn-off", {}).then((result) => {
      if (result.ok) return;
      if (result.reason !== "pin-required" && result.reason !== "locked-out")
        return;
      pinStep({
        heading: text.exit,
        title: text.pinTitle,
        body: text.pinBody,
        lockedForMs: result.reason === "locked-out" ? result.retryInMs : 0,
        screen: "exit-pin",
        submit: (value) => messages.send("guest/turn-off", { pin: value }),
        done: home,
        back: home,
      });
    }, ignore);
  }

  onStateChanged((changes: StateChanges) => {
    const previous = current;
    current = { ...current, ...changes };
    if (changes.prefs) applyTheme(current.prefs.theme, doc);
    switch (screen) {
      case "home":
        if (
          changes.guest !== undefined ||
          changes.health !== undefined ||
          current.prefs.whatsNew !== previous.prefs.whatsNew
        )
          home();
        break;
      case "settings":
        // Guest mode turned on from a site closes settings.
        if (current.guest) home();
        else settings();
        break;
      case "report":
        // The details are read when the report is opened. Only Guest mode
        // starting closes it, since the report isn't offered while it's on.
        if (current.guest) home();
        break;
      case "marked":
        if (current.guest) home();
        else marked();
        break;
      case "settings-pin":
        if (current.guest) home();
        break;
      case "intro":
        // Setting a PIN from the intro changes state too; only Guest mode
        // starting, from here or a site, leaves it.
        if (current.guest) home();
        break;
      case "exit-pin":
        // Guest mode ended some other way.
        if (!current.guest) home();
        break;
    }
  });

  applyTheme(current.prefs.theme, doc);
  home();
}
