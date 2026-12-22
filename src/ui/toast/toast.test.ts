// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TOAST_TEXT } from "../strings";
import { TOAST_DURATION_MS, createToast, type Toast } from "./toast";

let toast: Toast;
let onExit: ReturnType<typeof vi.fn<() => void>>;

const root = () => document.querySelector<HTMLElement>("[data-curtain-toast]");
const style = () =>
  document.querySelector("[data-curtain-toast-style]")?.textContent ?? "";

beforeEach(() => {
  vi.useFakeTimers();
  onExit = vi.fn<() => void>();
  document.documentElement.style.setProperty("--surface", "#fff");
  toast = createToast({
    theme: { surface: "--surface" },
    text: TOAST_TEXT,
    onExit,
  });
});

afterEach(() => {
  toast.hide();
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("createToast", () => {
  it("says Guest mode is on, with a way out", () => {
    toast.show();
    expect(toast.shown).toBe(true);
    expect(root()?.textContent).toBe(
      "Guest mode is on. Past chats are hidden.Exit",
    );
    expect(root()?.querySelector("button")?.type).toBe("button");
  });

  it("isn't announced, since the pill already is", () => {
    toast.show();
    expect(root()?.closest("[role=status], [aria-live]")).toBeNull();
    expect(root()?.querySelector("[role=status], [aria-live]")).toBeNull();
  });

  it("takes the site's colours, and keeps still with reduced motion", () => {
    toast.show();
    expect(style()).toContain("--curtain-surface: var(--surface");
    expect(style()).toMatch(
      /prefers-reduced-motion: reduce\)\s*\{\s*\[data-curtain-toast\] \{ animation: none; \}/,
    );
  });

  it("goes away by itself", () => {
    toast.show();
    vi.advanceTimersByTime(TOAST_DURATION_MS - 1);
    expect(toast.shown).toBe(true);
    vi.advanceTimersByTime(1);
    expect(toast.shown).toBe(false);
    expect(style()).toBe("");
  });

  it("waits while the pointer or focus is on it", () => {
    toast.show();
    const element = root();
    element?.dispatchEvent(new Event("pointerenter"));
    vi.advanceTimersByTime(TOAST_DURATION_MS * 2);
    expect(toast.shown).toBe(true);

    element?.querySelector("button")?.focus();
    element?.dispatchEvent(new Event("pointerleave"));
    vi.advanceTimersByTime(TOAST_DURATION_MS * 2);
    expect(toast.shown).toBe(true);

    element?.querySelector("button")?.blur();
    vi.advanceTimersByTime(TOAST_DURATION_MS);
    expect(toast.shown).toBe(false);
  });

  it("exits Guest mode from its button, and goes away", () => {
    toast.show();
    root()?.querySelector("button")?.click();
    expect(onExit).toHaveBeenCalledOnce();
    expect(toast.shown).toBe(false);
  });

  it("shows one at a time, starting the wait again", () => {
    toast.show();
    vi.advanceTimersByTime(TOAST_DURATION_MS - 1);
    toast.show();
    expect(document.querySelectorAll("[data-curtain-toast]")).toHaveLength(1);
    expect(
      document.querySelectorAll("[data-curtain-toast-style]"),
    ).toHaveLength(1);
    vi.advanceTimersByTime(TOAST_DURATION_MS - 1);
    expect(toast.shown).toBe(true);
  });

  it("goes in the page before <body> exists", () => {
    document.body.remove();
    toast.show();
    expect(root()?.parentElement).toBe(document.documentElement);
    document.documentElement.append(document.createElement("body"));
  });
});
