# BÁO CÁO KIỂM TOÁN SẴN SÀNG GO-LIVE PRODUCTION — HỆ THỐNG PC MALL

- **Dự án:** PC Mall E-Commerce & AI PC Builder Monorepo (`apps/web`, `services/api`, `services/ai-service`, `nginx/`, `docker-compose.prod*.yml`, `.github/workflows/`)
- **Phiên bản kiểm toán:** Tag `v1.0-defense-ready` — Commit `ec5021163de5f788e3687774e7910224f331200f` (nhánh `main` & `develop`)
- **Ngày kiểm toán:** 28/11/2026
- **Vai trò đánh giá:** Senior DevOps / Site Reliability Engineer (SRE) — Go-Live Release Gate
- **Phạm vi:** Kiểm toán chỉ đọc (Read-only Audit — **không chỉnh sửa mã nguồn**), đối chiếu trực tiếp cấu hình, mã nguồn, lịch sử Git, dữ liệu CSDL (`backups/pcmall_defense_clean.sql` & MySQL live `:3307`) và kết quả chạy lệnh thực tế.

---

## 1. PHÁN QUYẾT GO-LIVE & BẢNG ĐIỂM SẴN SÀNG PRODUCTION

### Phán quyết chung: 🔴 **BLOCKED** *(Chặn Go-Live Production — Bắt buộc xử lý các lỗi `[BLOCKER]` trước khi mở Public Internet)*

> **Nhận định SRE:** Nền tảng lõi của PC Mall đã đạt mức hoàn thiện tốt về nghiệp vụ (40 bảng Prisma chuẩn hóa, 38 tệp kiểm thử API, có `tini` graceful shutdown, có hard-lock chặn Mock Payment/Google Mock ở `NODE_ENV=production`, có header bảo mật Nginx & chống XSS cho `/uploads`, có SSE heartbeat và Socket.IO proxy). **Tuy nhiên**, nếu đưa nguyên trạng bản đóng băng `v1.0-defense-ready` lên VPS + Domain thật ngay lúc này, hệ thống **sẽ gặp sự cố nghiêm trọng ngay phút đầu tiên**: VNPay Return/MoMo IPN trỏ về `http://localhost:4000` (hoặc nhân đôi `/api/api/`), SePay Webhook trả `503`, gửi Email tắt hoàn toàn, Groq AI failover vô hiệu, Swagger UI mở công khai lộ mật khẩu mặc định `Admin@123`, `ai-service` bỏ qua xác thực nội bộ vì thiếu `APP_ENV=production`, bản dump đang tồn **132/139 tài khoản test rác** (gồm **23 user `role_id IS NULL`**) và **457 đơn hàng test**, còn VPS cài trắng không thể đăng ký tài khoản mới (`500 Role CUSTOMER not found`). Toàn bộ các `[BLOCKER]` đều nằm ở tầng cấu hình/triển khai và có thể khắc phục dứt điểm trong **2–4 giờ** trước khi tái duyệt sang `🟢 READY TO DEPLOY`.

### Bảng điểm sẵn sàng Production theo 6 hạng mục

| # | Hạng mục kiểm toán | Điểm | Trạng thái | Tóm tắt bằng chứng chính |
|---|---|---:|:---:|---|
| 1 | **GitHub Remote, Nhánh & CI/CD** | **62 / 100** | 🟡 Cảnh báo | `main`/`develop` đồng bộ `origin` (`ec50211`), không lọt `.env` hay API key thật. **Nhưng** working tree còn bẩn (`M .nvmrc`), `HEAD:.nvmrc` dính UTF-8 BOM (`efbbbf`), `.env.production.example` **không được theo dõi trong Git**, còn lọt ~28MB binary ChromaDB, ~106MB Windows Prisma `.dll.node*`, dump cũ `database/cnm_mk_hb_dump.sql`; CI chưa chạy Web ESLint/Vitest & Python AI test. |
| 2 | **Kiến trúc Docker Production** | **55 / 100** | 🔴 Chặn | `docker compose config` hợp lệ; hostname nội bộ (`mysql`, `ai-service:5001`) đúng; volume uploads/rules/images khớp. **Nhưng** `docker-compose.prod.yml` thiếu ~20 biến môi trường sống còn cho `api` & `ai-service` (`BACKEND_URL`, `MAIL_*`, `SEPAY_*`, `MOMO_*`, `GROQ_API_KEY`, `APP_ENV=production`), thiếu volume cache ONNX (tải lại 79MB mỗi lần restart), `phpmyadmin` chạy mặc định ở prod, và VPS trắng không seed bảng `roles` gây lỗi 500 khi đăng ký. |
| 3 | **Hardcode `localhost` & Biến môi trường** | **52 / 100** | 🔴 Chặn | `apps/web/src/` sạch hardcode API. **Nhưng** `vnpay.ts:70`, `momo.ts:49`, `payments.service.js:41` rơi về `http://localhost:4000` (và dính lỗi `/api/api/` nếu chỉ truyền `API_BASE_URL`); `socket.service.ts:136` bỏ qua `ALLOWED_ORIGINS`; `.env.production.example` thiếu nhiều biến quan trọng, vẫn chứa `gemini-1.5-flash` và hướng dẫn giữ nguyên JWT Secret mẫu; `scripts/production/*.js` dùng sai tên biến `MYSQL_*`. |
| 4 | **Reverse Proxy Nginx, HTTPS, WS & SSE** | **74 / 100** | 🟡 Cảnh báo | Routing `/api`, `/socket.io/`, `/uploads/`, `/data/images/`, `/health`, SPA fallback (`apps/web/nginx.conf`), `proxy_buffering off`, SSE heartbeat 25s, security headers (`HSTS`, `X-Frame-Options`, `nosniff`) đạt chuẩn. **Nhưng** port 80 không miễn trừ `/.well-known/acme-challenge/` cho Certbot, `location /api` để lọt `/api-docs`, `client_max_body_size 25m` nhỏ hơn tổng 5×20MB (100MB) của Ticket Multer, rate-limit `10r/s` quá chặt ở HTTPS, và `nginx/ssl/README.md` khuyến nghị `chmod 644` cho private key. |
| 5 | **An toàn Dữ liệu, Tài khoản & Bên thứ 3** | **42 / 100** | 🔴 Chặn | Hard-lock chặn Mock Payment (`payment-mode.service.js:72`) & Google Mock (`auth.controller.ts:224`) hoạt động tốt. **Nhưng** Swagger `/api-docs` & `/api/docs` mở công khai ở Production lộ luôn `admin@cnm.local / Admin@123`; DB tồn **132 user rác** (**23 `role_id IS NULL`**), **457 đơn test**, 4 tài khoản mật khẩu công khai, `online_payment_mode='sandbox'`, `shipping_mode='mock'`, coupon `#10` lỗi UTF-8; chưa có adapter vận chuyển GHTK/GHN thật; `email.service.ts` tắt kiểm tra chứng chỉ TLS (`rejectUnauthorized: false`). |
| 6 | **Khả năng Đóng gói (Build Readiness)** | **70 / 100** | 🟡 Cảnh báo | 3 Dockerfile copy đủ file mới (`seed-product-tags.js`, `shipping-fee.service.js`, `AdminCouponsPage.jsx`, `main.py` có warmup ONNX). **Nhưng** `api`/`web` dùng `node:20-alpine` lệch `.nvmrc` (Node 22), root `.dockerignore` thiếu `**/.env.*`, `backups/`, `data/`, `*.docx`, `services/api/src/generated/` khiến build context nặng hàng trăm MB và đóng gói thừa ~106MB `.dll.node*` Windows; `ai-service/.dockerignore` thiếu `.env*` và `HEALTHCHECK --start-period=10s` quá ngắn. |
| — | **TỔNG ĐIỂM TRUNG BÌNH** | **59.2 / 100** | **🔴 BLOCKED** | **Cần khắc phục 10 `[BLOCKER]` trước khi Go-Live.** |

---

## 2. BẢNG "CHẶN GO-LIVE" (`[BLOCKER]` — PHẢI SỬA TRƯỚC KHI ĐƯA LÊN SERVER THẬT)

### A. Danh sách `[BLOCKER]` bắt buộc xử lý

