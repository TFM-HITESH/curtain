// @vitest-environment happy-dom
import { messages, writeState, type ActionResult } from "@/platform";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { readPurpose, startPinPage } from "./page";

let stopHandling: (() => void) | undefined;

beforeEach(() => {
  fakeBrowser.reset();
});

afterEach(() => {
  stopHandling?.();
  stopHandling = undefined;
  document.body.replaceChildren();
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-theme");
  vi.restoreAllMocks();
});

const params = (values: Record<string, string>) => new URLSearchParams(values);
const heading = () => document.querySelector("[data-pin-title]")?.textContent;

function type(pin: string) {
  for (const char of pin) {
    const input = document.activeElement as HTMLInputElement;
    input.value = char;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("readPurpose", () => {
  it("reads exiting and showing a chat", () => {
    expect(readPurpose(params({ purpose: "exit" }))).toEqual({ kind: "exit" });
    expect(
      readPurpose(params({ purpose: "reveal", site: "claude", chat: "abc" })),
    ).toEqual({ kind: "reveal", site: "claude", chatId: "abc" });
  });

  it("reads the first turn-on, with or without an open chat", () => {
    expect(readPurpose(params({ purpose: "intro" }))).toEqual({
      kind: "intro",
      openChat: null,
    });
    expect(
      readPurpose(params({ purpose: "intro", site: "gemini", chat: "xyz" })),
    ).toEqual({ kind: "intro", openChat: { site: "gemini", chatId: "xyz" } });
  });

  it("refuses anything else", () => {
    expect(readPurpose(params({}))).toBeNull();
    expect(readPurpose(params({ purpose: "other" }))).toBeNull();
    expect(
      readPurpose(params({ purpose: "reveal", site: "example", chat: "abc" })),
    ).toBeNull();
    expect(
      readPurpose(params({ purpose: "reveal", site: "claude" })),
    ).toBeNull();
  });
});

describe("startPinPage", () => {
  it("asks for the PIN to exit and tells the frame's owner when it's done", async () => {
    const turnOff = vi.fn((): ActionResult => ({ ok: true }));
    stopHandling = messages.handle({ "guest/turn-off": turnOff });
    const post = vi.fn();
    await startPinPage({
      search: "?purpose=exit&scheme=dark&bg=rgb(33,%2033,%2033)",
      post,
    });

    expect(heading()).toBe("Exit guest mode");
    expect(document.title).toBe("Exit guest mode");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.style.getPropertyValue("--color-bg")).toBe(
      "rgb(33, 33, 33)",
    );
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Digit 1");

    type("1234");
    await settle();
    expect(turnOff).toHaveBeenCalledWith({ pin: "1234" }, expect.anything());
    expect(post).toHaveBeenCalledWith({
      tag: "curtain-pin",
      kind: "close",
      done: true,
    });
  });

  it("asks for the PIN to show one chat", async () => {
    const reveal = vi.fn((): ActionResult => ({ ok: true }));
    stopHandling = messages.handle({ "session/reveal": reveal });
    const post = vi.fn();
    await startPinPage({
      search: "?purpose=reveal&site=chatgpt&chat=c-1",
      post,
    });
    expect(heading()).toBe("Show this chat");
    type("4321");
    await settle();
    expect(reveal).toHaveBeenCalledWith(
      { site: "chatgpt", chatId: "c-1", pin: "4321" },
      expect.anything(),
    );
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ done: true }));
  });

  it("explains Guest mode and turns it on the first time", async () => {
    const turnOn = vi.fn((): ActionResult => ({ ok: true }));
    stopHandling = messages.handle({ "guest/turn-on": turnOn });
    const post = vi.fn();
    await startPinPage({
      search: "?purpose=intro&site=claude&chat=abc",
      post,
    });

    expect(heading()).toBe("Turn on Guest mode");
    expect(document.title).toBe("Turn on Guest mode");
    expect(document.activeElement?.textContent).toBe("Turn on");
    expect(document.querySelector("[data-intro-pin]")?.textContent).toContain(
      "Set a PIN",
    );

    (document.activeElement as HTMLElement).click();
    await settle();
    expect(turnOn).toHaveBeenCalledWith(
      { openChat: { site: "claude", chatId: "abc" }, introduced: true },
      expect.anything(),
    );
    expect(post).toHaveBeenCalledWith({
      tag: "curtain-pin",
      kind: "close",
      done: true,
    });
  });

  it("doesn't offer a PIN when one is set", async () => {
    await writeState({
      pin: {
        algo: "PBKDF2-SHA256",
        iterations: 1,
        salt: "c2FsdA==",
        hash: "aGFzaA==",
      },
    });
    await startPinPage({ search: "?purpose=intro", post: vi.fn() });
    expect(document.querySelector("[data-intro-pin]")?.textContent).toBe(
      "Your PIN protects exiting.",
    );
  });

  it("closes straight away when the address makes no sense", async () => {
    const post = vi.fn();
    await startPinPage({ search: "", post });
    expect(post).toHaveBeenCalledWith({
      tag: "curtain-pin",
      kind: "close",
      done: false,
    });
    expect(document.querySelector("[data-pin-dialog]")).toBeNull();
  });

  it("shows a lockout that's already running", async () => {
    await writeState({ lockout: { failures: 0, until: 10_000 } });
    await startPinPage({
      search: "?purpose=exit",
      post: vi.fn(),
      now: () => 0,
    });
    expect(heading()).toBe("Too many tries");
  });

  it("still asks if storage can't be read", async () => {
    vi.spyOn(fakeBrowser.storage.local, "get").mockRejectedValue(
      new Error("x"),
    );
    await startPinPage({ search: "?purpose=exit", post: vi.fn() });
    expect(heading()).toBe("Exit guest mode");
  });

  it("cancels on a click on the backdrop, not inside the dialog", async () => {
    const post = vi.fn();
    await startPinPage({ search: "?purpose=exit", post });
    document.querySelector<HTMLElement>("[data-pin-title]")?.click();
    expect(post).not.toHaveBeenCalled();
    document.querySelector<HTMLElement>("[data-pin-backdrop]")?.click();
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ done: false }));
  });

  it("focuses the first box when the frame gets focus", async () => {
    await startPinPage({ search: "?purpose=exit", post: vi.fn() });
    (document.activeElement as HTMLElement).blur();
    window.dispatchEvent(new Event("focus"));
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Digit 1");
  });

  it("posts to the parent window by default", async () => {
    const postMessage = vi.spyOn(window.parent, "postMessage");
    await startPinPage({ search: "" });
    expect(postMessage).toHaveBeenCalledWith(
      { tag: "curtain-pin", kind: "close", done: false },
      "*",
    );
  });
});
