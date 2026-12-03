/**
 * UI-driven tests for sudoku/index.html using Playwright, run headlessly
 * against the real page (no mocking) to verify TC01-TC03, TC05-TC11.
 *
 * These tests open the file directly (file:// URL) since the game is a
 * fully self-contained, offline HTML file with zero network requests.
 *
 * Usage: node sudoku/tests/test-ui.spec.js
 */

const path = require("path");
const { chromium } = require("playwright");

const FILE_URL = "file://" + path.join(__dirname, "..", "index.html");

let passCount = 0;
let failCount = 0;
const results = [];

function record(name, ok, detail) {
  if (ok) passCount++;
  else failCount++;
  results.push({ name, ok, detail });
  console.log((ok ? "PASS" : "FAIL") + " - " + name + (detail ? " (" + detail + ")" : ""));
}

async function assert(name, condition, detail) {
  record(name, Boolean(condition), detail);
}

// Read the full 9x9 user grid state (committed values) straight from DOM
// classes/text, independent of our own in-page state, to keep the test
// as a black-box UI check.
async function readBoard(page) {
  return page.evaluate(() => {
    const cells = document.querySelectorAll("#board .cell");
    const rows = [];
    cells.forEach((cell) => {
      const r = Number(cell.dataset.row);
      const c = Number(cell.dataset.col);
      if (!rows[r]) rows[r] = [];
      rows[r][c] = {
        text: cell.textContent.trim(),
        isGiven: cell.classList.contains("given"),
        isUserFilled: cell.classList.contains("user-filled"),
        isWrong: cell.classList.contains("wrong"),
        hasNotes: !!cell.querySelector(".notes-grid"),
        notesText: cell.querySelector(".notes-grid")
          ? Array.from(cell.querySelectorAll(".notes-grid span")).map((s) => s.textContent.trim())
          : null,
      };
    });
    return rows;
  });
}

async function countGivenClues(page) {
  const board = await readBoard(page);
  let count = 0;
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (board[r][c].isGiven) count++;
  return count;
}

async function clickDifficulty(page, diffKey) {
  await page.click(`.diff-btn[data-diff="${diffKey}"]`);
  await page.waitForTimeout(50);
}

async function clickCell(page, r, c) {
  await page.click(`.cell[data-row="${r}"][data-col="${c}"]`);
}

