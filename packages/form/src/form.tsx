import { useSelector } from "@tanstack/react-form";
import type { AnyFormApi, ValidationError } from "@tanstack/react-form";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { Effect } from "effect";
import { constVoid } from "effect/Function";
import { createContext, use, useLayoutEffect, useRef, useState } from "react";
import type { ComponentProps, SubmitEvent } from "react";

import { ResponsiveDialogFooter } from "@zenvie/ui/responsive-dialog";

import { useFormContext } from "#/context.ts";
import { ErrorMessages, ErrorText } from "#/field-control-error.tsx";
import { FieldRefusedError } from "#/field-refused.ts";
import { isIssuesByPath, textsOf, toMessage } from "#/messages.ts";
import type { Message } from "#/messages.ts";
import { SubmitBlocked } from "#/submit-blocked.ts";
import { SubmitFailedError } from "#/submit-failed.ts";

function toFormMessages(error: ValidationError) {
  if (isIssuesByPath(error)) {
    return [...(error[""] ?? [])];
  }

  return [toMessage(error)];
}

type FormApi = ReturnType<typeof useFormContext>;

const errorsOf = (state: { readonly errors: ValidationError[] }) =>
  state.errors;

function FormMessages() {
  const form = useFormContext();

  const errors = useSelector(form.store, errorsOf);

  const messages = errors.flatMap((issue) => toFormMessages(issue));

  return messages.length > 0 ? (
    <ErrorText>
      <ErrorMessages errors={messages} />
    </ErrorText>
  ) : null;
}

const ErrorsPlacedContext = createContext<(placed: boolean) => void>(constVoid);

function FormErrors() {
  const reportErrorsPlaced = use(ErrorsPlacedContext);

  useLayoutEffect(() => {
    reportErrorsPlaced(true);

    return () => {
      reportErrorsPlaced(false);
    };
  }, [reportErrorsPlaced]);

  return <FormMessages />;
}

/**
 * A dialog's footer, with why the submit failed just above it: at `form.Root`'s end, the message
 * would sit under the button.
 */
export function FormDialogFooter(
  props: ComponentProps<typeof ResponsiveDialogFooter>
) {
  return (
    <>
      <FormErrors />
      <ResponsiveDialogFooter {...props} />
    </>
  );
}

function useAnnouncer(form: FormApi) {
  const values = useSelector(form.store, (state) => state.values);
  const [announcement, setAnnouncement] = useState({ text: "", values });

  if (announcement.text !== "" && announcement.values !== values) {
    setAnnouncement({ text: "", values });
  }

  function announce(messages: readonly (Message | undefined)[]) {
    const text = textsOf(messages).join(". ");
    requestAnimationFrame(() => {
      setAnnouncement({ text, values: form.state.values });
    });
  }

  function clear() {
    setAnnouncement({ text: "", values });
  }

  return { announce, clear, text: announcement.text };
}

type Announce = ReturnType<typeof useAnnouncer>["announce"];

/**
 * Shows `error` on its field, as a refused submit does, for a request the form sends outside `onSubmit`.
 * It is a server error set on the field itself, which an edit of that field clears (`useFieldControl`).
 * Not through the form's `setErrorMap`: the form clears its own server errors when any field blurs,
 * as the field the submit came from does when the focus moves to the refused one.
 */
export function showFieldRefused(form: AnyFormApi, error: FieldRefusedError) {
  form.setFieldMeta(error.field, (meta) => ({
    ...meta,
    errorMap: { ...meta.errorMap, onServer: error.message },
  }));
}

function refuseField(
  form: FormApi,
  announce: Announce,
  element: HTMLFormElement,
  error: FieldRefusedError
) {
  showFieldRefused(form, error);
  requestAnimationFrame(() => {
    const control = element.querySelector<HTMLElement>(
      `[name="${CSS.escape(error.field)}"]`
    );

    if (control === null || control === document.activeElement) {
      announce([error]);
    } else {
      control.focus();
    }
  });
}

function announceInvalid(
  form: FormApi,
  announce: Announce,
  element: HTMLFormElement
) {
  const invalid = element.querySelector<HTMLElement>('[aria-invalid="true"]');

  if (invalid === null) {
    announce(form.state.errors.flatMap((issue) => toFormMessages(issue)));
  } else if (invalid === document.activeElement) {
    const fieldMeta: Record<string, { errors: unknown[] } | undefined> =
      form.state.fieldMeta;

    announce(
      (fieldMeta[invalid.getAttribute("name") ?? ""]?.errors ?? []).map(
        (issue) => toMessage(issue)
      )
    );
  } else {
    invalid.focus();
  }
}

async function settle(
  form: FormApi,
  announce: Announce,
  element: HTMLFormElement
) {
  try {
    await form.handleSubmit();
  } catch (error) {
    if (error instanceof FieldRefusedError) {
      refuseField(form, announce, element, error);
    } else if (error instanceof SubmitFailedError) {
      form.setErrorMap({ onServer: error.message });
      announce([error]);
    } else {
      reportError(error);
    }

    return;
  }

  if (!form.state.isSubmitSuccessful) {
    announceInvalid(form, announce, element);
  }
}

export function Form({
  children,
  className,
  id,
}: Pick<ComponentProps<"form">, "children" | "className" | "id">) {
  const form = useFormContext();
  const ref = useRef<HTMLFormElement>(null);
  const announcer = useAnnouncer(form);
  const blocked = use(SubmitBlocked);

  function requestSubmit() {
    ref.current?.requestSubmit();
  }

  useHotkeys(
    [
      { callback: requestSubmit, hotkey: "Meta+Enter" },
      { callback: requestSubmit, hotkey: "Control+Enter" },
    ],
    { target: ref }
  );

  const [errorsPlaced, setErrorsPlaced] = useState(false);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (form.state.isSubmitting || blocked !== null) {
      return;
    }

    const element = event.currentTarget;

    announcer.clear();
    Effect.runFork(
      Effect.promise(async () => {
        await settle(form, announcer.announce, element);
      })
    );
  }

  return (
    <form ref={ref} id={id} className={className} noValidate onSubmit={submit}>
      <ErrorsPlacedContext value={setErrorsPlaced}>
        {children}
      </ErrorsPlacedContext>
      {errorsPlaced ? null : <FormMessages />}
      <output className="sr-only">{announcer.text}</output>
    </form>
  );
}
