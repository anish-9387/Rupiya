/**
 * Statement reconciliation. Importing and deciding only ever write statement
 * rows and decisions. The ledger is never changed from here: a link records
 * that the merchant says a row and a payment are the same money, nothing
 * more, and is not proof that funds settled.
 */
import { randomUUID } from "node:crypto";
import {
  STATEMENT_MAX_BYTES,
  type Match,
  type ResolutionRequest,
} from "../../shared/contracts";
import {
  insertDecision,
  insertStatementRow,
  latestDecisions,
  listStatementRows,
} from "../db/statements";
import type { Sql } from "../db/store";
import { suggestions } from "../domain/matching";
import { readCsv } from "../parsing/statement-csv";
import { Problem } from "../problem";
import { readBook } from "./ledger";

export async function listMatches(sql: Sql, merchant: string): Promise<Match[]> {
  const { activity } = await readBook(sql, merchant);
  return suggestions(
    await listStatementRows(sql, merchant),
    activity,
    await latestDecisions(sql, merchant),
  );
}

export async function importStatement(
  sql: Sql,
  merchant: string,
  file: { filename: string; csv: string },
) {
  // The schema limits characters; the limit that matters is bytes.
  if (Buffer.byteLength(file.csv) > STATEMENT_MAX_BYTES)
    throw new Problem(400, "Choose a CSV under 100 KB.");
  for (const row of readCsv(file.csv))
    await insertStatementRow(sql, merchant, {
      id: randomUUID(),
      original: row.original,
      raw: row.raw,
      filename: file.filename,
    });
  return listMatches(sql, merchant);
}

export async function resolveRow(
  sql: Sql,
  merchant: string,
  rowId: string,
  decision: ResolutionRequest,
) {
  const rows = await listMatches(sql, merchant);
  const row = rows.find((r) => r.id === rowId);
  if (!row) throw new Problem(404, "Statement row unavailable.");

  const payment = decision.action === "link" ? decision.payment : null;
  // A row may only be linked to a payment suggested for it, and a payment
  // can stand behind one statement row at a time.
  const takenElsewhere = rows.some(
    (r) => r.id !== rowId && r.linked === payment,
  );
  if (payment && (!row.candidates.includes(payment) || takenElsewhere))
    throw new Problem(409, "Choose an available matching payment.");

  await insertDecision(sql, merchant, {
    row_id: rowId,
    payment,
    action: decision.action,
  });
  return listMatches(sql, merchant);
}
