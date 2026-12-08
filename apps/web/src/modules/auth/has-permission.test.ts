import { describe, expect, it } from "vite-plus/test";

import type { User } from "@zenvie/contracts/auth/current-user";

import { hasPermission } from "#/modules/auth/has-permission.ts";

const userWith = (role: (typeof User.Type)["role"]) =>
  ({
    displayName: "Ada",
    email: "ada@zenvie.dev",
    findableByName: true,
    handle: "ada",
    id: "0196f0c4-0000-7000-8000-000000000001",
    pictureUrl: null,
    role,
  }) satisfies typeof User.Type;

describe("checking a Permission", () => {
  it("grants users:list to an Admin", () => {
    expect(hasPermission(userWith("admin"), "users:list")).toBeTruthy();
  });

  it("refuses users:list to a User without a Role", () => {
    expect(hasPermission(userWith(null), "users:list")).toBeFalsy();
  });

  it("refuses an undeclared Permission, even to an Admin", () => {
    expect(hasPermission(userWith("admin"), undefined)).toBeFalsy();
  });
});
