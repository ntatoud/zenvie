import { RiDeleteBinLine, RiDownloadLine } from "@remixicon/react";
import { Schema } from "effect";
import { useRef } from "react";

import { DeleteMeInput } from "@zenvie/contracts/auth/delete-me";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import {
  FieldRefusedError,
  schemaFormOptions,
  showFieldRefused,
  SubmitFailedError,
  useAppForm,
} from "@zenvie/form";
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
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { AccountSetting } from "#/modules/account/account-setting.tsx";
import { useDownloadDataExport } from "#/modules/account/data-export-download.ts";
import {
  confirmedByPassword,
  PasswordConfirmationField,
} from "#/modules/account/password-confirmation.tsx";
import { useSwitchUser } from "#/modules/auth/current-user.ts";

const decodeDeleteMe = Schema.decodeSync(DeleteMeInput);

const emptyDeleteMe: typeof DeleteMeInput.Encoded = { password: "" };

type Refuse = (error: FieldRefusedError) => void;

const settleDownload = async (
  downloading: Promise<void>,
  stillShown: () => boolean,
  refuse: Refuse
): Promise<void> => {
  try {
    await downloading;
  } catch (error) {
    if (!stillShown()) {
      return;
    }

    if (error instanceof FieldRefusedError) {
      refuse(error);
    } else if (error instanceof SubmitFailedError) {
      toast.error(error.message);
    } else {
      throw error;
    }
  }
};

const useDownloadBeforeDeleting = () => {
  const { download, isPending } = useDownloadDataExport();
  const underWay = useRef<Promise<void>>(null);
  const opening = useRef(0);

  return {
    /** Drops what the download under way would show: its dialog is gone. */
    forget: () => {
      opening.current += 1;
    },
    isPending,
    /** Settles once the download under way, if any, has, whatever its end. */
    settled: async () => {
      await Promise.allSettled([underWay.current]);
    },
    start: async (password: string, refuse: Refuse) => {
      const opened = opening.current;

      underWay.current = settleDownload(
        download({ password }),
        () => opened === opening.current,
        refuse
      );
      await underWay.current;
    },
  };
};

type DownloadBeforeDeleting = ReturnType<typeof useDownloadBeforeDeleting>;

// Once deleted, every Session is gone: the User leaves as after a Sign-out.
const useDeleteMeForm = (downloads: DownloadBeforeDeleting) => {
  const switchUser = useSwitchUser();
  const deleteMe = useMutation(api.me.delete.mutationOptions());

  return useAppForm({
    ...schemaFormOptions(DeleteMeInput, emptyDeleteMe),
    onSubmit: async ({ value }) => {
      await downloads.settled();
      await confirmedByPassword(
        deleteMe.mutate({ payload: decodeDeleteMe(value) }),
        m.account_delete_failed()
      );
      toast.success(m.account_deleted());
      await switchUser("/sign-in");
    },
  });
};

const DownloadMyDataButton = ({
  downloads,
  form,
}: {
  readonly downloads: DownloadBeforeDeleting;
  readonly form: ReturnType<typeof useDeleteMeForm>;
}) => (
  <form.Subscribe
    selector={(state) => [state.values.password, state.isSubmitting] as const}
  >
    {([password, isSubmitting]) => (
      <Button
        disabled={password === "" || isSubmitting || downloads.isPending}
        onClick={async () => {
          await downloads.start(password, (error) => {
            showFieldRefused(form, error);
          });
        }}
        type="button"
        variant="outline"
      >
        <RiDownloadLine aria-hidden data-icon="inline-start" />
        {m.account_delete_download()}
      </Button>
    )}
  </form.Subscribe>
);

const LostList = ({ handle }: { readonly handle: string }) => (
  <ul className="bg-muted/60 text-muted-foreground flex list-disc flex-col gap-2 rounded-2xl py-3 pr-3 pl-8 text-sm">
    <li>{m.account_delete_lost_wishlists()}</li>
    <li>{m.account_delete_lost_friends()}</li>
    <li>
      {m.account_delete_lost_handle({
        handle: m.common_handle({ handle }),
      })}
    </li>
  </ul>
);

// Neon keeps the production database's history this long (its history
// window): a deleted User's rows leave backups once it has passed.
const BACKUPS_URL =
  "https://neon.com/docs/postgres/backup-restore/history-window";

const BackupsNotice = () => (
  <p className="text-muted-foreground text-sm">
    {m.account_delete_backups()}{" "}
    <a
      className="text-foreground font-medium underline underline-offset-4"
      href={BACKUPS_URL}
      rel="noopener noreferrer"
      target="_blank"
    >
      {m.account_delete_backups_link()}
    </a>
  </p>
);

export const DeleteMeSetting = ({ handle }: { readonly handle: string }) => {
  const controller = useResponsiveDialogController();
  const downloads = useDownloadBeforeDeleting();
  const form = useDeleteMeForm(downloads);

  return (
    <AccountSetting
      description={m.account_delete_description()}
      label={m.account_delete_label()}
    >
      <Button
        onClick={async () => {
          await controller.open();
        }}
        variant="destructive"
      >
        <RiDeleteBinLine aria-hidden data-icon="inline-start" />
        {m.account_delete_open()}
      </Button>
      <ResponsiveDialog
        controller={controller}
        // Mounted while closed: each open starts with no password typed.
        onOpenChange={(open) => {
          downloads.forget();

          if (open) {
            form.reset(emptyDeleteMe);
          }
        }}
      >
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>
              {m.account_delete_title()}
            </ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              {m.account_delete_warning()}
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <form.AppForm>
            <form.Root className="flex flex-col gap-6">
              <LostList handle={handle} />
              <PasswordConfirmationField
                fields={{ password: "password" }}
                form={form}
              />
              {/* After the password: its link would take the dialog's first focus. */}
              <BackupsNotice />
              {/* Stacked at every width: side by side, the French labels overflow the dialog. */}
              <form.DialogFooter className="sm:flex-col-reverse">
                <DownloadMyDataButton downloads={downloads} form={form} />
                <form.SubmitButton variant="destructive">
                  {m.account_delete_confirm()}
                </form.SubmitButton>
              </form.DialogFooter>
            </form.Root>
          </form.AppForm>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </AccountSetting>
  );
};
