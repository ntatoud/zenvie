import { RiAddLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { useCreateCircle } from "#/modules/circles/circle-changes.ts";
import { CircleNameDialog } from "#/modules/circles/circle-name-dialog.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";

export const NewCircleButton = () => {
  const dialog = useResponsiveDialogController();
  const create = useCreateCircle();

  return (
    <>
      <WriteButton onClick={async () => await dialog.open()}>
        <RiAddLine aria-hidden data-icon="inline-start" />
        {m.circles_new()}
      </WriteButton>
      <CircleNameDialog
        controller={dialog}
        initialName=""
        save={create}
        submitLabel={m.circles_create_submit()}
        title={m.circles_create_title()}
      />
    </>
  );
};
