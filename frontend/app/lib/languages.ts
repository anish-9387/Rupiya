/**
 * Languages the merchant can choose to speak in. Whether the browser can
 * actually transcribe one is up to the browser; Rupiya cannot check it in
 * advance, so the screens say so rather than promise it.
 */
export type SpokenLanguage = {
  code: string;
  label: string;
  /** Understood by the built-in rules, with no AI configured. */
  rules: boolean;
};

export const SPOKEN_LANGUAGES: SpokenLanguage[] = [
  { code: "hi-IN", label: "हिन्दी · Hindi", rules: true },
  { code: "en-IN", label: "English or Hinglish (India)", rules: true },
  { code: "bn-IN", label: "বাংলা · Bengali", rules: false },
  { code: "mr-IN", label: "मराठी · Marathi", rules: false },
  { code: "gu-IN", label: "ગુજરાતી · Gujarati", rules: false },
  { code: "pa-IN", label: "ਪੰਜਾਬੀ · Punjabi", rules: false },
  { code: "ta-IN", label: "தமிழ் · Tamil", rules: false },
  { code: "te-IN", label: "తెలుగు · Telugu", rules: false },
  { code: "kn-IN", label: "ಕನ್ನಡ · Kannada", rules: false },
  { code: "ml-IN", label: "മലയാളം · Malayalam", rules: false },
  { code: "ur-IN", label: "اردو · Urdu", rules: false },
];

export const spokenLanguage = (code: string) =>
  SPOKEN_LANGUAGES.find((l) => l.code === code) ?? SPOKEN_LANGUAGES[0];

/**
 * Null when the merchant's words in `code` can be understood; otherwise
 * what to tell them.
 */
export function understandingGap(code: string, ai: string | null) {
  const language = spokenLanguage(code);
  if (language.rules || ai) return null;
  return `Your browser can listen in ${language.label}, but Rupiya’s built-in rules only understand Hindi and English. Understanding other languages needs the optional AI interpreter, which is not set up on this server. Use manual entry, or switch to Hindi or English in Settings.`;
}
