# Sudoku luyện trí não

Game Sudoku 9x9 tự chơi offline, 1 file HTML độc lập (`index.html`), không gọi mạng.
Spec đầy đủ: xem `docs/specs/flash-clue-sudoku/spec.md` (bản v2.0+) trong Agent Store của project.

## Chạy thử
Mở trực tiếp `index.html` bằng trình duyệt, hoặc serve tĩnh:

```bash
cd sudoku
python3 -m http.server 8000 --bind 127.0.0.1
# mở http://127.0.0.1:8000
```

## Chức năng chính
- 3 mức độ: Trung bình (36 ô gợi ý) / Khó (30 ô) / Siêu khó (24 ô), chọn trước hoặc đổi ngay trong màn chơi.
- Đề luôn hiển thị xuyên suốt (không ẩn/flash).
- Luồng điền số: **chọn ô trước, bấm số sau** (number pad hoặc bàn phím 1-9, Backspace/Delete/0 để xoá).
- Ghi chú (bút chì): nút "Bút chì" bật/tắt chế độ ghi nhiều số nhỏ trong 1 ô; ghi chú không được tính khi kiểm tra. Khi điền đáp án chính thức, tự xoá ghi chú số đó ở các ô cùng dòng/cột/khối (F12).
- Tô sáng ô cùng số (F11): bấm 1 số trên bàn phím khi chưa chọn ô nào → tô sáng mọi ô có số đó (chỉ xem); click vào ô đã có số → tô sáng mọi ô khác có cùng số đó.
- Bàn phím số tự ẩn số đã điền đủ 9 lần trên lưới, và hiện số lượng đang có ở góc mỗi nút (F13/F14).
- Bố cục toàn màn hình (F10): lưới → bàn phím → (dưới cùng) Bút chì + Kiểm tra, không cuộn trang, phù hợp màn hình điện thoại.
- Đồng hồ đếm giờ, nút "Kiểm tra" (chỉ báo/tô nền đỏ ô sai đã điền; nút đổi thành "Xóa ô sai"; hiện số lần check), nút "Chơi mới".
- Điểm = hệ số mức độ × 1000 − thời gian(giây) × 2, tối thiểu 0 (hệ số: 1 / 1.5 / 2).

## Test tự động
```bash
cd sudoku/tests
npm install          # chỉ cần 1 lần, cài Playwright
npm test             # chạy cả 2 bộ test dưới đây
npm run test:generator   # TC04: sinh đề (logic thuần, Node.js)
npm run test:ui           # TC01-03, TC05-11 (Playwright, headless Chromium)
```
