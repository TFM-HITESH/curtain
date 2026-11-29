import { describe, expect, it } from "vitest";
import { fill } from "./format";

describe("fill", () => {
  it("fills known names and leaves the rest", () => {
    expect(fill("{n} of {total}, {n}", { n: "2" })).toBe("2 of {total}, 2");
  });
});
