/**
 * Data access for customers and the append-only transaction log. There is no
 * UPDATE or DELETE for transactions here on purpose: corrections are new rows.
 */
import type { Activity, Customer, Entry } from "../../shared/contracts";
import type { Sql } from "./store";

export type CustomerRecord = Omit<Customer, "balance">;

export function listCustomers(sql: Sql, merchant: string) {
  return sql<CustomerRecord>(
    "SELECT id,name,detail FROM customers WHERE merchant=$1 ORDER BY name,detail",
    [merchant],
  );
}

/** Every entry of the merchant, newest first. */
export async function listActivity(
  sql: Sql,
  merchant: string,
): Promise<Activity[]> {
  const rows = await sql<Omit<Activity, "paise"> & { paise: string }>(
    `SELECT t.id,t.customer,c.name,t.kind,t.paise::text AS paise,t.method,
            t.occurred,t.reference,t.reverses,t.reason
       FROM transactions t
       LEFT JOIN customers c ON c.merchant=t.merchant AND c.id=t.customer
      WHERE t.merchant=$1
      ORDER BY t.occurred DESC,t.position DESC,t.id`,
    [merchant],
  );
  // bigint arrives as text; paise is capped far below 2^53, so Number is exact.
  return rows.map((row) => ({ ...row, paise: Number(row.paise) }));
}

export type NewTransaction = Entry & {
  id: string;
  customer: string | null;
  /** Who confirmed the entry. */
  actor: string;
  /** The confirmed proposal this entry belongs to, and its place in it. */
  proposal?: { id: string; position: number };
  /** IST day to date the entry on. Defaults to the moment of saving. */
  date?: string | null;
  /** Set when this entry cancels out an earlier one. */
  reversal?: { of: string; reason: string };
};

export async function insertTransaction(
  sql: Sql,
  merchant: string,
  t: NewTransaction,
) {
  await sql(
    `INSERT INTO transactions
       (merchant,id,customer,proposal,position,kind,paise,method,actor,reverses,reason,occurred)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,
       COALESCE(($12::date + time '12:00') AT TIME ZONE 'Asia/Kolkata', now()))`,
    [
      merchant,
      t.id,
      t.customer,
      t.proposal?.id ?? null,
      t.proposal?.position ?? 0,
      t.kind,
      t.paise,
      t.method,
      t.actor,
      t.reversal?.of ?? null,
      t.reversal?.reason ?? null,
      t.date ?? null,
    ],
  );
}
