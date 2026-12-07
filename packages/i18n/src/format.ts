import { getLocale } from "#/paraglide/runtime.js";
import type { Locale } from "#/paraglide/runtime.js";

const dateTimeFormatOf = (locale: Locale) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

const dateTimeFormats: Readonly<Record<Locale, Intl.DateTimeFormat>> = {
  en: dateTimeFormatOf("en"),
  fr: dateTimeFormatOf("fr"),
};

/** A date and time, as people write them in the current Language: "Nov 30, 2026, 3:04 PM", "30 nov. 2026, 15:04". */
export const formatDateTime = (date: Date) =>
  dateTimeFormats[getLocale()].format(date);

const dateFormatOf = (locale: Locale) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

const dateFormats: Readonly<Record<Locale, Intl.DateTimeFormat>> = {
  en: dateFormatOf("en"),
  fr: dateFormatOf("fr"),
};

const dayFormatOf = (locale: Locale) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });

const dayFormats: Readonly<Record<Locale, Intl.DateTimeFormat>> = {
  en: dayFormatOf("en"),
  fr: dayFormatOf("fr"),
};

/** A calendar day kept as `YYYY-MM-DD`, as people write it in the current Language: "Dec 25, 2026", "25 déc. 2026". */
export const formatDay = (day: string) =>
  dayFormats[getLocale()].format(new Date(`${day}T00:00:00Z`));

const DECIMAL_BASE = 10;

/** A day, without its time, as people write it in the current Language: "Nov 30, 2026", "30 nov. 2026". */
export const formatDate = (date: Date) => dateFormats[getLocale()].format(date);

/**
 * The digits after the decimal point of `currency`'s minor unit (ISO 4217): 2 for EUR, 0 for JPY, 3 for KWD. The same
 * in every Language.
 */
export const currencyFractionDigits = (currency: string) =>
  new Intl.NumberFormat("en", { currency, style: "currency" }).resolvedOptions()
    .maximumFractionDigits ?? 2;

/** How many of `currency`'s minor units make one major unit: 100 cents to the euro, 1 yen to the yen. */
export const minorUnitsPerMajor = (currency: string) =>
  DECIMAL_BASE ** currencyFractionDigits(currency);

/**
 * A price kept in minor units of `currency` (ISO 4217, "EUR"), as people write it in the current Language: 123450 is
 * "€1,234.50", "1 234,50 €". The Language sets the separators and where the symbol goes, never the currency.
 */
export const formatPrice = (minor: number, currency: string) =>
  new Intl.NumberFormat(getLocale(), { currency, style: "currency" }).format(
    minor / minorUnitsPerMajor(currency)
  );

const currencyNamesOf = (locale: Locale) =>
  new Intl.DisplayNames(locale, { type: "currency" });

const currencyNames: Readonly<Record<Locale, Intl.DisplayNames>> = {
  en: currencyNamesOf("en"),
  fr: currencyNamesOf("fr"),
};

/** The name of a currency (ISO 4217, "USD") in the current Language: "US Dollar", "dollar des États-Unis". */
export const currencyName = (currency: string) =>
  currencyNames[getLocale()].of(currency) ?? currency;

const MS_PER_SECOND = 1000;

const SECONDS_PER = {
  day: 86_400,
  hour: 3600,
  minute: 60,
  month: 2_592_000,
  week: 604_800,
} as const;

const AGO_UNITS = ["month", "week", "day", "hour", "minute"] as const;

const timeAgoFormatOf = (locale: Locale) =>
  new Intl.RelativeTimeFormat(locale, { numeric: "always", style: "short" });

const nowFormatOf = (locale: Locale) =>
  new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

const timeAgoFormats: Readonly<Record<Locale, Intl.RelativeTimeFormat>> = {
  en: timeAgoFormatOf("en"),
  fr: timeAgoFormatOf("fr"),
};

const nowFormats: Readonly<Record<Locale, Intl.RelativeTimeFormat>> = {
  en: nowFormatOf("en"),
  fr: nowFormatOf("fr"),
};

/**
 * How long before `now` a moment was, in its largest whole unit, as people write it in the current Language: "5 min.
 * ago", "il y a 3 h". Under a minute, "now".
 */
export const formatTimeAgo = (date: Date, now: Date) => {
  const seconds = Math.max(0, (now.getTime() - date.getTime()) / MS_PER_SECOND);
  const unit = AGO_UNITS.find((each) => seconds >= SECONDS_PER[each]);

  return unit === undefined
    ? nowFormats[getLocale()].format(0, "second")
    : timeAgoFormats[getLocale()].format(
        -Math.floor(seconds / SECONDS_PER[unit]),
        unit
      );
};
