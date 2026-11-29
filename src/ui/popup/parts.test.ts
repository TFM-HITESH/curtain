// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { infoTip } from "./parts";

afterEach(() => {
  document.body.replaceChildren();
});

function key(target: Element, name: string) {
  const event = new KeyboardEvent("keydown", {
    key: name,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

describe("infoTip", () => {
  it("explains through a described-by tooltip", () => {
    document.body.append(infoTip("tip", "What's this?", "An explanation."));
    const button = document.querySelector("button");
    expect(button?.getAttribute("aria-label")).toBe("What's this?");
    expect(button?.getAttribute("aria-describedby")).toBe("tip");
    expect(document.getElementById("tip")?.getAttribute("role")).toBe(
      "tooltip",
    );
    expect(document.getElementById("tip")?.textContent).toBe("An explanation.");
  });

  it("hides on Escape until focus or the pointer moves away", () => {
    document.body.append(infoTip("tip", "What's this?", "An explanation."));
    const button = document.querySelector("button");
    if (!button) throw new Error("No button");
    expect(key(button, "a").defaultPrevented).toBe(false);
    expect(key(button, "Escape").defaultPrevented).toBe(true);
    expect(button.hasAttribute("data-dismissed")).toBe(true);
    // A second Escape is left to whatever is around it.
    expect(key(button, "Escape").defaultPrevented).toBe(false);

    button.dispatchEvent(new Event("blur"));
    expect(button.hasAttribute("data-dismissed")).toBe(false);
    key(button, "Escape");
    button.dispatchEvent(new Event("mouseleave"));
    expect(button.hasAttribute("data-dismissed")).toBe(false);
  });
});
