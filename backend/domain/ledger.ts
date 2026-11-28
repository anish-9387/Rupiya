/**
 * The ledger rules. Balances and totals are always derived here from the
 * confirmed transaction log; nothing else in the system computes money.
 *
 *   credit sale   +sales            +customer owes
 *   paid sale     +sales  +collected
 *   payment               +collected −customer owes (may go into an advance)
 *   expense       +expenses
 *
 * A correction is a second row pointing at the original through `reverses`;
 * it carries the same kind and amount and counts with the opposite sign.
 */
import type {
  Activity,
  Book,
  Customer,
  Entry,
  KhataLine,
} from "../../shared/contracts";
import { day } from "../../shared/time";

type Line = Pick<Activity, "kind" | "paise" | "reverses">;

/** How one entry moves the amount a customer owes, in paise. */
export function change(entry: Pick<Entry, "kind" | "paise">) {
  if (entry.kind === "credit") return entry.paise;
  if (entry.kind === "payment") return -entry.paise;
  return 0;
}

const sign = (line: Line) => (line.reverses ? -1 : 1);

/** `change`, accounting for the line being a correction of another. */
export const effect = (line: Line) => sign(line) * change(line);

/** The balance a customer would have after these not-yet-saved entries. */
export const balanceAfter = (before: number, entries: Entry[]) =>
  entries.reduce((balance, entry) => balance + change(entry), before);

export function summarize(
  people: Omit<Customer, "balance">[],
  activity: Activity[],
  today = day(),
): Book {
  const balances = new Map<string, number>();
  const totals = { sales: 0, collections: 0, expenses: 0, outstanding: 0 };
  for (const row of activity) {
    if (row.customer)
      balances.set(
        row.customer,
        (balances.get(row.customer) ?? 0) + effect(row),
      );
    if (day(row.occurred) !== today) continue;
    const value = sign(row) * row.paise;
    if (row.kind === "sale" || row.kind === "credit") totals.sales += value;
    if (row.kind === "sale" || row.kind === "payment")
      totals.collections += value;
    if (row.kind === "expense") totals.expenses += value;
  }
  const customers = people.map((c) => ({
    ...c,
    balance: balances.get(c.id) ?? 0,
  }));
  // An advance is money the shop holds, not credit it is owed.
  totals.outstanding = customers.reduce(
    (sum, c) => sum + Math.max(0, c.balance),
    0,
  );
  return { customers, activity, totals };
}

/**
 * One customer's entries oldest first, each with the balance after it.
 * `activity` must be newest first, as `Book.activity` is.
 */
export function khata(activity: Activity[], customer: string): KhataLine[] {
  let balance = 0;
  return activity
    .filter((row) => row.customer === customer)
    .reverse()
    .map((row) => ({ ...row, balance: (balance += effect(row)) }));
}

/** Ids of entries that a later correction has cancelled. */
export const reversedIds = (activity: Activity[]) =>
  new Set(activity.flatMap((row) => (row.reverses ? [row.reverses] : [])));
