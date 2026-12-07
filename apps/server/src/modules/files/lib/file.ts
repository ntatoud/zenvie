import { Schema } from "effect";

export class FileNotStored extends Schema.TaggedError<
  FileNotStored,
  { readonly brand: unique symbol }
>()("FileNotStored", { cause: Schema.Defect(), key: Schema.String }) {}

/** An object to store: its bytes and their media type. */
export interface StoredFile {
  readonly bytes: Uint8Array;
  readonly contentType: string;
}
