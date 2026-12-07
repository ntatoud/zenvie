import { Fragment, createContext, use, useState } from "react";
import type { ReactNode } from "react";

import { getLocale } from "@zenvie/i18n/runtime";
import { Preferences, usePreference } from "@zenvie/ui/preferences";

import { createColorSchemePreference } from "#/modules/preferences/color-scheme-preference.ts";
import { createLanguagePreference } from "#/modules/preferences/language-preference.ts";

const createAppPreferences = (cookie: string | null) => ({
  colorScheme: createColorSchemePreference(cookie),
  language: createLanguagePreference(getLocale()),
});

type AppPreferences = ReturnType<typeof createAppPreferences>;

const PreferencesContext = createContext<AppPreferences | null>(null);

/** The app's Preferences, kept in cookies so the server renders them; one set per request. */
export const PreferencesProvider = ({
  children,
  cookie = null,
}: {
  readonly children: ReactNode;
  readonly cookie?: string | null;
}) => {
  // oxlint-disable-next-line react/hook-use-state -- never set again, so no setter: ui-sdk's way to keep a request's Preferences its own
  const [preferences] = useState(() => createAppPreferences(cookie));
  const { value: language } = usePreference(preferences.language);

  // WARNING: the key remounts the app on a new Language, messages are read at render time and the Compiler memoizes them.
  return (
    <PreferencesContext value={preferences}>
      <Preferences preferences={Object.values(preferences)}>
        <Fragment key={language}>{children}</Fragment>
      </Preferences>
    </PreferencesContext>
  );
};

export const usePreferences = () => {
  const preferences = use(PreferencesContext);

  if (preferences === null) {
    throw new Error("usePreferences is used outside a PreferencesProvider.");
  }

  return preferences;
};
