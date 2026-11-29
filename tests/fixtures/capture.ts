import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import { Window } from "happy-dom";
import { format } from "prettier";
import { htmlProblems, jsonProblems } from "./check.ts";
import {
  PAGE_RULES,
  scrubJson,
  scrubPage,
  type Placeholders,
} from "./scrub.ts";

/**
 * Saving fixtures from a site. A recipe says which pages to visit, which part
 * of each to keep and which list responses to save. Everything is scrubbed
 * before it's written, and checked again so nothing unscrubbed is written.
 */

export interface PageRecipe {
  /** The fixture's file name, without extension. */
  readonly name: string;
  readonly path: string;
  /** Waits until this appears before capturing. */
  readonly ready: string;
  /** The part of the page to keep. Defaults to `body`. */
  readonly select?: string;
  /** Gets the page into shape first, for example by opening a menu. */
  readonly prepare?: (page: Page) => Promise<void>;
}

export interface ResponseRecipe {
  readonly name: string;
  readonly url: RegExp;
}

export interface Recipe {
  readonly origin: string;
  readonly pages: readonly PageRecipe[];
  readonly responses?: readonly ResponseRecipe[];
  /** Attributes that hold text on this site, beyond the usual ones. */
  readonly textAttributes?: readonly string[];
}

export class UnscrubbedFixtureError extends Error {
  constructor(name: string, problems: readonly string[]) {
    super(
      `The ${name} fixture still holds text after scrubbing, so it wasn't saved:\n${problems.map((problem) => `  - ${problem}`).join("\n")}`,
    );
    this.name = "UnscrubbedFixtureError";
  }
}

/** Checks scrubbed HTML in a fresh document, away from the site. */
function checkHtml(html: string): string[] {
  const window = new Window();
  const template = window.document.createElement("template");
  template.innerHTML = html;
  const root = template.content.firstElementChild as unknown as Element | null;
  const problems = root ? htmlProblems(root) : ["it's empty"];
  void window.happyDOM.close();
  return problems;
}

/** Captures every page and response in the recipe into `outDir`. Returns the files written. */
export async function capture(
  context: BrowserContext,
  recipe: Recipe,
  outDir: string,
): Promise<string[]> {
  const known: Placeholders = new Map();
  const responses = new Map<string, unknown>();
  const page = await context.newPage();
  page.on("response", (response) => {
    const match = recipe.responses?.find((candidate) =>
      candidate.url.test(response.url()),
    );
    if (!match || !response.ok()) return;
    response.json().then(
      (json: unknown) => {
        responses.set(match.name, json);
      },
      () => undefined,
    );
  });

  const files: { name: string; content: string }[] = [];
  for (const recipePage of recipe.pages) {
    await page.goto(new URL(recipePage.path, recipe.origin).href);
    await page.locator(recipePage.ready).first().waitFor();
    await recipePage.prepare?.(page);
    const result = await page.evaluate(scrubPage, {
      selector: recipePage.select ?? "body",
      textAttributes: recipe.textAttributes ?? [],
      rules: PAGE_RULES,
      known: [...known],
    });
    for (const [text, placeholder] of result.known)
      known.set(text, placeholder);
    if (result.html === null) {
      throw new Error(
        `Nothing on ${recipePage.path} matches the selector to keep`,
      );
    }
    const problems = checkHtml(result.html);
    if (problems.length > 0) {
      throw new UnscrubbedFixtureError(recipePage.name, problems);
    }
    files.push({
      name: `${recipePage.name}.html`,
      content: await format(result.html, { parser: "html" }),
    });
  }

  for (const { name } of recipe.responses ?? []) {
    if (!responses.has(name)) {
      throw new Error(`The ${name} response wasn't seen on any page`);
    }
    const scrubbed = scrubJson(responses.get(name), known);
    const problems = jsonProblems(scrubbed);
    if (problems.length > 0) throw new UnscrubbedFixtureError(name, problems);
    files.push({
      name: `${name}.json`,
      content: await format(JSON.stringify(scrubbed), { parser: "json" }),
    });
  }
  await page.close();

  await mkdir(outDir, { recursive: true });
  const written: string[] = [];
  for (const file of files) {
    const path = join(outDir, file.name);
    await writeFile(path, file.content);
    written.push(path);
  }
  return written;
}
