import type { ReactNode } from "react";

import { SettingsRowControl, SettingsRowText } from "@zenvie/ui/settings-card";

export const AccountSetting = ({
  children,
  description,
  label,
}: {
  readonly children: ReactNode;
  readonly description?: string;
  readonly label: string;
}) => (
  <div data-slot="field">
    <SettingsRowText>
      <p className="text-sm font-medium">{label}</p>
      {description === undefined ? null : (
        <p className="text-muted-foreground text-sm">{description}</p>
      )}
    </SettingsRowText>
    <SettingsRowControl className="items-start @xl:items-end">
      {children}
    </SettingsRowControl>
  </div>
);
