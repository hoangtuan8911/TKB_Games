# Ô chữ luyện não

Game ô chữ kiểu **keyword dọc**, 1 file HTML (`index.html`). Offline.

## Chạy thử
Mở `index.html`, hoặc từ hub root `/` bấm card Ô chữ.
GitHub Pages: `…/TKB_Games/crossword/`

## Chức năng
- 7–10 hàng ngang + keyword dọc (bộ mẫu: **8** hàng, keyword **LUYỆNNÃO**)
- Chọn hàng → câu hỏi → nhập đáp án
- Đúng: điền chữ + khóa (✓). Sai: khóa, không nhập lại (✕). Không lộ đáp án khi sai
- Không gợi ý sẵn trong ô trống
- Tiến độ / ván dở: `localStorage`
- Hub link · Hướng dẫn · logo TaKebong · Ctrl+Alt+T xem code · Xem lại khi kết thúc

## Test
```bash
cd crossword/tests
npm install
npx playwright install chromium
npm test
```
