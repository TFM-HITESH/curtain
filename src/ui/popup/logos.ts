import chatgptDark from "@/assets/sites/chatgpt-dark.svg";
import chatgptLight from "@/assets/sites/chatgpt-light.svg";
import claude from "@/assets/sites/claude.svg";
import gemini from "@/assets/sites/gemini.svg";
import type { SiteId } from "@/core";
import { h } from "../dom/h";

/**
 * The sites' own icons, bundled with the extension and shown unaltered, only
 * to name each site. ChatGPT's is black or white to suit the theme; the
 * stylesheet shows the one that matches.
 */
export function siteLogo(site: SiteId): HTMLElement {
  const img = (src: string, scheme?: string) =>
    h("img", {
      src,
      alt: "",
      width: 18,
      height: 18,
      "data-logo": scheme ?? true,
    });
  return h(
    "span",
    { "data-logo-box": true },
    site === "chatgpt"
      ? [img(chatgptLight, "light"), img(chatgptDark, "dark")]
      : img(site === "claude" ? claude : gemini),
  );
}
