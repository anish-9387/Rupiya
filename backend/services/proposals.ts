/**
 * The two halves of recording a transaction, kept deliberately apart:
 *
 *   propose  — understand and validate, store a reviewable proposal.
 *              Nothing reaches the ledger.
 *   confirm  — the merchant's explicit approval turns that exact proposal
 *              into ledger entries, once.
 */
import { randomUUID } from "node:crypto";
import type {
  Confirmation,
  Proposal,
  ProposalRequest,
  Review,
} from "../../shared/contracts";
import { insertTransaction } from "../db/ledger";
import { recordAudit } from "../db/merchants";
import {
  insertProposal,
  lockProposal,
  markProposalConfirmed,
  proposalTransactionIds,
} from "../db/proposals";
import type { Sql } from "../db/store";
import { balanceAfter } from "../domain/ledger";
import type { InterpretedBy, Interpreter } from "../parsing/interpreter";
import { Problem } from "../problem";
import { ownCustomer, readBook } from "./ledger";
import {
  answerQuery,
  draftFromIntent,
  rephrase,
  type Draft,
} from "./understanding";

export async function propose(
  sql: Sql,
  merchant: string,
  input: ProposalRequest,
  interpreter: Interpreter,
): Promise<Review> {
  const book = await readBook(sql, merchant);

  let draft: Draft & { by?: InterpretedBy };
  if (input.manual) {
    const { customer, entries } = input.manual;
    draft = {
      customer: customer ? ownCustomer(book, customer) : null,
      entries,
      date: null,
    };
  } else {
    const intent = await interpreter.interpret(input.transcript, input.language);
    if (intent.intent === "unclear")
      return rephrase(intent.unknown, intent.reason);
    if (intent.intent === "query")
      return answerQuery(intent, book, input.selected);
    const understood = draftFromIntent(intent, book, input);
    if ("question" in understood) return understood;
    draft = { ...understood, by: intent.by };
  }

  const owesOrPays = draft.entries.some(
    (e) => e.kind === "credit" || e.kind === "payment",
  );
  if (owesOrPays && !draft.customer)
    throw new Problem(400, "Choose a customer.");

  const before = draft.customer?.balance ?? null;
  const proposal: Proposal = {
    id: randomUUID(),
    customer: draft.customer?.id ?? null,
    entries: draft.entries,
    before,
    after: before === null ? null : balanceAfter(before, draft.entries),
    transcript: input.transcript,
    date: draft.date,
    source: draft.by === "ai" ? "ai" : draft.by === "rules" ? "parser" : "manual",
  };
  await insertProposal(sql, merchant, proposal);
  await recordAudit(sql, merchant, "proposed", proposal.id);
  return { proposal };
}

/**
 * Saves a reviewed proposal. The proposal id is the idempotency key: a
 * retry, or two taps racing each other, finds the proposal already
 * confirmed and returns the entries written the first time.
 *
 * Runs inside the caller's database transaction, so the entries, the
 * confirmed flag and the read-back check commit together or not at all.
 */
export async function confirm(
  sql: Sql,
  merchant: string,
  id: string,
): Promise<Confirmation> {
  const stored = await lockProposal(sql, merchant, id);
  if (!stored) throw new Problem(404, "Proposal unavailable.");
  const proposal = stored.payload;

  if (!stored.confirmed) {
    // The merchant approved a specific closing balance. If the khata moved
    // since, that approval no longer describes what would be saved.
    const book = await readBook(sql, merchant);
    if (
      proposal.customer &&
      ownCustomer(book, proposal.customer).balance !== proposal.before
    )
      throw new Problem(409, "Balance changed. Review a fresh proposal.");

    for (const [position, entry] of proposal.entries.entries())
      await insertTransaction(sql, merchant, {
        ...entry,
        id: randomUUID(),
        customer: proposal.customer,
        actor: merchant,
        proposal: { id, position },
        date: proposal.date,
      });
    await markProposalConfirmed(sql, merchant, id);
    await recordAudit(sql, merchant, "confirmed", id);
  }

  // Read back what is actually stored before anyone is told it was saved.
  const records = await proposalTransactionIds(sql, merchant, id);
  if (records.length !== proposal.entries.length)
    throw Error("Saved entries do not match the confirmed proposal.");
  return { records, book: await readBook(sql, merchant) };
}
