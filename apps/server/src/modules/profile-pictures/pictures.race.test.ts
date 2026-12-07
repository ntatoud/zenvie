import { readFile } from "node:fs/promises";
import path from "node:path";

import { Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  bodyOf,
  callAs,
  hasRacePostgres,
  makeRaceDatabase,
  PROFILE_PICTURE,
  profilePictureRequest,
  recordedFiles,
  setProfilePicture,
  signUpUser,
  testApp,
} from "#/test/harness.ts";

const SEED_PICTURE = path.resolve(
  import.meta.dirname,
  "../../../../web/public/pictures/2567420a48d6924ec2006914ad3ab511.webp"
);

describe.skipIf(!hasRacePostgres)(
  "racing two changes of one Profile picture",
  () => {
    const database = makeRaceDatabase();
    const files = recordedFiles();

    const handler = testApp(database.layer, { files: files.layer });

    afterAll(async () => {
      await database.drop();
    });

    it("never deletes the object the User's picture names", async () => {
      const other = new Uint8Array(await readFile(SEED_PICTURE));
      const user = await signUpUser(handler, "race_picture");

      await setProfilePicture(handler, user, PROFILE_PICTURE);

      const release = await database.holdRow("users", user.id);

      const toOther = handler(profilePictureRequest(user.cookie, other));
      const back = handler(profilePictureRequest(user.cookie, PROFILE_PICTURE));

      await database.untilWaiting(2);
      await release();

      const responses = await Promise.all([toOther, back]);
      const statuses = responses.map(({ status }) => status);

      const { pictureUrl } = await bodyOf(
        Schema.Struct({ pictureUrl: Schema.String }),
        callAs(handler, user, "GET", "/me")
      );

      expect(statuses).toStrictEqual([200, 200]);
      expect(
        files.deleted.filter(({ referenced }) => referenced)
      ).toStrictEqual([]);
      expect(
        files.deleted
          .map(({ key }) => key)
          .filter((key) => pictureUrl.endsWith(key))
      ).toStrictEqual([]);
    });
  }
);
