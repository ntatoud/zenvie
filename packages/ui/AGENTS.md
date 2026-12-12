# UI package

The components of the repo and the Tailwind theme (`src/styles/globals.css`). The font, radius, and colors the theme draws with come from `@zenvie/brand/theme.css`: change or add a color there, then map it in `globals.css`. A component is built on ui-sdk (`@ui-sdk/react`, `@ui-sdk/core`), with the look of the theme.

The `ui-sdk` skill says how to read its docs. Where it and this repo differ, the repo wins: no prose comments (`landmines/no-comments`), and `vp check` in place of its `tsc` and `svelte-check`.

- Style a part by its ui-sdk `data-slot` and state attributes (`data-open`, `data-pressed`), read from the rendered DOM.
- Write a component by hand: the `shadcn` package stays only for `shadcn/tailwind.css`, and its CLI is not used.
- `@shadcn/lint` refuses raw palette classes, classes Tailwind cannot generate, and inline styles other than CSS custom properties.
- A word a component says on its own (a Close button, a Clear label) comes from `m` of `@zenvie/i18n/messages`, named `ui_<what>`, never a literal (ADR 0004).
- Tests run in the browser (`vitest-browser-react`).
