// @vitest-environment happy-dom
import type { UpdateCheck } from "@/platform";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POPUP_TEXT } from "../strings";
import { renderHome, renderPinScreen, type HomeModel } from "./home";

afterEach(() => {
  document.body.replaceChildren();
});

const allHealthy = { chatgpt: true, claude: true, gemini: true };
const noMarks = { chatgpt: 0, claude: 0, gemini: 0 };
const INFO = {
  version: "1.2.0",
  extensionId: "abc",
  welcomeUrl: "chrome-extension://abc/welcome.html",
};

function render(
  model: HomeModel,
  checkForUpdate: (() => Promise<UpdateCheck>) | null = vi.fn(() =>
    Promise.resolve("no_update" as const),
  ),
) {
  const actions = {
    turnOn: vi.fn(),
    exit: vi.fn(),
    openSettings: vi.fn(),
    openMarked: vi.fn(),
    report: vi.fn(),
    checkForUpdate,
    seenWhatsNew: vi.fn(),
  };
  document.body.append(
    renderHome(model, {
      text: POPUP_TEXT,
      actions,
      ...INFO,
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

/** Clicks a link without following it, so the test stays offline. */
function openLink(link: Element | undefined) {
  link?.addEventListener(
    "click",
    (event) => {
      event.preventDefault();
    },
    { once: true },
  );
  link?.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true }),
  );
}

describe("renderHome", () => {
  describe("on a chat site", () => {
    const model: HomeModel = {
      kind: "off",
      current: { site: "claude", host: "claude.ai" },
      healthy: allHealthy,
      marks: noMarks,
      whatsNew: false,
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

    it("says when the site seems to have changed, with a way to report it", () => {
      const actions = render({
        ...model,
        healthy: { ...allHealthy, claude: false },
      });
      const notice = document.querySelector("[data-notice]");
      expect(notice?.textContent).toContain("Claude changed recently");
      button("Report this")?.click();
      expect(actions.report).toHaveBeenCalledWith("claude");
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

    it("leaves out the update check where the browser can't ask", () => {
      render({ ...model, healthy: { ...allHealthy, claude: false } }, null);
      expect(button("Report this")).toBeDefined();
      expect(button("Check for update")).toBeUndefined();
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
        marks: noMarks,
        whatsNew: false,
      });
      const rows = [...document.querySelectorAll("[data-site-row]")];
      expect(rows.map((row) => row.textContent)).toEqual([
        "ChatGPTWorking",
        "ClaudeWorking",
        "GeminiMay need an update",
      ]);
      expect(rows[2]?.querySelector("[data-warn]")).not.toBeNull();
      expect(rows[0]?.querySelector("[data-warn]")).toBeNull();
      button("Turn on Guest mode")?.click();
      expect(turnOn).toHaveBeenCalledOnce();
    });
  });

  describe("while Guest mode is on", () => {
    it("shows only the status and Exit", () => {
      const { exit } = render({ kind: "on", startedAt: 0, chats: 2 });
      expect(document.querySelector("[data-status]")?.textContent).toBe(
        "Guest mode is onSince 2:14 PM2 chats this session",
      );
      expect([...document.querySelectorAll("button, a")]).toHaveLength(1);
      button("Exit Guest mode")?.click();
      expect(exit).toHaveBeenCalledOnce();
    });

    it("counts one chat, and leaves out none", () => {
      render({ kind: "on", startedAt: 0, chats: 1 });
      expect(text()).toContain("Since 2:14 PM1 chat this session");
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
            ...INFO,
            actions: {
              turnOn: vi.fn(),
              exit: vi.fn(),
              openSettings: vi.fn(),
              openMarked: vi.fn(),
              report: vi.fn(),
              checkForUpdate: vi.fn(),
              seenWhatsNew: vi.fn(),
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

describe("home extras while Guest mode is off", () => {
  const model: HomeModel = {
    kind: "off",
    current: { site: "claude", host: "claude.ai" },
    healthy: allHealthy,
    marks: { chatgpt: 0, claude: 2, gemini: 0 },
    whatsNew: false,
  };

  it("shows how many chats are shown on this site, leading to the list", () => {
    const { openMarked } = render(model);
    const row = button("2 chats on Claude");
    expect(row).toBeDefined();
    row?.click();
    expect(openMarked).toHaveBeenCalledOnce();
    expect(document.querySelector("[role=tooltip]")?.textContent).toBe(
      POPUP_TEXT.shownInGuestTip,
    );
  });

  it("counts one, and none", () => {
    render({ ...model, marks: { ...noMarks, claude: 1 } });
    expect(button("1 chat on Claude")).toBeDefined();
    document.body.replaceChildren();
    render({ ...model, marks: noMarks });
    expect(button("None on Claude")).toBeDefined();
  });

  it("has Settings, the ⋯ menu and a footer", () => {
    const { openSettings } = render(model);
    button("Settings")?.click();
    expect(openSettings).toHaveBeenCalledOnce();
    expect(document.querySelector("[role=menu]")).not.toBeNull();
    expect(
      [...document.querySelectorAll("[role=menuitem]")]
        .find((item) => item.textContent === "Welcome tour")
        ?.getAttribute("href"),
    ).toBe("chrome-extension://abc/welcome.html");
    const links = [...document.querySelectorAll("footer a")].map((a) => [
      a.textContent,
      a.getAttribute("href"),
    ]);
    expect(links).toEqual([
      ["Help", "https://github.com/TFM-HITESH/curtain#readme"],
      ["Rate", "https://chromewebstore.google.com/detail/abc/reviews"],
      [
        "What's new in v1.2.0",
        "https://github.com/TFM-HITESH/curtain/releases",
      ],
    ]);
  });

  it("shows a dot on ⋯ after an update until What's new is opened", () => {
    render(model);
    expect(document.querySelector("[data-news-dot]")).toBeNull();
    document.body.replaceChildren();

    const { seenWhatsNew } = render({ ...model, whatsNew: true });
    expect(document.querySelector("[data-news-dot]")).not.toBeNull();
    openLink(
      [...document.querySelectorAll("[role=menuitem]")].find(
        (item) => item.textContent === "What's new",
      ),
    );
    expect(seenWhatsNew).toHaveBeenCalledOnce();
    openLink(
      [...document.querySelectorAll("footer a")].find((link) =>
        link.textContent.startsWith("What's new"),
      ),
    );
    expect(seenWhatsNew).toHaveBeenCalledTimes(2);
  });

  it("leaves all of that out while Guest mode is on", () => {
    render({ kind: "on", startedAt: 0, chats: 0 });
    expect(button("Settings")).toBeUndefined();
    expect(document.querySelector("[role=menu]")).toBeNull();
    expect(document.querySelector("footer")).toBeNull();
  });
});

describe("renderPinScreen", () => {
  it("wraps the dialog with a way back", () => {
    const onBack = vi.fn();
    const dialog = document.createElement("div");
    document.body.append(
      renderPinScreen("Exit Guest mode", POPUP_TEXT, dialog, onBack),
    );
    expect(document.querySelector("[data-brand]")?.textContent).toBe(
      "Exit Guest mode",
    );
    expect(dialog.isConnected).toBe(true);
    button("Back")?.click();
    expect(onBack).toHaveBeenCalledOnce();
  });
});
