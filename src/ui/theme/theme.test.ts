// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyTheme } from "./theme";

// Tests run from the repository root.
const css = readFileSync(join(process.cwd(), "src/ui/theme/theme.css"), "utf8");

/** The custom properties declared in the block that follows `selector`. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`No block for ${selector}`);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(
      ([, name = "", value = ""]) => [name, value.replace(/\s+/g, " ").trim()],
    ),
  );
}

const light = tokens(':root[data-theme="light"]');
const darkBySystem = tokens(':root:not([data-theme="light"])');
const dark = tokens(':root[data-theme="dark"]');

/** WCAG relative luminance of a `#rrggbb` colour. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const value = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
}

function color(theme: Record<string, string>, name: string): string {
  const value = theme[`--color-${name}`];
  if (!value || !/^#[0-9a-f]{6}$/.test(value)) {
    throw new Error(`--color-${name} isn't a #rrggbb colour: ${String(value)}`);
  }
  return value;
}

/** Text colours and the backgrounds each one appears on. */
const TEXT_PAIRS = [
  ["text", "bg"],
  ["text", "raised"],
  ["text", "hover"],
  ["text-muted", "bg"],
  ["text-muted", "raised"],
  ["text-muted", "hover"],
  ["on-solid", "solid"],
] as const;

/** Colours that outline controls, like a switch that's off or the focus ring. */
const CONTROL_PAIRS = [
  ["text-muted", "bg"],
  ["text-muted", "raised"],
  ["text", "bg"],
  ["solid", "bg"],
] as const;

describe("theme tokens", () => {
  it("define the same tokens in light and dark", () => {
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
  });

  it("use the same dark colours whether chosen or from the system", () => {
    expect(darkBySystem).toEqual(dark);
  });

  for (const [name, theme] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    describe(`in ${name} mode`, () => {
      it.each(TEXT_PAIRS)("%s on %s passes WCAG AA for text", (fg, bg) => {
        expect(
          contrast(color(theme, fg), color(theme, bg)),
        ).toBeGreaterThanOrEqual(4.5);
      });

      it.each(CONTROL_PAIRS)(
        "%s on %s passes WCAG AA for controls",
        (fg, bg) => {
          expect(
            contrast(color(theme, fg), color(theme, bg)),
          ).toBeGreaterThanOrEqual(3);
        },
      );

      it("is greyscale only", () => {
        for (const [token, value] of Object.entries(theme)) {
          if (!token.startsWith("--color-")) continue;
          const [r, g, b] = [1, 3, 5].map((i) => value.slice(i, i + 2));
          expect([token, g, b]).toEqual([token, r, r]);
        }
      });
    });
  }

  it("work out contrast like WCAG does", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
});

describe("applyTheme", () => {
  it("overrides the browser's choice, or goes back to it", () => {
    const root = document.documentElement;
    applyTheme("dark");
    expect(root.getAttribute("data-theme")).toBe("dark");
    applyTheme("light");
    expect(root.getAttribute("data-theme")).toBe("light");
    applyTheme("system");
    expect(root.hasAttribute("data-theme")).toBe(false);
  });
});
