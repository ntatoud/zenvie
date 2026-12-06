import type { ValidationError } from "@tanstack/react-form";

import { resolveMessage } from "@zenvie/i18n/resolve-message";
import type { MessageParams } from "@zenvie/i18n/resolve-message";

function isText(error: ValidationError): error is string {
  return typeof error === "string";
}

function isMessage(error: ValidationError): error is Message {
  return (
    typeof error === "object" &&
    error !== null &&
    (!("message" in error) || isText(error.message))
  );
}

export interface Message {
  readonly message?: string;
  readonly params?: MessageParams;
}

type IssuesByPath = Readonly<Record<string, readonly Message[]>>;

/** Schema validators report their issues by path; a function validator reports a string, or nothing. */
export function isIssuesByPath(error: ValidationError): error is IssuesByPath {
  return typeof error === "object" && error !== null;
}

/** Schema validators report issues; function validators may return a plain string. */
export function toMessage(error: ValidationError): Message | undefined {
  if (isText(error)) {
    return { message: error };
  }

  if (isMessage(error)) {
    return error;
  }

  return undefined;
}

/** The text of each message, in the current Language; a message said twice is kept once. */
export function textsOf(messages: readonly (Message | undefined)[]): string[] {
  return [
    ...new Set(
      messages.flatMap((issue) =>
        issue?.message === undefined
          ? []
          : [resolveMessage(issue.message, issue.params)]
      )
    ),
  ];
}
