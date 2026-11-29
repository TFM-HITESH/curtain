import { SITE_IDS, lockoutRemaining, type SiteId } from "@/core";
import { messages, readState, type ActionResult } from "@/platform";
import {
  PIN_MESSAGE_TAG,
  PIN_TEXT,
  applyFrameTheme,
  createPinDialog,
  h,
  type PinFrameMessage,
} from "@/ui";

/**
 * The PIN page, loaded in a frame over a chat site.
 *
 * Its URL says what the PIN is for: exiting Guest mode, or showing one past
 * chat. The PIN goes straight from here to the background worker, so the
 * site never sees it. When the dialog closes, the page tells the frame's
 * owner, which removes the frame.
 */

export type PinPurpose =
  | { readonly kind: "exit" }
  | { readonly kind: "reveal"; readonly site: SiteId; readonly chatId: string };

/** What the URL asks for, or `null` if it doesn't make sense. */
export function readPurpose(params: URLSearchParams): PinPurpose | null {
  const kind = params.get("purpose");
  if (kind === "exit") return { kind };
  if (kind !== "reveal") return null;
  const site = params.get("site");
  const chatId = params.get("chat");
  if (!SITE_IDS.some((id) => id === site) || !chatId) return null;
  return { kind, site: site as SiteId, chatId };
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

  let lockedForMs = 0;
  try {
    lockedForMs = lockoutRemaining((await readState()).lockout, now());
  } catch {
    // The worker reports a lockout on the first try anyway.
  }

  const submit = (pin: string): Promise<ActionResult> =>
    purpose.kind === "exit"
      ? messages.send("guest/turn-off", { pin })
      : messages.send("session/reveal", {
          site: purpose.site,
          chatId: purpose.chatId,
          pin,
        });

  const exit = purpose.kind === "exit";
  const dialog = createPinDialog({
    title: exit ? PIN_TEXT.exitTitle : PIN_TEXT.revealTitle,
    body: exit ? PIN_TEXT.exitBody : PIN_TEXT.revealBody,
    text: PIN_TEXT,
    submit,
    onClose: finish,
    lockedForMs,
    now,
  });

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
  doc.title = exit ? PIN_TEXT.exitTitle : PIN_TEXT.revealTitle;
  doc.body.append(backdrop);
  dialog.focus();
  // The frame's owner focuses the frame once it loads; pass that on.
  doc.defaultView?.addEventListener("focus", () => {
    dialog.focus();
  });
}
