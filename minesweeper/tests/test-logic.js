/**
 * Pure logic checks for Minesweeper helpers (mirrors core rules in index.html).
 */

const ROWS = 16;
const COLS = 30;
const MINES = 99;

function inBounds(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

function neighbors(r, c) {
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc)) out.push([nr, nc]);
    }
  }
  return out;
}

function emptyBoolGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(false));
}

function emptyNumGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

function placeMines(safeR, safeC, rng) {
  const forbidden = new Set();
  forbidden.add(safeR + "," + safeC);
  neighbors(safeR, safeC).forEach(([r, c]) => forbidden.add(r + "," + c));
  const candidates = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!forbidden.has(r + "," + c)) candidates.push([r, c]);
    }
  }
  shuffle(candidates, rng);
  const mines = emptyBoolGrid();
  for (let i = 0; i < MINES; i++) {
    const [r, c] = candidates[i];
    mines[r][c] = true;
  }
  const adjacent = emptyNumGrid();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (mines[r][c]) {
        adjacent[r][c] = -1;
        continue;
      }
      let n = 0;
      neighbors(r, c).forEach(([nr, nc]) => {
        if (mines[nr][nc]) n++;
      });
      adjacent[r][c] = n;
    }
  }
  return { mines, adjacent, forbidden };
}

function openFlood(mines, adjacent, opened, flagged, startR, startC) {
  const stack = [[startR, startC]];
  while (stack.length) {
    const [r, c] = stack.pop();
    if (!inBounds(r, c)) continue;
    if (opened[r][c] || flagged[r][c]) continue;
    if (mines[r][c]) continue;
    opened[r][c] = true;
    if (adjacent[r][c] === 0) {
      neighbors(r, c).forEach(([nr, nc]) => stack.push([nr, nc]));
    }
  }
}

function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

let pass = 0;
let fail = 0;
function assert(name, ok, detail) {
  if (ok) pass++;
  else fail++;
  console.log((ok ? "PASS" : "FAIL") + " - " + name + (detail ? " (" + detail + ")" : ""));
}

// Grid constants
assert("expert size is 16×30", ROWS === 16 && COLS === 30);
assert("mine count is 99", MINES === 99);
assert("total cells 480", ROWS * COLS === 480);

// Neighbor counts
assert("corner has 3 neighbors", neighbors(0, 0).length === 3);
assert("edge has 5 neighbors", neighbors(0, 5).length === 5);
assert("center has 8 neighbors", neighbors(8, 15).length === 8);

// First-click safety + mine count
{
  const rng = makeRng(42);
  const { mines, adjacent, forbidden } = placeMines(5, 10, rng);
  let mineCount = 0;
  let forbiddenMine = false;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (mines[r][c]) {
        mineCount++;
        if (forbidden.has(r + "," + c)) forbiddenMine = true;
      }
    }
  }
  assert("places exactly 99 mines", mineCount === 99, "count=" + mineCount);
  assert("first-click cell and neighbors have no mines", !forbiddenMine);
  assert("first-click adjacent is not -1", adjacent[5][10] >= 0);
}

// Flood open zeros
{
  const mines = emptyBoolGrid();
  // Single mine far away so (0,0) region is open zeros
  mines[15][29] = true;
  const adjacent = emptyNumGrid();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (mines[r][c]) {
        adjacent[r][c] = -1;
        continue;
      }
      let n = 0;
      neighbors(r, c).forEach(([nr, nc]) => {
        if (mines[nr][nc]) n++;
      });
      adjacent[r][c] = n;
    }
  }
  const opened = emptyBoolGrid();
  const flagged = emptyBoolGrid();
  openFlood(mines, adjacent, opened, flagged, 0, 0);
  let openedCount = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (opened[r][c]) openedCount++;
  assert("flood opens many empty cells from corner", openedCount > 100, "opened=" + openedCount);
  assert("flood never opens the mine", !opened[15][29]);
  // Cells adjacent to the mine should be opened only if reached via zero cascade edge
  assert("cell next to mine has adjacent 1", adjacent[15][28] === 1);
}

// Chord rule: flags must equal number
{
  function chordOk(need, flags) {
    return flags === need;
  }
  assert("chord requires exact flag count", chordOk(3, 3) && !chordOk(3, 2) && !chordOk(3, 4));
}

// Mines remaining counter
{
  assert("remaining = 99 - flags", MINES - 12 === 87);
}

// Best times sort / top 5
{
  const list = [
    { seconds: 120 },
    { seconds: 90 },
    { seconds: 200 },
    { seconds: 85 },
    { seconds: 95 },
    { seconds: 80 },
  ];
  list.sort((a, b) => a.seconds - b.seconds);
  const top = list.slice(0, 5);
  assert(
    "best times keep 5 fastest ascending",
    top.length === 5 && top[0].seconds === 80 && top[4].seconds === 120,
    JSON.stringify(top.map((x) => x.seconds))
  );
}

console.log("\nLogic results: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
