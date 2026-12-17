import { svgImageUrl } from "../mimic/svg-url";
import { readId } from "../observer/read-id";
import { createGuard, type Guard } from "../safety/guard";
import type { MenuSpec, SiteDefinition } from "../site/definition";

/**
 * Adding our item to a site's own menus.
 *
 * When a menu opens, one of its native items is copied, given our label and
 * icon, and placed after the item the site definition names. The copy keeps
 * the site's markup and attributes, so it inherits the site's styles in light
 * and dark mode. Menus are often rendered fresh each time they open, so the
 * item is put back whenever it goes missing.
 *
 * A menu that belongs to one chat, like a sidebar row's "…" menu or the
 * header menu of the chat open in the tab, gets an item about that chat. If
 * the chat can't be told, the menu gets no item.
 */

/** The attribute that marks our item, holding the menu's ID. */
export const MENU_ITEM_ATTRIBUTE = "data-curtain-menu-item";

export interface MenuItem {
  readonly label: string;
  /** Builds the icon, which replaces the copied item's own. */
  readonly icon?: (doc: Document) => SVGSVGElement;
  readonly onSelect: () => void;
}

/** What an open menu is about. */
export interface MenuContext {
  /** The chat a chat's menu belongs to, or `null` for other menus. */
  readonly chatId: string | null;
}

export interface MenuInjectorOptions {
  readonly doc?: Document;
  readonly guard?: Guard;
  /** Called when an open menu doesn't have the item we copy, so the site may have changed. */
  readonly onMissing?: (menuId: string) => void;
  /** The chat open in the tab, for menus about it. */
  readonly openChat?: () => string | null;
}

export interface MenuInjector {
  start(): void;
  /** Updates open menus, for example after Guest mode changes. */
  refresh(): void;
  /** Stops watching and removes our items. */
  stop(): void;
}

/** Attributes that belong to the original item and would confuse the site. */
const COPIED_ATTRIBUTES_TO_DROP = [
  "id",
  "href",
  "aria-controls",
  "aria-expanded",
  "aria-haspopup",
  "data-state",
  "data-highlighted",
  "data-disabled",
  "aria-disabled",
  "aria-keyshortcuts",
];

const SVG_ATTRIBUTES_TO_KEEP = ["class", "width", "height", "aria-hidden"];

