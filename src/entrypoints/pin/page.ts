import { SITE_IDS, lockoutRemaining, type SiteId } from "@/core";
import { messages, readState, type ActionResult } from "@/platform";
import {
  INTRO_TEXT,
  PIN_MESSAGE_TAG,
  PIN_TEXT,
  applyFrameTheme,
  createIntro,
  createPinDialog,
  h,
  type PinFrameMessage,
} from "@/ui";

/**
 * The PIN page, loaded in a frame over a chat site.
 *
 * Its URL says what it's for: exiting Guest mode, showing one past chat, or
 * explaining Guest mode the first time it's turned on, with the chance to
 * set a PIN. A PIN goes straight from here to the background worker, so the
 * site never sees it. When the dialog closes, the page tells the frame's
 * owner, which removes the frame.
 */

interface OpenChat {
  readonly site: SiteId;
  readonly chatId: string;
}

export type PinPurpose =
  | { readonly kind: "exit" }
  | ({ readonly kind: "reveal" } & OpenChat)
  /** Turning on, with the chat open in the tab, if any, kept in the session. */
  | { readonly kind: "intro"; readonly openChat: OpenChat | null };

function readChat(params: URLSearchParams): OpenChat | null {
  const site = params.get("site");
  const chatId = params.get("chat");
  if (!SITE_IDS.some((id) => id === site) || !chatId) return null;
  return { site: site as SiteId, chatId };
}

/** What the URL asks for, or `null` if it doesn't make sense. */
export function readPurpose(params: URLSearchParams): PinPurpose | null {
  const kind = params.get("purpose");
  if (kind === "exit") return { kind };
  if (kind === "intro") return { kind, openChat: readChat(params) };
  if (kind !== "reveal") return null;
  const chat = readChat(params);
  return chat ? { kind, ...chat } : null;
}

export interface PinPageOptions {
  readonly doc?: Document;
  readonly search?: string;
  /** Tells the frame's owner the dialog closed. */
  readonly post?: (message: PinFrameMessage) => void;
  readonly now?: () => number;
}

export async function startPinPage({
  doc = document,
  search = location.search,
  post = (message) => {
    // The message carries nothing private, and the frame can't know which
    // site embeds it, so any origin may read it.
    window.parent.postMessage(message, "*");
  },
  now = Date.now,
}: PinPageOptions = {}): Promise<void> {
  const params = new URLSearchParams(search);
  applyFrameTheme(params, doc.documentElement);

  const finish = (done: boolean) => {
    post({ tag: PIN_MESSAGE_TAG, kind: "close", done });
  };

  const purpose = readPurpose(params);
  if (!purpose) {
    finish(false);
    return;
  }
  const exit = purpose.kind === "exit";

  if (purpose.kind === "intro") {
    await startIntro(doc, purpose.openChat, finish);
    return;
  }

  let lockedForMs = 0;
  try {
    lockedForMs = lockoutRemaining((await readState()).lockout, now());
  } catch {
    // The worker reports a lockout on the first try anyway.
  }

  const submit = (pin: string): Promise<ActionResult> =>
    exit
      ? messages.send("guest/turn-off", { pin })
      : messages.send("session/reveal", {
          site: purpose.site,
          chatId: purpose.chatId,
          pin,
        });

  const dialog = createPinDialog({
    title: exit ? PIN_TEXT.exitTitle : PIN_TEXT.revealTitle,
    body: exit ? PIN_TEXT.exitBody : PIN_TEXT.revealBody,
    text: PIN_TEXT,
    submit,
    onClose: finish,
    lockedForMs,
    now,
  });

  show(doc, dialog, exit ? PIN_TEXT.exitTitle : PIN_TEXT.revealTitle);
}

/** Puts a dialog over a backdrop that cancels it, and keeps focus in it. */
function show(
  doc: Document,
  dialog: { element: HTMLElement; focus(): void; cancel(): void },
  title: string,
) {
  const backdrop = h(
    "div",
    {
      "data-pin-backdrop": true,
      onClick: (event) => {
        // Only a click on the backdrop itself, not inside the dialog.
        if (event.target === event.currentTarget) dialog.cancel();
      },
    },
    dialog.element,
  );
  doc.title = title;
  doc.body.append(backdrop);
  dialog.focus();
  // The frame's owner focuses the frame once it loads; pass that on.
  doc.defaultView?.addEventListener("focus", () => {
    dialog.focus();
  });
}

/** The first turn-on: what Guest mode does, a PIN offer, and Turn on. */
async function startIntro(
  doc: Document,
  openChat: OpenChat | null,
  finish: (done: boolean) => void,
) {
  let pinSet = false;
  try {
    pinSet = (await readState()).pin !== null;
  } catch {
    // Offering a PIN when one is set only leads to the worker saying so.
  }
  const intro = createIntro({
    text: INTRO_TEXT,
    pinSet,
    setPin: (pin) => messages.send("pin/set", { pin }),
    turnOn: () =>
      messages.send(
        "guest/turn-on",
        openChat ? { openChat, introduced: true } : { introduced: true },
      ),
    onClose: finish,
  });
  show(doc, intro, INTRO_TEXT.title);
}
