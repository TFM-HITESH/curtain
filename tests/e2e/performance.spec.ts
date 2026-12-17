import { chooseFromMenu, expect, test } from "./fixtures.ts";
import { MOCK_ORIGIN } from "./mock/origin.ts";

/**
 * Someone with thousands of chats should see them go the moment Guest mode
 * starts, and the page shouldn't freeze while it happens. The limits are
 * loose enough for a slow CI machine and still catch a real slowdown.
 */

const CHATS = 3000;

// Turning on and off move with motion, so that's what's measured.
test.use({ motion: "no-preference" });
/** Hiding or showing every chat, end to end. */
const MAX_MS = 2000;
/** The longest the page may be unresponsive at once. */
const MAX_TASK_MS = 300;

declare global {
  interface Window {
    longTasks?: number[];
  }
}

test("hides thousands of past chats quickly, without freezing the page", async ({
  page,
  browserName,
}) => {
  // Long-task timing is a Chromium feature.
  test.skip(browserName !== "chromium", "Measures with long-task timing");
  test.setTimeout(60_000);

  await page.goto(`${MOCK_ORIGIN}/?many=${String(CHATS)}`);
  const rows = page.locator("nav[data-sidebar] a[data-chat-row]");
  await expect(rows).toHaveCount(CHATS + 2);
  await page.evaluate(() => {
    window.longTasks = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        window.longTasks?.push(entry.duration);
    }).observe({ type: "longtask" });
  });
  const visible = page.locator("nav[data-sidebar] a[data-chat-row]:visible");

  let started = Date.now();
  await chooseFromMenu(page, "Turn on Guest mode");
  await expect(visible).toHaveCount(0, { timeout: MAX_MS * 2 });
  const hiding = Date.now() - started;

  started = Date.now();
  await chooseFromMenu(page, "Exit Guest mode");
  await expect(visible).toHaveCount(CHATS + 2, { timeout: MAX_MS * 2 });
  const showing = Date.now() - started;

  const longest = Math.max(
    0,
    ...(await page.evaluate(() => window.longTasks ?? [])),
  );
  console.log(
    `${String(CHATS)} chats: hidden in ${String(hiding)} ms, shown in ${String(showing)} ms, longest task ${String(Math.round(longest))} ms`,
  );
  expect(hiding).toBeLessThan(MAX_MS);
  expect(showing).toBeLessThan(MAX_MS);
  expect(longest).toBeLessThan(MAX_TASK_MS);
});
