import { Effect, Schema } from "effect";

import type { User } from "@zenvie/contracts/auth/current-user";
import { ChangeHandle } from "@zenvie/contracts/users/change-handle";
import { useMutation } from "@zenvie/effect-query/use-mutation";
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
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { useUpdateCurrentUser } from "#/modules/auth/current-user.ts";

const decodeChangeHandle = Schema.decodeSync(ChangeHandle);

const useHandleForm = (
  user: typeof User.Type,
  controller: ResponsiveDialogController
) => {
  const updateCurrentUser = useUpdateCurrentUser();
  const change = useMutation(api.me.changeHandle.mutationOptions());

  return useAppForm({
    ...schemaFormOptions(ChangeHandle, { handle: user.handle }),
    onSubmit: async ({ value }) => {
      const changed = await Effect.runPromise(
        change.mutate({ payload: decodeChangeHandle(value) }).pipe(
          Effect.catchTags(
            {
              // A reserved Handle answers as a taken one.
              HandleAlreadyUsed: (cause) =>
                Effect.fail(
                  new FieldRefusedError(
                    "handle",
                    m.auth_handle_already_used(),
                    { cause }
                  )
                ),
            },
            failSubmit(m.account_handle_failed())
          )
        )
      );

      controller.close();
      await updateCurrentUser(changed);
    },
  });
};

export const HandleDialog = ({
  controller,
  user,
}: {
  readonly controller: ResponsiveDialogController;
  readonly user: typeof User.Type;
}) => {
  const form = useHandleForm(user, controller);

  return (
    <ResponsiveDialog
      controller={controller}
      // Mounted while closed: each open starts from the Handle as it is now.
      onOpenChange={(open) => {
        if (open) {
          form.reset({ handle: user.handle });
        }
      }}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {m.account_handle_title()}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {m.account_handle_warning({ handle: user.handle })}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <form.AppForm>
          <form.Root className="flex flex-col gap-6">
            <form.AppField name="handle">
              {(field) => (
                <field.Root>
                  <field.Label>{m.auth_handle_label()}</field.Label>
                  <field.Text autoComplete="username" prefix="@" />
                </field.Root>
              )}
            </form.AppField>
            <form.DialogFooter>
              <form.SubmitButton>{m.account_handle_save()}</form.SubmitButton>
            </form.DialogFooter>
          </form.Root>
        </form.AppForm>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
