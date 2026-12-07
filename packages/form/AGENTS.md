# Form package

TanStack Form with the repo's components, validated by Effect schemas. It imports `@zenvie/ui`; `@zenvie/ui` knows no form library. Its one entry point is `src/index.ts`: export from there what an app may import. Using a form: see `apps/web/AGENTS.md`.

To add a control, copy `FormTextField`:

1. Write it in its own file of `src`, named `FormXxx` so it is not taken for the `@zenvie/ui` component it wraps.
2. Render the control and its errors with `FieldControlError`, not the label and not a ui-sdk `FieldError`, whose live region would announce the error a second time. Wire what `useFieldControl()` gives to the control: `change` as its change handler (not `field.handleChange`, so an edit drops the server's refusal), `aria-invalid`, `aria-describedby`, and `name` set to the field's, which `form.Root` uses to focus the first invalid field after a failed submit.
3. Register it in `use-app-form.ts` under its short name: `FormTextField` is `field.Text`.
4. Test it in the browser through `useAppForm`, in `src/use-app-form.test.tsx`.

A control's own words (a toggle's name, an empty list's text) come from `m` of `@zenvie/i18n/messages`, named `form_<what>`. An error's message goes through `resolveMessage` of `@zenvie/i18n/resolve-message`: a contract check names a catalog key, not a sentence.

A control that picks among options holds `""` until one is chosen, which ui-sdk calls `null`. The schema decodes `""` to the literal, or to `null` for a field that may stay empty (`src/test/color-form.tsx`).
