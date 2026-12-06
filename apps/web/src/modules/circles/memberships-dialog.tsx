import { Schema } from "effect";
import type { ReactNode } from "react";

import { schemaFormOptions, useAppForm } from "@zenvie/form";
import { UiState } from "@zenvie/ui-state";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";
import { Skeleton } from "@zenvie/ui/skeleton";

import { RetryAlert } from "#/modules/app/retry-alert.tsx";

const Ticked = Schema.Struct({ ticked: Schema.Array(Schema.String) });

interface Option {
  readonly description: string;
  readonly label: string;
  readonly media?: ReactNode;
  readonly value: string;
}

export interface MembershipsLoaded {
  readonly options: readonly Option[];
  readonly ticked: readonly string[];
}

interface Words {
  readonly empty: string;
  readonly label: string;
  readonly loadFailed: string;
  readonly loading: string;
  readonly submit: string;
}

type Save = (
  before: readonly string[],
  wanted: readonly string[]
) => Promise<void>;

const MembershipsForm = ({
  controller,
  loaded,
  save,
  words,
}: {
  readonly controller: ResponsiveDialogController;
  readonly loaded: MembershipsLoaded;
  readonly save: Save;
  readonly words: Words;
}) => {
  const form = useAppForm({
    ...schemaFormOptions(Ticked, { ticked: loaded.ticked }),
    onSubmit: async ({ value }) => {
      await save(loaded.ticked, value.ticked);
      controller.close();
    },
  });

  return (
    <form.AppForm>
      <form.Root className="flex flex-col gap-6">
        <form.AppField name="ticked">
          {(field) => (
            <field.Root>
              <field.Label className="sr-only">{words.label}</field.Label>
              <field.Checkboxes options={loaded.options} />
            </field.Root>
          )}
        </form.AppField>
        <form.DialogFooter>
          <form.SubmitButton>{words.submit}</form.SubmitButton>
        </form.DialogFooter>
      </form.Root>
    </form.AppForm>
  );
};

/** What a dialog of checkboxes shows of its `query`; the caller mounts it only while open, so each opening reads again. */
export const MembershipsBody = ({
  controller,
  query: { isFetching, retry, state },
  save,
  words,
}: {
  readonly controller: ResponsiveDialogController;
  readonly query: {
    readonly isFetching: boolean;
    readonly retry: () => Promise<void>;
    readonly state: Exclude<
      UiState<MembershipsLoaded, unknown>,
      { readonly _tag: "Idle" }
    >;
  };
  readonly save: Save;
  readonly words: Words;
}) =>
  UiState.match(state, {
    Empty: () => <p className="text-muted-foreground text-sm">{words.empty}</p>,
    Error: () => (
      <RetryAlert
        isRetrying={isFetching}
        message={words.loadFailed}
        onRetry={retry}
      />
    ),
    Pending: () => (
      <>
        <output className="sr-only">{words.loading}</output>
        <Skeleton aria-hidden="true" className="h-20 rounded-2xl" />
      </>
    ),
    Success: ({ data }) => (
      <MembershipsForm
        controller={controller}
        loaded={data}
        save={save}
        words={words}
      />
    ),
  });
