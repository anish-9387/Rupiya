/**
 * A deterministic phrase parser for Hindi (in Devanagari or Roman letters)
 * and simple English shop talk. It is a fixed set of rules, not a language
 * model. Devanagari is first converted to Roman spellings by ./devanagari.
 *
 * How it reads a sentence:
 *   1. Tokenise: lower-case, fold the spellings speech-to-text produces
 *      ("dia" → "diya", "udhar" → "udhaar"), turn "3 sau" into 300, drop
 *      currency words and fillers, collapse stuttered repeats.
 *   2. Try the fixed question phrases ("aaj kitna paisa aaya").
 *   3. Otherwise cut the sentence into clauses, at "aur"/commas and after
 *      each Hindi verb group, since Hindi clauses end with their verb.
 *   4. Take the customer name from the words before "ne/ka/ko/paid".
 *   5. Read each clause as a payment, a credit sale, a counter sale or
 *      expense, or a statement of the previous balance.
 *
 * Safety comes from a closed vocabulary: a clause containing any word the
 * parser does not know makes the whole sentence "unclear", so a negation or
 * an unexpected verb can never be read as a payment. The unknown words are
 * reported back so the merchant can see what to correct. A recognised clause
 * with a missing or hedged amount keeps what was understood and leaves that
 * one field null for the merchant to supply.
 */
import type { Method } from "../../shared/contracts";
import { parseMoney } from "../../shared/money";
import { romanize } from "../../shared/devanagari";
import { regionalIntent } from "./regional-parser";
import type {
  Intent,
  Interpreter,
  PartialEntry,
  QueryIntent,
  RecordIntent,
} from "./interpreter";

const words = (list: string) => new Set(list.split(" "));
const BREAK = "|";

const CURRENCY = words(
  "rupaye rupay rupaiye rupaiya rupiye rupiya rupya rupye rupe ruppe rupee rupees rs inr",
);
const FILLER = words("umm um uh haan han ji bhai bhaiya accha acha toh please");
const TODAY = words("aaj today");
const YESTERDAY = words("kal yesterday");

const CASH = words("cash nakad nagad");
const UPI = words("upi");
/** Words that make a number approximate: the amount must be asked for. */
const HEDGE = words(
  "around about approx approximately lagbhag kareeb karib shayad kuch",
);
/** Spelled-out numbers are recognised but not trusted: ask for digits. */
const NUMBER_WORD = words(
  "ek do teen chaar char paanch panch chhe saat aath nau das bees tees chalis pachas sau hazaar hazar dedh dhai sava saadhe " +
    "one two three four five six seven eight nine ten twenty thirty forty fifty hundred thousand",
);
const BALANCE = words("baaki baki bakaya");
const UDHAAR = words("udhaar udhar credit");
const TOOK = words("liya liye li le");
const GAVE = words("diya diye di de paid gave jama");
const SALE = words("sale bikri");
const EXPENSE = words("expense kharcha kharch");
/** A Hindi clause ends with a run of these. */
const VERB_END = words(
  "diya diye di liya liye li gaya gayi gaye tha thi the hai hain kiya kiye karaya karaye",
);
const GLUE = words("se ka ki ke ko ne mein me of by in for samaan saman maal");
/** Words that end a customer's name: "<name> ne …", "<name> paid …". */
const NAME_END = words("ne ka ki ke ko paid gave");

const VOCABULARY = new Set(
  [CASH, UPI, HEDGE, NUMBER_WORD, BALANCE, UDHAAR, TOOK, GAVE, SALE, EXPENSE]
    .concat([VERB_END, GLUE, NAME_END, TODAY, YESTERDAY])
    .flatMap((set) => [...set]),
);

/**
 * How browsers' speech-to-text commonly spells Hinglish words, mapped to
 * the one spelling the rules below use. Only unambiguous variants belong
 * here: a spelling that could also be another word must stay unknown.
 */
const SPELLINGS: Record<string, string> = {
  dia: "diya",
  die: "diye",
  diyen: "diye",
  lia: "liya",
  gya: "gaya",
  gyi: "gayi",
  thaa: "tha",
  udar: "udhaar",
  udaar: "udhaar",
  udhhar: "udhaar",
  udhari: "udhaar",
  udhaari: "udhaar",
  bakki: "baaki",
  baqi: "baaki",
  baaqi: "baaki",
  baakee: "baaki",
  samman: "samaan",
  nakd: "nakad",
  aj: "aaj",
  pesa: "paisa",
  paysa: "paisa",
  pese: "paise",
  hissab: "hisaab",
  bataao: "batao",
};

