import {
  MAX_ATTEMPTS,
  NO_LOCKOUT,
  addToSession,
  clearMarks,
  defaultPrefs,
  emptyMarks,
  hashPin,
  isFeatureUpdate,
  isLockedOut,
  isSiteId,
  lockoutRemaining,
  migrate,
  normalizeIds,
  recordCreatedChat,
  recordFailure,
  recordSuccess,
  revealChat,
  setMark,
  startSession,
  verifyPin,
  type ColorScheme,
  type HashOptions,
  type SessionKind,
  type SiteId,
  type StorageState,
  type Theme,
} from "@/core";
import {
  TOGGLE_COMMAND,
  extensionInfo,
  messages,
  onCommand,
  onInstalled,
  openToolbarPopup,
  openWelcomePage,
  readRawState,
  readState,
  writeState,
  type ActionResult,
} from "@/platform";

/**
 * The background worker: the only place that changes Curtain's state.
 *
 * Several tabs can report new chats at the same moment, and extension storage
 * has no transactions. So every change runs here, one at a time, on freshly
 * read state. Everything else only reads storage and listens for changes.
 */

export interface WorkerOptions {
  readonly now?: () => number;
  /** Opens the welcome page. Only tests change this. */
  readonly openWelcome?: () => Promise<void>;
  /** Opens the popup. Only tests change this. */
  readonly openPopup?: () => Promise<void>;
  /** PIN hashing settings. Only tests change these. */
  readonly hashOptions?: HashOptions;
  /** Curtain's current version. Only tests change this. */
  readonly version?: () => string;
}

export interface Worker {
  /** Settles once stored state has been migrated. */
  readonly ready: Promise<void>;
  readonly stop: () => void;
}

const OK: ActionResult = { ok: true };
const GUEST_ON: ActionResult = { ok: false, reason: "guest-on" };
const SESSION_KINDS: readonly SessionKind[] = ["chats", "projects", "items"];

function invalid(): never {
  throw new Error("Invalid request.");
}

function siteOf(value: unknown): SiteId {
  return isSiteId(value) ? value : invalid();
}

function colorSchemeOf(value: unknown): ColorScheme {
  return value === "light" || value === "dark" ? value : invalid();
}

function booleanOf(value: unknown): boolean {
  return typeof value === "boolean" ? value : invalid();
}

function themeOf(value: unknown): Theme {
  return value === "system" || value === "light" || value === "dark"
    ? value
    : invalid();
}

function idOf(value: unknown): string {
  return normalizeIds([value])[0] ?? invalid();
}

