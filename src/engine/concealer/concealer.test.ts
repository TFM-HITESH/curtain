// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineSite } from "../site/definition";
import { conceal, installConcealer, reveal, type Concealer } from "./concealer";
import { guardCss, splitSelectorList } from "./guard-css";
import { MOTION_LIMIT_MS } from "./motion";

const site = defineSite({
  id: "chatgpt",
  hosts: ["chatgpt.com"],
  title: "ChatGPT",
  routes: { newChat: /^\/$/, chat: /^\/c\/([^/]+)/ },
  surfaces: [
    {
      kind: "filter",
      id: "chats",
      item: "[data-chat]",
      itemKind: "chat",
      idFrom: { attribute: "data-chat" },
    },
    {
      kind: "filter",
      id: "projects",
      item: "[data-project]",
      itemKind: "project",
      idFrom: { attribute: "data-project" },
      chats: { item: "[data-project] a", idFrom: { href: /\/c\/(\w+)/ } },
    },
    { kind: "remove", id: "memory", match: "[data-memory], [data-account]" },
    { kind: "collapse-empty", id: "groups", group: "section[data-group]" },
  ],
});

const PAGE = `
  <section data-group>
    <div data-chat="old" id="old">Old chat</div>
    <div data-chat="new" id="new">New chat</div>
  </section>
  <div data-project="p" id="project"><a href="/c/x" id="project-chat">x</a></div>
  <div data-memory id="memory">Memory</div>
  <div data-account id="account">Account</div>
  <main id="main">Unrelated</main>
`;

function find(selector: string): Element {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`Nothing matches ${selector}`);
  return element;
}

/** Whether the element or any of its ancestors is hidden. */
function hidden(id: string): boolean {
  let element = document.getElementById(id);
  if (!element) throw new Error(`No element #${id}`);
  for (; element; element = element.parentElement) {
    if (getComputedStyle(element).display === "none") return true;
  }
  return false;
}

let concealer: Concealer;

beforeEach(() => {
  document.body.innerHTML = PAGE;
  concealer = installConcealer(site);
});

afterEach(() => {
  concealer.stop();
});

describe("splitSelectorList", () => {
  it("splits on top-level commas only", () => {
    expect(
      splitSelectorList('a, [data-x="1,2"], :is(b, c) d , :not([y],[z])'),
    ).toEqual(["a", '[data-x="1,2"]', ":is(b, c) d", ":not([y],[z])"]);
  });

  it("handles escaped quotes and drops empty parts", () => {
    expect(splitSelectorList('[data-x="a\\"b,c"], , e')).toEqual([
      '[data-x="a\\"b,c"]',
      "e",
    ]);
  });
});

describe("guardCss", () => {
  it("writes one rule per selector, wrapped so selector lists stay scoped", () => {
    const css = guardCss(site);
    // Four lists, plus the rule for items while they move.
    expect(css.split("\n")).toHaveLength(6);
    expect(css).toContain(
      ':root[data-curtain="pending"]) [data-memory]:not([data-curtain-moving], [data-curtain-moving] *), :where(',
    );
  });

  it("is empty for a site with nothing to hide", () => {
    expect(guardCss({ ...site, surfaces: [] })).toBe("");
  });
});

describe("while pending", () => {
  it("starts in pending mode", () => {
    expect(concealer.mode).toBe("pending");
    expect(document.documentElement.getAttribute("data-curtain")).toBe(
      "pending",
    );
  });

  it("hides every listed item, even ones that will be allowed later", () => {
    for (const id of [
      "old",
      "new",
      "project",
      "project-chat",
      "memory",
      "account",
    ]) {
      expect(hidden(id)).toBe(true);
    }
  });

  it("leaves everything else alone", () => {
    expect(hidden("main")).toBe(false);
  });
});

