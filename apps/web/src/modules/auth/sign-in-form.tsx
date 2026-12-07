import { Link } from "@tanstack/react-router";
import { Effect, Schema } from "effect";

import { SignInInput } from "@zenvie/contracts/auth/sign-in";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit, schemaFormOptions, useAppForm } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { useSwitchUser } from "#/modules/auth/current-user.ts";

const decodeSignIn = Schema.decodeSync(SignInInput);

const emptySignIn: typeof SignInInput.Encoded = { login: "", password: "" };

// A login with an `@` past its first character is an email; a Handle may
// start with one.
const emailOf = (login: string): string | undefined =>
  login.slice(1).includes("@") ? login.trim() : undefined;

/** Opens `/forgot-password` with the email typed so far, when it is one. */
const ForgotPasswordLink = ({
  login,
  redirect,
}: {
  readonly login: string;
  readonly redirect: string;
}) => (
  <Link
    className="text-muted-foreground hover:text-primary self-start text-sm underline underline-offset-4 transition-colors"
    search={{ email: emailOf(login), redirect }}
    to="/forgot-password"
  >
    {m.auth_forgot_password_link()}
  </Link>
);

export const SignInForm = ({
  passwordReset,
  redirect,
}: {
  readonly passwordReset: boolean;
  readonly redirect: string;
}) => {
  const switchUser = useSwitchUser();
  const signIn = useMutation(api.auth.signIn.mutationOptions());

  const form = useAppForm({
    ...schemaFormOptions(SignInInput, emptySignIn),
    onSubmit: async ({ value }) => {
      await Effect.runPromise(
        signIn
          .mutate({ payload: decodeSignIn(value) })
          .pipe(
            Effect.catchTags(
              { SignInRefused: failSubmit(m.auth_sign_in_refused()) },
              failSubmit(m.auth_sign_in_failed())
            )
          )
      );
      await switchUser(redirect);
    },
  });

  return (
    <form.AppForm>
      <form.Root className="flex flex-col gap-6">
        <div className="flex flex-col gap-4">
          <form.AppField name="login">
            {(field) => (
              <field.Root>
                <field.Label>{m.auth_login_label()}</field.Label>
                <field.Text autoComplete="username" />
              </field.Root>
            )}
          </form.AppField>
          <form.AppField name="password">
            {(field) => (
              <field.Root>
                <field.Label>{m.auth_password_label()}</field.Label>
                <field.Password autoComplete="current-password" />
              </field.Root>
            )}
          </form.AppField>
          {passwordReset && (
            <form.Subscribe selector={(state) => state.values.login}>
              {(login) => (
                <ForgotPasswordLink login={login} redirect={redirect} />
              )}
            </form.Subscribe>
          )}
        </div>
        <form.SubmitButton>{m.auth_sign_in_submit()}</form.SubmitButton>
      </form.Root>
    </form.AppForm>
  );
};