export function startWorker({
  now = Date.now,
  openWelcome = openWelcomePage,
  openPopup = openToolbarPopup,
  hashOptions = {},
  version = () => extensionInfo().version,
}: WorkerOptions = {}): Worker {
  let queue: Promise<unknown> = Promise.resolve();

  /** Runs tasks one after another, so no two changes interleave. */
  function serialize<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  }

  /** Runs a change against freshly read state. */
  function change(task: (state: StorageState) => Promise<ActionResult>) {
    return serialize(async () => task(await readState(now())));
  }

  /**
   * Checks a PIN and updates the lockout. Passes when no PIN is set, so it
   * can guard any action that a PIN protects.
   */
  async function checkPin(
    state: StorageState,
    pin: unknown,
  ): Promise<ActionResult> {
    if (state.pin === null) return OK;
    const time = now();
    if (isLockedOut(state.lockout, time)) {
      return {
        ok: false,
        reason: "locked-out",
        retryInMs: lockoutRemaining(state.lockout, time),
      };
    }
    if (pin === undefined) return { ok: false, reason: "pin-required" };

    if (typeof pin === "string" && (await verifyPin(pin, state.pin))) {
      if (state.lockout.failures > 0) {
        await writeState({ lockout: recordSuccess() });
      }
      return OK;
    }

    const lockout = recordFailure(state.lockout, time);
    await writeState({ lockout });
    return isLockedOut(lockout, time)
      ? {
          ok: false,
          reason: "locked-out",
          retryInMs: lockoutRemaining(lockout, time),
        }
      : {
          ok: false,
          reason: "wrong-pin",
          attemptsLeft: MAX_ATTEMPTS - lockout.failures,
        };
  }

  /**
   * Starts Guest mode, unless it's already on. The first time, it's refused
   * until Guest mode has been explained.
   */
  async function turnOn(
    { guest, prefs }: StorageState,
    openChat?: { readonly site: unknown; readonly chatId: unknown },
    introduced = false,
  ): Promise<ActionResult> {
    if (guest !== null) return OK;
    if (!prefs.introduced && !introduced)
      return { ok: false, reason: "intro-required" };
    const start = openChat
      ? { site: siteOf(openChat.site), chatId: idOf(openChat.chatId) }
      : undefined;
    await writeState({
      guest: startSession(now(), start),
      ...(prefs.introduced ? {} : { prefs: { ...prefs, introduced: true } }),
    });
    return OK;
  }

  const ready = serialize(async () => {
    const result = migrate(await readRawState(), now());
    // State from a newer build is left alone rather than overwritten.
    if (result.status === "migrated") await writeState(result.state);
  });

  // The welcome page opens once, after the first install, never on updates.
  // An update with new features only marks "What's new" in the popup, so
  // nothing opens on its own.
  const stopInstalled = onInstalled((reason, previousVersion) => {
    if (reason === "update") {
      if (!isFeatureUpdate(previousVersion, version())) return;
      change(async ({ prefs }) => {
        if (!prefs.whatsNew)
          await writeState({ prefs: { ...prefs, whatsNew: true } });
        return OK;
      }).catch(() => {
        // Missing the dot is harmless.
      });
      return;
    }
    if (reason !== "install") return;
    change(async (state) => {
      if (state.prefs.onboarded) return OK;
      await writeState({ prefs: { ...state.prefs, onboarded: true } });
      await openWelcome();
      return OK;
    }).catch(() => {
      // Guest mode works without the welcome page.
    });
  });

  const stopHandling = messages.handle({
    "guest/turn-on": ({ openChat, introduced }) =>
      change((state) => turnOn(state, openChat, introduced === true)),

    "guest/turn-off": ({ pin }) =>
      change(async (state) => {
        if (state.guest === null) return OK;
        const check = await checkPin(state, pin);
        if (check.ok) await writeState({ guest: null });
        return check;
      }),

    "session/add": ({ site, kind, ids }) =>
      change(async ({ guest }) => {
        if (guest === null) return OK;
        if (!SESSION_KINDS.includes(kind)) invalid();
        await writeState({
          guest: addToSession(guest, siteOf(site), kind, normalizeIds(ids)),
        });
        return OK;
      }),

    "session/chat-created": ({ site, chatId, serverTime }) =>
      change(async ({ guest }) => {
        if (guest === null) return OK;
        const time =
          typeof serverTime === "number" && Number.isFinite(serverTime)
            ? serverTime
            : null;
        await writeState({
          guest: recordCreatedChat(
            guest,
            siteOf(site),
            idOf(chatId),
            time,
            now(),
          ),
        });
        return OK;
      }),

    "session/reveal": ({ site, chatId, pin }) =>
      change(async (state) => {
        if (state.guest === null) return OK;
        if (state.pin === null) return { ok: false, reason: "no-pin" };
        const check = await checkPin(state, pin);
        if (check.ok) {
          await writeState({
            guest: revealChat(state.guest, siteOf(site), idOf(chatId)),
          });
        }
        return check;
      }),

    "marks/set": ({ site, chatId, marked }) =>
      change(async ({ guest, marks }) => {
        if (guest !== null) return GUEST_ON;
        await writeState({
          marks: setMark(marks, siteOf(site), idOf(chatId), marked),
        });
        return OK;
      }),

    "marks/clear": ({ site }) =>
      change(async ({ guest, marks }) => {
        if (guest !== null) return GUEST_ON;
        await writeState({
          marks: clearMarks(
            marks,
            site === undefined ? undefined : siteOf(site),
          ),
        });
        return OK;
      }),

    "pin/set": ({ pin, currentPin }) =>
      change(async (state) => {
        if (state.guest !== null) return GUEST_ON;
        const check = await checkPin(state, currentPin);
        if (!check.ok) return check;
        await writeState({
          pin: await hashPin(pin, hashOptions),
          lockout: NO_LOCKOUT,
        });
        return OK;
      }),

    "appearance/color-scheme": ({ colorScheme }) =>
      change(async ({ prefs }) => {
        const scheme = colorSchemeOf(colorScheme);
        // Every page load reports it, so only real changes are written.
        if (prefs.colorScheme !== scheme) {
          await writeState({ prefs: { ...prefs, colorScheme: scheme } });
        }
        return OK;
      }),

    "health/report": ({ site, missing, failures }) =>
      change(async ({ health }) => {
        const id = siteOf(site);
        await writeState({
          health: {
            ...health,
            [id]: {
              missing: normalizeIds(missing),
              failures: normalizeIds(failures),
              checkedAt: now(),
            },
          },
        });
        return OK;
      }),

    "pin/verify": ({ pin }) =>
      change(async (state) => {
        if (state.guest !== null) return GUEST_ON;
        if (state.pin === null) return { ok: false, reason: "no-pin" };
        // Without a PIN to check, checkPin would pass, so insist on one.
        return checkPin(state, typeof pin === "string" ? pin : "");
      }),

    "prefs/set": ({ sites, showIndicator, theme, whatsNew }) =>
      change(async ({ guest, prefs }) => {
        if (guest !== null) return GUEST_ON;
        const changed = { ...prefs.sites };
        if (sites !== undefined) {
          // Anything but an object of site switches throws here or below.
          for (const [site, on] of Object.entries(sites))
            changed[siteOf(site)] = booleanOf(on);
        }
        await writeState({
          prefs: {
            ...prefs,
            sites: changed,
            showIndicator:
              showIndicator === undefined
                ? prefs.showIndicator
                : booleanOf(showIndicator),
            theme: theme === undefined ? prefs.theme : themeOf(theme),
            whatsNew:
              whatsNew === undefined ? prefs.whatsNew : booleanOf(whatsNew),
          },
        });
        return OK;
      }),

    "data/reset": ({ currentPin }) =>
      change(async (state) => {
        if (state.guest !== null) return GUEST_ON;
        const check = await checkPin(state, currentPin);
        if (!check.ok) return check;
        // What Curtain learned about this browser stays: the welcome page
        // isn't shown again, and the toolbar icon keeps its colour.
        const { onboarded, colorScheme } = state.prefs;
        await writeState({
          pin: null,
          lockout: NO_LOCKOUT,
          marks: emptyMarks(),
          prefs: { ...defaultPrefs(), onboarded, colorScheme },
        });
        return OK;
      }),

    "pin/remove": ({ currentPin }) =>
      change(async (state) => {
        if (state.guest !== null) return GUEST_ON;
        const check = await checkPin(state, currentPin);
        if (check.ok) await writeState({ pin: null, lockout: NO_LOCKOUT });
        return check;
      }),
  });

  // The shortcut turns Guest mode on. While it's on, it opens the popup
  // instead, so exiting still asks for the PIN. The first time, the popup
  // explains Guest mode before turning it on.
  const stopCommands = onCommand((name) => {
    if (name !== TOGGLE_COMMAND) return;
    change(async (state) => (state.guest === null ? turnOn(state) : GUEST_ON))
      .then((result) => (result.ok ? undefined : openPopup()))
      .catch(() => {
        // Some browsers can't open the popup; the toolbar button still can.
      });
  });

  return {
    ready,
    stop: () => {
      stopInstalled();
      stopHandling();
      stopCommands();
    },
  };
}
