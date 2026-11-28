/** Data access for merchants, their audit trail and whole-account operations. */
import type { Sql } from "./store";

export async function findActiveMerchant(
  sql: Sql,
  tokenHash: string,
  maxAgeDays: number,
) {
  const [row] = await sql<{ id: string }>(
    "SELECT id FROM merchants WHERE token_hash=$1 AND created_at > now() - $2::int * interval '1 day'",
    [tokenHash, maxAgeDays],
  );
  return row?.id;
}

export async function insertMerchant(sql: Sql, id: string, tokenHash: string) {
  await sql("INSERT INTO merchants(id,token_hash) VALUES($1,$2)", [
    id,
    tokenHash,
  ]);
}

/**
 * Serialises a merchant's requests: concurrent confirmations of the same
 * proposal wait here, so the second one sees the first one's entries.
 */
export async function lockMerchant(sql: Sql, merchant: string) {
  const rows = await sql("SELECT id FROM merchants WHERE id=$1 FOR UPDATE", [
    merchant,
  ]);
  return rows.length > 0;
}

/** Removes the merchant; every owned table cascades from this row. */
export async function deleteMerchant(sql: Sql, merchant: string) {
  await sql("DELETE FROM merchants WHERE id=$1", [merchant]);
}

export type AuditEvent = "proposed" | "confirmed" | "reverse";

export async function recordAudit(
  sql: Sql,
  merchant: string,
  event: AuditEvent,
  subject: string,
) {
  await sql(
    "INSERT INTO audit_events(merchant,event,subject) VALUES($1,$2,$3)",
    [merchant, event, subject],
  );
}

const OWNED_TABLES = [
  "customers",
  "transactions",
  "proposals",
  "statement_rows",
  "decisions",
  "audit_events",
] as const;

export async function exportMerchantData(sql: Sql, merchant: string) {
  const data: Record<string, unknown[]> = {};
  for (const table of OWNED_TABLES)
    data[table] = await sql(`SELECT * FROM ${table} WHERE merchant=$1`, [
      merchant,
    ]);
  return data;
}