| Mã | Vị trí (`file:dòng`) | Rủi ro thực tế trên Internet | Cách xử lý nhanh |
|---|---|---|---|
| **BLK-01** | `docker-compose.prod.yml:50-78`<br>`services/api/src/utils/vnpay.ts:65-72`<br>`services/api/src/utils/momo.ts:49-50`<br>`services/api/src/modules/payments/payments.service.js:35-41,72-75` | `docker-compose.prod.yml` **không truyền `BACKEND_URL` / `API_BASE_URL`** vào container `api` ⇒ VNPay `vnp_ReturnUrl` và MoMo `ipnUrl` tự rơi về `http://localhost:4000/api/...` (**100% khách thanh toán VNPay/MoMo thất bại callback**). Nghiêm trọng hơn, nếu chỉ truyền `API_BASE_URL=https://domain.vn/api` theo `.env.production.example:20`, code ghép thêm `/api/...` tạo thành **`https://domain.vn/api/api/orders/vnpay/return` (HTTP 404)**. | Thêm `BACKEND_URL: ${BACKEND_URL:-${FRONTEND_URL}}` vào `services.api.environment` trong `docker-compose.prod.yml` (giá trị không có hậu tố `/api`, ví dụ `https://pcmall.vn`), đồng thời strip hậu tố `/api` ở `backendBase` trong `vnpay.ts`, `momo.ts`, `payments.service.js`. |
| **BLK-02** | `docker-compose.prod.yml:50-78` | Container `api` **không nhận bất kỳ biến nào của SePay, Email SMTP, MoMo, Groq Failover và mã hóa AI Config** dù người vận hành đã điền đủ trong `.env`: thiếu `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM`, `SEPAY_WEBHOOK_API_KEY`, `SEPAY_API_TOKEN`, `SEPAY_API_URL`, `SEPAY_SYNC_INTERVAL_MS`, `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER`, `SEPAY_ACCOUNT_NAME`, `SEPAY_TRANSFER_PREFIX`, `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`, `MOMO_API_URL`, `GROQ_API_KEY`, `LLM_FALLBACK_PROVIDER`, `LLM_FALLBACK_MODEL`, `AI_CONFIG_ENCRYPTION_KEY`, `PAYMENT_TIMEOUT_MINUTES`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`. Hậu quả: SePay Webhook trả **503**, Email hóa đơn không gửi, Groq failover không hoạt động. | Khai báo truyền đầy đủ toàn bộ nhóm biến trên vào `services.api.environment` (hoặc dùng `env_file: .env` kết hợp override các biến nội bộ Docker như `DB_HOST=mysql`, `DATABASE_URL`, `AI_SERVICE_URL=http://ai-service:5001`). |
| **BLK-03** | `services/api/src/app.ts:81-83`<br>`services/api/src/config/swagger.ts:101-104`<br>`nginx/nginx.conf:73` | **Swagger UI (`/api-docs` & `/api/docs`) mở công khai ở `NODE_ENV=production`** không cần xác thực, lại bị khớp bởi `location /api` của Nginx nên lộ hoàn toàn ra Public Internet — kèm luôn tài khoản mẫu **`admin@cnm.local` / `Admin@123`** trong `swagger.ts:102-103`. | Bọc `if (process.env.NODE_ENV !== "production")` quanh 2 dòng `app.use("/api-docs", ...)` và `app.use("/api/docs", ...)` trong `app.ts:82-83`; đồng thời đổi `location /api` trong Nginx thành `location /api/` (hoặc chặn riêng `/api-docs` và `/api/docs` trả `404`). |
| **BLK-04** | `docker-compose.prod.yml:99-102`<br>`services/ai-service/main.py:16-25` | `docker-compose.prod.yml` **không đặt `APP_ENV: production` (hay `NODE_ENV: production`)** cho container `ai-service`, và `.env.production.example` cũng **không có `AI_SERVICE_INTERNAL_KEY`**. Khi biến này rỗng, `verify_internal_key()` tại `main.py:19-22` bỏ qua xác thực hoàn toàn thay vì trả `503` — khiến mọi endpoint nội bộ `/v1/rag/*` (kể cả upload/xóa tài liệu & reindex) không được bảo vệ. | Thêm `APP_ENV: production`, `NODE_ENV: production` và `ALLOWED_ORIGINS: ${ALLOWED_ORIGINS:-}` vào `services.ai-service.environment`; bắt buộc sinh `AI_SERVICE_INTERNAL_KEY` ≥ 32 ký tự ngẫu nhiên trong `.env`. |
| **BLK-05** | `.gitignore:12-14`<br>`.env.production.example:28-30,43,53`<br>`env.production.example:1-27`<br>`scripts/production/check-env.js:7-23` | **`.env.production.example` KHÔNG tồn tại trên GitHub** vì `.gitignore:13` chặn `.env.*` (chỉ ngoại lệ `!.env.example`). Khi `git clone` trên VPS chỉ có `env.production.example` cũ dùng sai tên biến (`MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`) so với `docker-compose.prod.yml` (`DB_NAME`, `DB_USER`, `DB_PASSWORD`). Ngoài ra `.env.production.example:28-30` ghi chú sai cực kỳ nguy hiểm (*"bạn có thể giữ nguyên"* JWT Secret công khai) và `scripts/production/check-env.js`, `create-env.js`, `backup-db.sh` đều đang lệch tên biến `MYSQL_*`. | Thêm `!.env.production.example` vào `.gitignore`, hợp nhất & xóa file trùng `env.production.example`, xóa cứng JWT secret/password mẫu (thay bằng placeholder bắt buộc đổi), cập nhật `LLM_MODEL=gemini-2.5-flash`, và đồng bộ `scripts/production/*.js`, `backup-db.sh` sang cùng bộ biến `DB_*`. |
| **BLK-06** | `backups/pcmall_defense_clean.sql`<br>DB live `:3307` (`users`, `orders`, `system_settings`, `coupons`)<br>`services/api/prisma/seed-production.js:10-35` | Bản dump chuẩn hiện có **4 tài khoản mặc định mật khẩu công khai** (`admin@cnm.local`/`Admin@123`, `sales@cnm.local`/`Sales@123`, `tech1@cnm.local`/`Tech@123`, `customer@cnm.local`/`Customer@123`), **132/139 tài khoản test rác** (gồm **23 user `role_id IS NULL`** và 2 dòng mật khẩu dạng plaintext `google-mock-password-*`), **457 đơn hàng test**, **8 thanh toán test**, `system_settings` đặt `online_payment_mode='sandbox'`, `shipping_mode='mock'`, `support_email='support@pcmall.local'`, và coupon `#10 PCMALL50K` bị lỗi mã hóa UTF-8 (`Giáº£m 50K...`). Nếu mở public Internet với DB này, kẻ tấn công chiếm quyền `ADMIN` trong vài giây. | Tạo riêng bản dump **`backups/pcmall_production_clean.sql`** chỉ giữ Catalog (1.356 SP, 1.357 SKU, 4.030 `product_tags`, 46 `compatibility_rules`), `roles`, 5 coupon chuẩn; xóa sạch 132 user rác, 457 đơn test, 8 thanh toán test, audit/ticket/RMA test; cập nhật `system_settings` sang `live`, tài khoản ngân hàng doanh nghiệp & email thật; **bắt buộc đổi mật khẩu toàn bộ Admin/Staff ngay trước khi mở port 80/443**. |
| **BLK-07** | `services/api/scripts/migrate.js:122-141,467-501`<br>`services/api/src/repositories/user.repository.ts:12-18` | Khi triển khai trên **VPS trắng tinh (volume MySQL rỗng)**, `docker-entrypoint.sh` chỉ chạy `migrate.js`: tạo đủ 40 bảng và 14 `system_settings` (với mặc định nguy hiểm `online_payment_mode='sandbox'`, `shipping_mode='mock'` và STK cá nhân `8686868991`), nhưng **KHÔNG seed bảng `roles`**. Kết quả: ngay khi khách đầu tiên bấm Đăng ký (`POST /api/auth/register`), API **crash HTTP 500 (`Role CUSTOMER not found`)** và hệ thống có 0 admin, 0 sản phẩm. Đồng thời `migrate.js:107-111` nuốt lỗi kết nối MySQL và thoát `exit 0`. | Bổ sung đảm bảo seed 5 `roles` tối thiểu (`ADMIN`, `CUSTOMER`, `SALES_STAFF`, `TECH_STAFF`, `STAFF`) ngay trong `migrate.js` (hoặc quy trình nạp `pcmall_production_clean.sql` bắt buộc ở Runbook); sửa `migrate.js:110` thành `process.exit(1)` khi `NODE_ENV=production` không kết nối được MySQL. |
| **BLK-08** | `nginx/nginx.conf:39-53,60-61`<br>`nginx/ssl/README.md:29` | 1) Port 80 (`nginx.conf:50`) redirect toàn bộ sang HTTPS 301 mà **không có ngoại lệ `location ^~ /.well-known/acme-challenge/`**, làm gãy cơ chế gia hạn chứng chỉ SSL Let's Encrypt tự động.<br>2) Thư mục `./nginx/ssl/` trên Git không có file `.pem` (chỉ có trên máy dev dạng self-signed), nên `docker compose -f docker-compose.prod.yml up -d` sẽ **crash container `nginx`** nếu chạy trước khi cấp SSL.<br>3) `nginx/ssl/README.md:29` hướng dẫn `chmod 644 nginx/ssl/*.pem` làm lộ quyền đọc `privkey.pem` cho mọi user trên Linux. | Thêm `location ^~ /.well-known/acme-challenge/ { root /var/www/certbot; }` vào block port 80 trong `nginx.conf`; cấp SSL trước bằng bản `docker-compose.prod.http.yml` hoặc `certbot certonly --standalone`; luôn đặt `chmod 600 nginx/ssl/privkey.pem`. |
| **BLK-09** | `services/api/src/socket/socket.service.ts:133-144` | Trong môi trường `production`, Socket.IO CORS chỉ cho phép duy nhất `[frontendUrl]` và **bỏ qua `ALLOWED_ORIGINS`** (khác với Express `app.ts:46-52`). Khi khách truy cập `https://www.yourdomain.com` (trong khi `FRONTEND_URL=https://yourdomain.com`), API REST chạy bình thường nhưng **WebSocket chat & thông báo realtime bị chặn CORS hoàn toàn**. | Đọc và hợp nhất `ALLOWED_ORIGINS` tương tự `app.ts:46-52` vào `allowedOrigins` của `initSocketIO()`. |
| **BLK-10** | `.nvmrc` (`HEAD` vs working tree)<br>`git status` (`M .nvmrc`) | File `.nvmrc` tại commit `ec50211` trên GitHub đang dính **UTF-8 BOM (`ef bb bf 32 32 0a`)**, có nguy cơ làm hỏng bước `actions/setup-node@v4` trên runner Ubuntu; máy local đã gỡ BOM (`32 32 0d 0a`) nhưng **chưa commit/push** (working tree bẩn, chưa đồng bộ tuyệt đối với `origin`). | Lưu `.nvmrc` định dạng ASCII thuần không BOM (`22\n` LF), commit và push đồng bộ lên cả `develop`, `main` và gắn lại tag phát hành mới (`v1.0.1-prod-ready`). |

