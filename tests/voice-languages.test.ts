import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../backend/app";
import { embedded, type Store } from "../backend/db/store";
import { migrate } from "../backend/db/migrate";
import { localParser } from "../backend/parsing/local-parser";
import { checkSpokenAmount } from "../backend/parsing/amount-check";
import { listen, say } from "../frontend/app/lib/speech";
import { reviewSpeech } from "../frontend/app/lib/readback";
import { SPOKEN_LANGUAGES, transcriptFor } from "../frontend/app/lib/languages";
import type { Book, Proposal } from "../shared/contracts";
import type { SpokenLocale } from "../shared/spoken-locales";
import { regionalPhrases } from "../shared/regional-phrases";

const payments: Record<SpokenLocale, string> = {
  "hi-IN": "आयुष ने २०० रुपये नकद दिए।",
  "en-IN": "Ayush paid 200 cash.",
  "bn-IN": "আয়ুষ ২০০ টাকা নগদ দিল।",
  "mr-IN": "आयुषने २०० रुपये रोख दिले.",
  "gu-IN": "આયુષે ૨૦૦ રૂપિયા રોકડ આપ્યા.",
  "pa-IN": "ਆਯੁਸ਼ ਨੇ ੨੦੦ ਰੁਪਏ ਨਕਦ ਦਿੱਤੇ।",
  "ta-IN": "ஆயுஷ் ௨௦௦ ரூபாய் பணமாக கொடுத்தார்.",
  "te-IN": "ఆయుష్ ౨౦౦ రూపాయలు నగదుగా ఇచ్చారు.",
  "kn-IN": "ಆಯುಷ್ ೨೦೦ ರೂಪಾಯಿ ನಗದಾಗಿ ಕೊಟ್ಟರು.",
  "ml-IN": "ആയുഷ് ൨൦൦ രൂപ പണമായി നൽകി.",
  "ur-IN": "آیوش نے ۲۰۰ روپے نقد دیے۔",
};

class Recognition {
  lang = "";
  onresult!: (event: unknown) => void;
  onerror!: (event: unknown) => void;
  onend = () => {};
  start() {}
  stop() {
    this.onend();
  }
}

let store: Store, server: Server, base: string;
beforeAll(async () => {
  store = await embedded();
  await migrate(store);
  server = createApp(store).listen(0, "127.0.0.1");
  await new Promise<void>((done) => server.once("listening", done));
  base = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/";
}, 45000);
afterAll(async () => {
  await new Promise<void>((done) => server.close(() => done()));
  await store.close();
});
afterEach(() => vi.unstubAllGlobals());

it.each(SPOKEN_LANGUAGES)(
  "reviews, reads and confirms a spoken payment in $code",
  async ({ code }) => {
    const engine = new Recognition();
    const speak = vi.fn();
    vi.stubGlobal("window", {
      SpeechRecognition: class {
        constructor() {
          return engine;
        }
      },
      speechSynthesis: {
        getVoices: () => [{ lang: code }],
        cancel: vi.fn(),
        speak,
      },
    });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        constructor(public text: string) {}
      },
    );

    const heard = vi.fn();
    listen(code, { partial: vi.fn(), heard, end: vi.fn(), problem: vi.fn() });
    expect(engine.lang).toBe(code);
    engine.onresult({
      results: [
        {
          0: { transcript: payments[code], confidence: 0.95 },
          length: 1,
          isFinal: true,
        },
      ],
    });
    engine.stop();
    expect(heard).toHaveBeenCalledWith(payments[code], 0.95);
    const transcript = transcriptFor(heard.mock.calls[0][0], code);
    if (code !== "hi-IN") expect(transcript).toBe(payments[code]);

    const headers = {
      "Content-Type": "application/json",
      "X-Rupiya-Request": "1",
      Cookie: "",
    };
    const post = (path: string, body: unknown) =>
      fetch(base + path, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
    const session = await post("session", {});
    headers.Cookie = session.headers.get("set-cookie")!.split(";")[0];
    const book = async (): Promise<Book> =>
      (await fetch(base + "book", { headers })).json();
    const before = await book();
    const { proposal } = (await (
      await post("proposals", { transcript, language: code })
    ).json()) as { proposal: Proposal };
    expect(proposal).toMatchObject({
      transcript,
      source: "parser",
      before: 50000,
      after: 30000,
      entries: [{ kind: "payment", paise: 20000, method: "cash" }],
    });
    expect((await book()).activity).toHaveLength(before.activity.length);
    const speech = reviewSpeech({ proposal }, before, code);
    expect(speech.language).toBe(code);
    expect(speech.text).toContain("Ayush");
    expect(say(speech.text, { language: code, rate: 1 }, vi.fn())).toBe(
      "speaking",
    );
    expect(speak).toHaveBeenCalledWith(
      expect.objectContaining({ lang: code, text: speech.text }),
    );
    expect(
      (await post("proposals/" + proposal.id + "/confirm", { confirm: "save" }))
        .ok,
    ).toBe(true);
    expect(
      (await book()).customers.find((person) => person.name === "Ayush")
        ?.balance,
    ).toBe(30000);
  },
);

