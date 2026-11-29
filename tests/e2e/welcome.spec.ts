import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

/** Done closes the tab, which can end the click before Playwright does. */
async function closeWithDone(page: Page) {
  const closed = page.waitForEvent("close");
  await page
    .getByRole("button", { name: "Done" })
    .click()
    .catch((error: unknown) => {
      if (!page.isClosed()) throw error;
    });
  await closed;
}

test.use({ keepWelcome: true });

test("the welcome page opens after install and walks through", async ({
  welcome,
}) => {
  await welcome.bringToFront();
  await expect(
    welcome.getByRole("heading", { name: "Guest mode for your AI chats" }),
  ).toBeVisible();
  await expect(welcome.getByRole("progressbar")).toHaveAttribute(
    "aria-valuetext",
    "Step 1 of 3",
  );

  await welcome.getByRole("button", { name: "Get started" }).click();
  await expect(
    welcome.getByRole("heading", { name: "Protect exiting with a PIN" }),
  ).toBeVisible();
  await expect(welcome.getByRole("textbox", { name: "Digit 1" })).toBeFocused();
  await welcome.keyboard.type("4321");
  await welcome.keyboard.type("4321");
  await expect(welcome.getByRole("status")).toHaveText("PIN set.");
  await welcome.getByRole("button", { name: "Continue" }).click();

  await expect(
    welcome.getByRole("heading", { name: "Ways to turn it on" }),
  ).toBeVisible();
  await closeWithDone(welcome);
});

test("skipping takes three clicks", async ({ welcome }) => {
  await welcome.bringToFront();
  await welcome.getByRole("button", { name: "Get started" }).click();
  await welcome.getByRole("button", { name: "Skip for now" }).click();
  await closeWithDone(welcome);
});
