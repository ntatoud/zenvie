import { createFormHook } from "@tanstack/react-form";

import { fieldContext, formContext } from "#/context.ts";
import { FormCheckboxesField } from "#/form-checkboxes-field.tsx";
import { FormComboboxField } from "#/form-combobox-field.tsx";
import { FormDateField } from "#/form-date-field.tsx";
import { FormDescription } from "#/form-description.tsx";
import { FormField } from "#/form-field.tsx";
import { FormLabel } from "#/form-label.tsx";
import { FormPasswordField } from "#/form-password-field.tsx";
import { FormSegmentedField } from "#/form-segmented-field.tsx";
import { FormSelectField } from "#/form-select-field.tsx";
import { FormSubmitButton } from "#/form-submit-button.tsx";
import { FormSwitchField } from "#/form-switch-field.tsx";
import { FormTextField } from "#/form-text-field.tsx";
import { FormTextareaField } from "#/form-textarea-field.tsx";
import { Form, FormDialogFooter } from "#/form.tsx";

const fieldComponents = {
  Checkboxes: FormCheckboxesField,
  Combobox: FormComboboxField,
  Date: FormDateField,
  Description: FormDescription,
  Label: FormLabel,
  Password: FormPasswordField,
  Root: FormField,
  Segmented: FormSegmentedField,
  Select: FormSelectField,
  Switch: FormSwitchField,
  Text: FormTextField,
  Textarea: FormTextareaField,
};

export type FieldComponents = typeof fieldComponents;

export const { useAppForm, withFieldGroup } = createFormHook({
  fieldComponents,
  fieldContext,
  formComponents: {
    DialogFooter: FormDialogFooter,
    Root: Form,
    SubmitButton: FormSubmitButton,
  },
  formContext,
});