---

### B. Danh sách `[HIGH / MEDIUM]` nên xử lý song song trước hoặc ngay trong đợt vá

| Mức độ | Vị trí (`file:dòng`) | Vấn đề phát hiện | Khuyến nghị khắc phục |
|---|---|---|---|
| **HIGH** | `docker-compose.prod.yml:103-107`<br>`services/ai-service/Dockerfile:18-19` | `ai-service` **không có volume bền vững cho cache ONNX** (`/root/.cache/chroma`) ⇒ mỗi lần recreate container phải tải lại ~79MB `all-MiniLM-L6-v2` từ Internet; `HEALTHCHECK --start-period=10s` quá ngắn so với thời gian warmup ~22s nên dễ báo `unhealthy`. | Thêm named volume `ai_onnx_cache:/root/.cache` vào `docker-compose.prod.yml`; nâng `--start-period=90s` và thêm `healthcheck` trực tiếp trong compose. |
| **HIGH** | `services/api/src/services/email.service.ts:34-36` | Đặt `tls: { rejectUnauthorized: false }` khi kết nối `smtp.gmail.com:465`, vô hiệu hóa xác thực chứng chỉ SSL/TLS (rủi ro MITM). | Xóa `rejectUnauthorized: false` (hoặc đặt `true`) khi dùng Gmail/SMTP Production. |
| **HIGH** | `services/api/src/modules/orders/orders.controller.ts:786-799` | Khi MoMo chưa cấu hình hoặc lỗi mạng, `createMomoUrl` tự fallback trả URL `/payment/mock?...` kể cả ở `NODE_ENV=production` — nhưng nút xác nhận trên trang mock lại bị chặn `403`, tạo ngõ cụt cho khách hàng. | Ở `NODE_ENV=production`, trả lỗi `503` thay vì redirect sang `/payment/mock`; nếu chưa ký hợp đồng MoMo thật thì ẩn tùy chọn MoMo trên Checkout UI. |
| **HIGH** | `nginx/nginx.conf:25,28,74,79` | 1) `client_max_body_size 25m` đủ cho 1 file 20MB nhưng gây lỗi **`413`** nếu khách tải lên 2–5 file cùng lúc (Ticket Multer cho 5×20MB = 100MB; Warranty Multer cho 5×10MB = 50MB).<br>2) `limit_req` HTTPS là `10r/s burst=20` (chặt hơn nhiều bản HTTP `50r/s burst=100`), dễ trả `503` giả dưới IP NAT chung.<br>3) Hardcode `Connection 'upgrade'` cho toàn bộ `/api`. | Nâng `client_max_body_size` lên `105m` (hoặc giới hạn tổng multipart của Multer ≤ 20MB); điều chỉnh rate-limit API thành `rate=30r/s burst=60` kèm `limit_req_status 429;`; dùng `map $http_upgrade $connection_upgrade`. |
| **HIGH** | `docker-compose.prod.yml:25-39` | `phpmyadmin` (`:latest`, chưa khóa phiên bản) tự khởi chạy mặc định trong stack Production. Dù đã bind `127.0.0.1:8080:80` (an toàn không lộ ra `0.0.0.0`), vẫn tốn RAM và tăng bề mặt tấn công cục bộ. | Gắn `profiles: ["debug"]` cho `phpmyadmin` để không chạy mặc định khi gõ `docker compose -f docker-compose.prod.yml up -d`. |
| **MEDIUM** | `.dockerignore:1-12`<br>`services/ai-service/.dockerignore:1-9`<br>Git tracked binaries | Root `.dockerignore` thiếu `**/.env.*`, `backups/`, `data/`, `uploads/`, `logs/`, `docs/`, `e2e/`, `*.docx`, `services/api/src/generated/` ⇒ mỗi lần `docker build` đẩy hàng trăm MB rác và đóng gói ~106MB file `.dll.node*` Windows vào image Linux. `ai-service/.dockerignore` cũng thiếu `.env*`. Git đang theo dõi ~28MB binary ChromaDB mồ côi (`data_level0.bin`), ~106MB Windows Prisma `.tmp*`, và `database/cnm_mk_hb_dump.sql` (1.08MB). | Cập nhật cả 2 file `.dockerignore`; chạy `git rm --cached` loại bỏ `services/ai-service/data_store/chroma_db/`, `services/api/src/generated/`, `database/cnm_mk_hb_dump.sql` khỏi chỉ mục Git. |
| **MEDIUM** | `services/api/Dockerfile:1`<br>`apps/web/Dockerfile:2` | Dockerfile dùng `FROM node:20-alpine` trong khi `.nvmrc` và CI dùng **Node 22**; `api` chạy `npx tsx src/server.ts` trực tiếp (mang toàn bộ `devDependencies` vào production image) và chạy dưới quyền `root`. | Đồng bộ `FROM node:22-alpine`, cân nhắc biên dịch JS/cắt `devDependencies` và chuyển `USER node`. |
| **MEDIUM** | `.github/workflows/ci.yml:41-75` | CI chưa kiểm tra: `npm run lint -w apps/web`, `npm run test:web`, Python `services/ai-service` (`pytest`/`test_rag.py`), và `docker compose config`; dùng `npm install` thay vì `npm ci`. | Bổ sung job `lint-and-test-web`, `test-ai-service` (Python 3.11), `docker-compose-validate` và đổi `npm install` → `npm ci`. |
| **MEDIUM** | `services/api/src/modules/shipments/providers/`<br>`docker-compose.prod.yml:68` | Chỉ có duy nhất `mock-shipping.provider.js` (chưa tích hợp API thật của GHTK/GHN), trong khi `docker-compose.prod.yml:68` mặc định `SHIPPING_PROVIDER:-ghtk`. Ở prod (`SHIPPING_MOCK_MODE=false`), nhân viên bắt buộc nhập thủ công mã vận đơn (`trackingCode`) mới tạo được shipment (nếu để trống trả `503`). | Đặt mặc định `SHIPPING_PROVIDER=manual` trong `docker-compose.prod.yml` cho rõ ràng quy trình nhập mã vận đơn thủ công, hoặc triển khai adapter GHTK/GHN thật ở Phase sau. |
| **LOW** | `apps/web/src/hooks/useAuth.js:85-86`<br>`services/api/src/data/ai-rules-store.json:52,275` | `useAuth.js` còn lưu chuỗi fallback `"customer@cnm.local"` / `"Customer@123"` trong hàm `loginAsDemo` (tuy `LoginPage.jsx` không hiển thị nút Demo). `ai-rules-store.json` có hotline `1900 6868` lệch với `migrate.js` (`1900 8888`) và khai báo model preview `"gemini-3-flash-preview"` trong `prompts`. | Xóa mật khẩu demo khỏi bundle frontend; đồng bộ hotline/địa chỉ showroom & chốt model ổn định (`gemini-2.5-flash`) trong `ai-rules-store.json`. |

---

## 3. CHI TIẾT KẾT QUẢ KIỂM TOÁN 6 HẠNG MỤC

### Hạng mục 1: GitHub Remote, Nhánh & CI/CD (`.github/workflows/ci.yml`)

- **Trạng thái Git thực tế:**
  - Remote: `origin https://github.com/huaminhkhuong/Project-CNM_MK-HB.git`.
  - Nhánh `main` và `develop` cùng trỏ về commit `ec50211` (`test(ci): isolate sandbox VNPay credentials in payment guard tests without .env`), đã đẩy khớp `origin/main` và `origin/develop`, có tag `v1.0-defense-ready`.
  - **Working tree chưa sạch:** `git status -sb` báo `M .nvmrc`. Kiểm tra hex cho thấy `HEAD:.nvmrc` là `efbbbf32320a` (dính UTF-8 BOM), còn máy local là `32320d0a` (`22\r\n`) chưa commit.
  - Còn 3 nhánh tích hợp/feature cũ ở local (`feature/pc-builder-enhancement-and-fixes`, `integrate/pc-builder-rag-sync`, `integrate/pc-builder-upgrade`).
