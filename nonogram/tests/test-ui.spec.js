/**
 * Playwright UI tests for nonogram/index.html (file://).
 */
const path = require("path");
const { chromium } = require("playwright");

const FILE_URL = "file://" + path.join(__dirname, "..", "index.html");
const PHONE = { width: 390, height: 844 };

let pass = 0;
let fail = 0;
function record(name, ok, detail) {
  if (ok) pass++;
  else fail++;
  console.log((ok ? "PASS" : "FAIL") + " - " + name + (detail ? " (" + detail + ")" : ""));
}
async function assert(name, ok, detail) {
  record(name, Boolean(ok), detail);
}

async function startFresh(page, diff) {
  await page.click(`.diff-pick-btn[data-diff="${diff}"]`);
  await page.waitForTimeout(40);
  const prompt = await page.evaluate(
    () => !document.getElementById("continuePrompt").classList.contains("hidden")
  );
  if (prompt) {
    await page.click("#btnStartFreshDiscard");
    await page.waitForTimeout(40);
  }
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: PHONE });
  await page.goto(FILE_URL);

  const selectVisible = await page.evaluate(
    () => !document.getElementById("selectScreen").classList.contains("hidden")
  );
  await assert("loads on difficulty select screen", selectVisible);

  const diffKeys = await page.evaluate(() =>
    Array.from(document.querySelectorAll(".diff-pick-btn")).map((b) => b.dataset.diff)
  );
  await assert(
    "only two difficulties: easy + hard (no medium/5×5/10×10)",
    diffKeys.length === 2 && diffKeys.includes("easy") && diffKeys.includes("hard") && !diffKeys.includes("medium"),
    `keys=${JSON.stringify(diffKeys)}`
  );

  const labels = await page.evaluate(() => ({
    easy: document.querySelector('.diff-pick-btn[data-diff="easy"]').textContent.replace(/\s+/g, " ").trim(),
    hard: document.querySelector('.diff-pick-btn[data-diff="hard"]').textContent.replace(/\s+/g, " ").trim(),
  }));
  await assert(
    "UI labels show 15×15 and 20×20",
    /15\s*[×x]\s*15/i.test(labels.easy) && /20\s*[×x]\s*20/i.test(labels.hard),
    JSON.stringify(labels)
  );

  await page.click("#btnHelpSelect");
  const helpOpen = await page.evaluate(
    () => !document.getElementById("helpOverlay").classList.contains("hidden")
  );
  await assert("Hướng dẫn opens popup", helpOpen);
  await page.click("#btnCloseHelp");

  const colors = await page.evaluate(() => {
    const read = (d) => getComputedStyle(document.querySelector(`.diff-pick-btn[data-diff="${d}"]`)).borderTopColor;
    return { easy: read("easy"), hard: read("hard") };
  });
  await assert(
    "difficulty buttons have distinct colors",
    colors.easy !== colors.hard,
    JSON.stringify(colors)
  );

  await startFresh(page, "easy");
  let cellCount = await page.evaluate(() => document.querySelectorAll("td.cell").length);
  await assert("easy starts 15×15 game", cellCount === 225, `cells=${cellCount}`);
  await assert("timer starts at 00:00", (await page.textContent("#timerDisplay")) === "00:00");

  await page.click("td.cell[data-row='0'][data-col='0']");
  await page.waitForTimeout(1100);
  await assert(
    "timer runs after first paint",
    (await page.textContent("#timerDisplay")) !== "00:00"
  );

  await page.click("#btnModeMark");
  await page.click("td.cell[data-row='0'][data-col='1']");
  const marked = await page.evaluate(() =>
    document.querySelector("td.cell[data-row='0'][data-col='1']").classList.contains("marked")
  );
  await assert("mark mode puts × on cell", marked);

  // Paint/X không đè ô đã có: mode tô lên ô đã ✕ phải giữ nguyên.
  await page.click("#btnModePaint");
  await page.click("td.cell[data-row='0'][data-col='1']");
  const stillMarked = await page.evaluate(() =>
    document.querySelector("td.cell[data-row='0'][data-col='1']").classList.contains("marked")
  );
  await assert("paint mode does not overwrite an already-marked cell", stillMarked);

  await page.click("#btnModeErase");
  await page.click("td.cell[data-row='0'][data-col='1']");
  const erased = await page.evaluate(() => {
    const el = document.querySelector("td.cell[data-row='0'][data-col='1']");
    return !el.classList.contains("marked") && !el.classList.contains("filled");
  });
  await assert("erase mode clears cell", erased);

  // Drag tô: kéo qua vài ô trống → chỉ ô trống được tô; ô đã tô giữ nguyên.
  await page.click("#btnModePaint");
  await page.click("td.cell[data-row='1'][data-col='0']");
  const dragStart = await page.locator("td.cell[data-row='1'][data-col='0']").boundingBox();
  const dragMid = await page.locator("td.cell[data-row='1'][data-col='1']").boundingBox();
  const dragEnd = await page.locator("td.cell[data-row='1'][data-col='2']").boundingBox();
  await page.mouse.move(dragStart.x + dragStart.width / 2, dragStart.y + dragStart.height / 2);
  await page.mouse.down();
  await page.mouse.move(dragMid.x + dragMid.width / 2, dragMid.y + dragMid.height / 2, { steps: 4 });
  await page.mouse.move(dragEnd.x + dragEnd.width / 2, dragEnd.y + dragEnd.height / 2, { steps: 4 });
  await page.mouse.up();
  const dragFilled = await page.evaluate(() => ({
    c0: document.querySelector("td.cell[data-row='1'][data-col='0']").classList.contains("filled"),
    c1: document.querySelector("td.cell[data-row='1'][data-col='1']").classList.contains("filled"),
    c2: document.querySelector("td.cell[data-row='1'][data-col='2']").classList.contains("filled"),
  }));
  await assert(
    "drag paint fills empty cells along the stroke",
    dragFilled.c0 && dragFilled.c1 && dragFilled.c2,
    JSON.stringify(dragFilled)
  );

  // Drag chỉ đường thẳng: bắt đầu (3,3) rồi kéo chéo qua (4,4)/(5,5) — ô lệch không tô.
  // Trước đó xóa hàng 1 đã tô để tránh nhiễu; dùng hàng/cột trống hơn.
  await page.click("#btnModeErase");
  for (const [r, c] of [
    [1, 0],
    [1, 1],
    [1, 2],
  ]) {
    await page.click(`td.cell[data-row='${r}'][data-col='${c}']`);
  }
  await page.click("#btnModePaint");
  // Dùng API test set origin + kiểm tra cellAllowedOnDrag (logic thuần).
  const axisLogic = await page.evaluate(() => {
    const t = window.__nonogramTest;
    t.setDragOriginForTest(3, 3, null);
    const diag = t.cellAllowedOnDrag(4, 4); // chéo — false, chưa khóa
    t.setDragOriginForTest(3, 3, null);
    const rowOk = t.cellAllowedOnDrag(3, 5); // cùng hàng — true, khóa row
    const rowAxisLocked = t.cellAllowedOnDrag(4, 5); // lệch hàng sau khi khóa — false
    t.setDragOriginForTest(3, 3, null);
    const colOk = t.cellAllowedOnDrag(6, 3); // cùng cột — true, khóa col
    const colAxisLocked = t.cellAllowedOnDrag(6, 4); // lệch cột — false
    return { diag, rowOk, rowAxisLocked, colOk, colAxisLocked };
  });
  await assert(
    "straight-line drag logic: diagonal ignored; axis locks to row or col",
    axisLogic.diag === false &&
      axisLogic.rowOk === true &&
      axisLogic.rowAxisLocked === false &&
      axisLogic.colOk === true &&
      axisLogic.colAxisLocked === false,
    JSON.stringify(axisLogic)
  );

  // Drag UI: click tô (4,0) rồi kéo chéo qua (5,1)/(6,2) — ô lệch đường không tô.
  await page.evaluate(() => {
    const t = window.__nonogramTest;
    const st = t.getState();
    for (const r of [4, 5, 6]) {
      const line = st.player[r].slice();
      for (let c = 0; c < st.size; c++) line[c] = t.CELL_EMPTY;
      t.setPlayerRowAndRender(r, line);
    }
  });
  await page.click("td.cell[data-row='4'][data-col='0']");
  const d0 = await page.locator("td.cell[data-row='4'][data-col='0']").boundingBox();
  const d1 = await page.locator("td.cell[data-row='5'][data-col='1']").boundingBox();
  const d2 = await page.locator("td.cell[data-row='6'][data-col='2']").boundingBox();
  await page.mouse.move(d0.x + d0.width / 2, d0.y + d0.height / 2);
  await page.mouse.down();
  await page.mouse.move(d1.x + d1.width / 2, d1.y + d1.height / 2, { steps: 8 });
  await page.mouse.move(d2.x + d2.width / 2, d2.y + d2.height / 2, { steps: 8 });
  await page.mouse.up();
  const diagDrag = await page.evaluate(() => ({
    start: document.querySelector("td.cell[data-row='4'][data-col='0']").classList.contains("filled"),
    mid: document.querySelector("td.cell[data-row='5'][data-col='1']").classList.contains("filled"),
    end: document.querySelector("td.cell[data-row='6'][data-col='2']").classList.contains("filled"),
    rowNeighbor: document.querySelector("td.cell[data-row='4'][data-col='1']").classList.contains("filled"),
    colNeighbor: document.querySelector("td.cell[data-row='5'][data-col='0']").classList.contains("filled"),
  }));
  await assert(
    "diagonal drag does not fill off-axis cells (only start may fill)",
    diagDrag.start === true &&
      diagDrag.mid === false &&
      diagDrag.end === false &&
      diagDrag.rowNeighbor === false &&
      diagDrag.colNeighbor === false,
    JSON.stringify(diagDrag)
  );

  // Undo: kéo một hàng 3 ô → Undo → cả stroke về trống; nút disabled khi hết stack.
  await page.click("#btnModePaint");
  const u0 = await page.locator("td.cell[data-row='8'][data-col='0']").boundingBox();
  const u1 = await page.locator("td.cell[data-row='8'][data-col='1']").boundingBox();
  const u2 = await page.locator("td.cell[data-row='8'][data-col='2']").boundingBox();
  // clear row 8 first via erase drag
  await page.click("#btnModeErase");
  await page.mouse.move(u0.x + u0.width / 2, u0.y + u0.height / 2);
  await page.mouse.down();
  await page.mouse.move(u2.x + u2.width / 2, u2.y + u2.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.click("#btnModePaint");
  await page.mouse.move(u0.x + u0.width / 2, u0.y + u0.height / 2);
  await page.mouse.down();
  await page.mouse.move(u1.x + u1.width / 2, u1.y + u1.height / 2, { steps: 4 });
  await page.mouse.move(u2.x + u2.width / 2, u2.y + u2.height / 2, { steps: 4 });
  await page.mouse.up();
  const beforeUndo = await page.evaluate(() => ({
    filled: [0, 1, 2].every((c) =>
      document.querySelector(`td.cell[data-row='8'][data-col='${c}']`).classList.contains("filled")
    ),
    depth: window.__nonogramTest.getUndoDepth(),
    undoEnabled: !document.getElementById("btnUndo").disabled,
  }));
  await assert(
    "undo setup: row stroke filled and undo enabled",
    beforeUndo.filled && beforeUndo.depth >= 1 && beforeUndo.undoEnabled,
    JSON.stringify(beforeUndo)
  );
  await page.click("#btnUndo");
  const afterUndo = await page.evaluate(() => ({
    anyFilled: [0, 1, 2].some((c) =>
      document.querySelector(`td.cell[data-row='8'][data-col='${c}']`).classList.contains("filled")
    ),
    depth: window.__nonogramTest.getUndoDepth(),
  }));
  await assert(
    "undo restores the latest drag stroke (row 8 cells empty again)",
    afterUndo.anyFilled === false,
    JSON.stringify(afterUndo)
  );

  // Không scroll trang trên màn chơi (15×15).
  const noScrollEasy = await page.evaluate(() => {
    const app = document.getElementById("app");
    const body = document.body;
    return {
      bodyOverflowHidden: getComputedStyle(body).overflow === "hidden" || body.classList.contains("game-lock"),
      appNoPageScroll: app.scrollHeight <= app.clientHeight + 2,
      wrapOverflow: getComputedStyle(document.getElementById("boardWrap")).overflow,
    };
  });
  await assert(
    "easy game fits one screen without page scroll",
    noScrollEasy.bodyOverflowHidden && noScrollEasy.appNoPageScroll,
    JSON.stringify(noScrollEasy)
  );

  // Clue lock (khoanh đỏ): prefix fill không ✕ → không xanh; có ✕ khóa → xanh số đầu.
  // Tránh hàng clues[0]===clues[last]: 1 run khóa có thể “xanh” cả hai đầu (left+right scan).
  const progressRow = await page.evaluate(() => {
    const st = window.__nonogramTest.getState();
    for (let r = 0; r < st.size; r++) {
      const clues = st.rowClues[r];
      if (
        clues &&
        clues.length >= 2 &&
        clues[0] > 0 &&
        clues[0] !== clues[clues.length - 1]
      ) {
        return r;
      }
    }
    for (let r = 0; r < st.size; r++) {
      const clues = st.rowClues[r];
      if (clues && clues.length >= 2 && clues[0] > 0) return r;
    }
    return 0;
  });
  await page.evaluate((row) => {
    const st = window.__nonogramTest.getState();
    const F = window.__nonogramTest.CELL_FILL;
    const E = window.__nonogramTest.CELL_EMPTY;
    const len = st.rowClues[row][0];
    const line = Array(st.size).fill(E);
    for (let i = 0; i < len; i++) line[i] = F;
    window.__nonogramTest.setPlayerRowAndRender(row, line);
  }, progressRow);
  const unlockedUi = await page.evaluate((row) => {
    const th = document.querySelector('th.row-clue[data-row="' + row + '"]');
    return {
      hits: th ? Array.from(th.querySelectorAll(".clue-num")).map((s) => s.classList.contains("clue-hit")) : [],
      lineDone: !!th && th.classList.contains("line-done"),
    };
  }, progressRow);
  await assert(
    "clue lock: unlocked prefix fill (no X) does NOT green first clue",
    unlockedUi.hits.every((h) => h === false) && unlockedUi.lineDone === false,
    JSON.stringify(unlockedUi)
  );

  await page.evaluate((row) => {
    const st = window.__nonogramTest.getState();
    const F = window.__nonogramTest.CELL_FILL;
    const M = window.__nonogramTest.CELL_MARK;
    const E = window.__nonogramTest.CELL_EMPTY;
    const len = st.rowClues[row][0];
    const line = Array(st.size).fill(E);
    for (let i = 0; i < len; i++) line[i] = F;
    if (len < st.size) line[len] = M;
    window.__nonogramTest.setPlayerRowAndRender(row, line);
  }, progressRow);
  const lockedUi = await page.evaluate((row) => {
    const th = document.querySelector('th.row-clue[data-row="' + row + '"]');
    const st = window.__nonogramTest.getState();
    return {
      hits: th ? Array.from(th.querySelectorAll(".clue-num")).map((s) => s.classList.contains("clue-hit")) : [],
      lineDone: !!th && th.classList.contains("line-done"),
      flags: window.__nonogramTest.clueProgressFlags(st.player[row], st.rowClues[row]),
    };
  }, progressRow);
  await assert(
    "clue lock: first clue greens only when run sealed by edge+X",
    lockedUi.flags[0] === true &&
      lockedUi.hits[0] === true &&
      lockedUi.hits.slice(1).every((h) => h === false) &&
      lockedUi.lineDone === false,
    JSON.stringify(lockedUi)
  );

  // bug2 (ảnh): cột 2-2-11 chỉ có run khóa 2 + 11 → số 2 giữa không xanh.
  const bug2Flags = await page.evaluate(() => {
    const F = window.__nonogramTest.CELL_FILL;
    const M = window.__nonogramTest.CELL_MARK;
    const line = [];
    line.push(M, M, M, F, F, M, M);
    for (let i = 0; i < 11; i++) line.push(F);
    line.push(M, 0);
    while (line.length < 20) line.push(0);
    return window.__nonogramTest.clueProgressFlags(line, [2, 2, 11]);
  });
  await assert(
    "bug2 UI: clues 2-2-11 with locked runs 2+11 → middle 2 stays dark",
    bug2Flags[0] === true && bug2Flags[1] === false && bug2Flags[2] === true,
    JSON.stringify(bug2Flags)
  );

  // Highlight hàng khi pattern tô khớp toàn bộ clue (không cần đúng solution).
  await page.evaluate((r) => window.__nonogramTest.fillRowToMatchClues(r), progressRow);
  const rowHighlight = await page.evaluate((row) => {
    const th = document.querySelector('th.row-clue[data-row="' + row + '"]');
    const cell = document.querySelector('td.cell[data-row="' + row + '"][data-col="0"]');
    const hits = th ? Array.from(th.querySelectorAll(".clue-num")).map((s) => s.classList.contains("clue-hit")) : [];
    return {
      clueDone: th && th.classList.contains("line-done"),
      cellDone: cell && cell.classList.contains("line-done-row"),
      matches: window.__nonogramTest.rowMatchesClues(row),
      allNumsHit: hits.length > 0 && hits.every(Boolean),
    };
  }, progressRow);
  await assert(
    "row matching its clue numbers gets light highlight + all clue nums green",
    rowHighlight.matches && rowHighlight.clueDone && rowHighlight.cellDone && rowHighlight.allNumsHit,
    JSON.stringify(rowHighlight)
  );

  await page.click("#btnBackToSelect");
  await startFresh(page, "hard");
  cellCount = await page.evaluate(() => document.querySelectorAll("td.cell").length);
  await assert("hard starts 20×20", cellCount === 400, `cells=${cellCount}`);

  const hardPuzzleStats = await page.evaluate(() => {
    const st = window.__nonogramTest.getState();
    let filled = 0;
    for (let r = 0; r < st.size; r++) for (let c = 0; c < st.size; c++) if (st.solution[r][c] === 1) filled++;
    const dens = filled / (st.size * st.size);
    const avg = window.__nonogramTest.averageClueCount(st.solution);
    const cfg = window.__nonogramTest.DIFFICULTIES.hard;
    return { dens, avg, fillRatio: cfg.fillRatio, minAvgClues: cfg.minAvgClues };
  });
  await assert(
    "hard puzzle has elevated density and richer clues vs old easy blobs",
    hardPuzzleStats.dens >= hardPuzzleStats.fillRatio - 0.12 &&
      hardPuzzleStats.avg >= hardPuzzleStats.minAvgClues - 0.5,
    JSON.stringify(hardPuzzleStats)
  );

  const noScrollHard = await page.evaluate(() => {
    const app = document.getElementById("app");
    return app.scrollHeight <= app.clientHeight + 2;
  });
  await assert("hard 20×20 also fits without app scroll", noScrollHard);

  // Win path on easy
  await page.click("#btnBackToSelect");
  await startFresh(page, "easy");
  await page.evaluate(() => window.__nonogramTest.fillSolution());
  await page.waitForTimeout(50);
  const winVisible = await page.evaluate(
    () => !document.getElementById("winOverlay").classList.contains("hidden")
  );
  await assert("filling the full solution auto-wins", winVisible);

  await page.click("#btnBackFromWin");
  const backSelect = await page.evaluate(
    () => !document.getElementById("selectScreen").classList.contains("hidden")
  );
  await assert("back from win returns to select screen", backSelect);

  // Save / resume on hard (20×20) with v2 key
  await startFresh(page, "hard");
  await page.click("#btnModePaint");
  await page.click("td.cell[data-row='2'][data-col='2']");
  await page.waitForTimeout(50);
  const saveKey = await page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf("nonogram_save_") === 0) return k;
    }
    return null;
  });
  await assert(
    "save uses v2 key prefix (nonogram_save_v2_)",
    !!saveKey && saveKey.indexOf("nonogram_save_v2_") === 0,
    `key=${saveKey}`
  );
  await page.click("#btnBackToSelect");
  const badgeVisible = await page.evaluate(
    () => !document.querySelector('.diff-pick-btn[data-diff="hard"] .diff-pick-badge').classList.contains("hidden")
  );
  await assert("in-progress badge shows after leaving a started hard game", badgeVisible);
  await page.click('.diff-pick-btn[data-diff="hard"]');
  await page.waitForTimeout(40);
  await page.click("#btnContinueSaved");
  await page.waitForTimeout(40);
  const resumedFilled = await page.evaluate(() =>
    document.querySelector("td.cell[data-row='2'][data-col='2']").classList.contains("filled")
  );
  const resumedCount = await page.evaluate(() => document.querySelectorAll("td.cell").length);
  await assert(
    "continue resumes painted cell on 20×20",
    resumedFilled && resumedCount === 400,
    `filled=${resumedFilled} cells=${resumedCount}`
  );

  const hubHref = await page.getAttribute("a.link-back", "href");
  await assert("select screen links back to hub ../", hubHref === "../", `href=${hubHref}`);

  await browser.close();
  console.log("");
  console.log(`TOTAL: ${pass} passed, ${fail} failed`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
