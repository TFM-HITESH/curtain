import { readFileSync } from "node:fs";
import {
  test as base,
  chromium,
  expect,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { hashPin } from "../../src/core/pin/pin.ts";
import { launchFirefoxWithExtension } from "./firefox.ts";
import { MOCK_ORIGIN } from "./mock/origin";

/**
 * Runs each test in a fresh browser profile with the end-to-end build of the
 * extension loaded, in Chromium or Firefox. Requests are answered by the mock
 * site, and anything else is blocked, so nothing leaves the machine.
 */

const builds = {
  chromium: new URL("../../.output/chrome-mv3-e2e", import.meta.url).pathname,
  firefox: new URL("../../.output/firefox-mv3-e2e", import.meta.url).pathname,
};
const FIREFOX_ID = "curtain@tfm-hitesh.github.io";

/** Runs code in the extension's background, in either browser. */
export interface Extension {
  /** Stops the background, where the test can; Firefox only. */
  stopBackground?: () => Promise<void>;
  evaluate<T, A = undefined>(
    script: (arg: A) => T | Promise<T>,
    arg?: A,
  ): Promise<T>;
}

const extensions = new WeakMap<BrowserContext, Extension>();

/** The extension loaded into a test's browser. */
export function extensionIn(context: BrowserContext): Extension {
  const found = extensions.get(context);
  if (!found) throw new Error("No extension in this context.");
  return found;
}

const app = (name: string) =>
  readFileSync(new URL(`mock/app/${name}`, import.meta.url), "utf8");

/** A library file as the mock server stores it. */
interface LibraryFile {
  readonly id: string;
  readonly name: string;
  readonly created_at: string;
}

async function serveMockSite(context: BrowserContext) {
  const files: LibraryFile[] = [
    { id: "f-old", name: "old-notes.pdf", created_at: "2025-01-01T00:00:00Z" },
  ];
  // Routes registered later are tried first.
  await context.route(/^https?:\/\//, (route) => route.abort());
  await context.route(`${MOCK_ORIGIN}/**`, (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    if (pathname === "/api/library") {
      if (request.method() === "POST") {
        files.push({
          id: `f-new-${String(files.length)}`,
          name: `upload-${String(files.length)}.txt`,
          created_at: new Date().toISOString(),
        });
      }
      return route.fulfill({ json: { files } });
    }
    if (pathname === "/app.js" || pathname === "/app.css") {
      return route.fulfill({
        body: app(pathname.slice(1)),
        contentType: pathname.endsWith(".js") ? "text/javascript" : "text/css",
      });
    }
    return route.fulfill({ body: app("index.html"), contentType: "text/html" });
  });
}

const isWelcome = (page: Page) => page.url().endsWith("/welcome.html");

async function launchChromium(keepWelcome: boolean) {
  const build = builds.chromium;
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    args: [`--disable-extensions-except=${build}`, `--load-extension=${build}`],
  });
  // Installing opens the welcome page. Other tests don't want it in the way.
  const welcome =
    context.pages().find(isWelcome) ??
    (await context.waitForEvent("page", { predicate: isWelcome }));
  await welcome.waitForLoadState();
  if (!keepWelcome) await welcome.close();
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  extensions.set(context, {
    evaluate: (script, arg) => worker.evaluate(script, arg as never),
  });
  return context;
}

