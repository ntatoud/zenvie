import type { ComponentProps } from "react";

import { profilePicturePath } from "@zenvie/contracts/profile-pictures/profile-picture";
import { Avatar, AvatarFallback, AvatarImage } from "@zenvie/ui/avatar";

import type { Mark } from "#/modules/app/sprout-picture.ts";
import { sproutPicture } from "#/modules/app/sprout-picture.ts";

const MARK_BACKGROUNDS: Record<Mark, string> = {
  "mark-1": "bg-(--mark-1)",
  "mark-2": "bg-(--mark-2)",
  "mark-3": "bg-(--mark-3)",
  "mark-4": "bg-(--mark-4)",
};

/**
 * A User's mark: their Profile picture, or their generated Sprouts picture,
 * seeded by their id so a rename keeps it, when they have none, while it
 * loads, and if it fails. Decorative: the display name beside it names the
 * User.
 */
export const UserMark = ({
  pictureHash,
  userId,
  ...props
}: Omit<ComponentProps<typeof Avatar>, "children"> & {
  readonly pictureHash: string | null;
  readonly userId: string;
}) => {
  const { mark, src } = sproutPicture(userId);

  return (
    <Avatar {...props}>
      {pictureHash === null ? null : (
        <AvatarImage alt="" src={profilePicturePath(userId, pictureHash)} />
      )}
      <AvatarFallback>
        <img
          alt=""
          className={`size-full rounded-full ${MARK_BACKGROUNDS[mark]}`}
          src={src}
        />
      </AvatarFallback>
    </Avatar>
  );
};
