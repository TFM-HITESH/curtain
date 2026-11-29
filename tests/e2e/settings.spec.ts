import type { Page } from "@playwright/test";
import { expect, open, openPopup, setPin, test } from "./fixtures.ts";

const sidebar = (page: Page) => page.locator("nav[data-sidebar]");
const dialog = (popup: Page) => popup.getByRole("dialog");

async function settings(popup: Page) {
  await popup.getByRole("button", { name: "Settings" }).click();
  await expect(popup.getByRole("heading", { name: "Settings" })).toBeVisible();
}

test("sets, changes and removes the PIN", async ({ context }) => {
  const popup = await openPopup(context);
  await settings(popup);
  await popup.getByRole("button", { name: "Set a PIN" }).click();

  await expect(dialog(popup)).toHaveAccessibleName("Choose a PIN");
  await popup.keyboard.type("1111");
  await expect(dialog(popup)).toHaveAccessibleName("Enter it again");
  await popup.keyboard.type("2222");
  // A mismatch starts again.
  await expect(dialog(popup)).toHaveAccessibleName("Choose a PIN");
  await expect(dialog(popup).getByRole("alert")).toHaveText(
    "Those didn't match. Try again.",
  );
  await popup.keyboard.type("1234");
  await popup.keyboard.type("1234");
  await expect(popup.getByText("PIN to exit guest mode")).toBeVisible();
  await expect(popup.getByRole("button", { name: "Change PIN" })).toBeVisible();

  await popup.getByRole("button", { name: "Change PIN" }).click();
  await expect(dialog(popup)).toHaveAccessibleName("Enter your current PIN");
  await popup.keyboard.type("0000");
  await expect(dialog(popup).getByRole("alert")).toHaveText(
    "That's not it. 4 tries left.",
  );
  await popup.keyboard.type("1234");
  await expect(dialog(popup)).toHaveAccessibleName("Choose a PIN");
  await popup.keyboard.type("5678");
  await popup.keyboard.type("5678");
  await expect(popup.getByRole("button", { name: "Remove PIN" })).toBeVisible();

  await popup.getByRole("button", { name: "Remove PIN" }).click();
  await popup.keyboard.type("5678");
  await expect(popup.getByRole("button", { name: "Set a PIN" })).toBeVisible();
});

test("a site that's turned off is left alone", async ({ context, page }) => {
  await open(page);
  const popup = await openPopup(context);
  await settings(popup);
  // The mock site stands in for ChatGPT.
  const chatgpt = popup.getByRole("switch", { name: "ChatGPT" });
  await chatgpt.focus();
  await popup.keyboard.press("Space");
  await expect(chatgpt).toHaveAttribute("aria-checked", "false");
  // Focus stays on the switch after the screen updates.
  await expect(chatgpt).toBeFocused();

  await popup.getByRole("button", { name: "Back" }).click();
  await popup.getByRole("button", { name: "Turn on guest mode" }).click();
  await expect(popup.getByText("Guest mode is on")).toBeVisible();
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guest mode" })).toHaveCount(0);
});

test("hides the pill when it's turned off", async ({ context, page }) => {
  await open(page);
  const popup = await openPopup(context);
  await settings(popup);
  await popup.getByRole("switch", { name: "Show the Guest mode pill" }).click();
  await popup.getByRole("button", { name: "Back" }).click();
  await popup.getByRole("button", { name: "Turn on guest mode" }).click();
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
  await expect(page.getByRole("button", { name: "Guest mode" })).toHaveCount(0);
});

test("picks the popup's theme", async ({ context }) => {
  const popup = await openPopup(context);
  await settings(popup);
  const themes = popup.getByRole("group", { name: "Popup theme" });
  await themes.getByRole("button", { name: "Dark" }).click();
  await expect(popup.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(themes.getByRole("button", { name: "Dark" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await themes.getByRole("button", { name: "System" }).click();
  await expect(popup.locator("html")).not.toHaveAttribute("data-theme");
});

test("resets with the PIN", async ({ context }) => {
  await setPin(context, "1234");
  const popup = await openPopup(context);
  await settings(popup);
  await popup
    .getByRole("group", { name: "Popup theme" })
    .getByRole("button", { name: "Light" })
    .click();
  await popup.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(dialog(popup)).toHaveAccessibleName("Enter your current PIN");
  await popup.keyboard.type("1234");
  await expect(popup.getByRole("button", { name: "Set a PIN" })).toBeVisible();
  await expect(
    popup
      .getByRole("group", { name: "Popup theme" })
      .getByRole("button", { name: "System" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("settings aren't offered while Guest mode is on", async ({ context }) => {
  const popup = await openPopup(context);
  await expect(popup.getByRole("button", { name: "Settings" })).toBeVisible();
  await popup.getByRole("button", { name: "Turn on guest mode" }).click();
  await expect(popup.getByText("Guest mode is on")).toBeVisible();
  await expect(popup.getByRole("button", { name: "Settings" })).toHaveCount(0);
});