describe("in Guest mode", () => {
  beforeEach(() => {
    concealer.setMode("guest");
  });

  it("shows only items the engine allows", () => {
    reveal(find("section[data-group]"));
    reveal(find("#new"));
    expect(hidden("new")).toBe(false);
    expect(hidden("old")).toBe(true);
  });

  it("keeps a group hidden until it's allowed", () => {
    expect(hidden("old")).toBe(true);
    const group = find("section[data-group]");
    expect(getComputedStyle(group).display).toBe("none");
    reveal(group);
    expect(getComputedStyle(group).display).not.toBe("none");
  });

  it("hides chats inside a project until each is allowed", () => {
    reveal(find("#project"));
    expect(hidden("project")).toBe(false);
    expect(hidden("project-chat")).toBe(true);
    reveal(find("#project-chat"));
    expect(hidden("project-chat")).toBe(false);
  });

  it("never shows removed items, even if they're marked", () => {
    reveal(find("#memory"));
    expect(hidden("memory")).toBe(true);
    expect(hidden("account")).toBe(true);
  });

  it("hides an item again when it's concealed", () => {
    const item = find("#new");
    reveal(item);
    conceal(item);
    expect(hidden("new")).toBe(true);
  });

  it("hides items added later", () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div data-chat="late" id="late"></div>',
    );
    expect(hidden("late")).toBe(true);
  });
});

describe("with Guest mode off", () => {
  it("shows everything", () => {
    concealer.setMode("off");
    for (const id of ["old", "new", "project", "memory", "account"]) {
      expect(hidden(id)).toBe(false);
    }
  });
});

