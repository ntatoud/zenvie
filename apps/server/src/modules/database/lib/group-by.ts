import { Schema } from "effect";

import { ExportedFriendName } from "@zenvie/contracts/auth/data-export";

export const groupBy = <Row extends { readonly groupId: string }, Value>(
  rows: readonly Row[],
  pick: (row: Row) => Value
) => {
  const groups = new Map<string, Value[]>();

  for (const row of rows) {
    groups.set(row.groupId, [...(groups.get(row.groupId) ?? []), pick(row)]);
  }

  return (groupId: string): readonly Value[] => groups.get(groupId) ?? [];
};

export const FriendNameRow = Schema.Struct({
  ...ExportedFriendName.fields,
  groupId: Schema.String,
});

export const toFriendName = ({
  displayName,
  handle,
}: typeof FriendNameRow.Type) =>
  ExportedFriendName.make({ displayName, handle });
