/* LUMOS – main app: screens, navigation, assessment flow, results, games, Student Profile. */

var LUMOS_STATE = { lang: "en", age: null, nick: "", session: null, lastResultId: null, busy: false };
var app = document.getElementById("app");
var STORE_KEY = "lumos_sessions_v1";

/* ---------------- helpers ---------------- */
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function el(html) { var d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstChild; }
function mascot(cls) { return '<img class="mascot ' + (cls || "") + '" src="assets/lumo.svg" alt="Lumo the owl">'; }
function setScreen(html) { stopSpeech(); app.innerHTML = '<section class="screen">' + html + "</section>"; window.scrollTo(0, 0); }

function loadSessions() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch (e) { return []; } }
function saveSessions(list) { try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch (e) { /* storage unavailable – results stay in memory */ } }
var memorySessions = []; // fallback if localStorage is blocked
function allSessions() { var s = loadSessions(); return s.length ? s : memorySessions.slice(); }
function resultsOf(rec) { return Scoring.finalize(rec.results, rec.model); }
function updateLocalRecord(rec) {
  var list = loadSessions();
  for (var i = 0; i < list.length; i++) if (list[i].id === rec.id) list[i] = rec;
  saveSessions(list);
  for (var j = 0; j < memorySessions.length; j++) if (memorySessions[j].id === rec.id) memorySessions[j] = rec;
}

function toast(msg) {
  var tEl = document.getElementById("toast");
  if (!tEl) { tEl = el('<div class="toast" id="toast"></div>'); document.body.appendChild(tEl); }
  tEl.textContent = msg; tEl.classList.add("show");
  clearTimeout(tEl._h); tEl._h = setTimeout(function () { tEl.classList.remove("show"); }, 900);
}
function confetti(n) {
  var bits = ["⭐", "🌟", "✨", "🎉", "💜", "💛", "💙"];
  for (var i = 0; i < (n || 30); i++) {
    var c = el('<span class="confetti">' + pick(bits) + "</span>");
    c.style.left = Math.random() * 100 + "vw";
    c.style.animationDuration = 2 + Math.random() * 2.5 + "s";
    c.style.animationDelay = Math.random() * .8 + "s";
    document.body.appendChild(c);
    setTimeout(function (x) { x.remove(); }.bind(null, c), 5500);
  }
}
function applyLangChrome() {
  document.documentElement.lang = LUMOS_STATE.lang;
  document.getElementById("brandName").textContent = t("appName");
  document.getElementById("grownupLabel").textContent = t("grownups");
  document.getElementById("grownupHint").textContent = t("holdToOpen");
  document.getElementById("footerDisclaimer").textContent = t("disclaimerShort");
}

/* ---------------- speech (browser text-to-speech, works offline where voices are installed) ---------------- */
var voices = [];
function refreshVoices() { if (window.speechSynthesis) voices = speechSynthesis.getVoices(); }
if (window.speechSynthesis) { refreshVoices(); speechSynthesis.onvoiceschanged = refreshVoices; }
function voiceFor(lang) {
  var pref = lang === "kn" ? ["kn-IN", "kn"] : ["en-IN", "en-GB", "en-US", "en"];
  for (var i = 0; i < pref.length; i++) {
    var v = voices.filter(function (x) { return x.lang && x.lang.replace("_", "-").toLowerCase().indexOf(pref[i].toLowerCase()) === 0; })[0];
    if (v) return v;
  }
  return null;
}
function canSpeak() { return !!window.speechSynthesis && !!voiceFor(LUMOS_STATE.lang); }
function speak(text, btn) {
  if (!window.speechSynthesis) return false;
  var v = voiceFor(LUMOS_STATE.lang);
  if (!v) return false;
  speechSynthesis.cancel();
  var u = new SpeechSynthesisUtterance(text);
  u.voice = v; u.lang = v.lang; u.rate = 0.85; u.pitch = 1.1;
  if (btn) { btn.classList.add("talking"); u.onend = u.onerror = function () { btn.classList.remove("talking"); }; }
  speechSynthesis.speak(u);
  return true;
}
function stopSpeech() { if (window.speechSynthesis) speechSynthesis.cancel(); }
function optionSpeech(o) { return o.indexOf("|") >= 0 ? o.split("|")[1] : (/[\wಀ-೿]/.test(o) ? o : ""); }

/* ---------------- grown-ups button (press and hold 2 s) ---------------- */
(function () {
  var btn = document.getElementById("grownupBtn"), fill = btn.querySelector(".gu-fill"), timer = null, start = 0;
  function begin(e) {
    if (e) e.preventDefault();
    if (timer) return;
    start = Date.now();
    timer = setInterval(function () {
      var p = Math.min(1, (Date.now() - start) / 2000);
      fill.style.width = p * 100 + "%";
      if (p >= 1) { end(); showParent(); }
    }, 50);
  }
  function end() { clearInterval(timer); timer = null; fill.style.width = "0"; }
  btn.addEventListener("pointerdown", begin);
  ["pointerup", "pointerleave", "pointercancel"].forEach(function (ev) { btn.addEventListener(ev, end); });
  btn.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") begin(e); });
  btn.addEventListener("keyup", end);
  btn.addEventListener("contextmenu", function (e) { e.preventDefault(); });
})();
document.getElementById("brandBtn").addEventListener("click", function () {
  if (LUMOS_STATE.session && !LUMOS_STATE.session.finished) return; // don't lose an assessment in progress
  showWelcome(0);
});

