// Builds training and test data from every tic-tac-toe board a real game can reach.
// A perfect player (minimax) works out the best move for each board.
//
//   data/training.json  boards to teach a model with: [{ board, output, all_optimal_moves, type, moves }]
//                       output: the one best move to train on; all_optimal_moves: every equally good move;
//                       type: attack / defense / fork / strategy; moves: win, draw or loss for each empty cell
//   data/test.json      boards kept out of training, to test it: the same fields as data/io.json
//
// So a model can't pass the test from memory, boards are split by shape: a board, its rotations and its
// mirror images always go to the same side. Every test board has exactly one best move, so its answer is clear.
// The six boards in io.json are always in the test set. The output is the same every time it runs.
//
// Run: npm run generate-data
const fs = require("fs");
const path = require("path");

const DATA = path.join(__dirname, "data");
const TEST_SHAPES = 100; // board shapes held out for testing (the test set gets one board per shape, plus io.json's six)
const SEED = 42;
const MOVES = ["a1", "a2", "a3", "b1", "b2", "b3", "c1", "c2", "c3"];
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const TIE_ORDER = [4, 0, 2, 6, 8, 1, 3, 5, 7]; // centre, then corners, then sides: picks one move when several are equally good

// A board is a 9-character string, a1…c3, using "x", "o" and " " for an empty cell. On disk it is
// "row a | row b | row c" with a space between cells and "." for an empty cell, e.g. "x . . | o x . | . . .",
// so that each cell is a token of its own for the model.
const toText = (b) => [0, 3, 6].map((i) => [...b.slice(i, i + 3)].map((c) => (c === " " ? "." : c)).join(" ")).join(" | ");
const fromText = (t) => {
  const b = t.replace(/[ |]/g, "").replace(/\./g, " ");
  if (!/^[xo ]{9}$/.test(b)) throw new Error(`not a board: "${t}"`);
  return b;
};
const count = (b, m) => [...b].filter((c) => c === m).length;
const turn = (b) => (count(b, "x") === count(b, "o") ? "x" : "o");
const empties = (b) => [...b].flatMap((c, i) => (c === " " ? [i] : []));
const play = (b, i, m) => b.slice(0, i) + m + b.slice(i + 1);
const winner = (b) => LINES.find(([p, q, r]) => b[p] !== " " && b[p] === b[q] && b[q] === b[r]) !== undefined;

// Score for the player about to move: above 0 is a win, below 0 a loss, 0 a draw.
// Winning sooner and losing later score higher, so "win now" beats "win later" and blocking beats losing.
const memo = new Map();
function score(b) {
  if (!memo.has(b)) {
    if (winner(b)) memo.set(b, -(1 + empties(b).length)); // the player who just moved has won
    else if (!b.includes(" ")) memo.set(b, 0);
    else memo.set(b, Math.max(...empties(b).map((i) => -score(play(b, i, turn(b))))));
  }
  return memo.get(b);
}
const outcome = (s) => (s > 0 ? "win" : s < 0 ? "loss" : "draw");
function bestMoves(b) {
  const scored = empties(b).map((i) => [i, -score(play(b, i, turn(b)))]);
  const top = Math.max(...scored.map(([, s]) => s));
  return scored.filter(([, s]) => s === top).map(([i]) => i).sort((p, q) => TIE_ORDER.indexOf(p) - TIE_ORDER.indexOf(q));
}

// What kind of move the best move is: win now, block a win, make two threats, or anything else.
const threats = (b, m) => LINES.filter((l) => l.filter((k) => b[k] === m).length === 2 && l.some((k) => b[k] === " ")).length;
function kind(b, i) {
  const me = turn(b), them = me === "x" ? "o" : "x";
  if (winner(play(b, i, me))) return "attack";
  if (winner(play(b, i, them))) return "defense";
  if (threats(play(b, i, me), me) >= 2) return "fork";
  return "strategy";
}

