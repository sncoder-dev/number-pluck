/* =========================================================================
 *  NUMBER PLUCK - Game logic & user interface
 *  -------------------------------------------------------------------------
 *  Depends on: config.js, generator.js, audio.js, storage.js
 *
 *  Tile states:
 *    0 = normal (undecided)
 *    1 = plucked (removed from the sums)
 *    2 = kept    (marked by the player as "must stay" - still counted)
 * ========================================================================= */
(function () {
  "use strict";

  var CFG = NP_CONFIG;
  var NORMAL = 0, PLUCKED = 1, KEPT = 2;
  var LONG_PRESS_MS = 450;

  /* ---------- shortcuts ---------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function formatTime(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  /* ---------- game state ---------- */
  var state = {
    mode: null,          // difficulty object from config
    level: 1,            // 1-based level number
    puzzle: null,        // generated puzzle
    cells: [],           // cells[r][c] = NORMAL | PLUCKED | KEPT
    history: [],         // undo stack: { r, c, from, to }
    hintsLeft: 0,
    hintsUsed: 0,
    seconds: 0,
    timer: null,
    solved: false,
    tapMode: "pluck",    // "pluck" | "keep"
    okLines: {},         // which rows/cols are currently correct ("r0", "c2" ...)
    tut: null            // tutorial progress { step, pending } or null when off
  };

  var dom = {};          // cached board elements: dom.cells[r][c], dom.rowT[r], dom.colT[c]

  /* =======================================================================
   *  SETUP
   * ===================================================================== */
  function applyColors() {
    var root = document.documentElement.style, c = CFG.colors;
    root.setProperty("--bg-top", c.bgTop);
    root.setProperty("--bg-bottom", c.bgBottom);
    root.setProperty("--primary", c.primary);
    root.setProperty("--secondary", c.secondary);
    root.setProperty("--accent", c.accent);
    root.setProperty("--purple", c.purple);
    root.setProperty("--success", c.success);
    root.setProperty("--danger", c.danger);
    root.setProperty("--text", c.text);
    root.setProperty("--panel", c.panel);
    document.title = CFG.gameTitle;
  }

  function getMode(id) {
    for (var i = 0; i < CFG.difficulties.length; i++) if (CFG.difficulties[i].id === id) return CFG.difficulties[i];
    return CFG.difficulties[0];
  }

  function showScreen(id) {
    var screens = document.querySelectorAll(".screen");
    for (var i = 0; i < screens.length; i++) screens[i].classList.toggle("active", screens[i].id === id);
    if (id !== "screen-game") stopTimer();
  }

  function showOverlay(id, on) { $(id).classList.toggle("show", on); }

  var toastTimer = null;
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 1600);
  }

  /* ---------- sound toggle ---------- */
  function refreshSoundButtons() {
    var on = NPAudio.isEnabled();
    ["btn-sound-menu", "btn-sound-game"].forEach(function (id) { $(id).classList.toggle("muted", !on); });
  }
  function toggleSound() {
    var on = !NPAudio.isEnabled();
    NPAudio.setEnabled(on);
    NPStorage.get().sound = on;
    NPStorage.save();
    refreshSoundButtons();
    NPAudio.play("click");
  }

  /* =======================================================================
   *  LEVEL SELECT
   * ===================================================================== */
  function isUnlocked(mode, level) {
    if (CFG.unlockAllLevels || level === 1) return true;
    return !!NPStorage.getResult(mode.id, level - 1);
  }

  function starsHtml(count) {
    var h = "";
    for (var i = 0; i < 3; i++) h += '<span class="star' + (i < count ? " on" : "") + '"></span>';
    return h;
  }

  function renderModeTabs(activeId) {
    var tabs = $("mode-tabs");
    tabs.innerHTML = "";
    CFG.difficulties.forEach(function (m) {
      var b = el("button", "mode-tab" + (m.id === activeId ? " active" : ""));
      b.style.setProperty("--tab-color", m.color);
      b.innerHTML = "<b>" + m.name + "</b><small>" + m.size + "&times;" + m.size + "</small>";
      b.addEventListener("click", function () {
        NPAudio.play("click");
        NPStorage.get().lastMode = m.id;
        NPStorage.save();
        renderLevels(m.id);
      });
      tabs.appendChild(b);
    });
  }

  function renderLevels(modeId) {
    var mode = getMode(modeId || NPStorage.get().lastMode);
    renderModeTabs(mode.id);
    $("total-stars").textContent = NPStorage.totalStars();
    var grid = $("level-grid");
    grid.innerHTML = "";
    grid.style.setProperty("--tab-color", mode.color);
    for (var l = 1; l <= mode.levels; l++) {
      (function (level) {
        var unlocked = isUnlocked(mode, level);
        var res = NPStorage.getResult(mode.id, level);
        var b = el("button", "level-btn" + (unlocked ? "" : " locked") + (res ? " done" : ""));
        b.style.animationDelay = (level * 0.015) + "s";
        if (unlocked) {
          b.innerHTML = '<span class="level-num">' + level + '</span><span class="level-stars">' + starsHtml(res ? res.stars : 0) + "</span>";
          b.addEventListener("click", function () { NPAudio.play("click"); startLevel(mode.id, level); });
        } else {
          b.innerHTML = '<span class="ico ico-lock"></span>';
          b.addEventListener("click", function () { NPAudio.play("error"); toast("Finish level " + (level - 1) + " first"); });
        }
        grid.appendChild(b);
      })(l);
    }
  }

  /* =======================================================================
   *  BUILD A LEVEL
   * ===================================================================== */
  function isTutorialLevel(modeId, level) {
    var t = CFG.tutorial;
    return !!(t && t.enabled && t.mode === modeId && t.level === level);
  }

  /* Build the fixed tutorial puzzle from config.tutorial */
  function tutorialPuzzle() {
    var t = CFG.tutorial, n = t.grid.length, rows = new Array(n).fill(0), cols = new Array(n).fill(0), sol = [];
    for (var r = 0; r < n; r++) {
      sol.push([]);
      for (var c = 0; c < n; c++) {
        var keep = !!t.solution[r][c];
        sol[r].push(keep);
        if (keep) { rows[r] += t.grid[r][c]; cols[c] += t.grid[r][c]; }
      }
    }
    return { size: n, grid: t.grid, solution: sol, rowTargets: rows, colTargets: cols, unique: true };
  }

  /* forceTutorial = true replays the tutorial even if it was finished before */
  function startLevel(modeId, level, forceTutorial) {
    var mode = getMode(modeId);
    state.mode = mode;
    state.level = level;
    var tutLevel = isTutorialLevel(mode.id, level);
    // Each level has a fixed seed => the same puzzle every time
    state.puzzle = tutLevel ? tutorialPuzzle()
                            : NPGenerator.generate(mode, mode.seed + level * 7919, CFG.requireUniqueSolution);
    resetState();
    state.tut = (tutLevel && (forceTutorial || !NPStorage.get().tutorialDone)) ? { step: 0, pending: [] } : null;
    $("screen-game").classList.toggle("tutorial", !!state.tut);
    NPStorage.get().lastMode = mode.id;
    NPStorage.save();

    $("hud-level").textContent = mode.name + " " + level;
    $("hud-level").style.background = mode.color;
    buildBoard();
    showOverlay("overlay-win", false);
    showScreen("screen-game");
    layoutBoard();
    updateLines(true);
    startTimer();
    if (state.tut) showTutorialStep();
  }

  function resetState() {
    var n = state.puzzle.size;
    state.cells = [];
    for (var r = 0; r < n; r++) state.cells.push(new Array(n).fill(NORMAL));
    state.history = [];
    state.hintsLeft = CFG.hintsPerLevel;
    state.hintsUsed = 0;
    state.seconds = 0;
    state.solved = false;
    state.okLines = {};
    $("hud-time").textContent = "0:00";
    refreshToolbar();
  }

  function buildBoard() {
    var p = state.puzzle, n = p.size, board = $("board");
    board.innerHTML = "";
    board.style.setProperty("--n", n);
    board.classList.remove("won", "tut", "keep-mode");
    if (state.tapMode === "keep") board.classList.add("keep-mode");
    dom = { cells: [], rowT: [], colT: [] };

    for (var r = 0; r < n; r++) {
      dom.cells.push([]);
      for (var c = 0; c < n; c++) {
        var v = p.grid[r][c];
        var cell = el("button", "cell");
        cell.style.setProperty("--tile", CFG.colors.tiles[(v - 1) % CFG.colors.tiles.length]);
        cell.style.animationDelay = ((r + c) * 0.035) + "s";
        cell.innerHTML = '<span class="num">' + v + "</span>";
        cell.setAttribute("aria-label", "Tile " + v);
        attachCellInput(cell, r, c);
        board.appendChild(cell);
        dom.cells[r].push(cell);
      }
      var rt = el("div", "target target-row");
      rt.innerHTML = '<span class="t-val">' + p.rowTargets[r] + '</span><span class="t-now"></span>';
      board.appendChild(rt);
      dom.rowT.push(rt);
    }
    for (var c2 = 0; c2 < n; c2++) {
      var ct = el("div", "target target-col");
      ct.innerHTML = '<span class="t-val">' + p.colTargets[c2] + '</span><span class="t-now"></span>';
      board.appendChild(ct);
      dom.colT.push(ct);
    }
    var corner = el("div", "corner");
    corner.innerHTML = '<span class="ico ico-target"></span>';
    board.appendChild(corner);
    board.classList.toggle("hide-now", !CFG.showCurrentSums);
  }

  /* Fit the board into the available space (called on resize too) */
  function layoutBoard() {
    if (!state.puzzle) return;
    var wrap = $("board-wrap");
    var n = state.puzzle.size;
    var avail = Math.min(wrap.clientWidth, wrap.clientHeight) - 8;
    // (n + 1) cells + n gaps, gap = 10% of a cell
    var cell = Math.floor(avail / ((n + 1) + n * 0.1));
    cell = Math.max(28, Math.min(cell, 92));
    var board = $("board");
    board.style.setProperty("--cell", cell + "px");
    board.style.setProperty("--gap", Math.max(3, Math.round(cell * 0.1)) + "px");
  }

  /* =======================================================================
   *  INPUT (tap = current mode, long-press / right-click = keep)
   * ===================================================================== */
  function attachCellInput(cell, r, c) {
    var pressTimer = null, longPressed = false;

    cell.addEventListener("pointerdown", function () {
      longPressed = false;
      clearTimeout(pressTimer);
      pressTimer = setTimeout(function () {
        longPressed = true;
        toggleKeep(r, c);
      }, LONG_PRESS_MS);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach(function (ev) {
      cell.addEventListener(ev, function () { clearTimeout(pressTimer); });
    });
    cell.addEventListener("click", function () {
      if (longPressed) { longPressed = false; return; }
      if (state.tapMode === "keep") toggleKeep(r, c); else togglePluck(r, c);
    });
    cell.addEventListener("contextmenu", function (e) {
      e.preventDefault();
      if (!longPressed) toggleKeep(r, c);
    });
  }

  function togglePluck(r, c) {
    if (state.tut && !tutorialAllows(r, c)) return;
    var cur = state.cells[r][c];
    setCell(r, c, cur === PLUCKED ? NORMAL : PLUCKED, true);
  }

  function toggleKeep(r, c) {
    if (state.tut) { tutorialNope(r, c); return; } // keep marks are off during the tutorial
    var cur = state.cells[r][c];
    setCell(r, c, cur === KEPT ? NORMAL : KEPT, true);
  }

  /* Change one tile. record = add to the undo history */
  function setCell(r, c, to, record) {
    if (state.solved) return;
    var from = state.cells[r][c];
    if (from === to) return;
    state.cells[r][c] = to;
    if (record) state.history.push({ r: r, c: c, from: from, to: to });
    paintCell(r, c, true);
    if (to === PLUCKED) NPAudio.play("pluck");
    else if (to === KEPT) NPAudio.play("keep");
    else NPAudio.play("restore");
    refreshToolbar();
    updateLines(false);
  }

  function paintCell(r, c, animate) {
    var cell = dom.cells[r][c], s = state.cells[r][c];
    cell.classList.toggle("plucked", s === PLUCKED);
    cell.classList.toggle("kept", s === KEPT);
    if (animate) {
      cell.classList.remove("bump");
      void cell.offsetWidth; // restart CSS animation
      cell.classList.add("bump");
    }
  }

  /* =======================================================================
   *  RULES: sums, line status, win
   * ===================================================================== */
  function lineSums() {
    var p = state.puzzle, n = p.size, rows = new Array(n).fill(0), cols = new Array(n).fill(0);
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (state.cells[r][c] !== PLUCKED) { rows[r] += p.grid[r][c]; cols[c] += p.grid[r][c]; }
      }
    }
    return { rows: rows, cols: cols };
  }

  function paintTarget(node, now, target, key, silent) {
    var ok = now === target;
    node.classList.toggle("ok", ok);
    node.classList.toggle("under", now < target);
    node.querySelector(".t-now").textContent = now;
    var wasOk = !!state.okLines[key];
    if (ok && !wasOk && !silent) {
      node.classList.remove("pop");
      void node.offsetWidth;
      node.classList.add("pop");
    }
    state.okLines[key] = ok;
    return ok && !wasOk;
  }

  function updateLines(silent) {
    var p = state.puzzle, sums = lineSums(), n = p.size, newOk = false, all = true;
    for (var i = 0; i < n; i++) {
      if (paintTarget(dom.rowT[i], sums.rows[i], p.rowTargets[i], "r" + i, silent)) newOk = true;
      if (paintTarget(dom.colT[i], sums.cols[i], p.colTargets[i], "c" + i, silent)) newOk = true;
      if (sums.rows[i] !== p.rowTargets[i] || sums.cols[i] !== p.colTargets[i]) all = false;
    }
    if (silent) return;
    if (all) win();
    else if (newOk) NPAudio.play("line");
  }

  function starsFor(hintsUsed) {
    return Math.max(CFG.minStars, 3 - hintsUsed);
  }

  function win() {
    if (state.tut) endTutorial();
    state.solved = true;
    stopTimer();
    var stars = starsFor(state.hintsUsed);
    NPStorage.setResult(state.mode.id, state.level, stars, state.seconds);
    NPAudio.play("win");

    // Celebration wave over the remaining tiles
    var board = $("board");
    board.classList.add("won");
    var n = state.puzzle.size;
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) dom.cells[r][c].style.animationDelay = ((r + c) * 0.06) + "s";

    setTimeout(function () {
      $("win-time").textContent = formatTime(state.seconds);
      $("win-hints").textContent = state.hintsUsed;
      var starEls = $("win-stars").children;
      for (var i = 0; i < starEls.length; i++) {
        starEls[i].classList.toggle("on", i < stars);
        starEls[i].style.animationDelay = (0.25 + i * 0.25) + "s";
      }
      var last = state.level >= state.mode.levels && state.mode === CFG.difficulties[CFG.difficulties.length - 1];
      $("btn-win-next").style.display = last ? "none" : "";
      showOverlay("overlay-win", true);
      launchConfetti();
    }, 900);
  }

  function launchConfetti() {
    var box = $("confetti"), colors = CFG.colors.tiles;
    box.innerHTML = "";
    for (var i = 0; i < CFG.confettiCount; i++) {
      var p = el("i");
      p.style.left = (Math.random() * 100) + "%";
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.8) + "s";
      p.style.animationDuration = (2.2 + Math.random() * 1.8) + "s";
      p.style.setProperty("--drift", (Math.random() * 160 - 80) + "px");
      p.style.setProperty("--spin", (Math.random() * 720 - 360) + "deg");
      if (i % 3 === 0) p.style.borderRadius = "50%";
      box.appendChild(p);
    }
    setTimeout(function () { box.innerHTML = ""; }, 4800);
  }

  /* =======================================================================
   *  TOOLS: undo, reset, hint
   * ===================================================================== */
  function refreshToolbar() {
    $("btn-undo").disabled = state.history.length === 0 || state.solved;
    $("hint-count").textContent = state.hintsLeft;
    $("btn-hint").classList.toggle("empty", state.hintsLeft <= 0);
  }

  function undo() {
    if (state.tut || state.solved || !state.history.length) return;
    var h = state.history.pop();
    state.cells[h.r][h.c] = h.from;
    paintCell(h.r, h.c, true);
    NPAudio.play("undo");
    refreshToolbar();
    updateLines(false);
  }

  function resetBoard() {
    if (state.tut || state.solved) return;
    var n = state.puzzle.size, changed = false;
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (state.cells[r][c] !== NORMAL) changed = true;
      state.cells[r][c] = NORMAL;
      paintCell(r, c, false);
    }
    if (!changed) return;
    state.history = [];
    NPAudio.play("undo");
    state.okLines = {};
    refreshToolbar();
    updateLines(true);
  }

  /* A hint fixes one wrong tile, or reveals one undecided tile. */
  function hint() {
    if (state.tut || state.solved) return;
    if (state.hintsLeft <= 0) { NPAudio.play("error"); toast("No hints left"); return; }
    var p = state.puzzle, n = p.size, wrong = [], open = [];
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      var keep = p.solution[r][c], s = state.cells[r][c];
      if ((s === PLUCKED && keep) || (s === KEPT && !keep)) wrong.push([r, c]);
      else if (s === NORMAL) open.push([r, c]);
    }
    var list = wrong.length ? wrong : open;
    if (!list.length) return;
    var pick = list[Math.floor(Math.random() * list.length)];
    var target = p.solution[pick[0]][pick[1]] ? KEPT : PLUCKED;
    state.hintsLeft--;
    state.hintsUsed++;
    NPAudio.play("hint");
    var cell = dom.cells[pick[0]][pick[1]];
    cell.classList.remove("hinted");
    void cell.offsetWidth;
    cell.classList.add("hinted");
    setTimeout(function () { cell.classList.remove("hinted"); }, 1600);
    setCell(pick[0], pick[1], target, true);
    refreshToolbar();
  }

  function setTapMode(mode) {
    state.tapMode = mode;
    $("mode-pluck").classList.toggle("active", mode === "pluck");
    $("mode-keep").classList.toggle("active", mode === "keep");
    $("board").classList.toggle("keep-mode", mode === "keep");
    NPAudio.play("click");
  }

  /* =======================================================================
   *  TUTORIAL (interactive guide on the first level, see config.tutorial)
   * ===================================================================== */
  function clearSpotlight() {
    var nodes = $("board").querySelectorAll(".spot, .tap-me");
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.remove("spot", "tap-me");
  }

  function spot(node) { node.classList.add("spot"); }

  function showTutorialStep() {
    var t = CFG.tutorial, step = t.steps[state.tut.step], n = state.puzzle.size, i, r, c;
    var board = $("board");
    board.classList.add("tut");
    clearSpotlight();

    if (step.targets) { dom.rowT.forEach(spot); dom.colT.forEach(spot); }
    (step.rows || []).forEach(function (row) {
      for (c = 0; c < n; c++) spot(dom.cells[row][c]);
      spot(dom.rowT[row]);
    });
    (step.cols || []).forEach(function (col) {
      for (r = 0; r < n; r++) spot(dom.cells[r][col]);
      spot(dom.colT[col]);
    });
    (step.cells || []).forEach(function (rc) { spot(dom.cells[rc[0]][rc[1]]); });

    state.tut.pending = (step.tap || []).map(function (rc) { return rc.slice(); });
    state.tut.pending.forEach(function (rc) { dom.cells[rc[0]][rc[1]].classList.add("spot", "tap-me"); });

    // Coach bubble
    var text = $("coach-text");
    text.innerHTML = step.text; // text comes from config.js (trusted)
    var next = $("coach-next");
    next.style.display = step.tap ? "none" : "";
    next.textContent = state.tut.step === 0 ? t.texts.start : t.texts.next;
    $("coach-skip").textContent = t.texts.skip;
    var dots = "";
    for (i = 0; i < t.steps.length; i++) dots += '<i class="' + (i === state.tut.step ? "on" : (i < state.tut.step ? "done" : "")) + '"></i>';
    $("coach-dots").innerHTML = dots;
    var coach = $("coach");
    coach.classList.remove("talk");
    void coach.offsetWidth;
    coach.classList.add("talk");
  }

  /* Is this tile one the player is asked to pluck right now? */
  function tutorialAllows(r, c) {
    var p = state.tut.pending;
    for (var i = 0; i < p.length; i++) {
      if (p[i][0] === r && p[i][1] === c) {
        p.splice(i, 1);
        dom.cells[r][c].classList.remove("tap-me");
        if (!p.length) setTimeout(nextTutorialStep, 650);
        return true;
      }
    }
    tutorialNope(r, c);
    return false;
  }

  function tutorialNope(r, c) {
    NPAudio.play("error");
    var cell = dom.cells[r][c];
    cell.classList.remove("nope");
    void cell.offsetWidth;
    cell.classList.add("nope");
    var coach = $("coach");
    coach.classList.remove("talk");
    void coach.offsetWidth;
    coach.classList.add("talk");
  }

  function nextTutorialStep() {
    if (!state.tut || state.solved) return;
    if (state.tut.step < CFG.tutorial.steps.length - 1) {
      state.tut.step++;
      showTutorialStep();
    } else {
      endTutorial();
    }
  }

  /* Leave tutorial mode (finished or skipped) - the level stays playable */
  function endTutorial() {
    state.tut = null;
    NPStorage.get().tutorialDone = true;
    NPStorage.save();
    clearSpotlight();
    $("board").classList.remove("tut");
    $("screen-game").classList.remove("tutorial");
    layoutBoard();
  }

  /* =======================================================================
   *  TIMER
   * ===================================================================== */
  function startTimer() {
    stopTimer();
    state.timer = setInterval(function () {
      if (document.hidden || state.solved) return;
      state.seconds++;
      $("hud-time").textContent = formatTime(state.seconds);
    }, 1000);
  }
  function stopTimer() {
    if (state.timer) clearInterval(state.timer);
    state.timer = null;
  }

  /* =======================================================================
   *  NAVIGATION
   * ===================================================================== */
  function nextLevel() {
    var mode = state.mode, idx = CFG.difficulties.indexOf(mode);
    if (state.level < mode.levels) startLevel(mode.id, state.level + 1);
    else if (idx < CFG.difficulties.length - 1) startLevel(CFG.difficulties[idx + 1].id, 1);
    else { showScreen("screen-levels"); renderLevels(mode.id); }
  }

  function bindUI() {
    function on(id, fn) {
      $(id).addEventListener("click", function (e) { fn(e); });
    }
    on("btn-play", function () { NPAudio.play("click"); renderLevels(); showScreen("screen-levels"); });
    on("btn-help", function () { NPAudio.play("click"); showOverlay("overlay-help", true); });
    on("btn-help-close", function () { NPAudio.play("click"); showOverlay("overlay-help", false); });
    on("btn-help-tutorial", function () {
      NPAudio.play("click");
      showOverlay("overlay-help", false);
      startLevel(CFG.tutorial.mode, CFG.tutorial.level, true);
    });
    on("coach-next", function () { NPAudio.play("click"); nextTutorialStep(); });
    on("coach-skip", function () { NPAudio.play("click"); endTutorial(); });
    on("btn-sound-menu", toggleSound);
    on("btn-sound-game", toggleSound);
    on("btn-levels-back", function () { NPAudio.play("click"); showScreen("screen-menu"); });
    on("btn-game-back", function () { NPAudio.play("click"); renderLevels(state.mode.id); showScreen("screen-levels"); });
    on("btn-undo", undo);
    on("btn-reset", resetBoard);
    on("btn-hint", hint);
    on("mode-pluck", function () { setTapMode("pluck"); });
    on("mode-keep", function () { setTapMode("keep"); });
    on("btn-win-next", function () { NPAudio.play("click"); nextLevel(); });
    on("btn-win-replay", function () { NPAudio.play("click"); startLevel(state.mode.id, state.level); });
    on("btn-win-levels", function () {
      NPAudio.play("click");
      showOverlay("overlay-win", false);
      renderLevels(state.mode.id);
      showScreen("screen-levels");
    });

    // Keyboard shortcuts (desktop): Z = undo, H = hint, R = reset, K = toggle mode
    document.addEventListener("keydown", function (e) {
      if (!$("screen-game").classList.contains("active") || state.tut) return;
      var k = e.key.toLowerCase();
      if (k === "z") undo();
      else if (k === "h") hint();
      else if (k === "r") resetBoard();
      else if (k === "k") setTapMode(state.tapMode === "pluck" ? "keep" : "pluck");
    });

    window.addEventListener("resize", layoutBoard);
    window.addEventListener("orientationchange", function () { setTimeout(layoutBoard, 200); });
  }

  /* =======================================================================
   *  START
   * ===================================================================== */
  function init() {
    applyColors();
    NPStorage.load();
    NPAudio.setVolume(CFG.volume);
    NPAudio.setEnabled(NPStorage.get().sound);
    refreshSoundButtons();
    bindUI();
    if (!CFG.tutorial || !CFG.tutorial.enabled) $("btn-help-tutorial").style.display = "none";
    else $("btn-help-tutorial").textContent = CFG.tutorial.texts.replay;
  }

  // Small public API (handy for testing / integrations)
  window.NumberPluck = {
    startLevel: startLevel,
    getState: function () { return state; },
    solve: function () { // debug helper: plays the solution
      var p = state.puzzle;
      for (var r = 0; r < p.size; r++) for (var c = 0; c < p.size; c++) {
        if (!p.solution[r][c] && state.cells[r][c] !== PLUCKED) setCell(r, c, PLUCKED, true);
      }
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
