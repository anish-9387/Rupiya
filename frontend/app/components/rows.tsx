import { ArrowDownLeft, ArrowUpRight, RotateCcw } from "lucide-react";
import { labels, type Activity } from "../../../shared/contracts";
import { rupees } from "../../../shared/money";
import { when } from "../../../shared/time";

/** Money coming in points down-left; credit given and expenses point out. */
function Direction({ entry }: { entry: Activity }) {
  if (entry.reverses) return <RotateCcw />;
  return entry.kind === "expense" || entry.kind === "credit" ? (
    <ArrowUpRight />
  ) : (
    <ArrowDownLeft />
  );
}

/** A list of ledger entries. `trailing` adds a line under each amount. */
export function Rows({
  rows,
  trailing,
}: {
  rows: Activity[];
  trailing?: (row: Activity) => string;
}) {
  if (!rows.length) return <p>No entries match this selection.</p>;
  return (
    <ul className="rows">
      {rows.map((t) => (
        <li key={t.id}>
          <span className={"rowicon " + t.kind}>
            <Direction entry={t} />
          </span>
          <div>
            <b>{t.name ?? labels[t.kind]}</b>
            <small>
              {t.reverses ? "Correction of " : ""}
              {labels[t.kind]} · {when(t.occurred)}
              {t.reason ? " · " + t.reason : ""}
            </small>
          </div>
          <div className="right">
            <b>{rupees(t.paise)}</b>
            <small>
              {trailing?.(t) ?? t.method?.toUpperCase() ?? "Udhaar"}
            </small>
          </div>
        </li>
      ))}
    </ul>
  );
}
