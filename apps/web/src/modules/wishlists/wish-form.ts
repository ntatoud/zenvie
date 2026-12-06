import { Schema, SchemaTransformation } from "effect";

import { validationMessage } from "@zenvie/contracts/validation-message";
import {
  WishNote,
  WishPrice,
  WishTitle,
  WishUrl,
} from "@zenvie/contracts/wishlists/wish";
import { optionalText } from "@zenvie/form";
import {
  currencyFractionDigits,
  minorUnitsPerMajor,
} from "@zenvie/i18n/format";

// Spaces are dropped, so "1 234,50" reads as written in French.
const withoutSpaces = SchemaTransformation.transform<string, string>({
  decode: (text) => text.replaceAll(/\s/gu, ""),
  encode: (text) => text,
});

const PriceText = (currency: string) => {
  const digits = currencyFractionDigits(currency);
  const scale = minorUnitsPerMajor(currency);

  const pattern =
    digits === 0
      ? /^\d+$/u
      : new RegExp(String.raw`^\d+(?:[.,]\d{1,${digits}})?$`, "u");

  const toMinorUnits = SchemaTransformation.transform<number | null, string>({
    decode: (text) => {
      if (text === "") {
        return null;
      }

      const [units = "", fraction = ""] = text.split(/[.,]/u);

      return Number(units) * scale + Number(fraction.padEnd(digits, "0"));
    },
    encode: (minor) => {
      if (minor === null) {
        return "";
      }

      if (digits === 0) {
        return String(minor);
      }

      const fraction = String(minor % scale).padStart(digits, "0");

      return `${Math.floor(minor / scale)}.${fraction}`;
    },
  });

  return Schema.String.pipe(
    Schema.decodeTo(Schema.String, withoutSpaces),
    Schema.check(
      Schema.makeFilter(
        (text: string) => text === "" || pattern.test(text),
        validationMessage("validation_wish_price_invalid")
      )
    ),
    Schema.decodeTo(Schema.NullOr(WishPrice), toMinorUnits)
  );
};

export const wishFormSchema = (currency: string) =>
  Schema.Struct({
    imageUrl: optionalText(WishUrl),
    note: optionalText(WishNote),
    price: PriceText(currency),
    title: WishTitle,
    url: optionalText(WishUrl),
  });

export interface WishContent {
  readonly imageUrl: string | null;
  readonly note: string | null;
  readonly price: number | null;
  readonly title: string;
  readonly url: string | null;
}

export const wishFormValues = (
  wish: WishContent | null,
  currency: string
): ReturnType<typeof wishFormSchema>["Encoded"] =>
  wish === null
    ? { imageUrl: "", note: "", price: "", title: "", url: "" }
    : Schema.encodeSync(wishFormSchema(currency))({
        imageUrl: wish.imageUrl,
        note: wish.note,
        price: wish.price,
        title: wish.title,
        url: wish.url,
      });
