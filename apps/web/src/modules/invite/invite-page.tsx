import { RiUserAddLine } from "@remixicon/react";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Schema } from "effect";

import { InviteNotFound } from "@zenvie/contracts/friends/friend";
import type { Inviter } from "@zenvie/contracts/friends/friend";
import { m } from "@zenvie/i18n/messages";
import { buttonVariants } from "@zenvie/ui/button";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { invalidate } from "#/lib/invalidate.ts";
import { UserMark } from "#/modules/app/user-mark.tsx";
import { PublicLayout } from "#/modules/auth/public-layout.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";

const isInviteNotFound = Schema.is(InviteNotFound);

const AcceptButton = ({ token }: { readonly token: string }) => {
  const navigate = useNavigate();
  const router = useRouter();

  const accept = useMutation(
    api.friends.accept.mutationOptions({
      onError: async (error) => {
        if (isInviteNotFound(error)) {
          await router.invalidate();

          return;
        }

        toast.error(m.invite_accept_failed());
      },
      onSuccess: async (
        { inviterHandle },
        _variables,
        _onMutateResult,
        context
      ) => {
        await invalidate(context, api.friends.list.key());
        await navigate({
          params: { handle: inviterHandle },
          replace: true,
          to: "/friends/$handle",
        });
      },
    })
  );

  return (
    <WriteButton
      className="w-full"
      wrapperClassName="grid w-full"
      disabled={accept.isPending}
      onClick={() => {
        accept.mutate({ params: { token } });
      }}
      size="lg"
    >
      <RiUserAddLine aria-hidden />
      {m.invite_accept()}
    </WriteButton>
  );
};

const SignInOrUp = ({ token }: { readonly token: string }) => {
  const search = { redirect: `/invite/${token}` };

  return (
    <div className="flex w-full flex-col gap-2">
      <Link
        className={buttonVariants({ className: "w-full", size: "lg" })}
        replace
        search={search}
        to="/sign-in"
      >
        {m.auth_sign_in_link()}
      </Link>
      <Link
        className={buttonVariants({
          className: "w-full",
          size: "lg",
          variant: "outline",
        })}
        replace
        search={search}
        to="/sign-up"
      >
        {m.auth_sign_up_link()}
      </Link>
    </div>
  );
};

export const InvitePage = ({
  inviter,
  signedIn,
  token,
}: {
  readonly inviter: typeof Inviter.Type;
  readonly signedIn: boolean;
  readonly token: string;
}) => (
  <PublicLayout>
    <div className="flex flex-col items-center gap-5 text-center">
      <UserMark pictureUrl={inviter.pictureUrl} size="lg" userId={inviter.id} />
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance">
          {m.invite_title({ name: inviter.displayName })}
        </h1>
        <p className="text-muted-foreground text-sm">
          {m.common_handle({ handle: inviter.handle })}
        </p>
        <p className="text-muted-foreground text-sm text-pretty">
          {m.invite_description()}
        </p>
      </div>
      {signedIn ? <AcceptButton token={token} /> : <SignInOrUp token={token} />}
    </div>
  </PublicLayout>
);
