import {
  BRIDGE_TAG,
  extractTimes,
  isBridgeMessage,
  type BridgeMessage,
  type ItemTime,
  type WatchedSource,
} from "./protocol";

/**
 * The data bridge, run in the page's own script environment.
 *
 * Some lists give no other way to tell new items from old, but the site
 * already loads their creation dates. The bridge wraps `fetch` to read them:
 * for a response whose URL is being watched, it reads a copy and passes on
 * only IDs and creation times. It never makes a request, never changes one,
 * and returns the site's own response untouched. Anything that goes wrong
 * inside it is swallowed, so the site carries on as if it weren't there.
 *
 * It has to be tiny and self-contained, so it imports only the protocol.
 */

interface Source {
  readonly pattern: RegExp;
  readonly id: string;
  readonly createdAt: string;
}

const ignore = () => undefined;

/** Builds the patterns to watch, skipping anything malformed: the page can post too. */
function compile(sources: unknown): Source[] {
  if (!Array.isArray(sources)) return [];
  return (sources as Partial<Record<keyof WatchedSource, unknown>>[]).flatMap(
    ({ url, flags, id, createdAt }) =>
      typeof url === "string" &&
      typeof flags === "string" &&
      typeof id === "string" &&
      typeof createdAt === "string"
        ? [{ pattern: new RegExp(url, flags), id, createdAt }]
        : [],
  );
}

export function installBridge(win: Window = window): void {
  let sources: Source[] = [];

  const post = (message: BridgeMessage) => {
    win.postMessage(message, win.location.origin);
  };

  win.addEventListener("message", (event) => {
    const data: unknown = event.data;
    if (event.source !== win || !isBridgeMessage(data)) return;
    if (data.kind !== "watch") return;
    try {
      sources = compile(data.sources);
    } catch {
      sources = [];
    }
  });

  /** Reads a copy of a watched response once the site has it. */
  const read = (response: Response) => {
    try {
      const matching = sources.filter((source) =>
        source.pattern.test(response.url),
      );
      if (matching.length === 0 || !response.ok) return;
      response
        .clone()
        .json()
        .then((json: unknown) => {
          // Off the site's own path: it gets its response first.
          setTimeout(() => {
            try {
              const times: ItemTime[] = matching.flatMap((source) =>
                extractTimes(json, source.id, source.createdAt),
              );
              if (times.length > 0)
                post({ tag: BRIDGE_TAG, kind: "times", times });
            } catch {
              // Nothing reaches the site's console.
            }
          });
        }, ignore);
    } catch {
      // The site's response is unaffected.
    }
  };

  if (typeof win.fetch === "function") {
    const original = win.fetch.bind(win);
    win.fetch = function fetch(...args: Parameters<typeof original>) {
      const result = original(...args);
      try {
        if (sources.length > 0) result.then(read, ignore);
      } catch {
        // Only reading failed; the site still gets its response.
      }
      return result;
    };
  }

  post({ tag: BRIDGE_TAG, kind: "ready" });
}
