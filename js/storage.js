/* =========================================================================
 *  NUMBER PLUCK - Save data (localStorage)
 *  -------------------------------------------------------------------------
 *  Stores settings and progress. Falls back to memory if localStorage is
 *  blocked (e.g. some iframes / private mode), so the game always runs.
 * ========================================================================= */
var NPStorage = (function () {
  "use strict";

  var key = NP_CONFIG.storageKey;
  var data = null;

  function defaults() {
    return {
      sound: NP_CONFIG.soundOnByDefault,
      lastMode: NP_CONFIG.difficulties[0].id,
      progress: {}          // progress[modeId][level] = { stars, time }
    };
  }

  function load() {
    data = defaults();
    try {
      var raw = window.localStorage.getItem(key);
      if (raw) {
        var saved = JSON.parse(raw);
        for (var k in saved) if (saved.hasOwnProperty(k)) data[k] = saved[k];
      }
    } catch (e) { /* storage unavailable - keep defaults */ }
    return data;
  }

  function save() {
    try { window.localStorage.setItem(key, JSON.stringify(data)); } catch (e) { /* ignore */ }
  }

  function get() { return data || load(); }

  /* Record a finished level. Keeps the best stars and best time. */
  function setResult(modeId, level, stars, time) {
    var d = get();
    if (!d.progress[modeId]) d.progress[modeId] = {};
    var prev = d.progress[modeId][level];
    d.progress[modeId][level] = {
      stars: prev ? Math.max(prev.stars, stars) : stars,
      time: prev ? Math.min(prev.time, time) : time
    };
    save();
  }

  function getResult(modeId, level) {
    var p = get().progress[modeId];
    return p ? p[level] || null : null;
  }

  function totalStars() {
    var sum = 0, p = get().progress;
    for (var m in p) for (var l in p[m]) sum += p[m][l].stars;
    return sum;
  }

  return { load: load, save: save, get: get, setResult: setResult, getResult: getResult, totalStars: totalStars };
})();
