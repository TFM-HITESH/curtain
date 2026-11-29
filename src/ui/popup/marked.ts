import { SITE_IDS, type SiteId } from "@/core";
import { h } from "../dom/h";
import { fill } from "../format";
import { SITE_NAMES, type PopupText } from "../strings";
import { siteLogo } from "./logos";
import { confirmLink, infoTip, subHeader } from "./parts";

/**
 * The chats chosen to show in Guest mode, as a count per site. Curtain only
 * stores chat IDs, never titles, so counts are all there is to show.
 */

export interface MarkedActions {
  readonly back: () => void;
  readonly clear: (site: SiteId) => void;
}

export function countText(text: PopupText, count: number): string {
  return count === 1
    ? text.marksOne
    : fill(text.marksMany, { n: String(count) });
}

export function renderMarked(
  counts: Readonly<Record<SiteId, number>>,
  text: PopupText,
  actions: MarkedActions,
): HTMLElement {
  const heading = subHeader(text.shownInGuest, text, actions.back);
  heading
    .querySelector("h1")
    ?.append(
      " ",
      infoTip("curtain-marked-tip", text.whatsThis, text.shownInGuestTip),
    );

  return h(
    "div",
    { "data-screen": "marked" },
    heading,
    h(
      "main",
      { "data-body": true },
      h(
        "ul",
        { "data-marked": true },
        SITE_IDS.map((site) => {
          const count = counts[site];
          return h(
            "li",
            { "data-marked-row": true },
            h(
              "span",
              { "data-site-name": true },
              siteLogo(site),
              SITE_NAMES[site],
            ),
            h(
              "span",
              { "data-muted": true },
              count > 0 ? countText(text, count) : text.marksNone,
            ),
            count > 0
              ? confirmLink(text.clear, text.confirmClearSite, () => {
                  actions.clear(site);
                })
              : h("span"),
          );
        }),
      ),
      h("p", { "data-muted": true }, text.marksNote),
    ),
  );
}
