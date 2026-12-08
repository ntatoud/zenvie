import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import {
  calls,
  holdAnswers,
  renderRoutes,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { CirclesList } from "#/modules/circles/circles-list.tsx";

const FAMILY = "0196f0c4-0000-7000-8000-00000000fa01";

const friendOf = (displayName: string, handle: string, id: string) => ({
  displayName,
  friendsSince: "2026-11-30T10:00:00.000Z",
  handle,
  id,
  pictureUrl: null,
});

const alice = friendOf(
  "Alice",
  "alice",
  "0196f0c4-0000-7000-8000-00000000a11c"
);

const bob = friendOf("Bob", "bob", "0196f0c4-0000-7000-8000-000000000b0b");

const carol = friendOf(
  "Carol",
  "carol",
  "0196f0c4-0000-7000-8000-0000000ca201"
);

type Friend = ReturnType<typeof friendOf>;

const serve = ({
  failWith,
  friends = [alice, bob, carol],
  held = Promise.resolve(undefined),
  members: initial,
}: {
  readonly failWith?: Answer;
  readonly friends?: readonly Friend[];
  readonly held?: Promise<undefined>;
  readonly members: readonly Friend[];
}) => {
  const members = new Set(initial.map(({ handle }) => handle));

  return stubApi(async ({ method, path }) => {
    if (method === "GET") {
      if (path === "/api/friends") {
        return { body: friends, status: 200 };
      }

      if (path === "/api/circles") {
        return {
          body: [
            {
              createdAt: "2026-12-01T10:00:00.000Z",
              friendCount: members.size,
              id: FAMILY,
              name: "Family",
            },
          ],
          status: 200,
        };
      }

      return {
        body: friends.filter(({ handle }) => members.has(handle)),
        status: 200,
      };
    }

    await held;

    if (failWith !== undefined) {
      return failWith;
    }

    const handle = path.split("/").at(-1) ?? "";

    if (method === "PUT") {
      members.add(handle);
    } else {
      members.delete(handle);
    }

    return { status: 204 };
  });
};

const APP_STALE_TIME = 30_000;

const renderList = async () =>
  await renderRoutes(
    { "/": CirclesList },
    {
      client: new QueryClient({
        defaultOptions: {
          queries: { retryDelay: 0, staleTime: APP_STALE_TIME },
        },
      }),
      toasts: true,
    }
  );

const dialog = () => page.getByRole("dialog");

const box = (name: string) =>
  dialog()
    .getByRole("group", { name: "Friends" })
    .getByRole("checkbox", { name });

const family = () => page.getByRole("button", { name: /^Family/u });

const openFamily = async () => {
  await family().click();
};

const save = async () => {
  await dialog().getByRole("button", { name: "Save" }).click();
};

const saved = async () => {
  await expect.element(page.getByText("Family is saved.")).toBeVisible();
  await expect.element(dialog()).not.toBeInTheDocument();
};

describe("a Circle, opened from the Circles page", () => {
  it("lists all the Friends, those in it ticked", async () => {
    serve({ members: [alice, carol] });
    await renderList();

    await openFamily();

    await expect
      .element(dialog().getByRole("heading"))
      .toHaveTextContent("Family");
    await expect.element(box("Alice")).toBeChecked();
    await expect.element(box("Bob")).not.toBeChecked();
    await expect.element(box("Carol")).toBeChecked();
  });

  it("adds a Friend ticked, and counts one Friend more", async () => {
    const sent = serve({ members: [alice] });
    await renderList();

    await openFamily();
    await box("Bob").click();
    await save();

    await saved();
    expect(calls(sent)).toStrictEqual([
      `PUT /api/circles/${FAMILY}/friends/bob`,
    ]);
    await expect.element(family()).toHaveTextContent("Family2 Friends");

    await openFamily();
    await expect.element(box("Alice")).toBeChecked();
    await expect.element(box("Bob")).toBeChecked();
  });

  it("takes a Friend unticked out of it, and counts one Friend less", async () => {
    const sent = serve({ members: [alice, bob] });
    await renderList();

    await openFamily();
    await box("Alice").click();
    await save();

    await saved();
    expect(calls(sent)).toStrictEqual([
      `DELETE /api/circles/${FAMILY}/friends/alice`,
    ]);
    await expect.element(family()).toHaveTextContent("Family1 Friend");
  });

  it("adds and takes out in the same save", async () => {
    const sent = serve({ members: [alice, bob] });
    await renderList();

    await openFamily();
    await box("Alice").click();
    await box("Carol").click();
    await save();

    await saved();
    expect(calls(sent)).toStrictEqual([
      `PUT /api/circles/${FAMILY}/friends/carol`,
      `DELETE /api/circles/${FAMILY}/friends/alice`,
    ]);

    await openFamily();
    await expect.element(box("Alice")).not.toBeChecked();
    await expect.element(box("Bob")).toBeChecked();
    await expect.element(box("Carol")).toBeChecked();
  });

  it("sends nothing when nothing changed", async () => {
    const sent = serve({ members: [alice] });
    await renderList();

    await openFamily();
    await save();

    await saved();
    expect(sent).toStrictEqual([]);
  });

  it("counts and ticks the Friend at once, before the server answers", async () => {
    const { answer, held } = holdAnswers();
    serve({ held, members: [alice] });
    await renderList();

    await openFamily();
    await box("Bob").click();
    await save();

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(family()).toHaveTextContent("Family2 Friends");
    await openFamily();
    await expect.element(box("Bob")).toBeChecked();
    await userEvent.keyboard("{Escape}");
    answer();
    await expect
      .element(
        page
          .getByRole("region", { name: "Notifications" })
          .getByText("Family is saved.")
      )
      .toBeVisible();
  });

  it("counts and ticks as before, with a message, when a save fails", async () => {
    const { answer, held } = holdAnswers();
    serve({ failWith: { status: 500 }, held, members: [] });
    await renderList();

    await openFamily();
    await box("Alice").click();
    await save();
    await expect.element(family()).toHaveTextContent("Family1 Friend");
    answer();

    await expect
      .element(page.getByText("Could not save who is in Family. Try again."))
      .toBeVisible();
    await expect.element(family()).toHaveTextContent("FamilyNo Friend yet");
  });

  it("uncounts the Friend at once, and counts them again with a message when the save fails", async () => {
    const { answer, held } = holdAnswers();
    serve({ failWith: { status: 500 }, held, members: [alice] });
    await renderList();

    await openFamily();
    await box("Alice").click();
    await save();
    await expect.element(family()).toHaveTextContent("FamilyNo Friend yet");
    answer();

    await expect
      .element(page.getByText("Could not save who is in Family. Try again."))
      .toBeVisible();
    await expect.element(family()).toHaveTextContent("Family1 Friend");
  });

  it("closes and says so when the Circle was deleted elsewhere", async () => {
    serve({
      failWith: { body: { _tag: "CircleNotFound" }, status: 404 },
      members: [],
    });
    await renderList();

    await openFamily();
    await box("Alice").click();
    await save();

    await expect
      .element(page.getByText("This Circle no longer exists."))
      .toBeVisible();
    await expect.element(dialog()).not.toBeInTheDocument();
  });

  it("counts a Friend gone since as taken out", async () => {
    const sent = serve({
      failWith: { body: { _tag: "FriendNotFound" }, status: 404 },
      members: [alice],
    });

    await renderList();

    await openFamily();
    await box("Alice").click();
    await save();

    await saved();
    expect(calls(sent)).toStrictEqual([
      `DELETE /api/circles/${FAMILY}/friends/alice`,
    ]);
  });

  it("says so, with nothing to save, when the User has no Friend", async () => {
    serve({ friends: [], members: [] });
    await renderList();

    await openFamily();

    await expect
      .element(dialog().getByText("You have no Friend yet."))
      .toBeVisible();
    await expect
      .element(dialog().getByRole("button", { name: "Save" }))
      .not.toBeInTheDocument();
  });

  it("closes on Escape without saving", async () => {
    const sent = serve({ members: [] });
    await renderList();

    await openFamily();
    await box("Alice").click();
    await userEvent.keyboard("{Escape}");

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(sent).toStrictEqual([]);
  });
});
