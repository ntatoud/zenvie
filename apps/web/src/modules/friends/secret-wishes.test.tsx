import { onlineManager } from "@tanstack/react-query";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import {
  fileInputOf,
  holdAnswers,
  photo,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { FriendWishlist } from "#/modules/friends/friend-wishlist.tsx";
import {
  ALICE,
  BOB,
  friendWishlist,
  ME,
  reservation,
  signedInClient,
  WISHLIST_ID,
} from "#/modules/friends/test-utils.tsx";
import type { SecretWishJson } from "#/modules/friends/test-utils.tsx";

const scarf: SecretWishJson = {
  addedBy: ME,
  contentUpdatedAt: new Date("2026-11-30T10:00:00.000Z"),
  createdAt: new Date("2026-11-30T10:00:00.000Z"),
  id: "0196f0c4-0000-7000-8000-000000000c01",
  isMine: true,
  note: "The red one she saw",
  pictureUrl: null,
  price: 2500,
  reservation: reservation(),
  title: "A scarf",
  url: null,
};

const book: SecretWishJson = {
  ...scarf,
  addedBy: BOB,
  id: "0196f0c4-0000-7000-8000-000000000c02",
  isMine: false,
  note: null,
  price: null,
  reservation: null,
  title: "A book",
};

const serveSecretWishes = (
  secretWishes: readonly SecretWishJson[],
  answer: Answer
) =>
  stubApi(({ method }) =>
    method === "GET"
      ? { body: friendWishlist({ secretWishes }), status: 200 }
      : answer
  );

const renderPage = async () =>
  await renderRoutes(
    {
      "/": () => (
        <FriendWishlist handle={ALICE.handle} wishlistId={WISHLIST_ID} />
      ),
    },
    { client: signedInClient(), toasts: true }
  );

const section = () => page.getByRole("region", { name: "Added by Friends" });

const card = (title: string) => section().getByRole("article", { name: title });

const openerOf = (title: string) =>
  card(title).getByRole("button", { exact: true, name: title });

const detailAction = (name: string) =>
  page.getByRole("dialog").getByRole("button", { exact: true, name });

// WARNING: a press during a popup's exit animation lands on what fades out.
const allClosed = async () => {
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
};

const addedScarf = { ...scarf, reservation: null };

const addScarf = async (choose: () => Promise<void>) => {
  await section().getByRole("button", { name: "Add a Secret Wish" }).click();

  const dialog = page.getByRole("dialog", { name: "Add a Secret Wish" });

  await expect
    .element(
      dialog.getByText("Alice will never see it; their other Friends will.")
    )
    .toBeVisible();
  await dialog.getByLabelText("Title").fill("A scarf");
  await dialog.getByLabelText("Price in EUR (optional)").fill("25");
  await choose();
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect.element(dialog).not.toBeInTheDocument();
};

describe("the Secret Wishes of a Friend's Wishlist", () => {
  it("lists them below the Owner's Wishes, with who added each and its Reservation", async () => {
    serveSecretWishes([scarf, book], { status: 500 });

    await renderPage();

    await expect
      .element(section().getByText("Alice can't see these"))
      .toBeVisible();
    await expect
      .element(card("A scarf").getByText("Added by you"))
      .toBeVisible();
    await expect
      .element(card("A scarf").getByText("Reserved by Bob"))
      .toBeVisible();
    await expect
      .element(card("A book").getByText("Added by Bob"))
      .toBeVisible();
    await expect
      .element(card("A book").getByRole("button", { name: "Reserve" }))
      .toBeVisible();
  });

  it("offers to edit or delete one I added, in its detail", async () => {
    serveSecretWishes([scarf, book], { status: 500 });

    await renderPage();
    await openerOf("A scarf").click();

    await expect.element(detailAction("Edit")).toBeVisible();
    await expect.element(detailAction("Delete")).toBeVisible();
  });

  it("offers neither on one another Friend added", async () => {
    serveSecretWishes([scarf, book], { status: 500 });

    await renderPage();
    await openerOf("A book").click();

    await expect
      .element(page.getByRole("dialog", { name: "A book" }))
      .toBeVisible();
    await expect.element(detailAction("Edit")).not.toBeInTheDocument();
    await expect.element(detailAction("Delete")).not.toBeInTheDocument();
  });

  it("says how to add one while there is none", async () => {
    serveSecretWishes([], { status: 500 });

    await renderPage();

    await expect
      .element(
        section().getByText(
          "Something Alice mentioned but never added? Add it here."
        )
      )
      .toBeVisible();
  });
});

describe("adding a Secret Wish", () => {
  it("gives it by default", async () => {
    const sent = serveSecretWishes([], { body: scarf, status: 201 });

    await renderPage();
    await addScarf(async () => {
      await expect
        .element(page.getByRole("radio", { name: "I'm giving it" }))
        .toBeChecked();
    });

    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
      {
        body: {
          note: null,
          price: 2500,
          reserve: true,
          title: "A scarf",
          url: null,
        },
        method: "POST",
        path: `/api/friends/alice/wishlists/${WISHLIST_ID}/secret-wishes`,
      },
    ]);
  });

  it("leaves it free with Just so you know", async () => {
    const sent = serveSecretWishes([], { body: addedScarf, status: 201 });

    await renderPage();
    await addScarf(async () => {
      await page.getByRole("radio", { name: "Just so you know" }).click();
    });

    const [request] = await requestsSent(sent, 1);

    expect(request?.body).toMatchObject({ reserve: false, title: "A scarf" });
  });

  it("sends its picture to the Secret Wish once added", async () => {
    const sent = serveSecretWishes([], { body: addedScarf, status: 201 });
    const file = await photo(400, 300);

    await renderPage();
    await addScarf(async () => {
      await fileInputOf(
        page.getByRole("dialog").getByRole("button", { name: "Add a picture" })
      ).upload(file);
    });

    await expect
      .poll(() => sent.map(({ method, path }) => `${method} ${path}`))
      .toStrictEqual([
        `POST /api/friends/${ALICE.handle}/wishlists/${WISHLIST_ID}/secret-wishes`,
        `PUT /api/secret-wishes/${scarf.id}/picture`,
      ]);
  });
});

