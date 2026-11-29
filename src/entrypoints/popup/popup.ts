import { SITE_IDS, type SiteId, type StorageState } from "@/core";
import {
  activeTabUrl,
  checkForUpdate,
  messages,
  onStateChanged,
  readState,
  type ActionResult,
  type StateChanges,
  type UpdateCheck,
} from "@/platform";
import { siteForHost, siteIdForHost } from "@/sites";
import {
  PIN_TEXT,
  POPUP_TEXT,
  createPinDialog,
  renderHome,
  renderPinScreen,
  type HomeModel,
  type PinDialog,
} from "@/ui";

/**
 * The popup: the control that always works, even when a site changed and
 * the in-page menu item can't be found.
 *
 * It reads Guest mode's state, follows changes while it's open, and sends
 * every action to the background worker. Exiting with a PIN set switches to
 * the PIN screen.
 */

export interface PopupOptions {
  readonly doc?: Document;
  readonly now?: () => number;
  /** Only tests change these. */
  readonly activeUrl?: () => Promise<URL | null>;
  readonly updateCheck?: () => Promise<UpdateCheck>;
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
    current: site && url ? { site, host: url.hostname } : null,
    healthy,
  };
}

/** The chat open in the tab, so it stays visible once Guest mode starts. */
export function openChatIn(url: URL | null) {
  if (!url) return undefined;
  const site = siteForHost(url.hostname);
  const chatId = site?.routes.chat.exec(url.pathname)?.[1];
  return site && chatId ? { site: site.id, chatId } : undefined;
}

export async function startPopup({
  doc = document,
  now = Date.now,
  activeUrl = activeTabUrl,
  updateCheck = checkForUpdate,
  formatTime,
}: PopupOptions = {}): Promise<void> {
  const [state, url] = await Promise.all([
    readState(),
    activeUrl().catch(() => null),
  ]);
  let current = state;
  let pin: PinDialog | null = null;

  function show(screen: HTMLElement) {
    doc.body.replaceChildren(screen);
  }

  function home() {
    pin?.destroy();
    pin = null;
    show(
      renderHome(homeModel(current, url), {
        text: POPUP_TEXT,
        actions: { turnOn, exit, checkForUpdate: updateCheck },
        ...(formatTime ? { formatTime } : {}),
      }),
    );
  }

  function turnOn() {
    const openChat = openChatIn(url);
    messages
      .send("guest/turn-on", openChat ? { openChat } : {})
      .catch(() => undefined);
  }

  function askForPin(lockedForMs: number) {
    pin = createPinDialog({
      title: POPUP_TEXT.pinTitle,
      body: POPUP_TEXT.pinBody,
      text: PIN_TEXT,
      submit: (value): Promise<ActionResult> =>
        messages.send("guest/turn-off", { pin: value }),
      onClose: home,
      lockedForMs,
      now,
    });
    show(renderPinScreen(POPUP_TEXT, pin.element, home));
    pin.focus();
  }

  function exit() {
    messages.send("guest/turn-off", {}).then(
      (result) => {
        if (result.ok) return;
        if (result.reason === "pin-required") askForPin(0);
        else if (result.reason === "locked-out") askForPin(result.retryInMs);
      },
      () => undefined,
    );
  }

  onStateChanged((changes: StateChanges) => {
    current = { ...current, ...changes };
    if (changes.guest === undefined && changes.health === undefined) return;
    // Stay on the PIN screen while it's in use, unless Guest mode ended.
    if (pin && current.guest) return;
    home();
  });

  home();
}
