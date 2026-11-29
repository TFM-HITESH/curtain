import { EARLIEST_ID_TIME, MAX_FUTURE_MS } from "@/core";
import type { SiteDefinition } from "../site/definition";
import {
  BRIDGE_TAG,
  MAX_TIMES,
  isBridgeMessage,
  type BridgeMessage,
  type WatchedSource,
} from "./protocol";

/**
 * Creation times from the site's own responses, on the content script's side.
 *
 * It tells the bridge which responses to read and keeps the times that come
 * back. The page can post the same messages, so every time is checked and
 * kept only if it could be real, and if an item is reported twice the earlier
 * time wins. A time can only ever make an item count as new if it falls after
 * Guest mode started; it can't affect anything else.
 */

export interface SiteTimes {
  /** The creation time read for an item, or `null` if none has been. */
  readonly get: (id: string) => number | null;
  readonly stop: () => void;
}

export interface SiteTimesOptions {
  readonly win?: Window;
  readonly now?: () => number;
}

/** How many items to remember on one page. The oldest entries go first. */
export const MAX_REMEMBERED = 20_000;

const MAX_ID_LENGTH = 256;

const NO_TIMES: SiteTimes = {
  get: () => null,
  stop: () => undefined,
};

export function createSiteTimes(
  site: SiteDefinition,
  onChange: () => void,
  { win = window, now = Date.now }: SiteTimesOptions = {},
): SiteTimes {
  const data = site.data ?? [];
  if (data.length === 0) return NO_TIMES;

  const times = new Map<string, number>();
  const sources: WatchedSource[] = data.map((source) => ({
    url: source.url.source,
    // A global pattern remembers its last match, which would skip URLs.
    flags: source.url.flags.replace(/[gy]/g, ""),
    id: source.id ?? "id",
    createdAt: source.createdAt,
  }));

  function post(message: BridgeMessage) {
    win.postMessage(message, win.location.origin);
  }

  function watch() {
    post({ tag: BRIDGE_TAG, kind: "watch", sources });
  }

  function plausible(time: unknown): time is number {
    return (
      typeof time === "number" &&
      Number.isFinite(time) &&
      time >= EARLIEST_ID_TIME &&
      time <= now() + MAX_FUTURE_MS
    );
  }

  function remember(entries: unknown): boolean {
    if (!Array.isArray(entries) || entries.length > MAX_TIMES) return false;
    let changed = false;
    for (const entry of entries as unknown[]) {
      if (!Array.isArray(entry)) continue;
      const [id, time] = entry as unknown[];
      if (typeof id !== "string" || id === "" || id.length > MAX_ID_LENGTH)
        continue;
      if (!plausible(time)) continue;
      const known = times.get(id);
      if (known !== undefined && known <= time) continue;
      times.set(id, time);
      changed = true;
    }
    for (const id of times.keys()) {
      if (times.size <= MAX_REMEMBERED) break;
      times.delete(id);
    }
    return changed;
  }

  const onMessage = (event: MessageEvent) => {
    const message: unknown = event.data;
    if (event.source !== win || !isBridgeMessage(message)) return;
    if (event.origin !== win.location.origin) return;
    if (message.kind === "ready") watch();
    else if (message.kind === "times") {
      if (remember(message.times)) onChange();
    }
  };

  win.addEventListener("message", onMessage);
  // The bridge may have started first; if not, it asks when it does.
  watch();

  return {
    get: (id) => times.get(id) ?? null,
    stop() {
      win.removeEventListener("message", onMessage);
    },
  };
}
