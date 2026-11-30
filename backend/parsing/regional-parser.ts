import { parseMoney } from "../../shared/money";
import { regionalPhrases } from "../../shared/regional-phrases";
import type { Intent, PartialEntry } from "./interpreter";

const zeroes = [..."০०૦੦௦౦೦൦۰٠"].map((char) => char.codePointAt(0)!);

function normalize(text: string) {
  return text
    .normalize("NFC")
    .replace(/[\u200c\u200d]/gu, "")
    .replace(/\p{Nd}/gu, (digit) => {
      const value = digit.codePointAt(0)!;
      const zero = zeroes.find((start) => value >= start && value < start + 10);
      return zero === undefined ? digit : String(value - zero);
    })
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/[।.!?؟۔]+$/u, "")
    .trim();
}

function pattern(numberExpression: string, template: string, method = "") {
  const parts = template
    .replace("{method}", method)
    .replace(/\s+/gu, " ")
    .trim()
    .split(/(\{name\}|\{amount\})/u);
  const source = parts.map((part) => {
    if (part === "{name}") return "(?<name>[\\p{L}][\\p{L}\\p{M}]*)";
    if (part === "{amount}") return "(?<amount>" + numberExpression + ")";
    return normalizeLiteral(part);
  });
  return new RegExp("^" + source.join("") + "$", "iu");
}

function normalizeLiteral(part: string) {
  return part
    .normalize("NFC")
    .replace(/[\u200c\u200d]/gu, "")
    .replace(/[.*+?^$\{\}()|[\]\\]/g, "\\$&");
}

const grammars = Object.entries(regionalPhrases).map(([locale, phrases]) => {
  const numbers = new Map(
    Object.entries(phrases.numbers).map(([word, value]) => [
      normalize(word),
      String(value),
    ]),
  );
  const numberExpression = [
    "[0-9]+(?:\\.[0-9]{1,2})?",
    ...Array.from(numbers.keys(), normalizeLiteral),
  ].join("|");
  const phrase = (template: string, method = "") =>
    pattern(numberExpression, template, method);
  const rules: {
    expression: RegExp;
    kind: PartialEntry["kind"];
    method: PartialEntry["method"];
  }[] = [
    {
      expression: phrase(phrases.payment, phrases.cash),
      kind: "payment",
      method: "cash",
    },
    {
      expression: phrase(phrases.payment, phrases.upi),
      kind: "payment",
      method: "upi",
    },
    {
      expression: phrase(phrases.payment, "cash"),
      kind: "payment",
      method: "cash",
    },
    {
      expression: phrase(phrases.payment, "UPI"),
      kind: "payment",
      method: "upi",
    },
    { expression: phrase(phrases.payment), kind: "payment", method: null },
    { expression: phrase(phrases.credit), kind: "credit", method: null },
    {
      expression: phrase(phrases.cashSale + " {amount}"),
      kind: "sale",
      method: "cash",
    },
    {
      expression: phrase(phrases.cashExpense + " {amount}"),
      kind: "expense",
      method: "cash",
    },
  ];
  const names = new Map(
    Object.entries(phrases.names).map(([native, latin]) => [
      normalize(native),
      latin,
    ]),
  );
  return {
    locale,
    names,
    numbers,
    rules,
    collections: normalize(phrases.collections),
  };
});

export function regionalIntent(
  transcript: string,
  language?: string,
): Intent | undefined {
  const text = normalize(transcript);
  for (const grammar of grammars) {
    if (language && grammar.locale !== language) continue;
    if (text === grammar.collections)
      return { intent: "query", query: "collected-today" };
    if (/[?؟]\s*$/u.test(transcript)) continue;
    for (const rule of grammar.rules) {
      const fields = rule.expression.exec(text)?.groups;
      if (!fields) continue;
      let paise: number | null = null;
      try {
        paise = parseMoney(grammar.numbers.get(fields.amount) ?? fields.amount);
      } catch {
        /* Ask for a valid amount at review. */
      }
      const customerName = fields.name
        ? (grammar.names.get(fields.name) ?? fields.name)
        : null;
      return {
        intent: "record",
        by: "rules",
        customerName,
        date: null,
        statedBalance: null,
        entries: [{ kind: rule.kind, paise, method: rule.method }],
      };
    }
  }
}
