import { installBridge } from "@/engine";
import { MATCH_PATTERNS } from "@/sites";
import { defineContentScript } from "wxt/utils/define-content-script";

/**
 * The data bridge, in the page's own script environment. It has no access to
 * the extension and only reads responses the site already fetched.
 */
export default defineContentScript({
  matches: [...MATCH_PATTERNS],
  // Before the site's own scripts, so its first requests are seen too.
  runAt: "document_start",
  world: "MAIN",
  main() {
    installBridge();
  },
});
