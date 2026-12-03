import {
  emptyMarks,
  visibilityRules,
  type GuestState,
  type IsVisible,
  type Marks,
  type StorageState,
} from "@/core";
import {
  checkHealthLater,
  createGuard,
  createListWatcher,
  createMarkedChats,
  createSiteTimes,
  createMenuInjector,
  createTitleGuard,
  createdChat,
  guardKeyboard,
  PAST_ATTRIBUTE,
  installConcealer,
  isDisallowedSettings,
  resolveTheme,
  showsPastContent,
  watchNavigation,
  type Concealer,
  type Guard,
  type HealthCheckOptions,
  type ListWatcherOptions,
  type MenuContext,
  type MenuItem,
  type RouteChange,
  type SiteDefinition,
  type WatchNavigationOptions,
} from "@/engine";
import {
  messages,
  onStateChanged,
  pinPageUrl,
  readState,
  type ActionResult,
  type StateChanges,
} from "@/platform";
import { siteForHost, sites } from "@/sites";
import {
  COVER_TEXT,
  INDICATOR_TEXT,
  INTRO_TEXT,
  MENU_TEXT,
  PIN_TEXT,
  TOAST_TEXT,
  createCover,
  createIndicator,
  createPinFrame,
  createToast,
  frameTheme,
  guestIcon,
  themeParams,
  type Cover,
  type IndicatorOptions,
  type ToastOptions,
} from "@/ui";

/**
 * The content script, started at `document_start` on supported sites.
 *
 * Hiding starts straight away, before Guest mode's state is known, and stays
 * in place if storage never answers. Once Guest mode is known to be on, the
 * list watcher reveals what belongs to the session, and chats created in this
 * tab are reported so they join the session everywhere. A past chat's title
 * never shows in the tab bar, the site's own menus offer Guest mode, and a
 * quiet pill shows while it's on. When a PIN is set, exiting and showing a
 * past chat ask for it in a frame the site can't read.
 *
 * Every feature runs through a guard. If one fails, it stops on its own, and
 * if Curtain can no longer follow Guest mode, the page goes back to hiding.
 * Failures and missing page elements are recorded on this device for the
 * popup to show.
 */

/** Feature names, as recorded when one stops after an error. */
const STATE = "state";
const RENDER = "render";
const NAVIGATION = "navigation";
const HEALTH = "health-check";
const TITLE = "title";
const COVER = "cover";
const INDICATOR = "indicator";
const TOAST = "toast";
const SITE_DATA = "site-data";
const COLOR_SCHEME = "color-scheme";
const PIN = "pin";
const SETTINGS = "settings";

export interface ContentOptions {
  readonly hostname?: string;
  readonly doc?: Document;
  /** The sites to choose from. Only tests change this. */
  readonly registry?: readonly SiteDefinition[];
  /** Only tests change these. */
  readonly watcher?: ListWatcherOptions;
  readonly navigation?: WatchNavigationOptions;
  readonly health?: HealthCheckOptions;
  readonly indicator?: Pick<IndicatorOptions, "fallbackDelayMs">;
  readonly toast?: Pick<ToastOptions, "durationMs">;
  readonly now?: () => number;
  readonly navigate?: (href: string) => void;
  /** Goes somewhere else in place of the current page, without a new history entry. */
  readonly redirect?: (href: string) => void;
  /** The PIN page's address. Only tests change this. */
  readonly pinPage?: () => string;
}

export interface Content {
  readonly concealer: Concealer;
  readonly guard: Guard;
  readonly stop: () => void;
}

