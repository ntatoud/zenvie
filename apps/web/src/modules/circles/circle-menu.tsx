import { RiDeleteBinLine, RiMoreLine, RiPencilLine } from "@remixicon/react";

import type { Circle } from "@zenvie/contracts/circles/circle";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { m } from "@zenvie/i18n/messages";
import { useAlertDialogController } from "@zenvie/ui/alert-dialog";
import { Button } from "@zenvie/ui/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@zenvie/ui/menu";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { invalidateOnSettled } from "#/lib/invalidate.ts";
import { CircleNameDialog } from "#/modules/circles/circle-name-dialog.tsx";
import { DeleteCircleDialog } from "#/modules/circles/delete-circle-dialog.tsx";
import { OnlineOnly } from "#/modules/offline/online-only.tsx";

export const CircleMenu = ({ circle }: { readonly circle: Circle }) => {
  const rename = useResponsiveDialogController();
  const remove = useAlertDialogController();

  const renaming = useMutation(
    api.circles.rename.mutationOptions(invalidateOnSettled(api.circles.key()))
  );

  return (
    <>
      <Menu>
        <OnlineOnly>
          {(disabled) => (
            <MenuTrigger
              render={
                <Button
                  aria-label={m.circles_menu({ name: circle.name })}
                  disabled={disabled}
                  size="icon"
                  variant="ghost"
                />
              }
            >
              <RiMoreLine aria-hidden />
            </MenuTrigger>
          )}
        </OnlineOnly>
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
        controller={rename}
        failed={m.circles_rename_failed()}
        initialName={circle.name}
        save={(payload) =>
          renaming.mutate({ params: { id: circle.id }, payload })
        }
        submitLabel={m.circles_rename()}
        title={m.circles_rename_title({ name: circle.name })}
      />
      <DeleteCircleDialog circle={circle} controller={remove} />
    </>
  );
};
