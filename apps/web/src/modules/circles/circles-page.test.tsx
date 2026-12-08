import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import {
  holdAnswers,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { CirclesPage } from "#/modules/circles/circles-page.tsx";

interface WireCircle {
  readonly createdAt: string;
  readonly friendCount: number;
  readonly id: string;
  readonly name: string;
}

const circleOf = (name: string, friendCount: number, id: string) =>
  ({
    createdAt: "2026-12-01T10:00:00.000Z",
    friendCount,
    id,
    name,
  }) satisfies WireCircle;

const FAMILY_ID = "0196f0c4-0000-7000-8000-00000000fa01";

const family = circleOf("Family", 3, FAMILY_ID);
const work = circleOf("Work", 1, "0196f0c4-0000-7000-8000-00000000fa02");
const book = circleOf("Book club", 0, "0196f0c4-0000-7000-8000-00000000fa03");

const decodeInput = Schema.decodeUnknownSync(
  Schema.UndefinedOr(Schema.Struct({ name: Schema.String }))
);

const serve = ({
  circles: initial,
  held = Promise.resolve(undefined),
  loadFails = false,
  refusal,
}: {
  readonly circles: readonly WireCircle[];
  readonly held?: Promise<undefined>;
  readonly loadFails?: boolean;
  readonly refusal?: Answer;
}) => {
  let circles = [...initial];

  return stubApi(async ({ body, method, path }) => {
    if (method === "GET") {
      return loadFails
        ? { body: { message: "down" }, status: 500 }
        : { body: circles, status: 200 };
    }

    await held;

    if (refusal !== undefined) {
      return refusal;
    }

    const id = path.split("/")[3] ?? "";
    const name = decodeInput(body)?.name ?? "";

    if (method === "POST") {
      const created = circleOf(name, 0, "0196f0c4-0000-7000-8000-00000000fa09");
      circles = [...circles, created];

      return { body: created, status: 201 };
    }

    if (method === "PUT") {
      circles = circles.map((circle) =>
        circle.id === id ? { ...circle, name } : circle
      );

      return { body: circles.find((circle) => circle.id === id), status: 200 };
    }

    circles = circles.filter((circle) => circle.id !== id);

    return { status: 204 };
  });
};

const renderPage = async () =>
  await renderRoutes({ "/": CirclesPage }, { toasts: true });

const rows = () =>
  page
    .getByRole("list", { name: "Circles" })
    .getByRole("listitem")
    .elements()
    .map(({ textContent }) => textContent);

const dialog = () => page.getByRole("dialog");

const nameField = () => dialog().getByRole("textbox", { name: "Name" });

const createCircle = async (name: string) => {
  await page.getByRole("button", { name: "New Circle" }).first().click();
  await nameField().fill(name);
  await dialog().getByRole("button", { name: "Create" }).click();
};

const openFamilyAction = async (action: string) => {
  await page.getByRole("button", { name: "Actions for Family" }).click();
  await page.getByRole("menuitem", { name: action }).click();
};

const renameFamily = async (name: string) => {
  await openFamilyAction("Rename");
  await nameField().fill(name);
  await dialog().getByRole("button", { name: "Rename" }).click();
};

describe("the Circles page, its list", () => {
  it("lists the Circles with how many Friends each holds", async () => {
    serve({ circles: [book, family, work] });
    await renderPage();

    await expect
      .poll(rows)
      .toStrictEqual([
        "Book clubNo Friend yet",
        "Family3 Friends",
        "Work1 Friend",
      ]);
  });

  it("links back to the Friends", async () => {
    serve({ circles: [] });
    await renderPage();

    await expect
      .element(page.getByRole("link", { name: "Back to Friends" }))
      .toHaveAttribute("href", "/friends");
  });

  it("explains what a Circle is for when there is none, and creates the first", async () => {
    const sent = serve({ circles: [] });
    await renderPage();

    await expect.element(page.getByText("No Circle yet")).toBeVisible();
    await expect
      .element(page.getByText(/so you can share a Wishlist with them alone/u))
      .toBeVisible();

    await page.getByRole("button", { name: "New Circle" }).last().click();
    await nameField().fill("Family");
    await dialog().getByRole("button", { name: "Create" }).click();

    await expect.poll(rows).toStrictEqual(["FamilyNo Friend yet"]);
    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
      { body: { name: "Family" }, method: "POST", path: "/api/circles" },
    ]);
  });

  it("offers to try again when the load fails", async () => {
    serve({ circles: [], loadFails: true });
    await renderPage();

    await expect
      .element(page.getByText("Could not load your Circles."))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Try again" }))
      .toBeVisible();
  });
});