/* =========================================================
   1. WELCOME (3 small steps: language → age → how to play)
   ========================================================= */
function showWelcome(step) {
  if (API.hosted() && !LUMOS_STATE.consent) return showConsent();
  LUMOS_STATE.session = null;
  applyLangChrome();
  var dots = '<div class="steps-dots">' + [0, 1, 2].map(function (i) { return '<i class="' + (i === step ? "on" : "") + '"></i>'; }).join("") + "</div>";

  if (step === 0) {
    setScreen(
      '<div class="card center">' +
        '<div class="mascot-wrap">' + mascot() + '<div class="bubble">' + t("hello") + "</div></div>" +
        "<h1>" + t("appName") + "</h1><p class='muted'>" + t("tagline") + "</p>" +
        "<h2>" + t("chooseLang") + "</h2>" +
        '<div class="choice-row">' +
          '<button class="lang-btn ' + (LUMOS_STATE.lang === "en" ? "selected" : "") + '" data-lang="en"><span>🔤</span>English</button>' +
          '<button class="lang-btn ' + (LUMOS_STATE.lang === "kn" ? "selected" : "") + '" data-lang="kn"><span>ಅ</span>ಕನ್ನಡ</button>' +
        "</div>" +
        '<button class="btn" id="next0">' + t("next") + " ➜</button>" + dots +
      "</div>");
    app.querySelectorAll(".lang-btn").forEach(function (b) {
      b.onclick = function () { LUMOS_STATE.lang = b.dataset.lang; showWelcome(0); };
    });
    document.getElementById("next0").onclick = function () { showWelcome(1); };
  }

  if (step === 1) {
    var ages = "";
    for (var a = 5; a <= 12; a++) ages += '<button class="age-btn ' + (LUMOS_STATE.age === a ? "selected" : "") + '" data-age="' + a + '">' + a + "</button>";
    setScreen(
      '<div class="card center">' +
        '<div class="mascot-wrap">' + mascot("small") + '<div class="bubble">' + t("howOld") + "</div></div>" +
        '<div class="choice-row">' + ages + "</div>" +
        '<p><label for="nick">' + t("nickname") + '</label><br><input id="nick" class="nick-input" maxlength="20" autocomplete="off" placeholder="' + t("nicknamePh") + '" value="' + esc(LUMOS_STATE.nick) + '"></p>' +
        '<div class="btn-row"><button class="btn ghost" id="back1">⬅ ' + t("back") + '</button><button class="btn" id="next1" ' + (LUMOS_STATE.age ? "" : "disabled") + ">" + t("next") + " ➜</button></div>" + dots +
      "</div>");
    app.querySelectorAll(".age-btn").forEach(function (b) {
      b.onclick = function () {
        LUMOS_STATE.age = +b.dataset.age;
        app.querySelectorAll(".age-btn").forEach(function (x) { x.classList.toggle("selected", x === b); });
        document.getElementById("next1").disabled = false;
      };
    });
    document.getElementById("nick").oninput = function (e) { LUMOS_STATE.nick = e.target.value.trim(); };
    document.getElementById("back1").onclick = function () { showWelcome(0); };
    document.getElementById("next1").onclick = function () { showWelcome(2); };
  }

  if (step === 2) {
    setScreen(
      '<div class="card center">' +
        '<div class="mascot-wrap">' + mascot("small") + '<div class="bubble">' + t("howToPlay") + "</div></div>" +
        '<div class="ins-grid">' +
          '<div class="ins"><span class="ico">🔊</span><b>' + t("ins1") + "</b>" + t("ins1d") + "</div>" +
          '<div class="ins"><span class="ico">👆</span><b>' + t("ins2") + "</b>" + t("ins2d") + "</div>" +
          '<div class="ins"><span class="ico">😊</span><b>' + t("ins3") + "</b>" + t("ins3d") + "</div>" +
        "</div>" +
        (canSpeak() ? "" : '<p class="muted">🔇 ' + t("noVoice") + "</p>") +
        '<div class="btn-row"><button class="btn ghost" id="back2">⬅ ' + t("back") + '</button><button class="btn yellow" id="go">🚀 ' + t("start") + "</button></div>" + dots +
      "</div>");
    document.getElementById("back2").onclick = function () { showWelcome(1); };
    document.getElementById("go").onclick = startAssessment;
  }
}

/* =========================================================
   2. ASSESSMENT (5 domains × 5 adaptive questions)
   ========================================================= */
function startAssessment() {
  var s = { id: "S" + Date.now(), startedAt: Date.now(), lang: LUMOS_STATE.lang, age: LUMOS_STATE.age, nick: LUMOS_STATE.nick,
    dIndex: 0, states: {}, items: {}, log: [], finished: false };
  DOMAINS.forEach(function (d) { s.states[d] = IRT.newState(s.age); s.items[d] = getItems(d, s.lang); });
  LUMOS_STATE.session = s;
  showDomainIntro();
}

function totalAnswered() { return LUMOS_STATE.session.log.length; }

function progressHtml() {
  var s = LUMOS_STATE.session, total = DOMAINS.length * ITEMS_PER_DOMAIN, n = totalAnswered();
  var chips = DOMAINS.map(function (d, i) {
    var cls = i < s.dIndex ? "done" : i === s.dIndex ? "active" : "";
    return '<div class="chip ' + cls + '" title="' + esc(t("domains")[d]) + '">' + DOMAIN_ICON[d] + "</div>";
  }).join("");
  return '<div class="progress-wrap"><div class="domain-chips">' + chips + '</div><div class="bar"><div style="width:' + (100 * n / total) + '%"></div></div>' +
    '<div class="qcount">' + t("question") + " " + Math.min(n + 1, total) + " " + t("of") + " " + total + "</div></div>";
}

