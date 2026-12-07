import { createFileRoute, notFound } from "@tanstack/react-router";
import { Schema } from "effect";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { ForgotPasswordPage } from "#/modules/auth/forgot-password-page.tsx";
import { ForgotPasswordSearch } from "#/modules/auth/forgot-password-search.ts";
import { stripRedirectHome } from "#/modules/auth/redirect.ts";

const ForgotPasswordRoute = () => <ForgotPasswordPage {...Route.useSearch()} />;

/** Asks for a Reset email. A 404 while the password-reset flag is off (ADR 0008). */
export const Route = createFileRoute("/_public/forgot-password")({
  validateSearch: Schema.toStandardSchemaV1(ForgotPasswordSearch),
  search: { middlewares: [stripRedirectHome] },
  // Rendered in the browser only: a server-rendered form drops what is typed
  // before hydration.
  ssr: false,
  beforeLoad: ({ context: { featureFlags } }) => {
    if (!featureFlags["password-reset"]) {
      notFound({ throw: true });
    }
  },
  component: ForgotPasswordRoute,
  head: () => ({
    meta: [{ title: pageTitle(m.auth_forgot_password_title()) }],
  }),
});
