import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import { UsersTable } from "#/modules/admin/users-table.tsx";

describe(UsersTable, () => {
  it("shows each User's mark beside their name", async () => {
    stubApi(() => ({
      body: [
        {
          displayName: "Ada Lovelace",
          email: "ada@example.com",
          handle: "ada",
          id: "user-1",
        },
      ],
      status: 200,
    }));

    await renderRoutes({ "/": UsersTable });

    const name = page.getByRole("cell", { name: "Ada Lovelace" });
    await expect
      .element(name.getByRole("presentation"))
      .toHaveAttribute("src", expect.stringMatching(/^data:image\/svg\+xml/u));
  });
});