function showDomainIntro() {
  var d = DOMAINS[LUMOS_STATE.session.dIndex];
  setScreen(progressHtml() +
    '<div class="card center"><span class="world-ico">' + DOMAIN_ICON[d] + "</span><h1>" + t("domains")[d] + "</h1>" +
    '<button class="btn" id="enter">' + t("continue") + " ➜</button></div>");
  document.getElementById("enter").onclick = nextQuestion;
}

function nextQuestion() {
  var s = LUMOS_STATE.session, d = DOMAINS[s.dIndex], st = s.states[d];
  if (st.responses.length >= ITEMS_PER_DOMAIN) { return domainDone(); }
  var item = IRT.selectNext(st, s.items[d]);
  if (!item) return domainDone();
  setScreen(progressHtml() + '<div id="qhost"></div>');
  renderQuestion(document.getElementById("qhost"), item, "assess", function (correct, rt, detail) {
    IRT.update(st, item, correct);
    var est = IRT.estimate(st);
    st.responses.push({ id: item.id, correct: correct, rt: rt });
    s.log.push({ domain: d, id: item.id, b: item.b, a: item.a, correct: correct, rt: Math.round(rt), thetaAfter: +est.theta.toFixed(2), detail: detail || null });
    setTimeout(nextQuestion, 900);
  });
}

function domainDone() {
  var s = LUMOS_STATE.session, d = DOMAINS[s.dIndex];
  s.dIndex++;
  if (s.dIndex >= DOMAINS.length) return finishAssessment();
  confetti(18); Sound.star();
  setScreen(progressHtml() +
    '<div class="card center"><div class="mascot-wrap">' + mascot("cheer") + '<div class="bubble">' + pick(t("encourage")) + "</div></div>" +
    "<h2>" + t("domainDone") + " " + t("domains")[d] + "! " + DOMAIN_ICON[d] + '</h2><div class="stars-row">⭐⭐⭐</div>' +
    '<button class="btn" id="cont">' + t("continue") + " ➜</button></div>");
  document.getElementById("cont").onclick = showDomainIntro;
}

function finishAssessment() {
  var s = LUMOS_STATE.session;
  s.finished = true;
  var res = Scoring.compute(s.states, s.age);
  var record = { id: s.id, date: new Date().toISOString(), lang: s.lang, age: s.age, nick: s.nick,
    durationMs: Date.now() - s.startedAt, results: res, model: null, source: "offline", log: s.log };
  var list = loadSessions(); list.unshift(record); saveSessions(list);
  memorySessions.unshift(record);
  LUMOS_STATE.lastResultId = s.id;
  confetti(50); Sound.star();
  setScreen('<div class="card center"><div class="mascot-wrap">' + mascot("cheer") + '<div class="bubble">' + t("allDone") + "</div></div>" +
    '<div class="stars-row">🌟🌟🌟🌟🌟</div><button class="btn yellow" id="seeRes">' + t("seeResults") + " ✨</button></div>");
  var btn = document.getElementById("seeRes");
  btn.onclick = function () { showResults(record); };
  // Send to the Python server (if running) for CR-MTSN scoring + storage; the app works the same without it.
  if (API.available()) {
    btn.disabled = true; btn.textContent = "⏳ " + t("saving");
    API.saveSession(record, LUMOS_STATE.consent).then(function (resp) {
      record.serverId = resp.id; record.token = resp.token;
      record.model = resp.model || null;
      record.source = resp.model ? "model" : "demo";
      updateLocalRecord(record);
    }).catch(function () { /* server problem: keep demonstration scoring */ }).then(function () {
      btn.disabled = false; btn.textContent = t("seeResults") + " ✨";
    });
  }
}

/* ---------------- question renderer (used by assessment and games) ----------------
   mode "assess": neutral, encouraging feedback (child is not told right/wrong while being screened)
   mode "learn":  real feedback for practice                                                       */
