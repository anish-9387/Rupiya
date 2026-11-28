import {
  change,
  day,
  type Activity,
  type Customer,
  type Book,
} from "../shared/ledger";
export function summarize(
  people: Omit<Customer, "balance">[],
  activity: Activity[],
  today = day(),
): Book {
  const balances = new Map<string, number>();
  const totals = { sales: 0, collections: 0, expenses: 0, outstanding: 0 };
  for (const row of activity) {
    const sign = row.reverses ? -1 : 1;
    if (row.customer)
      balances.set(
        row.customer,
        (balances.get(row.customer) ?? 0) + sign * change(row),
      );
    if (day(row.occurred) !== today) continue;
    const value = sign * row.paise;
    if (row.kind === "sale" || row.kind === "credit") totals.sales += value;
    if (row.kind === "sale" || row.kind === "payment")
      totals.collections += value;
    if (row.kind === "expense") totals.expenses += value;
  }
  const customers = people.map((c) => ({
    ...c,
    balance: balances.get(c.id) ?? 0,
  }));
  totals.outstanding = customers.reduce(
    (sum, c) => sum + Math.max(0, c.balance),
    0,
  );
  return { customers, activity, totals };
}
