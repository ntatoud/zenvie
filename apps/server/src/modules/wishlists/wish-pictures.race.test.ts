import { Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

import {
  addWish,
  bodyOf,
  befriendUsers,
  callAs,
  createWishlist,
  hasRacePostgres,
  makeRaceDatabase,
  PROFILE_PICTURE,
  pictureRequest,
  recordedFiles,
  setWishPicture,
  signUpUser,
  TEST_PASSWORD,
  testApp,
  wishPicturePath,
} from "#/test/harness.ts";
import { extendedWebp } from "#/test/webp.ts";

describe.skipIf(!hasRacePostgres)(
  "racing two changes of one Wish picture",
  () => {
    const database = makeRaceDatabase();
    const files = recordedFiles();

    const handler = testApp(database.layer, { files: files.layer });

    afterAll(async () => {
      await database.drop();
    });

    it("never deletes an object a Wish references, and keeps the one the picture names", async () => {
      const owner = await signUpUser(handler, "race_wish_picture");
      const wishlist = await createWishlist(handler, owner);
      const wish = await addWish(handler, owner, wishlist.id);
      const path = wishPicturePath(wish.id);

      await setWishPicture(handler, owner, wish.id);

      const release = await database.holdRow("wishes", wish.id);

      const toOther = handler(
        pictureRequest(owner.cookie, path, extendedWebp(800, 600))
      );

      const back = handler(pictureRequest(owner.cookie, path, PROFILE_PICTURE));

      await database.untilWaiting(2);
      await release();

      const responses = await Promise.all([toOther, back]);
      const statuses = responses.map(({ status }) => status);

      const [current] = await bodyOf(
        Schema.Array(OwnedWish),
        callAs(handler, owner, "GET", `/wishlists/${wishlist.id}/wishes`)
      );

      expect(statuses).toStrictEqual([200, 200]);
      expect(
        files.deleted.filter(({ referenced }) => referenced)
      ).toStrictEqual([]);
      expect(
        [...files.held].filter(
          (key) => current?.pictureUrl?.endsWith(key) === true
        )
      ).toHaveLength(1);
    });
  }
);

describe.skipIf(!hasRacePostgres)(
  "racing a Wish picture's change with a delete Postgres runs",
  () => {
    const database = makeRaceDatabase();
    const files = recordedFiles();

    const handler = testApp(database.layer, { files: files.layer });

    afterAll(async () => {
      await database.drop();
    });

    const race = async (
      hold: readonly [string, string],
      deleting: () => Promise<Response>,
      setting: () => Promise<Response>,
      wishId: string
    ) => {
      const release = await database.holdRow(...hold);
      const deletion = deleting();
      const change = setting();

      await database.untilWaiting(2);
      await release();

      const [deleted, changed] = await Promise.all([deletion, change]);

      return {
        deleted: deleted.status,
        held: [...files.held].filter((key) =>
          key.startsWith(`wish/${wishId}/`)
        ),
        referencedDeletes: files.deleted.filter(({ referenced }) => referenced),
        set: changed.status,
      };
    };

    it("leaves no picture on a Wish of a deleted Wishlist", async () => {
      const owner = await signUpUser(handler, "race_wishlist_delete");
      const wishlist = await createWishlist(handler, owner);
      const wish = await addWish(handler, owner, wishlist.id);
      await setWishPicture(handler, owner, wish.id);

      const outcome = await race(
        ["wishlists", wishlist.id],
        async () =>
          await callAs(handler, owner, "DELETE", `/wishlists/${wishlist.id}`),
        async () =>
          await handler(
            pictureRequest(
              owner.cookie,
              wishPicturePath(wish.id),
              extendedWebp(800, 600)
            )
          ),
        wish.id
      );

      expect(outcome).toMatchObject({
        deleted: 204,
        held: [],
        referencedDeletes: [],
      });
      expect([200, 404]).toContain(outcome.set);
    });

    it("leaves no picture on a Wish of a deleted User", async () => {
      const owner = await signUpUser(handler, "race_user_delete");
      const wishlist = await createWishlist(handler, owner);
      const wish = await addWish(handler, owner, wishlist.id);
      await setWishPicture(handler, owner, wish.id);

      const outcome = await race(
        ["wishlists", wishlist.id],
        async () =>
          await callAs(handler, owner, "POST", "/me/delete", {
            password: TEST_PASSWORD,
          }),
        async () =>
          await handler(
            pictureRequest(
              owner.cookie,
              wishPicturePath(wish.id),
              extendedWebp(800, 600)
            )
          ),
        wish.id
      );

      expect(outcome).toMatchObject({
        deleted: 204,
        held: [],
        referencedDeletes: [],
      });
      expect([200, 404]).toContain(outcome.set);
    });

    it("leaves no picture on a Secret Wish once its Friendship ends", async () => {
      const owner = await signUpUser(handler, "race_friend_owner");
      const adder = await signUpUser(handler, "race_friend_adder");
      await befriendUsers(handler, owner, adder);
      const wishlist = await createWishlist(handler, owner);

      const secret = await bodyOf(
        Schema.Struct({ id: Schema.String }),
        callAs(
          handler,
          adder,
          "POST",
          `/friends/${owner.handle}/wishlists/${wishlist.id}/secret-wishes`,
          {
            imageUrl: null,
            note: null,
            price: null,
            reserve: false,
            title: "A secret",
            url: null,
          }
        ),
        201
      );

      await setWishPicture(handler, adder, secret.id, { secret: true });

      const outcome = await race(
        ["wishes", secret.id],
        async () =>
          await callAs(handler, owner, "DELETE", `/friends/${adder.handle}`),
        async () =>
          await handler(
            pictureRequest(
              adder.cookie,
              wishPicturePath(secret.id, true),
              extendedWebp(800, 600)
            )
          ),
        secret.id
      );

      expect(outcome).toMatchObject({
        deleted: 204,
        held: [],
        referencedDeletes: [],
      });
      expect([200, 404]).toContain(outcome.set);
    });

    it("leaves no picture on a Secret Wish whose adder deletes themselves", async () => {
      const owner = await signUpUser(handler, "race_adder_owner");
      const adder = await signUpUser(handler, "race_adder_delete");
      await befriendUsers(handler, owner, adder);
      const wishlist = await createWishlist(handler, owner);

      const secret = await bodyOf(
        Schema.Struct({ id: Schema.String }),
        callAs(
          handler,
          adder,
          "POST",
          `/friends/${owner.handle}/wishlists/${wishlist.id}/secret-wishes`,
          {
            imageUrl: null,
            note: null,
            price: null,
            reserve: false,
            title: "A secret",
            url: null,
          }
        ),
        201
      );

      const outcome = await race(
        ["wishes", secret.id],
        async () =>
          await callAs(handler, adder, "POST", "/me/delete", {
            password: TEST_PASSWORD,
          }),
        async () =>
          await handler(
            pictureRequest(
              adder.cookie,
              wishPicturePath(secret.id, true),
              extendedWebp(800, 600)
            )
          ),
        secret.id
      );

      expect(outcome).toMatchObject({
        deleted: 204,
        held: [],
        referencedDeletes: [],
      });
      expect([200, 404]).toContain(outcome.set);
    });

    it("deletes an Owner and ends their Friendship with a Secret Wish's adder without a deadlock", async () => {
      const owner = await signUpUser(handler, "race_both_owner");
      const adder = await signUpUser(handler, "race_both_adder");
      await befriendUsers(handler, owner, adder);
      const wishlist = await createWishlist(handler, owner);

      const secret = await bodyOf(
        Schema.Struct({ id: Schema.String }),
        callAs(
          handler,
          adder,
          "POST",
          `/friends/${owner.handle}/wishlists/${wishlist.id}/secret-wishes`,
          {
            imageUrl: null,
            note: null,
            price: null,
            reserve: false,
            title: "A secret",
            url: null,
          }
        ),
        201
      );

      const release = await database.holdRow("wishes", secret.id);

      const deletion = callAs(handler, owner, "POST", "/me/delete", {
        password: TEST_PASSWORD,
      });

      await database.untilWaiting(1);

      const removal = callAs(
        handler,
        adder,
        "DELETE",
        `/friends/${owner.handle}`
      );

      await database.untilWaiting(2);
      await release();

      const [deleted, removed] = await Promise.all([deletion, removal]);

      expect(deleted.status).toBe(204);
      expect([204, 404]).toContain(removed.status);
    });

    it("ends a Friendship that empties an Audience while its Wishlist is deleted, without a deadlock", async () => {
      const owner = await signUpUser(handler, "race_narrow_owner");
      const adder = await signUpUser(handler, "race_narrow_adder");
      await befriendUsers(handler, owner, adder);

      const wishlist = await createWishlist(handler, owner, {
        audience: { circleIds: [], friendIds: [adder.id], kind: "some" },
      });

      const secret = await bodyOf(
        Schema.Struct({ id: Schema.String }),
        callAs(
          handler,
          adder,
          "POST",
          `/friends/${owner.handle}/wishlists/${wishlist.id}/secret-wishes`,
          {
            imageUrl: null,
            note: null,
            price: null,
            reserve: false,
            title: "A secret",
            url: null,
          }
        ),
        201
      );

      const release = await database.holdRow("wishes", secret.id);

      const removal = callAs(
        handler,
        adder,
        "DELETE",
        `/friends/${owner.handle}`
      );

      await database.untilWaiting(1);

      const deletion = callAs(
        handler,
        owner,
        "DELETE",
        `/wishlists/${wishlist.id}`
      );

      await database.untilWaiting(2);
      await release();

      const responses = await Promise.all([removal, deletion]);

      expect(responses.map(({ status }) => status)).toStrictEqual([204, 204]);
    });

    it("deletes a User who empties an Audience while its Wishlist is deleted, without a deadlock", async () => {
      const owner = await signUpUser(handler, "race_nd_owner");
      const adder = await signUpUser(handler, "race_nd_adder");
      await befriendUsers(handler, owner, adder);

      const wishlist = await createWishlist(handler, owner, {
        audience: { circleIds: [], friendIds: [adder.id], kind: "some" },
      });

      const secret = await bodyOf(
        Schema.Struct({ id: Schema.String }),
        callAs(
          handler,
          adder,
          "POST",
          `/friends/${owner.handle}/wishlists/${wishlist.id}/secret-wishes`,
          {
            imageUrl: null,
            note: null,
            price: null,
            reserve: false,
            title: "A secret",
            url: null,
          }
        ),
        201
      );

      const release = await database.holdRow("wishes", secret.id);

      const removal = callAs(handler, adder, "POST", "/me/delete", {
        password: TEST_PASSWORD,
      });

      await database.untilWaiting(1);

      const deletion = callAs(
        handler,
        owner,
        "DELETE",
        `/wishlists/${wishlist.id}`
      );

      await database.untilWaiting(2);
      await release();

      const responses = await Promise.all([removal, deletion]);

      expect(responses.map(({ status }) => status)).toStrictEqual([204, 204]);
    });

    it("ends a Friendship while the Owner changes the Audience naming the Friend, without a deadlock", async () => {
      const owner = await signUpUser(handler, "race_aud_owner");
      const friend = await signUpUser(handler, "race_aud_friend");
      await befriendUsers(handler, owner, friend);

      const wishlist = await createWishlist(handler, owner, {
        audience: { circleIds: [], friendIds: [friend.id], kind: "some" },
      });

      const release = await database.holdRow("wishlists", wishlist.id);

      const removal = callAs(
        handler,
        friend,
        "DELETE",
        `/friends/${owner.handle}`
      );

      await database.untilWaiting(1);

      const change = callAs(
        handler,
        owner,
        "PUT",
        `/wishlists/${wishlist.id}/audience`,
        { audience: { kind: "only-me" } }
      );

      await database.untilWaiting(2);
      await release();

      const responses = await Promise.all([removal, change]);

      expect(responses.map(({ status }) => status)).toStrictEqual([204, 200]);
    });

    it("deletes a User while the Owner changes the Audience naming them, without a deadlock", async () => {
      const owner = await signUpUser(handler, "race_audd_owner");
      const friend = await signUpUser(handler, "race_audd_friend");
      await befriendUsers(handler, owner, friend);

      const wishlist = await createWishlist(handler, owner, {
        audience: { circleIds: [], friendIds: [friend.id], kind: "some" },
      });

      const release = await database.holdRow("wishlists", wishlist.id);

      const removal = callAs(handler, friend, "POST", "/me/delete", {
        password: TEST_PASSWORD,
      });

      await database.untilWaiting(1);

      const change = callAs(
        handler,
        owner,
        "PUT",
        `/wishlists/${wishlist.id}/audience`,
        { audience: { kind: "only-me" } }
      );

      await database.untilWaiting(2);
      await release();

      const responses = await Promise.all([removal, change]);

      expect(responses.map(({ status }) => status)).toStrictEqual([204, 200]);
    });
  }
);
