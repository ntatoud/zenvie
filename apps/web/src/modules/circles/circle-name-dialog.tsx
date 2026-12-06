import { Effect, Schema } from "effect";

import type { Circle } from "@zenvie/contracts/circles/circle";
import { CircleInput, MAX_CIRCLES } from "@zenvie/contracts/circles/circle";
import type { ProcedureFailure } from "@zenvie/effect-query";
import {
  FieldRefusedError,
  schemaFormOptions,
  failSubmit,
  useAppForm,
} from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import type { api } from "#/lib/api.ts";

const decodeCircleInput = Schema.decodeSync(CircleInput);

type SaveFailure =
  | ProcedureFailure<typeof api.circles.create>
  | ProcedureFailure<typeof api.circles.rename>;

/**
 * A form for a Circle's name, in a dialog, or a sheet on a phone: `save`
 * sends it, and `failed` is what any refusal not about the name says.
 */
export const CircleNameDialog = ({
  controller,
  failed,
  initialName,
  save,
  submitLabel,
  title,
}: {
  readonly controller: ResponsiveDialogController;
  readonly failed: string;
  readonly initialName: string;
  readonly save: (
    input: typeof CircleInput.Type
  ) => Effect.Effect<Circle, SaveFailure>;
  readonly submitLabel: string;
  readonly title: string;
}) => {
  const form = useAppForm({
    ...schemaFormOptions(CircleInput, { name: initialName }),
    onSubmit: async ({ value }) => {
      await Effect.runPromise(
        save(decodeCircleInput(value)).pipe(
          Effect.catchTags(
            {
              CircleLimitReached: (cause) =>
                Effect.fail(
                  new FieldRefusedError(
                    "name",
                    m.circles_limit_reached({ limit: MAX_CIRCLES }),
                    { cause }
                  )
                ),
              CircleNameTaken: (cause) =>
                Effect.fail(
                  new FieldRefusedError("name", m.circles_name_taken(), {
                    cause,
                  })
                ),
              CircleNotFound: failSubmit(m.circles_gone()),
            },
            failSubmit(failed)
          )
        )
      );
      controller.close();
    },
  });

  return (
    <ResponsiveDialog
      controller={controller}
      // Mounted while closed: each open starts from the name as it is now.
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