function renderQuestion(host, q, mode, done) {
  var type = q.type || "choice";
  var speechText = q.prompt + (q.options ? " … " + q.options.map(optionSpeech).filter(Boolean).join(", ") : "");
  var head = '<div class="mascot-wrap" style="justify-content:flex-start">' + mascot("small") + '<div class="bubble" id="mbubble">' + esc(q.prompt) + "</div>" +
    '<button class="speak-btn" id="speakBtn" aria-label="' + t("listen") + '">🔊</button></div>';
  host.innerHTML = '<div class="card q-card">' + head + '<div id="qbody"></div></div>';
  var speakBtn = document.getElementById("speakBtn");
  speakBtn.onclick = function () { if (!speak(speechText, speakBtn)) toast("🔇"); };
  var body = document.getElementById("qbody");

  function feedback(correct, optBtn, allBtns, correctBtn) {
    var bubble = document.getElementById("mbubble"), m = host.querySelector(".mascot");
    m.classList.remove("cheer"); void m.offsetWidth; m.classList.add("cheer");
    if (mode === "assess") {
      Sound.neutral();
      if (optBtn) optBtn.classList.add("picked");
      var msg = pick(t("neutral")); bubble.textContent = msg; toast(msg);
    } else {
      if (correct) Sound.good(); else Sound.soft();
      if (correct) { if (optBtn) optBtn.classList.add("right"); bubble.textContent = pick(t("encourage")); toast("⭐ " + t("wellDone")); }
      else { if (optBtn) optBtn.classList.add("wrong"); if (correctBtn) correctBtn.classList.add("right"); bubble.textContent = t("tryAgain"); toast("💜 " + t("tryAgain")); }
    }
  }

  function renderOptions(container, enabledAt) {
    var order = shuffle(q.options.map(function (o, i) { return i; }));
    var wrap = el('<div class="options"></div>');
    var btns = [];
    order.forEach(function (i) {
      var o = q.options[i], html;
      if (o.indexOf("|") >= 0) { var p = o.split("|"); html = '<span class="emo">' + p[0] + '</span><span class="lbl">' + esc(p[1]) + "</span>"; }
      else html = esc(o);
      var b = el('<button class="opt ' + (q.big ? "big" : "") + '" data-i="' + i + '">' + html + "</button>");
      btns.push(b); wrap.appendChild(b);
    });
    container.appendChild(wrap);
    var t0 = enabledAt || performance.now();
    var correctBtn = btns.filter(function (b) { return +b.dataset.i === q.answer; })[0];
    btns.forEach(function (b) {
      b.onclick = function () {
        if (wrap.classList.contains("locked")) return;
        wrap.classList.add("locked");
        stopSpeech();
        var correct = +b.dataset.i === q.answer;
        feedback(correct, b, btns, correctBtn);
        done(correct, performance.now() - t0, { chose: q.options[+b.dataset.i] });
      };
    });
    return wrap;
  }

  if (type === "choice") {
    if (q.stim) body.appendChild(el('<div class="stim ' + (q.stimText ? "text" : "") + '">' + esc(q.stim) + "</div>"));
    renderOptions(body);
    if (mode === "assess" || mode === "learn") setTimeout(function () { speak(speechText, speakBtn); }, 250);
  }

  if (type === "flash") {
    var box = el('<div class="dot-box"></div>');
    placeDots(box, q.dots);
    body.appendChild(box);
    var holder = el('<div style="opacity:.35;pointer-events:none"></div>');
    body.appendChild(holder);
    speak(q.prompt, speakBtn);
    renderOptions(holder);
    setTimeout(function () {
      box.innerHTML = '<div class="cover">❓</div>';
      holder.style.opacity = 1; holder.style.pointerEvents = "auto";
      // reset timer start to when dots disappear
      var wrap = holder.querySelector(".options"), t0 = performance.now();
      wrap.querySelectorAll(".opt").forEach(function (b) {
        b.onclick = function () {
          if (wrap.classList.contains("locked")) return;
          wrap.classList.add("locked");
          var correct = +b.dataset.i === q.answer;
          var cb = wrap.querySelector('[data-i="' + q.answer + '"]');
          feedback(correct, b, null, cb);
          done(correct, performance.now() - t0, { dots: q.dots, chose: q.options[+b.dataset.i] });
        };
      });
    }, q.flashMs + 600); // short lead-in so the child has time to look
  }

  if (type === "corsi") {
    var g = q.grid, cells = g * g;
    var grid = el('<div class="corsi watching" style="grid-template-columns:repeat(' + g + ',1fr)"></div>');
    for (var i = 0; i < cells; i++) grid.appendChild(el('<button data-c="' + i + '" aria-label="box ' + (i + 1) + '"></button>'));
    var msg = el('<div class="corsi-msg center">👀 ' + t("watch") + "</div>");
    body.appendChild(msg); body.appendChild(grid);
    var seq = sample(Array.apply(null, { length: cells }).map(function (_, i) { return i; }), q.span);
    var taps = [], t0 = 0, btns = grid.querySelectorAll("button");
    speak(q.prompt, speakBtn);
    var k = 0;
    function show() {
      if (k >= seq.length) {
        grid.classList.remove("watching");
        msg.textContent = "👆 " + t("yourTurn");
        t0 = performance.now();
        return;
      }
      var b = btns[seq[k]];
      b.classList.add("lit"); Sound.box(seq[k]);
      setTimeout(function () { b.classList.remove("lit"); k++; setTimeout(show, 300); }, 700);
    }
    setTimeout(show, 1400);
    btns.forEach(function (b) {
      b.onclick = function () {
        if (grid.classList.contains("watching") || taps.length >= seq.length) return;
        taps.push(+b.dataset.c); Sound.box(+b.dataset.c);
        b.classList.add("tapped");
        setTimeout(function () { b.classList.remove("tapped"); }, 300);
        if (taps.length === seq.length) {
          grid.classList.add("watching");
          var correct = taps.every(function (c, i) { return c === seq[i]; });
          if (mode === "learn" && !correct) seq.forEach(function (c) { btns[c].classList.add("lit"); });
          feedback(correct, null);
          done(correct, performance.now() - t0, { span: q.span, seq: seq, taps: taps });
        }
      };
    });
  }
}

function placeDots(box, n) {
  var W = Math.min(320, window.innerWidth * 0.8) - 50, H = 220 - 50, pts = [], tries = 0;
  while (pts.length < n && tries < 2000) {
    tries++;
    var x = 6 + Math.random() * W, y = 6 + Math.random() * H;
    if (pts.every(function (p) { return Math.hypot(p[0] - x, p[1] - y) > 48; })) pts.push([x, y]);
  }
  pts.forEach(function (p) {
    var d = el('<span class="dot"></span>'); d.style.left = p[0] + "px"; d.style.top = p[1] + "px"; box.appendChild(d);
  });
}

