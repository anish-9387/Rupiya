/**
 * Adapter over the browser's speech APIs. Screens use these few functions
 * and never touch SpeechRecognition or speechSynthesis directly, so a
 * different engine could replace this file alone.
 *
 * Nothing here claims more than the browser provides: listening is only
 * offered when the API exists, and read-back only uses voices the device
 * actually reports. The browser decides what counts as speech; Rupiya only
 * decides when the merchant has finished, by a pause in new words.
 */
type Alternative = { transcript: string; confidence: number };
type Result = ArrayLike<Alternative> & { isFinal: boolean };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

const engine = () => {
  const w = window as SpeechWindow;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const canListen = () => Boolean(engine());

/** Quiet after the last new word that means the merchant has finished. */
export const PAUSE_TO_FINISH_MS = 2500;
/** A safety stop, so a noisy shop cannot keep the microphone open. */
const LONGEST_MS = 45_000;

export type ListenProblem = "denied" | "silence" | "offline" | "language" | "failed";
const PROBLEMS: Record<string, ListenProblem | null> = {
  "not-allowed": "denied",
  "service-not-allowed": "denied",
  "no-speech": "silence",
  network: "offline",
  "language-not-supported": "language",
  aborted: null, // the merchant stopped it; not a problem
};

export type Listening = {
  /** Finish now and deliver what was heard so far. */
  stop(): void;
  /** Discard everything; no further callbacks fire. */
  cancel(): void;
};

const tidy = (parts: string[]) => parts.join(" ").replace(/\s+/g, " ").trim();

/**
 * Listens across pauses: Hindi sentences often break mid-way ("…baaki tha,
 * aaj 200 UPI se diya…"), so one pause must not end the recording.
 */
export function listen(
  language: string,
  on: {
    /** The words so far, while the merchant is still speaking. */
    partial(transcript: string): void;
    /**
     * The finished words, once. `confidence` is the browser's certainty
     * about the least certain part, 0–1, or null if it gave none.
     */
    heard(transcript: string, confidence: number | null): void;
    problem(problem: ListenProblem): void;
    end(): void;
  },
): Listening | null {
  const Engine = engine();
  if (!Engine) return null;
  const recognition = new Engine();
  recognition.lang = language;
  recognition.continuous = true;
  recognition.interimResults = true;

  let finished: string[] = [];
  let pending: string[] = [];
  let confidence: number | null = null;
  let pause: ReturnType<typeof setTimeout> | undefined;
  const longest = setTimeout(() => recognition.stop(), LONGEST_MS);

  let ended = false;
  let failed = false;
  recognition.onresult = (e) => {
    // Words arriving after the session ended must not overwrite the draft.
    if (ended || failed) return;
    // In continuous mode the list holds the whole session so far.
    finished = [];
    pending = [];
    confidence = null;
    for (const result of Array.from(e.results)) {
      const best = result[0];
      if (!result.isFinal) {
        pending.push(best.transcript);
        continue;
      }
      finished.push(best.transcript);
      // Some browsers report 0 when they have no estimate.
      if (best.confidence > 0)
        confidence = Math.min(confidence ?? 1, best.confidence);
    }
    on.partial(tidy([...finished, ...pending]));
    clearTimeout(pause);
    pause = setTimeout(() => recognition.stop(), PAUSE_TO_FINISH_MS);
  };
  recognition.onerror = (e) => {
    const problem = e.error in PROBLEMS ? PROBLEMS[e.error] : "failed";
    failed = true;
    clearTimeout(pause);
    clearTimeout(longest);
    if (problem) on.problem(problem);
  };
  recognition.onend = () => {
    if (ended) return;
    ended = true;
    clearTimeout(pause);
    clearTimeout(longest);
    // Words still pending when stopped are kept: the merchant reviews them.
    const words = tidy([...finished, ...pending]);
    if (words && !failed) on.heard(words, pending.length ? null : confidence);
    on.end();
  };
  try {
    recognition.start();
  } catch {
    clearTimeout(longest);
    return null;
  }
  return {
    stop: () => recognition.stop(),
    cancel() {
      clearTimeout(pause);
      clearTimeout(longest);
      recognition.onresult = recognition.onerror = recognition.onend = null;
      recognition.abort();
    },
  };
}

const synthesis = () =>
  typeof window === "undefined" ? undefined : window.speechSynthesis;

const voiceLanguages = () => [
  ...new Set((synthesis()?.getVoices() ?? []).map((voice) => voice.lang)),
];

/** Reports the languages this device can speak, now and as voices load. */
export function watchVoiceLanguages(onChange: (languages: string[]) => void) {
  const synth = synthesis();
  const update = () => onChange(voiceLanguages().sort());
  update();
  synth?.addEventListener("voiceschanged", update);
  return () => synth?.removeEventListener("voiceschanged", update);
}

export const sameLanguage = (a: string, b: string) =>
  a.toLowerCase().split(/[-_]/)[0] === b.toLowerCase().split(/[-_]/)[0];

/**
 * The line being spoken. Holding it stops the browser garbage-collecting it
 * before it ends, and tells a finished line apart from one that was cut off.
 */
let speaking: SpeechSynthesisUtterance | null = null;

/**
 * Speaks `text`. `done` runs when speech finishes by itself, not when it is
 * cut short by `hush`. Returns why nothing was spoken, when nothing was.
 * Read-back is a convenience on top of the on-screen text, so a speech
 * engine that misbehaves is reported as unsupported rather than thrown.
 */
export function say(
  text: string,
  { language, rate }: { language: string; rate: number },
  done: () => void,
  failed: () => void = done,
): "speaking" | "no-voice" | "unsupported" {
  const synth = synthesis();
  if (!synth) return "unsupported";
  try {
    const voices = synth.getVoices();
    const voice =
      voices.find((v) => v.lang.toLowerCase() === language.toLowerCase()) ??
      voices.find((v) => sameLanguage(v.lang, language));
    // With no reported voice, the device cannot confirm a matching locale.
    if (!voice) return "no-voice";

    synth.cancel();
    const line = new SpeechSynthesisUtterance(text);
    if (voice) line.voice = voice;
    line.lang = language;
    line.rate = rate;
    const finished = (notify: () => void) => {
      if (speaking !== line) return; // hushed, or replaced by a newer line
      speaking = null;
      notify();
    };
    line.onend = () => finished(done);
    line.onerror = () => finished(failed);
    speaking = line;
    synth.speak(line);
    return "speaking";
  } catch {
    return "unsupported";
  }
}

export function hush() {
  speaking = null;
  synthesis()?.cancel();
}
