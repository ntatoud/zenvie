import { Schema } from "effect";
import { OpenApi } from "effect/http-api";
import { describe, expect, it } from "vite-plus/test";

import { Api } from "@zenvie/contracts/api";
import { PictureHash } from "@zenvie/contracts/profile-pictures/profile-picture";

import {
  apiRequest,
  browserHeaders,
  PROFILE_PICTURE,
  profilePictureRequest,
  setProfilePicture,
  signUpUser,
  TEST_APP_URL,
  TEST_PASSWORD,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser } from "#/modules/testing/index.ts";

const handler = testApp();

const bytes = (base64: string) =>
  Uint8Array.from(Buffer.from(base64, "base64"));

/** A 256×256 lossless WebP (`VP8L`). */
const lossless = bytes(
  "UklGRpQDAABXRUJQVlA4TIcDAAAv/8A/ADkCSVu87Y/of3yjkG0EaP60B/EiDHz0fwIEPu0Mf0gO4DaOpHL+8Ux8mNntu2UAlD8E2Ta9xf1FRyBp44q/+gMS20aOpG3gcqhBuV12V094/3yAABBIgAi6CUEguAmAugsAwf+g7sJ6EItE4C4EcRM3dRcwoLuDuDuaFw7iJgDqJmB44SAkeHIQ5xj46wGhxyEUMUSeHBx8JOaSoPn1HJDTvvCP5CAbNJmXoZkzHbiZGZu+pqXOwfk/8TUm9ka8qijMvQ7lf1OJbg7+ZdGmtVqL0k3mAIX9Q8SOhygNmnj8dDA+mPO0OThwOmO3n+8WSd8QmMsgfVI7XpduLqPvulJNCwPNyLqrQPYi7t+IVWas2b576zO2Ct+JMrvKwG+E+74r6XTdqUn3jbdW/auoaSj5Hypqm4K1N+fbUIbKJHWRr+/qft1hYVIvQHf3WODwStrZpAZRlBEReEmiKJmrPOhRN0dbd44HTZEdmrgDD1FCM4jUTursVhsk5UDT1Y8If9A82Ab77lHuvvvb81YMxlqJEqs/3uwaeJC+a6/QFBagefhXFUXf1mpNRODxSZ0J0zNEPfgu8ZS9NsbAXwIoGYxuJg50N0pjqw/iC0S8XWsFKHjfVQwGmiJZOoz7DuKI1EVGaLKbvgTUStA8iE/qeI89NP+6G9UqikioHXUox1Y/vOo2SRbfKQYDTbF637X5Zivyc931E+rmhqAZou8uVoGmhfPOJ0TqeKdlTrjvu5Fk81as1neN0HcvhdpFUIGI2yV1EXyBplWBiBeum9e6hpvnN2JZaNbSd/2U7x68+8a/kQkxGICKtubtOn3XVi5ih1z23cu3Vg5q2uHjd994B6TufkMZWv+NX2iSF9NxzivITIjUmedJEemTktdV4vGXaQ4Wdd/2++6D0c3Efd9V1ALNjtLRuxw6sSgd9gPBkWbZq5wcjAKg4loSiB6IA90qikKg6YPSyZVK6mIk0CT1slfJDwQX31U2BdANkA4xmBkrklY8sqFIfQhySJQIzdmxF3EPTQFVjoYRUUuZ67P6d0AcZDACkewzUheDsVZi77hvUgg0nWwo212jIYHYFDTFtoDmqwV1JNAUg5mxInnd36vSsIbHTtu7oxhqF4Op/qJmgUgGIxCJ+3SInqzVhem+BZQ9NtgixiioXVzQAjFvQRXWZuxVTOrJT0W9fq2y2EkVDwAA"
);

/** A 256×255 lossy WebP. */
const notSquare = bytes(
  "UklGRvAAAABXRUJQVlA4IOQAAACwEQCdASoAAf8APtFosVMoJiSioCgBABoJaW7hdrEDAliAAAJ7APfbJyHvtk5EfEb7zK3c8XJyHvtk5D32ych77c6m8XJyHvtk5D32ych77ZOQ99snIfQvpdrxcnIfQvpdrxcnIe+2TkPfbKBl4uTkPfbJyHvtk5D32ych77ZOQ+hfS7Xi5OQ99snIe+2TkPfbJyHvrAAA/v8VO/8OvIyQH//5Kf95X67tqLQDEwweAzvf1079nJZ05SuGIywWymEDuK0QamLfKettLRME77bLWNpMkYAbvpk4ziAN70ycZxAAAAA="
);