- **Quét rò rỉ bí mật & tệp rác trong `HEAD`:**
  - **Đạt:** Không lọt tệp `.env` thật (`.env`, `services/api/.env`, `apps/web/.env` đều bị ignore); không lọt private key SSL (`nginx/ssl/*.pem` không tracked); `git grep` không phát hiện khóa API thật dạng `AIza...`, `gsk_...`, `sk-...`, `AQ....` (các kết quả khớp chỉ là tên mã chuột Razer trong `data/csv/keyboard_mouse.csv`); `services/api/src/data/ai-rules-store.json` để trống `apiKey` và `providerKeys`.
  - **Lỗi cần dọn:**
    - `.env.production.example` **không được tracked trong Git** (bị chặn bởi `.gitignore:13`); chỉ có `env.production.example` cũ lỗi thời.
    - 10 tệp binary HNSW index của ChromaDB (~28MB: `4177ef8f-.../data_level0.bin` 6.96MB, `84f0d194-.../data_level0.bin` 21.23MB) bị lọt từ commit `ae7ff51` (trong khi `chroma.sqlite3` không còn ở `HEAD`).
    - 5 tệp nhị phân Prisma Windows (~106MB: `query_engine-windows.dll.node` + 4 tệp `.tmp*`) nằm trong `services/api/src/generated/client/`.
    - Tệp dump cũ `database/cnm_mk_hb_dump.sql` (1.08MB, ngày 04/11/2026) có chứa bảng `users` + địa chỉ bị lỗi ký tự (`'n Nghéng BếờPhư'`).
    - Kho ảnh sản phẩm bị trùng lặp ở `data/images/` (7.144 ảnh) và `apps/web/public/data/images/` + `apps/web/public/assets/products/`.
- **Đánh giá `.github/workflows/ci.yml`:**
  - **Cơ chế hiện tại:** Chạy MySQL 8.0 service, `setup-node@v4` theo `.nvmrc`, `npm install`, `prisma:generate`, `prisma:push`, `db:migrate`, `seed:production` (gọi `seed-canonical.js`), `npm run build` (build cả `apps/web`, `services/api`, `packages/shared`), và `npm test -w services/api` (38 tệp kiểm thử API).
  - **Nguy cơ FAIL / khoảng trống CI:**
    1. UTF-8 BOM trong `HEAD:.nvmrc` tiềm ẩn lỗi parse phiên bản Node trên `actions/setup-node@v4`.
    2. `npm run seed:production` không chạy `scripts/seed-product-tags.js`, nên `product_tags` trong CI rỗng (0 dòng) trừ khi test tự seed.
    3. Không có bước chạy `npm run lint -w apps/web`, `npm run test:web` (`calculateBuilderInsights.test.js`), kiểm thử Python `services/ai-service` (`test_rag.py`), hay kiểm tra `docker compose config`.

### Hạng mục 2: Kiến trúc Docker Production (`docker-compose.prod*.yml`, Volumes & Cold-Boot)

- **Kiểm tra cú pháp Compose (chạy lệnh thật):**
  - `docker compose -f docker-compose.prod.yml config --quiet` → **Thành công (`exit=0`)**.
  - `docker compose -f docker-compose.prod.yml -f docker-compose.prod.http.yml config --quiet` → **Thành công (`exit=0`)**.
  - `docker compose -f docker-compose.prod.http.yml config --quiet` (chạy lẻ) → **Thất bại (`exit=1`)** — khẳng định `.http.yml` là file override bắt buộc chạy kèm `-f docker-compose.prod.yml`.
- **Rà soát 6 container:**
  - `mysql` (`cnm_mysql_prod`): Bind `127.0.0.1:3306:3306`, có `healthcheck` (`mysqladmin ping`), volume bền vững `mysql_prod_data:/var/lib/mysql`, `utf8mb4_unicode_ci`. Cảnh báo fallback yếu `${DB_PASSWORD:-password}`.
  - `phpmyadmin` (`cnm_phpmyadmin_prod`): Bind `127.0.0.1:8080:80` (**không mở công khai `0.0.0.0`** — tốt), nhưng vẫn tự bật mặc định ở production với tag `:latest`. Cần đưa vào `profiles: ["debug"]`.
  - `api` (`cnm_api_prod`): Hostname nội bộ đúng (`DB_HOST=mysql`, `AI_SERVICE_URL=http://ai-service:5001`), `depends_on: mysql (service_healthy)`, có `healthcheck` (`/api/health`). **Thiếu `depends_on: ai-service` và thiếu ~20 biến môi trường** (chi tiết ở BLK-01, BLK-02).
  - `ai-service` (`cnm_ai_service_prod`): Thiếu `APP_ENV=production`, thiếu `GROQ_API_KEY`/`LLM_MODEL`/`ALLOWED_ORIGINS`, thiếu `healthcheck` trong compose (Dockerfile chỉ cho `--start-period=10s`), thiếu volume cache ONNX (`/root/.cache`).
  - `web` (`cnm_web_prod`): Phục vụ static dist qua Nginx nội bộ cổng `5173`, `depends_on: api (service_healthy)`, có `healthcheck`. Khuyến nghị build với `VITE_API_BASE_URL=/api` (đường dẫn tương đối) thay vì hardcode domain tuyệt đối để hoạt động mượt trên cả `domain.vn` lẫn `www.domain.vn`.
  - `nginx` (`cnm_nginx_prod`): Mở `80:80`, `443:443`, `depends_on: [api, web]` (chưa dùng `condition: service_healthy`).
- **Kiểm tra Docker Volumes bền vững:**

| Dữ liệu cần bền vững | Đường dẫn code trong container | Khai báo Volume trong `docker-compose.prod.yml` | Đánh giá |
|---|---|---|---|
| MySQL 8.0 Data | `/var/lib/mysql` | `mysql_prod_data:/var/lib/mysql` | ✅ Đạt |
| Ảnh RMA / Ticket / Payment Proof | `/app/services/api/uploads/{payment-proofs,tickets,warranty-requests}` | `./services/api/uploads:/app/services/api/uploads` | ✅ Khớp đường dẫn Multer & `app.ts:25` |
| Ảnh sản phẩm Catalog | `/app/data/images` (`app.ts:111`) | `./data/images:/app/data/images:ro` | ⚠️ Hoạt động, nhưng bị mount lồng bên trong `./services/api/data:/app/data` (tạo thư mục rỗng `services/api/data/images` trên host) |
| `ai-rules-store.json` | `/app/services/api/src/data/ai-rules-store.json` (`ai-rule.service.js:6`) | `./services/api/src/data:/app/services/api/src/data` | ✅ Khớp |
| Chat sessions JSON | `/app/data/chat-sessions.json` (`CHAT_STORAGE_PATH`) | `./services/api/data:/app/data` | ⚠️ Dùng chung thư mục chứa `raw/` & `vectors/`, nên tách volume riêng |
| ChromaDB & RAG Docs | `/app/data_store/{chroma_db,docs}` | `./services/ai-service/data_store:/app/data_store` | ✅ Khớp |
| Cache mô hình ONNX (`all-MiniLM-L6-v2`, 79MB) | `/root/.cache/chroma/onnx_models/` | **KHÔNG CÓ** | ❌ Thiếu — tải lại 79MB mỗi khi recreate container |

- **Mô phỏng triển khai trên VPS trắng tinh (Volume MySQL rỗng):**
  1. `services/api/docker-entrypoint.sh` chạy `node scripts/migrate.js` rồi `exec npx tsx src/server.ts`.
  2. `migrate.js:116-141` phát hiện chưa có bảng `users`/`orders`/`order_items` ⇒ chạy `npx prisma db push --skip-generate` ⇒ **tạo đủ 40 bảng** khớp `schema.prisma` (kiểu `WarrantyRequest.id` là `BIGINT` có dấu, khớp hoàn toàn với `ALTER TABLE ... MODIFY COLUMN request_id BIGINT` ở `migrate.js:408,418,428` nên không lỗi khóa ngoại).
  3. `migrate.js:440-452` nạp 14 bản ghi `system_settings` (với mặc định `sandbox`/`mock` và STK cá nhân `8686868991`) và `ensureEssentialSeedData` chỉ seed bảng `coupons`.
  4. **KẾT LUẬN COLD-BOOT:** API khởi động được nhưng **KHÔNG sẵn sàng kinh doanh**: bảng `roles` có **0 dòng** khiến `POST /api/auth/register` nổ lỗi **500 `Role CUSTOMER not found`** (`user.repository.ts:17`), chưa có tài khoản `ADMIN`, chưa có sản phẩm/danh mục/quy tắc tương thích/tags. Ngoài ra `seed-canonical.js` chỉ nạp ~300 SP từ bộ `raw` và **không chạy `scripts/seed-product-tags.js`**. Do đó trên VPS thật **bắt buộc nạp bản dump sạch Production (`pcmall_production_clean.sql`)**.

### Hạng mục 3: Hardcode `localhost` & Đối chiếu Biến môi trường