describe("changing a Secret Wish I added", () => {
  it("edits it from its detail, without the choice of giving it", async () => {
    const sent = serveSecretWishes([scarf], { body: scarf, status: 200 });

    await renderPage();
    await openerOf("A scarf").click();
    await detailAction("Edit").click();

    const dialog = page.getByRole("dialog", { name: "Edit this Secret Wish" });

    await expect.element(dialog.getByLabelText("Title")).toHaveValue("A scarf");
    await expect
      .element(dialog.getByRole("radiogroup"))
      .not.toBeInTheDocument();
    await dialog.getByLabelText("Title").fill("A red scarf");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect.element(dialog).not.toBeInTheDocument();

    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
      {
        body: {
          note: "The red one she saw",
          price: 2500,
          title: "A red scarf",
          url: null,
        },
        method: "PUT",
        path: `/api/secret-wishes/${scarf.id}`,
      },
    ]);
  });

  it("says why it cannot delete one another Friend holds", async () => {
    const sent = serveSecretWishes([scarf], {
      body: { _tag: "SecretWishReserved" },
      status: 409,
    });

    await renderPage();
    await openerOf("A scarf").click();
    await detailAction("Delete").click();
    await page
      .getByRole("alertdialog", { name: "Delete A scarf?" })
      .getByRole("button", { name: "Delete" })
      .click();

    await expect
      .element(
        page.getByText(
          "Another Friend reserved it: you can delete it once they cancel."
        )
      )
      .toBeVisible();
    await expect.element(page.getByRole("alertdialog")).not.toBeInTheDocument();
    await expect.element(card("A scarf")).toBeVisible();
    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
      {
        method: "DELETE",
        path: `/api/secret-wishes/${scarf.id}`,
      },
    ]);
  });
});

const goOffline = () => {
  onTestFinished(() => {
    onlineManager.setOnline(true);
  });
  onlineManager.setOnline(false);
};

const justSoYouKnow = async () => {
  await page.getByRole("radio", { name: "Just so you know" }).click();
};

const deleteScarf = async () => {
  await openerOf("A scarf").click();
  await detailAction("Delete").click();
  await page
    .getByRole("alertdialog", { name: "Delete A scarf?" })
    .getByRole("button", { name: "Delete" })
    .click();
};