const confirmDelete = async () => {
  await openFamilyAction("Delete");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
};

describe("creating a Circle", () => {
  it("sends the trimmed name and shows the new Circle", async () => {
    const sent = serve({ circles: [work] });
    await renderPage();

    await createCircle("  Family  ");

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect
      .poll(rows)
      .toStrictEqual(["FamilyNo Friend yet", "Work1 Friend"]);
    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
      { body: { name: "Family" }, method: "POST", path: "/api/circles" },
    ]);
  });

  it("shows the new Circle before the server answers, and opens it only once saved", async () => {
    const { answer, held } = holdAnswers();
    serve({ circles: [work], held });
    await renderPage();

    await createCircle("Family");

    await expect
      .poll(rows)
      .toStrictEqual(["FamilyNo Friend yet", "Work1 Friend"]);
    const actions = page.getByRole("button", { name: "Actions for Family" });
    await expect.element(actions).toBeDisabled();
    answer();
    await expect.element(actions).toBeEnabled();
  });

  it("refuses an empty name without sending it", async () => {
    const sent = serve({ circles: [work] });
    await renderPage();

    await createCircle("   ");

    await expect.element(dialog().getByText("Enter a name.")).toBeVisible();
    expect(sent).toStrictEqual([]);
  });

  it("says on the field, sending nothing, when one of the Circles has the name", async () => {
    const sent = serve({ circles: [family] });
    await renderPage();

    await createCircle("family");

    await expect
      .element(dialog().getByText("You already have a Circle with this name."))
      .toBeVisible();
    await expect.element(nameField()).toHaveAttribute("aria-invalid", "true");
    expect(sent).toStrictEqual([]);
  });

  it("says on the field, sending nothing, when the User holds 20 Circles", async () => {
    const sent = serve({
      circles: Array.from({ length: 20 }, (_, index) =>
        circleOf(
          `Circle ${index}`,
          0,
          `0196f0c4-0000-7000-8000-0000000001${String(index).padStart(2, "0")}`
        )
      ),
    });

    await renderPage();

    await createCircle("Neighbours");

    await expect
      .element(
        dialog().getByText(
          "You already have 20 Circles, the most you can own. Delete one to create another."
        )
      )
      .toBeVisible();
    expect(sent).toStrictEqual([]);
  });

  it.each([
    [
      "the name is taken",
      "CircleNameTaken",
      "You already have a Circle with this name.",
    ],
    [
      "the User holds 20 Circles",
      "CircleLimitReached",
      "You already have 20 Circles, the most you can own. Delete one to create another.",
    ],
    ["it fails", "Unexpected", "Could not create your Circle. Try again."],
  ])(
    "takes the new Circle back out and says why when the server refuses it: %s",
    async (_case, tag, message) => {
      const { answer, held } = holdAnswers();
      serve({
        circles: [work],
        held,
        refusal: { body: { _tag: tag }, status: 409 },
      });
      await renderPage();

      await createCircle("Neighbours");
      await expect
        .poll(rows)
        .toStrictEqual(["NeighboursNo Friend yet", "Work1 Friend"]);
      answer();

      await expect.element(page.getByText(message)).toBeVisible();
      await expect.poll(rows).toStrictEqual(["Work1 Friend"]);
    }
  );
});

