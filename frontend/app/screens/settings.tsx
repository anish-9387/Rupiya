import { useEffect, useState } from "react";
import { DELETE_PHRASE } from "../../../shared/contracts";
import { api, errorMessage } from "../lib/api";
import { download } from "../lib/browser";
import { SPOKEN_LANGUAGES, understandingGap } from "../lib/languages";
import type { Settings as Preferences } from "../lib/settings";
import { canListen, watchVoiceLanguages } from "../lib/speech";

export function Settings({
  settings,
  ai,
  onChange,
  onDeleted,
}: {
  settings: Preferences;
  /** The configured AI interpreter's name, or null when there is none. */
  ai: string | null;
  onChange: (next: Preferences) => void;
  /** Called after the demo's data is gone, to open a fresh one. */
  onDeleted: () => void;
}) {
  const [voices, setVoices] = useState<string[]>([]);
  const [listens, setListens] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    setListens(canListen());
    return watchVoiceLanguages(setVoices);
  }, []);

  const set = (change: Partial<Preferences>) =>
    onChange({ ...settings, ...change });
  const attempt = (action: () => Promise<void>) => async () => {
    setError("");
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const exportData = attempt(async () =>
    download(
      "rupiya-demo.json",
      JSON.stringify(await api("export"), null, 2),
      "application/json",
    ),
  );
  const deleteData = attempt(async () => {
    await api("data", { confirm: typed }, "DELETE");
    setTyped("");
    onDeleted();
  });

  // Only languages this device reports a voice for are offered.
  const languages = [...new Set([settings.language, ...voices])];
  const canSpeak = voices.includes(settings.language);

  const gap = understandingGap(settings.listen, ai);

  return (
    <section className="panel">
      <h2>Speech and display</h2>
      <label>
        Language you speak
        <select
          value={settings.listen}
          onChange={(e) => set({ listen: e.target.value })}
        >
          {SPOKEN_LANGUAGES.map((language) => (
            <option key={language.code} value={language.code}>
              {language.label}
              {!language.rules && !ai ? " (needs AI interpreter)" : ""}
            </option>
          ))}
        </select>
      </label>
      <small>
        {listens
          ? "Your browser turns speech into text, and how well it follows a language or accent depends on the browser. Rupiya cannot check this in advance. You can always correct the words before reviewing."
          : "This browser cannot listen, so the assistant uses typing."}
      </small>
      {gap && <p className="notice">{gap}</p>}
      <label>
        Read-back voice
        <select
          value={settings.language}
          onChange={(e) => set({ language: e.target.value })}
        >
          {languages.map((language) => (
            <option key={language}>{language}</option>
          ))}
        </select>
      </label>
      <small>
        {voices.length
          ? "Voices installed on this device. Proposals are read back in English. "
          : "This device reports no read-back voices. "}
        {voices.length > 0 &&
          !canSpeak &&
          `There is no installed voice for ${settings.language}, so read-back is off until you pick one from the list.`}
      </small>
      <label>
        Speech speed
        <select
          value={settings.rate}
          onChange={(e) => set({ rate: Number(e.target.value) })}
        >
          <option value={0.7}>Slow</option>
          <option value={0.9}>Steady</option>
          <option value={1.1}>Fast</option>
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={settings.large}
          onChange={(e) => set({ large: e.target.checked })}
        />{" "}
        Larger text
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={settings.readback}
          onChange={(e) => set({ readback: e.target.checked })}
        />{" "}
        Speak proposals aloud
      </label>
      <small>
        Turn this off in a busy shop if you would rather customers did not
        overhear names and amounts.
      </small>

      <hr />
      <h2>How Rupiya understands you</h2>
      <p>
        Built-in phrase rules on this server read Hindi (Devanagari or Roman
        letters) and English. They ask when unsure and never guess.
      </p>
      {ai ? (
        <p>
          AI interpreter: <b>{ai}</b>. When the built-in rules cannot read a
          sentence, for example in Tamil or Bengali, the words you submit are
          sent to Groq to be interpreted. Only the submitted words go to Groq.
          No separate ledger records are sent with them. Every proposal it makes
          is checked and needs your confirmation like any other.
        </p>
      ) : (
        <p>
          AI interpreter: <b>not configured</b>. Your words never leave this
          server. Whoever runs Rupiya can enable it by setting GROQ_API_KEY.
        </p>
      )}
      <p>
        Balances are always calculated by the ledger, never by an interpreter.
      </p>

      <hr />
      <h2>Privacy and demo data</h2>
      <p>
        This is a demo shop with sample data, tied to this browser. Audio never
        reaches Rupiya. The words you submit are stored with each proposal so
        there is a record of what was said, and they are included in your
        export.
      </p>
      <button className="light" onClick={exportData}>
        Export my demo
      </button>
      <details>
        <summary>Delete my demo ledger</summary>
        <label>
          Type “{DELETE_PHRASE}” to remove all your records
          <input value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
        <button disabled={typed !== DELETE_PHRASE} onClick={deleteData}>
          Delete and open a fresh demo
        </button>
      </details>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
