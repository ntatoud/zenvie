import {
  DeleteOperationItemNotFoundError,
  UpdateOperationItemNotFoundError,
} from "@tanstack/query-db-collection";
import { createOptimisticAction } from "@tanstack/react-db";
import { Option, Result, Schema } from "effect";

import { toast } from "@zenvie/ui/toast";

const isGone = (error: Error) =>
  error instanceof UpdateOperationItemNotFoundError ||
  error instanceof DeleteOperationItemNotFoundError;

/**
 * Writes a confirmed change to a collection, unless a read in between already
 * took the row out: the change stays saved either way.
 */
export const unlessGone = async (write: Promise<void>) => {
  try {
    await write;
  } catch (error) {
    if (!(error instanceof Error && isGone(error))) {
      throw error;
    }
  }
};

const decodeRefusal = Schema.decodeUnknownOption(
  Schema.Struct({ _tag: Schema.String })
);

/**
 * What a change `settleOptimistically` settled with `refusal` saved as: `id`,
 * or the `_tag` of the endpoint's refusal.
 */
export const savedAs = (
  refusal: Option.Option<string | undefined>,
  id: string | undefined
) =>
  Option.isNone(refusal) && id !== undefined
    ? Result.succeed(id)
    : Result.fail(Option.getOrUndefined(refusal));

interface OptimisticChange {
  readonly change: () => void;
  readonly save: () => Promise<void>;
}

/**
 * Applies `change` at once and runs `save`. Resolves with `Option.none()`
 * once saved, or with the `_tag` of the endpoint's refusal once rolled back.
 */
export const settleOptimistically = async ({
  change,
  save,
}: OptimisticChange) => {
  let refusalTag: string | undefined;

  const transaction = createOptimisticAction<undefined>({
    mutationFn: async () => {
      try {
        await save();
      } catch (error) {
        // WARNING: the transaction rejects with a plain Error, which drops the endpoint's `_tag`.
        refusalTag = Option.getOrUndefined(decodeRefusal(error))?._tag;
        throw error;
      }
    },
    onMutate: change,
  })(undefined);

  try {
    await transaction.when("settled");

    return Option.none<string | undefined>();
  } catch {
    return Option.some(refusalTag);
  }
};

/**
 * `settleOptimistically`, which says why in a toast when the server refuses:
 * `failed` names the message from the refusal's `_tag`. Resolves with whether
 * the change was saved.
 */
export const optimistically = async ({
  failed,
  ...changing
}: OptimisticChange & {
  readonly failed: (refusalTag: string | undefined) => string;
}) =>
  Option.match(await settleOptimistically(changing), {
    onNone: () => true,
    onSome: (refusalTag) => {
      toast.error(failed(refusalTag));

      return false;
    },
  });
