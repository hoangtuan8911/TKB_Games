/**
 * Pure logic checks for crossword keyword helpers (mirrors rules in index.html).
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function stripAccents(raw) {
  return String(raw || "")
    .replace(/đ/gi, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function displayLetters(answer) {
  return String(answer || "")
    .normalize("NFC")
    .toLocaleUpperCase("vi")
    .replace(/[\s.\-_/]/g, "")
    .split("");
}

function lettersOf(answer) {
  return displayLetters(answer);
}

function normalizeAnswer(raw) {
  return stripAccents(raw)
    .toLocaleUpperCase("vi")
    .replace(/[\s.\-_/]/g, "");
}

function spacedNormalized(raw) {
  return stripAccents(raw)
    .toLocaleUpperCase("vi")
    .replace(/[.\-_/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Mirror index.html: token-boundary spacing; wrong letters skip spacing police. */
function hasValidSpacing(raw, expected) {
  const guessSpaced = spacedNormalized(String(raw || "").trim());
  const expectedSpaced = spacedNormalized(expected);
  if (!guessSpaced) return false;
  if (!guessSpaced.includes(" ")) return true;

  const guessCompact = guessSpaced.replace(/ /g, "");
  const expectedCompact = expectedSpaced.replace(/ /g, "");
  if (guessCompact !== expectedCompact) return true;

  const tokens = expectedSpaced.split(" ").filter(Boolean);
  const boundaries = new Set();
  let offset = 0;
  for (let t = 0; t < tokens.length - 1; t++) {
    offset += tokens[t].length;
    boundaries.add(offset);
  }
  let pos = 0;
  for (let i = 0; i < guessSpaced.length; i++) {
    if (guessSpaced[i] === " ") {
      if (!boundaries.has(pos)) return false;
    } else {
      pos++;
    }
  }
  return true;
}

function clueTokens(text) {
  return String(text || "")
    .normalize("NFC")
    .replace(/[().,;:!?«»""''…/–—\-]/g, " ")
    .split(/\s+/)
    .map((t) => stripAccents(t).toLocaleUpperCase("vi").replace(/[^A-Z0-9]/g, ""))
    .filter((t) => t && !/^\d+$/.test(t));
}

/** Clue must not contain answer words (accent-insensitive tokens). */
function clueLeaksAnswer(answer, clue) {
  const aToks = clueTokens(answer);
  const cSet = new Set(clueTokens(clue));
  for (const t of aToks) {
    if (cSet.has(t)) return "token:" + t;
  }
  if (aToks.length >= 2) {
    const a = aToks.join("");
    const c = clueTokens(clue).join("");
    if (a.length >= 4 && c.includes(a)) return "substr:" + a;
  }
  return null;
}

function validatePuzzle(puzzle) {
  const kw = displayLetters(puzzle.keyword);
  if (kw.length < 8 || kw.length > 10) {
    return "Keyword phải 8–10 chữ, nhận được " + kw.length;
  }
  if (puzzle.rows.length !== kw.length) {
    return "Số hàng phải bằng độ dài keyword";
  }
  for (let i = 0; i < puzzle.rows.length; i++) {
    const row = puzzle.rows[i];
    const letters = displayLetters(row.answer);
    if (row.keyIndex < 0 || row.keyIndex >= letters.length) {
      return "Hàng " + (i + 1) + ": keyIndex ngoài phạm vi";
    }
    if (letters[row.keyIndex] !== kw[i]) {
      return (
        "Hàng " +
        (i + 1) +
        ": chữ khóa '" +
        letters[row.keyIndex] +
        "' ≠ '" +
        kw[i] +
        "'"
      );
    }
    const leak = clueLeaksAnswer(row.answer, row.clue);
    if (leak) {
      return "Hàng " + (i + 1) + ": clue lộ đáp án (" + leak + ")";
    }
  }
  const kwLeak = clueLeaksAnswer(puzzle.keyword, puzzle.keywordClue);
  if (kwLeak) {
    return "keywordClue lộ keyword (" + kwLeak + ")";
  }
  return null;
}

function maxLeftPad(rows) {
  let m = 0;
  rows.forEach((row) => {
    if (row.keyIndex > m) m = row.keyIndex;
  });
  return m;
}

function allLocked(statuses) {
  return statuses.every((s) => s === "correct" || s === "wrong");
}

function countCorrect(statuses) {
  return statuses.filter((s) => s === "correct").length;
}

function countOpen(statuses) {
  return statuses.filter((s) => s === "open").length;
}

const POINTS_PER_ROW = 10;

function computeScore(statuses) {
  return POINTS_PER_ROW * (countCorrect(statuses) + countOpen(statuses));
}

function shouldRevealAnswers(phase) {
  return phase === "won" || phase === "ended";
}

