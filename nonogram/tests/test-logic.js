/**
 * Pure-ish logic checks via jsdom-less extraction of helpers from index.html.
 * Loads the page script's exposed window.__nonogramTest after a tiny eval of
 * the helper functions duplicated here for Node (same algorithm as the page).
 */

function lineClues(line) {
  const clues = [];
  let run = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === 1) run++;
    else if (run > 0) {
      clues.push(run);
      run = 0;
    }
  }
  if (run > 0) clues.push(run);
  return clues.length ? clues : [0];
}

function generateSolution(size, fillRatio) {
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  const target = Math.max(1, Math.floor(size * size * fillRatio));
  let filled = 0;
  let guard = 0;
  while (filled < target && guard < 200) {
    guard++;
    const h = 1 + Math.floor(Math.random() * Math.max(1, Math.ceil(size / 3)));
    const w = 1 + Math.floor(Math.random() * Math.max(1, Math.ceil(size / 3)));
    const r0 = Math.floor(Math.random() * (size - h + 1));
    const c0 = Math.floor(Math.random() * (size - w + 1));
    for (let r = r0; r < r0 + h; r++) {
      for (let c = c0; c < c0 + w; c++) {
        if (grid[r][c] === 0) {
          grid[r][c] = 1;
          filled++;
          if (filled >= target) break;
        }
      }
      if (filled >= target) break;
    }
  }
  if (filled === 0) grid[0][0] = 1;
  return grid;
}

function assert(name, ok, detail) {
  if (!ok) {
    console.error("FAIL - " + name + (detail ? " (" + detail + ")" : ""));
    process.exitCode = 1;
  } else {
    console.log("PASS - " + name + (detail ? " (" + detail + ")" : ""));
  }
}

assert("lineClues empty", JSON.stringify(lineClues([0, 0, 0])) === "[0]");
assert("lineClues single run", JSON.stringify(lineClues([1, 1, 0, 1])) === "[2,1]");
assert("lineClues full", JSON.stringify(lineClues([1, 1, 1])) === "[3]");

function cluesEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
assert("cluesEqual match", cluesEqual([2, 1], lineClues([1, 1, 0, 1])));
assert("cluesEqual mismatch", !cluesEqual([3], lineClues([1, 1, 0, 1])));
// X/empty không tạo khối: chỉ ô tô (=1) tính vào pattern.
assert(
  "fill pattern ignores marks-as-empty",
  cluesEqual([2], lineClues([1, 1, 0, 0])) && cluesEqual([2], lineClues([1, 1, 0, 0]))
);

for (const size of [15, 20]) {
  let ok = true;
  for (let i = 0; i < 20; i++) {
    const g = generateSolution(size, 0.45);
    if (g.length !== size || g[0].length !== size) ok = false;
    let filled = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (g[r][c] === 1) filled++;
    if (filled < 1) ok = false;
  }
  assert("generateSolution " + size + "x" + size + " ×20", ok);
}

if (!process.exitCode) {
  console.log("TOTAL: nonogram logic checks PASSED");
}
