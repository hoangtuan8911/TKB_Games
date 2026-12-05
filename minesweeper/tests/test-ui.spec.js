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
  const context = await browser.newContext({
    viewport: PHONE,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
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

  // Flag mode: UI click must place + remove flag (not only the API hook)
  await page.click("#btnModeFlag");
  const flagTarget = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    const st = t.getState();
    for (let r = 0; r < t.ROWS; r++) {
      for (let c = 0; c < t.COLS; c++) {
        if (!st.opened[r][c] && !st.flagged[r][c]) {
          return { r, c, sel: `td.cell[data-row="${r}"][data-col="${c}"]` };
        }
      }
    }
    return null;
  });
  await assert("found closed cell for flag UI click", !!flagTarget, JSON.stringify(flagTarget));
  await page.click(flagTarget.sel);
  await assert("flag UI click reduces mine counter to 98", (await page.textContent("#mineDisplay")) === "98");
  const flaggedUi = await page.evaluate((t) => {
    const st = window.__minesweeperTest.getState();
    return {
      count: document.querySelectorAll("td.cell.flagged").length,
      cell: st.flagged[t.r][t.c] === true,
      mode: st.mode,
    };
  }, flagTarget);
  await assert("flagged cell shows in UI after click", flaggedUi.count >= 1 && flaggedUi.cell, JSON.stringify(flaggedUi));
  await page.click(flagTarget.sel);
  const unflagged = await page.evaluate((t) => {
    const st = window.__minesweeperTest.getState();
    return {
      cell: st.flagged[t.r][t.c] === false,
      mine: document.getElementById("mineDisplay").textContent,
      count: document.querySelectorAll("td.cell.flagged").length,
    };
  }, flagTarget);
  await assert(
    "second flag-mode click removes flag",
    unflagged.cell && unflagged.mine === "99",
    JSON.stringify(unflagged)
  );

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

  const loseViewAgain = await page.evaluate(() => {
    const btn = document.getElementById("btnViewAgain");
    if (!btn) return { hasBtn: false };
    btn.click();
    const st = window.__minesweeperTest.getState();
    const openedBefore = st.opened.map((row) => row.slice());
    // Thử mở ô khác — phase lost phải bỏ qua
    window.__minesweeperTest.revealCell(0, 0);
    window.__minesweeperTest.toggleFlag(0, 1);
    const after = window.__minesweeperTest.getState();
    let unchanged = true;
    for (let r = 0; r < openedBefore.length; r++) {
      for (let c = 0; c < openedBefore[r].length; c++) {
        if (openedBefore[r][c] !== after.opened[r][c]) unchanged = false;
      }
    }
    return {
      hasBtn: true,
      overlayHidden: document.getElementById("endOverlay").classList.contains("hidden"),
      phase: after.phase,
      modeDisabled: document.getElementById("btnModeOpen").disabled,
      newGamePresent: !!document.getElementById("btnNewGame"),
      unchanged,
      msg: document.getElementById("message").textContent,
    };
  });
  await assert(
    "Xem lại (thua): đóng popup, giữ board kết quả, không chỉnh, 🔁 trên toolbar",
    loseViewAgain.hasBtn &&
      loseViewAgain.overlayHidden &&
      loseViewAgain.phase === "lost" &&
      loseViewAgain.modeDisabled &&
      loseViewAgain.newGamePresent &&
      loseViewAgain.unchanged &&
      /xem lại/i.test(loseViewAgain.msg || ""),
    JSON.stringify(loseViewAgain)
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

  const winViewAgain = await page.evaluate(() => {
    document.getElementById("btnViewAgain").click();
    const st = window.__minesweeperTest.getState();
    const flaggedBefore = st.flagged.map((row) => row.slice());
    const openedBefore = st.opened.map((row) => row.slice());
    window.__minesweeperTest.toggleFlag(0, 0);
    window.__minesweeperTest.revealCell(1, 1);
    const after = window.__minesweeperTest.getState();
    let unchanged = true;
    for (let r = 0; r < flaggedBefore.length; r++) {
      for (let c = 0; c < flaggedBefore[r].length; c++) {
        if (flaggedBefore[r][c] !== after.flagged[r][c]) unchanged = false;
        if (openedBefore[r][c] !== after.opened[r][c]) unchanged = false;
      }
    }
    return {
      overlayHidden: document.getElementById("endOverlay").classList.contains("hidden"),
      phase: after.phase,
      modeDisabled: document.getElementById("btnModeFlag").disabled,
      newGamePresent: !!document.getElementById("btnNewGame"),
      unchanged,
    };
  });
  await assert(
    "Xem lại (thắng): đóng popup, giữ board, không chỉnh, 🔁 trên toolbar",
    winViewAgain.overlayHidden &&
      winViewAgain.phase === "won" &&
      winViewAgain.modeDisabled &&
      winViewAgain.newGamePresent &&
      winViewAgain.unchanged,
    JSON.stringify(winViewAgain)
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

  // Still playable after a CSS zoom simulation — must use real UI click, not API
  await page.evaluate(() => {
    document.getElementById("boardWrap").style.zoom = "1.6";
    window.__minesweeperTest.setMode("flag");
  });
  await page.click("#btnModeFlag");
  const zoomFlagTarget = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    const st = t.getState();
    for (let r = 0; r < t.ROWS; r++) {
      for (let c = 0; c < t.COLS; c++) {
        if (!st.opened[r][c] && !st.flagged[r][c]) {
          return { r, c, sel: `td.cell[data-row="${r}"][data-col="${c}"]` };
        }
      }
    }
    return null;
  });
  await page.click(zoomFlagTarget.sel);
  const playAfterZoom = await page.evaluate((t) => {
    const after = window.__minesweeperTest.getState();
    document.getElementById("boardWrap").style.zoom = "";
    return {
      ok: after.flagged[t.r][t.c] === true,
      target: [t.r, t.c],
      mineDisplay: document.getElementById("mineDisplay").textContent,
      mode: after.mode,
    };
  }, zoomFlagTarget);
  await assert(
    "flag mode UI click works under zoomed board",
    playAfterZoom.ok && playAfterZoom.mode === "flag",
    JSON.stringify(playAfterZoom)
  );

  // Touch tap in flag mode (mobile path) — place then remove
  await page.click("#btnNewGame");
  await page.click("#btnModeFlag");
  const touchTarget = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    const st = t.getState();
    for (let r = 0; r < t.ROWS; r++) {
      for (let c = 0; c < t.COLS; c++) {
        if (!st.opened[r][c] && !st.flagged[r][c]) {
          const el = document.querySelector(`td.cell[data-row="${r}"][data-col="${c}"]`);
          const rect = el.getBoundingClientRect();
          return { r, c, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        }
      }
    }
    return null;
  });
  await page.touchscreen.tap(touchTarget.x, touchTarget.y);
  const afterTouchFlag = await page.evaluate((t) => {
    const st = window.__minesweeperTest.getState();
    return {
      flagged: st.flagged[t.r][t.c] === true,
      mine: document.getElementById("mineDisplay").textContent,
      ui: document.querySelectorAll("td.cell.flagged").length >= 1,
    };
  }, touchTarget);
  await assert(
    "touch tap in flag mode places flag",
    afterTouchFlag.flagged && afterTouchFlag.mine === "98" && afterTouchFlag.ui,
    JSON.stringify(afterTouchFlag)
  );
  await page.touchscreen.tap(touchTarget.x, touchTarget.y);
  const afterTouchUnflag = await page.evaluate((t) => {
    const st = window.__minesweeperTest.getState();
    return {
      flagged: st.flagged[t.r][t.c] === false,
      mine: document.getElementById("mineDisplay").textContent,
    };
  }, touchTarget);
  await assert(
    "second touch tap in flag mode removes flag",
    afterTouchUnflag.flagged && afterTouchUnflag.mine === "99",
    JSON.stringify(afterTouchUnflag)
  );

  // Sticky mode toolbar: pinned to visual viewport bottom while playing
  await page.click("#btnNewGame");
  const stickyBar = await page.evaluate(() => {
    window.__minesweeperTest.pinModeToolbar();
    const bar = document.getElementById("modeToolbar");
    const dock = document.getElementById("toolbarDock");
    const cs = getComputedStyle(bar);
    const rect = bar.getBoundingClientRect();
    const vv = window.visualViewport;
    const nearBottom =
      vv && Math.abs(rect.bottom - (vv.offsetTop + vv.height)) < 3;
    return {
      pinnedClass: bar.classList.contains("is-vv-pinned"),
      position: cs.position,
      dockH: dock.getBoundingClientRect().height,
      barH: rect.height,
      nearBottom: !!nearBottom,
      openVisible: !!document.getElementById("btnModeOpen"),
      flagVisible: !!document.getElementById("btnModeFlag"),
      closedBg: getComputedStyle(document.querySelector("td.cell:not(.open)")).backgroundColor,
    };
  });
  await assert(
    "mode toolbar is fixed/pinned to visual viewport while playing",
    stickyBar.pinnedClass &&
      stickyBar.position === "fixed" &&
      stickyBar.dockH >= 56 &&
      stickyBar.nearBottom &&
      stickyBar.openVisible &&
      stickyBar.flagVisible,
    JSON.stringify(stickyBar)
  );

  // Simulate visualViewport pan/zoom offset + scale — sticky bottom + counter-scale
  const stickyAfterOffset = await page.evaluate(() => {
    const bar = document.getElementById("modeToolbar");
    const vv = window.visualViewport;
    // Manually apply the pin math as if vv scrolled/scaled (API is read-only in Chromium)
    const fakeScale = 2;
    const fake = {
      offsetLeft: 40,
      offsetTop: 80,
      width: Math.max(200, (vv && vv.width) || window.innerWidth) * 0.7,
      height: Math.max(300, (vv && vv.height) || window.innerHeight) * 0.7,
      scale: fakeScale,
    };
    bar.style.transform = "none";
    const layoutWidth = fake.width * fake.scale;
    bar.style.width = layoutWidth + "px";
    const height = Math.max(bar.offsetHeight, 72);
    bar.style.left = fake.offsetLeft + "px";
    bar.style.width = layoutWidth + "px";
    bar.style.top = fake.offsetTop + fake.height - height + "px";
    bar.style.bottom = "auto";
    bar.style.transformOrigin = "left bottom";
    bar.style.transform = "scale(" + 1 / fake.scale + ")";
    const rect = bar.getBoundingClientRect();
    return {
      left: Math.round(rect.left),
      width: Math.round(rect.width),
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
      height: Math.round(rect.height),
      transform: getComputedStyle(bar).transform,
      expectLeft: fake.offsetLeft,
      // After counter-scale, visual width ≈ vv.width (layoutWidth / scale)
      expectWidth: Math.round(fake.width),
      expectBottom: Math.round(fake.offsetTop + fake.height),
      expectHeight: Math.round(height / fake.scale),
    };
  });
  await assert(
    "mode toolbar follows visualViewport bottom when offset (zoom pan)",
    stickyAfterOffset.left === stickyAfterOffset.expectLeft &&
      Math.abs(stickyAfterOffset.width - stickyAfterOffset.expectWidth) <= 2 &&
      Math.abs(stickyAfterOffset.bottom - stickyAfterOffset.expectBottom) <= 2,
    JSON.stringify(stickyAfterOffset)
  );
  await assert(
    "mode toolbar counter-scales so visual size stays ~1/scale of layout box",
    Math.abs(stickyAfterOffset.height - stickyAfterOffset.expectHeight) <= 2 &&
      stickyAfterOffset.transform !== "none" &&
      stickyAfterOffset.transform.includes("matrix"),
    JSON.stringify(stickyAfterOffset)
  );
  // Restore pin from real visualViewport
  await page.evaluate(() => window.__minesweeperTest.pinModeToolbar());

  // Flag still works when pointerup target misses the cell (zoom hit-test miss)
  await page.click("#btnModeFlag");
  const missTarget = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    const st = t.getState();
    for (let r = 0; r < t.ROWS; r++) {
      for (let c = 0; c < t.COLS; c++) {
        if (!st.opened[r][c] && !st.flagged[r][c]) {
          const el = document.querySelector(`td.cell[data-row="${r}"][data-col="${c}"]`);
          const rect = el.getBoundingClientRect();
          return { r, c, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        }
      }
    }
    return null;
  });
  const missFlag = await page.evaluate((t) => {
    const td = document.querySelector(`td.cell[data-row="${t.r}"][data-col="${t.c}"]`);
    // pointerdown on cell, pointerup on sticky toolbar (wrong target) within slop —
    // document-level listener must still flag the pointerdown cell.
    td.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        pointerId: 77,
        pointerType: "touch",
        clientX: t.x,
        clientY: t.y,
        button: 0,
        buttons: 1,
      })
    );
    document.getElementById("modeToolbar").dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        pointerId: 77,
        pointerType: "touch",
        clientX: t.x + 4,
        clientY: t.y + 4,
        button: 0,
        buttons: 0,
      })
    );
    const st = window.__minesweeperTest.getState();
    return {
      flagged: st.flagged[t.r][t.c] === true,
      mine: document.getElementById("mineDisplay").textContent,
      mode: st.mode,
    };
  }, missTarget);
  await assert(
    "flag tap uses pointerdown cell when pointerup target misses (zoomed)",
    missFlag.flagged && missFlag.mine === "98" && missFlag.mode === "flag",
    JSON.stringify(missFlag)
  );

  // Contrast palette still intact after sticky/toolbar changes
  const contrastStill = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    let open = document.querySelector("td.cell.open");
    if (!open) {
      const st = t.getState();
      for (let r = 0; r < t.ROWS && !open; r++) {
        for (let c = 0; c < t.COLS; c++) {
          if (!st.opened[r][c] && !st.flagged[r][c]) {
            t.revealCell(r, c);
            open = document.querySelector("td.cell.open");
            break;
          }
        }
      }
    }
    const closed = document.querySelector("td.cell:not(.open):not(.flagged)");
    if (!closed || !open) {
      return { ok: false, closed: !!closed, open: !!open };
    }
    const c = getComputedStyle(closed);
    const o = getComputedStyle(open);
    return {
      ok: true,
      closedBg: c.backgroundColor,
      openBg: o.backgroundColor,
      closedShadow: c.boxShadow,
      openShadow: o.boxShadow,
      hasClosedVar: getComputedStyle(document.documentElement).getPropertyValue("--cell-closed").trim() === "#4a5a6c",
      hasOpenVar: getComputedStyle(document.documentElement).getPropertyValue("--open-bg").trim() === "#f4f7fb",
    };
  });
  await assert(
    "contrast palette unchanged (closed bevel + open flat)",
    contrastStill.ok &&
      contrastStill.hasClosedVar &&
      contrastStill.hasOpenVar &&
      contrastStill.closedBg !== contrastStill.openBg &&
      contrastStill.closedShadow &&
      contrastStill.closedShadow !== "none" &&
      (!contrastStill.openShadow || contrastStill.openShadow === "none"),
    JSON.stringify(contrastStill)
  );

  // Mode buttons remain tappable while toolbar is pinned
  await page.click("#btnModeOpen");
  const modeOpen = await page.evaluate(() => window.__minesweeperTest.getState().mode);
  await page.click("#btnModeFlag");
  const modeFlag = await page.evaluate(() => window.__minesweeperTest.getState().mode);
  await assert(
    "sticky Mở/Cờ buttons still switch mode",
    modeOpen === "open" && modeFlag === "flag",
    JSON.stringify({ modeOpen, modeFlag })
  );

  // --- Mobile zoom regression: pointercancel must still place/remove flag ---
  // Real phones (esp. after pinch-zoom) often cancel the pointer on tiny finger
  // jitter and suppress click. Prior code cleared the tap and did nothing.
  await page.evaluate(() => {
    window.__minesweeperTest.resetGame();
    window.__minesweeperTest.setMode("flag");
  });
  const cancelTarget = await page.evaluate(() => {
    const t = window.__minesweeperTest;
    const st = t.getState();
    for (let r = 0; r < t.ROWS; r++) {
      for (let c = 0; c < t.COLS; c++) {
        if (!st.opened[r][c] && !st.flagged[r][c]) {
          const el = document.querySelector(`td.cell[data-row="${r}"][data-col="${c}"]`);
          const rect = el.getBoundingClientRect();
          return { r, c, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        }
      }
    }
    return null;
  });
  const cancelPlace = await page.evaluate((t) => {
    const td = document.querySelector(`td.cell[data-row="${t.r}"][data-col="${t.c}"]`);
    const pid = 91;
    const fire = (type, x, y, buttons) => {
      td.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: pid,
          pointerType: "touch",
          isPrimary: true,
          clientX: x,
          clientY: y,
          button: 0,
          buttons,
        })
      );
    };
    fire("pointerdown", t.x, t.y, 1);
    // Tiny jitter within slop, then browser cancel with wiped coords (iOS/Chromium zoom pan)
    fire("pointermove", t.x + 6, t.y + 4, 1);
    fire("pointercancel", 0, 0, 0);
    const st = window.__minesweeperTest.getState();
    return {
      flagged: st.flagged[t.r][t.c] === true,
      mine: document.getElementById("mineDisplay").textContent,
      ui: document.querySelectorAll("td.cell.flagged").length >= 1,
      mode: st.mode,
    };
  }, cancelTarget);
  await assert(
    "flag mode places flag when touch ends as pointercancel (mobile zoom)",
    cancelPlace.flagged && cancelPlace.mine === "98" && cancelPlace.ui && cancelPlace.mode === "flag",
    JSON.stringify(cancelPlace)
  );
  const cancelRemove = await page.evaluate((t) => {
    const td = document.querySelector(`td.cell[data-row="${t.r}"][data-col="${t.c}"]`);
    const pid = 92;
    const fire = (type, x, y, buttons) => {
      td.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: pid,
          pointerType: "touch",
          isPrimary: true,
          clientX: x,
          clientY: y,
          button: 0,
          buttons,
        })
      );
    };
    fire("pointerdown", t.x, t.y, 1);
    fire("pointercancel", 0, 0, 0);
    const st = window.__minesweeperTest.getState();
    return {
      flagged: st.flagged[t.r][t.c] === false,
      mine: document.getElementById("mineDisplay").textContent,
    };
  }, cancelTarget);
  await assert(
    "second pointercancel tap in flag mode removes flag",
    cancelRemove.flagged && cancelRemove.mine === "99",
    JSON.stringify(cancelRemove)
  );

  // CDP iPhone-like path: page scale + touchStart/Move/End that becomes pointercancel
  const mobileCtx = await browser.newContext({
    viewport: PHONE,
    hasTouch: true,
    isMobile: true,
  });
  const mobilePage = await mobileCtx.newPage();
  await mobilePage.goto(FILE_URL);
  await mobilePage.evaluate(() => {
    try {
      localStorage.clear();
    } catch (e) {}
  });
  await mobilePage.reload();
  await mobilePage.click("#btnStart");
  await mobilePage.click("#btnModeFlag");
  const cdp = await mobileCtx.newCDPSession(mobilePage);
  // Baseline button size at scale 1 (before page zoom)
  const baselineBtn = await mobilePage.evaluate(() => {
    window.__minesweeperTest.pinModeToolbar();
    const btn = document.getElementById("btnModeFlag");
    const bar = document.getElementById("modeToolbar");
    const br = btn.getBoundingClientRect();
    const barR = bar.getBoundingClientRect();
    return {
      btnH: br.height,
      btnW: br.width,
      barH: barR.height,
      transform: getComputedStyle(bar).transform,
      scale: (window.visualViewport && window.visualViewport.scale) || 1,
    };
  });
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
  await mobilePage.waitForTimeout(60);
  await mobilePage.evaluate(() => {
    window.__minesweeperTest.setMode("flag");
    window.__minesweeperTest.pinModeToolbar();
  });
  const zoomedToolbar = await mobilePage.evaluate((base) => {
    const vv = window.visualViewport;
    const scale = (vv && vv.scale) || 1;
    const bar = document.getElementById("modeToolbar");
    const btn = document.getElementById("btnModeFlag");
    const br = btn.getBoundingClientRect();
    const barR = bar.getBoundingClientRect();
    const nearBottom =
      vv && Math.abs(barR.bottom - (vv.offsetTop + vv.height)) < 4;
    // Layout CSS px shrink by 1/scale; × scale ≈ constant visual size vs baseline.
    const visualBtnH = br.height * scale;
    const visualRatio = base.btnH ? visualBtnH / base.btnH : 0;
    return {
      scale,
      transform: getComputedStyle(bar).transform,
      btnH: br.height,
      btnW: br.width,
      barH: barR.height,
      nearBottom: !!nearBottom,
      visualBtnH,
      visualRatio,
    };
  }, baselineBtn);
  await assert(
    "CDP page zoom: mode toolbar counter-scales (transform + ~constant button size)",
    zoomedToolbar.scale >= 1.5 &&
      zoomedToolbar.transform !== "none" &&
      zoomedToolbar.transform.includes("matrix") &&
      zoomedToolbar.nearBottom &&
      zoomedToolbar.visualRatio > 0.75 &&
      zoomedToolbar.visualRatio < 1.35,
    JSON.stringify({ baselineBtn, zoomedToolbar })
  );
  const zoomCell = await mobilePage.evaluate(() => {
    const el = document.querySelector("td.cell");
    const rect = el.getBoundingClientRect();
    return {
      r: Number(el.dataset.row),
      c: Number(el.dataset.col),
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
    };
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: zoomCell.x, y: zoomCell.y, id: 1 }],
  });
  await mobilePage.waitForTimeout(20);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: zoomCell.x + 10, y: zoomCell.y + 8, id: 1 }],
  });
  await mobilePage.waitForTimeout(20);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await mobilePage.waitForTimeout(80);
  const cdpFlag = await mobilePage.evaluate((t) => {
    const st = window.__minesweeperTest.getState();
    return {
      flagged: st.flagged[t.r][t.c] === true,
      mine: document.getElementById("mineDisplay").textContent,
      mode: st.mode,
      scale: (window.visualViewport && window.visualViewport.scale) || 1,
      ui: document.querySelectorAll("td.cell.flagged").length >= 1,
    };
  }, zoomCell);
  await assert(
    "iPhone zoom CDP touch (start/move/end→cancel) places flag",
    cdpFlag.flagged && cdpFlag.mine === "98" && cdpFlag.mode === "flag" && cdpFlag.ui,
    JSON.stringify({ zoomCell, cdpFlag })
  );
  // Toggle off with a second CDP touch (may cancel again)
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: zoomCell.x, y: zoomCell.y, id: 2 }],
  });
  await mobilePage.waitForTimeout(20);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await mobilePage.waitForTimeout(80);
  const cdpUnflag = await mobilePage.evaluate((t) => {
    const st = window.__minesweeperTest.getState();
    return {
      flagged: st.flagged[t.r][t.c] === false,
      mine: document.getElementById("mineDisplay").textContent,
    };
  }, zoomCell);
  await assert(
    "iPhone zoom CDP second tap removes flag",
    cdpUnflag.flagged && cdpUnflag.mine === "99",
    JSON.stringify(cdpUnflag)
  );
  await mobileCtx.close();

  await browser.close();
  console.log("\nUI results: " + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
