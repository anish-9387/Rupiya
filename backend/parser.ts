import {
  parseMoney,
  rupees,
  type Book,
  type Customer,
  type Entry,
  type Review,
} from "../shared/ledger";
type Result =
  | Exclude<Review, { proposal: unknown }>
  | { entries: Entry[]; customer: string | null };
export interface Parser {
  interpret(text: string, book: Book, selected?: string): Result;
}
export const parser: Parser = {
  interpret(text, book, selected) {
    const phrase = text
      .trim()
      .toLowerCase()
      .replace(/[?.!]+$/, "")
      .replace(/\s+/g, " ");
    if (phrase === "aaj kitna paisa aaya")
      return {
        view: "home",
        answer: "Collected today: " + rupees(book.totals.collections),
      };
    if (phrase === "kiska paisa baaki hai")
      return {
        view: "customers",
        answer:
          book.customers
            .filter((c) => c.balance > 0)
            .map((c) => c.name + " " + c.detail + " " + rupees(c.balance))
            .join(", ") || "All balances are settled.",
      };
    if (phrase === "aaj ka upi statement match karo")
      return {
        view: "reconciliation",
        answer: "Open statement reconciliation.",
      };
    function resolve(
      name: string,
    ): Customer | { question: string; choices?: Customer[] } {
      const matches = book.customers.filter(
        (c) => c.name.toLowerCase() === name.trim(),
      );
      const chosen = matches.find((c) => c.id === selected);
      if (chosen) return chosen;
      if (matches.length === 1) return matches[0];
      return matches.length
        ? { question: "Which " + matches[0].name + "?", choices: matches }
        : { question: "Which customer? Choose a customer in manual entry." };
    }
    const history = phrase.match(/^(.+?) ka poora hisaab batao$/);
    if (history) {
      const c = resolve(history[1]);
      if ("question" in c) return c;
      return {
        view: "khata",
        customer: c.id,
        answer: c.name + " balance: " + rupees(c.balance),
      };
    }
    const counter = phrase.match(
      /^(cash|upi) (sale|expense) (?:of )?(\d+(?:\.\d{1,2})?)(?: rupees)?$/,
    );
    const credit = phrase.match(
      /^(.+?) ne (\d+(?:\.\d{1,2})?) ka samaan udhaar liya$/,
    );
    if (counter || credit) {
      const person = credit ? resolve(credit[1]) : null;
      if (person && "question" in person) return person;
      try {
        const entry: Entry = counter
          ? {
              kind: counter[2] as "sale" | "expense",
              method: counter[1] as "cash" | "upi",
              paise: parseMoney(counter[3]),
            }
          : { kind: "credit", method: null, paise: parseMoney(credit![2]) };
        return { customer: person?.id ?? null, entries: [entry] };
      } catch {
        return { question: "What is the positive amount in rupees?" };
      }
    }
    const compound = phrase.match(
      /^(.+?) ka (\d+(?:\.\d{1,2})?) rupaye baaki tha,? aaj (\d+(?:\.\d{1,2})?) (upi|cash) se diya aur (\d+(?:\.\d{1,2})?) ka samaan udhaar le gaya$/,
    );
    const payment = phrase.match(
      /^(.+?) ne (\d+(?:\.\d{1,2})?) (cash|upi) diye$/,
    );
    const match = compound ?? payment;
    if (!match) {
      const missingAmount = phrase.match(/^([\p{L} ]+) ne (cash|upi) diye$/u);
      if (missingAmount)
        return {
          question: "How many rupees did " + missingAmount[1] + " pay?",
          completion: {
            field: "amount",
            prefix: missingAmount[1] + " ne ",
            suffix: " " + missingAmount[2] + " diye",
          },
        };
      const missingMethod = phrase.match(
        /^([\p{L} ]+) ne (\d+(?:\.\d{1,2})?) (?:rupaye )?diye$/u,
      );
      if (missingMethod)
        return {
          question: "Was the payment cash or UPI?",
          completion: {
            field: "method",
            prefix: missingMethod[1] + " ne " + missingMethod[2] + " ",
            suffix: " diye",
          },
        };
    }
    if (!match)
      return {
        question: "Can you rephrase, or complete the details in manual entry?",
      };
    const c = resolve(match[1]);
    if ("question" in c) return c;
    try {
      if (compound && parseMoney(compound[2]) !== c.balance)
        return {
          question:
            "The ledger balance is " +
            rupees(c.balance) +
            ". Please check the opening amount.",
        };
      const entries: Entry[] = [
        {
          kind: "payment",
          paise: parseMoney(compound ? compound[3] : match[2]),
          method: (compound ? compound[4] : match[3]) as "cash" | "upi",
        },
      ];
      if (compound)
        entries.push({
          kind: "credit",
          paise: parseMoney(compound[5]),
          method: null,
        });
      return { entries, customer: c.id };
    } catch {
      return { question: "What is the positive amount in rupees?" };
    }
  },
};
