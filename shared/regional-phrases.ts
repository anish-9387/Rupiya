export interface RegionalPhrases {
  numbers: Record<string, number>;
  names: Record<string, string>;
  payment: string;
  cash: string;
  upi: string;
  credit: string;
  collections: string;
  cashSale: string;
  cashExpense: string;
}

export const regionalPhrases: Record<string, RegionalPhrases> = {
  "bn-IN": {
    numbers: { একশো: 100, দুইশো: 200, তিনশো: 300, পাঁচশো: 500, পঞ্চাশ: 50 },
    names: { রমেশ: "Ramesh", আয়ুষ: "Ayush", মীনা: "Meena" },
    payment: "{name} {amount} টাকা {method} দিল",
    cash: "নগদ",
    upi: "ইউপিআই দিয়ে",
    credit: "{name} {amount} টাকার জিনিস বাকিতে নিল",
    collections: "আজ কত টাকা এসেছে",
    cashSale: "নগদ বিক্রি",
    cashExpense: "নগদ খরচ",
  },
  "mr-IN": {
    numbers: { शंभर: 100, दोनशे: 200, तीनशे: 300, पाचशे: 500, पन्नास: 50 },
    names: { रमेश: "Ramesh", आयुष: "Ayush", मीना: "Meena" },
    payment: "{name}ने {amount} रुपये {method} दिले",
    cash: "रोख",
    upi: "यूपीआयने",
    credit: "{name}ने {amount} रुपयांचा माल उधारीवर घेतला",
    collections: "आज किती पैसे आले",
    cashSale: "रोख विक्री",
    cashExpense: "रोख खर्च",
  },
  "gu-IN": {
    numbers: { સો: 100, બસો: 200, ત્રણસો: 300, પાંચસો: 500, પચાસ: 50 },
    names: { રમેશ: "Ramesh", આયુષ: "Ayush", મીના: "Meena" },
    payment: "{name}ે {amount} રૂપિયા {method} આપ્યા",
    cash: "રોકડ",
    upi: "યુપીઆઈથી",
    credit: "{name}ે {amount} રૂપિયાનો સામાન ઉધાર લીધો",
    collections: "આજે કેટલા પૈસા આવ્યા",
    cashSale: "રોકડ વેચાણ",
    cashExpense: "રોકડ ખર્ચ",
  },
  "pa-IN": {
    numbers: {
      ਸੌ: 100,
      "ਦੋ ਸੌ": 200,
      "ਤਿੰਨ ਸੌ": 300,
      "ਪੰਜ ਸੌ": 500,
      ਪੰਜਾਹ: 50,
    },
    names: { ਰਮੇਸ਼: "Ramesh", ਆਯੁਸ਼: "Ayush", ਮੀਨਾ: "Meena" },
    payment: "{name} ਨੇ {amount} ਰੁਪਏ {method} ਦਿੱਤੇ",
    cash: "ਨਕਦ",
    upi: "ਯੂਪੀਆਈ ਰਾਹੀਂ",
    credit: "{name} ਨੇ {amount} ਰੁਪਏ ਦਾ ਸਮਾਨ ਉਧਾਰ ਲਿਆ",
    collections: "ਅੱਜ ਕਿੰਨੇ ਪੈਸੇ ਆਏ",
    cashSale: "ਨਕਦ ਵਿਕਰੀ",
    cashExpense: "ਨਕਦ ਖਰਚਾ",
  },
  "ta-IN": {
    numbers: { நூறு: 100, இருநூறு: 200, முந்நூறு: 300, ஐநூறு: 500, ஐம்பது: 50 },
    names: { ரமேஷ்: "Ramesh", ஆயுஷ்: "Ayush", மீனா: "Meena" },
    payment: "{name} {amount} ரூபாய் {method} கொடுத்தார்",
    cash: "பணமாக",
    upi: "யுபிஐ மூலம்",
    credit: "{name} {amount} ரூபாய்க்கு கடனில் பொருள் வாங்கினார்",
    collections: "இன்று எவ்வளவு பணம் வந்தது",
    cashSale: "ரொக்க விற்பனை",
    cashExpense: "ரொக்க செலவு",
  },
  "te-IN": {
    numbers: {
      వంద: 100,
      "రెండు వందలు": 200,
      "మూడు వందలు": 300,
      "ఐదు వందలు": 500,
      యాభై: 50,
    },
    names: { రమేష్: "Ramesh", ఆయుష్: "Ayush", మీనా: "Meena" },
    payment: "{name} {amount} రూపాయలు {method} ఇచ్చారు",
    cash: "నగదుగా",
    upi: "యూపీఐ ద్వారా",
    credit: "{name} {amount} రూపాయల సరుకును అప్పుగా తీసుకున్నారు",
    collections: "ఈ రోజు ఎంత డబ్బు వచ్చింది",
    cashSale: "నగదు అమ్మకం",
    cashExpense: "నగదు ఖర్చు",
  },
  "kn-IN": {
    numbers: { ನೂರು: 100, ಇನ್ನೂರು: 200, ಮುನ್ನೂರು: 300, ಐನೂರು: 500, ಐವತ್ತು: 50 },
    names: { ರಮೇಶ್: "Ramesh", ಆಯುಷ್: "Ayush", ಮೀನಾ: "Meena" },
    payment: "{name} {amount} ರೂಪಾಯಿ {method} ಕೊಟ್ಟರು",
    cash: "ನಗದಾಗಿ",
    upi: "ಯುಪಿಐ ಮೂಲಕ",
    credit: "{name} {amount} ರೂಪಾಯಿಯ ಸಾಮಾನು ಸಾಲವಾಗಿ ತೆಗೆದುಕೊಂಡರು",
    collections: "ಇಂದು ಎಷ್ಟು ಹಣ ಬಂತು",
    cashSale: "ನಗದು ಮಾರಾಟ",
    cashExpense: "ನಗದು ಖರ್ಚು",
  },
  "ml-IN": {
    numbers: {
      നൂറ്: 100,
      ഇരുനൂറ്: 200,
      മുന്നൂറ്: 300,
      അഞ്ഞൂറ്: 500,
      അമ്പത്: 50,
    },
    names: { രമേഷ്: "Ramesh", ആയുഷ്: "Ayush", മീന: "Meena" },
    payment: "{name} {amount} രൂപ {method} നൽകി",
    cash: "പണമായി",
    upi: "യുപിഐ വഴി",
    credit: "{name} {amount} രൂപയുടെ സാധനങ്ങൾ കടമായി വാങ്ങി",
    collections: "ഇന്ന് എത്ര പണം കിട്ടി",
    cashSale: "പണമായുള്ള വിൽപ്പന",
    cashExpense: "പണമായുള്ള ചെലവ്",
  },
  "ur-IN": {
    numbers: { سو: 100, "دو سو": 200, "تین سو": 300, "پانچ سو": 500, پچاس: 50 },
    names: { رمیش: "Ramesh", آیوش: "Ayush", مینا: "Meena" },
    payment: "{name} نے {amount} روپے {method} دیے",
    cash: "نقد",
    upi: "یو پی آئی سے",
    credit: "{name} نے {amount} روپے کا سامان ادھار لیا",
    collections: "آج کتنے پیسے آئے",
    cashSale: "نقد فروخت",
    cashExpense: "نقد خرچ",
  },
};
