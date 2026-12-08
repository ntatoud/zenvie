import { Option } from "effect";

import { useOffline } from "#/modules/offline/connection.ts";

/**
 * Above data still on screen: reading it again failed, when `error` holds one.
 * Offline, it shows nothing: the offline banner already says so.
 */
export const RefreshFailedAlert = ({
  error,
  message,
}: {
  readonly error: Option.Option<unknown>;
  readonly message: string;
}) => {
  const offline = useOffline();

  return Option.isSome(error) && !offline ? (
    <p className="text-destructive text-sm" role="alert">
      {message}
    </p>
  ) : null;
};
