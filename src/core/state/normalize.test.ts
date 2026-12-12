import { describe, expect, it } from "vitest";
import {
  normalizeGuest,
  normalizeHealth,
  normalizeIds,
  normalizeLockout,
  normalizeMarks,
  normalizePin,
  normalizePrefs,
  normalizeState,
  normalizeValue,
} from "./normalize";
import {
  defaultPrefs,
  SCHEMA_VERSION,
  createGuestState,
  defaultState,
  emptyHealth,
} from "./schema";

const NOW = 1_800_000_000_000;

describe("normalizeIds", () => {
  it("keeps valid IDs in order and drops duplicates", () => {
    expect(normalizeIds(["a", "b", "a", "c"])).toEqual(["a", "b", "c"]);
  });

  it("drops anything that isn't a usable ID", () => {
    expect(normalizeIds(["ok", "", 7, null, {}, "x".repeat(257)])).toEqual([
      "ok",
    ]);
  });

  it("accepts IDs up to 256 characters", () => {
    const id = "x".repeat(256);
    expect(normalizeIds([id])).toEqual([id]);
  });

  it("returns an empty list for non-arrays", () => {
    expect(normalizeIds("abc")).toEqual([]);
    expect(normalizeIds(undefined)).toEqual([]);
  });
});

describe("normalizeGuest", () => {
  it("treats a missing record as Guest mode off", () => {
    expect(normalizeGuest(undefined, NOW)).toBeNull();
    expect(normalizeGuest(null, NOW)).toBeNull();
  });

  it("keeps a valid session", () => {
    const guest = {
      startedAt: 1_700_000_000_000,
      skewMs: -1500,
      session: {
        chatgpt: {
          chats: ["c1"],
          projects: ["p1"],
          items: ["i1"],
          revealed: ["r1"],
        },
        claude: { chats: [], projects: [], items: [], revealed: [] },
        gemini: { chats: ["g1"], projects: [], items: [], revealed: [] },
      },
    };
    expect(normalizeGuest(guest, NOW)).toEqual(guest);
  });

  it("fills in missing sites and sets", () => {
    const guest = normalizeGuest(
      { startedAt: 1_700_000_000_000, session: { chatgpt: { chats: ["c1"] } } },
      NOW,
    );
    expect(guest?.session.chatgpt).toEqual({
      chats: ["c1"],
      projects: [],
      items: [],
      revealed: [],
    });
    expect(guest?.session.gemini.chats).toEqual([]);
  });

  it("treats an unusable clock skew as not measured", () => {
    expect(
      normalizeGuest({ startedAt: 1, skewMs: "x" }, NOW)?.skewMs,
    ).toBeNull();
    expect(
      normalizeGuest({ startedAt: 1, skewMs: Number.NaN }, NOW)?.skewMs,
    ).toBeNull();
  });

  it("keeps Guest mode on with an empty session when the record is damaged", () => {
    for (const damaged of [
      "on",
      42,
      [],
      {},
      { startedAt: -5 },
      { startedAt: "soon" },
    ]) {
      expect(normalizeGuest(damaged, NOW)).toEqual(createGuestState(NOW));
    }
  });
});

describe("normalizeMarks", () => {
  it("keeps valid marks per site", () => {
    expect(
      normalizeMarks({ chatgpt: ["a"], claude: ["b", "b"], gemini: [] }),
    ).toEqual({
      chatgpt: ["a"],
      claude: ["b"],
      gemini: [],
    });
  });

  it("ignores unknown sites and fills missing ones", () => {
    expect(normalizeMarks({ chatgpt: ["a"], other: ["z"] })).toEqual({
      chatgpt: ["a"],
      claude: [],
      gemini: [],
    });
  });

  it("returns empty marks for anything else", () => {
    expect(normalizeMarks("marks")).toEqual({
      chatgpt: [],
      claude: [],
      gemini: [],
    });
  });
});

describe("normalizePin", () => {
  const pin = {
    algo: "PBKDF2-SHA256",
    iterations: 600_000,
    salt: "c2FsdA==",
    hash: "aGFzaA==",
  };

  it("keeps a valid record", () => {
    expect(normalizePin(pin)).toEqual(pin);
  });

  it("drops extra fields", () => {
    expect(normalizePin({ ...pin, pin: "1234" })).toEqual(pin);
  });

  it("drops a record it could never verify", () => {
    expect(normalizePin(null)).toBeNull();
    expect(normalizePin({ ...pin, algo: "MD5" })).toBeNull();
    expect(normalizePin({ ...pin, iterations: 0 })).toBeNull();
    expect(normalizePin({ ...pin, iterations: 1.5 })).toBeNull();
    expect(normalizePin({ ...pin, salt: "" })).toBeNull();
    expect(normalizePin({ ...pin, salt: 1 })).toBeNull();
    expect(normalizePin({ ...pin, hash: "" })).toBeNull();
    expect(normalizePin({ ...pin, hash: null })).toBeNull();
  });
});

