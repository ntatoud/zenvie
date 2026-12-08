import { Effect, Schema } from "effect";
import { useState } from "react";

import type { WishInput } from "@zenvie/contracts/wishlists/wish";
import { failSubmit, schemaFormOptions, useAppForm } from "@zenvie/form";
import type { SubmitFailedError } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { fitToWebp } from "#/modules/wishlists/fit-to-webp.ts";
import {
  wishFormSchema,
  wishFormValues,
} from "#/modules/wishlists/wish-form.ts";
import type { WishContent } from "#/modules/wishlists/wish-form.ts";
import { KEEP_PICTURE } from "#/modules/wishlists/wish-picture-draft.ts";
import type {
  WishPictureChange,
  WishPictureDraft,
} from "#/modules/wishlists/wish-picture-draft.ts";
import { WishPictureField } from "#/modules/wishlists/wish-picture-field.tsx";

const Giving = Schema.Literals(["give", "inform"]);

const [GIVE, INFORM] = Giving.literals;

const formSchema = (currency: string) =>
  Schema.Struct({ ...wishFormSchema(currency).fields, giving: Giving });

const formValues = (wish: WishContent | null, currency: string) => ({
  ...wishFormValues(wish, currency),
  giving: GIVE,
});

export interface WishSubmission {
  readonly giving: boolean;
  readonly payload: typeof WishInput.Type;
  readonly picture: WishPictureChange;
}

interface FormSubmission extends Omit<WishSubmission, "picture"> {
  readonly pictureAddress: string | null;
}

const pictureChange = (
  draft: WishPictureDraft,
  pictureAddress: string | null
) =>
  Effect.gen(function* encodePicture() {
    if (pictureAddress !== null) {
      return { address: pictureAddress, kind: "copy" } as const;
    }

    if (draft.kind !== "set") {
      return draft;
    }

    const bytes = yield* Effect.tryPromise(
      async () => await fitToWebp(draft.src)
    ).pipe(Effect.catch(failSubmit(m.wishes_picture_unreadable())));

    return { bytes, kind: "set" } satisfies WishPictureChange;
  });

interface WishFormWords {
  readonly description?: string;
  readonly submit: string;
  readonly title: string;
}

const useWishForm = ({
  currency,
  onSubmit,
  wish,
}: {
  readonly currency: string;
  readonly onSubmit: (submission: FormSubmission) => Promise<void>;
  readonly wish: WishContent | null;
}) => {
  const schema = formSchema(currency);
  const decode = Schema.decodeSync(schema);

  return useAppForm({
    ...schemaFormOptions(schema, formValues(wish, currency)),
    onSubmit: async ({ value }) => {
      const { giving, pictureAddress, ...payload } = decode(value);

      await onSubmit({ giving: giving === GIVE, payload, pictureAddress });
    },
  });
};

interface WishFormSetup {
  readonly offerGiving: boolean;
  readonly onSubmit: (
    submission: WishSubmission
  ) => Effect.Effect<unknown, SubmitFailedError>;
  readonly words: WishFormWords;
}

const WishForm = ({
  close,
  currency,
  setup: { offerGiving, onSubmit, words },
  wish,
}: {
  readonly close: () => void;
  readonly currency: string;
  readonly setup: WishFormSetup;
  readonly wish: WishContent | null;
}) => {
  const [picture, setPicture] = useState<WishPictureDraft>(KEEP_PICTURE);

  const form = useWishForm({
    currency,
    onSubmit: async ({ pictureAddress, ...submission }) => {
      await Effect.runPromise(
        pictureChange(picture, pictureAddress).pipe(
          Effect.flatMap((change) =>
            onSubmit({ ...submission, picture: change })
          )
        )
      );
      close();
    },
    wish,
  });

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>{words.title}</ResponsiveDialogTitle>
        {words.description !== undefined && (
          <ResponsiveDialogDescription>
            {words.description}
          </ResponsiveDialogDescription>
        )}
      </ResponsiveDialogHeader>
      <form.AppForm>
        <form.Root className="flex flex-col gap-6">
          <form.AppField name="title">
            {(field) => (
              <field.Root>
                <field.Label>{m.wishes_title_label()}</field.Label>
                <field.Text placeholder={m.wishes_title_placeholder()} />
              </field.Root>
            )}
          </form.AppField>
          <form.AppField name="url">
            {(field) => (
              <field.Root>
                <field.Label>{m.wishes_url_label()}</field.Label>
                <field.Text
                  placeholder={m.wishes_url_placeholder()}
                  type="url"
                />
              </field.Root>
            )}
          </form.AppField>
          <WishPictureField
            draft={picture}
            onChange={(draft) => {
              setPicture(draft);

              if (draft.kind !== "keep") {
                form.setFieldValue("pictureAddress", "");
              }
            }}
            pictureUrl={wish?.pictureUrl ?? null}
          />
          <form.AppField
            listeners={{
              onChange: ({ value }) => {
                if (value !== "" && picture.kind === "set") {
                  setPicture(KEEP_PICTURE);
                }
              },
            }}
            name="pictureAddress"
          >
            {(field) => (
              <field.Root>
                <field.Label>{m.wishes_picture_address_label()}</field.Label>
                <field.Text
                  placeholder={m.wishes_url_placeholder()}
                  type="url"
                />
                <field.Description>
                  {m.wishes_picture_address_description()}
                </field.Description>
              </field.Root>
            )}
          </form.AppField>
          <form.AppField name="price">
            {(field) => (
              <field.Root>
                <field.Label>{m.wishes_price_label({ currency })}</field.Label>
                <field.Text inputMode="decimal" />
              </field.Root>
            )}
          </form.AppField>
          <form.AppField name="note">
            {(field) => (
              <field.Root>
                <field.Label>{m.wishes_note_label()}</field.Label>
                <field.Textarea placeholder={m.wishes_note_placeholder()} />
              </field.Root>
            )}
          </form.AppField>
          {offerGiving && (
            <form.AppField name="giving">
              {(field) => (
                <field.Root>
                  <field.Label>
                    {m.friends_secret_wish_giving_label()}
                  </field.Label>
                  <field.Segmented
                    options={[
                      {
                        label: m.friends_secret_wish_giving(),
                        value: GIVE,
                      },
                      {
                        label: m.friends_secret_wish_informing(),
                        value: INFORM,
                      },
                    ]}
                  />
                  <field.Description>
                    {m.friends_secret_wish_giving_description()}
                  </field.Description>
                </field.Root>
              )}
            </form.AppField>
          )}
          <form.DialogFooter>
            <form.SubmitButton>{words.submit}</form.SubmitButton>
          </form.DialogFooter>
        </form.Root>
      </form.AppForm>
    </>
  );
};

export const WishFormDialog = <Wish extends WishContent>({
  controller,
  currency,
  setup,
}: {
  readonly controller: ResponsiveDialogController<Wish | null>;
  readonly currency: string;
  readonly setup: (wish: Wish | null) => WishFormSetup;
}) => (
  <ResponsiveDialog controller={controller}>
    <ResponsiveDialogContent<Wish | null>>
      {({ payload = null }) => (
        <WishForm
          close={() => {
            controller.close();
          }}
          currency={currency}
          setup={setup(payload)}
          wish={payload}
        />
      )}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
