import {
  QueryClient,
  QueryClientProvider,
  queryOptions,
} from "@tanstack/react-query";
import { Effect } from "effect";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { ListQueryStates, QueryStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { SLOW_LOADING_AFTER_MS } from "#/modules/app/slow-loading-hint.tsx";

const texts = {
  loadFailed: "Could not load the fruits.",
  loading: "Loading the fruits",
  refreshFailed: "Could not refresh the fruits.",
};

const loading = {
  loadFailed: () => texts.loadFailed,
  loading: () => texts.loading,
};

const messages = {
  ...loading,
  refreshFailed: () => texts.refreshFailed,
} as const satisfies QueryMessages;

const skeleton = <div aria-hidden="true">skeleton</div>;

/** Answers each read with the next of `answers`, an Error for a failed read; the last repeats. */
const answering = (
  answers: readonly [
    Error | readonly string[],
    ...(Error | readonly string[])[],
  ]
) => {
  let read = 0;

  return async (): Promise<readonly string[]> => {
    const answer = answers[Math.min(read, answers.length - 1)] ?? answers[0];
    read += 1;

    return await Effect.runPromise(
      answer instanceof Error ? Effect.fail(answer) : Effect.succeed(answer)
    );
  };
};

const Fruits = ({ fruits }: { readonly fruits: readonly string[] }) => (
  <ul aria-label="Fruits">
    {fruits.map((fruit) => (
      <li key={fruit}>{fruit}</li>
    ))}
  </ul>
);

const fruitsQuery = (read: () => Promise<readonly string[]>) =>
  queryOptions({ queryFn: read, queryKey: ["fruits"], retry: false });

const OneQuery = ({
  read,
  refreshFailed,
}: {
  readonly read: () => Promise<readonly string[]>;
  readonly refreshFailed?: boolean;
}) => (
  <QueryStates
    messages={refreshFailed === true ? messages : loading}
    options={fruitsQuery(read)}
    skeleton={skeleton}
  >
    {(fruits) => <Fruits fruits={fruits} />}
  </QueryStates>
);

const ListQuery = ({
  read,
}: {
  readonly read: () => Promise<readonly string[]>;
}) => (
  <ListQueryStates
    empty={<p>No fruit yet</p>}
    messages={messages}
    options={fruitsQuery(read)}
    skeleton={skeleton}
  >
    {(fruits) => <Fruits fruits={fruits} />}
  </ListQueryStates>
);

const client = () => new QueryClient();

const renderWith = async (queryClient: QueryClient, node: React.ReactNode) =>
  await render(
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  );

const pending = async (): Promise<readonly string[]> =>
  await Effect.runPromise(Effect.never);

describe(QueryStates, () => {
  it("tells a screen reader it loads, and hides the skeleton from it", async () => {
    await renderWith(client(), <OneQuery read={pending} />);

    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(texts.loading);
    await expect
      .element(page.getByText("skeleton"))
      .toHaveAttribute("aria-hidden", "true");
  });

  it("says the app is waking up once a load is slow, not before", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });

    await renderWith(client(), <OneQuery read={pending} />);
    const waking = page.getByText(/Zenvie is waking up/u);

    await expect.element(waking).not.toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(SLOW_LOADING_AFTER_MS - 1);
    await expect.element(waking).not.toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(1);
    vi.useRealTimers();
    await expect.element(waking).toBeVisible();
  });

  it("shows the data once loaded", async () => {
    await renderWith(client(), <OneQuery read={answering([["Apple"]])} />);

    await expect.element(page.getByText("Apple")).toBeVisible();
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  it("says the load failed, and tries again", async () => {
    await renderWith(
      client(),
      <OneQuery read={answering([new Error("down"), ["Apple"]])} />
    );

    await expect
      .element(page.getByRole("alert").getByText(texts.loadFailed))
      .toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByText("Apple")).toBeVisible();
  });

  it("keeps the data on screen under a failed refresh", async () => {
    const queryClient = client();
    await renderWith(
      queryClient,
      <OneQuery
        read={answering([["Apple"], new Error("down")])}
        refreshFailed
      />
    );
    await expect.element(page.getByText("Apple")).toBeVisible();

    await queryClient.refetchQueries({ queryKey: ["fruits"] });

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(texts.refreshFailed);
    await expect.element(page.getByText("Apple")).toBeVisible();
  });

  it("says nothing of a failed refresh without its message", async () => {
    const queryClient = client();
    await renderWith(
      queryClient,
      <OneQuery read={answering([["Apple"], new Error("down")])} />
    );
    await expect.element(page.getByText("Apple")).toBeVisible();

    await queryClient.refetchQueries({ queryKey: ["fruits"] });

    await expect.element(page.getByText("Apple")).toBeVisible();
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });
});

describe(ListQueryStates, () => {
  it("shows the items once loaded", async () => {
    await renderWith(
      client(),
      <ListQuery read={answering([["Apple", "Pear"]])} />
    );

    await expect
      .element(page.getByRole("list", { name: "Fruits" }))
      .toHaveTextContent("ApplePear");
  });

  it("shows the empty state without an item", async () => {
    await renderWith(client(), <ListQuery read={answering([[]])} />);

    await expect.element(page.getByText("No fruit yet")).toBeVisible();
  });

  it("keeps the empty state on screen under a failed refresh", async () => {
    const queryClient = client();
    await renderWith(
      queryClient,
      <ListQuery read={answering([[], new Error("down")])} />
    );
    await expect.element(page.getByText("No fruit yet")).toBeVisible();

    await queryClient.refetchQueries({ queryKey: ["fruits"] });

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(texts.refreshFailed);
    await expect.element(page.getByText("No fruit yet")).toBeVisible();
  });
});
