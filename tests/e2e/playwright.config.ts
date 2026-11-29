import { defineConfig } from "@playwright/test";

const ci = Boolean(process.env["CI"]);

export default defineConfig({
  testDir: ".",
  outputDir: "results",
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [["github"], ["list"]] : "list",
  use: { trace: "retain-on-failure" },
});
