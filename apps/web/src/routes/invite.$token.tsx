import { createFileRoute } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { getInvite } from "#/modules/invite/get-invite.ts";
import { assertInviteOpens } from "#/modules/invite/guard.ts";
import { InviteNotFoundPage } from "#/modules/invite/invite-not-found-page.tsx";
import { InvitePage } from "#/modules/invite/invite-page.tsx";

const NOT_INDEXED = { content: "noindex, nofollow", name: "robots" };

const InviteRoute = () => {
  const { token } = Route.useParams();
  const { inviter } = Route.useLoaderData();
  const { currentUser } = Route.useRouteContext();

  return (
    <InvitePage
      inviter={inviter}
      signedIn={currentUser !== null}
      token={token}
    />
  );
};

export const Route = createFileRoute("/invite/$token")({
  loader: async ({ context: { currentUser }, params: { token } }) => {
    const invite = await getInvite({ data: token });

    assertInviteOpens(invite, currentUser);

    return invite;
  },
  head: ({ loaderData }) => {
    const title =
      loaderData === undefined
        ? pageTitle(m.invite_dead_title())
        : m.invite_document_title({ name: loaderData.inviter.displayName });

    return {
      meta: [{ title }, { content: title, property: "og:title" }, NOT_INDEXED],
    };
  },
  component: InviteRoute,
  notFoundComponent: InviteNotFoundPage,
});
