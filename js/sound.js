/* LUMOS sound effects – generated live with the Web Audio API (no audio files, no microphone). */
var Sound = (function () {
  var ctx = null;
  var muted = false;
  try { muted = localStorage.getItem("lumos_muted") === "1"; } catch (e) {}

  function ac() {
    if (muted) return null;
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  /* one soft note: quick attack, gentle exponential fade */
  function note(freq, at, dur, type, vol) {
    var c = ac(); if (!c) return;
    var t0 = c.currentTime + (at || 0);
    var osc = c.createOscillator(), gain = c.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.2));
    osc.connect(gain); gain.connect(c.destination);
    osc.start(t0); osc.stop(t0 + (dur || 0.2) + 0.05);
  }

  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0, 2349.32, 2637.02, 3135.96, 3520.0, 4186.01];

  return {
    tap: function () { note(660, 0, 0.09, "sine", 0.08); },
    /* assessment: same friendly ding whatever the answer, so the child is not told right/wrong */
    neutral: function () { note(784, 0, 0.18, "sine", 0.12); note(1047, 0.09, 0.25, "sine", 0.10); },
    good: function () { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { note(f, i * 0.08, 0.25, "triangle", 0.12); }); },
    soft: function () { note(392, 0, 0.18, "sine", 0.10); note(330, 0.12, 0.28, "sine", 0.09); },
    star: function () { [783.99, 987.77, 1174.66, 1567.98, 2093.0].forEach(function (f, i) { note(f, i * 0.07, 0.35, "sine", 0.09); }); },
    box: function (i) { note(PENTA[i % PENTA.length] / 2, 0, 0.35, "triangle", 0.14); },
    isMuted: function () { return muted; },
    toggle: function () {
      muted = !muted;
      try { localStorage.setItem("lumos_muted", muted ? "1" : "0"); } catch (e) {}
      if (!muted) this.tap();
      return muted;
    }
  };
})();
