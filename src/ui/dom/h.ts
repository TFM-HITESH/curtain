/**
 * Building DOM without a framework.
 *
 * `h("button", { type: "button", onClick: close }, "Cancel")` creates the
 * element, sets its attributes, adds its listeners and appends its children.
 * Text is always added as text, never parsed as HTML, so nothing from the
 * page or from storage can inject markup.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

/** An attribute's value. `true` sets it empty; `false`, `null` and `undefined` leave it out. */
export type AttributeValue = string | number | boolean | null | undefined;

/** A child: nodes and text, with nothing and nested lists allowed for convenience. */
export type Child =
  Node | string | number | false | null | undefined | readonly Child[];

type Handlers<Events> = {
  readonly [E in keyof Events & string as `on${Capitalize<E>}`]?: (
    event: Events[E],
  ) => void;
};

/** Attributes by name, plus listeners named like `onClick` or `onKeydown`. */
export type Props<Events = HTMLElementEventMap> = Handlers<Events> &
  Readonly<Record<string, AttributeValue | ((event: never) => void)>>;

function isListener(name: string, value: unknown): value is EventListener {
  return /^on[A-Z]/.test(name) && typeof value === "function";
}

function setProps(element: Element, props: Props<object> | null | undefined) {
  if (!props) return;
  for (const [name, value] of Object.entries(props)) {
    if (isListener(name, value)) {
      element.addEventListener(name.slice(2).toLowerCase(), value);
    } else if (value === true) {
      element.setAttribute(name, "");
    } else if (typeof value === "string" || typeof value === "number") {
      element.setAttribute(name, String(value));
    }
  }
}

function append(parent: Node, children: readonly Child[]) {
  for (const child of children) {
    if (child === false || child === null || child === undefined) continue;
    if (Array.isArray(child)) append(parent, child as readonly Child[]);
    else if (typeof child === "string" || typeof child === "number") {
      parent.appendChild(
        (parent.ownerDocument ?? document).createTextNode(String(child)),
      );
    } else parent.appendChild(child as Node);
  }
}

/** Creates an HTML element. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Props | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  setProps(element, props);
  append(element, children);
  return element;
}

/** Creates an SVG element, for icons. */
export function s<K extends keyof SVGElementTagNameMap>(
  tag: K,
  props?: Props<SVGElementEventMap> | null,
  ...children: Child[]
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  setProps(element, props);
  append(element, children);
  return element;
}
