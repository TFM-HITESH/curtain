// @vitest-environment happy-dom
import { defineSite, installConcealer, type Concealer } from "@/engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COVER_TEXT } from "../strings";
import { createCover, type Cover, type CoverOptions } from "./cover";

const spec = { target: "main[data-thread]", newChatHref: "/" };

const site = defineSite({
  id: "chatgpt",
  hosts: ["chatgpt.com"],
  title: "ChatGPT",
  routes: { newChat: /^\/$/, chat: /^\/c\/([^/]+)/ },
  surfaces: [],
  cover: spec,
});

let cover: Cover;
let concealer: Concealer;

function make(options: Partial<CoverOptions> = {}): Cover {
  cover = createCover({
    spec,
    text: COVER_TEXT,
    onNewChat: vi.fn(),
    onExit: vi.fn(),
    ...options,
  });
  return cover;
}

function coverElement(): HTMLElement | null {
  return document.querySelector("[data-curtain-cover]");
}

/** Whether the element is invisible, on its own or through an ancestor. */
function invisible(element: Element): boolean {
  return getComputedStyle(element).visibility === "hidden";
}

function find(selector: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Nothing matches ${selector}`);
  return element;
}

/** Lets the mutation observer react. */
async function mutations() {
  await Promise.resolve();
}

beforeEach(() => {
  document.body.innerHTML = `
    <nav data-sidebar>Sidebar</nav>
    <main data-thread>
      <h1 id="chat-title">Old chat title</h1>
      <div id="message"><p id="text">Old message</p></div>
    </main>
  `;
  concealer = installConcealer(site);
  concealer.setMode("guest");
});

afterEach(() => {
  cover.hide();
  concealer.stop();
  vi.restoreAllMocks();
});

describe("createCover", () => {
  it("covers the chat area when shown", () => {
    make().show();
    const element = coverElement();
    expect(element?.parentElement).toBe(document.querySelector("main"));
    expect(document.documentElement.hasAttribute("data-curtain-past")).toBe(
      true,
    );
    expect(cover.shown).toBe(true);
  });

  it("hides everything under it, and nothing outside the chat area", () => {
    make().show();
    for (const id of ["chat-title", "message", "text"]) {
      expect(invisible(find(`#${id}`))).toBe(true);
    }
    expect(invisible(find("nav"))).toBe(false);
    expect(invisible(find("[data-curtain-cover]"))).toBe(false);
  });

  describe("other parts that name the chat", () => {
    // happy-dom keeps computed styles once read, so each check reads an
    // element for the first time.
    beforeEach(() => {
      concealer.stop();
      document.body.insertAdjacentHTML(
        "afterbegin",
        `<header data-page-header>
          <div id="header-title"><span id="header-text">Old chat title</span></div>
          <button id="share">Share</button>
        </header>`,
      );
      concealer = installConcealer({
        ...site,
        cover: { ...spec, alsoHide: ["[data-page-header] > div:first-child"] },
      });
      concealer.setMode("guest");
    });

    it("are hidden while the chat is covered", () => {
      make().show();
      expect(invisible(find("#header-title"))).toBe(true);
      expect(invisible(find("#header-text"))).toBe(true);
      expect(invisible(find("#share"))).toBe(false);
    });

    it("include a settings panel a guest may not see", () => {
      concealer.stop();
      document.body.insertAdjacentHTML(
        "beforeend",
        `<div data-settings-panel><h1 id="account">Account</h1></div>`,
      );
      concealer = installConcealer({
        ...site,
        routes: {
          ...site.routes,
          settings: {
            pattern: /^\/settings\/([^/]+)/,
            allowed: ["general"],
            fallback: "/settings/general",
            panel: "[data-settings-panel]",
          },
        },
      });
      concealer.setMode("guest");
      make().show();
      expect(invisible(find("#account"))).toBe(true);
    });

    it("show as usual when nothing is covered", () => {
      make();
      expect(invisible(find("#header-title"))).toBe(false);
    });
  });

  it("keeps hidden content hidden even if it asks to be visible", () => {
    find("#text").style.visibility = "visible";
    make().show();
    expect(invisible(find("#text"))).toBe(true);
  });

  it("shows the message, the actions and a lock icon", () => {
    make().show();
    const element = find("[data-curtain-cover]");
    expect(element.getAttribute("role")).toBe("region");
    const heading = element.querySelector("h2");
    expect(heading?.textContent).toBe("This chat is hidden");
    expect(element.getAttribute("aria-labelledby")).toBe(heading?.id);
    expect(element.querySelector("p")?.textContent).toContain("Guest mode");
    expect(element.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    const labels = [...element.querySelectorAll("button")].map(
      (button) => button.textContent,
    );
    expect(labels).toEqual(["New chat", "Exit guest mode"]);
  });

  it("offers Show this chat only while it can be used", () => {
    const onReveal = vi.fn();
    const cover = make({ onReveal });
    cover.show();
    const reveal = () =>
      [
        ...document.querySelectorAll<HTMLButtonElement>(
          "[data-curtain-cover] button",
        ),
      ].at(-1);
    expect(reveal()?.textContent).toBe("Show this chat");
    expect(reveal()?.hidden).toBe(true);

    cover.setRevealable(true);
    expect(reveal()?.hidden).toBe(false);
    reveal()?.click();
    expect(onReveal).toHaveBeenCalledOnce();

    cover.setRevealable(false);
    expect(reveal()?.hidden).toBe(true);

    // The choice holds for the next time the cover is built.
    cover.setRevealable(true);
    cover.hide();
    cover.show();
    expect(reveal()?.hidden).toBe(false);
  });

  it("names a covered page as a page, without Show this chat", () => {
    const cover = make({ onReveal: vi.fn() });
    cover.setRevealable(true);
    cover.show("page");
    const element = find("[data-curtain-cover]");
    expect(element.querySelector("h2")?.textContent).toBe(
      "This page is hidden",
    );
    expect(element.querySelector("p")?.textContent).toBe(COVER_TEXT.pageBody);
    const reveal = [...element.querySelectorAll("button")].at(-1);
    expect(reveal?.textContent).toBe("Show this chat");
    expect(reveal?.hidden).toBe(true);

    // Moving to a chat changes the words in place.
    cover.show("chat");
    expect(element.isConnected).toBe(true);
    expect(element.querySelector("h2")?.textContent).toBe(
      "This chat is hidden",
    );
    expect(reveal?.hidden).toBe(false);
  });

  it("calls the actions when their buttons are pressed", () => {
    const onNewChat = vi.fn();
    const onExit = vi.fn();
    make({ onNewChat, onExit }).show();
    const [newChat, exit] = document.querySelectorAll<HTMLButtonElement>(
      "[data-curtain-cover] button",
    );
    newChat?.click();
    exit?.click();
    expect(onNewChat).toHaveBeenCalledOnce();
    expect(onExit).toHaveBeenCalledOnce();
  });

  it("uses real buttons, so it works from the keyboard", () => {
    make().show();
    for (const button of document.querySelectorAll(
      "[data-curtain-cover] button",
    )) {
      expect(button.getAttribute("type")).toBe("button");
    }
  });

  it("adds its styles once, when it first appears", () => {
    make().show();
    cover.show();
    expect(
      document.querySelectorAll("style[data-curtain-cover-style]"),
    ).toHaveLength(1);
    expect(document.querySelectorAll("[data-curtain-cover]")).toHaveLength(1);
  });

  it("turns off animation for people who prefer reduced motion", () => {
    make().show();
    const css = document.querySelector(
      "style[data-curtain-cover-style]",
    )?.textContent;
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("positions a static chat area and restores it on hide", () => {
    make().show();
    const main = find("main");
    expect(main.style.position).toBe("relative");
    cover.hide();
    expect(main.style.position).toBe("");
  });

  it("leaves an already positioned chat area alone", () => {
    const main = find("main");
    main.style.position = "absolute";
    make().show();
    cover.hide();
    expect(main.style.position).toBe("absolute");
  });

  it("waits for the chat area to appear", async () => {
    document.querySelector("main")?.remove();
    make().show();
    expect(coverElement()).toBeNull();
    expect(
      document.querySelector("style[data-curtain-cover-style]"),
    ).toBeNull();
    document.body.insertAdjacentHTML("beforeend", "<main data-thread></main>");
    await mutations();
    expect(coverElement()?.parentElement).toBe(document.querySelector("main"));
  });

  it("moves to a re-rendered chat area", async () => {
    make().show();
    document
      .querySelector("main")
      ?.replaceWith(
        Object.assign(document.createElement("main"), { id: "fresh" }),
      );
    document.getElementById("fresh")?.setAttribute("data-thread", "");
    await mutations();
    await mutations();
    expect(coverElement()?.parentElement?.id).toBe("fresh");
  });

  it("removes everything when hidden", () => {
    make().show();
    cover.hide();
    expect(coverElement()).toBeNull();
    expect(
      document.querySelector("style[data-curtain-cover-style]"),
    ).toBeNull();
    expect(document.documentElement.hasAttribute("data-curtain-past")).toBe(
      false,
    );
    expect(cover.shown).toBe(false);
    expect(invisible(find("#text"))).toBe(false);
  });
});
