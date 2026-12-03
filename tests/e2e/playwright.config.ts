import { defineConfig } from "@playwright/test";

const ci = Boolean(process.env["CI"]);

export default defineConfig({
  testDir: ".",
  outputDir: "results",
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  // Each test starts a whole browser; more at once only slows them all down.
  workers: 2,
  reporter: ci ? [["github"], ["list"]] : "list",
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    {
      // Playwright can't drive Firefox's extension pages, so Firefox runs
      // everything that happens on the sites. The popup and welcome page are
      // the same code in both browsers and run on Chromium.
      name: "firefox",
      use: { browserName: "firefox" },
      testMatch: [
        "background.spec.ts",
        "first-turn-on.spec.ts",
        "guest-mode.spec.ts",
        "pin.spec.ts",
        "toolbar.spec.ts",
      ],
    },
  ],
});