- **Kết quả quét toàn repo (`localhost`, `127.0.0.1`, `:4000`, `:5173`, `:5001`, `:3307`, `http://`):**
  - `apps/web/src/`: **Không có lỗi gãy Production** (`http.js`, `order-events.service.js`, `aiStreamClient.js` dùng `VITE_API_BASE_URL || "/api"`; `socket.service.js:12` dùng `window.location.origin`; `ticketTech.js:128-135` tự động viết lại link `localhost/uploads/` cũ sang `window.location.origin`). Chỉ còn chuỗi hiển thị tĩnh `:4000` ở `AdminSystemPage.jsx:359` và fallback demo credentials ở `useAuth.js:85-86`.
  - `services/api/src/`:
    - **Lỗi nghiêm trọng:** `vnpay.ts:70`, `momo.ts:49`, `payments.service.js:41`, `env.ts:155-156` rơi về `http://localhost:4000` vì `docker-compose.prod.yml` không truyền `BACKEND_URL` (và dính lỗi `/api/api/` nếu truyền `API_BASE_URL` có đuôi `/api`).
    - **Chấp nhận được (chỉ là fallback khi thiếu env hoặc log dev):** `app.ts:53,63`, `env.ts:19,64,92,157`, `rag-client.service.ts:19`, `admin-system.service.js:241`, `orders.controller.ts:720,788,1210`, `email-*.ts`, `server.ts:21-22`.
    - **Lưu ý Swagger:** `swagger.ts:16` hardcode `http://localhost:4000` (nhưng phải tắt hoàn toàn Swagger ở Production).
  - `services/ai-service/`: `main.py:138` fallback CORS về `localhost:4000/5173` khi không có `ALLOWED_ORIGINS` (nên truyền `ALLOWED_ORIGINS` cho đồng bộ).
- **Đối chiếu `.env.production.example` với toàn bộ 42 biến `process.env.*` (API), 6 biến `import.meta.env.*` (Web) và 12 biến `os.environ` (AI Service):**
  - **Biến bị thiếu trong `.env.production.example`:** `BACKEND_URL`, `DB_APP_USER`, `AI_SERVICE_URL`, `AI_SERVICE_INTERNAL_KEY`, `AI_CONFIG_ENCRYPTION_KEY`, `APP_ENV`, `SEPAY_WEBHOOK_API_KEY`, `SEPAY_API_TOKEN`, `SEPAY_API_URL`, `SEPAY_SYNC_INTERVAL_MS`, `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER`, `SEPAY_ACCOUNT_NAME`, `SEPAY_TRANSFER_PREFIX`, `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`, `MOMO_API_URL`, `ENABLE_MOCK_GOOGLE_AUTH`, `LLM_FALLBACK_PROVIDER`, `LLM_FALLBACK_MODEL`, `DEEPSEEK_API_KEY`, `GEMINI_MODEL`, `EMBEDDING_PROVIDER`, `AI_RAG_EMBEDDING_MODEL`, `AI_ALLOWED_ORIGINS`, `SENTRY_DSN`.
  - **Ghi chú về `CORS_ORIGIN`:** Mã nguồn thực tế dùng `ALLOWED_ORIGINS` + `FRONTEND_URL` (`app.ts:45-52`, `main.py:134`), không đọc `CORS_ORIGIN` (chỉ còn bình luận cũ ở `nginx.conf:87`).
  - **Kiểm tra chế độ Mock ở `NODE_ENV=production`:**
    - `PAYMENT_MOCK_MODE`: Được khóa cứng `false` trong `payment-mode.service.js:72-74` — an toàn trên cả `/api/payments/:id/callback` và `/api/orders/:id/mock-pay` (nhưng `createMomoUrl` cần bỏ nhánh catch fallback sang `/payment/mock`).
    - `ENABLE_MOCK_GOOGLE_AUTH`: Được khóa cứng `403` trong `auth.controller.ts:224` — an toàn.
    - `SHIPPING_MOCK_MODE`: Đã chặn tự sinh mã vận đơn giả khi `false` ở `mock-shipping.provider.js:17-23` — an toàn.

### Hạng mục 4: Reverse Proxy Nginx, HTTPS, WebSocket & SSE

- **Định tuyến (`nginx/nginx.conf` & `nginx/nginx.http.conf`):**
  - `/api` → `api:4000` (⚠️ cần đổi thành `/api/` hoặc chặn `/api-docs`, `/api/docs`).
  - `/socket.io/` → `api:4000/socket.io/` với `Upgrade`/`Connection "upgrade"`, `proxy_read_timeout 86400s`, `proxy_send_timeout 86400s` → **Đạt chuẩn WebSocket**.
  - `/uploads/` và `/data/images/` → `location ^~` chuyển tiếp về `api:4000`, phía Express áp đặt `X-Content-Type-Options: nosniff`, `CSP: default-src 'none'; sandbox` và buộc tải xuống (`Content-Disposition: attachment`) với tệp ngoài danh sách ảnh/video an toàn (`app.ts:93-107`) → **Rất tốt**.
  - `/health` → `api:4000/api/health` mở trên cả cổng 80 (tránh redirect 301 khi Docker healthcheck) và 443 → **Tốt**.
  - `/` → `web:5173` với `apps/web/nginx.conf:15-17` cấu hình `try_files $uri $uri/ /index.html;` + `Cache-Control: immutable` 1 năm cho JS/CSS/ảnh → **SPA fallback đạt chuẩn**.
- **SSE & Upload & Bảo mật:**
  - `proxy_buffering off;` và `proxy_read_timeout 300s;` đã bật trong `location /api` (`nginx.conf:85-86`). Cả `/api/orders/events` (`order-events.js:18-28`, có ping 25s) và AI Streaming (`pc-builder.controller.ts:84-87,126-129,158-161`) đều gửi `Content-Type: text/event-stream` và `X-Accel-Buffering: no` → **Đạt chuẩn SSE**.
  - `client_max_body_size 25m` đủ cho 1 tệp 20MB, nhưng **không đủ** khi khách gửi tối đa 5 tệp × 20MB = 100MB trên Ticket (`tickets.route.ts:55-56`) hoặc 5 × 10MB = 50MB trên RMA (`warranties.route.ts:52`).
  - Header bảo mật ở `nginx.conf:67-70` đầy đủ (`HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection`); TLS 1.2 & 1.3. Đường dẫn chứng chỉ `/etc/nginx/ssl/fullchain.pem` & `privkey.pem` yêu cầu cấp thật bằng Certbot và bổ sung ngoại lệ `/.well-known/acme-challenge/` ở block cổng 80. `[CẦN THAO TÁC TRÊN SERVER THẬT]`

### Hạng mục 5: An toàn Dữ liệu, Tài khoản & Tích hợp Bên thứ 3

- **Kiểm kê trực tiếp CSDL (`backups/pcmall_defense_clean.sql` & MySQL live `127.0.0.1:3307/cnm_mk_hb` — số liệu khớp 100%):**
  - Tổng cấu trúc: **40 bảng**, **1.356 sản phẩm**, **1.357 SKU**, **10 tags**, **4.030 `product_tags`**, **46 `compatibility_rules`**.
  - **Tài khoản (`users`: 139 dòng):**
    - **4 tài khoản mặc định BẮT BUỘC đổi mật khẩu / vô hiệu hóa tài khoản demo:** `admin@cnm.local` (`ADMIN`, `Admin@123`), `sales@cnm.local` (`SALES_STAFF`, `Sales@123`), `tech1@cnm.local` (`TECH_STAFF`, `Tech@123`), `customer@cnm.local` (`CUSTOMER`, `Customer@123`).
    - **3 tài khoản cá nhân/thử nghiệm:** `#45 khuong.minh@example.com` (mật khẩu plaintext `google-mock-password-h3at0kf8`), `#151 khuongminhhua11062004@gmail.com`, `#198 customer@pcmall.vn` (`Nguyen Van Test`).
    - **132 tài khoản test tự động cần xóa sạch (95% tổng user):** gồm **23 user có `role_id IS NULL`** (`coupon-tester@example.com`, `serial-tester@example.com`, `notif-tester@example.com` và 20 user `non-buyer-*@pcmall.test`), 102 user `blacklist_test_*@example.com`, và 10 user test khác (`timeout_user_test@pcmall.test`, `tester.pro@gmail.com`, `test_schema_unif_*`, `test1793*@example.com`).
  - **Đơn hàng, Thanh toán, Voucher & Cấu hình hệ thống:**
    - **457 đơn hàng test** (136 CANCELED COD, 152 CANCELED/EXPIRED VNPay, 88 PENDING COD, 70 CANCELED/EXPIRED MoMo, 11 đơn demo khác) + **8 thanh toán test** + **348 audit_logs** + **6 tickets** + **2 warranty_requests** + **1 warranty**.
    - **10 coupons:** 5 mã chuẩn (`WELCOMEPC`, `BUILDPC1TR`, `VRAMPRO`, `RAMSUPER`, `FREESHIP50`), 4 mã test trùng (`SALE0537/2932/9974/4993` hết hạn 28/11/2026) và **1 mã lỗi font UTF-8** (`#10 PCMALL50K`: `Giáº£m 50K cho Ä‘Æ¡n tá»« 500K`).
    - **`system_settings`:** Đang là `online_payment_mode='sandbox'`, `shipping_mode='mock'`, `support_email='support@pcmall.local'`, STK cá nhân `Sacombank / 0356565991 / HUA MINH KHUONG`.
  - **Khuyến nghị dứt khoát:** **PHẢI tách riêng bản dump "Sạch cho Production" (`backups/pcmall_production_clean.sql`)** — giữ nguyên toàn bộ danh mục sản phẩm/SKU/thuộc tính/tags/luật tương thích/5 voucher chuẩn, xóa trắng toàn bộ 132+ user rác, 457 đơn test, 8 payment test, ticket/RMA/audit test, sửa font hoặc xóa coupon `#10`, cập nhật `system_settings` sang `live` và đổi mật khẩu mạnh cho Admin/Staff. Giữ nguyên `pcmall_defense_clean.sql` chỉ để phục vụ bảo vệ đồ án.
