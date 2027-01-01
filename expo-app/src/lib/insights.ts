import { cents } from './basket.ts';
import { cardSavings, type Receipt } from './receipt.ts';

export type Period = { start: Date; label: string; total: number; trips: number };
export type ProductTrend = {
  name: string;
  quantity: number;
  spent: number;
  trips: number;
  /** Average days between buying it, once it was bought on three different days. */
  everyDays: number | null;
  /** Latest price and the one before it, when the price changed at the same store. */
  change: { from: number; to: number } | null;
};
export type Insights = {
  total: number;
  trips: number;
  averageTrip: number;
  saved: number;
  missed: number;
  /** This month so far, against the same days of last month (null if none). */
  month: { total: number; previous: number | null };
  weeks: Period[];
  months: Period[];
  stores: { name: string; total: number; trips: number }[];
  products: ProductTrend[];
};

const DAY = 86_400_000;
const rand = (amountInCents: number) => amountInCents / 100;
const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const monthStart = (date: Date, back = 0) => new Date(date.getFullYear(), date.getMonth() - back, 1);
/** The Monday of a week, `back` weeks before this one. */
const weekStart = (date: Date, back = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7) - back * 7);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type Dated = { receipt: Receipt; at: Date };
const sum = (list: Dated[]) => rand(list.reduce((all, { receipt }) => all + cents(receipt.total), 0));
const between = (list: Dated[], from: Date, to: Date) =>
  list.filter(({ at }) => at >= from && at < to);

/** Totals for each of the six periods up to now, oldest first, empty ones included. */
function periods(
  list: Dated[],
  now: Date,
  start: (date: Date, back: number) => Date,
  label: (date: Date) => string,
): Period[] {
  return [5, 4, 3, 2, 1, 0].map((back) => {
    const from = start(now, back);
    const inside = between(list, from, start(now, back - 1));
    return { start: from, label: label(from), total: sum(inside), trips: inside.length };
  });
}

function productTrends(list: Dated[]): ProductTrend[] {
  const groups = new Map<
    string,
    { name: string; quantity: number; spent: number; days: Set<number>; trips: Set<string>; prices: Map<string, number[]> }
  >();
  // Oldest first, so the last price seen is the latest.
  for (const { receipt, at } of list) {
    for (const item of receipt.items) {
      const key = item.name.trim().toLowerCase();
      const group = groups.get(key) ?? {
        name: item.name,
        quantity: 0,
        spent: 0,
        days: new Set<number>(),
        trips: new Set<string>(),
        prices: new Map<string, number[]>(),
      };
      groups.set(key, group);
      group.quantity += item.quantity;
      group.spent += cents(item.line_total);
      group.days.add(day(at).getTime());
      group.trips.add(receipt.id);
      // Compared without the card, so getting a card doesn't look like a price drop.
      const price = item.normal_price ?? item.unit_price;
      const seen = group.prices.get(receipt.store_name) ?? [];
      if (!seen.length || cents(seen[seen.length - 1]) !== cents(price)) seen.push(price);
      group.prices.delete(receipt.store_name);
      group.prices.set(receipt.store_name, seen);
    }
  }
  return [...groups.values()]
    .map((group) => {
      const days = [...group.days].sort((a, b) => a - b);
      const latest = [...group.prices.values()].pop()!;
      return {
        name: group.name,
        quantity: group.quantity,
        spent: rand(group.spent),
        trips: group.trips.size,
        everyDays:
          days.length >= 3
            ? Math.round((days[days.length - 1] - days[0]) / DAY / (days.length - 1))
            : null,
        change: latest.length > 1 ? { from: latest[latest.length - 2], to: latest[latest.length - 1] } : null,
      };
    })
    .sort((a, b) => b.trips - a.trips || b.quantity - a.quantity || b.spent - a.spent);
}

/** Spending trends from a shopper's receipts. */
export function analyse(receipts: Receipt[], now = new Date()): Insights {
  const list = receipts
    .map((receipt) => ({ receipt, at: new Date(receipt.created_at) }))
    .filter(({ at }) => !Number.isNaN(at.getTime()))
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  // The same days of last month, so a month that just began isn't "down 90%".
  const lastMonth = monthStart(now, 1);
  const thisMonth = monthStart(now);
  const sameDay = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), now.getDate() + 1);
  const previous = between(list, lastMonth, sameDay < thisMonth ? sameDay : thisMonth);

  const storeNames = [...new Set(list.map(({ receipt }) => receipt.store_name))];
  const savings = cardSavings(list.flatMap(({ receipt }) => receipt.items));
  const total = sum(list);
  return {
    total,
    trips: list.length,
    averageTrip: list.length ? rand(Math.round(cents(total) / list.length)) : 0,
    ...savings,
    month: {
      total: sum(between(list, thisMonth, monthStart(now, -1))),
      previous: previous.length ? sum(previous) : null,
    },
    weeks: periods(list, now, weekStart, (date) => `${date.getDate()} ${MONTHS[date.getMonth()]}`),
    months: periods(list, now, monthStart, (date) => MONTHS[date.getMonth()]),
    stores: storeNames
      .map((name) => {
        const own = list.filter(({ receipt }) => receipt.store_name === name);
        return { name, total: sum(own), trips: own.length };
      })
      .sort((a, b) => b.total - a.total),
    products: productTrends(list),
  };
}
