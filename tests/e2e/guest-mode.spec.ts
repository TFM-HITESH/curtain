import {
  chooseFromMenu,
  expect,
  open,
  sendFirstMessage,
  test,
} from "./fixtures";

const sidebar = (page: import("@playwright/test").Page) =>
  page.locator("nav[data-sidebar]");
const pageSize = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const root = document.documentElement;
    return [root.scrollWidth, root.scrollHeight];
  });

test("shows everything while Guest mode is off", async ({ page }) => {
  await open(page);
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();
  await expect(sidebar(page).getByText("Tax questions")).toBeVisible();
  await expect(sidebar(page).getByText("Work")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guest mode" })).toHaveCount(0);

  await page.getByRole("button", { name: "Account" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Turn on Guest mode" }),
  ).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Log out" })).toBeVisible();
});

test("hides past content and keeps new chats, through a reload", async ({
  page,
}) => {
  await open(page);
  const sizeBefore = await pageSize(page);
  await chooseFromMenu(page, "Turn on Guest mode");

  // Past chats, the project holding only past chats, and empty groups go.
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
  await expect(sidebar(page).getByText("Tax questions")).toBeHidden();
  await expect(sidebar(page).getByText("Work")).toBeHidden();
  await expect(sidebar(page).getByText("Today")).toBeHidden();
  await expect(sidebar(page).getByText("New chat")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guest mode" })).toBeVisible();
  // Nothing Curtain adds makes the page bigger, which can add scrollbars.
  expect(await pageSize(page)).toEqual(sizeBefore);

  await page.getByRole("button", { name: "Account" }).click();
  await expect(page.getByRole("menuitem", { name: "Log out" })).toBeHidden();
  await expect(
    page.getByRole("menuitem", { name: "Exit Guest mode" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // A chat started in Guest mode appears like on a fresh account.
  await sendFirstMessage(page, "Plan a picnic");
  await expect(sidebar(page).getByText("Plan a picnic")).toBeVisible();
  await expect(sidebar(page).getByText("Today")).toBeVisible();

  await page.getByRole("button", { name: "Search chats" }).click();
  const search = page.getByRole("dialog", { name: "Search chats" });
  await expect(
    search.getByRole("option", { name: "Plan a picnic" }),
  ).toBeVisible();
  await expect(search.getByRole("option", { name: "Trip plans" })).toBeHidden();
  await page.keyboard.press("Escape");

  await page.reload();
  await expect(sidebar(page).getByText("Plan a picnic")).toBeVisible();
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
  await expect(page.getByRole("button", { name: "Guest mode" })).toBeVisible();
});

test("covers a past chat and blocked pages", async ({ page }) => {
  await open(page);
  await chooseFromMenu(page, "Turn on Guest mode");
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();

  await open(page, "/c/c-old-yesterday");
  await expect(
    page.getByRole("heading", { name: "This chat is hidden" }),
  ).toBeVisible();
  await expect(
    page.getByText("An earlier message in Tax questions"),
  ).toBeHidden();
  await expect(page).toHaveTitle("Mock Chat");

  // A blocked page isn't a chat, so the cover says so.
  await open(page, "/archive");
  await expect(
    page.getByRole("heading", { name: "This page is hidden" }),
  ).toBeVisible();
  await expect(page.getByText("Every chat you archived.")).toBeHidden();

  await page.getByRole("button", { name: "New chat" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: "What can I help with?" }),
  ).toBeVisible();
});

test("keeps the chat that was open when Guest mode turned on", async ({
  page,
}) => {
  await open(page, "/c/c-old-today");
  await chooseFromMenu(page, "Turn on Guest mode");
  await expect(sidebar(page).getByText("Tax questions")).toBeHidden();
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();
  await expect(
    page.getByText("An earlier message in Trip plans"),
  ).toBeVisible();
});

test("shows library files added in the session, from the site's own data", async ({
  page,
}) => {
  await open(page);
  await chooseFromMenu(page, "Turn on Guest mode");
  await open(page, "/library");
  await expect(page.getByText("old-notes.pdf")).toBeHidden();

  await page.getByRole("button", { name: "Upload a file" }).click();
  await expect(page.getByText(/^upload-/)).toBeVisible();
  await expect(page.getByText("old-notes.pdf")).toBeHidden();
});

test("brings everything back on exit, in every tab", async ({
  page,
  context,
}) => {
  await open(page);
  const other = await context.newPage();
  await open(other, "/c/c-old-today");

  await chooseFromMenu(page, "Turn on Guest mode");
  await expect(sidebar(other).getByText("Tax questions")).toBeHidden();

  await page.getByRole("button", { name: "Guest mode" }).click();
  await page.getByRole("button", { name: "Exit Guest mode" }).click();

  for (const tab of [page, other]) {
    await expect(sidebar(tab).getByText("Tax questions")).toBeVisible();
    await expect(sidebar(tab).getByText("Work")).toBeVisible();
    await expect(tab.getByRole("button", { name: "Guest mode" })).toHaveCount(
      0,
    );
  }
});

test("turns off from the account menu too", async ({ page }) => {
  await open(page);
  await chooseFromMenu(page, "Turn on Guest mode");
  await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
  await chooseFromMenu(page, "Exit Guest mode");
  await expect(sidebar(page).getByText("Trip plans")).toBeVisible();
});

test.describe("with motion", () => {
  test.use({ motion: "no-preference" });

  test("collapses what leaves, and grows it back on exit", async ({ page }) => {
    await open(page);
    // Notes the text of everything that moves.
    await page.evaluate(() => {
      const moved: string[] = [];
      Object.assign(window, { moved });
      new MutationObserver((records) => {
        for (const record of records) {
          const target = record.target as Element;
          if (target.hasAttribute("data-curtain-moving"))
            moved.push(target.textContent.trim());
        }
      }).observe(document.body, {
        attributes: true,
        attributeFilter: ["data-curtain-moving"],
        subtree: true,
      });
    });
    const moved = () =>
      page.evaluate(() =>
        (window as unknown as { moved: string[] }).moved.splice(0),
      );
    const stillMoving = page.locator("[data-curtain-moving]");

    await chooseFromMenu(page, "Turn on Guest mode");
    await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
    await expect(stillMoving).toHaveCount(0);
    const leaving = await moved();
    expect(leaving.some((text) => text.includes("Trip plans"))).toBe(true);
    expect(leaving.some((text) => text.includes("New chat"))).toBe(false);

    await chooseFromMenu(page, "Exit Guest mode");
    await expect(sidebar(page).getByText("Trip plans")).toBeVisible();
    await expect(stillMoving).toHaveCount(0);
    expect((await moved()).some((text) => text.includes("Trip plans"))).toBe(
      true,
    );
  });

  test("says so, and exits from the notice", async ({ page }) => {
    await open(page);
    await chooseFromMenu(page, "Turn on Guest mode");
    await expect(sidebar(page).getByText("Trip plans")).toBeHidden();

    const notice = page.locator("[data-curtain-toast]");
    await expect(notice).toHaveText(
      /Guest mode is on\. Past chats are hidden\./,
    );
    await notice.getByRole("button", { name: "Exit" }).click();
    await expect(notice).toHaveCount(0);
    await expect(sidebar(page).getByText("Trip plans")).toBeVisible();

    // A page loaded in Guest mode doesn't announce it again.
    await chooseFromMenu(page, "Turn on Guest mode");
    await page.reload();
    await expect(sidebar(page).getByText("Trip plans")).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Guest mode" }),
    ).toBeVisible();
    await expect(notice).toHaveCount(0);
  });
});
