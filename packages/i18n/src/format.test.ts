import { describe, expect, it } from "vite-plus/test";

import {
  currencyFractionDigits,
  currencyName,
  formatDate,
  formatDay,
  formatDateTime,
  formatPrice,
  formatTimeAgo,
} from "#/format.ts";
import { paraglideMiddleware } from "#/paraglide/server.js";

const formattedIn = async (
  locale: string,
  format: () => string
): Promise<string> => {
  let formatted = "";

  await paraglideMiddleware(
    new Request("https://zenvie.localhost/", {
      headers: { cookie: `language=${locale}` },
    }),
    () => {
      formatted = format();

      return new Response();
    }
  );

  return formatted;
};

const date = new Date(Date.UTC(2026, 10, 30, 15, 4));

describe("the formats of the current Language", () => {
  it("write a price with the separators and the symbol where each Language puts them", async () => {
    // Intl separates thousands in French with a narrow no-break space, and the symbol with a no-break space.
    await expect(
      formattedIn("en", () => formatPrice(123_450, "EUR"))
    ).resolves.toBe("€1,234.50");
    await expect(
      formattedIn("fr", () => formatPrice(123_450, "EUR"))
    ).resolves.toBe("1 234,50 €");
  });

  it.each([
    [1500, "JPY", "¥1,500"],
    [1125, "KWD", "KWD\u00A01.125"],
    [0, "USD", "$0.00"],
  ])(
    "read a price as minor units of its currency: %i %s is %s",
    async (minor, currency, shown) => {
      await expect(
        formattedIn("en", () => formatPrice(minor, currency))
      ).resolves.toBe(shown);
    }
  );

  it("name a currency in each Language's words", async () => {
    await expect(formattedIn("en", () => currencyName("USD"))).resolves.toBe(
      "US Dollar"
    );
    await expect(formattedIn("fr", () => currencyName("USD"))).resolves.toBe(
      "dollar des États-Unis"
    );
  });

  it("write a date in each Language's words", async () => {
    await expect(
      formattedIn("en", () => formatDateTime(date))
    ).resolves.toContain("Nov 30, 2026");
    await expect(
      formattedIn("fr", () => formatDateTime(date))
    ).resolves.toContain("30 nov. 2026");
  });

  it("write a day without its time in each Language's words", async () => {
    await expect(formattedIn("en", () => formatDate(date))).resolves.toBe(
      "Nov 30, 2026"
    );
    await expect(formattedIn("fr", () => formatDate(date))).resolves.toBe(
      "30 nov. 2026"
    );
  });

  it.each([
    [0, "en", "now"],
    [5 * 60, "en", "5 min. ago"],
    [3 * 3600, "fr", "il y a 3\u00A0h"],
    [2 * 86_400, "en", "2 days ago"],
    [20 * 86_400, "fr", "il y a 2 sem."],
    [80 * 86_400, "en", "2 mo. ago"],
  ])(
    "write how long ago a moment was, in its largest unit: %i seconds in %s is %s",
    async (seconds, locale, shown) => {
      const now = new Date(date.getTime() + seconds * 1000);

      await expect(
        formattedIn(locale, () => formatTimeAgo(date, now))
      ).resolves.toBe(shown);
    }
  );

  it("write a calendar day the same in every time zone", async () => {
    // A day has no time zone: 1 January stays 1 January west of UTC too.
    await expect(
      formattedIn("en", () => formatDay("2026-01-01"))
    ).resolves.toBe("Jan 1, 2026");
    await expect(
      formattedIn("fr", () => formatDay("2026-12-25"))
    ).resolves.toBe("25 déc. 2026");
  });
});

describe("the minor unit of a currency", () => {
  it.each([
    ["EUR", 2],
    ["JPY", 0],
    ["KWD", 3],
  ])("has %s with %i digits after the decimal point", (currency, digits) => {
    expect(currencyFractionDigits(currency)).toBe(digits);
  });
});
