import { Effect } from "effect";
import type { ManagedRuntime } from "effect";
import type {
  HttpApi,
  HttpApiClient,
  HttpApiEndpoint,
  HttpApiGroup,
} from "effect/http-api";

import { makeProcedure } from "#/procedure.ts";
import type { Procedure, ProcedureKey } from "#/procedure.ts";

/** `Groups` is only a type constraint; at runtime every group carries its top-level flag. */
interface RuntimeGroup extends HttpApiGroup.Constraint {
  readonly topLevel: boolean;
}

type EndpointRequest = HttpApiEndpoint.ClientRequest<
  never,
  never,
  never,
  never,
  "decoded-only"
>;

type RuntimeInput = EndpointRequest | undefined;

type RuntimeCall = (input: RuntimeInput) => Effect.Effect<unknown, unknown>;

type RuntimeProcedure = Procedure<RuntimeInput, unknown, unknown>;

interface ProcedureNode {
  [name: string]: ProcedureNode | RuntimeProcedure | (() => ProcedureKey);
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- a type guard
const isCall = (value: unknown): value is RuntimeCall =>
  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- a type guard
  typeof value === "function";

const missingEndpoint =
  (path: readonly string[]): RuntimeCall =>
  () =>
    Effect.die(`The client has no endpoint "${path.join(".")}".`);

/**
 * The client nests its methods like the groups and endpoints of the API:
 * exactly like the path. Walked dynamically, since the path is only known at
 * runtime.
 */
const endpointOf = (
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- typed by the API, walked by a runtime path
  client: unknown,
  path: readonly string[],
  name: string
): RuntimeCall => {
  let owner: unknown = client;

  for (const key of [...path.slice(0, -1), name]) {
    // oxlint-disable-next-line anti-slop/no-runtime-typeof -- walks a runtime path
    if (typeof owner !== "object" || owner === null) {
      return missingEndpoint(path);
    }

    // oxlint-disable-next-line anti-slop/no-reflect-get -- the key is only known at runtime
    owner = Reflect.get(owner, key);
  }

  if (isCall(owner)) {
    return owner;
  }

  return missingEndpoint(path);
};

export type EndpointProcedure<
  Endpoint extends HttpApiEndpoint.ConstraintRequest,
  ER,
> =
  HttpApiClient.Client.MethodReturn<
    Endpoint,
    never,
    never,
    "decoded-only",
    never
  > extends Effect.Effect<infer Success, infer Failure, infer _R>
    ? Procedure<
        HttpApiEndpoint.ClientRequest<
          Endpoint["~Params"],
          Endpoint["~Query"],
          Endpoint["~Payload"],
          Endpoint["~Headers"],
          "decoded-only"
        >,
        Success,
        Failure | ER
      >
    : never;

export type GroupProcedures<Group extends HttpApiGroup.Constraint, ER> = {
  readonly key: () => ProcedureKey;
} & (Group["endpoints"] extends infer Endpoints extends Readonly<
  Record<string, HttpApiEndpoint.ConstraintRequest>
>
  ? {
      readonly [Name in keyof Endpoints]: EndpointProcedure<
        Endpoints[Name],
        ER
      >;
    }
  : unknown);

export type HttpApiProcedures<
  Groups extends HttpApiGroup.Constraint,
  ER = never,
> = {
  readonly [
    Group in Extract<
      Groups,
      { readonly topLevel: false }
    > as HttpApiGroup.Identifier<Group>
  ]: GroupProcedures<Group, ER>;
} & {
  readonly [
    Endpoint in Extract<
      HttpApiGroup.Endpoints<Extract<Groups, { readonly topLevel: true }>>,
      HttpApiEndpoint.ConstraintRequest
    > as Endpoint["identifier"]
  ]: EndpointProcedure<Endpoint, ER>;
};

export const makeHttpApiProcedures = <
  ApiId extends string,
  Groups extends HttpApiGroup.Constraint,
  Requirements,
  ER,
>(
  api: HttpApi.HttpApi<ApiId, Groups>,
  options: {
    readonly client: Effect.Effect<
      HttpApiClient.Client<Groups>,
      never,
      Requirements
    >;
    readonly runtime: ManagedRuntime.ManagedRuntime<Requirements, ER>;
  }
): HttpApiProcedures<Groups, ER> => {
  const root: ProcedureNode = {};

  // SAFETY: every group of an HttpApi carries its `topLevel` flag at runtime.
  for (const group of Object.values(api.groups) as readonly RuntimeGroup[]) {
    let node: ProcedureNode = root;
    let groupPath: readonly string[] = [];

    if (!group.topLevel) {
      const path = [group.identifier];
      groupPath = path;
      node = { key: (): ProcedureKey => [path] };
      root[group.identifier] = node;
    }

    for (const name of Object.keys(group.endpoints)) {
      if (name in node) {
        throw new Error(
          `Endpoint "${[...groupPath, name].join(".")}" collides with another key.`
        );
      }

      const path = [...groupPath, name];
      node[name] = makeProcedure(
        path,
        (input: RuntimeInput) =>
          options.client.pipe(
            // oxlint-disable-next-line effecttsgo/any-unknown-in-error-context -- `HttpApiProcedures` types the error of each endpoint
            Effect.flatMap((client) => endpointOf(client, path, name)(input))
          ),
        async (effect, runOptions) =>
          await options.runtime.runPromiseExit(effect, runOptions)
      );
    }
  }

  // SAFETY: `root` holds one node per group and one procedure per endpoint,
  // keyed like `HttpApiProcedures`, which only types what the loop built.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see SAFETY
  return root as HttpApiProcedures<Groups, ER>;
};

/** The errors a procedure fails with: `ProcedureFailure<typeof api.circles.rename>`. */
export type ProcedureFailure<P> =
  P extends Procedure<infer _Input, infer _Success, infer Failure>
    ? Failure
    : never;
