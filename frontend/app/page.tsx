"use client";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Mic,
  Users,
  BookOpen,
  Layers,
  FileText,
  Settings as Gear,
  Store,
  Wallet,
  Coins,
  ShoppingBag,
  Notebook,
  Menu,
  X,
  CalendarDays,
  Activity as Pulse,
  AudioLines,
} from "lucide-react";
import { rupees, type Book } from "../../shared/ledger";
import { api, defaults, download, errorMessage, type Settings } from "./client";
import { Voice } from "./voice";
import { Directory, History, Reconciliation, Reports, Rows } from "./records";
const nav = [
  ["home", "Overview", LayoutDashboard],
  ["assistant", "Voice assistant", Mic],
  ["customers", "Customers", Users],
  ["transactions", "Transactions", BookOpen],
  ["reconciliation", "Reconciliation", Layers],
  ["reports", "Reminders & reports", FileText],
  ["settings", "Settings", Gear],
] as const;
const metrics = [
  ["sales", "Today’s sales", ShoppingBag],
  ["collections", "Money collected", Wallet],
  ["expenses", "Today’s expenses", Coins],
  ["outstanding", "Outstanding credit", Notebook],
] as const;
const titles: Record<string, string> = {
  home: "Shop overview",
  assistant: "Voice assistant",
  customers: "Customers",
  transactions: "Transactions",
  reconciliation: "Reconciliation",
  reports: "Reminders & reports",
  settings: "Settings",
  khata: "Customer khata",
};
export default function Page() {
  const [page, setPage] = useState("home"),
    [book, setBook] = useState<Book | null>(null),
    [error, setError] = useState(""),
    [menu, setMenu] = useState(false),
    [customer, setCustomer] = useState(""),
    [settings, setSettings] = useState<Settings>(defaults),
    [voices, setVoices] = useState<string[]>([]),
    [deleteText, setDeletionText] = useState("");
  async function init() {
    try {
      setError("");
      await api("session", {});
      setBook(await api<Book>("book"));
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  useEffect(() => {
    void init();
    try {
      setSettings({
        ...defaults,
        ...JSON.parse(localStorage.getItem("rupiya-settings") ?? "{}"),
      });
    } catch {}
    const synth = window.speechSynthesis;
    const update = () =>
      setVoices(
        [...new Set((synth?.getVoices() ?? []).map((v) => v.lang))].sort(),
      );
    update();
    synth?.addEventListener("voiceschanged", update);
    return () => synth?.removeEventListener("voiceschanged", update);
  }, []);
  function prefs(next: Settings) {
    setSettings(next);
    try {
      localStorage.setItem("rupiya-settings", JSON.stringify(next));
    } catch {}
  }
  function go(next: string, id?: string) {
    setPage(next);
    setMenu(false);
    setError("");
    if (id) setCustomer(id);
    window.scrollTo(0, 0);
  }
  const person = book?.customers.find((c) => c.id === customer),
    due =
      book?.customers
        .filter((c) => c.balance > 0)
        .sort((a, b) => b.balance - a.balance) ?? [];
  return (
    <div className={"shell " + (settings.large ? "large" : "")}>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="mobile">
        <button
          aria-label="Open navigation"
          className="light"
          onClick={() => setMenu(true)}
        >
          <Menu />
        </button>
        <b>Rupiya</b>
        <span>Demo shop</span>
      </header>
      {menu && (
        <button
          className="overlay"
          aria-label="Close menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "shown" : ""}>
        <div className="brand">
          <span>₹</span>Rupiya
          <button
            aria-label="Close navigation"
            className="close"
            onClick={() => setMenu(false)}
          >
            <X />
          </button>
        </div>
        <small className="navtitle">WORKSPACE</small>
        <nav>
          {nav.map(([id, title, Icon]) => (
            <button
              key={id}
              className={
                page === id || (page === "khata" && id === "customers")
                  ? "active"
                  : ""
              }
              onClick={() => go(id)}
            >
              <Icon />
              {title}
            </button>
          ))}
        </nav>
        <div className="shop">
          <Store />
          <div>
            <b>Demo shop</b>
            <small>Merchant account</small>
          </div>
        </div>
      </aside>
      <main id="content">
        <header className="topbar">
          <span>
            Workspace <i>/</i> {titles[page]}
          </span>
          <span className="demo">Demo workspace</span>
        </header>
        <div className="content">
          <div className="heading">
            <h1>{titles[page]}</h1>
            {page === "home" && <p>Your earnings, in your own words.</p>}
          </div>
          {error && (
            <div role="alert">
              {error}{" "}
              <button className="text" onClick={init}>
                Retry loading ledger
              </button>
            </div>
          )}
          {!book && !error && <p role="status">Opening your demo ledger…</p>}
          {book && page === "home" && (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <div className="hero-label">
                    <AudioLines size={18} /> Voice assistant
                  </div>
                  <h2>Speak to your khata.</h2>
                  <p>Record a sale, log a payment, or ask who owes you.</p>
                  <button onClick={() => go("assistant")}>
                    <Mic size={18} /> Open voice assistant
                  </button>
                </div>
                <div className="waves" aria-hidden="true">
                  {Array.from({ length: 45 }, (_, i) => (
                    <i
                      key={i}
                      style={{
                        height:
                          10 +
                          Math.abs(Math.sin(i * 0.76) * Math.cos(i * 0.16)) *
                            92 +
                          "%",
                      }}
                    />
                  ))}
                </div>
              </section>
              <div className="sectionhead">
                <h2>Ledger at a glance</h2>
                <span className="date">
                  <CalendarDays />
                  {new Intl.DateTimeFormat("en-IN", {
                    timeZone: "Asia/Kolkata",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }).format(new Date())}{" "}
                  · IST
                </span>
              </div>
              <div className="metrics">
                {metrics.map(([k, name, Icon]) => (
                  <div key={k}>
                    <span className={"metricicon " + k}>
                      <Icon />
                    </span>
                    <small>{name}</small>
                    <strong>{rupees(book.totals[k])}</strong>
                  </div>
                ))}
              </div>
              <div className="twocol">
                <section className="panel">
                  <div className="sectionhead">
                    <h2>Recent activity</h2>
                    <button className="text" onClick={() => go("transactions")}>
                      View all
                    </button>
                  </div>
                  <Rows rows={book.activity.slice(0, 5)} />
                </section>
                <section className="panel">
                  <div className="sectionhead">
                    <h2>Credit balances</h2>
                    <Notebook size={18} />
                  </div>
                  <div className="people">
                    {due.slice(0, 4).map((c) => (
                      <button key={c.id} onClick={() => go("khata", c.id)}>
                        <span className="initial">{c.name[0]}</span>
                        <span>
                          {c.name}
                          <small>{c.detail}</small>
                        </span>
                        <b className="right">{rupees(c.balance)}</b>
                      </button>
                    ))}
                  </div>
                  {!due.length && <p>All balances are settled.</p>}
                </section>
              </div>
            </>
          )}
          {book && page === "assistant" && (
            <Voice book={book} onSave={setBook} go={go} settings={settings} />
          )}
          {book && page === "customers" && (
            <Directory book={book} open={(id) => go("khata", id)} />
          )}
          {book && page === "khata" && person && (
            <section className="panel">
              <button className="text" onClick={() => go("customers")}>
                All customers
              </button>
              <h2>
                {person.name} · {person.detail}
              </h2>
              <p>
                {person.balance < 0 ? "Advance" : "Balance due"}{" "}
                <b>{rupees(Math.abs(person.balance))}</b>
              </p>
              <Rows
                rows={book.activity.filter((t) => t.customer === customer)}
              />
            </section>
          )}
          {book && page === "transactions" && (
            <History book={book} save={setBook} />
          )}
          {book && page === "reconciliation" && <Reconciliation book={book} />}
          {book && page === "reports" && <Reports book={book} />}
          {book && page === "settings" && (
            <section className="panel">
              <h2>Speech and display</h2>
              <label>
                Speech language
                <select
                  value={settings.language}
                  onChange={(e) =>
                    prefs({ ...settings, language: e.target.value })
                  }
                >
                  {[...new Set([settings.language, ...voices])].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <small>
                Device voices determine read-back availability. Recognition
                depends on your browser.
              </small>
              <label>
                Speech speed
                <select
                  value={settings.rate}
                  onChange={(e) =>
                    prefs({ ...settings, rate: Number(e.target.value) })
                  }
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
                  onChange={(e) =>
                    prefs({ ...settings, large: e.target.checked })
                  }
                />{" "}
                Larger text
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={settings.readback}
                  onChange={(e) =>
                    prefs({ ...settings, readback: e.target.checked })
                  }
                />{" "}
                Speak proposals aloud
              </label>
              <hr />
              <h2>Privacy and demo data</h2>
              <p>
                Your demo ledger belongs to this browser session. Audio
                recording is handled by your browser. Rupiya stores the
                submitted transcript with each proposal.
              </p>
              <button
                className="light"
                onClick={async () => {
                  try {
                    download(
                      "rupiya-demo.json",
                      JSON.stringify(await api("export"), null, 2),
                      "application/json",
                    );
                  } catch (e) {
                    setError(errorMessage(e));
                  }
                }}
              >
                Export my demo
              </button>
              <details>
                <summary>Delete my demo ledger</summary>
                <label>
                  Type “delete my demo” to remove all your records
                  <input
                    value={deleteText}
                    onChange={(e) => setDeletionText(e.target.value)}
                  />
                </label>
                <button
                  disabled={deleteText !== "delete my demo"}
                  onClick={async () => {
                    try {
                      await api("data", { confirm: deleteText }, "DELETE");
                      sessionStorage.removeItem("rupiya-draft");
                      setBook(null);
                      setDeletionText("");
                      go("home");
                      await init();
                    } catch (e) {
                      setError(errorMessage(e));
                    }
                  }}
                >
                  Delete and open a fresh demo
                </button>
              </details>
            </section>
          )}
          <footer>
            <Pulse size={14} /> Sample merchant data{" "}
            <span>INR · Asia/Kolkata</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
