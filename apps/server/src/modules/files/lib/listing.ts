import { Schema } from "effect";

export class FilesNotListed extends Schema.TaggedError<
  FilesNotListed,
  { readonly brand: unique symbol }
>()("FilesNotListed", { cause: Schema.Defect(), prefix: Schema.String }) {}

/** An object of the bucket: its key, and when it was last written. */
export interface ListedFile {
  readonly key: string;
  readonly lastModified: Date;
}

const XML_ENTITIES = new Map([
  ["&amp;", "&"],
  ["&apos;", "'"],
  ["&gt;", ">"],
  ["&lt;", "<"],
  ["&quot;", '"'],
]);

const unescapeXml = (text: string) =>
  text.replaceAll(
    /&(?:amp|apos|gt|lt|quot);/gu,
    (entity) => XML_ENTITIES.get(entity) ?? entity
  );

const textOf = (xml: string, tag: string) => {
  const found = new RegExp(`<${tag}>(?<text>[^<]*)</${tag}>`, "u").exec(xml)
    ?.groups?.text;

  return found === undefined ? undefined : unescapeXml(found);
};

const listedFileOf = (contents: string) => {
  const key = textOf(contents, "Key");
  const lastModified = new Date(textOf(contents, "LastModified") ?? Number.NaN);

  return key === undefined || Number.isNaN(lastModified.getTime())
    ? []
    : [{ key, lastModified } satisfies ListedFile];
};

/**
 * A page of an S3 ListObjectsV2 answer: its objects, and the token of the
 * next page while it is truncated. An object without a key or a date is left
 * out, so nothing deletes what it cannot date.
 */
export const parseListing = (xml: string) => ({
  files: [...xml.matchAll(/<Contents>(?<contents>.*?)<\/Contents>/gsu)].flatMap(
    ({ groups }) => listedFileOf(groups?.contents ?? "")
  ),
  nextToken: xml.includes("<IsTruncated>true</IsTruncated>")
    ? textOf(xml, "NextContinuationToken")
    : undefined,
});