async function clickNum(page, num) {
  await page.click(`.num-btn[data-num="${num}"]`);
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on("pageerror", (err) => record("no page errors", false, String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") record("no console errors", false, msg.text());
  });

  await page.goto(FILE_URL);

  // ---- TC01: Trung bình -> ~36 clues ----
  await clickDifficulty(page, "medium");
  let clues = await countGivenClues(page);
  await assert("TC01: Trung bình shows 36 given clues", clues === 36, `got ${clues}`);

  // ---- TC02: Khó -> ~30 clues ----
  await clickDifficulty(page, "hard");
  clues = await countGivenClues(page);
  await assert("TC02: Khó shows 30 given clues", clues === 30, `got ${clues}`);

  // ---- TC03: Siêu khó -> ~24 clues ----
  await clickDifficulty(page, "expert");
  clues = await countGivenClues(page);
  await assert("TC03: Siêu khó shows 24 given clues", clues === 24, `got ${clues}`);

  // Clues must stay visible throughout (F3) - re-check after a short wait,
  // nothing should hide/flash.
  await page.waitForTimeout(300);
  const cluesAfterWait = await countGivenClues(page);
  await assert(
    "F3: clues remain visible (no flash/hide) after time passes",
    cluesAfterWait === clues,
    `before=${clues} after=${cluesAfterWait}`
  );

  // Switch to medium (36 clues) for the rest of the deterministic UI checks -
  // easiest to reason about with full manual fill.
  await clickDifficulty(page, "medium");

  // ---- F4/F9 input flow: "select cell first, then tap number" ----
  // Tapping a number pad button with NO cell selected must do nothing
  // (neither write an answer nor create a note anywhere on the board).
  const boardBeforeNoSelection = await readBoard(page);
  await clickNum(page, 4);
  const boardAfterNoSelection = await readBoard(page);
  await assert(
    "F4/F9: tapping a number with no cell selected has no effect (select-first flow)",
    JSON.stringify(boardBeforeNoSelection) === JSON.stringify(boardAfterNoSelection)
  );

  // We need the actual solution to test "fill correctly" / "fill wrong".
  // Since the game doesn't expose a public API (by design, to avoid any
  // global state leakage), we read it via a one-off eval against the
  // script's module export path: re-run the pure generator/solver
  // functions already tested in test-generator.js isn't applicable here
  // (different random puzzle instance), so instead we solve the rendered
  // puzzle ourselves with a tiny backtracking solver in the test, using the
  // visible given clues as constraints. This keeps the UI test black-box
  // (reads only DOM) while still being able to compute a correct fill.
  async function solveFromBoard(boardSnapshot) {
    const grid = boardSnapshot.map((row) => row.map((cell) => (cell.isGiven ? Number(cell.text) : 0)));

    function isSafe(g, row, col, num) {
      for (let i = 0; i < 9; i++) {
        if (g[row][i] === num) return false;
        if (g[i][col] === num) return false;
      }
      const br = row - (row % 3);
      const bc = col - (col % 3);
      for (let r = br; r < br + 3; r++) {
        for (let c = bc; c < bc + 3; c++) {
          if (g[r][c] === num) return false;
        }
      }
      return true;
    }

    function solve(pos) {
      if (pos === 81) return true;
      const row = Math.floor(pos / 9);
      const col = pos % 9;
      if (grid[row][col] !== 0) return solve(pos + 1);
      for (let num = 1; num <= 9; num++) {
        if (isSafe(grid, row, col, num)) {
          grid[row][col] = num;
          if (solve(pos + 1)) return true;
          grid[row][col] = 0;
        }
      }
      return false;
    }

    const ok = solve(0);
    if (!ok) throw new Error("test solver failed to solve rendered puzzle");
    return grid;
  }

  let board = await readBoard(page);
  const solution = await solveFromBoard(board);

  // ---- TC09: pencil mode shows notes, not committed answer ----
  // Find first empty editable cell.
  let targetR = -1, targetC = -1;
  for (let r = 0; r < 9 && targetR === -1; r++) {
    for (let c = 0; c < 9; c++) {
      if (!board[r][c].isGiven) { targetR = r; targetC = c; break; }
    }
  }
  await page.click("#btnPencil");
  const pencilActiveAfterOn = await page.evaluate(
    () => document.getElementById("btnPencil").classList.contains("active")
  );
  await assert("F9: pencil button shows active state when ON", pencilActiveAfterOn);

  await clickCell(page, targetR, targetC);
  await clickNum(page, 2);
  await clickNum(page, 7);
  let cellState = (await readBoard(page))[targetR][targetC];
  await assert(
    "TC09: numbers tapped in pencil mode appear as small notes, not as the committed answer",
    cellState.hasNotes === true &&
      !cellState.isUserFilled &&
      cellState.notesText[1] === "2" && // index 1 = position for number 2 (0-based array, span[1])
      cellState.notesText[6] === "7", // span[6] = number 7 position in 3x3 (row2 col1 -> index 6)
    `hasNotes=${cellState.hasNotes} isUserFilled=${cellState.isUserFilled} notes=${JSON.stringify(cellState.notesText)}`
  );

  // ---- TC10: turning pencil off and tapping a number commits the answer and clears notes ----
  await page.click("#btnPencil"); // turn OFF
  const pencilActiveAfterOff = await page.evaluate(
    () => document.getElementById("btnPencil").classList.contains("active")
  );
  await assert("F9: pencil button no longer active when OFF", !pencilActiveAfterOff);

  await clickCell(page, targetR, targetC);
  const correctValue = solution[targetR][targetC];
  await clickNum(page, correctValue);
  cellState = (await readBoard(page))[targetR][targetC];
  await assert(
    "TC10: notes cleared and number becomes the committed answer when pencil is off",
    cellState.hasNotes === false && cellState.isUserFilled === true && Number(cellState.text) === correctValue,
    `hasNotes=${cellState.hasNotes} isUserFilled=${cellState.isUserFilled} text="${cellState.text}" expected=${correctValue}`
  );

  // ---- TC11: a notes-only cell (no committed answer) still counts as incomplete on check ----
  // Pick a different empty cell, add a note-only mark, leave everything else
  // blank, then Kiểm tra -> should report missing cells (not "Thắng").
  await page.click("#btnPencil"); // ON
  let noteOnlyR = -1, noteOnlyC = -1;
  board = await readBoard(page);
  for (let r = 0; r < 9 && noteOnlyR === -1; r++) {
    for (let c = 0; c < 9; c++) {
      if (!board[r][c].isGiven && !board[r][c].isUserFilled) { noteOnlyR = r; noteOnlyC = c; break; }
    }
  }
  await clickCell(page, noteOnlyR, noteOnlyC);
  await clickNum(page, 5);
  await page.click("#btnPencil"); // OFF again, but we never tapped a number while off for this cell
  await page.click("#btnCheck");
  const messageAfterNoteOnlyCheck = await page.textContent("#message");
  await assert(
    "TC11: cell with only a note (no committed answer) still counts as empty -> 'Còn X ô trống'",
    /Còn \d+ ô trống/.test(messageAfterNoteOnlyCheck),
    `message="${messageAfterNoteOnlyCheck}"`
  );
  // Clean up: clear that note-only cell before continuing to full-fill tests below.
  await clickCell(page, noteOnlyR, noteOnlyC);
  await page.click('.num-btn.clear-btn');

  // ---- TC07: incomplete fill -> "Còn X ô trống" ----
  await page.click("#btnCheck");
  const msgIncomplete = await page.textContent("#message");
  await assert(
    "TC07: incomplete fill reports missing cell count",
    /Còn \d+ ô trống/.test(msgIncomplete),
    `message="${msgIncomplete}"`
  );

  // ---- TC08: while still actively playing (not yet won), clicking "Chơi mới"
  // generates a new puzzle and resets grid/timer. Must run BEFORE the win
  // overlay ever appears, since that overlay (by design, F6) blocks the
  // header controls underneath it until dismissed via its own "Chơi mới". ----
  await page.waitForTimeout(600); // let the timer advance a bit before reset, for contrast
  await page.click("#btnNewGame");
  await page.waitForTimeout(100);
  const boardAfterNewGame = await readBoard(page);
  const timerAfterNewGame = await page.textContent("#timerDisplay");
  const cluesAfterNewGame = await countGivenClues(page);
  const anyUserFilledAfterNewGame = boardAfterNewGame.some((row) => row.some((cell) => cell.isUserFilled));
  const anyNotesAfterNewGame = boardAfterNewGame.some((row) => row.some((cell) => cell.hasNotes));
  await assert(
    "TC08: 'Chơi mới' while playing generates a new puzzle and resets grid/timer",
    anyUserFilledAfterNewGame === false &&
      anyNotesAfterNewGame === false &&
      cluesAfterNewGame === 36 &&
      (timerAfterNewGame === "00:00" || timerAfterNewGame === "00:01"),
    `anyUserFilled=${anyUserFilledAfterNewGame} anyNotes=${anyNotesAfterNewGame} clues=${cluesAfterNewGame} timer="${timerAfterNewGame}"`
  );

  // The reset created a brand-new random puzzle, so re-derive its solution
  // before continuing with the fill/win-flow checks below.
  board = await readBoard(page);
  solution.length = 0;
  solution.push(...(await solveFromBoard(board)));

  // ---- Fill remaining empty cells with the CORRECT solution, but deliberately
  // make ONE cell wrong first to test TC06, then fix it to test TC05. ----
  board = await readBoard(page);
  const emptyCells = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (!board[r][c].isGiven && !board[r][c].isUserFilled) emptyCells.push([r, c]);
    }
  }

  // Fill all but the last empty cell correctly.
  for (let i = 0; i < emptyCells.length - 1; i++) {
    const [r, c] = emptyCells[i];
    await clickCell(page, r, c);
    await clickNum(page, solution[r][c]);
  }

  // For the last cell, deliberately put a WRONG number (any value != correct, 1-9).
  const [lastR, lastC] = emptyCells[emptyCells.length - 1];
  const correctLast = solution[lastR][lastC];
  const wrongLast = correctLast === 9 ? 1 : correctLast + 1;
  await clickCell(page, lastR, lastC);
  await clickNum(page, wrongLast);

  // ---- TC06: wrong fill -> red highlight, no win ----
  await page.click("#btnCheck");
  let afterWrongCheck = await readBoard(page);
  const wrongCellMarked = afterWrongCheck[lastR][lastC].isWrong;
  const winOverlayVisibleWrong = await page.evaluate(
    () => !document.getElementById("winOverlay").classList.contains("hidden")
  );
  await assert(
    "TC06: wrong cell is highlighted red and no win is announced",
    wrongCellMarked === true && winOverlayVisibleWrong === false,
    `wrongCellMarked=${wrongCellMarked} winOverlayVisible=${winOverlayVisibleWrong}`
  );

  // Fix the wrong cell -> re-check should now win (TC05 / TC06 "sửa lại kiểm tra tiếp được").
  await clickCell(page, lastR, lastC);
  await clickNum(page, correctLast);
  await page.click("#btnCheck");

  const winOverlayVisible = await page.evaluate(
    () => !document.getElementById("winOverlay").classList.contains("hidden")
  );
  const winTimeText = await page.textContent("#winTime").catch(() => "");
  const winScoreText = await page.textContent("#winScore").catch(() => "");
  await assert(
    "TC05: fully correct fill announces win with time and score",
    winOverlayVisible === true && winTimeText.length > 0 && /^\d+$/.test(winScoreText.trim()),
    `winOverlayVisible=${winOverlayVisible} time="${winTimeText}" score="${winScoreText}"`
  );

  await browser.close();

  console.log("");
  console.log(`TOTAL: ${passCount} passed, ${failCount} failed`);
  if (failCount > 0) {
    process.exit(1);
  } else {
    console.log("All UI-driven test criteria PASSED.");
    process.exit(0);
  }
}

main().catch((e) => {
  console.error("UI test run crashed:", e);
  process.exit(1);
});
