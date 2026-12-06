# Ô chữ luyện não

Game ô chữ kiểu **keyword dọc**, 1 file HTML (`index.html`). Offline.

## Chạy thử
Mở `index.html`, hoặc từ hub root `/` bấm card Ô chữ.
GitHub Pages: `…/TKB_Games/crossword/`

## Chức năng
- 7–10 hàng ngang + keyword dọc (bộ mẫu: **8** hàng, keyword **LUYỆNNÃO**)
- Chọn hàng → câu hỏi → nhập đáp án
- Đúng: điền chữ + khóa (✓). Sai: khóa, không nhập lại (✕); lúc chơi chưa lộ đáp án
- Kết thúc thắng/thua: hàng sai hiện đáp án đúng. **Bỏ cuộc** (+ xác nhận) → kết thúc và lộ đáp án mọi hàng sai/chưa trả lời
- Không gợi ý sẵn trong ô trống
- Tiến độ / ván dở: `localStorage`
- Hub link · Hướng dẫn · logo TaKebong · Ctrl+Alt+T xem code · Xem lại giữ board cuối

## Test
```bash
cd crossword/tests
npm install
npx playwright install chromium
npm test
```
