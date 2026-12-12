import { fileURLToPath } from "node:url";
import { defineConfig, type Wxt } from "wxt";
import { TOGGLE_COMMAND } from "./src/platform/commands";
import { MATCH_PATTERNS } from "./src/sites/hosts";
import { MOCK_ORIGIN } from "./tests/e2e/mock/origin";

/**
 * `wxt build --mode e2e` builds the extension for the end-to-end tests. The
 * only difference from the real build is the site registry, which also holds
 * the mock chat site, and the matching host access.
 */
const E2E = "e2e";
const e2eRegistry = fileURLToPath(
  new URL("tests/e2e/mock/registry.ts", import.meta.url),
);
const siteRegistry = /(^@\/sites|\/src\/sites(\/index(\.ts)?)?)$/;

const isE2E = (wxt: Wxt) => wxt.config.mode === E2E;

/**
 * Firefox's settings. The ID is permanent once published: it's how Firefox
 * Add-ons and every install recognise Curtain.
 */
const FIREFOX = {
  gecko: {
    id: "curtain@tfm-hitesh.github.io",
    // The first version, on desktop and Android, that reads the data
    // declaration below. Every supported Firefox release is newer.
    strict_min_version: "142.0",
    // Curtain collects nothing, and new add-ons must say so.
    data_collection_permissions: { required: ["none"] },
  },
};

export default defineConfig({
  srcDir: "src",
  imports: false,
  // Manifest V3 everywhere, Firefox included.
  manifestVersion: 3,
  vite: ({ mode }) => ({
    plugins:
      mode === E2E
        ? [
            {
              name: "curtain:e2e-sites",
              enforce: "pre",
              resolveId(source, importer) {
                if (importer === e2eRegistry || !siteRegistry.test(source))
                  return null;
                return e2eRegistry;
              },
            },
          ]
        : [],
  }),
  hooks: {
    "build:manifestGenerated": (wxt, manifest) => {
      if (!isE2E(wxt)) return;
      const add = (patterns: string[] = []) => [
        ...new Set([...patterns, `${MOCK_ORIGIN}/*`]),
      ];
      manifest.host_permissions = add(
        manifest.host_permissions as string[] | undefined,
      );
      for (const script of manifest.content_scripts ?? []) {
        script.matches = add(script.matches);
      }
      for (const entry of manifest.web_accessible_resources ?? []) {
        if (typeof entry !== "string") entry.matches = add(entry.matches);
      }
    },
  },
  manifest: ({ browser }) => ({
    ...(browser === "firefox" ? { browser_specific_settings: FIREFOX } : {}),
    name: "Guest Mode for ChatGPT, Claude & Gemini",
    short_name: "Curtain",
    description:
      "Hide your chat history while sharing your screen or your device. New chats still work and save.",
    permissions: ["storage"],
    host_permissions: [...MATCH_PATTERNS],
    // The PIN dialog is framed into the sites. A dynamic URL means sites
    // can't probe for it to tell that Curtain is installed.
    web_accessible_resources: [
      {
        resources: ["pin.html"],
        matches: [...MATCH_PATTERNS],
        use_dynamic_url: true,
      },
    ],
    icons: {
      16: "icons/app-16.png",
      32: "icons/app-32.png",
      48: "icons/app-48.png",
      128: "icons/app-128.png",
    },
    // The keys are only a suggestion: people can change them in either
    // browser's shortcut settings.
    commands: {
      [TOGGLE_COMMAND]: {
        suggested_key: { default: "Alt+Shift+G" },
        description: "Turn Guest mode on, or open Curtain while it's on",
      },
    },
    action: {
      default_title: "Curtain",
      default_icon: {
        16: "icons/toolbar-off-light-16.png",
        32: "icons/toolbar-off-light-32.png",
      },
    },
  }),
});
