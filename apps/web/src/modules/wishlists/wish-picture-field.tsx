import { useRef, useState } from "react";

import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import { FieldDescription, FieldLegend, FieldSet } from "@zenvie/ui/field";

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

const refusalOf = (file: File) => {
  const refusal = pickedImageRefusal(file, MAX_PICKED_BYTES);

  if (refusal === null) {
    return null;
  }

  return refusal === "unsupported"
    ? m.wishes_picture_unsupported()
    : m.wishes_picture_too_large();
};

/**
 * The Wish picture in the Wish form: its preview, framed whole, and buttons
 * to pick, change or remove it. Nothing reaches the server until the form is
 * submitted.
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
  const input = useRef<HTMLInputElement>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const shown = shownPicture(draft, pictureUrl);

  const pick = (file: File) => {
    const refused = refusalOf(file);
    setRefusal(refused);

    if (refused === null) {
      onChange({ kind: "set", src: URL.createObjectURL(file) });
    }
  };

  return (
    <FieldSet className="gap-3">
      <FieldLegend className="mb-0" variant="label">
        {m.wishes_picture_label()}
      </FieldLegend>
      <div className="flex items-center gap-3">
        {shown !== null && (
          <img
            alt={m.wishes_picture_preview()}
            className="bg-foreground/5 size-24 shrink-0 rounded-xl object-contain"
            src={shown}
          />
        )}
        <Button
          onClick={() => input.current?.click()}
          size="sm"
          variant="outline"
        >
          {shown === null ? m.wishes_picture_add() : m.wishes_picture_change()}
        </Button>
        {shown !== null && (
          <Button
            onClick={() => {
              onChange(pictureUrl === null ? KEEP_PICTURE : REMOVE_PICTURE);
            }}
            size="sm"
            variant="ghost"
          >
            {m.wishes_picture_remove()}
          </Button>
        )}
      </div>
      <FieldDescription>{m.wishes_picture_description()}</FieldDescription>
      <input
        accept={ACCEPTED_IMAGE_TYPES.join(",")}
        aria-label={m.wishes_picture_file_label()}
        hidden
        onChange={(event) => {
          const [file] = event.currentTarget.files ?? [];
          event.currentTarget.value = "";

          if (file !== undefined) {
            pick(file);
          }
        }}
        ref={input}
        type="file"
      />
      {refusal !== null && (
        <p className="text-destructive text-sm" role="alert">
          {refusal}
        </p>
      )}
    </FieldSet>
  );
};
