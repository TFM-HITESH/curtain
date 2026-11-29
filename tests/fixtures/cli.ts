/**
 * `pnpm fixtures:capture <site>` saves fresh fixtures for a site from your
 * own test account. It opens a browser with a profile kept just for this, so
 * you sign in once and later runs reuse it.
 */
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { chromium } from "@playwright/test";
import { capture, type Recipe } from "./capture.ts";

const site = process.argv[2];
if (!site || !/^[a-z]+$/.test(site)) {
  console.error("Usage: pnpm fixtures:capture <site>, for example chatgpt");
  process.exit(1);
}

const recipeFile = new URL(`recipes/${site}.ts`, import.meta.url);
if (!existsSync(recipeFile)) {
  console.error(
    `There's no capture recipe for "${site}" in tests/fixtures/recipes.`,
  );
  process.exit(1);
}
const { recipe } = (await import(recipeFile.href)) as { recipe: Recipe };
const root = new URL("../../", import.meta.url);
const profile = new URL(`tests/fixtures/.profiles/${site}`, root).pathname;
const outDir = new URL(`src/sites/${site}/fixtures`, root).pathname;

const context = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  headless: false,
  viewport: { width: 1280, height: 900 },
});
const page = context.pages()[0] ?? (await context.newPage());
await page.goto(recipe.origin);

const terminal = createInterface({
  input: process.stdin,
  output: process.stdout,
});
await terminal.question(
  `\nSign in to your ${site} TEST account in the browser window (never a personal one).\nThen press Enter to capture. `,
);
terminal.close();

try {
  const files = await capture(context, recipe, outDir);
  console.log(`\nSaved, with every piece of text replaced by placeholders:`);
  for (const file of files) console.log(`  ${file}`);
  console.log("\nRead through the diff before committing.");
} finally {
  await context.close();
}
