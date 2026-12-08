import { Schema } from "effect";

import { CircleInput, MAX_CIRCLES } from "@zenvie/contracts/circles/circle";
import { FieldRefusedError, schemaFormOptions, useAppForm } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { useMyCircles } from "#/modules/circles/circles-collection.ts";

const decodeCircleInput = Schema.decodeSync(CircleInput);

const useRefusalOf = (circleId: string | undefined) => {
  const circles = useMyCircles().read.data;

  return (name: string) => {
    if (circleId === undefined && circles.length >= MAX_CIRCLES) {
      return m.circles_limit_reached({ limit: MAX_CIRCLES });
    }

    const taken = circles.some(
      (circle) =>
        circle.id !== circleId &&
        circle.name.toLowerCase() === name.toLowerCase()
    );

    return taken ? m.circles_name_taken() : undefined;
  };
};

/**
 * A form for a Circle's name, in a dialog, or a sheet on a phone: it closes
 * on submit and `save` sends it, unless the Circles on the device already
 * refuse the name. `circleId` is the Circle renamed, none for a new one.
 */
export const CircleNameDialog = ({
  circleId,
  controller,
  initialName,
  save,
  submitLabel,
  title,
}: {
  readonly circleId?: string;
  readonly controller: ResponsiveDialogController;
  readonly initialName: string;
  readonly save: (input: typeof CircleInput.Type) => Promise<boolean>;
  readonly submitLabel: string;
  readonly title: string;
}) => {
  const refusalOf = useRefusalOf(circleId);

  const form = useAppForm({
    ...schemaFormOptions(CircleInput, { name: initialName }),
    onSubmit: async ({ value }) => {
      const input = decodeCircleInput(value);
      const refusal = refusalOf(input.name);

      if (refusal !== undefined) {
        throw new FieldRefusedError("name", refusal);
      }

      controller.close();
      await save(input);
    },
  });

  return (
    <ResponsiveDialog
      controller={controller}
      onOpenChange={(open) => {
        if (open) {
          form.reset({ name: initialName });
        }
      }}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{title}</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <form.AppForm>
          <form.Root className="flex flex-col gap-6">
            <form.AppField name="name">
              {(field) => (
                <field.Root>
                  <field.Label>{m.circles_name_label()}</field.Label>
                  <field.Text placeholder={m.circles_name_placeholder()} />
                </field.Root>
              )}
            </form.AppField>
            <form.DialogFooter>
              <form.SubmitButton>{submitLabel}</form.SubmitButton>
            </form.DialogFooter>
          </form.Root>
        </form.AppForm>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
