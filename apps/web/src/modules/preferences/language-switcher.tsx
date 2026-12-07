import { useRouter } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";
import { isLocale, locales } from "@zenvie/i18n/runtime";
import type { Locale } from "@zenvie/i18n/runtime";
import { usePreference } from "@zenvie/ui/preferences";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@zenvie/ui/segmented-control";

import { usePreferences } from "#/modules/preferences/preferences-provider.tsx";

const NAMES = { en: "English", fr: "Français" } as const satisfies Record<
  Locale,
  string
>;

/**
 * Saves the Language chosen, without loading the page again: `PreferencesProvider` renders the app in it, and the
 * router runs `head` again for the title.
 */
export const LanguageSwitcher = () => {
  const { language } = usePreferences();
  const { value } = usePreference(language);
  const router = useRouter();

  return (
    <SegmentedControl
      aria-label={m.language_label()}
      onValueChange={(next) => {
        if (isLocale(next) && next !== value && language.set(next)) {
          document.documentElement.lang = next;
          void router.invalidate();
        }
      }}
      value={value}
    >
      {locales.map((locale) => (
        <SegmentedControlItem key={locale} lang={locale} value={locale}>
          {NAMES[locale]}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
};
