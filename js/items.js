/* LUMOS item bank.
   Each item has a 2PL IRT difficulty (b) and discrimination (a).
   Option strings may be "emoji|word" – rendered as a big picture with a small label.
   answer = index of the correct option (options are shuffled on screen).
   Difficulty values are hand-set for this demonstration, not calibrated on real children. */

var DOMAINS = ["pa", "ra", "ns", "ar", "wm"];
var DOMAIN_ICON = { pa: "🎵", ra: "📖", ns: "🔢", ar: "➕", wm: "🧠" };
var DOMAIN_COLOR = { pa: "#b79cf2", ra: "#8fd3f4", ns: "#ffd97a", ar: "#f7a8c8", wm: "#9fe3c4" };
var ITEMS_PER_DOMAIN = 5;

var ITEM_BANK = {
  /* ---------------- Phonological awareness ---------------- */
  pa: {
    en: [
      { id: "pa1", b: -1.8, a: 1.2, prompt: "Which one starts with the same sound as Cat?", stim: "🐱", options: ["🚗|car", "🐶|dog", "🐟|fish"], answer: 0 },
      { id: "pa2", b: -1.2, a: 1.3, prompt: "Which word rhymes with Hat?", stim: "🎩", options: ["🦇|bat", "🐶|dog", "☀️|sun"], answer: 0 },
      { id: "pa3", b: -0.6, a: 1.3, prompt: "Which word starts with the sound /s/?", stim: "🐍 sss", options: ["☀️|sun", "🌙|moon", "🌳|tree"], answer: 0 },
      { id: "pa4", b: 0.0, a: 1.2, prompt: "Clap it out! How many parts (syllables) are in 'but-ter-fly'?", stim: "🦋", options: ["2", "3", "4"], answer: 1 },
      { id: "pa5", b: 0.5, a: 1.4, prompt: "Which word ends with the same sound as Bus?", stim: "🚌", options: ["💋|kiss", "☕|cup", "🐔|hen"], answer: 0 },
      { id: "pa6", b: 1.0, a: 1.5, prompt: "Say 'cat' without the /c/ sound. What is left?", stim: "🐱 c-at", options: ["at", "ca", "ta"], answer: 0 },
      { id: "pa7", b: 1.5, a: 1.4, prompt: "Which word starts with a different sound?", stim: "🤔", options: ["🚢|ship", "👟|shoe", "🧦|sock"], answer: 2 },
      { id: "pa8", b: 2.0, a: 1.5, prompt: "Change the first sound of 'mat' to /b/. What new word do you get?", stim: "🧘 mat → ?", options: ["bat", "mad", "tab"], answer: 0 }
    ],
    kn: [
      { id: "pa1", b: -1.8, a: 1.2, prompt: "ಮೀನು – ಇದರ ಮೊದಲ ಶಬ್ದದಿಂದಲೇ ಶುರುವಾಗುವುದು ಯಾವುದು?", stim: "🐟", options: ["🏠|ಮನೆ", "🐘|ಆನೆ", "🐄|ಹಸು"], answer: 0 },
      { id: "pa2", b: -1.2, a: 1.3, prompt: "ಹಾಲು – ಇದಕ್ಕೆ ಪ್ರಾಸವಾಗುವ ಪದ ಯಾವುದು?", stim: "🥛", options: ["🦵|ಕಾಲು", "🌳|ಮರ", "🌸|ಹೂವು"], answer: 0 },
      { id: "pa3", b: -0.6, a: 1.3, prompt: "'ಕ' ಶಬ್ದದಿಂದ ಶುರುವಾಗುವ ಪದ ಯಾವುದು?", stim: "ಕ", options: ["🚗|ಕಾರು", "🐶|ನಾಯಿ", "🌧️|ಮಳೆ"], answer: 0 },
      { id: "pa4", b: 0.0, a: 1.2, prompt: "ಚಪ್ಪಾಳೆ ತಟ್ಟು! 'ಪು-ಸ್ತ-ಕ' ಪದದಲ್ಲಿ ಎಷ್ಟು ಅಕ್ಷರಗಳಿವೆ?", stim: "📚", options: ["2", "3", "4"], answer: 1 },
      { id: "pa5", b: 0.5, a: 1.4, prompt: "'ಲು' ಶಬ್ದದಿಂದ ಕೊನೆಗೊಳ್ಳುವ ಪದ ಯಾವುದು?", stim: "…ಲು", options: ["🥛|ಹಾಲು", "🌳|ಮರ", "🏠|ಮನೆ"], answer: 0 },
      { id: "pa6", b: 1.0, a: 1.5, prompt: "'ಕಮಲ' ಪದದಿಂದ 'ಕ' ತೆಗೆದರೆ ಏನು ಉಳಿಯುತ್ತದೆ?", stim: "🪷 ಕ-ಮಲ", options: ["ಮಲ", "ಕಮ", "ಲಕ"], answer: 0 },
      { id: "pa7", b: 1.5, a: 1.4, prompt: "ಬೇರೆ ಶಬ್ದದಿಂದ ಶುರುವಾಗುವ ಪದ ಯಾವುದು?", stim: "🤔", options: ["🍌|ಬಾಳೆ", "🍯|ಬೆಲ್ಲ", "📚|ಪುಸ್ತಕ"], answer: 2 },
      { id: "pa8", b: 2.0, a: 1.5, prompt: "'ಮರ' ಪದದ ಮೊದಲ ಅಕ್ಷರವನ್ನು 'ಕ' ಮಾಡಿದರೆ ಹೊಸ ಪದ ಯಾವುದು?", stim: "🌳 ಮರ → ?", options: ["ಕರ", "ಮಕ", "ರಮ"], answer: 0 }
    ]
  },

  /* ---------------- Reading accuracy & fluency ---------------- */
  ra: {
    en: [
      { id: "ra1", b: -2.0, a: 1.1, prompt: "Tap the letter A.", stim: "A", options: ["A", "M", "O"], answer: 0, big: true },
      { id: "ra2", b: -1.2, a: 1.4, prompt: "Tap the letter b.", stim: "b", options: ["d", "b", "p", "q"], answer: 1, big: true },
      { id: "ra3", b: -0.6, a: 1.3, prompt: "Which word goes with the picture?", stim: "🐶", options: ["dog", "bog", "god"], answer: 0 },
      { id: "ra4", b: 0.0, a: 1.3, prompt: "Which word goes with the picture?", stim: "☀️", options: ["sun", "sum", "nus"], answer: 0 },
      { id: "ra5", b: 0.5, a: 1.4, prompt: "Which word is spelled correctly?", stim: "✏️", options: ["because", "becuase", "becos"], answer: 0 },
      { id: "ra6", b: 1.0, a: 1.4, prompt: "Read: 'The cat is on the bed.' Which picture matches?", stim: "The cat is on the bed.", options: ["🐱🛏️", "🐱🚗", "🐶🛏️"], answer: 0, stimText: true },
      { id: "ra7", b: 1.5, a: 1.3, prompt: "Which one is a real word?", stim: "🔍", options: ["table", "tabel", "tbale"], answer: 0 },
      { id: "ra8", b: 2.0, a: 1.5, prompt: "Read: 'Tom has a kite. It is blue.' What colour is the kite?", stim: "Tom has a kite. It is blue.", options: ["🔴|red", "🔵|blue", "🟢|green"], answer: 1, stimText: true }
    ],
    kn: [
      { id: "ra1", b: -2.0, a: 1.1, prompt: "'ಅ' ಅಕ್ಷರವನ್ನು ಒತ್ತು.", stim: "ಅ", options: ["ಅ", "ಮ", "ಕ"], answer: 0, big: true },
      { id: "ra2", b: -1.2, a: 1.4, prompt: "'ಬ' ಅಕ್ಷರವನ್ನು ಒತ್ತು.", stim: "ಬ", options: ["ಭ", "ಬ", "ವ", "ಪ"], answer: 1, big: true },
      { id: "ra3", b: -0.6, a: 1.3, prompt: "ಚಿತ್ರಕ್ಕೆ ಹೊಂದುವ ಪದ ಯಾವುದು?", stim: "🐘", options: ["ಆನೆ", "ಮನೆ", "ಆಸೆ"], answer: 0 },
      { id: "ra4", b: 0.0, a: 1.3, prompt: "ಚಿತ್ರಕ್ಕೆ ಹೊಂದುವ ಪದ ಯಾವುದು?", stim: "🌳", options: ["ಮರ", "ಮಾರ", "ರಮ"], answer: 0 },
      { id: "ra5", b: 0.5, a: 1.4, prompt: "ಸರಿಯಾಗಿ ಬರೆದ ಪದ ಯಾವುದು?", stim: "🐱", options: ["ಬೆಕ್ಕು", "ಬೆಕು", "ಬಕ್ಕು"], answer: 0 },
      { id: "ra6", b: 1.0, a: 1.4, prompt: "ಓದು: 'ಬೆಕ್ಕು ಹಾಸಿಗೆಯ ಮೇಲೆ ಇದೆ.' ಯಾವ ಚಿತ್ರ ಹೊಂದುತ್ತದೆ?", stim: "ಬೆಕ್ಕು ಹಾಸಿಗೆಯ ಮೇಲೆ ಇದೆ.", options: ["🐱🛏️", "🐱🚗", "🐶🛏️"], answer: 0, stimText: true },
      { id: "ra7", b: 1.5, a: 1.3, prompt: "ನಿಜವಾದ ಪದ ಯಾವುದು?", stim: "🔍", options: ["ಪುಸ್ತಕ", "ಪುತ್ಸಕ", "ಸ್ತಪುಕ"], answer: 0 },
      { id: "ra8", b: 2.0, a: 1.5, prompt: "ಓದು: 'ರಾಮುವಿನ ಬಳಿ ಗಾಳಿಪಟ ಇದೆ. ಅದು ನೀಲಿ ಬಣ್ಣದ್ದು.' ಗಾಳಿಪಟದ ಬಣ್ಣ ಯಾವುದು?", stim: "ರಾಮುವಿನ ಬಳಿ ಗಾಳಿಪಟ ಇದೆ. ಅದು ನೀಲಿ ಬಣ್ಣದ್ದು.", options: ["🔴|ಕೆಂಪು", "🔵|ನೀಲಿ", "🟢|ಹಸಿರು"], answer: 1, stimText: true }
    ]
  },

  /* ---------------- Number sense & subitising (same in both languages) ---------------- */
  ns: {
    common: [
      { id: "ns1", b: -2.0, a: 1.2, type: "flash", dots: 2, flashMs: 1500, options: ["1", "2", "3"], answer: 1,
        prompt: { en: "Look at the dots! How many?", kn: "ಚುಕ್ಕೆಗಳನ್ನು ನೋಡು! ಎಷ್ಟು?" } },
      { id: "ns2", b: -1.5, a: 1.2, options: ["🍎🍎🍎", "🍎🍎🍎🍎🍎"], answer: 1, stim: "⚖️",
        prompt: { en: "Which group has more apples?", kn: "ಯಾವ ಗುಂಪಿನಲ್ಲಿ ಹೆಚ್ಚು ಸೇಬುಗಳಿವೆ?" } },
      { id: "ns3", b: -1.0, a: 1.3, type: "flash", dots: 4, flashMs: 1200, options: ["3", "4", "5"], answer: 1,
        prompt: { en: "Look at the dots! How many?", kn: "ಚುಕ್ಕೆಗಳನ್ನು ನೋಡು! ಎಷ್ಟು?" } },
      { id: "ns4", b: -0.5, a: 1.3, options: ["7", "4"], answer: 0, big: true, stim: "🔢",
        prompt: { en: "Which number is bigger?", kn: "ಯಾವ ಸಂಖ್ಯೆ ದೊಡ್ಡದು?" } },
      { id: "ns5", b: 0.0, a: 1.4, type: "flash", dots: 5, flashMs: 1000, options: ["4", "5", "6"], answer: 1,
        prompt: { en: "Quick look! How many dots?", kn: "ಬೇಗ ನೋಡು! ಎಷ್ಟು ಚುಕ್ಕೆಗಳು?" } },
      { id: "ns6", b: 0.5, a: 1.4, options: ["18", "20", "21"], answer: 1, stim: "17, 18, 19, ❓",
        prompt: { en: "What number comes after 19?", kn: "19 ರ ನಂತರ ಯಾವ ಸಂಖ್ಯೆ ಬರುತ್ತದೆ?" } },
      { id: "ns7", b: 1.0, a: 1.5, options: ["38", "83"], answer: 1, big: true, stim: "🔢",
        prompt: { en: "Which number is bigger?", kn: "ಯಾವ ಸಂಖ್ಯೆ ದೊಡ್ಡದು?" } },
      { id: "ns8", b: 1.5, a: 1.4, type: "flash", dots: 7, flashMs: 800, options: ["6", "7", "8"], answer: 1,
        prompt: { en: "Super quick! How many dots?", kn: "ತುಂಬಾ ಬೇಗ! ಎಷ್ಟು ಚುಕ್ಕೆಗಳು?" } },
      { id: "ns9", b: 2.0, a: 1.5, options: ["45", "30", "62"], answer: 0, stim: "🎯 50",
        prompt: { en: "Which number is closest to 50?", kn: "50 ಕ್ಕೆ ಅತಿ ಹತ್ತಿರವಿರುವ ಸಂಖ್ಯೆ ಯಾವುದು?" } }
    ]
  },

  /* ---------------- Arithmetic & symbol recognition ---------------- */
  ar: {
    common: [
      { id: "ar1", b: -2.0, a: 1.2, stim: "🍎🍎 + 🍎", options: ["2", "3", "4"], answer: 1,
        prompt: { en: "How many apples altogether?", kn: "ಒಟ್ಟು ಎಷ್ಟು ಸೇಬುಗಳು?" } },
      { id: "ar2", b: -1.5, a: 1.3, stim: "6", options: ["9", "6", "8"], answer: 1, big: true,
        prompt: { en: "Tap the number six (6).", kn: "ಆರು (6) ಸಂಖ್ಯೆಯನ್ನು ಒತ್ತು." } },
      { id: "ar3", b: -1.0, a: 1.3, stim: "2 + 3 = ?", options: ["4", "5", "6"], answer: 1,
        prompt: { en: "What is 2 + 3?", kn: "2 + 3 ಎಷ್ಟು?" } },
      { id: "ar4", b: -0.5, a: 1.4, stim: "5 ❓ 2 = 7", options: ["+", "−", "×"], answer: 0, big: true,
        prompt: { en: "Which sign makes this true?", kn: "ಯಾವ ಚಿಹ್ನೆ ಇದನ್ನು ಸರಿ ಮಾಡುತ್ತದೆ?" } },
      { id: "ar5", b: 0.0, a: 1.3, stim: "9 − 4 = ?", options: ["5", "6", "4"], answer: 0,
        prompt: { en: "What is 9 − 4?", kn: "9 − 4 ಎಷ್ಟು?" } },
      { id: "ar6", b: 0.5, a: 1.4, stim: "7 + 8 = ?", options: ["14", "15", "16"], answer: 1,
        prompt: { en: "What is 7 + 8?", kn: "7 + 8 ಎಷ್ಟು?" } },
      { id: "ar7", b: 1.0, a: 1.5, stim: "3 × 4 = ?", options: ["7", "12", "14"], answer: 1,
        prompt: { en: "What is 3 × 4?", kn: "3 × 4 ಎಷ್ಟು?" } },
      { id: "ar8", b: 1.5, a: 1.4, stim: "25 + 17 = ?", options: ["32", "42", "41"], answer: 1,
        prompt: { en: "What is 25 + 17?", kn: "25 + 17 ಎಷ್ಟು?" } },
      { id: "ar9", b: 2.0, a: 1.5, stim: "36 ÷ 6 = ?", options: ["5", "6", "7"], answer: 1,
        prompt: { en: "What is 36 ÷ 6?", kn: "36 ÷ 6 ಎಷ್ಟು?" } }
    ]
  },

  /* ---------------- Visuospatial working memory (Corsi-style grid) ---------------- */
  wm: {
    common: [
      { id: "wm1", b: -2.0, a: 1.2, type: "corsi", span: 2, grid: 3 },
      { id: "wm2", b: -1.2, a: 1.3, type: "corsi", span: 3, grid: 3 },
      { id: "wm3", b: -0.4, a: 1.4, type: "corsi", span: 3, grid: 4 },
      { id: "wm4", b: 0.3, a: 1.4, type: "corsi", span: 4, grid: 3 },
      { id: "wm5", b: 1.0, a: 1.5, type: "corsi", span: 4, grid: 4 },
      { id: "wm6", b: 1.6, a: 1.5, type: "corsi", span: 5, grid: 4 },
      { id: "wm7", b: 2.2, a: 1.5, type: "corsi", span: 6, grid: 4 }
    ].map(function (it) {
      it.prompt = { en: "Watch the boxes light up, then tap them in the same order.", kn: "ಹೊಳೆಯುವ ಡಬ್ಬಿಗಳನ್ನು ನೋಡು, ನಂತರ ಅದೇ ಕ್ರಮದಲ್ಲಿ ಒತ್ತು." };
      return it;
    })
  }
};

/* Return the item list for a domain in the chosen language, with prompt resolved to a string. */
function getItems(domain, lang) {
  var bank = ITEM_BANK[domain];
  var list = bank.common || bank[lang] || bank.en;
  return list.map(function (it) {
    var c = {};
    for (var k in it) c[k] = it[k];
    if (typeof c.prompt === "object") c.prompt = c.prompt[lang] || c.prompt.en;
    c.domain = domain;
    return c;
  });
}
