import { describe, expect, it } from "vitest";
import {
  BRIDGE_TAG,
  MAX_TIMES,
  extractTimes,
  isBridgeMessage,
  toMillis,
} from "./protocol";

const MAY_2026 = Date.UTC(2026, 4, 1);

describe("toMillis", () => {
  it("reads seconds, milliseconds and date strings", () => {
    expect(toMillis(MAY_2026 / 1000)).toBe(MAY_2026);
    expect(toMillis(MAY_2026 / 1000 + 0.25)).toBe(MAY_2026 + 250);
    expect(toMillis(MAY_2026)).toBe(MAY_2026);
    expect(toMillis("2026-05-01T00:00:00Z")).toBe(MAY_2026);
  });

  it("rejects anything else", () => {
    for (const value of [0, -5, Number.NaN, Infinity, "", "soon", null, {}]) {
      expect(toMillis(value)).toBeNull();
    }
  });
});

describe("extractTimes", () => {
  it("finds items wherever they sit in the response", () => {
    const json = {
      items: [
        { id: "a", created_at: "2026-05-01T00:00:00Z", title: "x" },
        { id: "b", created_at: MAY_2026 / 1000 },
      ],
      cursor: null,
      nested: { deeper: [{ gizmo: { id: "c", created_at: MAY_2026 } }] },
    };
    expect(extractTimes(json, "id", "created_at")).toEqual(
      expect.arrayContaining([
        ["a", MAY_2026],
        ["b", MAY_2026],
        ["c", MAY_2026],
      ]),
    );
    expect(extractTimes(json, "id", "created_at")).toHaveLength(3);
  });

  it("uses the keys it's given", () => {
    const json = [{ uuid: "a", create_time: MAY_2026 / 1000, id: 7 }];
    expect(extractTimes(json, "uuid", "create_time")).toEqual([
      ["a", MAY_2026],
    ]);
    expect(extractTimes(json, "id", "create_time")).toEqual([]);
  });

  it("skips items without a usable ID or time", () => {
    const json = [
      { id: "", created_at: MAY_2026 },
      { id: "a", created_at: "never" },
      { id: "b" },
      "text",
      42,
      null,
    ];
    expect(extractTimes(json, "id", "created_at")).toEqual([]);
  });

  it("stops at a limit on huge responses", () => {
    const json = Array.from({ length: MAX_TIMES + 10 }, (_, i) => ({
      id: String(i),
      created_at: MAY_2026,
    }));
    expect(extractTimes(json, "id", "created_at")).toHaveLength(MAX_TIMES);
    const wide = Array.from({ length: 200_000 }, () => 1);
    expect(
      extractTimes(
        [...wide, { id: "late", created_at: MAY_2026 }],
        "id",
        "created_at",
      ),
    ).toEqual([]);
  });
});

describe("isBridgeMessage", () => {
  it("recognises only our tag", () => {
    expect(isBridgeMessage({ tag: BRIDGE_TAG, kind: "ready" })).toBe(true);
    expect(isBridgeMessage({ tag: "other" })).toBe(false);
    expect(isBridgeMessage("curtain-bridge")).toBe(false);
    expect(isBridgeMessage(null)).toBe(false);
  });
});
