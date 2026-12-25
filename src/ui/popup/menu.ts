import { h } from "../dom/h";
import type { PopupText } from "../strings";
import { ICONS, icon } from "./parts";

/**
 * The ⋯ menu in the popup's header: links out to help, the source and the
 * store. It follows the menu button pattern: arrow keys move between items,
 * Escape closes and returns to the button, and a click elsewhere closes it.
 */

/** A link out, opened in a new tab. */
export interface MenuItem {
  readonly label: string;
  readonly icon: readonly string[];
  readonly href: string;
  /** Something here is new: a dot marks it, as on the ⋯ button. */
  readonly news?: boolean;
  /** Called as the link opens, besides opening it. */
  readonly onOpen?: () => void;
}

const MENU_ID = "curtain-more-menu";
const NEWS_ID = "curtain-more-news";

/** With `news`, a dot on the button says something new is in the menu. */
export function moreMenu(
  text: PopupText,
  items: readonly MenuItem[],
  news = false,
): HTMLElement {
  const all = items.map((item) =>
    h(
      "a",
      {
        role: "menuitem",
        href: item.href,
        target: "_blank",
        rel: "noreferrer",
        tabindex: -1,
        "data-menu-item": true,
        onClick: () => {
          close(false);
          item.onOpen?.();
        },
      },
      icon(item.icon),
      h("span", null, item.label),
      h("span", { "data-visually-hidden": true }, text.opensInNewTab),
      item.news && h("span", { "data-news-dot": true }),
    ),
  );

  const menu = h(
    "div",
    {
      id: MENU_ID,
      role: "menu",
      "aria-label": text.more,
      hidden: true,
      "data-menu": true,
      onKeydown: (event) => {
        onKey(event);
      },
    },
    all,
  );

  const button = h(
    "button",
    {
      type: "button",
      "data-icon-button": true,
      "aria-label": text.more,
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      "aria-controls": MENU_ID,
      // The dot can't be seen by screen readers, so it's said in words.
      "aria-describedby": news ? NEWS_ID : false,
      onClick: () => {
        if (menu.hidden) open();
        else close(true);
      },
      onKeydown: (event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          open(event.key === "ArrowUp" ? all.length - 1 : 0);
        }
      },
    },
    icon(ICONS.more, 18),
    news && h("span", { "data-news-dot": true }),
  );

  const root = h(
    "div",
    { "data-more": true },
    button,
    news && h("span", { id: NEWS_ID, "data-visually-hidden": true }, text.news),
    menu,
  );
  const doc = root.ownerDocument;

  function onPointerDown(event: Event) {
    if (!root.contains(event.target as Node | null)) close(false);
  }

  function open(index = 0) {
    menu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    all[index]?.focus();
    doc.addEventListener("pointerdown", onPointerDown, true);
  }

  function close(refocus: boolean) {
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    doc.removeEventListener("pointerdown", onPointerDown, true);
    if (refocus) button.focus();
  }

  function onKey(event: KeyboardEvent) {
    const index = all.indexOf(event.target as HTMLAnchorElement);
    const move = (to: number) => {
      event.preventDefault();
      all[(to + all.length) % all.length]?.focus();
    };
    switch (event.key) {
      case "ArrowDown":
        move(index + 1);
        break;
      case "ArrowUp":
        move(index - 1);
        break;
      case "Home":
        move(0);
        break;
      case "End":
        move(all.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
    }
  }

  return root;
}
