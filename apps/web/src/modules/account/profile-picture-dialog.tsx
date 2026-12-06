import { Effect } from "effect";
import { useState } from "react";

import type { User } from "@zenvie/contracts/auth/current-user";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit, useAppForm } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import { ImageCropper } from "@zenvie/ui/image-cropper";
import type { ImageCropArea } from "@zenvie/ui/image-cropper";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { cropToWebp } from "#/modules/account/crop-to-webp.ts";
import { useUpdateCurrentUser } from "#/modules/auth/current-user.ts";

const usePictureForm = (
  user: typeof User.Type,
  src: string | null,
  area: ImageCropArea | null,
  controller: ResponsiveDialogController
) => {
  const updateCurrentUser = useUpdateCurrentUser();
  const upload = useMutation(api.me.setPicture.mutationOptions());

  return useAppForm({
    defaultValues: {},
    onSubmit: async () => {
      const { pictureHash } = await Effect.runPromise(
        Effect.tryPromise(async () => {
          if (src === null || area === null) {
            throw new Error("No crop yet.");
          }

          return await cropToWebp(src, area);
        }).pipe(
          Effect.flatMap((payload) => upload.mutate({ payload })),
          Effect.catch(failSubmit(m.account_picture_failed()))
        )
      );

      await updateCurrentUser({ ...user, pictureHash });
      controller.close();
    },
  });
};

/**
 * The crop of a picked image into the User's Profile picture, in a dialog, or
 * a drawer on a phone. Save uploads it; Cancel, or closing, sends nothing.
 */
export const ProfilePictureDialog = ({
  user,
  src,
  controller,
  onClosed,
}: {
  readonly user: typeof User.Type;
  readonly src: string | null;
  readonly controller: ResponsiveDialogController;
  readonly onClosed: () => void;
}) => {
  const [area, setArea] = useState<ImageCropArea | null>(null);
  const form = usePictureForm(user, src, area, controller);

  return (
    <ResponsiveDialog
      controller={controller}
      // Each image starts with no crop and no failure of the one before.
      onOpenChange={(open) => {
        if (open) {
          setArea(null);
          form.reset();
        } else {
          onClosed();
        }
      }}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {m.account_picture_title()}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {m.account_picture_description()}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <form.AppForm>
          <form.Root className="flex flex-col gap-6">
            {src === null ? null : (
              <ImageCropper
                alt=""
                aria-label={m.account_picture_cropper()}
                className="mx-auto w-full max-w-sm"
                onAreaChange={setArea}
                src={src}
              />
            )}
            <form.DialogFooter>
              <Button onClick={() => controller.close()} variant="outline">
                {m.common_cancel()}
              </Button>
              <form.SubmitButton>{m.account_picture_save()}</form.SubmitButton>
            </form.DialogFooter>
          </form.Root>
        </form.AppForm>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
