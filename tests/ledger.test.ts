import { describe, it, expect } from "vitest";
import { parseMoney, change, day, type Activity } from "../shared/ledger";
import { summarize } from "../backend/ledger";
import { parser } from "../backend/parser";
import { readCsv, suggestions } from "../backend/reconciliation";
const people = [
  { id: "a", name: "Ayush", detail: "Market Road" },
  { id: "b", name: "Ramesh", detail: "Temple Lane" },
  { id: "c", name: "Ramesh", detail: "Station Road" },
];
const row: Activity = {
  id: "1",
  customer: "a",
  name: "Ayush",
  kind: "credit",
  paise: 50000,
  method: null,
  occurred: "2026-01-01T20:00:00Z",
  reference: null,
  reverses: null,
  reason: null,
};
const b = summarize(people, [row]);
describe("ledger", () => {
  it.each([
    [200, 400],
    [300, 300],
  ])("calculates a ₹%s partial payment", (paid, due) => {
    const r = parser.interpret(
      "Ayush ka 500 rupaye baaki tha, aaj " +
        paid +
        " UPI se diya aur 100 ka samaan udhaar le gaya.",
      b,
    );
    expect(
      "entries" in r &&
        50000 + r.entries.reduce((sum, e) => sum + change(e), 0),
    ).toBe(due * 100);
  });
  it("keeps advances and expenses separate from sales", () => {
    const result = summarize(
      people,
      [
        row,
        { ...row, kind: "payment", method: "cash", paise: 80000 },
        { ...row, kind: "expense", method: "cash", paise: 20000 },
      ],
      day(row.occurred),
    );
    expect(result.customers[0].balance).toBe(-30000);
    expect(result.totals).toEqual({
      sales: 50000,
      collections: 80000,
      expenses: 20000,
      outstanding: 0,
    });
  });
  it("requires distinct identities and clear amounts", () => {
    expect(parser.interpret("Ramesh ne 300 cash diye.", b)).toMatchObject({
      choices: [people[1], people[2]],
    });
    expect(
      parser.interpret("Ayush ne around 300 cash diye.", b),
    ).toHaveProperty("question");
    expect(parser.interpret("yes", b)).toHaveProperty("question");
  });
  it.each(["0", "-1", "2.002", "1e4", "Infinity", "", "100000000"])(
    "rejects invalid amount %s",
    (input) => expect(() => parseMoney(input)).toThrow(),
  );
  it("handles paise and IST midnight", () => {
    expect(parseMoney("0.09")).toBe(9);
    expect(day(row.occurred)).toBe("2026-01-02");
  });
  it("classifies statement candidates without posting", () => {
    const rows = readCsv(
      "date,amount,reference,customer\n2026-01-02,500,A,Ayush\n2026-01-02,30,X,B\n2026-01-02,40,Y,C\n2026-01-02,40,Y,C",
    );
    expect(
      suggestions(
        rows.map(({original}, i) => ({ id: String(i), original })),
        [{ ...row, kind: "payment", method: "upi", reference: "A" }],
        [],
      ).map((r) => r.status),
    ).toEqual([
      "Suggested match",
      "Unmatched",
      "Possible duplicate",
      "Possible duplicate",
    ]);
  });
});
