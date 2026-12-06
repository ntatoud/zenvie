import { Effect, Schema } from "effect";

import type { WishInput } from "@zenvie/contracts/wishlists/wish";
import { schemaFormOptions, useAppForm } from "@zenvie/form";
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

import {
  wishFormSchema,
  wishFormValues,
} from "#/modules/wishlists/wish-form.ts";
import type { WishContent } from "#/modules/wishlists/wish-form.ts";

/** Whether the Friend adding a Secret Wish gives it, or leaves it free. */
const Giving = Schema.Literals(["give", "inform"]);

const [GIVE, INFORM] = Giving.literals;

const formSchema = (currency: string) =>
  Schema.Struct({ ...wishFormSchema(currency).fields, giving: Giving });

const formValues = (wish: WishContent | null, currency: string) => ({
  ...wishFormValues(wish, currency),
  giving: GIVE,
});

/** What the form submits: a Wish's fields, and whether the caller gives it. */
export interface WishSubmission {
  readonly giving: boolean;
  readonly payload: typeof WishInput.Type;
}

/** The words of the dialog, which say what it adds or edits. */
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
  readonly onSubmit: (submission: WishSubmission) => Promise<void>;
  readonly wish: WishContent | null;
}) => {
  const schema = formSchema(currency);
  const decode = Schema.decodeSync(schema);

  return useAppForm({
    ...schemaFormOptions(schema, formValues(wish, currency)),
    onSubmit: async ({ value }) => {
      const { giving, ...payload } = decode(value);

      await onSubmit({ giving: giving === GIVE, payload });
    },
  });
};

/** How the form of a Wish reads and sends: its words, the giving choice, and the request. */
export interface WishFormSetup {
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
  const form = useWishForm({
    currency,
    onSubmit: async (submission) => {
      await Effect.runPromise(onSubmit(submission));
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
          <form.AppField name="imageUrl">
            {(field) => (
              <field.Root>
                <field.Label>{m.wishes_image_label()}</field.Label>
                <field.Text
                  placeholder={m.wishes_url_placeholder()}
                  type="url"
                />
                <field.Description>
                  {m.wishes_image_description()}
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

/**
 * Opened empty for `null`, with that Wish otherwise. `setup` gives, per Wish,
 * its words, whether it ends with the Secret Wish choice ("I'm giving it", the
 * default, or "Just so you know"), and its request (fails: SubmitFailedError).
 */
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
      {/* The content mounts on each open: the form starts from the Wish as it is now. */}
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
