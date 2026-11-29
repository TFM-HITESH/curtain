// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { POPUP_TEXT } from "../strings";
import { countText, renderMarked } from "./marked";

afterEach(() => {
  document.body.replaceChildren();
});

describe("countText", () => {
  it("counts one or many", () => {
    expect(countText(POPUP_TEXT, 1)).toBe("1 chat");
    expect(countText(POPUP_TEXT, 4)).toBe("4 chats");
  });
});

describe("renderMarked", () => {
  it("shows a count per site, clears one site after asking, and goes back", () => {
    const actions = { back: vi.fn(), clear: vi.fn() };
    document.body.append(
      renderMarked({ chatgpt: 3, claude: 1, gemini: 0 }, POPUP_TEXT, actions),
    );
    const title = document.querySelector("h1");
    expect(title?.textContent).toContain("Shown in guest mode");
    expect(title?.querySelector("[role=tooltip]")?.textContent).toBe(
      POPUP_TEXT.shownInGuestTip,
    );
    const rows = [...document.querySelectorAll("[data-marked-row]")];
    expect(rows.map((row) => row.textContent)).toEqual([
      "ChatGPT3 chatsClear",
      "Claude1 chatClear",
      "GeminiNone",
    ]);
    expect(document.body.textContent).toContain(POPUP_TEXT.marksNote);

    const clear = rows[1]?.querySelector("button");
    clear?.click();
    expect(actions.clear).not.toHaveBeenCalled();
    clear?.click();
    expect(actions.clear).toHaveBeenCalledWith("claude");

    document.querySelector<HTMLButtonElement>("[aria-label=Back]")?.click();
    expect(actions.back).toHaveBeenCalledOnce();
  });
});
