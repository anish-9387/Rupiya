import { parse } from "csv-parse/sync";
import { z } from "zod";
import {
  day,
  parseMoney,
  type Activity,
  type Match,
  type Statement,
} from "../shared/ledger";
import { Problem, type Sql } from "./store";
const statement = z
  .object({
    date: z.string().date(),
    amount: z.string().max(12),
    reference: z.string().max(100),
    customer: z.string().max(100),
  })
  .strict();
export function readCsv(input: string): {original:Statement;raw:string}[] {
  try {
    const rows: {record:unknown;raw:string}[] = parse(input, {
      raw:true,
      bom: true,
      columns: (headers: string[]) => {
        if (headers.join(",") !== "date,amount,reference,customer")
          throw Error();
        return headers;
      },
      trim: true,
      skip_empty_lines: true,
    });
    if (!rows.length || rows.length > 500) throw Error();
    return rows.map((r) => {
      const row = statement.parse(r.record);
      parseMoney(row.amount);
      return {original:row,raw:r.raw};
    });
  } catch {
    throw new Problem(
      400,
      "Use date,amount,reference,customer headers and 1–500 valid INR rows. Dates use YYYY-MM-DD.",
    );
  }
}
export function suggestions(
  rows: { id: string; original: Statement }[],
  activity: Activity[],
  decisions: { row_id: string; action: string; payment: string | null }[],
): Match[] {
  const reversed = new Set(activity.map((r) => r.reverses).filter(Boolean));
  const payments = activity.filter(
    (r) =>
      ["payment", "sale"].includes(r.kind) &&
      r.method === "upi" &&
      !r.reverses &&
      !reversed.has(r.id),
  );
  const byAmountAndDate = new Map<string, Activity[]>();
  for (const p of payments) {
    const key = day(p.occurred) + ":" + p.paise;
    const group = byAmountAndDate.get(key);
    if (group) group.push(p);
    else byAmountAndDate.set(key, [p]);
  }
  const fingerprint = (s: Statement) =>
    s.reference
      ? "ref:" + s.reference
      : JSON.stringify([
          s.date,
          parseMoney(s.amount),
          s.customer.toLowerCase(),
        ]);
  const occurrences = new Map<string, number>();
  for (const row of rows) {
    const key = fingerprint(row.original);
    occurrences.set(key, (occurrences.get(key) ?? 0) + 1);
  }
  const latest = new Map(decisions.map((d) => [d.row_id, d]));
  return rows.map((row) => {
    const s = row.original;
    const candidates =
      byAmountAndDate.get(s.date + ":" + parseMoney(s.amount)) ?? [];
    const exact = candidates.filter(
      (p) =>
        s.reference &&
        s.reference === p.reference &&
        (!s.customer || p.name?.toLowerCase() === s.customer.toLowerCase()),
    );
    const duplicate = (occurrences.get(fingerprint(s)) ?? 0) > 1;
    const decision = latest.get(row.id);
    if (decision?.payment && reversed.has(decision.payment))
      return {
        ...row,
        status: "Needs review",
        reason: "The linked payment was reversed. Review this decision.",
        candidates: candidates.map((p) => p.id),
        linked: decision.payment,
      };
    const status = decision
      ? decision.action === "link"
        ? "Matched"
        : "Rejected"
      : duplicate
        ? "Possible duplicate"
        : exact.length === 1
          ? "Suggested match"
          : candidates.length
            ? "Needs review"
            : "Unmatched";
    const reason = decision
      ? "Merchant reviewed this row."
      : duplicate
        ? "Another row has the same reference or details."
        : exact.length === 1
          ? "High confidence · date, amount and reference agree."
          : candidates.length
            ? "Limited confidence · amount and date agree."
            : "No UPI entry with this date and amount.";
    return {
      ...row,
      status,
      reason,
      candidates: (exact.length ? exact : candidates).map((p) => p.id),
      linked: decision?.payment ?? null,
    };
  });
}
export async function matches(sql: Sql, m: string, activity: Activity[]) {
  const rows = await sql<{ id: string; original: Statement }>(
    "SELECT id, original FROM statement_rows WHERE merchant=$1 ORDER BY import_order",
    [m],
  );
  const decisions = await sql<{
    row_id: string;
    action: string;
    payment: string | null;
  }>(
    "SELECT DISTINCT ON (row_id) row_id,action,payment FROM decisions WHERE merchant=$1 ORDER BY row_id,id DESC",
    [m],
  );
  return suggestions(rows, activity, decisions);
}
