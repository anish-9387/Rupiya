import { describe, expect, it } from "vitest";
import {
  intentFromModel,
  type ModelOutput,
} from "../backend/parsing/model-output";
import { withAiFallback } from "../backend/parsing/with-ai-fallback";
import type { Intent, Interpreter } from "../backend/parsing/interpreter";
import { localParser } from "../backend/parsing/local-parser";

const described = (fields: Partial<ModelOutput>): ModelOutput => ({
  kind: "record",
  query: null,
  customer_name: null,
  entries: [],
  stated_balance_rupees: null,
  date: null,
  ...fields,
});

describe("reading the AI model's description", () => {
  it("turns a described payment into an intent marked as read by AI", () => {
    expect(
      intentFromModel(
        described({
          customer_name: "Ramesh ji",
          entries: [
            { kind: "payment", amount_rupees: "1,250.50", method: "upi" },
          ],
          stated_balance_rupees: "500",
          date: "yesterday",
        }),
      ),
    ).toEqual({
      intent: "record",
      by: "ai",
      customerName: "ramesh ji",
      entries: [{ kind: "payment", paise: 125050, method: "upi" }],
      statedBalance: 50000,
      date: "yesterday",
    });
  });

  it.each(["about 300", "-5", "0", "3e2", "300.555", "three hundred", ""])(
    "leaves the doubtful amount %j open for the merchant",
    (amount) => {
      const intent = intentFromModel(
        described({
          entries: [{ kind: "sale", amount_rupees: amount, method: "cash" }],
        }),
      );
      expect(intent).toMatchObject({ entries: [{ paise: null }] });
    },
  );

  it("never lets credit carry a payment method", () => {
    expect(
      intentFromModel(
        described({
          entries: [{ kind: "credit", amount_rupees: "100", method: "cash" }],
        }),
      ),
    ).toMatchObject({ entries: [{ kind: "credit", method: null }] });
  });

  it("drops names that are not letters", () => {
    expect(
      intentFromModel(
        described({
          customer_name: "1234 <>",
          entries: [{ kind: "payment", amount_rupees: "5", method: "cash" }],
        }),
      ),
    ).toMatchObject({ customerName: null });
  });

  it.each([
    ["unclear", described({ kind: "unclear" })],
    ["a record with no entries", described({})],
    [
      "too many entries",
      described({
        entries: Array(9).fill({
          kind: "sale",
          amount_rupees: "1",
          method: "cash",
        }),
      }),
    ],
    ["a query with no question", described({ kind: "query" })],
    [
      "a khata query with no name",
      described({ kind: "query", query: "khata" }),
    ],
  ])("treats %s as unclear", (_case, out) => {
    expect(intentFromModel(out)).toEqual({ intent: "unclear", unknown: [] });
  });

  it("passes questions through", () => {
    expect(
      intentFromModel(
        described({ kind: "query", query: "khata", customer_name: "Meena" }),
      ),
    ).toEqual({ intent: "query", query: "khata", customerName: "meena" });
  });
});

describe("rules first, AI only when the rules give up", () => {
  const calls: string[] = [];
  const ai = (result: Intent | Error): Interpreter => ({
    name: "test AI",
    usesAi: true,
    async interpret(text) {
      calls.push(text);
      if (result instanceof Error) throw result;
      return result;
    },
  });
  const tamilPayment: Intent = {
    intent: "record",
    by: "ai",
    customerName: "ramesh",
    entries: [{ kind: "payment", paise: 30000, method: "cash" }],
    statedBalance: null,
    date: null,
  };

  it("does not send sentences the rules understood", async () => {
    calls.length = 0;
    const both = withAiFallback(localParser, ai(tamilPayment));
    expect(await both.interpret("Ramesh ne 300 cash diye")).toMatchObject({
      by: "rules",
    });
    expect(calls).toEqual([]);
  });

  it("asks the AI about sentences the rules could not read", async () => {
    const both = withAiFallback(localParser, ai(tamilPayment));
    expect(await both.interpret("ரமேஷ் இன்று முந்நூறு ரூபாயைப் பணமாகச் செலுத்தினார்")).toBe(
      tamilPayment,
    );
  });

  it("says the AI was unavailable instead of failing", async () => {
    const both = withAiFallback(localParser, ai(new Error("timeout")));
    expect(await both.interpret("ரமேஷ் 300 கொடுத்தார்")).toMatchObject({
      intent: "unclear",
      reason: "ai-unavailable",
    });
  });
});