function markOpenRowsWrong(statuses) {
  return statuses.map((s) => (s === "open" ? "wrong" : s));
}

/** v3: hide keyword on grid until row answer is shown. */
function cellShowsLetter(status, phase, isKey) {
  if (status === "correct") return true;
  if (shouldRevealAnswers(phase) && status === "wrong") return true;
  if (phase === "won" && status === "open") return true;
  if (isKey) return false;
  return false;
}

function shouldShowRowLetters(status, phase) {
  if (status === "correct") return true;
  if (!shouldRevealAnswers(phase)) return false;
  if (status === "wrong") return true;
  if (phase === "won" && status === "open") return true;
  return false;
}

function pickRandomPuzzleId(puzzles, recentIds, rng) {
  const recent = new Set(recentIds || []);
  let pool = puzzles.filter((p) => !recent.has(p.id));
  if (!pool.length) pool = puzzles.slice();
  if (!pool.length) return null;
  const idx = Math.floor((rng || Math.random)() * pool.length);
  return pool[idx].id;
}

function pushRecentId(list, id, max) {
  const next = (list || []).filter((x) => x !== id);
  next.unshift(id);
  while (next.length > max) next.pop();
  return next;
}

const packsPath = path.resolve(__dirname, "../packs-data.js");
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(packsPath, "utf8"), ctx);
const PUZZLES = ctx.window.CROSSWORD_PACKS;
const PUZZLE = PUZZLES.find((p) => p.id === "giai-phong-mien-nam-v3") || PUZZLES[0];

let passed = 0;
let failed = 0;

function assert(name, cond, detail) {
  if (cond) {
    passed++;
    console.log("  ✓ " + name);
  } else {
    failed++;
    console.log("  ✗ " + name + (detail != null ? " — " + detail : ""));
  }
}

console.log("Crossword logic tests (v3 + 200 packs)");

assert("packs-data loads", Array.isArray(PUZZLES) && PUZZLES.length > 0);
assert("bank has ~200 packs (≥190)", PUZZLES.length >= 190, String(PUZZLES.length));
assert("bank has many topics (≥40)", new Set(PUZZLES.map((p) => p.title)).size >= 40);

const ids = new Set();
let allValid = true;
PUZZLES.forEach((p) => {
  if (ids.has(p.id)) {
    allValid = false;
    assert("unique id " + p.id, false);
  }
  ids.add(p.id);
  const n = displayLetters(p.keyword).length;
  if (!(n >= 8 && n <= 10 && p.rows.length === n)) {
    allValid = false;
    assert(p.id + " rows 8–10", false, n + "/" + p.rows.length);
  }
  const err = validatePuzzle(p);
  if (err) {
    allValid = false;
    assert(p.id + " validates", false, err);
  }
});
assert("all packs unique + valid", allValid, "see failures above");
assert("seed GP miền Nam still present", ids.has("giai-phong-mien-nam-v3"));

let leakCount = 0;
const leakSamples = [];
PUZZLES.forEach((p) => {
  const kwLeak = clueLeaksAnswer(p.keyword, p.keywordClue);
  if (kwLeak) {
    leakCount++;
    if (leakSamples.length < 5) leakSamples.push(p.id + " kw " + kwLeak);
  }
  (p.rows || []).forEach((r) => {
    const leak = clueLeaksAnswer(r.answer, r.clue);
    if (leak) {
      leakCount++;
      if (leakSamples.length < 5) {
        leakSamples.push(p.id + " " + r.answer + " " + leak);
      }
    }
  });
});
assert("no answer token/substring in any clue", leakCount === 0, leakSamples.join("; "));

const namCuc = PUZZLES.map((p) => (p.rows || []).find((r) => r.answer === "NAM CỰC"))
  .find(Boolean);
assert(
  "NAM CỰC hard clue (phía cuối…)",
  namCuc && /phía cuối/i.test(namCuc.clue) && !clueLeaksAnswer("NAM CỰC", namCuc.clue),
  namCuc && namCuc.clue
);
const thiRow = PUZZLES.map((p) => (p.rows || []).find((r) => r.answer === "THỊ")).find(
  Boolean
);
assert(
  "THỊ hard clue (Hán/mắt hoặc tên phụ nữ)",
  thiRow &&
    (/mắt/i.test(thiRow.clue) || /phụ nữ/i.test(thiRow.clue)) &&
    !clueLeaksAnswer("THỊ", thiRow.clue),
  thiRow && thiRow.clue
);
const qb = PUZZLES.find((p) => p.keyword === "QUẢNG BÌNH");
assert(
  "QUẢNG BÌNH vague keyword hint (no Phong Nha)",
  qb &&
    /miền Trung/i.test(qb.keywordClue) &&
    !/Phong Nha/i.test(qb.keywordClue) &&
    !clueLeaksAnswer(qb.keyword, qb.keywordClue),
  qb && qb.keywordClue
);

