import { useNavigate } from "@tanstack/react-router";
import { Effect, Schema } from "effect";

import {
  DEFAULT_CURRENCY,
  EventDate,
  NewWishlist,
  WISHLIST_LIMIT,
} from "@zenvie/contracts/wishlists/wishlist";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import {
  optionalText,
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
import { invalidate } from "#/lib/invalidate.ts";
import { letItSnow } from "#/modules/easter-egg/christmas/let-it-snow.ts";
import {
  ALL_FRIENDS_DRAFT,
  AudienceDraft,
  audienceOf,
  namesSomebody,
} from "#/modules/wishlists/audience-draft.ts";
import { AudienceFields } from "#/modules/wishlists/audience-fields.tsx";
import { renderCurrencyField } from "#/modules/wishlists/currency-field.tsx";

/**
 * `NewWishlist` as the form holds it: an empty event date is none, and the
 * Audience a draft, All Friends unless changed.
 */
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

const useCreateWishlistForm = () => {
  const navigate = useNavigate();

  const create = useMutation(
    api.wishlists.create.mutationOptions({
      onSuccess: async (_data, _variables, _onMutateResult, context) => {
        // A new Wishlist is a little celebration: it snows in the Christmas theme.
        letItSnow();
        await invalidate(context, api.wishlists.list.key());
      },
    })
  );

  return useAppForm({
    ...schemaFormOptions(NewWishlistForm, emptyWishlist),
    onSubmit: async ({ value }) => {
      const created = await Effect.runPromise(
        create.mutate({ payload: decodeNewWishlist(value) }).pipe(
          Effect.catchTags(
            {
              WishlistLimitReached: failSubmit(
                m.wishlists_limit_reached({ limit: WISHLIST_LIMIT })
              ),
            },
            failSubmit(m.wishlists_create_failed())
          )
        )
      );

      await navigate({ params: { id: created.id }, to: "/wishlists/$id" });
    },
  });
};

/**
 * The form that creates a Wishlist, in a dialog, or a sheet on a phone: a
 * name, a currency, an optional event date, and who sees it. Once created, the Wishlist
 * opens.
 */
export const CreateWishlistDialog = ({
  controller,
}: {
  readonly controller: ResponsiveDialogController;
}) => {
  const form = useCreateWishlistForm();

  return (
    <ResponsiveDialog
      controller={controller}
      // Mounted while closed: each open starts from an empty form.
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
