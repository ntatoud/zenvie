import { Schema } from "effect";

export class FileNotRead extends Schema.TaggedError<
  FileNotRead,
  { readonly brand: unique symbol }
>()("FileNotRead", { cause: Schema.Defect(), key: Schema.String }) {}
