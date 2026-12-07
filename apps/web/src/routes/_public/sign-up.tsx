import { createFileRoute } from "@tanstack/react-router";
import { Schema } from "effect";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { stripRedirectHome } from "#/modules/auth/redirect.ts";
import { SignUpPage } from "#/modules/auth/sign-up-page.tsx";
import { SignUpSearch } from "#/modules/auth/sign-up-search.ts";
import { landingAfterSignUp } from "#/modules/tour/landing.ts";

const SignUpRoute = () => {
  const search = Route.useSearch();
  const { featureFlags } = Route.useRouteContext();

  return (
    <SignUpPage
      {...search}
      landing={landingAfterSignUp(search.redirect, featureFlags)}
    />
  );
};

export const Route = createFileRoute("/_public/sign-up")({
  validateSearch: Schema.toStandardSchemaV1(SignUpSearch),
  search: { middlewares: [stripRedirectHome] },
  component: SignUpRoute,
  ssr: false,
  head: () => ({ meta: [{ title: pageTitle(m.auth_sign_up_title()) }] }),
});
