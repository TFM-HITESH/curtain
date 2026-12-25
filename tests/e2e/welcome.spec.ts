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
    welcome.getByRole("heading", { name: "Guest mode for ChatGPT" }),
  ).toBeVisible();
  await expect(welcome.getByRole("progressbar")).toHaveAttribute(
    "aria-valuetext",
    "Step 1 of 4",
  );

  await welcome.getByRole("button", { name: "Get started" }).click();
  await welcome.getByRole("button", { name: "Continue" }).click();
  await expect(
    welcome.getByRole("heading", { name: "Set a PIN for Guest mode" }),
  ).toBeVisible();
  await expect(welcome.getByRole("textbox", { name: "Digit 1" })).toBeFocused();
  await welcome.keyboard.type("4321");
  await welcome.keyboard.type("4321");
  await expect(welcome.getByRole("status")).toHaveText(/^Your PIN is set/);
  await welcome.getByRole("button", { name: "Continue" }).click();

  await expect(
    welcome.getByRole("heading", { name: "How to turn on Guest mode" }),
  ).toBeVisible();

  await welcome.getByRole("button", { name: "Back" }).click();
  await expect(
    welcome.getByRole("heading", { name: "You've already set a PIN" }),
  ).toBeVisible();
  await welcome.getByRole("button", { name: "Continue" }).click();
  await closeWithDone(welcome);
});

test("skipping takes four clicks", async ({ welcome }) => {
  await welcome.bringToFront();
  await welcome.getByRole("button", { name: "Get started" }).click();
  await welcome.getByRole("button", { name: "Continue" }).click();
  await welcome.getByRole("button", { name: "Skip for now" }).click();
  await closeWithDone(welcome);
});
