import { readFileSync } from "node:fs";
import {
  test as base,
  chromium,
  expect,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { MOCK_ORIGIN } from "./mock/origin";

/**
 * Runs each test in a fresh browser profile with the end-to-end build of the
 * extension loaded. Requests are answered by the mock site, and anything else
 * is blocked, so nothing leaves the machine.
 */

const extension = new URL("../../.output/chrome-mv3-e2e", import.meta.url)
  .pathname;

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

export const test = base.extend<{
  context: BrowserContext;
  page: Page;
  /** The welcome page opened by the install. Closed unless a test asks for it. */
  welcome: Page;
  keepWelcome: boolean;
}>({
  keepWelcome: [false, { option: true }],
  context: async ({ keepWelcome }, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      args: [
        `--disable-extensions-except=${extension}`,
        `--load-extension=${extension}`,
      ],
    });
    await serveMockSite(context);
    // Installing opens the welcome page. Other tests don't want it in the way.
    const welcome =
      context.pages().find(isWelcome) ??
      (await context.waitForEvent("page", { predicate: isWelcome }));
    await welcome.waitForLoadState();
    if (!keepWelcome) await welcome.close();
    await use(context);
    await context.close();
  },
  page: async ({ context }, use) => {
    const page =
      context.pages().find((open) => !isWelcome(open)) ??
      (await context.newPage());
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

/** Sets the Guest mode PIN, the way the popup will. */
export async function setPin(context: BrowserContext, pin: string) {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;
  const page = await context.newPage();
  // Any extension page can message the worker; this one has no other effect
  // when opened without a purpose.
  await page.goto(`chrome-extension://${id}/pin.html`);
  const result = await page.evaluate(
    (request) =>
      chrome.runtime.sendMessage({ curtain: true, type: "pin/set", request }),
    { pin },
  );
  expect(result).toEqual({ ok: true, value: { ok: true } });
  await page.close();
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

/** The extension APIs used from pages above. */
declare const chrome: {
  runtime: { sendMessage(message: object): Promise<unknown> };
  tabs: { query(query: object): Promise<unknown> };
};
