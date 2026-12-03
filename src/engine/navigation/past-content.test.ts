import {
  createGuestState,
  decodeChatGptIdTime,
  emptyMarks,
  startSession,
  visibilityRules,
} from "@/core";
import { describe, expect, it } from "vitest";
import { defineSite } from "../site/definition";
import { isDisallowedSettings, showsPastContent } from "./past-content";

const START = Date.UTC(2026, 10, 28, 12, 0, 0);

const site = defineSite({
  id: "chatgpt",
  hosts: ["chatgpt.com"],
  title: "ChatGPT",
  routes: {
    newChat: /^\/$/,
    chat: /^\/c\/([0-9a-z-]+)$/,
    blocked: [/^\/scheduled\/archive/],
    settings: {
      pattern: /^\/settings\/([^/]+)/,
      allowed: ["general", "voice"],
      fallback: "/settings/general",
    },
  },
  idTime: decodeChatGptIdTime,
  surfaces: [],
});

const rules = visibilityRules(
  {
    guest: startSession(START, { site: "chatgpt", chatId: "session" }),
    marks: emptyMarks(),
  },
  "chatgpt",
);

function chatGptId(ms: number): string {
  const hex = Math.floor(ms / 1000)
    .toString(16)
    .padStart(8, "0");
  return `${hex}-0000-8000-8000-000000000000`;
}

describe("showsPastContent", () => {
  it("is true for a chat from outside the session", () => {
    expect(showsPastContent(site, "/c/old", rules, START)).toBe(true);
  });

  it("is false for a session chat", () => {
    expect(showsPastContent(site, "/c/session", rules, START)).toBe(false);
  });

  it("uses the creation time in the ID", () => {
    const fresh = chatGptId(START + 60_000);
    expect(showsPastContent(site, `/c/${fresh}`, rules, START + 120_000)).toBe(
      false,
    );
  });

  it("is true for pages that are never shown in Guest mode", () => {
    expect(showsPastContent(site, "/scheduled/archive", rules, START)).toBe(
      true,
    );
  });

  it("is false for other pages", () => {
    expect(showsPastContent(site, "/", rules, START)).toBe(false);
    expect(showsPastContent(site, "/settings/general", rules, START)).toBe(
      false,
    );
  });

  it("treats any chat as past content until Guest mode's state is known", () => {
    expect(showsPastContent(site, "/c/session", null, START)).toBe(true);
    expect(showsPastContent(site, "/", null, START)).toBe(false);
  });

  it("works for sites without blocked pages or ID times", () => {
    const plain = defineSite({
      id: "claude",
      hosts: ["claude.ai"],
      title: "Claude",
      routes: { newChat: /^\/new$/, chat: /^\/chat\/([^/]+)$/ },
      surfaces: [],
    });
    const claudeRules = visibilityRules(
      { guest: createGuestState(START), marks: emptyMarks() },
      "claude",
    );
    expect(showsPastContent(plain, "/chat/x", claudeRules, START)).toBe(true);
    expect(showsPastContent(plain, "/projects", claudeRules, START)).toBe(
      false,
    );
  });

  it("uses creation times from the site's data when the ID has none", () => {
    const plain = defineSite({
      id: "claude",
      hosts: ["claude.ai"],
      title: "Claude",
      routes: { newChat: /^\/new$/, chat: /^\/chat\/([^/]+)$/ },
      surfaces: [],
    });
    const claudeRules = visibilityRules(
      { guest: createGuestState(START), marks: emptyMarks() },
      "claude",
    );
    const timeOf = (id: string) =>
      ({ fresh: START + 60_000, stale: START - 3_600_000 })[id] ?? null;
    expect(
      showsPastContent(plain, "/chat/fresh", claudeRules, START, timeOf),
    ).toBe(false);
    expect(
      showsPastContent(plain, "/chat/stale", claudeRules, START, timeOf),
    ).toBe(true);
    expect(
      showsPastContent(plain, "/chat/unknown", claudeRules, START, timeOf),
    ).toBe(true);
  });
});

describe("showsPastContent on project pages", () => {
  const withProjects = defineSite({
    ...site,
    routes: {
      ...site.routes,
      project: /^\/g\/(g-p-[0-9a-f]{32})(?:-[^/]*)?\/project/,
    },
  });

  function projectId(ms: number): string {
    const hex = Math.floor(ms / 1000)
      .toString(16)
      .padStart(8, "0");
    return `g-p-${hex}${"0".repeat(24)}`;
  }

  it("covers a project from before the session", () => {
    const old = projectId(START - 86_400_000);
    expect(
      showsPastContent(withProjects, `/g/${old}-trip/project`, rules, START),
    ).toBe(true);
  });

  it("shows a project created during the session", () => {
    const fresh = projectId(START + 60_000);
    expect(
      showsPastContent(
        withProjects,
        `/g/${fresh}/project`,
        rules,
        START + 120_000,
      ),
    ).toBe(false);
  });

  it("shows a project the session has taken in", () => {
    const old = projectId(START - 86_400_000);
    const withProject = visibilityRules(
      {
        guest: {
          ...startSession(START),
          session: {
            ...startSession(START).session,
            chatgpt: {
              ...startSession(START).session.chatgpt,
              projects: [old],
            },
          },
        },
        marks: emptyMarks(),
      },
      "chatgpt",
    );
    expect(
      showsPastContent(withProjects, `/g/${old}/project`, withProject, START),
    ).toBe(false);
  });

  it("covers any project until Guest mode's state is known", () => {
    const fresh = projectId(START + 60_000);
    expect(
      showsPastContent(withProjects, `/g/${fresh}/project`, null, START),
    ).toBe(true);
  });

  it("leaves project pages alone on a site without the route", () => {
    const old = projectId(START - 86_400_000);
    expect(showsPastContent(site, `/g/${old}/project`, rules, START)).toBe(
      false,
    );
  });
});

describe("isDisallowedSettings", () => {
  it("is true only for a settings section outside the allowed ones", () => {
    expect(isDisallowedSettings(site, "/settings/account")).toBe(true);
    expect(isDisallowedSettings(site, "/settings/general")).toBe(false);
    expect(isDisallowedSettings(site, "/settings/voice/more")).toBe(false);
    expect(isDisallowedSettings(site, "/c/abc")).toBe(false);
  });

  it("is false on a site without settings routes", () => {
    const plain = defineSite({
      ...site,
      routes: { newChat: site.routes.newChat, chat: site.routes.chat },
    });
    expect(isDisallowedSettings(plain, "/settings/account")).toBe(false);
  });

  it("makes a disallowed section count as past content", () => {
    expect(showsPastContent(site, "/settings/account", rules, START)).toBe(
      true,
    );
    expect(showsPastContent(site, "/settings/general", rules, START)).toBe(
      false,
    );
  });
});
