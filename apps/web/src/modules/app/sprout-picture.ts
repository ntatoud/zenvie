import { Avatar, Style } from "@dicebear/core/lite";
import sprouts from "@dicebear/styles/sprouts.json";

const style = new Style(sprouts);

const MARKS = ["mark-1", "mark-2", "mark-3", "mark-4"] as const;

export type Mark = (typeof MARKS)[number];

interface SproutPicture {
  readonly mark: Mark;
  readonly src: string;
}

const MAX_PICTURES = 500;
const pictures = new Map<string, SproutPicture>();

const HASH_BASE = 31;
const HASH_MODULUS = 1_000_003;

const markOf = (userId: string) => {
  let hash = 0;

  for (const char of userId) {
    hash = (hash * HASH_BASE + (char.codePointAt(0) ?? 0)) % HASH_MODULUS;
  }

  return MARKS[hash % MARKS.length] ?? MARKS[0];
};

/**
 * A User's generated picture, a Sprouts flower pot, as a data URI: the same for the same id on
 * the server and in the browser, so a rename keeps it and hydration matches. Still, and drawn
 * here, never fetched from DiceBear. Its background is left to the page, a CSS variable the
 * picture cannot read, so the mark follows the theme (the Christmas one too).
 */
export const sproutPicture = (userId: string) => {
  const known = pictures.get(userId);

  if (known !== undefined) {
    pictures.delete(userId);
    pictures.set(userId, known);

    return known;
  }

  const picture: SproutPicture = {
    mark: markOf(userId),
    src: new Avatar(style, {
      animation: false,
      backgroundColor: [],
      idRandomization: false,
      seed: userId,
    }).toDataUri(),
  };

  pictures.set(userId, picture);

  if (pictures.size > MAX_PICTURES) {
    const [oldest] = pictures.keys();

    if (oldest !== undefined) {
      pictures.delete(oldest);
    }
  }

  return picture;
};
