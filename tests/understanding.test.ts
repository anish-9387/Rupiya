import { describe, expect, it } from "vitest";
import { matchCustomers } from "../backend/domain/customers";
import { localParser } from "../backend/parsing/local-parser";
import type { RecordIntent } from "../backend/parsing/interpreter";
import {
  answerQuery,
  draftFromIntent,
  rephrase,
  type Selection,
} from "../backend/services/understanding";
import { summarize } from "../backend/domain/ledger";
import type { Answer } from "../shared/contracts";
import { daysAgo } from "../shared/time";
import { customers, entry, people } from "./fixtures";

// Ayush owes ₹500; both Rameshes are settled.
const book = summarize(people, [entry()]);
const [ayush, templeLane, stationRoad] = book.customers;

function understand(text: string, selection: Selection = {}) {
  const intent = localParser.interpret(text) as RecordIntent;
  expect(intent.intent).toBe("record");
  return draftFromIntent(intent, book, selection);
}
const amount = (value: string): Answer => ({ entry: 0, field: "amount", value });
const method = (value: string): Answer => ({ entry: 0, field: "method", value });

describe("matching a spoken name", () => {
  it("accepts one exact name and offers every customer sharing a name", () => {
    expect(matchCustomers("AYUSH", customers).exact).toEqual([customers[0]]);
    expect(matchCustomers("ramesh", customers).exact).toHaveLength(2);
  });

  it("tells same-named customers apart when the place is said too", () => {
    expect(matchCustomers("ramesh station road", customers).exact).toEqual([
      customers[2],
    ]);
  });

  it("treats spellings that differ only in doubled letters as the same name", () => {
    expect(matchCustomers("aayush", customers).exact).toEqual([customers[0]]);
    expect(matchCustomers("rameesh", customers).exact).toHaveLength(2);
  });

  it("offers near-misses as candidates, never as the answer", () => {
    expect(matchCustomers("ayus", customers)).toEqual({
      exact: [],
      similar: [customers[0]],
    });
    expect(matchCustomers("rakesh", customers).similar).toHaveLength(2);
    expect(matchCustomers("suresh kumar", customers).similar).toEqual([]);
  });
});

describe("turning speech into a draft", () => {
  it("produces a complete draft when everything was clear", () => {
    expect(understand("Ayush ne 200 UPI se diye")).toEqual({
      customer: ayush,
      entries: [{ kind: "payment", paise: 20000, method: "upi" }],
      date: null,
    });
  });

  it("dates the draft yesterday in India when the merchant said kal", () => {
    expect(understand("Ayush ne kal 200 cash diye")).toMatchObject({
      date: daysAgo(1),
    });
  });

  it("asks which customer when two share the name", () => {
    expect(understand("Ramesh ne 300 cash diye")).toEqual({
      question: "Which Ramesh?",
      choices: [templeLane, stationRoad],
      understood: "Payment received ₹300 CASH",
    });
  });

  it("uses the merchant's choice, but only among the offered customers", () => {
    expect(
      understand("Ramesh ne 300 cash diye", { selected: stationRoad.id }),
    ).toMatchObject({ customer: stationRoad });
    expect(
      understand("Ramesh ne 300 cash diye", { selected: ayush.id }),
    ).toHaveProperty("question", "Which Ramesh?");
  });

  it("asks before accepting a name that only sounds similar", () => {
    const asked = understand("Ayus ne 200 cash diye");
    expect(asked).toMatchObject({ choices: [ayush] });
    expect(asked).not.toHaveProperty("entries");
  });

  it("sends an unknown name to manual entry instead of guessing", () => {
    const asked = understand("Suresh ne 200 cash diye");
    expect(asked).toHaveProperty("question");
    expect(asked).not.toHaveProperty("choices");
  });

  it("asks who paid when no name was said", () => {
    expect(understand("200 cash diye")).toMatchObject({
      question: "Which customer is this for?",
      choices: book.customers,
    });
  });
});

describe("clarifying one missing field at a time", () => {
  it("asks for an unclear amount and keeps the rest", () => {
    expect(understand("Ayush ne around 300 cash diye")).toEqual({
      question: "How many rupees did Ayush pay?",
      ask: { entry: 0, field: "amount" },
      understood: "Ayush · Payment received CASH",
    });
  });

  it("completes the draft from the merchant's answers", () => {
    expect(understand("Ayush ne 300 diye")).toMatchObject({
      question: "Was the ₹300 cash or UPI?",
      ask: { entry: 0, field: "method" },
    });
    expect(
      understand("Ayush ne diye", { answers: [amount("300")] }),
    ).toMatchObject({ ask: { entry: 0, field: "method" } });
    expect(
      understand("Ayush ne diye", { answers: [amount("300"), method("UPI")] }),
    ).toMatchObject({
      entries: [{ kind: "payment", paise: 30000, method: "upi" }],
    });
  });

  it("rejects an invalid answer and never lets one override speech", () => {
    expect(() =>
      understand("Ayush ne cash diye", { answers: [amount("-5")] }),
    ).toThrow("positive rupee amount");
    expect(() =>
      understand("Ayush ne 300 diye", { answers: [method("cheque")] }),
    ).toThrow("cash or UPI");
    expect(() =>
      understand("Ayush ne 300 cash diye", { answers: [amount("900")] }),
    ).toThrow("Review the transcript again");
  });

  it("questions a stated previous balance that disagrees with the khata", () => {
    const asked = understand("Ayush ka 700 baaki tha, 200 cash diye");
    expect(asked).toHaveProperty("question");
    expect(asked).not.toHaveProperty("entries");
    expect(understand("Ayush ka 500 baaki tha, 200 cash diye")).toHaveProperty(
      "entries",
    );
  });
});

describe("answering questions from the ledger", () => {
  it("lists who owes money", () => {
    expect(
      answerQuery({ intent: "query", query: "who-owes" }, book),
    ).toMatchObject({ view: "customers", answer: "Ayush, Market Road: ₹500" });
  });

  it("opens the khata of the named customer, or asks which one", () => {
    const khata = (customerName: string) =>
      answerQuery({ intent: "query", query: "khata", customerName }, book);
    expect(khata("ayush")).toEqual({
      view: "khata",
      customer: ayush.id,
      answer: "Ayush owes ₹500.",
    });
    expect(khata("ramesh")).toHaveProperty("choices");
  });
});

describe("asking to rephrase", () => {
  it("quotes up to three unknown words", () => {
    expect(rephrase(["summon"]).question).toContain("“summon”");
    expect(rephrase(["a", "b", "c", "d"]).question).toContain(
      "“a”, “b”, “c”. Correct those words",
    );
    expect(rephrase([]).question).toContain("could not follow");
  });
});