/* =========================================================
   3. RESULTS (child-friendly)
   ========================================================= */
var TIER_COLOR = ["#5cc98f", "#ffcc4d", "#ffa65c", "#f47a9f"];
function gauge(value, tier) {
  var len = Math.PI * 80, off = len * (1 - value / 100);
  return '<svg class="gauge" viewBox="0 0 190 110" aria-hidden="true">' +
    '<path d="M15 100 A80 80 0 0 1 175 100" fill="none" stroke="#efe8ff" stroke-width="20" stroke-linecap="round"/>' +
    '<path d="M15 100 A80 80 0 0 1 175 100" fill="none" stroke="' + TIER_COLOR[tier] + '" stroke-width="20" stroke-linecap="round" stroke-dasharray="' + len + '" stroke-dashoffset="' + off + '"/>' +
    '<text class="val" x="95" y="96" text-anchor="middle">' + value + "</text></svg>";
}
function meterHtml(title, value, tier, explain) {
  return '<div class="meter"><h3>' + title + "</h3>" + gauge(value, tier) +
    '<div class="tier-pill tier-' + tier + '">' + t("tiers")[tier] + "</div><p>" + explain + '</p><p class="muted">' + t("tierExplain")[tier] + "</p></div>";
}

function showResults(rec) {
  var r = resultsOf(rec);
  LUMOS_STATE.session = null;
  var bars = DOMAINS.map(function (d) {
    var dd = r.domains[d];
    return '<div class="dbar"><div class="ico">' + DOMAIN_ICON[d] + '</div><div><div class="name">' + t("domains")[d] + '</div><div class="track"><div class="fill" style="width:' + dd.score + "%;background:" + DOMAIN_COLOR[d] + '"></div></div></div><div class="pct">' + dd.score + "</div></div>";
  }).join("");
  setScreen(
    '<div class="card center"><div class="mascot-wrap">' + mascot() + '<div class="bubble">' + t("wellDone") + " " + (rec.nick ? esc(rec.nick) + "! " : "") + "🌟</div></div><h1>" + t("results") + "</h1></div>" +
    '<div class="meters">' +
      meterHtml("📖 " + t("readingIdx"), r.DRI, r.tiers.DRI, t("driExplain")) +
      meterHtml("🔢 " + t("mathIdx"), r.DCRI, r.tiers.DCRI, t("dcriExplain")) +
      meterHtml("🤝 " + t("bothIdx"), r.CPS, r.tiers.CPS, t("cpsExplain")) +
    "</div>" +
    '<div class="center">' + (r.coherent ? '<span class="coherence">✅ ' + t("coherence") + "</span>" : "") + "</div>" +
    '<div class="demo-note">⚠️ ' + (r.source === "CR-MTSN" ? t("modelNote") : t("demoNote")) + "<br>" + t("disclaimerShort") + "</div>" +
    '<div class="card"><h2 class="center">' + t("yourGames") + ' 🌈</h2><div class="domain-bars">' + bars + "</div></div>" +
    '<div class="btn-row"><button class="btn yellow" id="toGames">🎮 ' + t("play") + '</button><button class="btn sky" id="toParent">👪 ' + t("grownups") + '</button><button class="btn ghost" id="again">🔄 ' + t("startAgain") + "</button></div>");
  document.getElementById("toGames").onclick = function () { showGames(rec); };
  document.getElementById("toParent").onclick = function () { showParent(rec.id); };
  document.getElementById("again").onclick = function () { showWelcome(0); };
}

/* =========================================================
   4. LEARNING SUPPORT
   ========================================================= */
function latestRecord() {
  var list = allSessions();
  if (LUMOS_STATE.lastResultId) { var f = list.filter(function (x) { return x.id === LUMOS_STATE.lastResultId; })[0]; if (f) return f; }
  return list[0] || null;
}

function showGames(rec) {
  rec = rec || latestRecord();
  LUMOS_STATE.session = null;
  var recGames = rec ? resultsOf(rec).recommended.games : [];
  function card(key) {
    var g = GAMES[key], isRec = recGames.indexOf(key) >= 0;
    return '<button class="game-card ' + (isRec ? "rec" : "") + '" data-g="' + key + '">' + (isRec ? '<span class="badge">⭐ ' + t("recommended") + "</span>" : "") +
      '<span class="ico">' + g.icon + "</span><b>" + t(g.titleKey) + "</b><small>" + t(g.descKey) + "</small></button>";
  }
  var recHtml = recGames.length ? "<h2>⭐ " + t("recommended") + '</h2><div class="game-grid">' + recGames.map(card).join("") + "</div>" : "";
  var rest = GAME_ORDER.filter(function (k) { return recGames.indexOf(k) < 0; });
  setScreen(
    '<div class="card center"><div class="mascot-wrap">' + mascot("small") + '<div class="bubble">' + t("play") + " 🎮</div></div></div>" +
    recHtml + (rest.length ? "<h2>" + t("allGames") + '</h2><div class="game-grid">' + rest.map(card).join("") + "</div>" : "") +
    '<div class="btn-row"><button class="btn ghost" id="home">🏠 ' + t("home") + "</button></div>");
  app.querySelectorAll(".game-card").forEach(function (b) { b.onclick = function () { playGame(b.dataset.g, rec); }; });
  document.getElementById("home").onclick = function () { showWelcome(0); };
}

