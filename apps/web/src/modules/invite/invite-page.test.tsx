import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes } from "#/lib/test-utils.tsx";
import { ALICE } from "#/modules/friends/test-utils.tsx";
import { InvitePage } from "#/modules/invite/invite-page.tsx";
import { PreferencesProvider } from "#/modules/preferences/preferences-provider.tsx";

const TOKEN = "AAAAAAAAAAAAAAAAAAAAAA";

const renderInvite = async ({
  pictureHash,
  signedIn,
}: {
  readonly pictureHash: string | null;
  readonly signedIn: boolean;
}) =>
  await renderRoutes({
    "/": () => (
      <PreferencesProvider>
        <InvitePage
          inviter={{ ...ALICE, pictureHash }}
          signedIn={signedIn}
          token={TOKEN}
        />
      </PreferencesProvider>
    ),
  });

/** The inviter's Profile picture, or null for none. */
const inviterPicture = () =>
  page.getByRole("main").element().querySelector('img[src^="/api/"]');

describe("an Invite link's page", () => {
  it("shows a visitor the inviter's Profile picture", async () => {
    await renderInvite({ pictureHash: "0123abcd", signedIn: false });

    await expect
      .element(page.getByRole("link", { name: "Sign in" }))
      .toBeVisible();
    expect(inviterPicture()).toHaveAttribute(
      "src",
      `/api/users/${ALICE.id}/picture/0123abcd`
    );
  });

  it("shows a signed-in User the inviter's Profile picture", async () => {
    await renderInvite({ pictureHash: "0123abcd", signedIn: true });

    await expect
      .element(page.getByRole("button", { name: "Accept" }))
      .toBeVisible();
    expect(inviterPicture()).toHaveAttribute(
      "src",
      `/api/users/${ALICE.id}/picture/0123abcd`
    );
  });

  it("shows the inviter's generated picture without a Profile picture", async () => {
    await renderInvite({ pictureHash: null, signedIn: false });

    await expect
      .element(
        page.getByRole("heading", { name: "Alice invites you to be Friends" })
      )
      .toBeVisible();
    expect(inviterPicture()).toBeNull();
    await expect
      .element(page.getByRole("main").getByRole("presentation"))
      .toBeVisible();
  });
});
