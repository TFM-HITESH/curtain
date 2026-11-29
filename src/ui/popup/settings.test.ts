// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { POPUP_TEXT } from "../strings";
import { renderSettings, type SettingsModel } from "./settings";

afterEach(() => {
  document.body.replaceChildren();
});

const base: SettingsModel = {
  pinSet: false,
  sites: { chatgpt: true, claude: true, gemini: false },
  showIndicator: true,
  theme: "system",
  marks: 0,
};

function render(model: Partial<SettingsModel> = {}) {
  const actions = {
    back: vi.fn(),
    setPin: vi.fn(),
    changePin: vi.fn(),
    removePin: vi.fn(),
    setSite: vi.fn(),
    setShowIndicator: vi.fn(),
    setTheme: vi.fn(),
    clearMarks: vi.fn(),
    reset: vi.fn(),
    uninstall: vi.fn(),
  };
  document.body.append(
    renderSettings({ ...base, ...model }, POPUP_TEXT, actions),
  );
  return actions;
}

const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (node) =>
      node.textContent === name || node.getAttribute("aria-label") === name,
  );
const text = () => document.body.textContent;

describe("renderSettings", () => {
  it("has a way back", () => {
    const { back } = render();
    expect(document.querySelector("h1")?.textContent).toBe("Settings");
    button("Back")?.click();
    expect(back).toHaveBeenCalledOnce();
  });

  it("offers to set a PIN when there's none", () => {
    const { setPin } = render();
    expect(text()).toContain("PIN to exit guest modeOff");
    expect(text()).toContain(POPUP_TEXT.pinNone);
    expect(button("Change PIN")).toBeUndefined();
    button("Set a PIN")?.click();
    expect(setPin).toHaveBeenCalledOnce();
  });

  it("offers to change or remove a PIN that's set", () => {
    const { changePin, removePin } = render({ pinSet: true });
    expect(text()).toContain("PIN to exit guest modeOn");
    expect(text()).toContain(POPUP_TEXT.pinForgot);
    button("Change PIN")?.click();
    button("Remove PIN")?.click();
    expect(changePin).toHaveBeenCalledOnce();
    expect(removePin).toHaveBeenCalledOnce();
  });

  it("switches each site", () => {
    const { setSite } = render();
    const gemini = button("Gemini");
    expect(gemini?.getAttribute("role")).toBe("switch");
    expect(gemini?.getAttribute("aria-checked")).toBe("false");
    expect(button("Claude")?.getAttribute("aria-checked")).toBe("true");
    gemini?.click();
    button("Claude")?.click();
    expect(setSite.mock.calls).toEqual([
      ["gemini", true],
      ["claude", false],
    ]);
  });

  it("switches the pill", () => {
    const { setShowIndicator } = render();
    const pill = document.querySelector<HTMLButtonElement>(
      "[aria-labelledby=curtain-pill-label]",
    );
    expect(pill?.getAttribute("aria-checked")).toBe("true");
    expect(pill?.getAttribute("aria-describedby")).toBe("curtain-pill-hint");
    pill?.click();
    expect(setShowIndicator).toHaveBeenCalledWith(false);
  });

  it("picks the theme", () => {
    const { setTheme } = render({ theme: "dark" });
    const group = document.querySelector("[role=group]");
    expect(group?.getAttribute("aria-label")).toBe("Popup theme");
    const pressed = [...(group?.querySelectorAll("button") ?? [])].map(
      (node) => [node.textContent, node.getAttribute("aria-pressed")],
    );
    expect(pressed).toEqual([
      ["System", "false"],
      ["Light", "false"],
      ["Dark", "true"],
    ]);
    button("Light")?.click();
    expect(setTheme).toHaveBeenCalledWith("light");
  });

  it("clears marks after asking once more", () => {
    const { clearMarks } = render({ marks: 3 });
    const clear = button("Clear all");
    clear?.click();
    expect(clearMarks).not.toHaveBeenCalled();
    expect(clear?.textContent).toBe("Clear all?");
    // Moving away takes the question back.
    clear?.dispatchEvent(new Event("blur"));
    expect(clear?.textContent).toBe("Clear all");
    clear?.click();
    clear?.click();
    expect(clearMarks).toHaveBeenCalledOnce();
  });

  it("has nothing to clear without marks", () => {
    render();
    expect(text()).toContain("Chats shown in guest modeNone");
    expect(button("Clear all")).toBeUndefined();
  });

  it("asks once more before a reset without a PIN", () => {
    const { reset } = render();
    expect(text()).toContain(POPUP_TEXT.resetHint);
    button("Reset")?.click();
    expect(reset).not.toHaveBeenCalled();
    button("Reset everything?")?.click();
    expect(reset).toHaveBeenCalledOnce();
  });

  it("resets straight to the PIN when one is set", () => {
    const { reset } = render({ pinSet: true });
    expect(text()).toContain(POPUP_TEXT.resetHintPin);
    button("Reset")?.click();
    expect(reset).toHaveBeenCalledOnce();
  });

  it("uninstalls", () => {
    const { uninstall } = render();
    button("Uninstall Curtain")?.click();
    expect(uninstall).toHaveBeenCalledOnce();
  });
});
