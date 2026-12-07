import { Schema } from "effect";

export class FileNotDeleted extends Schema.TaggedError<
  FileNotDeleted,
  { readonly brand: unique symbol }
>()("FileNotDeleted", { cause: Schema.Defect(), key: Schema.String }) {}
