import { RiMessage2Line } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { AccountSetting } from "#/modules/account/account-setting.tsx";
import { FeedbackDialog } from "#/modules/feedback/feedback-dialog.tsx";

export const SendFeedbackSetting = () => {
  const send = useResponsiveDialogController();

  return (
    <AccountSetting
      description={m.feedback_setting_description()}
      label={m.feedback_title()}
    >
      <Button onClick={async () => await send.open()} variant="outline">
        <RiMessage2Line aria-hidden />
        {m.feedback_open()}
      </Button>
      <FeedbackDialog controller={send} />
    </AccountSetting>
  );
};
