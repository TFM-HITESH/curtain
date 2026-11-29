import { h } from "../dom/h";

/**
 * The host side of the PIN dialog: a frame over the whole page.
 *
 * The frame loads an extension page, so the digits are typed into a document
 * the site's scripts can't read. The frame is transparent; the page inside
 * draws the backdrop and the dialog. It tells us when it's done with a
 * message that carries no data, so a site faking one can only close it.
 */

export const PIN_FRAME_ATTRIBUTE = "data-curtain-pin-frame";
export const PIN_MESSAGE_TAG = "curtain-pin";

export interface PinFrameMessage {
  readonly tag: typeof PIN_MESSAGE_TAG;
  readonly kind: "close";
  readonly done: boolean;
}

export function isPinFrameMessage(data: unknown): data is PinFrameMessage {
  return (
    typeof data === "object" &&
    data !== null &&
    "tag" in data &&
    data.tag === PIN_MESSAGE_TAG &&
    "kind" in data &&
    data.kind === "close" &&
    "done" in data &&
    typeof data.done === "boolean"
  );
}

export interface PinFrameOptions {
  readonly doc?: Document;
  /** Called after the frame closes itself, with whether the PIN was accepted. */
  readonly onClose?: (done: boolean) => void;
}

export interface PinFrame {
  /** Opens the frame at `url`, unless it's already open. */
  open(url: string, options: { title: string; scheme: string }): void;
  close(): void;
  readonly isOpen: boolean;
}

export function createPinFrame({
  doc = document,
  onClose,
}: PinFrameOptions = {}): PinFrame {
  let frame: HTMLIFrameElement | null = null;
  let returnFocus: Element | null = null;
  const view = doc.defaultView;

  function onMessage(event: MessageEvent) {
    const source = frame?.contentWindow;
    if (!source || event.source !== source) return;
    if (!isPinFrameMessage(event.data)) return;
    close();
    onClose?.(event.data.done);
  }

  function close() {
    if (!frame) return;
    view?.removeEventListener("message", onMessage);
    frame.remove();
    frame = null;
    if (returnFocus instanceof HTMLElement && returnFocus.isConnected)
      returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }

  return {
    open(url, { title, scheme }) {
      if (frame) return;
      returnFocus = doc.activeElement;
      // `!important` so the site's own iframe rules can't move or hide it.
      // A matching colour scheme keeps the transparent frame see-through.
      const style = [
        "position:fixed",
        "inset:0",
        "width:100%",
        "height:100%",
        "margin:0",
        "padding:0",
        "border:0",
        "display:block",
        "visibility:visible",
        "opacity:1",
        "background:transparent",
        "z-index:2147483647",
        `color-scheme:${scheme === "dark" ? "dark" : "light"}`,
      ]
        .map((rule) => `${rule} !important`)
        .join(";");
      const node = h("iframe", {
        src: url,
        title,
        style,
        [PIN_FRAME_ATTRIBUTE]: true,
      });
      node.addEventListener("load", () => {
        node.focus();
      });
      view?.addEventListener("message", onMessage);
      doc.documentElement.append(node);
      frame = node;
    },
    close,
    get isOpen() {
      return frame !== null;
    },
  };
}
