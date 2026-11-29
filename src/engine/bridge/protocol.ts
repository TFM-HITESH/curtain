/**
 * What the data bridge and the content script say to each other.
 *
 * The bridge runs in the page's own script environment, so everything here
 * is plain data and nothing depends on the rest of the extension. Messages go
 * through `window.postMessage`, which the page can see and send too, so the
 * content script treats whatever arrives as untrusted.
 */

/** Marks our messages among everything else posted on the page. */
export const BRIDGE_TAG = "curtain-bridge";

/** A list response to read, as sent to the bridge. */
export interface WatchedSource {
  /** The URL pattern's source and flags, since a RegExp can't be posted. */
  readonly url: string;
  readonly flags: string;
  /** The key holding an item's ID. */
  readonly id: string;
  /** The key holding its creation time. */
  readonly createdAt: string;
}

/** An item's ID and its creation time in epoch milliseconds. */
export type ItemTime = readonly [id: string, createdAt: number];

export type BridgeMessage =
  /** From the bridge: it has started and needs to know what to watch. */
  | { readonly tag: typeof BRIDGE_TAG; readonly kind: "ready" }
  /** To the bridge: the responses to read. */
  | {
      readonly tag: typeof BRIDGE_TAG;
      readonly kind: "watch";
      readonly sources: readonly WatchedSource[];
    }
  /** From the bridge: creation times read from a response. */
  | {
      readonly tag: typeof BRIDGE_TAG;
      readonly kind: "times";
      readonly times: readonly ItemTime[];
    };

/** The most times read from one response. More than this is ignored. */
export const MAX_TIMES = 5000;

/** How many values a response may hold before the rest is skipped. */
const MAX_NODES = 100_000;

/** Seconds since 1970 stay below this until the year 5138; milliseconds pass it in 1973. */
const SECONDS_LIMIT = 1e11;

/** A creation time in epoch milliseconds, from seconds, milliseconds or a date string. */
export function toMillis(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    return Math.round(value < SECONDS_LIMIT ? value * 1000 : value);
  }
  if (typeof value === "string" && value !== "") {
    const time = Date.parse(value);
    return Number.isNaN(time) ? null : time;
  }
  return null;
}

/**
 * Finds every object in a parsed response that has both keys, wherever it
 * sits, so a site moving its list inside the response doesn't break reading.
 */
export function extractTimes(
  json: unknown,
  idKey: string,
  timeKey: string,
): ItemTime[] {
  const times: ItemTime[] = [];
  const stack: unknown[] = [json];
  let visited = 0;
  while (stack.length > 0 && visited < MAX_NODES && times.length < MAX_TIMES) {
    const value = stack.pop();
    visited++;
    if (typeof value !== "object" || value === null) continue;
    // Pushed one by one: spreading a huge array would overflow the call stack.
    const children: unknown[] = Array.isArray(value)
      ? (value as unknown[])
      : Object.values(value);
    for (const child of children) {
      if (stack.length >= MAX_NODES) break;
      stack.push(child);
    }
    if (Array.isArray(value)) continue;
    const record = value as Record<string, unknown>;
    const id = record[idKey];
    const time = toMillis(record[timeKey]);
    if (typeof id === "string" && id !== "" && time !== null) {
      times.push([id, time]);
    }
  }
  return times;
}

/** One of our messages as received, before its fields are checked. */
export interface UncheckedMessage {
  readonly kind?: unknown;
  readonly sources?: unknown;
  readonly times?: unknown;
}

/** Whether posted data is one of our messages. Its fields still need checking. */
export function isBridgeMessage(data: unknown): data is UncheckedMessage {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { tag?: unknown }).tag === BRIDGE_TAG
  );
}
