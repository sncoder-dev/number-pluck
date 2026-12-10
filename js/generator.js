/* =========================================================================
 *  NUMBER PLUCK - Puzzle generator & solver
 *  -------------------------------------------------------------------------
 *  A puzzle is a grid of numbers plus a target sum for every row and column.
 *  The generator first picks a hidden solution (which tiles stay), then
 *  computes the targets from it, so every puzzle is guaranteed solvable.
 *  The solver counts solutions so we can keep only puzzles with exactly
 *  one answer (fair, logic-based puzzles).
 * ========================================================================= */
var NPGenerator = (function () {
  "use strict";

  /* Small deterministic random generator (mulberry32).
   * Same seed => same sequence => same puzzle for a level. */
  function createRandom(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rnd, min, max) {
    return min + Math.floor(rnd() * (max - min + 1));
  }

  /* ---------------------------------------------------------------------
   * Solver: counts solutions (stops at "limit").
   * Works row by row: for each row, all subsets of tiles that reach the row
   * target are pre-computed, then a depth-first search checks columns.
   * ------------------------------------------------------------------- */
  function countSolutions(grid, rowTargets, colTargets, limit) {
    var n = grid.length;
    var full = 1 << n;
    var rowOptions = [];
    var r, c, m;

    for (r = 0; r < n; r++) {
      var opts = [];
      for (m = 0; m < full; m++) {
        var s = 0;
        for (c = 0; c < n; c++) if (m & (1 << c)) s += grid[r][c];
        if (s === rowTargets[r]) opts.push(m);
      }
      if (!opts.length) return 0;
      rowOptions.push(opts);
    }

    // remainingMax[r][c] = sum of column c from row r down to the bottom
    var remainingMax = [];
    for (r = 0; r <= n; r++) remainingMax.push(new Array(n).fill(0));
    for (r = n - 1; r >= 0; r--) {
      for (c = 0; c < n; c++) remainingMax[r][c] = remainingMax[r + 1][c] + grid[r][c];
    }

    var colSums = new Array(n).fill(0);
    var found = 0;

    function dfs(row) {
      if (found >= limit) return;
      if (row === n) {
        for (var k = 0; k < n; k++) if (colSums[k] !== colTargets[k]) return;
        found++;
        return;
      }
      var list = rowOptions[row];
      for (var i = 0; i < list.length && found < limit; i++) {
        var mask = list[i], ok = true, j;
        for (j = 0; j < n; j++) if (mask & (1 << j)) colSums[j] += grid[row][j];
        for (j = 0; j < n; j++) {
          // too much already, or not enough left below to reach the target
          if (colSums[j] > colTargets[j] || colSums[j] + remainingMax[row + 1][j] < colTargets[j]) { ok = false; break; }
        }
        if (ok) dfs(row + 1);
        for (j = 0; j < n; j++) if (mask & (1 << j)) colSums[j] -= grid[row][j];
      }
    }

    dfs(0);
    return found;
  }

  /* Random solution mask: true = tile stays. Every row and column keeps at
   * least one tile and plucks at least one tile, so no line is trivial. */
  function randomMask(rnd, n, keepRatio) {
    for (var tries = 0; tries < 500; tries++) {
      var mask = [], r, c;
      for (r = 0; r < n; r++) {
        mask.push([]);
        for (c = 0; c < n; c++) mask[r].push(rnd() < keepRatio);
      }
      var good = true;
      for (r = 0; r < n && good; r++) {
        var keptR = 0, keptC = 0;
        for (c = 0; c < n; c++) { if (mask[r][c]) keptR++; if (mask[c][r]) keptC++; }
        if (keptR === 0 || keptR === n || keptC === 0 || keptC === n) good = false;
      }
      if (good) return mask;
    }
    return mask;
  }

  /* ---------------------------------------------------------------------
   * generate(options, seed)
   *  options: { size, min, max, keepRatio }
   *  returns: { size, grid, solution, rowTargets, colTargets, unique }
   * ------------------------------------------------------------------- */
  function generate(options, seed, requireUnique) {
    var n = options.size;
    var rnd = createRandom(seed);
    var best = null;
    var attempts = requireUnique === false ? 1 : 400;

    for (var a = 0; a < attempts; a++) {
      var grid = [], r, c;
      for (r = 0; r < n; r++) {
        grid.push([]);
        for (c = 0; c < n; c++) grid[r].push(randInt(rnd, options.min, options.max));
      }
      var solution = randomMask(rnd, n, options.keepRatio || 0.55);
      var rowTargets = new Array(n).fill(0), colTargets = new Array(n).fill(0);
      for (r = 0; r < n; r++) {
        for (c = 0; c < n; c++) {
          if (solution[r][c]) { rowTargets[r] += grid[r][c]; colTargets[c] += grid[r][c]; }
        }
      }
      var puzzle = { size: n, grid: grid, solution: solution, rowTargets: rowTargets, colTargets: colTargets, unique: false };
      if (!best) best = puzzle;
      if (requireUnique === false) return puzzle;
      if (countSolutions(grid, rowTargets, colTargets, 2) === 1) {
        puzzle.unique = true;
        return puzzle;
      }
    }
    return best; // still solvable (built from a solution), just not unique
  }

  return { generate: generate, countSolutions: countSolutions, createRandom: createRandom };
})();

/* Allow use from Node.js for testing (ignored in the browser) */
if (typeof module !== "undefined" && module.exports) module.exports = NPGenerator;
