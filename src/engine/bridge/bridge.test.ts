import { afterEach, describe, expect, it, vi } from "vitest";
import { defineSite, type DataSource } from "../site/definition";
import { installBridge } from "./bridge";
import { BRIDGE_TAG, MAX_TIMES } from "./protocol";
import { MAX_REMEMBERED, createSiteTimes, type SiteTimes } from "./site-times";

const ORIGIN = "https://chatgpt.com";
const NOW = Date.UTC(2026, 10, 29);
const EARLIER = NOW - 60_000;

/**
 * A stand-in for the page's window. A message posted on it reaches every
 * listener, as it reaches both the page and the content script on a real page.
 */
function testWindow() {
  const target = new EventTarget();
  const posted: unknown[] = [];
  const page = vi.fn<typeof fetch>();
  const win = Object.assign(target, {
    location: { origin: ORIGIN },
    fetch: page,
    postMessage(data: unknown, targetOrigin: string) {
      posted.push(data);
      deliver(data, { origin: targetOrigin });
    },
  });
  function deliver(
    data: unknown,
    {
      source = win,
      origin = ORIGIN,
    }: { source?: unknown; origin?: string } = {},
  ) {
    target.dispatchEvent(
      Object.assign(new Event("message"), { data, source, origin }),
    );
  }
  return { win: win as unknown as Window, page, posted, deliver };
}

function respond(url: string, body: unknown, init: ResponseInit = {}) {
  const response = new Response(JSON.stringify(body), init);
  Object.defineProperty(response, "url", { value: url });
  return response;
}

function siteWith(data: readonly DataSource[]) {
  return defineSite({
    id: "chatgpt",
    hosts: ["chatgpt.com"],
    title: "ChatGPT",
    routes: { newChat: /^\/$/, chat: /^\/c\/([^/]+)/ },
    surfaces: [],
    data,
  });
}

const gizmos: DataSource = {
  url: /\/backend-api\/gizmos\//g,
  createdAt: "created_at",
};

const LIST = {
  items: [
    { id: "new", created_at: new Date(NOW).toISOString() },
    { id: "old", created_at: EARLIER / 1000 },
  ],
};

let times: SiteTimes | undefined;

afterEach(() => {
  times?.stop();
  times = undefined;
});

