import type { Page } from "@playwright/test";
import { expect, open, openPopup, setPin, test } from "./fixtures.ts";
import { MOCK_ORIGIN } from "./mock/origin.ts";

const sidebar = (page: Page) => page.locator("nav[data-sidebar]");

test("turns Guest mode on away from the chat sites", async ({
  context,
  page,
}) => {
  await open(page);
  const popup = await openPopup(context);

  const sites = popup.getByRole("region", { name: "Guest mode works on" });
  await expect(sites.getByRole("listitem")).toHaveText([
    /ChatGPT\s*Working/,
    /Claude\s*Working/,
    /Gemini\s*Working/,
  ]);

  await popup.getByRole("button", { name: "Turn on guest mode" }).click();
  await expect(popup.getByText("Guest mode is on")).toBeVisible();
  // Only the status and Exit while it's on.
  await expect(popup.getByRole("button")).toHaveText(["Exit guest mode"]);
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
});

test("turns on from the keyboard and keeps the open chat", async ({
  context,
  page,
}) => {
  await open(page);
  const popup = await openPopup(context, `${MOCK_ORIGIN}/c/c-old-today`);
  await expect(popup.getByText("chat.curtain.test")).toBeVisible();

  const toggle = popup.getByRole("switch", { name: "Guest mode" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await popup.keyboard.press("Tab");
  await expect(popup.getByRole("button", { name: "Settings" })).toBeFocused();
  await popup.keyboard.press("Tab");
  await expect(toggle).toBeFocused();
  await popup.keyboard.press("Space");

  await expect(popup.getByText("Since")).toContainText("1 chat this session");
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();
  await expect(sidebar(page).getByText("Tax questions")).toBeHidden();
});

test("exits straight away without a PIN", async ({ context, page }) => {
  await open(page);
  const popup = await openPopup(context);
  await popup.getByRole("button", { name: "Turn on guest mode" }).click();
  await popup.getByRole("button", { name: "Exit guest mode" }).click();
  await expect(
    popup.getByRole("button", { name: "Turn on guest mode" }),
  ).toBeVisible();
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();
});

test("asks for the PIN to exit", async ({ context, page }) => {
  await setPin(context, "1234");
  await open(page);
  const popup = await openPopup(context);
  await popup.getByRole("button", { name: "Turn on guest mode" }).click();

  const exit = popup.getByRole("button", { name: "Exit guest mode" });
  await exit.focus();
  await popup.keyboard.press("Enter");
  const dialog = popup.getByRole("dialog", { name: "Enter your PIN" });
  await expect(dialog.getByRole("textbox", { name: "Digit 1" })).toBeFocused();

  // Back leaves Guest mode on.
  await popup.getByRole("button", { name: "Back" }).click();
  await expect(popup.getByText("Guest mode is on")).toBeVisible();

  await popup.getByRole("button", { name: "Exit guest mode" }).click();
  await popup.keyboard.type("9999");
  await expect(dialog.getByRole("alert")).toHaveText(
    "That's not it. 4 tries left.",
  );
  await popup.keyboard.type("1234");
  await expect(
    popup.getByRole("button", { name: "Turn on guest mode" }),
  ).toBeVisible();
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();
});
