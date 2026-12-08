import { Result, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

import {
  wishFormSchema,
  wishFormValues,
} from "#/modules/wishlists/wish-form.ts";

const filled = {
  note: "",
  pictureAddress: "",
  price: "",
  title: "A bike",
  url: "",
};

const decodeIn = (currency: string, values: typeof filled) =>
  Schema.decodeUnknownSync(wishFormSchema(currency))(values);

const refusalIn = (currency: string, values: typeof filled) => {
  const result = Schema.decodeUnknownResult(wishFormSchema(currency))(values);

  return Result.isFailure(result)
    ? /validation_wish_\w+/u.exec(result.failure.message)?.[0]
    : undefined;
};

const decodeOwnedWish = Schema.decodeUnknownSync(OwnedWish);

const wish = (price: number | null) =>
  decodeOwnedWish({
    contentUpdatedAt: new Date(),
    createdAt: new Date(),
    id: "0196f0c4-0000-7000-8000-000000000001",
    imageUrl: "https://example.com/bike.jpg",
    note: "The blue one",
    pictureUrl: null,
    price,
    title: "A bike",
    url: "https://example.com/bike",
  });

describe("the Wish form, its empty fields", () => {
  it("sends a Wish with only a title, its empty fields as null", () => {
    expect(decodeIn("EUR", filled)).toStrictEqual({
      note: null,
      pictureAddress: null,
      price: null,
      title: "A bike",
      url: null,
    });
  });

  it("sends a blank link, picture address and note as null", () => {
    expect(
      decodeIn("EUR", { ...filled, note: "  ", pictureAddress: " ", url: " " })
    ).toMatchObject({
      note: null,
      pictureAddress: null,
      url: null,
    });
  });
});

describe("the Wish form, its price", () => {
  it.each([
    ["EUR", "25", 2500],
    ["EUR", "25.5", 2550],
    ["EUR", "25,50", 2550],
    ["EUR", " 1 234.56 ", 123_456],
    ["EUR", "0", 0],
    ["JPY", "1500", 1500],
    ["KWD", "1.125", 1125],
  ])(
    "reads a price in %s written %j as %i minor units",
    (currency, price, minor) => {
      expect(decodeIn(currency, { ...filled, price }).price).toBe(minor);
    }
  );

  it.each([
    ["EUR", "abc", "validation_wish_price_invalid"],
    ["EUR", "-5", "validation_wish_price_invalid"],
    ["EUR", "2.505", "validation_wish_price_invalid"],
    ["JPY", "15.5", "validation_wish_price_invalid"],
    ["EUR", "1000000", "validation_wish_price_too_high"],
  ])("refuses a price in %s written %j", (currency, price, message) => {
    expect(refusalIn(currency, { ...filled, price })).toBe(message);
  });

  it("accepts the highest price, 999,999.99 in EUR", () => {
    expect(decodeIn("EUR", { ...filled, price: "999999.99" }).price).toBe(
      99_999_999
    );
  });
});

describe("the Wish form, its refused values", () => {
  it.each([
    [
      "a blank title",
      { ...filled, title: "  " },
      "validation_wish_title_required",
    ],
    [
      "a link that is not a web link",
      { ...filled, url: "bike" },
      "validation_wish_url_invalid",
    ],
    [
      "a picture address that is not a web link",
      { ...filled, pictureAddress: "bike.jpg" },
      "validation_wish_url_invalid",
    ],
    [
      "a note over 1000 characters",
      { ...filled, note: "a".repeat(1001) },
      "validation_wish_note_too_long",
    ],
  ])("refuses %s", (_case, values, message) => {
    expect(refusalIn("EUR", values)).toBe(message);
  });
});

describe("the Wish form, its starting values", () => {
  it("starts empty to add a Wish", () => {
    expect(wishFormValues(null, "EUR")).toStrictEqual({
      note: "",
      pictureAddress: "",
      price: "",
      title: "",
      url: "",
    });
  });

  it.each([
    ["EUR", 2550, "25.50"],
    ["EUR", 5, "0.05"],
    ["JPY", 1500, "1500"],
    ["EUR", null, ""],
  ])(
    "starts from the Wish to edit it, its price in %s %j written %j",
    (currency, price, text) => {
      expect(wishFormValues(wish(price), currency)).toStrictEqual({
        note: "The blue one",
        pictureAddress: "",
        price: text,
        title: "A bike",
        url: "https://example.com/bike",
      });
    }
  );
});
