import { RiCircleLine, RiSearchLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";
import { buttonVariants } from "@zenvie/ui/button";

import { PageHeader } from "#/modules/app/page-header.tsx";
import { FriendsAndRequests } from "#/modules/friends/friends-list.tsx";
import { InviteShare } from "#/modules/friends/invite-share.tsx";

export const FriendsPage = () => (
  <div className="flex flex-1 flex-col gap-6">
    <PageHeader
      action={
        <>
          <Link
            aria-label={m.friends_search()}
            className={buttonVariants({ size: "icon-sm", variant: "outline" })}
            to="/friends/search"
          >
            <RiSearchLine aria-hidden />
          </Link>
          <Link
            className={buttonVariants({ size: "sm", variant: "outline" })}
            to="/friends/circles"
          >
            <RiCircleLine aria-hidden />
            {m.circles_title()}
          </Link>
          <InviteShare />
        </>
      }
      title={m.friends_title()}
    />
    <FriendsAndRequests />
  </div>
);
