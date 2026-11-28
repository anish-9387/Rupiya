import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  RotateCcw,
  Search,
  Download,
} from "lucide-react";
import {
  day,
  labels,
  rupees,
  type Activity,
  type Book,
  type Match,
} from "../../shared/ledger";
import { api, download, errorMessage } from "./client";
export function Rows({ rows }: { rows: Activity[] }) {
  return rows.length ? (
    <ul className="rows">
      {rows.map((t) => (
        <li key={t.id}>
          <span className={"rowicon " + t.kind}>
            {t.reverses ? (
              <RotateCcw />
            ) : t.kind === "expense" || t.kind === "credit" ? (
              <ArrowUpRight />
            ) : (
              <ArrowDownLeft />
            )}
          </span>
          <div>
            <b>{t.name ?? labels[t.kind]}</b>
            <small>
              {t.reverses ? "Correction · " : ""}
              {labels[t.kind]} · {day(t.occurred)}
              {t.reason ? " · " + t.reason : ""}
            </small>
          </div>
          <div className="right">
            <b>{rupees(t.paise)}</b>
            <small>{t.method?.toUpperCase() ?? "Udhaar"}</small>
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <p>No entries match this selection.</p>
  );
}
export function Directory({
  book,
  open,
}: {
  book: Book;
  open: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const people = book.customers.filter((c) =>
    (c.name + " " + c.detail).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <section className="panel">
      <label className="search">
        <Search />
        <input
          aria-label="Search customers"
          placeholder="Search by name or location"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <div className="people">
        {people.map((c) => (
          <button key={c.id} onClick={() => open(c.id)}>
            <span className="initial">{c.name[0]}</span>
            <span>
              {c.name}
              <small>{c.detail}</small>
            </span>
            <span className="right">
              {rupees(Math.abs(c.balance))}
              <small>
                {c.balance < 0 ? "Advance" : c.balance ? "Due" : "Settled"}
              </small>
            </span>
          </button>
        ))}
      </div>
      {!people.length && <p>No customers found.</p>}
    </section>
  );
}
export function History({
  book,
  save,
}: {
  book: Book;
  save: (b: Book) => void;
}) {
  const [date, setDate] = useState(""),
    [customer, setCustomer] = useState(""),
    [type, setType] = useState(""),
    [method, setMethod] = useState(""),
    [id, setEntryId] = useState(""),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const rows = book.activity.filter(
    (r) =>
      (!date || day(r.occurred) === date) &&
      (!customer || r.customer === customer) &&
      (!type || r.kind === type) &&
      (!method || r.method === method),
  );
  async function reverse() {
    setBusy(true);
    try {
      save(
        await api<Book>("transactions/" + id + "/reverse", {
          reason,
          confirm: "reverse",
        }),
      );
      setEntryId("");
      setReason("");
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <div className="fields">
        <label>
          Date
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          Customer
          <select
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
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
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All types</option>
            {Object.entries(labels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Method
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="">All methods</option>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
          </select>
        </label>
      </div>
      <Rows rows={rows} />
      <details>
        <summary>Correct a saved entry</summary>
        <p>
          Reverse an entry with a reason. Record any replacement through the
          assistant.
        </p>
        <label>
          Original entry
          <select value={id} onChange={(e) => setEntryId(e.target.value)}>
            <option value="">Choose an entry</option>
            {rows
              .filter(
                (t) =>
                  !t.reverses &&
                  !book.activity.some((r) => r.reverses === t.id),
              )
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {labels[t.kind]} · {rupees(t.paise)} ·{" "}
                  {day(t.occurred)}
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
      </details>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
export function Reconciliation({ book }: { book: Book }) {
  const [rows, setRows] = useState<Match[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<Match[]>) => {
    setBusy(true);
    setError("");
    try {
      setRows(await fn());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    void run(() => api("reconciliation"));
  }, []);
  async function upload(file: File) {
    await run(async () => {
      if (!file.name.toLowerCase().endsWith(".csv") || file.size > 100000)
        throw Error("Choose a CSV under 100 KB.");
      return api("reconciliation/import", {
        filename: file.name,
        csv: await file.text(),
      });
    });
  }
  function sample() {
    const d = day(
      book.activity.find((r) => r.reference === "DEMO-UPI-450")?.occurred ??
        new Date(),
    );
    download(
      "sample-upi.csv",
      [
        "date,amount,reference,customer",
        d + ",450,DEMO-UPI-450,Meena",
        d + ",81,UNKNOWN,Asha",
        d + ",60,REPEATED,Anil",
        d + ",60,REPEATED,Anil",
      ].join("\n"),
      "text/csv",
    );
  }
  return (
    <section className="panel">
      <h2>Statement review</h2>
      <p>
        Import a CSV to compare UPI entries. Bank connections and image
        extraction are unavailable.
      </p>
      <button className="light" onClick={sample}>
        <Download />
        Sample CSV
      </button>
      <label>
        Choose statement CSV · up to 100 KB
        <input
          disabled={busy}
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {rows.map((r) => (
        <article className="statement" key={r.id}>
          <span className="pill">{r.status}</span>
          <h3>
            {r.original.customer || "Unknown customer"} · ₹{r.original.amount}
          </h3>
          <small>
            {r.original.date} · {r.original.reference}
          </small>
          <p>{r.reason}</p>
          <div className="actions">
            {r.candidates.map((id) => {
              const t = book.activity.find((t) => t.id === id);
              return (
                <button
                  disabled={busy || r.linked === id}
                  key={id}
                  onClick={() =>
                    run(() =>
                      api("reconciliation/" + r.id, {
                        action: "link",
                        payment: id,
                      }),
                    )
                  }
                >
                  Link {t?.name} · {rupees(t?.paise ?? 0)} · {id.slice(-5)}
                </button>
              );
            })}
            <button
              className="light"
              disabled={busy || r.status === "Rejected"}
              onClick={() =>
                run(() => api("reconciliation/" + r.id, { action: "reject" }))
              }
            >
              Reject
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
export function Reports({ book }: { book: Book }) {
  const [id, setCustomerId] = useState(book.customers[0]?.id ?? ""),
    [kind, setKind] = useState("reminder"),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <section className="panel">
      <h2>Prepare a draft</h2>
      <fieldset disabled={busy}>
        <label>
          Customer
          <select
            value={id}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setText("");
            }}
          >
            {book.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.detail}
              </option>
            ))}
          </select>
        </label>
        <label>
          Document
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setText("");
            }}
          >
            <option value="reminder">Payment reminder</option>
            <option value="statement">Customer statement</option>
          </select>
        </label>
        <button
          onClick={async () => {
            setBusy(true);
            try {
              setText(
                (await api<{ text: string }>("reports", { customer: id, kind }))
                  .text,
              );
              setError("");
            } catch (e) {
              setError(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Generate draft
        </button>
        {text && (
          <>
            <label>
              Review before sharing
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <button
              onClick={async () => {
                try {
                  if (navigator.share) await navigator.share({ text });
                  else download(kind + ".txt", text, "text/plain");
                } catch (e) {
                  setError(errorMessage(e));
                }
              }}
            >
              Approve and share or download
            </button>
          </>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
