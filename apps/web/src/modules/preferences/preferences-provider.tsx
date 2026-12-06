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
  // Never set again, so no setter: ui-sdk's way to keep a request's Preferences its own.
  // oxlint-disable-next-line react/hook-use-state -- see above
  const [preferences] = useState(() => createAppPreferences(cookie));
  const { value: language } = usePreference(preferences.language);

  return (
    <PreferencesContext value={preferences}>
      <Preferences preferences={Object.values(preferences)}>
        {/* A new Language mounts the app again: messages are read at render time and the Compiler memoizes them. */}
        <Fragment key={language}>{children}</Fragment>
      </Preferences>
    </PreferencesContext>
  );
};

export const usePreferences = (): AppPreferences => {
  const preferences = use(PreferencesContext);

  if (preferences === null) {
    throw new Error("usePreferences is used outside a PreferencesProvider.");
  }

  return preferences;
};
