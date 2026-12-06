# Ô chữ luyện não

Game ô chữ kiểu **keyword dọc**. Offline (HTML + `packs-data.js`).

## Chạy thử
Mở `index.html`, hoặc từ hub root `/` bấm card Ô chữ.
GitHub Pages: `…/TKB_Games/crossword/`

## Chức năng (v3 + ngân hàng lớn)
- **~200 bộ đề** offline, **nhiều chủ đề**; mỗi ván **random**, tránh **20 id gần nhất** (`localStorage` key `crossword_recent_v3`)
- Mỗi bộ **8–10 hàng** ngang + keyword dọc
- **Ẩn chữ keyword trên lưới** lúc chơi; **gợi ý keyword** (câu hỏi + ô trống) **phía trên** bảng
- Chọn hàng → câu hỏi → nhập **từng ô chữ** (N = độ dài đáp án bỏ khoảng trắng); gõ sang ô tiếp, Backspace về ô trước · **10 điểm / hàng đúng**
- **Đoán keyword** (cùng UI ô chữ): đúng → thắng ngay, điểm = `10×(đúng + chưa mở)`; sai → thua + lộ đáp án
- Chuẩn hóa khi kiểm tra: bỏ dấu (Telex/có dấu OK); không cần gõ khoảng trắng
- **Thắng** cũng lộ hàng sai + chưa điền; **Xem lại**: bấm hàng → câu hỏi + đáp án xanh
- Tiến độ: `crossword_save_v3_*`

## Ngân hàng & thêm bộ mới
- File data: **`crossword/packs-data.js`** (`window.CROSSWORD_PACKS`)
- Generator (tuỳ chọn): `node crossword/tools/generate-packs.js`
- **Clue quality:** câu hỏi không chứa từ đáp án; gợi ý keyword mơ hồ (vd. «tỉnh miền Trung» chứ không «Phong Nha→Quảng Bình»). Generator/`validatePuzzle` chặn leak token.
- Thêm tay: chỉnh object trong `packs-data.js` (schema `{ id, title, blurb, keyword, keywordClue, rows }`), validate keyword 8–10 chữ khớp `keyIndex` + không lộ đáp án trong clue, rồi **push `main`**.

## Test
```bash
cd crossword/tests
npm install
npx playwright install chromium
npm test
```
