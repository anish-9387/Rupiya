/**
 * Keeps an unfinished draft across a reload of this tab. A draft is only
 * ever local text and a proposal id: restoring it never saves anything, the
 * merchant still has to confirm.
 */
import type { Answer, Proposal } from "../../../../shared/contracts";
import type { ManualFields } from "./manual-entry";

/** The merchant's replies to clarifying questions about the transcript. */
export type Clarified = { selected?: string; answers: Answer[] };
export const NOTHING_CLARIFIED: Clarified = { answers: [] };

export type SavedDraft = {
  text: string;
  clarified: Clarified;
  manual: ManualFields | null;
  proposal?: Proposal;
};

const KEY = "rupiya-draft";

export function loadDraft(): SavedDraft | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return saved && typeof saved.text === "string"
      ? {
          text: saved.text,
          clarified: saved.clarified ?? NOTHING_CLARIFIED,
          manual: saved.manual ?? null,
          proposal: saved.proposal,
        }
      : null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: SavedDraft) {
  const empty = !draft.text && !draft.manual && !draft.proposal;
  try {
    if (empty) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {}
}

export function clearDraft() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}
