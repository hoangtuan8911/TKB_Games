/**
 * Logic checks for Nonogram helpers (clues, progress, generator hardness).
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

const CELL_FILL = 1;
const CELL_MARK = 2;

function fillRuns(bits) {
  const runs = [];
  let i = 0;
  while (i < bits.length) {
    if (bits[i] !== 1) {
      i++;
      continue;
    }
    let len = 0;
    while (i < bits.length && bits[i] === 1) {
      len++;
      i++;
    }
    runs.push(len);
  }
  return runs;
}

function findFillRuns(line) {
  const runs = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] !== CELL_FILL) {
      i++;
      continue;
    }
    const start = i;
    while (i < line.length && line[i] === CELL_FILL) i++;
    runs.push({ start: start, end: i - 1, len: i - start });
  }
  return runs;
}

function isRunLocked(line, run) {
  const leftOk = run.start === 0 || line[run.start - 1] === CELL_MARK;
  const rightOk = run.end === line.length - 1 || line[run.end + 1] === CELL_MARK;
  return leftOk && rightOk;
}

function cluesEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function clueProgressFlags(line, clues) {
  const n = clues.length;
  const flags = Array(n).fill(false);
  if (!clues || n === 0) return flags;
  const fillBits = line.map((v) => (v === CELL_FILL ? 1 : 0));
  if (n === 1 && clues[0] === 0) {
    flags[0] = fillBits.every((b) => b !== 1);
    return flags;
  }
  if (cluesEqual(lineClues(fillBits), clues)) {
    return clues.map(() => true);
  }
  const runs = findFillRuns(line);
  let leftClues = 0;
  let leftRuns = 0;
  for (let ri = 0; ri < runs.length && leftClues < n; ri++) {
    const run = runs[ri];
    if (!isRunLocked(line, run)) break;
    if (run.len !== clues[leftClues]) break;
    flags[leftClues] = true;
    leftClues++;
    leftRuns++;
  }
  let rightClues = 0;
  for (let ri = runs.length - 1; ri >= leftRuns && rightClues < n - leftClues; ri--) {
    const clueIdx = n - 1 - rightClues;
    if (clueIdx < leftClues) break;
    const run = runs[ri];
    if (!isRunLocked(line, run)) break;
    if (run.len !== clues[clueIdx]) break;
    flags[clueIdx] = true;
    rightClues++;
  }
  return flags;
}

function computeClues(solution) {
  const n = solution.length;
  const rows = solution.map((row) => lineClues(row));
  const cols = [];
  for (let c = 0; c < n; c++) {
    const col = [];
    for (let r = 0; r < n; r++) col.push(solution[r][c]);
    cols.push(lineClues(col));
  }
  return { rows, cols };
}

function averageClueCount(grid) {
  const { rows, cols } = computeClues(grid);
  let total = 0;
  let lines = 0;
  rows.forEach((c) => {
    total += c[0] === 0 && c.length === 1 ? 0 : c.length;
    lines++;
  });
  cols.forEach((c) => {
    total += c[0] === 0 && c.length === 1 ? 0 : c.length;
    lines++;
  });
  return lines ? total / lines : 0;
}

function generateSolution(size, opts) {
  const fillRatio = typeof opts === "number" ? opts : (opts && opts.fillRatio) || 0.55;
  const maxBlock = typeof opts === "object" && opts.maxBlock ? opts.maxBlock : Math.max(2, Math.ceil(size / 5));
  const minAvgClues = typeof opts === "object" && opts.minAvgClues ? opts.minAvgClues : 0;
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  const target = Math.max(1, Math.floor(size * size * fillRatio));
  let filled = 0;
  let guard = 0;
  while (filled < target && guard < 800) {
    guard++;
    const h = 1 + Math.floor(Math.random() * maxBlock);
    const w = 1 + Math.floor(Math.random() * maxBlock);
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
  let punchGuard = 0;
  while (minAvgClues > 0 && averageClueCount(grid) < minAvgClues && punchGuard < 400) {
    punchGuard++;
    const r = Math.floor(Math.random() * size);
    const c = Math.floor(Math.random() * size);
    if (grid[r][c] !== 1) continue;
    const splitRow = (c > 0 && grid[r][c - 1] === 1) || (c + 1 < size && grid[r][c + 1] === 1);
    const splitCol = (r > 0 && grid[r - 1][c] === 1) || (r + 1 < size && grid[r + 1][c] === 1);
    if (splitRow || splitCol) {
      grid[r][c] = 0;
      filled--;
    }
  }
  guard = 0;
  while (filled < target && guard < 500) {
    guard++;
    const r = Math.floor(Math.random() * size);
    const c = Math.floor(Math.random() * size);
    if (grid[r][c] === 0) {
      grid[r][c] = 1;
      filled++;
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

assert("cluesEqual match", cluesEqual([2, 1], lineClues([1, 1, 0, 1])));
assert("cluesEqual mismatch", !cluesEqual([3], lineClues([1, 1, 0, 1])));
assert(
  "fill pattern ignores marks-as-empty",
  cluesEqual([2], lineClues([1, 1, 0, 0])) && cluesEqual([2], lineClues([1, 1, 0, 0]))
);

// Clue progress — chỉ xanh khi run bị KHÓA (biên/✕ hai đầu). Case khoanh đỏ.
{
  // Đỏ 1: ✕✕ ■ □ … clues 1 3 4 — ô 1 chưa khóa phải → không xanh số 1
  const red1 = [CELL_MARK, CELL_MARK, CELL_FILL, 0, 0, 0, 0, 0];
  const fRed1 = clueProgressFlags(red1, [1, 3, 4]);
  assert(
    "red-circle: XX fill empty → first clue 1 NOT green (can grow)",
    fRed1.every((x) => x === false),
    JSON.stringify(fRed1)
  );

  // Đỏ 3: … ✕ ■■ □ … clues 2 7 1 4 — block 2 mở phải → không xanh số 2
  const red3 = [0, 0, 0, 0, CELL_MARK, CELL_FILL, CELL_FILL, 0, 0, 0];
  const fRed3 = clueProgressFlags(red3, [2, 7, 1, 4]);
  assert(
    "red-circle: X fill fill empty → clue 2 NOT green",
    fRed3.every((x) => x === false),
    JSON.stringify(fRed3)
  );

  // Khóa đúng: ✕ ■■ ✕ → số 2 đầu xanh
  const locked2 = [CELL_MARK, CELL_FILL, CELL_FILL, CELL_MARK, 0, 0, 0];
  const fLock = clueProgressFlags(locked2, [2, 7, 1, 4]);
  assert(
    "locked run X-FF-X greens first clue 2 only",
    fLock[0] === true && fLock[1] === false && fLock[2] === false && fLock[3] === false,
    JSON.stringify(fLock)
  );

  // Khóa từ mép: ■■ ✕ … clues 2 3
  const edgeLock = [CELL_FILL, CELL_FILL, CELL_MARK, 0, 0, 0];
  const fEdge = clueProgressFlags(edgeLock, [2, 3]);
  assert(
    "edge+X lock greens first clue",
    fEdge[0] === true && fEdge[1] === false,
    JSON.stringify(fEdge)
  );

  // Greedy cũ SAI: ■■ □□ không khóa → không xanh
  const unlockedEdge = [CELL_FILL, CELL_FILL, 0, 0, 0, 0];
  const fUnlock = clueProgressFlags(unlockedEdge, [2, 3]);
  assert(
    "edge fill without trailing X does NOT green",
    fUnlock.every((x) => x === false),
    JSON.stringify(fUnlock)
  );

  // Hai mép khóa: ■■ ✕ … ✕ ■■
  const both = [CELL_FILL, CELL_FILL, CELL_MARK, 0, 0, CELL_MARK, CELL_FILL, CELL_FILL];
  const fBoth = clueProgressFlags(both, [2, 3, 2]);
  assert(
    "locked both edges green first+last",
    fBoth[0] === true && fBoth[1] === false && fBoth[2] === true,
    JSON.stringify(fBoth)
  );

  // Full pattern match (không cần ✕) → mọi số xanh
  const full = [CELL_FILL, CELL_FILL, 0, CELL_FILL, CELL_FILL, CELL_FILL, 0, CELL_FILL, 0, CELL_FILL, CELL_FILL];
  const fFull = clueProgressFlags(full, [2, 3, 1, 2]);
  assert("full sequence lights all even without X", fFull.every(Boolean), JSON.stringify(fFull));

  // Cột kiểu ảnh: 3 + 15 tách ✕, hai run khóa → xanh cả hai (+ full match cũng xanh)
  const colDone = [];
  for (let i = 0; i < 3; i++) colDone.push(CELL_FILL);
  colDone.push(CELL_MARK);
  for (let i = 0; i < 15; i++) colDone.push(CELL_FILL);
  while (colDone.length < 20) colDone.push(CELL_MARK);
  const fCol = clueProgressFlags(colDone, [3, 15]);
  assert("locked 3|X|15 greens both clues", fCol[0] === true && fCol[1] === true, JSON.stringify(fCol));

  // --- bug2 (ảnh reference-nonogram-clue-bug2.jpg) ---
  // Col 16: đề 2-2-11 nhưng chỉ có run khóa 2 và 11 → KHÔNG xanh số 2 giữa
  // (trước đây quét 2 phía tái sử dụng cùng run 2 → false positive xanh cả 3).
  const bug2 = [];
  bug2.push(CELL_MARK, CELL_MARK, CELL_MARK);
  bug2.push(CELL_FILL, CELL_FILL); // run 2 khóa X/X
  bug2.push(CELL_MARK, CELL_MARK);
  for (let i = 0; i < 11; i++) bug2.push(CELL_FILL); // run 11 khóa X/…
  bug2.push(CELL_MARK);
  bug2.push(0); // empty cuối — chưa line-done
  while (bug2.length < 20) bug2.push(0);
  const fBug2 = clueProgressFlags(bug2, [2, 2, 11]);
  assert(
    "bug2 false-positive: 2+11 locked for clues 2-2-11 → middle 2 stays dark",
    fBug2[0] === true && fBug2[1] === false && fBug2[2] === true,
    JSON.stringify(fBug2)
  );
  assert(
    "bug2: lineClues are [2,11] not [2,2,11] (no full-match all-green)",
    JSON.stringify(lineClues(bug2.map((v) => (v === CELL_FILL ? 1 : 0)))) === "[2,11]"
  );

  // Run length 1 khóa không được xanh số 2
  const run1vs2 = [CELL_MARK, CELL_FILL, CELL_MARK, 0, 0, 0];
  const fRun1 = clueProgressFlags(run1vs2, [2, 3]);
  assert(
    "locked run length 1 must NOT green clue 2",
    fRun1.every((x) => x === false),
    JSON.stringify(fRun1)
  );

  // False negative: đủ 2-2-11 với 3 run khóa đúng length → xanh cả 3
  const bug2ok = [];
  bug2ok.push(CELL_MARK);
  bug2ok.push(CELL_FILL, CELL_FILL);
  bug2ok.push(CELL_MARK);
  bug2ok.push(CELL_FILL, CELL_FILL);
  bug2ok.push(CELL_MARK);
  for (let i = 0; i < 11; i++) bug2ok.push(CELL_FILL);
  while (bug2ok.length < 20) bug2ok.push(CELL_MARK);
  const fBug2ok = clueProgressFlags(bug2ok, [2, 2, 11]);
  assert(
    "bug2 false-negative: three locked exact runs 2|2|11 → all green",
    fBug2ok.every(Boolean),
    JSON.stringify(fBug2ok)
  );

  // False negative: tô đủ từ biên + X chặn — số đầu xanh
  const edgeExact = [CELL_FILL, CELL_FILL, CELL_FILL, CELL_MARK, 0, 0, 0, 0];
  const fEdgeExact = clueProgressFlags(edgeExact, [3, 2, 1]);
  assert(
    "false-neg: edge fill sealed by X greens first clue exact length",
    fEdgeExact[0] === true && fEdgeExact[1] === false && fEdgeExact[2] === false,
    JSON.stringify(fEdgeExact)
  );

  // False negative: từ biên dưới khóa X — số cuối xanh
  const edgeBottom = [0, 0, CELL_MARK, CELL_FILL, CELL_FILL, CELL_FILL, CELL_FILL];
  const fEdgeBottom = clueProgressFlags(edgeBottom, [1, 2, 4]);
  assert(
    "false-neg: bottom edge sealed by X greens last clue exact length",
    fEdgeBottom[0] === false && fEdgeBottom[1] === false && fEdgeBottom[2] === true,
    JSON.stringify(fEdgeBottom)
  );
}

const DIFFICULTIES = {
  easy: { size: 15, fillRatio: 0.56, maxBlock: 4, minAvgClues: 2.0 },
  hard: { size: 20, fillRatio: 0.64, maxBlock: 3, minAvgClues: 2.6 },
};

for (const key of ["easy", "hard"]) {
  const d = DIFFICULTIES[key];
  let ok = true;
  let densOk = true;
  let clueOk = true;
  let densSum = 0;
  let clueSum = 0;
  const trials = 12;
  for (let i = 0; i < trials; i++) {
    const g = generateSolution(d.size, d);
    if (g.length !== d.size || g[0].length !== d.size) ok = false;
    let filled = 0;
    for (let r = 0; r < d.size; r++) for (let c = 0; c < d.size; c++) if (g[r][c] === 1) filled++;
    if (filled < 1) ok = false;
    const dens = filled / (d.size * d.size);
    densSum += dens;
    // Cho phép lệch nhẹ so với target (đục lỗ) nhưng vẫn cao hơn bản cũ ~0.45/0.48
    if (dens < d.fillRatio - 0.12) densOk = false;
    const avg = averageClueCount(g);
    clueSum += avg;
    if (avg < d.minAvgClues - 0.5) clueOk = false;
  }
  assert("generateSolution " + key + " " + d.size + "x" + d.size + " shape ×" + trials, ok);
  assert(
    "generateSolution " + key + " density elevated",
    densOk && densSum / trials >= d.fillRatio - 0.1,
    `avgDens=${(densSum / trials).toFixed(3)} target=${d.fillRatio}`
  );
  assert(
    "generateSolution " + key + " avg clues elevated",
    clueOk && clueSum / trials >= Math.max(1.5, d.minAvgClues - 0.45),
    `avgClues=${(clueSum / trials).toFixed(3)} min=${d.minAvgClues}`
  );
}

if (!process.exitCode) {
  console.log("TOTAL: nonogram logic checks PASSED");
}
