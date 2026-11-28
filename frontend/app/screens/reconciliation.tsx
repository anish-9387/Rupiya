import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import {
  STATEMENT_MAX_BYTES,
  type Book,
  type Match,
} from "../../../shared/contracts";
import { rupees } from "../../../shared/money";
import { day, when } from "../../../shared/time";
import { api, errorMessage } from "../lib/api";
import { download } from "../lib/browser";

/**
 * A fictional statement built around the seeded ₹450 UPI payment: one row
 * that matches it, one that matches nothing, and one that appears twice.
 */
function sampleCsv(book: Book) {
  const seeded = book.activity.find((t) => t.reference === "DEMO-UPI-450");
  const date = day(seeded?.occurred);
  return [
    "date,amount,reference,customer",
    `${date},450,DEMO-UPI-450,Meena`,
    `${date},81,UNKNOWN,Asha`,
    `${date},60,REPEATED,Anil`,
    `${date},60,REPEATED,Anil`,
  ].join("\n");
}

export function Reconciliation({ book }: { book: Book }) {
  const [rows, setRows] = useState<Match[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  /** Every action returns the full, re-evaluated list of rows. */
  async function run(action: () => Promise<Match[]>) {
    setBusy(true);
    setError("");
    try {
      setRows(await action());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run(() => api("reconciliation"));
  }, []);

  const upload = (file: File) =>
    run(async () => {
      const csv = file.name.toLowerCase().endsWith(".csv");
      if (!csv || file.size > STATEMENT_MAX_BYTES)
        throw Error("Choose a CSV file under 100 KB.");
      return api("reconciliation/import", {
        filename: file.name,
        csv: await file.text(),
      });
    });
  const resolve = (row: Match, decision: object) =>
    run(() => api("reconciliation/" + row.id, decision));
  const entry = (id: string) => book.activity.find((t) => t.id === id);

  return (
    <section className="panel">
      <h2>Statement review</h2>
      <p>
        Import a bank or UPI statement as CSV to compare it with the UPI money
        in your ledger. Rupiya only suggests: nothing is linked until you
        choose, and a link is your note, not proof that money settled. There is
        no bank connection, and reading screenshots or photos is not available
        in this prototype.
      </p>
      <button
        className="light"
        onClick={() => download("sample-upi.csv", sampleCsv(book), "text/csv")}
      >
        <Download />
        Download sample CSV
      </button>
      <label>
        Choose statement CSV · up to 100 KB
        <input
          disabled={busy}
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {rows.map((row) => (
        <article className="statement" key={row.id}>
          <span className="pill">{row.status}</span>
          {row.confidence && (
            <span className={"pill " + row.confidence.toLowerCase()}>
              {row.confidence} confidence
            </span>
          )}
          <h3>
            {row.original.customer || "Unknown customer"} · ₹
            {row.original.amount}
          </h3>
          <small>
            {row.original.date}
            {row.original.reference ? " · " + row.original.reference : ""}
          </small>
          <p>{row.reason}</p>
          <div className="actions">
            {row.candidates.map((id) => {
              const payment = entry(id);
              return (
                payment && (
                  <button
                    key={id}
                    disabled={busy || row.linked === id}
                    onClick={() => resolve(row, { action: "link", payment: id })}
                  >
                    {row.linked === id ? "Linked to" : "Link to"}{" "}
                    {payment.name ?? "counter sale"} · {rupees(payment.paise)} ·{" "}
                    {when(payment.occurred)}
                  </button>
                )
              );
            })}
            <button
              className="light"
              disabled={busy || row.status === "Rejected"}
              onClick={() => resolve(row, { action: "reject" })}
            >
              {row.linked ? "Unlink and reject" : "Not in my ledger"}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
