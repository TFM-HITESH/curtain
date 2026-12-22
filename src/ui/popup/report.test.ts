// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { POPUP_TEXT } from "../strings";
import {
  PROBLEMS,
  browserInfo,
  formatDetails,
  renderReport,
  reportIssueUrl,
  type ReportDetails,
} from "./report";

afterEach(() => {
  document.body.replaceChildren();
});

const details: ReportDetails = {
  version: "1.2.0",
  browser: "Chrome 142",
  os: "Windows",
  site: "chatgpt",
  health: {
    missing: ["sidebar", "menu:user"],
    failures: ["render"],
    checkedAt: 5,
  },
  pinSet: true,
  showIndicator: false,
  sitesOff: ["gemini"],
};

describe("formatDetails", () => {
  it("lists versions, the site, the page check and a few settings", () => {
    expect(formatDetails(details)).toBe(
      [
        "Curtain: 1.2.0",
        "Browser: Chrome 142 on Windows",
        "Site: ChatGPT",
        "Page check: missing sidebar, menu:user; stopped render",
        "PIN set: yes",
        "Pill: off",
        "Sites off: Gemini",
      ].join("\n"),
    );
  });

  it("says when the page hasn't been checked, or everything was found", () => {
    const fresh = formatDetails({
      ...details,
      health: { missing: [], failures: [], checkedAt: 0 },
      pinSet: false,
      showIndicator: true,
      sitesOff: [],
    });
    expect(fresh).toContain("Page check: not checked yet");
    expect(fresh).toContain("PIN set: no\nPill: on\nSites off: none");
    expect(
      formatDetails({
        ...details,
        health: { missing: [], failures: [], checkedAt: 1 },
      }),
    ).toContain("Page check: everything found");
    expect(
      formatDetails({
        ...details,
        health: { missing: [], failures: ["title"], checkedAt: 1 },
      }),
    ).toContain("Page check: stopped title");
  });

  it("never carries anything but the listed details", () => {
    // Storage could hold anything; nothing personal may reach a report.
    const leaky = formatDetails({
      ...details,
      health: {
        missing: [
          "https://chatgpt.com/c/6750-secret",
          "My tax return chat",
          "<img src=x>",
          "a".repeat(80),
          ...Array.from({ length: 20 }, (_, i) => `part${String(i)}`),
        ],
        failures: ["render", "title: Doctor visit"],
        checkedAt: 1,
      },
    });
    for (const secret of [
      "https",
      "6750",
      "tax",
      "Doctor",
      "<img",
      "aaaaaaaaaa",
    ])
      expect(leaky).not.toContain(secret);
    // At most 12 names are kept.
    expect(leaky).toContain("part11");
    expect(leaky).not.toContain("part12");

    const lines = leaky.split("\n");
    expect(lines).toHaveLength(7);
    expect(lines[0]).toMatch(/^Curtain: \S+$/);
    expect(lines[1]).toMatch(/^Browser: .+ on .+$/);
    expect(lines[2]).toMatch(/^Site: (ChatGPT|Claude|Gemini)$/);
    expect(lines[3]).toMatch(/^Page check: [\w:.,; -]+$/);
    expect(lines[4]).toMatch(/^PIN set: (yes|no)$/);
    expect(lines[5]).toMatch(/^Pill: (on|off)$/);
    expect(lines[6]).toMatch(/^Sites off: [\w, ]+$/);
  });
});

describe("reportIssueUrl", () => {
  it("fills in only the form's site, problem and details", () => {
    const url = new URL(reportIssueUrl("claude", PROBLEMS[0], "Curtain 1.0.0"));
    expect(url.origin + url.pathname).toBe(
      "https://github.com/TFM-HITESH/curtain/issues/new",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      template: "site-change.yml",
      site: "Claude",
      problem: "Something that should be hidden is showing",
      diagnostics: "Curtain 1.0.0",
    });
  });
});

