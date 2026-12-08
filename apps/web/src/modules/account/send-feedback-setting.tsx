import { RiMessage2Line } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { AccountSetting } from "#/modules/account/account-setting.tsx";
import { FeedbackDialog } from "#/modules/feedback/feedback-dialog.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";

export const SendFeedbackSetting = () => {
  const send = useResponsiveDialogController();

  return (
    <AccountSetting
      description={m.feedback_setting_description()}
      label={m.feedback_title()}
    >
      <WriteButton onClick={async () => await send.open()} variant="outline">
        <RiMessage2Line aria-hidden />
        {m.feedback_open()}
      </WriteButton>
      <FeedbackDialog controller={send} />
    </AccountSetting>
  );
};
