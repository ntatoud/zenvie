import { RiDownloadLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  useResponsiveDialogController,
} from "@zenvie/ui/responsive-dialog";

import { installApp, useInstallMethod } from "#/modules/pwa/install-prompt.ts";
import type { Browser } from "#/modules/pwa/install-prompt.ts";

const installSteps = {
  chrome: m.pwa_install_steps_chrome,
  edge: m.pwa_install_steps_edge,
  ios: m.pwa_install_steps_ios,
  manual: m.pwa_install_steps_manual,
  prompt: m.pwa_install_steps_manual,
  safari: m.pwa_install_steps_safari,
} as const;

/**
 * Installs the app for a User who can't find how in their browser: the
 * browser's own dialog where it has one, otherwise the steps to follow. Hidden
 * in the installed app.
 */
export const InstallAppButton = ({
  browser,
}: {
  /** The browser to install in; a test names one the test browser is not. */
  readonly browser?: () => Browser;
}) => {
  const method = useInstallMethod(browser);
  const steps = useResponsiveDialogController();

  if (method === "installed" || method === "unknown") {
    return null;
  }

  const stepsDescription = installSteps[method]();

  return (
    <>
      <Button
        onClick={async () => {
          await (method === "prompt" ? installApp() : steps.open());
        }}
        variant="outline"
      >
        <RiDownloadLine aria-hidden data-icon="inline-start" />
        {m.pwa_install()}
      </Button>
      <ResponsiveDialog controller={steps}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>{m.pwa_install()}</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              {stepsDescription}
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
};
