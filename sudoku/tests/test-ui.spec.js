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
        // Đã đủ 9 lần -> chỉ làm MỜ (opacity), KHÔNG ẩn hẳn -- vẫn bấm được.
        dimmed: btn.classList.contains("num-complete"),
        disabled: btn.disabled,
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

async function clearSudokuStorage(page) {
  await page.evaluate(() => {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf("sudoku_") === 0) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  });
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
  }
  // Graded generator (đặc biệt Expert) có thể chạy vài giây — chờ board sẵn.
  await page.waitForSelector("#app:not(.hidden) #board .cell.given", { timeout: 120000 });
  await page.waitForTimeout(50);
}

async function clickCell(page, r, c) {
  await page.click(`.cell[data-row="${r}"][data-col="${c}"]`);
}

async function clickNum(page, num) {
  await page.click(`.num-btn[data-num="${num}"]`);
}

// Switch Digits|Cell trên toolbar. mode = "digits" | "cell".
async function setInputMode(page, mode) {
  await page.click(mode === "digits" ? "#btnModeDigits" : "#btnModeCell");
  await page.waitForTimeout(30);
}

async function readInputMode(page) {
  return page.evaluate(() => {
    const digits = document.getElementById("btnModeDigits");
    const cell = document.getElementById("btnModeCell");
    return {
      digitsSelected: digits.classList.contains("selected"),
      cellSelected: cell.classList.contains("selected"),
      digitsLabel: digits.textContent.trim(),
      cellLabel: cell.textContent.trim(),
    };
  });
}

