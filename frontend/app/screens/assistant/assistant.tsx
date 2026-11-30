"use client";
/**
 * The voice-led recording flow:
 *
 *   listen → transcript → server proposes → read back → confirm → saved
 *
 * The server does all understanding and arithmetic; this screen only moves
 * between states and shows what came back. Nothing is saved until the
 * merchant presses Confirm, and "Saved" is shown only after the server has
 * answered with the stored entries.
 */
import { useEffect, useRef, useState } from "react";
import { Keyboard, Mic, Square } from "lucide-react";
import type {
  Answer,
  Book,
  Confirmation,
  Proposal,
  ProposalRequest,
  Review,
} from "../../../../shared/contracts";
import { reviewSpeech, savedSpeech } from "../../lib/readback";
import { rupees } from "../../../../shared/money";
import { api, errorMessage, isOffline } from "../../lib/api";
import { balanceLabel } from "../../lib/describe";
import type { Settings } from "../../lib/settings";
import {
  canListen,
  hush,
  listen,
  PAUSE_TO_FINISH_MS,
  say,
  type Listening,
  type ListenProblem,
} from "../../lib/speech";
import { spokenLanguage, exampleFor, transcriptFor } from "../../lib/languages";
import type { Go } from "../../lib/navigation";
import {
  clearDraft,
  loadDraft,
  NOTHING_CLARIFIED,
  saveDraft,
  type Clarified,
} from "./draft";
import {
  EMPTY_FORM,
  ManualEntry,
  toManualRequest,
  type ManualFields,
} from "./manual-entry";
import { ReviewCard } from "./review-card";

type Status =
  | "Draft"
  | "Listening"
  | "Processing"
  | "Speaking"
  | "Awaiting confirmation"
  | "Saving"
  | "Saved"
  | "Failed"
  | "Pending sync";

const SLOW_RATE = 0.6;

const LISTEN_PROBLEMS: Record<ListenProblem, string> = {
  denied:
    "Microphone access was denied. Type below, or allow the microphone in your browser and try again.",
  silence: "I could not hear anything. Move closer and try again, or type below.",
  offline:
    "Speech recognition needs a connection in this browser. Type below instead.",
  language: "Your browser cannot recognize this language. Type the words below, or try a different speech service in your browser.",
  failed: "Listening stopped unexpectedly. Try again, or type below.",
};


/** Built from the book the server returned, not from the proposal. */
function savedMessage(proposal: Proposal, book: Book) {
  const customer = book.customers.find((c) => c.id === proposal.customer);
  if (!customer) return "Saved to your ledger.";
  const balance = customer.balance
    ? `${balanceLabel(customer.balance).toLowerCase()} is ${rupees(Math.abs(customer.balance))}`
    : "khata is settled";
  return `Saved. ${customer.name}’s ${balance}.`;
}

