/** `rows` grouped by `groupId`, each group stripped to what `pick` keeps. */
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
