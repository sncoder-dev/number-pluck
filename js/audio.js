/* =========================================================================
 *  NUMBER PLUCK - Sound effects
 *  -------------------------------------------------------------------------
 *  All sounds are synthesised with the Web Audio API, so the game needs no
 *  audio files and works fully offline. To use your own sound files instead,
 *  replace the body of NPAudio.play() with new Audio("sounds/x.mp3").play().
 * ========================================================================= */
var NPAudio = (function () {
  "use strict";

  var ctx = null;
  var enabled = true;
  var volume = 0.5;

  function getContext() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  /* Play one short tone. type: sine | square | triangle | sawtooth */
  function tone(freq, start, duration, type, gainValue, slideTo) {
    var ac = getContext();
    if (!ac) return;
    var t0 = ac.currentTime + start;
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime((gainValue || 0.3) * volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  /* Sound library - tweak frequencies here to change the feel */
  var sounds = {
    click:   function () { tone(660, 0, 0.08, "triangle", 0.25); },
    pluck:   function () { tone(880, 0, 0.14, "sine", 0.35, 320); },
    restore: function () { tone(330, 0, 0.12, "sine", 0.3, 700); },
    keep:    function () { tone(520, 0, 0.1, "triangle", 0.3); tone(780, 0.05, 0.1, "triangle", 0.2); },
    undo:    function () { tone(500, 0, 0.1, "triangle", 0.25, 350); },
    hint:    function () { [988, 1319, 1568].forEach(function (f, i) { tone(f, i * 0.07, 0.18, "sine", 0.25); }); },
    line:    function () { tone(784, 0, 0.1, "triangle", 0.25); tone(1047, 0.08, 0.16, "triangle", 0.25); },
    error:   function () { tone(220, 0, 0.18, "square", 0.12, 160); },
    win:     function () {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { tone(f, i * 0.11, 0.22, "triangle", 0.3); });
    }
  };

  return {
    play: function (name) {
      if (!enabled || !sounds[name]) return;
      try { sounds[name](); } catch (e) { /* audio not available - ignore */ }
    },
    setEnabled: function (on) { enabled = !!on; if (on) getContext(); },
    isEnabled: function () { return enabled; },
    setVolume: function (v) { volume = Math.max(0, Math.min(1, v)); }
  };
})();
