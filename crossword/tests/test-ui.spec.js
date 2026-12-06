/**
 * Playwright UI smoke for Ô chữ (crossword keyword).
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
  console.log("Crossword UI tests");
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
  await assert("renders 8 rows", rowCount === 8, String(rowCount));

  const keyCells = await page.locator(".cw-cell.key").count();
  await assert("8 keyword cells", keyCells === 8, String(keyCells));

  const filledBefore = await page.locator(".cw-cell.filled").count();
  await assert("no pre-filled hints", filledBefore === 0, String(filledBefore));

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

  // Correct answer → fill + lock
  await page.locator('.cw-row[data-row="1"]').click();
  await page.fill("#answerInput", "trí tuệ");
  await page.click("#btnSubmitAnswer");
  await page.waitForTimeout(750);
  const status1 = await page.evaluate(() => window.__crosswordTest.getState().statuses[1]);
  await assert("correct answer locks as correct", status1 === "correct", status1);
  const filledAfter = await page.locator(".cw-cell.filled").count();
  await assert("correct fills letters", filledAfter === 6, String(filledAfter)); // TRÍTUỆ = 6

  // localStorage persistence
  const saved = await page.evaluate(() => {
    const key = window.__crosswordTest.SAVE_KEY;
    return localStorage.getItem(key);
  });
  await assert("localStorage saves progress", !!saved && saved.includes("wrong"), saved && saved.slice(0, 80));

  await page.click("#btnBackHome");
  const continueVisible = !(await page.locator("#btnContinue").evaluate((el) => el.classList.contains("hidden")));
  await assert("home shows continue for in-progress save", continueVisible);

  await page.click("#btnContinue");
  const status0After = await page.evaluate(() => window.__crosswordTest.getState().statuses[0]);
  await assert("continue restores wrong lock", status0After === "wrong", status0After);

  // Wrong row must NOT reveal answer while still playing
  const revealedWhilePlaying = await page.locator('.cw-row[data-row="0"] .cw-cell.revealed').count();
  await assert("wrong row not revealed during play", revealedWhilePlaying === 0, String(revealedWhilePlaying));

  // Finish remaining rows via test hook (mix of correct) then check end + reveal + Xem lại
  await page.evaluate(() => {
    const t = window.__crosswordTest;
    const st = t.getState();
    // Keep row0 wrong; set rest correct to force "ended" (not full win)
    for (let i = 1; i < t.ROW_COUNT; i++) st.statuses[i] = "correct";
    st.phase = "playing";
    t.renderBoard();
    t.maybeFinish();
  });
  const endOpen = !(await page.locator("#endOverlay").evaluate((el) => el.classList.contains("hidden")));
  await assert("end overlay after all locked", endOpen);
  const viewAgainVisible = await page.locator("#btnViewAgain").isVisible();
  await assert("Xem lại on end popup", viewAgainVisible);

  const revealedAfterEnd = await page.locator('.cw-row[data-row="0"] .cw-cell.revealed').count();
  await assert("wrong row reveals correct letters on end", revealedAfterEnd === 5, String(revealedAfterEnd)); // LOGIC = 5
  const row0Text = await page.locator('.cw-row[data-row="0"] .cw-cells').innerText();
  const row0Compact = (row0Text || "").replace(/\s+/g, "");
  await assert("revealed wrong row shows LOGIC", row0Compact === "LOGIC", row0Compact);

  await page.click("#btnViewAgain");
  const endClosed = await page.locator("#endOverlay").evaluate((el) => el.classList.contains("hidden"));
  await assert("Xem lại closes overlay", endClosed);
  const phase = await page.evaluate(() => window.__crosswordTest.getState().phase);
  await assert("Xem lại keeps ended/won phase", phase === "ended" || phase === "won", phase);
  const boardStillVisible = !(await page.locator("#app").evaluate((el) => el.classList.contains("hidden")));
  await assert("Xem lại keeps board visible", boardStillVisible);
  const revealedAfterView = await page.locator('.cw-row[data-row="0"] .cw-cell.revealed').count();
  await assert("Xem lại keeps revealed answers", revealedAfterView === 5, String(revealedAfterView));

  // Give up flow: cancel then confirm
  await page.click("#btnNewGame");
  const giveUpVisible = await page.locator("#btnGiveUp").isVisible();
  await assert("Bỏ cuộc visible while playing", giveUpVisible);
  await page.click("#btnGiveUp");
  const confirmOpen = !(await page
    .locator("#giveUpConfirmOverlay")
    .evaluate((el) => el.classList.contains("hidden")));
  await assert("Bỏ cuộc opens confirm", confirmOpen);
  await page.click("#btnGiveUpCancel");
  const confirmClosed = await page
    .locator("#giveUpConfirmOverlay")
    .evaluate((el) => el.classList.contains("hidden"));
  await assert("Huỷ closes confirm without ending", confirmClosed);
  const stillPlaying = await page.evaluate(() => window.__crosswordTest.getState().phase);
  await assert("cancel keeps playing", stillPlaying === "playing", stillPlaying);

  await page.locator('.cw-row[data-row="0"]').click();
  await page.fill("#answerInput", "LOGIC");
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
      correct: t.countCorrect()
    };
  });
  await assert("confirm give up ends game", afterGiveUp.phase === "ended", afterGiveUp.phase);
  await assert(
    "give up marks remaining open as wrong",
    afterGiveUp.statuses.every((s) => s === "correct" || s === "wrong"),
    JSON.stringify(afterGiveUp.statuses)
  );
  await assert("give up keeps prior correct", afterGiveUp.correct === 1, String(afterGiveUp.correct));
  const endTitleGiveUp = await page.locator("#endTitle").textContent();
  await assert("give up end title", /bỏ cuộc/i.test(endTitleGiveUp || ""), endTitleGiveUp);
  const revealedOpenRow = await page.locator('.cw-row[data-row="2"] .cw-cell.revealed').count();
  await assert("give up reveals unanswered row", revealedOpenRow === 7, String(revealedOpenRow)); // HUYHIỆU = 7

  // Fresh win path (đóng overlay kết thúc trước)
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
