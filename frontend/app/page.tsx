"use client";
/**
 * The application shell: navigation, the loaded ledger, and which screen is
 * showing. Each screen lives in ./screens and receives the ledger as props.
 */
import { useEffect, useState } from "react";
import {
  Activity as Pulse,
  BookOpen,
  FileText,
  LayoutDashboard,
  Layers,
  Menu,
  Mic,
  Settings as Gear,
  Store,
  Users,
  X,
} from "lucide-react";
import type { Book, Capabilities } from "../../shared/contracts";
import { api, errorMessage } from "./lib/api";
import type { Go, Page as Screen } from "./lib/navigation";
import { useSettings } from "./lib/settings";
import { Assistant } from "./screens/assistant/assistant";
import { clearDraft } from "./screens/assistant/draft";
import { Directory, Khata } from "./screens/customers";
import { Home } from "./screens/home";
import { Reconciliation } from "./screens/reconciliation";
import { Reports } from "./screens/reports";
import { Settings } from "./screens/settings";
import { Transactions } from "./screens/transactions";

const NAVIGATION = [
  ["home", "Overview", LayoutDashboard],
  ["assistant", "Voice assistant", Mic],
  ["customers", "Customers", Users],
  ["transactions", "Transactions", BookOpen],
  ["reconciliation", "Reconciliation", Layers],
  ["reports", "Reminders & reports", FileText],
  ["settings", "Settings", Gear],
] as const;

const TITLES: Record<Screen, string> = {
  home: "Shop overview",
  assistant: "Voice assistant",
  customers: "Customers",
  khata: "Customer khata",
  transactions: "Transactions",
  reconciliation: "Reconciliation",
  reports: "Reminders & reports",
  settings: "Settings",
};

export default function Page() {
  const [screen, setScreen] = useState<Screen>("home");
  const [customer, setCustomer] = useState("");
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [settings, saveSettings] = useSettings();
  const [ai, setAi] = useState<string | null>(null);

  /** Resumes this browser's demo shop, or has the server create one. */
  async function open() {
    setError("");
    try {
      await api("session", {});
      setBook(await api<Book>("book"));
      setAi((await api<Capabilities>("capabilities")).ai);
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  useEffect(() => {
    void open();
  }, []);

  const go: Go = (next, customerId) => {
    setScreen(next);
    setMenuOpen(false);
    if (customerId) setCustomer(customerId);
    window.scrollTo(0, 0);
  };

  async function startFresh() {
    clearDraft();
    setBook(null);
    go("home");
    await open();
  }

  return (
    <div className={"shell " + (settings.large ? "large" : "")}>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="mobile">
        <button
          aria-label="Open navigation"
          className="light"
          onClick={() => setMenuOpen(true)}
        >
          <Menu />
        </button>
        <b>Rupiya</b>
        <span>Demo shop</span>
      </header>
      {menuOpen && (
        <button
          className="overlay"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={menuOpen ? "shown" : ""}>
        <div className="brand">
          <span>₹</span>Rupiya
          <button
            aria-label="Close navigation"
            className="close"
            onClick={() => setMenuOpen(false)}
          >
            <X />
          </button>
        </div>
        <small className="navtitle">WORKSPACE</small>
        <nav>
          {NAVIGATION.map(([id, title, Icon]) => {
            const active =
              screen === id || (screen === "khata" && id === "customers");
            return (
              <button
                key={id}
                className={active ? "active" : ""}
                aria-current={active ? "page" : undefined}
                onClick={() => go(id)}
              >
                <Icon />
                {title}
              </button>
            );
          })}
        </nav>
        <div className="shop">
          <Store />
          <div>
            <b>Demo shop</b>
            <small>Sample data only</small>
          </div>
        </div>
      </aside>

      <main id="content">
        <header className="topbar">
          <span>
            Workspace <i>/</i> {TITLES[screen]}
          </span>
          <span className="demo">Demo workspace</span>
        </header>
        <div className="content">
          <div className="heading">
            <h1>{TITLES[screen]}</h1>
            {screen === "home" && <p>Your earnings, in your own words.</p>}
          </div>
          {error && (
            <div role="alert">
              {error}{" "}
              <button className="text" onClick={open}>
                Retry loading ledger
              </button>
            </div>
          )}
          {!book && !error && <p role="status">Opening your demo ledger…</p>}
          {book && (
            <>
              {screen === "home" && <Home book={book} go={go} />}
              {screen === "assistant" && (
                <Assistant
                  book={book}
                  onSaved={setBook}
                  go={go}
                  settings={settings}
                  ai={ai}
                />
              )}
              {screen === "customers" && (
                <Directory book={book} open={(id) => go("khata", id)} />
              )}
              {screen === "khata" && (
                <Khata
                  key={customer}
                  id={customer}
                  book={book}
                  back={() => go("customers")}
                />
              )}
              {screen === "transactions" && (
                <Transactions book={book} onSaved={setBook} />
              )}
              {screen === "reconciliation" && <Reconciliation book={book} />}
              {screen === "reports" && <Reports book={book} />}
              {screen === "settings" && (
                <Settings
                  settings={settings}
                  ai={ai}
                  onChange={saveSettings}
                  onDeleted={startFresh}
                />
              )}
            </>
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
