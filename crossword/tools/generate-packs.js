#!/usr/bin/env node
/**
 * Sinh ngân hàng ~200 bộ ô chữ offline (keyword dọc 8–10 chữ).
 * Clue quality: không lộ từ đáp án; gợi ý keyword mơ hồ.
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

function clueTokens(text) {
  return String(text || "")
    .normalize("NFC")
    .replace(/[().,;:!?«»""''…\/–—\-]/g, " ")
    .split(/\s+/)
    .map((t) => stripAccents(t).toLocaleUpperCase("vi").replace(/[^A-Z0-9]/g, ""))
    .filter((t) => t && !/^\d+$/.test(t));
}

/** Trả về lý do nếu clue lộ đáp án (token hoặc cụm). */
function clueLeaksAnswer(answer, clue) {
  const aToks = clueTokens(answer);
  const cSet = new Set(clueTokens(clue));
  for (const t of aToks) {
    if (cSet.has(t)) return "token:" + t;
  }
  if (aToks.length >= 2) {
    const a = aToks.join("");
    const c = clueTokens(clue).join("");
    if (a.length >= 4 && c.includes(a)) return "substr:" + a;
  }
  return null;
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
    const leak = clueLeaksAnswer(row.answer, row.clue);
    if (leak) {
      return "Hàng " + (i + 1) + ": clue lộ đáp án (" + leak + ")";
    }
  }
  const kwLeak = clueLeaksAnswer(puzzle.keyword, puzzle.keywordClue);
  if (kwLeak) {
    return "keywordClue lộ keyword (" + kwLeak + ")";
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

/** Từ điển: answer → clue (không chứa từ đáp án). */
const LEXICON = [
  ["ÁO DÀI", "Trang phục truyền thống Việt, thân kéo sát người (2 tiếng)."],
  ["ÂN TÌNH", "Cảm xúc gắn bó, biết ơn lẫn nhau (2 tiếng)."],
  ["ẢNH", "Bức hình ghi lại khoảnh khắc (1 tiếng)."],
  ["ÂM NHẠC", "Nghệ thuật giai điệu và tiết tấu (2 tiếng)."],
  ["ÂN ĐỨC", "Công lao và phẩm chất đáng kính (2 tiếng)."],
  ["BẢN ĐỒ", "Tờ vẽ vị trí sông núi, đường sá (2 tiếng)."],
  ["BẢO TÀNG", "Nơi trưng bày hiện vật quá khứ (2 tiếng)."],
  ["BẠN BÈ", "Những người thân thiết cùng chơi (2 tiếng)."],
  ["BÀI HÁT", "Tác phẩm thanh nhạc có lời (2 tiếng)."],
  ["BÀN TAY", "Phần cuối chi trên, năm ngón (2 tiếng)."],
  ["BÁO CHÍ", "Ngành đưa tin in ấn và số (2 tiếng)."],
  ["BÃO", "Hiện tượng gió xoáy kèm mưa lớn (1 tiếng)."],
  ["BÃI BIỂN", "Dải cát ven khơi để nghỉ mát (2 tiếng)."],
  ["BẮC", "Phương đối diện hướng Nam (1 tiếng)."],
  ["BẮC BỘ", "Vùng địa lý phía trên của Việt Nam (2 tiếng)."],
  ["BÉ", "Đứa trẻ còn nhỏ tuổi (1 tiếng)."],
  ["BẾP", "Chỗ nấu nướng trong nhà (1 tiếng)."],
  ["BIỂN", "Khối nước mặn bao quanh đất liền (1 tiếng)."],
  ["BIỂN ĐÔNG", "Vùng nước mặn phía mặt trời mọc của Tổ quốc (2 tiếng)."],
  ["BINH", "Người cầm vũ khí trong quân ngũ (1 tiếng)."],
  ["BÓNG ĐÁ", "Môn đưa trái tròn vào lưới đối phương (2 tiếng)."],
  ["BÓNG RỔ", "Môn ném trái tròn vào vòng cao (2 tiếng)."],
  ["BÚT", "Dụng cụ để viết chữ (1 tiếng)."],
  ["CÀ PHÊ", "Thức uống từ hạt rang xay (2 tiếng)."],
  ["CẢM ƠN", "Lời tỏ lòng tri ân (2 tiếng)."],
  ["CẢNH", "Quang đãng nhìn thấy trước mắt (1 tiếng)."],
  ["CÂY", "Thực vật có thân gỗ (1 tiếng)."],
  ["CÂY XANH", "Thực vật đô thị giúp lọc không khí (2 tiếng)."],
  ["CHÁY", "Ngọn lửa đang thiêu đốt (1 tiếng)."],
  ["CHÈ", "Đồ uống từ lá; cũng món ngọt (1 tiếng)."],
  ["CHIẾN DỊCH", "Cuộc hành quân lớn có mục tiêu (2 tiếng)."],
  ["CHIM", "Động vật có cánh, biết bay (1 tiếng)."],
  ["CHỢ", "Nơi mua bán hàng hóa đông người (1 tiếng)."],
  ["CHỦ TỊCH", "Người đứng đầu một tổ chức (2 tiếng)."],
  ["CHÚC MỪNG", "Lời tỏ niềm vui với ai đó (2 tiếng)."],
  ["CƠM", "Món chính nấu từ hạt gạo (1 tiếng)."],
  ["CỐ ĐÔ", "Kinh thành xưa của một quốc gia (2 tiếng)."],
  ["CÔNG NGHỆ", "Ứng dụng khoa học vào đời sống (2 tiếng)."],
  ["CÔNG VIÊN", "Khu trồng cây chung cho mọi người trong phố (2 tiếng)."],
  ["CỬA SỔ", "Ô tường để ánh sáng vào nhà (2 tiếng)."],
  ["CUỘC SỐNG", "Đời thường hàng ngày của con người (2 tiếng)."],
  ["DANH NHÂN", "Người nổi tiếng vì công lao (2 tiếng)."],
  ["DÂN TỘC", "Cộng đồng cùng nguồn gốc văn hóa (2 tiếng)."],
  ["DÒNG SÔNG", "Luồng nước ngọt chảy dài trên đất (2 tiếng)."],
  ["DU LỊCH", "Đi thăm thú nhiều nơi để nghỉ (2 tiếng)."],
  ["ĐẠI DƯƠNG", "Khối nước mặn mênh mông toàn cầu (2 tiếng)."],
  ["ĐÀ NẴNG", "Thành phố ven khơi miền Trung (2 tiếng)."],
  ["ĐẢO", "Đất nổi giữa nước xung quanh (1 tiếng)."],
  ["ĐẤT", "Phần bề mặt để canh tác, xây dựng (1 tiếng)."],
  ["ĐẤT NƯỚC", "Quốc gia, non sông gấm vóc (2 tiếng)."],
  ["ĐÈN", "Nguồn sáng nhân tạo ban đêm (1 tiếng)."],
  ["ĐÈN LỒNG", "Đồ trang trí sáng ngày rằm tháng 8 (2 tiếng)."],
  ["ĐIỆN", "Năng lượng chạy thiết bị, bóng sáng (1 tiếng)."],
  ["ĐIỆN THOẠI", "Máy liên lạc mang theo người (2 tiếng)."],
  ["ĐI BỘ", "Chu du chỉ bằng đôi chân (2 tiếng)."],
  ["ĐỒI", "Gò đất cao vừa phải (1 tiếng)."],
  ["ĐỘI", "Nhóm người cùng thi đấu hoặc làm việc (1 tiếng)."],
  ["ĐÔNG", "Phương mặt trời mọc (1 tiếng)."],
  ["ĐỒNG BẰNG", "Vùng đất phẳng, màu mỡ phù sa (2 tiếng)."],
  ["ĐỒNG HỒ", "Dụng cụ đo giờ phút giây (2 tiếng)."],
  ["ĐỘNG VẬT", "Loài sống biết đi, không phải cây cối (2 tiếng)."],
  ["Ê ĐÊ", "Cộng đồng thiểu số ở cao nguyên phía Nam (2 tiếng)."],
  ["GẠO", "Hạt lương thực để nấu thành món chính (1 tiếng)."],
  ["GIA ĐÌNH", "Tập hợp người thân cùng nhà (2 tiếng)."],
  ["GIẢI PHÓNG", "Hành động đưa vùng đất thoát chiếm đóng (2 tiếng)."],
  ["GIÁO DỤC", "Hoạt động dạy và học ở trường (2 tiếng)."],
  ["GIÓ", "Không khí chuyển động (1 tiếng)."],
  ["GHI BÀN", "Đưa trái tròn vào lưới đối phương (2 tiếng)."],
  ["HÀ NỘI", "Thủ đô của Việt Nam (2 tiếng)."],
  ["HÀNH TINH", "Thiên thể quay quanh một ngôi sao (2 tiếng)."],
  ["HẠN HÁN", "Tình trạng thiếu mưa kéo dài (2 tiếng)."],
  ["HẢI ĐẢO", "Đất nổi nằm ngoài khơi (2 tiếng)."],
  ["HẢI QUÂN", "Lực lượng vũ trang tác chiến trên mặt nước mặn (2 tiếng)."],
  ["HÁT", "Phát ra lời có giai điệu (1 tiếng)."],
  ["HẾT", "Không còn nữa (1 tiếng)."],
  ["HÊLI", "Khí nhẹ, phổ biến trong lòng sao (1 tiếng)."],
  ["HÌNH", "Dạng bề ngoài của một vật (1 tiếng)."],
  ["HỒ", "Ao nước lớn tự nhiên hoặc nhân tạo (1 tiếng)."],
  ["HỒ CHÍ MINH", "Lãnh tụ cách mạng Việt Nam (3 tiếng)."],
  ["HÒA BÌNH", "Trạng thái không còn chiến tranh (2 tiếng)."],
  ["HỌC", "Tiếp thu kiến thức (1 tiếng)."],
  ["HỌC SINH", "Người đang theo lớp phổ thông (2 tiếng)."],
  ["HỘI", "Cuộc tụ họp nhiều người (1 tiếng)."],
  ["HỒI KÝ", "Tác phẩm kể lại đời mình (2 tiếng)."],
  ["HỒNG", "Màu đỏ nhạt; cũng tên một loại quả (1 tiếng)."],
  ["HỦ TIẾU", "Món nước miền Nam, sợi trong (2 tiếng)."],
  ["HUẾ", "Kinh thành xưa ở miền Trung (1 tiếng)."],
  ["ÍCH", "Lợi mang lại cho ai đó (1 tiếng)."],
  ["KẾT BẠN", "Trở thành người thân thiết với ai (2 tiếng)."],
  ["KHÍ", "Trạng thái vật chất không định hình (1 tiếng)."],
  ["KHOA HỌC", "Hệ thống tri thức nghiên cứu tự nhiên (2 tiếng)."],
  ["KHÔNG KHÍ", "Hỗn hợp quanh Trái Đất để thở (2 tiếng)."],
  ["KHÓA", "Dụng cụ chặn cửa, cần chìa (1 tiếng)."],
  ["KIÊN GIANG", "Tỉnh cực Tây Nam, nhiều đảo (2 tiếng)."],
  ["KIM", "Chất liệu bóng dùng làm trang sức; cũng mũi may (1 tiếng)."],
  ["KINH", "Sách cổ thiêng; cũng chỉ đô thành (1 tiếng)."],
  ["LÀNG", "Đơn vị cư trú nông thôn (1 tiếng)."],
  ["LÀNG XÃ", "Cộng đồng cư dân vùng quê Việt (2 tiếng)."],
  ["LÁ", "Bộ phận xanh trên cành (1 tiếng)."],
  ["LÃO", "Người đã cao tuổi (1 tiếng)."],
  ["LỊCH SỬ", "Quá khứ của dân tộc, nhân loại (2 tiếng)."],
  ["LỬA", "Ngọn cháy tỏa nhiệt (1 tiếng)."],
  ["LƯƠNG", "Tiền công nhận được hàng tháng (1 tiếng)."],
  ["MÂY", "Đám hơi nước lơ lửng trên trời (1 tiếng)."],
  ["MẶT", "Phía trước đầu; cũng bề ngoài (1 tiếng)."],
  ["MẶT TRĂNG", "Vệ tinh tự nhiên của địa cầu (2 tiếng)."],
  ["MẶT TRỜI", "Ngôi sao trung tâm hệ hành tinh ta (2 tiếng)."],
  ["MÁY", "Thiết bị cơ khí hoặc điện (1 tiếng)."],
  ["MÁY TÍNH", "Thiết bị xử lý thông tin số (2 tiếng)."],
  ["MẸ", "Người sinh ra và nuôi dưỡng con (1 tiếng)."],
  ["MIỀN", "Vùng địa lý lớn trên bản đồ (1 tiếng)."],
  ["MIỀN NAM", "Phần lãnh thổ phía dưới của Tổ quốc (2 tiếng)."],
  ["MÓN", "Một mục trong bữa ăn hoặc hạng mục thi (1 tiếng)."],
  ["MÙA", "Khoảng thời gian trong năm theo khí hậu (1 tiếng)."],
  ["MÙA XUÂN", "Khoảng đầu năm, hoa nở rộ (2 tiếng)."],
  ["MƯA", "Nước từ mây rơi xuống đất (1 tiếng)."],
  ["NAM", "Phương đối diện hướng Bắc (1 tiếng)."],
  ["NAM CỰC", "Phía cuối Trái Đất (2 tiếng)."],
  ["NĂM", "Đơn vị thời gian gồm 12 tháng (1 tiếng)."],
  ["NĂNG LƯỢNG", "Phẩm chất sinh công để chạy máy móc (2 tiếng)."],
  ["NỀN", "Phần đế bên dưới công trình (1 tiếng)."],
  ["NGÀY", "Khoảng chừng 24 giờ (1 tiếng)."],
  ["NGÂN HÀ", "Hệ sao chứa hệ hành tinh của ta (2 tiếng)."],
  ["NGÔI SAO", "Thiên thể tự phát sáng trên trời (2 tiếng)."],
  ["NGƯỜI", "Sinh vật loài Homo sapiens (1 tiếng)."],
  ["NHÀ", "Nơi ở của một hộ (1 tiếng)."],
  ["NHÀ CỬA", "Công trình để cư trú, sinh hoạt (2 tiếng)."],
  ["NHẠC", "Âm thanh có giai điệu (1 tiếng)."],
  ["NHỊP", "Điệu theo phách trong bài ca hoặc thơ (1 tiếng)."],
  ["NÓI", "Phát âm thành lời để giao tiếp (1 tiếng)."],
  ["NỘM", "Món rau/trái trộn chua ngọt (1 tiếng)."],
  ["NÔNG", "Thuộc về nghề làm ruộng (1 tiếng)."],
  ["NÔNG DÂN", "Người cày cấy trên đồng (2 tiếng)."],
  ["NÚI", "Địa hình cao nhô lên trời (1 tiếng)."],
  ["NÚI RỪNG", "Địa hình cao và khu cây cối rậm (2 tiếng)."],
  ["NƯỚC", "Chất lỏng thiết yếu; cũng quốc gia (1 tiếng)."],
  ["NƯỚC MẮM", "Gia vị lên men từ cá và muối (2 tiếng)."],
  ["ỐC", "Động vật thân mềm có vỏ xoắn (1 tiếng)."],
  ["ÔNG", "Nam giới lớn tuổi; bên nội trong nhà (1 tiếng)."],
  ["PHỞ", "Món bánh đa chan nước dùng thịt (1 tiếng)."],
  ["PHỞ GÀ", "Biến thể món bánh đa với thịt gia cầm (2 tiếng)."],
  ["PHIM", "Tác phẩm chiếu trên màn ảnh (1 tiếng)."],
  ["PHỐ", "Con đường trong thành thị đông đúc (1 tiếng)."],
  ["PHONG CẢNH", "Quang đãng thiên nhiên đẹp mắt (2 tiếng)."],
  ["QUẢ", "Phần chín của cây, thường ăn được (1 tiếng)."],
  ["QUÂN", "Lực lượng vũ trang (1 tiếng)."],
  ["QUÊ", "Nơi chôn nhau cắt rốn (1 tiếng)."],
  ["QUỐC GIA", "Đất có chủ quyền, chính phủ (2 tiếng)."],
  ["QUỐC KỲ", "Lá cờ chính thức của một nước (2 tiếng)."],
  ["RẠN SAN HÔ", "Hệ sinh thái dưới khơi dễ tổn thương (3 tiếng)."],
  ["RỪNG", "Khu đất rộng nhiều cây lớn (1 tiếng)."],
  ["SÁCH", "Tập giấy in chữ để đọc (1 tiếng)."],
  ["SẠCH SẼ", "Không bẩn, gọn gàng ngăn nắp (2 tiếng)."],
  ["SÂN", "Khu đất trống trước nhà hoặc thi đấu (1 tiếng)."],
  ["SÂN CỎ", "Mặt thi đấu bóng phủ thảm thực vật (2 tiếng)."],
  ["SEA GAMES", "Đại hội thể thao khu vực Đông Nam Á (2 từ Anh)."],
  ["SÔNG", "Dòng nước ngọt chảy ra biển (1 tiếng)."],
  ["SƯƠNG", "Hạt nước nhỏ đọng ban sớm (1 tiếng)."],
  ["SÚT", "Đá trái tròn bằng chân (1 tiếng)."],
  ["TÁO", "Loại quả tròn, thường giòn (1 tiếng)."],
  ["TÀU", "Phương tiện lớn đi trên mặt nước (1 tiếng)."],
  ["TÂY", "Phương mặt trời lặn (1 tiếng)."],
  ["TẾT", "Dịp lễ đầu năm theo âm lịch (1 tiếng)."],
  ["THẦY", "Người đứng lớp giảng bài (1 tiếng)."],
  ["THỂ THAO", "Hoạt động rèn luyện thân xác, thi đấu (2 tiếng)."],
  ["THIÊN NHIÊN", "Thế giới hoang dã ngoài trời quanh ta (2 tiếng)."],
  ["THIÊN VĂN", "Khoa học nghiên cứu tinh tú trên trời (2 tiếng)."],
  ["THƠ", "Thể loại văn có vần điệu (1 tiếng)."],
  ["THỜI GIAN", "Đại lượng đo sự trôi đi của sự việc (2 tiếng)."],
  ["THUỐC", "Chất dùng để chữa bệnh (1 tiếng)."],
  ["THƯ VIỆN", "Nơi lưu trữ và cho mượn ấn phẩm (2 tiếng)."],
  ["TINH VÂN", "Đám khí bụi phát sáng trên trời (2 tiếng)."],
  ["TỔ QUỐC", "Đất thiêng liêng của dân tộc (2 tiếng)."],
  ["TỰ DO", "Quyền sống không bị áp bức (2 tiếng)."],
  ["TRÁI ĐẤT", "Hành tinh chúng ta đang ở (2 tiếng)."],
  ["TRĂNG", "Vệ tinh đêm của địa cầu (1 tiếng)."],
  ["TRẺ", "Người còn nhỏ tuổi (1 tiếng)."],
  ["TRƯỜNG", "Nơi dạy và học tập trung (1 tiếng)."],
  ["TRƯỜNG HỌC", "Cơ sở giáo dục phổ thông (2 tiếng)."],
  ["VĂN HÓA", "Toàn bộ giá trị tinh thần cộng đồng (2 tiếng)."],
  ["VĂN HỌC", "Nghệ thuật sáng tác bằng ngôn từ (2 tiếng)."],
  ["VẼ", "Tạo hình bằng màu và nét (1 tiếng)."],
  ["VƯỜN", "Khu đất trồng cây, hoa quả (1 tiếng)."],
  ["VŨ TRỤ", "Toàn bộ không gian và vật chất (2 tiếng)."],
  ["XĂNG", "Nhiên liệu lỏng chạy xe máy, ôtô (1 tiếng)."],
  ["XE", "Phương tiện giao thông có bánh (1 tiếng)."],
  ["XE ĐẠP", "Phương tiện hai bánh vận hành bằng chân (2 tiếng)."],
  ["XƯA", "Thời đã qua từ lâu (1 tiếng)."],
  ["Y TẾ", "Ngành chăm sóc sức khỏe cộng đồng (2 tiếng)."],
  ["YÊU", "Tình cảm thương mến sâu sắc (1 tiếng)."],
  ["AN", "Trạng thái yên ổn, không loạn (1 tiếng)."],
  ["AO", "Hố nước nhỏ để nuôi cá (1 tiếng)."],
  ["ÁNH", "Tia sáng chiếu tới (1 tiếng)."],
  ["ÂM", "Tiếng phát ra từ nguồn dao động (1 tiếng)."],
  ["BA", "Số đếm sau hai; cũng gọi bố (1 tiếng)."],
  ["BÀ", "Người phụ nữ đã lớn tuổi (1 tiếng)."],
  ["BẠC", "Kim loại quý màu trắng sáng (1 tiếng)."],
  ["BAN", "Nhóm người cùng một nhiệm vụ (1 tiếng)."],
  ["BẢO", "Giữ gìn cho khỏi mất, hỏng (1 tiếng)."],
  ["BÉO", "Có nhiều mỡ trên cơ thể (1 tiếng)."],
  ["BIA", "Đồ uống lên men từ mạch nha (1 tiếng)."],
  ["BIA HƠI", "Đồ uống tươi bán theo lít vỉa hè (2 tiếng)."],
  ["BỐ", "Người cha trong gia đình (1 tiếng)."],
  ["CA", "Khúc hát; cũng đơn vị đo thể tích (1 tiếng)."],
  ["CÁ", "Động vật dưới nước có vây, mang (1 tiếng)."],
  ["CÁT", "Hạt khoáng nhỏ ở bãi ven khơi (1 tiếng)."],
  ["CẦU", "Công trình bắc từ bờ này sang bờ kia (1 tiếng)."],
  ["CHA", "Người bố sinh thành (1 tiếng)."],
  ["CHÂN", "Chi dưới dùng để đi đứng (1 tiếng)."],
  ["CHỮ", "Ký hiệu viết của ngôn ngữ (1 tiếng)."],
  ["CỎ", "Thực vật thân thảo mọc thấp (1 tiếng)."],
  ["CỘNG", "Phép tính ghép thêm số vào nhau (1 tiếng)."],
  ["CỤ", "Ông bà đã rất cao tuổi (1 tiếng)."],
  ["DA", "Lớp ngoài bao bọc cơ thể (1 tiếng)."],
  ["DÂY", "Sợi dài dùng để buộc, nối (1 tiếng)."],
  ["DÉP", "Đồ mang ở bàn chân khi đi (1 tiếng)."],
  ["DIỆP", "Lá non, cũng tên trong thực vật học (1 tiếng)."],
  ["DO", "Nguyên nhân xuất phát từ đâu (1 tiếng)."],
  ["ĐÁ", "Khoáng vật rắn ngoài thiên nhiên (1 tiếng)."],
  ["ĐẠI", "Tính từ chỉ quy mô lớn, to (1 tiếng)."],
  ["ĐÀN", "Nhạc cụ có dây để khảy hoặc kéo (1 tiếng)."],
  ["ĐẸP", "Có vẻ làm ưa nhìn, hài lòng (1 tiếng)."],
  ["ĐÊM", "Khoảng tối sau khi mặt trời lặn (1 tiếng)."],
  ["ĐỈNH", "Điểm cao nhất của ngọn núi (1 tiếng)."],
  ["ĐOÀN", "Nhóm người cùng chung mục đích (1 tiếng)."],
  ["ĐUA", "Cuộc thi xem ai nhanh hơn (1 tiếng)."],
  ["ÉP", "Dùng lực để nén chặt lại (1 tiếng)."],
  ["EM", "Người sinh sau trong anh chị (1 tiếng)."],
  ["GA", "Nơi tàu dừng; cũng nhiên liệu đốt (1 tiếng)."],
  ["GÀ", "Gia cầm nuôi lấy thịt và trứng (1 tiếng)."],
  ["GẤU", "Thú lớn, thân lông dày (1 tiếng)."],
  ["GỖ", "Phần thân cây dùng làm đồ mộc (1 tiếng)."],
  ["GỐC", "Phần rễ hoặc nguồn khởi đầu (1 tiếng)."],
  ["HAI", "Số đếm đứng sau một (1 tiếng)."],
  ["HẠT", "Phần nhân để gieo trồng (1 tiếng)."],
  ["HẸN", "Ước trước sẽ gặp nhau (1 tiếng)."],
  ["HẾT LÒNG", "Dốc toàn bộ tâm sức cho việc (2 tiếng)."],
  ["HỌA", "Nghệ thuật dùng cọ và màu (1 tiếng)."],
  ["HOA", "Bông nở trên cây (1 tiếng)."],
  ["HOÀNG", "Thuộc dòng vua chúa; cũng một họ (1 tiếng)."],
  ["HÙNG", "Oai phong, mạnh mẽ như bậc dũng tướng (1 tiếng)."],
  ["HƯƠNG", "Mùi thơm dễ chịu (1 tiếng)."],
  ["ÍT", "Số lượng nhỏ, không nhiều (1 tiếng)."],
  ["KA", "Chữ cái Latin đứng sau J (1 tiếng)."],
  ["KARATE", "Võ Nhật, đòn đá và đấm tay không (1 từ Anh)."],
  ["KEO", "Chất dính để gắn vật lại (1 tiếng)."],
  ["KẾT", "Phần cuối; cũng nối liền lại (1 tiếng)."],
  ["KIM TỰ THÁP", "Công trình đá cổ hình chóp ở Ai Cập (3 tiếng)."],
  ["LA", "Ghi nốt nhạc; cũng tiếng kêu to (1 tiếng)."],
  ["LÀM", "Thực hiện một công việc (1 tiếng)."],
  ["LAN", "Loài hoa quý, cánh mỏng thanh (1 tiếng)."],
  ["LÊ", "Loại quả hình chuông, ruột trắng (1 tiếng)."],
  ["LÊN", "Di chuyển từ thấp tới cao (1 tiếng)."],
  ["LÍNH", "Người trong quân ngũ (1 tiếng)."],
  ["LỐI", "Đường đi nhỏ hẹp (1 tiếng)."],
  ["LỢI", "Điều mang lại ích cho ai (1 tiếng)."],
  ["MARATHON", "Cự ly chạy đường dài khoảng 42 km (1 từ Anh)."],
  ["MA", "Trong truyền thuyết: hồn chưa siêu (1 tiếng)."],
  ["MAO", "Lông tơ nhỏ trên da hoặc lá (1 tiếng)."],
  ["MÁT", "Dịu lạnh, không oi bức (1 tiếng)."],
  ["MÈO", "Thú nuôi hay bắt chuột (1 tiếng)."],
  ["MÍA", "Cây thân thẳng lấy nước ngọt (1 tiếng)."],
  ["MỘT", "Số đếm đầu tiên (1 tiếng)."],
  ["MŨ", "Đồ đội lên đầu (1 tiếng)."],
  ["NA", "Quả có vảy mắt, ruột ngọt (1 tiếng)."],
  ["NÊN", "Điều đáng được thực hiện (1 tiếng)."],
  ["NẾN", "Que sáp cháy cho ánh sáng (1 tiếng)."],
  ["NÉT", "Đường kẻ khi viết hoặc vẽ (1 tiếng)."],
  ["NGÃ", "Té xuống vì mất thăng bằng (1 tiếng)."],
  ["NGỌC", "Đá quý bóng, thường lục hoặc trắng (1 tiếng)."],
  ["NGỦ", "Trạng thái nghỉ với mắt nhắm (1 tiếng)."],
  ["NHẸ", "Không nặng, dễ nhấc (1 tiếng)."],
  ["NHỚ", "Ghi lại trong trí óc (1 tiếng)."],
  ["NƠI", "Chỗ, địa điểm cụ thể (1 tiếng)."],
  ["ƠN", "Công lao được ghi nhận (1 tiếng)."],
  ["PHA", "Trộn lẫn các thứ vào nhau (1 tiếng)."],
  ["PHÁP", "Quốc gia châu Âu; cũng hệ luật (1 tiếng)."],
  ["PHÉP", "Quyền được làm một việc (1 tiếng)."],
  ["PIN", "Nguồn điện nhỏ bỏ túi (1 tiếng)."],
  ["PENALTY", "Quả phạt đền từ chấm 11 m (1 từ Anh)."],
  ["QUA", "Đi ngang từ bên này sang bên kia (1 tiếng)."],
  ["QUẠT", "Đồ tạo luồng gió mát (1 tiếng)."],
  ["QUÀ", "Món đem biếu, tặng ai đó (1 tiếng)."],
  ["QUÂN ĐỘI", "Lực lượng vũ trang quốc gia (2 tiếng)."],
  ["RA", "Di chuyển từ trong tới bên ngoài (1 tiếng)."],
  ["RẠP", "Nơi chiếu phim hoặc biểu diễn (1 tiếng)."],
  ["RỄ", "Phần cây đâm xuống dưới đất (1 tiếng)."],
  ["RỘNG", "Có bề ngang lớn (1 tiếng)."],
  ["SA", "Rơi từ trên cao xuống (1 tiếng)."],
  ["SẮC", "Màu của sự vật (1 tiếng)."],
  ["SEN", "Loài hoa mọc trong đầm (1 tiếng)."],
  ["SỢ", "Cảm giác e ngại trước nguy hiểm (1 tiếng)."],
  ["SỨC", "Khả năng chịu đựng của cơ thể (1 tiếng)."],
  ["TA", "Đại từ chỉ chúng mình (1 tiếng)."],
  ["TÀI", "Năng lực bẩm sinh hoặc rèn luyện (1 tiếng)."],
  ["TÁM", "Số đếm sau bảy (1 tiếng)."],
  ["TÂM", "Trái tim; cũng cõi lòng (1 tiếng)."],
  ["TENNIS", "Môn vợt quốc tế, sân chia hai nửa (1 từ Anh)."],
  ["THÊM", "Bổ sung phần nữa vào cái đã có (1 tiếng)."],
  ["THỊ", "Tiếng Hán của mắt; cũng tên phụ nữ (1 tiếng)."],
  ["THỎ", "Động vật tai dài, nhảy nhanh (1 tiếng)."],
  ["THU", "Khoảng năm lá vàng rơi (1 tiếng)."],
  ["THỦY", "Thuộc về nước trong từ Hán Việt (1 tiếng)."],
  ["TIÊN", "Nhân vật thần thoại bay trên mây (1 tiếng)."],
  ["TIẾNG", "Ngôn ngữ; cũng âm thanh phát ra (1 từ)."],
  ["TOÁN", "Môn học về số và phép tính (1 tiếng)."],
  ["TỔ", "Chỗ chim đẻ trứng; nhóm nhỏ (1 tiếng)."],
  ["TỐT", "Hay, đáng khen, lành (1 tiếng)."],
  ["TRÀ", "Đồ uống ướp từ lá pha nước sôi (1 tiếng)."],
  ["TRỐNG", "Nhạc cụ gõ, mặt da căng (1 tiếng)."],
  ["TUỔI", "Số năm một người đã sống (1 tiếng)."],
  ["ƯỚC", "Điều mong muốn sẽ thành (1 tiếng)."],
  ["VA", "Chạm mạnh vào vật khác (1 tiếng)."],
  ["VÀNG", "Kim loại quý ánh kim, huy chương nhất (1 tiếng)."],
  ["VĂN", "Lĩnh vực chữ nghĩa, đối lập với võ (1 tiếng)."],
  ["VỊ", "Hương miệng khi nếm; cũng ngôi thứ (1 tiếng)."],
  ["VIỆT", "Thuộc về đất nước hình chữ S (1 tiếng)."],
  ["VÕ", "Nghệ thuật chiến đấu tay chân (1 tiếng)."],
  ["VUA", "Người đứng đầu một triều đại (1 tiếng)."],
  ["XA", "Cách một khoảng lớn (1 tiếng)."],
  ["XANH", "Màu của lá non và bầu trời quang (1 tiếng)."],
  ["XUÂN", "Khoảng đầu năm khí hậu ấm dần (1 tiếng)."],
  ["Ý", "Điều nghĩ trong đầu (1 tiếng)."],
  ["YÊN", "Trạng thái ổn; cũng đồ ngồi trên ngựa (1 tiếng)."],
  ["BAO BÌ", "Vật đóng gói hàng, dễ thành rác (2 tiếng)."],
  ["HỆ SINH THÁI", "Cộng đồng loài sống và môi trường tương tác (3 tiếng)."],
];

const SEED_PACKS = [
  {
    "id": "giai-phong-mien-nam-v3",
    "title": "Giải phóng miền Nam",
    "blurb": "9 hàng · keyword khó cùng chủ đề lịch sử.",
    "keyword": "THỐNG NHẤT",
    "keywordClue": "Trạng thái đất nước sau 30/4/1975 (2 tiếng).",
    "rows": [
      {
        "answer": "TỔ QUỐC",
        "keyIndex": 0,
        "clue": "Đất thiêng liêng của dân tộc (2 tiếng)."
      },
      {
        "answer": "HỒ CHÍ MINH",
        "keyIndex": 0,
        "clue": "Lãnh tụ cách mạng Việt Nam (3 tiếng)."
      },
      {
        "answer": "CỐ ĐÔ",
        "keyIndex": 1,
        "clue": "Kinh thành xưa của một quốc gia (2 tiếng)."
      },
      {
        "answer": "MIỀN NAM",
        "keyIndex": 4,
        "clue": "Phần lãnh thổ phía dưới được giải phóng ngày 30/4/1975 (2 tiếng)."
      },
      {
        "answer": "GIẢI PHÓNG",
        "keyIndex": 0,
        "clue": "Hành động đưa vùng đất thoát chiếm đóng (2 tiếng)."
      },
      {
        "answer": "CHIẾN DỊCH",
        "keyIndex": 4,
        "clue": "Cuộc hành quân lớn có mục tiêu then chốt (2 tiếng)."
      },
      {
        "answer": "HÒA BÌNH",
        "keyIndex": 0,
        "clue": "Trạng thái không còn chiến tranh (2 tiếng)."
      },
      {
        "answer": "ĐẤT NƯỚC",
        "keyIndex": 1,
        "clue": "Quốc gia, non sông gấm vóc (2 tiếng)."
      },
      {
        "answer": "TỰ DO",
        "keyIndex": 0,
        "clue": "Quyền sống và hành động không bị áp bức (2 tiếng)."
      }
    ]
  },
  {
    "id": "que-huong-v3",
    "title": "Quê hương",
    "blurb": "8 hàng · từ khóa dọc về nơi chôn nhau cắt rốn.",
    "keyword": "QUÊ HƯƠNG",
    "keywordClue": "Chốn gắn bó với tuổi thơ, nguồn cội (2 tiếng).",
    "rows": [
      {
        "answer": "QUÊ",
        "keyIndex": 0,
        "clue": "Nơi chôn nhau cắt rốn (1 tiếng)."
      },
      {
        "answer": "DU LỊCH",
        "keyIndex": 1,
        "clue": "Đi thăm thú nhiều nơi để nghỉ (2 tiếng)."
      },
      {
        "answer": "Ê ĐÊ",
        "keyIndex": 0,
        "clue": "Cộng đồng thiểu số ở cao nguyên phía Nam (2 tiếng)."
      },
      {
        "answer": "HÀ NỘI",
        "keyIndex": 0,
        "clue": "Thủ đô của Việt Nam (2 tiếng)."
      },
      {
        "answer": "NƯỚC",
        "keyIndex": 1,
        "clue": "Chất lỏng thiết yếu; cũng quốc gia (1 tiếng)."
      },
      {
        "answer": "CƠM",
        "keyIndex": 1,
        "clue": "Món chính nấu từ hạt gạo (1 tiếng)."
      },
      {
        "answer": "NÚI RỪNG",
        "keyIndex": 0,
        "clue": "Địa hình cao và khu cây cối rậm (2 tiếng)."
      },
      {
        "answer": "GẠO",
        "keyIndex": 0,
        "clue": "Hạt lương thực để nấu thành món chính (1 tiếng)."
      }
    ]
  },
  {
    "id": "moi-truong-v3",
    "title": "Môi trường",
    "blurb": "8 hàng · bảo vệ trái đất, sống xanh.",
    "keyword": "XANH SẠCH",
    "keywordClue": "Hai tính từ mô tả môi trường lý tưởng (2 tiếng).",
    "rows": [
      {
        "answer": "XĂNG",
        "keyIndex": 0,
        "clue": "Nhiên liệu lỏng chạy xe máy, ôtô (1 tiếng)."
      },
      {
        "answer": "BAO BÌ",
        "keyIndex": 1,
        "clue": "Vật đóng gói hàng, dễ thành rác (2 tiếng)."
      },
      {
        "answer": "NĂNG LƯỢNG",
        "keyIndex": 0,
        "clue": "Phẩm chất sinh công để chạy máy móc (2 tiếng)."
      },
      {
        "answer": "HẠN HÁN",
        "keyIndex": 0,
        "clue": "Tình trạng thiếu mưa kéo dài (2 tiếng)."
      },
      {
        "answer": "SẠCH SẼ",
        "keyIndex": 0,
        "clue": "Không bẩn, gọn gàng ngăn nắp (2 tiếng)."
      },
      {
        "answer": "RẠN SAN HÔ",
        "keyIndex": 1,
        "clue": "Hệ sinh thái dưới khơi dễ tổn thương (3 tiếng)."
      },
      {
        "answer": "CÂY XANH",
        "keyIndex": 0,
        "clue": "Thực vật đô thị giúp lọc không khí (2 tiếng)."
      },
      {
        "answer": "HỆ SINH THÁI",
        "keyIndex": 0,
        "clue": "Cộng đồng loài sống và môi trường tương tác (3 tiếng)."
      }
    ]
  },
  {
    "id": "the-thao-v3",
    "title": "Thể thao",
    "blurb": "8 hàng · đấu trường khu vực Đông Nam Á.",
    "keyword": "SEA GAMES",
    "keywordClue": "Đại hội thể thao khu vực Đông Nam Á (2 từ Anh).",
    "rows": [
      {
        "answer": "SÂN CỎ",
        "keyIndex": 0,
        "clue": "Mặt thi đấu bóng phủ thảm thực vật (2 tiếng)."
      },
      {
        "answer": "TENNIS",
        "keyIndex": 1,
        "clue": "Môn vợt quốc tế, sân chia hai nửa (1 từ Anh)."
      },
      {
        "answer": "KARATE",
        "keyIndex": 1,
        "clue": "Võ Nhật, đòn đá và đấm tay không (1 từ Anh)."
      },
      {
        "answer": "GHI BÀN",
        "keyIndex": 0,
        "clue": "Đưa trái tròn vào lưới đối phương (2 tiếng)."
      },
      {
        "answer": "MARATHON",
        "keyIndex": 1,
        "clue": "Cự ly chạy đường dài khoảng 42 km (1 từ Anh)."
      },
      {
        "answer": "MÔN",
        "keyIndex": 0,
        "clue": "Một hạng mục trong chương trình thi đấu (1 tiếng)."
      },
      {
        "answer": "PENALTY",
        "keyIndex": 1,
        "clue": "Quả phạt đền từ chấm 11 m (1 từ Anh)."
      },
      {
        "answer": "SÚT",
        "keyIndex": 0,
        "clue": "Đá trái tròn bằng chân (1 tiếng)."
      }
    ]
  },
  {
    "id": "thien-van-v3",
    "title": "Thiên văn",
    "blurb": "8 hàng · bầu trời, hành tinh, vũ trụ.",
    "keyword": "THIÊN VĂN",
    "keywordClue": "Khoa học nghiên cứu tinh tú trên trời (2 tiếng).",
    "rows": [
      {
        "answer": "TINH VÂN",
        "keyIndex": 0,
        "clue": "Đám khí bụi phát sáng trên trời (2 tiếng)."
      },
      {
        "answer": "HÀNH TINH",
        "keyIndex": 0,
        "clue": "Thiên thể quay quanh một ngôi sao (2 tiếng)."
      },
      {
        "answer": "TRÁI ĐẤT",
        "keyIndex": 3,
        "clue": "Hành tinh chúng ta đang ở (2 tiếng)."
      },
      {
        "answer": "HÊLI",
        "keyIndex": 1,
        "clue": "Khí nhẹ, phổ biến trong lòng sao (1 tiếng)."
      },
      {
        "answer": "NGÂN HÀ",
        "keyIndex": 0,
        "clue": "Hệ sao chứa hệ hành tinh của ta (2 tiếng)."
      },
      {
        "answer": "VŨ TRỤ",
        "keyIndex": 0,
        "clue": "Toàn bộ không gian và vật chất (2 tiếng)."
      },
      {
        "answer": "MẶT TRĂNG",
        "keyIndex": 5,
        "clue": "Vệ tinh tự nhiên của địa cầu (2 tiếng)."
      },
      {
        "answer": "NAM CỰC",
        "keyIndex": 0,
        "clue": "Phía cuối Trái Đất (2 tiếng)."
      }
    ]
  },
  {
    "id": "am-thuc-viet-v3",
    "title": "Ẩm thực Việt",
    "blurb": "8 hàng · món ăn gắn với thủ đô.",
    "keyword": "PHỞ HÀ NỘI",
    "keywordClue": "Món nước danh tiếng gắn thủ đô (3 tiếng).",
    "rows": [
      {
        "answer": "PHỞ",
        "keyIndex": 0,
        "clue": "Món bánh đa chan nước dùng thịt (1 tiếng)."
      },
      {
        "answer": "HỦ TIẾU",
        "keyIndex": 0,
        "clue": "Món nước miền Nam, sợi trong (2 tiếng)."
      },
      {
        "answer": "PHỞ GÀ",
        "keyIndex": 2,
        "clue": "Biến thể món bánh đa với thịt gia cầm (2 tiếng)."
      },
      {
        "answer": "HÀ NỘI",
        "keyIndex": 0,
        "clue": "Thủ đô của Việt Nam (2 tiếng)."
      },
      {
        "answer": "CÀ PHÊ",
        "keyIndex": 1,
        "clue": "Thức uống từ hạt rang xay (2 tiếng)."
      },
      {
        "answer": "NƯỚC MẮM",
        "keyIndex": 0,
        "clue": "Gia vị lên men từ cá và muối (2 tiếng)."
      },
      {
        "answer": "NỘM",
        "keyIndex": 1,
        "clue": "Món rau/trái trộn chua ngọt (1 tiếng)."
      },
      {
        "answer": "BIA HƠI",
        "keyIndex": 1,
        "clue": "Đồ uống tươi bán theo lít vỉa hè (2 tiếng)."
      }
    ]
  }
];

/** Specs: title, keyword, keywordClue, blurb */
const PACK_SPECS = [
  ["Gia đình", "GIA ĐÌNH", "Tập hợp người thân cùng dưới một mái nhà (2 tiếng).", "8 hàng · nhà cửa và tình cảm."],
  ["Trường học", "TRƯỜNG HỌC", "Cơ sở giáo dục phổ thông (2 tiếng).", "9 hàng · lớp, thầy, bạn."],
  ["Văn hóa Việt", "VĂN HÓA", "Giá trị tinh thần chung của cộng đồng (2 tiếng).", "8 hàng · bản sắc dân tộc."],
  ["Thiên nhiên", "THIÊN NHIÊN", "Thế giới hoang dã ngoài trời quanh ta (2 tiếng).", "10 hàng · núi, sông, biển."],
  ["Công nghệ", "CÔNG NGHỆ", "Ứng dụng khoa học vào đời sống (2 tiếng).", "8 hàng · máy móc hiện đại."],
  ["Âm nhạc", "ÂM NHẠC", "Nghệ thuật giai điệu và tiết tấu (2 tiếng).", "8 hàng · bài hát và nhịp."],
  ["Bóng đá", "BÓNG ĐÁ", "Môn đưa trái tròn vào lưới đối phương (2 tiếng).", "8 hàng · sân cỏ và bàn thắng."],
  ["Du lịch Việt", "DU LỊCH", "Đi thăm thú nhiều nơi để nghỉ ngơi (2 tiếng).", "8 hàng · khám phá đất nước."],
  ["Biển đảo", "BIỂN ĐÔNG", "Vùng nước mặn phía mặt trời mọc của Tổ quốc (2 tiếng).", "8 hàng · sóng và hải đảo."],
  ["Khoa học", "KHOA HỌC", "Hệ thống tri thức nghiên cứu thế giới (2 tiếng).", "8 hàng · khám phá thế giới."],
  ["Y tế", "BỆNH VIỆN", "Nơi khám và chữa trị cho người ốm (2 tiếng).", "9 hàng · sức khỏe cộng đồng."],
  ["Giao thông", "XE ĐẠP", "Phương tiện hai bánh vận hành bằng chân (2 tiếng).", "8 hàng · đường và xe cộ."],
  ["Tết Việt", "TẾT NGUYÊN", "Dịp lễ đầu năm theo âm lịch (gợi 2 tiếng đầu).", "9 hàng · xuân và họ hàng."],
  ["Điện ảnh", "PHIM ẢNH", "Tác phẩm chiếu trên màn bạc (2 tiếng).", "8 hàng · rạp và câu chuyện."],
  ["Văn học", "VĂN HỌC", "Nghệ thuật sáng tác bằng ngôn từ (2 tiếng).", "8 hàng · sách và thơ."],
  ["Động vật", "ĐỘNG VẬT", "Loài sống biết đi, không phải cây cối (2 tiếng).", "8 hàng · thú và chim."],
  ["Thực vật", "CÂY XANH", "Thực vật đô thị giúp lọc không khí (2 tiếng).", "8 hàng · lá và hoa."],
  ["Thời tiết", "MƯA BÃO", "Hiện tượng khí tượng gió xoáy kèm nước rơi (2 tiếng).", "8 hàng · nắng mưa gió."],
  ["Núi sông", "NÚI SÔNG", "Địa hình cao và dòng chảy của đất nước (2 tiếng).", "8 hàng · địa lý Việt."],
  ["Nghề nghiệp", "GIÁO VIÊN", "Người đứng lớp giảng bài cho trò (2 tiếng).", "8 hàng · công việc hàng ngày."],
  ["Toán học", "SỐ HỌC", "Môn đếm và phép tính cơ bản (2 tiếng).", "8 hàng · cộng trừ nhân chia."],
  ["Địa lý VN", "ĐỒNG BẰNG", "Vùng đất phẳng, màu mỡ phù sa (2 tiếng).", "9 hàng · vùng miền Việt Nam."],
  ["Lịch sử VN", "LỊCH SỬ", "Quá khứ của dân tộc qua các đời (2 tiếng).", "8 hàng · danh nhân và sự kiện."],
  ["Thủ đô", "HÀ NỘI", "Thủ đô của Việt Nam (2 tiếng).", "8 hàng · phố cổ và hồ."],
  ["Miền Tây", "SÔNG NƯỚC", "Đặc trưng địa lý kênh rạch miền Tây (2 tiếng).", "8 hàng · kênh rạch."],
  ["Tây Nguyên", "TÂY NGUYÊN", "Vùng cao phía Nam Trung Bộ (2 tiếng).", "9 hàng · cà phê và núi."],
  ["Biển xanh", "SÓNG BIỂN", "Gợn nước ngoài khơi xa (2 tiếng).", "8 hàng · cát và gió."],
  ["Bảo vệ xanh", "BẢO VỆ", "Hành động giữ gìn khỏi tổn hại (2 tiếng).", "8 hàng · môi trường sống."],
  ["Năng lượng", "NĂNG LƯỢNG", "Phẩm chất sinh công để chạy máy móc (2 tiếng).", "9 hàng · điện và tái tạo."],
  ["Máy tính", "MÁY TÍNH", "Thiết bị xử lý thông tin số (2 tiếng).", "8 hàng · số và phần mềm."],
  ["Internet", "MẠNG ẢO", "Không gian kết nối toàn cầu bằng tín hiệu (2 tiếng).", "8 hàng · liên lạc toàn cầu."],
  ["Robot", "TỰ ĐỘNG", "Chạy mà không cần người điều khiển trực tiếp (2 tiếng).", "8 hàng · máy thông minh."],
  ["Vũ trụ", "VŨ TRỤ", "Toàn bộ không gian và vật chất (2 tiếng).", "8 hàng · sao và hành tinh."],
  ["Mặt Trăng", "MẶT TRĂNG", "Vệ tinh tự nhiên của địa cầu (2 tiếng).", "9 hàng · đêm và thủy triều."],
  ["Mặt Trời", "MẶT TRỜI", "Ngôi sao trung tâm hệ hành tinh ta (2 tiếng).", "8 hàng · ánh sáng và nhiệt."],
  ["Ngân Hà", "NGÂN HÀ", "Hệ sao chứa hệ hành tinh của ta (2 tiếng).", "8 hàng · dải sáng đêm."],
  ["Thể dục", "THỂ DỤC", "Hoạt động rèn luyện thân xác hàng ngày (2 tiếng).", "8 hàng · khỏe mạnh."],
  ["Bơi lội", "BƠI LỘI", "Di chuyển trong nước bằng tay chân (2 tiếng).", "8 hàng · hồ và biển."],
  ["Chạy bộ", "CHẠY BỘ", "Di chuyển nhanh bằng đôi chân (2 tiếng).", "8 hàng · đường chạy."],
  ["Võ thuật", "VÕ THUẬT", "Môn chiến đấu có bài bản, đối kháng (2 tiếng).", "8 hàng · đòn và kỷ luật."],
  ["Cờ vua", "CỜ VUA", "Trò chơi chiến thuật trên bàn kẻ ô (2 tiếng).", "8 hàng · vua và mã."],
  ["Ẩm thực Bắc", "BÚN CHẢ", "Món Hà Nội: sợi và thịt nướng (2 tiếng).", "8 hàng · hương vị thủ đô."],
  ["Ẩm thực Nam", "HỦ TIẾU", "Món nước đặc trưng miền Nam (2 tiếng).", "8 hàng · sợi và nước dùng."],
  ["Trà Việt", "TRÀ ĐÁ", "Thức uống mát phổ biến vỉa hè (2 tiếng).", "8 hàng · ấm và ly."],
  ["Cà phê VN", "CÀ PHÊ", "Thức uống từ hạt rang xay (2 tiếng).", "8 hàng · phin và sữa."],
  ["Bánh chưng", "BÁNH CHƯNG", "Món Tết gói lá dong hình vuông (2 tiếng).", "9 hàng · ngày xuân."],
  ["Hoa quả", "TRÁI CÂY", "Quả ăn tươi giàu vitamin (2 tiếng).", "8 hàng · ngọt và vitamin."],
  ["Rau xanh", "RAU XANH", "Thực phẩm lá dùng trong bữa (2 tiếng).", "8 hàng · dinh dưỡng."],
  ["Gạo Việt", "HẠT GẠO", "Nhân lương thực để nấu món chính (2 tiếng).", "8 hàng · lúa và đồng."],
  ["Làng quê", "LÀNG XÃ", "Cộng đồng cư dân vùng quê Việt (2 tiếng).", "8 hàng · cây đa bến nước."],
  ["Nhà sàn", "NHÀ SÀN", "Kiểu cư trú kê cao của đồng bào thiểu số (2 tiếng).", "8 hàng · gỗ và sàn cao."],
  ["Áo dài", "ÁO DÀI", "Trang phục truyền thống Việt, thân kéo sát người (2 tiếng).", "8 hàng · duyên dáng."],
  ["Nón lá", "NÓN LÁ", "Đồ đội đầu làm từ tàu chằm (2 tiếng).", "8 hàng · hình ảnh Việt."],
  ["Trống đồng", "TRỐNG ĐỒNG", "Hiện vật kim loại cổ Bắc Bộ, mặt tròn hoa văn (2 tiếng).", "9 hàng · hoa văn cổ."],
  ["Dân ca", "DÂN CA", "Bài hát truyền miệng của người quê (2 tiếng).", "8 hàng · lời quê."],
  ["Cải lương", "CẢI LƯƠNG", "Loại hình sân khấu đặc trưng miền Nam (2 tiếng).", "9 hàng · vọng cổ."],
  ["Chèo", "SÂN KHẤU", "Nơi biểu diễn nghệ thuật trước khán giả (2 tiếng).", "8 hàng · diễn và khán giả."],
  ["Thơ Việt", "THƠ CA", "Thể loại văn có vần điệu (2 tiếng).", "8 hàng · vần và nhịp."],
  ["Truyện cổ", "CỔ TÍCH", "Truyện dân gian truyền miệng (2 tiếng).", "8 hàng · tiên và thần."],
  ["Anh hùng", "ANH HÙNG", "Người có công lớn với dân tộc (2 tiếng).", "8 hàng · tấm gương."],
  ["Hòa bình", "HÒA BÌNH", "Tỉnh Tây Bắc có hồ thủy điện lớn (2 tiếng).", "8 hàng · ước nguyện."],
  ["Độc lập", "ĐỘC LẬP", "Tự chủ, không lệ thuộc ngoại bang (2 tiếng).", "8 hàng · chủ quyền."],
  ["Tự do", "TỰ DO", "Quyền sống không bị áp bức (2 tiếng).", "8 hàng · quyền con người."],
  ["Đoàn kết", "ĐOÀN KẾT", "Gắn bó cùng một mục tiêu (2 tiếng).", "8 hàng · sức mạnh cộng đồng."],
  ["Tổ quốc", "TỔ QUỐC", "Đất thiêng liêng của dân tộc (2 tiếng).", "8 hàng · yêu nước."],
  ["Quốc kỳ", "QUỐC KỲ", "Lá cờ chính thức của một nước (2 tiếng).", "8 hàng · biểu tượng."],
  ["Quốc ca", "QUỐC CA", "Bài hát chính thức trong nghi lễ nhà nước (2 tiếng).", "8 hàng · nghi lễ."],
  ["Bảo tàng", "BẢO TÀNG", "Nơi trưng bày hiện vật quá khứ (2 tiếng).", "8 hàng · di sản."],
  ["Di tích", "DI TÍCH", "Dấu vết quá khứ còn giữ lại (2 tiếng).", "8 hàng · bảo tồn."],
  ["Danh thắng", "DANH THẮNG", "Cảnh đẹp nổi tiếng thu hút khách (2 tiếng).", "9 hàng · du lịch."],
  ["Vịnh Hạ Long", "HẠ LONG", "Vịnh di sản đá vôi phía Bắc (2 tiếng).", "8 hàng · đảo đá."],
  ["Phú Quốc", "PHÚ QUỐC", "Đảo lớn nhất phía Tây Nam (2 tiếng).", "8 hàng · biển và tiêu."],
  ["Sa Pa", "CAO NGUYÊN", "Vùng đất nâng lên, khí hậu mát (2 tiếng).", "9 hàng · sương và ruộng bậc."],
  ["Huế", "CỐ ĐÔ", "Kinh thành xưa của một quốc gia (2 tiếng).", "8 hàng · sông Hương."],
  ["Hội An", "PHỐ CỔ", "Khu đường xưa được công nhận di sản (2 tiếng).", "8 hàng · đèn lồng."],
  ["Đà Nẵng", "ĐÀ NẴNG", "Thành phố ven khơi miền Trung (2 tiếng).", "8 hàng · cầu và sóng."],
  ["Sài Gòn", "SÀI GÒN", "Tên quen thuộc của đô thị lớn phía Nam (2 tiếng).", "8 hàng · phố thị."],
  ["Cần Thơ", "CẦN THƠ", "Đô thị trung tâm đồng bằng sông Cửu Long (2 tiếng).", "8 hàng · chợ nổi."],
  ["Nha Trang", "NHA TRANG", "Thành phố duyên hải Nam Trung Bộ (2 tiếng).", "9 hàng · vịnh đẹp."],
  ["Đà Lạt", "ĐÀ LẠT", "Thành phố cao nguyên ngàn hoa (2 tiếng).", "8 hàng · se lạnh."],
  ["Hải Phòng", "HẢI PHÒNG", "Đô thị cảng lớn phía Bắc (2 tiếng).", "9 hàng · biển và tàu."],
  ["Nghệ An", "NGHỆ AN", "Tỉnh miền Trung, quê hương lãnh tụ (2 tiếng).", "8 hàng · quê Bác."],
  ["Thanh Hóa", "THANH HÓA", "Tỉnh Bắc Trung Bộ giáp biển (2 tiếng).", "9 hàng · biển và đồng."],
  ["Quảng Ninh", "QUẢNG NINH", "Tỉnh Đông Bắc gắn di sản vịnh đá (2 tiếng).", "9 hàng · than và biển."],
  ["Lào Cai", "LÀO CAI", "Tỉnh biên giới vùng Tây Bắc (2 tiếng).", "8 hàng · núi và chợ."],
  ["Sơn La", "SƠN LA", "Tỉnh cao nguyên vùng Tây Bắc (2 tiếng).", "8 hàng · cao nguyên."],
  ["Điện Biên", "ĐIỆN BIÊN", "Tỉnh gắn chiến thắng lịch sử 1954 (2 tiếng).", "9 hàng · lịch sử."],
  ["An Giang", "AN GIANG", "Tỉnh đầu nguồn sông miền Tây (2 tiếng).", "8 hàng · núi Sam."],
  ["Kiên Giang", "KIÊN GIANG", "Tỉnh cực Tây Nam, nhiều đảo (2 tiếng).", "9 hàng · đảo và biển."],
  ["Bạc Liêu", "BẠC LIÊU", "Tỉnh đồng bằng sông Cửu Long (2 tiếng).", "8 hàng · đờn ca."],
  ["Cà Mau", "CÀ MAU", "Tỉnh ở cực Nam Tổ quốc (2 tiếng).", "8 hàng · mũi đất."],
  ["Bình Định", "BÌNH ĐỊNH", "Tỉnh miền Trung nổi tiếng võ cổ truyền (2 tiếng).", "9 hàng · võ và biển."],
  ["Khánh Hòa", "KHÁNH HÒA", "Tỉnh duyên hải Nam Trung Bộ (2 tiếng).", "9 hàng · vịnh và đảo."],
  ["Lâm Đồng", "LÂM ĐỒNG", "Tỉnh cao nguyên trồng trà và hoa (2 tiếng).", "8 hàng · trà và hoa."],
  ["Gia Lai", "GIA LAI", "Tỉnh trên cao nguyên phía Nam (2 tiếng).", "8 hàng · cao su."],
  ["Kon Tum", "KON TUM", "Tỉnh cực Bắc vùng cao nguyên (2 tiếng).", "8 hàng · nhà rông."],
  ["Đắk Lắk", "ĐẮK LẮK", "Tỉnh cao nguyên nổi tiếng hạt rang (2 tiếng).", "8 hàng · cà phê."],
  ["Bình Dương", "BÌNH DƯƠNG", "Tỉnh công nghiệp sát đô thị phía Nam (2 tiếng).", "10 hàng · nhà máy."],
  ["Đồng Nai", "ĐỒNG NAI", "Tỉnh cạnh TP.HCM về hướng mặt trời mọc, nhiều khu công nghiệp (2 tiếng).", "8 hàng · sông và rừng."],
  ["Bà Rịa", "BÀ RỊA", "Tỉnh ven khơi Đông Nam Bộ (2 tiếng).", "8 hàng · dầu khí."],
  ["Vũng Tàu", "VŨNG TÀU", "Thành phố biển gần Đông Nam Bộ (2 tiếng).", "8 hàng · tượng Chúa."],
  ["Tiền Giang", "TIỀN GIANG", "Tỉnh đồng bằng sông Cửu Long (2 tiếng).", "9 hàng · vườn cây."],
  ["Bến Tre", "BẾN TRE", "Tỉnh miền Tây nổi tiếng cây dừa (2 tiếng).", "8 hàng · kênh và dừa."],
  ["Vĩnh Long", "VĨNH LONG", "Tỉnh miền Tây giữa hai nhánh sông lớn (2 tiếng).", "9 hàng · sông Tiền."],
  ["Đồng Tháp", "ĐỒNG THÁP", "Tỉnh miền Tây nhiều đầm sen (2 tiếng).", "9 hàng · sen hồng."],
  ["Hậu Giang", "HẬU GIANG", "Tỉnh miền Tây xen kênh rạch (2 tiếng).", "9 hàng · kênh rạch."],
  ["Sóc Trăng", "SÓC TRĂNG", "Tỉnh miền Tây nhiều ngôi chùa Khmer (2 tiếng).", "8 hàng · chùa Dơi."],
  ["Trà Vinh", "TRÀ VINH", "Tỉnh miền Tây đậm bản sắc Khmer (2 tiếng).", "8 hàng · văn hóa Khmer."],
  ["Long An", "LONG AN", "Tỉnh cửa ngõ từ đô thị lớn vào miền Tây (2 tiếng).", "8 hàng · cửa ngõ Tây."],
  ["Tây Ninh", "TÂY NINH", "Tỉnh Đông Nam Bộ giáp biên giới (2 tiếng).", "8 hàng · cao su."],
  ["Bình Phước", "BÌNH PHƯỚC", "Tỉnh Đông Nam Bộ nhiều hồ tiêu, điều (2 tiếng).", "10 hàng · điều và hồ tiêu."],
  ["Ninh Thuận", "NINH THUẬN", "Tỉnh duyên hải khí hậu khô hạn (2 tiếng).", "10 hàng · nho và gió."],
  ["Bình Thuận", "BÌNH THUẬN", "Tỉnh duyên hải nổi tiếng đồi cát (2 tiếng).", "10 hàng · cát và biển."],
  ["Quảng Nam", "QUẢNG NAM", "Tỉnh miền Trung giàu di sản phố và thánh địa (2 tiếng).", "9 hàng · di sản."],
  ["Quảng Ngãi", "QUẢNG NGÃI", "Tỉnh miền Trung duyên hải (2 tiếng).", "10 hàng · biển và đường."],
  ["Quảng Trị", "QUẢNG TRỊ", "Tỉnh miền Trung gắn dấu ấn chiến tranh (2 tiếng).", "9 hàng · thành cổ."],
  ["Quảng Bình", "QUẢNG BÌNH", "Tỉnh miền Trung nhiều hang động (2 tiếng).", "10 hàng · hang động."],
  ["Hà Tĩnh", "HÀ TĨNH", "Vùng Bắc Trung Bộ giáp biển và núi (2 tiếng).", "8 hàng · biển và núi."],
  ["Hòa Bình", "HÒA BÌNH", "Tỉnh Tây Bắc có hồ thủy điện lớn (2 tiếng).", "8 hàng · sông Đà."],
  ["Phú Thọ", "PHÚ THỌ", "Vùng đất Tổ gắn tín ngưỡng Hùng Vương (2 tiếng).", "8 hàng · đền Hùng."],
  ["Vĩnh Phúc", "VĨNH PHÚC", "Vùng nằm sát thủ đô phía Bắc (2 tiếng).", "9 hàng · Tam Đảo."],
  ["Bắc Ninh", "BẮC NINH", "Vùng quan họ trên châu thổ sông Hồng (2 tiếng).", "8 hàng · dân ca."],
  ["Bắc Giang", "BẮC GIANG", "Vùng phía đông thủ đô nổi tiếng mùa vải (2 tiếng).", "9 hàng · đồi và vải."],
  ["Hải Dương", "HẢI DƯƠNG", "Tỉnh đồng bằng Bắc Bộ (2 tiếng).", "9 hàng · bánh đậu xanh."],
  ["Hưng Yên", "HƯNG YÊN", "Tỉnh đồng bằng nổi tiếng trái nhãn (2 tiếng).", "8 hàng · phố Hiến."],
  ["Thái Bình", "THÁI BÌNH", "Tỉnh lúa châu thổ sông Hồng (2 tiếng).", "9 hàng · đồng bằng."],
  ["Nam Định", "NAM ĐỊNH", "Tỉnh đồng bằng Bắc Bộ (2 tiếng).", "8 hàng · phủ Dầy."],
  ["Ninh Bình", "NINH BÌNH", "Tỉnh Bắc Bộ nhiều núi đá và khu di sản (2 tiếng).", "9 hàng · núi đá."],
  ["Hà Nam", "HÀ NAM", "Vùng nhỏ sát phía dưới thủ đô (2 tiếng).", "8 hàng · đồng lúa."],
  ["Thái Nguyên", "THÁI NGUYÊN", "Tỉnh trung du nổi tiếng đồi chè (2 tiếng).", "10 hàng · đồi chè."],
  ["Tuyên Quang", "TUYÊN QUANG", "Tỉnh Việt Bắc gắn dấu ấn cách mạng (2 tiếng).", "10 hàng · cách mạng."],
  ["Cao Bằng", "CAO BẰNG", "Tỉnh biên giới vùng Đông Bắc (2 tiếng).", "8 hàng · thác Bản Giốc."],
  ["Lạng Sơn", "LẠNG SƠN", "Tỉnh cửa khẩu phía Đông Bắc (2 tiếng).", "8 hàng · kỳ Lừa."],
  ["Yên Bái", "YÊN BÁI", "Tỉnh Tây Bắc nhiều ruộng bậc thang (2 tiếng).", "8 hàng · Ruộng bậc thang."],
  ["Lai Châu", "LAI CHÂU", "Tỉnh ở cực Tây Bắc Tổ quốc (2 tiếng).", "8 hàng · núi cao."],
  ["Hà Giang", "HÀ GIANG", "Tỉnh ở cực Bắc Tổ quốc (2 tiếng).", "8 hàng · cao nguyên đá."],
  ["Bắc Kạn", "BẮC KẠN", "Vùng núi phía trên tổ quốc có hồ lớn giữa rừng (2 tiếng).", "8 hàng · rừng và hồ."],
  ["Thể thao VN", "VÀNG BẠC", "Hai hạng huy chương cao trong thi đấu (2 tiếng).", "8 hàng · đấu trường."],
  ["SEA Games VN", "HUY CHƯƠNG", "Phần thưởng trao cho nhà vô địch (2 tiếng).", "9 hàng · niềm tự hào."],
  ["Olympic", "OLYMPIC", "Đại hội thể thao lớn nhất hành tinh (1 từ Anh).", "8 hàng · năm vòng tròn."],
  ["World Cup", "WORLD CUP", "Giải bóng đá quy tụ các đội tuyển quốc gia (2 từ Anh).", "8 hàng · cúp vàng."],
  ["Cầu lông", "CẦU LÔNG", "Môn vợt nhỏ chơi trong nhà (2 tiếng).", "8 hàng · cầu và vợt."],
  ["Bóng chuyền", "BÓNG CHUYỀN", "Môn đưa trái tròn qua lưới bằng tay (2 tiếng).", "10 hàng · đồng đội."],
  ["Bóng rổ", "BÓNG RỔ", "Môn ném trái tròn vào vòng cao (2 tiếng).", "8 hàng · sân gỗ."],
  ["Điền kinh", "ĐIỀN KINH", "Các nội dung chạy, nhảy, ném (2 tiếng).", "9 hàng · đường track."],
  ["Bơi Olympic", "ĐƯỜNG BƠI", "Làn nước dùng để thi dưới mặt nước (2 tiếng).", "8 hàng · nước và tốc độ."],
  ["Leo núi", "LEO NÚI", "Hoạt động trèo địa hình cao hiểm trở (2 tiếng).", "8 hàng · dây và đá."],
  ["Cắm trại", "CẮM TRẠI", "Ngủ ngoài trời trong lều vài ngày (2 tiếng).", "8 hàng · lửa trại."],
  ["Môi trường 2", "TÁI CHẾ", "Biến phế liệu thành đồ dùng mới (2 tiếng).", "8 hàng · giảm rác."],
  ["Rừng xanh", "RỪNG XANH", "Khu cây lớn còn tốt, cần giữ gìn (2 tiếng).", "9 hàng · bảo tồn."],
  ["Khí hậu", "KHÍ HẬU", "Điều kiện thời tiết trung bình dài hạn (2 tiếng).", "8 hàng · nóng lạnh."],
  ["Ô nhiễm", "Ô NHIỄM", "Môi trường bị làm bẩn, độc hại (2 tiếng).", "8 hàng · cảnh báo."],
  ["Nước sạch", "NƯỚC SẠCH", "Nguồn lỏng đủ tiêu chuẩn sinh hoạt (2 tiếng).", "8 hàng · sức khỏe."],
  ["Không khí", "KHÔNG KHÍ", "Hỗn hợp quanh địa cầu để thở (2 tiếng).", "9 hàng · thở và sống."],
  ["Năng lượng xanh", "GIÓ MẶT", "Nguồn tái tạo từ luồng không khí hoặc nắng (gợi 2 tiếng đầu).", "8 hàng · sạch."],
  ["Trái Đất", "TRÁI ĐẤT", "Hành tinh chúng ta đang ở (2 tiếng).", "8 hàng · nhà chung."],
  ["Đại dương", "ĐẠI DƯƠNG", "Khối nước mặn mênh mông toàn cầu (2 tiếng).", "9 hàng · sóng lớn."],
  ["Sông Hồng", "SÔNG HỒNG", "Dòng chảy lớn nuôi đồng bằng phía Bắc (2 tiếng).", "8 hàng · phù sa."],
  ["Sông Mekong", "CỬU LONG", "Châu thổ chín nhánh ở miền Tây (2 tiếng).", "8 hàng · chín rồng."],
  ["Hồ Gươm", "HỒ GƯƠM", "Ao trung tâm gắn truyền thuyết trả kiếm (2 tiếng).", "8 hàng · rùa và tháp."],
  ["Hồ Tây", "HỒ TÂY", "Ao lớn phía mặt trời lặn của thủ đô (2 tiếng).", "8 hàng · gió và hoa."],
  ["Núi Fansipan", "FANSIPAN", "Đỉnh cao nhất Đông Dương (1 từ Anh).", "8 hàng · mây và đỉnh."],
  ["Núi Bà Đen", "BÀ ĐEN", "Ngọn núi nổi tiếng vùng Đông Nam Bộ (2 tiếng).", "8 hàng · cáp treo."],
  ["Hang động", "HANG ĐỘNG", "Khoảng rỗng trong đá vôi dưới lòng đất (2 tiếng).", "9 hàng · thạch nhũ."],
  ["Thác nước", "THÁC NƯỚC", "Dòng chảy đổ từ cao xuống trắng xóa (2 tiếng).", "9 hàng · trắng xóa."],
  ["Ruộng bậc", "RUỘNG BẬC", "Thửa lúa xếp tầng ở vùng cao (2 tiếng).", "9 hàng · vàng óng."],
  ["Chợ nổi", "CHỢ NỔI", "Phiên họp mua bán ngay trên mặt sông (2 tiếng).", "8 hàng · ghe và trái."],
  ["Làng nghề", "LÀNG NGHỀ", "Nơi cư dân chuyên một việc làm thủ công (2 tiếng).", "9 hàng · bàn tay."],
  ["Gốm Việt", "GỐM SỨ", "Đồ làm từ đất nung và men (2 tiếng).", "8 hàng · lò và men."],
  ["Lụa Việt", "LỤA TƠ", "Vải dệt từ kén con nhộng (2 tiếng).", "8 hàng · mềm mại."],
  ["Tranh Đông Hồ", "ĐÔNG HỒ", "Tranh dân gian vùng Kinh Bắc in bản gỗ (2 tiếng).", "8 hàng · màu và bản."],
  ["Tranh Hàng Trống", "HÀNG TRỐNG", "Tranh dân gian gắn khu phố xưa thủ đô (2 tiếng).", "10 hàng · Tết."],
  ["Múa rối", "MÚA RỐI", "Nghệ thuật điều khiển hình gỗ cử động (2 tiếng).", "8 hàng · nước và sân."],
  ["Tuồng", "HÁT TUỒNG", "Loại hình sân khấu cổ có mặt nạ (2 tiếng).", "9 hàng · mặt nạ."],
  ["Nhã nhạc", "NHÃ NHẠC", "Giai điệu cung đình cố đô miền Trung (2 tiếng).", "8 hàng · di sản."],
  ["Quan họ", "QUAN HỌ", "Dân ca vùng Kinh Bắc (2 tiếng).", "8 hàng · liền anh chị."],
  ["Hát Then", "HÁT THEN", "Dân ca nghi lễ của đồng bào Tày, Nùng (2 tiếng).", "8 hàng · tính then."],
  ["Cồng chiêng", "CỒNG CHIÊNG", "Bộ nhạc cụ kim loại của cao nguyên (2 tiếng).", "10 hàng · lễ hội."],
  ["Lễ hội", "LỄ HỘI", "Ngày vui tưng bừng của cộng đồng (2 tiếng).", "8 hàng · tưng bừng."],
  ["Tết Trung thu", "TRUNG THU", "Tết thiếu nhi vào rằm tháng tám (2 tiếng).", "9 hàng · đèn và bánh."],
  ["Tết Đoan Ngọ", "ĐOAN NGỌ", "Mùng 5 tháng 5 âm lịch (2 tiếng).", "8 hàng · diệt sâu."],
  ["Giỗ Tổ", "GIỖ TỔ", "Ngày tưởng nhớ các Vua Hùng (2 tiếng).", "8 hàng · đền Hùng."],
  ["Họ hàng", "HỌ HÀNG", "Những người cùng huyết thống (2 tiếng).", "8 hàng · sum họp."],
  ["Ông bà", "ÔNG BÀ", "Thế hệ trên cha mẹ trong nhà (2 tiếng).", "8 hàng · kính yêu."],
  ["Cha mẹ", "CHA MẸ", "Hai đấng sinh thành (2 tiếng).", "8 hàng · công ơn."],
  ["Anh chị em", "ANH EM", "Những người cùng cha mẹ (2 tiếng).", "8 hàng · gắn bó."],
  ["Bạn học", "BẠN HỌC", "Người cùng lớp, cùng mái trường (2 tiếng).", "8 hàng · tuổi học trò."],
  ["Thầy cô", "THẦY CÔ", "Người đứng lớp giảng dạy (2 tiếng).", "8 hàng · tri ân."],
  ["Lớp học", "LỚP HỌC", "Nhóm trò cùng theo một chương trình (2 tiếng).", "8 hàng · bảng và bàn."],
  ["Sách vở", "SÁCH VỞ", "Đồ dùng chữ nghĩa mang tới lớp (2 tiếng).", "8 hàng · chữ nghĩa."],
  ["Bút mực", "BÚT MỰC", "Dụng cụ viết cần ống chứa chất viết (2 tiếng).", "8 hàng · nét chữ."],
  ["Bảng đen", "BẢNG ĐEN", "Tấm viết phấn trong lớp (2 tiếng).", "8 hàng · kiến thức."],
  ["Thư viện", "THƯ VIỆN", "Nơi lưu ấn phẩm cho mượn đọc (2 tiếng).", "8 hàng · đọc sách."],
  ["Phòng thí nghiệm", "THÍ NGHIỆM", "Phép thử để kiểm chứng khoa học (2 tiếng).", "9 hàng · ống nghiệm."],
  ["Máy chiếu", "MÁY CHIẾU", "Thiết bị phóng hình lên màn (2 tiếng).", "9 hàng · bài giảng."],
  ["Internet học", "HỌC ONLINE", "Theo lớp qua mạng internet (2 tiếng).", "10 hàng · màn hình."],
  ["Tiếng Việt", "TIẾNG VIỆT", "Ngôn ngữ chính thức của đất nước hình chữ S (2 từ).", "10 hàng · chữ Quốc ngữ."],
  ["Tiếng Anh", "TIẾNG ANH", "Ngôn ngữ quốc tế dùng rộng rãi toàn cầu (2 từ).", "9 hàng · giao tiếp."],
  ["Toán vui", "TOÁN VUI", "Bài đố số giải trí rèn tư duy (2 tiếng).", "8 hàng · tư duy."],
  ["Vật lý", "VẬT LÝ", "Khoa học về lực, chuyển động, năng lượng (2 tiếng).", "8 hàng · thí nghiệm."],
  ["Hóa học", "HÓA HỌC", "Ngành nghiên cứu chất và phản ứng (2 tiếng).", "8 hàng · phân tử."],
  ["Sinh học", "SINH HỌC", "Ngành nghiên cứu tế bào và cơ thể sống (2 tiếng).", "8 hàng · tế bào."],
  ["Địa lý", "ĐỊA LÝ", "Ngành nghiên cứu bề mặt hành tinh ta đang ở (2 tiếng).", "8 hàng · bản đồ."],
  ["Lịch sử thế giới", "THẾ GIỚI", "Toàn cầu nhân loại các châu lục (2 tiếng).", "8 hàng · các châu."],
  ["Công dân", "CÔNG DÂN", "Người có quyền và nghĩa vụ với nước (2 tiếng).", "8 hàng · trách nhiệm."],
  ["An toàn giao thông", "AN TOÀN", "Trạng thái không gặp nguy hiểm (2 tiếng).", "8 hàng · mũ bảo hiểm."],
  ["Phòng cháy", "PHÒNG CHÁY", "Việc ngăn ngừa hỏa hoạn (2 tiếng).", "9 hàng · thoát hiểm."],
  ["Sơ cứu", "SƠ CỨU", "Xử lý ban đầu khi có tai nạn (2 tiếng).", "8 hàng · cấp cứu."],
  ["Dinh dưỡng", "DINH DƯỠNG", "Chất nuôi cơ thể lấy từ thức ăn (2 tiếng).", "10 hàng · ăn uống."],
  ["Thể chất", "THỂ CHẤT", "Sức khỏe thân xác của con người (2 tiếng).", "9 hàng · rèn luyện."],
  ["Tinh thần", "TINH THẦN", "Trạng thái tâm lý, vui buồn (2 tiếng).", "9 hàng · vui khỏe."],
  ["Giấc ngủ", "GIẤC NGỦ", "Thời gian nghỉ phục hồi ban đêm (2 tiếng).", "8 hàng · phục hồi."],
  ["Vệ sinh", "VỆ SINH", "Thói quen giữ sạch sẽ hàng ngày (2 tiếng).", "8 hàng · thói quen."],
  ["Nụ cười", "NỤ CƯỜI", "Nét mặt vui vẻ lan tỏa (2 tiếng).", "8 hàng · lan tỏa."],
  ["Lòng tốt", "LÒNG TỐT", "Thái độ nhân ái với mọi người (2 tiếng).", "8 hàng · nhân ái."],
  ["Chia sẻ", "CHIA SẺ", "Đưa một phần của mình cho người khác (2 tiếng).", "8 hàng · yêu thương."],
  ["Giúp đỡ", "GIÚP ĐỠ", "Hỗ trợ khi ai gặp khó khăn (2 tiếng).", "8 hàng · nghĩa tình."],
  ["Tôn trọng", "TÔN TRỌNG", "Coi quý người khác theo phép lịch sự (2 tiếng).", "9 hàng · phép lịch sự."],
  ["Trung thực", "TRUNG THỰC", "Nói và làm đúng với sự thật (2 tiếng).", "10 hàng · đức tính."],
  ["Kiên nhẫn", "KIÊN NHẪN", "Chịu đựng lâu mà không nản chí (2 tiếng).", "9 hàng · bền bỉ."],
  ["Sáng tạo", "SÁNG TẠO", "Làm nên cái mới từ ý tưởng (2 tiếng).", "8 hàng · ý tưởng."],
  ["Ước mơ", "ƯỚC MƠ", "Điều mong muốn cho ngày sau (2 tiếng).", "8 hàng · khát vọng."],
  ["Tương lai", "TƯƠNG LAI", "Thời gian phía trước còn chưa tới (2 tiếng).", "9 hàng · hy vọng."],
  ["Hạnh phúc", "HẠNH PHÚC", "Trạng thái vui thỏa trong đời (2 tiếng).", "9 hàng · bình yên."],
  ["Bình yên", "BÌNH YÊN", "Ổn thỏa trong lòng, không lo âu (2 tiếng).", "8 hàng · tâm an."],
  ["Tình bạn", "TÌNH BẠN", "Cảm xúc tin cậy giữa những người thân thiết (2 tiếng).", "8 hàng · tin cậy."],
  ["Tình yêu", "TÌNH YÊU", "Cảm xúc thương mến sâu sắc đôi lứa (2 tiếng).", "8 hàng · gắn bó."],
  ["Quê nhà", "QUÊ NHÀ", "Chốn ở của gia đình gốc (2 tiếng).", "8 hàng · nhớ thương."],
  ["Đất mẹ", "ĐẤT MẸ", "Tổ quốc như đấng sinh thành bao dung (2 tiếng).", "8 hàng · nguồn cội."],
  ["Non sông", "NON SÔNG", "Núi và dòng chảy tạo nên giang sơn (2 tiếng).", "8 hàng · gấm vóc."],
  ["Gấm vóc", "GẤM VÓC", "Hình ảnh đất nước đẹp đẽ (2 tiếng).", "8 hàng · ca ngợi."],
  ["Việt Nam", "VIỆT NAM", "Tên đất nước hình chữ S (2 tiếng).", "8 hàng · tự hào."],
];

function buildIndex(lexicon) {
  const byLetter = new Map();
  for (const [answer, clue] of lexicon) {
    const leak = clueLeaksAnswer(answer, clue);
    if (leak) throw new Error("LEXICON leak " + answer + " " + leak + " :: " + clue);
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
    const candidates = shuffle(pool, rng).filter((c) => !preferUnique || !used.has(c.answer));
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
  let seq = 1;
  for (const [title, keyword, keywordClue, blurb] of PACK_SPECS) {
    const kwLetters = displayLetters(keyword);
    if (kwLetters.length < 8 || kwLetters.length > 10) {
      console.warn("SKIP length:", title, keyword, kwLetters.length);
      continue;
    }
    let rows = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const rng = mulberry32(seq * 10007 + attempt * 97 + kwLetters.length * 13);
      rows = buildRowsForKeyword(keyword, byLetter, rng, true);
      if (!rows) continue;
      if (validatePuzzle({ keyword, keywordClue, rows }) === null) break;
      rows = null;
    }
    if (!rows) { console.warn("FAIL build:", title, keyword); continue; }
    let id = slugify(title, seq);
    while (usedIds.has(id)) { seq++; id = slugify(title, seq); }
    usedIds.add(id);
    packs.push({ id, title, blurb, keyword, keywordClue, rows });
    seq++;
  }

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
    const hit = LEXICON.find(([a]) => a === keyword);
    const keywordClue = (hit && hit[1]) || ("Từ khóa dọc của bộ đề này [" + kwLetters.length + "].");
    let rows = null;
    for (let attempt = 0; attempt < 30; attempt++) {
      const r2 = mulberry32(900000 + extra * 31 + attempt);
      rows = buildRowsForKeyword(keyword, byLetter, r2, true);
      if (rows && validatePuzzle({ keyword, keywordClue, rows }) === null) break;
      rows = null;
    }
    if (!rows) continue;
    let id = slugify("bo-de", packs.length + 1);
    while (usedIds.has(id)) id = slugify("bo-de", packs.length + 1 + usedIds.size);
    usedIds.add(id);
    packs.push({
      id,
      title: "Ô chữ · " + keyword,
      blurb: kwLetters.length + " hàng · bộ bổ sung offline.",
      keyword,
      keywordClue,
      rows
    });
  }

  const bad = [];
  packs.forEach((p) => { const err = validatePuzzle(p); if (err) bad.push(p.id + ": " + err); });
  if (bad.length) { console.error("Invalid packs:", bad.slice(0, 30)); process.exit(1); }

  const topics = new Set(packs.map((p) => p.title));
  const outPath = require("path").join(__dirname, "..", "packs-data.js");
  const hdr =
    "/**\n * Ngân hàng ô chữ offline — sinh bởi tools/generate-packs.js\n * Số bộ: " +
    packs.length + " · Chủ đề (title): " + topics.size +
    "\n * Clue: không chứa từ đáp án (validate clueLeaksAnswer).\n * Schema: { id, title, blurb, keyword, keywordClue, rows:[{answer,keyIndex,clue}] }\n */\n";
  require("fs").writeFileSync(outPath, hdr + "window.CROSSWORD_PACKS = " + JSON.stringify(packs, null, 2) + ";\n", "utf8");
  console.log("Wrote", outPath);
  console.log("Packs:", packs.length, "Topics:", topics.size);
  console.log("Examples: NAM CỰC →", (LEXICON.find((x) => x[0] === "NAM CỰC") || [])[1]);
  console.log("          THỊ →", (LEXICON.find((x) => x[0] === "THỊ") || [])[1]);
}

main();
