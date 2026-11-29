import { closeThisTab, commandShortcut, messages, readState } from "@/platform";
import { WELCOME_TEXT, applyTheme, renderWelcome } from "@/ui";

/**
 * The welcome page, bundled with the extension. It opens once after install
 * and again from Welcome tour; nothing in it is fetched.
 */

/** The command a keyboard shortcut will turn Guest mode on with. */
export const TOGGLE_COMMAND = "toggle-guest-mode";

export interface WelcomePageOptions {
  readonly doc?: Document;
  /** Only tests change these. */
  readonly shortcut?: () => Promise<string | null>;
  readonly close?: () => Promise<void>;
}

export async function startWelcome({
  doc = document,
  shortcut = () => commandShortcut(TOGGLE_COMMAND),
  close = closeThisTab,
}: WelcomePageOptions = {}): Promise<void> {
  const [state, keys] = await Promise.all([
    readState(),
    shortcut().catch(() => null),
  ]);
  applyTheme(state.prefs.theme, doc);
  doc.body.replaceChildren(
    renderWelcome({
      text: WELCOME_TEXT,
      pinSet: state.pin !== null,
      shortcut: keys,
      setPin: (pin) => messages.send("pin/set", { pin }),
      done: () => {
        close().catch(() => undefined);
      },
    }),
  );
}
