# Ô chữ luyện não

Game ô chữ kiểu **keyword dọc**, 1 file HTML (`index.html`). Offline.

## Chạy thử
Mở `index.html`, hoặc từ hub root `/` bấm card Ô chữ.
GitHub Pages: `…/TKB_Games/crossword/`

## Chức năng (v3)
- **≥5 chủ đề** (ngân hàng lớn), mỗi bộ **8–10 hàng** ngang + keyword dọc
- **Ẩn chữ keyword trên lưới** lúc chơi; **gợi ý keyword** (câu hỏi + ô trống) **phía trên** bảng — ô gợi ý chỉ điền khi hàng tương ứng đúng / khi lộ đáp án
- Chọn hàng → câu hỏi → nhập đáp án · **10 điểm / hàng đúng**
- **Đoán keyword** (kể cả khi 0 hàng đúng): đúng → thắng ngay, điểm = `10×(đúng + chưa mở)`; sai → thua + lộ đáp án
- Chuẩn hóa: bỏ dấu; cách giữa tiếng OK (`HIỆN TẠI` / `HIENTAI`); tách giữa chữ cái → từ chối (`HIỆN T A I`, `HIE NTAI`)
- Đúng hàng: điền + khóa (✓). Sai hàng: khóa, không nhập lại (✕); lúc chơi chưa lộ đáp án hàng
- **Thắng** cũng lộ hàng sai + chưa điền; thua / bỏ cuộc lộ như cũ
- Kết thúc: **ô điểm lớn** rõ ràng
- **Xem lại**: bấm hàng → câu hỏi + đáp án màu xanh
- Tiến độ / ván dở: `localStorage` (`crossword_save_v3_*`)
- Hub link · Hướng dẫn · logo TaKebong · Ctrl+Alt+T xem code

## Chủ đề mẫu
| Chủ đề | Keyword | Hàng |
|---|---|---|
| Giải phóng miền Nam | THỐNG NHẤT | 9 |
| Quê hương | QUÊ HƯƠNG | 8 |
| Môi trường | XANH SẠCH | 8 |
| Thể thao | SEA GAMES | 8 |
| Thiên văn | THIÊN VĂN | 8 |
| Ẩm thực Việt | PHỞ HÀ NỘI | 8 |

## Test
```bash
cd crossword/tests
npm install
npx playwright install chromium
npm test
```
