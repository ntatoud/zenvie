import { RiCheckLine, RiCloseLine, RiUserAddLine } from "@remixicon/react";
import { useMutation } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { invalidateOnSettled, toastingFailure } from "#/lib/invalidate.ts";
import { WriteButton } from "#/modules/offline/write-button.tsx";

interface OtherUser {
  readonly displayName: string;
  readonly handle: string;
}

const friendsChange = () => invalidateOnSettled(api.friends.key());

const befriended = (user: OtherUser) => {
  toast.success(m.friends_request_befriended({ name: user.displayName }));
};

export const SendRequestButton = ({ user }: { readonly user: OtherUser }) => {
  const sending = useMutation(
    api.friends.sendRequest.mutationOptions({
      ...friendsChange(),
      ...toastingFailure(() =>
        m.friends_request_send_failed({ name: user.displayName })
      ),
      onSuccess: ({ status }) => {
        if (status === "friends") {
          befriended(user);
        }
      },
    })
  );

  return (
    <WriteButton
      aria-label={m.friends_request_send_label({ name: user.displayName })}
      disabled={sending.isPending}
      onClick={() => {
        sending.mutate({ params: { handle: user.handle } });
      }}
      size="sm"
    >
      <RiUserAddLine aria-hidden />
      {m.friends_request_send()}
    </WriteButton>
  );
};

export const useCancelRequest = (user: OtherUser) =>
  useMutation(
    api.friends.cancelRequest.mutationOptions({
      ...friendsChange(),
      ...toastingFailure(() =>
        m.friends_request_cancel_failed({ name: user.displayName })
      ),
    })
  );

export const CancelRequestButton = ({ user }: { readonly user: OtherUser }) => {
  const cancelling = useCancelRequest(user);

  return (
    <WriteButton
      aria-label={m.friends_request_cancel_label({ name: user.displayName })}
      disabled={cancelling.isPending}
      onClick={() => {
        cancelling.mutate({ params: { handle: user.handle } });
      }}
      size="sm"
      variant="outline"
    >
      {m.friends_request_cancel()}
    </WriteButton>
  );
};

export const AnswerRequestButtons = ({
  user,
}: {
  readonly user: OtherUser;
}) => {
  const accepting = useMutation(
    api.friends.acceptRequest.mutationOptions({
      ...friendsChange(),
      ...toastingFailure(() =>
        m.friends_request_accept_failed({ name: user.displayName })
      ),
      onSuccess: () => {
        befriended(user);
      },
    })
  );

  const declining = useMutation(
    api.friends.declineRequest.mutationOptions({
      ...friendsChange(),
      ...toastingFailure(() =>
        m.friends_request_decline_failed({ name: user.displayName })
      ),
    })
  );

  const answering = accepting.isPending || declining.isPending;
  const input = { params: { handle: user.handle } };

  return (
    <>
      <WriteButton
        aria-label={m.friends_request_decline_label({
          name: user.displayName,
        })}
        disabled={answering}
        onClick={() => {
          declining.mutate(input);
        }}
        size="sm"
        variant="outline"
      >
        <RiCloseLine aria-hidden />
        {m.friends_request_decline()}
      </WriteButton>
      <WriteButton
        aria-label={m.friends_request_accept_label({ name: user.displayName })}
        disabled={answering}
        onClick={() => {
          accepting.mutate(input);
        }}
        size="sm"
      >
        <RiCheckLine aria-hidden />
        {m.friends_request_accept()}
      </WriteButton>
    </>
  );
};
