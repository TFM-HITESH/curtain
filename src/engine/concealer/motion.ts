import type { SiteDefinition, Selector } from "../site/definition";
import {
  MOVING_ATTRIBUTE,
  OK_ATTRIBUTE,
  alwaysHidden,
  hiddenUntilAllowed,
  splitSelectorList,
} from "./guard-css";

/**
 * How Guest mode moves in and out.
 *
 * Turning on, what's going away collapses: each item on screen shrinks to
 * nothing as it fades and softens, a moment after the one above it, and
 * what's below glides up into the space. Exiting is the reverse: what comes
 * back grows into place. A section that empties moves as one.
 *
 * Only what's on screen moves, up to a limit, so a page holding thousands of
 * chats costs no more than one holding a few. The rest switches at once.
 * Items on their way out can't be clicked or focused, and once the motion's
 * time is up they're hidden whatever happened, by the guard stylesheet, which
 * only lets them show while they carry the moving mark.
 */

/** How long one item takes to collapse or grow. */
export const MOTION_MS = 460;
/** The pause between one item and the next, top to bottom. */
const STAGGER_MS = 14;
/** The most items that move at once; any more switch at once. */
const MAX_MOVING = 40;
/** The longest any item waits for its turn. */
const MAX_DELAY_MS = 180;
/** A soft, settling curve, quick to start and slow to land. */
const EASING = "cubic-bezier(0.32, 0.72, 0, 1)";

/** The longest the motion can take, after which everything is settled. */
export const MOTION_LIMIT_MS = MOTION_MS + MAX_DELAY_MS + 200;

export interface Motion {
  /** Hides what's leaving, letting what's on screen collapse first. */
  leave(apply: () => void): void;
  /** Shows what's coming back, letting what lands on screen grow in. */
  arrive(apply: () => void): void;
  /** Ends any motion at once, leaving the page as the mode says. */
  settle(): void;
}

interface Moving {
  readonly element: HTMLElement;
  readonly wasInert: boolean;
}

/** What hiding covers: items not yet allowed, and what's always hidden. */
function hiddenSelectors(site: SiteDefinition): Selector[] {
  return [
    ...hiddenUntilAllowed(site)
      .flatMap(splitSelectorList)
      .map((selector) => `${selector}:not([${OK_ATTRIBUTE}])`),
    ...alwaysHidden(site).flatMap(splitSelectorList),
  ];
}

export function createMotion(site: SiteDefinition, doc: Document): Motion {
  const selectors = hiddenSelectors(site);
  let moving: Moving[] = [];
  let animations: Animation[] = [];
  let limit: ReturnType<typeof setTimeout> | undefined;

  /** Every element hiding covers. A selector the browser can't read is skipped. */
  function hidden(): Set<HTMLElement> {
    const found = new Set<HTMLElement>();
    for (const selector of selectors) {
      try {
        for (const element of doc.querySelectorAll<HTMLElement>(selector))
          found.add(element);
      } catch {
        // Only that selector is lost; the guard still hides what it can.
      }
    }
    return found;
  }

  /**
   * The ones on screen, outermost first, top to bottom: an item inside a
   * section that moves goes with it.
   */
  function onScreen(elements: Set<HTMLElement>) {
    const view = doc.defaultView;
    const width = view?.innerWidth ?? 0;
    const height = view?.innerHeight ?? 0;
    const shown: { element: HTMLElement; rect: DOMRect }[] = [];
    for (const element of elements) {
      const rect = element.getBoundingClientRect();
      if (rect.height === 0 || rect.width === 0) continue;
      if (rect.bottom <= 0 || rect.top >= height) continue;
      if (rect.right <= 0 || rect.left >= width) continue;
      shown.push({ element, rect });
    }
    const chosen = new Set(shown.map(({ element }) => element));
    return shown
      .filter(({ element }) => {
        for (let up = element.parentElement; up; up = up.parentElement)
          if (chosen.has(up)) return false;
        return true;
      })
      .sort((a, b) => a.rect.top - b.rect.top)
      .slice(0, MAX_MOVING);
  }

  function canMove(): boolean {
    const view = doc.defaultView;
    if (!view || doc.visibilityState !== "visible") return false;
    if (typeof doc.documentElement.animate !== "function") return false;
    return !view.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function settle() {
    clearTimeout(limit);
    limit = undefined;
    for (const animation of animations) animation.cancel();
    for (const { element, wasInert } of moving) {
      element.removeAttribute(MOVING_ATTRIBUTE);
      element.inert = wasInert;
    }
    animations = [];
    moving = [];
  }

  function start(items: Moving[], frames: (height: number) => Keyframe[]) {
    moving = items;
    // Every height is read before anything moves, so the page lays out once.
    const heights = items.map(
      ({ element }) => element.getBoundingClientRect().height,
    );
    animations = items.map(({ element }, index) =>
      element.animate(frames(heights[index] ?? 0), {
        duration: MOTION_MS,
        delay: Math.min(index * STAGGER_MS, MAX_DELAY_MS),
        easing: EASING,
        fill: "both",
      }),
    );
    limit = setTimeout(settle, MOTION_LIMIT_MS);
    Promise.all(animations.map((animation) => animation.finished)).then(
      () => {
        if (moving === items) settle();
      },
      () => {
        // Cancelled: whatever cancelled it has settled already.
      },
    );
  }

  /** The item as it is on screen, at full size. */
  const full = (height: number): Keyframe => ({
    height: `${String(height)}px`,
    opacity: 1,
    transform: "none",
    filter: "blur(0px)",
  });
  /** Gone: no height, no space around it, faded and softened. */
  const gone: Keyframe = {
    height: "0px",
    marginTop: "0px",
    marginBottom: "0px",
    paddingTop: "0px",
    paddingBottom: "0px",
    borderTopWidth: "0px",
    borderBottomWidth: "0px",
    opacity: 0,
    transform: "scale(0.96)",
    filter: "blur(4px)",
  };

  return {
    leave(apply) {
      settle();
      if (!canMove()) {
        apply();
        return;
      }
      const items = onScreen(hidden()).map(({ element }) => {
        const item = { element, wasInert: element.inert };
        element.setAttribute(MOVING_ATTRIBUTE, "");
        element.inert = true;
        return item;
      });
      apply();
      // Fades out early, while the space it leaves closes more slowly.
      start(items, (height) => [
        { ...full(height), offset: 0 },
        { opacity: 0, filter: "blur(4px)", offset: 0.6 },
        { ...gone, offset: 1 },
      ]);
    },
    arrive(apply) {
      settle();
      if (!canMove()) {
        apply();
        return;
      }
      const returning = hidden();
      apply();
      const items = onScreen(returning).map(({ element }) => {
        element.setAttribute(MOVING_ATTRIBUTE, "");
        return { element, wasInert: element.inert };
      });
      // Opens its space first, then sharpens into view.
      start(items, (height) => [
        { ...gone, offset: 0 },
        { opacity: 0, filter: "blur(4px)", offset: 0.25 },
        { ...full(height), offset: 1 },
      ]);
    },
    settle,
  };
}
