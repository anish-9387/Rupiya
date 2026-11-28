import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import {
  labels,
  type Book,
  type Khata as KhataData,
  type KhataLine,
} from "../../../shared/contracts";
import { rupees } from "../../../shared/money";
import { when } from "../../../shared/time";
import { People } from "../components/people";
import { api, errorMessage } from "../lib/api";
import { balanceLabel } from "../lib/describe";

export function Directory({
  book,
  open,
}: {
  book: Book;
  open: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const found = book.customers.filter((c) =>
    (c.name + " " + c.detail).toLowerCase().includes(wanted),
  );
  // `activity` is newest first, so the first hit is the latest entry.
  const lastEntry = (id: string) =>
    book.activity.find((t) => t.customer === id)?.occurred;

  return (
    <section className="panel">
      <label className="search">
        <Search />
        <input
          aria-label="Search customers"
          placeholder="Search by name or location"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <People
        customers={found}
        open={open}
        side={(c) => {
          const last = lastEntry(c.id);
          return (
            <>
              {rupees(Math.abs(c.balance))}
              <small>
                {balanceLabel(c.balance)}
                {last ? " · last entry " + when(last) : ""}
              </small>
            </>
          );
        }}
      />
      {!found.length && <p>No customers found.</p>}
    </section>
  );
}

/** "+₹100" when the line added to what is owed, "−₹200" when it reduced it. */
function movement(line: KhataLine, previousBalance: number) {
  const moved = line.balance - previousBalance;
  if (!moved) return rupees(line.paise);
  return (moved > 0 ? "+" : "−") + rupees(Math.abs(moved));
}

/**
 * One customer's ledger, oldest first. The running balances come from the
 * server; this screen only shows them.
 */
export function Khata({
  id,
  book,
  back,
}: {
  id: string;
  /** Changes whenever something is saved, which triggers a reload. */
  book: Book;
  back: () => void;
}) {
  const [khata, setKhata] = useState<KhataData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    api<KhataData>("customers/" + id)
      .then((loaded) => current && setKhata(loaded))
      .catch((e) => current && setError(errorMessage(e)));
    return () => {
      current = false;
    };
  }, [id, book]);

  return (
    <section className="panel">
      <button className="text" onClick={back}>
        All customers
      </button>
      {error && <p role="alert">{error}</p>}
      {!khata && !error && <p role="status">Opening khata…</p>}
      {khata && (
        <>
          <h2>
            {khata.customer.name} · {khata.customer.detail}
          </h2>
          <p className="balance">
            {balanceLabel(khata.customer.balance)}{" "}
            <b>{rupees(Math.abs(khata.customer.balance))}</b>
          </p>
          {!khata.activity.length && <p>No entries yet.</p>}
          <ol className="rows khata">
            {khata.activity.map((line, i) => (
              <li key={line.id}>
                <div>
                  <b>
                    {line.reverses ? "Correction of " : ""}
                    {labels[line.kind]}
                    {line.method ? " · " + line.method.toUpperCase() : ""}
                  </b>
                  <small>
                    {when(line.occurred)}
                    {line.reason ? " · " + line.reason : ""}
                  </small>
                </div>
                <div className="right">
                  <b>{movement(line, khata.activity[i - 1]?.balance ?? 0)}</b>
                  <small>
                    {balanceLabel(line.balance)}{" "}
                    {rupees(Math.abs(line.balance))}
                  </small>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
