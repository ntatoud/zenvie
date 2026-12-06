import { m } from "@zenvie/i18n/messages";

import { PublicLayout } from "#/modules/auth/public-layout.tsx";
import en from "#/modules/legal/content/legal.en.md?raw";
import fr from "#/modules/legal/content/legal.fr.md?raw";
import { LegalDocument } from "#/modules/legal/legal-document.tsx";

/** The day the text of either Language last changed. */
const UPDATED_ON = "2026-12-03";

export const LegalPage = () => (
  <PublicLayout framed={false} legalLinks={false} width="wide">
    <LegalDocument
      sources={{ en, fr }}
      title={m.legal_title()}
      updatedOn={UPDATED_ON}
    />
  </PublicLayout>
);
