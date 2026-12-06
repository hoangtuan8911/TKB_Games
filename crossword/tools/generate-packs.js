#!/usr/bin/env node
/**
 * Sinh ngân hàng ~200 bộ ô chữ offline (keyword dọc 8–10 chữ).
 * Chạy: node crossword/tools/generate-packs.js
 * Ghi: crossword/packs-data.js
 */
"use strict";

function stripAccents(raw) {
  return String(raw || "")
    .replace(/đ/gi, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function displayLetters(answer) {
  return String(answer || "")
    .normalize("NFC")
    .toLocaleUpperCase("vi")
    .replace(/[\s.\-_/]/g, "")
    .split("");
}

function validatePuzzle(puzzle) {
  const kw = displayLetters(puzzle.keyword);
  if (kw.length < 8 || kw.length > 10) {
    return "Keyword phải 8–10 chữ, nhận được " + kw.length;
  }
  if (puzzle.rows.length !== kw.length) {
    return "Số hàng phải bằng độ dài keyword";
  }
  for (let i = 0; i < puzzle.rows.length; i++) {
    const row = puzzle.rows[i];
    const letters = displayLetters(row.answer);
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

function slugify(title, n) {
  const base = stripAccents(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return base + "-p" + String(n).padStart(3, "0");
}

/** Từ điển dùng chung: answer → clue. Nhiều chủ đề dùng chung pool chữ. */
const LEXICON = [
  // —— chung / đa dụng ——
  ["ÁO DÀI", "Trang phục truyền thống Việt Nam (2 tiếng)."],
  ["ÂN TÌNH", "Tình cảm gắn bó, biết ơn (2 tiếng)."],
  ["ẢNH", "Bức hình chụp (1 tiếng)."],
  ["ÂM NHẠC", "Nghệ thuật giai điệu và nhịp (2 tiếng)."],
  ["ÂN ĐỨC", "Công ơn và phẩm chất tốt (2 tiếng)."],
  ["BẢN ĐỒ", "Hình vẽ địa lý các vùng đất (2 tiếng)."],
  ["BẢO TÀNG", "Nơi trưng bày hiện vật lịch sử (2 tiếng)."],
  ["BẠN BÈ", "Những người thân thiết cùng chơi (2 tiếng)."],
  ["BÀI HÁT", "Tác phẩm thanh nhạc (2 tiếng)."],
  ["BÀN TAY", "Phần cuối chi trên của người (2 tiếng)."],
  ["BÁO CHÍ", "Ngành truyền thông in và số (2 tiếng)."],
  ["BÃO", "Hiện tượng gió mạnh kèm mưa lớn (1 tiếng)."],
  ["BÃI BIỂN", "Dải cát ven biển để nghỉ mát (2 tiếng)."],
  ["BẮC", "Phương hướng đối diện Nam (1 tiếng)."],
  ["BẮC BỘ", "Vùng địa lý phía Bắc Việt Nam (2 tiếng)."],
  ["BÉ", "Trẻ nhỏ (1 tiếng)."],
  ["BẾP", "Nơi nấu nướng trong nhà (1 tiếng)."],
  ["BIỂN", "Khối nước mặn lớn (1 tiếng)."],
  ["BIỂN ĐÔNG", "Vùng biển phía Đông Việt Nam (2 tiếng)."],
  ["BINH", "Người lính (1 tiếng)."],
  ["BÓNG ĐÁ", "Môn thể thao đá bóng vào lưới (2 tiếng)."],
  ["BÓNG RỔ", "Môn ném bóng vào rổ (2 tiếng)."],
  ["BÚT", "Dụng cụ viết (1 tiếng)."],
  ["CÀ PHÊ", "Thức uống từ hạt rang xay (2 tiếng)."],
  ["CẢM ƠN", "Lời tỏ lòng biết ơn (2 tiếng)."],
  ["CẢNH", "Quang cảnh nhìn thấy (1 tiếng)."],
  ["CÂY", "Thực vật thân gỗ (1 tiếng)."],
  ["CÂY XANH", "Thực vật giúp lọc không khí đô thị (2 tiếng)."],
  ["CHÁY", "Ngọn lửa đang thiêu đốt (1 tiếng)."],
  ["CHÈ", "Đồ uống từ lá; cũng món tráng miệng (1 tiếng)."],
  ["CHIẾN DỊCH", "Cuộc hành quân lớn có mục tiêu (2 tiếng)."],
  ["CHIM", "Động vật có cánh biết bay (1 tiếng)."],
  ["CHỢ", "Nơi mua bán hàng hóa (1 tiếng)."],
  ["CHỦ TỊCH", "Người đứng đầu một tổ chức (2 tiếng)."],
  ["CHÚC MỪNG", "Lời tỏ niềm vui với ai đó (2 tiếng)."],
  ["CƠM", "Món ăn chính từ gạo (1 tiếng)."],
  ["CỐ ĐÔ", "Kinh đô xưa của một quốc gia (2 tiếng)."],
  ["CÔNG NGHỆ", "Ứng dụng khoa học vào đời sống (2 tiếng)."],
  ["CÔNG VIÊN", "Khu cây xanh công cộng trong phố (2 tiếng)."],
  ["CỬA SỔ", "Ô tường để ánh sáng vào nhà (2 tiếng)."],
  ["CUỘC SỐNG", "Đời sống hàng ngày của con người (2 tiếng)."],
  ["DANH NHÂN", "Người nổi tiếng vì công lao (2 tiếng)."],
  ["DÂN TỘC", "Cộng đồng người cùng nguồn gốc văn hóa (2 tiếng)."],
  ["DÒNG SÔNG", "Luồng nước chảy dài trên đất (2 tiếng)."],
  ["DU LỊCH", "Đi thăm thú nhiều nơi để nghỉ ngơi (2 tiếng)."],
  ["ĐẠI DƯƠNG", "Khối nước mặn rất rộng lớn (2 tiếng)."],
  ["ĐÀ NẴNG", "Thành phố ven biển miền Trung (2 tiếng)."],
  ["ĐẢO", "Đất nổi giữa nước (1 tiếng)."],
  ["ĐẤT", "Phần bề mặt Trái Đất để canh tác (1 tiếng)."],
  ["ĐẤT NƯỚC", "Quốc gia, non sông gấm vóc (2 tiếng)."],
  ["ĐÈN", "Nguồn sáng nhân tạo (1 tiếng)."],
  ["ĐÈN LỒNG", "Đồ trang trí ánh sáng ngày Tết Trung thu (2 tiếng)."],
  ["ĐIỆN", "Năng lượng dùng cho thiết bị (1 tiếng)."],
  ["ĐIỆN THOẠI", "Thiết bị liên lạc di động (2 tiếng)."],
  ["ĐI BỘ", "Di chuyển bằng chân (2 tiếng)."],
  ["ĐỒI", "Gò đất cao vừa phải (1 tiếng)."],
  ["ĐỘI", "Nhóm người cùng thi đấu hoặc làm việc (1 tiếng)."],
  ["ĐÔNG", "Phương mặt trời mọc (1 tiếng)."],
  ["ĐỒNG BẰNG", "Vùng đất bằng phẳng, màu mỡ (2 tiếng)."],
  ["ĐỒNG HỒ", "Dụng cụ đo thời gian (2 tiếng)."],
  ["ĐỘNG VẬT", "Sinh vật biết di chuyển, không phải thực vật (2 tiếng)."],
  ["Ê ĐÊ", "Dân tộc thiểu số ở Tây Nguyên (2 tiếng)."],
  ["GẠO", "Hạt lương thực làm nên cơm (1 tiếng)."],
  ["GIA ĐÌNH", "Tập hợp người thân cùng sống (2 tiếng)."],
  ["GIẢI PHÓNG", "Hành động đưa vùng đất thoát chiếm đóng (2 tiếng)."],
  ["GIÁO DỤC", "Hoạt động dạy và học (2 tiếng)."],
  ["GIÓ", "Không khí chuyển động (1 tiếng)."],
  ["GHI BÀN", "Đưa bóng vào lưới đối phương (2 tiếng)."],
  ["HÀ NỘI", "Thủ đô Việt Nam (2 tiếng)."],
  ["HÀNH TINH", "Thiên thể quay quanh một ngôi sao (2 tiếng)."],
  ["HẠN HÁN", "Tình trạng thiếu mưa kéo dài (2 tiếng)."],
  ["HẢI ĐẢO", "Đảo nằm ngoài khơi (2 tiếng)."],
  ["HẢI QUÂN", "Lực lượng quân sự trên biển (2 tiếng)."],
  ["HÁT", "Phát ra lời có giai điệu (1 tiếng)."],
  ["HẾT", "Không còn nữa (1 tiếng)."],
  ["HÊLI", "Khí nhẹ, phổ biến trong sao (1 tiếng)."],
  ["HÌNH", "Dạng bề ngoài của vật (1 tiếng)."],
  ["HỒ", "Ao nước lớn tự nhiên hoặc nhân tạo (1 tiếng)."],
  ["HỒ CHÍ MINH", "Lãnh tụ cách mạng Việt Nam (3 tiếng)."],
  ["HÒA BÌNH", "Trạng thái không còn chiến tranh (2 tiếng)."],
  ["HỌC", "Tiếp thu kiến thức (1 tiếng)."],
  ["HỌC SINH", "Người đang học ở trường phổ thông (2 tiếng)."],
  ["HỘI", "Cuộc tụ họp nhiều người (1 tiếng)."],
  ["HỒI KÝ", "Tác phẩm kể lại đời mình (2 tiếng)."],
  ["HỒNG", "Màu đỏ nhạt; cũng tên quả (1 tiếng)."],
  ["HỦ TIẾU", "Món nước miền Nam, sợi trong (2 tiếng)."],
  ["HUẾ", "Cố đô miền Trung Việt Nam (1 tiếng)."],
  ["ÍCH", "Lợi ích mang lại (1 tiếng)."],
  ["KẾT BẠN", "Trở thành bạn với ai đó (2 tiếng)."],
  ["KHÍ", "Trạng thái vật chất không định hình (1 tiếng)."],
  ["KHOA HỌC", "Hệ thống tri thức nghiên cứu tự nhiên (2 tiếng)."],
  ["KHÔNG KHÍ", "Hỗn hợp khí quanh Trái Đất (2 tiếng)."],
  ["KHÓA", "Dụng cụ khóa cửa (1 tiếng)."],
  ["KIÊN GIANG", "Tỉnh miền Tây Nam Bộ (2 tiếng)."],
  ["KIM", "Loại kim loại; cũng kim may (1 tiếng)."],
  ["KINH", "Sách kinh điển; cũng kinh đô (1 tiếng)."],
  ["LÀNG", "Đơn vị cư trú nông thôn (1 tiếng)."],
  ["LÀNG XÃ", "Cộng đồng nông thôn Việt (2 tiếng)."],
  ["LÁ", "Bộ phận xanh của cây (1 tiếng)."],
  ["LÃO", "Người già (1 tiếng)."],
  ["LỊCH SỬ", "Quá khứ của dân tộc, nhân loại (2 tiếng)."],
  ["LỬA", "Ngọn cháy (1 tiếng)."],
  ["LƯƠNG", "Tiền công nhận được (1 tiếng)."],
  ["MÂY", "Đám hơi nước trên trời (1 tiếng)."],
  ["MẶT", "Phía trước đầu; cũng bề mặt (1 tiếng)."],
  ["MẶT TRĂNG", "Vệ tinh tự nhiên của Trái Đất (2 tiếng)."],
  ["MẶT TRỜI", "Ngôi sao trung tâm Hệ Mặt Trời (2 tiếng)."],
  ["MÁY", "Thiết bị cơ khí hoặc điện (1 tiếng)."],
  ["MÁY TÍNH", "Thiết bị xử lý thông tin (2 tiếng)."],
  ["MẸ", "Người sinh ra và nuôi dưỡng con (1 tiếng)."],
  ["MIỀN", "Vùng địa lý lớn (1 tiếng)."],
  ["MIỀN NAM", "Phần lãnh thổ phía Nam Việt Nam (2 tiếng)."],
  ["MÓN", "Một bộ môn hoặc món ăn (1 tiếng)."],
  ["MÙA", "Khoảng thời gian trong năm theo khí hậu (1 tiếng)."],
  ["MÙA XUÂN", "Mùa đầu năm, hoa nở (2 tiếng)."],
  ["MƯA", "Nước từ mây rơi xuống (1 tiếng)."],
  ["NAM", "Phương hướng đối diện Bắc (1 tiếng)."],
  ["NAM CỰC", "Cực địa lý phía Nam Trái Đất (2 tiếng)."],
  ["NĂM", "Đơn vị thời gian 12 tháng (1 tiếng)."],
  ["NĂNG LƯỢNG", "Khả năng sinh công (2 tiếng)."],
  ["NỀN", "Phần đế, cơ sở (1 tiếng)."],
  ["NGÀY", "Khoảng 24 giờ (1 tiếng)."],
  ["NGÂN HÀ", "Hệ sao chứa Hệ Mặt Trời (2 tiếng)."],
  ["NGÔI SAO", "Thiên thể tự phát sáng (2 tiếng)."],
  ["NGƯỜI", "Sinh vật loài người (1 tiếng)."],
  ["NHÀ", "Nơi ở của gia đình (1 tiếng)."],
  ["NHÀ CỬA", "Công trình để ở (2 tiếng)."],
  ["NHẠC", "Âm thanh có giai điệu (1 tiếng)."],
  ["NHỊP", "Nhịp điệu trong âm nhạc hoặc thơ (1 tiếng)."],
  ["NÓI", "Phát ra lời nói (1 tiếng)."],
  ["NỘM", "Món rau/trái trộn chua ngọt (1 tiếng)."],
  ["NÔNG", "Liên quan nông nghiệp (1 tiếng)."],
  ["NÔNG DÂN", "Người làm ruộng (2 tiếng)."],
  ["NÚI", "Địa hình cao lớn (1 tiếng)."],
  ["NÚI RỪNG", "Địa hình cao và khu cây cối rậm (2 tiếng)."],
  ["NƯỚC", "Chất lỏng thiết yếu; cũng quốc gia (1 tiếng)."],
  ["NƯỚC MẮM", "Gia vị lên men từ cá và muối (2 tiếng)."],
  ["ỐC", "Động vật thân mềm có vỏ xoắn (1 tiếng)."],
  ["ÔNG", "Người đàn ông lớn tuổi; ông nội (1 tiếng)."],
  ["PHỞ", "Món bánh đa + nước dùng thịt (1 tiếng)."],
  ["PHỞ GÀ", "Biến thể phở dùng thịt gà (2 tiếng)."],
  ["PHIM", "Tác phẩm điện ảnh (1 tiếng)."],
  ["PHỐ", "Đường trong thành phố (1 tiếng)."],
  ["PHONG CẢNH", "Quang cảnh thiên nhiên đẹp (2 tiếng)."],
  ["QUẢ", "Phần chín của cây, thường ăn được (1 tiếng)."],
  ["QUÂN", "Lực lượng vũ trang (1 tiếng)."],
  ["QUÊ", "Nơi chôn nhau cắt rốn (1 tiếng)."],
  ["QUỐC GIA", "Đất nước có chủ quyền (2 tiếng)."],
  ["QUỐC KỲ", "Lá cờ của một nước (2 tiếng)."],
  ["RẠN SAN HÔ", "Hệ sinh thái biển dễ tổn thương (3 tiếng)."],
  ["RỪNG", "Khu đất rộng nhiều cây lớn (1 tiếng)."],
  ["SÁCH", "Tập giấy in chữ để đọc (1 tiếng)."],
  ["SẠCH SẼ", "Không bẩn, gọn gàng (2 tiếng)."],
  ["SÂN", "Khu đất trống trước nhà hoặc thi đấu (1 tiếng)."],
  ["SÂN CỎ", "Mặt sân bóng đá tự nhiên (2 tiếng)."],
  ["SEA GAMES", "Đại hội thể thao Đông Nam Á (2 từ)."],
  ["SÔNG", "Dòng nước ngọt chảy ra biển (1 tiếng)."],
  ["SƯƠNG", "Hạt nước nhỏ đọng ban sớm (1 tiếng)."],
  ["SÚT", "Đá bóng bằng chân (1 tiếng)."],
  ["TÁO", "Loại quả tròn, giòn (1 tiếng)."],
  ["TÀU", "Phương tiện đi trên nước (1 tiếng)."],
  ["TÂY", "Phương mặt trời lặn (1 tiếng)."],
  ["TẾT", "Ngày lễ đầu năm âm lịch (1 tiếng)."],
  ["THẦY", "Người dạy học (1 tiếng)."],
  ["THỂ THAO", "Hoạt động rèn luyện thể chất (2 tiếng)."],
  ["THIÊN NHIÊN", "Thế giới tự nhiên quanh ta (2 tiếng)."],
  ["THIÊN VĂN", "Khoa học nghiên cứu thiên thể (2 tiếng)."],
  ["THƠ", "Thể loại văn vần (1 tiếng)."],
  ["THỜI GIAN", "Đại lượng đo sự trôi đi của sự việc (2 tiếng)."],
  ["THUỐC", "Chất dùng để chữa bệnh (1 tiếng)."],
  ["THƯ VIỆN", "Nơi lưu trữ và cho mượn sách (2 tiếng)."],
  ["TINH VÂN", "Đám khí bụi phát sáng trên trời (2 tiếng)."],
  ["TỔ QUỐC", "Đất nước thiêng liêng (2 tiếng)."],
  ["TỰ DO", "Quyền sống không bị áp bức (2 tiếng)."],
  ["TRÁI ĐẤT", "Hành tinh chúng ta đang sống (2 tiếng)."],
  ["TRĂNG", "Vệ tinh của Trái Đất (1 tiếng)."],
  ["TRẺ", "Người còn nhỏ tuổi (1 tiếng)."],
  ["TRƯỜNG", "Nơi dạy và học (1 tiếng)."],
  ["TRƯỜNG HỌC", "Cơ sở giáo dục (2 tiếng)."],
  ["VĂN HÓA", "Toàn bộ giá trị tinh thần của cộng đồng (2 tiếng)."],
  ["VĂN HỌC", "Nghệ thuật dùng ngôn từ (2 tiếng)."],
  ["VẼ", "Tạo hình bằng màu, nét (1 tiếng)."],
  ["VƯỜN", "Khu đất trồng cây (1 tiếng)."],
  ["VŨ TRỤ", "Toàn bộ không gian và vật chất (2 tiếng)."],
  ["XĂNG", "Nhiên liệu lỏng cho xe (1 tiếng)."],
  ["XE", "Phương tiện giao thông có bánh (1 tiếng)."],
  ["XE ĐẠP", "Phương tiện hai bánh đạp chân (2 tiếng)."],
  ["XƯA", "Thời đã qua lâu (1 tiếng)."],
  ["Y TẾ", "Ngành chăm sóc sức khỏe (2 tiếng)."],
  ["YÊU", "Tình cảm thương mến sâu sắc (1 tiếng)."],
  // thêm từ ngắn phong phú chữ cái
  ["AN", "Yên ổn (1 tiếng)."],
  ["AO", "Hố nước nhỏ nuôi cá (1 tiếng)."],
  ["ÁNH", "Ánh sáng (1 tiếng)."],
  ["ÂM", "Tiếng phát ra (1 tiếng)."],
  ["BA", "Số 3; cũng bố (1 tiếng)."],
  ["BÀ", "Người phụ nữ lớn tuổi (1 tiếng)."],
  ["BẠC", "Kim loại quý màu trắng (1 tiếng)."],
  ["BAN", "Nhóm người cùng nhiệm vụ (1 tiếng)."],
  ["BẢO", "Giữ gìn, bảo vệ (1 tiếng)."],
  ["BÉO", "Có nhiều mỡ (1 tiếng)."],
  ["BIA", "Đồ uống có ga từ mạch nha (1 tiếng)."],
  ["BIA HƠI", "Bia tươi bán theo lít (2 tiếng)."],
  ["BỐ", "Người cha (1 tiếng)."],
  ["CA", "Bài hát; cũng đơn vị đo (1 tiếng)."],
  ["CÁ", "Động vật sống dưới nước có vây (1 tiếng)."],
  ["CÁT", "Hạt khoáng nhỏ ở bãi biển (1 tiếng)."],
  ["CẦU", "Công trình bắc qua sông (1 tiếng)."],
  ["CHA", "Người bố (1 tiếng)."],
  ["CHÂN", "Chi dưới của người (1 tiếng)."],
  ["CHỮ", "Ký hiệu viết của ngôn ngữ (1 tiếng)."],
  ["CỎ", "Thực vật thân thảo thấp (1 tiếng)."],
  ["CỘNG", "Phép tính thêm vào (1 tiếng)."],
  ["CỤ", "Ông bà lớn tuổi (1 tiếng)."],
  ["DA", "Lớp ngoài cơ thể (1 tiếng)."],
  ["DÂY", "Sợi dài dùng buộc (1 tiếng)."],
  ["DÉP", "Đồ mang ở chân (1 tiếng)."],
  ["DIỆP", "Lá cây (trong từ lá diệp) (1 tiếng)."],
  ["DO", "Nguyên nhân từ (1 tiếng)."],
  ["ĐÁ", "Khoáng vật rắn (1 tiếng)."],
  ["ĐẠI", "Lớn, to (1 tiếng)."],
  ["ĐÀN", "Nhạc cụ có dây (1 tiếng)."],
  ["ĐẸP", "Có vẻ đẹp (1 tiếng)."],
  ["ĐÊM", "Khoảng tối trong ngày (1 tiếng)."],
  ["ĐỈNH", "Đỉnh cao nhất (1 tiếng)."],
  ["ĐOÀN", "Nhóm người cùng mục đích (1 tiếng)."],
  ["ĐUA", "Thi tốc độ (1 tiếng)."],
  ["ÉP", "Dùng lực nén (1 tiếng)."],
  ["EM", "Người em trong gia đình (1 tiếng)."],
  ["GA", "Trạm tàu; cũng khí đốt (1 tiếng)."],
  ["GÀ", "Gia cầm nuôi lấy thịt, trứng (1 tiếng)."],
  ["GẤU", "Động vật lớn, có lông dày (1 tiếng)."],
  ["GỖ", "Phần thân cây dùng làm đồ (1 tiếng)."],
  ["GỐC", "Phần rễ hoặc nguồn gốc (1 tiếng)."],
  ["HAI", "Số 2 (1 tiếng)."],
  ["HẠT", "Phần nhân để gieo trồng (1 tiếng)."],
  ["HẸN", "Ước hẹn gặp nhau (1 tiếng)."],
  ["HẾT LÒNG", "Dốc toàn bộ tâm sức (2 tiếng)."],
  ["HỌA", "Họa tiết hoặc hội họa (1 tiếng)."],
  ["HOA", "Bông của cây (1 tiếng)."],
  ["HOÀNG", "Thuộc vua chúa; cũng họ (1 tiếng)."],
  ["HÙNG", "Anh hùng, hùng mạnh (1 tiếng)."],
  ["HƯƠNG", "Mùi thơm (1 tiếng)."],
  ["ÍT", "Số lượng nhỏ (1 tiếng)."],
  ["KA", "Chữ cái Latin K (1 tiếng)."],
  ["KARATE", "Võ thuật Nhật Bản (1 từ)."],
  ["KEO", "Chất dính (1 tiếng)."],
  ["KẾT", "Phần cuối; cũng kết nối (1 tiếng)."],
  ["KIM TỰ THÁP", "Công trình đá cổ Ai Cập (3 tiếng)."],
  ["LA", "Ghi nốt nhạc; cũng kêu la (1 tiếng)."],
  ["LÀM", "Thực hiện công việc (1 tiếng)."],
  ["LAN", "Loài hoa lan (1 tiếng)."],
  ["LÊ", "Loại quả lê (1 tiếng)."],
  ["LÊN", "Di chuyển lên cao (1 tiếng)."],
  ["LÍNH", "Người quân nhân (1 tiếng)."],
  ["LỐI", "Đường đi (1 tiếng)."],
  ["LỢI", "Ích lợi (1 tiếng)."],
  ["LUA", "Không dùng; placeholder tránh — skip"],
  ["MARATHON", "Cự ly chạy khoảng 42 km (1 từ)."],
  ["MA", "Trong truyền thuyết: hồn ma (1 tiếng)."],
  ["MAO", "Lông nhỏ (1 tiếng)."],
  ["MÁT", "Dịu, không nóng (1 tiếng)."],
  ["MÈO", "Thú nuôi bắt chuột (1 tiếng)."],
  ["MÍA", "Cây lấy nước ngọt (1 tiếng)."],
  ["MỘT", "Số 1 (1 tiếng)."],
  ["MŨ", "Đồ đội đầu (1 tiếng)."],
  ["NA", "Quả na (1 tiếng)."],
  ["NÊN", "Nên làm (1 tiếng)."],
  ["NẾN", "Que sáp cháy cho ánh sáng (1 tiếng)."],
  ["NÉT", "Đường vẽ hoặc nét chữ (1 tiếng)."],
  ["NGÃ", "Té xuống (1 tiếng)."],
  ["NGỌC", "Đá quý (1 tiếng)."],
  ["NGỦ", "Trạng thái nghỉ ban đêm (1 tiếng)."],
  ["NHẸ", "Không nặng (1 tiếng)."],
  ["NHỚ", "Ghi trong trí nhớ (1 tiếng)."],
  ["NƠI", "Chỗ, địa điểm (1 tiếng)."],
  ["ƠN", "Công ơn (1 tiếng)."],
  ["PHA", "Trộn lẫn (1 tiếng)."],
  ["PHÁP", "Nước Pháp; cũng luật pháp (1 tiếng)."],
  ["PHÉP", "Quyền được làm (1 tiếng)."],
  ["PIN", "Nguồn điện nhỏ (1 tiếng)."],
  ["PENALTY", "Quả phạt đền 11 m (1 từ)."],
  ["QUA", "Đi ngang qua (1 tiếng)."],
  ["QUẠT", "Đồ tạo gió (1 tiếng)."],
  ["QUÀ", "Món biếu tặng (1 tiếng)."],
  ["QUÂN ĐỘI", "Lực lượng vũ trang quốc gia (2 tiếng)."],
  ["RA", "Đi ra ngoài (1 tiếng)."],
  ["RẠP", "Nơi chiếu phim, hát (1 tiếng)."],
  ["RỄ", "Phần cây dưới đất (1 tiếng)."],
  ["RỘNG", "Có bề ngang lớn (1 tiếng)."],
  ["SA", "Rơi xuống (1 tiếng)."],
  ["SẮC", "Màu sắc (1 tiếng)."],
  ["SEN", "Hoa sen (1 tiếng)."],
  ["SỢ", "Cảm giác sợ hãi (1 tiếng)."],
  ["SỨC", "Sức mạnh (1 tiếng)."],
  ["TA", "Chúng ta (1 tiếng)."],
  ["TÀI", "Năng lực, tài năng (1 tiếng)."],
  ["TÁM", "Số 8 (1 tiếng)."],
  ["TÂM", "Trái tim; tâm hồn (1 tiếng)."],
  ["TENNIS", "Môn vợt quốc tế (1 từ)."],
  ["THÊM", "Bổ sung thêm (1 tiếng)."],
  ["THỊ", "Thị xã; cũng thị giác (1 tiếng)."],
  ["THỎ", "Động vật tai dài (1 tiếng)."],
  ["THU", "Mùa thu (1 tiếng)."],
  ["THỦY", "Thuộc nước (1 tiếng)."],
  ["TIÊN", "Nhân vật thần thoại (1 tiếng)."],
  ["TIẾNG", "Ngôn ngữ; âm thanh (1 tiếng)."],
  ["TOÁN", "Môn học về số (1 tiếng)."],
  ["TỔ", "Nơi chim làm tổ; tổ chức nhỏ (1 tiếng)."],
  ["TỐT", "Hay, tốt lành (1 tiếng)."],
  ["TRÀ", "Đồ uống từ lá trà (1 tiếng)."],
  ["TRỐNG", "Nhạc cụ gõ (1 tiếng)."],
  ["TUỔI", "Số năm đã sống (1 tiếng)."],
  ["ƯỚC", "Mong muốn (1 tiếng)."],
  ["VA", "Chạm vào (1 tiếng)."],
  ["VÀNG", "Kim loại quý màu vàng (1 tiếng)."],
  ["VĂN", "Văn chương; cũng họ (1 tiếng)."],
  ["VỊ", "Mùi vị; cũng ngôi vị (1 tiếng)."],
  ["VIỆT", "Thuộc Việt Nam (1 tiếng)."],
  ["VÕ", "Võ thuật (1 tiếng)."],
  ["VUA", "Người đứng đầu triều đại (1 tiếng)."],
  ["XA", "Cách xa (1 tiếng)."],
  ["XANH", "Màu của lá cây (1 tiếng)."],
  ["XUÂN", "Mùa xuân (1 tiếng)."],
  ["Ý", "Ý nghĩ (1 tiếng)."],
  ["YÊN", "Yên ổn; yên ngựa (1 tiếng)."]
].filter((pair) => !/placeholder|skip/i.test(pair[1]));

/** Seed packs thủ công chất lượng cao (giữ v3 cũ). */
const SEED_PACKS = [
  {
    id: "giai-phong-mien-nam-v3",
    title: "Giải phóng miền Nam",
    blurb: "9 hàng · keyword khó cùng chủ đề lịch sử.",
    keyword: "THỐNG NHẤT",
    keywordClue: "Trạng thái đất nước sau 30/4/1975 (2 tiếng).",
    rows: [
      { answer: "TỔ QUỐC", keyIndex: 0, clue: "Đất nước thiêng liêng của mỗi người Việt (2 tiếng)." },
      { answer: "HỒ CHÍ MINH", keyIndex: 0, clue: "Lãnh tụ cách mạng Việt Nam, tên gắn chiến dịch mùa Xuân 1975 (3 tiếng)." },
      { answer: "CỐ ĐÔ", keyIndex: 1, clue: "Kinh đô xưa của một quốc gia (2 tiếng; ví dụ Huế)." },
      { answer: "MIỀN NAM", keyIndex: 4, clue: "Phần lãnh thổ phía Nam được giải phóng ngày 30/4/1975 (2 tiếng)." },
      { answer: "GIẢI PHÓNG", keyIndex: 0, clue: "Hành động đưa một vùng đất thoát khỏi chiếm đóng (2 tiếng)." },
      { answer: "CHIẾN DỊCH", keyIndex: 4, clue: "Cuộc hành quân lớn có mục tiêu chiến lược (2 tiếng; VD … Hồ Chí Minh)." },
      { answer: "HÒA BÌNH", keyIndex: 0, clue: "Trạng thái không còn chiến tranh (2 tiếng)." },
      { answer: "ĐẤT NƯỚC", keyIndex: 1, clue: "Quốc gia, non sông gấm vóc (2 tiếng)." },
      { answer: "TỰ DO", keyIndex: 0, clue: "Quyền được sống và hành động không bị áp bức (2 tiếng)." }
    ]
  },
  {
    id: "que-huong-v3",
    title: "Quê hương",
    blurb: "8 hàng · từ khóa dọc về nơi chôn nhau cắt rốn.",
    keyword: "QUÊ HƯƠNG",
    keywordClue: "Nơi gắn bó với tuổi thơ, nguồn cội (2 tiếng).",
    rows: [
      { answer: "QUÊ", keyIndex: 0, clue: "Nơi chôn nhau cắt rốn (1 tiếng)." },
      { answer: "DU LỊCH", keyIndex: 1, clue: "Đi thăm thú nhiều nơi để nghỉ ngơi, khám phá (2 tiếng)." },
      { answer: "Ê ĐÊ", keyIndex: 0, clue: "Dân tộc thiểu số ở Tây Nguyên (2 tiếng)." },
      { answer: "HÀ NỘI", keyIndex: 0, clue: "Thủ đô Việt Nam (2 tiếng)." },
      { answer: "NƯỚC", keyIndex: 1, clue: "Chất lỏng thiết yếu; cũng chỉ quốc gia (1 tiếng)." },
      { answer: "CƠM", keyIndex: 1, clue: "Món ăn chính từ gạo của người Việt (1 tiếng)." },
      { answer: "NÚI RỪNG", keyIndex: 0, clue: "Địa hình cao và khu cây cối rậm (2 tiếng)." },
      { answer: "GẠO", keyIndex: 0, clue: "Hạt lương thực làm nên cơm (1 tiếng)." }
    ]
  },
  {
    id: "moi-truong-v3",
    title: "Môi trường",
    blurb: "8 hàng · bảo vệ trái đất, sống xanh.",
    keyword: "XANH SẠCH",
    keywordClue: "Hai tính từ mô tả môi trường lý tưởng (2 tiếng).",
    rows: [
      { answer: "XĂNG", keyIndex: 0, clue: "Nhiên liệu lỏng phổ biến cho xe máy, ôtô (1 tiếng)." },
      { answer: "BAO BÌ", keyIndex: 1, clue: "Vật chứa/đóng gói hàng hóa, dễ gây rác thải (2 tiếng)." },
      { answer: "NĂNG LƯỢNG", keyIndex: 0, clue: "Khả năng sinh công; có dạng tái tạo và hóa thạch (2 tiếng)." },
      { answer: "HẠN HÁN", keyIndex: 0, clue: "Tình trạng thiếu mưa kéo dài (2 tiếng)." },
      { answer: "SẠCH SẼ", keyIndex: 0, clue: "Không bẩn, gọn gàng (2 tiếng)." },
      { answer: "RẠN SAN HÔ", keyIndex: 1, clue: "Hệ sinh thái biển dễ tổn thương vì nóng lên toàn cầu (3 tiếng)." },
      { answer: "CÂY XANH", keyIndex: 0, clue: "Thực vật giúp lọc không khí trong đô thị (2 tiếng)." },
      { answer: "HỆ SINH THÁI", keyIndex: 0, clue: "Cộng đồng sinh vật + môi trường sống tương tác (3 tiếng)." }
    ]
  },
  {
    id: "the-thao-v3",
    title: "Thể thao",
    blurb: "8 hàng · đấu trường khu vực Đông Nam Á.",
    keyword: "SEA GAMES",
    keywordClue: "Đại hội thể thao Đông Nam Á (2 từ tiếng Anh).",
    rows: [
      { answer: "SÂN CỎ", keyIndex: 0, clue: "Mặt sân bóng đá tự nhiên (2 tiếng)." },
      { answer: "TENNIS", keyIndex: 1, clue: "Môn vợt quốc tế, chơi đơn hoặc đôi (1 từ)." },
      { answer: "KARATE", keyIndex: 1, clue: "Võ thuật Nhật Bản, đòn đá và đấm (1 từ)." },
      { answer: "GHI BÀN", keyIndex: 0, clue: "Đưa bóng vào lưới đối phương (2 tiếng)." },
      { answer: "MARATHON", keyIndex: 1, clue: "Cự ly chạy đường dài khoảng 42 km (1 từ)." },
      { answer: "MÔN", keyIndex: 0, clue: "Một bộ môn trong chương trình thi đấu (1 tiếng)." },
      { answer: "PENALTY", keyIndex: 1, clue: "Quả phạt đền 11 m (1 từ tiếng Anh)." },
      { answer: "SÚT", keyIndex: 0, clue: "Đá bóng bằng chân (1 tiếng)." }
    ]
  },
  {
    id: "thien-van-v3",
    title: "Thiên văn",
    blurb: "8 hàng · bầu trời, hành tinh, vũ trụ.",
    keyword: "THIÊN VĂN",
    keywordClue: "Khoa học nghiên cứu các thiên thể (2 tiếng).",
    rows: [
      { answer: "TINH VÂN", keyIndex: 0, clue: "Đám khí bụi phát sáng trên bầu trời (2 tiếng)." },
      { answer: "HÀNH TINH", keyIndex: 0, clue: "Thiên thể quay quanh một ngôi sao (2 tiếng)." },
      { answer: "TRÁI ĐẤT", keyIndex: 3, clue: "Hành tinh chúng ta đang sống (2 tiếng)." },
      { answer: "HÊLI", keyIndex: 1, clue: "Khí nhẹ, phổ biến trong sao (1 tiếng)." },
      { answer: "NGÂN HÀ", keyIndex: 0, clue: "Hệ sao chứa Hệ Mặt Trời (2 tiếng)." },
      { answer: "VŨ TRỤ", keyIndex: 0, clue: "Toàn bộ không gian và vật chất tồn tại (2 tiếng)." },
      { answer: "MẶT TRĂNG", keyIndex: 5, clue: "Vệ tinh tự nhiên của Trái Đất (2 tiếng)." },
      { answer: "NAM CỰC", keyIndex: 0, clue: "Cực địa lý phía Nam Trái Đất (2 tiếng)." }
    ]
  },
  {
    id: "am-thuc-viet-v3",
    title: "Ẩm thực Việt",
    blurb: "8 hàng · món ăn gắn với thủ đô.",
    keyword: "PHỞ HÀ NỘI",
    keywordClue: "Món nước nổi tiếng của thủ đô (3 tiếng).",
    rows: [
      { answer: "PHỞ", keyIndex: 0, clue: "Món bánh đa + nước dùng thịt (1 tiếng)." },
      { answer: "HỦ TIẾU", keyIndex: 0, clue: "Món nước miền Nam, sợi trong hơn phở (2 tiếng)." },
      { answer: "PHỞ GÀ", keyIndex: 2, clue: "Biến thể phở dùng thịt gà (2 tiếng)." },
      { answer: "HÀ NỘI", keyIndex: 0, clue: "Thủ đô, cái nôi của phở Bắc (2 tiếng)." },
      { answer: "CÀ PHÊ", keyIndex: 1, clue: "Thức uống từ hạt rang xay (2 tiếng)." },
      { answer: "NƯỚC MẮM", keyIndex: 0, clue: "Gia vị lên men từ cá và muối (2 tiếng)." },
      { answer: "NỘM", keyIndex: 1, clue: "Món rau/trái trộn chua ngọt (1 tiếng)." },
      { answer: "BIA HƠI", keyIndex: 1, clue: "Bia tươi bán theo lít ở vỉa hè (2 tiếng)." }
    ]
  }
];

/** Specs: title, keyword, keywordClue, blurb — generator điền rows từ LEXICON. */
const PACK_SPECS = [
  // giữ seed bằng tay ở trên; dưới đây ~194 bộ sinh tự động
  ["Gia đình", "GIA ĐÌNH", "Tập hợp người thân cùng sống (2 tiếng).", "8 hàng · nhà cửa và tình cảm."],
  ["Trường học", "TRƯỜNG HỌC", "Cơ sở giáo dục phổ thông (2 tiếng).", "9 hàng · lớp, thầy, bạn."],
  ["Văn hóa Việt", "VĂN HÓA", "Giá trị tinh thần cộng đồng (2 tiếng).", "8 hàng · bản sắc dân tộc."],
  ["Thiên nhiên", "THIÊN NHIÊN", "Thế giới tự nhiên quanh ta (2 tiếng).", "10 hàng · núi, sông, biển."],
  ["Công nghệ", "CÔNG NGHỆ", "Ứng dụng khoa học vào đời sống (2 tiếng).", "8 hàng · máy móc hiện đại."],
  ["Âm nhạc", "ÂM NHẠC", "Nghệ thuật giai điệu (2 tiếng).", "8 hàng · bài hát và nhịp."],
  ["Bóng đá", "BÓNG ĐÁ", "Môn thể thao đá bóng (2 tiếng).", "8 hàng · sân cỏ và bàn thắng."],
  ["Du lịch Việt", "DU LỊCH", "Đi thăm thú nhiều nơi (2 tiếng).", "8 hàng · khám phá đất nước."],
  ["Biển đảo", "BIỂN ĐÔNG", "Vùng biển phía Đông Việt Nam (2 tiếng).", "8 hàng · sóng và hải đảo."],
  ["Khoa học", "KHOA HỌC", "Hệ thống tri thức nghiên cứu (2 tiếng).", "8 hàng · khám phá thế giới."],
  ["Y tế", "BỆNH VIỆN", "Nơi khám chữa bệnh (2 tiếng).", "9 hàng · sức khỏe cộng đồng."],
  ["Giao thông", "XE ĐẠP", "Phương tiện hai bánh đạp chân (2 tiếng).", "8 hàng · đường và xe cộ."],
  ["Tết Việt", "TẾT NGUYÊN", "Dịp lễ đầu năm âm lịch (gợi ý 2 tiếng đầu).", "9 hàng · xuân và họ hàng."],
  ["Điện ảnh", "PHIM ẢNH", "Tác phẩm chiếu trên màn ảnh (2 tiếng).", "8 hàng · rạp và câu chuyện."],
  ["Văn học", "VĂN HỌC", "Nghệ thuật dùng ngôn từ (2 tiếng).", "8 hàng · sách và thơ."],
  ["Động vật", "ĐỘNG VẬT", "Sinh vật biết di chuyển (2 tiếng).", "8 hàng · thú và chim."],
  ["Thực vật", "CÂY XANH", "Thực vật giúp lọc không khí (2 tiếng).", "8 hàng · lá và hoa."],
  ["Thời tiết", "MƯA BÃO", "Hiện tượng khí tượng mạnh (2 tiếng).", "8 hàng · nắng mưa gió."],
  ["Núi sông", "NÚI SÔNG", "Địa hình cao và dòng nước (2 tiếng).", "8 hàng · địa lý Việt."],
  ["Nghề nghiệp", "GIÁO VIÊN", "Người dạy học ở trường (2 tiếng).", "8 hàng · công việc hàng ngày."],
  ["Toán học", "SỐ HỌC", "Môn học về số và phép tính (2 tiếng).", "8 hàng · cộng trừ nhân chia."],
  ["Địa lý VN", "ĐỒNG BẰNG", "Vùng đất bằng phẳng màu mỡ (2 tiếng).", "9 hàng · vùng miền Việt Nam."],
  ["Lịch sử VN", "LỊCH SỬ", "Quá khứ của dân tộc (2 tiếng).", "8 hàng · danh nhân và sự kiện."],
  ["Thủ đô", "HÀ NỘI", "Thủ đô Việt Nam (2 tiếng).", "8 hàng · phố cổ và hồ."],
  ["Miền Tây", "SÔNG NƯỚC", "Đặc trưng địa lý miền Tây (2 tiếng).", "8 hàng · kênh rạch."],
  ["Tây Nguyên", "TÂY NGUYÊN", "Cao nguyên phía Nam Trung Bộ (2 tiếng).", "9 hàng · cà phê và núi."],
  ["Biển xanh", "SÓNG BIỂN", "Gợn nước ngoài khơi (2 tiếng).", "8 hàng · cát và gió."],
  ["Bảo vệ xanh", "BẢO VỆ", "Hành động giữ gìn (2 tiếng).", "8 hàng · môi trường sống."],
  ["Năng lượng", "NĂNG LƯỢNG", "Khả năng sinh công (2 tiếng).", "9 hàng · điện và tái tạo."],
  ["Máy tính", "MÁY TÍNH", "Thiết bị xử lý thông tin (2 tiếng).", "8 hàng · số và phần mềm."],
  ["Internet", "MẠNG ẢO", "Không gian kết nối số (2 tiếng).", "8 hàng · liên lạc toàn cầu."],
  ["Robot", "TỰ ĐỘNG", "Chạy mà không cần người điều khiển trực tiếp (2 tiếng).", "8 hàng · máy thông minh."],
  ["Vũ trụ", "VŨ TRỤ", "Toàn bộ không gian vật chất (2 tiếng).", "8 hàng · sao và hành tinh."],
  ["Mặt Trăng", "MẶT TRĂNG", "Vệ tinh tự nhiên Trái Đất (2 tiếng).", "9 hàng · đêm và thủy triều."],
  ["Mặt Trời", "MẶT TRỜI", "Ngôi sao trung tâm hệ (2 tiếng).", "8 hàng · ánh sáng và nhiệt."],
  ["Ngân Hà", "NGÂN HÀ", "Hệ sao chứa Hệ Mặt Trời (2 tiếng).", "8 hàng · dải sáng đêm."],
  ["Thể dục", "THỂ DỤC", "Hoạt động rèn luyện thân thể (2 tiếng).", "8 hàng · khỏe mạnh."],
  ["Bơi lội", "BƠI LỘI", "Di chuyển trong nước (2 tiếng).", "8 hàng · hồ và biển."],
  ["Chạy bộ", "CHẠY BỘ", "Di chuyển nhanh bằng chân (2 tiếng).", "8 hàng · đường chạy."],
  ["Võ thuật", "VÕ THUẬT", "Nghệ thuật chiến đấu (2 tiếng).", "8 hàng · đòn và kỷ luật."],
  ["Cờ vua", "CỜ VUA", "Trò chơi chiến thuật trên bàn kẻ ô (2 tiếng).", "8 hàng · vua và mã."],
  ["Ẩm thực Bắc", "BÚN CHẢ", "Món Hà Nội: bún và thịt nướng (2 tiếng).", "8 hàng · hương vị thủ đô."],
  ["Ẩm thực Nam", "HỦ TIẾU", "Món nước miền Nam (2 tiếng).", "8 hàng · sợi và nước dùng."],
  ["Trà Việt", "TRÀ ĐÁ", "Thức uống mát phổ biến vỉa hè (2 tiếng).", "8 hàng · ấm và ly."],
  ["Cà phê VN", "CÀ PHÊ", "Thức uống từ hạt rang xay (2 tiếng).", "8 hàng · phin và sữa."],
  ["Bánh chưng", "BÁNH CHƯNG", "Bánh Tết gói lá dong (2 tiếng).", "9 hàng · ngày xuân."],
  ["Hoa quả", "TRÁI CÂY", "Quả ăn tươi (2 tiếng).", "8 hàng · ngọt và vitamin."],
  ["Rau xanh", "RAU XANH", "Thực phẩm lá xanh (2 tiếng).", "8 hàng · dinh dưỡng."],
  ["Gạo Việt", "HẠT GẠO", "Hạt lương thực làm cơm (2 tiếng).", "8 hàng · lúa và đồng."],
  ["Làng quê", "LÀNG XÃ", "Cộng đồng nông thôn Việt (2 tiếng).", "8 hàng · cây đa bến nước."],
  ["Nhà sàn", "NHÀ SÀN", "Kiểu nhà sàn dân tộc (2 tiếng).", "8 hàng · gỗ và sàn cao."],
  ["Áo dài", "ÁO DÀI", "Trang phục truyền thống Việt (2 tiếng).", "8 hàng · duyên dáng."],
  ["Nón lá", "NÓN LÁ", "Nón đội đầu làm từ lá (2 tiếng).", "8 hàng · hình ảnh Việt."],
  ["Trống đồng", "TRỐNG ĐỒNG", "Hiện vật văn hóa Đông Sơn (2 tiếng).", "9 hàng · hoa văn cổ."],
  ["Dân ca", "DÂN CA", "Bài hát dân gian (2 tiếng).", "8 hàng · lời quê."],
  ["Cải lương", "CẢI LƯƠNG", "Loại hình sân khấu miền Nam (2 tiếng).", "9 hàng · vọng cổ."],
  ["Chèo", "SÂN KHẤU", "Nơi biểu diễn nghệ thuật (2 tiếng).", "8 hàng · diễn và khán giả."],
  ["Thơ Việt", "THƠ CA", "Thể loại văn vần (2 tiếng).", "8 hàng · vần và nhịp."],
  ["Truyện cổ", "CỔ TÍCH", "Truyện dân gian truyền miệng (2 tiếng).", "8 hàng · tiên và thần."],
  ["Anh hùng", "ANH HÙNG", "Người có công lớn với dân tộc (2 tiếng).", "8 hàng · tấm gương."],
  ["Hòa bình", "HÒA BÌNH", "Không còn chiến tranh (2 tiếng).", "8 hàng · ước nguyện."],
  ["Độc lập", "ĐỘC LẬP", "Tự chủ không lệ thuộc (2 tiếng).", "8 hàng · chủ quyền."],
  ["Tự do", "TỰ DO", "Quyền không bị áp bức (2 tiếng).", "8 hàng · quyền con người."],
  ["Đoàn kết", "ĐOÀN KẾT", "Gắn bó cùng mục tiêu (2 tiếng).", "8 hàng · sức mạnh cộng đồng."],
  ["Tổ quốc", "TỔ QUỐC", "Đất nước thiêng liêng (2 tiếng).", "8 hàng · yêu nước."],
  ["Quốc kỳ", "QUỐC KỲ", "Lá cờ của một nước (2 tiếng).", "8 hàng · biểu tượng."],
  ["Quốc ca", "QUỐC CA", "Bài hát chính thức của nước (2 tiếng).", "8 hàng · nghi lễ."],
  ["Bảo tàng", "BẢO TÀNG", "Nơi trưng bày hiện vật (2 tiếng).", "8 hàng · di sản."],
  ["Di tích", "DI TÍCH", "Dấu tích lịch sử còn lại (2 tiếng).", "8 hàng · bảo tồn."],
  ["Danh thắng", "DANH THẮNG", "Thắng cảnh nổi tiếng (2 tiếng).", "9 hàng · du lịch."],
  ["Vịnh Hạ Long", "HẠ LONG", "Vịnh di sản phía Bắc (2 tiếng).", "8 hàng · đảo đá."],
  ["Phú Quốc", "PHÚ QUỐC", "Đảo lớn miền Tây Nam (2 tiếng).", "8 hàng · biển và tiêu."],
  ["Sa Pa", "CAO NGUYÊN", "Vùng đất cao mát (2 tiếng).", "9 hàng · sương và ruộng bậc."],
  ["Huế", "CỐ ĐÔ", "Kinh đô xưa (2 tiếng).", "8 hàng · sông Hương."],
  ["Hội An", "PHỐ CỔ", "Khu phố cổ di sản (2 tiếng).", "8 hàng · đèn lồng."],
  ["Đà Nẵng", "ĐÀ NẴNG", "Thành phố biển miền Trung (2 tiếng).", "8 hàng · cầu và sóng."],
  ["Sài Gòn", "SÀI GÒN", "Tên quen thuộc TP.HCM (2 tiếng).", "8 hàng · phố thị."],
  ["Cần Thơ", "CẦN THƠ", "Thành phố Tây Nam Bộ (2 tiếng).", "8 hàng · chợ nổi."],
  ["Nha Trang", "NHA TRANG", "Thành phố biển Khánh Hòa (2 tiếng).", "9 hàng · vịnh đẹp."],
  ["Đà Lạt", "ĐÀ LẠT", "Thành phố ngàn hoa (2 tiếng).", "8 hàng · se lạnh."],
  ["Hải Phòng", "HẢI PHÒNG", "Thành phố cảng phía Bắc (2 tiếng).", "9 hàng · biển và tàu."],
  ["Nghệ An", "NGHỆ AN", "Tỉnh miền Trung (2 tiếng).", "8 hàng · quê Bác."],
  ["Thanh Hóa", "THANH HÓA", "Tỉnh Bắc Trung Bộ (2 tiếng).", "9 hàng · biển và đồng."],
  ["Quảng Ninh", "QUẢNG NINH", "Tỉnh có vịnh Hạ Long (2 tiếng).", "9 hàng · than và biển."],
  ["Lào Cai", "LÀO CAI", "Tỉnh biên giới Tây Bắc (2 tiếng).", "8 hàng · núi và chợ."],
  ["Sơn La", "SƠN LA", "Tỉnh Tây Bắc (2 tiếng).", "8 hàng · cao nguyên."],
  ["Điện Biên", "ĐIỆN BIÊN", "Tỉnh gắn chiến thắng 1954 (2 tiếng).", "9 hàng · lịch sử."],
  ["An Giang", "AN GIANG", "Tỉnh miền Tây (2 tiếng).", "8 hàng · núi Sam."],
  ["Kiên Giang", "KIÊN GIANG", "Tỉnh miền Tây Nam Bộ (2 tiếng).", "9 hàng · đảo và biển."],
  ["Bạc Liêu", "BẠC LIÊU", "Tỉnh Đồng bằng sông Cửu Long (2 tiếng).", "8 hàng · đờn ca."],
  ["Cà Mau", "CÀ MAU", "Tỉnh cực Nam Tổ quốc (2 tiếng).", "8 hàng · mũi đất."],
  ["Bình Định", "BÌNH ĐỊNH", "Tỉnh miền Trung (2 tiếng).", "9 hàng · võ và biển."],
  ["Khánh Hòa", "KHÁNH HÒA", "Tỉnh duyên hải Nam Trung (2 tiếng).", "9 hàng · vịnh và đảo."],
  ["Lâm Đồng", "LÂM ĐỒNG", "Tỉnh cao nguyên (2 tiếng).", "8 hàng · trà và hoa."],
  ["Gia Lai", "GIA LAI", "Tỉnh Tây Nguyên (2 tiếng).", "8 hàng · cao su."],
  ["Kon Tum", "KON TUM", "Tỉnh Tây Nguyên (2 tiếng).", "8 hàng · nhà rông."],
  ["Đắk Lắk", "ĐẮK LẮK", "Tỉnh Tây Nguyên (2 tiếng).", "8 hàng · cà phê."],
  ["Bình Dương", "BÌNH DƯƠNG", "Tỉnh công nghiệp phía Nam (2 tiếng).", "10 hàng · nhà máy."],
  ["Đồng Nai", "ĐỒNG NAI", "Tỉnh Đông Nam Bộ (2 tiếng).", "8 hàng · sông và rừng."],
  ["Bà Rịa", "BÀ RỊA", "Tỉnh ven biển Đông Nam (2 tiếng).", "8 hàng · dầu khí."],
  ["Vũng Tàu", "VŨNG TÀU", "Thành phố biển du lịch (2 tiếng).", "8 hàng · tượng Chúa."],
  ["Tiền Giang", "TIỀN GIANG", "Tỉnh Đồng bằng sông Cửu Long (2 tiếng).", "9 hàng · vườn cây."],
  ["Bến Tre", "BẾN TRE", "Tỉnh quê dừa (2 tiếng).", "8 hàng · kênh và dừa."],
  ["Vĩnh Long", "VĨNH LONG", "Tỉnh miền Tây (2 tiếng).", "9 hàng · sông Tiền."],
  ["Đồng Tháp", "ĐỒNG THÁP", "Tỉnh có Tràm Chim (2 tiếng).", "9 hàng · sen hồng."],
  ["Hậu Giang", "HẬU GIANG", "Tỉnh miền Tây (2 tiếng).", "9 hàng · kênh rạch."],
  ["Sóc Trăng", "SÓC TRĂNG", "Tỉnh miền Tây (2 tiếng).", "8 hàng · chùa Dơi."],
  ["Trà Vinh", "TRÀ VINH", "Tỉnh miền Tây (2 tiếng).", "8 hàng · văn hóa Khmer."],
  ["Long An", "LONG AN", "Tỉnh giáp TP.HCM (2 tiếng).", "8 hàng · cửa ngõ Tây."],
  ["Tây Ninh", "TÂY NINH", "Tỉnh có núi Bà Đen (2 tiếng).", "8 hàng · cao su."],
  ["Bình Phước", "BÌNH PHƯỚC", "Tỉnh Đông Nam Bộ (2 tiếng).", "10 hàng · điều và hồ tiêu."],
  ["Ninh Thuận", "NINH THUẬN", "Tỉnh duyên hải khô hạn (2 tiếng).", "10 hàng · nho và gió."],
  ["Bình Thuận", "BÌNH THUẬN", "Tỉnh có Mũi Né (2 tiếng).", "10 hàng · cát và biển."],
  ["Quảng Nam", "QUẢNG NAM", "Tỉnh có Hội An, Mỹ Sơn (2 tiếng).", "9 hàng · di sản."],
  ["Quảng Ngãi", "QUẢNG NGÃI", "Tỉnh miền Trung (2 tiếng).", "10 hàng · biển và đường."],
  ["Quảng Trị", "QUẢNG TRỊ", "Tỉnh gắn lịch sử 1972 (2 tiếng).", "9 hàng · thành cổ."],
  ["Quảng Bình", "QUẢNG BÌNH", "Tỉnh có Phong Nha (2 tiếng).", "10 hàng · hang động."],
  ["Hà Tĩnh", "HÀ TĨNH", "Tỉnh Bắc Trung Bộ (2 tiếng).", "8 hàng · biển và núi."],
  ["Hòa Bình", "HÒA BÌNH", "Tỉnh Tây Bắc, hồ thủy điện (2 tiếng).", "8 hàng · sông Đà."],
  ["Phú Thọ", "PHÚ THỌ", "Đất Tổ Hùng Vương (2 tiếng).", "8 hàng · đền Hùng."],
  ["Vĩnh Phúc", "VĨNH PHÚC", "Tỉnh gần Hà Nội (2 tiếng).", "9 hàng · Tam Đảo."],
  ["Bắc Ninh", "BẮC NINH", "Tỉnh quan họ (2 tiếng).", "8 hàng · dân ca."],
  ["Bắc Giang", "BẮC GIANG", "Tỉnh vải thiều (2 tiếng).", "9 hàng · đồi và vải."],
  ["Hải Dương", "HẢI DƯƠNG", "Tỉnh đồng bằng Bắc Bộ (2 tiếng).", "9 hàng · bánh đậu xanh."],
  ["Hưng Yên", "HƯNG YÊN", "Tỉnh nhãn lồng (2 tiếng).", "8 hàng · phố Hiến."],
  ["Thái Bình", "THÁI BÌNH", "Tỉnh lúa châu thổ (2 tiếng).", "9 hàng · đồng bằng."],
  ["Nam Định", "NAM ĐỊNH", "Tỉnh đồng bằng Bắc Bộ (2 tiếng).", "8 hàng · phủ Dầy."],
  ["Ninh Bình", "NINH BÌNH", "Tỉnh Tràng An (2 tiếng).", "9 hàng · núi đá."],
  ["Hà Nam", "HÀ NAM", "Tỉnh gần Hà Nội (2 tiếng).", "8 hàng · đồng lúa."],
  ["Thái Nguyên", "THÁI NGUYÊN", "Tỉnh chè Việt (2 tiếng).", "10 hàng · đồi chè."],
  ["Tuyên Quang", "TUYÊN QUANG", "Tỉnh Việt Bắc (2 tiếng).", "10 hàng · cách mạng."],
  ["Cao Bằng", "CAO BẰNG", "Tỉnh biên giới Đông Bắc (2 tiếng).", "8 hàng · thác Bản Giốc."],
  ["Lạng Sơn", "LẠNG SƠN", "Tỉnh cửa khẩu phía Bắc (2 tiếng).", "8 hàng · kỳ Lừa."],
  ["Yên Bái", "YÊN BÁI", "Tỉnh Tây Bắc (2 tiếng).", "8 hàng · Ruộng bậc thang."],
  ["Lai Châu", "LAI CHÂU", "Tỉnh cực Tây Bắc (2 tiếng).", "8 hàng · núi cao."],
  ["Hà Giang", "HÀ GIANG", "Tỉnh cực Bắc (2 tiếng).", "8 hàng · cao nguyên đá."],
  ["Bắc Kạn", "BẮC KẠN", "Tỉnh hồ Ba Bể (2 tiếng).", "8 hàng · rừng và hồ."],
  ["Thể thao VN", "VÀNG BẠC", "Thành tích huy chương (2 tiếng).", "8 hàng · đấu trường."],
  ["SEA Games VN", "HUY CHƯƠNG", "Phần thưởng thi đấu (2 tiếng).", "9 hàng · niềm tự hào."],
  ["Olympic", "OLYMPIC", "Đại hội thể thao thế giới (1 từ).", "8 hàng · năm vòng tròn."],
  ["World Cup", "WORLD CUP", "Giải bóng đá thế giới (2 từ).", "8 hàng · cúp vàng."],
  ["Cầu lông", "CẦU LÔNG", "Môn vợt nhỏ trong nhà (2 tiếng).", "8 hàng · cầu và vợt."],
  ["Bóng chuyền", "BÓNG CHUYỀN", "Môn chuyền bóng qua lưới (2 tiếng).", "10 hàng · đồng đội."],
  ["Bóng rổ", "BÓNG RỔ", "Môn ném bóng vào rổ (2 tiếng).", "8 hàng · sân gỗ."],
  ["Điền kinh", "ĐIỀN KINH", "Các môn chạy nhảy ném (2 tiếng).", "9 hàng · đường track."],
  ["Bơi Olympic", "ĐƯỜNG BƠI", "Làn bơi thi đấu (2 tiếng).", "8 hàng · nước và tốc độ."],
  ["Leo núi", "LEO NÚI", "Hoạt động leo địa hình cao (2 tiếng).", "8 hàng · dây và đá."],
  ["Cắm trại", "CẮM TRẠI", "Ngủ ngoài trời trong lều (2 tiếng).", "8 hàng · lửa trại."],
  ["Môi trường 2", "TÁI CHẾ", "Dùng lại phế liệu (2 tiếng).", "8 hàng · giảm rác."],
  ["Rừng xanh", "RỪNG XANH", "Khu cây lớn còn xanh tốt (2 tiếng).", "9 hàng · bảo tồn."],
  ["Khí hậu", "KHÍ HẬU", "Điều kiện thời tiết dài hạn (2 tiếng).", "8 hàng · nóng lạnh."],
  ["Ô nhiễm", "Ô NHIỄM", "Môi trường bị làm bẩn (2 tiếng).", "8 hàng · cảnh báo."],
  ["Nước sạch", "NƯỚC SẠCH", "Nước đủ tiêu chuẩn dùng (2 tiếng).", "8 hàng · sức khỏe."],
  ["Không khí", "KHÔNG KHÍ", "Hỗn hợp khí quanh Trái Đất (2 tiếng).", "9 hàng · thở và sống."],
  ["Năng lượng xanh", "GIÓ MẶT", "Nguồn tái tạo từ gió/nắng (gợi 2 tiếng).", "8 hàng · sạch."],
  ["Trái Đất", "TRÁI ĐẤT", "Hành tinh chúng ta sống (2 tiếng).", "8 hàng · nhà chung."],
  ["Đại dương", "ĐẠI DƯƠNG", "Khối nước mặn rất rộng (2 tiếng).", "9 hàng · sóng lớn."],
  ["Sông Hồng", "SÔNG HỒNG", "Con sông lớn miền Bắc (2 tiếng).", "8 hàng · phù sa."],
  ["Sông Mekong", "CỬU LONG", "Châu thổ sông Mekong (2 tiếng).", "8 hàng · chín rồng."],
  ["Hồ Gươm", "HỒ GƯƠM", "Hồ Hoàn Kiếm Hà Nội (2 tiếng).", "8 hàng · rùa và tháp."],
  ["Hồ Tây", "HỒ TÂY", "Hồ lớn phía Tây Hà Nội (2 tiếng).", "8 hàng · gió và hoa."],
  ["Núi Fansipan", "FANSIPAN", "Nóc nhà Đông Dương (1 từ).", "8 hàng · mây và đỉnh."],
  ["Núi Bà Đen", "BÀ ĐEN", "Ngọn núi nổi tiếng Tây Ninh (2 tiếng).", "8 hàng · cáp treo."],
  ["Hang động", "HANG ĐỘNG", "Khoảng rỗng trong đá vôi (2 tiếng).", "9 hàng · thạch nhũ."],
  ["Thác nước", "THÁC NƯỚC", "Dòng nước đổ từ cao xuống (2 tiếng).", "9 hàng · trắng xóa."],
  ["Ruộng bậc", "RUỘNG BẬC", "Ruộng bậc thang vùng cao (2 tiếng).", "9 hàng · vàng óng."],
  ["Chợ nổi", "CHỢ NỔI", "Chợ họp trên sông (2 tiếng).", "8 hàng · ghe và trái."],
  ["Làng nghề", "LÀNG NGHỀ", "Làng chuyên một nghề thủ công (2 tiếng).", "9 hàng · bàn tay."],
  ["Gốm Việt", "GỐM SỨ", "Đồ gốm và sứ (2 tiếng).", "8 hàng · lò và men."],
  ["Lụa Việt", "LỤA TƠ", "Vải dệt từ tơ tằm (2 tiếng).", "8 hàng · mềm mại."],
  ["Tranh Đông Hồ", "ĐÔNG HỒ", "Dòng tranh dân gian Bắc Ninh (2 tiếng).", "8 hàng · màu và bản."],
  ["Tranh Hàng Trống", "HÀNG TRỐNG", "Dòng tranh dân gian Hà Nội (2 tiếng).", "10 hàng · Tết."],
  ["Múa rối", "MÚA RỐI", "Nghệ thuật điều khiển hình rối (2 tiếng).", "8 hàng · nước và sân."],
  ["Tuồng", "HÁT TUỒNG", "Loại hình sân khấu cổ (2 tiếng).", "9 hàng · mặt nạ."],
  ["Nhã nhạc", "NHÃ NHẠC", "Nhạc cung đình Huế (2 tiếng).", "8 hàng · di sản."],
  ["Quan họ", "QUAN HỌ", "Dân ca Bắc Ninh (2 tiếng).", "8 hàng · liền anh chị."],
  ["Hát Then", "HÁT THEN", "Dân ca dân tộc Tày Nùng (2 tiếng).", "8 hàng · tính then."],
  ["Cồng chiêng", "CỒNG CHIÊNG", "Nhạc cụ Tây Nguyên (2 tiếng).", "10 hàng · lễ hội."],
  ["Lễ hội", "LỄ HỘI", "Ngày hội cộng đồng (2 tiếng).", "8 hàng · tưng bừng."],
  ["Tết Trung thu", "TRUNG THU", "Tết thiếu nhi rằm tháng 8 (2 tiếng).", "9 hàng · đèn và bánh."],
  ["Tết Đoan Ngọ", "ĐOAN NGỌ", "Mùng 5 tháng 5 âm lịch (2 tiếng).", "8 hàng · diệt sâu."],
  ["Giỗ Tổ", "GIỖ TỔ", "Ngày tưởng nhớ tổ tiên Hùng Vương (2 tiếng).", "8 hàng · đền Hùng."],
  ["Họ hàng", "HỌ HÀNG", "Người cùng huyết thống (2 tiếng).", "8 hàng · sum họp."],
  ["Ông bà", "ÔNG BÀ", "Thế hệ ông bà trong nhà (2 tiếng).", "8 hàng · kính yêu."],
  ["Cha mẹ", "CHA MẸ", "Bố và mẹ (2 tiếng).", "8 hàng · công ơn."],
  ["Anh chị em", "ANH EM", "Anh chị em ruột (2 tiếng).", "8 hàng · gắn bó."],
  ["Bạn học", "BẠN HỌC", "Bạn cùng trường lớp (2 tiếng).", "8 hàng · tuổi học trò."],
  ["Thầy cô", "THẦY CÔ", "Người dạy ở trường (2 tiếng).", "8 hàng · tri ân."],
  ["Lớp học", "LỚP HỌC", "Nhóm học sinh cùng học (2 tiếng).", "8 hàng · bảng và bàn."],
  ["Sách vở", "SÁCH VỞ", "Đồ dùng học tập (2 tiếng).", "8 hàng · chữ nghĩa."],
  ["Bút mực", "BÚT MỰC", "Dụng cụ viết bằng mực (2 tiếng).", "8 hàng · nét chữ."],
  ["Bảng đen", "BẢNG ĐEN", "Bảng viết phấn trong lớp (2 tiếng).", "8 hàng · kiến thức."],
  ["Thư viện", "THƯ VIỆN", "Nơi lưu sách cho mượn (2 tiếng).", "8 hàng · đọc sách."],
  ["Phòng thí nghiệm", "THÍ NGHIỆM", "Thử nghiệm khoa học (2 tiếng).", "9 hàng · ống nghiệm."],
  ["Máy chiếu", "MÁY CHIẾU", "Thiết bị chiếu hình lên màn (2 tiếng).", "9 hàng · bài giảng."],
  ["Internet học", "HỌC ONLINE", "Học qua mạng (2 tiếng).", "10 hàng · màn hình."],
  ["Tiếng Việt", "TIẾNG VIỆT", "Ngôn ngữ Việt Nam (2 tiếng).", "10 hàng · chữ Quốc ngữ."],
  ["Tiếng Anh", "TIẾNG ANH", "Ngôn ngữ quốc tế phổ biến (2 tiếng).", "9 hàng · giao tiếp."],
  ["Toán vui", "TOÁN VUI", "Bài toán giải trí (2 tiếng).", "8 hàng · tư duy."],
  ["Vật lý", "VẬT LÝ", "Khoa học về vật chất và lực (2 tiếng).", "8 hàng · thí nghiệm."],
  ["Hóa học", "HÓA HỌC", "Khoa học về chất và phản ứng (2 tiếng).", "8 hàng · phân tử."],
  ["Sinh học", "SINH HỌC", "Khoa học về sự sống (2 tiếng).", "8 hàng · tế bào."],
  ["Địa lý", "ĐỊA LÝ", "Khoa học về bề mặt Trái Đất (2 tiếng).", "8 hàng · bản đồ."],
  ["Lịch sử thế giới", "THẾ GIỚI", "Toàn cầu nhân loại (2 tiếng).", "8 hàng · các châu."],
  ["Công dân", "CÔNG DÂN", "Người có quyền nghĩa vụ với nước (2 tiếng).", "8 hàng · trách nhiệm."],
  ["An toàn giao thông", "AN TOÀN", "Trạng thái không nguy hiểm (2 tiếng).", "8 hàng · mũ bảo hiểm."],
  ["Phòng cháy", "PHÒNG CHÁY", "Ngăn ngừa cháy nổ (2 tiếng).", "9 hàng · thoát hiểm."],
  ["Sơ cứu", "SƠ CỨU", "Xử lý ban đầu khi tai nạn (2 tiếng).", "8 hàng · cấp cứu."],
  ["Dinh dưỡng", "DINH DƯỠNG", "Chất nuôi cơ thể (2 tiếng).", "10 hàng · ăn uống."],
  ["Thể chất", "THỂ CHẤT", "Sức khỏe thân thể (2 tiếng).", "9 hàng · rèn luyện."],
  ["Tinh thần", "TINH THẦN", "Trạng thái tâm lý (2 tiếng).", "9 hàng · vui khỏe."],
  ["Giấc ngủ", "GIẤC NGỦ", "Thời gian nghỉ ban đêm (2 tiếng).", "8 hàng · phục hồi."],
  ["Vệ sinh", "VỆ SINH", "Giữ sạch sẽ (2 tiếng).", "8 hàng · thói quen."],
  ["Nụ cười", "NỤ CƯỜI", "Nét mặt vui vẻ (2 tiếng).", "8 hàng · lan tỏa."],
  ["Lòng tốt", "LÒNG TỐT", "Thái độ tốt với người khác (2 tiếng).", "8 hàng · nhân ái."],
  ["Chia sẻ", "CHIA SẺ", "Đưa một phần cho người khác (2 tiếng).", "8 hàng · yêu thương."],
  ["Giúp đỡ", "GIÚP ĐỠ", "Hỗ trợ người khác (2 tiếng).", "8 hàng · nghĩa tình."],
  ["Tôn trọng", "TÔN TRỌNG", "Coi trọng người khác (2 tiếng).", "9 hàng · phép lịch sự."],
  ["Trung thực", "TRUNG THỰC", "Nói và làm đúng sự thật (2 tiếng).", "10 hàng · đức tính."],
  ["Kiên nhẫn", "KIÊN NHẪN", "Chịu đựng lâu mà không nản (2 tiếng).", "9 hàng · bền bỉ."],
  ["Sáng tạo", "SÁNG TẠO", "Tạo ra cái mới (2 tiếng).", "8 hàng · ý tưởng."],
  ["Ước mơ", "ƯỚC MƠ", "Điều mong muốn tương lai (2 tiếng).", "8 hàng · khát vọng."],
  ["Tương lai", "TƯƠNG LAI", "Thời gian phía trước (2 tiếng).", "9 hàng · hy vọng."],
  ["Hạnh phúc", "HẠNH PHÚC", "Trạng thái vui thỏa mãn (2 tiếng).", "9 hàng · bình yên."],
  ["Bình yên", "BÌNH YÊN", "Yên ổn không lo âu (2 tiếng).", "8 hàng · tâm an."],
  ["Tình bạn", "TÌNH BẠN", "Tình cảm giữa bạn bè (2 tiếng).", "8 hàng · tin cậy."],
  ["Tình yêu", "TÌNH YÊU", "Tình cảm yêu thương sâu (2 tiếng).", "8 hàng · gắn bó."],
  ["Quê nhà", "QUÊ NHÀ", "Nơi ở của gia đình gốc (2 tiếng).", "8 hàng · nhớ thương."],
  ["Đất mẹ", "ĐẤT MẸ", "Đất nước như người mẹ (2 tiếng).", "8 hàng · nguồn cội."],
  ["Non sông", "NON SÔNG", "Núi và sông của đất nước (2 tiếng).", "8 hàng · gấm vóc."],
  ["Gấm vóc", "GẤM VÓC", "Hình ảnh đất nước đẹp (2 tiếng).", "8 hàng · ca ngợi."],
  ["Việt Nam", "VIỆT NAM", "Tên đất nước ta (2 tiếng).", "8 hàng · tự hào."]
];

function buildIndex(lexicon) {
  /** letter -> [{answer, clue, keyIndex}] */
  const byLetter = new Map();
  for (const [answer, clue] of lexicon) {
    const letters = displayLetters(answer);
    if (!letters.length) continue;
    const seen = new Set();
    for (let i = 0; i < letters.length; i++) {
      const ch = letters[i];
      if (seen.has(ch + "@" + i)) continue;
      seen.add(ch + "@" + i);
      if (!byLetter.has(ch)) byLetter.set(ch, []);
      byLetter.get(ch).push({ answer, clue, keyIndex: i });
    }
  }
  return byLetter;
}

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function buildRowsForKeyword(keyword, byLetter, rng, preferUnique) {
  const kw = displayLetters(keyword);
  const used = new Set();
  const rows = [];
  for (let i = 0; i < kw.length; i++) {
    const ch = kw[i];
    const pool = byLetter.get(ch) || [];
    const candidates = shuffle(pool, rng).filter((c) => {
      if (!preferUnique) return true;
      return !used.has(c.answer);
    });
    const pick = candidates[0] || pool[0];
    if (!pick) return null;
    used.add(pick.answer);
    rows.push({ answer: pick.answer, keyIndex: pick.keyIndex, clue: pick.clue });
  }
  return rows;
}

function main() {
  const byLetter = buildIndex(LEXICON);
  const packs = SEED_PACKS.slice();
  const usedIds = new Set(packs.map((p) => p.id));
  const usedKeywords = new Set(packs.map((p) => displayLetters(p.keyword).join("")));

  let seq = 1;
  for (const [title, keyword, keywordClue, blurb] of PACK_SPECS) {
    const kwLetters = displayLetters(keyword);
    if (kwLetters.length < 8 || kwLetters.length > 10) {
      console.warn("SKIP length:", title, keyword, kwLetters.length);
      continue;
    }
    const kwKey = kwLetters.join("");
    // cho phép trùng keyword nếu cần đủ số lượng, nhưng ưu tiên unique id
    let rows = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const rng = mulberry32(seq * 10007 + attempt * 97 + kwLetters.length * 13);
      rows = buildRowsForKeyword(keyword, byLetter, rng, true);
      if (!rows) continue;
      const draft = { keyword, rows };
      if (validatePuzzle(draft) === null) break;
      rows = null;
    }
    if (!rows) {
      console.warn("FAIL build:", title, keyword);
      continue;
    }
    let id = slugify(title, seq);
    while (usedIds.has(id)) {
      seq++;
      id = slugify(title, seq);
    }
    usedIds.add(id);
    usedKeywords.add(kwKey);
    packs.push({
      id,
      title,
      blurb,
      keyword,
      keywordClue,
      rows
    });
    seq++;
  }

  // Nếu thiếu ~200, sinh thêm từ keyword ghép từ lexicon dài
  const longAnswers = LEXICON.map(([a]) => a).filter((a) => {
    const n = displayLetters(a).length;
    return n >= 8 && n <= 10;
  });
  let extra = 0;
  while (packs.length < 200 && extra < 500) {
    extra++;
    const rng = mulberry32(900000 + extra);
    const keyword = longAnswers[Math.floor(rng() * longAnswers.length)];
    if (!keyword) break;
    const kwLetters = displayLetters(keyword);
    let rows = null;
    for (let attempt = 0; attempt < 30; attempt++) {
      const r2 = mulberry32(900000 + extra * 31 + attempt);
      rows = buildRowsForKeyword(keyword, byLetter, r2, true);
      if (rows && validatePuzzle({ keyword, rows }) === null) break;
      rows = null;
    }
    if (!rows) continue;
    const title = "Chủ đề " + displayLetters(keyword).join("");
    let id = slugify("bo-de", packs.length + 1);
    while (usedIds.has(id)) {
      id = slugify("bo-de", packs.length + 1 + usedIds.size);
    }
    usedIds.add(id);
    packs.push({
      id,
      title: "Ô chữ · " + keyword,
      blurb: kwLetters.length + " hàng · bộ bổ sung offline.",
      keyword,
      keywordClue: "Từ khóa dọc của bộ đề này (" + kwLetters.length + " chữ).",
      rows
    });
  }

  // Validate all
  const bad = [];
  packs.forEach((p) => {
    const err = validatePuzzle(p);
    if (err) bad.push(p.id + ": " + err);
  });
  if (bad.length) {
    console.error("Invalid packs:", bad.slice(0, 20));
    process.exit(1);
  }

  const topics = new Set(packs.map((p) => p.title));
  const outPath = require("path").join(__dirname, "..", "packs-data.js");
  const header = `/**\n * Ngân hàng ô chữ offline — sinh bởi tools/generate-packs.js\n * Số bộ: ${packs.length} · Chủ đề (title): ${topics.size}\n * Chỉ sửa file này (hoặc generator) để thêm bộ mới; giữ schema:\n * { id, title, blurb, keyword, keywordClue, rows:[{answer,keyIndex,clue}] }\n * Keyword sau khi bỏ khoảng trắng phải 8–10 chữ; mỗi hàng khớp chữ khóa.\n */\n`;
  const body =
    header +
    "window.CROSSWORD_PACKS = " +
    JSON.stringify(packs, null, 2) +
    ";\n";
  require("fs").writeFileSync(outPath, body, "utf8");
  console.log("Wrote", outPath);
  console.log("Packs:", packs.length, "Topics:", topics.size);
  console.log("Sample id:", packs[0].id, "→", packs[packs.length - 1].id);
}

main();
