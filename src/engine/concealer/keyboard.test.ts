// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGuard } from "../safety/guard";
import { defineSite } from "../site/definition";
import { MODE_ATTRIBUTE, OK_ATTRIBUTE } from "./guard-css";
import { guardKeyboard } from "./keyboard";

const site = defineSite({
  id: "chatgpt",
  hosts: ["chatgpt.com"],
  title: "ChatGPT",
  routes: { newChat: /^\/$/, chat: /^\/c\/([^/]+)/ },
  surfaces: [
    { kind: "remove", id: "apps", match: "[data-app]" },
    {
      kind: "filter",
      id: "chats",
      item: "[data-chat]",
      itemKind: "chat",
      idFrom: { attribute: "data-chat" },
    },
  ],
});

let stop: () => void = () => undefined;

afterEach(() => {
  stop();
  vi.useRealTimers();
  document.body.replaceChildren();
  document.documentElement.removeAttribute(MODE_ATTRIBUTE);
});

/**
 * A list that, like a mention list, keeps its highlight in script and moves
 * it over every item, shown or not. It answers Enter by choosing.
 */
function list(html: string) {
  document.body.innerHTML = `<div contenteditable="true"></div><div id="list">${html}</div>`;
  const input = document.querySelector<HTMLElement>("[contenteditable]");
  if (!input) throw new Error("No input");
  const items = () => [...document.querySelectorAll("#list button")];
  const chosen: string[] = [];
  let index = 0;
  const show = () => {
    items().forEach((item, i) => {
      item.setAttribute("aria-current", String(i === index));
    });
  };
  show();
  input.addEventListener("keydown", (event) => {
    const count = items().length;
    if (event.key === "ArrowDown") index = (index + 1) % count;
    if (event.key === "ArrowUp") index = (index - 1 + count) % count;
    if (event.key === "Enter") chosen.push(items()[index]?.id ?? "");
    show();
  });
  const press = (key: string) => {
    const event = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(event);
    return event;
  };
  const current = () =>
    document.querySelector('#list [aria-current="true"]')?.id;
  return { press, current, chosen, input };
}

function start(mode = "guest") {
  document.documentElement.setAttribute(MODE_ATTRIBUTE, mode);
  vi.useFakeTimers();
  stop = guardKeyboard(site);
}

const items = `
  <button id="files"></button>
  <button id="sketch"></button>
  <button id="app-1" data-app></button>
  <button id="app-2" data-app></button>
  <button id="new" data-chat="b" ${OK_ATTRIBUTE}></button>
  <button id="old" data-chat="a"></button>`;

describe("guardKeyboard", () => {
  it("moves past hidden items in either direction", () => {
    const { press, current } = list(items);
    start();
    press("ArrowDown");
    press("ArrowDown");
    vi.runAllTimers();
    expect(current()).toBe("new");
    press("ArrowDown");
    vi.runAllTimers();
    expect(current()).toBe("files");
    press("ArrowUp");
    vi.runAllTimers();
    expect(current()).toBe("new");
    press("ArrowUp");
    vi.runAllTimers();
    expect(current()).toBe("sketch");
  });

  it("comes before a site that handles keys first and stops them", () => {
    const { press, chosen } = list(`<button id="app" data-app></button>`);
    start();
    const site = (event: Event) => {
      event.stopPropagation();
      if ((event as KeyboardEvent).key === "Enter") chosen.push("site");
    };
    window.addEventListener("keydown", site, true);
    press("Enter");
    window.removeEventListener("keydown", site, true);
    expect(chosen).toEqual([]);
  });

  it("chooses nothing while a hidden item is highlighted", () => {
    const { press, chosen } = list(`<button id="app" data-app></button>`);
    start();
    const enter = press("Enter");
    expect(enter.defaultPrevented).toBe(true);
    expect(press("Tab").defaultPrevented).toBe(true);
    expect(chosen).toEqual([]);
  });

  it("stops when every item is hidden", () => {
    const { press, current } = list(
      `<button id="app-1" data-app></button><button id="app-2" data-app></button>`,
    );
    start();
    press("ArrowDown");
    vi.runAllTimers();
    expect(current()).toMatch(/^app-/);
  });

  it("doesn't press or click a hidden item that has focus", () => {
    document.body.innerHTML = `<button data-app>App</button>`;
    const app = document.querySelector("button");
    start();
    app?.focus();
    const keydown = (key: string) => {
      const event = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
      });
      app?.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(keydown("Enter")).toBe(true);
    expect(keydown(" ")).toBe(true);
    // Tab still moves focus away.
    expect(keydown("Tab")).toBe(false);
  });

  it("leaves the site's keys alone on shown items", () => {
    const { press, chosen } = list(items);
    start();
    expect(press("Enter").defaultPrevented).toBe(false);
    expect(chosen).toEqual(["files"]);
  });

  it("leaves everything alone while Guest mode is off, or once stopped", () => {
    const { press, current, chosen } = list(
      `<button id="app" data-app></button>`,
    );
    start("off");
    press("Enter");
    expect(chosen).toEqual(["app"]);

    document.documentElement.setAttribute(MODE_ATTRIBUTE, "guest");
    stop();
    press("Enter");
    expect(chosen).toEqual(["app", "app"]);
    expect(current()).toBe("app");
  });

  it("ignores keys with modifiers", () => {
    const { input, chosen } = list(`<button id="app" data-app></button>`);
    start();
    input.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        ctrlKey: true,
        bubbles: true,
      }),
    );
    expect(chosen).toEqual(["app"]);
  });

  it("leaves out selectors the browser can't read", () => {
    const { press, chosen } = list(`<button id="app" data-app></button>`);
    document.documentElement.setAttribute(MODE_ATTRIBUTE, "guest");
    stop = guardKeyboard({
      ...site,
      surfaces: [
        { kind: "remove", id: "bad", match: "[data-app" },
        { kind: "remove", id: "apps", match: "[data-app]" },
      ],
    });
    press("Enter");
    expect(chosen).toEqual([]);
  });

  it("does nothing on a site that hides nothing", () => {
    const { press, chosen } = list(`<button id="app" data-app></button>`);
    start();
    stop();
    stop = guardKeyboard({ ...site, surfaces: [] });
    press("Enter");
    expect(chosen).toEqual(["app"]);
  });

  it("contains errors", () => {
    const { press } = list(items);
    document.documentElement.setAttribute(MODE_ATTRIBUTE, "guest");
    const guard = createGuard();
    stop = guardKeyboard(site, { guard });
    // Our handler runs first, capturing.
    vi.spyOn(document, "querySelectorAll").mockImplementationOnce(() => {
      throw new Error("boom");
    });
    expect(() => press("Enter")).not.toThrow();
    expect(guard.failed("keyboard")).toBe(true);
  });
});
