import { Effect } from "effect";

import { DEV_USER_PASSWORD } from "@zenvie/contracts/auth/dev-sign-in";
import type { WrongPassword } from "@zenvie/contracts/auth/wrong-password";
import { FieldRefusedError, failSubmit, withFieldGroup } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";

import { DEV_SIGN_IN_OFFERED } from "#/modules/auth/dev-sign-in.tsx";

export const confirmedByPassword = async <A, E>(
  request: Effect.Effect<A, E | typeof WrongPassword.Type>,
  failed: string
): Promise<A> =>
  await Effect.runPromise(
    Effect.catchTag(
      request,
      "WrongPassword",
      (cause) =>
        Effect.fail(
          new FieldRefusedError("password", m.account_wrong_password(), {
            cause,
          })
        ),
      failSubmit(failed)
    )
  );

export const PasswordConfirmationField = withFieldGroup({
  defaultValues: { password: "" },
  render: function render({ group }) {
    return (
      <group.AppField name="password">
        {(field) => (
          <field.Root>
            <field.Label>{m.account_password_label()}</field.Label>
            <field.Password autoComplete="current-password" />
            {DEV_SIGN_IN_OFFERED && (
              <Button
                className="self-start"
                onClick={() => {
                  field.handleChange(DEV_USER_PASSWORD);
                }}
                size="sm"
                type="button"
                variant="outline"
              >
                {m.account_dev_fill_password()}
              </Button>
            )}
          </field.Root>
        )}
      </group.AppField>
    );
  },
});
