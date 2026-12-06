import { Markdown } from "@tanstack/markdown/react";
import type {
  MarkdownComponentProps,
  MarkdownComponents,
} from "@tanstack/markdown/react";

import { formatDay } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { getLocale } from "@zenvie/i18n/runtime";
import type { Locale } from "@zenvie/i18n/runtime";

import { BackButton } from "#/modules/app/back-button.tsx";
import { PublicPageHeader } from "#/modules/auth/public-page-header.tsx";

const SectionHeading = ({
  children,
  ...props
}: MarkdownComponentProps<"h2">) => (
  <h2
    className="font-heading mt-4 text-lg font-semibold tracking-tight"
    {...props}
  >
    {children}
  </h2>
);

const Paragraph = (props: MarkdownComponentProps<"p">) => (
  <p
    className="text-foreground/90 text-sm leading-relaxed text-pretty"
    {...props}
  />
);

const Anchor = ({ children, ...props }: MarkdownComponentProps<"a">) => (
  <a
    className="text-primary underline underline-offset-4"
    rel="noreferrer"
    target="_blank"
    {...props}
  >
    {children}
  </a>
);

const List = (props: MarkdownComponentProps<"ul">) => (
  <ul
    className="text-foreground/90 flex list-disc flex-col gap-1 ps-5 text-sm leading-relaxed text-pretty"
    {...props}
  />
);

const InlineCode = (props: MarkdownComponentProps<"code">) => (
  <code className="bg-muted rounded px-1 font-mono text-xs" {...props} />
);

const COMPONENTS = {
  a: Anchor,
  code: InlineCode,
  h2: SectionHeading,
  p: Paragraph,
  ul: List,
} satisfies MarkdownComponents;

export const LegalDocument = ({
  sources,
  title,
  updatedOn,
}: {
  readonly sources: Readonly<Record<Locale, string>>;
  readonly title: string;
  /** `YYYY-MM-DD`. */
  readonly updatedOn: string;
}) => (
  <article className="flex flex-col gap-2">
    <BackButton label={m.legal_back()} to="/" withText />
    <PublicPageHeader
      description={m.legal_last_updated({ date: formatDay(updatedOn) })}
      title={title}
    />
    <Markdown components={COMPONENTS}>{sources[getLocale()]}</Markdown>
  </article>
);
