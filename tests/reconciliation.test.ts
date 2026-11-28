import { describe, expect, it } from "vitest";
import { suggestions } from "../backend/domain/matching";
import { readCsv } from "../backend/parsing/statement-csv";
import type { Statement } from "../shared/contracts";
import { entry, THAT_DAY_IN_INDIA as DAY } from "./fixtures";

const HEADER = "date,amount,reference,customer\n";
const row = (id: string, fields: Partial<Statement> = {}) => ({
  id,
  original: { date: DAY, amount: "500", reference: "", customer: "", ...fields },
});
const upi = entry({ kind: "payment", method: "upi", reference: "A" });

describe("statement CSV", () => {
  it("keeps every cell and the original line of each row", () => {
    expect(readCsv(HEADER + `${DAY},450.50,REF-1,Meena\n`)).toEqual([
      {
        original: {
          date: DAY,
          amount: "450.50",
          reference: "REF-1",
          customer: "Meena",
        },
        raw: `${DAY},450.50,REF-1,Meena\n`,
      },
    ]);
  });

  it.each([
    ["missing headers", `${DAY},450,REF,Meena`],
    ["reordered headers", `amount,date,reference,customer\n450,${DAY},R,M`],
    ["no rows", HEADER],
    ["an impossible date", HEADER + "2026-02-30,450,R,M"],
    ["a negative amount", HEADER + `${DAY},-450,R,M`],
    ["an extra column", HEADER + `${DAY},450,R,M,extra`],
    ["too many rows", HEADER + `${DAY},1,R,M\n`.repeat(501)],
  ])("rejects a file with %s", (_case, csv) => {
    expect(() => readCsv(csv)).toThrow("valid INR rows");
  });
});

describe("statement matching", () => {
  it("classifies a match, an unmatched row and possible duplicates", () => {
    const rows = [
      row("1", { reference: "A", customer: "Ayush" }),
      row("2", { amount: "30", reference: "X" }),
      row("3", { amount: "40", reference: "Y" }),
      row("4", { amount: "40", reference: "Y" }),
    ];
    expect(suggestions(rows, [upi], []).map((r) => r.status)).toEqual([
      "Suggested match",
      "Unmatched",
      "Possible duplicate",
      "Possible duplicate",
    ]);
  });

  it("is confident only when the reference agrees, not just amount and date", () => {
    const [byReference, byAmount] = suggestions(
      [row("1", { reference: "A" }), row("2", { reference: "OTHER" })],
      [upi],
      [],
    );
    expect(byReference).toMatchObject({
      status: "Suggested match",
      confidence: "High",
      candidates: [upi.id],
    });
    expect(byAmount).toMatchObject({
      status: "Needs review",
      confidence: "Limited",
      candidates: [upi.id],
    });
  });

  it("never links by itself: only a merchant decision sets linked", () => {
    const rows = [row("1", { reference: "A" })];
    expect(suggestions(rows, [upi], [])[0].linked).toBeNull();
    expect(
      suggestions(rows, [upi], [
        { row_id: "1", action: "link", payment: upi.id },
      ])[0],
    ).toMatchObject({ status: "Matched", linked: upi.id });
    expect(
      suggestions(rows, [upi], [
        { row_id: "1", action: "reject", payment: null },
      ])[0],
    ).toMatchObject({ status: "Rejected", linked: null });
  });

  it("ignores cash, credit, other days and reversed payments", () => {
    const reversed = entry({ kind: "payment", method: "upi", reference: "B" });
    const activity = [
      entry({ kind: "payment", method: "cash" }),
      entry({ kind: "credit" }),
      entry({ kind: "payment", method: "upi", occurred: "2026-01-05T06:00:00Z" }),
      reversed,
      entry({ ...reversed, id: "undo", reverses: reversed.id }),
    ];
    expect(suggestions([row("1")], activity, [])[0]).toMatchObject({
      status: "Unmatched",
      candidates: [],
    });
  });

  it("reopens a linked row when its payment is later reversed", () => {
    const activity = [entry({ ...upi, id: "undo", reverses: upi.id }), upi];
    expect(
      suggestions([row("1", { reference: "A" })], activity, [
        { row_id: "1", action: "link", payment: upi.id },
      ])[0],
    ).toMatchObject({ status: "Needs review", linked: upi.id });
  });
});
