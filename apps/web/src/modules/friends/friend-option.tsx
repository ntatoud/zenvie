import type { Friend } from "@zenvie/contracts/friends/friend";
import { m } from "@zenvie/i18n/messages";

import { UserMark } from "#/modules/app/user-mark.tsx";

export const friendOption = (
  { displayName, handle, id, pictureHash }: Friend,
  value: string
) => ({
  description: m.common_handle({ handle }),
  label: displayName,
  media: <UserMark aria-hidden pictureHash={pictureHash} userId={id} />,
  value,
});
