/**
 * Playwright UI tests for minesweeper/index.html (file://).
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

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: PHONE });
  await page.goto(FILE_URL);

  await page.evaluate(() => {
    try {
      localStorage.clear();
    } catch (e) {}
  });
  await page.reload();

  const homeVisible = await page.evaluate(
    () => !document.getElementById("homeScreen").classList.contains("hidden")
  );
  await assert("loads on Minesweeper home screen", homeVisible);

  const title = await page.title();
  await assert("document title is Minesweeper", title === "Minesweeper", title);

  const brand = await page.evaluate(() => document.querySelector(".brand-name")?.textContent?.trim());
  await assert("shows TaKebong brand", brand === "TaKebong", brand);

  const hubHref = await page.evaluate(() => document.querySelector("a.link-back")?.getAttribute("href"));
  await assert("hub link points to ../", hubHref === "../", hubHref);

  await page.click("#btnHelpHome");
  const helpOpen = await page.evaluate(
    () => !document.getElementById("helpOverlay").classList.contains("hidden")
  );
  await assert("Hướng dẫn opens popup", helpOpen);
  await page.click("#btnCloseHelp");

  // Ctrl+Alt+T source viewer
  await page.keyboard.down("Control");
  await page.keyboard.down("Alt");
  await page.keyboard.press("KeyT");
  await page.keyboard.up("Alt");
  await page.keyboard.up("Control");
  const sourceOpen = await page.evaluate(
    () => !document.getElementById("sourceOverlay").classList.contains("hidden")
  );
  await assert("Ctrl+Alt+T opens source popup", sourceOpen);
  await page.click("#btnCloseSource");

  await page.click("#btnStart");
  await page.waitForTimeout(60);

  const dims = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    const cells = document.querySelectorAll("td.cell").length;
    return { rows: t.ROWS, cols: t.COLS, mines: t.MINES, cells };
  });
  await assert(
    "board is 16×30 with 99 mines config",
    dims.rows === 16 && dims.cols === 30 && dims.mines === 99 && dims.cells === 480,
    JSON.stringify(dims)
  );
  await assert("timer starts at 00:00", (await page.textContent("#timerDisplay")) === "00:00");
  await assert("mine counter starts at 99", (await page.textContent("#mineDisplay")) === "99");

  // First-click safe: open a cell via test hook after ensuring placement excludes it
  const firstSafe = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    t.revealCell(7, 14);
    const st = t.getState();
    return {
      phase: st.phase,
      placed: st.placed,
      opened: st.opened[7][14],
      isMine: st.mines[7][14],
      mineCount: st.mines.flat().filter(Boolean).length,
      neighborMine: t.neighbors(7, 14).some(([r, c]) => st.mines[r][c]),
    };
  });
  await assert(
    "first click is safe and places 99 mines",
    firstSafe.opened && !firstSafe.isMine && !firstSafe.neighborMine && firstSafe.mineCount === 99,
    JSON.stringify(firstSafe)
  );
  await page.waitForTimeout(1100);
  await assert(
    "timer runs after first open",
    (await page.textContent("#timerDisplay")) !== "00:00"
  );

  // Flag mode toggles flag + counter
  await page.click("#btnModeFlag");
  await page.evaluate(() => {
    const t = window.__minesweeperTest;
    // Find a closed unflagged cell
    const st = t.getState();
    for (let r = 0; r < t.ROWS; r++) {
      for (let c = 0; c < t.COLS; c++) {
        if (!st.opened[r][c] && !st.flagged[r][c]) {
          t.toggleFlag(r, c);
          return;
        }
      }
    }
  });
  await assert("flag reduces mine counter to 98", (await page.textContent("#mineDisplay")) === "98");
  const flaggedUi = await page.evaluate(() => document.querySelectorAll("td.cell.flagged").length >= 1);
  await assert("flagged cell shows in UI", flaggedUi);

  // Chord: seed a tiny local pattern
  const chordResult = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    // Mine only at (1,1); open (0,0) which will be number 1; flag (1,1); chord (0,0)
    t.seedBoard([[1, 1]], null);
    const st = t.getState();
    // Manually open (0,0)
    st.opened[0][0] = true;
    t.toggleFlag(1, 1);
    t.chordAt(0, 0);
    const after = t.getState();
    // Neighbors of (0,0) except flagged mine should be opened
    const openedNeighbors = t
      .neighbors(0, 0)
      .filter(([r, c]) => !(r === 1 && c === 1))
      .every(([r, c]) => after.opened[r][c]);
    return {
      adj: after.adjacent[0][0],
      openedNeighbors,
      mineStillClosed: !after.opened[1][1],
      phase: after.phase,
    };
  });
  await assert(
    "chord opens remaining neighbors when flags match",
    chordResult.adj === 1 && chordResult.openedNeighbors && chordResult.mineStillClosed,
    JSON.stringify(chordResult)
  );

  // Lose: open a mine
  const lose = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    t.seedBoard([[2, 2]], null);
    t.revealCell(2, 2);
    const st = t.getState();
    return {
      phase: st.phase,
      overlay: !document.getElementById("endOverlay").classList.contains("hidden"),
      title: document.getElementById("endTitle").textContent,
      timerStopped: st.timerIntervalId == null,
    };
  });
  await assert(
    "hitting a mine loses and stops timer",
    lose.phase === "lost" && lose.overlay && /Thua/i.test(lose.title) && lose.timerStopped,
    JSON.stringify(lose)
  );

  // Win + best times persist
  const win = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    t.seedBoard([[15, 29]], null);
    const st0 = t.getState();
    st0.elapsedSec = 42;
    st0.timerStartMs = Date.now() - 42000;
    // Leave one safe cell closed, open the rest, then reveal last → real win path
    let last = null;
    for (let r = 0; r < t.ROWS; r++) {
      for (let c = 0; c < t.COLS; c++) {
        if (st0.mines[r][c]) continue;
        if (!last) {
          last = [r, c];
          continue;
        }
        st0.opened[r][c] = true;
      }
    }
    t.revealCell(last[0], last[1]);
    const after = t.getState();
    const best = t.loadBest();
    return {
      last,
      remaining: t.countSafeUnopened(),
      phase: after.phase,
      overlay: !document.getElementById("endOverlay").classList.contains("hidden"),
      title: document.getElementById("endTitle").textContent,
      timerStopped: after.timerIntervalId == null,
      best: best.map((x) => x.seconds),
    };
  });
  await assert(
    "win opens all safe cells, stops timer, stores best time",
    win.phase === "won" &&
      win.overlay &&
      /Thắng/i.test(win.title) &&
      win.timerStopped &&
      win.remaining === 0 &&
      win.best.includes(42),
    JSON.stringify(win)
  );

  await page.reload();
  const persisted = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    return t.loadBest().map((x) => x.seconds);
  });
  await assert("top times persist across reload", persisted.includes(42), JSON.stringify(persisted));

  // Home best list renders
  await page.click("#btnBackFromEnd").catch(() => {});
  const homeBest = await page.evaluate(() => {
    if (!document.getElementById("homeScreen").classList.contains("hidden")) {
      return document.getElementById("bestList").textContent;
    }
    window.__minesweeperTest.showHome();
    return document.getElementById("bestList").textContent;
  });
  await assert("home shows top time 00:42", /00:42/.test(homeBest), homeBest.replace(/\s+/g, " ").trim());

  // No difficulty picker
  const noDiff = await page.evaluate(() => document.querySelectorAll(".diff-pick-btn").length === 0);
  await assert("no Easy/Medium difficulty picker", noDiff);

  // Contrast + pinch-zoom affordances (method B)
  await page.evaluate(() => {
    const t = window.__minesweeperTest;
    t.showGame();
    t.revealCell(8, 15);
  });
  await page.waitForTimeout(40);
  const contrastZoom = await page.evaluate(() => {
    const closed = document.querySelector("td.cell:not(.open)");
    const open = document.querySelector("td.cell.open");
    const cs = (el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, boxShadow: s.boxShadow };
    };
    const vp = document.querySelector('meta[name="viewport"]')?.content || "";
    const body = getComputedStyle(document.body);
    const table = getComputedStyle(document.getElementById("boardTable"));
    const wrap = getComputedStyle(document.getElementById("boardWrap"));
    return {
      closed: closed ? cs(closed) : null,
      open: open ? cs(open) : null,
      viewport: vp,
      bodyTouch: body.touchAction,
      tableTouch: table.touchAction,
      wrapTouch: wrap.touchAction,
      wrapOverflow: wrap.overflow + "/" + wrap.overflowX + "/" + wrap.overflowY,
    };
  });
  const closedHasBevel =
    contrastZoom.closed &&
    contrastZoom.closed.boxShadow &&
    contrastZoom.closed.boxShadow !== "none";
  const openIsFlat =
    contrastZoom.open &&
    (!contrastZoom.open.boxShadow || contrastZoom.open.boxShadow === "none");
  const openDiffers =
    contrastZoom.closed &&
    contrastZoom.open &&
    contrastZoom.closed.bg !== contrastZoom.open.bg;
  await assert(
    "closed cells are beveled and darker than flat open cells",
    closedHasBevel && openIsFlat && openDiffers,
    JSON.stringify(contrastZoom)
  );
  const zoomOk =
    !/user-scalable\s*=\s*no/i.test(contrastZoom.viewport) &&
    !/maximum-scale\s*=\s*1(\.0)?\b/i.test(contrastZoom.viewport) &&
    contrastZoom.bodyTouch !== "none" &&
    contrastZoom.tableTouch !== "none";
  await assert(
    "viewport/touch-action allow pinch-zoom (no user-scalable=no / touch-action:none)",
    zoomOk,
    JSON.stringify({
      viewport: contrastZoom.viewport,
      bodyTouch: contrastZoom.bodyTouch,
      tableTouch: contrastZoom.tableTouch,
    })
  );

  // Still playable after a CSS zoom simulation on the board wrap
  const playAfterZoom = await page.evaluate(() => {
    const wrap = document.getElementById("boardWrap");
    wrap.style.zoom = "1.6";
    const t = window.__minesweeperTest;
    const st = t.getState();
    let target = null;
    for (let r = 0; r < t.ROWS && !target; r++) {
      for (let c = 0; c < t.COLS; c++) {
        if (!st.opened[r][c] && !st.flagged[r][c]) {
          target = [r, c];
          break;
        }
      }
    }
    if (!target) return { ok: false, reason: "no closed cell" };
    t.setMode("flag");
    t.toggleFlag(target[0], target[1]);
    const after = t.getState();
    wrap.style.zoom = "";
    return {
      ok: after.flagged[target[0]][target[1]] === true,
      target,
      mineDisplay: document.getElementById("mineDisplay").textContent,
    };
  });
  await assert(
    "flag mode still works under zoomed board",
    playAfterZoom.ok,
    JSON.stringify(playAfterZoom)
  );

  await browser.close();
  console.log("\nUI results: " + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
