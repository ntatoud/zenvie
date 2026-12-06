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

export interface WelcomeEmailProps {
  readonly displayName: string;
  readonly handle: string;
  readonly appUrl: string;
}

/** The Welcome email a User receives once Sign-up created them. */
const WelcomeEmail = ({
  appUrl,
  displayName,
  handle,
  language,
}: WelcomeEmailProps & { readonly language: Locale }) => {
  const locale = { locale: language };

  return (
    <Html lang={language}>
      <Tailwind config={emailTheme}>
        <Head />
        <Preview>{m.email_welcome_preview({ handle }, locale)}</Preview>
        <Body className="bg-background text-foreground m-0 py-8 font-sans">
          <Container className="max-w-[520px] px-4">
            <Text className="text-primary m-0 mb-4 text-center text-2xl font-extrabold">
              {m.email_wordmark({}, locale)}
            </Text>
            <Section className="border-border bg-card rounded-2xl border border-solid p-8">
              <Text className="m-0 mb-3 text-xl font-bold">
                {m.email_welcome_greeting({ displayName }, locale)}
              </Text>
              <Text className="m-0 mb-6 text-base leading-6">
                {m.email_welcome_intro({ handle }, locale)}
              </Text>
              <Button
                className="bg-primary text-primary-foreground rounded-xl px-5 py-3 text-base font-semibold no-underline"
                href={appUrl}
              >
                {m.email_welcome_cta({}, locale)}
              </Button>
              <Hr className="border-border mt-8 mb-4" />
              <Text className="text-muted-foreground m-0 text-sm">
                {m.email_welcome_signoff({}, locale)}
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

// The preview server renders the default export with these props.
WelcomeEmail.PreviewProps = {
  appUrl: "https://zenvie.netlify.app/",
  displayName: "Alice Martin",
  handle: "alice",
  language: "en",
} satisfies Parameters<typeof WelcomeEmail>[0];

export default WelcomeEmail;

/**
 * The Welcome email to `recipient`, in `language`: its subject, its HTML, and
 * the same words in plain text for a client that shows no HTML.
 */
export const renderWelcomeEmail = async (
  recipient: WelcomeEmailProps,
  language: Locale
) => {
  const email = <WelcomeEmail {...recipient} language={language} />;

  return {
    html: await render(email),
    subject: m.email_welcome_subject({}, { locale: language }),
    text: await render(email, { plainText: true }),
  };
};
