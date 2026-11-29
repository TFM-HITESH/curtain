import net from "node:net";
import { firefox, type BrowserContext } from "@playwright/test";

/**
 * Loading the extension into Playwright's Firefox.
 *
 * Playwright can't load an extension into Firefox from the command line the
 * way it does for Chromium. Firefox's remote debugging protocol can, the same
 * way `web-ext run` does: start Firefox with the debugger server on, install
 * the build as a temporary add-on, then run code in its background page.
 */

type Packet = Record<string, unknown> & { from?: string; type?: string };

/** A small client for Firefox's remote debugging protocol. */
class DebuggerClient {
  private readonly socket: net.Socket;
  private buffer = Buffer.alloc(0);
  private listeners: ((packet: Packet) => boolean)[] = [];

  constructor(port: number) {
    this.socket = net.connect(port, "127.0.0.1");
    this.socket.on("data", (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      this.drain();
    });
  }

  /** Packets are `length:json`, back to back; the length counts bytes. */
  private drain() {
    for (;;) {
      const colon = this.buffer.indexOf(":");
      if (colon < 0) return;
      const length = Number(this.buffer.subarray(0, colon).toString());
      const end = colon + 1 + length;
      if (this.buffer.length < end) return;
      const packet = JSON.parse(
        this.buffer.subarray(colon + 1, end).toString(),
      ) as Packet;
      this.buffer = this.buffer.subarray(end);
      this.listeners = this.listeners.filter((listener) => !listener(packet));
    }
  }

  /** Resolves with the next packet that matches. */
  next(matches: (packet: Packet) => boolean): Promise<Packet> {
    return new Promise((resolve) => {
      this.listeners.push((packet) => {
        if (!matches(packet)) return false;
        resolve(packet);
        return true;
      });
    });
  }

  /** Calls `listener` for every matching packet until the client closes. */
  each(matches: (packet: Packet) => boolean, listener: (p: Packet) => void) {
    this.listeners.push((packet) => {
      if (matches(packet)) listener(packet);
      return false;
    });
  }

  /**
   * Sends a request and resolves with the actor's reply. Replies have no
   * `type`; packets with one are events, which the same actor can send.
   */
  request(to: string, type: string, extra: object = {}): Promise<Packet> {
    const reply = this.next(
      (packet) => packet.from === to && packet.type === undefined,
    );
    const text = JSON.stringify({ to, type, ...extra });
    this.socket.write(`${String(Buffer.byteLength(text))}:${text}`);
    return reply;
  }

  close() {
    this.socket.destroy();
  }
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => {
        resolve(typeof address === "object" && address ? address.port : 0);
      });
    });
  });
}

async function connect(port: number): Promise<DebuggerClient> {
  // Firefox opens the port a moment after it starts.
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const client = new DebuggerClient(port);
      await Promise.race([
        client.next((packet) => packet["applicationType"] === "browser"),
        new Promise((_, reject) => setTimeout(reject, 200)),
      ]);
      return client;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("Couldn't reach Firefox's debugger.");
}

export interface FirefoxWithExtension {
  readonly context: BrowserContext;
  /** Runs a script in the extension's background page and returns its JSON result. */
  readonly evaluate: (script: string) => Promise<unknown>;
  /**
   * Stops the background page. The next event starts it again, and
   * `evaluate` waits for that.
   */
  readonly stopBackground: () => Promise<void>;
}

export async function launchFirefoxWithExtension(
  extensionPath: string,
  extensionId: string,
): Promise<FirefoxWithExtension> {
  const port = await freePort();
  const context = await firefox.launchPersistentContext("", {
    args: ["-start-debugger-server", String(port)],
    firefoxUserPrefs: {
      "devtools.debugger.remote-enabled": true,
      "devtools.debugger.prompt-connection": false,
    },
  });
  const client = await connect(port);
  context.on("close", () => {
    client.close();
  });

  const root = await client.request("root", "getRoot");
  const installed = await client.request(
    String(root["addonsActor"]),
    "installTemporaryAddon",
    { addonPath: extensionPath },
  );
  if (!installed["addon"]) {
    throw new Error(
      `Couldn't install the extension: ${JSON.stringify(installed)}`,
    );
  }

  // The background page shows up as one of the add-on's targets.
  const { addons } = (await client.request("root", "listAddons")) as {
    addons?: { id: string; actor: string }[];
  };
  const addon = addons?.find((entry) => entry.id === extensionId);
  if (!addon) throw new Error("The installed extension isn't listed.");
  const addonActor = addon.actor;
  const watcher = await client.request(addonActor, "getWatcher", {
    isServerTargetSwitchingEnabled: true,
  });
  // The background page is a target that comes and goes: Firefox stops an
  // idle background and starts it again on the next event. Each start is a
  // new target, so the current one is followed as it changes.
  interface Target {
    consoleActor: string;
  }
  let target: Target | null = null;
  let targetWaiters: ((found: Target) => void)[] = [];
  const isBackground = (packet: Packet) =>
    String((packet["target"] as { url?: string } | undefined)?.url).endsWith(
      "_generated_background_page.html",
    );
  client.each(
    (packet) => packet.type === "target-available-form" && isBackground(packet),
    (packet) => {
      const found = packet["target"] as Target;
      target = found;
      for (const resolve of targetWaiters) resolve(found);
      targetWaiters = [];
    },
  );
  const currentTarget = (): Promise<Target> =>
    target
      ? Promise.resolve(target)
      : new Promise((resolve) => targetWaiters.push(resolve));

  await client.request(String(watcher["actor"]), "watchTargets", {
    targetType: "frame",
  });
  await currentTarget();

  // A result can arrive in the same chunk as the reply that names it, so
  // results are kept as they come in rather than waited for afterwards.
  const results = new Map<unknown, Packet>();
  const waiting = new Map<unknown, (packet: Packet) => void>();
  client.each(
    (packet) => packet.type === "evaluationResult",
    (packet) => {
      const id = packet["resultID"];
      const resolve = waiting.get(id);
      if (resolve) {
        waiting.delete(id);
        resolve(packet);
      } else {
        results.set(id, packet);
      }
    },
  );

  async function evaluateOnce(text: string): Promise<unknown> {
    const { consoleActor } = await currentTarget();
    const started = await client.request(consoleActor, "evaluateJSAsync", {
      text,
    });
    const id = started["resultID"];
    const result =
      results.get(id) ??
      (await new Promise<Packet>((resolve) => waiting.set(id, resolve)));
    results.delete(id);
    if (result["exception"])
      throw new Error(String(result["exceptionMessage"]));
    return result["result"];
  }

  /**
   * The protocol can't wait for a promise, so the script's result is parked
   * on a global as JSON and read back once it's there.
   */
  async function evaluate(script: string): Promise<unknown> {
    await evaluateOnce(
      `globalThis.__e2e = null;
       (async () => (${script}))().then(
         (value) => { globalThis.__e2e = JSON.stringify({ ok: true, value: value ?? null }); },
         (error) => { globalThis.__e2e = JSON.stringify({ ok: false, error: String(error) }); },
       );
       0`,
    );
    for (;;) {
      const raw = await evaluateOnce("globalThis.__e2e");
      if (typeof raw === "string") {
        const parsed = JSON.parse(raw) as
          { ok: true; value: unknown } | { ok: false; error: string };
        if (!parsed.ok) throw new Error(parsed.error);
        return parsed.value;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }

  /** Stops the background, as Firefox does when it's idle. */
  async function stopBackground(): Promise<void> {
    target = null;
    await client.request(addonActor, "terminateBackgroundScript");
  }

  return { context, evaluate, stopBackground };
}
