const unaccented = (letter: string) =>
  letter.normalize("NFD").replaceAll(/\p{Mn}/gu, "");

const codePointsBetween = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, index) =>
    String.fromCodePoint(first + index)
  );

const LATIN_1_FIRST = 0xc0;
const LATIN_EXTENDED_B_LAST = 0x2_4f;
const LATIN_EXTENDED_ADDITIONAL_FIRST = 0x1e_00;
const LATIN_EXTENDED_ADDITIONAL_LAST = 0x1e_ff;

const LATIN_ACCENTED_RANGES = [
  [LATIN_1_FIRST, LATIN_EXTENDED_B_LAST],
  [LATIN_EXTENDED_ADDITIONAL_FIRST, LATIN_EXTENDED_ADDITIONAL_LAST],
] as const;

const LATIN_ACCENTED = LATIN_ACCENTED_RANGES.flatMap(([first, last]) =>
  codePointsBetween(first, last)
)
  .filter((letter) => /^[a-z]$/iu.test(unaccented(letter)))
  .join("");

const FINAL_SIGMA = "ς";

const SIGMA = "σ";

export const ACCENTED = `${LATIN_ACCENTED}${FINAL_SIGMA}`;

export const UNACCENTED = `${unaccented(LATIN_ACCENTED).toLowerCase()}${SIGMA}`;

const FOLDED = new Map(
  Array.from(ACCENTED, (letter, index) => [letter, UNACCENTED[index] ?? letter])
);

const SEPARATOR_CHARACTERS = "'’.-";

export const WORD_SEPARATORS = String.raw`[[:space:]${SEPARATOR_CHARACTERS}]+`;

const QUERY_SEPARATORS = new RegExp(
  String.raw`[\s${SEPARATOR_CHARACTERS}]+`,
  "gu"
);

const LIKE_WILDCARDS = /[\\%_]/gu;

export const escapeLike = (text: string) =>
  text.replaceAll(LIKE_WILDCARDS, (character) => `\\${character}`);

/** A query folded as `searchableName` folds a display name, so the two compare. */
export const searchableQuery = (query: string) =>
  Array.from(
    query.normalize("NFC"),
    (letter) => FOLDED.get(letter) ?? letter.toLowerCase()
  )
    .map((letter) => FOLDED.get(letter) ?? letter)
    .join("")
    .replaceAll(QUERY_SEPARATORS, " ")
    .trim();
