import type { ReactNode } from "react";

import { PageHeader } from "#/modules/app/page-header.tsx";

export const FriendPageFrame = ({
  action,
  back,
  children,
  description,
  mark,
  title,
}: {
  readonly action?: ReactNode;
  readonly back: ReactNode;
  readonly children: ReactNode;
  readonly description: string;
  readonly mark?: ReactNode;
  readonly title: string;
}) => (
  <div className="flex flex-1 flex-col gap-6">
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
