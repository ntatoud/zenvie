import { RiCloseLine, RiMoreLine } from "@remixicon/react";

import type { FriendRequest } from "@zenvie/contracts/friends/friend-request";
import { m } from "@zenvie/i18n/messages";
import { buttonVariants } from "@zenvie/ui/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@zenvie/ui/menu";

import { UserMark } from "#/modules/app/user-mark.tsx";
import { useCancelRequest } from "#/modules/friends/friend-request-actions.tsx";
import { NameAndHandle } from "#/modules/friends/name-and-handle.tsx";

export const PendingRequestRow = ({
  request,
}: {
  readonly request: typeof FriendRequest.Type;
}) => {
  const cancelling = useCancelRequest(request);

  return (
    <li className="flex items-center gap-1 pr-2">
      <div className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 opacity-60">
        <UserMark pictureUrl={request.pictureUrl} userId={request.id} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <NameAndHandle
            displayName={request.displayName}
            handle={request.handle}
          />
          <span className="text-muted-foreground text-xs">
            {m.friends_request_pending()}
          </span>
        </span>
      </div>
      <Menu>
        <MenuTrigger
          render={
            <button
              aria-label={m.friends_menu({ name: request.displayName })}
              className={buttonVariants({
                className: "cursor-pointer",
                size: "icon",
                variant: "ghost",
              })}
              disabled={cancelling.isPending}
              type="button"
            />
          }
        >
          <RiMoreLine aria-hidden />
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem
            destructive
            onSelect={() => {
              cancelling.mutate({ params: { handle: request.handle } });
            }}
          >
            <RiCloseLine aria-hidden />
            {m.friends_request_cancel()}
          </MenuItem>
        </MenuContent>
      </Menu>
    </li>
  );
};
