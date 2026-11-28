import type { ReactNode } from "react";
import type { Customer } from "../../../shared/contracts";

/** Customers as large tap targets; `side` renders the right-hand column. */
export function People({
  customers,
  open,
  side,
}: {
  customers: Customer[];
  open: (id: string) => void;
  side: (customer: Customer) => ReactNode;
}) {
  return (
    <div className="people">
      {customers.map((c) => (
        <button key={c.id} onClick={() => open(c.id)}>
          <span className="initial">{c.name[0]}</span>
          <span>
            {c.name}
            <small>{c.detail}</small>
          </span>
          <span className="right">{side(c)}</span>
        </button>
      ))}
    </div>
  );
}
