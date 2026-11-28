import { describe, expect, it } from "vitest";
import { romanize, toLatin } from "../shared/devanagari";

const roman = (text: string) => romanize(text).text;

describe("Devanagari to Roman", () => {
  it.each([
    ["रमेश", "ramesh"],
    ["आयुष", "ayush"],
    ["मीना", "meena"],
    ["अनिल", "anil"],
    ["लक्ष्मी", "lakshmi"],
    ["राजू", "raju"],
    ["प्रिया", "priya"],
    ["ज़ाकिर", "zakir"],
  ])("transliterates the name %s as %s", (word, expected) => {
    expect(roman(word)).toBe(expected);
  });

  it("uses dictionary spellings for known words and keeps Latin text", () => {
    expect(roman("रमेश ने 300 UPI से दिए।")).toBe("ramesh ne 300 UPI se diye,");
  });

  it("converts Devanagari digits", () => {
    expect(roman("१२५०")).toBe("1250");
  });

  it("remembers the original word behind each Roman token", () => {
    expect(romanize("रमेश ने नहीं").origins.get("nahi")).toBe("नहीं");
  });
});

describe("Hindi shown in Latin letters", () => {
  it.each([
    ["आयुष ने आज", "Ayush ne aaj"],
    ["रमेश ने 300 कैश दिए", "Ramesh ne 300 cash diye"],
    [
      "आयुष का ₹500 बाकी था, आज ₹200 यूपीआई से दिया और ₹100 का सामान उधार ले गया।",
      "Ayush ka ₹500 baaki tha, aaj ₹200 UPI se diya aur ₹100 ka samaan udhaar le gaya.",
    ],
    ["आज कितना पैसा आया?", "Aaj kitna paisa aaya?"],
    ["मीना ने ३०० यू पी आई से दिए", "Meena ne 300 UPI se diye"],
    ["Ramesh ने 300 cash दिए", "Ramesh ne 300 cash diye"],
  ])("writes %s as %s", (hindi, latin) => {
    expect(toLatin(hindi)).toBe(latin);
  });

  it("leaves text that is already in Latin letters exactly as it was", () => {
    expect(toLatin("ramesh ne 300 cash diye")).toBe("ramesh ne 300 cash diye");
  });

  it("produces text the phrase rules read the same way", async () => {
    const { localParser } = await import("../backend/parsing/local-parser");
    const hindi =
      "आयुष का ₹500 बाकी था, आज ₹200 यूपीआई से दिया और ₹100 का सामान उधार ले गया।";
    expect(localParser.interpret(toLatin(hindi))).toEqual(
      localParser.interpret(hindi),
    );
  });
});
