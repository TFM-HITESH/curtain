import {
  TOGGLE_COMMAND,
  closeThisTab,
  commandShortcut,
  messages,
  readState,
} from "@/platform";
import { WELCOME_TEXT, applyTheme, renderWelcome } from "@/ui";

/**
 * The welcome page, bundled with the extension. It opens once after install
 * and again from Tutorial in the popup; nothing in it is fetched.
 */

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
