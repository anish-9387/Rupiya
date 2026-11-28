/**
 * Drafts a reminder or a statement for one customer. This only produces
 * text for the merchant to review; nothing is sent from the server.
 */
import {
  labels,
  type KhataLine,
  type ReportDraft,
  type ReportRequest,
} from "../../shared/contracts";
import { rupees } from "../../shared/money";
import { longDay } from "../../shared/time";
import type { Sql } from "../db/store";
import { readKhata } from "./ledger";

const balanceLine = (paise: number) =>
  paise < 0 ? "Advance " + rupees(-paise) : "Balance due " + rupees(paise);

const statementLine = (line: KhataLine) =>
  [
    longDay(line.occurred),
    (line.reverses ? "Correction of " : "") + labels[line.kind],
    rupees(line.paise),
    line.method?.toUpperCase(),
    "balance " + rupees(line.balance),
  ]
    .filter(Boolean)
    .join(" · ");

export async function draftReport(
  sql: Sql,
  merchant: string,
  request: ReportRequest,
): Promise<ReportDraft> {
  const { customer, activity } = await readKhata(
    sql,
    merchant,
    request.customer,
  );
  const balance = balanceLine(customer.balance);
  if (request.kind === "reminder")
    return {
      text: `Hello ${customer.name}, your shop balance is ${balance}. Please check your khata. Thank you.`,
    };
  return {
    text: [
      `${customer.name} · ${customer.detail}`,
      ...activity.map(statementLine),
      balance,
    ].join("\n"),
  };
}
