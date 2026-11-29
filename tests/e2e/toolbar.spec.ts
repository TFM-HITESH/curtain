import { chooseFromMenu, expect, open, test } from "./fixtures.ts";

/** The two extension APIs read here, inside the extension's worker. */
declare const chrome: {
  action: { getTitle(details: object): Promise<string> };
  storage: { local: { get(key: string): Promise<Record<string, unknown>> } };
};

test("the toolbar icon follows Guest mode and the colour scheme", async ({
  page,
  context,
}) => {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const title = () => worker.evaluate(() => chrome.action.getTitle({}));
  const colorScheme = () =>
    worker.evaluate(async () => {
      const { prefs } = await chrome.storage.local.get("prefs");
      return (prefs as { colorScheme?: string } | undefined)?.colorScheme;
    });

  await page.emulateMedia({ colorScheme: "dark" });
  await open(page);
  await expect.poll(colorScheme).toBe("dark");
  await expect.poll(title).toBe("Curtain");

  await chooseFromMenu(page, "Guest mode");
  await expect.poll(title).toBe("Guest mode is on");

  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(colorScheme).toBe("light");

  await chooseFromMenu(page, "Exit guest mode");
  await expect.poll(title).toBe("Curtain");
});
