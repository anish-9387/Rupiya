"use client";
import { useState, useEffect, useRef } from "react";
import { Mic, Square, Volume2, Keyboard, Check } from "lucide-react";
import {
  labels,
  parseMoney,
  rupees,
  type Book,
  type Proposal,
  type Review,
  type Entry,
} from "../../shared/ledger";
import { api, description, errorMessage, type Settings } from "./client";
type Recognition = {
  lang: string;
  interimResults: boolean;
  start(): void;
  abort(): void;
  onresult:
    | ((e: {
        results: {
          [index: number]: {
            [index: number]: { transcript: string; confidence: number };
          };
        };
      }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const example =
  "Ayush ka 500 rupaye baaki tha, aaj 200 UPI se diya aur 100 ka samaan udhaar le gaya.";
const key = "rupiya-draft";
export function Voice({
  book,
  onSave,
  go,
  settings,
}: {
  book: Book;
  onSave: (b: Book) => void;
  go: (page: string, id?: string) => void;
  settings: Settings;
}) {
  const [text, setText] = useState(""),
    [review, setReview] = useState<Review | null>(null),
    [status, setStatus] = useState("Draft"),
    [error, setError] = useState(""),
    [manual, setManual] = useState(false);
  const [person, setPerson] = useState(""),
    [kind, setKind] = useState<Entry["kind"]>("payment"),
    [amount, setAmount] = useState(""),
    [method, setMethod] = useState<"cash" | "upi">("cash");
  const [supported, support] = useState(false),
    [confidence, setConfidence] = useState<number | null>(null),
    [busy, setBusy] = useState(false);
  const rec = useRef<Recognition | null>(null),
    mounted = useRef(true);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    mounted.current = true;
    const w = window as SpeechWindow;
    support(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (saved) {
        setText(saved.text);
        if (saved.form) {
          setManual(true);
          setPerson(saved.form.person);
          setKind(saved.form.kind);
          setMethod(saved.form.method);
          setAmount(saved.form.amount);
        }
        if (saved.proposal) {
          setReview({ proposal: saved.proposal });
          setStatus("Awaiting confirmation");
        }
      }
    } catch {}
    setHydrated(true);
    return () => {
      mounted.current = false;
      if (rec.current) {
        rec.current.onresult = null;
        rec.current.abort();
      }
      window.speechSynthesis?.cancel();
    };
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const proposal =
      review && "proposal" in review ? review.proposal : undefined;
    const form = manual ? { person, kind, method, amount } : undefined;
    try {
      if (text || proposal || form)
        sessionStorage.setItem(key, JSON.stringify({ text, proposal, form }));
      else sessionStorage.removeItem(key);
    } catch {}
  }, [hydrated, text, review, manual, person, kind, method, amount]);
  function edit(value: string) {
    window.speechSynthesis?.cancel();
    setText(value);
    setReview(null);
    setError("");
    setStatus("Draft");
  }
  function speak(message: string, after: string) {
    const synth = window.speechSynthesis;
    if (!synth) {
      setStatus(after);
      return;
    }
    const available=synth.getVoices(), locale=settings.language.toLowerCase();
    const voice=available.find(v=>v.lang.toLowerCase()===locale)??available.find(v=>v.lang.toLowerCase().split("-")[0]===locale.split("-")[0]);
    if (!voice) {
      setStatus(after);
      setError(
        "No matching read-back voice on this device. Review the text below.",
      );
      return;
    }
    synth.cancel();
    const line = new SpeechSynthesisUtterance(message);
    line.voice = voice;
    line.lang = settings.language;
    line.rate = settings.rate;
    line.onend = () => {
      if (mounted.current) setStatus(after);
    };
    line.onerror = (e) => {
      if (
        mounted.current &&
        e.error !== "interrupted" &&
        e.error !== "canceled"
      )
        setStatus(after);
    };
    setStatus("Speaking");
    synth.speak(line);
  }
  function listen() {
    const w = window as SpeechWindow,
      Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    edit(text);
    setManual(false);
    setConfidence(null);
    const r = new Ctor();
    rec.current = r;
    window.speechSynthesis?.cancel();
    r.lang = settings.language;
    r.interimResults = false;
    setError("");
    r.onresult = (e) => {
      edit(e.results[0][0].transcript);
      setConfidence(e.results[0][0].confidence);
    };
    r.onerror = (e) => {
      if (!mounted.current) return;
      setError(
        e.error === "not-allowed"
          ? "Microphone access was denied. Type below or allow access and retry."
          : "Speech capture ended. Type below or try again.",
      );
      setStatus("Draft");
    };
    r.onend = () => {
      if (mounted.current) setStatus((s) => (s === "Listening" ? "Draft" : s));
    };
    try {
      r.start();
      setStatus("Listening");
    } catch {
      setError("Microphone unavailable. Type the transaction below.");
    }
  }
  async function propose(selected?: string) {
    window.speechSynthesis?.cancel();
    setBusy(true);
    setError("");
    setStatus("Processing");
    setReview(null);
    try {
      const transcript = text.trim() || (manual ? "Manual entry" : "");
      const input = manual
        ? {
            entries: [
              {
                kind,
                paise: parseMoney(amount),
                method: kind === "credit" ? null : method,
              },
            ],
            currency: "INR",
            customer: person || null,
          }
        : undefined;
      const result = await api<Review>("proposals", {
        transcript,
        selected,
        manual: input,
      });
      setReview(result);
      const next = "proposal" in result ? "Awaiting confirmation" : "Draft";
      setStatus(next);
      if (settings.readback)
        speak(
          "proposal" in result
            ? description(result.proposal, book.customers)
            : "question" in result
              ? result.question
              : result.answer,
          next,
        );
    } catch (e) {
      setStatus("Failed");
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function confirm(p: Proposal) {
    setBusy(true);
    setError("");
    window.speechSynthesis?.cancel();
    setStatus("Saving");
    try {
      const saved = await api<{ book: Book }>(
        "proposals/" + p.id + "/confirm",
        { confirm: "save" },
      );
      onSave(saved.book);
      setManual(false);
      setPerson("");
      try {
        sessionStorage.removeItem(key);
      } catch {}
      setReview(null);
      setText("");
      setAmount("");
      setStatus("Saved");
      if (settings.readback) speak("Saved to your ledger.", "Saved");
    } catch (e) {
      setStatus(e instanceof TypeError ? "Pending sync" : "Failed");
      setError(
        e instanceof TypeError
          ? "Connection lost. Reconnect and press Confirm and save again to verify this same entry."
          : errorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  }
  function cancel() {
    rec.current?.abort();
    edit("");
    setManual(false);
    setPerson("");
    setAmount("");
    try {
      sessionStorage.removeItem(key);
    } catch {}
  }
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
            ? "Tap the microphone to dictate. Your browser may process audio online."
            : "Speech recognition is unavailable in this browser. Type your words below."}
        </p>
        <div className="actions">
          {supported && (
            <button
              onClick={() =>
                status === "Listening" ? rec.current?.abort() : listen()
              }
            >
              {status === "Listening" ? <Square /> : <Mic />}
              {status === "Listening" ? "Stop listening" : "Start listening"}
            </button>
          )}
          <button
            className="light"
            onClick={() => {
              edit(text);
              setManual(!manual);
            }}
          >
            <Keyboard />
            {manual ? "Use transcript" : "Manual entry"}
          </button>
        </div>
        <label htmlFor="transcript">Transcript</label>
        <textarea
          id="transcript"
          maxLength={2000}
          value={text}
          onChange={(e) => {
            setConfidence(null);
            edit(e.target.value);
          }}
          placeholder="Ramesh ne 300 cash diye."
        />
        {confidence !== null && (
          <small>
            Browser recognition confidence {Math.round(confidence * 100)}%
          </small>
        )}
        {!manual && (
          <button className="text" onClick={() => edit(example)}>
            Use Ayush’s sample transaction
          </button>
        )}
        {manual && (
          <div className="fields" onChange={() => edit(text)}>
            <label>
              Customer
              <select
                value={person}
                onChange={(e) => setPerson(e.target.value)}
              >
                <option value="">No customer</option>
                {book.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.detail}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Type
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as Entry["kind"])}
              >
                {Object.entries(labels).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Rupees
              <input
                value={amount}
                inputMode="decimal"
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            {kind !== "credit" && (
              <label>
                Method
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as "cash" | "upi")}
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                </select>
              </label>
            )}
          </div>
        )}
        <div className="actions">
          <button
            disabled={status === "Listening" || (!manual && !text.trim())}
            onClick={() => propose()}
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
                window.speechSynthesis.cancel();
                setStatus(
                  review && "proposal" in review
                    ? "Awaiting confirmation"
                    : "Draft",
                );
              }}
            >
              Stop speech
            </button>
          )}
        </div>
        {review && (
          <div className="review">
            {"proposal" in review ? (
              <>
                <h3>Confirm ledger entry</h3>
                <p>{description(review.proposal, book.customers)}</p>
                {review.proposal.before !== null && (
                  <small>
                    Previous balance {rupees(review.proposal.before)}
                  </small>
                )}
                <div className="actions">
                  <button onClick={() => confirm(review.proposal)}>
                    <Check />
                    Confirm and save
                  </button>
                  <button
                    className="light"
                    onClick={() =>
                      speak(
                        description(review.proposal, book.customers),
                        "Awaiting confirmation",
                      )
                    }
                  >
                    <Volume2 />
                    Replay
                  </button>
                </div>
              </>
            ) : "question" in review ? (
              <>
                <h3>{review.question}</h3>
                {review.completion && (
                  <label>
                    {review.completion.field === "amount" ? "Rupees" : "Method"}
                    <input
                      aria-label="Missing detail"
                      placeholder={
                        review.completion.field === "amount"
                          ? "Enter rupees"
                          : "cash or upi"
                      }
                      onBlur={(e) => {
                        if (e.target.value.trim() && review.completion)
                          edit(
                            review.completion.prefix +
                              e.target.value.trim() +
                              review.completion.suffix,
                          );
                      }}
                    />
                  </label>
                )}
                {review.choices?.map((c) => (
                  <button
                    className="light"
                    key={c.id}
                    onClick={() => propose(c.id)}
                  >
                    {c.name} · {c.detail}
                  </button>
                ))}
              </>
            ) : (
              <>
                <p>{review.answer}</p>
                <button onClick={() => go(review.view, review.customer)}>
                  Open details
                </button>
              </>
            )}
          </div>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
