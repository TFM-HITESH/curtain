// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { createGuard } from "../safety/guard";
import { defineSite, type SiteDefinition } from "../site/definition";
import {
  MARKED_ATTRIBUTE,
  createMarkedChats,
  type MarkedChats,
} from "./marked-chats";

const plain = defineSite({
  id: "chatgpt",
  hosts: ["chatgpt.com"],
  title: "ChatGPT",
  routes: { newChat: /^\/$/, chat: /^\/c\/([^/]+)/ },
  surfaces: [
    {
      kind: "filter",
      id: "chats",
      item: "[data-chat-row]",
      itemKind: "chat",
      idFrom: { attribute: "data-chat-id" },
    },
    {
      kind: "filter",
      id: "projects",
      item: "[data-project]",
      itemKind: "project",
      idFrom: { attribute: "data-project" },
      chats: { item: "[data-project-chat]", idFrom: { href: /\/c\/([^/]+)/ } },
    },
    {
      kind: "filter",
      id: "library",
      item: "[data-file]",
      itemKind: "item",
      idFrom: { attribute: "data-file" },
    },
  ],
});

const site = defineSite({
  ...plain,
  theme: { muted: "--text-muted" },
  marker: { target: "a[data-row-link]" },
});

const row = (id: string) =>
  `<div data-chat-row data-chat-id="${id}"><a data-row-link href="/c/${id}">Chat</a></div>`;

let marked: MarkedChats;

function start(html: string, definition: SiteDefinition = site): MarkedChats {
  document.body.innerHTML = html;
  marked = createMarkedChats(definition, {
    icon: (doc) => doc.createElementNS("http://www.w3.org/2000/svg", "svg"),
  });
  return marked;
}

function markedIds(): string[] {
  return [...document.querySelectorAll(`[${MARKED_ATTRIBUTE}]`)].map(
    (element) =>
      element.getAttribute("data-chat-id") ??
      element.querySelector("a")?.getAttribute("href") ??
      "",
  );
}

function style(): string | undefined {
  return document.querySelector("style[data-curtain-marked-style]")
    ?.textContent;
}

/** Lets the mutation observer react. */
async function mutations() {
  await Promise.resolve();
}

afterEach(() => {
  marked.stop();
});

describe("createMarkedChats", () => {
  it("marks the rows of marked chats, in lists and in projects", () => {
    start(`
      ${row("a")}${row("b")}
      <div data-project="p1"><div data-project-chat><a href="/c/c">Chat</a></div></div>
      <div data-file="a"></div>`).show(new Set(["a", "c"]));
    expect(markedIds()).toEqual(["a", "/c/c"]);
  });

  it("draws the marker after the site's target in its muted colour", () => {
    start(row("a")).show(new Set(["a"]));
    const css = style();
    expect(css).toContain(`[${MARKED_ATTRIBUTE}] :is(a[data-row-link])::after`);
    expect(css).toContain("var(--text-muted, currentColor)");
    expect(css).toMatch(/mask:url\("data:image\/svg\+xml,/);
  });

  it("uses a dot without an icon, and the text colour without a theme", () => {
    document.body.innerHTML = row("a");
    marked = createMarkedChats({ ...site, theme: {} });
    marked.show(new Set(["a"]));
    expect(style()).toContain("background:currentColor");
    expect(style()).toContain("border-radius:50%");
  });

  it("draws nothing on a site without a marker, but still marks rows", () => {
    start(row("a"), plain).show(new Set(["a"]));
    expect(style()).toBeUndefined();
    expect(markedIds()).toEqual(["a"]);
  });

  it("marks rows added later", async () => {
    start("<nav></nav>").show(new Set(["a"]));
    document.querySelector("nav")?.insertAdjacentHTML("beforeend", row("a"));
    await mutations();
    expect(markedIds()).toEqual(["a"]);
  });

  it("follows a row reused for another chat", async () => {
    start(row("a")).show(new Set(["a"]));
    document
      .querySelector("[data-chat-row]")
      ?.setAttribute("data-chat-id", "b");
    await mutations();
    expect(markedIds()).toEqual([]);
  });

  it("updates when the marks change, and unmarks rows that leave the list", () => {
    start(row("a") + row("b")).show(new Set(["a"]));
    marked.show(new Set(["b"]));
    expect(markedIds()).toEqual(["b"]);
    const element = document.querySelector('[data-chat-id="b"]');
    element?.removeAttribute("data-chat-row");
    marked.show(new Set(["b"]));
    expect(element?.hasAttribute(MARKED_ATTRIBUTE)).toBe(false);
  });

  it("removes everything when there's nothing to mark or when stopped", async () => {
    start(row("a")).show(new Set(["a"]));
    marked.show(new Set());
    expect(markedIds()).toEqual([]);
    expect(style()).toBeUndefined();

    marked.show(new Set(["a"]));
    marked.stop();
    expect(markedIds()).toEqual([]);
    expect(style()).toBeUndefined();
    document.body.insertAdjacentHTML("beforeend", row("a"));
    await mutations();
    expect(markedIds()).toEqual([]);
  });

  it("does nothing on a site without chat lists", () => {
    start(row("a"), { ...site, surfaces: [] }).show(new Set(["a"]));
    expect(markedIds()).toEqual([]);
    expect(style()).toBeUndefined();
  });

  it("ignores changes that add no chat rows", async () => {
    start(row("a")).show(new Set(["a"]));
    document
      .querySelector("[data-chat-row]")
      ?.removeAttribute(MARKED_ATTRIBUTE);
    document.body.insertAdjacentHTML("beforeend", "<p>Unrelated</p>");
    document.body.append("text");
    await mutations();
    expect(markedIds()).toEqual([]);
  });

  it("contains errors", () => {
    const guard = createGuard();
    document.body.innerHTML = row("a");
    marked = createMarkedChats(
      { ...site, marker: { target: "a[data-row-link]" } },
      {
        guard,
        icon: () => {
          throw new Error("boom");
        },
      },
    );
    expect(() => {
      marked.show(new Set(["a"]));
    }).not.toThrow();
    expect(guard.failed("marked-chats")).toBe(true);
  });
});