// An extended WebP (`VP8X`), per RFC 9649: `RIFF`, its size, `WEBP`, the
// `VP8X` chunk, then a `VP8L` chunk of image data.
const VP8X_CHUNK_BYTES = 10;
const FLAGS_BYTES = 4;
const RIFF_HEADER_BYTES = 8;
const CHUNK_HEADER_BYTES = 8;
const IMAGE_AT = 30;
const SIXTEEN_BITS = 2 ** 16;

/** `value` as the 24 little-endian bits the header holds a dimension in. */
const uint24 = (value: number) => [
  value % 256,
  Math.floor(value / 256) % 256,
  Math.floor(value / SIXTEEN_BITS),
];

/** `value` as 32 little-endian bits. */
const uint32 = (value: number) => [
  ...uint24(value % 2 ** 24),
  Math.floor(value / 2 ** 24),
];

const ascii = (text: string) => [...new TextEncoder().encode(text)];

/**
 * An extended WebP (`VP8X`) of `width` by `height`, `length` bytes long, its
 * image data zeros: the server reads its header and its chunks, never decodes
 * it.
 */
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

/** The first `length` bytes of `webp`, its RIFF size kept. */
const cut = (webp: Uint8Array, length: number) => webp.slice(0, length);

/**
 * `webp` cut or padded with zeros to `length` bytes, its RIFF size set to
 * match, as if it were whole.
 */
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

/**
 * PUTs a body that never ends, of `declared` bytes by its `content-length`
 * or of no declared length: the answer, and how many bytes the server read.
 */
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

  // Node needs `duplex` to send a stream, which the DOM types lack.
  const init = { body, duplex: "half", headers, method: "PUT" };

  const response = await handler(
    new Request(`${TEST_APP_URL}/api/me/picture`, init)
  );

  return { read: () => read, response };
};

const decodeMe = Schema.decodeUnknownSync(
  Schema.Struct({ pictureHash: PictureHash })
);

/** Sets `user`'s picture to `body`: its hash. */
const setPicture = async (user: TestUser, body: Uint8Array<ArrayBuffer>) =>
  await setProfilePicture(handler, user, body);

/** DELETEs the caller's picture, with `cookie` as their Session. */
const deletePicture = async (cookie: string | undefined) =>
  await handler(apiRequest("DELETE", "/me/picture", cookie));

/** The picture at its public URL, read without a Session. */
const getPicture = async (userId: string, hash: string) =>
  await handler(
    new Request(`${TEST_APP_URL}/api/users/${userId}/picture/${hash}`)
  );

/** The status of the picture at its public URL. */
const pictureStatus = async (userId: string, hash: string) => {
  const response = await getPicture(userId, hash);

  return response.status;
};

const pictureHashOfMe = async (user: TestUser) => {
  const response = await handler(apiRequest("GET", "/me", user.cookie));

  return decodeMe(await response.json()).pictureHash;
};

let users = 0;

const newUser = async () => {
  users += 1;

  return await signUpUser(handler, `picture_${users}`);
};

