import { Schema, Layer } from "effect";
import { HttpRouter } from "effect/http";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { Circle } from "@zenvie/contracts/circles/circle";
import {
  FriendWishlistList,
  OpenedFriendWishlist,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import { ReservedGroup } from "@zenvie/contracts/wishlists/reserved";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import { AppLayer } from "#/app.ts";
import {
  apiRequest as request,
  befriendUsers,
  lazyWebHandler,
  signUpUser,
  TestDatabase,
  TestEnv,
  TestEmails,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeList = Schema.decodeUnknownSync(
  Schema.toCodecJson(FriendWishlistList)
);

const decodeOpened = Schema.decodeUnknownSync(
  Schema.toCodecJson(OpenedFriendWishlist)
);

const decodeReserved = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(ReservedGroup))
);

const decodeWish = Schema.decodeUnknownSync(Schema.toCodecJson(OwnedWish));
const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));
const decodeCircle = Schema.decodeUnknownSync(Schema.toCodecJson(Circle));

const decodeId = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.String }));

const decodeTag = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

const { handler, dispose } = lazyWebHandler(() =>
  HttpRouter.toWebHandler(
    AppLayer.pipe(Layer.provide([TestDatabase, TestEnv, TestEmails])),
    { disableLogger: true }
  )
);

type Viewer = TestUser;

const call = async (
  viewer: Viewer,
  method: "DELETE" | "GET" | "POST" | "PUT",
  path: string,
  body?: ApiBody
) => await handler(request(method, path, viewer.cookie, body));

/** The body of a call that must answer `status`. */
const expectStatus = async (response: Response, status: number) => {
  expect(response.status).toBe(status);

  if (status === 204) {
    return null;
  }

  const body: unknown = await response.json();

  return body;
};

let viewers = 0;

const join = async (): Promise<Viewer> => {
  viewers += 1;

  return await signUpUser(handler, `seer_${viewers}`, `Seer ${viewers}`);
};

const makeFriends = async (owner: Viewer, friend: Viewer) => {
  await befriendUsers(handler, owner, friend);
};

/** A Circle of `owner`, named `name`, holding `members`. */
const circleOf = async (
  owner: Viewer,
  name: string,
  members: readonly Viewer[]
) => {
  const { id } = decodeCircle(
    await expectStatus(await call(owner, "POST", "/circles", { name }), 201)
  );

  await Promise.all(
    members.map(async (member) => {
      await expectStatus(
        await call(owner, "PUT", `/circles/${id}/friends/${member.handle}`),
        204
      );
    })
  );

  return id;
};

/** A Wishlist of `owner` with `audience`, holding one Wish. */
const wishlistFor = async (owner: Viewer, name: string, audience: ApiBody) => {
  const { id } = decodeWishlist(
    await expectStatus(
      await call(owner, "POST", "/wishlists", {
        audience,
        currency: "EUR",
        name,
      }),
      201
    )
  );

  const wish = decodeWish(
    await expectStatus(
      await call(owner, "POST", `/wishlists/${id}/wishes`, {
        imageUrl: null,
        note: null,
        price: null,
        title: `A gift from ${name}`,
        url: null,
      }),
      201
    )
  );

  return { id, wishId: wish.id };
};

const setAudience = async (owner: Viewer, id: string, audience: ApiBody) => {
  await expectStatus(
    await call(owner, "PUT", `/wishlists/${id}/audience`, { audience }),
    200
  );
};

const listedBy = async (viewer: Viewer, owner: Viewer) =>
  decodeList(
    await expectStatus(
      await call(viewer, "GET", `/friends/${owner.handle}/wishlists`),
      200
    )
  ).wishlists;

const namesSeenBy = async (viewer: Viewer, owner: Viewer) => {
  const listed = await listedBy(viewer, owner);

  return listed.map(({ name }) => name).toSorted();
};

const statusAndTag = async (response: Response) => ({
  status: response.status,
  tag: decodeTag(await response.json())._tag,
});

const ALL_FRIENDS = { kind: "all-friends" };

const ONLY_ME = { kind: "only-me" };

const some = (circleIds: readonly string[], friendIds: readonly string[]) => ({
  circleIds,
  friendIds,
  kind: "some",
});

