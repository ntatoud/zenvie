import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  addWish,
  callAs,
  createWishlist,
  hasRacePostgres,
  makeRaceDatabase,
  pictureRequest,
  recordedFiles,
  setWishPicture,
  signUpNext,
  TEST_PASSWORD,
  testApp,
  wishPicturePath,
  withFlagsOn,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";
import { extendedWebp } from "#/test/webp.ts";

interface Copying {
  readonly owner: TestUser;
  readonly targetId: string;
  readonly wishId: string;
}

const paths: readonly {
  readonly name: string;
  readonly held: (copying: Copying) => readonly [string, string];
  readonly racing: (
    handler: ReturnType<typeof testApp>,
    copying: Copying
  ) => Promise<Response>;
  readonly status: number;
  readonly outcomes: readonly {
    readonly copy: number;
    readonly kept: number;
  }[];
}[] = [
  {
    held: ({ wishId }) => ["wishes", wishId],
    name: "a change of the source's picture",
    outcomes: [{ copy: 201, kept: 1 }],
    racing: async (handler, { owner, wishId }) =>
      await handler(
        pictureRequest(
          owner.cookie,
          wishPicturePath(wishId),
          extendedWebp(800, 600)
        )
      ),
    status: 200,
  },
  {
    held: ({ wishId }) => ["wishes", wishId],
    name: "the source Wish's delete",
    outcomes: [
      { copy: 201, kept: 1 },
      { copy: 404, kept: 0 },
    ],
    racing: async (handler, { owner, wishId }) =>
      await callAs(handler, owner, "DELETE", `/wishes/${wishId}`),
    status: 204,
  },
  {
    held: ({ targetId }) => ["wishlists", targetId],
    name: "the target Wishlist's delete",
    outcomes: [
      { copy: 201, kept: 0 },
      { copy: 404, kept: 0 },
    ],
    racing: async (handler, { owner, targetId }) =>
      await callAs(handler, owner, "DELETE", `/wishlists/${targetId}`),
    status: 204,
  },
  {
    held: ({ targetId }) => ["wishlists", targetId],
    name: "the Owner's delete",
    outcomes: [
      { copy: 201, kept: 0 },
      { copy: 404, kept: 0 },
    ],
    racing: async (handler, { owner }) =>
      await callAs(handler, owner, "POST", "/me/delete", {
        password: TEST_PASSWORD,
      }),
    status: 204,
  },
];

describe.skipIf(!hasRacePostgres)("racing a Wish's copy", () => {
  const database = makeRaceDatabase();
  const files = recordedFiles();

  const handler = testApp(withFlagsOn(["copy-wish"], database.layer), {
    files: files.layer,
  });

  afterAll(async () => {
    await database.drop();
  });

  it.each(paths)(
    "with $name never deletes a referenced picture, nor leaves one behind",
    async ({ held, outcomes, racing, status }) => {
      const owner = await signUpNext(handler, "race_copy");
      const source = await createWishlist(handler, owner);
      const target = await createWishlist(handler, owner, { name: "Target" });
      const wish = await addWish(handler, owner, source.id);
      await setWishPicture(handler, owner, wish.id);
      const copying = { owner, targetId: target.id, wishId: wish.id };

      const before = new Set(files.held);
      const release = await database.holdRow(...held(copying));

      const copy = callAs(handler, owner, "POST", `/wishes/${wish.id}/copy`, {
        wishlistId: target.id,
      });

      const other = racing(handler, copying);

      await database.untilWaiting(2);
      await release();

      const [copied, raced] = await Promise.all([copy, other]);

      const kept = [...files.held].filter(
        (key) => !before.has(key) && !key.startsWith(`wish/${wish.id}/`)
      );

      expect(raced.status).toBe(status);
      expect(
        files.deleted.filter(({ referenced }) => referenced)
      ).toStrictEqual([]);
      expect(outcomes).toContainEqual({
        copy: copied.status,
        kept: kept.length,
      });
    }
  );
});