/** "3 sau" → 300, "1.5 lakh" → 150000. Spelled-out digits are not accepted. */
const MULTIPLIERS: Record<string, number> = {
  sau: 100,
  hundred: 100,
  hazaar: 1000,
  hazar: 1000,
  hajar: 1000,
  thousand: 1000,
  lakh: 100000,
  lac: 100000,
};

const isNumber = (token: string) => /^\d+(?:\.\d+)?$/.test(token);
const isNameWord = (token: string) =>
  /^\p{L}+$/u.test(token) && !VOCABULARY.has(token);
const has = (clause: string[], set: Set<string>) =>
  clause.some((token) => set.has(token));

/** Multiplies a digit amount exactly, in paise, and writes it back as rupees. */
function scale(amount: string, by: number) {
  try {
    const paise = parseMoney(amount) * by;
    const fraction = paise % 100;
    const rupees = (paise - fraction) / 100;
    return fraction
      ? `${rupees}.${String(fraction).padStart(2, "0")}`
      : `${rupees}`;
  } catch {
    return amount; // left for the amount check to reject
  }
}

function applyMultipliers(tokens: string[]) {
  const out: string[] = [];
  for (const token of tokens) {
    const previous = out[out.length - 1];
    if (token in MULTIPLIERS && previous !== undefined && isNumber(previous))
      out[out.length - 1] = scale(previous, MULTIPLIERS[token]);
    else out.push(token);
  }
  return out;
}

function tokenize(text: string) {
  const tokens = text
    .toLowerCase()
    .replace(/(?<=\d),(?=\d{2,3}\b)/g, "") // 1,200 and 1,00,000
    .replace(/₹|\brs\.?(?=\s*\d)/g, " ")
    .replace(/\bu\.? ?p\.? ?i\b\.?/g, " upi ") // "U P I", "u.p.i."
    .replace(/[,;]|\b(?:aur|and|phir)\b/g, ` ${BREAK} `)
    .replace(/[^\p{L}\p{N}.|\s]/gu, " ")
    .split(/\s+/)
    .map((token) => token.replace(/^\.+|\.+$/g, "")) // keep 120.50, drop "diye."
    .map((token) => SPELLINGS[token] ?? token)
    .filter((token) => token && !CURRENCY.has(token) && !FILLER.has(token));
  return applyMultipliers(tokens).filter(
    (token, i, all) => token === BREAK || token !== all[i - 1],
  );
}

const QUESTIONS: [RegExp, (name: string) => QueryIntent][] = [
  [
    /^aaj (?:kitna|kitne) (?:paisa|paise) (?:aaya|aaye|aya|aye)(?: hai)?$/,
    () => ({ intent: "query", query: "collected-today" }),
  ],
  [
    /^(?:kiska|kiske|kinka|kis ka) (?:paisa|paise|udhaar|udhar) (?:baaki|baki) hai$/,
    () => ({ intent: "query", query: "who-owes" }),
  ],
  [
    /^(?:aaj ka )?(?:upi )?statement match (?:karo|kar do|kijiye)$/,
    () => ({ intent: "query", query: "reconcile" }),
  ],
  [
    /^(.+?) (?:ka|ki|ke) (?:poora |pura )?(?:hisaab|hisab|khata) (?:batao|dikhao|bata do|dikha do)$/,
    (customerName) => ({ intent: "query", query: "khata", customerName }),
  ],
];

function readQuestion(phrase: string): QueryIntent | null {
  for (const [pattern, intent] of QUESTIONS) {
    const match = phrase.match(pattern);
    if (match) return intent(match[1]);
  }
  return null;
}

function clauses(tokens: string[]) {
  const all: string[][] = [[]];
  for (const token of tokens) {
    const current = all[all.length - 1];
    const verbEnded =
      current.length > 0 &&
      VERB_END.has(current[current.length - 1]) &&
      !VERB_END.has(token);
    if (token === BREAK) all.push([]);
    else if (verbEnded) all.push([token]);
    else current.push(token);
  }
  return all.filter((clause) => clause.length);
}

type Subject = { name: string | null; marker: string | null; rest: string[] };

/** Splits "<name> ne <rest>". A clause without a leading name has none. */
function subject(clause: string[]): Subject {
  const end = clause.findIndex((token) => NAME_END.has(token));
  const name = clause.slice(0, Math.max(end, 0));
  if (end < 1 || end > 4 || !name.every(isNameWord))
    return { name: null, marker: null, rest: clause };
  const marker = clause[end];
  // "paid"/"gave" end the name and are also the verb, so they stay.
  const rest = GAVE.has(marker) ? clause.slice(end) : clause.slice(end + 1);
  return { name: name.join(" "), marker, rest };
}

