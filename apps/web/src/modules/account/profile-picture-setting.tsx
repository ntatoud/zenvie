import { RiDeleteBinLine, RiImageLine } from "@remixicon/react";
import { useRef, useState } from "react";

import type { User } from "@zenvie/contracts/auth/current-user";
import { m } from "@zenvie/i18n/messages";
import { useAlertDialogController } from "@zenvie/ui/alert-dialog";
import { Button, buttonVariants } from "@zenvie/ui/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@zenvie/ui/menu";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { AccountSetting } from "#/modules/account/account-setting.tsx";
import { ProfilePictureDialog } from "#/modules/account/profile-picture-dialog.tsx";
import { RemovePictureDialog } from "#/modules/account/remove-picture-dialog.tsx";
import { UserMark } from "#/modules/app/user-mark.tsx";

// iOS hands over a HEIC photo as a JPEG, so these three cover every device.
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

// What a phone's photo weighs at most before its crop; the upload is ~15 KB.
const MAX_PICKED_BYTES = 5_242_880;

/** Why the picked file is refused, or `null` to crop it. */
const refusalOf = (file: File): string | null => {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return m.account_picture_unsupported();
  }

  return file.size > MAX_PICKED_BYTES ? m.account_picture_too_large() : null;
};

const dataUrlOf = async (file: File) => {
  let binary = "";

  for (const byte of new Uint8Array(await file.arrayBuffer())) {
    binary += String.fromCodePoint(byte);
  }

  return `data:${file.type};base64,${btoa(binary)}`;
};

export const ProfilePictureSetting = ({
  user,
}: {
  readonly user: typeof User.Type;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const crop = useResponsiveDialogController();
  const [src, setSrc] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const remove = useAlertDialogController();

  const pickFile = () => input.current?.click();

  const pick = async (file: File) => {
    const refused = refusalOf(file);
    setRefusal(refused);

    if (refused === null) {
      setSrc(await dataUrlOf(file));
      await crop.open();
    }
  };

  return (
    <AccountSetting label={m.account_picture_label()}>
      <div className="flex w-full items-center justify-between gap-3 @xl:justify-end">
        <UserMark
          data-testid="profile-picture"
          pictureHash={user.pictureHash}
          size="lg"
          userId={user.id}
        />
        {user.pictureHash === null ? (
          <Button
            aria-label={m.account_picture_change_label()}
            className="-mr-3"
            onClick={pickFile}
            size="sm"
            variant="ghost"
          >
            {m.account_picture_change()}
          </Button>
        ) : (
          <Menu>
            <MenuTrigger
              render={
                <button
                  aria-label={m.account_picture_edit_label()}
                  className={buttonVariants({
                    className: "-mr-3",
                    size: "sm",
                    variant: "ghost",
                  })}
                  type="button"
                />
              }
            >
              {m.account_picture_edit()}
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem onSelect={pickFile}>
                <RiImageLine aria-hidden />
                {m.account_picture_change()}
              </MenuItem>
              <MenuSeparator />
              <MenuItem destructive onSelect={async () => await remove.open()}>
                <RiDeleteBinLine aria-hidden />
                {m.account_picture_remove()}
              </MenuItem>
            </MenuContent>
          </Menu>
        )}
        <input
          accept={ACCEPTED_TYPES.join(",")}
          aria-label={m.account_picture_file_label()}
          // Change opens it: it is no control of its own.
          hidden
          onChange={(event) => {
            const [file] = event.currentTarget.files ?? [];
            // The same file, picked again, is a change too.
            event.currentTarget.value = "";

            if (file !== undefined) {
              void pick(file);
            }
          }}
          ref={input}
          type="file"
        />
      </div>
      {refusal === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {refusal}
        </p>
      )}
      <ProfilePictureDialog
        controller={crop}
        onClosed={() => {
          setSrc(null);
        }}
        src={src}
        user={user}
      />
      <RemovePictureDialog controller={remove} user={user} />
    </AccountSetting>
  );
};
