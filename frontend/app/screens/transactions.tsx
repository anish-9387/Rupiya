import { useState } from "react";
import {
  kinds,
  labels,
  type Activity,
  type Book,
  type TransactionFilter,
} from "../../../shared/contracts";
import { rupees } from "../../../shared/money";
import { day, when } from "../../../shared/time";
import { Rows } from "../components/rows";
import { api, errorMessage } from "../lib/api";

const matches = (t: Activity, filter: TransactionFilter) =>
  (!filter.date || day(t.occurred) === filter.date) &&
  (!filter.customer || t.customer === filter.customer) &&
  (!filter.kind || t.kind === filter.kind) &&
  (!filter.method || t.method === filter.method);

export function Transactions({
  book,
  onSaved,
}: {
  book: Book;
  onSaved: (book: Book) => void;
}) {
  const [filter, setFilter] = useState<TransactionFilter>({});
  const rows = book.activity.filter((t) => matches(t, filter));
  // An empty choice clears that filter.
  const choose = (change: Record<string, string>) =>
    setFilter({ ...filter, ...change } as TransactionFilter);

  return (
    <section className="panel">
      <div className="fields">
        <label>
          Date
          <input
            type="date"
            value={filter.date ?? ""}
            onChange={(e) => choose({ date: e.target.value })}
          />
        </label>
        <label>
          Customer
          <select
            value={filter.customer ?? ""}
            onChange={(e) => choose({ customer: e.target.value })}
          >
            <option value="">All customers</option>
            {book.customers.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name} · {c.detail}
              </option>
            ))}
          </select>
        </label>
        <label>
          Type
          <select
            value={filter.kind ?? ""}
            onChange={(e) => choose({ kind: e.target.value })}
          >
            <option value="">All types</option>
            {kinds.map((kind) => (
              <option key={kind} value={kind}>
                {labels[kind]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Method
          <select
            value={filter.method ?? ""}
            onChange={(e) => choose({ method: e.target.value })}
          >
            <option value="">All methods</option>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
          </select>
        </label>
      </div>
      <Rows rows={rows} />
      <Correction book={book} shown={rows} onSaved={onSaved} />
    </section>
  );
}

/**
 * Saved entries are never edited. A mistake is fixed by adding a reversal
 * with a reason, then recording the right entry through the assistant.
 */
function Correction({
  book,
  shown,
  onSaved,
}: {
  book: Book;
  shown: Activity[];
  onSaved: (book: Book) => void;
}) {
  const [id, setId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const alreadyReversed = new Set(book.activity.map((t) => t.reverses));
  const correctable = shown.filter(
    (t) => !t.reverses && !alreadyReversed.has(t.id),
  );

  async function reverse() {
    setBusy(true);
    setError("");
    try {
      onSaved(
        await api<Book>(`transactions/${id}/reverse`, {
          reason,
          confirm: "reverse",
        }),
      );
      setId("");
      setReason("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details>
      <summary>Correct a saved entry</summary>
      <p>
        The original stays in the history and a reversal is added next to it.
        Record the right entry afterwards through the assistant.
      </p>
      <label>
        Entry to reverse
        <select value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Choose an entry</option>
          {correctable.map((t) => (
            <option key={t.id} value={t.id}>
              {[t.name, labels[t.kind], rupees(t.paise), when(t.occurred)]
                .filter(Boolean)
                .join(" · ")}
            </option>
          ))}
        </select>
      </label>
      <label>
        Reason
        <input
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <button disabled={busy || !id || !reason.trim()} onClick={reverse}>
        Confirm reversal
      </button>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
