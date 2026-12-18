import { Schema } from "effect";

import { validationMessage } from "@zenvie/contracts/validation-message";
import type { ContributionInput } from "@zenvie/contracts/wishlists/contribution";
import { ReservationComment } from "@zenvie/contracts/wishlists/reservation";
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

import { PriceText } from "#/modules/wishlists/wish-form.ts";

const contributionForm = (currency: string, room: number | null) =>
  Schema.Struct({
    amount: PriceText(currency).check(
      Schema.makeFilter(
        (amount: number | null) =>
          room === null || amount === null || amount <= room,
        validationMessage("validation_contribution_above_purchase_price")
      )
    ),
    comment: optionalText(ReservationComment),
  });

type Contribution = typeof ContributionInput.Type;

export interface ContributedWish {
  readonly id: string;
  readonly mine: Contribution | null;
  readonly reserverName: string;
  /** The most my amount may be under the Purchase price; `null` for none. */
  readonly room: number | null;
  readonly title: string;
}

export type SaveContribution = (
  wish: ContributedWish,
  contribution: Contribution
) => Promise<void>;

const ContributionDialogBody = ({
  controller,
  currency,
  save,
  wish,
}: {
  readonly controller: ResponsiveDialogController;
  readonly currency: string;
  readonly save: SaveContribution;
  readonly wish: ContributedWish;
}) => {
  const schema = contributionForm(currency, wish.room);

  const form = useAppForm({
    ...schemaFormOptions(
      schema,
      Schema.encodeSync(schema)(wish.mine ?? { amount: null, comment: null })
    ),
    onSubmit: ({ value }) => {
      save(wish, Schema.decodeSync(schema)(value)).catch(reportError);
      controller.close();
    },
  });

  const words =
    wish.mine === null
      ? {
          submit: m.friends_contribution_add(),
          title: m.friends_contribution_add_title({ title: wish.title }),
        }
      : {
          submit: m.friends_contribution_edit_submit(),
          title: m.friends_contribution_edit_title({ title: wish.title }),
        };

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>{words.title}</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          {m.friends_contribution_description({ name: wish.reserverName })}
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <form.AppForm>
        <form.Root className="flex flex-col gap-6">
          <form.AppField name="amount">
            {(field) => (
              <field.Root>
                <field.Label>
                  {m.friends_contribution_amount_label({ currency })}
                </field.Label>
                <field.Text inputMode="decimal" />
              </field.Root>
            )}
          </form.AppField>
          <form.AppField name="comment">
            {(field) => (
              <field.Root>
                <field.Label>{m.friends_wish_comment_label()}</field.Label>
                <field.Textarea
                  placeholder={m.friends_contribution_comment_placeholder()}
                />
              </field.Root>
            )}
          </form.AppField>
          <form.DialogFooter>
            <form.SubmitButton>{words.submit}</form.SubmitButton>
          </form.DialogFooter>
        </form.Root>
      </form.AppForm>
    </>
  );
};

/**
 * My Contribution to another Friend's Reservation, in a dialog, or a sheet on
 * a phone: `save` adds it while I have none, and changes it otherwise. It
 * closes on submit; the change shows at once.
 */
export const ContributionDialog = ({
  controller,
  currency,
  save,
  wish,
}: {
  readonly controller: ResponsiveDialogController;
  readonly currency: string;
  readonly save: SaveContribution;
  readonly wish: ContributedWish | null;
}) => (
  <ResponsiveDialog controller={controller}>
    <ResponsiveDialogContent>
      {wish !== null && (
        <ContributionDialogBody
          controller={controller}
          currency={currency}
          save={save}
          wish={wish}
        />
      )}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
