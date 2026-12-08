import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { Api } from "@zenvie/contracts/api";
import { CurrentUser } from "@zenvie/contracts/auth/current-user";

import { Friends } from "#/modules/friends/lib/service.ts";

export const FriendsHandlers = HttpApiBuilder.group(
  Api,
  "friends",
  Effect.fn(function* FriendsHandlers(handlers) {
    const friends = yield* Friends;

    return handlers.handleAll({
      accept: ({ params }) =>
        CurrentUser.use(({ id }) => friends.accept(id, params.token)),
      acceptRequest: ({ params }) =>
        CurrentUser.use(({ id }) => friends.acceptRequest(id, params.handle)),
      cancelRequest: ({ params }) =>
        CurrentUser.use(({ id }) => friends.cancelRequest(id, params.handle)),
      declineRequest: ({ params }) =>
        CurrentUser.use(({ id }) => friends.declineRequest(id, params.handle)),
      friend: ({ params }) =>
        CurrentUser.use(({ id }) => friends.friend(id, params.handle)),
      invite: ({ params }) => friends.invite(params.token),
      inviteLink: () => CurrentUser.use(({ id }) => friends.inviteLink(id)),
      list: () => CurrentUser.use(({ id }) => friends.list(id)),
      regenerateInviteLink: () =>
        CurrentUser.use(({ id }) => friends.regenerateInviteLink(id)),
      removal: ({ params }) =>
        CurrentUser.use(({ id }) => friends.removal(id, params.handle)),
      remove: ({ params }) =>
        CurrentUser.use(({ id }) => friends.remove(id, params.handle)),
      requests: () => CurrentUser.use(({ id }) => friends.requests(id)),
      search: ({ query }) =>
        CurrentUser.use(({ id }) => friends.search(id, query.query)),
      sendRequest: ({ params }) =>
        CurrentUser.use(({ id }) => friends.sendRequest(id, params.handle)),
    });
  })
);
