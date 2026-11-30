export const spokenLocales = [
  "hi-IN",
  "en-IN",
  "bn-IN",
  "mr-IN",
  "gu-IN",
  "pa-IN",
  "ta-IN",
  "te-IN",
  "kn-IN",
  "ml-IN",
  "ur-IN",
] as const;

export type SpokenLocale = (typeof spokenLocales)[number];
