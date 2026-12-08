import { MAX_CIRCLES } from "@zenvie/contracts/circles/circle";
import type { Circle } from "@zenvie/contracts/circles/circle";
import { m } from "@zenvie/i18n/messages";

const limitReached = () => m.circles_limit_reached({ limit: MAX_CIRCLES });

const refusals = new Map([
  ["CircleLimitReached", limitReached],
  ["CircleNameTaken", () => m.circles_name_taken()],
  ["CircleNotFound", () => m.circles_gone()],
]);

/** The message for a Circle endpoint's refusal, by its `_tag`; `undefined` for another. */
export const circleRefusal = (refusalTag: string) =>
  refusals.get(refusalTag)?.();

const isOneCodePoint = (text: string) =>
  String.fromCodePoint(text.codePointAt(0) ?? 0) === text;

const foldChar = (char: string) => {
  const lower = char.toLowerCase();

  return isOneCodePoint(lower) ? lower : char;
};

/**
 * Whether two Circle names clash under the server's `lower(name)`, folded one
 * code point at a time: never a final sigma, and a letter whose lowercase is
 * longer kept as it is, so the device refuses no name the server takes.
 */
export const sameCircleName = (left: string, right: string) =>
  Array.from(left, foldChar).join("") === Array.from(right, foldChar).join("");

/**
 * Why the User's `circles` refuse `name` for the Circle `circleId`, none for
 * a new one: the limit, or a name one of the others holds. `undefined` when
 * they take it.
 */
export const refusalOnDevice = (
  circles: readonly Circle[],
  name: string,
  circleId: string | undefined
) => {
  if (circleId === undefined && circles.length >= MAX_CIRCLES) {
    return limitReached();
  }

  const taken = circles.some(
    (circle) => circle.id !== circleId && sameCircleName(circle.name, name)
  );

  return taken ? m.circles_name_taken() : undefined;
};