// The 8 rotations and mirror images of a board; its "shape" is the smallest of them.
const SYMMETRIES = [
  (r, c) => [r, c], (r, c) => [c, 2 - r], (r, c) => [2 - r, 2 - c], (r, c) => [2 - c, r],
  (r, c) => [r, 2 - c], (r, c) => [2 - r, c], (r, c) => [c, r], (r, c) => [2 - c, 2 - r],
];
function shapeOf(b) {
  return SYMMETRIES.map((f) => {
    const out = Array(9);
    for (let i = 0; i < 9; i++) { const [r, c] = f(Math.floor(i / 3), i % 3); out[r * 3 + c] = b[i]; }
    return out.join("");
  }).sort()[0];
}

// Small seeded random number generator (mulberry32), so the split is the same on every run.
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Every board where the game isn't over yet, reached by playing out all games from the empty board.
const boards = new Set();
(function walk(b) {
  if (winner(b) || !b.includes(" ") || boards.has(b)) return;
  boards.add(b);
  for (const i of empties(b)) walk(play(b, i, turn(b)));
})(" ".repeat(9));

const shapes = new Map();
for (const b of boards) {
  const s = shapeOf(b);
  if (!shapes.has(s)) shapes.set(s, []);
  shapes.get(s).push(b);
}

// The solver must agree with the hand-written answers in io.json.
const original = JSON.parse(fs.readFileSync(path.join(DATA, "io.json"), "utf8"));
for (const c of original) {
  const best = bestMoves(fromText(c.input)).map((i) => MOVES[i]);
  if (best.length !== 1 || best[0] !== c.expectedOutput) throw new Error(`io.json says ${c.expectedOutput} for "${c.input}", the solver says ${best.join(" or ")}`);
}

// Hold out io.json's shapes, then random shapes that have exactly one best move.
const rand = random(SEED);
const held = new Set(original.map((c) => shapeOf(fromText(c.input))));
const candidates = [...shapes.keys()].filter((s) => !held.has(s) && bestMoves(s).length === 1).sort();
for (let i = candidates.length - 1; i > 0; i--) {
  const j = Math.floor(rand() * (i + 1));
  [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
}
const picked = candidates.slice(0, TEST_SHAPES - held.size);
picked.forEach((s) => held.add(s));

const byMarks = (p, q) => 9 - empties(p).length - (9 - empties(q).length) || (p < q ? -1 : 1);
const testBoards = [
  ...original.map((c) => fromText(c.input)),
  ...picked.map((s) => { const all = shapes.get(s).sort(); return all[Math.floor(rand() * all.length)]; }).sort(byMarks),
];
const test = testBoards.map((b) => {
  const [i] = bestMoves(b);
  return { player: turn(b) === "x" ? "1" : "2", type: kind(b, i), input: toText(b), expectedOutput: MOVES[i] };
});
const training = [...shapes]
  .filter(([s]) => !held.has(s))
  .flatMap(([, all]) => all)
  .sort(byMarks)
  .map((b) => {
    const best = bestMoves(b);
    return {
      board: toText(b),
      output: MOVES[best[0]],
      all_optimal_moves: best.map((i) => MOVES[i]).sort(),
      type: kind(b, best[0]),
      moves: Object.fromEntries(empties(b).map((i) => [MOVES[i], outcome(-score(play(b, i, turn(b))))])),
    };
  });

// No test board, nor any rotation or mirror image of one, may appear in training.
const trainingShapes = new Set(training.map((t) => shapeOf(fromText(t.board))));
if (test.some((t) => trainingShapes.has(shapeOf(fromText(t.input))))) throw new Error("a test board's shape is in the training data");

const write = (file, rows) => fs.writeFileSync(path.join(DATA, file), "[\n" + rows.map((r) => "  " + JSON.stringify(r)).join(",\n") + "\n]\n");
write("training.json", training);
write("test.json", test);

const mix = (rows, key) => Object.entries(rows.reduce((a, r) => ((a[r[key]] = (a[r[key]] || 0) + 1), a), {})).map(([k, v]) => `${k} ${v}`).join(", ");
console.log(`boards where a move is needed: ${boards.size} (${shapes.size} shapes)`);
console.log(`data/training.json: ${training.length} boards (kinds: ${mix(training, "type")})`);
console.log(`data/test.json:     ${test.length} boards (${held.size} shapes held out; kinds: ${mix(test, "type")}; players: ${mix(test, "player")})`);
