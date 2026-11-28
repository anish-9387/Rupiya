import { labels, type Customer, type Proposal } from "../../../shared/contracts";
import { rupees } from "../../../shared/money";
import { longDay } from "../../../shared/time";

export const balanceLabel = (paise: number) =>
  paise < 0 ? "Advance" : paise > 0 ? "Balance due" : "Settled";

/** The read-back sentence for a proposal: names and amounts, said plainly. */
export function describe(proposal: Proposal, customers: Customer[]) {
  const customer = customers.find((c) => c.id === proposal.customer);
  return [
    customer && `${customer.name}, ${customer.detail}`,
    ...proposal.entries.map(
      (e) =>
        `${labels[e.kind]} ${rupees(e.paise)}` +
        (e.method ? ` by ${e.method.toUpperCase()}` : ""),
    ),
    proposal.date && `Dated ${longDay(proposal.date)}`,
    proposal.after !== null &&
      `New ${balanceLabel(proposal.after).toLowerCase()} ${rupees(Math.abs(proposal.after))}`,
  ]
    .filter(Boolean)
    .join(". ");
}
