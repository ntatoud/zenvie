import { page } from "vite-plus/test/browser";

export function elementOf<Instance extends Element>(
  type: abstract new (...args: never) => Instance,
  node: Element | null | undefined
) {
  if (!(node instanceof type)) {
    throw new TypeError(
      `Expected a ${type.name}, found ${node?.tagName ?? "nothing"}.`
    );
  }

  return node;
}

/** The box a menu's checkbox item draws before its label. */
export function checkboxBox(item: Element) {
  return elementOf(HTMLElement, item.querySelector("span[aria-hidden]"));
}

/** The element of `data-slot` `name`, the first of the page. */
export function slot(name: string) {
  return elementOf(HTMLElement, document.querySelector(`[data-slot=${name}]`));
}

/** The button in the header of the column titled `name`: it sorts the column, or opens its filter. */
export function headerButton(name: string) {
  return page
    .getByRole("columnheader", { exact: true, name })
    .getByRole("button");
}
