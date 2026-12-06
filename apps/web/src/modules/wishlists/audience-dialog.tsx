import { Effect, Schema } from "effect";

import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit, schemaFormOptions, useAppForm } from "@zenvie/form";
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
import { invalidateOnSuccess } from "#/lib/invalidate.ts";
import {
  AudienceDraft,
  audienceOf,
  draftOf,
  namesSomebody,
} from "#/modules/wishlists/audience-draft.ts";
import { AudienceFields } from "#/modules/wishlists/audience-fields.tsx";

const AudienceForm = Schema.Struct({ audience: AudienceDraft }).check(
  namesSomebody
);

const decode = Schema.decodeSync(AudienceForm);

const valuesOf = (wishlist: Wishlist) => ({
  audience: draftOf(wishlist.audience),
});

const useAudienceForm = (
  wishlist: Wishlist,
  controller: ResponsiveDialogController
) => {
  const setAudience = useMutation(
    api.wishlists.setAudience.mutationOptions(
      invalidateOnSuccess(api.wishlists.list.key())
    )
  );

  return useAppForm({
    ...schemaFormOptions(AudienceForm, valuesOf(wishlist)),
    onSubmit: async ({ value }) => {
      await Effect.runPromise(
        setAudience
          .mutate({
            params: { id: wishlist.id },
            payload: { audience: audienceOf(decode(value).audience) },
          })
          .pipe(Effect.catch(failSubmit(m.wishlists_audience_failed())))
      );
      controller.close();
    },
  });
};

/**
 * Who sees the Wishlist, to change: All Friends, Only me, or the Circles and
 * Friends of a Some, in a dialog, or a sheet on a phone.
 */
export const AudienceDialog = ({
  wishlist,
  controller,
}: {
  readonly wishlist: Wishlist;
  readonly controller: ResponsiveDialogController;
}) => {
  const form = useAudienceForm(wishlist, controller);

  return (
    <ResponsiveDialog
      controller={controller}
      // Mounted while closed: each open starts from the Wishlist as it is now.
      onOpenChange={(open) => {
        if (open) {
          form.reset(valuesOf(wishlist));
        }
      }}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {m.wishlists_audience_label()}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {m.wishlists_audience_description()}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <form.AppForm>
          <form.Root className="flex flex-col gap-6">
            <AudienceFields fields="audience" form={form} />
            <form.DialogFooter>
              <form.SubmitButton>
                {m.wishlists_audience_save()}
              </form.SubmitButton>
            </form.DialogFooter>
          </form.Root>
        </form.AppForm>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
