import type { Intent } from "./interpreter";
import { regionalPhrases } from "../../shared/regional-phrases";

const gujaratiRupees: Record<string, number> = {
  ...regionalPhrases["gu-IN"].numbers,
  દોઢસો: 150,
  અઢીસો: 250,
  ચારસો: 400,
  છસો: 600,
  સાતસો: 700,
  આઠસો: 800,
  નવસો: 900,
};

export const gujaratiNumberGuide = Object.entries(gujaratiRupees)
  .map(([word, value]) => word + " = " + value)
  .join(", ");

// A disagreement is a reason to ask again. A matched word might itself
// be part of a longer amount, so it must never replace the model's figure.
export function checkSpokenAmount(intent: Intent, transcript: string): Intent {
  if (
    intent.intent !== "record" ||
    intent.entries.length !== 1 ||
    intent.statedBalance !== null
  )
    return intent;
  const amounts = [
    ...transcript.normalize("NFC").matchAll(/([\p{L}\p{M}]+)\s+રૂપિયા/gu),
  ];
  if (amounts.length !== 1) return intent;
  const expected = gujaratiRupees[amounts[0][1]];
  const entry = intent.entries[0];
  if (expected === undefined || entry.paise === expected * 100) return intent;
  return { ...intent, entries: [{ ...entry, paise: null }] };
}
