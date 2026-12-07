import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes } from "#/lib/test-utils.tsx";
import { ALICE } from "#/modules/friends/test-utils.tsx";
import { InvitePage } from "#/modules/invite/invite-page.tsx";
import { PreferencesProvider } from "#/modules/preferences/preferences-provider.tsx";

const TOKEN = "AAAAAAAAAAAAAAAAAAAAAA";

const renderInvite = async ({
  pictureUrl,
  signedIn,
}: {
  readonly pictureUrl: string | null;
  readonly signedIn: boolean;
}) =>
  await renderRoutes({
    "/": () => (
      <PreferencesProvider>
        <InvitePage
          inviter={{ ...ALICE, pictureUrl }}
          signedIn={signedIn}
          token={TOKEN}
        />
      </PreferencesProvider>
    ),
  });

const inviterPicture = () =>
  page.getByRole("main").element().querySelector('img[src^="/pictures/"]');

describe("an Invite link's page", () => {
  it("shows a visitor the inviter's Profile picture", async () => {
    await renderInvite({
      pictureUrl: "/pictures/0123abcd.webp",
      signedIn: false,
    });

    await expect
      .element(page.getByRole("link", { name: "Sign in" }))
      .toBeVisible();
    expect(inviterPicture()).toHaveAttribute("src", "/pictures/0123abcd.webp");
  });

  it("shows a signed-in User the inviter's Profile picture", async () => {
    await renderInvite({
      pictureUrl: "/pictures/0123abcd.webp",
      signedIn: true,
    });

    await expect
      .element(page.getByRole("button", { name: "Accept" }))
      .toBeVisible();
    expect(inviterPicture()).toHaveAttribute("src", "/pictures/0123abcd.webp");
  });

  it("shows the inviter's generated picture without a Profile picture", async () => {
    await renderInvite({ pictureUrl: null, signedIn: false });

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
