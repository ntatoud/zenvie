import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes } from "#/lib/test-utils.tsx";
import { PrivacyNotice } from "#/modules/auth/privacy-notice.tsx";

describe(PrivacyNotice, () => {
  it("says signing up accepts the Privacy policy, linked", async () => {
    await renderRoutes({ "/": PrivacyNotice });

    await expect
      .element(
        page.getByText("By creating an account, you accept the privacy policy")
      )
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "the privacy policy" }))
      .toHaveAttribute("href", "/privacy");
  });
});
