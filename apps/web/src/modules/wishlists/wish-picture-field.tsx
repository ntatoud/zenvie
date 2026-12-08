import { RiCameraLine, RiImageAddLine } from "@remixicon/react";
import { useState } from "react";

import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import { FieldLegend, FieldSet } from "@zenvie/ui/field";
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadTrigger,
} from "@zenvie/ui/file-upload";
import type { FileInputValueChangeDetails } from "@zenvie/ui/file-upload";

import {
  ACCEPTED_IMAGE_TYPES,
  pickedImageRefusal,
} from "#/modules/account/picked-image.ts";
import {
  KEEP_PICTURE,
  REMOVE_PICTURE,
  shownPicture,
} from "#/modules/wishlists/wish-picture-draft.ts";
import type { WishPictureDraft } from "#/modules/wishlists/wish-picture-draft.ts";

const MAX_PICKED_BYTES = 20_971_520;

const NO_FILES: File[] = [];

const refusalOf = (file: File) =>
  pickedImageRefusal(file, {
    maxBytes: MAX_PICKED_BYTES,
    tooLarge: m.wishes_picture_too_large,
    unsupported: m.wishes_picture_unsupported,
  });

/**
 * The Wish picture in the Wish form: a drop zone that shows the picture,
 * framed whole, with buttons to pick, change or remove it, and to take a photo
 * on a phone. Nothing reaches the server until the form is submitted.
 */
export const WishPictureField = ({
  draft,
  onChange,
  pictureUrl,
}: {
  readonly draft: WishPictureDraft;
  readonly onChange: (draft: WishPictureDraft) => void;
  readonly pictureUrl: string | null;
}) => {
  const [refusal, setRefusal] = useState<string | null>(null);
  const shown = shownPicture(draft, pictureUrl);

  const picking = {
    accept: ACCEPTED_IMAGE_TYPES,
    onReject: () => {
      setRefusal(m.wishes_picture_unsupported());
    },
    onValueChange: ([file]: File[], details: FileInputValueChangeDetails) => {
      details.cancel();

      if (file === undefined) {
        return;
      }

      const refused = refusalOf(file);
      setRefusal(refused);

      if (refused === null) {
        onChange({ kind: "set", src: URL.createObjectURL(file) });
      }
    },
    value: NO_FILES,
  };

  return (
    <FieldSet className="gap-3">
      <FieldLegend className="mb-2" variant="label">
        {m.wishes_picture_label()}
      </FieldLegend>
      <FileUpload {...picking}>
        <FileUploadDropzone>
          <div className="bg-background text-muted-foreground flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl">
            {shown === null ? (
              <RiImageAddLine aria-hidden className="size-6" />
            ) : (
              <img
                alt={m.wishes_picture_preview()}
                className="size-full object-contain"
                src={shown}
              />
            )}
          </div>
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <FileUploadTrigger>
                {shown === null
                  ? m.wishes_picture_add()
                  : m.wishes_picture_change()}
              </FileUploadTrigger>
              <FileUpload
                capture="environment"
                className="hidden pointer-coarse:flex"
                {...picking}
              >
                <FileUploadTrigger>
                  <RiCameraLine aria-hidden data-icon="inline-start" />
                  {m.wishes_picture_take()}
                </FileUploadTrigger>
              </FileUpload>
              {shown !== null && (
                <Button
                  onClick={() => {
                    onChange(
                      pictureUrl === null ? KEEP_PICTURE : REMOVE_PICTURE
                    );
                  }}
                  size="sm"
                  variant="ghost"
                >
                  {m.wishes_picture_remove()}
                </Button>
              )}
            </div>
            <p className="text-muted-foreground hidden px-1 text-xs pointer-fine:block">
              {m.wishes_picture_drop()}
            </p>
          </div>
        </FileUploadDropzone>
      </FileUpload>
      {refusal !== null && (
        <p className="text-destructive text-sm" role="alert">
          {refusal}
        </p>
      )}
    </FieldSet>
  );
};
