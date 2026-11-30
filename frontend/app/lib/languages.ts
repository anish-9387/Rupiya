import { regionalPhrases } from "../../../shared/regional-phrases";
import type { SpokenLocale } from "../../../shared/spoken-locales";
import { toLatin } from "../../../shared/devanagari";
/**
 * Languages the merchant can choose to speak in. Whether the browser can
 * actually transcribe one is up to the browser; Rupiya cannot check it in
 * advance, so the screens say so rather than promise it.
 */
export type SpokenLanguage = {
  code: SpokenLocale;
  label: string;
};

export const SPOKEN_LANGUAGES: SpokenLanguage[] = [
  { code: "hi-IN", label: "हिन्दी · Hindi" },
  { code: "en-IN", label: "English or Hinglish (India)" },
  { code: "bn-IN", label: "বাংলা · Bengali" },
  { code: "mr-IN", label: "मराठी · Marathi" },
  { code: "gu-IN", label: "ગુજરાતી · Gujarati" },
  { code: "pa-IN", label: "ਪੰਜਾਬੀ · Punjabi" },
  { code: "ta-IN", label: "தமிழ் · Tamil" },
  { code: "te-IN", label: "తెలుగు · Telugu" },
  { code: "kn-IN", label: "ಕನ್ನಡ · Kannada" },
  { code: "ml-IN", label: "മലയാളം · Malayalam" },
  { code: "ur-IN", label: "اردو · Urdu" },
];

export const spokenLanguage = (code: string) =>
  SPOKEN_LANGUAGES.find((l) => l.code === code) ?? SPOKEN_LANGUAGES[0];

export function exampleFor(code: string) {
  const phrases = regionalPhrases[code];
  if (!phrases)
    return "Ayush ka 500 rupaye baaki tha, aaj 200 UPI se diya aur 100 ka samaan udhaar le gaya.";
  const ayush = Object.keys(phrases.names).find(
    (name) => phrases.names[name] === "Ayush",
  )!;
  return phrases.payment
    .replace("{name}", ayush)
    .replace("{amount}", "200")
    .replace("{method}", phrases.cash);
}

export function transcriptFor(words: string, language: string) {
  return language === "hi-IN" || language === "en-IN" ? toLatin(words) : words;
}
