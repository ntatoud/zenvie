import { Effect, Schema } from "effect";
import { useState } from "react";

import { PasswordResetRequest } from "@zenvie/contracts/auth/password-reset";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit, schemaFormOptions, useAppForm } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";

const decodeRequest = Schema.decodeSync(PasswordResetRequest);

/**
 * Asks for a Reset email. The answer is the same whether a User has the email
 * or not, so the page never says which.
 */
export const ForgotPasswordForm = ({ email }: { readonly email: string }) => {
  const [sent, setSent] = useState(false);

  const requestReset = useMutation(
    api.auth.requestPasswordReset.mutationOptions()
  );

  const form = useAppForm({
    ...schemaFormOptions(PasswordResetRequest, { email }),
    onSubmit: async ({ value }) => {
      await Effect.runPromise(
        requestReset
          .mutate({ payload: decodeRequest(value) })
          .pipe(Effect.catch(failSubmit(m.auth_forgot_password_failed())))
      );
      setSent(true);
    },
  });

  if (sent) {
    return (
      <output className="text-sm text-pretty">
        {m.auth_forgot_password_sent()}
      </output>
    );
  }

  return (
    <form.AppForm>
      <form.Root className="flex flex-col gap-6">
        <form.AppField name="email">
          {(field) => (
            <field.Root>
              <field.Label>{m.auth_email_label()}</field.Label>
              <field.Text autoComplete="email" type="email" />
            </field.Root>
          )}
        </form.AppField>
        <form.SubmitButton>{m.auth_forgot_password_submit()}</form.SubmitButton>
      </form.Root>
    </form.AppForm>
  );
};
