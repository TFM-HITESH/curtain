import { describe, expect, it } from "vitest";
import { LINKS, rateUrl } from "./links";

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
});
