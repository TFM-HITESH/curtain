import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import messages from "../../public/_locales/en/messages.json";
import { t } from "./i18n";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("t", () => {
  it("returns the translated message", () => {
    vi.spyOn(fakeBrowser.i18n, "getMessage").mockReturnValue("ltr");
    expect(t("@@bidi_dir")).toBe("ltr");
  });

  it("passes substitutions through", () => {
    const getMessage = vi
      .spyOn(fakeBrowser.i18n, "getMessage")
      .mockReturnValue("x");
    t("@@ui_locale", ["a", "b"]);
    expect(getMessage).toHaveBeenCalledWith("@@ui_locale", ["a", "b"]);
  });

  it("falls back to the key when a message is missing", () => {
    vi.spyOn(fakeBrowser.i18n, "getMessage").mockReturnValue("");
    expect(t("@@ui_locale")).toBe("@@ui_locale");
  });

  it("fills in placeholders", () => {
    expect(t("popup_marksOnSiteMany", ["3", "Claude"])).toBe(
      "3 chats on Claude",
    );
  });
});

describe("messages.json", () => {
  const root = process.cwd();
  const code = [
    readFileSync(join(root, "wxt.config.ts"), "utf8"),
    ...readdirSync(join(root, "src"), { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
      .map((file) => readFileSync(join(root, "src", file), "utf8")),
  ].join("\n");
  const used = new Set(
    [...code.matchAll(/\bt\(\s*"(\w+)"|__MSG_(\w+)__/g)].map(
      (match) => match[1] ?? match[2] ?? "",
    ),
  );
  const defined = Object.keys(messages);

  it("has every message the code uses", () => {
    expect([...used].filter((key) => !defined.includes(key))).toEqual([]);
  });

  it("has no messages the code doesn't use", () => {
    expect(defined.filter((key) => !used.has(key))).toEqual([]);
  });

  it("uses only valid message names", () => {
    expect(defined.filter((key) => !/^\w+$/.test(key))).toEqual([]);
  });
});