export function createMenuInjector(
  site: SiteDefinition,
  itemFor: (menuId: string, context: MenuContext) => MenuItem | null,
  {
    doc = document,
    guard = createGuard(),
    onMissing = () => undefined,
    openChat = () => null,
  }: MenuInjectorOptions = {},
): MenuInjector {
  const specs = site.menus ?? [];
  let observer: MutationObserver | null = null;
  /** The label each placed item was built with, to know when to rebuild. */
  const labels = new WeakMap<Element, string>();
  const icons = new Map<MenuItem["icon"], string>();

  function firstNative(menu: Element, selector: string): Element | null {
    for (const element of menu.querySelectorAll(selector)) {
      if (!element.closest(`[${MENU_ITEM_ATTRIBUTE}]`)) return element;
    }
    return null;
  }

  function controlledBy(menu: Element, spec: MenuSpec): boolean {
    if (spec.trigger === undefined) return true;
    if (!menu.id) return false;
    return [...doc.querySelectorAll(spec.trigger)].some(
      (trigger) => trigger.getAttribute("aria-controls") === menu.id,
    );
  }

  /** The elements that open a menu, by the ways pages link the two. */
  function triggersOf(menu: Element): Element[] {
    const ids = [menu.id, menu.closest("[popover]")?.id].filter(
      (id): id is string => Boolean(id),
    );
    return [
      ...doc.querySelectorAll("[aria-controls], [commandfor], [popovertarget]"),
    ].filter((element) =>
      ["aria-controls", "commandfor", "popovertarget"].some((name) => {
        const value = element.getAttribute(name);
        return value !== null && ids.includes(value);
      }),
    );
  }

  /**
   * The chat a chat's menu belongs to: the one open in the tab, or the one
   * found around the menu or its button.
   */
  function chatOf(menu: Element, spec: MenuSpec): string | null {
    const { chat } = spec;
    if (!chat) return null;
    if (chat === "open") return openChat();
    const row =
      menu.closest(chat.item) ??
      triggersOf(menu)
        .map((trigger) => trigger.closest(chat.item))
        .find((found) => found !== null);
    return row ? readId(row, chat.idFrom) : null;
  }

  function setLabel(root: Element, label: string) {
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const inIcon = node.parentElement?.closest("svg") != null;
      if (!inIcon && node.nodeValue?.trim()) texts.push(node as Text);
    }
    const [first, ...rest] = texts;
    if (!first) {
      root.append(label);
      return;
    }
    first.nodeValue = label;
    for (const text of rest) text.nodeValue = "";
  }

  /** The icon as an image URL, for items that draw icons as masks. */
  function maskUrl(build: NonNullable<MenuItem["icon"]>): string {
    let url = icons.get(build);
    if (url === undefined) {
      url = svgImageUrl(build(doc));
      icons.set(build, url);
    }
    return url;
  }

  function setIcon(
    root: Element,
    build: NonNullable<MenuItem["icon"]>,
    spec: MenuSpec,
  ) {
    // An item may hold the same icon at several sizes and show one by
    // layout, so every one of them is replaced.
    const originals = [...root.querySelectorAll("svg")];
    if (originals.length === 0) {
      const mask =
        spec.iconMask === undefined
          ? null
          : root.querySelector<HTMLElement>(spec.iconMask);
      if (!mask) return;
      const url = maskUrl(build);
      mask.style.setProperty("mask-image", url);
      mask.style.setProperty("-webkit-mask-image", url);
      return;
    }
    for (const original of originals) {
      const icon = build(doc);
      for (const name of SVG_ATTRIBUTES_TO_KEEP) {
        const value = original.getAttribute(name);
        if (value !== null) icon.setAttribute(name, value);
      }
      original.replaceWith(icon);
    }
  }

  function highlight(element: Element, on: boolean) {
    if (on) element.setAttribute("data-highlighted", "");
    else element.removeAttribute("data-highlighted");
  }

  function build(
    template: Element,
    spec: MenuSpec,
    item: MenuItem,
    menu: Element,
  ) {
    const copy = template.cloneNode(true) as HTMLElement;
    for (const element of [copy, ...copy.querySelectorAll("*")]) {
      for (const name of COPIED_ATTRIBUTES_TO_DROP)
        element.removeAttribute(name);
    }
    copy.setAttribute(MENU_ITEM_ATTRIBUTE, spec.id);
    setLabel(copy, item.label);
    if (item.icon) setIcon(copy, item.icon, spec);

    const select = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      guard.run(FEATURE, item.onSelect);
      // Close the menu the way a keyboard user would.
      menu.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
      // A menu in a native popover closes with the popover.
      const popover = menu.closest<HTMLElement>("[popover]");
      if (popover?.isConnected && "hidePopover" in popover)
        popover.hidePopover();
    };
    copy.addEventListener("click", select);
    copy.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") select(event);
    });
    // The site's own items highlight and take focus under the pointer, which
    // is also what closes a sibling's open submenu. Do the same.
    copy.addEventListener("pointermove", () => {
      highlight(copy, true);
      if (copy.ownerDocument.activeElement !== copy)
        copy.focus({ preventScroll: true });
    });
    copy.addEventListener("pointerleave", () => {
      highlight(copy, false);
      // Focus goes back to the menu, as it does after the site's own items.
      if (
        copy.ownerDocument.activeElement === copy &&
        menu instanceof HTMLElement
      )
        menu.focus({ preventScroll: true });
    });
    copy.addEventListener("focus", () => {
      highlight(copy, true);
    });
    copy.addEventListener("blur", () => {
      highlight(copy, false);
    });
    labels.set(copy, item.label);
    return copy;
  }

  function decorate(menu: Element, spec: MenuSpec) {
    const existing = menu.querySelector(
      `[${MENU_ITEM_ATTRIBUTE}="${spec.id}"]`,
    );
    const chatId = chatOf(menu, spec);
    const item =
      spec.chat && chatId === null ? null : itemFor(spec.id, { chatId });
    if (!item) {
      existing?.remove();
      return;
    }
    const template = firstNative(menu, spec.template);
    if (!template) {
      existing?.remove();
      onMissing(spec.id);
      return;
    }
    const anchor =
      spec.after === undefined ? template : firstNative(menu, spec.after);
    if (!anchor) {
      existing?.remove();
      onMissing(spec.id);
      return;
    }
    const inPlace =
      existing?.previousElementSibling === anchor &&
      labels.get(existing) === item.label;
    if (inPlace) return;
    existing?.remove();
    anchor.after(build(template, spec, item, menu));
  }

  function process() {
    for (const spec of specs) {
      for (const menu of doc.querySelectorAll(spec.menu)) {
        if (controlledBy(menu, spec)) decorate(menu, spec);
      }
    }
  }

  const run = () => {
    guard.run(FEATURE, process);
  };

  return {
    start() {
      if (specs.length === 0 || observer) return;
      run();
      observer = new MutationObserver(run);
      // Menus are usually portalled to the end of <body> when they open.
      observer.observe(doc.documentElement, { childList: true, subtree: true });
    },
    refresh: run,
    stop() {
      observer?.disconnect();
      observer = null;
      for (const element of doc.querySelectorAll(`[${MENU_ITEM_ATTRIBUTE}]`)) {
        element.remove();
      }
    },
  };
}

/** The name errors in menus are reported under. */
const FEATURE = "menu";
