// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import {
  applyFrameTheme,
  frameTheme,
  themeParams,
  type FrameTheme,
} from "./frame-theme";

afterEach(() => {
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-theme");
});

const resolved = (dialog: string) => ({
  surface: "rgb(1, 2, 3)",
  raised: "rgb(4, 5, 6)",
  dialog,
  text: "rgb(13, 13, 13)",
  muted: "rgb(107, 107, 107)",
  border: "rgb(229, 229, 229)",
  font: "Inter, sans-serif",
  headingFont: "Inter, sans-serif",
});

describe("frameTheme", () => {
  it("reads plain colours and the scheme from the page", () => {
    const theme = frameTheme(document, resolved("rgb(255, 255, 255)"));
    expect(theme).toEqual({
      bg: "rgb(255, 255, 255)",
      text: "rgb(13, 13, 13)",
      muted: "rgb(107, 107, 107)",
      line: "rgb(229, 229, 229)",
      font: "Inter, sans-serif",
      scheme: "light",
    });
    expect(document.documentElement.querySelector("span")).toBeNull();
  });

  it("calls a dark surface dark", () => {
    expect(frameTheme(document, resolved("rgb(33, 33, 33)")).scheme).toBe(
      "dark",
    );
    expect(frameTheme(document, resolved("rgba(10, 10, 10, 1)")).scheme).toBe(
      "dark",
    );
  });

  it("calls a surface it can't read light", () => {
    expect(frameTheme(document, resolved("nonsense")).scheme).toBe("light");
  });
});

describe("themeParams", () => {
  it("adds every value that's known", () => {
    const params = new URLSearchParams({ purpose: "exit" });
    const theme: FrameTheme = {
      bg: "rgb(1, 2, 3)",
      text: "",
      muted: "#777",
      line: "rgb(4, 5, 6)",
      font: "Inter",
      scheme: "dark",
    };
    themeParams(theme, params);
    expect(Object.fromEntries(params)).toEqual({
      purpose: "exit",
      bg: "rgb(1, 2, 3)",
      muted: "#777",
      line: "rgb(4, 5, 6)",
      font: "Inter",
      scheme: "dark",
    });
  });
});

describe("applyFrameTheme", () => {
  const root = document.documentElement;
  const prop = (name: string) => root.style.getPropertyValue(name);

  it("sets the scheme and the site's colours and font", () => {
    applyFrameTheme(
      new URLSearchParams({
        scheme: "dark",
        bg: "rgb(33, 33, 33)",
        text: "#ececec",
        muted: "oklch(0.7 0 0)",
        line: "rgba(255, 255, 255, 0.1)",
        font: '"Söhne", ui-sans-serif, system-ui',
      }),
      root,
    );
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(prop("--color-bg")).toBe("rgb(33, 33, 33)");
    expect(prop("--color-text")).toBe("#ececec");
    expect(prop("--color-text-muted")).toBe("oklch(0.7 0 0)");
    expect(prop("--color-line")).toBe("rgba(255, 255, 255, 0.1)");
    expect(prop("--font-ui")).toContain("system-ui");
  });

  it("defaults to light and leaves Curtain's own colours", () => {
    applyFrameTheme(new URLSearchParams(), root);
    expect(root.getAttribute("data-theme")).toBe("light");
    expect(prop("--color-bg")).toBe("");
  });

  it("skips anything that could load or inject", () => {
    applyFrameTheme(
      new URLSearchParams({
        bg: "url(https://example.com/x.png)",
        text: "rgb(0 0 0); background: red",
        muted: "rgb(0 0 0) url(x)",
        line: "var(--x)",
        font: "x; background: url(https://example.com)",
      }),
      root,
    );
    for (const name of [
      "--color-bg",
      "--color-text",
      "--color-text-muted",
      "--color-line",
      "--font-ui",
    ])
      expect(prop(name)).toBe("");
  });
});
