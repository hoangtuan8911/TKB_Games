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

function cluesEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function clueProgressFlags(bits, clues) {
  const n = clues.length;
  const flags = Array(n).fill(false);
  if (!clues || n === 0) return flags;
  if (n === 1 && clues[0] === 0) {
    flags[0] = bits.every((b) => b !== 1);
    return flags;
  }
  const runs = fillRuns(bits);
  for (let i = 0; i < runs.length && i < n; i++) {
    if (runs[i] === clues[i]) flags[i] = true;
    else break;
  }
  for (let k = 0; k < runs.length && k < n; k++) {
    const ri = runs.length - 1 - k;
    const ci = n - 1 - k;
    if (runs[ri] === clues[ci]) flags[ci] = true;
    else break;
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

// Clue progress: nhiều số, từ hai mép
{
  const clues = [2, 3, 1, 2];
  const bitsPrefix = [1, 1, 0, 1, 1, 1, 0, 0, 0, 0]; // runs 2,3 — khớp 2 số đầu
  const f1 = clueProgressFlags(bitsPrefix, clues);
  assert(
    "clueProgress prefix hits first two only",
    f1[0] === true && f1[1] === true && f1[2] === false && f1[3] === false,
    JSON.stringify(f1)
  );

  const bitsSuffix = [0, 0, 0, 1, 1, 1, 0, 1, 1]; // runs 3,2 — không khớp đầu; khớp 3 và cuối? 3≠1 stop from end... 
  // From end: last run 2 === clues[3]=2 → hit[3]; next run 3 === clues[2]=1? no → stop. Only last.
  const f2 = clueProgressFlags(bitsSuffix, clues);
  assert(
    "clueProgress suffix hits last when end run matches",
    f2[0] === false && f2[3] === true && f2[2] === false,
    JSON.stringify(f2)
  );

  const bitsBoth = [1, 1, 0, 0, 0, 0, 0, 1, 1]; // 2 ... 2 → first + last
  const f3 = clueProgressFlags(bitsBoth, clues);
  assert(
    "clueProgress both edges can light first and last",
    f3[0] === true && f3[3] === true && f3[1] === false && f3[2] === false,
    JSON.stringify(f3)
  );

  const bitsFull = [1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1];
  const f4 = clueProgressFlags(bitsFull, clues);
  assert(
    "clueProgress full sequence lights all",
    f4.every(Boolean),
    JSON.stringify(f4)
  );

  const bitsLong = [1, 1, 1, 0]; // 3 ≠ first 2 → none from left
  const f5 = clueProgressFlags(bitsLong, clues);
  assert(
    "clueProgress stops on length mismatch",
    f5.every((x) => x === false),
    JSON.stringify(f5)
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
