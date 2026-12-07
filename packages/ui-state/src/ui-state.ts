import type { QueryObserverResult } from "@tanstack/react-query";
import { Array as Arr, Data, Option } from "effect";

// oxlint-disable-next-line no-redeclare -- the type and its constructors share the name on purpose
type UiState<Loaded, Failure> = Data.TaggedEnum<{
  Idle: object;
  Pending: object;
  Error: { readonly error: Failure };
  /** A list loaded with no item; like Success, it keeps a failed refresh. */
  Empty: { readonly refreshError: Option.Option<Failure> };
  /** A refresh that fails keeps the data already loaded: it shows with the error, not instead of it. */
  Success: {
    readonly data: Loaded;
    readonly refreshError: Option.Option<Failure>;
  };
}>;

interface UiStateDefinition extends Data.TaggedEnum.WithGenerics<2> {
  readonly taggedEnum: UiState<this["A"], this["B"]>;
}

const tagged = Data.taggedEnum<UiStateDefinition>();

const UiState = {
  empty: <Failure>(refreshError: Option.Option<Failure> = Option.none()) =>
    tagged.Empty({ refreshError }),
  error: <Failure>(error: Failure) => tagged.Error({ error }),
  idle: () => tagged.Idle(),
  /**
   * Takes one case per state the type of `state` can hold, no more, no less: a state left
   * without a case does not compile, and neither does a case for a state that cannot happen.
   */
  match: <State extends AnyUiState, Cases extends UiStateCases<State>>(
    state: State,
    cases: Cases & NoExtraCases<State, Cases>
  ) => {
    // SAFETY: `Cases` has one case per tag of `State`, so the case of `state._tag` takes `state`.
    const handle = cases[state._tag as State["_tag"]] as (
      state: State
    ) => ReturnType<Cases[State["_tag"]]>;

    return handle(state);
  },
  pending: () => tagged.Pending(),
  success: <Loaded, Failure = never>(
    data: Loaded,
    refreshError: Option.Option<Failure> = Option.none()
  ) => tagged.Success({ data, refreshError }),
};

const fromQuery = <Loaded, Failure>(
  result: QueryObserverResult<Loaded, Failure>
) => {
  if (result.isPending) {
    return UiState.pending();
  }

  if (result.isLoadingError) {
    return UiState.error(result.error);
  }

  if (result.isRefetchError) {
    return UiState.success(result.data, Option.some(result.error));
  }

  return UiState.success(result.data);
};

export type AnyUiState = UiState<unknown, unknown>;

export type UiStateCases<State extends AnyUiState, Result = unknown> = {
  readonly [Tag in State["_tag"]]: (
    state: Data.TaggedEnum.Value<State, Tag>
  ) => Result;
};

export type NoExtraCases<State extends AnyUiState, Cases> = {
  readonly [Tag in Exclude<keyof Cases, State["_tag"]>]: never;
};

/** A query starts loading as soon as it exists, so it is never Idle. */
export type QueryUiState<Loaded, Failure> = Exclude<
  UiState<Loaded, Failure>,
  { readonly _tag: "Empty" | "Idle" }
>;

/** The query of a list: Empty without an item, so Success always has one. */
export type ListQueryUiState<Item, Failure> = Exclude<
  UiState<Arr.NonEmptyReadonlyArray<Item>, Failure>,
  { readonly _tag: "Idle" }
>;

export const matchQuery = <
  Loaded,
  Failure,
  Cases extends UiStateCases<QueryUiState<Loaded, Failure>>,
>(
  result: QueryObserverResult<Loaded, Failure>,
  cases: Cases & NoExtraCases<QueryUiState<Loaded, Failure>, Cases>
) => UiState.match(fromQuery(result), cases);

const fromListQuery = <Item, Failure>(
  result: QueryObserverResult<readonly Item[], Failure>
) =>
  UiState.match(fromQuery(result), {
    Error: ({ error }) => UiState.error(error),
    Pending: () => UiState.pending(),
    Success: ({ data, refreshError }) =>
      Arr.isReadonlyArrayNonEmpty(data)
        ? UiState.success(data, refreshError)
        : UiState.empty(refreshError),
  });

/** `matchQuery` for a list: an Empty case takes the list without items, and Success gets a non-empty one. */
export const matchListQuery = <
  Item,
  Failure,
  Cases extends UiStateCases<ListQueryUiState<Item, Failure>>,
>(
  result: QueryObserverResult<readonly Item[], Failure>,
  cases: Cases & NoExtraCases<ListQueryUiState<Item, Failure>, Cases>
) => UiState.match(fromListQuery(result), cases);

export { UiState };