async function launchFirefox() {
  const { context, evaluate, stopBackground } =
    await launchFirefoxWithExtension(builds.firefox, FIREFOX_ID);
  extensions.set(context, {
    stopBackground,
    evaluate: async (script, arg) =>
      (await evaluate(
        `(${script.toString()})(${JSON.stringify(arg ?? null)})`,
      )) as never,
  });
  // Playwright can't drive Firefox's extension pages, so the welcome page is
  // closed from the extension's side once it opens. It opens after the
  // worker has written its first state, so waiting for it also keeps tests
  // from writing state the worker would then overwrite with defaults.
  await extensionIn(context).evaluate(async () => {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const views = chrome.extension.getViews({ type: "tab" });
      const { schema } = await chrome.storage.local.get("schema");
      if (views.length > 0 && schema !== undefined) {
        for (const view of views) view.close();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error("The welcome page didn't open.");
  });
  return context;
}

export const test = base.extend<{
  context: BrowserContext;
  page: Page;
  /** The welcome page opened by the install. Closed unless a test asks for it. */
  welcome: Page;
  keepWelcome: boolean;
  /**
   * The motion the page asks for. Most tests are about what Guest mode does,
   * not how it looks turning on and off, so they don't wait on its motion.
   */
  motion: "reduce" | "no-preference";
  /**
   * Whether the first turn-on's explanation was already seen, so turning
   * Guest mode on is one click, as it is from then on.
   */
  introduced: boolean;
}>({
  keepWelcome: [false, { option: true }],
  motion: ["reduce", { option: true }],
  introduced: [true, { option: true }],
  context: async ({ keepWelcome, introduced, browserName }, use) => {
    const context =
      browserName === "firefox"
        ? await launchFirefox()
        : await launchChromium(keepWelcome);
    if (introduced) {
      await extensionIn(context).evaluate(async () => {
        const { prefs } = await chrome.storage.local.get("prefs");
        await chrome.storage.local.set({
          prefs: { ...(prefs as object), introduced: true },
        });
      });
    }
    await serveMockSite(context);
    await use(context);
    await context.close();
  },
  page: async ({ context, motion }, use) => {
    const page =
      context.pages().find((open) => !isWelcome(open)) ??
      (await context.newPage());
    await page.emulateMedia({ reducedMotion: motion });
    await page.bringToFront();
    await use(page);
  },
  welcome: async ({ context }, use) => {
    const page = context.pages().find(isWelcome);
    if (!page) throw new Error("The welcome page didn't open.");
    await use(page);
  },
});

export { expect };

/** Opens a page of the mock site. */
export async function open(page: Page, path = "/") {
  await page.goto(`${MOCK_ORIGIN}${path}`);
  await expect(page.locator("nav[data-sidebar] a").first()).toBeVisible();
}

/** Picks an item from the site's account menu. */
export async function chooseFromMenu(page: Page, name: string) {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}

/** Starts a new chat from the new-chat screen. */
export async function sendFirstMessage(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Message" }).fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/c\//);
}

/** Sets the Guest mode PIN, stored the way the worker stores it. */
export async function setPin(context: BrowserContext, pin: string) {
  const record = await hashPin(pin, { iterations: 1000 });
  await extensionIn(context).evaluate(
    (value) =>
      chrome.storage.local.set({
        pin: value,
        lockout: { failures: 0, until: 0 },
      }),
    record,
  );
}

/** Writes some of the extension's stored state, in either browser. */
export async function writeState(
  context: BrowserContext,
  values: Record<string, unknown>,
) {
  await extensionIn(context).evaluate(
    (state) => chrome.storage.local.set(state),
    values,
  );
}

/**
 * Opens the popup in a tab. A real popup sees the tab it was opened over;
 * here, `tabUrl` stands in for that tab's address.
 */
export async function openPopup(context: BrowserContext, tabUrl?: string) {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 360, height: 600 });
  if (tabUrl !== undefined) {
    await popup.addInitScript((url) => {
      chrome.tabs.query = () => Promise.resolve([{ url }]);
    }, tabUrl);
  }
  await popup.goto(`chrome-extension://${id}/popup.html`);
  return popup;
}

/** The extension APIs used above, inside the extension or its pages. */
declare const chrome: {
  extension: { getViews(filter: { type: "tab" }): Window[] };
  storage: {
    local: {
      get(key: string): Promise<Record<string, unknown>>;
      set(values: object): Promise<void>;
    };
  };
  tabs: { query(query: object): Promise<{ url?: string }[]> };
};