function playGame(key, rec) {
  var g = GAMES[key], level = 1, streak = 0, round = 0, stars = 0, results = [];
  function starRow() {
    var s = "";
    for (var i = 0; i < ROUNDS_PER_GAME; i++) s += i < results.length ? (results[i] ? "⭐" : "💜") : "⚪";
    return '<div class="game-progress">' + s + "</div>";
  }
  function next() {
    if (round >= ROUNDS_PER_GAME) return finish();
    var q = g.make(LUMOS_STATE.lang, level);
    setScreen('<h2 class="center">' + g.icon + " " + t(g.titleKey) + "</h2>" + starRow() + '<div id="qhost"></div>' +
      '<div class="btn-row"><button class="btn ghost small" id="quit">⬅ ' + t("moreGames") + "</button></div>");
    document.getElementById("quit").onclick = function () { showGames(rec); };
    renderQuestion(document.getElementById("qhost"), q, "learn", function (correct) {
      results.push(correct); round++;
      if (correct) { stars++; streak++; if (streak >= 2 && level < 3) { level++; streak = 0; } }
      else { streak = 0; if (level > 1) level--; }
      setTimeout(next, correct ? 1000 : 1700);
    });
  }
  function finish() {
    confetti(30); Sound.star();
    setScreen('<div class="card center"><div class="mascot-wrap">' + mascot("cheer") + '<div class="bubble">' + t("gameOver") + "</div></div>" + starRow() +
      "<h2>" + stars + " / " + ROUNDS_PER_GAME + " " + t("stars") + "</h2>" +
      '<div class="btn-row"><button class="btn yellow" id="again">🔄 ' + t("playAgain") + '</button><button class="btn" id="more">🎮 ' + t("moreGames") + "</button></div></div>");
    document.getElementById("again").onclick = function () { playGame(key, rec); };
    document.getElementById("more").onclick = function () { showGames(rec); };
  }
  next();
}

/* =========================================================
   5. STUDENT PROFILE (for parents and teachers)
   ========================================================= */
function fmtTime(ms) {
  var s = Math.round(ms / 1000), m = Math.floor(s / 60);
  return (m ? m + " " + t("minutes") + " " : "") + (s % 60) + " " + t("seconds");
}

function gatherSessions() {
  var local = allSessions();
  if (!API.available() || (API.hosted() && !LUMOS_STATE.pin)) return Promise.resolve(local);
  return API.listAll(LUMOS_STATE.pin).then(function (server) {
    var known = {};
    local.forEach(function (x) { if (x.serverId) known[x.serverId] = true; });
    server.forEach(function (x) {
      if (known[x.id] || !x.results) return;
      x.source = x.model ? "model" : "demo";
      local.push(x);
    });
    return local.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }).catch(function () { return local; });
}

function showParent(id) {
  if (LUMOS_STATE.session && !LUMOS_STATE.session.finished) LUMOS_STATE.session = null; // leaving an unfinished assessment discards it
  document.querySelectorAll(".confetti").forEach(function (c) { c.remove(); });
  var card = API.modelLoaded() && !LUMOS_STATE.modelCard
    ? API.modelCard().then(function (m) { LUMOS_STATE.modelCard = m; }).catch(function () {}) : Promise.resolve();
  Promise.all([gatherSessions(), card]).then(function (res) { renderParent(res[0], id); });
}

function shapHtml(r) {
  if (!r.explanation) return '<p class="muted">' + t("pd_whyNone") + "</p>";
  var ex = r.explanation, groups = DOMAINS.concat(["age"]);
  var cards = [["DRI", "📖 " + t("readingIdx")], ["DCRI", "🔢 " + t("mathIdx")], ["CPS", "🤝 " + t("bothIdx")]].map(function (k) {
    var g = ex.groups[k[0]], maxAbs = 0.5;
    groups.forEach(function (n) { maxAbs = Math.max(maxAbs, Math.abs(g[n])); });
    var rows = groups.map(function (n) {
      var v = g[n], w = Math.min(50, Math.abs(v) / maxAbs * 50);
      var label = n === "age" ? "🎂" : DOMAIN_ICON[n];
      var title = n === "age" ? t("pd_ageGroup") : t("domainsLong")[n];
      return '<div class="shap-row" title="' + esc(title) + '"><span>' + label + '</span><div class="shap-track"><div class="shap-bar ' + (v >= 0 ? "up" : "down") + '" style="width:' + w + '%"></div></div><span class="shap-val">' + (v >= 0 ? "+" : "") + v.toFixed(1) + "</span></div>";
    }).join("");
    return '<div class="shap-card"><b>' + k[1] + '</b><div class="muted" style="font-size:.9rem">' + t("pd_base") + ": " + ex.base[k[0]] + "</div>" + rows + "</div>";
  }).join("");
  return '<p class="muted">' + t("pd_whyText") + '</p><div class="shap-grid">' + cards + '</div><p class="muted" style="font-size:.85rem">Method: ' + esc(ex.method) + "</p>";
}

function modelPerfHtml() {
  var m = LUMOS_STATE.modelCard && LUMOS_STATE.modelCard.metrics;
  if (!m || !m.calibrated_test) return "";
  var c = m.calibrated_test;
  var rows = ["dyslexia", "dyscalculia", "comorbidity"].map(function (k) {
    return "<tr><td>" + k + "</td><td>" + c[k].auroc.toFixed(3) + "</td><td>" + c[k].auprc.toFixed(3) + "</td></tr>";
  }).join("");
  return "<h3>" + t("pd_modelPerf") + "</h3><table><thead><tr><th></th><th>AUROC</th><th>AUPRC</th></tr></thead><tbody>" + rows +
    '</tbody></table><p class="muted" style="font-size:.9rem">' + esc(m.disclaimer || "") + "</p>";
}

