# Nonogram luyện trí não

Game Nonogram (picross) offline, 1 file HTML (`index.html`).

## Chạy thử
Mở `index.html`, hoặc từ hub root `/` / `sudoku/` bấm card Nonogram.
GitHub Pages: `…/TKB_Games/nonogram/`

## Chức năng
- 3 mức: Dễ 5×5 / Trung bình 10×10 / Khó 15×15
- Tô đen · Đánh dấu ✕ · Xoá
- Gợi ý hàng/cột, Kiểm tra, tự thắng khi đúng hết
- Đồng hồ (bắt đầu sau thao tác đầu, pause khi tab ẩn)
- Lưu ván dở theo mức (localStorage)
- Nút Hướng dẫn

## Test
```bash
cd nonogram/tests
npm install
npm test
```
