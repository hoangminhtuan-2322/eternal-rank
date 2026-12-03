# ETERNAL RANK — Genesis Foundation v0.0.1

Bản nền tảng kỹ thuật, chưa phải game hoàn chỉnh. Anime Fantasy, VI/EN, cộng đồng riêng khoảng 50 người, ngân sách mục tiêu 0 VNĐ. Không tự động deploy. Không dùng lại database hoặc repository MTUNZ cũ.

## Chạy trên Windows 11
1. Cài Node.js 22 LTS, clone repository.
2. Mở PowerShell tại thư mục chứa package.json.
3. Chạy `npm install --no-audit --no-fund` (cần mạng). Lần đầu sẽ tạo package-lock.json; cần kiểm tra và commit lockfile trước khi chuyển CI sang `npm ci`.
4. Chạy `npm test`, sau đó `npm run build`.
5. Mở hai terminal: `npm run dev:server` và `npm run dev:client`.
6. Mở http://localhost:5173. API health: http://localhost:3001/health.

Không cần tạo .env cho chạy local mặc định. Nếu muốn đổi cấu hình, sao chép .env.example thành .env. Cấu hình VITE_API_URL của frontend đặt trong apps/client/.env.local nếu cần. Không commit bí mật. Không có thao tác deploy trong CI.

## Kết quả hiện tại
- Node 22.16.0: 9/9 test logic đạt ở bản local.
- npm registry không truy cập được trong môi trường tạo mã (EAI_AGAIN); chưa cài được dependency, chưa typecheck toàn bộ, chưa build Phaser/React/Fastify, chưa chạy trình duyệt hay HTTP server thực tế.
- CI kiểm tra build, test và HTTP/CORS; xem kết quả trong Actions. Chưa có lockfile.
- /health là mã endpoint đã viết, chỉ báo tình trạng tiến trình API, không xác nhận database.
- Giới hạn 50 tài khoản mới chỉ là cấu hình và quy tắc thuần; chưa có đăng ký, mã mời hoặc DB để thực thi.
- Repository riêng. Chưa tạo Neon project, Render service, chưa deploy. Không tác động tài nguyên cũ.

Xem docs/PROJECT.md và docs/ACCEPTANCE.md để biết phạm vi, roadmap và tiêu chí chuyển giai đoạn.
