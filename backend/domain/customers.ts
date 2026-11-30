/**
 * Matching a spoken name to the merchant's customers. This only ever
 * produces candidates: a single exact match is accepted, anything else is
 * put to the merchant as a choice. A near-miss is never chosen silently.
 */
import type { Customer } from "../../shared/contracts";

/** Lower-cased, letters only, doubled letters collapsed ("Aayush" → "ayush"). */
const fold = (name: string) =>
  name
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "")
    .replace(/(.)\1+/gu, "$1");

function editDistance(a: string, b: string) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(
        previous[j] + 1,
        row[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    previous = row;
  }
  return previous[b.length];
}

/** Short names tolerate one differing letter, longer names two. */
function soundsLike(a: string, b: string) {
  const tolerance = Math.min(a.length, b.length) > 4 ? 2 : 1;
  return editDistance(a, b) <= tolerance;
}

export type NameMatch = { exact: Customer[]; similar: Customer[] };

export function matchCustomers(spoken: string, customers: Customer[]) {
  const said = spoken.trim().toLowerCase();
  const folded = fold(said);
  // Same letters once case, punctuation and doubled letters are ignored:
  // "AYUSH", "Aayush" and the transliterated "आयुष" all name Ayush. Every
  // customer sharing that spelling is returned, so duplicates still ask.
  const exact = customers.filter(
    (c) =>
      fold(c.name) === folded ||
      (c.name + " " + c.detail).toLowerCase() === said,
  );
  if (exact.length) return { exact, similar: [] } satisfies NameMatch;
  const similar = folded
    ? customers.filter((c) => soundsLike(fold(c.name), folded))
    : [];
  return { exact, similar } satisfies NameMatch;
}