- **Trạng thái Tích hợp Bên thứ 3:**
  - **SePay Auto-VietQR:** Endpoint `POST https://<domain>/api/payments/sepay/webhook` đã có timing-safe API Key verification, row-locking `FOR UPDATE`, chống trùng lặp giao dịch (`sepay_id` / `referenceCode`), cộng thêm worker đối soát kéo (`sepay-sync.worker.ts`). Bị chặn bởi BLK-02. `[CẦN THAO TÁC TRÊN SERVER THẬT]`: Khai báo Webhook URL HTTPS + API Key trên cổng `my.sepay.vn` và chuyển thử 2.000đ kiểm tra duyệt đơn tự động.
  - **VNPay:** Endpoint `GET https://<domain>/api/orders/vnpay/return` và `GET https://<domain>/api/orders/vnpay/ipn` đã xác minh chữ ký HMAC-SHA512 timing-safe, khớp số tiền và idempotency. Bị chặn bởi BLK-01 và URL sandbox ở `.env.production.example`. `[CẦN THAO TÁC TRÊN SERVER THẬT]`: Ký hợp đồng Merchant Production VNPay (chuyển sang `https://pay.vnpayment.vn/vpcpay.html`), đăng ký IPN URL thật và whitelist IP server nếu VNPay yêu cầu.
  - **MoMo:** Endpoint `POST https://<domain>/api/orders/momo/ipn`. Bị chặn bởi BLK-01, BLK-02 và fallback mock UX. `[CẦN THAO TÁC TRÊN SERVER THẬT]`: Đăng ký tài khoản Business MoMo (`https://payment.momo.vn/v2/gateway/api/create`) hoặc tắt phương thức MoMo nếu chỉ chạy COD + SePay VietQR + VNPay.
  - **SMTP Email:** Bị chặn bởi BLK-02; cần gỡ `rejectUnauthorized: false`. `[CẦN THAO TÁC TRÊN SERVER THẬT]`: Kiểm tra VPS có bị nhà cung cấp chặn cổng outbound 465/587 hay không; cấu hình Gmail App Password 16 ký tự (giới hạn ~500 thư/ngày) hoặc chuyển sang SMTP chuyên dụng (Amazon SES / Resend / Brevo) kèm bản ghi DNS SPF/DKIM/DMARC.
  - **Gemini & Groq API Keys:** Bị chặn failover Groq bởi BLK-02. `[CẦN THAO TÁC TRÊN SERVER THẬT]`: Bật Billing/Tier trả phí cho Gemini API Key (tránh giới hạn Free Tier 15 RPM khi có nhiều người dùng đồng thời) + cấp Groq API Key dự phòng + thiết lập hạn mức chi tiêu tháng.
  - **Swagger `/api-docs` & `/api/docs`:** Hiện đang **mở công khai ở Production** (BLK-03) — phải khóa ngay.

### Hạng mục 6: Khả năng Đóng gói (Build Readiness)

- **`apps/web/Dockerfile`:** Multi-stage (`node:20-alpine` → `nginx:alpine`), `COPY apps/web ./apps/web` đã bao gồm toàn bộ các tệp mới như `AdminCouponsPage.jsx`; chạy `npm ci --workspace apps/web` và `npm run build -w apps/web`. Lưu ý: nên nâng lên `node:22-alpine` đồng bộ `.nvmrc`.
- **`services/api/Dockerfile`:** `node:20-alpine` + `tini` làm PID 1 (xử lý SIGTERM chuẩn), `COPY services/api ./services/api` đã bao gồm `scripts/seed-product-tags.js`, `src/modules/orders/shipping-fee.service.js`, `scripts/migrate.js`, `prisma/`. **Bất cập:** lệch phiên bản Node 20 vs 22; chạy `npx tsx` thay vì build JS; chạy user `root`; bị root `.dockerignore` yếu làm gửi hàng trăm MB (`data/`, `backups/`, `BaoCao_KLTN_NDH88_HK1.docx` 15.8MB, 106MB `.dll.node*` Windows) vào build context và copy thừa `.dll.node*` vào image.
- **`services/ai-service/Dockerfile`:** `python:3.11-slim`, cài `requirements.txt` đủ 11 thư viện, `COPY . .` bao gồm `main.py` (có warmup ONNX), `src/data/indexer.py`, `src/data/document_processor.py`. `services/ai-service/.dockerignore` đã loại `.venv/`, `data_store/chroma_db/`, `__pycache__/`, **nhưng thiếu `.env` và `.env.*`** (nguy cơ lọt secret nếu dev tạo `.env` trong thư mục này trước khi build); `HEALTHCHECK --start-period=10s` quá ngắn cho warmup ONNX 79MB.

---

## 4. BẢNG KIỂM BIẾN MÔI TRƯỜNG `.env.production` HOÀN CHỈNH

> **Quy tắc vận hành:** Tạo tệp `.env` trực tiếp trên VPS với quyền `chmod 600 .env`, **tuyệt đối không commit lên Git**. Mọi mật khẩu DB trong `DB_PASSWORD` nên dùng chuỗi ngẫu nhiên **chỉ gồm chữ và số (`A-Za-z0-9`, dài ≥ 24 ký tự)** để tránh lỗi parse URL khi nội suy vào `DATABASE_URL`.

### Bảng phân nhóm toàn bộ biến môi trường Production