function renderParent(list, id) {
  var back = '<div class="btn-row no-print"><button class="btn ghost small" id="pdBack">⬅ ' + t("pd_back") + "</button></div>";
  var pinRow = API.hosted() ? '<div class="pin-row no-print"><input id="pinIn" type="password" inputmode="numeric" autocomplete="off" placeholder="' + t("pd_pin") + '"><button class="btn small sky" id="pinBtn">' + t("pd_pinBtn") + "</button></div>" : "";
  function wirePin() {
    var b = document.getElementById("pinBtn");
    if (!b) return;
    b.onclick = function () {
      var pin = document.getElementById("pinIn").value.trim();
      API.listAll(pin).then(function () { LUMOS_STATE.pin = pin; showParent(id); }).catch(function () { toast(t("pd_pinBad")); });
    };
  }
  if (!list.length) {
    setScreen('<div class="pd"><h1>📋 ' + t("pd_title") + "</h1>" + pinRow + "<p>" + t("pd_none") + '</p><div class="warn">' + t("pd_disclaimer") + "</div></div>" + back);
    document.getElementById("pdBack").onclick = function () { showWelcome(0); };
    wirePin();
    return;
  }
  var rec = list.filter(function (x) { return x.id === id; })[0] || list.filter(function (x) { return x.id === LUMOS_STATE.lastResultId; })[0] || list[0];
  var r = resultsOf(rec);
  var opts = list.map(function (x) {
    return '<option value="' + esc(x.id) + '" ' + (x.id === rec.id ? "selected" : "") + ">" + new Date(x.date).toLocaleString() + " – " + (x.nick ? esc(x.nick) : t("anon")) + " (" + x.age + ")</option>";
  }).join("");

  var idx = function (label, v, tier, extra) {
    return '<div class="idx"><small>' + label + '</small><div class="num">' + v + '</div><div class="mini-bar"><div style="width:' + v + "%;background:" + TIER_COLOR[tier] + '"></div></div><span class="tier-pill tier-' + tier + '">' + t("tiers")[tier] + "</span>" + (extra || "") + "</div>";
  };
  var rows = DOMAINS.map(function (d) {
    var dd = r.domains[d];
    return "<tr><td>" + DOMAIN_ICON[d] + " <b>" + t("domainsLong")[d] + "</b></td><td>" + dd.correct + " / " + dd.total + "</td>" +
      "<td>" + (dd.theta - IRT.ageMean(rec.age) >= 0 ? "+" : "") + (dd.theta - IRT.ageMean(rec.age)).toFixed(2) + " ± " + dd.se.toFixed(2) + "</td>" +
      '<td><div class="cell-bar"><div class="mini-bar"><div style="width:' + dd.score + "%;background:" + DOMAIN_COLOR[d] + '"></div></div> ' + dd.score + "</div></td>" +
      "<td>" + (dd.medianRt ? (dd.medianRt / 1000).toFixed(1) + " " + t("seconds") : "–") + "</td></tr>";
  }).join("");
  var pathKey = { both: "pd_path_both", read: "pd_path_read", math: "pd_path_math", general: "pd_path_general" }[r.pathway];
  var gamesList = r.recommended.games.map(function (k) { return "<li>" + GAMES[k].icon + " <b>" + t(GAMES[k].titleKey) + "</b> – " + t(GAMES[k].descKey) + "</li>"; }).join("");
  var tipsList = r.recommended.domains.map(function (d) { return "<li>" + DOMAIN_ICON[d] + " <b>" + t("domainsLong")[d] + ":</b> " + t("tips")[d] + "</li>"; }).join("");
  var logRows = rec.log.map(function (l, i) {
    return "<tr><td>" + (i + 1) + "</td><td>" + DOMAIN_ICON[l.domain] + " " + esc(l.id) + "</td><td>" + l.b.toFixed(1) + "</td><td>" + (l.correct ? "✔" : "✘") + "</td><td>" + (l.rt / 1000).toFixed(1) + " s</td><td>" + (+l.thetaAfter).toFixed(2) + "</td></tr>";
  }).join("");
  var clampNote = r.clamped ? '<p class="muted">' + t("pd_capped").replace("{raw}", r.CPSraw) + "</p>" : "";
  var srcKey = { model: "src_model", demo: "src_demo" }[rec.source] || "src_offline";

  setScreen(
    '<div class="pd"><h1>📋 ' + t("pd_title") + "</h1>" + pinRow + '<p class="no-print"><label>' + t("pd_session") + ': <select id="sessSel">' + opts + "</select></label></p>" +
      '<div class="warn">⚠️ ' + t("pd_disclaimer") + "</div></div>" +
    '<div class="pd"><h2>' + t("pd_summary") + '</h2><div class="kv">' +
      "<div><small>" + t("pd_child") + "</small><b>" + (rec.nick ? esc(rec.nick) : t("anon")) + "</b></div>" +
      "<div><small>" + t("pd_age") + "</small><b>" + rec.age + "</b></div>" +
      "<div><small>" + t("pd_lang") + "</small><b>" + (rec.lang === "kn" ? "ಕನ್ನಡ" : "English") + "</b></div>" +
      "<div><small>" + t("pd_date") + "</small><b>" + new Date(rec.date).toLocaleDateString() + "</b></div>" +
      "<div><small>" + t("pd_items") + "</small><b>" + rec.log.length + "</b></div>" +
      "<div><small>" + t("pd_time") + "</small><b>" + fmtTime(rec.durationMs) + "</b></div>" +
    "</div>" + (rec.serverId || rec.server ? '<p class="muted">☁️ ' + t("pd_serverOn") + "</p>" : "") + "</div>" +
    '<div class="pd"><h2>' + t("pd_indices") + '</h2><div class="idx-row">' +
      idx(t("readingIdx"), r.DRI, r.tiers.DRI) + idx(t("mathIdx"), r.DCRI, r.tiers.DCRI) + idx(t("bothIdx"), r.CPS, r.tiers.CPS) +
    "</div>" + (r.coherent ? '<span class="coherence">✅ ' + t("coherence") + " (" + r.CPS + " ≤ " + Math.min(r.DRI, r.DCRI) + ")</span>" : "") + clampNote +
    "<p><b>" + t("pd_source") + ":</b> " + t(srcKey) + "</p>" +
    '<p class="muted">' + (r.source === "CR-MTSN" ? t("modelNote") : t("demoNote")) + "</p></div>" +
    '<div class="pd"><h2>' + t("pd_why") + "</h2>" + shapHtml(r) + "</div>" +
    '<div class="pd"><h2>' + t("pd_domains") + '</h2><div style="overflow-x:auto"><table><thead><tr><th>' + t("pd_domain") + "</th><th>" + t("pd_correct") + "</th><th>" + t("pd_ability") + "</th><th>0–100</th><th>" + t("pd_rt") + "</th></tr></thead><tbody>" + rows + "</tbody></table></div></div>" +
    '<div class="pd"><h2>' + t("pd_suggest") + "</h2><p><b>" + t("pd_pathway") + ":</b> " + t(pathKey) + "</p><ul>" + gamesList + "</ul><h3>" + t("pd_tips") + "</h3><ul>" + tipsList + "</ul></div>" +
    '<div class="pd"><details><summary><b>' + t("pd_method") + "</b></summary><p>" + t("pd_methodText") + "</p>" + modelPerfHtml() +
      '<div style="overflow-x:auto"><table><thead><tr><th>#</th><th>Item</th><th>b</th><th>✔/✘</th><th>RT</th><th>θ after</th></tr></thead><tbody>' + logRows + "</tbody></table></div></details></div>" +
    '<div class="btn-row no-print"><button class="btn ghost small" id="pdBack">⬅ ' + t("pd_back") + '</button><button class="btn small" id="pdGames">🎮 ' + t("play") + '</button><button class="btn sky small" id="pdPrint">🖨️ ' + t("pd_print") + '</button><button class="btn ghost small" id="pdClear">🗑️ ' + t("pd_clear") + "</button></div>");

  wirePin();
  document.getElementById("sessSel").onchange = function (e) { showParent(e.target.value); };
  document.getElementById("pdBack").onclick = function () { showResults(rec); };
  document.getElementById("pdGames").onclick = function () { showGames(rec); };
  document.getElementById("pdPrint").onclick = function () { window.print(); };
  var clr = document.getElementById("pdClear"), armed = false;
  clr.onclick = function () {
    if (!armed) { armed = true; clr.textContent = "⚠️ " + t("pd_clearConfirm"); setTimeout(function () { armed = false; clr.textContent = "🗑️ " + t("pd_clear"); }, 4000); return; }
    var mine = allSessions();
    var serverDone = Promise.resolve();
    if (API.available()) {
      if (!API.hosted() || LUMOS_STATE.pin) serverDone = API.deleteAll(LUMOS_STATE.pin).catch(function () {});
      else serverDone = Promise.all(mine.filter(function (x) { return x.serverId; }).map(function (x) { return API.deleteOne(x.serverId, x.token).catch(function () {}); }));
    }
    serverDone.then(function () {
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      memorySessions = []; LUMOS_STATE.lastResultId = null;
      toast(t("pd_cleared"));
      showWelcome(0);
    });
  };
}

