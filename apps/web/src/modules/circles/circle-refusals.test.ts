import { describe, expect, it } from "vite-plus/test";

import { sameCircleName } from "#/modules/circles/circle-refusals.ts";

describe("two Circle names, as the server's lower(name) compares them", () => {
  it.each([
    ["Family", "family", true],
    ["FAMILY", "Family", true],
    ["Été", "été", true],
    ["ΑΣ", "ασ", true],
    ["ΑΣ", "ας", false],
    ["ας", "ασ", false],
    ["İstanbul", "istanbul", false],
    ["Straße", "STRASSE", false],
    ["Family", "Family ", false],
  ])("%s and %s clash: %s", (left, right, clash) => {
    expect(sameCircleName(left, right)).toBe(clash);
  });
});
