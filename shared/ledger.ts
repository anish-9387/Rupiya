import { z } from "zod";

export const entrySchema = z
  .object({
    kind: z.enum(["credit", "payment", "sale", "expense"]),
    paise: z.number().int().positive().max(9999999999),
    method: z.enum(["cash", "upi"]).nullable(),
  })
  .strict()
  .refine(
    (e) => (e.kind === "credit") === (e.method === null),
    "Check payment method",
  );
export type Entry = z.infer<typeof entrySchema>;
export type Customer = {
  id: string;
  name: string;
  detail: string;
  balance: number;
};
export type Activity = Entry & {
  id: string;
  customer: string | null;
  name: string | null;
  occurred: string;
  reference: string | null;
  reverses: string | null;
  reason: string | null;
};
export type Totals = {
  sales: number;
  collections: number;
  expenses: number;
  outstanding: number;
};
export type Book = {
  customers: Customer[];
  activity: Activity[];
  totals: Totals;
};
export type Proposal = {
  id: string;
  entries: Entry[];
  customer: string | null;
  before: number | null;
  after: number | null;
  transcript: string;
};
export type Review =
  | { proposal: Proposal }
  | {
      question: string;
      choices?: Customer[];
      completion?: {
        prefix: string;
        suffix: string;
        field: "amount" | "method";
      };
    }
  | {
      view: "customers" | "khata" | "reconciliation" | "home";
      answer: string;
      customer?: string;
    };
export type Statement = {
  date: string;
  amount: string;
  reference: string;
  customer: string;
};
export type Match = {
  id: string;
  original: Statement;
  status: string;
  reason: string;
  candidates: string[];
  linked: string | null;
};
export const rupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);
export function parseMoney(input: string) {
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(input))
    throw Error("Enter a positive rupee amount with up to two decimal places.");
  const [whole, fraction = ""] = input.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!amount) throw Error("Amount must be greater than zero.");
  return amount;
}
export function change(e: Entry) {
  return e.kind === "credit" ? e.paise : e.kind === "payment" ? -e.paise : 0;
}
const indiaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function day(date: Date | string = new Date()) {
  return indiaDate.format(new Date(date));
}
export const labels = {
  credit: "Credit sale",
  payment: "Payment received",
  sale: "Paid sale",
  expense: "Expense",
};
