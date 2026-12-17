// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { easeAway } from "./ease-away";

function element(): HTMLElement {
  const div = document.createElement("div");
  document.body.append(div);
  return div;
}

/** Gives the element an `animate` that finishes when `end` is called. */
function animatable(target: HTMLElement) {
  let end: (() => void) | undefined;
  const animate = vi.fn(() => ({
    finished: new Promise<void>((resolve) => {
      end = resolve;
    }),
  }));
  Object.assign(target, { animate });
  return {
    animate,
    end: () => {
      end?.();
    },
  };
}

describe("easeAway", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("is done at once when the browser can't animate", () => {
    const target = element();
    Object.assign(target, { animate: undefined });
    const done = vi.fn();
    easeAway(target, [], 150, done);
    expect(done).toHaveBeenCalledOnce();
  });

  it("fades, then is done, and can't be used while it leaves", async () => {
    const target = element();
    const { animate, end } = animatable(target);
    const done = vi.fn();
    easeAway(target, [{ opacity: 0 }], 150, done);
    expect(animate).toHaveBeenCalledOnce();
    expect(target.inert).toBe(true);
    expect(done).not.toHaveBeenCalled();
    end();
    await Promise.resolve();
    await Promise.resolve();
    expect(done).toHaveBeenCalledOnce();
  });

  it("is done anyway if the fade stalls, and only once", () => {
    vi.useFakeTimers();
    const target = element();
    animatable(target);
    const done = vi.fn();
    const finish = easeAway(target, [], 150, done);
    vi.advanceTimersByTime(250);
    finish();
    expect(done).toHaveBeenCalledOnce();
  });

  it("can be finished straight away", () => {
    const target = element();
    animatable(target);
    const done = vi.fn();
    easeAway(target, [], 150, done)();
    expect(done).toHaveBeenCalledOnce();
  });
});
