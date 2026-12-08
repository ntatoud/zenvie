import { useMutation } from "@tanstack/react-query";
import { DateTime, Schema } from "effect";

import {
  Circle,
  CircleNotFound,
  MAX_CIRCLES,
} from "@zenvie/contracts/circles/circle";
import type { CircleInput } from "@zenvie/contracts/circles/circle";
import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { optimistically, unlessGone } from "#/lib/optimistic-change.ts";
import {
  storedCircle,
  useCirclesCollection,
} from "#/modules/circles/circles-collection.ts";

const isNotFound = Schema.is(CircleNotFound);

const refusals = new Map([
  ["CircleLimitReached", () => m.circles_limit_reached({ limit: MAX_CIRCLES })],
  ["CircleNameTaken", () => m.circles_name_taken()],
  ["CircleNotFound", () => m.circles_gone()],
]);

const failedWith =
  (otherwise: () => string) => (refusalTag: string | undefined) =>
    (refusalTag === undefined
      ? otherwise
      : (refusals.get(refusalTag) ?? otherwise))();

const useCircleChange = () => {
  const collection = useCirclesCollection();

  const change = async (options: Parameters<typeof optimistically>[0]) => {
    const saved = await optimistically(options);

    if (!saved) {
      await collection.utils.refetch();
    }

    return saved;
  };

  return { change, collection };
};

/** Shows the new Circle at once, under a temporary id, and creates it. */
export const useCreateCircle = () => {
  const { change, collection } = useCircleChange();
  const { mutateAsync } = useMutation(api.circles.create.mutationOptions());

  return async (payload: typeof CircleInput.Type) =>
    await change({
      change: () => {
        collection.insert(
          storedCircle(
            new Circle({
              createdAt: DateTime.nowUnsafe(),
              friendCount: 0,
              id: crypto.randomUUID(),
              name: payload.name,
            })
          )
        );
      },
      failed: failedWith(m.circles_create_failed),
      save: async () => {
        await collection.utils.writeUpsert(
          storedCircle(await mutateAsync({ payload }))
        );
      },
    });
};

export const useRenameCircle = () => {
  const { change, collection } = useCircleChange();
  const { mutateAsync } = useMutation(api.circles.rename.mutationOptions());

  return async (id: string, payload: typeof CircleInput.Type) =>
    await change({
      change: () => {
        collection.update(id, (draft) => {
          draft.name = payload.name;
        });
      },
      failed: failedWith(m.circles_rename_failed),
      save: async () => {
        const saved = await mutateAsync({ params: { id }, payload });
        await unlessGone(collection.utils.writeUpdate(storedCircle(saved)));
      },
    });
};

/** Takes the Circle out at once; one already deleted elsewhere counts as deleted. */
export const useDeleteCircle = () => {
  const { change, collection } = useCircleChange();
  const { mutateAsync } = useMutation(api.circles.delete.mutationOptions());

  return async ({ id, name }: Circle) => {
    const deleted = await change({
      change: () => {
        collection.delete(id);
      },
      failed: () => m.circles_delete_failed({ name }),
      save: async () => {
        try {
          await mutateAsync({ params: { id } });
        } catch (error) {
          if (!isNotFound(error)) {
            throw error;
          }
        }

        await unlessGone(collection.utils.writeDelete(id));
      },
    });

    if (deleted) {
      toast.success(m.circles_deleted({ name }));
    }
  };
};
