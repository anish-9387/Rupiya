import {
  kinds,
  labels,
  type Customer,
  type Kind,
  type Method,
  type ProposalRequest,
} from "../../../../shared/contracts";
import { parseMoney } from "../../../../shared/money";

export type ManualFields = {
  customer: string;
  kind: Kind;
  amount: string;
  method: Method;
};

export const EMPTY_FORM: ManualFields = {
  customer: "",
  kind: "payment",
  amount: "",
  method: "cash",
};

/** Throws with a readable message when the amount is not valid rupees. */
export function toManualRequest(
  fields: ManualFields,
): NonNullable<ProposalRequest["manual"]> {
  return {
    currency: "INR",
    customer: fields.customer || null,
    entries: [
      {
        kind: fields.kind,
        paise: parseMoney(fields.amount.trim()),
        method: fields.kind === "credit" ? null : fields.method,
      },
    ],
  };
}

/** The touch fallback: the same fields the voice parser would extract. */
export function ManualEntry({
  value,
  customers,
  onChange,
}: {
  value: ManualFields;
  customers: Customer[];
  onChange: (next: ManualFields) => void;
}) {
  const set = (change: Partial<ManualFields>) =>
    onChange({ ...value, ...change });
  return (
    <div className="fields">
      <label>
        Customer
        <select
          value={value.customer}
          onChange={(e) => set({ customer: e.target.value })}
        >
          <option value="">No customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.detail}
            </option>
          ))}
        </select>
      </label>
      <label>
        Type
        <select
          value={value.kind}
          onChange={(e) => set({ kind: e.target.value as Kind })}
        >
          {kinds.map((kind) => (
            <option value={kind} key={kind}>
              {labels[kind]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Rupees
        <input
          value={value.amount}
          inputMode="decimal"
          autoComplete="off"
          onChange={(e) => set({ amount: e.target.value })}
        />
      </label>
      {value.kind !== "credit" && (
        <label>
          Method
          <select
            value={value.method}
            onChange={(e) => set({ method: e.target.value as Method })}
          >
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
          </select>
        </label>
      )}
    </div>
  );
}
