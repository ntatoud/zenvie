import { describe, expect, it } from "vite-plus/test";

import { groupByAge } from "#/modules/notifications/notification-groups.ts";

const now = new Date(2026, 11, 3, 15, 0);

const at = (day: number, hour: number) => ({
  at: new Date(2026, day > 3 ? 10 : 11, day, hour),
});

const groupsOf = (items: readonly { readonly at: Date }[]) =>
  groupByAge(items, (item) => item.at, now).map(({ age, items: grouped }) => [
    age,
    grouped.map((item) => item.at.getDate()),
  ]);

describe(groupByAge, () => {
  it("splits by calendar day: today, yesterday, the 7 days before, and earlier", () => {
    expect(
      groupsOf([at(3, 1), at(2, 23), at(2, 0), at(1, 12), at(26, 1), at(25, 9)])
    ).toStrictEqual([
      ["today", [3]],
      ["yesterday", [2, 2]],
      ["week", [1, 26]],
      ["earlier", [25]],
    ]);
  });

  it("leaves out an empty group, and keeps the order inside each", () => {
    expect(groupsOf([at(1, 12), at(1, 9), at(20, 1)])).toStrictEqual([
      ["week", [1, 1]],
      ["earlier", [20]],
    ]);
  });
});
