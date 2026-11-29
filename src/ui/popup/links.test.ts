import { describe, expect, it } from "vitest";
import { LINKS, rateUrl, reportUrl } from "./links";

describe("links", () => {
  it("all go to the project's GitHub", () => {
    for (const href of Object.values(LINKS))
      expect(href.startsWith("https://github.com/TFM-HITESH/curtain")).toBe(
        true,
      );
  });

  it("rates on the store page for this extension's ID", () => {
    expect(rateUrl("abc")).toBe(
      "https://chromewebstore.google.com/detail/abc/reviews",
    );
  });

  it("reports a site change with only the site filled in", () => {
    const url = new URL(reportUrl("gemini"));
    expect(Object.fromEntries(url.searchParams)).toEqual({
      template: "site-change.yml",
      site: "Gemini",
    });
  });
});
