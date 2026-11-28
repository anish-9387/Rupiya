import {
  AudioLines,
  CalendarDays,
  Coins,
  Mic,
  Notebook,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import type { Book } from "../../../shared/contracts";
import { rupees } from "../../../shared/money";
import { longDay } from "../../../shared/time";
import { People } from "../components/people";
import { Rows } from "../components/rows";
import type { Go } from "../lib/navigation";

// Four separate measures. Collections are not sales, and there is no profit
// figure because the ledger holds no cost of goods.
const METRICS = [
  ["sales", "Today’s sales", ShoppingBag],
  ["collections", "Money collected", Wallet],
  ["expenses", "Today’s expenses", Coins],
  ["outstanding", "Outstanding credit", Notebook],
] as const;

const WAVE = Array.from(
  { length: 45 },
  (_, i) => 10 + Math.abs(Math.sin(i * 0.76) * Math.cos(i * 0.16)) * 92,
);

export function Home({ book, go }: { book: Book; go: Go }) {
  const owing = book.customers
    .filter((c) => c.balance > 0)
    .sort((a, b) => b.balance - a.balance);
  return (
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
          {WAVE.map((height, i) => (
            <i key={i} style={{ height: height + "%" }} />
          ))}
        </div>
      </section>

      <div className="sectionhead">
        <h2>Ledger at a glance</h2>
        <span className="date">
          <CalendarDays />
          {longDay()} · IST
        </span>
      </div>
      <div className="metrics">
        {METRICS.map(([key, name, Icon]) => (
          <div key={key}>
            <span className={"metricicon " + key}>
              <Icon />
            </span>
            <small>{name}</small>
            <strong>{rupees(book.totals[key])}</strong>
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
          <People
            customers={owing.slice(0, 4)}
            open={(id) => go("khata", id)}
            side={(c) => <b>{rupees(c.balance)}</b>}
          />
          {!owing.length && <p>All balances are settled.</p>}
        </section>
      </div>
    </>
  );
}
