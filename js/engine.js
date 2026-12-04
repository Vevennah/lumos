/* LUMOS adaptive engine and demonstration scoring.
   - 2PL IRT: P(correct | θ) = 1 / (1 + exp(-a(θ - b)))
   - Bayesian update on a 121-point grid over [-4, 4]
   - Next item = max Fisher information, penalised by distance from a 0.75 target success rate
   - DRI / DCRI / CPS = transparent DEMONSTRATION formulas (not the trained CR-MTSN model)
*/

var IRT = (function () {
  var GRID = [];
  for (var i = 0; i < 121; i++) GRID.push(-4 + i * (8 / 120));
  var TARGET = 0.75;
  var PENALTY = 1.0;

  function p2pl(theta, a, b) { return 1 / (1 + Math.exp(-a * (theta - b))); }

  /* Expected ability for age: younger children are expected to find the bank harder. */
  function ageMean(age) { return -1.4 + (age - 5) * 0.4; }

  function normPdf(x, m, s) { var z = (x - m) / s; return Math.exp(-0.5 * z * z); }

  function newState(age) {
    var mu = ageMean(age);
    var post = GRID.map(function (th) { return normPdf(th, mu, 1.0); });
    return normalise({ post: post, mu: mu, used: {}, responses: [] });
  }

  function normalise(st) {
    var s = st.post.reduce(function (x, y) { return x + y; }, 0);
    st.post = st.post.map(function (v) { return v / s; });
    return st;
  }

  function estimate(st) {
    var mean = 0, v = 0;
    for (var i = 0; i < GRID.length; i++) mean += GRID[i] * st.post[i];
    for (var j = 0; j < GRID.length; j++) v += Math.pow(GRID[j] - mean, 2) * st.post[j];
    return { theta: mean, se: Math.sqrt(v) };
  }

  function update(st, item, correct) {
    for (var i = 0; i < GRID.length; i++) {
      var p = p2pl(GRID[i], item.a, item.b);
      st.post[i] *= correct ? p : 1 - p;
    }
    st.used[item.id] = true;
    return normalise(st);
  }

  function selectNext(st, items) {
    var th = estimate(st).theta, best = null, bestScore = -Infinity;
    items.forEach(function (it) {
      if (st.used[it.id]) return;
      var p = p2pl(th, it.a, it.b);
      var info = it.a * it.a * p * (1 - p);
      var score = info - PENALTY * Math.abs(p - TARGET);
      if (score > bestScore) { bestScore = score; best = it; }
    });
    return best;
  }

  return { newState: newState, update: update, selectNext: selectNext, estimate: estimate, ageMean: ageMean, p2pl: p2pl };
})();

