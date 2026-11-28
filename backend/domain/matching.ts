/**
 * Reconciliation matching. Compares imported statement rows with UPI money
 * the ledger says was received and classifies each row. It only suggests:
 * nothing here posts to the ledger or records a decision.
 */
import type {
  Activity,
  Match,
  MatchStatus,
  Statement,
} from "../../shared/contracts";
import { parseMoney } from "../../shared/money";
import { day } from "../../shared/time";
import { reversedIds } from "./ledger";

type Row = { id: string; original: Statement };
type Decision = { row_id: string; action: string; payment: string | null };
type Verdict = Pick<Match, "status" | "confidence" | "reason">;

const sameText = (a: string, b: string | null) =>
  a.toLowerCase() === b?.toLowerCase();

const amountOnDay = (date: string, paise: number) => date + ":" + paise;

function groupBy<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

/** Two rows with the same fingerprint may be one payment imported twice. */
const fingerprint = (s: Statement) =>
  s.reference
    ? "ref:" + s.reference
    : JSON.stringify([s.date, parseMoney(s.amount), s.customer.toLowerCase()]);

function verdict(found: {
  decision?: Decision;
  linkedPaymentReversed: boolean;
  duplicate: boolean;
  exact: number;
  candidates: number;
}): Verdict {
  const say = (
    status: MatchStatus,
    confidence: Verdict["confidence"],
    reason: string,
  ) => ({ status, confidence, reason });

  if (found.linkedPaymentReversed)
    return say(
      "Needs review",
      null,
      "The linked payment was reversed. Review this decision.",
    );
  if (found.decision)
    return say(
      found.decision.action === "link" ? "Matched" : "Rejected",
      null,
      "You reviewed this row.",
    );
  if (found.duplicate)
    return say(
      "Possible duplicate",
      null,
      "Another row has the same reference or details.",
    );
  if (found.exact === 1)
    return say(
      "Suggested match",
      "High",
      "Date, amount and reference all agree with one ledger entry.",
    );
  if (found.candidates)
    return say(
      "Needs review",
      "Limited",
      "Only the amount and date agree. Check before linking.",
    );
  return say("Unmatched", null, "No UPI entry with this date and amount.");
}

export function suggestions(
  rows: Row[],
  activity: Activity[],
  decisions: Decision[],
): Match[] {
  const reversed = reversedIds(activity);
  const received = activity.filter(
    (t) =>
      (t.kind === "payment" || t.kind === "sale") &&
      t.method === "upi" &&
      !t.reverses &&
      !reversed.has(t.id),
  );
  const receivedBy = groupBy(received, (t) =>
    amountOnDay(day(t.occurred), t.paise),
  );
  const rowsBy = groupBy(rows, (row) => fingerprint(row.original));
  const decisionFor = new Map(decisions.map((d) => [d.row_id, d]));

  return rows.map((row) => {
    const s = row.original;
    const candidates =
      receivedBy.get(amountOnDay(s.date, parseMoney(s.amount))) ?? [];
    const exact = candidates.filter(
      (t) =>
        s.reference &&
        s.reference === t.reference &&
        (!s.customer || sameText(s.customer, t.name)),
    );
    const decision = decisionFor.get(row.id);
    const linked = decision?.payment ?? null;
    const linkedPaymentReversed = linked !== null && reversed.has(linked);
    return {
      ...row,
      ...verdict({
        decision,
        linkedPaymentReversed,
        duplicate: (rowsBy.get(fingerprint(s))?.length ?? 0) > 1,
        exact: exact.length,
        candidates: candidates.length,
      }),
      // After a reversal every same-day candidate is offered again.
      candidates: (exact.length && !linkedPaymentReversed
        ? exact
        : candidates
      ).map((t) => t.id),
      linked,
    };
  });
}
