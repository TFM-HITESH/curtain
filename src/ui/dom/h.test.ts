// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { h, s } from "./h";

describe("h", () => {
  it("creates an element with attributes", () => {
    const button = h("button", {
      type: "button",
      "aria-label": "Close",
      tabindex: 0,
    });
    expect(button).toBeInstanceOf(HTMLButtonElement);
    expect(button.getAttribute("type")).toBe("button");
    expect(button.getAttribute("aria-label")).toBe("Close");
    expect(button.getAttribute("tabindex")).toBe("0");
  });

  it("sets true attributes empty and leaves out false and missing ones", () => {
    const input = h("input", {
      disabled: true,
      readonly: false,
      placeholder: null,
      value: undefined,
    });
    expect(input.getAttribute("disabled")).toBe("");
    expect(input.hasAttribute("readonly")).toBe(false);
    expect(input.hasAttribute("placeholder")).toBe(false);
    expect(input.hasAttribute("value")).toBe(false);
  });

  it("adds listeners named like onClick", () => {
    const onClick = vi.fn<(event: MouseEvent) => void>();
    const onKeydown = vi.fn<(event: KeyboardEvent) => void>();
    const button = h("button", { onClick, onKeydown });
    button.click();
    button.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(onKeydown.mock.lastCall?.[0].key).toBe("Enter");
    expect(button.hasAttribute("onclick")).toBe(false);
  });

  it("types each listener by its event", () => {
    const button = h("button", {
      // @ts-expect-error A click listener gets a MouseEvent, not a KeyboardEvent.
      onClick: (event: KeyboardEvent) => event.key,
    });
    expect(button).toBeInstanceOf(HTMLButtonElement);
  });

  it("only treats on-prefixed functions as listeners", () => {
    const element = h("div", { one: "1", only: "yes" });
    expect(element.getAttribute("only")).toBe("yes");
  });

  it("appends children, flattening lists and skipping nothing", () => {
    const list = h(
      "ul",
      null,
      ["a", "b"].map((label) => h("li", null, label)),
      false,
      null,
      undefined,
      [[h("li", null, 3)]],
    );
    expect([...list.children].map((li) => li.textContent)).toEqual([
      "a",
      "b",
      "3",
    ]);
  });

  it("adds text as text, never as markup", () => {
    const p = h("p", null, '<img src=x onerror="alert(1)">', " & more");
    expect(p.children).toHaveLength(0);
    expect(p.textContent).toBe('<img src=x onerror="alert(1)"> & more');
  });

  it("works without props", () => {
    expect(h("span").outerHTML).toBe("<span></span>");
  });
});

describe("s", () => {
  it("creates SVG elements in the SVG namespace", () => {
    const icon = s(
      "svg",
      { viewBox: "0 0 24 24", "aria-hidden": "true" },
      s("path", { d: "M2 2h20" }),
    );
    expect(icon.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(icon.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(icon.firstElementChild?.namespaceURI).toBe(
      "http://www.w3.org/2000/svg",
    );
  });
});