export function startContent({
  hostname = location.hostname,
  doc = document,
  registry = sites,
  watcher: watcherOptions = {},
  navigation: navigationOptions = {},
  health: healthOptions = {},
  indicator: indicatorOptions = {},
  toast: toastOptions = {},
  now = Date.now,
  navigate = (href) => {
    location.assign(href);
  },
  redirect = (href) => {
    location.replace(href);
  },
  pinPage = pinPageUrl,
}: ContentOptions = {}): Content | undefined {
  const site = siteForHost(hostname, registry);
  if (!site) return undefined;

  const siteId = site.id;
  const chatRoute = site.routes.chat;
  const concealer = installConcealer(site, doc);

  let missing: readonly string[] = [];
  const missingMenus = new Set<string>();
  function reportHealth() {
    // A site that's turned off isn't Curtain's to report on.
    if (enabled === false) return;
    messages
      .send("health/report", {
        site: siteId,
        missing: [...missing, ...missingMenus],
        failures: guard.failures,
      })
      .catch(() => {
        // Health is only a hint for the popup; losing a report is fine.
      });
  }

  const guard = createGuard((feature) => {
    // Without these, Curtain can't follow Guest mode, so hide to be safe.
    if (feature === STATE || feature === RENDER) concealer.setMode("pending");
    reportHealth();
  });
  const win = navigationOptions.win ?? window;
  // Hidden items stay out of reach of the keyboard, too.
  const stopKeyboard = guardKeyboard(site, { doc, guard });

  // Creation times from the site's own responses, for IDs that don't carry
  // one. New times can reveal items that were waiting, so decide again.
  const siteTimes = createSiteTimes(
    site,
    guard.wrap(SITE_DATA, () => {
      if (guest) render();
    }),
    { win, now },
  );

  const watcher = createListWatcher(site, {
    doc,
    guard,
    now,
    timeOf: siteTimes.get,
    ...watcherOptions,
  });

  const title = createTitleGuard(doc);

  // `undefined` means not known yet. Change events are always newer than the
  // first read, so the read only fills in what no event has told us.
  let storedGuest: GuestState | null | undefined;
  let marks: Marks | undefined;
  let pinSet: boolean | undefined;
  /** Whether Curtain runs on this site at all. */
  let enabled: boolean | undefined;
  let showPill = true;
  /**
   * Guest mode as this page acts on it. On a site that's turned off, Curtain
   * leaves the page alone, as if Guest mode were off.
   */
  let guest: GuestState | null | undefined;

  function settle() {
    // Until the settings are known, the site counts as on: the safe side.
    guest = enabled === false && storedGuest !== undefined ? null : storedGuest;
  }
  let rules: IsVisible | null = null;
  /**
   * Whether this render is Guest mode turning on from off, as opposed to a
   * page loading while it's already on. Only turning on moves and says so.
   */
  let turningOn = false;
  /** Whether this render is Guest mode itself ending, the mirror of turningOn. */
  let turningOff = false;

  const pinFrame = createPinFrame({ doc });
  const FRAME_TITLES = {
    exit: PIN_TEXT.exitTitle,
    reveal: PIN_TEXT.revealTitle,
    intro: INTRO_TEXT.title,
  } as const;
  /** What the frame was last opened for. */
  let framePurpose: keyof typeof FRAME_TITLES | null = null;

  /**
   * Opens a dialog in a frame the site can't read: asking for the PIN, or
   * explaining Guest mode the first time it's turned on.
   */
  const askForPin = guard.wrap(
    PIN,
    (purpose: keyof typeof FRAME_TITLES, chatId?: string) => {
      const params = new URLSearchParams({ purpose });
      if (chatId !== undefined) {
        params.set("site", siteId);
        params.set("chat", chatId);
      }
      const look = frameTheme(doc, resolveTheme(doc, site.theme));
      themeParams(look, params);
      framePurpose = purpose;
      pinFrame.open(`${pinPage()}?${params.toString()}`, {
        title: FRAME_TITLES[purpose],
        scheme: look.scheme,
      });
    },
  );

  function turnOn() {
    const chatId = chatRoute.exec(win.location.pathname)?.[1];
    // The chat open in this tab stays visible in the session.
    messages
      .send(
        "guest/turn-on",
        chatId ? { openChat: { site: siteId, chatId } } : {},
      )
      .then(
        (result: ActionResult) => {
          // The first time, Guest mode is explained before it turns on.
          if (!result.ok && result.reason === "intro-required")
            askForPin("intro", chatId);
        },
        () => undefined,
      );
  }

  function exitGuestMode() {
    // Without a PIN this turns Guest mode off straight away. With one, the
    // worker refuses, and the PIN dialog takes over.
    messages.send("guest/turn-off", {}).then(
      (result: ActionResult) => {
        if (
          !result.ok &&
          (result.reason === "pin-required" || result.reason === "locked-out")
        )
          askForPin("exit");
      },
      () => undefined,
    );
  }

  function revealChat() {
    const chatId = chatRoute.exec(win.location.pathname)?.[1];
    if (chatId) askForPin("reveal", chatId);
  }

  /**
   * A chat's own menu chooses whether it shows in Guest mode. That can only
   * change while Guest mode is off.
   */
  function chatMenuItem(chatId: string): MenuItem | null {
    if (guest !== null || marks === undefined) return null;
    const marked = marks[siteId].includes(chatId);
    return {
      label: marked ? MENU_TEXT.hideChat : MENU_TEXT.showChat,
      icon: guestIcon,
      onSelect: () => {
        messages
          .send("marks/set", { site: siteId, chatId, marked: !marked })
          .catch(() => undefined);
      },
    };
  }

  function menuItem(_menuId: string, { chatId }: MenuContext): MenuItem | null {
    if (guest === undefined || enabled === false) return null;
    if (chatId !== null) return chatMenuItem(chatId);
    return guest === null
      ? { label: MENU_TEXT.turnOn, icon: guestIcon, onSelect: turnOn }
      : { label: MENU_TEXT.turnOff, icon: guestIcon, onSelect: exitGuestMode };
  }

  const menus = createMenuInjector(site, menuItem, {
    doc,
    guard,
    openChat: () => chatRoute.exec(win.location.pathname)?.[1] ?? null,
    onMissing: (menuId) => {
      const name = `menu:${menuId}`;
      if (missingMenus.has(name)) return;
      missingMenus.add(name);
      reportHealth();
    },
  });

  const markedChats = createMarkedChats(site, { doc, guard, icon: guestIcon });

  const cover: Cover | null = site.cover
    ? createCover({
        spec: site.cover,
        theme: site.theme,
        text: COVER_TEXT,
        doc,
        onNewChat: () => {
          if (site.cover) navigate(site.cover.newChatHref);
        },
        onExit: exitGuestMode,
        onReveal: revealChat,
      })
    : null;

  const indicator = createIndicator({
    spec: site.indicator,
    theme: site.theme,
    text: INDICATOR_TEXT,
    doc,
    onExit: exitGuestMode,
    ...indicatorOptions,
  });

  const toast = createToast({
    theme: site.theme,
    text: TOAST_TEXT,
    doc,
    onExit: exitGuestMode,
    ...toastOptions,
  });

  /**
   * While the page shows past content, the tab title is neutral and the chat
   * area is covered.
   */
  const updatePage = () => {
    const past =
      guest !== null &&
      showsPastContent(
        site,
        win.location.pathname,
        rules,
        now(),
        siteTimes.get,
      );
    guard.run(TITLE, () => {
      if (past) title.hide(site.title);
      else title.show();
    });
    guard.run(COVER, () => {
      if (cover) {
        if (past)
          cover.show(chatRoute.test(win.location.pathname) ? "chat" : "page");
        else cover.hide();
        return;
      }
      // Without a cover, the page is still marked, so what the guard hides
      // while past content shows, like a settings panel, stays hidden.
      if (past) doc.documentElement.setAttribute(PAST_ATTRIBUTE, "");
      else doc.documentElement.removeAttribute(PAST_ATTRIBUTE);
    });
    // A settings section a guest may not open goes to an allowed one. The
    // panel stays hidden until it does. Replacing the page keeps Back from
    // landing on the blocked section again.
    guard.run(SETTINGS, () => {
      const settings = site.routes.settings;
      if (
        guest &&
        settings &&
        isDisallowedSettings(site, win.location.pathname)
      )
        redirect(settings.fallback);
    });
  };

  function render() {
    guard.run(RENDER, renderNow);
    updatePage();
    menus.refresh();
    // Marked chats are marked only while Guest mode is off, when marks can change.
    if (guest === null && enabled !== false && marks !== undefined)
      markedChats.show(new Set(marks[siteId]));
    else markedChats.stop();
    guard.run(INDICATOR, () => {
      if (guest && showPill) indicator.show({ easeIn: turningOn });
      else indicator.hide();
    });
    guard.run(TOAST, () => {
      // Only the tab in front says so; the others just switch.
      if (turningOn && doc.visibilityState === "visible") toast.show();
      else if (!guest) toast.hide();
    });
    guard.run(PIN, () => {
      cover?.setRevealable(pinSet === true);
      // Guest mode changed some other way, for example from the popup. The
      // first turn-on's frame waits for Guest mode to start, since setting a
      // PIN in it changes state too; the others close when it ends.
      if ((guest === null) !== (framePurpose === "intro")) pinFrame.close();
    });
  }

  function renderNow() {
    if (guest === undefined) return;
    if (guest === null) {
      rules = null;
      watcher.stop();
      concealer.setMode("off", { animate: turningOff });
      return;
    }
    rules = visibilityRules({ guest, marks: marks ?? emptyMarks() }, siteId);
    // Decide every item before hiding switches from pending to Guest mode,
    // so nothing from an earlier session is shown even for a moment.
    watcher.start(rules);
    concealer.setMode("guest", { animate: turningOn });
  }

  const stopListening = onStateChanged(
    guard.wrap(STATE, (changes: StateChanges) => {
      if (
        changes.guest === undefined &&
        changes.marks === undefined &&
        changes.pin === undefined &&
        changes.prefs === undefined
      )
        return;
      // Guest mode itself turning on, not a site being turned back on.
      const startsNow =
        storedGuest === null &&
        changes.guest !== undefined &&
        changes.guest !== null;
      const endsNow =
        storedGuest !== null &&
        storedGuest !== undefined &&
        changes.guest === null;
      if (changes.guest !== undefined) storedGuest = changes.guest;
      if (changes.marks !== undefined) marks = changes.marks;
      if (changes.pin !== undefined) pinSet = changes.pin !== null;
      if (changes.prefs !== undefined) {
        enabled = changes.prefs.sites[siteId];
        showPill = changes.prefs.showIndicator;
      }
      settle();
      turningOn = startsNow && Boolean(guest);
      turningOff = endsNow;
      try {
        render();
      } finally {
        turningOn = false;
        turningOff = false;
      }
    }),
  );

  const stopNavigation = watchNavigation(
    guard.wrap(NAVIGATION, (change: RouteChange) => {
      updatePage();
      // Only chats created while Guest mode is on join the session.
      if (!guest) return;
      const created = createdChat(site, change, now());
      if (!created) return;
      messages
        .send("session/chat-created", { site: siteId, ...created })
        .catch(() => {
          // If the worker can't be reached, the chat stays hidden: the safe side.
        });
    }),
    navigationOptions,
  );

  // Until Guest mode's state is known, a chat page counts as past content.
  updatePage();

  readState().then(
    guard.wrap(STATE, (state: StorageState) => {
      storedGuest ??= state.guest;
      marks ??= state.marks;
      pinSet ??= state.pin !== null;
      if (enabled === undefined) {
        enabled = state.prefs.sites[siteId];
        showPill = state.prefs.showIndicator;
      }
      settle();
      render();
    }),
    () => {
      // Without an answer the page stays hidden, which is the safe outcome.
    },
  );

  menus.start();

  // The toolbar icon follows the browser's colour scheme, which only pages can see.
  const darkScheme = doc.defaultView?.matchMedia(
    "(prefers-color-scheme: dark)",
  );
  const reportColorScheme = guard.wrap(COLOR_SCHEME, () => {
    if (!darkScheme) return;
    messages
      .send("appearance/color-scheme", {
        colorScheme: darkScheme.matches ? "dark" : "light",
      })
      .catch(() => {
        // The icon is only a hint; a lost report changes nothing else.
      });
  });
  reportColorScheme();
  darkScheme?.addEventListener("change", reportColorScheme);

  const cancelHealthCheck = checkHealthLater(
    site,
    guard.wrap(HEALTH, (found: string[]) => {
      missing = found;
      reportHealth();
    }),
    { doc, ...healthOptions },
  );

  return {
    concealer,
    guard,
    stop: () => {
      cancelHealthCheck();
      darkScheme?.removeEventListener("change", reportColorScheme);
      siteTimes.stop();
      title.show();
      cover?.hide();
      doc.documentElement.removeAttribute(PAST_ATTRIBUTE);
      indicator.hide();
      toast.hide();
      pinFrame.close();
      menus.stop();
      markedChats.stop();
      stopKeyboard();
      stopNavigation();
      stopListening();
      watcher.stop();
      concealer.stop();
    },
  };
}
