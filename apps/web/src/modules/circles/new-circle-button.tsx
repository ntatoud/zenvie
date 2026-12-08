import { RiAddLine } from "@remixicon/react";

import { useMutation } from "@zenvie/effect-query/use-mutation";
import { m } from "@zenvie/i18n/messages";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess } from "#/lib/invalidate.ts";
import { CircleNameDialog } from "#/modules/circles/circle-name-dialog.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";

export const NewCircleButton = () => {
  const dialog = useResponsiveDialogController();

  const create = useMutation(
    api.circles.create.mutationOptions(invalidateOnSuccess(api.circles.key()))
  );

  return (
    <>
      <WriteButton onClick={async () => await dialog.open()}>
        <RiAddLine aria-hidden data-icon="inline-start" />
        {m.circles_new()}
      </WriteButton>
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