describe("moving between modes", () => {
  const attribute = () => document.documentElement.getAttribute("data-curtain");
  const moving = (id: string) =>
    document.getElementById(id)?.hasAttribute("data-curtain-moving");
  /** Where each element sits on screen; anything else has no box. */
  let boxes: Record<string, { top: number; height: number }>;
  let finish: () => void;
  let animated: { id: string; frames: Keyframe[]; delay: number }[];

  beforeEach(() => {
    vi.useFakeTimers();
    boxes = {
      old: { top: 10, height: 36 },
      new: { top: 46, height: 36 },
      project: { top: 82, height: 36 },
      "project-chat": { top: 90, height: 20 },
      memory: { top: 2000, height: 36 },
    };
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const box = boxes[this.id];
        if (!box) return new DOMRect(0, 0, 0, 0);
        return new DOMRect(0, box.top, 260, box.height);
      },
    );
    animated = [];
    let done: () => void = () => undefined;
    const finished = new Promise<void>((resolve) => {
      done = resolve;
    });
    finish = () => {
      done();
    };
    vi.spyOn(HTMLElement.prototype, "animate").mockImplementation(function (
      this: HTMLElement,
      frames,
      options,
    ) {
      animated.push({
        id: this.id,
        frames: frames as Keyframe[],
        delay: Number((options as KeyframeAnimationOptions).delay),
      });
      return { cancel: vi.fn(), finished } as unknown as Animation;
    });
    concealer.setMode("off");
    // The section stays, since it holds a chat that does.
    reveal(find("section[data-group]"));
    reveal(find("#new"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe("turning on", () => {
    it("collapses what's leaving on screen, top to bottom, while Guest mode starts", () => {
      concealer.setMode("guest", { animate: true });
      expect(attribute()).toBe("guest");
      expect(animated.map(({ id }) => id)).toEqual(["old", "project"]);
      expect(animated.map(({ delay }) => delay)).toEqual([0, 14]);
      expect(animated[0]?.frames.at(0)).toMatchObject({ height: "36px" });
      expect(animated[0]?.frames.at(-1)).toMatchObject({
        height: "0px",
        opacity: 0,
      });
      // It shows while it moves, but can't be clicked or focused.
      expect(moving("old")).toBe(true);
      expect(hidden("old")).toBe(false);
      expect((find("#old") as HTMLElement).inert).toBe(true);
    });

    it("leaves what stays alone, and moves an item with its container", () => {
      concealer.setMode("guest", { animate: true });
      expect(moving("new")).toBe(false);
      expect(moving("project-chat")).toBe(false);
      // It shows inside its container until the container is gone, which
      // the end-to-end tests check: the test DOM can't read that selector.
      vi.advanceTimersByTime(MOTION_LIMIT_MS);
      expect(hidden("project-chat")).toBe(true);
    });

    it("switches what's off screen at once", () => {
      concealer.setMode("guest", { animate: true });
      expect(moving("memory")).toBe(false);
      expect(hidden("memory")).toBe(true);
    });

    it("hides what moved once it's done", async () => {
      concealer.setMode("guest", { animate: true });
      finish();
      await vi.advanceTimersByTimeAsync(0);
      expect(moving("old")).toBe(false);
      expect(hidden("old")).toBe(true);
      expect((find("#old") as HTMLElement).inert).toBe(false);
    });

    it("hides it anyway once the time is up", () => {
      concealer.setMode("guest", { animate: true });
      vi.advanceTimersByTime(MOTION_LIMIT_MS);
      expect(moving("old")).toBe(false);
      expect(hidden("old")).toBe(true);
    });

    it("keeps moving when set to Guest mode again", () => {
      concealer.setMode("guest", { animate: true });
      concealer.setMode("guest");
      expect(moving("old")).toBe(true);
    });
  });

  describe("exiting", () => {
    beforeEach(() => {
      concealer.setMode("guest");
      animated = [];
    });

    it("grows back what returns on screen", () => {
      concealer.setMode("off", { animate: true });
      expect(attribute()).toBe("off");
      expect(animated.map(({ id }) => id)).toEqual(["old", "project"]);
      expect(animated[0]?.frames.at(0)).toMatchObject({ height: "0px" });
      expect(animated[0]?.frames.at(-1)).toMatchObject({
        height: "36px",
        opacity: 1,
      });
      expect(moving("old")).toBe(true);
      expect((find("#old") as HTMLElement).inert).toBe(false);
      vi.advanceTimersByTime(MOTION_LIMIT_MS);
      expect(moving("old")).toBe(false);
      expect(hidden("old")).toBe(false);
    });

    it("turns around if Guest mode starts again meanwhile", () => {
      concealer.setMode("off", { animate: true });
      concealer.setMode("guest");
      expect(moving("old")).toBe(false);
      expect(hidden("old")).toBe(true);
    });
  });

  it("doesn't move without being asked, or from pending", () => {
    concealer.setMode("guest");
    concealer.setMode("pending");
    concealer.setMode("guest", { animate: true });
    expect(animated).toHaveLength(0);
    expect(hidden("old")).toBe(true);
  });

  it("doesn't move with reduced motion", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({
      matches: true,
    } as MediaQueryList);
    concealer.setMode("guest", { animate: true });
    expect(animated).toHaveLength(0);
    expect(hidden("old")).toBe(true);
  });

  it("doesn't move in a tab in the background", () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    concealer.setMode("guest", { animate: true });
    expect(animated).toHaveLength(0);
    expect(hidden("old")).toBe(true);
  });

  it("stops moving when stopped", () => {
    concealer.setMode("guest", { animate: true });
    concealer.stop();
    expect(moving("old")).toBe(false);
  });
});

describe("when the site rewrites the page", () => {
  it("puts the mode back if it's removed or changed", async () => {
    concealer.setMode("guest");
    document.documentElement.removeAttribute("data-curtain");
    await Promise.resolve();
    expect(document.documentElement.getAttribute("data-curtain")).toBe("guest");

    document.documentElement.setAttribute("data-curtain", "off");
    await Promise.resolve();
    expect(document.documentElement.getAttribute("data-curtain")).toBe("guest");
  });

  it("puts the stylesheet back if it's removed", async () => {
    document.querySelector("style[data-curtain-guard]")?.remove();
    await Promise.resolve();
    expect(document.querySelector("style[data-curtain-guard]")).not.toBeNull();
    expect(hidden("old")).toBe(true);
  });
});

describe("stop", () => {
  it("removes the stylesheet and the mode", () => {
    concealer.stop();
    expect(document.querySelector("style[data-curtain-guard]")).toBeNull();
    expect(document.documentElement.hasAttribute("data-curtain")).toBe(false);
  });
});
