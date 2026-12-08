import type { FriendRequest } from "@zenvie/contracts/friends/friend-request";
import { m } from "@zenvie/i18n/messages";
import { ListCard } from "@zenvie/ui/list-card";

import { AnswerRequestButtons } from "#/modules/friends/friend-request-actions.tsx";
import { UserRow } from "#/modules/friends/user-row.tsx";

export const ReceivedRequests = ({
  received,
}: {
  readonly received: readonly (typeof FriendRequest.Type)[];
}) =>
  received.length === 0 ? null : (
    <section aria-labelledby="friend-requests" className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold" id="friend-requests">
        {m.friends_requests_title()}
      </h2>
      <ListCard>
        {received.map((request) => (
          <UserRow
            actions={<AnswerRequestButtons user={request} />}
            key={request.id}
            status={m.friends_request_received()}
            user={request}
          />
        ))}
      </ListCard>
    </section>
  );