it.each(SPOKEN_LANGUAGES.filter(({ code }) => code in regionalPhrases))(
  "checks regional intents and out-of-grammar speech in $code",
  async ({ code }) => {
    const phrases = regionalPhrases[code];
    for (const [spoken, amount] of Object.entries(phrases.numbers)) {
      const words = phrases.payment
        .replace("{name}", "Meena")
        .replace("{amount}", spoken)
        .replace("{method}", phrases.cash);
      expect(await localParser.interpret(words, code)).toMatchObject({
        entries: [{ paise: amount * 100 }],
      });
    }
    const payment = payments[code].replace(phrases.cash, phrases.upi);
    expect(await localParser.interpret(payment, code)).toMatchObject({
      entries: [{ kind: "payment", paise: 20000, method: "upi" }],
    });
    for (const [kind, words] of [
      ["sale", phrases.cashSale + " 25.50"],
      ["expense", phrases.cashExpense + " 25.50"],
      [
        "credit",
        phrases.credit.replace("{name}", "Meena").replace("{amount}", "25.50"),
      ],
    ]) {
      expect(await localParser.interpret(words, code)).toMatchObject({
        entries: [{ kind, paise: 2550 }],
      });
    }
    expect(
      await localParser.interpret(phrases.collections + "?", code),
    ).toEqual({ intent: "query", query: "collected-today" });
    expect(
      await localParser.interpret(payment + " tomorrow", code),
    ).toMatchObject({ intent: "unclear" });
  },
);

it("reports unsupported recognition without submitting partial speech", () => {
  const engine = new Recognition();
  vi.stubGlobal("window", {
    webkitSpeechRecognition: class {
      constructor() {
        return engine;
      }
    },
  });
  const heard = vi.fn(),
    problem = vi.fn();
  listen("ta-IN", { partial: vi.fn(), heard, problem, end: vi.fn() });
  engine.onresult({
    results: [
      {
        0: { transcript: payments["ta-IN"], confidence: 0 },
        length: 1,
        isFinal: false,
      },
    ],
  });
  engine.onerror({ error: "language-not-supported" });
  engine.stop();
  expect(problem).toHaveBeenCalledWith("language");
  expect(heard).not.toHaveBeenCalled();
});

it("asks for clarification when a model misreads Gujarati hundreds", async () => {
  const text = "આજે આયુષે બસો રૂપિયા ચૂકવ્યા.";
  const tooLarge = await localParser.interpret("Ayush paid 2000 cash");
  expect(checkSpokenAmount(tooLarge, text)).toMatchObject({
    entries: [{ paise: null }],
  });
  const correct = await localParser.interpret("Ayush paid 200 cash");
  expect(checkSpokenAmount(correct, text)).toEqual(correct);
});

it("keeps the review available when no matching device voice is installed", () => {
  const speak = vi.fn();
  vi.stubGlobal("window", {
    speechSynthesis: { getVoices: () => [{ lang: "en-US" }], speak },
  });
  expect(say("পর্যালোচনা", { language: "bn-IN", rate: 1 }, vi.fn())).toBe(
    "no-voice",
  );
  expect(speak).not.toHaveBeenCalled();
});
