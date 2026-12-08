import { useNavigate } from "@tanstack/react-router";
import { Schema } from "effect";

import {
  DEFAULT_CURRENCY,
  EventDate,
  NewWishlist,
} from "@zenvie/contracts/wishlists/wishlist";
import { optionalText, schemaFormOptions, useAppForm } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { letItSnow } from "#/modules/easter-egg/christmas/let-it-snow.ts";
import {
  ALL_FRIENDS_DRAFT,
  AudienceDraft,
  audienceOf,
  namesSomebody,
} from "#/modules/wishlists/audience-draft.ts";
import { AudienceFields } from "#/modules/wishlists/audience-fields.tsx";
import { renderCurrencyField } from "#/modules/wishlists/currency-field.tsx";
import { useCreateWishlist } from "#/modules/wishlists/wishlist-changes.ts";

const NewWishlistForm = Schema.Struct({
  ...NewWishlist.fields,
  audience: AudienceDraft,
  eventDate: optionalText(EventDate),
}).check(namesSomebody);

const decodeNewWishlist = (value: typeof NewWishlistForm.Encoded) => {
  const decoded = Schema.decodeSync(NewWishlistForm)(value);

  return { ...decoded, audience: audienceOf(decoded.audience) };
};

const emptyWishlist: typeof NewWishlistForm.Encoded = {
  audience: ALL_FRIENDS_DRAFT,
  currency: DEFAULT_CURRENCY,
  eventDate: "",
  name: "",
};

const useCreateWishlistForm = (controller: ResponsiveDialogController) => {
  const navigate = useNavigate();
  const create = useCreateWishlist();

  return useAppForm({
    ...schemaFormOptions(NewWishlistForm, emptyWishlist),
    onSubmit: async ({ value }) => {
      controller.close();
      const id = await create(decodeNewWishlist(value));

      if (id !== undefined) {
        letItSnow();
        await navigate({ params: { id }, to: "/wishlists/$id" });
      }
    },
  });
};

export const CreateWishlistDialog = ({
  controller,
}: {
  readonly controller: ResponsiveDialogController;
}) => {
  const form = useCreateWishlistForm(controller);

  return (
    <ResponsiveDialog
      controller={controller}
      onOpenChange={(open) => {
        if (open) {
          form.reset(emptyWishlist);
        }
      }}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {m.wishlists_create_title()}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {m.wishlists_create_description()}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <form.AppForm>
          <form.Root className="flex flex-col gap-6">
            <form.AppField name="name">
              {(field) => (
                <field.Root>
                  <field.Label>{m.wishlists_name_label()}</field.Label>
                  <field.Text placeholder={m.wishlists_name_placeholder()} />
                </field.Root>
              )}
            </form.AppField>
            <form.AppField name="currency">{renderCurrencyField}</form.AppField>
            <form.AppField name="eventDate">
              {(field) => (
                <field.Root>
                  <field.Label>{m.wishlists_event_date_label()}</field.Label>
                  <field.Date />
                </field.Root>
              )}
            </form.AppField>
            <AudienceFields fields="audience" form={form} />
            <form.DialogFooter>
              <form.SubmitButton>
                {m.wishlists_create_submit()}
              </form.SubmitButton>
            </form.DialogFooter>
          </form.Root>
        </form.AppForm>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