describe("Profile pictures", () => {
  it("gives a new User no picture", async () => {
    const user = await newUser();

    await expect(pictureHashOfMe(user)).resolves.toBeNull();
  });

  it("sets the picture, answers its hash, which `me` answers too, and serves its bytes to anyone, cached forever", async () => {
    const user = await newUser();

    const hash = await setPicture(user, PROFILE_PICTURE);

    await expect(pictureHashOfMe(user)).resolves.toBe(hash);

    const response = await getPicture(user.id, hash);

    expect({
      cacheControl: response.headers.get("cache-control"),
      cdnCacheControl: response.headers.get("netlify-cdn-cache-control"),
      contentType: response.headers.get("content-type"),
      status: response.status,
    }).toStrictEqual({
      cacheControl: "public, max-age=31536000, immutable",
      cdnCacheControl: "public, max-age=31536000, immutable",
      contentType: "image/webp",
      status: 200,
    });
    expect(new Uint8Array(await response.arrayBuffer())).toStrictEqual(
      PROFILE_PICTURE
    );
  });

  it("serves the picture without a cookie, even to a signed-in User, so the CDN may keep it", async () => {
    const user = await newUser();
    const hash = await setPicture(user, PROFILE_PICTURE);

    const response = await handler(
      new Request(`${TEST_APP_URL}/api/users/${user.id}/picture/${hash}`, {
        headers: { cookie: user.cookie },
      })
    );

    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toStrictEqual([]);
  });

  it("takes a lossless and an extended WebP too", async () => {
    const user = await newUser();

    await expect(setPicture(user, lossless)).resolves.toBeTypeOf("string");
    await expect(setPicture(user, extended(256, 256))).resolves.toBeTypeOf(
      "string"
    );
  });

  it("replaces the picture: a new hash, and the old one no longer found", async () => {
    const user = await newUser();

    const first = await setPicture(user, PROFILE_PICTURE);
    const second = await setPicture(user, lossless);

    expect(second).not.toBe(first);
    await expect(pictureHashOfMe(user)).resolves.toBe(second);
    await expect(pictureStatus(user.id, first)).resolves.toBe(404);
    await expect(pictureStatus(user.id, second)).resolves.toBe(200);
  });

  it("gives the same picture the same hash, whoever sets it", async () => {
    const ada = await newUser();
    const grace = await newUser();

    await expect(setPicture(ada, PROFILE_PICTURE)).resolves.toBe(
      await setPicture(grace, PROFILE_PICTURE)
    );
  });

  it("answers 404 for a User with no picture", async () => {
    const user = await newUser();

    const response = await getPicture(user.id, "anything");

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "PictureNotFound",
    });
  });

  it("refuses a body that is not a WebP, keeping the picture", async () => {
    const user = await newUser();
    const hash = await setPicture(user, PROFILE_PICTURE);

    const response = await putPicture(
      user.cookie,
      new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000AVI LIST")
    );

    expect(response.status).toBe(415);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "PictureNotWebp",
    });
    await expect(pictureHashOfMe(user)).resolves.toBe(hash);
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

    expect(response.status).toBe(415);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "PictureNotWebp",
    });
    await expect(pictureHashOfMe(user)).resolves.toBeNull();
  });

  it.each([
    ["256×255", notSquare],
    ["512×512", extended(512, 512)],
    ["255×256", extended(255, 256)],
  ])("refuses a WebP of %s", async (_size, body) => {
    const user = await newUser();

    const response = await putPicture(user.cookie, body);

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "PictureWrongSize",
    });
    await expect(pictureHashOfMe(user)).resolves.toBeNull();
  });

  it("refuses a WebP over 200 KB", async () => {
    const user = await newUser();

    const response = await putPicture(
      user.cookie,
      extended(256, 256, 200 * 1024 + 1)
    );

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "PictureTooLarge",
    });
  });

  it("refuses a body declared over 200 KB without reading it", async () => {
    const user = await newUser();

    const { read, response } = await putEndless(user.cookie, 200 * 1024 + 1);

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "PictureTooLarge",
    });
    expect(read()).toBe(0);
  });

  it("stops reading a body of no declared length past 200 KB", async () => {
    const user = await newUser();

    const { read, response } = await putEndless(user.cookie);

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "PictureTooLarge",
    });
    expect(read()).toBeLessThan(1024 * 1024);
    await expect(pictureHashOfMe(user)).resolves.toBeNull();
  });

  it("takes a WebP of exactly 200 KB", async () => {
    const user = await newUser();

    await expect(
      setPicture(user, extended(256, 256, 200 * 1024))
    ).resolves.toBeTypeOf("string");
  });

  it("answers 401 without a Session", async () => {
    const response = await putPicture(undefined, PROFILE_PICTURE);

    expect(response.status).toBe(401);
  });

  it("removes the picture: no hash in `me`, and its URL no longer found", async () => {
    const user = await newUser();
    const hash = await setPicture(user, PROFILE_PICTURE);

    const response = await deletePicture(user.cookie);

    expect(response.status).toBe(204);
    await expect(pictureHashOfMe(user)).resolves.toBeNull();
    await expect(pictureStatus(user.id, hash)).resolves.toBe(404);
  });

  it("removes nothing, and succeeds, when there is no picture", async () => {
    const user = await newUser();

    const response = await deletePicture(user.cookie);

    expect(response.status).toBe(204);
    await expect(pictureHashOfMe(user)).resolves.toBeNull();
  });

  it("refuses to remove a picture without a Session", async () => {
    const user = await newUser();
    const hash = await setPicture(user, PROFILE_PICTURE);

    const response = await deletePicture(undefined);

    expect(response.status).toBe(401);
    await expect(pictureStatus(user.id, hash)).resolves.toBe(200);
  });

  it("deletes the picture with its User", async () => {
    const user = await newUser();
    const hash = await setPicture(user, PROFILE_PICTURE);

    const deleted = await handler(
      apiRequest("POST", "/me/delete", user.cookie, {
        password: TEST_PASSWORD,
      })
    );

    expect(deleted.status).toBe(204);
    await expect(pictureStatus(user.id, hash)).resolves.toBe(404);
  });
});

describe("API docs", () => {
  const spec = OpenApi.fromApi(Api);

  it("list the Profile picture read in the users group", () => {
    expect(
      spec.paths["/api/users/{id}/picture/{hash}"]?.get?.tags
    ).toStrictEqual(["users"]);
  });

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
