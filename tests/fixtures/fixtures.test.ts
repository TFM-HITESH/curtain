// @vitest-environment happy-dom
// @vitest-environment-options {"url": "https://chat.example/c/1"}
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { htmlProblems, jsonProblems } from "./check.ts";
import { PAGE_RULES, scrubJson, scrubPage } from "./scrub.ts";

function scrub(html: string, textAttributes: string[] = []) {
  document.body.innerHTML = html;
  return scrubPage({
    selector: "body > *",
    textAttributes,
    rules: PAGE_RULES,
    known: [],
  });
}

function parse(html: string): Element {
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content.firstElementChild;
  if (!root) throw new Error("Empty HTML");
  return root;
}

const SIDEBAR = `
  <nav aria-label="Home" class="sidebar x1" style="color:red" data-app-navigation-rail>
    <!-- build 1234 -->
    <script>window.secret = 1</script>
    <img src="https://cdn.example/avatar/jane.png" alt="Jane Doe">
    <div role="listitem" data-sidebar-chatgpt-conversation-key="chatgpt:conversation:69a1b2c3-0000-8000-8000-000000000001">
      <a href="/c/69a1b2c3-0000-8000-8000-000000000001?model=x#top" data-interactive-row-link title="Trip plans">Trip plans</a>
    </div>
    <div role="listitem" data-app-action-sidebar-project-id="g-p-abc" data-app-action-sidebar-project-label="Work stuff" data-extra="Work stuff">
      <span>Work stuff</span>
      <a href="https://elsewhere.example/share">Shared</a>
    </div>
    <button aria-haspopup="menu" aria-controls="radix-:r1:" aria-expanded="false">jane@example.com</button>
    <svg width="16" height="16"><use href="/cdn/icons-ab12.svg#codex-icon-settings"></use><path d="M0 0h1"></path></svg>
  </nav>`;

describe("scrubPage", () => {
  const { html, known } = scrub(SIDEBAR);
  const root = parse(html ?? "");

  it("replaces every piece of text with a placeholder", () => {
    expect(html).not.toMatch(/Trip plans|Work stuff|Jane|jane@|Shared|Home/);
    expect(root.querySelector("a")?.textContent).toBe("Text 1");
    expect(root.querySelector("a")?.hasAttribute("title")).toBe(false);
    expect(root.getAttribute("aria-label")).toMatch(/^Text \d+$/);
    expect(known).toContainEqual(["Trip plans", "Text 1"]);
  });

  it("keeps the structure and hooks that site definitions rely on", () => {
    expect(root.hasAttribute("data-app-navigation-rail")).toBe(true);
    expect(
      root
        .querySelector("[role=listitem]")
        ?.getAttribute("data-sidebar-chatgpt-conversation-key"),
    ).toBe("chatgpt:conversation:69a1b2c3-0000-8000-8000-000000000001");
    expect(root.querySelector("a")?.getAttribute("href")).toBe(
      "/c/69a1b2c3-0000-8000-8000-000000000001#top",
    );
    expect(root.querySelector("button")?.getAttribute("aria-controls")).toBe(
      "radix-:r1:",
    );
    expect(root.querySelector("use")?.getAttribute("href")).toBe(
      "/cdn/icons-ab12.svg#codex-icon-settings",
    );
    expect(
      root
        .querySelector("[data-app-action-sidebar-project-id]")
        ?.getAttribute("data-app-action-sidebar-project-id"),
    ).toBe("g-p-abc");
  });

  it("replaces text held in attributes, consistently", () => {
    const project = root.querySelector("[data-app-action-sidebar-project-id]");
    const name = project?.querySelector("span")?.textContent;
    expect(project?.getAttribute("data-app-action-sidebar-project-label")).toBe(
      name,
    );
    expect(project?.getAttribute("data-extra")).toBe(name);
  });

  it("drops code, media, comments, styles and links elsewhere", () => {
    expect(html).not.toMatch(
      /script|secret|img|avatar|class=|style=|<!--|elsewhere| d=/,
    );
  });

  it("passes its own check", () => {
    expect(htmlProblems(root)).toEqual([]);
  });

  it("scrubs extra attributes a site uses for text", () => {
    const result = scrub('<div data-x="hello">Hi</div>', ["data-x"]);
    expect(result.html).toBe('<div data-x="Text 2">Text 1</div>');
  });

  it("scrubs ID lists that hold text, and odd links", () => {
    const result = scrub(
      '<div aria-labelledby="a b" aria-describedby="jane@example.com"><a href="http://[bad">x</a></div>',
    );
    expect(result.html).toBe(
      '<div aria-labelledby="a b" aria-describedby="Text 2"><a>Text 1</a></div>',
    );
  });

  it("returns nothing when the selector matches nothing", () => {
    document.body.innerHTML = "";
    expect(
      scrubPage({
        selector: "nav",
        textAttributes: [],
        rules: PAGE_RULES,
        known: [],
      }).html,
    ).toBeNull();
  });
});

