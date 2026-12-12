// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { POPUP_TEXT } from "../strings";
import { moreMenu } from "./menu";

afterEach(() => {
  document.body.replaceChildren();
});

function render() {
  document.body.append(
    moreMenu(POPUP_TEXT, [
      [
        { label: "One", href: "https://example.com/1", icon: [] },
        { label: "Two", href: "https://example.com/2", icon: [] },
      ],
      [
        {
          label: "Three",
          href: "https://example.com/3",
          icon: [],
          external: true,
        },
      ],
    ]),
  );
  const button = document.querySelector<HTMLButtonElement>("[aria-haspopup]");
  const menu = document.querySelector<HTMLElement>("[role=menu]");
  if (!button || !menu) throw new Error("No menu");
  const items = [
    ...menu.querySelectorAll<HTMLAnchorElement>("[role=menuitem]"),
  ];
  return { button, menu, items };
}

function key(target: Element, name: string) {
  const event = new KeyboardEvent("keydown", {
    key: name,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

describe("moreMenu", () => {
  it("is a closed menu button with links grouped by separators", () => {
    const { button, menu, items } = render();
    expect(button.getAttribute("aria-label")).toBe("More");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe(menu.id);
    expect(menu.hidden).toBe(true);
    expect(menu.querySelectorAll("[role=separator]")).toHaveLength(1);
    expect(items.map((item) => item.textContent)).toEqual([
      "One",
      "Two",
      "Three(opens in a new tab)",
    ]);
    for (const item of items) {
      expect(item.getAttribute("target")).toBe("_blank");
      expect(item.getAttribute("rel")).toBe("noreferrer");
      expect(item.getAttribute("tabindex")).toBe("-1");
    }
  });

  it("opens on click and focuses the first item, and closes on a second click", () => {
    const { button, menu, items } = render();
    button.click();
    expect(menu.hidden).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(items[0]);
    button.click();
    expect(menu.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it("opens from the arrow keys at either end", () => {
    const { button, menu, items } = render();
    expect(key(button, "ArrowUp").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(items[2]);
    key(items[2] as Element, "Escape");
    key(button, "ArrowDown");
    expect(document.activeElement).toBe(items[0]);
    expect(menu.hidden).toBe(false);
    key(button, "Enter");
  });

  it("moves between items with the arrow keys, Home and End, wrapping around", () => {
    const { button, items } = render();
    button.click();
    const [first, second, third] = items;
    if (!first || !second || !third) throw new Error("Missing items");
    key(first, "ArrowDown");
    expect(document.activeElement).toBe(second);
    key(second, "End");
    expect(document.activeElement).toBe(third);
    key(third, "ArrowDown");
    expect(document.activeElement).toBe(first);
    key(first, "ArrowUp");
    expect(document.activeElement).toBe(third);
    key(third, "Home");
    expect(document.activeElement).toBe(first);
    expect(key(first, "a").defaultPrevented).toBe(false);
  });

  it("closes with Escape back to the button, or on Tab", () => {
    const { button, menu, items } = render();
    button.click();
    expect(key(items[0] as Element, "Escape").defaultPrevented).toBe(true);
    expect(menu.hidden).toBe(true);
    expect(document.activeElement).toBe(button);

    button.click();
    key(items[0] as Element, "Tab");
    expect(menu.hidden).toBe(true);
  });

  it("closes when an item is chosen or on a click elsewhere", () => {
    const { button, menu, items } = render();
    button.click();
    items[1]?.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
    expect(menu.hidden).toBe(true);

    button.click();
    items[0]?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(menu.hidden).toBe(false);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(menu.hidden).toBe(true);
  });
});

describe("moreMenu actions", () => {
  it("runs an action item and closes", () => {
    const onSelect = vi.fn();
    document.body.append(
      moreMenu(POPUP_TEXT, [[{ label: "Do it", onSelect, icon: [] }]]),
    );
    const button = document.querySelector<HTMLButtonElement>("[aria-haspopup]");
    button?.click();
    const item = document.querySelector<HTMLButtonElement>("[role=menuitem]");
    expect(item?.tagName).toBe("BUTTON");
    expect(document.activeElement).toBe(item);
    item?.click();
    expect(onSelect).toHaveBeenCalledOnce();
    expect(document.querySelector<HTMLElement>("[role=menu]")?.hidden).toBe(
      true,
    );
  });
});

describe("moreMenu news", () => {
  it("has no dot by default", () => {
    const { button } = render();
    expect(button.querySelector("[data-news-dot]")).toBeNull();
    expect(button.hasAttribute("aria-describedby")).toBe(false);
  });

  it("shows a dot on the button and says why", () => {
    document.body.append(
      moreMenu(
        POPUP_TEXT,
        [[{ label: "One", href: "https://example.com/1", icon: [] }]],
        true,
      ),
    );
    const button = document.querySelector<HTMLButtonElement>("[aria-haspopup]");
    expect(button?.querySelector("[data-news-dot]")).not.toBeNull();
    expect(button?.getAttribute("aria-label")).toBe("More");
    const id = button?.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(id)?.textContent).toBe(POPUP_TEXT.news);
  });

  it("tells a link it was opened", () => {
    const onOpen = vi.fn();
    document.body.append(
      moreMenu(POPUP_TEXT, [
        [{ label: "One", href: "https://example.com/1", icon: [], onOpen }],
      ]),
    );
    const link = document.querySelector("[role=menuitem]");
    // Not followed, so the test stays offline.
    link?.addEventListener("click", (event) => {
      event.preventDefault();
    });
    link?.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
    expect(onOpen).toHaveBeenCalledOnce();
  });
});
