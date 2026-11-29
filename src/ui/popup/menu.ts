import { h } from "../dom/h";
import type { PopupText } from "../strings";
import { ICONS, icon } from "./parts";

/**
 * The ⋯ menu in the popup's header: links out to help, the source and the
 * store. It follows the menu button pattern: arrow keys move between items,
 * Escape closes and returns to the button, and a click elsewhere closes it.
 */

export interface MenuLink {
  readonly label: string;
  readonly href: string;
  readonly icon: readonly string[];
  /** Marks links that leave for another site, like the store. */
  readonly external?: boolean;
}

const MENU_ID = "curtain-more-menu";

export function moreMenu(
  text: PopupText,
  groups: readonly (readonly MenuLink[])[],
): HTMLElement {
  const items = groups.map((group) =>
    group.map((link) =>
      h(
        "a",
        {
          role: "menuitem",
          href: link.href,
          target: "_blank",
          rel: "noreferrer",
          tabindex: -1,
          "data-menu-item": true,
          onClick: () => {
            close(false);
          },
        },
        icon(link.icon),
        h("span", null, link.label),
        link.external &&
          h(
            "span",
            { "data-external": true },
            icon(ICONS.external, 14),
            h("span", { "data-visually-hidden": true }, text.opensInNewTab),
          ),
      ),
    ),
  );
  const all = items.flat();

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
    items.map((group, index) => [
      index > 0 && h("div", { role: "separator", "data-separator": true }),
      group,
    ]),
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
  );

  const root = h("div", { "data-more": true }, button, menu);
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