function amount(clause: string[]) {
  const numbers = clause.filter(isNumber);
  if (numbers.length !== 1 || has(clause, HEDGE) || has(clause, NUMBER_WORD))
    return null;
  try {
    return parseMoney(numbers[0]);
  } catch {
    return null;
  }
}

function method(clause: string[]): Method | null {
  const cash = has(clause, CASH);
  const upi = has(clause, UPI);
  return cash === upi ? null : cash ? "cash" : "upi";
}

type Clause = PartialEntry | { statedBalance: number | null };

/** Returns null when the clause cannot be read safely. */
function readClause(clause: string[], marker: string | null): Clause | null {
  if (!clause.every((token) => isNumber(token) || VOCABULARY.has(token)))
    return null;
  const paise = amount(clause);
  const paidBy = method(clause);
  const mentionsMethod = has(clause, CASH) || has(clause, UPI);
  const took = has(clause, TOOK);
  const gave = has(clause, GAVE);
  const owner = marker === null || ["ka", "ki", "ke"].includes(marker);
  const actor = marker === null || marker === "ne" || GAVE.has(marker);

  if (has(clause, BALANCE))
    return owner && !took && !gave && !mentionsMethod
      ? { statedBalance: paise }
      : null;

  const sale = has(clause, SALE);
  const expense = has(clause, EXPENSE);
  if (sale || expense)
    return sale !== expense && marker === null && !has(clause, UDHAAR)
      ? { kind: sale ? "sale" : "expense", paise, method: paidBy }
      : null;

  if (has(clause, UDHAAR)) {
    // "<name> ne udhaar liya" or "<name> ko udhaar diya". Anything else,
    // such as repaying udhaar, has an unclear direction and is not guessed.
    const customerTook = took && !gave && actor;
    const shopGave = gave && !took && marker === "ko";
    return (customerTook || shopGave) && !mentionsMethod
      ? { kind: "credit", paise, method: null }
      : null;
  }

  return gave && !took && actor
    ? { kind: "payment", paise, method: paidBy }
    : null;
}

function readRecord(tokens: string[]): RecordIntent | null {
  const today = has(tokens, TODAY);
  const yesterday = has(tokens, YESTERDAY);
  if (today && yesterday) return null;

  const parts = clauses(
    tokens.filter((token) => !TODAY.has(token) && !YESTERDAY.has(token)),
  ).map(subject);
  const customerName = parts[0]?.name ?? null;
  // One proposal is about one customer.
  if (parts.some((part, i) => i > 0 && part.name && part.name !== customerName))
    return null;

  const entries: PartialEntry[] = [];
  const balances: (number | null)[] = [];
  for (const part of parts) {
    const clause = readClause(part.rest, part.marker);
    if (!clause) return null;
    if ("statedBalance" in clause) balances.push(clause.statedBalance);
    else entries.push(clause);
  }
  if (!entries.length || entries.length > 8 || balances.length > 1)
    return null;

  return {
    intent: "record",
    by: "rules",
    customerName,
    entries,
    statedBalance: balances[0] ?? null,
    date: yesterday ? "yesterday" : today ? "today" : null,
  };
}

/** Words outside the vocabulary, other than the customer names. */
function unknownWords(tokens: string[]) {
  const rest = clauses(tokens).flatMap((clause) => subject(clause).rest);
  return [...new Set(rest.filter((t) => !isNumber(t) && !VOCABULARY.has(t)))];
}

export const localParser: Interpreter = {
  name: "Rupiya’s built-in phrase rules",
  usesAi: false,
  interpret(transcript, language): Intent {
    const regional = regionalIntent(transcript, language);
    if (regional) return regional;
    if (language && language !== "hi-IN" && language !== "en-IN" && /[^\x00-\x7f]/u.test(transcript))
      return { intent: "unclear", unknown: [] };
    const { text, origins } = romanize(transcript);
    const tokens = tokenize(text);
    const phrase = tokens.filter((token) => token !== BREAK).join(" ");
    return (
      readQuestion(phrase) ??
      readRecord(tokens) ?? {
        intent: "unclear",
        // Quote the merchant's own word, in the script they saw it in.
        unknown: unknownWords(tokens).map((t) => origins.get(t) ?? t),
      }
    );
  },
};
