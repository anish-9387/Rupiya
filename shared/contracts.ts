/**
 * The typed contract between the browser and the API: request schemas the
 * server validates, and the response shapes the screens render.
 */
import { z } from "zod";
import { spokenLocales } from "./spoken-locales";
import { MAX_PAISE } from "./money";

const uuid = z.string().uuid();

export const kinds = ["credit", "payment", "sale", "expense"] as const;
export const methods = ["cash", "upi"] as const;
export type Kind = (typeof kinds)[number];
export type Method = (typeof methods)[number];

export const labels: Record<Kind, string> = {
  credit: "Credit sale",
  payment: "Payment received",
  sale: "Paid sale",
  expense: "Expense",
};

/** One ledger line. Udhaar has no payment method; everything else needs one. */
export const entrySchema = z
  .object({
    kind: z.enum(kinds),
    paise: z.number().int().positive().max(MAX_PAISE),
    method: z.enum(methods).nullable(),
  })
  .strict()
  .refine(
    (e) => (e.kind === "credit") === (e.method === null),
    "Check payment method",
  );
export type Entry = z.infer<typeof entrySchema>;

// ---- Requests ----------------------------------------------------------

/** The merchant's reply to one clarifying question about a spoken entry. */
export const answerSchema = z
  .object({
    entry: z.number().int().min(0).max(7),
    field: z.enum(["amount", "method"]),
    value: z.string().trim().min(1).max(20),
  })
  .strict();
export type Answer = z.infer<typeof answerSchema>;

export const manualSchema = z
  .object({
    entries: z.array(entrySchema).min(1).max(8),
    customer: uuid.nullable(),
    currency: z.literal("INR"),
  })
  .strict();

export const proposalRequest = z
  .object({
    transcript: z.string().trim().min(1).max(2000),
    language: z.enum(spokenLocales).optional(),
    selected: uuid.optional(),
    answers: z.array(answerSchema).max(16).optional(),
    manual: manualSchema.optional(),
  })
  .strict();
export type ProposalRequest = z.infer<typeof proposalRequest>;

export const confirmRequest = z.object({ confirm: z.literal("save") }).strict();

export const reverseRequest = z
  .object({
    reason: z.string().trim().min(1).max(300),
    confirm: z.literal("reverse"),
  })
  .strict();

export const transactionFilter = z
  .object({
    date: z.string().date().optional(),
    customer: uuid.optional(),
    kind: z.enum(kinds).optional(),
    method: z.enum(methods).optional(),
  })
  .strict();
export type TransactionFilter = z.infer<typeof transactionFilter>;

export const STATEMENT_MAX_BYTES = 100_000;
export const importRequest = z
  .object({
    filename: z
      .string()
      .min(1)
      .max(200)
      .regex(/\.csv$/i),
    csv: z.string().max(STATEMENT_MAX_BYTES),
  })
  .strict();

export const resolutionRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reject") }).strict(),
  z.object({ action: z.literal("link"), payment: uuid }).strict(),
]);
export type ResolutionRequest = z.infer<typeof resolutionRequest>;

export const reportRequest = z
  .object({ customer: uuid, kind: z.enum(["reminder", "statement"]) })
  .strict();
export type ReportRequest = z.infer<typeof reportRequest>;

export const DELETE_PHRASE = "delete my demo";
export const deleteRequest = z
  .object({ confirm: z.literal(DELETE_PHRASE) })
  .strict();

export const idParam = uuid;

// ---- Responses ---------------------------------------------------------

export type Customer = {
  id: string;
  name: string;
  detail: string;
  /** Paise the customer owes. Negative means an advance. */
  balance: number;
};

export type Activity = Entry & {
  id: string;
  customer: string | null;
  name: string | null;
  occurred: string;
  reference: string | null;
  /** Set on a correction: the entry this one cancels out. */
  reverses: string | null;
  reason: string | null;
};

export type Totals = {
  sales: number;
  collections: number;
  expenses: number;
  outstanding: number;
};

/** Everything the home screen needs. `activity` is newest first. */
export type Book = {
  customers: Customer[];
  activity: Activity[];
  totals: Totals;
};

/** A khata line with the customer's balance after it. Oldest first. */
export type KhataLine = Activity & { balance: number };
export type Khata = { customer: Customer; activity: KhataLine[] };

export type Proposal = {
  id: string;
  customer: string | null;
  entries: Entry[];
  /** Customer balance when proposed, and what it becomes once saved. */
  before: number | null;
  after: number | null;
  transcript: string;
  /** IST day the entries are dated, when the merchant said one. */
  date: string | null;
  /**
   * How the fields were filled: Rupiya's built-in phrase rules, the
   * optional AI interpreter, or the manual form.
   */
  source: "parser" | "ai" | "manual";
};

/** Where a spoken question sends the merchant to see the full answer. */
export type AnswerView = "home" | "customers" | "khata" | "reconciliation";

export type Question = {
  question: string;
  /** Customers to pick from when the name was ambiguous or unclear. */
  choices?: Customer[];
  /** The one missing field of a spoken entry the merchant should supply. */
  ask?: Pick<Answer, "entry" | "field">;
  /** What was understood so far, so nothing has to be repeated. */
  understood?: string;
};

export type Review =
  | { proposal: Proposal }
  | Question
  | { view: AnswerView; answer: string; customer?: string };

export type Confirmation = { records: { id: string }[]; book: Book };

export type Statement = {
  date: string;
  amount: string;
  reference: string;
  customer: string;
};

export type MatchStatus =
  | "Suggested match"
  | "Needs review"
  | "Possible duplicate"
  | "Unmatched"
  | "Matched"
  | "Rejected";

export type Match = {
  id: string;
  original: Statement;
  status: MatchStatus;
  /** How strongly the suggestion is supported. Null once nothing is suggested. */
  confidence: "High" | "Limited" | null;
  reason: string;
  candidates: string[];
  linked: string | null;
};

export type ReportDraft = { text: string };

/** What this server can do with the merchant's words. */
export type Capabilities = {
  /** Set when an AI interpreter is configured, to name it to the merchant. */
  ai: string | null;
};
