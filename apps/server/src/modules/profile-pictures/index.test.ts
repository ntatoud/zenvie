import { createHash } from "node:crypto";

import { Schema } from "effect";
import { OpenApi } from "effect/http-api";
import { describe, expect, it } from "vite-plus/test";

import { Api } from "@zenvie/contracts/api";
import { PictureUrl } from "@zenvie/contracts/profile-pictures/profile-picture";

import {
  bodyOf,
  browserHeaders,
  callAs,
  FILES_URL,
  PROFILE_PICTURE,
  profilePictureRequest,
  recordedFiles,
  refusalOf,
  setProfilePicture,
  signUpNext,
  statusOf,
  TEST_APP_URL,
  TEST_PASSWORD,
  testApp,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

const files = recordedFiles();

const handler = testApp(undefined, { files: files.layer });

const bytes = (base64: string) =>
  Uint8Array.from(Buffer.from(base64, "base64"));

const lossless = bytes(
  "UklGRpQDAABXRUJQVlA4TIcDAAAv/8A/ADkCSVu87Y/of3yjkG0EaP60B/EiDHz0fwIEPu0Mf0gO4DaOpHL+8Ux8mNntu2UAlD8E2Ta9xf1FRyBp44q/+gMS20aOpG3gcqhBuV12V094/3yAABBIgAi6CUEguAmAugsAwf+g7sJ6EItE4C4EcRM3dRcwoLuDuDuaFw7iJgDqJmB44SAkeHIQ5xj46wGhxyEUMUSeHBx8JOaSoPn1HJDTvvCP5CAbNJmXoZkzHbiZGZu+pqXOwfk/8TUm9ka8qijMvQ7lf1OJbg7+ZdGmtVqL0k3mAIX9Q8SOhygNmnj8dDA+mPO0OThwOmO3n+8WSd8QmMsgfVI7XpduLqPvulJNCwPNyLqrQPYi7t+IVWas2b576zO2Ct+JMrvKwG+E+74r6XTdqUn3jbdW/auoaSj5Hypqm4K1N+fbUIbKJHWRr+/qft1hYVIvQHf3WODwStrZpAZRlBEReEmiKJmrPOhRN0dbd44HTZEdmrgDD1FCM4jUTursVhsk5UDT1Y8If9A82Ab77lHuvvvb81YMxlqJEqs/3uwaeJC+a6/QFBagefhXFUXf1mpNRODxSZ0J0zNEPfgu8ZS9NsbAXwIoGYxuJg50N0pjqw/iC0S8XWsFKHjfVQwGmiJZOoz7DuKI1EVGaLKbvgTUStA8iE/qeI89NP+6G9UqikioHXUox1Y/vOo2SRbfKQYDTbF637X5Zivyc931E+rmhqAZou8uVoGmhfPOJ0TqeKdlTrjvu5Fk81as1neN0HcvhdpFUIGI2yV1EXyBplWBiBeum9e6hpvnN2JZaNbSd/2U7x68+8a/kQkxGICKtubtOn3XVi5ih1z23cu3Vg5q2uHjd994B6TufkMZWv+NX2iSF9NxzivITIjUmedJEemTktdV4vGXaQ4Wdd/2++6D0c3Efd9V1ALNjtLRuxw6sSgd9gPBkWbZq5wcjAKg4loSiB6IA90qikKg6YPSyZVK6mIk0CT1slfJDwQX31U2BdANkA4xmBkrklY8sqFIfQhySJQIzdmxF3EPTQFVjoYRUUuZ67P6d0AcZDACkewzUheDsVZi77hvUgg0nWwo212jIYHYFDTFtoDmqwV1JNAUg5mxInnd36vSsIbHTtu7oxhqF4Op/qJmgUgGIxCJ+3SInqzVhem+BZQ9NtgixiioXVzQAjFvQRXWZuxVTOrJT0W9fq2y2EkVDwAA"
);

const notSquare = bytes(
  "UklGRvAAAABXRUJQVlA4IOQAAACwEQCdASoAAf8APtFosVMoJiSioCgBABoJaW7hdrEDAliAAAJ7APfbJyHvtk5EfEb7zK3c8XJyHvtk5D32ych77c6m8XJyHvtk5D32ych77ZOQ99snIfQvpdrxcnIfQvpdrxcnIe+2TkPfbKBl4uTkPfbJyHvtk5D32ych77ZOQ+hfS7Xi5OQ99snIe+2TkPfbJyHvrAAA/v8VO/8OvIyQH//5Kf95X67tqLQDEwweAzvf1079nJZ05SuGIywWymEDuK0QamLfKettLRME77bLWNpMkYAbvpk4ziAN70ycZxAAAAA="
);

const VP8X_CHUNK_BYTES = 10;
const FLAGS_BYTES = 4;
const RIFF_HEADER_BYTES = 8;
const CHUNK_HEADER_BYTES = 8;
const IMAGE_AT = 30;
const SIXTEEN_BITS = 2 ** 16;

const uint24 = (value: number) => [
  value % 256,
  Math.floor(value / 256) % 256,
  Math.floor(value / SIXTEEN_BITS),
];

const uint32 = (value: number) => [
  ...uint24(value % 2 ** 24),
  Math.floor(value / 2 ** 24),
];

const ascii = (text: string) => [...new TextEncoder().encode(text)];

const extended = (width: number, height: number, length = 64) => {
  const webp = new Uint8Array(length);

  webp.set([
    ...ascii("RIFF"),
    ...uint32(length - RIFF_HEADER_BYTES),
    ...ascii("WEBPVP8X"),
    ...uint32(VP8X_CHUNK_BYTES),
    ...Array.from({ length: FLAGS_BYTES }, () => 0),
    ...uint24(width - 1),
    ...uint24(height - 1),
    ...ascii("VP8L"),
    ...uint32(length - IMAGE_AT - CHUNK_HEADER_BYTES),
  ]);

  return webp;
};

const cut = (webp: Uint8Array, length: number) => webp.slice(0, length);

const resized = (webp: Uint8Array, length: number) => {
  const copy = new Uint8Array(length);

  copy.set(webp.subarray(0, length));
  copy.set(uint32(length - RIFF_HEADER_BYTES), ascii("RIFF").length);

  return copy;
};

const putPicture = async (
  cookie: string | undefined,
  body: Uint8Array<ArrayBuffer>
) => await handler(profilePictureRequest(cookie, body));

const CHUNK = new Uint8Array(64 * 1024);

const putEndless = async (cookie: string, declared?: number) => {
  let read = 0;
  const headers = new Headers(browserHeaders);
  headers.set("content-type", "image/webp");
  headers.set("cookie", cookie);

  if (declared !== undefined) {
    headers.set("content-length", String(declared));
  }

  const body = new ReadableStream(
    {
      pull: (controller) => {
        read += CHUNK.length;
        controller.enqueue(CHUNK);
      },
    },
    { highWaterMark: 0 }
  );

  const init = { body, duplex: "half", headers, method: "PUT" };

  const response = await handler(
    new Request(`${TEST_APP_URL}/api/me/picture`, init)
  );

  return { read: () => read, response };
};

const setPicture = async (user: TestUser, body: Uint8Array<ArrayBuffer>) =>
  await setProfilePicture(handler, user, body);

const deletePicture = async (user: TestUser | undefined) =>
  await callAs(handler, user, "DELETE", "/me/picture");

const pictureUrlOfMe = async (user: TestUser) => {
  const me = await bodyOf(
    Schema.Struct({ pictureUrl: PictureUrl }),
    callAs(handler, user, "GET", "/me")
  );

  return me.pictureUrl;
};

const keyOf = (user: TestUser, picture: Uint8Array) =>
  `profile/${user.id}/${createHash("sha256").update(picture).digest("hex").slice(0, 32)}.webp`;

const storedKeys = () => files.stored.map(({ key }) => key);

const deletesOf = (user: TestUser) =>
  files.deleted.filter(({ key }) => key.startsWith(`profile/${user.id}/`));

const deleteMe = async (user: TestUser) =>
  await callAs(handler, user, "POST", "/me/delete", {
    password: TEST_PASSWORD,
  });

const newUser = async () => await signUpNext(handler, "picture");

describe("Profile pictures", () => {
  it("gives a new User no picture", async () => {
    const user = await newUser();

    await expect(pictureUrlOfMe(user)).resolves.toBeNull();
  });

  it("stores the picture at a key of its User and its hash, as a WebP, and answers its URL, which `me` answers too", async () => {
    const user = await newUser();

    const url = await setPicture(user, PROFILE_PICTURE);

    expect(url).toBe(`${FILES_URL}/${keyOf(user, PROFILE_PICTURE)}`);
    expect(files.stored.at(-1)).toStrictEqual({
      bytes: PROFILE_PICTURE,
      contentType: "image/webp",
      key: keyOf(user, PROFILE_PICTURE),
    });
    await expect(pictureUrlOfMe(user)).resolves.toBe(url);
  });

  it("takes a lossless and an extended WebP too", async () => {
    const user = await newUser();

    await expect(setPicture(user, lossless)).resolves.toBeTypeOf("string");
    await expect(setPicture(user, extended(256, 256))).resolves.toBeTypeOf(
      "string"
    );
  });

  it("replaces the picture: a new URL, and the old object deleted once the change commits", async () => {
    const user = await newUser();

    const first = await setPicture(user, PROFILE_PICTURE);
    const second = await setPicture(user, lossless);

    expect(second).not.toBe(first);
    await expect(pictureUrlOfMe(user)).resolves.toBe(second);
    expect(deletesOf(user)).toStrictEqual([
      { inTransaction: false, key: keyOf(user, PROFILE_PICTURE) },
    ]);
  });

  it("deletes nothing when the same picture is set again", async () => {
    const user = await newUser();

    await setPicture(user, PROFILE_PICTURE);
    await setPicture(user, PROFILE_PICTURE);

    expect(deletesOf(user)).toStrictEqual([]);
  });

  it("stores the same picture apart for each User who sets it", async () => {
    const ada = await newUser();
    const grace = await newUser();

    await setPicture(ada, PROFILE_PICTURE);
    await setPicture(grace, PROFILE_PICTURE);

    expect(storedKeys()).toStrictEqual(
      expect.arrayContaining([
        keyOf(ada, PROFILE_PICTURE),
        keyOf(grace, PROFILE_PICTURE),
      ])
    );
  });

  it("refuses a body that is not a WebP, keeping the picture", async () => {
    const user = await newUser();
    const url = await setPicture(user, PROFILE_PICTURE);

    const response = await putPicture(
      user.cookie,
      new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000AVI LIST")
    );

    await expect(refusalOf(response)).resolves.toStrictEqual({
      status: 415,
      tag: "PictureNotWebp",
    });
    await expect(pictureUrlOfMe(user)).resolves.toBe(url);
  });

  it.each([
    ["a header alone", resized(extended(256, 256), IMAGE_AT)],
    ["a file cut short", cut(PROFILE_PICTURE, PROFILE_PICTURE.length - 1)],
    [
      "a file cut short, its RIFF size too",
      resized(PROFILE_PICTURE, PROFILE_PICTURE.length - 1),
    ],
    ["bytes after its last chunk", resized(extended(256, 256), 66)],
  ])("refuses %s as no WebP", async (_case, body) => {
    const user = await newUser();

    const response = await putPicture(user.cookie, body);

    await expect(refusalOf(response)).resolves.toStrictEqual({
      status: 415,
      tag: "PictureNotWebp",
    });
    await expect(pictureUrlOfMe(user)).resolves.toBeNull();
  });

  it.each([
    ["256×255", notSquare],
    ["512×512", extended(512, 512)],
    ["255×256", extended(255, 256)],
  ])("refuses a WebP of %s", async (_size, body) => {
    const user = await newUser();

    const response = await putPicture(user.cookie, body);

    await expect(refusalOf(response)).resolves.toStrictEqual({
      status: 422,
      tag: "PictureWrongSize",
    });
    await expect(pictureUrlOfMe(user)).resolves.toBeNull();
  });

  it("refuses a WebP over 200 KB", async () => {
    const user = await newUser();

    const response = await putPicture(
      user.cookie,
      extended(256, 256, 200 * 1024 + 1)
    );

    await expect(refusalOf(response)).resolves.toStrictEqual({
      status: 413,
      tag: "PictureTooLarge",
    });
  });

  it("refuses a body declared over 200 KB without reading it", async () => {
    const user = await newUser();

    const { read, response } = await putEndless(user.cookie, 200 * 1024 + 1);

    await expect(refusalOf(response)).resolves.toStrictEqual({
      status: 413,
      tag: "PictureTooLarge",
    });
    expect(read()).toBe(0);
  });

  it("stops reading a body of no declared length past 200 KB", async () => {
    const user = await newUser();

    const { read, response } = await putEndless(user.cookie);

    await expect(refusalOf(response)).resolves.toStrictEqual({
      status: 413,
      tag: "PictureTooLarge",
    });
    expect(read()).toBeLessThan(1024 * 1024);
    await expect(pictureUrlOfMe(user)).resolves.toBeNull();
  });

  it("takes a WebP of exactly 200 KB", async () => {
    const user = await newUser();

    await expect(
      setPicture(user, extended(256, 256, 200 * 1024))
    ).resolves.toBeTypeOf("string");
  });

  it("answers 401 without a Session", async () => {
    await expect(
      statusOf(putPicture(undefined, PROFILE_PICTURE))
    ).resolves.toBe(401);
  });

  it("removes the picture: no URL in `me`, and its object deleted once the change commits", async () => {
    const user = await newUser();
    await setPicture(user, PROFILE_PICTURE);

    await expect(statusOf(deletePicture(user))).resolves.toBe(204);
    await expect(pictureUrlOfMe(user)).resolves.toBeNull();
    expect(deletesOf(user)).toStrictEqual([
      { inTransaction: false, key: keyOf(user, PROFILE_PICTURE) },
    ]);
  });

  it("removes nothing, and succeeds, when there is no picture", async () => {
    const user = await newUser();

    await expect(statusOf(deletePicture(user))).resolves.toBe(204);
    await expect(pictureUrlOfMe(user)).resolves.toBeNull();
    expect(deletesOf(user)).toStrictEqual([]);
  });

  it("refuses to remove a picture without a Session", async () => {
    const user = await newUser();
    const url = await setPicture(user, PROFILE_PICTURE);

    await expect(statusOf(deletePicture(undefined))).resolves.toBe(401);
    await expect(pictureUrlOfMe(user)).resolves.toBe(url);
    expect(deletesOf(user)).toStrictEqual([]);
  });

  it("deletes the picture's object with its User, once the delete commits", async () => {
    const user = await newUser();
    await setPicture(user, PROFILE_PICTURE);

    await expect(statusOf(deleteMe(user))).resolves.toBe(204);
    expect(deletesOf(user)).toStrictEqual([
      { inTransaction: false, key: keyOf(user, PROFILE_PICTURE) },
    ]);
  });

  it("deletes no object for a User deleted without a picture", async () => {
    const user = await newUser();

    await expect(statusOf(deleteMe(user))).resolves.toBe(204);
    expect(deletesOf(user)).toStrictEqual([]);
  });
});

describe("Profile pictures when R2 fails to delete", () => {
  const failing = recordedFiles({ failDeletes: true });
  const failingHandler = testApp(undefined, { files: failing.layer });

  const failingUser = async () => await signUpNext(failingHandler, "failing");

  it("still replaces the picture", async () => {
    const user = await failingUser();
    await setProfilePicture(failingHandler, user, PROFILE_PICTURE);

    await expect(
      setProfilePicture(failingHandler, user, lossless)
    ).resolves.toBe(`${FILES_URL}/${keyOf(user, lossless)}`);
    expect(failing.deleted.map(({ key }) => key)).toContain(
      keyOf(user, PROFILE_PICTURE)
    );
  });

  it("still removes the picture", async () => {
    const user = await failingUser();
    await setProfilePicture(failingHandler, user, PROFILE_PICTURE);

    await expect(
      statusOf(callAs(failingHandler, user, "DELETE", "/me/picture"))
    ).resolves.toBe(204);
  });

  it("still deletes the User", async () => {
    const user = await failingUser();
    await setProfilePicture(failingHandler, user, PROFILE_PICTURE);

    await expect(
      statusOf(
        callAs(failingHandler, user, "POST", "/me/delete", {
          password: TEST_PASSWORD,
        })
      )
    ).resolves.toBe(204);
  });
});

describe("API docs", () => {
  const spec = OpenApi.fromApi(Api);

  it("list no group without an endpoint", () => {
    const methods = ["get", "put", "post", "delete", "patch"] as const;

    const used = new Set(
      Object.values(spec.paths).flatMap((item) =>
        methods.flatMap((method) => item[method]?.tags ?? [])
      )
    );

    expect(
      spec.tags.map(({ name }) => name).filter((name) => !used.has(name))
    ).toStrictEqual([]);
  });
});
