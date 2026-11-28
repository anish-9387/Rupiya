/** Data access for reviewed-but-not-yet-saved proposals. */
import type { Proposal } from "../../shared/contracts";
import type { Sql } from "./store";

export async function insertProposal(
  sql: Sql,
  merchant: string,
  proposal: Proposal,
) {
  await sql(
    "INSERT INTO proposals(merchant,id,transcript,payload,balance_before) VALUES($1,$2,$3,$4,$5)",
    [
      merchant,
      proposal.id,
      proposal.transcript,
      JSON.stringify(proposal),
      proposal.before,
    ],
  );
}

/** Reads a proposal and holds its row until the surrounding transaction ends. */
export async function lockProposal(sql: Sql, merchant: string, id: string) {
  const [row] = await sql<{ payload: Proposal; confirmed: boolean }>(
    "SELECT payload,confirmed FROM proposals WHERE merchant=$1 AND id=$2 FOR UPDATE",
    [merchant, id],
  );
  return row;
}

export async function markProposalConfirmed(
  sql: Sql,
  merchant: string,
  id: string,
) {
  await sql("UPDATE proposals SET confirmed=true WHERE merchant=$1 AND id=$2", [
    merchant,
    id,
  ]);
}

/** The ledger entries a proposal produced, in the order they were proposed. */
export function proposalTransactionIds(sql: Sql, merchant: string, id: string) {
  return sql<{ id: string }>(
    "SELECT id FROM transactions WHERE merchant=$1 AND proposal=$2 ORDER BY position",
    [merchant, id],
  );
}
