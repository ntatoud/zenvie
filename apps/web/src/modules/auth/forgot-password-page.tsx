import { m } from "@zenvie/i18n/messages";

import { ForgotPasswordForm } from "#/modules/auth/forgot-password-form.tsx";
import { PublicPageHeader } from "#/modules/auth/public-page-header.tsx";
import { SwitchPageLink } from "#/modules/auth/switch-page-link.tsx";

export const ForgotPasswordPage = ({
  email = "",
  redirect,
}: {
  readonly email?: string;
  readonly redirect: string;
}) => (
  <>
    <PublicPageHeader
      description={m.auth_forgot_password_intro()}
      title={m.auth_forgot_password_title()}
    />
    <ForgotPasswordForm email={email} />
    <SwitchPageLink
      prompt={m.auth_forgot_password_back_prompt()}
      redirect={redirect}
      to="/sign-in"
    >
      {m.auth_sign_in_link()}
    </SwitchPageLink>
  </>
);