describe("browserInfo", () => {
  it("reads brand and platform from client hints", () => {
    expect(
      browserInfo({
        userAgent: "",
        userAgentData: {
          brands: [
            { brand: "Not A;Brand", version: "99" },
            { brand: "Chromium", version: "142" },
            { brand: "Google Chrome", version: "142" },
          ],
          platform: "macOS",
        },
      }),
    ).toEqual({ browser: "Chrome 142", os: "macOS" });
    expect(
      browserInfo({
        userAgent: "",
        userAgentData: {
          brands: [
            { brand: "Chromium", version: "142" },
            { brand: "Microsoft Edge", version: "142" },
          ],
          platform: "",
        },
      }),
    ).toEqual({ browser: "Microsoft Edge 142", os: "Unknown OS" });
    expect(
      browserInfo({
        userAgent: "",
        userAgentData: {
          brands: [{ brand: "Other", version: "1" }],
          platform: "Linux",
        },
      }),
    ).toEqual({ browser: "Chromium-based", os: "Linux" });
  });

  it.each([
    [
      "Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/142.0.1 Safari",
      "Chrome 142",
      "Windows",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0; rv:140.0) Gecko Firefox/140.0",
      "Firefox 140",
      "macOS",
    ],
    ["Mozilla/5.0 (X11; CrOS x86_64) Chrome/141.0", "Chrome 141", "ChromeOS"],
    ["Mozilla/5.0 (Linux; Android 15) Chrome/142.0", "Chrome 142", "Android"],
    ["Mozilla/5.0 (X11; Linux x86_64) Chrome/142.0", "Chrome 142", "Linux"],
    ["Something else", "Unknown browser", "Unknown OS"],
  ])("falls back to the user agent: %s", (userAgent, browser, os) => {
    expect(browserInfo({ userAgent })).toEqual({ browser, os });
  });

  it("uses the real navigator by default", () => {
    expect(browserInfo().browser).toBeTruthy();
  });
});

describe("renderReport", () => {
  function render(site: "claude" | null, problem?: (typeof PROBLEMS)[number]) {
    const actions = { back: vi.fn(), copy: vi.fn(() => Promise.resolve()) };
    const build = vi.fn((chosen: ReportDetails["site"]) => ({
      ...details,
      site: chosen,
    }));
    document.body.append(
      renderReport(
        { site, ...(problem ? { problem } : {}), details: build },
        POPUP_TEXT,
        actions,
      ),
    );
    return { actions, build };
  }
  const shared = () => document.querySelector<HTMLElement>("[data-shared]");
  const preview = () => document.querySelector("pre")?.textContent;
  const open = () => document.querySelector("a[data-primary]");
  const radio = (label: string) =>
    [...document.querySelectorAll("label")]
      .find((node) => node.textContent === label)
      ?.querySelector("input");

  it("shows what will be shared once the problem and site are chosen", () => {
    render(null);
    expect(shared()?.hidden).toBe(true);
    expect(open()?.hasAttribute("href")).toBe(false);

    radio(PROBLEMS[2])?.dispatchEvent(new Event("change"));
    expect(shared()?.hidden).toBe(true);
    radio("Gemini")?.dispatchEvent(new Event("change"));
    expect(shared()?.hidden).toBe(false);
    expect(preview()).toContain("Site: Gemini");
    const href = new URL(open()?.getAttribute("href") ?? "");
    expect(href.searchParams.get("problem")).toBe(PROBLEMS[2]);
    expect(href.searchParams.get("diagnostics")).toBe(preview());
    expect(open()?.getAttribute("target")).toBe("_blank");
  });

  it("starts with the site and problem it's given", () => {
    render("claude", PROBLEMS[1]);
    expect(radio("Claude")?.checked).toBe(true);
    expect(radio(PROBLEMS[1])?.checked).toBe(true);
    expect(shared()?.hidden).toBe(false);
  });

  it("copies exactly what's shown", async () => {
    const { actions } = render("claude", PROBLEMS[3]);
    const copy = [...document.querySelectorAll("button")].find(
      (node) => node.textContent === "Copy details",
    );
    copy?.click();
    expect(actions.copy).toHaveBeenCalledWith(preview());
    await vi.waitFor(() => {
      expect(document.querySelector("[role=status]")?.textContent).toBe(
        "Copied.",
      );
    });

    actions.copy.mockRejectedValueOnce(new Error("denied"));
    copy?.click();
    await vi.waitFor(() => {
      expect(document.querySelector("[role=status]")?.textContent).toBe(
        POPUP_TEXT.copyFailed,
      );
    });
  });

  it("copies nothing before a site is chosen, and goes back", () => {
    const { actions } = render(null);
    [...document.querySelectorAll("button")]
      .find((node) => node.textContent === "Copy details")
      ?.click();
    expect(actions.copy).not.toHaveBeenCalled();
    document.querySelector<HTMLButtonElement>("[aria-label=Back]")?.click();
    expect(actions.back).toHaveBeenCalledOnce();
  });
});
