import { beforeAll, describe, expect, it } from "vite-plus/test";

import { UserSearch } from "@zenvie/contracts/friends/user-search";

import {
  befriendUsers,
  bodyOf,
  callAs,
  signUpUser,
  statusOf,
  testApp,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

const handler = testApp();

const search = async (query: string, user?: TestUser) =>
  await callAs(
    handler,
    user,
    "GET",
    `/user-search?query=${encodeURIComponent(query)}`
  );

const found = async (query: string, user: TestUser) =>
  await bodyOf(UserSearch, search(query, user));

const handlesFound = async (query: string, user: TestUser) => {
  const { users } = await found(query, user);

  return users.map(({ handle }) => handle);
};

const signUpEach = async ([handle, ...rest]: readonly string[]) => {
  if (handle !== undefined) {
    await signUpUser(handler, handle);
    await signUpEach(rest);
  }
};

describe("/api/user-search", () => {
  it("finds a User by the start of their Handle, in any letter case", async () => {
    const searcher = await signUpUser(handler, "hs_searcher");
    await signUpUser(handler, "hsalice", "Alice");
    await signUpUser(handler, "xhsbob", "Bob");

    await expect(handlesFound("HSAL", searcher)).resolves.toStrictEqual([
      "hsalice",
    ]);
  });

  it("finds a User by the start of any word of their display name, with or without accents, never by its middle", async () => {
    const searcher = await signUpUser(handler, "dn_searcher");
    await signUpUser(handler, "dn_noe", "Noé Zhaoaccent");
    await signUpUser(handler, "dn_jp", "Jean-Pïerre Zhaohyphen");

    await expect(handlesFound("noe zhao", searcher)).resolves.toStrictEqual([
      "dn_noe",
    ]);
    await expect(handlesFound("ZHAOACC", searcher)).resolves.toStrictEqual([
      "dn_noe",
    ]);
    await expect(handlesFound("pierre", searcher)).resolves.toStrictEqual([
      "dn_jp",
    ]);
    await expect(handlesFound("haoaccent", searcher)).resolves.toStrictEqual(
      []
    );
  });

  it("folds every accented Latin letter, not only French ones", async () => {
    const searcher = await signUpUser(handler, "fold_searcher");
    await signUpUser(handler, "fold_dogan", "Ayşe Doğanfold");
    await signUpUser(handler, "fold_tiriac", "Ștefan Țiriacfold");

    await expect(handlesFound("dogan", searcher)).resolves.toStrictEqual([
      "fold_dogan",
    ]);
    await expect(handlesFound("ayse", searcher)).resolves.toStrictEqual([
      "fold_dogan",
    ]);
    await expect(handlesFound("tiriac", searcher)).resolves.toStrictEqual([
      "fold_tiriac",
    ]);
  });

  it("finds a name typed exactly, whatever its script, and Vietnamese without its marks", async () => {
    const searcher = await signUpUser(handler, "script_searcher");
    await signUpUser(handler, "script_andrei", "Андрей Скриптов");
    await signUpUser(handler, "script_nguyen", "Nguyễn Scriptvan");

    await expect(handlesFound("андрей", searcher)).resolves.toStrictEqual([
      "script_andrei",
    ]);
    await expect(handlesFound("Nguyễn", searcher)).resolves.toStrictEqual([
      "script_nguyen",
    ]);
    await expect(handlesFound("nguyen", searcher)).resolves.toStrictEqual([
      "script_nguyen",
    ]);
  });

  it("lowercases a query as the database lowercases a name, and reads a decomposed name as composed", async () => {
    const searcher = await signUpUser(handler, "case_searcher");
    await signUpUser(handler, "case_ilker", "İlker Casefold");
    await signUpUser(handler, "case_maria", "ΜΑΡΙΑΣ Casefold");
    await signUpUser(handler, "case_elodie", "E\u0301lodie Casefold");

    await expect(handlesFound("İlker", searcher)).resolves.toStrictEqual([
      "case_ilker",
    ]);
    await expect(handlesFound("ΜΑΡΙΑΣ", searcher)).resolves.toStrictEqual([
      "case_maria",
    ]);
    await expect(handlesFound("μαριας", searcher)).resolves.toStrictEqual([
      "case_maria",
    ]);
    await expect(handlesFound("elodie", searcher)).resolves.toStrictEqual([
      "case_elodie",
    ]);
  });

  it("matches the characters of a query literally", async () => {
    const searcher = await signUpUser(handler, "lit_searcher");
    await signUpUser(handler, "lit_other", "Other");
    await signUpUser(handler, "litxab", "Litx");

    await expect(handlesFound("lit_", searcher)).resolves.toStrictEqual([
      "lit_other",
    ]);
    await expect(handlesFound("%%%", searcher)).resolves.toStrictEqual([]);
  });

  it("finds no one for a query of separators alone", async () => {
    const searcher = await signUpUser(handler, "sep_searcher");

    await expect(handlesFound("...", searcher)).resolves.toStrictEqual([]);
    await expect(handlesFound("a - -", searcher)).resolves.toStrictEqual([]);
  });

  it("never finds the searcher", async () => {
    const searcher = await signUpUser(handler, "self_searcher", "Self");

    await expect(handlesFound("self", searcher)).resolves.toStrictEqual([]);
  });

  describe("the order", () => {
    let searcher: TestUser;

    beforeAll(async () => {
      searcher = await signUpUser(handler, "ord_searcher");
      const first = await signUpUser(handler, "ordx_first");
      const second = await signUpUser(handler, "ordx_second");
      const exact = await signUpUser(handler, "ordx", "Zz Exact");
      const two = await signUpUser(handler, "ordx_two", "Yy Two");
      const one = await signUpUser(handler, "ordx_one", "Xx One");
      await signUpEach(["ordx_beta", "ordx_alpha"]);

      await befriendUsers(handler, searcher, first);
      await befriendUsers(handler, searcher, second);
      await befriendUsers(handler, two, first);
      await befriendUsers(handler, two, second);
      await befriendUsers(handler, one, first);
      await befriendUsers(handler, exact, searcher);
    });

    it("puts an exact Handle first, then the Users sharing the most Friends, then by display name", async () => {
      const handles = await handlesFound("ordx", searcher);

      expect(handles.slice(0, 3)).toStrictEqual([
        "ordx",
        "ordx_two",
        "ordx_one",
      ]);
      expect(handles.indexOf("ordx_alpha")).toBeLessThan(
        handles.indexOf("ordx_beta")
      );
    });
  });

  it("tells a Friend from anyone else", async () => {
    const searcher = await signUpUser(handler, "fr_searcher");
    const friend = await signUpUser(handler, "frx_friend", "Friend");
    await signUpUser(handler, "frx_stranger", "Stranger");
    await befriendUsers(handler, searcher, friend);

    const { users } = await found("frx", searcher);

    expect(
      users.map(({ displayName, handle, pictureUrl, relation }) => ({
        displayName,
        handle,
        pictureUrl,
        relation,
      }))
    ).toStrictEqual([
      {
        displayName: "Friend",
        handle: "frx_friend",
        pictureUrl: null,
        relation: "friend",
      },
      {
        displayName: "Stranger",
        handle: "frx_stranger",
        pictureUrl: null,
        relation: "none",
      },
    ]);
  });

  describe("past 20 matches", () => {
    let searcher: TestUser;

    beforeAll(async () => {
      searcher = await signUpUser(handler, "lim_searcher");
      await signUpEach(
        Array.from({ length: 21 }, (_, index) => `limx_${index + 1}`)
      );
    });

    it("answers at most 20 Users, and says when more match", async () => {
      const all = await found("limx", searcher);
      const some = await found("limx_1", searcher);

      expect({ count: all.users.length, hasMore: all.hasMore }).toStrictEqual({
        count: 20,
        hasMore: true,
      });
      expect({
        count: some.users.length,
        hasMore: some.hasMore,
      }).toStrictEqual({ count: 11, hasMore: false });
    });
  });

  describe("a User who turned off Let others find me by name", () => {
    let searcher: TestUser;

    beforeAll(async () => {
      searcher = await signUpUser(handler, "hid_searcher");
      const hidden = await signUpUser(handler, "hidwen", "Gwendolyn Hidname");
      await callAs(handler, hidden, "PUT", "/me/findable-by-name", {
        findableByName: false,
      });
      await signUpUser(handler, "hidwenx", "Gwenda Shown");
    });

    it("is not found by the start of their Handle or display name", async () => {
      await expect(handlesFound("hidw", searcher)).resolves.toStrictEqual([
        "hidwenx",
      ]);
      await expect(handlesFound("gwendolyn", searcher)).resolves.toStrictEqual(
        []
      );
      await expect(handlesFound("hidname", searcher)).resolves.toStrictEqual(
        []
      );
    });

    it("is still found by their exact Handle, in any letter case", async () => {
      await expect(handlesFound("HIDWEN", searcher)).resolves.toStrictEqual([
        "hidwen",
        "hidwenx",
      ]);
    });
  });

  it("refuses a query under 3 characters once trimmed", async () => {
    const searcher = await signUpUser(handler, "short_searcher");

    await expect(statusOf(search("  ab  ", searcher))).resolves.toBe(400);
  });

  it("refuses a query with a NUL character", async () => {
    const searcher = await signUpUser(handler, "nul_searcher");

    await expect(statusOf(search("abc\u0000", searcher))).resolves.toBe(400);
  });

  it("needs a Session", async () => {
    await expect(statusOf(search("anyone"))).resolves.toBe(401);
  });
});
