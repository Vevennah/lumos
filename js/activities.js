/* LUMOS learning-support games.
   Each game generates practice questions at level 1–3. Level goes up after 2 correct in a row
   and down after a mistake, so practice stays at a comfortable challenge. */

function rnd(n) { return Math.floor(Math.random() * n); }
function pick(arr) { return arr[rnd(arr.length)]; }
function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function sample(arr, n) { return shuffle(arr).slice(0, n); }

var WORD_GROUPS = {
  en: {
    b: ["🚌|bus", "🍌|banana", "🐝|bee", "🛏️|bed"],
    c: ["🐱|cat", "🚗|car", "🎂|cake", "☕|cup"],
    s: ["☀️|sun", "🧦|sock", "⭐|star", "🐍|snake"],
    m: ["🌙|moon", "🥛|milk", "🐭|mouse", "🗺️|map"],
    f: ["🐟|fish", "🦊|fox", "🐸|frog", "🦶|foot"],
    d: ["🐶|dog", "🦆|duck", "🥁|drum", "🚪|door"]
  },
  kn: {
    "ಮ": ["🏠|ಮನೆ", "🐟|ಮೀನು", "🌳|ಮರ", "🌧️|ಮಳೆ"],
    "ಬ": ["🐱|ಬೆಕ್ಕು", "🍌|ಬಾಳೆಹಣ್ಣು", "🚌|ಬಸ್", "🍯|ಬೆಲ್ಲ"],
    "ಹ": ["🐄|ಹಸು", "🌸|ಹೂವು", "🥛|ಹಾಲು", "🐍|ಹಾವು"],
    "ಕ": ["🚗|ಕಾರು", "🐒|ಕೋತಿ", "👁️|ಕಣ್ಣು", "🦵|ಕಾಲು"],
    "ಚ": ["🌙|ಚಂದ್ರ", "🦋|ಚಿಟ್ಟೆ", "🥄|ಚಮಚ", "☔|ಛತ್ರಿ"]
  }
};
// ಛತ್ರಿ starts with ಛ (aspirated) – keep it out of the ಚ group to avoid confusion
WORD_GROUPS.kn["ಚ"] = ["🌙|ಚಂದ್ರ", "🦋|ಚಿಟ್ಟೆ", "🥄|ಚಮಚ"];

var LETTER_SETS = {
  en: [["A", "M", "O", "S"], ["b", "d", "p", "q"], ["m", "w", "n", "u"]],
  kn: [["ಅ", "ಮ", "ಕ", "ಸ"], ["ಬ", "ಭ", "ವ", "ಪ"], ["ದ", "ಧ", "ಡ", "ಢ"]]
};

var KN_WORDS = [
  { e: "🌳", w: "ಮರ", shown: "ಮ _", ans: "ರ", opts: ["ರ", "ಲ", "ನ"] },
  { e: "🐘", w: "ಆನೆ", shown: "ಆ _", ans: "ನೆ", opts: ["ನೆ", "ಮೆ", "ಲೆ"] },
  { e: "🐄", w: "ಹಸು", shown: "ಹ _", ans: "ಸು", opts: ["ಸು", "ಳು", "ಡು"] },
  { e: "🚗", w: "ಕಾರು", shown: "ಕಾ _", ans: "ರು", opts: ["ರು", "ಲು", "ನು"] },
  { e: "🐟", w: "ಮೀನು", shown: "ಮೀ _", ans: "ನು", opts: ["ನು", "ರು", "ಸು"] },
  { e: "🏠", w: "ಮನೆ", shown: "_ ನೆ", ans: "ಮ", opts: ["ಮ", "ಬ", "ಕ"] },
  { e: "🥛", w: "ಹಾಲು", shown: "_ ಲು", ans: "ಹಾ", opts: ["ಹಾ", "ಸಾ", "ಬಾ"] }
];
var EN_WORDS = [["🐱", "cat"], ["☀️", "sun"], ["🐶", "dog"], ["🐷", "pig"], ["🛏️", "bed"], ["🐔", "hen"], ["☕", "cup"], ["🗺️", "map"], ["🚌", "bus"], ["🦊", "fox"]];