assert("keyword length sample 9", displayLetters(PUZZLE.keyword).length === 9);
assert(
  "row count matches keyword",
  PUZZLE.rows.length === displayLetters(PUZZLE.keyword).length
);

assert(
  "normalize strips accents & spaces",
  normalizeAnswer(" thống nhất ") === "THONGNHAT",
  normalizeAnswer(" thống nhất ")
);
assert(
  "normalize compact accented keyword",
  normalizeAnswer("THỐNGNHẤT") === "THONGNHAT",
  normalizeAnswer("THỐNGNHẤT")
);
assert(
  "wrong answer does not match",
  normalizeAnswer("sai") !== normalizeAnswer(PUZZLE.rows[0].answer)
);

const HIEN_TAI = "HIỆN TẠI";
assert("HIENTAI spacing OK", hasValidSpacing("HIENTAI", HIEN_TAI));
assert("HIỆN TẠI spacing OK", hasValidSpacing("HIỆN TẠI", HIEN_TAI));
assert("hien tai spacing OK", hasValidSpacing("hien tai", HIEN_TAI));
assert("HIỆN T A I rejected", !hasValidSpacing("HIỆN T A I", HIEN_TAI));
assert("HIE NTAI rejected", !hasValidSpacing("HIE NTAI", HIEN_TAI));
assert(
  "HIỆN T A I still normalizes to same compact",
  normalizeAnswer("HIỆN T A I") === normalizeAnswer(HIEN_TAI)
);

assert("compact single token OK vs spaced answer", hasValidSpacing("TỔQUỐC", "TỔ QUỐC"));
assert("TỔ QUỐC spaced OK", hasValidSpacing("TỔ QUỐC", "TỔ QUỐC"));
assert("TO QUOC unaccented spaced OK", hasValidSpacing("TO QUOC", "TỔ QUỐC"));
assert("T O QUOC rejected", !hasValidSpacing("T O QUOC", "TỔ QUỐC"));
assert(
  "space inside single-word expected rejected",
  !hasValidSpacing("LO GIC", "LOGIC")
);

// Bug: normal word spaces must not be labeled «Khoảng trắng không hợp lệ»
// when letter content differs (e.g. «HÀNH QUÂN» vs «HẢI QUÂN»).
assert(
  "HÀNH QUÂN spacing OK vs HẢI QUÂN (wrong letters → spacing pass)",
  hasValidSpacing("HÀNH QUÂN", "HẢI QUÂN")
);
assert(
  "HÀNH QUÂN still wrong vs HẢI QUÂN after normalize",
  normalizeAnswer("HÀNH QUÂN") !== normalizeAnswer("HẢI QUÂN")
);
assert(
  "HÀNH QUÂN exact match spacing OK",
  hasValidSpacing("HÀNH QUÂN", "HÀNH QUÂN")
);
assert(
  " trim + multi-space HÀNH QUÂN OK",
  hasValidSpacing("  HÀNH   QUÂN  ", "HÀNH QUÂN")
);
assert(
  "partial token spaces OK (HO CHIMINH)",
  hasValidSpacing("HO CHIMINH", "HỒ CHÍ MINH")
);

const VARIANT_CASES = [
  {
    row: 1,
    expected: PUZZLE.rows[0].answer,
    variants: ["TO QUOC", "TOQUOC", "tổ quốc", "TỔ QUỐC"]
  },
  {
    row: 4,
    expected: PUZZLE.rows[3].answer,
    variants: ["MIEN NAM", "MIENNAM", "miền nam", "MIỀN NAM"]
  },
  {
    row: 9,
    expected: PUZZLE.rows[8].answer,
    variants: ["TU DO", "TUDO", "tự do", "TỰ DO"]
  }
];

VARIANT_CASES.forEach(({ row, expected, variants }) => {
  const want = normalizeAnswer(expected);
  variants.forEach((v) => {
    assert(
      "row " + row + " variant «" + v + "» ≡ " + expected,
      normalizeAnswer(v) === want && hasValidSpacing(v, expected),
      normalizeAnswer(v) + " / spacing=" + hasValidSpacing(v, expected)
    );
  });
});

assert("đ normalizes to D", normalizeAnswer("đất nước") === "DATNUOC", normalizeAnswer("đất nước"));

const kw = displayLetters(PUZZLE.keyword);
PUZZLE.rows.forEach((row, i) => {
  const letters = displayLetters(row.answer);
  assert(
    "row " + (i + 1) + " key letter = " + kw[i],
    letters[row.keyIndex] === kw[i],
    letters[row.keyIndex]
  );
});

