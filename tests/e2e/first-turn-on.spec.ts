import type { Page } from "@playwright/test";
import { chooseFromMenu, expect, open, test } from "./fixtures.ts";

const sidebar = (page: Page) => page.locator("nav[data-sidebar]");
const frame = (page: Page) => page.locator("iframe[data-curtain-pin-frame]");
const dialog = (page: Page) =>
  page.frameLocator("iframe[data-curtain-pin-frame]").getByRole("dialog");

async function typePin(page: Page, pin: string) {
  await expect(
    dialog(page).getByRole("textbox", { name: "Digit 1" }),
  ).toBeFocused();
  await page.keyboard.type(pin);
}

test.use({ introduced: false });

test("explains Guest mode, sets a PIN, and is one click after", async ({
  page,
}) => {
  await open(page);
  await chooseFromMenu(page, "Turn on Guest mode");
  await expect(
    dialog(page).getByRole("heading", { name: "Turn on Guest mode" }),
  ).toBeVisible();
  // Nothing is hidden until it's turned on.
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();

  await dialog(page).getByRole("button", { name: "Set a PIN" }).click();
  await typePin(page, "1234");
  await typePin(page, "1234");
  await expect(dialog(page).getByRole("status")).toHaveText(
    "PIN set. Only you can exit.",
  );
  await expect(
    dialog(page).getByRole("button", { name: "Turn on" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(frame(page)).toHaveCount(0);
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();

  // The PIN set there protects exiting.
  await chooseFromMenu(page, "Exit Guest mode");
  await typePin(page, "1234");
  await expect(frame(page)).toHaveCount(0);
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();

  // From now on it's one click.
  await chooseFromMenu(page, "Turn on Guest mode");
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
  await expect(frame(page)).toHaveCount(0);
});

test("cancelling leaves Guest mode off, and it explains again next time", async ({
  page,
}) => {
  await open(page);
  await chooseFromMenu(page, "Turn on Guest mode");
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(frame(page)).toHaveCount(0);
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guest mode" })).toHaveCount(0);

  await chooseFromMenu(page, "Turn on Guest mode");
  await expect(
    dialog(page).getByRole("heading", { name: "Turn on Guest mode" }),
  ).toBeVisible();
});
