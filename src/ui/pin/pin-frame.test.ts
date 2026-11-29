// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"enableIframePageLoading":true}}
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PIN_FRAME_ATTRIBUTE,
  createPinFrame,
  isPinFrameMessage,
  type PinFrame,
} from "./pin-frame";

let frame: PinFrame | undefined;

afterEach(() => {
  vi.restoreAllMocks();
  frame?.close();
  frame = undefined;
  document.body.replaceChildren();
});

const URL = "about:blank";
const node = () =>
  document.querySelector<HTMLIFrameElement>(`[${PIN_FRAME_ATTRIBUTE}]`);

/** A message as if posted from `source`. */
function post(data: unknown, source: unknown) {
  window.dispatchEvent(
    new MessageEvent("message", { data, source } as MessageEventInit),
  );
}

const close = (done: boolean) => ({ tag: "curtain-pin", kind: "close", done });

describe("isPinFrameMessage", () => {
  it("accepts only close messages", () => {
    expect(isPinFrameMessage(close(true))).toBe(true);
    expect(isPinFrameMessage(close(false))).toBe(true);
    expect(isPinFrameMessage(null)).toBe(false);
    expect(isPinFrameMessage("curtain-pin")).toBe(false);
    expect(isPinFrameMessage({ tag: "other", kind: "close", done: true })).toBe(
      false,
    );
    expect(
      isPinFrameMessage({ tag: "curtain-pin", kind: "open", done: true }),
    ).toBe(false);
    expect(isPinFrameMessage({ tag: "curtain-pin", kind: "close" })).toBe(
      false,
    );
    expect(
      isPinFrameMessage({ tag: "curtain-pin", kind: "close", done: "yes" }),
    ).toBe(false);
  });
});

describe("createPinFrame", () => {
  it("covers the page with a titled frame that sites can't restyle", () => {
    frame = createPinFrame();
    frame.open(URL, { title: "Exit guest mode", scheme: "dark" });
    expect(frame.isOpen).toBe(true);
    expect(node()?.parentElement).toBe(document.documentElement);
    expect(node()?.getAttribute("src")).toBe(URL);
    expect(node()?.title).toBe("Exit guest mode");
    const style = node()?.getAttribute("style") ?? "";
    expect(style).toContain("position:fixed !important");
    expect(style).toContain("z-index:2147483647 !important");
    expect(style).toContain("color-scheme:dark !important");
  });

  it("uses the light scheme for anything but dark", () => {
    frame = createPinFrame();
    frame.open(URL, { title: "x", scheme: "anything" });
    expect(node()?.getAttribute("style")).toContain("color-scheme:light");
  });

  it("opens only one frame at a time", () => {
    frame = createPinFrame();
    frame.open(URL, { title: "x", scheme: "light" });
    frame.open(URL, { title: "y", scheme: "light" });
    expect(document.querySelectorAll(`[${PIN_FRAME_ATTRIBUTE}]`)).toHaveLength(
      1,
    );
    expect(node()?.title).toBe("x");
  });

  it("focuses the frame once it loads", () => {
    frame = createPinFrame();
    frame.open(URL, { title: "x", scheme: "light" });
    const target = node();
    if (!target) throw new Error("No frame");
    const focus = vi.spyOn(target, "focus");
    target.dispatchEvent(new Event("load"));
    expect(focus).toHaveBeenCalled();
  });

  it("closes when the frame says so, and gives focus back", () => {
    const button = document.createElement("button");
    document.body.append(button);
    button.focus();
    const onClose = vi.fn();
    frame = createPinFrame({ onClose });
    frame.open(URL, { title: "x", scheme: "light" });
    const source = node()?.contentWindow;

    post(close(true), source);
    expect(node()).toBeNull();
    expect(frame.isOpen).toBe(false);
    expect(onClose).toHaveBeenCalledWith(true);
    expect(document.activeElement).toBe(button);
  });

  it("ignores messages from anywhere else, or that aren't its own", () => {
    const onClose = vi.fn();
    frame = createPinFrame({ onClose });
    frame.open(URL, { title: "x", scheme: "light" });

    const source = node()?.contentWindow;
    expect(source).toBeTruthy();
    post(close(true), null);
    post(close(true), window);
    post({ tag: "curtain-pin" }, source);
    expect(node()).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("doesn't move focus to an element that's gone", () => {
    const button = document.createElement("button");
    document.body.append(button);
    button.focus();
    frame = createPinFrame();
    frame.open(URL, { title: "x", scheme: "light" });
    button.remove();
    const focus = vi.spyOn(button, "focus");
    frame.close();
    expect(focus).not.toHaveBeenCalled();
    // Closing again does nothing.
    frame.close();
  });

  it("stops listening once closed", () => {
    const onClose = vi.fn();
    frame = createPinFrame({ onClose });
    frame.open(URL, { title: "x", scheme: "light" });
    const source = node()?.contentWindow;
    frame.close();
    post(close(true), source);
    expect(onClose).not.toHaveBeenCalled();
  });
});
