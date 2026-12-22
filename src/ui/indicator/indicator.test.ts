// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INDICATOR_TEXT } from "../strings";
import {
  FALLBACK_DELAY_MS,
  createIndicator,
  type Indicator,
  type IndicatorOptions,
} from "./indicator";

const spec = { anchor: "header [data-testid=temp-chat]" };

let indicator: Indicator;
let onExit: ReturnType<typeof vi.fn<() => void>>;

function make(options: Partial<IndicatorOptions> = {}): Indicator {
  indicator = createIndicator({
    spec,
    text: INDICATOR_TEXT,
    onExit,
    ...options,
  });
  return indicator;
}

function find(selector: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Nothing matches ${selector}`);
  return element;
}

const root = () => document.querySelector("[data-curtain-indicator]");
const pill = () => find("[data-curtain-indicator-pill]");
const details = () =>
  document.querySelector<HTMLElement>("[data-curtain-indicator-details]");
const style = () => find("[data-curtain-indicator-style]").textContent;

/** Lets the mutation observer react. */
async function mutations() {
  await Promise.resolve();
}

const HEADER = `
  <header>
    <span data-title>ChatGPT</span>
    <button data-testid="temp-chat">Temporary</button>
    <button data-testid="share">Share</button>
  </header>`;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = HEADER;
  onExit = vi.fn<() => void>();
});

afterEach(() => {
  indicator.hide();
  vi.useRealTimers();
});

describe("createIndicator", () => {
  it("eases in when Guest mode turns on, but not on a page loaded in it", () => {
    make().show({ easeIn: true });
    expect(root()?.hasAttribute("data-curtain-indicator-enter")).toBe(true);
    // Only for readers who don't mind motion.
    expect(style()).toMatch(
      /prefers-reduced-motion: no-preference\)\s*\{\s*\[data-curtain-indicator\]\[data-curtain-indicator-enter\]/,
    );
    // Once, even though the pill moves when the header redraws.
    root()?.dispatchEvent(new Event("animationend"));
    expect(root()?.hasAttribute("data-curtain-indicator-enter")).toBe(false);
    indicator.hide();
    make().show();
    expect(root()?.hasAttribute("data-curtain-indicator-enter")).toBe(false);
  });

  it("eases out when Guest mode ends, and can come straight back", () => {
    make().show();
    indicator.hide({ easeOut: true });
    expect((root() as HTMLElement | null)?.inert).toBe(true);
    indicator.show();
    expect(document.querySelectorAll("[data-curtain-indicator]")).toHaveLength(
      1,
    );
    expect((root() as HTMLElement | null)?.inert).toBe(false);
    indicator.hide({ easeOut: true });
    vi.advanceTimersByTime(300);
    expect(root()).toBeNull();
    expect(document.querySelector("[data-curtain-indicator-style]")).toBeNull();
  });

  it("reads the site's look again once the page has loaded", () => {
    const state = vi
      .spyOn(document, "readyState", "get")
      .mockReturnValue("loading");
    make().show();
    document.body.style.fontFamily = "Late Font";
    expect(style()).not.toContain("Late Font");
    window.dispatchEvent(new Event("load"));
    expect(style()).toContain("Late Font");
    document.body.removeAttribute("style");
    state.mockRestore();
  });

  it("sits right before its anchor", () => {
    make().show();
    expect(root()?.nextElementSibling).toBe(find("[data-testid=temp-chat]"));
    expect(indicator.placement).toBe("anchored");
    expect(pill().textContent).toBe("Guest mode");
  });

  it("shows that it's on and that it opens the way out", () => {
    make().show();
    expect(pill().querySelector("[data-curtain-indicator-dot]")).not.toBeNull();
    expect(pill().querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    expect(pill().title).toBe("Guest mode is on. Click to exit.");
    expect(pill().getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("can sit after its anchor", () => {
    make({ spec: { ...spec, position: "after" } }).show();
    expect(root()?.previousElementSibling).toBe(
      find("[data-testid=temp-chat]"),
    );
  });

  it("follows the anchor when the site re-renders its header", async () => {
    make().show();
    document.body.innerHTML = HEADER;
    await mutations();
    expect(root()?.nextElementSibling).toBe(find("[data-testid=temp-chat]"));
    expect(document.querySelectorAll("[data-curtain-indicator]")).toHaveLength(
      1,
    );
  });

  it("waits for a header that renders later", async () => {
    document.body.innerHTML = "";
    make().show();
    expect(indicator.placement).toBeNull();
    document.body.innerHTML = HEADER;
    await mutations();
    expect(indicator.placement).toBe("anchored");
    vi.advanceTimersByTime(FALLBACK_DELAY_MS);
    expect(indicator.placement).toBe("anchored");
  });

  it("falls back to a corner chip when the anchor never shows", () => {
    document.body.innerHTML = "<main></main>";
    make().show();
    vi.advanceTimersByTime(FALLBACK_DELAY_MS - 1);
    expect(indicator.placement).toBeNull();
    vi.advanceTimersByTime(1);
    expect(indicator.placement).toBe("fallback");
    expect(root()?.parentElement).toBe(document.body);
    expect(root()?.hasAttribute("data-curtain-indicator-fallback")).toBe(true);
  });

  it("uses the chip straight away on a site without an anchor", () => {
    make({ spec: undefined }).show();
    expect(indicator.placement).toBe("fallback");
  });

  it("moves to the corner when the header goes, and back when it returns", async () => {
    make().show();
    find("header").remove();
    await mutations();
    vi.advanceTimersByTime(FALLBACK_DELAY_MS);
    expect(indicator.placement).toBe("fallback");

    document.body.insertAdjacentHTML("afterbegin", HEADER);
    await mutations();
    expect(indicator.placement).toBe("anchored");
    expect(root()?.hasAttribute("data-curtain-indicator-fallback")).toBe(false);
  });

  it("stays put if only the anchor goes", async () => {
    make().show();
    find("[data-testid=temp-chat]").remove();
    await mutations();
    vi.advanceTimersByTime(FALLBACK_DELAY_MS);
    expect(root()?.parentElement).toBe(find("header"));
  });

  it("announces Guest mode once to screen readers", () => {
    make().show();
    const status = find("[data-curtain-indicator-status]");
    expect(status.getAttribute("role")).toBe("status");
    expect(status.textContent).toBe("");
    vi.advanceTimersByTime(200);
    expect(status.textContent).toBe("Guest mode is on");
    // Pinned, so it never makes the page taller and adds scrollbars.
    expect(status.style.position).toBe("fixed");
  });

  describe("details", () => {
    it("open from the pill with a way out", () => {
      make().show();
      expect(pill().getAttribute("aria-expanded")).toBe("false");
      pill().click();
      expect(pill().getAttribute("aria-expanded")).toBe("true");
      expect(details()?.getAttribute("role")).toBe("dialog");
      expect(details()?.textContent).toContain(INDICATOR_TEXT.details);
      expect(document.activeElement?.textContent).toBe("Exit Guest mode");

      find("[data-curtain-indicator-details] button").click();
      expect(onExit).toHaveBeenCalledOnce();
      expect(details()).toBeNull();
      // So the PIN dialog can give focus back to the pill.
      expect(document.activeElement).toBe(pill());
    });

    it("close from the pill, Escape, a click elsewhere or scrolling", () => {
      make().show();
      pill().click();
      pill().click();
      expect(details()).toBeNull();

      pill().click();
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
      expect(details()).toBeNull();
      expect(document.activeElement).toBe(pill());

      pill().click();
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
      );
      find("[data-curtain-indicator-details] p").dispatchEvent(
        new Event("pointerdown", { bubbles: true }),
      );
      expect(details()).not.toBeNull();
      find("[data-testid=share]").dispatchEvent(
        new Event("pointerdown", { bubbles: true }),
      );
      expect(details()).toBeNull();

      pill().click();
      window.dispatchEvent(new Event("resize"));
      expect(details()).toBeNull();
    });

    it("stay inside the viewport", () => {
      make().show();
      vi.spyOn(pill(), "getBoundingClientRect").mockReturnValue(
        new DOMRect(window.innerWidth - 40, 10, 100, 32),
      );
      pill().click();
      expect(details()?.style.top).toBe("50px");
      expect(details()?.style.right).toBe("8px");
    });
  });

  describe("look", () => {
    it("uses the site's tokens, so it follows light and dark", () => {
      make({
        theme: { surface: "--main-surface", text: "--text-primary" },
      }).show();
      expect(style()).toMatch(/--curtain-surface: var\(--main-surface, /);
      expect(style()).toMatch(/--curtain-text: var\(--text-primary, /);
    });

    it("reads a light page's colours when there are no tokens", () => {
      document.body.style.background = "rgb(255, 255, 255)";
      document.body.style.color = "rgb(13, 13, 13)";
      make().show();
      expect(style()).toContain("--curtain-surface: rgb(255, 255, 255)");
      expect(style()).toContain("--curtain-text: rgb(13, 13, 13)");
    });

    it("reads a dark page's colours when there are no tokens", () => {
      document.body.style.background = "rgb(33, 33, 33)";
      document.body.style.color = "rgb(236, 236, 236)";
      make({ spec: undefined }).show();
      expect(style()).toContain("--curtain-surface: rgb(33, 33, 33)");
      expect(style()).toContain("--curtain-text: rgb(236, 236, 236)");
    });
  });

  it("removes everything when hidden", () => {
    make().show();
    pill().click();
    indicator.hide();
    expect(root()).toBeNull();
    expect(details()).toBeNull();
    expect(
      document.querySelector("[data-curtain-indicator-status]"),
    ).toBeNull();
    expect(document.querySelector("[data-curtain-indicator-style]")).toBeNull();
    expect(indicator.placement).toBeNull();
  });

  it("can be shown again after hiding, and showing twice is harmless", () => {
    make().show();
    indicator.show();
    indicator.hide();
    indicator.show();
    expect(document.querySelectorAll("[data-curtain-indicator]")).toHaveLength(
      1,
    );
  });

  it("doesn't fall back after it's hidden", () => {
    document.body.innerHTML = "";
    make().show();
    indicator.hide();
    vi.advanceTimersByTime(FALLBACK_DELAY_MS);
    expect(root()).toBeNull();
  });
});