export function Assistant({
  book,
  onSaved,
  go,
  settings,
  ai,
}: {
  book: Book;
  onSaved: (book: Book) => void;
  go: Go;
  settings: Settings;
  /** The configured AI interpreter's name, or null when there is none. */
  ai: string | null;
}) {
  const [text, setText] = useState("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [clarified, setClarified] = useState(NOTHING_CLARIFIED);
  const [manual, setManual] = useState<ManualFields | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [status, setStatus] = useState<Status>("Draft");
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [supported, setSupported] = useState(false);
  const [restored, setRestored] = useState(false);
  const listening = useRef<Listening | null>(null);

  useEffect(() => {
    setSupported(canListen());
    const draft = loadDraft();
    if (draft) {
      setText(draft.text);
      setClarified(draft.clarified);
      setManual(draft.manual);
      if (draft.proposal) {
        setReview({ proposal: draft.proposal });
        setStatus("Awaiting confirmation");
      }
    }
    setRestored(true);
    return () => {
      listening.current?.cancel();
      hush();
    };
  }, []);

  const proposal = review && "proposal" in review ? review.proposal : undefined;
  useEffect(() => {
    if (restored) saveDraft({ text, clarified, manual, proposal });
  }, [restored, text, clarified, manual, proposal]);

  /** Any change to the words invalidates what was reviewed or clarified. */
  function startOver() {
    hush();
    setReview(null);
    setClarified(NOTHING_CLARIFIED);
    setSaved("");
    setError("");
    setStatus("Draft");
  }

  function edit(value: string) {
    startOver();
    setText(value);
  }

  function readAloud(message: { text: string; language: string }, then: Status, rate = settings.rate) {
    const outcome = say(message.text, { language: message.language, rate }, () => setStatus(then), () => {
      setStatus(then);
      setError("The device could not play the read-back. Review the displayed details or try another installed voice.");
    });
    setStatus(outcome === "speaking" ? "Speaking" : then);
    if (outcome === "no-voice")
      setError(
        "This device has no read-back voice for the chosen language. Read the details below, or pick another language in Settings.",
      );
    if (outcome === "unsupported")
      setError("Speech playback is unavailable. Review the displayed details.");
  }

  /** Moves to `status`, speaking the message first if read-back is on. */
  function announce(message: { text: string; language: string }, status: Status) {
    if (settings.readback) readAloud(message, status);
    else setStatus(status);
  }

  function startListening() {
    startOver();
    setManual(null);
    setConfidence(null);
    listening.current = listen(settings.listen, {
      // Hindi arrives in Devanagari; show it as Hinglish in Latin letters.
      partial: (words) => setText(transcriptFor(words, settings.listen)),
      heard(heardWords, heardConfidence) {
        const transcript = transcriptFor(heardWords, settings.listen);
        setText(transcript);
        setConfidence(heardConfidence);
        // Proposing is safe to do straight away: it never saves anything.
        if (transcript.trim()) void requestReview({ transcript });
      },
      problem(problem) {
        setError(LISTEN_PROBLEMS[problem]);
        setStatus("Draft");
      },
      end() {
        listening.current = null;
        setStatus((current) => (current === "Listening" ? "Draft" : current));
      },
    });
    if (listening.current) setStatus("Listening");
    else setError("The microphone is unavailable. Type the transaction below.");
  }

  async function requestReview(request: ProposalRequest) {
    hush();
    setBusy(true);
    setError("");
    setSaved("");
    setReview(null);
    setStatus("Processing");
    try {
      const result = await api<Review>("proposals", { ...request, language: spokenLanguage(settings.listen).code });
      setReview(result);
      announce(
        reviewSpeech(result, book, settings.language),
        "proposal" in result ? "Awaiting confirmation" : "Draft",
      );
    } catch (e) {
      setStatus("Failed");
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function reviewDraft(next: Clarified = clarified) {
    setClarified(next);
    if (!manual) return requestReview({ transcript: text.trim(), ...next });
    try {
      return requestReview({
        transcript: text.trim() || "Manual entry",
        manual: toManualRequest(manual),
      });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const answer = (reply: Answer) =>
    reviewDraft({ ...clarified, answers: [...clarified.answers, reply] });
  const choose = (selected: string) => reviewDraft({ ...clarified, selected });

  async function confirm(confirmed: Proposal) {
    hush();
    setBusy(true);
    setError("");
    setStatus("Saving");
    try {
      // The proposal id is the idempotency key, so pressing again after a
      // lost connection verifies the same entry instead of adding another.
      const result = await api<Confirmation>(
        `proposals/${confirmed.id}/confirm`,
        { confirm: "save" },
      );
      onSaved(result.book);
      clearDraft();
      setText("");
      setConfidence(null);
      setManual(null);
      setClarified(NOTHING_CLARIFIED);
      setReview(null);
      const message = savedMessage(confirmed, result.book);
      setSaved(message);
      announce(savedSpeech(confirmed.customer, result.book, message, settings.language), "Saved");
    } catch (e) {
      setStatus(isOffline(e) ? "Pending sync" : "Failed");
      setError(
        isOffline(e)
          ? "Not saved yet: the connection dropped. Reconnect and press Confirm and save again. It will not be entered twice."
          : errorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    listening.current?.cancel();
    listening.current = null;
    edit("");
    setConfidence(null);
    setManual(null);
    clearDraft();
  }

  const isListening = status === "Listening";
  const example = exampleFor(settings.listen);
  return (
    <section className="panel assistant">
      <div className="sectionhead">
        <h2>Record or ask</h2>
        <span className="pill" role="status">
          {status}
        </span>
      </div>
      <fieldset disabled={busy}>
        <p>
          {supported
            ? `Tap the microphone and speak in ${spokenLanguage(settings.listen).label}; change this in Settings. The microphone is used only to turn your words into text. Your browser may send the audio to its speech service; Rupiya never receives or stores a recording.`
            : "This browser cannot listen. Type your words below instead; everything else works the same."}
        </p>
        {ai && <small>Groq can interpret submitted phrases outside the built-in rules.</small>}
        <div className="actions">
          {supported && (
            <button
              className="mic"
              aria-pressed={isListening}
              onClick={() =>
                isListening ? listening.current?.stop() : startListening()
              }
            >
              {isListening ? <Square /> : <Mic />}
              {isListening ? "I’m done" : "Start listening"}
            </button>
          )}
          <button
            className="light"
            onClick={() => {
              startOver();
              setManual(manual ? null : EMPTY_FORM);
            }}
          >
            <Keyboard />
            {manual ? "Use my words instead" : "Manual entry"}
          </button>
        </div>

        <label htmlFor="transcript">
          {manual ? "Note (optional)" : "Your words"}
        </label>
        {isListening && (
          <small role="status">
            Listening. Speak the whole sentence; short pauses are fine. When
            you stop for {PAUSE_TO_FINISH_MS / 1000} seconds, or press I’m
            done, Rupiya reviews it.
          </small>
        )}
        <textarea
          id="transcript"
          dir="auto"
          lang={settings.listen}
          maxLength={2000}
          readOnly={isListening}
          value={text}
          onChange={(e) => {
            setConfidence(null);
            edit(e.target.value);
          }}
          placeholder={example}
        />
        {confidence !== null && (
          <small>
            Your browser is {Math.round(confidence * 100)}% sure it heard these
            words. Correct them here if they are wrong.
          </small>
        )}
        {!manual && (
          <button className="text" onClick={() => edit(example)}>
            Use Ayush’s sample transaction
          </button>
        )}
        {manual && (
          <ManualEntry
            value={manual}
            customers={book.customers}
            onChange={(next) => {
              startOver();
              setManual(next);
            }}
          />
        )}

        <div className="actions">
          <button
            disabled={isListening || (!manual && !text.trim())}
            onClick={() => reviewDraft()}
          >
            Review details
          </button>
          <button className="light" onClick={cancel}>
            Cancel draft
          </button>
          {status === "Speaking" && (
            <button
              className="light"
              onClick={() => {
                hush();
                setStatus(
                  proposal ? "Awaiting confirmation" : saved ? "Saved" : "Draft",
                );
              }}
            >
              Stop speech
            </button>
          )}
        </div>

        {review && (
          <ReviewCard
            review={review}
            customers={book.customers}
            onConfirm={confirm}
            onReplay={(pace) =>
              readAloud(
                reviewSpeech(review, book, settings.language),
                "Awaiting confirmation",
                pace === "slow" ? SLOW_RATE : settings.rate,
              )
            }
            onChoose={choose}
            onAnswer={answer}
            onOpen={go}
          />
        )}
        {saved && (
          <p className="saved" role="status">
            {saved}
          </p>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
