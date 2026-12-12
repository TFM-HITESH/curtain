/**
 * `pnpm size` checks the production build against a size budget.
 *
 * Curtain's content script loads on every page of three busy chat apps, so
 * it's held to a tight limit; the rest of the extension has a looser one.
 * Each limit leaves room to grow. Raising one should be a deliberate choice
 * in a pull request, not something that happens unnoticed.
 */
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const build = new URL("../.output/chrome-mv3/", import.meta.url).pathname;
const KB = 1000;

/** Files, or the whole build (""), and their limits in bytes. */
const BUDGET: readonly (readonly [path: string, limit: number])[] = [
  ["content-scripts/content.js", 58 * KB],
  ["content-scripts/bridge.js", 4 * KB],
  ["background.js", 16 * KB],
  // The message files count here: each language adds about 15 kB.
  ["", 195 * KB],
];

function size(path: string): number {
  const stats = statSync(path);
  if (!stats.isDirectory()) return stats.size;
  return readdirSync(path).reduce(
    (total, name) => total + size(join(path, name)),
    0,
  );
}

const kb = (bytes: number) => `${(bytes / KB).toFixed(1)} kB`;

let over = false;
for (const [path, limit] of BUDGET) {
  let actual: number;
  try {
    actual = size(join(build, path));
  } catch {
    console.error(`Missing ${path || "build"}. Run \`pnpm build\` first.`);
    process.exit(1);
  }
  const ok = actual <= limit;
  over ||= !ok;
  const name = path || "whole extension";
  console.log(
    `${ok ? "ok  " : "OVER"}  ${name.padEnd(28)} ${kb(actual).padStart(9)} of ${kb(limit)}`,
  );
}

if (over) {
  console.error(
    "\nThe build is over budget. Make it smaller, or raise the limit in tests/size.ts and explain why in the pull request.",
  );
  process.exit(1);
}
