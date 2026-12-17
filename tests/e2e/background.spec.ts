import { chooseFromMenu, expect, extensionIn, open, test } from "./fixtures.ts";

/** The extension API read here, inside the extension's background. */
declare const chrome: {
  action: { getTitle(details: object): Promise<string> };
};

test("Guest mode survives the background stopping", async ({
  context,
  page,
  browserName,
}) => {
  // Firefox stops an idle background page; the test can only do that there.
  test.skip(browserName !== "firefox", "Stops Firefox's background page");
  const extension = extensionIn(context);
  const sidebar = page.locator("nav[data-sidebar]");

  await open(page);
  await chooseFromMenu(page, "Turn on Guest mode");
  await expect(sidebar.getByText("Trip plans")).toBeHidden();

  // A mark left in the background page goes with it when it stops.
  await extension.evaluate(() => {
    (globalThis as { marked?: boolean }).marked = true;
  });
  if (!extension.stopBackground) throw new Error("Can't stop the background.");
  await extension.stopBackground();

  // Pages read Guest mode from storage, so nothing shows meanwhile.
  await page.reload();
  await expect(sidebar.getByText("New chat")).toBeVisible();
  await expect(sidebar.getByText("Trip plans")).toBeHidden();

  // Exiting wakes the background, which carries on from storage.
  await chooseFromMenu(page, "Exit Guest mode");
  await expect(sidebar.getByText("Trip plans")).toBeVisible();
  // A fresh page, so the mark is gone (the helper reports it as null).
  expect(
    await extension.evaluate(() => (globalThis as { marked?: boolean }).marked),
  ).toBeNull();
  await expect
    .poll(() => extension.evaluate(() => chrome.action.getTitle({})))
    .toBe("Curtain");
});
