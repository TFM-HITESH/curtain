import { MOCK_ORIGIN } from "../../e2e/mock/origin.ts";
import type { Recipe } from "../capture.ts";

/**
 * The mock chat site from the end-to-end tests. It shows what a recipe looks
 * like, and the end-to-end tests capture it to prove scrubbing works.
 */
export const recipe: Recipe = {
  origin: MOCK_ORIGIN,
  pages: [
    {
      name: "sidebar",
      path: "/",
      ready: "nav[data-sidebar] a[data-chat-row]",
      select: "nav[data-sidebar]",
    },
    {
      name: "account-menu",
      path: "/",
      ready: "[data-account] button",
      select: "[role=menu]",
      prepare: async (page) => {
        await page.locator("[data-account] button").click();
      },
    },
    {
      name: "library",
      path: "/library",
      ready: "[data-file]",
      select: "main",
    },
  ],
  responses: [{ name: "library", url: /\/api\/library$/ }],
};