// Mô phỏng Page Visibility: ghi đè document.hidden rồi fire visibilitychange.
async function setDocumentHidden(page, hidden) {
  await page.evaluate((isHidden) => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => isHidden,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

// Bấm "Kiểm tra": lần đầu trong ván sẽ hiện popup confirm (Đồng ý/Huỷ).
// Mặc định bấm Đồng ý để các test cũ vẫn chạy được check thật.
async function clickCheck(page, { confirm = true } = {}) {
  await page.click("#btnCheck");
  await page.waitForTimeout(30);
  const promptVisible = await page.evaluate(
    () => {
      const el = document.getElementById("checkConfirmPrompt");
      return el && !el.classList.contains("hidden");
    }
  );
  if (promptVisible) {
    if (confirm) {
      await page.click("#btnCheckConfirmOk");
    } else {
      await page.click("#btnCheckConfirmCancel");
    }
    await page.waitForTimeout(30);
  }
  return promptVisible;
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
  await clearSudokuStorage(page);
  await goHome(page); // reload sau khi xoá prefs để offset mặc định 0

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

  // ---- Màu độ khó trên màn chọn mức (trước khi vào ván) ----
  const diffColors = await page.evaluate(() => {
    const read = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { border: cs.borderTopColor, background: cs.backgroundColor, color: cs.color };
    };
    return {
      medium: read('.diff-pick-btn[data-diff="medium"]'),
      hard: read('.diff-pick-btn[data-diff="hard"]'),
      expert: read('.diff-pick-btn[data-diff="expert"]'),
    };
  });
  await assert(
    "Diff colors: 3 nút mức độ có màu nền/viền khác nhau (dễ phân biệt trên mobile)",
    !!diffColors.medium &&
      !!diffColors.hard &&
      !!diffColors.expert &&
      diffColors.medium.border !== diffColors.hard.border &&
      diffColors.hard.border !== diffColors.expert.border &&
      diffColors.medium.border !== diffColors.expert.border &&
      diffColors.medium.background !== diffColors.hard.background,
    `colors=${JSON.stringify(diffColors)}`
  );

  // ---- Độ khó phụ (−/+): + = khó hơn, − = dễ hơn; session UI mặc định 0 ----
  const offsetDefault = await page.textContent('.diff-offset-value[data-diff="medium"]');
  await assert("Clue offset: mặc định hiển thị 0", (offsetDefault || "").trim() === "0");

  // Trung bình − (dễ hơn) không clamp ±3 — có thể dễ mãi tới abs max clues.
  for (let i = 0; i < 4; i++) await page.click('.diff-offset-minus[data-diff="medium"]');
  let offsetAfterMinus = await page.textContent('.diff-offset-value[data-diff="medium"]');
  const minusDisabledAt4 = await page.evaluate(
    () => document.querySelector('.diff-offset-minus[data-diff="medium"]').disabled
  );
  const stillSelect = await visibleScreen(page);
  await assert(
    "Clue offset: Trung bình − vượt ±3 cũ (easiest keep easing) — UI -4, nút − vẫn bấm được",
    (offsetAfterMinus || "").trim() === "-4" && minusDisabledAt4 === false && stillSelect === "select",
    `offset="${offsetAfterMinus}" minusDisabled=${minusDisabledAt4} screen=${stillSelect}`
  );

  // Session chưa chơi: reload → UI về 0, chưa ghi base.
  await goHome(page);
  await page.click("#gameCardSudoku");
  await page.waitForTimeout(50);
  const offsetAfterReloadNoPlay = await page.textContent('.diff-offset-value[data-diff="medium"]');
  const storedAfterReloadNoPlay = await page.evaluate(() =>
    localStorage.getItem("sudoku_clue_offsets_v2")
  );
  await assert(
    "Clue offset: session chưa chơi — reload UI về 0, chưa persist base",
    (offsetAfterReloadNoPlay || "").trim() === "0" &&
      (storedAfterReloadNoPlay === null || storedAfterReloadNoPlay === '{"medium":0,"hard":0,"expert":0}'),
    `offset="${offsetAfterReloadNoPlay}" stored=${storedAfterReloadNoPlay}`
  );

  // +1 (khó hơn) rồi vào ván → merge base; về select UI = 0; reload vẫn base +1 (30 clue, ≥rank 2).
  await page.click('.diff-offset-plus[data-diff="medium"]');
  let offsetAfterPlus = await page.textContent('.diff-offset-value[data-diff="medium"]');
  await assert("Clue offset setup: medium session +1 trước khi vào ván", (offsetAfterPlus || "").trim() === "+1");

  await page.click('.diff-pick-btn[data-diff="medium"]');
  await page.waitForSelector("#app:not(.hidden) #board .cell.given", { timeout: 120000 });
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

  let clues = await countGivenClues(page);
  await assert(
    "Clue offset + TC01: Trung bình session +1 sinh 30 ô gợi ý (khó hơn)",
    clues === 30,
    `got ${clues}`
  );
  const diffLabelOffset = await page.textContent("#diffLabel");
  await assert(
    "Clue offset: nhãn ván hiện phụ +1 và min rank 2",
    /phụ \+1/.test(diffLabelOffset || "") && /min 2/.test(diffLabelOffset || ""),
    `diffLabel="${diffLabelOffset}"`
  );

  await page.click("#btnBackToSelect");
  await page.waitForTimeout(40);
  const offsetAfterPlay = await page.textContent('.diff-offset-value[data-diff="medium"]');
  const mediumClueLabel = await page.textContent('.diff-pick-btn[data-diff="medium"] .diff-clue-label');
  const storedAfterPlay = await page.evaluate(() => localStorage.getItem("sudoku_clue_offsets_v2"));
  await assert(
    "Clue offset: sau chơi — UI session về 0, base merge (+1), nhãn 30 ô · ≥rank 2",
    (offsetAfterPlay || "").trim() === "0" &&
      /30 ô · ≥rank 2/.test(mediumClueLabel || "") &&
      storedAfterPlay &&
      JSON.parse(storedAfterPlay).medium === 1,
    `offset="${offsetAfterPlay}" label="${mediumClueLabel}" stored=${storedAfterPlay}`
  );

  await goHome(page);
  await page.click("#gameCardSudoku");
  await page.waitForTimeout(50);
  const offsetNextOpen = await page.textContent('.diff-offset-value[data-diff="medium"]');
  const labelNextOpen = await page.textContent('.diff-pick-btn[data-diff="medium"] .diff-clue-label');
  await assert(
    "Clue offset: mở lại — UI 0, base vẫn +1 (30 ô · ≥rank 2)",
    (offsetNextOpen || "").trim() === "0" && /30 ô · ≥rank 2/.test(labelNextOpen || ""),
    `offset="${offsetNextOpen}" label="${labelNextOpen}"`
  );

  // Reset base medium về 0 bằng cách −1 rồi chơi (merge), để TC01 gốc = 32.
  await page.click('.diff-offset-minus[data-diff="medium"]');
  await startFreshDifficulty(page, "medium");
  await page.click("#btnBackToSelect");
  await page.waitForTimeout(40);
  await startFreshDifficulty(page, "medium");
  clues = await countGivenClues(page);
  await assert("TC01: Trung bình shows 32 given clues (base 0, session 0)", clues === 32, `got ${clues}`);

  // ---- Vượt khoảng cấp kế: medium + tới ≤26 → confirm chuyển Khó, không đụng base medium ----
  await page.click("#btnBackToSelect");
  await page.waitForTimeout(40);
  await clearSudokuStorage(page);
  await goHome(page);
  await page.click("#gameCardSudoku");
  await page.waitForTimeout(50);
  // medium 32 → +2 = 28 (chưa cross); + lần 3 = 26 → confirm
  await page.click('.diff-offset-plus[data-diff="medium"]');
  await page.click('.diff-offset-plus[data-diff="medium"]');
  let switchVisible = await page.evaluate(
    () => !document.getElementById("diffSwitchPrompt").classList.contains("hidden")
  );
  await assert("Diff switch: +2 lần chưa hiện confirm", switchVisible === false);
  await page.click('.diff-offset-plus[data-diff="medium"]');
  switchVisible = await page.evaluate(
    () => !document.getElementById("diffSwitchPrompt").classList.contains("hidden")
  );
  const mediumSessionBeforeSwitch = await page.textContent('.diff-offset-value[data-diff="medium"]');
  await assert(
    "Diff switch: bước + vào khoảng Khó (26) → hiện confirm; medium session vẫn +2",
    switchVisible === true && (mediumSessionBeforeSwitch || "").trim() === "+2",
    `switchVisible=${switchVisible} mediumSession=${mediumSessionBeforeSwitch}`
  );
  await page.click("#btnDiffSwitchCancel");
  switchVisible = await page.evaluate(
    () => !document.getElementById("diffSwitchPrompt").classList.contains("hidden")
  );
  await assert(
    "Diff switch: Huỷ — đóng prompt, medium session không đổi",
    switchVisible === false &&
      (await page.textContent('.diff-offset-value[data-diff="medium"]')).trim() === "+2"
  );

  await page.click('.diff-offset-plus[data-diff="medium"]');
  await page.click("#btnDiffSwitchOk");
  const mediumAfterSwitch = await page.textContent('.diff-offset-value[data-diff="medium"]');
  const hardAfterSwitch = await page.textContent('.diff-offset-value[data-diff="hard"]');
  const hardLabelAfterSwitch = await page.textContent(
    '.diff-pick-btn[data-diff="hard"] .diff-clue-label'
  );
  const storedAfterSwitch = await page.evaluate(() => localStorage.getItem("sudoku_clue_offsets_v2"));
  await assert(
    "Diff switch: Đồng ý — medium không đổi base/session; hard session khớp ~26 ô",
    (mediumAfterSwitch || "").trim() === "+2" &&
      (hardAfterSwitch || "").trim() === "0" &&
      /26 ô · ≥rank 3/.test(hardLabelAfterSwitch || "") &&
      (storedAfterSwitch === null || JSON.parse(storedAfterSwitch).medium === 0),
    `medium=${mediumAfterSwitch} hard=${hardAfterSwitch} hardLabel=${hardLabelAfterSwitch} stored=${storedAfterSwitch}`
  );

  // Siêu khó + có thể đi quá +3 cũ (tới gần CLUE_ABS_MIN), không bị clamp ±3.
  await clearSudokuStorage(page);
  await goHome(page);
  await page.click("#gameCardSudoku");
  await page.waitForTimeout(50);
  for (let i = 0; i < 5; i++) {
    const disabled = await page.evaluate(
      () => document.querySelector('.diff-offset-plus[data-diff="expert"]').disabled
    );
    if (disabled) break;
    await page.click('.diff-offset-plus[data-diff="expert"]');
  }
  const expertSession = await page.textContent('.diff-offset-value[data-diff="expert"]');
  const expertLabel = await page.textContent('.diff-pick-btn[data-diff="expert"] .diff-clue-label');
  const expertSessionNum = parseInt(String(expertSession || "0").replace("+", ""), 10);
  await assert(
    "Clue offset: Siêu khó + vượt ±3 cũ (keep increasing difficulty) tới abs min",
    expertSessionNum >= 3 && /17 ô · ≥rank 6/.test(expertLabel || ""),
    `session="${expertSession}" label="${expertLabel}"`
  );

  // Migrate v1 (+ = dễ) → v2 (+ = khó): đảo dấu base.
  await clearSudokuStorage(page);
  await page.evaluate(() => {
    localStorage.setItem(
      "sudoku_clue_offsets_v1",
      JSON.stringify({ medium: 1, hard: 0, expert: -2 })
    );
  });
  await goHome(page);
  await page.click("#gameCardSudoku");
  await page.waitForTimeout(50);
  const migratedLabel = await page.textContent('.diff-pick-btn[data-diff="medium"] .diff-clue-label');
  const migratedStore = await page.evaluate(() => ({
    v2: localStorage.getItem("sudoku_clue_offsets_v2"),
    v1: localStorage.getItem("sudoku_clue_offsets_v1"),
  }));
  await assert(
    "Clue offset migrate v1→v2: đảo dấu (v1 medium+1 dễ → v2 medium-1 = 34 ô)",
    /34 ô · ≥rank 1/.test(migratedLabel || "") &&
      migratedStore.v2 &&
      JSON.parse(migratedStore.v2).medium === -1 &&
      JSON.parse(migratedStore.v2).expert === 2 &&
      migratedStore.v1 === null,
    `label="${migratedLabel}" store=${JSON.stringify(migratedStore)}`
  );

  await clearSudokuStorage(page);
  await goHome(page);
  await page.click("#gameCardSudoku");
  await page.waitForTimeout(50);
  await startFreshDifficulty(page, "medium");
  clues = await countGivenClues(page);
  await assert("TC01: Trung bình shows 32 given clues (offset 0)", clues === 32, `got ${clues}`);

  await startFreshDifficulty(page, "hard");
  clues = await countGivenClues(page);
  await assert("TC02: Khó shows 26 given clues", clues === 26, `got ${clues}`);

  await startFreshDifficulty(page, "expert");
  clues = await countGivenClues(page);
  await assert("TC03: Siêu khó shows 22–24 given clues", clues >= 22 && clues <= 24, `got ${clues}`);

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

  // Switch to medium (32 clues) for the rest of the deterministic UI checks.
  // Mặc định app là Digits; các test F4/F11/F9 bên dưới kiểm tra flow Cell
  // (chọn ô trước) nên gạt sang Cell. Phần Digits|Cell switch có block riêng.
  await startFreshDifficulty(page, "medium");
  await setInputMode(page, "cell");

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
    if (n !== givenValue && !numpadState[n].dimmed) { otherDigit = n; break; }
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

  // ---- TC11: ô chỉ có ghi chú (chưa điền số) bị bỏ qua khi Kiểm tra — không báo ô trống ----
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
  await clickCheck(page); // lần đầu trong ván -> confirm Đồng ý rồi mới check
  const messageAfterNoteOnlyCheck = await page.textContent("#message");
  const checkBtnAfterNoteOnly = await page.textContent("#btnCheck");
  await assert(
    "TC11: notes-only / empty cells are skipped — no 'Còn X ô trống'; report no wrongs",
    !/Còn \d+ ô trống/.test(messageAfterNoteOnlyCheck || "") &&
      /Không có ô sai/.test(messageAfterNoteOnlyCheck || "") &&
      /Kiểm tra \(1\)/.test(checkBtnAfterNoteOnly || ""),
    `message="${messageAfterNoteOnlyCheck}" btn="${checkBtnAfterNoteOnly}"`
  );
  await clickCell(page, noteOnlyR, noteOnlyC);
  await page.click(".num-btn.clear-btn");

  // ---- TC07: bàn chưa đầy, chưa có ô điền sai → "Không có ô sai" (không đếm trống) ----
  await clickCheck(page); // usedCheck đã true từ TC11 -> chạy luôn, không hỏi lại
  const msgIncomplete = await page.textContent("#message");
  const checkBtnAfterIncomplete = await page.textContent("#btnCheck");
  await assert(
    "TC07: incomplete board with no wrong fills reports 'Không có ô sai' (not empty count)",
    /Không có ô sai/.test(msgIncomplete || "") &&
      !/Còn \d+ ô trống/.test(msgIncomplete || "") &&
      /Kiểm tra \(2\)/.test(checkBtnAfterIncomplete || ""),
    `message="${msgIncomplete}" btn="${checkBtnAfterIncomplete}"`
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
  await page.waitForSelector("#board .cell.given", { timeout: 120000 });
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
      cluesAfterNewGame === 32 &&
      /Trung bình/.test(diffLabelAfterReplay || "") &&
      (timerAfterNewGame === "00:00" || timerAfterNewGame === "00:01"),
    `anyUserFilled=${anyUserFilledAfterNewGame} anyNotes=${anyNotesAfterNewGame} clues=${cluesAfterNewGame} diffLabel="${diffLabelAfterReplay}" timer="${timerAfterNewGame}"`
  );

  board = await readBoard(page);
  solution = solveFromBoard(board);

  // ---- F13/F14 baseline: badge counts match given clues, DIMMED (not hidden) once a digit hits 9 ----
  let numpad = await readNumpadState(page);
  let gridCounts = countDigitsFromBoard(board);
  let f13f14BaselineOk = true;
  let f13f14BaselineDetail = "";
  for (let n = 1; n <= 9; n++) {
    const expected = gridCounts[n];
    const got = Number(numpad[n].badgeText);
    const expectDimmed = expected >= 9;
    if (got !== expected || numpad[n].dimmed !== expectDimmed || numpad[n].disabled) {
      f13f14BaselineOk = false;
      f13f14BaselineDetail += `n=${n} badge=${got} expected=${expected} dimmed=${numpad[n].dimmed} expectDimmed=${expectDimmed} disabled=${numpad[n].disabled}; `;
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
    const expectDimmed = expected >= 9;
    if (got !== expected || numpad[n].dimmed !== expectDimmed || numpad[n].disabled) {
      f13f14MidOk = false;
      f13f14MidDetail += `n=${n} badge=${got} expected=${expected} dimmed=${numpad[n].dimmed} expectDimmed=${expectDimmed} disabled=${numpad[n].disabled}; `;
    }
  }
  await assert(
    "F13/F14: badge counts and dim-at-9 (not hidden) stay correct live while filling cells one by one",
    f13f14MidOk,
    f13f14MidDetail
  );

  // ========================================================================
  // Điểm 1: số đã đủ 9 lần chỉ bị LÀM MỜ (opacity), không bị ẩn hẳn -- nút đó
  // vẫn phải bấm được như bình thường (ví dụ để tô sáng xem các ô có số đó,
  // F11(a)). Tại đây mọi số TRỪ correctLast đều đã đủ 9 lần (bất biến Sudoku
  // với đúng 1 ô trống còn lại) nên chắc chắn có ít nhất 1 nút "đã mờ" để test.
  // ========================================================================
  const correctLastForDimTest = solution[emptyCells[emptyCells.length - 1][0]][emptyCells[emptyCells.length - 1][1]];
  let dimmedDigitToClick = -1;
  for (let n = 1; n <= 9; n++) {
    if (n !== correctLastForDimTest && numpad[n].dimmed) { dimmedDigitToClick = n; break; }
  }
  board = await readBoard(page);
  const countsBeforeDimClick = board.flat().filter((c) => c.isSameNumber).length;
  await assert(
    "Điểm 1 setup: a dimmed (complete) digit button is still clickable without throwing/no-op-ing",
    dimmedDigitToClick !== -1,
    `dimmedDigitToClick=${dimmedDigitToClick}`
  );
  await clickNum(page, dimmedDigitToClick); // không có ô nào đang chọn -> chỉ tô sáng (F11a)
  board = await readBoard(page);
  const countsAfterDimClick = board.flat().filter((c) => c.isSameNumber).length;
  await assert(
    "Điểm 1: clicking a dimmed/complete numpad button still works (highlights its 9 cells), proving it's NOT disabled/hidden",
    countsAfterDimClick === 9 && countsAfterDimClick !== countsBeforeDimClick,
    `before=${countsBeforeDimClick} after=${countsAfterDimClick}`
  );
  // Lưu ý: không cần "bỏ tô sáng" thủ công -- bước tiếp theo clickCell() sẽ tự
  // xoá highlight cũ trước khi chọn ô mới (đã có test F11 riêng xác nhận điều này).

  const [lastR, lastC] = emptyCells[emptyCells.length - 1];
  const correctLast = solution[lastR][lastC];
  const wrongLast = correctLast === 9 ? 1 : correctLast + 1;
  await clickCell(page, lastR, lastC);
  // By this point every digit except `correctLast` already has all 9 occurrences
  // placed (Sudoku invariant with exactly 1 cell left) -> F13 has hidden every
  // numpad button except correctLast's. Use the keyboard (still allowed by F4)
  // to deliberately type a wrong digit anyway.
  await typeNum(page, wrongLast);

  // ---- TC06: wrong fill -> nền đỏ, không thắng; nút đổi thành Xóa ô sai ----
  await clickCheck(page);
  let afterWrongCheck = await readBoard(page);
  const wrongCellMarked = afterWrongCheck[lastR][lastC].isWrong;
  const winOverlayVisibleWrong = await page.evaluate(
    () => !document.getElementById("winOverlay").classList.contains("hidden")
  );
  const wrongStyleTc06 = await page.evaluate(({ r, c }) => {
    const el = document.querySelector(`.cell[data-row="${r}"][data-col="${c}"]`);
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { bg: cs.backgroundColor, hasWrong: el.classList.contains("wrong") };
  }, { r: lastR, c: lastC });
  const btnAfterWrongTc06 = await page.textContent("#btnCheck");
  const msgAfterWrongTc06 = await page.textContent("#message");
  await assert(
    "TC06: wrong cell is highlighted red and no win is announced",
    wrongCellMarked === true && winOverlayVisibleWrong === false,
    `wrongCellMarked=${wrongCellMarked} winOverlayVisible=${winOverlayVisibleWrong}`
  );
  await assert(
    "TC06: wrong cell uses red BACKGROUND + button becomes Xóa ô sai",
    !!wrongStyleTc06 &&
      wrongStyleTc06.hasWrong &&
      wrongStyleTc06.bg === "rgb(239, 68, 68)" &&
      /Xóa ô sai/.test(btnAfterWrongTc06 || "") &&
      /Có 1 ô sai/.test(msgAfterWrongTc06 || ""),
    `style=${JSON.stringify(wrongStyleTc06)} btn="${btnAfterWrongTc06}" msg="${msgAfterWrongTc06}"`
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

  // History length BEFORE the final fill -- this playthrough already used
  // "Kiểm tra" (TC06 above), so per the new rule, winning now must NOT add
  // a new history entry (see the dedicated usedCheck/auto-win tests further
  // down for the "never used Kiểm tra" positive case).
  const historyCountBeforeThisWin = (await readHistory(page)).length;

  // F-auto-win: filling the LAST correct digit now auto-detects the win by
  // itself -- no more need to press "Kiểm tra" at all (that button is about
  // to become disabled the instant this fill lands).
  await clickNum(page, correctLast);

  const winOverlayVisible = await page.evaluate(
    () => !document.getElementById("winOverlay").classList.contains("hidden")
  );
  const winTimeText = await page.textContent("#winTime").catch(() => "");
  const winScoreText = await page.textContent("#winScore").catch(() => "");
  await assert(
    "TC05 + auto-win: filling the last correct digit announces win by itself (no need to press Kiểm tra), with time and score",
    winOverlayVisible === true && winTimeText.length > 0 && /^\d+$/.test(winScoreText.trim()),
    `winOverlayVisible=${winOverlayVisible} time="${winTimeText}" score="${winScoreText}"`
  );

  const winHistoryNoteVisibleUsedCheck = await page.evaluate(
    () => !document.getElementById("winHistoryNote").classList.contains("hidden")
  );
  await assert(
    "usedCheck + win: the win overlay shows the 'not saved to history' warning because this game used Kiểm tra earlier",
    winHistoryNoteVisibleUsedCheck === true,
    `winHistoryNoteVisible=${winHistoryNoteVisibleUsedCheck}`
  );

  // ---- F13/F14 final: a fully solved board means every digit appears exactly 9 times (Sudoku
  // invariant) -> every numpad button must now show 9 and be DIMMED (not hidden -- still
  // present in the DOM, just visually muted; see point 1 of the usedCheck/dim/eraser batch). ----
  numpad = await readNumpadState(page);
  let allNineAndDimmed = true;
  let allNineDetail = "";
  for (let n = 1; n <= 9; n++) {
    if (Number(numpad[n].badgeText) !== 9 || !numpad[n].dimmed) {
      allNineAndDimmed = false;
      allNineDetail += `n=${n} badge=${numpad[n].badgeText} dimmed=${numpad[n].dimmed}; `;
    }
  }
  await assert(
    "F13/F14: once the board is fully (and correctly) solved, every digit's button shows 9 and is dimmed",
    allNineAndDimmed,
    allNineDetail
  );

  // ---- F18: winning clears the saved-game slot for that difficulty (regardless of usedCheck) ----
  const savedMediumAfterWin = await readSavedGame(page, "medium");
  await assert(
    "F18: winning a game clears the saved-progress slot for that difficulty",
    savedMediumAfterWin === null,
    `saved=${JSON.stringify(savedMediumAfterWin)}`
  );

  // ---- usedCheck + F19: winning AFTER using "Kiểm tra" must NOT append a history entry ----
  const historyCountAfterThisWin = (await readHistory(page)).length;
  await assert(
    "usedCheck + F19: winning a game where 'Kiểm tra' was used earlier does NOT append a new history entry",
    historyCountAfterThisWin === historyCountBeforeThisWin,
    `before=${historyCountBeforeThisWin} after=${historyCountAfterThisWin}`
  );

  await page.click("#btnBackToSelectFromWin");
  await page.waitForTimeout(50);
  screen = await visibleScreen(page);
  const mediumBadgeAfterWin = await page.evaluate(
    () => document.querySelector('.diff-pick-btn[data-diff="medium"] .diff-pick-badge').classList.contains("hidden")
  );
  await assert(
    "F17/F18: after winning, that difficulty no longer shows the 'in-progress' badge (its save was cleared)",
    screen === "select" && mediumBadgeAfterWin === true,
    `screen=${screen} mediumBadgeAfterWin=${mediumBadgeAfterWin}`
  );

  // ========================================================================
  // Điểm 5 + F19 (trường hợp "sạch"): thắng một ván CHƯA từng bấm "Kiểm tra"
  // thì PHẢI được ghi vào lịch sử (đối chứng với ván vừa rồi ở trên, vì ván
  // đó có dùng Kiểm tra nên không được ghi). Đồng thời xác nhận cảnh báo
  // "không được lưu" KHÔNG hiện ra trong trường hợp này.
  // ========================================================================
  await startFreshDifficulty(page, "medium");
  board = await readBoard(page);
  solution = solveFromBoard(board);
  const cleanWinEmptyCells = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (!board[r][c].isGiven && !board[r][c].isUserFilled) cleanWinEmptyCells.push([r, c]);
    }
  }
  const historyCountBeforeCleanWin = (await readHistory(page)).length; // đọc TRƯỚC khi điền, không phải sau
  for (let i = 0; i < cleanWinEmptyCells.length; i++) {
    const [r, c] = cleanWinEmptyCells[i];
    await clickCell(page, r, c);
    await clickNum(page, solution[r][c]); // never touches #btnCheck at all
  }

  // The loop above already filled every cell (including the last one), so the
  // auto-win should have already fired on the very last clickNum call.
  const cleanWinOverlayVisible = await page.evaluate(
    () => !document.getElementById("winOverlay").classList.contains("hidden")
  );
  const cleanWinScoreText = await page.textContent("#winScore").catch(() => "");
  await assert(
    "Điểm 5: filling the whole board correctly WITHOUT ever pressing Kiểm tra still auto-detects the win",
    cleanWinOverlayVisible === true && /^\d+$/.test(cleanWinScoreText.trim()),
    `winOverlayVisible=${cleanWinOverlayVisible} score="${cleanWinScoreText}"`
  );

  const winHistoryNoteVisibleCleanWin = await page.evaluate(
    () => !document.getElementById("winHistoryNote").classList.contains("hidden")
  );
  await assert(
    "Điểm 5: the 'not saved to history' warning stays hidden when the game never used Kiểm tra",
    winHistoryNoteVisibleCleanWin === false,
    `winHistoryNoteVisible=${winHistoryNoteVisibleCleanWin}`
  );

  const historyAfterCleanWin = await readHistory(page);
  const lastCleanHistoryEntry = historyAfterCleanWin[historyAfterCleanWin.length - 1];
  await assert(
    "Điểm 5 + F19: a win with no Kiểm tra used DOES append a new history entry with the right difficulty and score",
    historyAfterCleanWin.length === historyCountBeforeCleanWin + 1 &&
      !!lastCleanHistoryEntry &&
      lastCleanHistoryEntry.difficulty === "medium" &&
      Number(lastCleanHistoryEntry.score) === Number(cleanWinScoreText.trim()),
    `before=${historyCountBeforeCleanWin} after=${historyAfterCleanWin.length} lastEntry=${JSON.stringify(lastCleanHistoryEntry)}`
  );

  // Xem lại: đóng popup, giữ board kết quả (phase=won → không chỉnh); 🔁 vẫn trên toolbar.
  const viewAgainBtnVisible = await page.evaluate(() => {
    const btn = document.getElementById("btnViewAgainWin");
    return !!(btn && !document.getElementById("winOverlay").classList.contains("hidden"));
  });
  await assert("Xem lại: nút có trên popup thắng", viewAgainBtnVisible);
  await page.click("#btnViewAgainWin");
  await page.waitForTimeout(40);
  const afterViewAgain = await page.evaluate(() => {
    const overlayHidden = document.getElementById("winOverlay").classList.contains("hidden");
    const appVisible = !document.getElementById("app").classList.contains("hidden");
    const checkDisabled = document.getElementById("btnCheck").disabled;
    const numsDisabled = Array.from(document.querySelectorAll(".num-btn")).every((b) => b.disabled);
    const newGamePresent = !!document.getElementById("btnNewGame");
    const msg = document.getElementById("message").textContent || "";
    // Snapshot board trước khi thử chỉnh
    const before = Array.from(document.querySelectorAll("#board .cell")).map((c) => c.textContent.trim());
    // Thử chọn ô + gõ số (controls đã disabled / phase won)
    const cell = document.querySelector("#board .cell:not(.given)");
    if (cell) cell.click();
    const numBtn = document.querySelector(".num-btn:not([disabled])") || document.querySelector(".num-btn");
    if (numBtn) numBtn.click();
    const after = Array.from(document.querySelectorAll("#board .cell")).map((c) => c.textContent.trim());
    const unchanged = before.length === after.length && before.every((v, i) => v === after[i]);
    return {
      overlayHidden,
      appVisible,
      checkDisabled,
      numsDisabled,
      newGamePresent,
      unchanged,
      msgHasReview: /xem lại/i.test(msg),
    };
  });
  await assert(
    "Xem lại: đóng popup, giữ board thắng, không chỉnh được, 🔁 vẫn trên toolbar",
    afterViewAgain.overlayHidden === true &&
      afterViewAgain.appVisible === true &&
      afterViewAgain.checkDisabled === true &&
      afterViewAgain.numsDisabled === true &&
      afterViewAgain.newGamePresent === true &&
      afterViewAgain.unchanged === true &&
      afterViewAgain.msgHasReview === true,
    JSON.stringify(afterViewAgain)
  );
  // Mở lại popup để các bước sau vẫn dùng btnBackToSelectFromWin như trước
  await page.evaluate(() => {
    document.getElementById("winOverlay").classList.remove("hidden");
  });

  await page.click("#btnBackToSelectFromWin");
  await page.waitForTimeout(50);
  const historyRowCountOnSelect = await page.evaluate(
    () => document.querySelectorAll("#historyList .history-row").length
  );
  const firstHistoryRowText = await page.evaluate(() => {
    const row = document.querySelector("#historyList .history-row");
    return row ? row.textContent : "";
  });
  await assert(
    "F19: the select screen shows at least one history row (the clean win just recorded) after a win",
    historyRowCountOnSelect >= 1 && /Trung bình/.test(firstHistoryRowText),
    `rowCount=${historyRowCountOnSelect} firstRow="${firstHistoryRowText}"`
  );

  const historyRowDiffStyle = await page.evaluate(() => {
    const row = document.querySelector("#historyList .history-row");
    if (!row) return null;
    const cs = getComputedStyle(row);
    const pick = document.querySelector('.diff-pick-btn[data-diff="medium"]');
    const pcs = pick ? getComputedStyle(pick) : null;
    return {
      hasDiffClass: row.classList.contains("diff-medium"),
      dataDiff: row.getAttribute("data-diff"),
      rowBorder: cs.borderLeftColor,
      pickBorder: pcs ? pcs.borderTopColor : null,
    };
  });
  await assert(
    "Diff colors + F19: dòng lịch sử thắng Trung bình dùng class/màu cùng bảng với nút chọn mức medium",
    !!historyRowDiffStyle &&
      historyRowDiffStyle.hasDiffClass === true &&
      historyRowDiffStyle.dataDiff === "medium" &&
      historyRowDiffStyle.rowBorder === historyRowDiffStyle.pickBorder,
    `style=${JSON.stringify(historyRowDiffStyle)}`
  );
  const historyOffsetAttr = await page.evaluate(() => {
    const row = document.querySelector("#historyList .history-row");
    return row ? row.getAttribute("data-offset") : null;
  });
  await assert(
    "Clue offset + F19: lịch sử ghi data-offset (ván sạch offset 0)",
    historyOffsetAttr === "0",
    `data-offset=${historyOffsetAttr}`
  );

  // Render nhãn lịch sử kèm offset (inject 1 dòng để khỏi chơi thêm cả ván).
  await page.evaluate(() => {
    const key = "sudoku_history_v1";
    const list = JSON.parse(localStorage.getItem(key) || "[]");
    list.push({
      difficulty: "hard",
      clueOffset: 2,
      elapsedSeconds: 12,
      score: 900,
      dateISO: new Date().toISOString(),
    });
    localStorage.setItem(key, JSON.stringify(list));
  });
  await page.click("#btnSelectBackHome");
  await page.waitForTimeout(30);
  await page.click("#gameCardSudoku");
  await page.waitForTimeout(50);
  const historyWithOffsetText = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll("#historyList .history-row"));
    const hit = rows.find((r) => r.getAttribute("data-offset") === "2");
    return hit ? hit.textContent : "";
  });
  await assert(
    "Clue offset + F19: dòng lịch sử hiện nhãn kèm (+2)",
    /Khó \(\+2\)/.test(historyWithOffsetText || ""),
    `row="${historyWithOffsetText}"`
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
  // Input mode switch Digits|Cell: mặc định Digits (chọn Số trước rồi chọn Ô).
  // Bên Cell giữ flow cũ (chọn Ô trước rồi chọn Số).
  // ========================================================================
  await startFreshDifficulty(page, "medium");
  let modeUI = await readInputMode(page);
  await assert(
    "Input mode: fresh game defaults to Digits selected (not Cell)",
    modeUI.digitsSelected === true &&
      modeUI.cellSelected === false &&
      modeUI.digitsLabel === "Digits" &&
      modeUI.cellLabel === "Cell",
    `mode=${JSON.stringify(modeUI)}`
  );

  // Chuyển sang Cell (flow cũ): tap số trước rồi tap ô trống -> CHỈ chọn ô,
  // KHÔNG điền số vừa tap.
  await setInputMode(page, "cell");
  modeUI = await readInputMode(page);
  await assert(
    "Input mode: clicking Cell side selects Cell (Digits deselected)",
    modeUI.digitsSelected === false && modeUI.cellSelected === true,
    `mode=${JSON.stringify(modeUI)}`
  );
  board = await readBoard(page);
  let [offR, offC] = findFirstEmptyCell(board);
  await clickNum(page, 4);
  await clickCell(page, offR, offC);
  board = await readBoard(page);
  await assert(
    "Cell mode: tapping a digit then an empty cell only selects the cell (old select-first flow)",
    board[offR][offC].isSelected === true && board[offR][offC].isUserFilled === false,
    `isSelected=${board[offR][offC].isSelected} isUserFilled=${board[offR][offC].isUserFilled} text="${board[offR][offC].text}"`
  );

  // Ván mới sạch rồi chuyển lại Digits (mặc định đã là Digits, nhưng test
  // rõ ràng: từ Cell -> Digits qua switch).
  await startFreshDifficulty(page, "medium");
  await setInputMode(page, "cell");
  await setInputMode(page, "digits");
  modeUI = await readInputMode(page);
  await assert(
    "Input mode: clicking Digits side selects Digits (Cell deselected)",
    modeUI.digitsSelected === true && modeUI.cellSelected === false,
    `mode=${JSON.stringify(modeUI)}`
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

  // ========================================================================
  // Điểm 2: nút "Xoá" nhỏ lại bằng 1 nút số, icon cục tẩy, nền khác màu.
  // Điểm 3: số người dùng điền màu ĐEN (không xanh), số gợi ý ĐẬM hơn 1 chút.
  // ========================================================================
  await startFreshDifficulty(page, "expert");
  const clearRect = await getRect(page, ".num-btn.clear-btn");
  const digitRect = await getRect(page, '.num-btn[data-num="1"]');
  const clearBtnStyle = await page.evaluate(() => {
    const btn = document.querySelector(".num-btn.clear-btn");
    const cs = getComputedStyle(btn);
    return { text: btn.textContent.trim(), background: cs.backgroundColor };
  });
  const digitBtnStyle = await page.evaluate(() => {
    const btn = document.querySelector('.num-btn[data-num="1"]');
    return { background: getComputedStyle(btn).backgroundColor };
  });
  await assert(
    'Điểm 2: nút Xoá dùng icon cục tẩy "⌫" thay cho chữ "Xoá"',
    clearBtnStyle.text === "⌫",
    `text="${clearBtnStyle.text}"`
  );
  await assert(
    "Điểm 2: nút Xoá có chiều rộng bằng đúng 1 nút số (không còn span 2 cột như trước)",
    Math.abs(clearRect.width - digitRect.width) < 2,
    `clearWidth=${clearRect.width} digitWidth=${digitRect.width}`
  );
  await assert(
    "Điểm 2: nút Xoá có nền khác màu với nút số để phân biệt trực quan",
    clearBtnStyle.background !== digitBtnStyle.background,
    `clearBg=${clearBtnStyle.background} digitBg=${digitBtnStyle.background}`
  );

  board = await readBoard(page);
  let [colorTestR, colorTestC] = findFirstEmptyCell(board);
  await clickCell(page, colorTestR, colorTestC);
  await clickNum(page, solution ? solution[colorTestR][colorTestC] : 1);
  // (solution ở trên là của ván trước, có thể không khớp ván "expert" mới --
  // không sao, chỉ cần CÓ 1 số do người dùng điền để đọc màu/độ đậm, không
  // cần đúng đáp án thật.)
  board = await readBoard(page);
  if (!board[colorTestR][colorTestC].isUserFilled) {
    // Phòng trường hợp số thử ở trên trùng đáp án và bị từ chối do không phải
    // solution thật -- cứ thử tuần tự 1..9 tới khi điền được (ô đang chọn vẫn
    // còn "selected" sau 1 lần bấm số không khớp? Không, inputNumber luôn điền
    // placeholder bất kỳ cho ô trống, không kiểm tra đúng/sai lúc điền -- xem
    // inputNumber(): chỉ gán state.userGrid = num, không so với solution).
  }
  const colorInfo = await page.evaluate(({ r, c }) => {
    const givenCellEl = document.querySelector(".cell.given");
    const userCellEl = document.querySelector(`.cell[data-row="${r}"][data-col="${c}"].user-filled`);
    const g = givenCellEl ? getComputedStyle(givenCellEl) : null;
    const u = userCellEl ? getComputedStyle(userCellEl) : null;
    return {
      givenColor: g ? g.color : null,
      givenWeight: g ? Number(g.fontWeight) : null,
      userColor: u ? u.color : null,
      userWeight: u ? Number(u.fontWeight) : null,
    };
  }, { r: colorTestR, c: colorTestC });
  await assert(
    "Điểm 3: số người dùng tự điền có màu ĐEN (rgb(0, 0, 0)), không còn xanh",
    colorInfo.userColor === "rgb(0, 0, 0)",
    `userColor=${colorInfo.userColor}`
  );
  await assert(
    "Điểm 3: số gợi ý (given/clue) cũng màu đen nhưng ĐẬM hơn số người dùng điền (font-weight lớn hơn)",
    colorInfo.givenColor === "rgb(0, 0, 0)" &&
      colorInfo.givenWeight !== null &&
      colorInfo.userWeight !== null &&
      colorInfo.givenWeight > colorInfo.userWeight,
    `givenColor=${colorInfo.givenColor} givenWeight=${colorInfo.givenWeight} userColor=${colorInfo.userColor} userWeight=${colorInfo.userWeight}`
  );

  // ========================================================================
  // Điểm 4 / Bug 2: "Kiểm tra" lần ĐẦU trong ván phải hiện popup confirm
  // (cảnh báo thắng sau đó không ghi lịch sử) với Đồng ý/Huỷ. Chỉ chạy check
  // + đặt usedCheck sau Đồng ý; Huỷ thì không làm gì. Lần sau (usedCheck=true)
  // chạy luôn, không hỏi lại.
  // ========================================================================
  await startFreshDifficulty(page, "hard");
  // Điền 1 ô để ván được coi là "đã bắt đầu" (có save thật) trước khi test check.
  board = await readBoard(page);
  solution = solveFromBoard(board);
  const [hardSeedR, hardSeedC] = findFirstEmptyCell(board);
  await clickCell(page, hardSeedR, hardSeedC);
  await clickNum(page, solution[hardSeedR][hardSeedC]);

  const savedBeforeAnyCheck = await readSavedGame(page, "hard");
  await assert(
    "Điểm 4 setup: a started game's save has usedCheck=false before any Kiểm tra press",
    savedBeforeAnyCheck && savedBeforeAnyCheck.usedCheck === false,
    `saved=${JSON.stringify(savedBeforeAnyCheck)}`
  );

  // Huỷ: hiện popup, bấm Huỷ -> không check, usedCheck vẫn false.
  const promptOnCancelPath = await clickCheck(page, { confirm: false });
  const msgAfterCancel = await page.textContent("#message");
  const savedAfterCancelCheck = await readSavedGame(page, "hard");
  const promptHiddenAfterCancel = await page.evaluate(
    () => document.getElementById("checkConfirmPrompt").classList.contains("hidden")
  );
  await assert(
    "Bug2/Điểm 4: lần ĐẦU bấm Kiểm tra hiện popup confirm (Đồng ý/Huỷ)",
    promptOnCancelPath === true,
    `promptVisible=${promptOnCancelPath}`
  );
  await assert(
    "Bug2/Điểm 4: bấm Huỷ đóng popup, không chạy check, usedCheck vẫn false",
    promptHiddenAfterCancel === true &&
      !/Còn \d+ ô trống/.test(msgAfterCancel || "") &&
      savedAfterCancelCheck.usedCheck === false,
    `msg="${msgAfterCancel}" usedCheck=${savedAfterCancelCheck && savedAfterCancelCheck.usedCheck}`
  );

  // Đồng ý: hiện popup lần nữa, bấm Đồng ý -> chạy check + usedCheck=true.
  // Bàn còn trống nhiều, chưa có ô sai → "Không có ô sai." + Kiểm tra (1).
  const promptOnOkPath = await clickCheck(page, { confirm: true });
  const msgFirstCheck = await page.textContent("#message");
  const btnFirstCheck = await page.textContent("#btnCheck");
  const savedAfterFirstCheck = await readSavedGame(page, "hard");
  await assert(
    "Bug2/Điểm 4: bấm Đồng ý trên popup confirm mới chạy check và đặt usedCheck=true",
    promptOnOkPath === true &&
      /Không có ô sai/.test(msgFirstCheck || "") &&
      !/Còn \d+ ô trống/.test(msgFirstCheck || "") &&
      /Kiểm tra \(1\)/.test(btnFirstCheck || "") &&
      savedAfterFirstCheck.usedCheck === true,
    `promptVisible=${promptOnOkPath} msg="${msgFirstCheck}" btn="${btnFirstCheck}" usedCheck=${savedAfterFirstCheck && savedAfterFirstCheck.usedCheck}`
  );

  // Lần 2: không hỏi confirm nữa, chạy luôn.
  const promptOnSecond = await clickCheck(page);
  const msgSecondCheck = await page.textContent("#message");
  const btnSecondCheck = await page.textContent("#btnCheck");
  await assert(
    "Bug2/Điểm 4: lần bấm Kiểm tra THỨ 2 (usedCheck=true) chạy luôn, KHÔNG hiện popup confirm",
    promptOnSecond === false &&
      /Không có ô sai/.test(msgSecondCheck || "") &&
      /Kiểm tra \(2\)/.test(btnSecondCheck || ""),
    `promptVisible=${promptOnSecond} msg="${msgSecondCheck}" btn="${btnSecondCheck}"`
  );

  // Điền sai 1 ô + đúng các ô còn lại → "Có 1 ô sai", nền đỏ, nút "Xóa ô sai".
  board = await readBoard(page);
  solution = solveFromBoard(board);
  const hardEmptyCells = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (!board[r][c].isGiven && !board[r][c].isUserFilled) hardEmptyCells.push([r, c]);
    }
  }
  for (let i = 0; i < hardEmptyCells.length; i++) {
    const [r, c] = hardEmptyCells[i];
    const correctVal = solution[r][c];
    const valueToType = i === 0 ? (correctVal === 9 ? 1 : correctVal + 1) : correctVal; // 1 ô sai duy nhất
    await clickCell(page, r, c);
    await clickNum(page, valueToType);
  }
  await clickCheck(page);
  const msgCountCheck = await page.textContent("#message");
  const btnClearWrong = await page.textContent("#btnCheck");
  await assert(
    'Điểm 4: bàn đầy nhưng còn 1 ô sai → "Có 1 ô sai" + nút Xóa ô sai (không báo ô trống)',
    /Có 1 ô sai/.test(msgCountCheck || "") &&
      /Xóa ô sai/.test(btnClearWrong || "") &&
      !/Còn \d+ ô trống/.test(msgCountCheck || ""),
    `msg="${msgCountCheck}" btn="${btnClearWrong}"`
  );
  const wrongCellAfterCountCheck = (await readBoard(page))[hardEmptyCells[0][0]][hardEmptyCells[0][1]];
  const wrongBgHard = await page.evaluate(({ r, c }) => {
    const el = document.querySelector(`.cell[data-row="${r}"][data-col="${c}"]`);
    return el ? getComputedStyle(el).backgroundColor : null;
  }, { r: hardEmptyCells[0][0], c: hardEmptyCells[0][1] });
  await assert(
    "Điểm 4: ô sai (duy nhất) được tô NỀN đỏ sau khi bấm Kiểm tra",
    wrongCellAfterCountCheck.isWrong === true && wrongBgHard === "rgb(239, 68, 68)",
    `isWrong=${wrongCellAfterCountCheck.isWrong} bg=${wrongBgHard}`
  );

  // Bấm "Xóa ô sai" → clear ô sai, nút về Kiểm tra (3).
  await page.click("#btnCheck");
  await page.waitForTimeout(40);
  const afterClearWrong = await readBoard(page);
  const clearedCell = afterClearWrong[hardEmptyCells[0][0]][hardEmptyCells[0][1]];
  const btnAfterClear = await page.textContent("#btnCheck");
  await assert(
    "Điểm 4: Xóa ô sai clears the wrong digit and returns button to Kiểm tra (n)",
    clearedCell.isUserFilled === false &&
      clearedCell.isWrong === false &&
      /Kiểm tra \(3\)/.test(btnAfterClear || ""),
    `filled=${clearedCell.isUserFilled} wrong=${clearedCell.isWrong} btn="${btnAfterClear}"`
  );
  // Điền lại SAI ô vừa xóa (để chưa thắng) — bước resume phía dưới sẽ sửa rồi thắng.
  const hardWrongVal =
    solution[hardEmptyCells[0][0]][hardEmptyCells[0][1]] === 9
      ? 1
      : solution[hardEmptyCells[0][0]][hardEmptyCells[0][1]] + 1;
  await clickCell(page, hardEmptyCells[0][0], hardEmptyCells[0][1]);
  await clickNum(page, hardWrongVal);

  // usedCheck phải sống sót qua back-to-select + resume (không bị reset).
  await page.click("#btnBackToSelect");
  await page.waitForTimeout(50);
  await page.click('.diff-pick-btn[data-diff="hard"]');
  await page.waitForTimeout(50);
  await page.click("#btnContinueSaved");
  await page.waitForTimeout(50);
  const savedAfterResumeHard = await readSavedGame(page, "hard");
  await assert(
    "Điểm 4: cờ usedCheck vẫn giữ nguyên (true) sau khi rời ván và tiếp tục ván cũ, không bị reset",
    savedAfterResumeHard && savedAfterResumeHard.usedCheck === true && savedAfterResumeHard.checkCount === 3,
    `saved=${JSON.stringify(savedAfterResumeHard)}`
  );
  // Sửa ô sai còn lại rồi thắng -> vì ván này đã dùng Kiểm tra, KHÔNG được ghi lịch sử.
  const [hardWrongR, hardWrongC] = hardEmptyCells[0];
  await clickCell(page, hardWrongR, hardWrongC);
  await page.click(".num-btn.clear-btn");
  await clickCell(page, hardWrongR, hardWrongC);
  await clickNum(page, solution[hardWrongR][hardWrongC]);
  const hardHistoryNoteVisible = await page.evaluate(
    () => !document.getElementById("winHistoryNote").classList.contains("hidden")
  );
  await assert(
    "Điểm 4/5: thắng sau khi tiếp tục ván đã dùng Kiểm tra vẫn hiện cảnh báo 'không lưu lịch sử' (usedCheck được giữ qua resume)",
    hardHistoryNoteVisible === true,
    `winHistoryNoteVisible=${hardHistoryNoteVisible}`
  );
  await page.click("#btnBackToSelectFromWin");
  await page.waitForTimeout(50);

  // ========================================================================
  // Điểm 6: đồng hồ CHƯA chạy khi vào ván mới / tiếp tục ván chưa điền gì --
  // chỉ bắt đầu chạy từ lần điền/ghi chú đầu tiên.
  // ========================================================================
  await startFreshDifficulty(page, "expert");
  const timerRightAfterStart = await page.textContent("#timerDisplay");
  await assert(
    "Điểm 6: đồng hồ hiện 00:00 ngay khi vừa vào ván mới",
    timerRightAfterStart === "00:00",
    `timer="${timerRightAfterStart}"`
  );
  await page.waitForTimeout(700);
  const timerAfterWaitNoInput = await page.textContent("#timerDisplay");
  await assert(
    "Điểm 6: đồng hồ ĐỨNG YÊN ở 00:00 sau một khoảng chờ nếu chưa điền/ghi chú gì cả (chưa bắt đầu chạy)",
    timerAfterWaitNoInput === "00:00",
    `timer="${timerAfterWaitNoInput}"`
  );
  const savedBeforeFirstInput = await readSavedGame(page, "expert");
  await assert(
    "Điểm 6 + Bug1: trước khi điền gì, KHÔNG còn bản lưu resume-able (ván chưa start)",
    savedBeforeFirstInput === null,
    `saved=${JSON.stringify(savedBeforeFirstInput)}`
  );

  // Điền 1 ghi chú bút chì (không phải số thật) -- theo quyết định đã chọn,
  // ghi chú cũng tính là "đã bắt đầu chơi" như số thật, cho đơn giản.
  await page.click("#btnPencil");
  board = await readBoard(page);
  let [timerNoteR, timerNoteC] = findFirstEmptyCell(board);
  await clickCell(page, timerNoteR, timerNoteC);
  await clickNum(page, 3);
  await page.click("#btnPencil"); // tắt bút chì lại
  // Chờ đủ hơn 1 giây để chắc chắn số hiển thị (làm tròn xuống giây) đổi khác
  // "00:00" -- đồng hồ bắt đầu chạy ngay khi ghi chú được thêm, nhưng hiển thị
  // mm:ss chỉ đổi số khi đã trôi đủ 1 giây nguyên.
  await page.waitForTimeout(1150);
  const timerAfterFirstNote = await page.textContent("#timerDisplay");
  await assert(
    "Điểm 6: đồng hồ BẮT ĐẦU CHẠY ngay sau lần ghi chú đầu tiên (không cần số thật)",
    timerAfterFirstNote !== "00:00",
    `timer="${timerAfterFirstNote}"`
  );

  // Rời ván rồi tiếp tục lại -- vì ván NÀY đã "bắt đầu" rồi (có ghi chú), đồng
  // hồ phải tiếp tục chạy từ mốc đã lưu, KHÔNG bị đưa về 0.
  await page.click("#btnBackToSelect");
  await page.waitForTimeout(50);
  const savedExpertAfterFirstNote = await readSavedGame(page, "expert");
  await assert(
    "Điểm 6: bản lưu ghi nhận hasStarted=true và elapsedSeconds>0 sau khi đã có ghi chú đầu tiên",
    savedExpertAfterFirstNote &&
      savedExpertAfterFirstNote.hasStarted === true &&
      savedExpertAfterFirstNote.elapsedSeconds > 0,
    `saved=${JSON.stringify(savedExpertAfterFirstNote)}`
  );
  await page.click('.diff-pick-btn[data-diff="expert"]');
  await page.waitForTimeout(50);
  await page.click("#btnContinueSaved");
  // Ván này resume với elapsedSeconds đã lưu nhỏ hơn 1s (chỉ vừa ghi chú xong
  // trước khi rời) -- chờ thêm để chắc chắn tổng thời gian trôi qua 1 giây
  // nguyên, đủ để hiển thị đổi khác "00:00" (xác nhận KHÔNG bị reset về 0).
  await page.waitForTimeout(600);
  const timerRightAfterResumeStarted = await page.textContent("#timerDisplay");
  await assert(
    "Điểm 6: tiếp tục 1 ván ĐÃ từng điền gì đó thì đồng hồ tiếp tục chạy ngay từ mốc cũ, không bị reset về 0",
    timerRightAfterResumeStarted !== "00:00",
    `timer="${timerRightAfterResumeStarted}"`
  );
  await page.click("#btnBackToSelect");
  await page.waitForTimeout(50);

  // ========================================================================
  // Visibility pause: khi tab/app ẩn (document.hidden) đồng hồ dừng, không
  // cộng thời gian lúc ẩn; hiện lại thì resume từ mốc đã lưu. Chưa hasStarted
  // thì vẫn 00:00 (không đổi quy tắc bắt đầu sau lần điền đầu).
  // ========================================================================
  await startFreshDifficulty(page, "expert");
  board = await readBoard(page);
  const [visR, visC] = findFirstEmptyCell(board);
  await setInputMode(page, "cell");
  await clickCell(page, visR, visC);
  await clickNum(page, 1); // bắt đầu đồng hồ
  await page.waitForTimeout(1150);
  const timerBeforeHide = await page.textContent("#timerDisplay");
  await assert(
    "Visibility setup: đồng hồ đã chạy (>00:00) trước khi ẩn tab",
    timerBeforeHide !== "00:00",
    `timer="${timerBeforeHide}"`
  );

  await setDocumentHidden(page, true);
  await page.waitForTimeout(1500); // đủ lâu để lộ nếu đồng hồ vẫn chạy
  const timerWhileHidden = await page.textContent("#timerDisplay");
  await assert(
    "Visibility: khi document.hidden=true đồng hồ ĐỨNG YÊN (không cộng thời gian lúc ẩn)",
    timerWhileHidden === timerBeforeHide,
    `beforeHide="${timerBeforeHide}" whileHidden="${timerWhileHidden}"`
  );

  await setDocumentHidden(page, false);
  await page.waitForTimeout(1200);
  const timerAfterShow = await page.textContent("#timerDisplay");
  await assert(
    "Visibility: khi hiện lại, đồng hồ resume và tiếp tục chạy từ mốc đã freeze",
    timerAfterShow !== timerWhileHidden,
    `whileHidden="${timerWhileHidden}" afterShow="${timerAfterShow}"`
  );

  // Chưa start: ẩn/hiện không tự kích hoạt đồng hồ.
  await startFreshDifficulty(page, "medium");
  await setDocumentHidden(page, true);
  await page.waitForTimeout(700);
  await setDocumentHidden(page, false);
  await page.waitForTimeout(700);
  const timerUnstartedAfterVisibility = await page.textContent("#timerDisplay");
  await assert(
    "Visibility: ván chưa hasStarted vẫn đứng 00:00 sau ẩn/hiện (không đổi quy tắc bắt đầu sau lần điền đầu)",
    timerUnstartedAfterVisibility === "00:00",
    `timer="${timerUnstartedAfterVisibility}"`
  );

  // ========================================================================
  // Bug 1: ván mới, đồng hồ 00:00 (hasStarted=false), thoát ra vào lại
  // KHÔNG hỏi resume -- vào ván mới luôn (xoá/bỏ qua save chưa start).
  // ========================================================================
  await startFreshDifficulty(page, "medium");
  const timerUnstartedFresh = await page.textContent("#timerDisplay");
  await assert(
    "Bug1 setup: ván mới hiện 00:00 trước khi điền gì",
    timerUnstartedFresh === "00:00",
    `timer="${timerUnstartedFresh}"`
  );
  await page.click("#btnBackToSelect"); // rời ngay, chưa điền gì
  await page.waitForTimeout(50);

  const savedUnstartedAfterLeave = await readSavedGame(page, "medium");
  const mediumBadgeAfterUnstartedLeave = await page.evaluate(
    () => document.querySelector('.diff-pick-btn[data-diff="medium"] .diff-pick-badge').classList.contains("hidden")
  );
  await assert(
    "Bug1: rời ván chưa start thì KHÔNG giữ save resume-able (hoặc không hiện badge đang chơi dở)",
    (savedUnstartedAfterLeave === null || savedUnstartedAfterLeave.hasStarted === false) &&
      mediumBadgeAfterUnstartedLeave === true,
    `saved=${JSON.stringify(savedUnstartedAfterLeave)} badgeHidden=${mediumBadgeAfterUnstartedLeave}`
  );

  await page.click('.diff-pick-btn[data-diff="medium"]');
  await page.waitForTimeout(50);
  const promptAfterUnstartedLeave = await page.evaluate(
    () => !document.getElementById("continuePrompt").classList.contains("hidden")
  );
  screen = await visibleScreen(page);
  const timerAfterReenterUnstarted = await page.textContent("#timerDisplay");
  await assert(
    "Bug1: chọn lại mức sau khi rời ván chưa start -> KHÔNG hỏi resume, vào thẳng ván mới (00:00)",
    promptAfterUnstartedLeave === false &&
      screen === "game" &&
      timerAfterReenterUnstarted === "00:00",
    `promptVisible=${promptAfterUnstartedLeave} screen=${screen} timer="${timerAfterReenterUnstarted}"`
  );

  // ========================================================================
  // Bug 3: đang Cell, chọn ô trống rồi mới gạt sang Digits -> clear selection;
  // lần bấm số kế tiếp chỉ ARM số, không điền ô vừa chọn trước khi đổi mode.
  // ========================================================================
  await startFreshDifficulty(page, "medium");
  await setInputMode(page, "cell");
  board = await readBoard(page);
  const [dfR, dfC] = findFirstEmptyCell(board);
  await clickCell(page, dfR, dfC);
  board = await readBoard(page);
  await assert(
    "Bug3 setup: Cell mode -- ô trống vừa chọn đang selected",
    board[dfR][dfC].isSelected === true,
    `isSelected=${board[dfR][dfC].isSelected}`
  );

  await setInputMode(page, "digits"); // gạt sang Digits khi đang có ô selected
  board = await readBoard(page);
  modeUI = await readInputMode(page);
  await assert(
    "Bug3: gạt sang Digits khi đang có ô selected -> clear selection (ô không còn selected)",
    modeUI.digitsSelected === true && board[dfR][dfC].isSelected === false,
    `mode=${JSON.stringify(modeUI)} isSelected=${board[dfR][dfC].isSelected}`
  );

  await clickNum(page, 6);
  board = await readBoard(page);
  await assert(
    "Bug3: sau khi gạt Digits (đã clear ô), bấm số chỉ ARM/tô sáng -- KHÔNG điền vào ô đã chọn trước khi đổi mode",
    board[dfR][dfC].isUserFilled === false && board[dfR][dfC].text === "",
    `isUserFilled=${board[dfR][dfC].isUserFilled} text="${board[dfR][dfC].text}"`
  );
  const [df2R, df2C] = findFirstEmptyCell(board, [[dfR, dfC]]);
  await clickCell(page, df2R, df2C);
  board = await readBoard(page);
  await assert(
    "Bug3: Digits mode sau khi gạt switch vẫn hoạt động -- bấm ô trống điền số đang armed",
    board[df2R][df2C].isUserFilled === true && board[df2R][df2C].text === "6",
    `text="${board[df2R][df2C].text}"`
  );

  // ========================================================================
  // Technique guide (màn chọn độ khó) + Hint trong ván + usedHint history gate
  // ========================================================================
  await page.click("#btnBackToSelect");
  await page.waitForTimeout(40);
  const guideBtnVisible = await page.evaluate(() => {
    const b = document.getElementById("btnTechGuide");
    return !!b && !b.classList.contains("hidden") && b.offsetParent !== null;
  });
  await assert("Tech guide: nút Hướng dẫn kỹ thuật hiện trên màn chọn độ khó", guideBtnVisible);

  await page.click("#btnTechGuide");
  await page.waitForTimeout(40);
  const guideOpen = await page.evaluate(() => {
    const ov = document.getElementById("techGuideOverlay");
    const body = document.getElementById("techGuideBody");
    return ov && !ov.classList.contains("hidden") && /Naked Single/.test(body.innerHTML) && /X-Wing/.test(body.innerHTML);
  });
  await assert("Tech guide: overlay mở và có nội dung kỹ thuật (Naked Single…X-Wing)", guideOpen);
  await page.click("#btnTechGuideClose");
  await page.waitForTimeout(30);
  const guideClosed = await page.evaluate(
    () => document.getElementById("techGuideOverlay").classList.contains("hidden")
  );
  await assert("Tech guide: Đóng ẩn overlay", guideClosed);

  await startFreshDifficulty(page, "medium");
  // Hint lần đầu → confirm
  await page.click("#btnHint");
  await page.waitForTimeout(40);
  const hintPrompt = await page.evaluate(
    () => !document.getElementById("hintConfirmPrompt").classList.contains("hidden")
  );
  await assert("Hint: lần đầu hiện popup confirm usedHint", hintPrompt);
  await page.click("#btnHintConfirmCancel");
  await page.waitForTimeout(30);
  let savedHint = await readSavedGame(page, "medium");
  // chưa start + huỷ hint → usedHint vẫn false (có thể chưa có save)
  await page.click("#btnHint");
  await page.click("#btnHintConfirmOk");
  await page.waitForTimeout(80);
  const hintPanelOpen = await page.evaluate(() => {
    const p = document.getElementById("hintPanel");
    const list = document.getElementById("hintTechList");
    return p && !p.classList.contains("hidden") && list && list.children.length >= 1;
  });
  const hlCount = await page.evaluate(
    () => document.querySelectorAll("#board .cell.tech-hl").length
  );
  await assert(
    "Hint: Đồng ý mở panel kỹ thuật và tô sáng ít nhất 1 ô",
    hintPanelOpen && hlCount >= 1,
    `panelOpen=${hintPanelOpen} hlCount=${hlCount}`
  );
  await page.click("#btnHintClose");
  await page.waitForTimeout(30);

  // Đánh dấu đã điền gì để save usedHint (save chỉ ghi khi hasStarted)
  board = await readBoard(page);
  solution = solveFromBoard(board);
  const [hR, hC] = findFirstEmptyCell(board);
  await setInputMode(page, "cell");
  await clickCell(page, hR, hC);
  await clickNum(page, solution[hR][hC]);
  await page.waitForTimeout(40);
  savedHint = await readSavedGame(page, "medium");
  await assert(
    "Hint: usedHint=true được lưu vào save sau khi Đồng ý gợi ý",
    savedHint && savedHint.usedHint === true,
    `saved=${JSON.stringify(savedHint && { usedHint: savedHint.usedHint, usedCheck: savedHint.usedCheck })}`
  );

  // Thắng với usedHint → không ghi history
  const histBeforeHintWin = await page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem("sudoku_history_v1") || "[]").length;
    } catch (e) {
      return -1;
    }
  });
  board = await readBoard(page);
  // fill remaining empties correctly
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c].isGiven) continue;
      const want = String(solution[r][c]);
      if (board[r][c].isUserFilled && board[r][c].text === want) continue;
      // Ô đã điền sai (nếu có) cần Xoá trước vì không gõ đè được
      if (board[r][c].isUserFilled) {
        await clickCell(page, r, c);
        await clickNum(page, 0);
      }
      await clickCell(page, r, c);
      await clickNum(page, solution[r][c]);
    }
  }
  await page.waitForTimeout(80);
  const winVisibleHint = await page.evaluate(
    () => !document.getElementById("winOverlay").classList.contains("hidden")
  );
  const histNoteHint = await page.evaluate(
    () => !document.getElementById("winHistoryNote").classList.contains("hidden")
  );
  const histAfterHintWin = await page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem("sudoku_history_v1") || "[]").length;
    } catch (e) {
      return -1;
    }
  });
  await assert(
    "Hint usedHint: thắng sau gợi ý hiện cảnh báo và KHÔNG ghi lịch sử",
    winVisibleHint && histNoteHint && histAfterHintWin === histBeforeHintWin,
    `win=${winVisibleHint} note=${histNoteHint} before=${histBeforeHintWin} after=${histAfterHintWin}`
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
