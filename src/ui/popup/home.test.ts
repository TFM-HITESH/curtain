// @vitest-environment happy-dom
import type { UpdateCheck } from "@/platform";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POPUP_TEXT } from "../strings";
import { renderHome, renderPinScreen, reportUrl, type HomeModel } from "./home";

afterEach(() => {
  document.body.replaceChildren();
});

const allHealthy = { chatgpt: true, claude: true, gemini: true };

function render(
  model: HomeModel,
  checkForUpdate: () => Promise<UpdateCheck> = vi.fn(() =>
    Promise.resolve("no_update" as const),
  ),
) {
  const actions = {
    turnOn: vi.fn(),
    exit: vi.fn(),
    openSettings: vi.fn(),
    checkForUpdate,
  };
  document.body.append(
    renderHome(model, {
      text: POPUP_TEXT,
      actions,
      formatTime: () => "2:14 PM",
    }),
  );
  return actions;
}

const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (node) =>
      node.textContent === name || node.getAttribute("aria-label") === name,
  );
const text = () => document.body.textContent;

describe("renderHome", () => {
  describe("on a chat site", () => {
    const model: HomeModel = {
      kind: "off",
      current: { site: "claude", host: "claude.ai" },
      healthy: allHealthy,
    };

    it("names the site and offers the switch", () => {
      const { turnOn } = render(model);
      expect(document.querySelector("[data-site]")?.textContent).toBe(
        "claude.ai",
      );
      expect(document.querySelector("[data-site] img")).not.toBeNull();
      const toggle = document.querySelector<HTMLButtonElement>("[role=switch]");
      expect(toggle?.getAttribute("aria-checked")).toBe("false");
      expect(toggle?.getAttribute("aria-labelledby")).toBe(
        "curtain-guest-title",
      );
      toggle?.click();
      expect(turnOn).toHaveBeenCalledOnce();
      expect(document.querySelector("[data-notice]")).toBeNull();
    });

    it("shows ChatGPT's logo in both colours, for the stylesheet to pick", () => {
      render({ ...model, current: { site: "chatgpt", host: "chatgpt.com" } });
      const logos = [...document.querySelectorAll("[data-site] img")];
      expect(logos.map((img) => img.getAttribute("data-logo"))).toEqual([
        "light",
        "dark",
      ]);
    });

    it("says when the site seems to have changed, with a report link", () => {
      render({ ...model, healthy: { ...allHealthy, claude: false } });
      const notice = document.querySelector("[data-notice]");
      expect(notice?.textContent).toContain("Claude changed recently");
      const link = notice?.querySelector("a");
      expect(link?.textContent).toBe("Report this");
      expect(link?.getAttribute("href")).toBe(reportUrl("claude"));
      expect(link?.getAttribute("target")).toBe("_blank");
      expect(link?.getAttribute("rel")).toBe("noreferrer");
    });

    it.each([
      ["update_available", POPUP_TEXT.updateAvailable],
      ["no_update", POPUP_TEXT.noUpdate],
      ["throttled", POPUP_TEXT.updateThrottled],
    ] as const)("checks for an update: %s", async (status, message) => {
      const check = vi.fn(() => Promise.resolve(status));
      render({ ...model, healthy: { ...allHealthy, claude: false } }, check);
      const checkButton = button("Check for update");
      checkButton?.click();
      expect(checkButton?.disabled).toBe(true);
      await vi.waitFor(() => {
        expect(
          document.querySelector("[data-notice] [role=status]")?.textContent,
        ).toBe(message);
      });
    });

    it("lets the update check be tried again if it fails", async () => {
      const check = vi.fn(() => Promise.reject(new Error("offline")));
      render({ ...model, healthy: { ...allHealthy, claude: false } }, check);
      button("Check for update")?.click();
      await vi.waitFor(() => {
        expect(text()).toContain(POPUP_TEXT.updateFailed);
      });
      expect(button("Check for update")?.disabled).toBe(false);
    });
  });

  describe("away from the chat sites", () => {
    it("lists the sites with how they're doing and turns on", () => {
      const { turnOn } = render({
        kind: "off",
        current: null,
        healthy: { ...allHealthy, gemini: false },
      });
      const rows = [...document.querySelectorAll("[data-site-row]")];
      expect(rows.map((row) => row.textContent)).toEqual([
        "ChatGPTWorking",
        "ClaudeWorking",
        "GeminiMay need an update",
      ]);
      expect(rows[2]?.querySelector("[data-warn]")).not.toBeNull();
      expect(rows[0]?.querySelector("[data-warn]")).toBeNull();
      button("Turn on guest mode")?.click();
      expect(turnOn).toHaveBeenCalledOnce();
    });
  });

  describe("while Guest mode is on", () => {
    it("shows only the status and Exit", () => {
      const { exit } = render({ kind: "on", startedAt: 0, chats: 2 });
      expect(document.querySelector("[data-status]")?.textContent).toBe(
        "Guest mode is onSince 2:14 PM · 2 chats this session",
      );
      expect([...document.querySelectorAll("button, a")]).toHaveLength(1);
      button("Exit guest mode")?.click();
      expect(exit).toHaveBeenCalledOnce();
    });

    it("counts one chat, and leaves out none", () => {
      render({ kind: "on", startedAt: 0, chats: 1 });
      expect(text()).toContain("Since 2:14 PM · 1 chat this session");
      document.body.replaceChildren();
      render({ kind: "on", startedAt: 0, chats: 0 });
      expect(document.querySelector("[data-status-detail]")?.textContent).toBe(
        "Since 2:14 PM",
      );
    });

    it("formats the start time for the browser's language by default", () => {
      document.body.append(
        renderHome(
          { kind: "on", startedAt: Date.UTC(2026, 0, 1, 14, 5), chats: 0 },
          {
            text: POPUP_TEXT,
            actions: {
              turnOn: vi.fn(),
              exit: vi.fn(),
              openSettings: vi.fn(),
              checkForUpdate: vi.fn(),
            },
          },
        ),
      );
      expect(
        document.querySelector("[data-status-detail]")?.textContent,
      ).toMatch(/^Since \d{1,2}:05/);
    });
  });
});

describe("reportUrl", () => {
  it("opens a site-change report with only the site filled in", () => {
    const url = new URL(reportUrl("gemini"));
    expect(url.origin + url.pathname).toBe(
      "https://github.com/TFM-HITESH/curtain/issues/new",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      template: "site-change.yml",
      site: "Gemini",
    });
  });
});

describe("renderPinScreen", () => {
  it("wraps the dialog with a way back", () => {
    const onBack = vi.fn();
    const dialog = document.createElement("div");
    document.body.append(
      renderPinScreen("Exit guest mode", POPUP_TEXT, dialog, onBack),
    );
    expect(document.querySelector("[data-brand]")?.textContent).toBe(
      "Exit guest mode",
    );
    expect(dialog.isConnected).toBe(true);
    button("Back")?.click();
    expect(onBack).toHaveBeenCalledOnce();
  });
});
