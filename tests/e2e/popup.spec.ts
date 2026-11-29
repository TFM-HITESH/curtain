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
  await expect(popup.getByRole("button", { name: "More" })).toBeFocused();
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

test("the ⋯ menu works from the keyboard", async ({ context }) => {
  const popup = await openPopup(context);
  const more = popup.getByRole("button", { name: "More" });
  await more.focus();
  await popup.keyboard.press("Enter");
  const menu = popup.getByRole("menu", { name: "More" });
  await expect(menu.getByRole("menuitem")).toHaveText([
    "What's new",
    "Help and FAQ",
    "Welcome tour",
    "Report a problem",
    "Suggest a feature",
    "Source code(opens in a new tab)",
    "Privacy policy(opens in a new tab)",
    "Rate Curtain(opens in a new tab)",
  ]);
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  await popup.keyboard.press("ArrowUp");
  await expect(
    menu.getByRole("menuitem", { name: /Rate Curtain/ }),
  ).toBeFocused();
  await popup.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(more).toBeFocused();
});

test("shows and clears the chats shown in guest mode", async ({ context }) => {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const popup = await openPopup(context, `${MOCK_ORIGIN}/`);
  await worker.evaluate(() =>
    chrome.storage.local.set({
      marks: { chatgpt: ["a", "b"], claude: ["c"], gemini: [] },
    }),
  );
  await popup.reload();

  await popup.getByRole("button", { name: "2 chats on ChatGPT" }).click();
  const rows = popup.getByRole("listitem");
  await expect(rows).toHaveText([
    /ChatGPT\s*2 chats\s*Clear/,
    /Claude\s*1 chat\s*Clear/,
    /Gemini\s*None/,
  ]);
  const clear = rows.first().getByRole("button", { name: "Clear" });
  await clear.click();
  await rows.first().getByRole("button", { name: "Clear them?" }).click();
  await expect(rows.first()).toHaveText(/ChatGPT\s*None/);

  await popup.getByRole("button", { name: "Back" }).click();
  await expect(
    popup.getByRole("button", { name: "None on ChatGPT" }),
  ).toBeVisible();
});

test("hides the menu, footer and marks while Guest mode is on", async ({
  context,
}) => {
  const popup = await openPopup(context, `${MOCK_ORIGIN}/`);
  await expect(popup.getByRole("contentinfo")).toBeVisible();
  await popup.getByRole("switch", { name: "Guest mode" }).click();
  await expect(popup.getByText("Guest mode is on")).toBeVisible();
  await expect(popup.getByRole("button", { name: "More" })).toHaveCount(0);
  await expect(popup.getByRole("contentinfo")).toHaveCount(0);
  await expect(popup.getByText("Shown in guest mode")).toHaveCount(0);
});

/** The extension API used from the worker above. */
declare const chrome: {
  storage: { local: { set(values: object): Promise<void> } };
};

test("reports a problem with only the listed details", async ({ context }) => {
  const popup = await openPopup(context, `${MOCK_ORIGIN}/c/c-old-today`);
  await popup.getByRole("button", { name: "Report a problem" }).click();
  await popup
    .getByRole("radio", { name: "Something that should be hidden is showing" })
    .check();
  await expect(popup.getByRole("radio", { name: "ChatGPT" })).toBeChecked();

  const details = popup.locator("pre");
  await expect(details).toHaveText(
    /^Curtain \S+ · .+ · .+\nSite: ChatGPT\nPage check: .+\nPIN set: no · Pill: on · Sites off: none$/,
  );
  // Nothing from the tab's address goes in.
  await expect(details).not.toContainText("c-old-today");
  await expect(details).not.toContainText("curtain.test");

  const href =
    (await popup
      .getByRole("link", { name: "Open report on GitHub" })
      .getAttribute("href")) ?? "";
  const params = new URL(href).searchParams;
  expect([...params.keys()]).toEqual([
    "template",
    "site",
    "problem",
    "diagnostics",
  ]);
  expect(params.get("diagnostics")).toBe(await details.textContent());
});
