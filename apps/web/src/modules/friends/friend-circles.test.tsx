import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import {
  holdAnswers,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { NewCircleButton } from "#/modules/circles/new-circle-button.tsx";
import { FriendsList } from "#/modules/friends/friends-list.tsx";
import { ALICE } from "#/modules/friends/test-utils.tsx";

const alice = { ...ALICE, friendsSince: "2026-11-30T10:00:00.000Z" };

const FAMILY = "0196f0c4-0000-7000-8000-00000000fa01";
const WORK = "0196f0c4-0000-7000-8000-00000000fa02";
const BOOK_CLUB = "0196f0c4-0000-7000-8000-00000000fa03";

const circleOf = (id: string, name: string) => ({
  createdAt: "2026-12-01T10:00:00.000Z",
  friendCount: 0,
  id,
  name,
});

const circles = [
  circleOf(BOOK_CLUB, "Book club"),
  circleOf(FAMILY, "Family"),
  circleOf(WORK, "Work"),
];

const MEMBER_PATH =
  /^\/api\/circles\/(?<id>[^/]+)\/friends(?:\/(?<handle>[^/]+))?$/u;

const serve = ({
  circles: served = circles,
  failWith,
  held = Promise.resolve(undefined),
  members: initial,
}: {
  readonly circles?: readonly ReturnType<typeof circleOf>[];
  readonly failWith?: Answer;
  readonly held?: Promise<undefined>;
  readonly members: readonly string[];
}) => {
  const members = new Set(initial);

  const read = (path: string) => {
    if (path === "/api/friends") {
      return [alice];
    }

    const id = MEMBER_PATH.exec(path)?.groups?.id;

    if (id === undefined) {
      return served;
    }

    return members.has(id) ? [alice] : [];
  };

  return stubApi(async ({ method, path }) => {
    if (method === "GET") {
      return { body: read(path), status: 200 };
    }

    await held;

    if (failWith !== undefined) {
      return failWith;
    }

    const id = MEMBER_PATH.exec(path)?.groups?.id ?? "";

    if (method === "PUT") {
      members.add(id);
    } else {
      members.delete(id);
    }

    return { status: 204 };
  });
};

const renderList = async () =>
  await renderRoutes(
    { "/friends": () => <FriendsList /> },
    { at: "/friends", toasts: true }
  );

const dialog = () => page.getByRole("dialog");

const box = (name: string) =>
  dialog()
    .getByRole("group", { name: "Circles" })
    .getByRole("checkbox", { name });

const openCircles = async () => {
  await page.getByRole("button", { name: "Actions for Alice" }).click();
  await page.getByRole("menuitem", { name: "Circles" }).click();
};

const save = async () => {
  await dialog().getByRole("button", { name: "Save" }).click();
};

describe("a Friend's Circles, from their menu", () => {
  it("ticks the Circles the Friend is in, two of them", async () => {
    serve({ members: [FAMILY, WORK] });
    await renderList();

    await openCircles();

    await expect
      .element(dialog().getByRole("heading"))
      .toHaveTextContent("Alice's Circles");
    await expect.element(box("Family")).toBeChecked();
    await expect.element(box("Work")).toBeChecked();
    await expect.element(box("Book club")).not.toBeChecked();
  });

  it("adds the Friend to a Circle ticked", async () => {
    const sent = serve({ members: [FAMILY] });
    await renderList();

    await openCircles();
    await box("Work").click();
    await save();

    await expect
      .element(page.getByText("Alice's Circles are saved."))
      .toBeVisible();
    await expect.element(dialog()).not.toBeInTheDocument();
    expect(sent).toStrictEqual([
      { method: "PUT", path: `/api/circles/${WORK}/friends/alice` },
    ]);

    await openCircles();
    await expect.element(box("Work")).toBeChecked();
    await expect.element(box("Family")).toBeChecked();
  });

  it("takes the Friend out of a Circle unticked, and adds to another in the same save", async () => {
    const sent = serve({ members: [FAMILY, WORK] });
    await renderList();

    await openCircles();
    await box("Family").click();
    await box("Book club").click();
    await save();

    await expect
      .element(page.getByText("Alice's Circles are saved."))
      .toBeVisible();
    await expect(requestsSent(sent, 2)).resolves.toStrictEqual([
      { method: "PUT", path: `/api/circles/${BOOK_CLUB}/friends/alice` },
      { method: "DELETE", path: `/api/circles/${FAMILY}/friends/alice` },
    ]);
  });

  it("sends nothing when nothing changed", async () => {
    const sent = serve({ members: [FAMILY] });
    await renderList();

    await openCircles();
    await save();

    await expect
      .element(page.getByText("Alice's Circles are saved."))
      .toBeVisible();
    await expect.element(dialog()).not.toBeInTheDocument();
    expect(sent).toStrictEqual([]);
  });

  it("ticks the Circle at once, and unticks it with a message when the save fails", async () => {
    const { answer, held } = holdAnswers();
    serve({ failWith: { status: 500 }, held, members: [] });
    await renderList();

    await openCircles();
    await box("Family").click();
    await save();

    await expect.element(dialog()).not.toBeInTheDocument();
    await openCircles();
    await expect.element(box("Family")).toBeChecked();
    await userEvent.keyboard("{Escape}");
    answer();

    await expect
      .element(page.getByText("Could not save Alice's Circles. Try again."))
      .toBeVisible();
    await openCircles();
    await expect.element(box("Family")).not.toBeChecked();
  });

  it("unticks the Circle at once, and ticks it again with a message when the save fails", async () => {
    const { answer, held } = holdAnswers();
    serve({ failWith: { status: 500 }, held, members: [FAMILY] });
    await renderList();

    await openCircles();
    await box("Family").click();
    await save();

    await expect.element(dialog()).not.toBeInTheDocument();
    await openCircles();
    await expect.element(box("Family")).not.toBeChecked();
    await userEvent.keyboard("{Escape}");
    answer();

    await expect
      .element(page.getByText("Could not save Alice's Circles. Try again."))
      .toBeVisible();
    await openCircles();
    await expect.element(box("Family")).toBeChecked();
  });

  it("leaves out a Circle the server has not saved yet", async () => {
    const { held } = holdAnswers();
    serve({ held, members: [] });
    await renderRoutes(
      {
        "/friends": () => (
          <>
            <NewCircleButton />
            <FriendsList />
          </>
        ),
      },
      { at: "/friends", toasts: true }
    );

    await page.getByRole("button", { name: "New Circle" }).click();
    await dialog().getByRole("textbox", { name: "Name" }).fill("Neighbours");
    await dialog().getByRole("button", { name: "Create" }).click();
    await expect.element(dialog()).not.toBeInTheDocument();
    await openCircles();

    await expect.element(box("Family")).toBeVisible();
    await expect.element(box("Neighbours")).not.toBeInTheDocument();
  });

  it("says the save failed when the Friend is gone", async () => {
    serve({
      failWith: { body: { _tag: "FriendNotFound" }, status: 404 },
      members: [FAMILY],
    });
    await renderList();

    await openCircles();
    await box("Family").click();
    await save();

    await expect
      .element(
        page.getByText("Could not save Alice's Circles. Try again.").first()
      )
      .toBeVisible();
    await expect
      .element(
        page
          .getByRole("region", { name: "Notifications" })
          .getByText("Alice's Circles are saved.")
      )
      .not.toBeInTheDocument();
  });

  it("says so when the User has no Circle", async () => {
    serve({ circles: [], members: [] });
    await renderList();

    await openCircles();

    await expect
      .element(dialog().getByText("You have no Circle yet."))
      .toBeVisible();
    await expect
      .element(dialog().getByRole("button", { name: "Save" }))
      .not.toBeInTheDocument();
  });
});
