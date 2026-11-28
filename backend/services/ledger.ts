/** Reading the ledger and correcting it. */
import { randomUUID } from "node:crypto";
import type {
  Book,
  Customer,
  Khata,
  TransactionFilter,
} from "../../shared/contracts";
import { day } from "../../shared/time";
import {
  insertTransaction,
  listActivity,
  listCustomers,
} from "../db/ledger";
import { recordAudit } from "../db/merchants";
import type { Sql } from "../db/store";
import { khata, reversedIds, summarize } from "../domain/ledger";
import { Problem } from "../problem";

/** The merchant's customers, entries and today's totals, derived afresh. */
export async function readBook(sql: Sql, merchant: string): Promise<Book> {
  return summarize(
    await listCustomers(sql, merchant),
    await listActivity(sql, merchant),
  );
}

/** Finds one of the merchant's own customers, or fails as "not found". */
export function ownCustomer(book: Book, id: string): Customer {
  const customer = book.customers.find((c) => c.id === id);
  if (!customer) throw new Problem(404, "Customer unavailable.");
  return customer;
}

export async function readKhata(
  sql: Sql,
  merchant: string,
  customerId: string,
): Promise<Khata> {
  const book = await readBook(sql, merchant);
  return {
    customer: ownCustomer(book, customerId),
    activity: khata(book.activity, customerId),
  };
}

export async function findTransactions(
  sql: Sql,
  merchant: string,
  filter: TransactionFilter,
) {
  const { activity } = await readBook(sql, merchant);
  return activity.filter(
    (t) =>
      (!filter.date || day(t.occurred) === filter.date) &&
      (!filter.customer || t.customer === filter.customer) &&
      (!filter.kind || t.kind === filter.kind) &&
      (!filter.method || t.method === filter.method),
  );
}

/**
 * Corrects a saved entry by appending its reversal. History is never
 * edited. Reversing an already reversed entry changes nothing, so a retried
 * request is safe.
 */
export async function reverseTransaction(
  sql: Sql,
  merchant: string,
  id: string,
  reason: string,
): Promise<Book> {
  const book = await readBook(sql, merchant);
  const original = book.activity.find((t) => t.id === id);
  if (!original || original.reverses)
    throw new Problem(404, "Original entry unavailable.");
  if (reversedIds(book.activity).has(id)) return book;

  await insertTransaction(sql, merchant, {
    id: randomUUID(),
    customer: original.customer,
    kind: original.kind,
    paise: original.paise,
    method: original.method,
    actor: merchant,
    reversal: { of: id, reason },
  });
  await recordAudit(sql, merchant, "reverse", id);
  return readBook(sql, merchant);
}
