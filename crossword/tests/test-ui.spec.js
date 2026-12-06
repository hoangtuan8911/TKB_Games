/**
 * Playwright UI smoke for Ô chữ (crossword keyword) v3 + 200 packs random.
 */
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const htmlPath = path.resolve(__dirname, "../index.html");
const fileUrl = "file://" + htmlPath;

let passed = 0;
let failed = 0;

async function assert(name, cond, detail) {
  if (cond) {
    passed++;
    console.log("  ✓ " + name);
  } else {
    failed++;
    console.log("  ✗ " + name + (detail != null ? " — " + detail : ""));
  }
}

/** Fill per-letter cells (spaces ignored); matches displayLetters length. */
async function fillCells(page, hostSelector, text) {
  await page.evaluate(
    ({ sel, t }) => {
      const host = document.querySelector(sel);
      window.__crosswordTest.fillLetterCells(host, t);
    },
    { sel: hostSelector, t: text }
  );
}

(async () => {
  console.log("Crossword UI tests (v3 + 200 packs)");
  if (!fs.existsSync(htmlPath)) {
    console.error("Missing " + htmlPath);
    process.exit(1);
  }
  const packsPath = path.resolve(__dirname, "../packs-data.js");
  if (!fs.existsSync(packsPath)) {
    console.error("Missing " + packsPath);
    process.exit(1);
  }

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto(fileUrl);
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const brand = await page.locator(".brand-name").first().textContent();
  await assert("shows TaKebong brand", (brand || "").trim() === "TaKebong", brand);

  const title = await page.title();
  await assert("page title mentions Ô chữ", /ô chữ/i.test(title), title);

  const bankInfo = await page.evaluate(() => {
    const t = window.__crosswordTest;
    return {
      count: t.PUZZLES.length,
      topics: new Set(t.PUZZLES.map((p) => p.title)).size,
      hasRandom: !!document.getElementById("btnRandomPlay"),
      stats: (document.getElementById("bankStats") || {}).textContent || ""
    };
  });
  await assert("bank ≥190 packs loaded", bankInfo.count >= 190, String(bankInfo.count));
  await assert("many topics ≥40", bankInfo.topics >= 40, String(bankInfo.topics));
  await assert("home has Chơi ngẫu nhiên", bankInfo.hasRandom);
  await assert("home stats mention ngân hàng", /ngân hàng/i.test(bankInfo.stats), bankInfo.stats);

  await page.click("#btnHelpHome");
  const helpOpen = !(await page.locator("#helpOverlay").evaluate((el) => el.classList.contains("hidden")));
  await assert("Hướng dẫn opens popup", helpOpen);
  const helpText = await page.locator("#helpOverlay").textContent();
  await assert("help mentions random / 20 id", /random|20 id/i.test(helpText || ""), helpText.slice(0, 120));
  await page.click("#btnCloseHelp");

  await page.keyboard.down("Control");
  await page.keyboard.down("Alt");
  await page.keyboard.press("t");
  await page.keyboard.up("Alt");
  await page.keyboard.up("Control");
  const sourceOpen = !(await page.locator("#sourceOverlay").evaluate((el) => el.classList.contains("hidden")));
  await assert("Ctrl+Alt+T opens source popup", sourceOpen);
  await page.click("#btnCloseSource");

  const hubHref = await page.locator("a.link-back").getAttribute("href");
  await assert("hub link present", !!hubHref && hubHref.includes(".."), hubHref);

  // Random play records recent
  await page.click("#btnRandomPlay");
  const afterRandom = await page.evaluate(() => {
    const t = window.__crosswordTest;
    return {
      appVisible: !document.getElementById("app").classList.contains("hidden"),
      id: t.PUZZLE.id,
      recent: t.loadRecentIds(),
      rows: t.ROW_COUNT
    };
  });
  await assert("random start shows game", afterRandom.appVisible);
  await assert("random records recent id", afterRandom.recent[0] === afterRandom.id, JSON.stringify(afterRandom.recent.slice(0, 3)));
  await assert("random pack has 8–10 rows", afterRandom.rows >= 8 && afterRandom.rows <= 10, String(afterRandom.rows));

  // Force known pack for deterministic UX checks (skip double-count recent if desired)
  await page.evaluate(() => {
    window.__crosswordTest.showGame("giai-phong-mien-nam-v3", false, { skipRecent: true });
  });
  await page.evaluate(() => {
    // ensure clean statuses for GP pack
    window.__crosswordTest.clearSave();
    window.__crosswordTest.resetState(null);
    window.__crosswordTest.saveProgress();
  });

  const rowCount = await page.locator(".cw-row").count();
  await assert("GP pack renders 9 rows", rowCount === 9, String(rowCount));

  const keyCells = await page.locator(".cw-cell.key").count();
  await assert("9 keyword cells", keyCells === 9, String(keyCells));

  const keyHintsOnGrid = await page.locator(".cw-cell.key.hint").count();
  await assert("no keyword hint class on grid (v3)", keyHintsOnGrid === 0, String(keyHintsOnGrid));

  const keyFilledAtStart = await page.evaluate(() => {
    return Array.from(document.querySelectorAll(".cw-cell.key")).filter((el) => (el.textContent || "").trim()).length;
  });
  await assert("keyword letters hidden on grid at start", keyFilledAtStart === 0, String(keyFilledAtStart));

  const kwHintVisible = await page.locator("#kwHint").isVisible();
  await assert("keyword hint block above grid", kwHintVisible);
  const kwClue = await page.locator("#kwHintClue").textContent();
  await assert("keyword clue text present", !!(kwClue && kwClue.trim()), kwClue);
  const kwHintCells = await page.locator(".kw-hint-cell").count();
  await assert("keyword hint has 9 empty slots", kwHintCells === 9, String(kwHintCells));
  const kwHintFilled = await page.evaluate(() => {
    return Array.from(document.querySelectorAll(".kw-hint-cell")).filter((el) => (el.textContent || "").trim()).length;
  });
  await assert("keyword hint slots empty at start", kwHintFilled === 0, String(kwHintFilled));

  const nonKeyFilled = await page.evaluate(() => {
    return Array.from(document.querySelectorAll(".cw-cell.filled:not(.key)")).length;
  });
  await assert("no non-key pre-filled letters", nonKeyFilled === 0, String(nonKeyFilled));

  const guessVisible = await page.locator("#btnGuessKeyword").isVisible();
  await assert("Đoán keyword visible at start", guessVisible);
  await page.click("#btnGuessKeyword");
  const kwOpen = !(await page.locator("#keywordOverlay").evaluate((el) => el.classList.contains("hidden")));
  await assert("keyword overlay opens at 0 solved", kwOpen);
  await page.click("#btnCloseKeyword");

  await page.locator('.cw-row[data-row="0"]').click();
  const answerCellCount = await page.locator("#answerCells .letter-cell").count();
  await assert("row 0 answer has 6 letter cells", answerCellCount === 6, String(answerCellCount));
  await page.locator("#answerCells .letter-cell").nth(0).click();
  await page.keyboard.type("ab");
  const afterType = await page.evaluate(() => {
    const cells = Array.from(document.querySelectorAll("#answerCells .letter-cell"));
    return {
      vals: cells.map((el) => el.value),
      focus: document.activeElement && document.activeElement.dataset.index
    };
  });
  await assert("typing fills cell 0 then 1", afterType.vals[0] === "A" && afterType.vals[1] === "B", JSON.stringify(afterType));
  await assert("typing advances focus to cell 2", afterType.focus === "2", afterType.focus);
  await page.keyboard.press("Backspace");
  const afterBs = await page.evaluate(() => {
    const cells = Array.from(document.querySelectorAll("#answerCells .letter-cell"));
    return {
      vals: cells.map((el) => el.value),
      focus: document.activeElement && document.activeElement.dataset.index
    };
  });
  await assert("backspace clears previous cell", afterBs.vals[0] === "A" && afterBs.vals[1] === "", JSON.stringify(afterBs));
  await assert("backspace moves focus to previous", afterBs.focus === "1", afterBs.focus);
  // Accented letter still accepted on check path (normalize)
  await fillCells(page, "#answerCells", "TỔQUỐC");
  const accentRaw = await page.evaluate(() =>
    window.__crosswordTest.readLetterCells(document.getElementById("answerCells"))
  );
  await assert("accented fill keeps letters for check", /TỔQUỐC/i.test(accentRaw.replace(/\s/g, "")), accentRaw);
  await page.click("#btnCloseAnswer");

  await page.locator('.cw-row[data-row="0"]').click();
  await fillCells(page, "#answerCells", "TO");
  await page.click("#btnSubmitAnswer");
  await page.waitForTimeout(200);
  const statusAfterPartial = await page.evaluate(() => window.__crosswordTest.getState().statuses[0]);
  await assert("partial cells do not lock row", statusAfterPartial === "open", statusAfterPartial);
  const fbPartial = await page.locator("#answerFeedback").textContent();
  await assert("partial shows fill-all message", /điền đủ/i.test(fbPartial || ""), fbPartial);
  await page.click("#btnCloseAnswer");

  await page.locator('.cw-row[data-row="0"]').click();
  await fillCells(page, "#answerCells", "SAIROX");
  await page.click("#btnSubmitAnswer");
  await page.waitForTimeout(750);
  const status0 = await page.evaluate(() => window.__crosswordTest.getState().statuses[0]);
  await assert("wrong answer locks row as wrong", status0 === "wrong", status0);

  await page.locator('.cw-row[data-row="0"]').click();
  const answerStillHidden = await page.locator("#answerOverlay").evaluate((el) =>
    el.classList.contains("hidden")
  );
  await assert("locked wrong row cannot re-open answer", answerStillHidden);

  await page.locator('.cw-row[data-row="3"]').click();
  const row3Cells = await page.locator("#answerCells .letter-cell").count();
  await assert("row 3 answer has 7 letter cells", row3Cells === 7, String(row3Cells));
  await fillCells(page, "#answerCells", "mien nam");
  await page.click("#btnSubmitAnswer");
  await page.waitForTimeout(750);
  const status3 = await page.evaluate(() => window.__crosswordTest.getState().statuses[3]);
  await assert("correct answer locks as correct", status3 === "correct", status3);
  const row3Filled = await page.locator('.cw-row[data-row="3"] .cw-cell.filled').count();
  await assert("correct fills letters", row3Filled === 7, String(row3Filled));

  const hintFilledAfterCorrect = await page.evaluate(() => {
    const cells = Array.from(document.querySelectorAll(".kw-hint-cell"));
    return (cells[3].textContent || "").trim();
  });
  await assert("keyword hint fills letter for correct row", hintFilledAfterCorrect.length === 1, hintFilledAfterCorrect);

  const liveScore = await page.evaluate(() => window.__crosswordTest.computeScore());
  await assert("live score 10*(correct+open)", liveScore === 80, String(liveScore));

  const saved = await page.evaluate(() => {
    const key = window.__crosswordTest.SAVE_KEY;
    return localStorage.getItem(key);
  });
  await assert(
    "localStorage saves v3 progress",
    !!saved && saved.includes("wrong") && saved.includes("giai-phong-mien-nam-v3"),
    saved && saved.slice(0, 120)
  );

  await page.click("#btnBackHome");
  const continueVisible = await page.locator('[data-continue="giai-phong-mien-nam-v3"]').count();
  await assert("home shows continue for in-progress save", continueVisible === 1, String(continueVisible));

  await page.click('[data-continue="giai-phong-mien-nam-v3"]');
  const status0After = await page.evaluate(() => window.__crosswordTest.getState().statuses[0]);
  await assert("continue restores wrong lock", status0After === "wrong", status0After);

  const revealedWhilePlaying = await page.locator('.cw-row[data-row="0"] .cw-cell.revealed').count();
  await assert("wrong row not revealed during play", revealedWhilePlaying === 0, String(revealedWhilePlaying));

  await page.click("#btnGuessKeyword");
  const kwCellCount = await page.locator("#keywordCells .letter-cell").count();
  await assert("keyword guess has 9 letter cells", kwCellCount === 9, String(kwCellCount));
  await fillCells(page, "#keywordCells", "SAIROIXYZ");
  await page.click("#btnSubmitKeyword");
  await page.waitForTimeout(900);
  const afterBadKw = await page.evaluate(() => {
    const t = window.__crosswordTest;
    const st = t.getState();
    return { phase: st.phase, score: st.lastScore, correct: t.countCorrect() };
  });
  await assert("wrong keyword ends game", afterBadKw.phase === "ended", afterBadKw.phase);
  await assert("wrong keyword score = 10*correct", afterBadKw.score === 10, String(afterBadKw.score));
  const endTitleBad = await page.locator("#endTitle").textContent();
  await assert("wrong keyword title", /sai keyword/i.test(endTitleBad || ""), endTitleBad);
  const revealedAfterBadKw = await page.locator(".cw-cell.revealed").count();
  await assert("wrong keyword reveals unanswered", revealedAfterBadKw > 0, String(revealedAfterBadKw));
  const endScoreBlock = await page.locator(".end-score-block").isVisible();
  await assert("end score block visible", endScoreBlock);

  // Play again → random; force GP again for keyword win check
  await page.click("#btnPlayAgain");
  await page.evaluate(() => {
    window.__crosswordTest.showGame("giai-phong-mien-nam-v3", false, { skipRecent: true });
    window.__crosswordTest.clearSave();
    window.__crosswordTest.resetState(null);
    window.__crosswordTest.saveProgress();
  });

  await page.click("#btnGuessKeyword");
  await fillCells(page, "#keywordCells", "thong nhat");
  await page.click("#btnSubmitKeyword");
  await page.waitForTimeout(900);
  const afterGoodKw = await page.evaluate(() => {
    const st = window.__crosswordTest.getState();
    return { phase: st.phase, score: st.lastScore };
  });
  await assert("right keyword wins", afterGoodKw.phase === "won", afterGoodKw.phase);
  await assert("right keyword at 0 scores 90", afterGoodKw.score === 90, String(afterGoodKw.score));
  const endScoreText = await page.locator("#endScore").textContent();
  await assert("end overlay shows score clearly", endScoreText === "90", endScoreText);

  const openRevealedOnWin = await page.evaluate(() => {
    const t = window.__crosswordTest;
    const st = t.getState();
    return st.statuses.filter((s) => s === "open").every((s) => t.shouldShowRowLetters(s));
  });
  await assert("win reveals unfilled rows", openRevealedOnWin);
  const revealedOnWin = await page.locator(".cw-cell.revealed").count();
  await assert("win paints revealed cells for unfilled", revealedOnWin > 0, String(revealedOnWin));

  await page.click("#btnViewAgain");
  const endClosed = await page.locator("#endOverlay").evaluate((el) => el.classList.contains("hidden"));
  await assert("Xem lại closes overlay", endClosed);
  const phase = await page.evaluate(() => window.__crosswordTest.getState().phase);
  await assert("Xem lại keeps won phase", phase === "won", phase);

  await page.locator('.cw-row[data-row="2"]').click();
  const reviewOpen = !(await page.locator("#answerOverlay").evaluate((el) => el.classList.contains("hidden")));
  await assert("review opens on row click", reviewOpen);
  const playHidden = await page.locator("#answerPlayBlock").evaluate((el) => el.classList.contains("hidden"));
  const reviewVisible = !(await page.locator("#answerReviewBlock").evaluate((el) => el.classList.contains("hidden")));
  await assert("review hides input, shows answer block", playHidden && reviewVisible);
  const reviewAns = await page.locator("#reviewAnswer").textContent();
  await assert("review answer is CỐ ĐÔ", /cố\s*đô/i.test(reviewAns || ""), reviewAns);
  const reviewColor = await page.locator("#reviewAnswer").evaluate((el) => getComputedStyle(el).color);
  await assert("review answer is green-ish", /74,\s*222,\s*128|4ade80/i.test(reviewColor) || reviewColor.includes("128"), reviewColor);
  const qText = await page.locator("#answerQuestion").textContent();
  await assert("review shows question", /kinh thành|kinh đô/i.test(qText || ""), qText);
  await page.click("#btnCloseAnswer");

  await page.click("#btnNewGame");
  const afterNew = await page.evaluate(() => {
    const t = window.__crosswordTest;
    return { phase: t.getState().phase, recentLen: t.loadRecentIds().length };
  });
  await assert("New game starts playing (random)", afterNew.phase === "playing", afterNew.phase);
  await assert("New game grows recent list", afterNew.recentLen >= 1, String(afterNew.recentLen));

  // Back to GP for give-up flow
  await page.evaluate(() => {
    window.__crosswordTest.showGame("giai-phong-mien-nam-v3", false, { skipRecent: true });
    window.__crosswordTest.clearSave();
    window.__crosswordTest.resetState(null);
    window.__crosswordTest.saveProgress();
  });

  const giveUpVisible = await page.locator("#btnGiveUp").isVisible();
  await assert("Bỏ cuộc visible while playing", giveUpVisible);
  await page.click("#btnGiveUp");
  const confirmOpen = !(await page
    .locator("#giveUpConfirmOverlay")
    .evaluate((el) => el.classList.contains("hidden")));
  await assert("Bỏ cuộc opens confirm", confirmOpen);
  await page.click("#btnGiveUpCancel");
  const stillPlaying = await page.evaluate(() => window.__crosswordTest.getState().phase);
  await assert("cancel keeps playing", stillPlaying === "playing", stillPlaying);

  await page.locator('.cw-row[data-row="8"]').click();
  await fillCells(page, "#answerCells", "TU DO");
  await page.click("#btnSubmitAnswer");
  await page.waitForTimeout(750);

  await page.click("#btnGiveUp");
  await page.click("#btnGiveUpConfirm");
  const afterGiveUp = await page.evaluate(() => {
    const t = window.__crosswordTest;
    const st = t.getState();
    return {
      phase: st.phase,
      statuses: st.statuses.slice(),
      correct: t.countCorrect(),
      score: st.lastScore
    };
  });
  await assert("confirm give up ends game", afterGiveUp.phase === "ended", afterGiveUp.phase);
  await assert(
    "give up marks remaining open as wrong",
    afterGiveUp.statuses.every((s) => s === "correct" || s === "wrong"),
    JSON.stringify(afterGiveUp.statuses)
  );
  await assert("give up keeps prior correct", afterGiveUp.correct === 1, String(afterGiveUp.correct));
  await assert("give up score = 10*correct", afterGiveUp.score === 10, String(afterGiveUp.score));

  await page.click("#btnPlayAgain");
  await page.evaluate(() => {
    window.__crosswordTest.showGame("giai-phong-mien-nam-v3", false, { skipRecent: true });
    const t = window.__crosswordTest;
    const st = t.getState();
    for (let i = 0; i < t.ROW_COUNT; i++) st.statuses[i] = "correct";
    st.phase = "playing";
    t.renderBoard();
    t.maybeFinish();
  });
  const winTitle = await page.locator("#endTitle").textContent();
  await assert("full correct shows win title", /hoàn thành/i.test(winTitle || ""), winTitle);
  const fullScore = await page.evaluate(() => window.__crosswordTest.getState().lastScore);
  await assert("full correct score 90", fullScore === 90, String(fullScore));
  const giveUpHiddenOnWin = await page.locator("#btnGiveUp").evaluate((el) => el.classList.contains("hidden"));
  await assert("Bỏ cuộc hidden after win", giveUpHiddenOnWin);

  // Switch pack via API (home no longer lists all packs)
  await page.click("#btnBackFromEnd");
  await page.evaluate(() => {
    window.__crosswordTest.showGame("que-huong-v3", false, { skipRecent: true });
  });
  const rowsQue = await page.locator(".cw-row").count();
  await assert("Quê hương pack has 8 rows", rowsQue === 8, String(rowsQue));
  const titleQue = await page.locator("#diffLabel").textContent();
  await assert("diff label shows Quê hương", /quê hương/i.test(titleQue || ""), titleQue);

  // Avoid-20: seed 20 recent, next pick outside them
  const avoidOk = await page.evaluate(() => {
    const t = window.__crosswordTest;
    const first20 = t.PUZZLES.slice(0, 20).map((p) => p.id);
    localStorage.setItem(t.RECENT_KEY, JSON.stringify(first20));
    const id = t.pickRandomPuzzleId();
    return { id, blocked: first20.includes(id), pool: t.PUZZLES.length };
  });
  await assert(
    "pickRandomPuzzleId avoids stored 20",
    avoidOk.id && !avoidOk.blocked,
    JSON.stringify(avoidOk)
  );

  await browser.close();
  console.log("");
  console.log(passed + " passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
