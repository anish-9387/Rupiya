/**
 * Turns an interpreter's intent into either a complete, validated draft or
 * exactly one question for the merchant. This is where spoken words meet the
 * ledger: names are matched to real customers, missing fields are asked for
 * rather than guessed, and a stated previous balance is checked against the
 * books.
 */
import {
  entrySchema,
  labels,
  methods,
  type Answer,
  type Book,
  type Customer,
  type Entry,
  type Question,
  type Review,
} from "../../shared/contracts";
import { parseMoney, rupees } from "../../shared/money";
import { daysAgo } from "../../shared/time";
import { matchCustomers } from "../domain/customers";
import type {
  PartialEntry,
  QueryIntent,
  RecordIntent,
} from "../parsing/interpreter";
import { Problem } from "../problem";

/** Beyond this many, picking from a list is slower than the manual form. */
const MAX_CHOICES = 12;

const REPHRASE =
  "Sorry, I could not follow that. Please say it again, or use manual entry.";

const AI_UNAVAILABLE =
  "The AI interpreter could not be reached just now, and the built-in rules did not understand this. Try again in a moment, or use manual entry.";

/** The question for words the interpreter could not read. */
export function rephrase(
  unknown: string[],
  reason?: "ai-unavailable",
): Question {
  if (reason === "ai-unavailable") return { question: AI_UNAVAILABLE };
  if (!unknown.length) return { question: REPHRASE };
  const quoted = unknown
    .slice(0, 3)
    .map((word) => `“${word}”`)
    .join(", ");
  const those = unknown.length > 1 ? "those words" : "that word";
  return {
    question: `I did not understand ${quoted}. Correct ${those} in the text above and review again, say it differently, or use manual entry.`,
  };
}

export type Draft = {
  customer: Customer | null;
  entries: Entry[];
  date: string | null;
};
export type Selection = { selected?: string; answers?: Answer[] };

const isQuestion = (value: object): value is Question => "question" in value;

function resolveCustomer(
  spoken: string | null,
  customers: Customer[],
  selected?: string,
): Customer | Question {
  const among = (candidates: Customer[]) =>
    candidates.find((c) => c.id === selected);

  if (spoken === null)
    return (
      among(customers) ??
      (customers.length <= MAX_CHOICES
        ? { question: "Which customer is this for?", choices: customers }
        : { question: "Which customer? Choose one in manual entry." })
    );

  const { exact, similar } = matchCustomers(spoken, customers);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1)
    return (
      among(exact) ?? {
        question: `Which ${exact[0].name}?`,
        choices: exact,
      }
    );
  if (similar.length)
    return (
      among(similar) ?? {
        question: `I heard “${spoken}”. Which customer did you mean?`,
        choices: similar,
      }
    );
  return {
    question: `No customer called “${spoken}” in your khata. Choose the customer in manual entry.`,
  };
}

/** Fills only fields the parser left empty; an answer never overrides speech. */
function applyAnswers(entries: PartialEntry[], answers: Answer[] = []) {
  const filled = entries.map((entry) => ({ ...entry }));
  for (const answer of answers) {
    const entry = filled[answer.entry];
    const open =
      entry &&
      (answer.field === "amount"
        ? entry.paise === null
        : entry.method === null && entry.kind !== "credit");
    if (!open) throw new Problem(400, "Review the transcript again.");
    if (answer.field === "amount") {
      try {
        entry.paise = parseMoney(answer.value);
      } catch (error) {
        throw new Problem(400, (error as Error).message);
      }
    } else {
      const method = methods.find((m) => m === answer.value.toLowerCase());
      if (!method) throw new Problem(400, "Choose cash or UPI.");
      entry.method = method;
    }
  }
  return filled;
}

const AMOUNT_QUESTION: Record<Entry["kind"], (who: string) => string> = {
  payment: (who) => `How many rupees did ${who} pay?`,
  credit: (who) => `How many rupees of goods did ${who} take on credit?`,
  sale: () => "How many rupees was the sale?",
  expense: () => "How many rupees was the expense?",
};

function firstMissingField(
  entries: PartialEntry[],
  who: string,
): Question | null {
  for (const [index, entry] of entries.entries()) {
    if (entry.paise === null)
      return {
        question: AMOUNT_QUESTION[entry.kind](who),
        ask: { entry: index, field: "amount" },
      };
    if (entry.method === null && entry.kind !== "credit")
      return {
        question: `Was the ${rupees(entry.paise)} cash or UPI?`,
        ask: { entry: index, field: "method" },
      };
  }
  return null;
}

/** "Ramesh · Payment received ₹300 · UPI", with unknown parts left out. */
function understood(customer: Customer | null, entries: PartialEntry[]) {
  const lines = entries.map((entry) =>
    [
      labels[entry.kind],
      entry.paise === null ? null : rupees(entry.paise),
      entry.method?.toUpperCase(),
    ]
      .filter(Boolean)
      .join(" "),
  );
  return [customer?.name, ...lines].filter(Boolean).join(" · ");
}

export function draftFromIntent(
  intent: RecordIntent,
  book: Book,
  { selected, answers }: Selection,
): Draft | Question {
  const needsCustomer =
    intent.customerName !== null ||
    intent.entries.some((e) => e.kind === "credit" || e.kind === "payment");
  const customer = needsCustomer
    ? resolveCustomer(intent.customerName, book.customers, selected)
    : null;
  if (customer && isQuestion(customer))
    return { ...customer, understood: understood(null, intent.entries) };

  const entries = applyAnswers(intent.entries, answers);
  const heard = understood(customer, entries);
  const missing = firstMissingField(entries, customer?.name ?? "they");
  if (missing) return { ...missing, understood: heard };

  if (
    customer &&
    intent.statedBalance !== null &&
    intent.statedBalance !== customer.balance
  )
    return {
      question: `You said ${rupees(intent.statedBalance)} was due, but the khata shows ${rupees(customer.balance)} for ${customer.name}. Please check and say it again.`,
      understood: heard,
    };

  return {
    customer,
    entries: entries.map((entry) => entrySchema.parse(entry)),
    date: intent.date === "yesterday" ? daysAgo(1) : null,
  };
}

function describeBalance(c: Customer) {
  if (c.balance > 0) return `${c.name} owes ${rupees(c.balance)}.`;
  if (c.balance < 0)
    return `${c.name} has paid ${rupees(-c.balance)} in advance.`;
  return `${c.name} has nothing due.`;
}

export function answerQuery(
  intent: QueryIntent,
  book: Book,
  selected?: string,
): Review {
  switch (intent.query) {
    case "collected-today":
      return {
        view: "home",
        answer: `Collected today: ${rupees(book.totals.collections)}.`,
      };
    case "who-owes": {
      const due = book.customers.filter((c) => c.balance > 0);
      return {
        view: "customers",
        answer: due.length
          ? due
              .map((c) => `${c.name}, ${c.detail}: ${rupees(c.balance)}`)
              .join(". ")
          : "All balances are settled.",
      };
    }
    case "reconcile":
      return {
        view: "reconciliation",
        answer: "Open reconciliation to import today’s UPI statement.",
      };
    case "khata": {
      const customer = resolveCustomer(
        intent.customerName,
        book.customers,
        selected,
      );
      return isQuestion(customer)
        ? customer
        : {
            view: "khata",
            customer: customer.id,
            answer: describeBalance(customer),
          };
    }
  }
}