assert("display keeps accents", displayLetters("THỐNG NHẤT").join("") === "THỐNGNHẤT");
assert("maxLeftPad >= 0", maxLeftPad(PUZZLE.rows) >= 0);
assert(
  "maxLeftPad equals max keyIndex",
  maxLeftPad(PUZZLE.rows) === Math.max(...PUZZLE.rows.map((r) => r.keyIndex))
);

assert(
  "reject keyword too short",
  validatePuzzle({ keyword: "ABCDEFG", rows: Array(7).fill({ answer: "A", keyIndex: 0 }) }) !== null
);
assert(
  "reject mismatched key letter",
  validatePuzzle({
    keyword: "THỐNG NHẤT",
    rows: PUZZLE.rows.map((r, i) =>
      i === 0 ? { answer: "XXXXX", keyIndex: 0 } : r
    )
  }) !== null
);

const openAll = Array(9).fill("open");
assert("not allLocked when open", !allLocked(openAll));
const mixed = [
  "correct",
  "wrong",
  "correct",
  "wrong",
  "correct",
  "wrong",
  "correct",
  "wrong",
  "open"
];
assert("not allLocked with one open", !allLocked(mixed));
assert("countCorrect on mixed = 4", countCorrect(mixed) === 4);

assert("score at 0 open = 90", computeScore(openAll) === 90);
assert(
  "score 3 correct 1 wrong 5 open = 80",
  computeScore([
    "correct",
    "correct",
    "correct",
    "wrong",
    "open",
    "open",
    "open",
    "open",
    "open"
  ]) === 80
);
assert("score all correct = 90", computeScore(Array(9).fill("correct")) === 90);
assert(
  "score after wrong-keyword forfeit opens = 10*correct",
  computeScore(
    markOpenRowsWrong([
      "correct",
      "open",
      "wrong",
      "open",
      "open",
      "open",
      "open",
      "open",
      "open"
    ])
  ) === 10
);

assert("no reveal while playing", !shouldRevealAnswers("playing"));
assert("reveal when ended", shouldRevealAnswers("ended"));
assert("reveal when won", shouldRevealAnswers("won"));
assert(
  "wrong cell hidden during play (non-key)",
  !cellShowsLetter("wrong", "playing", false)
);
assert(
  "key cell hidden during play (v3)",
  !cellShowsLetter("open", "playing", true) && !cellShowsLetter("wrong", "playing", true)
);
assert(
  "wrong cell shown after end",
  cellShowsLetter("wrong", "ended", false)
);
assert(
  "open cell shown after win (v3)",
  cellShowsLetter("open", "won", false) && shouldShowRowLetters("open", "won")
);
assert(
  "open cell hidden after lose until marked wrong",
  !shouldShowRowLetters("open", "ended")
);
assert(
  "correct cell always shown",
  cellShowsLetter("correct", "playing", false) && cellShowsLetter("correct", "ended", false)
);

const mid = ["correct", "open", "wrong", "open", "open", "open", "open", "open", "open"];
const afterSurrender = markOpenRowsWrong(mid);
assert(
  "surrender marks open as wrong",
  afterSurrender.every((s, i) => (mid[i] === "open" ? s === "wrong" : s === mid[i])),
  JSON.stringify(afterSurrender)
);
assert("surrender locks all rows", allLocked(afterSurrender));
assert("surrender keeps prior correct count", countCorrect(afterSurrender) === 1);

assert(
  "keyword guess match ignores accents/spaces",
  normalizeAnswer("thong nhat") === normalizeAnswer(PUZZLE.keyword) &&
    hasValidSpacing("thong nhat", PUZZLE.keyword)
);
assert(
  "keyword intra-word space rejected",
  !hasValidSpacing("THO NG NHAT", PUZZLE.keyword)
);

const sampleIds = PUZZLES.slice(0, 25).map((p) => p.id);
const recent20 = sampleIds.slice(0, 20);
const picked = pickRandomPuzzleId(PUZZLES, recent20, () => 0);
assert(
  "pickRandom avoids recent 20 when pool remains",
  picked != null && !recent20.includes(picked),
  String(picked)
);
const tiny = PUZZLES.slice(0, 3);
const allRecent = tiny.map((p) => p.id);
const fallback = pickRandomPuzzleId(tiny, allRecent, () => 0);
assert(
  "pickRandom falls back when all recent",
  allRecent.includes(fallback),
  String(fallback)
);
let recent = [];
recent = pushRecentId(recent, "a", 20);
recent = pushRecentId(recent, "b", 20);
assert("pushRecent newest first", recent[0] === "b" && recent[1] === "a");
for (let i = 0; i < 25; i++) recent = pushRecentId(recent, "id" + i, 20);
assert("pushRecent caps at 20", recent.length === 20, String(recent.length));
assert("pushRecent keeps newest", recent[0] === "id24", recent[0]);

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
