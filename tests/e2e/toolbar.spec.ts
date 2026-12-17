import { chooseFromMenu, expect, extensionIn, open, test } from "./fixtures.ts";

/** The extension API read here, inside the extension's background. */
declare const chrome: {
  action: { getTitle(details: object): Promise<string> };
};

test("the toolbar icon follows Guest mode", async ({ page, context }) => {
  const extension = extensionIn(context);
  const title = () => extension.evaluate(() => chrome.action.getTitle({}));

  await open(page);
  await expect.poll(title).toBe("Curtain");

  await chooseFromMenu(page, "Turn on Guest mode");
  await expect.poll(title).toBe("Guest mode is on");

  await chooseFromMenu(page, "Exit Guest mode");
  await expect.poll(title).toBe("Curtain");
});
