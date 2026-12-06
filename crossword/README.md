# Ô chữ luyện não

Game ô chữ kiểu **keyword dọc**, 1 file HTML (`index.html`). Offline.

## Chạy thử
Mở `index.html`, hoặc từ hub root `/` bấm card Ô chữ.
GitHub Pages: `…/TKB_Games/crossword/`

## Chức năng (v2)
- 7–10 hàng ngang + keyword dọc (bộ mẫu: **9** hàng, keyword **THỐNGNHẤT**, chủ đề Giải phóng miền Nam)
- **Ô hồng luôn hiện chữ gợi ý** keyword (không chờ trả lời hàng)
- Chọn hàng → câu hỏi → nhập đáp án · **10 điểm / hàng đúng**
- **Đoán keyword** (kể cả khi 0 hàng đúng): đúng → thắng ngay, điểm = `10×(đúng + chưa mở)`; sai → thua + lộ đáp án
- Chuẩn hóa: bỏ dấu; cách giữa tiếng OK (`HIỆN TẠI` / `HIENTAI`); tách giữa chữ cái → từ chối (`HIỆN T A I`, `HIE NTAI`)
- Đúng hàng: điền + khóa (✓). Sai hàng: khóa, không nhập lại (✕); lúc chơi chưa lộ đáp án hàng
- Kết thúc / bỏ cuộc: lộ đáp án hàng sai hoặc chưa trả lời
- Tiến độ / ván dở: `localStorage` (`crossword_save_v2_*`)
- Hub link · Hướng dẫn · logo TaKebong · Ctrl+Alt+T xem code · Xem lại giữ board cuối

## Test
```bash
cd crossword/tests
npm install
npx playwright install chromium
npm test
```