var Scoring = (function () {
  function phi(z) { // standard normal CDF (Abramowitz–Stegun approximation)
    var t = 1 / (1 + 0.2316419 * Math.abs(z));
    var d = 0.3989423 * Math.exp(-z * z / 2);
    var p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  }
  function logistic(x) { return 1 / (1 + Math.exp(-x)); }
  function tier(v) { return v < 25 ? 0 : v < 50 ? 1 : v < 75 ? 2 : 3; }
  function median(arr) {
    if (!arr.length) return null;
    var s = arr.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  /* domainStates: { pa: irtState, ... } ; returns full result object */
  function compute(domainStates, age) {
    var mu = IRT.ageMean(age);
    var domains = {};
    DOMAINS.forEach(function (d) {
      var st = domainStates[d];
      var est = IRT.estimate(st);
      var z = est.theta - mu;                 // standing relative to age expectation
      var weakness = 1 - phi(z);              // 0 = strong, 1 = weak
      var correct = st.responses.filter(function (r) { return r.correct; }).length;
      domains[d] = {
        theta: est.theta, se: est.se, z: z, weakness: weakness,
        score: Math.round(100 * (1 - weakness)), // child-friendly 0–100 "strength"
        correct: correct, total: st.responses.length,
        medianRt: median(st.responses.map(function (r) { return r.rt; }))
      };
    });

    var w = function (d) { return domains[d].weakness; };
    // Dyslexia-domain + shared (working memory) features
    var rawDys = 0.4 * w("pa") + 0.4 * w("ra") + 0.2 * w("wm");
    // Dyscalculia-domain + shared features
    var rawDcl = 0.4 * w("ns") + 0.4 * w("ar") + 0.2 * w("wm");
    var pDys = logistic(8 * (rawDys - 0.72));
    var pDcl = logistic(8 * (rawDcl - 0.72));
    // Joint score: independence baseline raised by shared working-memory weakness
    var pComRaw = pDys * pDcl * (1 + 2 * w("wm"));
    // Coherence constraint: comorbidity cannot exceed either marginal risk
    var pCom = Math.min(pComRaw, pDys, pDcl);

    var DRI = Math.round(100 * pDys);
    var DCRI = Math.round(100 * pDcl);
    var CPS = Math.min(Math.round(100 * pCom), DRI, DCRI); // enforce again after rounding

    var pathway = CPS >= 25 ? "both" : (DRI >= 25 || DCRI >= 25) ? (DRI >= DCRI ? "read" : "math") : "general";

    return {
      domains: domains,
      DRI: DRI, DCRI: DCRI, CPS: CPS,
      CPSraw: Math.round(100 * pComRaw),
      clamped: pComRaw > Math.min(pDys, pDcl),
      tiers: { DRI: tier(DRI), DCRI: tier(DCRI), CPS: tier(CPS) },
      coherent: CPS <= Math.min(DRI, DCRI),
      pathway: pathway,
      recommended: recommendGames(domains, pathway)
    };
  }

  var GAMES_FOR = { pa: ["sound"], ra: ["letter", "word"], ns: ["dots", "bigger"], ar: ["add"], wm: ["memory"] };

  function recommendGames(domains, pathway) {
    var weak = DOMAINS.filter(function (d) { return domains[d].weakness > 0.6; });
    if (pathway === "both") { // literacy + numeracy run concurrently
      if (weak.indexOf("pa") < 0 && weak.indexOf("ra") < 0) weak.push(domains.pa.weakness > domains.ra.weakness ? "pa" : "ra");
      if (weak.indexOf("ns") < 0 && weak.indexOf("ar") < 0) weak.push(domains.ns.weakness > domains.ar.weakness ? "ns" : "ar");
    }
    if (!weak.length) {
      weak = DOMAINS.slice().sort(function (a, b) { return domains[b].weakness - domains[a].weakness; }).slice(0, 2);
    }
    var games = [];
    weak.forEach(function (d) { GAMES_FOR[d].forEach(function (g) { if (games.indexOf(g) < 0) games.push(g); }); });
    return { domains: weak, games: games };
  }

  /* Replace the demo indices with the server's CR-MTSN scores, keeping domain details from the browser.
     The coherence rule is enforced again here, so CPS <= min(DRI, DCRI) holds whatever the source. */
  function finalize(demo, model) {
    if (!model) { var d = JSON.parse(JSON.stringify(demo)); d.source = d.source || "demo"; return d; }
    var r = JSON.parse(JSON.stringify(demo));
    r.DRI = model.DRI; r.DCRI = model.DCRI;
    r.CPS = Math.min(model.CPS, model.DRI, model.DCRI);
    r.CPSraw = model.CPSraw; r.clamped = model.clamped || model.CPSraw > Math.min(model.DRI, model.DCRI);
    r.tiers = { DRI: tier(r.DRI), DCRI: tier(r.DCRI), CPS: tier(r.CPS) };
    r.coherent = r.CPS <= Math.min(r.DRI, r.DCRI);
    r.pathway = r.CPS >= 25 ? "both" : (r.DRI >= 25 || r.DCRI >= 25) ? (r.DRI >= r.DCRI ? "read" : "math") : "general";
    r.recommended = recommendGames(r.domains, r.pathway);
    r.source = "CR-MTSN";
    r.explanation = model.explanation || null;
    return r;
  }

  return { compute: compute, tier: tier, finalize: finalize, GAMES_FOR: GAMES_FOR };
})();
