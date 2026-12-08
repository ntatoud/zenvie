import { RiDeleteBinLine, RiMoreLine, RiPencilLine } from "@remixicon/react";

import type { Circle } from "@zenvie/contracts/circles/circle";
import { m } from "@zenvie/i18n/messages";
import { useAlertDialogController } from "@zenvie/ui/alert-dialog";
import { Button } from "@zenvie/ui/button";
import { Menu, MenuContent, MenuItem, MenuSeparator } from "@zenvie/ui/menu";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { useRenameCircle } from "#/modules/circles/circle-changes.ts";
import { CircleNameDialog } from "#/modules/circles/circle-name-dialog.tsx";
import { DeleteCircleDialog } from "#/modules/circles/delete-circle-dialog.tsx";
import { WriteMenuTrigger } from "#/modules/offline/write-menu-trigger.tsx";

/** The Circle's actions; `disabled` until the server saved it, as it holds a temporary id till then. */
export const CircleMenu = ({
  circle,
  disabled,
}: {
  readonly circle: Circle;
  readonly disabled: boolean;
}) => {
  const rename = useResponsiveDialogController();
  const remove = useAlertDialogController();

  const renaming = useRenameCircle();

  return (
    <>
      <Menu>
        <WriteMenuTrigger
          disabled={disabled}
          render={
            <Button
              aria-label={m.circles_menu({ name: circle.name })}
              size="icon"
              variant="ghost"
            />
          }
        >
          <RiMoreLine aria-hidden />
        </WriteMenuTrigger>
        <MenuContent align="end">
          <MenuItem onSelect={async () => await rename.open()}>
            <RiPencilLine aria-hidden />
            {m.circles_rename()}
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={async () => await remove.open()}>
            <RiDeleteBinLine aria-hidden />
            {m.circles_delete()}
          </MenuItem>
        </MenuContent>
      </Menu>
      <CircleNameDialog
        circleId={circle.id}
        controller={rename}
        initialName={circle.name}
        save={async (payload) => await renaming(circle.id, payload)}
        submitLabel={m.circles_rename()}
        title={m.circles_rename_title({ name: circle.name })}
      />
      <DeleteCircleDialog circle={circle} controller={remove} />
    </>
  );
};
