import type { Page } from "@playwright/test";
import { chooseFromMenu, expect, open, setPin, test } from "./fixtures.ts";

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

test.beforeEach(async ({ context, page }) => {
  await setPin(context, "1234");
  await open(page);
  await chooseFromMenu(page, "Turn on Guest mode");
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
});

test("asks for the PIN to exit, in a frame the site can't read", async ({
  page,
  context,
  browserName,
}) => {
  await chooseFromMenu(page, "Exit Guest mode");
  await expect(
    dialog(page).getByRole("heading", { name: "Exit Guest mode" }),
  ).toBeVisible();

  // The frame's document is closed to the page. On Chromium its address
  // also changes each session, so sites can't probe for it; Firefox gives
  // every install its own random address already.
  const src = (await frame(page).getAttribute("src")) ?? "";
  if (browserName === "chromium") {
    const worker = context.serviceWorkers()[0];
    expect(src).toMatch(/^chrome-extension:\/\//);
    expect(new URL(src).host).not.toBe(new URL(worker?.url() ?? "").host);
  } else {
    expect(src).toMatch(/^moz-extension:\/\//);
  }
  expect(
    await frame(page).evaluate(
      (node) => (node as HTMLIFrameElement).contentDocument,
    ),
  ).toBeNull();

  await typePin(page, "9999");
  await expect(dialog(page).getByRole("alert")).toHaveText(
    "That's not it. 4 tries left.",
  );
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();

  await typePin(page, "1234");
  await expect(frame(page)).toHaveCount(0);
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guest mode" })).toHaveCount(0);
});

test("cancelling keeps Guest mode on and gives focus back", async ({
  page,
}) => {
  const pill = page.getByRole("button", { name: "Guest mode" });
  await pill.click();
  await page.getByRole("button", { name: "Exit Guest mode" }).click();
  await expect(dialog(page)).toBeVisible();

  // Focus stays in the dialog.
  for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
  await expect(frame(page)).toBeFocused();

  // Escape removes the frame as the key goes down, so the key-up lands on
  // the page; pressing it as one action would wait on the gone frame.
  await page.keyboard.down("Escape");
  await expect(frame(page)).toHaveCount(0);
  await page.keyboard.up("Escape");
  await expect(frame(page)).toHaveCount(0);
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
  await expect(pill).toBeFocused();
});

test("shows one past chat after the PIN", async ({ page }) => {
  await open(page, "/c/c-old-yesterday");
  await page.getByRole("button", { name: "Show this chat" }).click();
  await expect(
    dialog(page).getByRole("heading", { name: "Show this chat" }),
  ).toBeVisible();
  await typePin(page, "1234");

  await expect(frame(page)).toHaveCount(0);
  await expect(
    page.getByText("An earlier message in Tax questions"),
  ).toBeVisible();
  await expect(sidebar(page).getByText("Tax questions")).toBeVisible();
  // Everything else from before stays hidden.
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
});

test("takes the site's colours in dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await chooseFromMenu(page, "Exit Guest mode");
  const box = dialog(page);
  await expect(box).toBeVisible();
  await expect(box).toHaveCSS("background-color", "rgb(33, 33, 33)");
  await expect(box).toHaveCSS("color", "rgb(236, 236, 236)");
});
