import { createGuard, type Guard } from "../safety/guard";
import type { SiteDefinition } from "../site/definition";
import {
  MODE_ATTRIBUTE,
  OK_ATTRIBUTE,
  alwaysHidden,
  hiddenUntilAllowed,
  splitSelectorList,
} from "./guard-css";

/**
 * Keeping hidden items out of reach of the keyboard.
 *
 * A list that tracks its highlighted item in script, like a mention list,
 * still moves onto an item the guard stylesheet hides, and Enter would then
 * choose something the guest can't see. While hiding applies, an arrow key
 * that lands on a hidden item is pressed again until it reaches one that
 * shows, and keys that choose do nothing while a hidden item is current.
 *
 * Only items Curtain itself hides count, so the site's own keys are never
 * touched otherwise.
 */

/** How lists mark the item the keyboard is on. */
const CURRENT =
  '[aria-current="true"], [role=option][aria-selected="true"], [data-highlighted]';

/** Keys that move through a list, and the key that keeps going the same way. */
const MOVES: Readonly<Record<string, string>> = {
  ArrowDown: "ArrowDown",
  ArrowUp: "ArrowUp",
  Home: "ArrowDown",
  End: "ArrowUp",
};

/** A list with only hidden items would otherwise be pressed forever. */
const MAX_SKIPS = 50;

/** The name errors here are reported under. */
const FEATURE = "keyboard";

export interface KeyboardGuardOptions {
  readonly doc?: Document;
  readonly guard?: Guard;
}

/** Starts guarding the keyboard; returns a function that stops it. */
export function guardKeyboard(
  site: SiteDefinition,
  { doc = document, guard = createGuard() }: KeyboardGuardOptions = {},
): () => void {
  const hidden = [
    ...alwaysHidden(site).flatMap(splitSelectorList),
    ...hiddenUntilAllowed(site)
      .flatMap(splitSelectorList)
      .map((selector) => `${selector}:not([${OK_ATTRIBUTE}])`),
  ]
    // A selector this browser can't read hides nothing, so it's left out.
    .filter((selector) => {
      try {
        doc.documentElement.matches(selector);
        return true;
      } catch {
        return false;
      }
    })
    .join(", ");
  if (hidden === "") return () => undefined;

  const skipsLeft = new WeakMap<Event, number>();

  function hiding(): boolean {
    const mode = doc.documentElement.getAttribute(MODE_ATTRIBUTE);
    return mode === "guest" || mode === "pending";
  }

  function isHidden(element: Element | null): boolean {
    return element?.closest(hidden) != null;
  }

  /** Whether the item a list has highlighted is one Curtain hides. */
  function highlightedHidden(): boolean {
    return [...doc.querySelectorAll(CURRENT)].some(isHidden);
  }

  function block(event: Event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function skip(event: KeyboardEvent, key: string) {
    const left = skipsLeft.get(event) ?? MAX_SKIPS;
    const { target } = event;
    // After the site has moved its highlight.
    setTimeout(
      guard.wrap(FEATURE, () => {
        if (left === 0 || !hiding() || !highlightedHidden()) return;
        if (!(target instanceof Node) || !target.isConnected) return;
        const again = new KeyboardEvent("keydown", {
          key,
          code: key,
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        skipsLeft.set(again, left - 1);
        target.dispatchEvent(again);
      }),
      0,
    );
  }

  const onKeyDown = guard.wrap(FEATURE, (event: KeyboardEvent) => {
    if (!hiding() || event.altKey || event.ctrlKey || event.metaKey) return;
    const focused = isHidden(doc.activeElement);
    switch (event.key) {
      case "Enter":
        if (focused || highlightedHidden()) block(event);
        return;
      case " ":
        if (focused) block(event);
        return;
      case "Tab":
        // Some lists choose on Tab. Focus inside a hidden item may still
        // leave with it.
        if (highlightedHidden()) block(event);
        return;
    }
    const key = MOVES[event.key];
    if (key !== undefined) skip(event, key);
  });

  // Capturing on the window, the first place a key arrives. Sites handle
  // list keys there too and stop them, but this listener is added before
  // the site's scripts run, so it comes first.
  const win = doc.defaultView;
  win?.addEventListener("keydown", onKeyDown, true);
  return () => {
    win?.removeEventListener("keydown", onKeyDown, true);
  };
}