describe("renaming a Circle", () => {
  it("starts from its name, then sends the new one and shows it", async () => {
    const sent = serve({ circles: [family] });
    await renderPage();

    await openFamilyAction("Rename");
    await expect.element(nameField()).toHaveValue("Family");
    await nameField().fill("Close family");
    await dialog().getByRole("button", { name: "Rename" }).click();

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.poll(rows).toStrictEqual(["Close family3 Friends"]);
    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
      {
        body: { name: "Close family" },
        method: "PUT",
        path: `/api/circles/${FAMILY_ID}/name`,
      },
    ]);
  });

  it("shows the new name before the server answers", async () => {
    const { held } = holdAnswers();
    serve({ circles: [family], held });
    await renderPage();

    await renameFamily("Close family");

    await expect.poll(rows).toStrictEqual(["Close family3 Friends"]);
  });

  it("says on the field, sending nothing, when another Circle has the name", async () => {
    const sent = serve({ circles: [family, work] });
    await renderPage();

    await renameFamily("work");

    await expect
      .element(dialog().getByText("You already have a Circle with this name."))
      .toBeVisible();
    await expect.element(nameField()).toHaveAttribute("aria-invalid", "true");
    expect(sent).toStrictEqual([]);
  });

  it.each([
    [
      "the name is taken",
      "CircleNameTaken",
      409,
      "You already have a Circle with this name.",
    ],
    [
      "the Circle no longer exists",
      "CircleNotFound",
      404,
      "This Circle no longer exists.",
    ],
  ])(
    "brings the old name back and says why when %s",
    async (_case, tag, status, message) => {
      const { answer, held } = holdAnswers();
      serve({
        circles: [family],
        held,
        refusal: { body: { _tag: tag }, status },
      });
      await renderPage();

      await renameFamily("Close family");
      await expect.poll(rows).toStrictEqual(["Close family3 Friends"]);
      answer();

      await expect.element(page.getByText(message)).toBeVisible();
      await expect.poll(rows).toStrictEqual(["Family3 Friends"]);
    }
  );
});

describe("deleting a Circle", () => {
  it("asks first, saying what becomes of its Friends and Wishlists, then deletes it", async () => {
    const sent = serve({ circles: [family, work] });
    await renderPage();

    await openFamilyAction("Delete");
    const confirmation = page.getByRole("alertdialog");

    await expect
      .element(confirmation.getByRole("heading"))
      .toHaveTextContent("Delete Family?");
    await expect
      .element(confirmation.getByText("Its Friends stay your Friends."))
      .toBeVisible();
    await expect
      .element(
        confirmation.getByText(
          "A Wishlist shared only with this Circle becomes Only me."
        )
      )
      .toBeVisible();

    await confirmation.getByRole("button", { name: "Delete" }).click();

    await expect.element(page.getByText("Family is deleted.")).toBeVisible();
    await expect.poll(rows).toStrictEqual(["Work1 Friend"]);
    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
      { method: "DELETE", path: `/api/circles/${FAMILY_ID}` },
    ]);
  });

  it("takes the Circle out before the server answers", async () => {
    const { held } = holdAnswers();
    serve({ circles: [family, work], held });
    await renderPage();

    await confirmDelete();

    await expect.element(page.getByRole("alertdialog")).not.toBeInTheDocument();
    await expect.poll(rows).toStrictEqual(["Work1 Friend"]);
  });

  it("counts a Circle deleted elsewhere as deleted", async () => {
    serve({
      circles: [family, work],
      refusal: { body: { _tag: "CircleNotFound" }, status: 404 },
    });
    await renderPage();

    await confirmDelete();

    await expect.element(page.getByText("Family is deleted.")).toBeVisible();
  });

  it("deletes nothing when the User cancels", async () => {
    const sent = serve({ circles: [family] });
    await renderPage();

    await openFamilyAction("Delete");
    await page.getByRole("button", { name: "Cancel" }).click();

    await expect.element(page.getByRole("alertdialog")).not.toBeInTheDocument();
    expect(sent).toStrictEqual([]);
  });

  it("brings the Circle back and says so when the delete fails", async () => {
    const { answer, held } = holdAnswers();
    serve({
      circles: [family, work],
      held,
      refusal: { body: {}, status: 500 },
    });
    await renderPage();

    await confirmDelete();
    await expect.poll(rows).toStrictEqual(["Work1 Friend"]);
    answer();

    await expect
      .element(page.getByText("Could not delete Family. Try again."))
      .toBeVisible();
    await expect.poll(rows).toStrictEqual(["Family3 Friends", "Work1 Friend"]);
  });
});