/* ---------------- consent (hosted mode only) ---------------- */
function showConsent() {
  setScreen('<div class="card center"><div class="mascot-wrap">' + mascot("small") + '<div class="bubble">👪 ' + t("consentTitle") + "</div></div>" +
    '<div class="consent-box"><p>' + t("consentText") + '</p><label><input type="checkbox" id="consentChk"> ' + t("consentAgree") + "</label>" +
    '<p class="muted">' + t("disclaimerShort") + '</p></div><button class="btn" id="consentGo" disabled>' + t("consentGo") + " ➜</button></div>");
  var chk = document.getElementById("consentChk"), go = document.getElementById("consentGo");
  chk.onchange = function () { go.disabled = !chk.checked; };
  go.onclick = function () { LUMOS_STATE.consent = true; showWelcome(0); };
}

/* ---------------- sounds ---------------- */
(function () {
  var b = document.getElementById("soundBtn");
  function paint() { b.textContent = Sound.isMuted() ? "🔕" : "🔔"; b.classList.toggle("off", Sound.isMuted()); b.title = t("sounds"); }
  b.onclick = function () { Sound.toggle(); paint(); };
  paint();
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest(".btn, .lang-btn, .age-btn, .game-card")) Sound.tap();
  });
})();

/* ---------------- start ---------------- */
showWelcome(0);
API.init().then(function () {
  if (API.hosted() && !LUMOS_STATE.consent && !LUMOS_STATE.session) showConsent();
});
