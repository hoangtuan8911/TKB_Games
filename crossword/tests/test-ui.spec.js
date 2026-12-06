/**
 * Playwright UI smoke for Ô chữ (crossword keyword) v2.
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

(async () => {
  console.log("Crossword UI tests (v2)");
  if (!fs.existsSync(htmlPath)) {
    console.error("Missing " + htmlPath);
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

  const homeTitle = await page.locator("#puzzleTitle").textContent();
  await assert(
    "home shows Giải phóng miền Nam pack",
    /giải phóng miền nam/i.test(homeTitle || ""),
    homeTitle
  );

  await page.click("#btnHelpHome");
  const helpOpen = !(await page.locator("#helpOverlay").evaluate((el) => el.classList.contains("hidden")));
  await assert("Hướng dẫn opens popup", helpOpen);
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

  await page.click("#btnStart");
  const appVisible = !(await page.locator("#app").evaluate((el) => el.classList.contains("hidden")));
  await assert("start shows game screen", appVisible);

  const rowCount = await page.locator(".cw-row").count();
  await assert("renders 9 rows", rowCount === 9, String(rowCount));

  const keyCells = await page.locator(".cw-cell.key").count();
  await assert("9 keyword cells", keyCells === 9, String(keyCells));

  const keyHints = await page.locator(".cw-cell.key.hint").count();
  await assert("keyword hints always visible at start", keyHints === 9, String(keyHints));

  const nonKeyFilled = await page.evaluate(() => {
    return Array.from(document.querySelectorAll(".cw-cell.filled:not(.key)")).length;
  });
  await assert("no non-key pre-filled letters", nonKeyFilled === 0, String(nonKeyFilled));

  // Guess keyword at 0 correct is allowed
  const guessVisible = await page.locator("#btnGuessKeyword").isVisible();
  await assert("Đoán keyword visible at start", guessVisible);
  await page.click("#btnGuessKeyword");
  const kwOpen = !(await page.locator("#keywordOverlay").evaluate((el) => el.classList.contains("hidden")));
  await assert("keyword overlay opens at 0 solved", kwOpen);
  await page.click("#btnCloseKeyword");

  // Intra-word space rejected (no lock)
  await page.locator('.cw-row[data-row="0"]').click();
  await page.fill("#answerInput", "T O QUOC");
  await page.click("#btnSubmitAnswer");
  await page.waitForTimeout(200);
  const statusAfterBadSpace = await page.evaluate(() => window.__crosswordTest.getState().statuses[0]);
  await assert("intra-word space does not lock row", statusAfterBadSpace === "open", statusAfterBadSpace);
  const fbSpace = await page.locator("#answerFeedback").textContent();
  await assert("intra-word space shows reject message", /khoảng trắng/i.test(fbSpace || ""), fbSpace);
  await page.click("#btnCloseAnswer");

  // Wrong answer → lock, no re-entry
  await page.locator('.cw-row[data-row="0"]').click();
  await page.fill("#answerInput", "SAI");
  await page.click("#btnSubmitAnswer");
  await page.waitForTimeout(750);
  const status0 = await page.evaluate(() => window.__crosswordTest.getState().statuses[0]);
  await assert("wrong answer locks row as wrong", status0 === "wrong", status0);

  await page.locator('.cw-row[data-row="0"]').click();
  const answerStillHidden = await page.locator("#answerOverlay").evaluate((el) =>
    el.classList.contains("hidden")
  );
  await assert("locked wrong row cannot re-open answer", answerStillHidden);

  // Correct answer with accents/spaces → fill + lock
  await page.locator('.cw-row[data-row="3"]').click();
  await page.fill("#answerInput", "mien nam");
  await page.click("#btnSubmitAnswer");
  await page.waitForTimeout(750);
  const status3 = await page.evaluate(() => window.__crosswordTest.getState().statuses[3]);
  await assert("correct answer locks as correct", status3 === "correct", status3);
  const row3Filled = await page.locator('.cw-row[data-row="3"] .cw-cell.filled').count();
  await assert("correct fills letters", row3Filled === 7, String(row3Filled)); // MIỀNNAM = 7

  // Score live = 10*(1 correct + 7 open) = 80 (1 wrong doesn't count)
  const liveScore = await page.evaluate(() => window.__crosswordTest.computeScore());
  await assert("live score 10*(correct+open)", liveScore === 80, String(liveScore));

  // localStorage persistence
  const saved = await page.evaluate(() => {
    const key = window.__crosswordTest.SAVE_KEY;
    return localStorage.getItem(key);
  });
  await assert(
    "localStorage saves v2 progress",
    !!saved && saved.includes("wrong") && saved.includes("giai-phong-mien-nam-v2"),
    saved && saved.slice(0, 100)
  );

  await page.click("#btnBackHome");
  const continueVisible = !(await page.locator("#btnContinue").evaluate((el) => el.classList.contains("hidden")));
  await assert("home shows continue for in-progress save", continueVisible);

  await page.click("#btnContinue");
  const status0After = await page.evaluate(() => window.__crosswordTest.getState().statuses[0]);
  await assert("continue restores wrong lock", status0After === "wrong", status0After);

  const revealedWhilePlaying = await page.locator('.cw-row[data-row="0"] .cw-cell.revealed').count();
  await assert("wrong row not revealed during play", revealedWhilePlaying === 0, String(revealedWhilePlaying));

  // Wrong keyword → lose + reveal
  await page.click("#btnGuessKeyword");
  await page.fill("#keywordInput", "SAIROI");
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

  await page.click("#btnPlayAgain");

  // Correct keyword at 0 → win, score 90
  await page.click("#btnGuessKeyword");
  await page.fill("#keywordInput", "thong nhat");
  await page.click("#btnSubmitKeyword");
  await page.waitForTimeout(900);
  const afterGoodKw = await page.evaluate(() => {
    const st = window.__crosswordTest.getState();
    return { phase: st.phase, score: st.lastScore };
  });
  await assert("right keyword wins", afterGoodKw.phase === "won", afterGoodKw.phase);
  await assert("right keyword at 0 scores 90", afterGoodKw.score === 90, String(afterGoodKw.score));
  const endScoreText = await page.locator("#endScore").textContent();
  await assert("end overlay shows score", endScoreText === "90", endScoreText);

  await page.click("#btnViewAgain");
  const endClosed = await page.locator("#endOverlay").evaluate((el) => el.classList.contains("hidden"));
  await assert("Xem lại closes overlay", endClosed);
  const phase = await page.evaluate(() => window.__crosswordTest.getState().phase);
  await assert("Xem lại keeps won phase", phase === "won", phase);

  // Give up flow
  await page.click("#btnNewGame");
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
  await page.fill("#answerInput", "TU DO");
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

  // Full win via all rows
  await page.click("#btnPlayAgain");
  await page.evaluate(() => {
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

  await browser.close();
  console.log("");
  console.log(passed + " passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
