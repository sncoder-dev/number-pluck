/* =========================================================================
 *  NUMBER PLUCK - Game configuration
 *  -------------------------------------------------------------------------
 *  Edit this file to customise the game without touching the game logic.
 *  Every value is documented. Colors accept any valid CSS color.
 * ========================================================================= */
var NP_CONFIG = {

  /* Title shown on the menu and in the browser tab */
  gameTitle: "Number Pluck",

  /* ---------------------------------------------------------------------
   * COLORS - applied to CSS variables at start-up (see css/style.css)
   * ------------------------------------------------------------------- */
  colors: {
    bgTop:      "#FFE66D",   // background gradient (top)
    bgBottom:   "#FFB4A2",   // background gradient (bottom)
    primary:    "#FF7AA2",   // main buttons (pink)
    secondary:  "#4ECDC4",   // secondary buttons (turquoise)
    accent:     "#FFA94D",   // orange accents
    purple:     "#B197FC",   // light purple (target badges)
    success:    "#51CF66",   // solved row / column
    danger:     "#FF6B6B",   // row / column with too little left
    text:       "#4A3B6B",   // main text color
    panel:      "#FFFFFF",   // panels and cards
    /* Tile colors - tiles cycle through this list */
    tiles: ["#FFD43B", "#FFA94D", "#4ECDC4", "#FF8FAB", "#B197FC", "#74C0FC"]
  },

  /* ---------------------------------------------------------------------
   * DIFFICULTIES / LEVEL PACKS
   *  size      : grid size (size x size)
   *  min / max : range of the numbers on the tiles
   *  keepRatio : share of tiles that stay on the board in the solution
   *  levels    : number of levels in this pack (puzzles are generated
   *              from a fixed seed so level N is always the same puzzle)
   *  seed      : base seed for this pack - change it to get new puzzles
   * ------------------------------------------------------------------- */
  difficulties: [
    { id: "easy",   name: "Easy",   size: 4, min: 1, max: 6, keepRatio: 0.55, levels: 30, seed: 1100, color: "#4ECDC4" },
    { id: "medium", name: "Medium", size: 5, min: 1, max: 9, keepRatio: 0.55, levels: 30, seed: 2200, color: "#FFA94D" },
    { id: "hard",   name: "Hard",   size: 6, min: 1, max: 9, keepRatio: 0.55, levels: 30, seed: 3300, color: "#FF7AA2" },
    { id: "expert", name: "Expert", size: 7, min: 1, max: 9, keepRatio: 0.50, levels: 30, seed: 4400, color: "#B197FC" }
  ],

  /* Only accept puzzles that have exactly one solution (recommended) */
  requireUniqueSolution: true,

  /* Hints available in every level */
  hintsPerLevel: 3,

  /* Star rating: 3 stars minus one per hint used (minimum 1 star) */
  minStars: 1,

  /* true = every level is playable immediately (useful for testing) */
  unlockAllLevels: false,

  /* Show the current sum under each target badge */
  showCurrentSums: true,

  /* Sound effects on when the game is opened for the first time */
  soundOnByDefault: true,

  /* Sound volume 0..1 */
  volume: 0.5,

  /* Number of confetti pieces on the win screen */
  confettiCount: 90,

  /* localStorage key used for progress and settings */
  storageKey: "numberPluck_v1",

  /* ---------------------------------------------------------------------
   * TUTORIAL - interactive step-by-step guide on the first level.
   *  It is shown automatically the first time the tutorial level is played
   *  (until finished or skipped) and can be replayed from "How to play".
   *  grid     : fixed puzzle used for the tutorial level
   *  solution : 1 = tile stays, 0 = tile is plucked
   *  steps    : text = message shown in the coach bubble
   *             rows / cols / cells = what to highlight (0-based indexes)
   *             tap = tiles the player must pluck to continue
   *                   (no "tap" = a "Next" button is shown)
   *  Row / column numbers in the texts are 1-based for players.
   * ------------------------------------------------------------------- */
  tutorial: {
    enabled: true,
    mode: "easy",
    level: 1,
    grid: [
      [6, 4, 4, 1],
      [5, 5, 5, 4],
      [3, 5, 5, 5],
      [3, 4, 2, 5]
    ],
    solution: [
      [1, 0, 1, 0],
      [1, 0, 0, 1],
      [0, 0, 0, 1],
      [1, 1, 1, 0]
    ],
    texts: { next: "Next", skip: "Skip", start: "Let's go!", replay: "Play tutorial" },
    steps: [
      { text: "Hi, I'm Plucky! Every row and column has a <b>target</b> in a purple circle.", targets: true },
      { text: "The tiles left in a line must <b>add up</b> to its target. Row 1 is 6+4+4+1 = <b>15</b>, but it needs <b>10</b>. The small number shows the sum right now.", rows: [0] },
      { text: "Column 2 needs <b>4</b>. A 5 is already too big! <b>Tap both 5s</b> to pluck them.", cols: [1], tap: [[1, 1], [2, 1]] },
      { text: "Row 3 needs <b>5</b>. Only one 5 can stay, so the <b>3</b> must go. Tap it!", rows: [2], tap: [[2, 0]] },
      { text: "Look! Column 1 is now 6+5+3 = <b>14</b>. Its target turned <b>green</b>, so it is done.", cols: [0] },
      { text: "Row 2 needs <b>9</b> = 5 + 4. Pluck the extra <b>5</b>.", rows: [1], tap: [[1, 2]] },
      { text: "Column 4 needs <b>9</b>. The 4 stays, so we need one 5 and the <b>1</b> can't help. Pluck it!", cols: [3], tap: [[0, 3]] },
      { text: "Column 3 needs <b>6</b> = 4 + 2. Pluck the <b>5</b>.", cols: [2], tap: [[2, 2]] },
      { text: "Column 4 still has one 5 too many. Pluck the <b>bottom 5</b>.", cols: [3], tap: [[3, 3]] },
      { text: "Last one! Row 1 needs <b>10</b> = 6 + 4. Pluck the extra <b>4</b>.", rows: [0], tap: [[0, 1]] }
    ]
  }
};
