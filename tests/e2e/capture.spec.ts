import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Window } from "happy-dom";
import { capture } from "../fixtures/capture.ts";
import { htmlProblems, jsonProblems } from "../fixtures/check.ts";
import { recipe } from "../fixtures/recipes/mock.ts";
import { expect, test } from "./fixtures.ts";

test("captures fixtures holding only placeholders", async ({ context }) => {
  const dir = await mkdtemp(join(tmpdir(), "curtain-fixtures-"));
  try {
    const files = await capture(context, recipe, dir);
    expect(files.map((file) => file.slice(dir.length + 1)).sort()).toEqual([
      "account-menu.html",
      "library.html",
      "library.json",
      "sidebar.html",
    ]);

    const read = (name: string) => readFile(join(dir, name), "utf8");
    const sidebar = await read("sidebar.html");
    const json = await read("library.json");
    for (const content of [sidebar, await read("account-menu.html"), json]) {
      expect(content).not.toMatch(
        /Trip plans|Tax questions|Roadmap|Work|old-notes|Settings|Log out/,
      );
    }

    // What site definitions need is still there.
    expect(sidebar).toContain('href="/c/c-old-today"');
    expect(sidebar).toContain('data-project="p-old"');
    expect(json).toContain('"id": "f-old"');
    expect(json).toContain('"created_at": "2025-01-01T00:00:00Z"');

    const window = new Window();
    const template = window.document.createElement("template");
    template.innerHTML = sidebar;
    const root = template.content.firstElementChild as unknown as Element;
    expect(htmlProblems(root)).toEqual([]);
    expect(jsonProblems(JSON.parse(json))).toEqual([]);
    await window.happyDOM.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
