import { createServerFn } from "@tanstack/react-start";
import { Effect, Option } from "effect";

import type { Inviter } from "@zenvie/contracts/friends/friend";

import { callApiInProcess } from "#/lib/in-process-api.ts";

export interface InviteView {
  readonly inviter: typeof Inviter.Type;
  readonly alreadyFriends: boolean;
}

/**
 * The invite of `token`, or `null` when no Invite link has it. Runs on the
 * server, so the page's status and link preview are set before it is sent.
 */
export const getInvite = createServerFn({ method: "GET" })
  .validator((token: string) => token)
  .handler(
    async ({ data: token }): Promise<InviteView | null> =>
      await callApiInProcess((api) =>
        Effect.gen(function* readInvite() {
          const invite = yield* api.friends.invite({ params: { token } }).pipe(
            Effect.map(Option.some),
            Effect.catchTag("InviteNotFound", () =>
              Effect.succeed(Option.none())
            )
          );

          if (Option.isNone(invite)) {
            return null;
          }

          const { inviter } = invite.value;

          // Signed out, or not allowed to read Friends: not Friends as far
          // as this page goes.
          const alreadyFriends = yield* api.friends
            .friend({ params: { handle: inviter.handle } })
            .pipe(
              Effect.as(true),
              Effect.catchTag(
                ["FriendNotFound", "SignedOut", "Forbidden"],
                () => Effect.succeed(false)
              )
            );

          return { alreadyFriends, inviter };
        })
      )
  );
