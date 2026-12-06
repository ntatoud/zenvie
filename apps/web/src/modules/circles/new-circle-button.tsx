import { RiAddLine } from "@remixicon/react";

import { useMutation } from "@zenvie/effect-query/use-mutation";
import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess } from "#/lib/invalidate.ts";
import { CircleNameDialog } from "#/modules/circles/circle-name-dialog.tsx";

/** A New Circle button that asks for the Circle's name, then creates it. */
export const NewCircleButton = ({
  variant = "outline",
}: {
  readonly variant?: "default" | "outline";
}) => {
  const dialog = useResponsiveDialogController();

  const create = useMutation(
    api.circles.create.mutationOptions(invalidateOnSuccess(api.circles.key()))
  );

  return (
    <>
      <Button
        onClick={async () => await dialog.open()}
        size="sm"
        variant={variant}
      >
        <RiAddLine aria-hidden />
        {m.circles_new()}
      </Button>
      <CircleNameDialog
        controller={dialog}
        failed={m.circles_create_failed()}
        initialName=""
        save={(payload) => create.mutate({ payload })}
        submitLabel={m.circles_create_submit()}
        title={m.circles_create_title()}
      />
    </>
  );
};
