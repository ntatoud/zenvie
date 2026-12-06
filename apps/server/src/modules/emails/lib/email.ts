import { Schema } from "effect";

export interface Email {
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

export class EmailNotSent extends Schema.TaggedError<
  EmailNotSent,
  { readonly brand: unique symbol }
>()("EmailNotSent", { cause: Schema.Defect() }) {}
