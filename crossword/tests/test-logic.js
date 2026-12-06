/**
 * Pure logic checks for crossword keyword helpers (mirrors rules in index.html).
 */

function normalizeAnswer(raw) {
  return String(raw || "")
    .normalize("NFC")
    .toLocaleUpperCase("vi")
    .replace(/[\s.\-_/]/g, "");
}

function lettersOf(answer) {
  return normalizeAnswer(answer).split("");
}

function validatePuzzle(puzzle) {
  const kw = lettersOf(puzzle.keyword);
  if (kw.length < 7 || kw.length > 10) {
    return "Keyword phải 7–10 chữ, nhận được " + kw.length;
  }
  if (puzzle.rows.length !== kw.length) {
    return "Số hàng phải bằng độ dài keyword";
  }
  for (let i = 0; i < puzzle.rows.length; i++) {
    const row = puzzle.rows[i];
    const letters = lettersOf(row.answer);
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

/** Mirror: after end/win/surrender, wrong rows reveal answers. */
function shouldRevealAnswers(phase) {
  return phase === "won" || phase === "ended";
}

function markOpenRowsWrong(statuses) {
  return statuses.map((s) => (s === "open" ? "wrong" : s));
}

function cellShowsLetter(status, phase) {
  if (status === "correct") return true;
  if (shouldRevealAnswers(phase) && status === "wrong") return true;
  return false;
}

const PUZZLE = {
  id: "luyen-nao-v1",
  keyword: "LUYỆNNÃO",
  rows: [
    { answer: "LOGIC", keyIndex: 0 },
    { answer: "TRÍTUỆ", keyIndex: 4 },
    { answer: "HUYHIỆU", keyIndex: 2 },
    { answer: "HIỆNTẠI", keyIndex: 2 },
    { answer: "NÃOBỘ", keyIndex: 0 },
    { answer: "NGUYÊNLÝ", keyIndex: 0 },
    { answer: "NHÃNQUAN", keyIndex: 2 },
    { answer: "TOÁNHỌC", keyIndex: 1 }
  ]
};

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

console.log("Crossword logic tests");

assert("keyword length 7–10", lettersOf(PUZZLE.keyword).length === 8);
assert("row count matches keyword", PUZZLE.rows.length === lettersOf(PUZZLE.keyword).length);
assert("sample puzzle validates", validatePuzzle(PUZZLE) === null, validatePuzzle(PUZZLE));

assert(
  "normalize strips spaces & uppercases vi",
  normalizeAnswer(" trí tuệ ") === "TRÍTUỆ",
  normalizeAnswer(" trí tuệ ")
);
assert(
  "normalize accepts already compact",
  normalizeAnswer("LUYỆNNÃO") === "LUYỆNNÃO"
);
assert(
  "wrong answer does not match",
  normalizeAnswer("sai") !== normalizeAnswer(PUZZLE.rows[0].answer)
);

const kw = lettersOf(PUZZLE.keyword);
PUZZLE.rows.forEach((row, i) => {
  const letters = lettersOf(row.answer);
  assert(
    "row " + (i + 1) + " key letter = " + kw[i],
    letters[row.keyIndex] === kw[i],
    letters[row.keyIndex]
  );
});

assert("maxLeftPad >= 0", maxLeftPad(PUZZLE.rows) >= 0);
assert(
  "maxLeftPad equals max keyIndex",
  maxLeftPad(PUZZLE.rows) === Math.max(...PUZZLE.rows.map((r) => r.keyIndex))
);

assert(
  "reject keyword too short",
  validatePuzzle({ keyword: "ABC", rows: [{ answer: "A", keyIndex: 0 }] }) !== null
);
assert(
  "reject mismatched key letter",
  validatePuzzle({
    keyword: "LUYỆNNÃO",
    rows: PUZZLE.rows.map((r, i) =>
      i === 0 ? { answer: "XXXXX", keyIndex: 0 } : r
    )
  }) !== null
);

const openAll = Array(8).fill("open");
assert("not allLocked when open", !allLocked(openAll));
const mixed = ["correct", "wrong", "correct", "wrong", "correct", "wrong", "correct", "wrong"];
assert("allLocked when every row locked", allLocked(mixed));
assert("countCorrect on mixed = 4", countCorrect(mixed) === 4);

assert("no reveal while playing", !shouldRevealAnswers("playing"));
assert("reveal when ended", shouldRevealAnswers("ended"));
assert("reveal when won", shouldRevealAnswers("won"));
assert(
  "wrong cell hidden during play",
  !cellShowsLetter("wrong", "playing")
);
assert(
  "wrong cell shown after end",
  cellShowsLetter("wrong", "ended")
);
assert(
  "correct cell always shown",
  cellShowsLetter("correct", "playing") && cellShowsLetter("correct", "ended")
);

const mid = ["correct", "open", "wrong", "open", "open", "open", "open", "open"];
const afterSurrender = markOpenRowsWrong(mid);
assert(
  "surrender marks open as wrong",
  afterSurrender.every((s, i) =>
    mid[i] === "open" ? s === "wrong" : s === mid[i]
  ),
  JSON.stringify(afterSurrender)
);
assert("surrender locks all rows", allLocked(afterSurrender));
assert("surrender keeps prior correct count", countCorrect(afterSurrender) === 1);

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
