import type { Book, Review } from "../../../shared/contracts";
import { describe } from "./describe";

const vocabulary = {
  hi: {
    payment: "भुगतान मिला",
    credit: "उधार बिक्री",
    sale: "बिक्री",
    expense: "खर्च",
    cash: "नकद",
    due: "बकाया",
    advance: "अग्रिम",
    settled: "हिसाब बराबर",
    saved: "दर्ज हो गया",
    collected: "आज मिली राशि",
    customer: "कौन सा ग्राहक?",
    amount: "कितने रुपये?",
    method: "नकद या यूपीआई?",
  },
  bn: {
    payment: "টাকা পাওয়া গেছে",
    credit: "বাকিতে বিক্রি",
    sale: "বিক্রি",
    expense: "খরচ",
    cash: "নগদ",
    due: "বাকি",
    advance: "অগ্রিম",
    settled: "হিসাব মিটেছে",
    saved: "জমা হয়েছে",
    collected: "আজকের আদায়",
    customer: "কোন গ্রাহক?",
    amount: "কত টাকা?",
    method: "নগদ না ইউপিআই?",
  },
  mr: {
    payment: "पैसे मिळाले",
    credit: "उधारीची विक्री",
    sale: "विक्री",
    expense: "खर्च",
    cash: "रोख",
    due: "बाकी",
    advance: "आगाऊ रक्कम",
    settled: "हिशोब पूर्ण",
    saved: "नोंद झाली",
    collected: "आजची जमा",
    customer: "कोणता ग्राहक?",
    amount: "किती रुपये?",
    method: "रोख की यूपीआय?",
  },
  gu: {
    payment: "ચુકવણી મળી",
    credit: "ઉધાર વેચાણ",
    sale: "વેચાણ",
    expense: "ખર્ચ",
    cash: "રોકડ",
    due: "બાકી",
    advance: "આગોતરી રકમ",
    settled: "હિસાબ પૂરો",
    saved: "નોંધ થઈ",
    collected: "આજની વસૂલાત",
    customer: "કયો ગ્રાહક?",
    amount: "કેટલા રૂપિયા?",
    method: "રોકડ કે યુપીઆઈ?",
  },
  pa: {
    payment: "ਭੁਗਤਾਨ ਮਿਲਿਆ",
    credit: "ਉਧਾਰ ਵਿਕਰੀ",
    sale: "ਵਿਕਰੀ",
    expense: "ਖਰਚਾ",
    cash: "ਨਕਦ",
    due: "ਬਕਾਇਆ",
    advance: "ਪੇਸ਼ਗੀ",
    settled: "ਹਿਸਾਬ ਪੂਰਾ",
    saved: "ਦਰਜ ਹੋ ਗਿਆ",
    collected: "ਅੱਜ ਦੀ ਵਸੂਲੀ",
    customer: "ਕਿਹੜਾ ਗਾਹਕ?",
    amount: "ਕਿੰਨੇ ਰੁਪਏ?",
    method: "ਨਕਦ ਜਾਂ ਯੂਪੀਆਈ?",
  },
  ta: {
    payment: "பணம் பெறப்பட்டது",
    credit: "கடன் விற்பனை",
    sale: "விற்பனை",
    expense: "செலவு",
    cash: "ரொக்கம்",
    due: "நிலுவை",
    advance: "முன்பணம்",
    settled: "கணக்கு முடிந்தது",
    saved: "பதிவானது",
    collected: "இன்றைய வரவு",
    customer: "எந்த வாடிக்கையாளர்?",
    amount: "எத்தனை ரூபாய்?",
    method: "ரொக்கமா அல்லது யுபிஐயா?",
  },
  te: {
    payment: "చెల్లింపు అందింది",
    credit: "అప్పుపై అమ్మకం",
    sale: "అమ్మకం",
    expense: "ఖర్చు",
    cash: "నగదు",
    due: "బకాయి",
    advance: "ముందస్తు చెల్లింపు",
    settled: "బకాయి లేదు",
    saved: "నమోదైంది",
    collected: "ఈరోజు వసూలు",
    customer: "ఏ ఖాతాదారు?",
    amount: "ఎన్ని రూపాయలు?",
    method: "నగదు లేదా యూపీఐ?",
  },
  kn: {
    payment: "ಪಾವತಿ ಸ್ವೀಕರಿಸಲಾಗಿದೆ",
    credit: "ಸಾಲದ ಮಾರಾಟ",
    sale: "ಮಾರಾಟ",
    expense: "ಖರ್ಚು",
    cash: "ನಗದು",
    due: "ಬಾಕಿ",
    advance: "ಮುಂಗಡ",
    settled: "ಬಾಕಿ ಇಲ್ಲ",
    saved: "ದಾಖಲಾಗಿದೆ",
    collected: "ಇಂದಿನ ವಸೂಲಿ",
    customer: "ಯಾವ ಗ್ರಾಹಕರು?",
    amount: "ಎಷ್ಟು ರೂಪಾಯಿ?",
    method: "ನಗದು ಅಥವಾ ಯುಪಿಐ?",
  },
  ml: {
    payment: "പണം ലഭിച്ചു",
    credit: "കടമായി വിൽപ്പന",
    sale: "വിൽപ്പന",
    expense: "ചെലവ്",
    cash: "പണം",
    due: "ബാക്കി",
    advance: "മുൻകൂർ തുക",
    settled: "കണക്ക് തീർന്നു",
    saved: "രേഖപ്പെടുത്തി",
    collected: "ഇന്നത്തെ വരവ്",
    customer: "ഏത് ഉപഭോക്താവ്?",
    amount: "എത്ര രൂപ?",
    method: "പണമോ യുപിഐയോ?",
  },
  ur: {
    payment: "ادائیگی موصول ہوئی",
    credit: "ادھار فروخت",
    sale: "فروخت",
    expense: "خرچ",
    cash: "نقد",
    due: "بقایا",
    advance: "پیشگی رقم",
    settled: "حساب برابر",
    saved: "درج ہو گیا",
    collected: "آج کی وصولی",
    customer: "کون سا گاہک؟",
    amount: "کتنے روپے؟",
    method: "نقد یا یو پی آئی؟",
  },
};
type Words = typeof vocabulary.hi;

