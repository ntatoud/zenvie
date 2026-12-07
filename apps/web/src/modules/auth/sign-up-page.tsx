import { Navigate } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";

import { BackButton } from "#/modules/app/back-button.tsx";
import { DevSignIn, DEV_SIGN_IN_OFFERED } from "#/modules/auth/dev-sign-in.tsx";
import { PublicPageHeader } from "#/modules/auth/public-page-header.tsx";
import { SignUpCredentialsStep } from "#/modules/auth/sign-up-credentials-step.tsx";
import { SignUpProfileStep } from "#/modules/auth/sign-up-profile-step.tsx";
import { withStep } from "#/modules/auth/sign-up-search.ts";
import { SwitchPageLink } from "#/modules/auth/switch-page-link.tsx";
import { useSignUp } from "#/modules/auth/use-sign-up.ts";

const stepClass = (shown: boolean) =>
  `col-start-1 row-start-1 flex flex-col gap-6 ${shown ? "" : "invisible"}`;

/**
 * Sign-up, in two steps (`step`): step 1 the email and password, step 2 the
 * display name and Handle, then the one request. A visitor becomes a User,
 * signed in, and lands on `landing`, `redirect` by default. In development,
 * Dev sign-in offers the seeded Users on step 1.
 */
export const SignUpPage = ({
  landing,
  redirect,
  step,
}: {
  /** Where the new User lands, when not on `redirect` (the Tour). */
  readonly landing?: string;
  readonly redirect: string;
  readonly step?: 2;
}) => {
  const signUp = useSignUp({ landing: landing ?? redirect, step });

  return (
    <>
      {signUp.showsStepOneInstead && (
        <Navigate from="/sign-up" replace search={withStep(undefined)} to="." />
      )}
      <div className="grid">
        <div
          ref={signUp.stepOneRef}
          className={stepClass(signUp.shownStep === 1)}
        >
          <PublicPageHeader
            description={m.auth_sign_up_description()}
            end={
              DEV_SIGN_IN_OFFERED ? (
                <DevSignIn redirect={redirect} />
              ) : undefined
            }
            title={m.auth_sign_up_title()}
          />
          <SignUpCredentialsStep form={signUp.credentialsForm} />
          <SwitchPageLink
            prompt={m.auth_sign_in_prompt()}
            redirect={redirect}
            to="/sign-in"
          >
            {m.auth_sign_in_link()}
          </SwitchPageLink>
        </div>
        <div className={stepClass(signUp.shownStep === 2)}>
          <PublicPageHeader
            description={m.auth_sign_up_profile_description()}
            start={
              <BackButton
                from="/sign-up"
                label={m.common_back()}
                search={withStep(undefined)}
                to="."
                withText
              />
            }
            title={m.auth_sign_up_profile_title()}
          />
          <SignUpProfileStep form={signUp.profileForm} />
        </div>
      </div>
    </>
  );
};
