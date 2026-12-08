import { RiArrowRightLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";

import type { User } from "@zenvie/contracts/auth/current-user";
import { m } from "@zenvie/i18n/messages";

import { AccountSection } from "#/modules/account/account-section.tsx";
import { AccountSetting } from "#/modules/account/account-setting.tsx";
import { DataExportSetting } from "#/modules/account/data-export-setting.tsx";
import { DeleteMeSetting } from "#/modules/account/delete-me-setting.tsx";
import { DisplayNameSetting } from "#/modules/account/display-name-setting.tsx";
import { FindableByNameSetting } from "#/modules/account/findable-by-name-setting.tsx";
import { HandleSetting } from "#/modules/account/handle-setting.tsx";
import { InstallAppSetting } from "#/modules/account/install-app-setting.tsx";
import { ProfilePictureSetting } from "#/modules/account/profile-picture-setting.tsx";
import { SendFeedbackSetting } from "#/modules/account/send-feedback-setting.tsx";
import { PageHeader } from "#/modules/app/page-header.tsx";
import { SignOutButton } from "#/modules/auth/sign-out-button.tsx";
import { WithRole } from "#/modules/auth/with-role.tsx";
import { LegalLinks } from "#/modules/legal/legal-links.tsx";
import { ColorSchemeSwitcher } from "#/modules/preferences/color-scheme-switcher.tsx";
import { LanguageSwitcher } from "#/modules/preferences/language-switcher.tsx";
import { AppVersion } from "#/modules/version/app-version.tsx";

const valueClassName = "text-muted-foreground text-sm break-all";

export const AccountPage = ({ user }: { readonly user: typeof User.Type }) => (
  <div className="flex flex-col gap-6">
    <PageHeader title={m.account_title()} />
    <div className="flex flex-col gap-8">
      <AccountSection title={m.account_profile_title()}>
        <ProfilePictureSetting user={user} />
        <DisplayNameSetting user={user} valueClassName={valueClassName} />
        <HandleSetting user={user} valueClassName={valueClassName} />
        <AccountSetting label={m.auth_email_label()}>
          <span className={valueClassName}>{user.email}</span>
        </AccountSetting>
      </AccountSection>
      <AccountSection title={m.account_preferences_title()}>
        <AccountSetting label={m.language_label()}>
          <LanguageSwitcher />
        </AccountSetting>
        <AccountSetting label={m.color_scheme_label()}>
          <ColorSchemeSwitcher />
        </AccountSetting>
      </AccountSection>
      <AccountSection title={m.account_app_title()}>
        <InstallAppSetting />
        <SendFeedbackSetting />
        <WithRole role="admin" user={user}>
          <AccountSetting label={m.app_admin()}>
            <Link
              aria-label={m.app_admin()}
              className="inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
              to="/admin"
            >
              {m.account_admin_open()}
              <RiArrowRightLine aria-hidden className="size-4" />
            </Link>
          </AccountSetting>
        </WithRole>
      </AccountSection>
      <AccountSection title={m.account_privacy_title()}>
        <FindableByNameSetting user={user} />
        <DataExportSetting />
      </AccountSection>
      <AccountSection danger title={m.account_danger_title()}>
        <AccountSetting label={m.auth_sign_out()}>
          <SignOutButton />
        </AccountSetting>
        <DeleteMeSetting handle={user.handle} />
      </AccountSection>
    </div>
    <footer className="flex flex-col items-center gap-1">
      <LegalLinks />
      <AppVersion />
    </footer>
  </div>
);
