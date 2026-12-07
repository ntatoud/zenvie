import { formOptions, revalidateLogic } from "@tanstack/react-form";
import type { StandardSchemaV1 } from "@tanstack/react-form";
import { Option, Schema } from "effect";
import type { SchemaIssue } from "effect";

import type { MessageParams } from "@zenvie/i18n/resolve-message";

interface SchemaFormOptions<Values, Decoded> {
  readonly defaultValues: Values;
  readonly validationLogic: ReturnType<typeof revalidateLogic>;
  readonly validators: {
    readonly onDynamic: StandardSchemaV1<Values, Decoded>;
  };
}

const MessageAnnotations = Schema.Struct({
  message: Schema.String,
  messageParams: Schema.optional(
    Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Number]))
  ),
});

const messageAnnotationsOf = Schema.decodeUnknownOption(MessageAnnotations);

/**
 * Validates with `schema`. A failed check reports its `message` annotation as it is, a key `resolveMessage` of
 * `@zenvie/i18n` words at render time, and its issue carries the `messageParams` annotation as `params`: the values that
 * message shows, such as a maximum length.
 */
export function schemaFormOptions<Values, Decoded>(
  schema: Schema.Codec<Decoded, Values>,
  defaultValues: Values
) {
  const paramsByMessage = new Map<string, MessageParams>();

  const checkHook = (issue: SchemaIssue.Filter) =>
    Option.getOrUndefined(
      Option.map(
        messageAnnotationsOf(issue.filter.annotations),
        ({ message, messageParams }) => {
          if (messageParams !== undefined) {
            paramsByMessage.set(message, messageParams);
          }

          return message;
        }
      )
    );

  const effectSchema = Schema.toStandardSchemaV1(schema, { checkHook });

  type Result = Awaited<
    ReturnType<StandardSchemaV1<Values, Decoded>["~standard"]["validate"]>
  >;

  const withParams = (result: Result) =>
    result.issues === undefined
      ? result
      : {
          issues: result.issues.map((issue) => {
            const params = paramsByMessage.get(issue.message);

            return params === undefined ? issue : { ...issue, params };
          }),
        };

  const validator: StandardSchemaV1<Values, Decoded> = {
    "~standard": {
      ...effectSchema["~standard"],
      // oxlint-disable-next-line typescript/promise-function-async -- a promise only for an async schema, as Effect's
      validate: (value) => {
        const result = effectSchema["~standard"].validate(value);

        return result instanceof Promise
          ? result.then(withParams)
          : withParams(result);
      },
    },
  };

  return formOptions({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: validator },
  });
}

export type { SchemaFormOptions };
