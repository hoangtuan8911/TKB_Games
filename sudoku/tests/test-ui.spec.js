/**
 * UI-driven tests for sudoku/index.html using Playwright, run headlessly
 * against the real page (no mocking) to verify TC01-TC11, F10-F14 (layout,
 * same-number highlight, auto-clear notes, numpad badge/hide-at-9), and the
 * newer navigation/persistence features F16-F20 (home screen, difficulty
 * select + saved-game resume prompt, localStorage autosave, completion
 * history, and the locked-difficulty/back-navigation game screen).
 *
 * Opens the file directly (file:// URL) since the game is a fully
 * self-contained, offline HTML file with zero network requests. Uses a
 * phone-sized viewport throughout so the F10 "fits a phone screen, no
 * scroll" requirement is actually exercised.
 *
 * Usage: node sudoku/tests/test-ui.spec.js
 */

const path = require("path");
const { chromium } = require("playwright");

const FILE_URL = "file://" + path.join(__dirname, "..", "index.html");
const PHONE_VIEWPORT = { width: 390, height: 844 }; // iPhone 12-ish

let passCount = 0;
let failCount = 0;

function record(name, ok, detail) {
  if (ok) passCount++;
  else failCount++;
  console.log((ok ? "PASS" : "FAIL") + " - " + name + (detail ? " (" + detail + ")" : ""));
}

async function assert(name, condition, detail) {
  record(name, Boolean(condition), detail);
}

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
        isSelected: cell.classList.contains("selected"),
        isRegionHighlight: cell.classList.contains("region-highlight"),
        isSameNumber: cell.classList.contains("same-number"),
        isSameNumberNote: cell.classList.contains("same-number-note"),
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

// Digit (1-9) occurrence counts on the grid right now, counting both given
// clues and committed user fills -- exactly what F13/F14 should be based on.
function countDigitsFromBoard(board) {
  const counts = Array(10).fill(0);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const cell = board[r][c];
      if ((cell.isGiven || cell.isUserFilled) && /^[1-9]$/.test(cell.text)) {
        counts[Number(cell.text)]++;
      }
    }
  }
  return counts;
}

async function readNumpadState(page) {
  return page.evaluate(() => {
    const out = {};
    document.querySelectorAll(".num-btn[data-num]").forEach((btn) => {
      const num = Number(btn.dataset.num);
      if (num === 0) return;
      const badge = btn.querySelector(".num-count");
      out[num] = {
        badgeText: badge ? badge.textContent.trim() : null,
        hidden: btn.classList.contains("num-complete"),
      };
    });
    return out;
  });
}

async function visibleScreen(page) {
  return page.evaluate(() => {
    const isHidden = (id) => document.getElementById(id).classList.contains("hidden");
    if (!isHidden("homeScreen")) return "home";
    if (!isHidden("selectScreen")) return "select";
    if (!isHidden("app")) return "game";
    return "none";
  });
}

async function goHome(page) {
  await page.goto(FILE_URL);
  await page.waitForTimeout(50);
}

// F16: trang chủ -> màn chọn mức độ.
async function goToSelectScreen(page) {
  const screen = await visibleScreen(page);
  if (screen === "select") return;
  if (screen === "game") {
    await page.click("#btnBackToSelect");
  } else {
    await page.click("#gameCardSudoku");
  }
  await page.waitForTimeout(50);
}

// F17: chọn 1 mức độ và luôn vào ván MỚI (nếu có hỏi tiếp tục/mới do còn ván
// lưu dở từ 1 test trước, tự động chọn "Chơi ván mới" để test còn lại xác
// định được -- các test muốn verify chính luồng "tiếp tục" tự mở prompt riêng).
async function startFreshDifficulty(page, diffKey) {
  await goToSelectScreen(page);
  await page.click(`.diff-pick-btn[data-diff="${diffKey}"]`);
  await page.waitForTimeout(50);
  const promptVisible = await page.evaluate(
    () => !document.getElementById("continuePrompt").classList.contains("hidden")
  );
  if (promptVisible) {
    await page.click("#btnStartFreshDiscard");
    await page.waitForTimeout(50);
  }
}

async function clickCell(page, r, c) {
  await page.click(`.cell[data-row="${r}"][data-col="${c}"]`);
}

async function clickNum(page, num) {
  await page.click(`.num-btn[data-num="${num}"]`);
}

// Keyboard digit entry bypasses the numpad button's hidden/disabled DOM state
// entirely (inputNumber() never consults it) -- useful for deliberately typing
// a digit whose button F13 may have already hidden (e.g. near full-board).
async function typeNum(page, num) {
  await page.keyboard.press(String(num));
}

async function getRect(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
  }, selector);
}

