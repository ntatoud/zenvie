import { useNavigate } from "@tanstack/react-router";
import { Effect, Schema } from "effect";
import { useRef, useState } from "react";

import { DisplayName, Email, Password } from "@zenvie/contracts/auth/sign-up";
import { Handle } from "@zenvie/contracts/users/handle";
import {
  FieldRefusedError,
  schemaFormOptions,
  showFieldRefused,
  useAppForm,
} from "@zenvie/form";
import type { SubmitFailedError } from "@zenvie/form";

import { useSwitchUser } from "#/modules/auth/current-user.ts";
import { withStep } from "#/modules/auth/sign-up-search.ts";
import { suggestHandle } from "#/modules/auth/suggest-handle.ts";
import { useSignUpRequest } from "#/modules/auth/use-sign-up-request.ts";

const Credentials = Schema.Struct({ email: Email, password: Password });

type CredentialsValues = typeof Credentials.Encoded;

const Profile = Schema.Struct({ displayName: DisplayName, handle: Handle });

const emptyCredentials: CredentialsValues = { email: "", password: "" };

const emptyProfile: typeof Profile.Encoded = { displayName: "", handle: "" };

const isEmailRefusal = (
  error: FieldRefusedError | SubmitFailedError
): error is FieldRefusedError =>
  error instanceof FieldRefusedError && error.field === "email";

/**
 * Two steps of one page, each its own form. `credentials` holds what step 1
 * last sent; without it (a refresh, a pasted URL, an edit), step 2 shows step 1.
 */
export const useSignUp = ({
  landing,
  step,
}: {
  readonly landing: string;
  readonly step: 2 | undefined;
}) => {
  const navigate = useNavigate({ from: "/sign-up" });
  const switchUser = useSwitchUser();
  const requestSignUp = useSignUpRequest();
  const stepOneRef = useRef<HTMLDivElement>(null);
  const [credentials, setCredentials] = useState<CredentialsValues>();
  // The Handle follows the display name until the User edits it themselves.
  const handleEditedRef = useRef(false);

  const toStep = async (to: 2 | undefined) => {
    await navigate({
      search: withStep(to),
      to: ".",
    });
  };

  const credentialsForm = useAppForm({
    ...schemaFormOptions(Credentials, emptyCredentials),
    listeners: {
      onChange: () => {
        setCredentials(undefined);
      },
    },
    onSubmit: async ({ value }) => {
      setCredentials(value);
      await toStep(2);
    },
  });

  const backToRefusedEmail = async (refusal: FieldRefusedError) => {
    showFieldRefused(credentialsForm, refusal);
    setCredentials(undefined);
    await toStep(undefined);
    // A frame later, once step 1 shows its error.
    requestAnimationFrame(() => {
      stepOneRef.current?.querySelector<HTMLElement>('[name="email"]')?.focus();
    });
  };

  const profileForm = useAppForm({
    ...schemaFormOptions(Profile, emptyProfile),
    listeners: {
      onChange: ({ fieldApi, formApi }) => {
        if (fieldApi.name === "handle") {
          handleEditedRef.current = true;
        } else if (!handleEditedRef.current) {
          // Untouched and without listeners: not an edit, and no error before the User reaches the Handle.
          formApi.setFieldValue(
            "handle",
            suggestHandle(formApi.getFieldValue("displayName")),
            { dontRunListeners: true, dontUpdateMeta: true }
          );
        }
      },
    },
    onSubmit: async ({ value }) => {
      await Effect.runPromise(
        requestSignUp({ ...emptyCredentials, ...credentials, ...value }).pipe(
          Effect.andThen(
            Effect.promise(async () => {
              await switchUser(landing);
            })
          ),
          Effect.catchIf(isEmailRefusal, (refusal) =>
            Effect.promise(async () => {
              await backToRefusedEmail(refusal);
            })
          )
        )
      );
    },
  });

  const shownStep = step === 2 && credentials !== undefined ? 2 : 1;

  return {
    credentialsForm,
    profileForm,
    shownStep,
    showsStepOneInstead: step === 2 && shownStep === 1,
    stepOneRef,
  } as const;
};

export type SignUpForms = ReturnType<typeof useSignUp>;
