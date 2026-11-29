import { defineSite, siteProblems } from "@/engine";
import { describe, expect, it } from "vitest";
import {
  MATCH_PATTERNS,
  SITE_HOSTS,
  siteForHost,
  siteIdForHost,
  sites,
} from ".";

describe("registered sites", () => {
  it.each(sites.map((site) => [site.id, site] as const))(
    "%s follows the definition rules",
    (_, site) => {
      expect(siteProblems(site)).toEqual([]);
    },
  );

  it("have unique IDs and hosts", () => {
    const ids = sites.map((site) => site.id);
    const hosts = sites.flatMap((site) => site.hosts);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(hosts).size).toBe(hosts.length);
  });
});

describe("siteForHost", () => {
  const claude = defineSite({
    id: "claude",
    hosts: ["claude.ai"],
    title: "Claude",
    routes: { newChat: /^\/new$/, chat: /^\/chat\/([0-9a-f-]+)/ },
    surfaces: [],
  });

  it("finds a site by host name", () => {
    expect(siteForHost("claude.ai", [claude])).toBe(claude);
  });

  it("returns nothing for other hosts", () => {
    expect(siteForHost("example.com", [claude])).toBeUndefined();
    expect(siteForHost("claude.ai")).toBeUndefined();
  });
});

describe("siteIdForHost", () => {
  const mock = defineSite({
    id: "chatgpt",
    hosts: ["chat.example.test"],
    title: "Mock",
    routes: { newChat: /^\/$/, chat: /^\/c\/(.+)/ },
    surfaces: [],
  });

  it("names the site from its definition, or its known host", () => {
    expect(siteIdForHost("chat.example.test", [mock])).toBe("chatgpt");
    expect(siteIdForHost("claude.ai", [])).toBe("claude");
    expect(siteIdForHost("gemini.google.com")).toBe("gemini");
  });

  it("returns nothing for other hosts", () => {
    expect(siteIdForHost("example.com")).toBeUndefined();
  });

  it("matches the content script's patterns", () => {
    expect(
      Object.values(SITE_HOSTS).map((host) => `https://${host}/*`),
    ).toEqual([...MATCH_PATTERNS]);
  });
});
