import { QueryClient, QueryObserver } from "@tanstack/react-query";
import type { QueryObserverResult } from "@tanstack/react-query";
import { Array as Arr, Option } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { matchListQuery, matchQuery, UiState } from "#/ui-state.ts";

type Loaded = Exclude<
  UiState<string, Readonly<Error>>,
  { readonly _tag: "Idle" }
>;

const offline = new Error("offline");

const describeState = (state: UiState<string, Readonly<Error>>): string =>
  UiState.match(state, {
    Empty: () => "empty",
    Error: ({ error }) => `failed: ${error.message}`,
    Idle: () => "idle",
    Pending: () => "loading",
    Success: ({ data, refreshError }) =>
      Option.match(refreshError, {
        onNone: () => `loaded ${data}`,
        onSome: (error) => `loaded ${data}, refresh failed: ${error.message}`,
      }),
  });

const queryKey = ["value"];

const failingQuery = async <Value>(): Promise<Value> =>
  await Promise.reject(offline);

/** The result of a real observer, since the library gives no other way to build every state of it. */
const observed = <Value>(client: QueryClient): QueryObserverResult<Value> =>
  new QueryObserver<Value>(client, {
    enabled: false,
    queryFn: failingQuery,
    queryKey,
    retry: false,
  }).getCurrentResult();

const failToFetch = async (client: QueryClient): Promise<void> => {
  await client
    .query({ queryFn: failingQuery, queryKey, retry: false })
    .catch(() => null);
};

const pendingResult = <Value = string>(): QueryObserverResult<Value> =>
  observed(new QueryClient());

const loadedResult = <Value>(data: Value): QueryObserverResult<Value> => {
  const client = new QueryClient();
  client.setQueryData(queryKey, data);

  return observed(client);
};

const loadingErrorResult = async <Value = string>(): Promise<
  QueryObserverResult<Value>
> => {
  const client = new QueryClient();
  await failToFetch(client);

  return observed(client);
};

const refetchErrorResult = async <Value>(
  data: Value
): Promise<QueryObserverResult<Value>> => {
  const client = new QueryClient();
  client.setQueryData(queryKey, data);
  await failToFetch(client);

  return observed(client);
};

const describeQuery = (query: QueryObserverResult<string>): string =>
  matchQuery(query, {
    Error: ({ error }) => `failed: ${error.message}`,
    Pending: () => "loading",
    Success: ({ data, refreshError }) =>
      Option.match(refreshError, {
        onNone: () => `loaded ${data}`,
        onSome: (error) => `loaded ${data}, refresh failed: ${error.message}`,
      }),
  });

const describeLoaded = (state: Loaded): string =>
  UiState.match(state, {
    Empty: () => "empty",
    Error: () => "failed",
    // @ts-expect-error: this state is never Idle.
    Idle: () => "idle",
    Pending: () => "loading",
    Success: () => "loaded",
  });

const describeWithoutIdle = (state: UiState<string, Readonly<Error>>): string =>
  // @ts-expect-error: the Idle case is missing.
  UiState.match(state, {
    Empty: () => "empty",
    Error: () => "failed",
    Pending: () => "loading",
    Success: () => "loaded",
  });

describe("the UiState.match", () => {
  it("runs the case of the current state", () => {
    expect.hasAssertions();

    expect(describeState(UiState.idle())).toBe("idle");
    expect(describeState(UiState.pending())).toBe("loading");
    expect(describeState(UiState.error(offline))).toBe("failed: offline");
    expect(describeState(UiState.success("todos"))).toBe("loaded todos");
    const refreshFailed = UiState.success("todos", Option.some(offline));

    expect(describeState(refreshFailed)).toBe(
      "loaded todos, refresh failed: offline"
    );
  });

  it("takes one case per state the type can hold, no more, no less", () => {
    expect.hasAssertions();

    expect(describeLoaded(UiState.pending())).toBe("loading");
    expect(describeWithoutIdle(UiState.pending())).toBe("loading");
  });
});

describe("matchQuery()", () => {
  it("is pending while the first load runs", () => {
    expect.hasAssertions();

    expect(describeQuery(pendingResult())).toBe("loading");
  });

  it("fails when the first load fails", async () => {
    expect.hasAssertions();

    expect(describeQuery(await loadingErrorResult())).toBe("failed: offline");
  });

  it("succeeds with the data", () => {
    expect.hasAssertions();

    expect(describeQuery(loadedResult("todos"))).toBe("loaded todos");
  });

  it("keeps the data when a refetch fails", async () => {
    expect.hasAssertions();

    expect(describeQuery(await refetchErrorResult("todos"))).toBe(
      "loaded todos, refresh failed: offline"
    );
  });

  it("requires a case for every state, and none for Idle", () => {
    expect.hasAssertions();

    // @ts-expect-error: the Error case is missing.
    const withoutError = matchQuery(loadedResult("todos"), {
      Pending: () => "loading",
      Success: () => "loaded",
    });

    const withIdle = matchQuery(loadedResult("todos"), {
      Error: () => "failed",
      // @ts-expect-error: a query is never Idle.
      Idle: () => "idle",
      Pending: () => "loading",
      Success: () => "loaded",
    });

    expect([withoutError, withIdle]).toStrictEqual(["loaded", "loaded"]);
  });
});

const describeList = (query: QueryObserverResult<readonly string[]>): string =>
  matchListQuery(query, {
    Empty: ({ refreshError }) =>
      Option.match(refreshError, {
        onNone: () => "empty",
        onSome: (error) => `empty, refresh failed: ${error.message}`,
      }),
    Error: ({ error }) => `failed: ${error.message}`,
    Pending: () => "loading",
    Success: ({ data, refreshError }) =>
      Option.match(refreshError, {
        onNone: () => `first ${Arr.headNonEmpty(data)}`,
        onSome: (error) =>
          `first ${Arr.headNonEmpty(data)}, refresh failed: ${error.message}`,
      }),
  });

describe("matchListQuery()", () => {
  it("is pending, or fails, as matchQuery", async () => {
    expect.hasAssertions();

    expect(describeList(pendingResult())).toBe("loading");
    expect(describeList(await loadingErrorResult())).toBe("failed: offline");
  });

  it("is Empty for a list without items, and Success for one with items", () => {
    expect.hasAssertions();

    expect(describeList(loadedResult<readonly string[]>([]))).toBe("empty");
    expect(describeList(loadedResult<readonly string[]>(["todo"]))).toBe(
      "first todo"
    );
  });

  it("keeps a failed refresh, empty or not", async () => {
    expect.hasAssertions();

    expect(describeList(await refetchErrorResult<readonly string[]>([]))).toBe(
      "empty, refresh failed: offline"
    );
    expect(
      describeList(await refetchErrorResult<readonly string[]>(["todo"]))
    ).toBe("first todo, refresh failed: offline");
  });

  it("requires the Empty case", () => {
    expect.hasAssertions();

    const todos = loadedResult<readonly string[]>(["todo"]);

    // @ts-expect-error: the Empty case is missing.
    const withoutEmpty = matchListQuery(todos, {
      Error: () => "failed",
      Pending: () => "loading",
      Success: () => "loaded",
    });

    expect(withoutEmpty).toBe("loaded");
  });
});
