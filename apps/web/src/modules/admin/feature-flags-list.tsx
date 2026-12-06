import { useMutation } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import {
  FEATURE_FLAGS,
  featureFlagKind,
} from "@zenvie/contracts/feature-flags/feature-flag";
import type {
  FeatureFlag,
  FeatureFlagKind,
  FeatureFlagStates,
} from "@zenvie/contracts/feature-flags/feature-flag";
import { m } from "@zenvie/i18n/messages";
import {
  SettingsCard,
  SettingsRowControl,
  SettingsRowText,
} from "@zenvie/ui/settings-card";
import { Skeleton } from "@zenvie/ui/skeleton";
import { Switch } from "@zenvie/ui/switch";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { QueryStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { featureFlagsQueryOptions } from "#/modules/feature-flags/feature-flags.ts";

const MESSAGES = {
  loadFailed: m.admin_feature_flags_load_failed,
  loading: m.admin_feature_flags_loading,
  refreshFailed: m.admin_feature_flags_refresh_failed,
} satisfies QueryMessages;

/** What an Admin reads of each flag; a new flag fails to compile without. */
const FLAG_TEXTS = {
  "christmas-theme": {
    description: m.admin_feature_flags_christmas_theme_description,
    label: m.admin_feature_flags_christmas_theme_label,
  },
  tour: {
    description: m.admin_feature_flags_tour_description,
    label: m.admin_feature_flags_tour_label,
  },
} as const satisfies Record<
  typeof FeatureFlag.Type,
  { readonly description: () => string; readonly label: () => string }
>;

/** The sections of the page, one per kind of flag, in this order. */
const SECTIONS = [
  {
    description: m.admin_feature_flags_release_description,
    kind: "release",
    title: m.admin_feature_flags_release_title,
  },
  {
    description: m.admin_feature_flags_operational_description,
    kind: "operational",
    title: m.admin_feature_flags_operational_title,
  },
] as const satisfies readonly {
  readonly description: () => string;
  readonly kind: typeof FeatureFlagKind.Type;
  readonly title: () => string;
}[];

const useSetFeatureFlag = () => {
  const router = useRouter();

  return useMutation(
    api.featureFlags.set.mutationOptions({
      onError: () => {
        toast.error(m.admin_feature_flags_update_failed());
      },
      onSuccess: async (data, _variables, _onMutateResult, { client }) => {
        client.setQueryData(
          api.featureFlags.list.queryOptions().queryKey,
          data
        );
        client.setQueryData(featureFlagsQueryOptions.queryKey, data);
        // The router context holds the flags the app reads: a tab shows or
        // hides at once for the Admin, as it will at others' next navigation.
        await router.invalidate();
      },
    })
  );
};

const FlagRow = ({
  checked,
  disabled,
  flag,
  onToggle,
}: {
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly flag: typeof FeatureFlag.Type;
  readonly onToggle: (enabled: boolean) => void;
}) => {
  const texts = FLAG_TEXTS[flag];
  const descriptionId = `feature-flag-${flag}-description`;

  return (
    <div data-slot="field">
      <SettingsRowText>
        <p className="text-sm font-medium">{texts.label()}</p>
        <p className="text-muted-foreground text-sm" id={descriptionId}>
          {texts.description()}
        </p>
        <code className="text-muted-foreground text-xs">{flag}</code>
      </SettingsRowText>
      <SettingsRowControl className="items-start @xl:items-end">
        <Switch
          aria-describedby={descriptionId}
          aria-label={texts.label()}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onToggle}
        />
      </SettingsRowControl>
    </div>
  );
};

const FlagSection = ({
  disabled,
  onSet,
  section,
  states,
}: {
  readonly disabled: boolean;
  readonly onSet: (flag: typeof FeatureFlag.Type, enabled: boolean) => void;
  readonly section: (typeof SECTIONS)[number] & {
    readonly flags: readonly (typeof FeatureFlag.Type)[];
  };
  readonly states: typeof FeatureFlagStates.Type;
}) => (
  <section
    aria-labelledby={`feature-flags-${section.kind}`}
    className="flex flex-col gap-3"
  >
    <div className="flex flex-col gap-1">
      <h2
        className="font-heading text-base font-semibold"
        id={`feature-flags-${section.kind}`}
      >
        {section.title()}
      </h2>
      <p className="text-muted-foreground text-sm">{section.description()}</p>
    </div>
    <SettingsCard>
      {section.flags.map((flag) => (
        <FlagRow
          checked={states[flag]}
          disabled={disabled}
          flag={flag}
          key={flag}
          onToggle={(enabled) => {
            onSet(flag, enabled);
          }}
        />
      ))}
    </SettingsCard>
  </section>
);

const Flags = ({
  states,
}: {
  readonly states: typeof FeatureFlagStates.Type;
}) => {
  const set = useSetFeatureFlag();

  // A kind without any flag yet shows no section.
  const sections = SECTIONS.flatMap((section) => {
    const flags = FEATURE_FLAGS.filter(
      (flag) => featureFlagKind(flag) === section.kind
    );

    return flags.length > 0 ? [{ ...section, flags }] : [];
  });

  return (
    <div className="flex flex-col gap-8">
      {sections.map((section) => (
        <FlagSection
          disabled={set.isPending}
          key={section.kind}
          onSet={(flag, enabled) => {
            set.mutate({ params: { name: flag }, payload: { enabled } });
          }}
          section={section}
          states={states}
        />
      ))}
    </div>
  );
};

const FlagsSkeleton = () => (
  <SettingsCard aria-hidden="true">
    {FEATURE_FLAGS.map((flag) => (
      <div className="flex h-20 items-center px-5" key={flag}>
        <Skeleton className="h-4 w-1/2" />
      </div>
    ))}
  </SettingsCard>
);

export const FeatureFlagsList = () => (
  <QueryStates
    messages={MESSAGES}
    options={api.featureFlags.list.queryOptions()}
    skeleton={<FlagsSkeleton />}
  >
    {(states) => <Flags states={states} />}
  </QueryStates>
);
