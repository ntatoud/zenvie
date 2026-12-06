export type Age = "today" | "yesterday" | "week" | "earlier";

const AGES = ["today", "yesterday", "week", "earlier"] as const;

const DAYS_IN_A_WEEK = 7;

const midnightBefore = (now: Date, days: number) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);

const ageOf = (date: Date, now: Date): Age => {
  if (date >= midnightBefore(now, 0)) {
    return "today";
  }

  if (date >= midnightBefore(now, 1)) {
    return "yesterday";
  }

  return date >= midnightBefore(now, DAYS_IN_A_WEEK) ? "week" : "earlier";
};

export const groupByAge = <Item>(
  items: readonly Item[],
  dateOf: (item: Item) => Date,
  now: Date
): readonly { readonly age: Age; readonly items: readonly Item[] }[] =>
  AGES.flatMap((age) => {
    const aged = items.filter((item) => ageOf(dateOf(item), now) === age);

    return aged.length > 0 ? [{ age, items: aged }] : [];
  });
