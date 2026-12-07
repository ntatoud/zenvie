import { describe, expect, it } from "vite-plus/test";

import en from "../messages/en.json" with { type: "json" };
import fr from "../messages/fr.json" with { type: "json" };

type Catalog = Readonly<Record<string, string>>;

const locales = ["en", "fr"] as const;

type Locale = (typeof locales)[number];

const catalogs = { en, fr } satisfies Readonly<Record<Locale, Catalog>>;
const baseLocale: Locale = "en";

const catalogOf = (locale: Locale) => {
  const { $schema: _schema, ...messages } = catalogs[locale];
  const catalog: Catalog = messages;

  return catalog;
};

const placeholdersOf = (message: string) =>
  [...message.matchAll(/\{(?<name>\w+)\}/gu)]
    .map(({ groups }) => groups?.name ?? "")
    .toSorted();

const base = catalogOf(baseLocale);

describe.each(locales.filter((locale) => locale !== baseLocale))(
  "the %s catalog",
  (locale) => {
    const catalog = catalogOf(locale);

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
