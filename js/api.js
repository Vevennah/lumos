/* LUMOS – talks to the optional Python backend (backend/app.py).
   If the server is not running, every call fails quietly and the app keeps working on its own
   with demonstration scoring and browser-only storage (exactly as before). */
var API = (function () {
  // Served by Flask → same origin. Opened as a file → try the local server.
  var BASE = location.protocol.indexOf("http") === 0 ? "" : "http://localhost:5050";
  var status = null;

  function req(method, path, body, headers, timeoutMs) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs || 10000) : null;
    var h = { "Content-Type": "application/json" };
    for (var k in headers || {}) h[k] = headers[k];
    return fetch(BASE + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) {
        if (timer) clearTimeout(timer);
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) { var e = new Error(j.error || ("HTTP " + r.status)); e.status = r.status; throw e; }
          return j;
        });
      });
  }

  return {
    init: function () {
      return req("GET", "/api/health", null, null, 1500)
        .then(function (j) { status = j && j.ok ? j : null; return status; })
        .catch(function () { status = null; return null; });
    },
    available: function () { return !!status; },
    hosted: function () { return !!(status && status.hosted); },
    modelLoaded: function () { return !!(status && status.model && status.model.loaded); },
    status: function () { return status; },
    saveSession: function (record, consent) {
      return req("POST", "/api/sessions", {
        lang: record.lang, age: record.age, nick: record.nick, durationMs: record.durationMs,
        log: record.log, results: record.results, consent: !!consent
      }, null, 15000);
    },
    listAll: function (pin) { return req("GET", "/api/sessions", null, pin ? { "X-Admin-Pin": pin } : null, 8000); },
    deleteAll: function (pin) { return req("DELETE", "/api/sessions", null, pin ? { "X-Admin-Pin": pin } : null, 8000); },
    deleteOne: function (id, token) { return req("DELETE", "/api/sessions/" + encodeURIComponent(id) + "?token=" + encodeURIComponent(token || ""), null, null, 8000); },
    modelCard: function () { return req("GET", "/api/model", null, null, 5000); }
  };
})();
