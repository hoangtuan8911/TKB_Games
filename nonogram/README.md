# Nonogram luyện trí não

Game Nonogram (picross) offline, 1 file HTML (`index.html`).

## Chạy thử
Mở `index.html`, hoặc từ hub root `/` / `sudoku/` bấm card Nonogram.
GitHub Pages: `…/TKB_Games/nonogram/`

## Chức năng
- 2 mức: Dễ 15×15 / Khó 20×20
- Toàn bộ lưới + clues + controls trong 1 màn hình mobile (không scroll trang)
- Tô đen · Đánh dấu ✕ · Xoá; kéo (drag) áp mode lên ô trống, không đè ô đã tô/đã ✕
- Số gợi ý khớp đoạn tô từ hai mép được tô xanh từng số; cả hàng/cột khớp đủ dãy thì nền xanh nhạt
- Độ khó cao hơn (mật độ + nhiều clue), đặc biệt Hard 20×20
- Kiểm tra, tự thắng khi đúng hết
- Đồng hồ (bắt đầu sau thao tác đầu, pause khi tab ẩn)
- Lưu ván dở theo mức (localStorage)
- Nút Hướng dẫn

## Test
```bash
cd nonogram/tests
npm install
npm test
```
