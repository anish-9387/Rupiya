import type { Activity, Customer } from "../shared/contracts";

/** 20:00 UTC on 1 Jan is already 01:30 on 2 Jan in India. */
export const LATE_EVENING_UTC = "2026-01-01T20:00:00Z";
export const THAT_DAY_IN_INDIA = "2026-01-02";

export const people = [
  { id: "a", name: "Ayush", detail: "Market Road" },
  { id: "b", name: "Ramesh", detail: "Temple Lane" },
  { id: "c", name: "Ramesh", detail: "Station Road" },
];

export const customers: Customer[] = people.map((p) => ({ ...p, balance: 0 }));

let next = 0;
export function entry(fields: Partial<Activity> = {}): Activity {
  return {
    id: String(++next),
    customer: "a",
    name: "Ayush",
    kind: "credit",
    paise: 50000,
    method: null,
    occurred: LATE_EVENING_UTC,
    reference: null,
    reverses: null,
    reason: null,
    ...fields,
  };
}
