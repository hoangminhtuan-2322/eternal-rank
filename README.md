# ETERNAL RANK — Genesis Foundation v0.0.1

Bản nền tảng kỹ thuật, chưa phải game hoàn chỉnh. Anime Fantasy, VI/EN, cộng đồng riêng khoảng 50 người, ngân sách mục tiêu 0 VNĐ. Không tự động deploy. Không dùng lại database hoặc repository MTUNZ cũ.

## Chạy local (Windows, macOS, Linux)
1. Cài Node.js 22 LTS (>=22.13 và <23), clone repository.
2. Mở terminal tại thư mục chứa package.json.
3. Chạy `npm ci --no-audit --no-fund` (cần mạng; sử dụng package-lock.json đã khóa).
4. Chạy `npm run check` để kiểm thử logic và kiểm tra TypeScript/build.
5. Mở hai terminal: `npm run dev:server` và `npm run dev:client`.
6. Mở http://localhost:5173. API health: http://localhost:3001/health.

Không cần tạo .env cho chạy local mặc định. Nếu muốn đổi cấu hình, sao chép .env.example thành .env. Cấu hình VITE_API_URL của frontend đặt trong apps/client/.env.local nếu cần. Không commit bí mật.

## Kiểm thử trình duyệt và bảo mật
Dừng các dev server trước khi chạy:
- `npx playwright install chromium` (Linux thiếu thư viện hệ thống: `npx playwright install --with-deps chromium`).
- `npm run check` rồi `npm run test:browser`.
- `npm run audit:dependencies`.

CI chỉ build/test trên runner; không chứa workflow deploy, không dùng credentials hosting. Sử dụng runner Linux tiêu chuẩn với timeout, hủy các lần chạy cũ trên cùng ref. GitHub Actions có hạn mức theo tài khoản; không bật gói trả phí hoặc tăng hạn mức.

## Bằng chứng kiểm thử
- [Foundation CI #1](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47029162094): 9/9 unit, build, HTTP/CORS.
- [Foundation CI #2](https://github.com/hoangminhtuan-2322/eternal-rank/actions/runs/47029541346): 9/9 unit, 4/4 Chromium/API tests, build, npm audit báo 0 vulnerabilities tại thời điểm chạy.
- Lockfile được lấy nguyên dữ liệu từ CI #2, kiểm tra đủ các đoạn và checksum integrity của các package npm; commit để dùng npm ci.
- Lần kiểm thử mới nhất tại tab Actions là cổng nghiệm thu cuối; xem docs/ACCEPTANCE.md.
- /health báo tình trạng API, không xác nhận database.
- Giới hạn 50 tài khoản chỉ là cấu hình và quy tắc thuần; chưa có đăng ký, mã mời, tài khoản hay DB để thực thi.
- Cảnh báo chunk engine Phaser lớn vẫn còn: JS khởi tạo giảm từ 412,64 xuống 72,00 kB gzip; engine tải riêng 340,46 kB gzip. Không tắt cảnh báo để giả đạt. Chưa đo FPS thiết bị thật.
- Chưa tạo Neon project, Render service hoặc deploy. Không tác động tài nguyên cũ.

Xem docs/PROJECT.md, docs/ACCEPTANCE.md và docs/PHASE02-DESIGN.md (kế hoạch, chưa thực hiện).
