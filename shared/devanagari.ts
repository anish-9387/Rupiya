/**
 * Turns Hindi written in Devanagari, which is what browsers return when the
 * speech language is Hindi, into Roman letters. The interface uses `toLatin`
 * to show the merchant Hinglish ("Ayush ne aaj"); the phrase rules use
 * `romanize`, which also remembers each word's original spelling.
 *
 * Known words come from a dictionary, so "दिए" becomes exactly "diye".
 * Anything else, usually a customer's name, is transliterated letter by
 * letter ("रमेश" → "ramesh") and later matched against the customer list,
 * which asks the merchant whenever the match is not exact.
 */

/** Devanagari word → the spelling the phrase rules know. */
const WORDS: Record<string, string> = {
  // grammar
  ने: "ne", का: "ka", की: "ki", के: "ke", को: "ko", से: "se", में: "mein",
  और: "aur", फिर: "phir", तो: "toh",
  // verbs
  दिया: "diya", दिए: "diye", दिये: "diye", दी: "di", दे: "de",
  लिया: "liya", लिए: "liye", लिये: "liye", ली: "li", ले: "le",
  गया: "gaya", गई: "gayi", गयी: "gayi", गए: "gaye", गये: "gaye",
  था: "tha", थी: "thi", थे: "the", है: "hai", हैं: "hain",
  किया: "kiya", किए: "kiye", किये: "kiye", जमा: "jama",
  // ledger words
  उधार: "udhaar", उधारी: "udhaar", सामान: "samaan", माल: "maal",
  बाकी: "baaki", बाक़ी: "baaki", बकाया: "bakaya",
  नकद: "nakad", नक़द: "nakad", नगद: "nagad", कैश: "cash", कॅश: "cash",
  यूपीआई: "upi", बिक्री: "bikri", सेल: "sale", खर्चा: "kharcha", खर्च: "kharch",
  एक्सपेंस: "expense", क्रेडिट: "credit",
  रुपये: "rupaye", रुपए: "rupaye", रूपये: "rupaye", रूपए: "rupaye",
  रुपया: "rupiya", रुपयों: "rupaye", रु: "rs",
  // time
  आज: "aaj", कल: "kal",
  // hedges and spelled-out numbers: recognised so they can be asked about
  लगभग: "lagbhag", करीब: "kareeb", क़रीब: "kareeb", शायद: "shayad", कुछ: "kuch",
  एक: "ek", दो: "do", तीन: "teen", चार: "chaar", पांच: "paanch", पाँच: "paanch",
  छह: "chhe", सात: "saat", आठ: "aath", नौ: "nau", दस: "das", बीस: "bees",
  तीस: "tees", चालीस: "chalis", पचास: "pachas", डेढ़: "dedh", ढाई: "dhai",
  सौ: "sau", हजार: "hazaar", हज़ार: "hazaar", लाख: "lakh",
  // words the rules refuse, given a readable spelling to quote back
  नहीं: "nahi", नही: "nahi", मत: "mat",
  // fillers
  हाँ: "haan", हां: "haan", जी: "ji", भाई: "bhai", भैया: "bhaiya", अच्छा: "accha",
  // questions
  कितना: "kitna", कितने: "kitne", पैसा: "paisa", पैसे: "paise",
  आया: "aaya", आए: "aaye", आये: "aaye", किसका: "kiska", किसके: "kiske",
  किस: "kis", पूरा: "poora", हिसाब: "hisaab", खाता: "khata",
  बताओ: "batao", बता: "bata", दिखाओ: "dikhao", दिखा: "dikha",
  स्टेटमेंट: "statement", मैच: "match", करो: "karo", कर: "kar",
};

const DICTIONARY = new Map(
  Object.entries(WORDS).map(([word, roman]) => [word.normalize("NFC"), roman]),
);

const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n",
  च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
};
/** Consonant + nukta (़): the Urdu and loanword sounds. */
const NUKTA: Record<string, string> = {
  क: "q", ख: "kh", ग: "g", ज: "z", ड: "r", ढ: "rh", फ: "f", य: "y",
};
const VOWELS: Record<string, string> = {
  अ: "a", आ: "a", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ऋ: "ri",
  ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o",
};
const SIGNS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};
const NUKTA_SIGN = "़";
const VIRAMA = "्";
const NASAL = new Set(["ं", "ँ"]); // anusvara, chandrabindu
const VISARGA = "ः";
const DIGIT_ZERO = 0x0966;

/** Letter-by-letter, with the silent final "a" dropped ("रमेश" → "ramesh"). */
function transliterate(word: string) {
  const out: string[] = [];
  const chars = [...word];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (c in CONSONANTS) {
      const nukta = chars[i + 1] === NUKTA_SIGN;
      if (nukta) i++;
      out.push(nukta ? (NUKTA[c] ?? CONSONANTS[c]) : CONSONANTS[c]);
      const next = chars[i + 1];
      if (next === VIRAMA) i++;
      else if (next in SIGNS) {
        const last = i + 2 === chars.length;
        // Names end in a short "i"/"u" sound: लक्ष्मी → lakshmi, राजू → raju.
        out.push(last && next === "ी" ? "i" : last && next === "ू" ? "u" : SIGNS[next]);
        i++;
      } else out.push("a");
    } else if (c in VOWELS) out.push(VOWELS[c]);
    else if (NASAL.has(c)) out.push("n");
    else if (c === VISARGA) out.push("h");
    else if (c >= "०" && c <= "९")
      out.push(String(c.charCodeAt(0) - DIGIT_ZERO));
  }
  const roman = out.join("");
  const lastChar = chars[chars.length - 1];
  const inherentA = lastChar in CONSONANTS || lastChar === NUKTA_SIGN;
  return inherentA && chars.length > 1 ? roman.replace(/a$/, "") : roman;
}

const capitalized = (word: string) =>
  word.charAt(0).toUpperCase() + word.slice(1);

/** Calls `each` with every Devanagari word and its Roman spelling. */
function convert(
  text: string,
  each: (roman: string, word: string, known: boolean) => string,
) {
  return text
    .normalize("NFC")
    .replace(/यू\s*पी\s*आई/g, "UPI")
    .replace(/[ऀ-ॣ०-ॿ]+/g, (word) => {
      const known = DICTIONARY.get(word);
      return each(known ?? transliterate(word), word, known !== undefined);
    });
}

/**
 * Hindi as the merchant would type it in Hinglish: "आयुष ने आज ₹200 दिए।"
 * becomes "Ayush ne aaj ₹200 diye." Words outside the dictionary are
 * usually names, so they are capitalised. Text already in Latin letters is
 * left untouched.
 */
export function toLatin(text: string) {
  if (!/[ऀ-ॿ]/.test(text)) return text;
  const latin = convert(text, (roman, _word, known) =>
    known || /^\d+$/.test(roman) ? roman : capitalized(roman),
  )
    .replace(/\s*[।॥]/g, ".")
    .replace(/\s+/g, " ")
    .trim();
  return capitalized(latin);
}

export type Romanized = {
  text: string;
  /** Roman token → the Devanagari word it came from, to quote it back. */
  origins: Map<string, string>;
};

/** For the phrase rules: Roman words, with sentence breaks as commas. */
export function romanize(text: string): Romanized {
  const origins = new Map<string, string>();
  const romanText = convert(text.replace(/[।॥]/g, ","), (roman, word) => {
    origins.set(roman, word);
    return roman;
  });
  return { text: romanText, origins };
}
