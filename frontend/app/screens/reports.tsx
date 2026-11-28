import { useState } from "react";
import type {
  Book,
  ReportDraft,
  ReportRequest,
} from "../../../shared/contracts";
import { api, errorMessage } from "../lib/api";
import { download } from "../lib/browser";

type Kind = ReportRequest["kind"];

/**
 * Drafts a reminder or statement. The text is the merchant's to edit, and
 * it leaves the device only when they press the share button themselves.
 */
export function Reports({ book }: { book: Book }) {
  const [customer, setCustomer] = useState(book.customers[0]?.id ?? "");
  const [kind, setKind] = useState<Kind>("reminder");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const request: ReportRequest = { customer, kind };
      setText((await api<ReportDraft>("reports", request)).text);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    try {
      if (navigator.share) await navigator.share({ text });
      else download(kind + ".txt", text, "text/plain");
    } catch (e) {
      // Closing the share sheet is a choice, not a failure.
      if ((e as Error).name !== "AbortError") setError(errorMessage(e));
    }
  }

  return (
    <section className="panel">
      <h2>Prepare a draft</h2>
      <fieldset disabled={busy}>
        <label>
          Customer
          <select
            value={customer}
            onChange={(e) => {
              setCustomer(e.target.value);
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
              setKind(e.target.value as Kind);
              setText("");
            }}
          >
            <option value="reminder">Payment reminder</option>
            <option value="statement">Customer statement</option>
          </select>
        </label>
        <button disabled={!customer} onClick={generate}>
          Generate draft
        </button>
        {text && (
          <>
            <label>
              Review before sharing
              <textarea
                className="tall"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <small>
              Nothing has been sent. Rupiya does not message customers; you
              choose where this text goes.
            </small>
            <button disabled={!text.trim()} onClick={share}>
              Approve and share or download
            </button>
          </>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