describe("normalizeLockout", () => {
  it("keeps a valid lockout", () => {
    expect(normalizeLockout({ failures: 3, until: NOW })).toEqual({
      failures: 3,
      until: NOW,
    });
  });

  it("resets invalid values", () => {
    expect(normalizeLockout({ failures: -1, until: "later" })).toEqual({
      failures: 0,
      until: 0,
    });
    expect(normalizeLockout(undefined)).toEqual({ failures: 0, until: 0 });
  });
});

describe("normalizePrefs", () => {
  it("only accepts a real true for introduced", () => {
    expect(normalizePrefs({ introduced: true }).introduced).toBe(true);
    expect(normalizePrefs({ introduced: 1 }).introduced).toBe(false);
    expect(normalizePrefs({}).introduced).toBe(false);
  });

  it("only accepts a real true for onboarded", () => {
    expect(normalizePrefs({ onboarded: true }).onboarded).toBe(true);
    expect(normalizePrefs({ onboarded: "yes" }).onboarded).toBe(false);
    expect(normalizePrefs(null)).toEqual(defaultPrefs());
  });

  it("keeps sites on unless they were turned off", () => {
    expect(
      normalizePrefs({ sites: { claude: false, gemini: "no" } }).sites,
    ).toEqual({ chatgpt: true, claude: false, gemini: true });
    expect(normalizePrefs({ sites: "all" }).sites).toEqual({
      chatgpt: true,
      claude: true,
      gemini: true,
    });
  });

  it("shows the pill unless it was turned off", () => {
    expect(normalizePrefs({ showIndicator: false }).showIndicator).toBe(false);
    expect(normalizePrefs({ showIndicator: 0 }).showIndicator).toBe(true);
  });

  it("accepts only known themes", () => {
    expect(normalizePrefs({ theme: "dark" }).theme).toBe("dark");
    expect(normalizePrefs({ theme: "light" }).theme).toBe("light");
    expect(normalizePrefs({ theme: "sepia" }).theme).toBe("system");
  });

  it("accepts only light or dark for the colour scheme", () => {
    expect(normalizePrefs({ colorScheme: "dark" }).colorScheme).toBe("dark");
    expect(normalizePrefs({ colorScheme: "light" }).colorScheme).toBe("light");
    expect(normalizePrefs({ colorScheme: "purple" }).colorScheme).toBe("light");
  });

  it("shows nothing new unless an update said so", () => {
    expect(normalizePrefs({ whatsNew: true }).whatsNew).toBe(true);
    expect(normalizePrefs({ whatsNew: "yes" }).whatsNew).toBe(false);
    expect(normalizePrefs({}).whatsNew).toBe(false);
  });
});

describe("normalizeState", () => {
  it("turns an empty store into the default state", () => {
    expect(normalizeState({}, NOW)).toEqual(defaultState());
  });

  it("always reports the current schema version", () => {
    expect(normalizeState({ schema: 0 }, NOW).schema).toBe(SCHEMA_VERSION);
  });
});

describe("normalizeValue", () => {
  it("normalizes a single key the same way as the whole state", () => {
    expect(normalizeValue("marks", { chatgpt: ["a", "a"] }, NOW)).toEqual({
      chatgpt: ["a"],
      claude: [],
      gemini: [],
    });
    expect(normalizeValue("guest", "damaged", NOW)).toEqual(
      createGuestState(NOW),
    );
    expect(normalizeValue("schema", 0, NOW)).toBe(SCHEMA_VERSION);
  });
});

describe("normalizeHealth", () => {
  it("keeps valid records and fills missing sites", () => {
    expect(
      normalizeHealth({
        chatgpt: {
          missing: ["sidebar", "sidebar"],
          failures: ["menu"],
          checkedAt: NOW,
        },
      }),
    ).toEqual({
      chatgpt: { missing: ["sidebar"], failures: ["menu"], checkedAt: NOW },
      claude: { missing: [], failures: [], checkedAt: 0 },
      gemini: { missing: [], failures: [], checkedAt: 0 },
    });
  });

  it("resets anything malformed", () => {
    expect(
      normalizeHealth({ chatgpt: "bad", claude: { checkedAt: -1 } }),
    ).toEqual(emptyHealth());
  });
});
