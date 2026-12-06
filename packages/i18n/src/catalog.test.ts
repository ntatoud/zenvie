import { describe, expect, it } from "vite-plus/test";

import { baseLocale, locales } from "#/paraglide/runtime.js";

// Imported, not read from disk, so a change to a catalog reruns this test (`vp run test` runs the affected ones).
import en from "../messages/en.json" with { type: "json" };
import fr from "../messages/fr.json" with { type: "json" };

type Catalog = Readonly<Record<string, string>>;

const catalogs: Readonly<Record<(typeof locales)[number], Catalog>> = {
  en,
  fr,
};

const catalogOf = (locale: (typeof locales)[number]): Catalog => {
  const { $schema: _schema, ...messages } = catalogs[locale];

  return messages;
};

const placeholdersOf = (message: string): readonly string[] =>
  [...message.matchAll(/\{(?<name>\w+)\}/gu)]
    .map(({ groups }) => groups?.name ?? "")
    .toSorted();

const base = catalogOf(baseLocale);

describe.each(locales.filter((locale) => locale !== baseLocale))(
  "the %s catalog",
  (locale) => {
    const catalog = catalogOf(locale);

    // At runtime a missing message falls back to English; the check keeps it from shipping that way.
    it("has every message of the English one, and no other", () => {
      expect(Object.keys(catalog).toSorted()).toStrictEqual(
        Object.keys(base).toSorted()
      );
    });

    it("fills the same placeholders as the English one", () => {
      for (const [key, message] of Object.entries(base)) {
        expect(
          placeholdersOf(catalog[key] ?? ""),
          `${locale}: ${key}`
        ).toStrictEqual(placeholdersOf(message));
      }
    });
  }
);