| Nhóm | Tên biến | Bắt buộc | Container dùng | Giá trị chuẩn Production / Ghi chú `[CẦN THAO TÁC TRÊN SERVER THẬT]` |
|---|---|:---:|---|---|
| **Core** | `NODE_ENV` | ✅ | `api`, `ai-service` | `production` |
| **Core** | `APP_ENV` | ✅ | `ai-service` | `production` *(bắt buộc để bật khóa `AI_SERVICE_INTERNAL_KEY`)* |
| **Core** | `PORT` | ✅ | `api` | `4000` |
| **Database** | `DB_HOST` | ✅ | `api` | `mysql` *(tên service nội bộ trong Docker network `cnm_network`)* |
| **Database** | `DB_PORT` | ✅ | `api` | `3306` |
| **Database** | `DB_NAME` | ✅ | `mysql`, `api` | `cnm_mk_hb` |
| **Database** | `DB_USER` | ✅ | `api` | `cnm_user` *(khuyến nghị hạn chế dùng `root` cho app)* hoặc `root` |
| **Database** | `DB_APP_USER` | ✅ | `mysql` | `cnm_user` *(khớp `docker-compose.prod.yml:10`)* |
| **Database** | `DB_PASSWORD` | ✅ | `mysql`, `api` | Sinh ngẫu nhiên ≥ 24 ký tự `[A-Za-z0-9]` (`openssl rand -hex 24`) |
| **Database** | `DATABASE_URL` | ✅ | `api` | `mysql://<DB_USER>:<DB_PASSWORD>@mysql:3306/cnm_mk_hb` |
| **Auth & Security** | `JWT_ACCESS_SECRET` | ✅ | `api` | Sinh mới ngẫu nhiên ≥ 48 ký tự (`openssl rand -hex 32`) — **CẤM dùng lại chuỗi trong file example** |
| **Auth & Security** | `JWT_REFRESH_SECRET` | ✅ | `api` | Sinh mới ngẫu nhiên ≥ 48 ký tự khác hoàn toàn `JWT_ACCESS_SECRET` |
| **Auth & Security** | `JWT_ACCESS_EXPIRES_IN` | Khuyến nghị | `api` | `15m` |
| **Auth & Security** | `JWT_REFRESH_EXPIRES_IN` | Khuyến nghị | `api` | `7d` |
| **Auth & Security** | `AI_SERVICE_INTERNAL_KEY` | ✅ | `api`, `ai-service` | Sinh ngẫu nhiên ≥ 32 ký tự (`openssl rand -hex 32`) — chia sẻ nội bộ giữa `api` và `ai-service` |
| **Auth & Security** | `AI_CONFIG_ENCRYPTION_KEY` | ✅ | `api` | Sinh ngẫu nhiên ≥ 32 ký tự (ổn định độc lập với JWT secret để giải mã key lưu trong `ai-rules-store.json`) |
| **Auth & Security** | `ENABLE_MOCK_GOOGLE_AUTH` | ✅ | `api` | `false` *(đã hard-lock ở prod, vẫn khai báo rõ ràng)* |
| **Domain / CORS** | `FRONTEND_URL` | ✅ | `api` | `https://yourdomain.vn` *(không có `/` ở cuối)* |
| **Domain / CORS** | `BACKEND_URL` | ✅ | `api` | `https://yourdomain.vn` *(origin công khai KHÔNG kèm `/api` — dùng cho VNPay Return & MoMo IPN)* |
| **Domain / CORS** | `API_BASE_URL` | ✅ | `web` (build arg) | `/api` *(khuyến nghị đường dẫn tương đối qua Nginx; tránh hardcode domain để cả `www.` và root domain cùng chạy)* |
| **Domain / CORS** | `ALLOWED_ORIGINS` | ✅ | `api`, `ai-service` | `https://yourdomain.vn,https://www.yourdomain.vn` |
| **AI & RAG** | `AI_SERVICE_URL` | ✅ | `api` | `http://ai-service:5001` |
| **AI & RAG** | `LLM_PROVIDER` | ✅ | `api` | `gemini` |
| **AI & RAG** | `LLM_MODEL` | ✅ | `api`, `ai-service` | `gemini-2.5-flash` |
| **AI & RAG** | `GEMINI_API_KEY` | ✅ | `api`, `ai-service` | Key Google AI Studio thật có Billing `[CẦN THAO TÁC TRÊN SERVER THẬT]` |
| **AI & RAG** | `LLM_API_KEY` | ✅ | `api`, `ai-service` | Trùng với `GEMINI_API_KEY` |
| **AI & RAG** | `LLM_FALLBACK_PROVIDER` | Khuyến nghị | `api` | `groq` |
| **AI & RAG** | `LLM_FALLBACK_MODEL` | Khuyến nghị | `api` | `llama-3.3-70b-versatile` |
| **AI & RAG** | `GROQ_API_KEY` | Khuyến nghị | `api` | Key Groq Console thật (`gsk_...`) để failover khi Gemini quá tải/429 |
| **AI & RAG** | `OPENAI_API_KEY` | Tùy chọn | `api` | Để trống nếu không dùng OpenAI |
| **AI & RAG** | `LLM_TEMPERATURE` | Tùy chọn | `api` | `0.4` |
| **AI & RAG** | `LLM_MAX_TOKENS` | Tùy chọn | `api` | `4096` |
| **AI & RAG** | `EMBEDDING_PROVIDER` | Tùy chọn | `ai-service` | `gemini` *(tự fallback ONNX Local khi lỗi mạng)* |
| **AI & RAG** | `AI_RAG_EMBEDDING_MODEL` | Tùy chọn | `ai-service` | `models/gemini-embedding-001` |
| **Thanh toán** | `PAYMENT_MOCK_MODE` | ✅ | `api` | `false` |
| **Thanh toán** | `PAYMENT_TIMEOUT_MINUTES` | ✅ | `api` | `30` |
| **Thanh toán (VNPay)** | `VNPAY_TMN_CODE` | ✅ *(nếu bật VNPay)* | `api` | Mã Website Merchant thật do VNPay cấp `[CẦN THAO TÁC TRÊN SERVER THẬT]` |
| **Thanh toán (VNPay)** | `VNPAY_HASH_SECRET` | ✅ *(nếu bật VNPay)* | `api` | Chuỗi bí mật tạo checksum HMAC-SHA512 thật do VNPay cấp |
| **Thanh toán (VNPay)** | `VNPAY_URL` | ✅ *(nếu bật VNPay)* | `api` | `https://pay.vnpayment.vn/vpcpay.html` *(URL Live; chỉ dùng sandbox khi UAT)* |
| **Thanh toán (SePay)** | `SEPAY_WEBHOOK_API_KEY` | ✅ *(nếu bật VietQR)* | `api` | Khóa bí mật Webhook khớp chính xác với cổng `my.sepay.vn` `[CẦN THAO TÁC TRÊN SERVER THẬT]` |
| **Thanh toán (SePay)** | `SEPAY_API_TOKEN` | Khuyến nghị | `api` | API Token từ `my.sepay.vn` cho worker đối soát dự phòng |
| **Thanh toán (SePay)** | `SEPAY_API_URL` | Tùy chọn | `api` | `https://my.sepay.vn/userapi/transactions/list` |
| **Thanh toán (SePay)** | `SEPAY_SYNC_INTERVAL_MS` | Tùy chọn | `api` | `10000` *(10 giây khi có đơn chờ)* |
| **Thanh toán (SePay)** | `SEPAY_BANK_CODE` | ✅ *(nếu bật VietQR)* | `api` | Mã ngân hàng (VD: `TCB`, `STB`, `VCB`, `MB`) |
| **Thanh toán (SePay)** | `SEPAY_ACCOUNT_NUMBER` | ✅ *(nếu bật VietQR)* | `api` | Số tài khoản ngân hàng doanh nghiệp/cửa hàng nhận tiền |
| **Thanh toán (SePay)** | `SEPAY_ACCOUNT_NAME` | ✅ *(nếu bật VietQR)* | `api` | Tên chủ tài khoản không dấu viết hoa |
| **Thanh toán (SePay)** | `SEPAY_TRANSFER_PREFIX` | ✅ *(nếu bật VietQR)* | `api` | `PCMALL` |
| **Thanh toán (MoMo)** | `MOMO_PARTNER_CODE` / `MOMO_ACCESS_KEY` / `MOMO_SECRET_KEY` / `MOMO_API_URL` | Tùy chọn | `api` | Điền bộ Live `https://payment.momo.vn/v2/gateway/api/create` nếu có hợp đồng Business; nếu không thì ẩn MoMo trên UI |
| **Mail (SMTP)** | `MAIL_USER` | ✅ | `api` | Email gửi thông báo thật (VD: `no-reply@yourdomain.vn` hoặc Gmail Workspace) |
| **Mail (SMTP)** | `MAIL_PASS` | ✅ | `api` | Gmail App Password 16 ký tự (hoặc SMTP password) `[CẦN THAO TÁC TRÊN SERVER THẬT]` |
| **Mail (SMTP)** | `MAIL_FROM` | ✅ | `api` | `"PC Mall" <no-reply@yourdomain.vn>` |
| **Vận chuyển** | `SHIPPING_MOCK_MODE` | ✅ | `api` | `false` |
| **Vận chuyển** | `SHIPPING_PROVIDER` | ✅ | `api` | `manual` *(nhân viên nhập mã vận đơn thật sau khi tạo đơn trên GHTK/GHN)* |
| **Giám sát** | `SENTRY_DSN` | Tùy chọn | `api` | DSN Sentry để gom log crash Production (`services/api/src/utils/logger.ts`) |

---

## 5. KỊCH BẢN TRIỂN KHAI 10 BƯỚC CHUẨN TRÊN VPS (DEPLOY RUNBOOK)

> **Điều kiện tiên quyết (Gate):** Chỉ chạy Runbook sau khi đã xử lý toàn bộ 10 mục `[BLOCKER]` ở Mục 2 và push tag mới lên GitHub. Khuyến nghị cấu hình VPS tối thiểu: **Ubuntu 22.04/24.04 LTS, 2 vCPU, 4GB RAM + 4GB Swap, 40GB SSD NVMe**.

### Bước 1: Chuẩn bị VPS, Swap, Tường lửa UFW & Bảo mật SSH `[CẦN THAO TÁC TRÊN SERVER THẬT]`
```bash
sudo apt update && sudo apt upgrade -y
# Tạo 4GB Swap để đảm bảo dư địa RAM cho MySQL + Node + FastAPI/ONNX
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Cấu hình UFW: CHỈ mở SSH (22), HTTP (80), HTTPS (443) — khóa cứng 3306, 4000, 5001, 5173, 8080
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo ufw status verbose
```

### Bước 2: Cài đặt Docker Engine, Docker Compose v2 & Certbot `[CẦN THAO TÁC TRÊN SERVER THẬT]`
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
sudo apt install -y certbot git curl jq
docker --version && docker compose version
```

### Bước 3: Trỏ DNS tên miền & xác minh phân giải `[CẦN THAO TÁC TRÊN SERVER THẬT]`
- Tạo 2 bản ghi DNS loại **A** trỏ `@` (`yourdomain.vn`) và `www` (`www.yourdomain.vn`) về địa chỉ IPv4 public của VPS (TTL 300s).
- Kiểm tra trên VPS:
```bash
dig +short yourdomain.vn A
dig +short www.yourdomain.vn A
```

### Bước 4: Clone mã nguồn đã đóng băng (sau khi vá Blocker) `[CẦN THAO TÁC TRÊN SERVER THẬT]`
```bash
sudo mkdir -p /opt/pcmall && sudo chown -R $USER:$USER /opt/pcmall
git clone --branch main --single-branch https://github.com/huaminhkhuong/Project-CNM_MK-HB.git /opt/pcmall
cd /opt/pcmall
git checkout <tag-prod-ready>
mkdir -p logs/nginx nginx/ssl services/api/uploads/payment-proofs services/api/uploads/tickets services/api/uploads/warranty-requests services/ai-service/data_store/docs
```

### Bước 5: Tạo và bảo mật tệp `.env` Production `[CẦN THAO TÁC TRÊN SERVER THẬT]`
```bash
cp .env.production.example .env
# Sinh tự động các chuỗi bí mật mới (KHÔNG tái sử dụng secret từ Git)
echo "DB_PASSWORD=$(openssl rand -hex 20)"
echo "JWT_ACCESS_SECRET=$(openssl rand -hex 32)"
echo "JWT_REFRESH_SECRET=$(openssl rand -hex 32)"
echo "AI_SERVICE_INTERNAL_KEY=$(openssl rand -hex 32)"
echo "AI_CONFIG_ENCRYPTION_KEY=$(openssl rand -hex 32)"

