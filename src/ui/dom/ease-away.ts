/**
 * Eases an element out, then calls `done` to remove it. Without motion (the
 * user asked for less, the tab is in the background, or the browser can't
 * animate) it's done at once. While it leaves it can't be clicked or
 * focused. Returns a function that finishes it straight away, for when the
 * element is needed again first.
 */
export function easeAway(
  element: HTMLElement,
  frames: Keyframe[],
  duration: number,
  done: () => void,
): () => void {
  let finished = false;
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  const canMove =
    view !== null &&
    doc.visibilityState === "visible" &&
    typeof element.animate === "function" &&
    !view.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Timers and animations can stall in a throttled tab; it goes regardless.
  const limit = canMove ? setTimeout(finish, duration + 100) : undefined;
  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(limit);
    done();
  }

  if (!canMove) {
    finish();
    return finish;
  }
  element.inert = true;
  element
    .animate(frames, { duration, easing: "ease-in", fill: "forwards" })
    .finished.then(finish, finish);
  return finish;
}