describe("a Friend sees only the Wishlists in their Audience", () => {
  let owner: Viewer = { cookie: "", email: "", handle: "", id: "" };
  // In Circles `a` and `b`.
  let twoCircles: Viewer = { cookie: "", email: "", handle: "", id: "" };
  // In Circle `a` only.
  let oneCircle: Viewer = { cookie: "", email: "", handle: "", id: "" };
  // Picked by name on `byName`; in no Circle.
  let picked: Viewer = { cookie: "", email: "", handle: "", id: "" };
  // A Friend in no Circle, picked nowhere.
  let outsider: Viewer = { cookie: "", email: "", handle: "", id: "" };

  let lists = {
    all: { id: "", wishId: "" },
    byName: { id: "", wishId: "" },
    circleA: { id: "", wishId: "" },
    circleB: { id: "", wishId: "" },
    onlyMe: { id: "", wishId: "" },
  };

  beforeAll(async () => {
    [owner, twoCircles, oneCircle, picked, outsider] = [
      await join(),
      await join(),
      await join(),
      await join(),
      await join(),
    ];

    await Promise.all(
      [twoCircles, oneCircle, picked, outsider].map(async (friend) => {
        await makeFriends(owner, friend);
      })
    );

    const circleA = await circleOf(owner, "A", [twoCircles, oneCircle]);
    const circleB = await circleOf(owner, "B", [twoCircles]);

    lists = {
      all: await wishlistFor(owner, "All", ALL_FRIENDS),
      byName: await wishlistFor(owner, "By name", some([], [picked.id])),
      circleA: await wishlistFor(owner, "Circle A", some([circleA], [])),
      circleB: await wishlistFor(owner, "Circle B", some([circleB], [])),
      onlyMe: await wishlistFor(owner, "Only me", ONLY_ME),
    };
  });

  afterAll(dispose);

  describe("GET /api/friends/:handle/wishlists", () => {
    it("lists, for each Friend, All Friends and the Some naming them or a Circle of theirs, never Only me", async () => {
      await expect(namesSeenBy(twoCircles, owner)).resolves.toStrictEqual([
        "All",
        "Circle A",
        "Circle B",
      ]);
      await expect(namesSeenBy(oneCircle, owner)).resolves.toStrictEqual([
        "All",
        "Circle A",
      ]);
      await expect(namesSeenBy(picked, owner)).resolves.toStrictEqual([
        "All",
        "By name",
      ]);
      await expect(namesSeenBy(outsider, owner)).resolves.toStrictEqual([
        "All",
      ]);
    });

    it("says of each Wishlist only whether it is shared with all Friends", async () => {
      const listed = await listedBy(twoCircles, owner);

      expect(
        listed.map(({ name, sharedWithAllFriends }) => ({
          name,
          sharedWithAllFriends,
        }))
      ).toStrictEqual(
        expect.arrayContaining([
          { name: "All", sharedWithAllFriends: true },
          { name: "Circle A", sharedWithAllFriends: false },
          { name: "Circle B", sharedWithAllFriends: false },
        ])
      );
      expect(
        Object.keys(
          listed.find(({ name }) => name === "Circle A") ?? {}
        ).toSorted()
      ).toStrictEqual([
        "currency",
        "eventDate",
        "id",
        "isPast",
        "name",
        "sharedWithAllFriends",
        "wishCount",
      ]);
    });
  });

  describe("GET /api/friends/:handle/wishlists/:id", () => {
    it("opens a Wishlist in the Friend's Audience, saying whether it is shared with all Friends", async () => {
      const opened = decodeOpened(
        await expectStatus(
          await call(
            picked,
            "GET",
            `/friends/${owner.handle}/wishlists/${lists.byName.id}`
          ),
          200
        )
      );

      expect(opened.wishlist).toMatchObject({
        id: lists.byName.id,
        sharedWithAllFriends: false,
      });
    });

    it("answers the 404 of an unknown Wishlist for one outside the Friend's Audience", async () => {
      const paths = [
        [outsider, lists.onlyMe.id],
        [outsider, lists.byName.id],
        [outsider, lists.circleA.id],
        [oneCircle, lists.circleB.id],
        [picked, lists.circleA.id],
      ] as const;

      const answers = await Promise.all(
        paths.map(
          async ([viewer, id]) =>
            await statusAndTag(
              await call(
                viewer,
                "GET",
                `/friends/${owner.handle}/wishlists/${id}`
              )
            )
        )
      );

      expect(answers).toStrictEqual(
        paths.map(() => ({ status: 404, tag: "FriendNotFound" }))
      );
    });
  });

  describe("Reservations", () => {
    it("answers 404 to a Friend who reserves, or edits a Reservation on, a Wish outside their Audience", async () => {
      const reserve = await call(
        outsider,
        "POST",
        `/wishes/${lists.circleA.wishId}/reservation`,
        { comment: null }
      );

      await expect(statusAndTag(reserve)).resolves.toStrictEqual({
        status: 404,
        tag: "WishNotFound",
      });

      const target = await wishlistFor(
        owner,
        "Fleeting",
        some([], [picked.id])
      );

      await expectStatus(
        await call(picked, "POST", `/wishes/${target.wishId}/reservation`, {
          comment: "Mine",
        }),
        201
      );
      await setAudience(owner, target.id, ONLY_ME);

      const edit = await call(
        picked,
        "PUT",
        `/wishes/${target.wishId}/reservation`,
        { comment: "Still mine" }
      );

      await expect(statusAndTag(edit)).resolves.toStrictEqual({
        status: 404,
        tag: "WishNotFound",
      });
    });

    it("answers 404 to a Friend who edits or cancels on a Wish outside their Audience, reserved by another or by nobody", async () => {
      const target = await wishlistFor(
        owner,
        "Out of sight",
        some([], [picked.id])
      );

      const hidden = [lists.onlyMe.wishId, target.wishId];

      await expectStatus(
        await call(picked, "POST", `/wishes/${target.wishId}/reservation`, {
          comment: null,
        }),
        201
      );

      const answers = await Promise.all(
        hidden.flatMap((wishId) => [
          call(outsider, "PUT", `/wishes/${wishId}/reservation`, {
            comment: "Hers",
          }).then(statusAndTag),
          call(outsider, "DELETE", `/wishes/${wishId}/reservation`).then(
            statusAndTag
          ),
        ])
      );

      expect(answers).toStrictEqual(
        answers.map(() => ({ status: 404, tag: "WishNotFound" }))
      );
    });

    it("keeps the Reservation of a Friend who lost sight of the Wishlist: still reserved for others, live and unmarked in Reserved, and cancellable", async () => {
      const target = await wishlistFor(
        owner,
        "Shrinking",
        some([], [picked.id, outsider.id])
      );

      await expectStatus(
        await call(picked, "POST", `/wishes/${target.wishId}/reservation`, {
          comment: "Mine",
        }),
        201
      );
      await setAudience(owner, target.id, some([], [outsider.id]));

      await expect(namesSeenBy(picked, owner)).resolves.not.toContain(
        "Shrinking"
      );

      const seenByOther = decodeOpened(
        await expectStatus(
          await call(
            outsider,
            "GET",
            `/friends/${owner.handle}/wishlists/${target.id}`
          ),
          200
        )
      );

      expect(seenByOther.wishlist.wishes[0]?.reservation).toMatchObject({
        isMine: false,
        reserver: { id: picked.id },
      });

      const reserved = decodeReserved(
        await expectStatus(await call(picked, "GET", "/reservations"), 200)
      );

      expect(
        reserved
          .flatMap(({ reservations }) => reservations)
          .find(({ wishId }) => wishId === target.wishId)
      ).toMatchObject({
        state: { _tag: "Active" },
        updatedSinceReserved: false,
        wishlistName: "Shrinking",
      });

      const cancelled = await call(
        picked,
        "DELETE",
        `/wishes/${target.wishId}/reservation`
      );

      expect(cancelled.status).toBe(204);
    });

    it("lets a Friend let in by a Circle reserve, edit and cancel", async () => {
      const path = `/wishes/${lists.circleA.wishId}/reservation`;

      const reserved = await call(oneCircle, "POST", path, { comment: "Mine" });

      const edited = await call(oneCircle, "PUT", path, {
        comment: "Still mine",
      });

      const cancelled = await call(oneCircle, "DELETE", path);

      expect(
        [reserved, edited, cancelled].map(({ status }) => status)
      ).toStrictEqual([201, 200, 204]);
    });
  });

  describe("Secret Wishes", () => {
    it("lets a Friend let in by a Circle add one, edit it and delete it", async () => {
      const fields = {
        imageUrl: null,
        note: null,
        price: null,
        reserve: false,
        title: "Surprise",
        url: null,
      };

      const { id } = decodeId(
        await expectStatus(
          await call(
            oneCircle,
            "POST",
            `/friends/${owner.handle}/wishlists/${lists.circleA.id}/secret-wishes`,
            fields
          ),
          201
        )
      );

      const edited = await call(oneCircle, "PUT", `/secret-wishes/${id}`, {
        ...fields,
        title: "Bigger surprise",
      });

      const deleted = await call(oneCircle, "DELETE", `/secret-wishes/${id}`);

      expect([edited.status, deleted.status]).toStrictEqual([200, 204]);
    });
  });
});
