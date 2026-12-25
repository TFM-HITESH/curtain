import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import {
  chooseFromMenu,
  expect,
  open,
  openPopup,
  setPin,
  test,
  writeState,
} from "./fixtures.ts";
import { MOCK_ORIGIN } from "./mock/origin.ts";

/**
 * Automated accessibility checks on Curtain's own pages, against WCAG 2.2
 * level AA, in light and dark. They catch missing names, contrast and
 * structure problems; keyboard use is covered by the other tests.
 */

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Screens ease in, and text partway through a fade is paler than it ends up. */
async function settled(page: Page) {
  await page.waitForFunction(
    () =>
      !document.querySelector("[inert]") &&
      document
        .getAnimations()
        .every(
          (animation) =>
            animation.playState !== "running" ||
            animation.effect?.getComputedTiming().iterations === Infinity,
        ),
  );
}

async function check(page: Page, include?: string) {
  await settled(page);
  let builder = new AxeBuilder({ page }).withTags(WCAG);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  const summary = violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    targets: violation.nodes.map((node) => node.target.join(" ")),
  }));
  expect(summary).toEqual([]);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`in ${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test("popup screens", async ({ context }) => {
      // Many screens, each checked in full.
      test.setTimeout(60_000);
      await writeState(context, {
        marks: { chatgpt: ["a", "b"], claude: [], gemini: [] },
        health: {
          chatgpt: { missing: ["sidebar"], failures: [], checkedAt: 1 },
          claude: { missing: [], failures: [], checkedAt: 1 },
          gemini: { missing: [], failures: [], checkedAt: 1 },
        },
      });

      const away = await openPopup(context);
      await expect(away.getByText("Guest mode works on")).toBeVisible();
      await check(away);
      await away.getByRole("button", { name: "More" }).click();
      await check(away);
      await away.close();

      const popup = await openPopup(context, `${MOCK_ORIGIN}/`);
      await expect(popup.getByText("ChatGPT changed recently")).toBeVisible();
      await check(popup);

      await popup
        .getByRole("button", { name: /^Chats shown in Guest mode/ })
        .click();
      await check(popup);
      await popup.getByRole("button", { name: "Back" }).click();

      await popup.getByRole("button", { name: "Report this" }).click();
      await check(popup);
      await popup.getByRole("button", { name: "Back" }).click();

      await popup.getByRole("button", { name: "Settings" }).click();
      await check(popup);
      await popup.getByRole("button", { name: "Set a PIN" }).click();
      await check(popup);
      await popup.keyboard.type("1234");
      await popup.keyboard.type("1234");
      await expect(
        popup.getByRole("button", { name: "Change PIN" }),
      ).toBeVisible();
      await popup.getByRole("button", { name: "Back" }).click();

      await popup
        .getByRole("switch", { name: "Guest mode", exact: true })
        .click();
      await expect(
        popup.getByText("Guest mode is on", { exact: true }),
      ).toBeVisible();
      await check(popup);
      await popup.getByRole("button", { name: "Exit Guest mode" }).click();
      await popup.keyboard.type("99");
      await check(popup);
    });

    test("PIN dialog inside a site", async ({ context, page }) => {
      await setPin(context, "1234");
      await open(page);
      await chooseFromMenu(page, "Turn on Guest mode");
      await chooseFromMenu(page, "Exit Guest mode");
      await expect(
        page.frameLocator("iframe[data-curtain-pin-frame]").getByRole("dialog"),
      ).toBeVisible();
      await check(page, "iframe[data-curtain-pin-frame]");
    });
  });

  test.describe(`welcome page in ${scheme} mode`, () => {
    test.use({ colorScheme: scheme, keepWelcome: true });

    test("every step", async ({ welcome }) => {
      await welcome.bringToFront();
      await expect(welcome.getByRole("progressbar")).toBeVisible();
      await check(welcome);
      await welcome.getByRole("button", { name: "Get started" }).click();
      await check(welcome);
      await welcome.getByRole("button", { name: "Continue" }).click();
      await expect(
        welcome.getByRole("textbox", { name: "Digit 1" }),
      ).toBeFocused();
      await check(welcome);
      await welcome.getByRole("button", { name: "Skip for now" }).click();
      await check(welcome);
    });
  });
}

test("the popup can be used entirely from the keyboard", async ({
  context,
}) => {
  const popup = await openPopup(context, `${MOCK_ORIGIN}/`);
  const settings = popup.getByRole("button", { name: "Settings" });

  await popup.keyboard.press("Tab");
  await expect(settings).toBeFocused();
  await popup.keyboard.press("Enter");
  // A new screen is announced by its title.
  await expect(popup.getByRole("heading", { name: "Settings" })).toBeFocused();

  // Back sits just before the title.
  await popup.keyboard.press("Shift+Tab");
  await expect(popup.getByRole("button", { name: "Back" })).toBeFocused();
  await popup.keyboard.press("Enter");
  await expect(settings).toBeFocused();

  // The ⓘ explanation shows on focus and hides with Escape.
  await popup
    .getByRole("button", { name: /^Chats shown in Guest mode/ })
    .press("Enter");
  const info = popup.getByRole("button", { name: "What's this?" });
  await info.focus();
  await expect(popup.getByRole("tooltip")).toHaveCSS("opacity", "1");
  await popup.keyboard.press("Escape");
  await expect(popup.getByRole("tooltip")).toHaveCSS("opacity", "0");
});
