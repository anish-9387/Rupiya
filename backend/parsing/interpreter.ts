/**
 * The seam between language understanding and the ledger.
 *
 * An interpreter turns a transcript into an `Intent`: what the merchant
 * seems to want, with every field it could not read left as null. It never
 * sees the ledger and never decides anything about money. Resolving the
 * customer, asking for missing fields and computing balances all happen
 * afterwards in the proposal service, with the same rules whichever
 * interpreter produced the intent.
 *
 * `localParser` is the rule-based default and needs nothing external. When
 * a Groq API key is configured, `withAiFallback` also asks a language
 * model about sentences the rules could not read. Either way the result is
 * an Intent, validated by exactly the same code afterwards.
 */
import type { Kind, Method } from "../../shared/contracts";
import type { SpokenLocale } from "../../shared/spoken-locales";

/** A ledger line as heard. `paise`/`method` are null when not clearly said. */
export type PartialEntry = {
  kind: Kind;
  paise: number | null;
  method: Method | null;
};

/** Which interpreter read the words; shown to the merchant on the proposal. */
export type InterpretedBy = "rules" | "ai";

export type RecordIntent = {
  intent: "record";
  by: InterpretedBy;
  /** The customer name as spoken, not yet matched to anyone. */
  customerName: string | null;
  entries: PartialEntry[];
  /** "500 baaki tha": what the merchant believes was owed beforehand. */
  statedBalance: number | null;
  date: "today" | "yesterday" | null;
};

export type QueryIntent =
  | { intent: "query"; query: "collected-today" | "who-owes" | "reconcile" }
  | { intent: "query"; query: "khata"; customerName: string };

export type UnclearIntent = {
  intent: "unclear";
  /** Words that were not understood, to show the merchant what to fix. */
  unknown: string[];
  /** Set when the AI interpreter should have been asked but failed. */
  reason?: "ai-unavailable";
};

export type Intent = RecordIntent | QueryIntent | UnclearIntent;

export interface Interpreter {
  /** Shown to the merchant so they know what read their words. */
  readonly name: string;
  /** True when transcripts may be sent to an external AI service. */
  readonly usesAi: boolean;
  interpret(transcript: string, language?: SpokenLocale): Intent | Promise<Intent>;
}
