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

  await page.click("#btnHelpSelect");
  const helpOpen = await page.evaluate(
    () => !document.getElementById("helpOverlay").classList.contains("hidden")
  );
  await assert("Hướng dẫn opens popup", helpOpen);
  await page.click("#btnCloseHelp");

  const colors = await page.evaluate(() => {
    const read = (d) => getComputedStyle(document.querySelector(`.diff-pick-btn[data-diff="${d}"]`)).borderTopColor;
    return { easy: read("easy"), medium: read("medium"), hard: read("hard") };
  });
  await assert(
    "difficulty buttons have distinct colors",
    colors.easy !== colors.medium && colors.medium !== colors.hard,
    JSON.stringify(colors)
  );

  await startFresh(page, "easy");
  let cellCount = await page.evaluate(() => document.querySelectorAll("td.cell").length);
  await assert("easy starts 5×5 game", cellCount === 25, `cells=${cellCount}`);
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

  await page.click("#btnModeErase");
  await page.click("td.cell[data-row='0'][data-col='1']");
  const erased = await page.evaluate(() => {
    const el = document.querySelector("td.cell[data-row='0'][data-col='1']");
    return !el.classList.contains("marked") && !el.classList.contains("filled");
  });
  await assert("erase mode clears cell", erased);

  // Medium / hard sizes
  await page.click("#btnBackToSelect");
  await startFresh(page, "medium");
  cellCount = await page.evaluate(() => document.querySelectorAll("td.cell").length);
  await assert("medium starts 10×10", cellCount === 100, `cells=${cellCount}`);

  await page.click("#btnBackToSelect");
  await startFresh(page, "hard");
  cellCount = await page.evaluate(() => document.querySelectorAll("td.cell").length);
  await assert("hard starts 15×15", cellCount === 225, `cells=${cellCount}`);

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

  // Save / resume: paint one cell, leave, continue
  await startFresh(page, "medium");
  await page.click("#btnModePaint");
  await page.click("td.cell[data-row='1'][data-col='1']");
  await page.waitForTimeout(50);
  await page.click("#btnBackToSelect");
  const badgeVisible = await page.evaluate(
    () => !document.querySelector('.diff-pick-btn[data-diff="medium"] .diff-pick-badge').classList.contains("hidden")
  );
  await assert("in-progress badge shows after leaving a started game", badgeVisible);
  await page.click('.diff-pick-btn[data-diff="medium"]');
  await page.waitForTimeout(40);
  await page.click("#btnContinueSaved");
  await page.waitForTimeout(40);
  const resumedFilled = await page.evaluate(() =>
    document.querySelector("td.cell[data-row='1'][data-col='1']").classList.contains("filled")
  );
  await assert("continue resumes painted cell", resumedFilled);

  // Hub link exists on select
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