describe("the bridge with the content script", () => {
  function setup(data: readonly DataSource[] = [gizmos]) {
    const page = testWindow();
    const onChange = vi.fn();
    installBridge(page.win);
    times = createSiteTimes(siteWith(data), onChange, {
      win: page.win,
      now: () => NOW,
    });
    return { ...page, onChange };
  }

  it("reads creation times from a watched response", async () => {
    const { win, page, onChange } = setup();
    const response = respond(`${ORIGIN}/backend-api/gizmos/list`, LIST);
    page.mockResolvedValue(response);

    const result = await win.fetch("/backend-api/gizmos/list");

    expect(result).toBe(response);
    expect(result.bodyUsed).toBe(false);
    expect(await result.json()).toEqual(LIST);
    await vi.waitFor(() => {
      expect(onChange).toHaveBeenCalledOnce();
    });
    expect(times?.get("new")).toBe(NOW);
    expect(times?.get("old")).toBe(EARLIER);
    expect(times?.get("other")).toBeNull();
  });

  it("works whichever starts first", async () => {
    const page = testWindow();
    const onChange = vi.fn();
    times = createSiteTimes(siteWith([gizmos]), onChange, {
      win: page.win,
      now: () => NOW,
    });
    installBridge(page.win);
    page.page.mockResolvedValue(respond(`${ORIGIN}/backend-api/gizmos/`, LIST));
    await page.win.fetch("/backend-api/gizmos/");
    await vi.waitFor(() => {
      expect(times?.get("new")).toBe(NOW);
    });
  });

  it("passes the site's arguments through unchanged", async () => {
    const { win, page } = setup();
    page.mockResolvedValue(respond(`${ORIGIN}/other`, {}));
    const init = { method: "POST", body: "{}" };
    await win.fetch("/other", init);
    expect(page).toHaveBeenCalledWith("/other", init);
  });

  it("doesn't touch responses it isn't watching", async () => {
    const { win, page, onChange } = setup();
    const response = respond(`${ORIGIN}/backend-api/conversation`, LIST);
    const clone = vi.spyOn(response, "clone");
    page.mockResolvedValue(response);
    await win.fetch("/backend-api/conversation");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(clone).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does nothing before it knows what to watch", async () => {
    const page = testWindow();
    installBridge(page.win);
    const response = respond(`${ORIGIN}/backend-api/gizmos/`, LIST);
    const clone = vi.spyOn(response, "clone");
    page.page.mockResolvedValue(response);
    await page.win.fetch("/backend-api/gizmos/");
    expect(clone).not.toHaveBeenCalled();
  });

  it("leaves failed requests and errors to the site", async () => {
    const { win, page, onChange } = setup();
    page.mockRejectedValueOnce(new TypeError("offline"));
    await expect(win.fetch("/backend-api/gizmos/")).rejects.toThrow("offline");

    page.mockResolvedValueOnce(
      respond(`${ORIGIN}/backend-api/gizmos/`, LIST, { status: 500 }),
    );
    expect((await win.fetch("/backend-api/gizmos/")).status).toBe(500);

    const broken = new Response("not json");
    Object.defineProperty(broken, "url", {
      value: `${ORIGIN}/backend-api/gizmos/`,
    });
    page.mockResolvedValueOnce(broken);
    expect(await (await win.fetch("/backend-api/gizmos/")).text()).toBe(
      "not json",
    );

    const throwing = respond(`${ORIGIN}/backend-api/gizmos/`, LIST);
    vi.spyOn(throwing, "clone").mockImplementation(() => {
      throw new Error("body used");
    });
    page.mockResolvedValueOnce(throwing);
    expect(await win.fetch("/backend-api/gizmos/")).toBe(throwing);

    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("returns the site's own promise even if watching it fails", () => {
    const { win, page } = setup();
    const odd = {
      then: () => {
        throw new Error("odd");
      },
    };
    page.mockReturnValue(odd as unknown as Promise<Response>);
    expect(win.fetch("/x")).toBe(odd);
  });

  it("reports nothing for a watched response without times", async () => {
    const { win, page, posted } = setup();
    page.mockResolvedValue(respond(`${ORIGIN}/backend-api/gizmos/`, []));
    await win.fetch("/backend-api/gizmos/");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(posted.some((m) => (m as { kind: string }).kind === "times")).toBe(
      false,
    );
  });

  it("ignores watch lists it can't use", async () => {
    const { win, page, deliver, onChange } = setup();
    deliver({ tag: BRIDGE_TAG, kind: "watch", sources: "everything" });
    page.mockResolvedValue(respond(`${ORIGIN}/backend-api/gizmos/`, LIST));
    await win.fetch("/backend-api/gizmos/");
    deliver({
      tag: BRIDGE_TAG,
      kind: "watch",
      sources: [{ url: "(", flags: "", id: "id", createdAt: "c" }],
    });
    deliver({
      tag: BRIDGE_TAG,
      kind: "watch",
      sources: [{ url: "x", flags: "", id: 1, createdAt: "c" }],
    });
    await win.fetch("/backend-api/gizmos/");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("copes with a page without fetch", () => {
    const page = testWindow();
    Object.assign(page.win, { fetch: undefined });
    expect(() => {
      installBridge(page.win);
    }).not.toThrow();
    expect(page.posted).toContainEqual({ tag: BRIDGE_TAG, kind: "ready" });
  });
});

describe("createSiteTimes", () => {
  function setup() {
    const page = testWindow();
    const onChange = vi.fn();
    times = createSiteTimes(siteWith([gizmos]), onChange, {
      win: page.win,
      now: () => NOW,
    });
    const send = (entries: unknown, options = {}) => {
      page.deliver({ tag: BRIDGE_TAG, kind: "times", times: entries }, options);
    };
    return { ...page, onChange, send };
  }

  it("tells the bridge what to watch, without flags that skip matches", () => {
    const { posted } = setup();
    expect(posted).toEqual([
      {
        tag: BRIDGE_TAG,
        kind: "watch",
        sources: [
          {
            url: "\\/backend-api\\/gizmos\\/",
            flags: "",
            id: "id",
            createdAt: "created_at",
          },
        ],
      },
    ]);
  });

  it("keeps only plausible times", () => {
    const { send, onChange } = setup();
    send([
      ["ok", NOW],
      ["ancient", Date.UTC(2019, 0, 1)],
      ["future", NOW + 2 * 24 * 60 * 60 * 1000],
      ["text", "2026"],
      ["", NOW],
      ["x".repeat(300), NOW],
      [42, NOW],
      "junk",
    ]);
    expect(onChange).toHaveBeenCalledOnce();
    expect(times?.get("ok")).toBe(NOW);
    for (const id of ["ancient", "future", "text", ""]) {
      expect(times?.get(id)).toBeNull();
    }
  });

  it("keeps the earlier time when an item is reported twice", () => {
    const { send, onChange } = setup();
    send([["a", NOW]]);
    send([["a", EARLIER]]);
    send([["a", NOW]]);
    expect(times?.get("a")).toBe(EARLIER);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("ignores messages from elsewhere or in the wrong shape", () => {
    const { send, deliver, onChange } = setup();
    send([["a", NOW]], { source: {} });
    send([["a", NOW]], { origin: "https://evil.example" });
    send("not a list");
    send(Array.from({ length: MAX_TIMES + 1 }, () => ["a", NOW]));
    deliver({ tag: "other", kind: "times", times: [["a", NOW]] });
    deliver({ tag: BRIDGE_TAG, kind: "unknown" });
    expect(onChange).not.toHaveBeenCalled();
    expect(times?.get("a")).toBeNull();
  });

  it("answers the bridge when it starts", () => {
    const { deliver, posted } = setup();
    deliver({ tag: BRIDGE_TAG, kind: "ready" });
    expect(
      posted.filter((m) => (m as { kind: string }).kind === "watch"),
    ).toHaveLength(2);
  });

  it("forgets the oldest entries past its limit", () => {
    const { send } = setup();
    for (let start = 0; start <= MAX_REMEMBERED; start += MAX_TIMES) {
      send(
        Array.from({ length: MAX_TIMES }, (_, i) => [String(start + i), NOW]),
      );
    }
    expect(times?.get("0")).toBeNull();
    expect(times?.get(String(MAX_REMEMBERED))).toBe(NOW);
  });

  it("stops listening when stopped", () => {
    const { send, onChange } = setup();
    times?.stop();
    send([["a", NOW]]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does nothing on a site without data sources", () => {
    const page = testWindow();
    times = createSiteTimes(siteWith([]), vi.fn(), { win: page.win });
    expect(page.posted).toEqual([]);
    expect(times.get("a")).toBeNull();
    times.stop();
  });
});