nano .env   # Điền đầy đủ domain, DB_PASSWORD, DATABASE_URL, JWT, AI, VNPay/SePay, SMTP theo Bảng Mục 4
chmod 600 .env
docker compose -f docker-compose.prod.yml config --quiet && echo "✅ Compose config OK"
```

### Bước 6: Cấp chứng chỉ SSL Let's Encrypt & thiết lập tự động gia hạn `[CẦN THAO TÁC TRÊN SERVER THẬT]`
```bash
# Đảm bảo cổng 80 đang trống trước khi chạy certbot standalone lần đầu
sudo certbot certonly --standalone -d yourdomain.vn -d www.yourdomain.vn \
  --non-interactive --agree-tos -m admin@yourdomain.vn

sudo cp /etc/letsencrypt/live/yourdomain.vn/fullchain.pem /opt/pcmall/nginx/ssl/fullchain.pem
sudo cp /etc/letsencrypt/live/yourdomain.vn/privkey.pem /opt/pcmall/nginx/ssl/privkey.pem
sudo chown root:root /opt/pcmall/nginx/ssl/*.pem
sudo chmod 644 /opt/pcmall/nginx/ssl/fullchain.pem
sudo chmod 600 /opt/pcmall/nginx/ssl/privkey.pem

# Thiết lập deploy-hook tự động copy cert & reload Nginx mỗi 60 ngày (cron/systemd timer của certbot)
sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-pcmall-nginx.sh > /dev/null <<'EOF'
#!/bin/sh
cp /etc/letsencrypt/live/yourdomain.vn/fullchain.pem /opt/pcmall/nginx/ssl/fullchain.pem
cp /etc/letsencrypt/live/yourdomain.vn/privkey.pem /opt/pcmall/nginx/ssl/privkey.pem
chmod 644 /opt/pcmall/nginx/ssl/fullchain.pem
chmod 600 /opt/pcmall/nginx/ssl/privkey.pem
docker exec cnm_nginx_prod nginx -s reload
EOF
sudo chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-pcmall-nginx.sh
```

### Bước 7: Build & Khởi chạy toàn bộ Docker Production Stack `[CẦN THAO TÁC TRÊN SERVER THẬT]`
```bash
cd /opt/pcmall
docker compose -f docker-compose.prod.yml up -d --build
# Theo dõi trạng thái healthcheck của các container cho đến khi healthy
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs --tail=80 api ai-service nginx
```

### Bước 8: Nạp cơ sở dữ liệu sạch Production, dọn rác & xoay vòng mật khẩu quản trị `[CẦN THAO TÁC TRÊN SERVER THẬT]`
```bash
# 1. Tải bản dump sạch Production (đã lọc bỏ 132 user rác, 457 đơn test, 8 payment test, sửa coupon #10) lên VPS qua scp
# 2. Import vào container MySQL
source .env
docker exec -i cnm_mysql_prod mysql -uroot -p"$DB_PASSWORD" "$DB_NAME" < /opt/pcmall/backups/pcmall_production_clean.sql

# 3. Chạy lại migrate idempotent và kiểm chứng số liệu 40 bảng + 4.030 product_tags
docker exec cnm_api_prod node scripts/migrate.js
docker exec cnm_mysql_prod mysql -uroot -p"$DB_PASSWORD" "$DB_NAME" -e "
  SELECT (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB_NAME') AS tables_cnt,
         (SELECT COUNT(*) FROM products) AS products_cnt,
         (SELECT COUNT(*) FROM product_tags) AS product_tags_cnt,
         (SELECT COUNT(*) FROM users) AS users_cnt,
         (SELECT COUNT(*) FROM users WHERE role_id IS NULL) AS null_role_users,
         (SELECT COUNT(*) FROM orders) AS orders_cnt;
"

# 4. Cập nhật system_settings sang chế độ Production thật
docker exec cnm_mysql_prod mysql -uroot -p"$DB_PASSWORD" "$DB_NAME" -e "
  UPDATE system_settings SET setting_value = 'live' WHERE setting_key IN ('online_payment_mode', 'shipping_mode');
  UPDATE system_settings SET setting_value = 'support@yourdomain.vn' WHERE setting_key = 'support_email';
"

# 5. Đổi ngay mật khẩu mạnh cho Admin / Sales / Tech (qua API /api/auth/me/password hoặc trang Profile ngay khi đăng nhập)
#    và khóa/xóa tài khoản demo customer@cnm.local
```

### Bước 9: Xác minh AI RAG Vector Index, Webhook bên thứ 3 & Cron Backup hàng ngày `[CẦN THAO TÁC TRÊN SERVER THẬT]`
```bash
# 1. Kiểm tra ai-service đã nạp xong vectors và warmup ONNX thành công
docker exec cnm_ai_service_prod curl -s http://127.0.0.1:5001/health | jq .
# Nếu chroma_vectors_count == 0, kích hoạt reindex qua Admin UI (/admin/ai-config) hoặc gọi nội bộ kèm X-Internal-Key

# 2. Thiết lập lịch sao lưu MySQL tự động lúc 02:00 sáng mỗi ngày (lưu 14 ngày gần nhất)
(crontab -l 2>/dev/null; echo '0 2 * * * cd /opt/pcmall && set -a && . ./.env && set +a && docker exec cnm_mysql_prod mysqldump --single-transaction -uroot -p"$DB_PASSWORD" "$DB_NAME" | gzip > /opt/pcmall/backups/prod-$(date +\%F).sql.gz && find /opt/pcmall/backups/prod-*.sql.gz -mtime +14 -delete') | crontab -
```
- Khai báo trên cổng đối tác:
  - **SePay (`my.sepay.vn`):** Webhook URL = `https://yourdomain.vn/api/payments/sepay/webhook`, Header `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>`.
  - **VNPay Merchant Portal:** IPN URL = `https://yourdomain.vn/api/orders/vnpay/ipn`.

### Bước 10: Chạy 5 lệnh Smoke Test bắt buộc ngay sau khi lên sóng `[CẦN THAO TÁC TRÊN SERVER THẬT]`

```bash
# 1. Kiểm tra HTTPS Redirect (301), HSTS header, SPA Frontend & API Health + độ trễ DB
curl -I http://yourdomain.vn/ | head -n 5
curl -fsS -D - https://yourdomain.vn/api/health | head -n 25

# 2. Kiểm tra Catalog + Faceted Search + Ảnh sản phẩm tĩnh qua Nginx
curl -fsS "https://yourdomain.vn/api/products?limit=5" | jq '{ok: .success, count: (.data.items // .data | length)}'
curl -I -fsS https://yourdomain.vn/data/images/products/cpu/ 2>&1 | head -n 5

# 3. Kiểm tra ĐÓNG CỬA BẢO MẬT: Swagger phải 404, Mock Payment/Google Mock phải 403, AI internal key không lộ
curl -s -o /dev/null -w "Swagger /api-docs HTTP=%{http_code}\n" https://yourdomain.vn/api-docs
curl -s -o /dev/null -w "Swagger /api/docs HTTP=%{http_code}\n" https://yourdomain.vn/api/docs
curl -s -o /dev/null -w "Google Mock HTTP=%{http_code}\n" -X POST -H "Content-Type: application/json" -d '{"email":"x@y.com"}' https://yourdomain.vn/api/auth/google-mock
curl -s -o /dev/null -w "SePay Webhook no-key HTTP=%{http_code}\n" -X POST -H "Content-Type: application/json" -d '{}' https://yourdomain.vn/api/payments/sepay/webhook

# 4. Kiểm tra Socket.IO WebSocket handshake & SSE Streaming headers (không buffering)
curl -fsS "https://yourdomain.vn/socket.io/?EIO=4&transport=polling" | head -c 120 && echo ""
curl -s -I https://yourdomain.vn/api/orders/events | head -n 10

# 5. Kiểm tra cổng mở công khai (chỉ 80 & 443 lộ ra ngoài; 3306, 4000, 5001, 8080 phải bị chặn/loopback) & trạng thái container
ss -tulpn | grep -E ':(80|443|3306|4000|5001|5173|8080)\b'
docker compose -f docker-compose.prod.yml ps
```

**Tiêu chuẩn đạt Smoke Test (Pass Criteria):**
1. HTTP `80` trả `301` sang `https://`; `/api/health` trả `200` với `"status":"ok"` và `"database.connected":true` kèm header `Strict-Transport-Security`.
2. `/api/products` trả danh sách sản phẩm đầy đủ kèm ảnh tải `200 OK` (không lỗi mixed-content `http://`).
3. `/api-docs` & `/api/docs` trả `404`; `/api/auth/google-mock` trả `403`; `/api/payments/sepay/webhook` không key trả `401`.
4. `/socket.io/?EIO=4&transport=polling` trả gói handshake `0{"sid":...}`; thực hiện đặt 1 đơn thử nghiệm SePay 2.000đ + 1 câu chat AI xác nhận SSE stream mượt và email hóa đơn vào hộp thư.
5. `ss -tulpn` xác nhận chỉ cổng `80`/`443` lắng nghe trên `0.0.0.0`/`[::]`; toàn bộ container trạng thái `Up (healthy)`.

