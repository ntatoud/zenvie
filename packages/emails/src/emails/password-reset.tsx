import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Preview,
  render,
  Section,
  Tailwind,
  Text,
} from "react-email";

import { m } from "@zenvie/i18n/messages";
import type { Locale } from "@zenvie/i18n/runtime";

import { emailTheme } from "#/theme.ts";

/** The link of a Reset email, which works once, for one hour. */
export interface PasswordResetEmailProps {
  readonly resetUrl: string;
}

/** The Reset email: the link of a Password reset. */
const PasswordResetEmail = ({
  language,
  resetUrl,
}: PasswordResetEmailProps & { readonly language: Locale }) => {
  const locale = { locale: language };

  return (
    <Html lang={language}>
      <Tailwind config={emailTheme}>
        <Head />
        <Preview>{m.email_password_reset_preview({}, locale)}</Preview>
        <Body className="bg-background text-foreground m-0 py-8 font-sans">
          <Container className="max-w-[520px] px-4">
            <Text className="text-primary m-0 mb-4 text-center text-2xl font-extrabold">
              {m.email_wordmark({}, locale)}
            </Text>
            <Section className="border-border bg-card rounded-2xl border border-solid p-8">
              <Text className="m-0 mb-6 text-base leading-6">
                {m.email_password_reset_intro({}, locale)}
              </Text>
              <Button
                className="bg-primary text-primary-foreground rounded-xl px-5 py-3 text-base font-semibold no-underline"
                href={resetUrl}
              >
                {m.email_password_reset_cta({}, locale)}
              </Button>
              <Text className="text-muted-foreground m-0 mt-6 text-sm leading-5">
                {m.email_password_reset_expiry({}, locale)}
              </Text>
              <Hr className="border-border mt-8 mb-4" />
              <Text className="text-muted-foreground m-0 text-sm">
                {m.email_password_reset_signoff({}, locale)}
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

// The preview server renders the default export with these props.
PasswordResetEmail.PreviewProps = {
  language: "en",
  resetUrl: "https://zenvie.netlify.app/reset-password#eal1.preview",
} satisfies Parameters<typeof PasswordResetEmail>[0];

export default PasswordResetEmail;

/**
 * The Reset email holding `resetUrl`, in `language`: its subject, its HTML,
 * and the same words in plain text for a client that shows no HTML.
 */
export const renderPasswordResetEmail = async (
  props: PasswordResetEmailProps,
  language: Locale
) => {
  const email = <PasswordResetEmail {...props} language={language} />;

  return {
    html: await render(email),
    subject: m.email_password_reset_subject({}, { locale: language }),
    text: await render(email, { plainText: true }),
  };
};
