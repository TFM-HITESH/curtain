# Contributing to Curtain

Thanks for helping. Curtain depends on contributors: ChatGPT, Claude and Gemini change often, and every report and fix keeps Guest mode working for everyone.

## Ways to help

- **Report a site change.** If something hidden shows up, or a page looks broken in Guest mode, open an issue with the [site change form](https://github.com/TFM-HITESH/curtain/issues/new?template=site-change.yml).
- **Pick up an issue.** Issues labelled [`good first issue`](https://github.com/TFM-HITESH/curtain/labels/good%20first%20issue) are scoped for newcomers, and [`help wanted`](https://github.com/TFM-HITESH/curtain/labels/help%20wanted) marks work where help is especially welcome. Comment on an issue before starting, so nobody duplicates effort. The [milestones](https://github.com/TFM-HITESH/curtain/milestones) show what's planned for each release.
- **Improve the docs**, or help others in [Discussions](https://github.com/TFM-HITESH/curtain/discussions).

Please follow the [code of conduct](CODE_OF_CONDUCT.md) in all project spaces. Report security vulnerabilities privately, as described in the [security policy](SECURITY.md).

## Development setup

You need [Node.js](https://nodejs.org) 24 (see `.nvmrc`) and [pnpm](https://pnpm.io), which [Corepack](https://nodejs.org/api/corepack.html) installs at the pinned version.

```sh
git clone https://github.com/TFM-HITESH/curtain.git
cd curtain
corepack enable
pnpm install
pnpm dev
```

`pnpm dev` builds the extension and opens Chrome with it loaded, rebuilding as you edit. For Firefox, use `pnpm dev -b firefox`.

| Command                        | What it does                                         |
| ------------------------------ | ---------------------------------------------------- |
| `pnpm dev`                     | Run the extension in a development browser           |
| `pnpm build`                   | Build the production extension into `.output/`       |
| `pnpm size`                    | Check the build against its size budget              |
| `pnpm build:firefox`           | Build the Firefox version                            |
| `pnpm lint:firefox`            | Check the Firefox build the way Firefox Add-ons does |
| `pnpm test`                    | Run the unit tests                                   |
| `pnpm test:e2e`                | Run the end-to-end tests against the mock chat site  |
| `pnpm fixtures:capture <site>` | Save fresh, scrubbed fixtures from a test account    |
| `pnpm lint`                    | Lint, including architecture rules                   |
| `pnpm typecheck`               | Type check                                           |
| `pnpm format`                  | Format all files                                     |
| `pnpm check`                   | Lint, format, types, unit tests, build and size      |

## Project structure

```
src/
├── core/         Pure logic: what's visible, session rules, PIN, state. No DOM or browser APIs.
├── platform/     Thin wrappers around browser APIs.
├── engine/       Site-agnostic page machinery: hiding, observing, menus, covers.
├── ui/           Curtain's own interface: in-page components and extension pages.
├── sites/        One folder per supported site, describing it as data.
└── entrypoints/  Extension entry points that wire everything together.
tests/e2e/        End-to-end tests and the mock chat site they run against.
tests/fixtures/   Tooling that captures and scrubs site fixtures.
```

Modules depend only inward (`core` → `platform` → `engine` → `ui` → `entrypoints`), and sites never import each other. Other modules are imported only through their alias, such as `@/core`. ESLint enforces these rules, so `pnpm lint` tells you if an import crosses a boundary.

The end-to-end tests load the built extension into Chromium and Firefox and drive a small fake chat app in `tests/e2e/mock/`, so they need no accounts and make no network requests. The first time, install the browsers with `pnpm exec playwright install chromium firefox`. Playwright can't drive Firefox's extension pages, so Firefox runs the tests that happen on the sites, and the popup and welcome page tests run on Chromium. Add `--project=chromium` or `--project=firefox` to run one browser. The fake app has the same kinds of lists, menus and pages as the real sites; when the engine learns something new, the mock usually needs a matching piece.

A few principles guide every change:

- **Fail closed.** If Curtain can't tell whether something belongs to the current session, it stays hidden.
- **Never break the host site.** Errors are contained; the site must stay usable.
- **Stable hooks only.** Sites are described with URLs, `data-*` attributes and ARIA roles, never generated class names or visible text.
- **No network, no dependencies.** Curtain makes no network requests and ships no runtime dependencies.

## Commits and pull requests

1. Fork the repository and create a branch from `main`.
2. Make focused changes with tests. Run `pnpm check` before pushing.
3. Open a pull request using the template and link the issue it resolves.

Pull request titles follow [Conventional Commits](https://www.conventionalcommits.org), because each pull request is squashed into one commit on `main` and its title becomes the commit message and the changelog entry:

```
feat(popup): show the number of chats in this session
fix(claude): keep starred chats hidden in Guest mode
docs: explain how to refresh site fixtures
```

Use the site or area as the scope when it helps (`chatgpt`, `claude`, `gemini`, `engine`, `popup`). A CI check enforces the format. Commits on `main` must be signed, and GitHub signs squash merges automatically.

Every pull request runs lint, formatting, type checks, tests, a build, the end-to-end tests, CodeQL and, for workflow changes, zizmor. All checks must pass before merging.

## Refreshing site fixtures

Each site definition is tested against saved snapshots of the real site, kept in `src/sites/<site>/fixtures/`. When a site changes, refreshing them shows exactly what broke.

1. Make a **test account** on the site with only placeholder chats. Never use your personal account.
2. Run `pnpm fixtures:capture chatgpt` (or `claude`, `gemini`). A browser opens with a profile kept just for this; sign in to the test account the first time, then press Enter in the terminal.
3. The script visits the pages in `tests/fixtures/recipes/<site>.ts` and saves the parts site definitions need. Before anything is written, every piece of text becomes a placeholder like `Text 4`. Only structure, IDs, links and times are kept, and anything that still looks like text stops the capture.
4. Run `pnpm test`. A failing site test points at the selector or ID pattern that no longer matches, usually one line in `src/sites/<site>/definition.ts`.
5. Read through the fixture diff before committing. CI checks every fixture again and fails if real-looking text slips in.

## Privacy in contributions

Never include real chat titles, chat content or personal data in issues, screenshots, test fixtures or commits. Use test accounts with placeholder content.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
