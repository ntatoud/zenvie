import { Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

import {
  addWish,
  bodyOf,
  callAs,
  createWishlist,
  hasRacePostgres,
  makeRaceDatabase,
  PROFILE_PICTURE,
  pictureRequest,
  recordedFiles,
  setWishPicture,
  signUpUser,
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
