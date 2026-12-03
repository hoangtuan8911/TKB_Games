#!/usr/bin/env node
/**
 * TC04 automated test: exercises the generator/solver logic extracted
 * directly from sudoku/index.html (no browser involved).
 *
 * For each of the 3 difficulty levels, generates N puzzles and verifies:
 *  - the puzzle grid is a valid partial Sudoku (no duplicate in row/col/box)
 *  - the solution grid is a fully valid, complete Sudoku solution
 *  - the puzzle's given clues exactly match the solution at those cells
 *  - the puzzle has EXACTLY ONE solution (BR2 — uniqueness)
 *  - clue count matches the expected count for that difficulty
 *  - no exceptions / hangs
 *
 * Usage: node sudoku/tests/test-generator.js [puzzlesPerLevel]
 */

const fs = require("fs");
const path = require("path");

const PUZZLES_PER_LEVEL = Number(process.argv[2] || 20);

function loadPureLogic() {
  const htmlPath = path.join(__dirname, "..", "index.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  const match = html.match(/<script>([\s\S]*)<\/script>/);
  if (!match) throw new Error("Could not locate <script> block in index.html");
  const scriptCode = match[1];
  const sandboxModule = { exports: {} };
  // eslint-disable-next-line no-new-func
  const runner = new Function("module", "exports", scriptCode);
  runner(sandboxModule, sandboxModule.exports);
  return sandboxModule.exports;
}

function isCompleteValidSolution(grid, isSafeFn) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const v = grid[r][c];
      if (v < 1 || v > 9) return false;
      // Temporarily zero out the cell and check it's still "safe" to place v there
      const backup = grid[r][c];
      grid[r][c] = 0;
      const safe = isSafeFn(grid, r, c, v);
      grid[r][c] = backup;
      if (!safe) return false;
    }
  }
  return true;
}

function isValidPartialGrid(grid, isSafeFn) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const v = grid[r][c];
      if (v === 0) continue;
      if (v < 1 || v > 9) return false;
      const backup = grid[r][c];
      grid[r][c] = 0;
      const safe = isSafeFn(grid, r, c, v);
      grid[r][c] = backup;
      if (!safe) return false;
    }
  }
  return true;
}

function main() {
  const { generatePuzzle, isSafe, countSolutions } = loadPureLogic();

  const DIFFICULTIES = [
    { key: "medium", label: "Trung bình", clues: 36 },
    { key: "hard", label: "Khó", clues: 30 },
    { key: "expert", label: "Siêu khó", clues: 24 },
  ];

  let totalFail = 0;
  let totalTested = 0;
  const summary = [];

  for (const diff of DIFFICULTIES) {
    let ok = 0;
    let fail = 0;
    const failures = [];
    const t0 = Date.now();

    for (let i = 0; i < PUZZLES_PER_LEVEL; i++) {
      totalTested++;
      try {
        const { puzzle, solution, clueCount } = generatePuzzle(diff.clues);

        // 1. solution must be a fully valid, complete Sudoku grid
        if (!isCompleteValidSolution(solution, isSafe)) {
          throw new Error("solution grid is not a valid complete Sudoku");
        }

        // 2. puzzle must be a valid partial grid (no rule violations among clues)
        if (!isValidPartialGrid(puzzle, isSafe)) {
          throw new Error("puzzle grid has rule violations among its clues");
        }

        // 3. every given clue in puzzle must match solution at that cell
        let actualClueCount = 0;
        for (let r = 0; r < 9; r++) {
          for (let c = 0; c < 9; c++) {
            if (puzzle[r][c] !== 0) {
              actualClueCount++;
              if (puzzle[r][c] !== solution[r][c]) {
                throw new Error(
                  `clue at (${r},${c}) = ${puzzle[r][c]} does not match solution ${solution[r][c]}`
                );
              }
            }
          }
        }

        // 4. clue count should roughly match requested difficulty (allow generator's own count)
        if (actualClueCount !== clueCount) {
          throw new Error(
            `reported clueCount ${clueCount} does not match actual count ${actualClueCount}`
          );
        }
        if (actualClueCount !== diff.clues) {
          throw new Error(
            `clue count ${actualClueCount} does not equal target ${diff.clues} for ${diff.label}`
          );
        }

        // 5. puzzle must have EXACTLY one solution (BR2)
        const solCount = countSolutions(puzzle, 2);
        if (solCount !== 1) {
          throw new Error(`puzzle has ${solCount} solutions (expected exactly 1)`);
        }

        ok++;
      } catch (e) {
        fail++;
        failures.push(`#${i}: ${e.message}`);
      }
    }

    const ms = Date.now() - t0;
    summary.push({ diff, ok, fail, ms, failures });
    totalFail += fail;
    console.log(
      `[${diff.label} / clues=${diff.clues}] ${ok}/${PUZZLES_PER_LEVEL} passed in ${ms}ms` +
        (fail ? ` -- ${fail} FAILED` : "")
    );
    failures.forEach((f) => console.log("   FAIL:", f));
  }

  console.log("");
  console.log(`TOTAL: ${totalTested - totalFail}/${totalTested} puzzles passed across all difficulties`);

  if (totalFail > 0) {
    console.error("TC04: FAILED");
    process.exit(1);
  } else {
    console.log("TC04: PASSED — every generated puzzle at every difficulty has a unique, valid solution, no crashes.");
    process.exit(0);
  }
}

main();
