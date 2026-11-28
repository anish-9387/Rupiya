import { describe, expect, it } from "vitest";
import {
  balanceAfter,
  change,
  khata,
  summarize,
} from "../backend/domain/ledger";
import { parseMoney, rupees } from "../shared/money";
import { day, daysAgo } from "../shared/time";
import {
  entry,
  LATE_EVENING_UTC,
  people,
  THAT_DAY_IN_INDIA,
} from "./fixtures";

describe("money", () => {
  it.each(["0", "0.00", "-1", "2.002", "1e4", "Infinity", "", "100000000"])(
    "rejects invalid amount %s",
    (input) => expect(() => parseMoney(input)).toThrow(),
  );

  it("converts rupees to integer paise without rounding", () => {
    expect(parseMoney("0.09")).toBe(9);
    expect(parseMoney("19.9")).toBe(1990);
    expect(parseMoney("99999999.99")).toBe(9999999999);
    expect(rupees(40000)).toBe("₹400");
    expect(rupees(1050)).toBe("₹10.50");
  });
});

describe("India Standard Time", () => {
  it("places a late-evening UTC instant on the next Indian day", () => {
    expect(day(LATE_EVENING_UTC)).toBe(THAT_DAY_IN_INDIA);
    expect(daysAgo(1, new Date(LATE_EVENING_UTC))).toBe("2026-01-01");
  });
});

describe("customer balance", () => {
  it.each([
    [200, 400],
    [300, 300],
  ])("₹500 due, pays ₹%s, takes ₹100 more → ₹%s", (paid, due) => {
    expect(
      balanceAfter(50000, [
        { kind: "payment", paise: paid * 100, method: "upi" },
        { kind: "credit", paise: 10000, method: null },
      ]),
    ).toBe(due * 100);
  });

  it("only credit and payments move what a customer owes", () => {
    expect(change({ kind: "credit", paise: 5 })).toBe(5);
    expect(change({ kind: "payment", paise: 5 })).toBe(-5);
    expect(change({ kind: "sale", paise: 5 })).toBe(0);
    expect(change({ kind: "expense", paise: 5 })).toBe(0);
  });

  it("lets a payment larger than the dues become an advance", () => {
    const book = summarize(people, [
      entry(),
      entry({ kind: "payment", method: "cash", paise: 80000 }),
    ]);
    expect(book.customers[0].balance).toBe(-30000);
    expect(book.totals.outstanding).toBe(0);
  });

  it("cancels an entry through its reversal instead of editing it", () => {
    const original = entry({ kind: "payment", method: "upi", paise: 20000 });
    const reversal = entry({ ...original, id: "r", reverses: original.id });
    const book = summarize(
      people,
      [reversal, original, entry()],
      THAT_DAY_IN_INDIA,
    );
    expect(book.customers[0].balance).toBe(50000);
    expect(book.totals.collections).toBe(0);
    expect(book.activity).toHaveLength(3);
  });
});

describe("daily totals", () => {
  it("keeps sales, collections and expenses apart", () => {
    const { totals } = summarize(
      people,
      [
        entry(),
        entry({ kind: "payment", method: "cash", paise: 80000 }),
        entry({ kind: "sale", method: "upi", paise: 12000, customer: null }),
        entry({ kind: "expense", method: "cash", paise: 20000, customer: null }),
      ],
      THAT_DAY_IN_INDIA,
    );
    expect(totals).toEqual({
      sales: 62000,
      collections: 92000,
      expenses: 20000,
      outstanding: 0,
    });
  });

  it("counts only entries dated today in India", () => {
    const { totals, customers } = summarize(people, [entry()], "2026-01-03");
    expect(totals.sales).toBe(0);
    expect(customers[0].balance).toBe(50000);
    expect(totals.outstanding).toBe(50000);
  });
});

describe("khata", () => {
  it("lists one customer oldest first with the balance after each line", () => {
    const newestFirst = [
      entry({ kind: "credit", paise: 10000 }),
      entry({ kind: "payment", method: "upi", paise: 20000 }),
      entry({ customer: "b", name: "Ramesh", paise: 999 }),
      entry({ kind: "credit", paise: 50000 }),
    ];
    expect(khata(newestFirst, "a").map((line) => line.balance)).toEqual([
      50000, 30000, 40000,
    ]);
  });
});