describe("scrubJson", () => {
  it("keeps IDs, kinds and times, and replaces everything else", () => {
    const known = new Map([["Trip plans", "Text 1"]]);
    const scrubbed = scrubJson(
      {
        items: [
          {
            id: "69a1b2c3-0000-8000-8000-000000000001",
            title: "Trip plans",
            created_at: "2026-11-01T10:00:00Z",
            update_time: 1795946400.5,
            gizmo_type: "snorlax",
            owner: {
              display_name: "Jane",
              email: "jane@example.com",
              avatar_url: "https://x/y.png",
            },
            tags: ["work", "travel"],
            is_archived: false,
            slug: "trip-plans",
            note_id: "has a space",
          },
        ],
        cursor: null,
        "Free text key": 1,
        "": "",
      },
      known,
    );
    expect(scrubbed).toEqual({
      items: [
        {
          id: "69a1b2c3-0000-8000-8000-000000000001",
          title: "Text 1",
          created_at: "2026-11-01T10:00:00Z",
          update_time: 1795946400.5,
          gizmo_type: "snorlax",
          owner: {
            display_name: "Text 2",
            email: "Text 3",
            avatar_url: "Text 4",
          },
          tags: ["Text 5", "Text 6"],
          is_archived: false,
          slug: "Text 7",
          note_id: "Text 8",
        },
      ],
      cursor: null,
      "Text 9": 1,
      "Text 10": "",
    });
    expect(jsonProblems(scrubbed)).toEqual([]);
  });
});

describe("the checks", () => {
  it("catch real-looking text in HTML", () => {
    const root = parse(`
      <div class="a" data-project-label="Taxes" data-key="two words">
        <p>Dear diary</p><!-- note -->
        <a href="https://evil.example/">Text 1</a>
        <a href="/c/1?q=secret">Text 2</a>
        <span aria-label="Open profile" aria-controls="x y!" data-id="jane@example.com"></span>
        <script></script>
      </div>`);
    expect(htmlProblems(root)).toEqual([
      '<div class="a"> isn\'t an attribute fixtures keep',
      '<div data-project-label="Taxes"> holds text',
      '<div data-key="two words"> holds text',
      '<a href="https://evil.example/"> isn\'t a plain path on the site',
      '<a href="/c/1?q=secret"> isn\'t a plain path on the site',
      '<span aria-label="Open profile"> holds text',
      '<span data-id="jane@example.com"> looks like an email address',
      "<script> shouldn't be in a fixture",
      'text "Dear diary" isn\'t a placeholder',
      "comments shouldn't be in a fixture",
    ]);
  });

  it("catch real-looking text in JSON", () => {
    expect(
      jsonProblems({
        title: "Trip plans",
        id: "two words",
        kind: "chat",
        list: [{ name: "Work" }],
        "a key with spaces": 1,
      }),
    ).toEqual([
      '$.title holds text "Trip plans"',
      '$.id holds text "two words"',
      '$.list[0].name holds text "Work"',
      '$ has the key "a key with spaces", which looks like text',
    ]);
  });
});

describe("committed fixtures", () => {
  // Tests run from the repository root.
  const sites = join(process.cwd(), "src/sites");
  const fixtures = readdirSync(sites, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((site) => {
      const dir = join(sites, site.name, "fixtures");
      try {
        return readdirSync(dir).map((file) => join(dir, file));
      } catch {
        return [];
      }
    });

  it.each(fixtures.map((path) => [relative(process.cwd(), path), path]))(
    "%s holds only placeholders",
    (_name, path) => {
      const content = readFileSync(path, "utf8");
      const problems = path.endsWith(".json")
        ? jsonProblems(JSON.parse(content))
        : htmlProblems(parse(content));
      expect(problems).toEqual([]);
    },
  );

  it("are all HTML or JSON", () => {
    for (const path of fixtures) expect(path).toMatch(/\.(html|json)$/);
  });
});
