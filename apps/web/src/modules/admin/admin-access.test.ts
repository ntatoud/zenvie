import { describe, expect, it } from "vite-plus/test";

import {
  ADMIN_AREA,
  isAdminPage,
  mayOpenAdminPage,
} from "#/modules/admin/admin-access.ts";
import { getRouter } from "#/router.tsx";

const admin = {
  displayName: "Admin",
  email: "admin@zenvie.dev",
  findableByName: true,
  handle: "admin",
  id: "0196f0c4-0000-7000-8000-000000000001",
  pictureUrl: null,
  role: "admin" as const,
};

const user = {
  displayName: "User",
  email: "user@zenvie.dev",
  findableByName: true,
  handle: "user",
  id: "0196f0c4-0000-7000-8000-000000000002",
  pictureUrl: null,
  role: null,
};

const router = getRouter();

describe("the pages of the Admin area", () => {
  it("each declare the Permission they require", () => {
    const { routesById } = router;

    const isRouteId = (id: string): id is keyof typeof routesById =>
      Object.hasOwn(routesById, id);

    const undeclared = Object.keys(routesById)
      .filter(isRouteId)
      .filter(
        (id) =>
          isAdminPage(id) &&
          routesById[id].options.staticData?.requiredPermission === undefined
      );

    expect(undeclared).toStrictEqual([]);
  });
});

describe("opening a page of the Admin area", () => {
  it("lets an Admin open Users", () => {
    expect(
      mayOpenAdminPage(admin, router.matchRoutes("/admin/users"))
    ).toBeTruthy();
  });

  it("refuses Users to a User without a Role", () => {
    expect(
      mayOpenAdminPage(user, router.matchRoutes("/admin/users"))
    ).toBeFalsy();
  });

  it("refuses a page that declares no Permission, even to an Admin", () => {
    const matches = [
      { routeId: ADMIN_AREA, staticData: {} },
      { routeId: `${ADMIN_AREA}/undeclared`, staticData: {} },
    ];

    expect(mayOpenAdminPage(admin, matches)).toBeFalsy();
  });
});
