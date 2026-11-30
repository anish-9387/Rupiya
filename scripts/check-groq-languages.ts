import { loadConfig } from "../backend/config";
import {
  groqInterpreter,
  GroqHttpError,
} from "../backend/parsing/groq-interpreter";
import { spokenLocales, type SpokenLocale } from "../shared/spoken-locales";

const examples: Record<SpokenLocale, string> = {
  "hi-IN": "आज आयुष ने उधार के दो सौ रुपये नकद चुकाए।",
  "en-IN":
    "Ayush paid two hundred rupees in cash towards his outstanding balance today.",
  "bn-IN": "আজ আয়ুষ তার বাকি থেকে দুইশো টাকা নগদ পরিশোধ করল।",
  "mr-IN": "आज आयुषने उधारीचे दोनशे रुपये रोखीने भरले.",
  "gu-IN": "આજે આયુષે ઉધારના બસો રૂપિયા રોકડા ચૂકવ્યા.",
  "pa-IN": "ਅੱਜ ਆਯੁਸ਼ ਨੇ ਆਪਣੇ ਉਧਾਰ ਦੇ ਦੋ ਸੌ ਰੁਪਏ ਨਕਦ ਦਿੱਤੇ।",
  "ta-IN": "இன்று ஆயுஷ் தனது கடனில் இருநூறு ரூபாயை ரொக்கமாகச் செலுத்தினார்.",
  "te-IN": "ఈ రోజు ఆయుష్ తన అప్పులో రెండు వందల రూపాయలు నగదుగా చెల్లించాడు.",
  "kn-IN": "ಇಂದು ಆಯುಷ್ ತನ್ನ ಸಾಲಕ್ಕೆ ಇನ್ನೂರು ರೂಪಾಯಿ ನಗದು ಪಾವತಿಸಿದನು.",
  "ml-IN": "ഇന്ന് ആയുഷ് തന്റെ കടത്തിൽ ഇരുനൂറ് രൂപ പണമായി അടച്ചു.",
  "ur-IN": "آج آیوش نے اپنے ادھار کے دو سو روپے نقد ادا کیے۔",
};

const config = loadConfig(false).groq;
if (!config)
  throw new Error("Configure GROQ_API_KEY before running the live checks.");
if (new URL(config.endpoint).origin !== "https://api.groq.com")
  throw new Error("The live check requires the official Groq endpoint.");

const interpreter = groqInterpreter(config);
const selected = process.argv.slice(2);
if (selected.some((code) => !spokenLocales.some((locale) => locale === code)))
  throw new Error("Unknown locale.");
for (const locale of spokenLocales.filter(
  (code) => !selected.length || selected.includes(code),
)) {
  try {
    const interpret = () => interpreter.interpret(examples[locale], locale);
    let intent;
    try {
      intent = await interpret();
    } catch (error) {
      if (!(error instanceof GroqHttpError) || error.status !== 429)
        throw error;
      const seconds = Number(error.retryAfter || 60);
      if (!Number.isFinite(seconds) || seconds > 120) throw error;
      await new Promise((resolve) => setTimeout(resolve, (seconds + 1) * 1000));
      intent = await interpret();
    }
    const entry =
      intent.intent === "record" && intent.entries.length === 1
        ? intent.entries[0]
        : null;
    const correct =
      intent.intent === "record" &&
      /^a+yush$/i.test(intent.customerName ?? "") &&
      intent.date === "today" &&
      entry?.kind === "payment" &&
      entry.method === "cash" &&
      entry.paise === 20000;
    console.log(locale, correct ? "passed" : "unexpected interpretation");
    if (!correct) console.log("Synthetic test result:", JSON.stringify(intent));
    if (!correct) process.exitCode = 1;
  } catch (error) {
    const status =
      error instanceof Error
        ? /status (\d{3})$/.exec(error.message)?.[1]
        : undefined;
    console.error(
      locale,
      status
        ? "provider HTTP " + status
        : "provider unavailable or invalid response",
    );
    process.exitCode = 1;
    if (status === "401" || status === "403" || status === "429") break;
  }
}