describe("a Secret Wish, changed at once", () => {
  it("shows one I add before the server answers, nothing to change on it until then", async () => {
    const { answer, held } = holdAnswers();
    serveSecretWishes([], { after: held, body: addedScarf, status: 201 });

    await renderPage();
    await addScarf(justSoYouKnow);

    await expect
      .element(card("A scarf").getByRole("button", { name: "Reserve" }))
      .toBeDisabled();
    await openerOf("A scarf").click();
    await expect.element(detailAction("Edit")).toBeDisabled();
    await expect.element(detailAction("Delete")).toBeDisabled();

    answer();

    await expect.element(detailAction("Edit")).toBeEnabled();
    await expect.element(detailAction("Delete")).toBeEnabled();
  });

  it("takes one I add back, saying so, when the server fails", async () => {
    serveSecretWishes([], { status: 500 });

    await renderPage();
    await addScarf(justSoYouKnow);

    await expect
      .element(page.getByText("Could not add this Secret Wish. Try again."))
      .toBeVisible();
    await expect.element(card("A scarf")).not.toBeInTheDocument();
  });

  it("shows my edit before the server answers", async () => {
    const { held } = holdAnswers();
    serveSecretWishes([scarf], { after: held, body: scarf, status: 200 });

    await renderPage();
    await openerOf("A scarf").click();
    await detailAction("Edit").click();

    const dialog = page.getByRole("dialog", { name: "Edit this Secret Wish" });

    await dialog.getByLabelText("Title").fill("A red scarf");
    await dialog.getByRole("button", { name: "Save" }).click();

    await expect
      .element(page.getByRole("dialog", { name: "A red scarf" }))
      .toBeVisible();
  });

  it.each([
    {
      answer: { body: { _tag: "WishNotFound" }, status: 404 },
      says: "This Wish is no longer on the Wishlist.",
    },
    {
      answer: { status: 500 },
      says: "Could not save this Secret Wish. Try again.",
    },
  ])("puts my edit back, saying $says", async ({ answer, says }) => {
    serveSecretWishes([scarf], answer);

    await renderPage();
    await openerOf("A scarf").click();
    await detailAction("Edit").click();

    const dialog = page.getByRole("dialog", { name: "Edit this Secret Wish" });

    await dialog.getByLabelText("Title").fill("A red scarf");
    await dialog.getByRole("button", { name: "Save" }).click();

    await expect.element(page.getByText(says)).toBeVisible();
  });

  it("takes one I delete away before the server answers", async () => {
    const { held } = holdAnswers();
    serveSecretWishes([scarf, book], { after: held, status: 204 });

    await renderPage();
    await deleteScarf();

    await expect.element(card("A scarf")).not.toBeInTheDocument();
    await expect.element(card("A book")).toBeVisible();
  });
});

describe("the Secret Wishes, offline", () => {
  it("disables adding, editing and deleting one, saying why", async () => {
    serveSecretWishes([scarf], { status: 500 });

    await renderPage();
    await expect.element(card("A scarf")).toBeVisible();
    goOffline();

    const add = section().getByRole("button", { name: "Add a Secret Wish" });

    await expect.element(add).toBeDisabled();
    await add.click({ force: true });
    await expect
      .element(
        page.getByRole("listitem", {
          name: "You are offline: this needs a connection.",
        })
      )
      .toBeVisible();
    await openerOf("A scarf").click();
    await expect.element(detailAction("Edit")).toBeDisabled();
    await expect.element(detailAction("Delete")).toBeDisabled();
  });
});

describe("the dialogs of the Secret Wishes, shared by every one", () => {
  it("open on top of the detail of the Secret Wish they came from, or empty to add one, and give the focus back", async () => {
    const mittens = {
      ...scarf,
      id: "0196f0c4-0000-7000-8000-000000000c03",
      reservation: null,
      title: "Mittens",
    };

    serveSecretWishes([scarf, mittens], { status: 500 });

    await renderPage();

    const title = page.getByLabelText("Title");

    await openerOf("Mittens").click();
    await detailAction("Edit").click();
    await expect.element(title).toHaveValue("Mittens");
    await userEvent.keyboard("{Escape}");
    await expect.element(detailAction("Edit")).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await expect.element(openerOf("Mittens")).toHaveFocus();
    await allClosed();

    const add = section().getByRole("button", { name: "Add a Secret Wish" });
    await add.click();
    await expect.element(title).toHaveValue("");
    await expect
      .element(page.getByRole("dialog").getByRole("radiogroup"))
      .toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(add).toHaveFocus();
    await allClosed();

    await openerOf("A scarf").click();
    await detailAction("Delete").click();
    await page
      .getByRole("alertdialog", { name: "Delete A scarf?" })
      .getByRole("button", { name: "Cancel" })
      .click();
    await expect.element(detailAction("Delete")).toHaveFocus();
  });
});
