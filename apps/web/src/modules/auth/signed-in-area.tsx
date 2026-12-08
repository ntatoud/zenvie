import { useQueryClient } from "@tanstack/react-query";
import type {
  MutationCacheNotifyEvent,
  QueryCacheNotifyEvent,
} from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { Schema } from "effect";
import { useEffect, useEffectEvent } from "react";

import { SignedOut } from "@zenvie/contracts/auth/authenticated";

import { onLocalCopyErasedElsewhere } from "#/lib/local-database.ts";
import { useSwitchUser } from "#/modules/auth/current-user.ts";

const isSignedOut = Schema.is(SignedOut);

const endsSession = (event: MutationCacheNotifyEvent | QueryCacheNotifyEvent) =>
  event.type === "updated" &&
  (event.action.type === "failed" || event.action.type === "error") &&
  isSignedOut(event.action.error);

/**
 * Sends the User to Sign-in, erasing the device's copy, on the first 401 the
 * API answers and when another tab erased the copy (ADR 0019).
 */
export const useLeaveEndedSession = () => {
  const queryClient = useQueryClient();
  const switchUser = useSwitchUser();

  const leave = useEffectEvent(() => {
    switchUser("/sign-in").catch(reportError);
  });

  useEffect(() => {
    let left = false;

    const leaveOnce = () => {
      if (!left) {
        left = true;
        leave();
      }
    };

    const stopTabs = onLocalCopyErasedElsewhere(queryClient, leaveOnce);

    const onEvent = (
      event: MutationCacheNotifyEvent | QueryCacheNotifyEvent
    ) => {
      if (endsSession(event)) {
        leaveOnce();
      }
    };

    const stopQueries = queryClient.getQueryCache().subscribe(onEvent);
    const stopMutations = queryClient.getMutationCache().subscribe(onEvent);

    return () => {
      stopTabs();
      stopQueries();
      stopMutations();
    };
  }, [queryClient]);
};

/** The pages only a signed-in User reaches, which leave once the Session ended. */
export const SignedInArea = () => {
  useLeaveEndedSession();

  return <Outlet />;
};
