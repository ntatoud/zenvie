/**
 * The pictures the web app serves from `public/pictures`, by file name: the
 * seed's Profile pictures, named by their hash.
 */
export const STATIC_PICTURES = [
  "2567420a48d6924ec2006914ad3ab511.webp",
  "fd81ec656c32d4420ca15e395737f45b.webp",
] as const;

const PICTURES_PATH = "/pictures";

const staticPictures = new Set<string>(STATIC_PICTURES);

/**
 * Where the placeholder file store says an object lives: the static picture
 * of the same name when the app serves one, the generic placeholder otherwise,
 * since the placeholder stores nothing.
 */
export const placeholderUrlOf = (key: string) => {
  const name = key.slice(key.lastIndexOf("/") + 1);

  return staticPictures.has(name)
    ? `${PICTURES_PATH}/${name}`
    : `${PICTURES_PATH}/placeholder.webp`;
};
