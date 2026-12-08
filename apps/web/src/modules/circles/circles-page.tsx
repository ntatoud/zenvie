import { m } from "@zenvie/i18n/messages";

import { BackButton } from "#/modules/app/back-button.tsx";
import { PageHeader } from "#/modules/app/page-header.tsx";
import { useMyCircles } from "#/modules/circles/circles-collection.ts";
import { CirclesList } from "#/modules/circles/circles-list.tsx";
import { NewCircleButton } from "#/modules/circles/new-circle-button.tsx";

export const CirclesPage = () => {
  const hasCircles = useMyCircles().read.data.length > 0;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader
        action={hasCircles ? <NewCircleButton /> : undefined}
        back={<BackButton label={m.friends_back()} to="/friends" />}
        description={m.circles_description()}
        title={m.circles_title()}
      />
      <CirclesList />
    </div>
  );
};
