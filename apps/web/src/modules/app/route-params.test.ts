import { describe, expect, it } from "vite-plus/test";

const sources = import.meta.glob<string>(
  ["/src/modules/**/*.tsx", "!/src/modules/**/*.test.tsx"],
  { eager: true, import: "default", query: "?raw" }
);

describe("a component of src/modules", () => {
  it("takes its route params as props, never reads them", () => {
    expect(Object.keys(sources)).not.toHaveLength(0);

    const readers = Object.entries(sources)
      .filter(([, source]) => /\buseParams\b/u.test(source))
      .map(([path]) => path);

    expect(readers).toStrictEqual([]);
  });
});
