/**
 * Data access for imported statement rows and the merchant's decisions about
 * them. Decisions are append-only: the newest one per row is the current one
 * and the older ones remain as resolution history.
 */
import type { Statement } from "../../shared/contracts";
import type { Sql } from "./store";

export type StatementRow = { id: string; original: Statement };
export type Decision = {
  row_id: string;
  action: "link" | "reject";
  payment: string | null;
};

export async function insertStatementRow(
  sql: Sql,
  merchant: string,
  row: StatementRow & { raw: string; filename: string },
) {
  await sql(
    "INSERT INTO statement_rows(merchant,id,original,source_record,source_filename) VALUES($1,$2,$3,$4,$5)",
    [merchant, row.id, JSON.stringify(row.original), row.raw, row.filename],
  );
}

export function listStatementRows(sql: Sql, merchant: string) {
  return sql<StatementRow>(
    "SELECT id,original FROM statement_rows WHERE merchant=$1 ORDER BY import_order",
    [merchant],
  );
}

export function latestDecisions(sql: Sql, merchant: string) {
  return sql<Decision>(
    "SELECT DISTINCT ON (row_id) row_id,action,payment FROM decisions WHERE merchant=$1 ORDER BY row_id,id DESC",
    [merchant],
  );
}

export async function insertDecision(
  sql: Sql,
  merchant: string,
  decision: Decision,
) {
  await sql(
    "INSERT INTO decisions(merchant,row_id,payment,action) VALUES($1,$2,$3,$4)",
    [merchant, decision.row_id, decision.payment, decision.action],
  );
}
