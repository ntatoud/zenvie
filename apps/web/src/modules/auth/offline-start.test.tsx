import { onlineManager, QueryClient } from "@tanstack/react-query";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";

import type { User } from "@zenvie/contracts/auth/current-user";

import {
  closeLocalCopy,
  COPY_SCHEMA_VERSION,
  eraseLocalCopy,
  keepSignedInUser,
  signedInUserOffline,
  openLocalCopy,
} from "#/lib/local-database.ts";
import { PICTURE_CACHE, PICTURE_CACHE_OPENED } from "#/lib/picture-cache.ts";
import { newDevice, stubApi, unreachable } from "#/lib/test-utils.tsx";
import { currentUserQueryOptions } from "#/modules/auth/current-user.ts";

const DAY_MS = 86_400_000;

const ADA: typeof User.Type = {
  displayName: "Ada",
  email: "ada@example.com",
  findableByName: true,
  handle: "ada",
  id: "0196f0c4-0000-7000-8000-0000000000a1",
  pictureUrl: "https://pictures.example.com/ada.webp",
  role: null,
};

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

const signedInOn = async (device: string) => {
  const client = newClient();

  await openLocalCopy(client, ADA.id, { name: device });
  keepSignedInUser(client, ADA);
  await closeLocalCopy(client);

  return client;
};

const goOffline = () => {
  onlineManager.setOnline(false);
  stubApi(() => unreachable);
  onTestFinished(() => {
    onlineManager.setOnline(true);
  });
};

describe("a load with no network", () => {
  it("starts as the User the device's copy belongs to", async () => {
    await signedInOn("zenvie-copy.sqlite");
    onTestFinished(async () => {
      await eraseLocalCopy(newClient());
    });
    goOffline();

    await expect(
      newClient().query(currentUserQueryOptions)
    ).resolves.toStrictEqual(ADA);
  });

  it("fails for a visitor, whose device keeps no copy", async () => {
    await eraseLocalCopy(newClient());
    goOffline();

    await expect(
      newClient().query(currentUserQueryOptions)
    ).rejects.toBeDefined();
  });
});

describe(signedInUserOffline, () => {
  it("answers the User kept with the copy", async () => {
    const device = newDevice();
    await signedInOn(device);

    expect(signedInUserOffline({ name: device })).toStrictEqual(ADA);
  });

  it("answers nothing once the copy is erased, as by a Sign-out", async () => {
    const device = newDevice();
    const client = newClient();
    await openLocalCopy(client, ADA.id, { name: device });
    keepSignedInUser(client, ADA);

    await eraseLocalCopy(client);

    expect(signedInUserOffline({ name: device })).toBeUndefined();
  });

  it("answers nothing for a copy of another schema version", async () => {
    const device = newDevice();
    await signedInOn(device);

    expect(
      signedInUserOffline({
        name: device,
        schemaVersion: COPY_SCHEMA_VERSION + 1,
      })
    ).toBeUndefined();
  });

  it("answers nothing for a copy synced over 7 days ago", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const device = newDevice();
    await signedInOn(device);

    vi.setSystemTime(Date.now() + 8 * DAY_MS);

    expect(signedInUserOffline({ name: device })).toBeUndefined();
  });
});

describe("pictures kept for offline", () => {
  it("are kept once a User's copy opens, which marks their cache", async () => {
    const device = newDevice();
    const client = newClient();
    onTestFinished(async () => {
      await eraseLocalCopy(client);
    });

    await openLocalCopy(client, ADA.id, { name: device });

    await expect
      .poll(
        async () =>
          await caches.match(PICTURE_CACHE_OPENED, { cacheName: PICTURE_CACHE })
      )
      .toBeDefined();
  });

  it("are erased with the copy", async () => {
    const device = newDevice();
    const client = newClient();
    const picture = `https://pictures.example.com/${device}.webp`;
    await openLocalCopy(client, ADA.id, { name: device });
    const cache = await caches.open(PICTURE_CACHE);
    await cache.put(picture, new Response("picture"));

    await eraseLocalCopy(client);

    await expect(caches.match(picture)).resolves.toBeUndefined();
  });
});
