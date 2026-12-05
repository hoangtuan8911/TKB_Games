# Minesweeper

Game dò mìn offline, 1 file HTML (`index.html`). Expert cố định: **16×30 · 99 mìn**.

## Chạy thử
Mở `index.html`, hoặc từ hub root `/` bấm card Minesweeper.
GitHub Pages: `…/TKB_Games/minesweeper/`

## Chức năng
- Lưới cố định 16×30, đúng 99 mìn (không Easy/Medium/custom)
- First-click an toàn + flood mở vùng trống
- Mode **Mở** / **Cờ** (mobile-friendly); thanh mode neo cạnh dưới viewport khi zoom và giữ kích thước nút cố định (counter-scale)
- Ô chưa mở đậm + bevel; ô đã mở sáng phẳng (dễ phân biệt trên mobile)
- Pinch-zoom + pan trên lưới (không khoá `user-scalable` / `touch-action: none`); gắn cờ vẫn được khi đã zoom (kể cả khi trình duyệt `pointercancel` thay vì click)
- Chord / double-open quanh số khi đủ cờ (desktop)
- Timer + bộ đếm mìn còn lại (99 − cờ)
- Top 5 best time (localStorage)
- Hub link · Hướng dẫn · logo TaKebong · Ctrl+Alt+T xem code

## Test
```bash
cd minesweeper/tests
npm install
npx playwright install chromium
npm test
```
