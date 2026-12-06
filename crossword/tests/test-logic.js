/**
 * Pure logic checks for crossword keyword helpers (mirrors rules in index.html) — v3.
 */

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

function hasValidSpacing(raw, expected) {
  const guessSpaced = spacedNormalized(raw);
  const expectedSpaced = spacedNormalized(expected);
  if (!guessSpaced) return false;
  if (!guessSpaced.includes(" ")) return true;
  return guessSpaced === expectedSpaced;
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
  if (phase === "won" && status === "open") return true; // win reveals unfilled
  if (isKey) return false; // keyword hidden on grid during play
  return false;
}

function shouldShowRowLetters(status, phase) {
  if (status === "correct") return true;
  if (!shouldRevealAnswers(phase)) return false;
  if (status === "wrong") return true;
  if (phase === "won" && status === "open") return true;
  return false;
}

const PUZZLES = [
  {
    id: "giai-phong-mien-nam-v3",
    keyword: "THỐNG NHẤT",
    rows: [
      { answer: "TỔ QUỐC", keyIndex: 0 },
      { answer: "HỒ CHÍ MINH", keyIndex: 0 },
      { answer: "CỐ ĐÔ", keyIndex: 1 },
      { answer: "MIỀN NAM", keyIndex: 4 },
      { answer: "GIẢI PHÓNG", keyIndex: 0 },
      { answer: "CHIẾN DỊCH", keyIndex: 4 },
      { answer: "HÒA BÌNH", keyIndex: 0 },
      { answer: "ĐẤT NƯỚC", keyIndex: 1 },
      { answer: "TỰ DO", keyIndex: 0 }
    ]
  },
  {
    id: "que-huong-v3",
    keyword: "QUÊ HƯƠNG",
    rows: [
      { answer: "QUÊ", keyIndex: 0 },
      { answer: "DU LỊCH", keyIndex: 1 },
      { answer: "Ê ĐÊ", keyIndex: 0 },
      { answer: "HÀ NỘI", keyIndex: 0 },
      { answer: "NƯỚC", keyIndex: 1 },
      { answer: "CƠM", keyIndex: 1 },
      { answer: "NÚI RỪNG", keyIndex: 0 },
      { answer: "GẠO", keyIndex: 0 }
    ]
  },
  {
    id: "moi-truong-v3",
    keyword: "XANH SẠCH",
    rows: [
      { answer: "XĂNG", keyIndex: 0 },
      { answer: "BAO BÌ", keyIndex: 1 },
      { answer: "NĂNG LƯỢNG", keyIndex: 0 },
      { answer: "HẠN HÁN", keyIndex: 0 },
      { answer: "SẠCH SẼ", keyIndex: 0 },
      { answer: "RẠN SAN HÔ", keyIndex: 1 },
      { answer: "CÂY XANH", keyIndex: 0 },
      { answer: "HỆ SINH THÁI", keyIndex: 0 }
    ]
  },
  {
    id: "the-thao-v3",
    keyword: "SEA GAMES",
    rows: [
      { answer: "SÂN CỎ", keyIndex: 0 },
      { answer: "TENNIS", keyIndex: 1 },
      { answer: "KARATE", keyIndex: 1 },
      { answer: "GHI BÀN", keyIndex: 0 },
      { answer: "MARATHON", keyIndex: 1 },
      { answer: "MÔN", keyIndex: 0 },
      { answer: "PENALTY", keyIndex: 1 },
      { answer: "SÚT", keyIndex: 0 }
    ]
  },
  {
    id: "thien-van-v3",
    keyword: "THIÊN VĂN",
    rows: [
      { answer: "TINH VÂN", keyIndex: 0 },
      { answer: "HÀNH TINH", keyIndex: 0 },
      { answer: "TRÁI ĐẤT", keyIndex: 3 },
      { answer: "HÊLI", keyIndex: 1 },
      { answer: "NGÂN HÀ", keyIndex: 0 },
      { answer: "VŨ TRỤ", keyIndex: 0 },
      { answer: "MẶT TRĂNG", keyIndex: 5 },
      { answer: "NAM CỰC", keyIndex: 0 }
    ]
  },
  {
    id: "am-thuc-viet-v3",
    keyword: "PHỞ HÀ NỘI",
    rows: [
      { answer: "PHỞ", keyIndex: 0 },
      { answer: "HỦ TIẾU", keyIndex: 0 },
      { answer: "PHỞ GÀ", keyIndex: 2 },
      { answer: "HÀ NỘI", keyIndex: 0 },
      { answer: "CÀ PHÊ", keyIndex: 1 },
      { answer: "NƯỚC MẮM", keyIndex: 0 },
      { answer: "NỘM", keyIndex: 1 },
      { answer: "BIA HƠI", keyIndex: 1 }
    ]
  }
];

const PUZZLE = PUZZLES[0];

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

console.log("Crossword logic tests (v3)");

assert("bank has ≥5 packs", PUZZLES.length >= 5, String(PUZZLES.length));

PUZZLES.forEach((p) => {
  const n = displayLetters(p.keyword).length;
  assert(
    p.id + " rows 8–10",
    n >= 8 && n <= 10 && p.rows.length === n,
    n + "/" + p.rows.length
  );
  assert(p.id + " validates", validatePuzzle(p) === null, validatePuzzle(p));
});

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

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