var GAMES = {
  sound: { icon: "🎵", domain: "pa", titleKey: "g_sound", descKey: "g_sound_d",
    make: function (lang, level) {
      var groups = WORD_GROUPS[lang], keys = Object.keys(groups);
      var k = pick(keys), pair = sample(groups[k], 2);
      var others = keys.filter(function (x) { return x !== k; });
      var nDistract = level === 1 ? 1 : 2;
      var distract = sample(others, nDistract).map(function (o) { return pick(groups[o]); });
      var target = pair[0].split("|");
      return { prompt: t("q_sound") + " " + target[1] + "?", stim: target[0], options: [pair[1]].concat(distract), answer: 0 };
    } },
  letter: { icon: "🔤", domain: "ra", titleKey: "g_letter", descKey: "g_letter_d",
    make: function (lang, level) {
      var set = LETTER_SETS[lang][Math.min(level, 3) - 1];
      var opts = sample(set, level + 1);
      return { prompt: t("q_letter") + " " + opts[0], stim: opts[0], options: opts, answer: 0, big: true };
    } },
  word: { icon: "🧩", domain: "ra", titleKey: "g_word", descKey: "g_word_d",
    make: function (lang, level) {
      if (lang === "kn") {
        var w = pick(KN_WORDS);
        return { prompt: t("q_word"), stim: w.e + "  " + w.shown, options: w.opts.slice(), answer: 0, big: true };
      }
      var p = pick(EN_WORDS), word = p[1];
      var idx = level >= 3 ? 0 : 1; // level 3: missing first letter
      var ans = word[idx];
      var pool = idx === 1 ? ["a", "e", "i", "o", "u"] : "bcdfghmnprst".split("");
      var distract = sample(pool.filter(function (x) { return x !== ans; }), 2);
      var shown = word.split("").map(function (c, i) { return i === idx ? "_" : c; }).join(" ");
      return { prompt: t("q_word"), stim: p[0] + "  " + shown, options: [ans].concat(distract), answer: 0, big: true };
    } },
  dots: { icon: "🔵", domain: "ns", titleKey: "g_dots", descKey: "g_dots_d",
    make: function (lang, level) {
      var ranges = [[1, 4], [3, 6], [5, 9]], r = ranges[level - 1];
      var n = r[0] + rnd(r[1] - r[0] + 1);
      var opts = [n, n + 1, n - 1 < 1 ? n + 2 : n - 1].map(String);
      return { type: "flash", dots: n, flashMs: [1500, 1100, 800][level - 1], prompt: t("howMany"), options: opts, answer: 0 };
    } },
  bigger: { icon: "⚖️", domain: "ns", titleKey: "g_bigger", descKey: "g_bigger_d",
    make: function (lang, level) {
      var a, b;
      if (level === 1) { a = 1 + rnd(9); do { b = 1 + rnd(9); } while (b === a); }
      else if (level === 2) { a = 10 + rnd(40); do { b = 10 + rnd(40); } while (b === a); }
      else { a = 20 + rnd(80); b = a + (rnd(2) ? 1 : -1) * (1 + rnd(5)); }
      var big = Math.max(a, b), small = Math.min(a, b);
      return { prompt: t("q_bigger"), stim: "🔢", options: [String(big), String(small)], answer: 0, big: true };
    } },
  add: { icon: "🍎", domain: "ar", titleKey: "g_add", descKey: "g_add_d",
    make: function (lang, level) {
      var max = [5, 10, 20][level - 1];
      var a = 1 + rnd(Math.floor(max / 2)), b = 1 + rnd(max - a);
      if (a + b > max) b = max - a;
      var s = a + b;
      var stim = level < 3 ? new Array(a + 1).join("🍎") + " + " + new Array(b + 1).join("🍎") : a + " + " + b + " = ?";
      var opts = [s, s + 1, s - 1 < 0 ? s + 2 : s - 1].map(String);
      return { prompt: level < 3 ? t("q_add") : a + " + " + b + " = ?", stim: stim, options: opts, answer: 0 };
    } },
  memory: { icon: "🧠", domain: "wm", titleKey: "g_memory", descKey: "g_memory_d",
    make: function (lang, level) {
      return { type: "corsi", span: level + 1, grid: 3, prompt: t("g_memory_d") };
    } }
};
var GAME_ORDER = ["sound", "letter", "word", "dots", "bigger", "add", "memory"];
var ROUNDS_PER_GAME = 6;