async function readSavedGame(page, diffKey) {
  return page.evaluate((key) => {
    try {
      const raw = localStorage.getItem("sudoku_save_v1_" + key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }, diffKey);
}

async function readHistory(page) {
  return page.evaluate(() => {
    try {
      const raw = localStorage.getItem("sudoku_history_v1");
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  });
}

function findFirstEmptyCell(board, exclude) {
  exclude = exclude || [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (!board[r][c].isGiven && !board[r][c].isUserFilled) {
        if (!exclude.some((e) => e[0] === r && e[1] === c)) return [r, c];
      }
    }
  }
  return null;
}

// Solve the puzzle shown on screen (reads only given clues from the DOM) so
// tests can fill in correct values without depending on any internal state.
function solveFromBoard(boardSnapshot) {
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

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: PHONE_VIEWPORT });
  page.on("pageerror", (err) => record("no page errors", false, String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") record("no console errors", false, msg.text());
  });

  await goHome(page);

  // ---- F16: trang chủ hiện danh sách game (hiện tại chỉ Sudoku); click vào -> màn chọn mức ----
  let screen = await visibleScreen(page);
  await assert("F16: page loads on the home screen", screen === "home", `screen=${screen}`);

  const gameCardText = await page.textContent("#gameCardSudoku");
  await assert(
    "F16: home screen lists the Sudoku game entry",
    /Sudoku/i.test(gameCardText || ""),
    `gameCardText="${gameCardText}"`
  );

  await page.click("#gameCardSudoku");
  await page.waitForTimeout(50);
  screen = await visibleScreen(page);
  await assert("F16: clicking the game entry goes to the difficulty-select screen", screen === "select", `screen=${screen}`);

  // ---- F17: picking a difficulty with NO saved game goes straight into the game (no prompt) ----
  let promptVisible = await page.evaluate(
    () => !document.getElementById("continuePrompt").classList.contains("hidden")
  );
  await assert("F17 setup: no continue-prompt before any game has been played", promptVisible === false);

  await page.click('.diff-pick-btn[data-diff="medium"]');
  await page.waitForTimeout(50);
  promptVisible = await page.evaluate(
    () => !document.getElementById("continuePrompt").classList.contains("hidden")
  );
  screen = await visibleScreen(page);
  await assert(
    "F17: picking a difficulty with no saved game skips the prompt and starts directly",
    promptVisible === false && screen === "game",
    `promptVisible=${promptVisible} screen=${screen}`
  );

  // ---- TC01-03: clue count per difficulty ----
  let clues = await countGivenClues(page);
  await assert("TC01: Trung bình shows 36 given clues", clues === 36, `got ${clues}`);

  await startFreshDifficulty(page, "hard");
  clues = await countGivenClues(page);
  await assert("TC02: Khó shows 30 given clues", clues === 30, `got ${clues}`);

  await startFreshDifficulty(page, "expert");
  clues = await countGivenClues(page);
  await assert("TC03: Siêu khó shows 24 given clues", clues === 24, `got ${clues}`);

  await page.waitForTimeout(300);
  const cluesAfterWait = await countGivenClues(page);
  await assert(
    "F3: clues remain visible (no flash/hide) after time passes",
    cluesAfterWait === clues,
    `before=${clues} after=${cluesAfterWait}`
  );

  // ---- F20: inside the game, there is no difficulty-switcher anymore (locked) ----
  const diffSwitcherCountInGame = await page.evaluate(
    () => document.querySelectorAll("#app .diff-pick-btn, #app .diff-btn").length
  );
  await assert(
    "F20: no difficulty-switch control exists inside the active game screen",
    diffSwitcherCountInGame === 0,
    `count=${diffSwitcherCountInGame}`
  );
  const hasBackAndReplay = await page.evaluate(
    () => !!document.getElementById("btnBackToSelect") && !!document.getElementById("btnNewGame")
  );
  await assert("F20: back button and 'Chơi lại' button exist in the game header", hasBackAndReplay);

  // ---- F10: full-screen layout, order grid -> numpad -> (bottom) pencil+check, no scroll ----
  const boardRect = await getRect(page, "#board");
  const numpadRect = await getRect(page, "#numpad");
  const bottomRect = await getRect(page, ".bottom-actions");
  const viewportH = PHONE_VIEWPORT.height;
  const scrollInfo = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
  }));
  await assert(
    "F10: top-to-bottom order is board -> numpad -> bottom (pencil+check)",
    boardRect.top < numpadRect.top && numpadRect.top < bottomRect.top,
    `board.top=${boardRect.top} numpad.top=${numpadRect.top} bottom.top=${bottomRect.top}`
  );
  await assert(
    "F10: layout fills the phone screen (bottom actions reach near viewport bottom)",
    bottomRect.bottom > viewportH - 40,
    `bottom.bottom=${bottomRect.bottom} viewportH=${viewportH}`
  );
  await assert(
    "F10: no page scroll needed on a phone screen while the game is active",
    scrollInfo.scrollHeight <= scrollInfo.innerHeight + 2,
    `scrollHeight=${scrollInfo.scrollHeight} innerHeight=${scrollInfo.innerHeight}`
  );

  // Switch to medium (36 clues) for the rest of the deterministic UI checks.
  await startFreshDifficulty(page, "medium");

  // ---- F11(a): tap a number with NO cell selected -> highlight all matching cells, fill nothing ----
  let board = await readBoard(page);
  const countsBeforeF11a = countDigitsFromBoard(board);
  let pickDigit = -1;
  for (let n = 1; n <= 9; n++) {
    if (countsBeforeF11a[n] > 0) { pickDigit = n; break; }
  }
  await assert("F11(a) setup: at least one digit present among given clues", pickDigit !== -1, `counts=${JSON.stringify(countsBeforeF11a)}`);

  await clickNum(page, pickDigit);
  board = await readBoard(page);
  let sameNumberCount = 0;
  let selectedCount = 0;
  let userFilledCount = 0;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c].isSameNumber) sameNumberCount++;
      if (board[r][c].isSelected) selectedCount++;
      if (board[r][c].isUserFilled) userFilledCount++;
    }
  }
  await assert(
    "F11(a): tapping a number with nothing selected highlights every cell with that number (view-only)",
    sameNumberCount === countsBeforeF11a[pickDigit] && selectedCount === 0,
    `sameNumberCount=${sameNumberCount} expected=${countsBeforeF11a[pickDigit]} selectedCount=${selectedCount}`
  );
  await assert(
    "F4/F11(a): tapping a number with nothing selected does NOT fill any cell (select-first flow preserved)",
    userFilledCount === 0,
    `userFilledCount=${userFilledCount}`
  );

  // Selecting an empty cell clears the old highlight and resumes normal F4 flow.
  let [emptyR, emptyC] = findFirstEmptyCell(board);
  await clickCell(page, emptyR, emptyC);
  board = await readBoard(page);
  sameNumberCount = board.flat().filter((c) => c.isSameNumber).length;
  await assert(
    "F11: selecting an empty cell clears the previous highlight",
    sameNumberCount === 0 && board[emptyR][emptyC].isSelected === true,
    `sameNumberCount=${sameNumberCount} selected=${board[emptyR][emptyC].isSelected}`
  );

  // ---- F11(b) on a GIVEN clue cell: highlights others, clue itself stays locked (not editable) ----
  let givenR = -1, givenC = -1, givenValue = -1;
  for (let r = 0; r < 9 && givenR === -1; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c].isGiven) { givenR = r; givenC = c; givenValue = Number(board[r][c].text); break; }
    }
  }
  const countsForGivenValue = countDigitsFromBoard(board)[givenValue];
  await clickCell(page, givenR, givenC);
  board = await readBoard(page);
  const otherSameNumberCount = board.flat().filter((c) => c.isSameNumber).length;
  await assert(
    "F11(b): clicking a given clue highlights every OTHER cell with the same number",
    board[givenR][givenC].isSelected === true && otherSameNumberCount === countsForGivenValue - 1,
    `origin.selected=${board[givenR][givenC].isSelected} otherSameNumberCount=${otherSameNumberCount} expected=${countsForGivenValue - 1}`
  );

  // Tapping a different, currently-visible digit afterwards must NOT edit the given clue
  // (it has no "selected editable cell" after clicking a clue, so this just re-highlights).
  const numpadState = await readNumpadState(page);
  let otherDigit = -1;
  for (let n = 1; n <= 9; n++) {
    if (n !== givenValue && !numpadState[n].hidden) { otherDigit = n; break; }
  }
  await clickNum(page, otherDigit);
  board = await readBoard(page);
  await assert(
    "F11(b): a given clue cell stays locked/unchanged even after it was clicked and a number tapped",
    board[givenR][givenC].isGiven === true && Number(board[givenR][givenC].text) === givenValue,
    `isGiven=${board[givenR][givenC].isGiven} value=${board[givenR][givenC].text} expectedValue=${givenValue}`
  );

  // ---- F11(b) on a USER-FILLED cell (strict): highlight only, number pad has NO
  // effect on it at all -- must press Xoá first to empty it, then it can be
  // filled normally again. ----
  [emptyR, emptyC] = findFirstEmptyCell(board);
  await clickCell(page, emptyR, emptyC);
  await clickNum(page, 5); // fill with an arbitrary value (filling is unconstrained until "Kiểm tra")
  board = await readBoard(page);
  await assert(
    "setup: cell filled with 5 before re-click test",
    board[emptyR][emptyC].isUserFilled === true && board[emptyR][emptyC].text === "5"
  );

  await clickCell(page, emptyR, emptyC); // click the now-filled cell again
  board = await readBoard(page);
  const countsAfterFillWith5 = countDigitsFromBoard(board)[5];
  // F11 (3 tầng): mọi ô 5 KHÁC phải được tô sáng bằng 1 trong 2 cách --
  // "same-number" (nằm NGOÀI hàng/cột/khối của ô gốc) hoặc "region-highlight"
  // (nếu tình cờ cũng nằm TRONG vùng đó -- điền số ở đây không bị chặn trùng
  // trước khi bấm "Kiểm tra" nên vẫn có thể xảy ra trùng số trong cùng vùng).
  const otherFivesHighlighted = board
    .flat()
    .filter((c) => c.text === "5" && !c.isSelected && (c.isSameNumber || c.isRegionHighlight)).length;
  await assert(
    "F11(b): clicking an already-filled (non-given) cell highlights other cells with that number too",
    board[emptyR][emptyC].isSelected === true && otherFivesHighlighted === countsAfterFillWith5 - 1,
    `selected=${board[emptyR][emptyC].isSelected} otherFives=${otherFivesHighlighted} expected=${countsAfterFillWith5 - 1}`
  );

  await clickNum(page, 7); // attempt to type over it directly -> must be ignored (strict F11(b))
  board = await readBoard(page);
  await assert(
    "F11(b) strict: the number pad has no effect on an already-filled cell (cannot type over it directly)",
    board[emptyR][emptyC].isUserFilled === true && board[emptyR][emptyC].text === "5",
    `isUserFilled=${board[emptyR][emptyC].isUserFilled} text="${board[emptyR][emptyC].text}"`
  );

  await page.click(".num-btn.clear-btn"); // Xoá: the only way to "open" a filled cell back up
  board = await readBoard(page);
  await assert(
    "F11(b) strict: pressing Xoá empties the filled cell, making it typeable again",
    board[emptyR][emptyC].isUserFilled === false && board[emptyR][emptyC].text === "",
    `isUserFilled=${board[emptyR][emptyC].isUserFilled} text="${board[emptyR][emptyC].text}"`
  );
  const staleHighlightCount = board.flat().filter((c) => c.isSameNumber).length;
  await assert(
    "F11: highlight clears after Xoá changes the origin cell's value (no stale peer highlight)",
    staleHighlightCount === 0,
    `staleHighlightCount=${staleHighlightCount}`
  );

  await clickNum(page, 7); // cell is now empty and still selected -> normal fill works again
  board = await readBoard(page);
  await assert(
    "F11(b) + F4: after Xoá, the cell can be filled normally again with a new number",
    board[emptyR][emptyC].isUserFilled === true && board[emptyR][emptyC].text === "7",
    `isUserFilled=${board[emptyR][emptyC].isUserFilled} text="${board[emptyR][emptyC].text}"`
  );

  // ---- New behavior: committing a real answer auto-deselects the cell right
  // afterwards -- no cell stays "selected" (dark highlight), and no stale
  // same-number highlight either (view goes back to the neutral "no cell
  // selected" baseline). ----
  const selectedCountAfterFill = board.flat().filter((c) => c.isSelected).length;
  const sameNumberCountAfterFill = board.flat().filter((c) => c.isSameNumber).length;
  await assert(
    "Deselect-after-entry: committing a real answer deselects the cell (no 'selected'/highlight left anywhere)",
    selectedCountAfterFill === 0 && sameNumberCountAfterFill === 0,
    `selectedCount=${selectedCountAfterFill} sameNumberCount=${sameNumberCountAfterFill}`
  );

  // Tapping a number right after that auto-deselect must behave exactly like
  // F11(a) (nothing selected -> highlight-only, view mode), not edit anything.
  const countsOf7BeforeTapAfterDeselect = countDigitsFromBoard(board)[7];
  await clickNum(page, 7);
  board = await readBoard(page);
  const sameNumberCountAfterTap = board.flat().filter((c) => c.isSameNumber).length;
  const selectedCountAfterTap = board.flat().filter((c) => c.isSelected).length;
  await assert(
    "Deselect-after-entry: tapping a number right after deselect falls into the F11(a) highlight-only case",
    sameNumberCountAfterTap === countsOf7BeforeTapAfterDeselect && selectedCountAfterTap === 0,
    `sameNumberCount=${sameNumberCountAfterTap} expected=${countsOf7BeforeTapAfterDeselect} selectedCount=${selectedCountAfterTap}`
  );

  // Clear highlight, then clean up this scratch cell so it doesn't interfere
  // with later full-fill tests.
  await clickCell(page, emptyR, emptyC);
  await page.click(".num-btn.clear-btn");

  // ---- F4/F9 select-first flow: no effect on fill without a selected cell (fresh baseline) ----
  await clickCell(page, emptyR, emptyC); // select it, then click away is not needed; just re-verify fill guard
  await page.click(".num-btn.clear-btn"); // ensure empty again, nothing selected afterwards besides this cell
  // Re-select then deselect by picking a given cell (clears `selected`), then tap a digit: must not fill.
  await clickCell(page, givenR, givenC);
  board = await readBoard(page);
  const filledCountBeforeNoSelTap = board.flat().filter((c) => c.isUserFilled).length;
  await clickNum(page, otherDigit);
  board = await readBoard(page);
  const filledCountAfterNoSelTap = board.flat().filter((c) => c.isUserFilled).length;
  await assert(
    "F4: tapping a number while nothing is selected for editing never fills a cell",
    filledCountBeforeNoSelTap === filledCountAfterNoSelTap,
    `before=${filledCountBeforeNoSelTap} after=${filledCountAfterNoSelTap}`
  );

  // Clear highlight/selection before continuing with pencil-note tests.
  [emptyR, emptyC] = findFirstEmptyCell(board);
  await clickCell(page, emptyR, emptyC);

  let solution = solveFromBoard(board);

  // ---- TC09: pencil mode shows notes, not committed answer ----
  let targetR = emptyR, targetC = emptyC;
  await page.click("#btnPencil");
  const pencilActiveAfterOn = await page.evaluate(
    () => document.getElementById("btnPencil").classList.contains("active")
  );
  await assert("F9: pencil button shows active state when ON", pencilActiveAfterOn);

  await clickCell(page, targetR, targetC);
  await clickNum(page, 2);

  // ---- New behavior: a pencil-note entry also auto-deselects the cell
  // right afterwards, same as a real-answer entry -- must re-select before
  // adding a second note to the same cell. ----
  let boardAfterFirstNote = await readBoard(page);
  const selectedCountAfterNote = boardAfterFirstNote.flat().filter((c) => c.isSelected).length;
  await assert(
    "Deselect-after-entry: adding a pencil note also deselects the cell right afterwards",
    selectedCountAfterNote === 0,
    `selectedCount=${selectedCountAfterNote}`
  );

  await clickCell(page, targetR, targetC); // re-select to add a second note to the SAME cell
  await clickNum(page, 7);
  let cellState = (await readBoard(page))[targetR][targetC];
  await assert(
    "TC09: numbers tapped in pencil mode appear as small notes, not as the committed answer",
    cellState.hasNotes === true &&
      !cellState.isUserFilled &&
      cellState.notesText[1] === "2" &&
      cellState.notesText[6] === "7",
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

  // ---- F11 extension: cells with only a PENCIL NOTE for the highlighted
  // number get a paler highlight ("same-number-note") than cells with the
  // REAL number ("same-number"), in both highlight-trigger cases: (a) tap a
  // number with nothing selected, and (b) click an already-filled/given cell. ----
  board = await readBoard(page);
  const pencilHlCandidate = findFirstEmptyCell(board) || [];
  const [pencilHlR, pencilHlC] = pencilHlCandidate;
  const digitCounts = countDigitsFromBoard(board);
  let noteDigit = -1;
  for (let n = 1; n <= 9; n++) {
    if (digitCounts[n] > 0) { noteDigit = n; break; }
  } // a digit that already appears as a REAL value somewhere, for comparison
  await assert(
    "F11-note setup: found an empty cell and a digit already placed for real elsewhere",
    pencilHlR !== undefined && noteDigit !== -1
  );

  await page.click("#btnPencil"); // ON
  await clickCell(page, pencilHlR, pencilHlC);
  await clickNum(page, noteDigit); // pencil note only, no real value
  await page.click("#btnPencil"); // OFF

  // Case (a): tap the digit with nothing selected -> highlight-only (F11a).
  await clickNum(page, noteDigit);
  board = await readBoard(page);
  const noteCellTapCase = board[pencilHlR][pencilHlC];
  let realCellTapCase = null;
  for (let r = 0; r < 9 && !realCellTapCase; r++) {
    for (let c = 0; c < 9; c++) {
      if ((board[r][c].isGiven || board[r][c].isUserFilled) && board[r][c].text === String(noteDigit)) {
        realCellTapCase = board[r][c];
        break;
      }
    }
  }
  await assert(
    "F11(a) extension: a note-only cell gets the paler 'same-number-note' highlight (not the bright one), while a real-value cell gets the bright one",
    noteCellTapCase.isSameNumberNote === true &&
      noteCellTapCase.isSameNumber === false &&
      !!realCellTapCase &&
      realCellTapCase.isSameNumber === true &&
      realCellTapCase.isSameNumberNote === false,
    `noteCell: sameNumber=${noteCellTapCase.isSameNumber} sameNumberNote=${noteCellTapCase.isSameNumberNote}; realCell: sameNumber=${realCellTapCase && realCellTapCase.isSameNumber} sameNumberNote=${realCellTapCase && realCellTapCase.isSameNumberNote}`
  );

  // Case (b): click an already-filled/given cell with that digit -> it becomes
  // "selected" (origin), the note-only cell must still show the paler highlight.
  let originR = -1, originC = -1;
  for (let r = 0; r < 9 && originR === -1; r++) {
    for (let c = 0; c < 9; c++) {
      if ((board[r][c].isGiven || board[r][c].isUserFilled) && board[r][c].text === String(noteDigit)) {
        originR = r; originC = c; break;
      }
    }
  }
  await clickCell(page, originR, originC);
  board = await readBoard(page);
  const noteCellClickCase = board[pencilHlR][pencilHlC];
  // Ô ghi chú phải được tô sáng: "same-number-note" (nhạt hơn) nếu nằm NGOÀI
  // vùng hàng/cột/khối của ô gốc, hoặc "region-highlight" (vàng nhạt) nếu
  // tình cờ nằm TRONG vùng đó -- vùng luôn ưu tiên hơn ghi chú trùng số.
  await assert(
    "F11(b) extension: clicking a cell with the real digit still shows the note-only cell with a highlight",
    board[originR][originC].isSelected === true &&
      noteCellClickCase.isSelected === false &&
      noteCellClickCase.isSameNumber === false &&
      (noteCellClickCase.isSameNumberNote === true || noteCellClickCase.isRegionHighlight === true),
    `origin.selected=${board[originR][originC].isSelected} noteCell: selected=${noteCellClickCase.isSelected} sameNumber=${noteCellClickCase.isSameNumber} sameNumberNote=${noteCellClickCase.isSameNumberNote} region=${noteCellClickCase.isRegionHighlight}`
  );

  // Clean up the scratch pencil note so it doesn't interfere with the F12 test below.
  await clickCell(page, pencilHlR, pencilHlC);
  await page.click(".num-btn.clear-btn");

  // ---- F12: filling a cell auto-clears that number's pencil note from peers in the same row/col/box ----
  board = await readBoard(page);
  // Find an empty cell C, plus an empty row-peer and an empty box-peer (different row & col from C).
  let cR = -1, cC = -1;
  let outerRowPeer = null, outerBoxPeer = null;
  outer: for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c].isGiven || board[r][c].isUserFilled) continue;
      const boxR = r - (r % 3), boxC = c - (c % 3);
      let rowPeer = null, boxOnlyPeer = null;
      for (let cc = 0; cc < 9; cc++) {
        if (cc !== c && !board[r][cc].isGiven && !board[r][cc].isUserFilled) { rowPeer = [r, cc]; break; }
      }
      for (let rr = boxR; rr < boxR + 3 && !boxOnlyPeer; rr++) {
        for (let ccx = boxC; ccx < boxC + 3; ccx++) {
          if (rr !== r && ccx !== c && !board[rr][ccx].isGiven && !board[rr][ccx].isUserFilled) {
            boxOnlyPeer = [rr, ccx];
            break;
          }
        }
      }
      if (rowPeer && boxOnlyPeer) { cR = r; cC = c; outerRowPeer = rowPeer; outerBoxPeer = boxOnlyPeer; break outer; }
    }
  }
  await assert("F12 setup: found target cell + row-peer + box-only-peer, all empty", cR !== -1, `cR=${cR}`);

  const noteNum = solution[cR][cC]; // the value we'll actually commit into C, for realism
  // Put a note for `noteNum` into the row-peer and the box-only-peer.
  await page.click("#btnPencil"); // ON
  await clickCell(page, outerRowPeer[0], outerRowPeer[1]);
  await clickNum(page, noteNum);
  await clickCell(page, outerBoxPeer[0], outerBoxPeer[1]);
  await clickNum(page, noteNum);
  board = await readBoard(page);
  const rowPeerHasNoteBefore = board[outerRowPeer[0]][outerRowPeer[1]].notesText[noteNum - 1] === String(noteNum);
  const boxPeerHasNoteBefore = board[outerBoxPeer[0]][outerBoxPeer[1]].notesText[noteNum - 1] === String(noteNum);
  await assert(
    "F12 setup: row-peer and box-peer both show the pencil note before the fill",
    rowPeerHasNoteBefore && boxPeerHasNoteBefore,
    `row=${rowPeerHasNoteBefore} box=${boxPeerHasNoteBefore}`
  );

  // Now commit the real answer into C (pencil off) -> should auto-clear that note from both peers.
  await page.click("#btnPencil"); // OFF
  await clickCell(page, cR, cC);
  await clickNum(page, noteNum);
  board = await readBoard(page);
  const rowPeerNoteAfter = board[outerRowPeer[0]][outerRowPeer[1]].notesText
    ? board[outerRowPeer[0]][outerRowPeer[1]].notesText[noteNum - 1]
    : "";
  const boxPeerNoteAfter = board[outerBoxPeer[0]][outerBoxPeer[1]].notesText
    ? board[outerBoxPeer[0]][outerBoxPeer[1]].notesText[noteNum - 1]
    : "";
  await assert(
    "F12: committing the real answer auto-clears that number's pencil note from the same row and same box",
    (rowPeerNoteAfter || "") === "" && (boxPeerNoteAfter || "") === "",
    `rowPeerNoteAfter="${rowPeerNoteAfter}" boxPeerNoteAfter="${boxPeerNoteAfter}"`
  );

  // ---- TC11: a notes-only cell (no committed answer) still counts as incomplete on check ----
  await page.click("#btnPencil"); // ON
  board = await readBoard(page);
  let noteOnlyR = -1, noteOnlyC = -1;
  for (let r = 0; r < 9 && noteOnlyR === -1; r++) {
    for (let c = 0; c < 9; c++) {
      if (!board[r][c].isGiven && !board[r][c].isUserFilled) { noteOnlyR = r; noteOnlyC = c; break; }
    }
  }
  await clickCell(page, noteOnlyR, noteOnlyC);
  await clickNum(page, 5);
  await page.click("#btnPencil"); // OFF again, but never tapped a number while off for this cell
  await page.click("#btnCheck");
  const messageAfterNoteOnlyCheck = await page.textContent("#message");
  await assert(
    "TC11: cell with only a note (no committed answer) still counts as empty -> 'Còn X ô trống'",
    /Còn \d+ ô trống/.test(messageAfterNoteOnlyCheck),
    `message="${messageAfterNoteOnlyCheck}"`
  );
  await clickCell(page, noteOnlyR, noteOnlyC);
  await page.click(".num-btn.clear-btn");

  // ---- TC07: incomplete fill -> "Còn X ô trống" ----
  await page.click("#btnCheck");
  const msgIncomplete = await page.textContent("#message");
  await assert(
    "TC07: incomplete fill reports missing cell count",
    /Còn \d+ ô trống/.test(msgIncomplete),
    `message="${msgIncomplete}"`
  );

  // ---- F18: autosave -- fill a couple of cells, go back to select screen (saves + pauses),
  // confirm localStorage actually holds those fills, then come back via "Tiếp tục ván cũ"
  // and confirm the grid/notes/elapsed-time all survived the round trip. ----
  board = await readBoard(page);
  const [f18R, f18C] = findFirstEmptyCell(board);
  const f18Value = solution[f18R][f18C];
  await clickCell(page, f18R, f18C);
  await clickNum(page, f18Value);
  await page.waitForTimeout(1100); // let >=1s of elapsed time accrue before leaving

  let savedMedium = await readSavedGame(page, "medium");
  await assert(
    "F18: autosave writes the just-filled cell to localStorage immediately",
    !!savedMedium && savedMedium.userGrid[f18R][f18C] === f18Value,
    `saved=${JSON.stringify(savedMedium && savedMedium.userGrid[f18R][f18C])}`
  );

  await page.click("#btnBackToSelect");
  await page.waitForTimeout(50);
  screen = await visibleScreen(page);
  await assert("F20: back button returns to the difficulty-select screen", screen === "select", `screen=${screen}`);

  const mediumBadgeHiddenAfterBack = await page.evaluate(
    () => document.querySelector('.diff-pick-btn[data-diff="medium"] .diff-pick-badge').classList.contains("hidden")
  );
  await assert(
    "F17: the difficulty-select screen shows an 'in-progress' badge for a difficulty with a saved game",
    mediumBadgeHiddenAfterBack === false
  );

  // Re-fetch the save right after leaving -- elapsed time should have been flushed on the way out.
  savedMedium = await readSavedGame(page, "medium");
  await assert(
    "F18: leaving the game via the back button flushes the current elapsed time to the save",
    !!savedMedium && savedMedium.elapsedSeconds >= 1,
    `elapsedSeconds=${savedMedium && savedMedium.elapsedSeconds}`
  );

  // ---- F17: picking the same difficulty again now shows the continue-or-new prompt ----
  await page.click('.diff-pick-btn[data-diff="medium"]');
  await page.waitForTimeout(50);
  promptVisible = await page.evaluate(
    () => !document.getElementById("continuePrompt").classList.contains("hidden")
  );
  const promptDiffText = await page.textContent("#continuePromptDiff").catch(() => "");
  await assert(
    "F17: picking a difficulty with a saved game shows the continue-or-new prompt",
    promptVisible === true && /Trung bình/.test(promptDiffText),
    `promptVisible=${promptVisible} diffText="${promptDiffText}"`
  );

  // Cancel should stay on the select screen and leave the saved game untouched.
  await page.click("#btnCancelPrompt");
  await page.waitForTimeout(50);
  screen = await visibleScreen(page);
  const savedAfterCancel = await readSavedGame(page, "medium");
  await assert(
    "F17: cancelling the prompt stays on the select screen and keeps the saved game intact",
    screen === "select" && !!savedAfterCancel && savedAfterCancel.userGrid[f18R][f18C] === f18Value,
    `screen=${screen}`
  );

  // ---- F18: resume via "Tiếp tục ván cũ" restores the exact grid/notes that were saved ----
  await page.click('.diff-pick-btn[data-diff="medium"]');
  await page.waitForTimeout(50);
  await page.click("#btnContinueSaved");
  await page.waitForTimeout(50);
  screen = await visibleScreen(page);
  board = await readBoard(page);
  await assert(
    "F18: 'Tiếp tục ván cũ' resumes into the game screen with the previously-filled cell intact",
    screen === "game" && board[f18R][f18C].isUserFilled === true && Number(board[f18R][f18C].text) === f18Value,
    `screen=${screen} cellText="${board[f18R][f18C].text}"`
  );
  const diffLabelAfterResume = await page.textContent("#diffLabel");
  await assert(
    "F18: resumed game's label mentions resuming an old game",
    /tiếp tục/i.test(diffLabelAfterResume || ""),
    `diffLabel="${diffLabelAfterResume}"`
  );

  // ---- F18: persistence survives an actual page reload (not just an in-session screen change) ----
  await page.reload();
  await page.waitForTimeout(100);
  screen = await visibleScreen(page);
  await assert("F18: after a page reload, the app lands back on the home screen (screen state itself isn't persisted)", screen === "home", `screen=${screen}`);

  await page.click("#gameCardSudoku");
  await page.waitForTimeout(50);
  await page.click('.diff-pick-btn[data-diff="medium"]');
  await page.waitForTimeout(50);
  await page.click("#btnContinueSaved");
  await page.waitForTimeout(50);
  board = await readBoard(page);
  await assert(
    "F18: the saved game's data (the filled cell) survives a real page reload",
    board[f18R][f18C].isUserFilled === true && Number(board[f18R][f18C].text) === f18Value,
    `cellText="${board[f18R][f18C].text}"`
  );

  // ---- F17: discarding via "Chơi ván mới" throws away the old progress ----
  await page.click("#btnBackToSelect");
  await page.waitForTimeout(50);
  await page.click('.diff-pick-btn[data-diff="medium"]');
  await page.waitForTimeout(50);
  await page.click("#btnStartFreshDiscard");
  await page.waitForTimeout(50);
  board = await readBoard(page);
  await assert(
    "F17: 'Chơi ván mới' discards the old saved progress (the previously-filled cell is gone)",
    board[f18R][f18C].isUserFilled === false,
    `cellText="${board[f18R][f18C].text}" isUserFilled=${board[f18R][f18C].isUserFilled}`
  );

  // Re-derive solution against the brand-new puzzle generated by the discard above.
  solution = solveFromBoard(board);

  // ---- TC08: while still actively playing (not yet won), "Chơi lại" resets grid/timer,
  // and keeps the SAME difficulty (F20) ----
  await clickCell(page, 0, 0);
  await page.waitForTimeout(600);
  await page.click("#btnNewGame");
  await page.waitForTimeout(100);
  const boardAfterNewGame = await readBoard(page);
  const timerAfterNewGame = await page.textContent("#timerDisplay");
  const cluesAfterNewGame = await countGivenClues(page);
  const anyUserFilledAfterNewGame = boardAfterNewGame.some((row) => row.some((cell) => cell.isUserFilled));
  const anyNotesAfterNewGame = boardAfterNewGame.some((row) => row.some((cell) => cell.hasNotes));
  const diffLabelAfterReplay = await page.textContent("#diffLabel");
  await assert(
    "TC08/F20: 'Chơi lại' generates a new puzzle, resets grid/timer, and keeps the same difficulty",
    anyUserFilledAfterNewGame === false &&
      anyNotesAfterNewGame === false &&
      cluesAfterNewGame === 36 &&
      /Trung bình/.test(diffLabelAfterReplay || "") &&
      (timerAfterNewGame === "00:00" || timerAfterNewGame === "00:01"),
    `anyUserFilled=${anyUserFilledAfterNewGame} anyNotes=${anyNotesAfterNewGame} clues=${cluesAfterNewGame} diffLabel="${diffLabelAfterReplay}" timer="${timerAfterNewGame}"`
  );

  board = await readBoard(page);
  solution = solveFromBoard(board);

  // ---- F13/F14 baseline: badge counts match given clues, hidden only if a digit already hit 9 ----
  let numpad = await readNumpadState(page);
  let gridCounts = countDigitsFromBoard(board);
  let f13f14BaselineOk = true;
  let f13f14BaselineDetail = "";
  for (let n = 1; n <= 9; n++) {
    const expected = gridCounts[n];
    const got = Number(numpad[n].badgeText);
    const expectHidden = expected >= 9;
    if (got !== expected || numpad[n].hidden !== expectHidden) {
      f13f14BaselineOk = false;
      f13f14BaselineDetail += `n=${n} badge=${got} expected=${expected} hidden=${numpad[n].hidden} expectHidden=${expectHidden}; `;
    }
  }
  await assert(
    "F14: numpad badge shows the correct live count for each digit right after a fresh puzzle loads",
    f13f14BaselineOk,
    f13f14BaselineDetail
  );

  // ---- Fill remaining empty cells with the CORRECT solution, but deliberately
  // make ONE cell wrong first to test TC06, then fix it to test TC05.
  // Along the way, verify F13/F14 stay correct, ending with every digit at 9/hidden. ----
  board = await readBoard(page);
  const emptyCells = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (!board[r][c].isGiven && !board[r][c].isUserFilled) emptyCells.push([r, c]);
    }
  }

  for (let i = 0; i < emptyCells.length - 1; i++) {
    const [r, c] = emptyCells[i];
    await clickCell(page, r, c);
    await clickNum(page, solution[r][c]);
  }

  // Mid-fill F13/F14 check: every digit's badge/hidden-state must match the grid exactly.
  board = await readBoard(page);
  numpad = await readNumpadState(page);
  gridCounts = countDigitsFromBoard(board);
  let f13f14MidOk = true;
  let f13f14MidDetail = "";
  for (let n = 1; n <= 9; n++) {
    const expected = gridCounts[n];
    const got = Number(numpad[n].badgeText);
    const expectHidden = expected >= 9;
    if (got !== expected || numpad[n].hidden !== expectHidden) {
      f13f14MidOk = false;
      f13f14MidDetail += `n=${n} badge=${got} expected=${expected} hidden=${numpad[n].hidden} expectHidden=${expectHidden}; `;
    }
  }
  await assert(
    "F13/F14: badge counts and hide-at-9 stay correct live while filling cells one by one",
    f13f14MidOk,
    f13f14MidDetail
  );

  const [lastR, lastC] = emptyCells[emptyCells.length - 1];
  const correctLast = solution[lastR][lastC];
  const wrongLast = correctLast === 9 ? 1 : correctLast + 1;
  await clickCell(page, lastR, lastC);
  // By this point every digit except `correctLast` already has all 9 occurrences
  // placed (Sudoku invariant with exactly 1 cell left) -> F13 has hidden every
  // numpad button except correctLast's. Use the keyboard (still allowed by F4)
  // to deliberately type a wrong digit anyway.
  await typeNum(page, wrongLast);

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

  // ---- Fix the wrong cell (strict F11(b) flow): click it (highlight only),
  // confirm the number pad can't type over it directly, then Xoá -> re-fill. ----
  await clickCell(page, lastR, lastC);
  const wrongCellTextBeforeNoOp = (await readBoard(page))[lastR][lastC].text;
  await clickNum(page, correctLast); // correctLast's button is still visible (only 8 occurrences so far)
  const wrongCellTextAfterNoOp = (await readBoard(page))[lastR][lastC].text;
  await assert(
    "F11(b) strict: clicking the wrong filled cell only highlights it; tapping the correct digit does NOT fix it directly",
    wrongCellTextAfterNoOp === wrongCellTextBeforeNoOp,
    `before="${wrongCellTextBeforeNoOp}" after="${wrongCellTextAfterNoOp}"`
  );

  await page.click(".num-btn.clear-btn"); // Xoá: empties the cell, now selected+empty again
  const lastCellAfterClear = (await readBoard(page))[lastR][lastC];
  await assert(
    "TC06 fix path: pressing Xoá on the wrong cell empties it so it can be re-entered",
    lastCellAfterClear.isUserFilled === false && lastCellAfterClear.text === "",
    `isUserFilled=${lastCellAfterClear.isUserFilled} text="${lastCellAfterClear.text}"`
  );

  await clickNum(page, correctLast); // now fills normally since the cell is empty again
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

  // ---- F13/F14 final: a fully solved board means every digit appears exactly 9 times (Sudoku
  // invariant) -> every numpad button must now show 9 and be hidden. ----
  numpad = await readNumpadState(page);
  let allNineAndHidden = true;
  let allNineDetail = "";
  for (let n = 1; n <= 9; n++) {
    if (Number(numpad[n].badgeText) !== 9 || !numpad[n].hidden) {
      allNineAndHidden = false;
      allNineDetail += `n=${n} badge=${numpad[n].badgeText} hidden=${numpad[n].hidden}; `;
    }
  }
  await assert(
    "F13/F14: once the board is fully (and correctly) solved, every digit's button shows 9 and is hidden",
    allNineAndHidden,
    allNineDetail
  );

  // ---- F18: winning clears the saved-game slot for that difficulty ----
  const savedMediumAfterWin = await readSavedGame(page, "medium");
  await assert(
    "F18: winning a game clears the saved-progress slot for that difficulty",
    savedMediumAfterWin === null,
    `saved=${JSON.stringify(savedMediumAfterWin)}`
  );

  // ---- F19: winning appends a record to the completion history, shown on the select screen ----
  const historyAfterWin = await readHistory(page);
  const lastHistoryEntry = historyAfterWin[historyAfterWin.length - 1];
  await assert(
    "F19: winning appends a new entry to localStorage history with the right difficulty and a score",
    !!lastHistoryEntry && lastHistoryEntry.difficulty === "medium" && Number(lastHistoryEntry.score) === Number(winScoreText.trim()),
    `lastEntry=${JSON.stringify(lastHistoryEntry)} winScoreText="${winScoreText}"`
  );

  await page.click("#btnBackToSelectFromWin");
  await page.waitForTimeout(50);
  screen = await visibleScreen(page);
  const mediumBadgeAfterWin = await page.evaluate(
    () => document.querySelector('.diff-pick-btn[data-diff="medium"] .diff-pick-badge').classList.contains("hidden")
  );
  const historyRowCountOnSelect = await page.evaluate(
    () => document.querySelectorAll("#historyList .history-row").length
  );
  const firstHistoryRowText = await page.evaluate(() => {
    const row = document.querySelector("#historyList .history-row");
    return row ? row.textContent : "";
  });
  await assert(
    "F19: the select screen shows at least one history row (the one just recorded) after a win",
    screen === "select" && historyRowCountOnSelect >= 1 && /Trung bình/.test(firstHistoryRowText),
    `screen=${screen} rowCount=${historyRowCountOnSelect} firstRow="${firstHistoryRowText}"`
  );
  await assert(
    "F17/F18: after winning, that difficulty no longer shows the 'in-progress' badge (its save was cleared)",
    mediumBadgeAfterWin === true
  );

  // ========================================================================
  // F11 (3 tầng) MỞ RỘNG: chọn 1 ô (trống hoặc đã có số) phải tô vàng nhạt
  // toàn bộ hàng + cột + khối 3x3 chứa nó (trừ chính ô đó, luôn là "selected"
  // xanh dương đậm). Union hàng+cột+khối của 1 ô (trừ chính nó) luôn có đúng
  // 20 ô khác trên lưới 9x9 -- đây là bất biến hình học, không phụ thuộc đề.
  // ========================================================================
  await startFreshDifficulty(page, "medium");
  board = await readBoard(page);
  const [regionR, regionC] = findFirstEmptyCell(board);
  await clickCell(page, regionR, regionC);
  board = await readBoard(page);
  let regionCount = 0;
  let regionMismatch = false;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (r === regionR && c === regionC) continue;
      const expectRegion =
        r === regionR ||
        c === regionC ||
        (Math.floor(r / 3) === Math.floor(regionR / 3) && Math.floor(c / 3) === Math.floor(regionC / 3));
      if (board[r][c].isRegionHighlight) {
        regionCount++;
        if (!expectRegion) regionMismatch = true;
      } else if (expectRegion) {
        regionMismatch = true;
      }
    }
  }
  await assert(
    "F11 region: selecting a cell highlights exactly its row+column+block (20 other cells), nothing else",
    board[regionR][regionC].isSelected === true && regionCount === 20 && !regionMismatch,
    `selected=${board[regionR][regionC].isSelected} regionCount=${regionCount} mismatch=${regionMismatch}`
  );

  // A cell clearly outside the region (different row, different column, different box)
  // must show neither "selected" nor "region-highlight".
  const farR = (regionR + 4) % 9;
  const farC = (regionC + 4) % 9;
  const isFarOutsideBox =
    Math.floor(farR / 3) !== Math.floor(regionR / 3) || Math.floor(farC / 3) !== Math.floor(regionC / 3);
  await assert(
    "F11 region: a cell outside the row/column/block of the selected cell is not region-highlighted",
    isFarOutsideBox && board[farR][farC].isRegionHighlight === false && board[farR][farC].isSelected === false,
    `farCell=(${farR},${farC}) isFarOutsideBox=${isFarOutsideBox} regionHighlight=${board[farR][farC].isRegionHighlight} selected=${board[farR][farC].isSelected}`
  );

  // ========================================================================
  // "Digit First": nút toggle thêm flow "chọn Số trước rồi chọn Ô", KHÔNG
  // thay thế flow cũ "chọn Ô trước rồi chọn Số".
  // ========================================================================
  await startFreshDifficulty(page, "medium");
  const digitFirstInactiveAtStart = await page.evaluate(
    () => !document.getElementById("btnDigitFirst").classList.contains("active")
  );
  await assert(
    "Digit First: toggle starts OFF on a fresh game",
    digitFirstInactiveAtStart === true
  );

  // OFF (flow cũ): tap số trước (chỉ xem), rồi tap ô trống -> ô đó CHỈ được
  // chọn, KHÔNG bị điền số đã tap trước đó.
  board = await readBoard(page);
  let [offR, offC] = findFirstEmptyCell(board);
  await clickNum(page, 4);
  await clickCell(page, offR, offC);
  board = await readBoard(page);
  await assert(
    "Digit First OFF: tapping a digit then an empty cell only selects the cell (old select-first flow unchanged)",
    board[offR][offC].isSelected === true && board[offR][offC].isUserFilled === false,
    `isSelected=${board[offR][offC].isSelected} isUserFilled=${board[offR][offC].isUserFilled} text="${board[offR][offC].text}"`
  );

  // Bắt đầu ván mới sạch (Xoá không bỏ chọn ô, nên dọn trạng thái bằng cách
  // vào ván mới thay vì cố "dọn tay" -- tránh để sót state.selected cũ).
  await startFreshDifficulty(page, "medium");

  // Bật Digit First.
  await page.click("#btnDigitFirst");
  await page.waitForTimeout(30);
  const digitFirstActiveAfterToggle = await page.evaluate(
    () => document.getElementById("btnDigitFirst").classList.contains("active")
  );
  await assert(
    "Digit First: clicking the toggle turns it ON (active style)",
    digitFirstActiveAfterToggle === true
  );

  // ON: tap số 4 trước (chưa chọn ô) -> chỉ tô sáng xem (F11a), chưa điền gì.
  board = await readBoard(page);
  let [onR, onC] = findFirstEmptyCell(board);
  await clickNum(page, 4);
  board = await readBoard(page);
  await assert(
    "Digit First ON: tapping a digit alone still only highlights (view-only), nothing filled yet",
    board.flat().every((c) => c.isUserFilled === false || c.text !== "4" || c.isGiven)
  );

  // ON: rồi tap vào 1 ô trống -> CHỐT LUÔN số 4 vào ô đó (flow mới). KHÁC
  // flow "chọn Ô trước": số 4 vẫn GIỮ NGUYÊN trạng thái đang chọn/armed sau
  // khi điền (không tự bỏ chọn số) -- ô vừa điền thì KHÔNG còn "selected"
  // (chỉ số vẫn "armed"), nhưng chính ô đó giờ cũng có giá trị 4 nên sẽ hiện
  // "same-number" như mọi ô 4 khác (xem renderBoard()).
  await clickCell(page, onR, onC);
  board = await readBoard(page);
  await assert(
    "Digit First ON: tapping an empty cell right after arming a digit fills that cell with the armed digit",
    board[onR][onC].isUserFilled === true && board[onR][onC].text === "4",
    `isUserFilled=${board[onR][onC].isUserFilled} text="${board[onR][onC].text}"`
  );
  const selectedAfterDigitFirstFill = board.flat().filter((c) => c.isSelected).length;
  await assert(
    "Digit First ON: no cell stays 'selected' after filling (only the cell itself deselects, not the digit)",
    selectedAfterDigitFirstFill === 0,
    `selectedCount=${selectedAfterDigitFirstFill}`
  );
  // Xác nhận digit vẫn "armed" (không bị clear) bằng cách quan sát: ô 4
  // vừa điền phải tự hiện "same-number" (đúng nếu highlightNumber vẫn = 4),
  // và tap thêm vài ô trống khác phải điền được ngay số 4 mà KHÔNG cần
  // bấm lại nút số 4 (xem test tiếp theo).
  await assert(
    "Digit First ON: the just-filled cell shows the 'same-number' tint, proving the digit is still armed (not cleared)",
    board[onR][onC].isSameNumber === true,
    `isSameNumber=${board[onR][onC].isSameNumber}`
  );

  // Bấm liên tiếp 3 ô trống khác -- vì số 4 vẫn đang "armed", cả 3 ô đều
  // phải được điền số 4 ngay, KHÔNG cần bấm lại nút số 4 giữa các lần.
  board = await readBoard(page);
  const [c1r, c1c] = findFirstEmptyCell(board);
  await clickCell(page, c1r, c1c);
  board = await readBoard(page);
  const [c2r, c2c] = findFirstEmptyCell(board);
  await clickCell(page, c2r, c2c);
  board = await readBoard(page);
  const [c3r, c3c] = findFirstEmptyCell(board);
  await clickCell(page, c3r, c3c);
  board = await readBoard(page);
  await assert(
    "Digit First ON: tapping 3 more empty cells in a row (without re-tapping the digit button) fills all 3 with the same armed digit",
    board[c1r][c1c].isUserFilled === true &&
      board[c1r][c1c].text === "4" &&
      board[c2r][c2c].isUserFilled === true &&
      board[c2r][c2c].text === "4" &&
      board[c3r][c3c].isUserFilled === true &&
      board[c3r][c3c].text === "4",
    `cell1=${board[c1r][c1c].text} cell2=${board[c2r][c2c].text} cell3=${board[c3r][c3c].text}`
  );

  // Chọn 1 số KHÁC (5) -> số 4 hết "armed", từ giờ ô trống tiếp theo phải
  // nhận số 5, không còn là 4.
  board = await readBoard(page);
  const [c4r, c4c] = findFirstEmptyCell(board);
  await clickNum(page, 5);
  await clickCell(page, c4r, c4c);
  board = await readBoard(page);
  await assert(
    "Digit First ON: picking a different digit replaces the armed one for the next cell tapped",
    board[c4r][c4c].isUserFilled === true && board[c4r][c4c].text === "5",
    `isUserFilled=${board[c4r][c4c].isUserFilled} text="${board[c4r][c4c].text}"`
  );

  // ON + Bút chì BẬT: tap số trước, tap 2 ô trống liên tiếp -> cả 2 phải
  // thành GHI CHÚ (không phải đáp án chính thức), và số vẫn giữ "armed"
  // giữa 2 lần bấm ô (Digit First vẫn tôn trọng chế độ bút chì).
  await page.click("#btnPencil");
  board = await readBoard(page);
  let [noteR, noteC] = findFirstEmptyCell(board);
  await clickNum(page, 7);
  await clickCell(page, noteR, noteC);
  board = await readBoard(page);
  // findFirstEmptyCell() chỉ loại given/user-filled, không biết ô (noteR,noteC)
  // giờ đã có GHI CHÚ (vẫn "trống" theo nghĩa isUserFilled=false) -- phải loại
  // tay ô đó ra, nếu không sẽ click trúng lại chính nó (tự bỏ ghi chú vừa thêm).
  let [noteR2, noteC2] = findFirstEmptyCell(board, [[noteR, noteC]]);
  await clickCell(page, noteR2, noteC2);
  board = await readBoard(page);
  await assert(
    "Digit First ON + Bút chì: tapping a digit then 2 empty cells in a row adds a pencil note to both, digit stays armed between them",
    board[noteR][noteC].isUserFilled === false &&
      board[noteR][noteC].hasNotes === true &&
      board[noteR][noteC].notesText[6] === "7" &&
      board[noteR2][noteC2].isUserFilled === false &&
      board[noteR2][noteC2].hasNotes === true &&
      board[noteR2][noteC2].notesText[6] === "7",
    `cell1 notes=${JSON.stringify(board[noteR][noteC].notesText)} cell2 notes=${JSON.stringify(board[noteR2][noteC2].notesText)}`
  );
  await page.click("#btnPencil"); // tắt lại bút chì cho sạch trạng thái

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
