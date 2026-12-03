# Project charter

## Ràng buộc đã chốt
- ETERNAL RANK / eternal-rank, Anime Fantasy, Vietnamese + English.
- Private online RPG cho khoảng 50 người, dùng mã mời. Một backend, một database riêng.
- Free-to-play, không P2W, không mua dịch vụ hoặc bật thanh toán. Không deploy nếu chưa được chủ dự án đồng ý từng lần.
- Render workspace mtunz; Neon Free project riêng; tách repository hiện có. Cloudflare Pages hoặc Render static hosting chỉ sau phê duyệt triển khai; không cam kết khả dụng nếu vượt quota.

## Phạm vi dài hạn được bảo lưu
Chiến đấu chủ động + Idle; cận chiến, tầm xa, phép, vật lý, hỗn hợp; săn boss thường/ẩn/world; loot, trang bị, cường hóa và thông thạo; cây kỹ năng, cảnh giới, tái sinh, thức tỉnh, linh hồn, huyết mạch, cổ vật, Pet, lãnh địa, nghề chế tạo; tháp vô tận; nhiệm vụ cốt truyện, ngày/tuần/mùa/ẩn/cộng đồng; PvP sức mạnh và chuẩn hóa; shop NPC, giao dịch, đấu giá bằng Gold, đơn hàng chế tạo; BXH toàn thời gian và theo mùa, đại sảnh danh vọng; bang hội và cộng đồng; admin audit, backup, chống gian lận. Đồ họa 2D/2.5D Anime Fantasy, animation theo loại vũ khí; 60 FPS mục tiêu, tùy thiết bị.

Mục tiêu dài hạn (không phải cam kết số lượng lúc phát hành): 80 dòng vũ khí, 30 shop, 20 độ hiếm, 25 nguyên tố, 20 lớp nâng cấp vũ khí, 30+ hệ tiến trình, 50+ BXH, 100+ thế giới, 500+ boss, 10.000+ nhiệm vụ. Các con số và thời lượng nhiều năm phải qua cân bằng và kiểm thử. Tính năng mở dần, không ép online liên tục. Vật phẩm thiết yếu có phương án chế tạo bảo đảm.

## Kiến trúc
npm workspaces, TypeScript, React/Vite và Phaser ở client, Fastify ở server, PostgreSQL/Neon và Drizzle dự kiến giai đoạn 02. Client không quyết định điểm, tiền, loot, sát thương hoặc thắng thua. Idle dùng timestamp server; mọi giao dịch tài sản phải atomic và idempotent, có ledger. Không lưu từng frame. BXH cache có kiểm tra. PvP bất đồng bộ trước, real-time sau kiểm thử tải. Dữ liệu nội dung có ID ổn định và phiên bản, cập nhật không phá save.

## Roadmap
01 Genesis: scaffolding, health, giao diện khởi tạo, VI/EN, CI, test. 02 tài khoản/mã mời/database. 03 engine/đồ họa. 04 combat/weapon. 05 progression/idle. 06 shop/economy. 07 boss/dungeon. 08 quest/tower. 09 arena. 10 marketplace. 11 leaderboard. 12 season. 13 admin. 14 graphic overhaul. 15 security/performance. 16 private beta. 17 release. 18+ expansions.
