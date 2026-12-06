import { Effect, Schema } from "effect";

import { ChangeDisplayName } from "@zenvie/contracts/auth/change-display-name";
import type { User } from "@zenvie/contracts/auth/current-user";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit, schemaFormOptions, useAppForm } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { useUpdateCurrentUser } from "#/modules/auth/current-user.ts";

const decodeChangeDisplayName = Schema.decodeSync(ChangeDisplayName);

const useDisplayNameForm = (
  user: typeof User.Type,
  controller: ResponsiveDialogController
) => {
  const updateCurrentUser = useUpdateCurrentUser();

  const change = useMutation(
    api.me.changeDisplayName.mutationOptions({
      onSuccess: async (changed) => {
        await updateCurrentUser(changed);
      },
    })
  );

  return useAppForm({
    ...schemaFormOptions(ChangeDisplayName, { displayName: user.displayName }),
    onSubmit: async ({ value }) => {
      await Effect.runPromise(
        change
          .mutate({ payload: decodeChangeDisplayName(value) })
          .pipe(Effect.catch(failSubmit(m.account_display_name_failed())))
      );
      controller.close();
    },
  });
};

export const DisplayNameDialog = ({
  user,
  controller,
}: {
  readonly user: typeof User.Type;
  readonly controller: ResponsiveDialogController;
}) => {
  const form = useDisplayNameForm(user, controller);

  return (
    <ResponsiveDialog
      controller={controller}
      // Mounted while closed: each open starts from the name as it is now.
      onOpenChange={(open) => {
        if (open) {
          form.reset({ displayName: user.displayName });
        }
      }}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {m.account_display_name_title()}
          </ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <form.AppForm>
          <form.Root className="flex flex-col gap-6">
            <form.AppField name="displayName">
              {(field) => (
                <field.Root>
                  <field.Label>{m.auth_display_name_label()}</field.Label>
                  <field.Text autoComplete="nickname" />
                </field.Root>
              )}
            </form.AppField>
            <form.DialogFooter>
              <form.SubmitButton>
                {m.account_display_name_save()}
              </form.SubmitButton>
            </form.DialogFooter>
          </form.Root>
        </form.AppForm>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
