import type { Option } from "effect";
import type { ReactNode } from "react";

import { PageHeader } from "#/modules/app/page-header.tsx";
import { RefreshFailedAlert } from "#/modules/app/refresh-failed-alert.tsx";

export const FriendPageFrame = ({
  action,
  back,
  children,
  description,
  mark,
  refreshError,
  refreshFailed,
  title,
}: {
  readonly action?: ReactNode;
  readonly back: ReactNode;
  readonly children: ReactNode;
  readonly description: string;
  readonly mark?: ReactNode;
  readonly refreshError: Option.Option<unknown>;
  readonly refreshFailed: string;
  readonly title: string;
}) => (
  <div className="flex flex-1 flex-col gap-6">
    <RefreshFailedAlert error={refreshError} message={refreshFailed} />
    <PageHeader
      action={action}
      back={back}
      description={description}
      mark={mark}
      title={title}
    />
    {children}
  </div>
);