function wordsFor(language: string): Words | undefined {
  const primary = language.toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(vocabulary, primary)
    ? vocabulary[primary as keyof typeof vocabulary]
    : undefined;
}

function money(paise: number, language: string) {
  return new Intl.NumberFormat(language, {
    style: "currency",
    currency: "INR",
    currencyDisplay: "name",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(Math.abs(paise) / 100);
}

function balance(paise: number, words: Words, language: string) {
  if (!paise) return words.settled;
  return (paise > 0 ? words.due : words.advance) + " " + money(paise, language);
}

export function reviewSpeech(review: Review, book: Book, language: string) {
  language = language.replaceAll("_", "-");
  const words = wordsFor(language);
  if (words && "proposal" in review) {
    const proposal = review.proposal;
    const person = book.customers.find((c) => c.id === proposal.customer);
    const parts = [person?.name, person?.detail];
    for (const entry of proposal.entries) {
      const method =
        entry.method === "cash" ? words.cash : entry.method?.toUpperCase();
      parts.push(
        [words[entry.kind], money(entry.paise, language), method]
          .filter(Boolean)
          .join(" "),
      );
    }
    if (proposal.date)
      parts.push(
        new Intl.DateTimeFormat(language, {
          dateStyle: "long",
          timeZone: "Asia/Kolkata",
        }).format(new Date(proposal.date)),
      );
    if (proposal.after !== null)
      parts.push(balance(proposal.after, words, language));
    return { text: parts.filter(Boolean).join(". "), language };
  }
  if (words && "question" in review) {
    const prompt = review.choices
      ? words.customer
      : review.ask && words[review.ask.field];
    if (prompt) return { text: prompt, language };
  }
  if (
    words &&
    "view" in review &&
    review.view === "home" &&
    review.answer.startsWith("Collected today: ")
  ) {
    return {
      text: review.answer.replace("Collected today:", words.collected),
      language,
    };
  }
  const text =
    "proposal" in review
      ? describe(review.proposal, book.customers)
      : "question" in review
        ? review.question
        : review.answer;
  return { text, language: language.startsWith("en") ? language : "en-IN" };
}

export function savedSpeech(
  customerId: string | null,
  book: Book,
  english: string,
  language: string,
) {
  language = language.replaceAll("_", "-");
  const words = wordsFor(language);
  if (!words)
    return {
      text: english,
      language: language.startsWith("en") ? language : "en-IN",
    };
  const person = book.customers.find((c) => c.id === customerId);
  const text = person
    ? [words.saved, person.name, balance(person.balance, words, language)].join(
        ". ",
      )
    : words.saved;
  return { text, language };
}
