# BÁO CÁO ĐÁNH GIÁ TỔNG THỂ ĐỘ HOÀN THIỆN TOÀN DỰ ÁN — HỆ THỐNG PC MALL
*(Holistic Project Maturity & Dual-Readiness Audit — Vòng 5)*

- **Vai trò đánh giá:** Kiến trúc sư Giải pháp kiêm Giám đốc Kỹ thuật (Principal Architect & SRE Lead)
- **Phạm vi hệ thống:** Monorepo `PC Mall` (`apps/web`, `services/api`, `services/ai-service`, `nginx/`, `docker-compose.prod*.yml`, `.github/workflows/`, `scripts/production/`, `backups/`)
- **Phiên bản kiểm chứng:** Commit `0cfe5b7` — Nhánh `develop` & `main` khớp `origin/main`, `origin/develop` — Tag mới nhất: `v1.3.0-modern-checkout` *(chuỗi phát hành: `v1.0-defense-ready` `ec50211` → `v1.1.0-prod-ready` `3d1ba6e` → `v1.2.0-payment-hardened` `1a46a70` → `v1.3.0-modern-checkout` `0cfe5b7`)*
- **Thời điểm thực hiện:** 30/11/2026
- **Nguyên tắc kiểm toán:** **Tuyệt đối không chỉnh sửa mã nguồn dự án** · 100% nhận định dựa trên đối chiếu trực tiếp `file:dòng`, giải mã nhị phân/hash thực tế và kết quả thô từ lệnh kiểm chứng chạy thật · Mọi hạng mục thiếu hạ tầng VPS/Domain/Credentials thật được gắn rõ nhãn `[CHƯA THỂ KIỂM CHỨNG]`.

---

## 1. BẢNG TỔNG QUAN ĐỘ HOÀN THIỆN (SCORECARD 0–100%) & TIẾN TRÌNH 5 VÒNG KIỂM TOÁN

### 1.1. Bảng điểm tổng hợp theo 6 trụ cột kỹ thuật

| # | Trụ cột đánh giá | Điểm | Thanh mức độ | Trạng thái | Tóm tắt bằng chứng trực tiếp |
|---|---|---:|---|:---:|---|
| 1 | **Kiến trúc, Nghiệp vụ Cốt lõi & Trải nghiệm Sản phẩm** *(E-Commerce EAV, Smart PC Builder, Payment v1.2/v1.3, Serial → e-Warranty → RMA, 4 cổng RBAC)* | **93 / 100** | `█████████░ 93%` | 🟢 **Xuất sắc** | 40 bảng chuẩn hóa, 1.356 SP / 1.357 SKU / 4.030 `product_tags` / 46 `compatibility_rules`; Smart PC Builder 20tr Gaming đạt **3/3 `100/100 READY`**; v1.2/v1.3 bổ sung `FOR UPDATE` VNPay/MoMo, VietQR cộng dồn (`paid_amount`, `received_tx_ids`), `Idempotency-Key`, hoàn tiền muộn, one-page checkout. Trừ nhẹ do Dual ORM (Prisma + `mysql2`) và chưa có adapter ship GHTK/GHN. |
| 2 | **AI Advisor, Hybrid RAG & Độ ổn định Mô hình** *(ChromaDB ONNX, `X-Internal-Key`, Groq Failover, Guardrail)* | **84 / 100** | `████████░░ 84%` | 🟡 **Tốt (cần chỉnh nhẹ)** | Container `:5001` live healthy (`1.212` vectors Local ONNX), khóa `X-Internal-Key` fail-closed (`401` khi thiếu key, `503` khi thiếu env ở prod), có volume `ai_onnx_cache` & `start_period: 90s`. Trừ điểm vì `DEFAULT_PROMPTS` ([ai-rule.service.js:64,72,80](file:///d:/Project%20CNM_MK-HB/services/api/src/modules/ai/ai-rule.service.js#L64-L80)) vẫn hardcode `gemini-3-flash-preview` — **bằng chứng trong log `npm test` bị quota 20 req/ngày Free Tier**; và `docker-compose.prod.yml:140` truyền nhầm biến `LLM_FALLBACK_MODEL` (Groq) vào `ai-service` (Gemini). |
| 3 | **Hạ tầng Docker, Nginx, HTTPS & Đóng gói Production** *(Compose prod/http, Node 22, `.dockerignore`, Certbot ACME, WS/SSE)* | **90 / 100** | `█████████░ 90%` | 🟢 **Đạt chuẩn** | `docker compose config` xanh cho cả bản HTTPS và HTTP override; đã xử lý dứt điểm `BLK-01, 02, 04, 07, 08, 09` và 5/6 `[HIGH]`; nâng `client_max_body_size 105m`, `limit_req 30r/s` + `429`, `map $http_upgrade`, `phpmyadmin` gắn `profiles: ["debug"]` & pin `5.2`, đồng bộ `node:22-alpine`. Trừ nhẹ vì container `api` vẫn chạy `tsx` dưới user `root` và ảnh catalog nhân bản 3 thư mục. |
| 4 | **Bảo mật, An toàn Dữ liệu & Sẵn sàng Bên thứ 3** *(Swagger lock, JWT guard, prod dump sạch, VNPay/SePay/MoMo/SMTP)* | **78 / 100** | `████████░░ 78%` | 🟡 **Khá (còn 2 điểm vá)** | Nhảy vọt từ `42 → 78` nhờ khóa Swagger 2 lớp (`app.ts` + Nginx), chặn JWT secret yếu ở `env.ts:76-90`, gỡ `rejectUnauthorized: false` ở `email.service.ts`, tách sạch `pcmall_production_clean.sql` (0 đơn rác, 0 user `role_id IS NULL`). **Trừ điểm vì:** (1) 3 user trong `pcmall_production_clean.sql` vẫn giữ hash mật khẩu mặc định `Admin@123`/`Sales@123`/`Tech@123` + STK cá nhân; (2) `createVnpayUrl` ([orders.controller.ts:796-811](file:///d:/Project%20CNM_MK-HB/services/api/src/modules/orders/orders.controller.ts#L796-L811)) vẫn fallback `/payment/mock` ở prod khi thiếu key VNPay. |
| 5 | **Kiểm thử Tự động & Chất lượng Mã nguồn** *(API 237 tests, Web tsc/eslint/vitest/build, Python pytest, không hồi quy)* | **88 / 100** | `█████████░ 88%` | 🟢 **Chắc tay** | Đã sửa sạch lỗi crash trắng trang `AdminDashboardPage.jsx:113-117` từ Vòng 3; `services/api` `tsc` 0 lỗi, **`237/237 PASS (0 fail, 0 skip)`** cô lập DB dev `cnm_mk_hb` bất biến 100%; `apps/web` `tsc` 0 lỗi, `eslint src` `0 errors / 141 warnings`, `vitest` `15/15 PASS`, `vite build` PASS (275 modules); Python `pytest` `1/1 PASS`. Trừ nhẹ do unit test FE mỏng (2 file / 15 tests trên 43 trang) và còn 141 ESLint warnings. |
| 6 | **Vệ sinh Git, Vận hành SRE & CI/CD** *(dọn binaries/secrets, `.nvmrc`, scripts prod, monitoring)* | **79 / 100** | `████████░░ 79%` | 🟡 **Khá** | Đã dọn sạch 100% file nhị phân nặng khỏi `HEAD` (`0` hit ChromaDB, Prisma `.dll.node*`, dump cũ, `.pem`/`.key`), `.nvmrc` ở `HEAD` sạch BOM (`32 32 0a`), `.env.production.example` & scripts `prod:*` đồng bộ `DB_*`. Trừ điểm vì `.github/workflows/ci.yml` chưa bổ sung lint/test Web/Python/Compose, thiếu `.gitattributes` khiến working tree Windows báo `M` 8 file LF/CRLF, và `@sentry/node` / metrics / offsite backup chưa cài đặt thật. |
| — | **TỔNG ĐIỂM TRUNG BÌNH (6 TRỤ CỘT)** | **85.3 / 100** | **`█████████░ 85.3%`** | **🟡 READY WITH MINOR FIXES** | **Tăng +26.1 điểm so với Vòng 4 (`59.2 → 85.3`); 8/10 BLOCKER đạt trọn vẹn, 2/10 đạt phần lõi còn điểm chốt vận hành.** |

### 1.2. Biểu đồ tiến triển xuyên suốt 5 vòng kiểm toán

```mermaid
xychart-beta
    title "Tiến trình Độ hoàn thiện PC Mall qua 5 vòng kiểm toán (0-100%)"
    x-axis ["V1: Gốc", "V2: Re-Audit", "V3: Nghiệm thu", "V4: Go-Live Gate", "V5: Tổng thể (Hiện tại)"]
    y-axis "Điểm (%)" 0 --> 100
    bar [55, 74, 89, 59.2, 85.3]
    line [55, 74, 89, 59.2, 85.3]
```

| Vòng kiểm toán | Tài liệu tham chiếu | Góc nhìn chấm điểm | Điểm | Phán quyết | Ghi chú mốc chuyển dịch |
|---|---|---|---:|---|---|
| **Vòng 1** | [AUDIT_GIANG_VIEN_HE_THONG.md](file:///d:/Project%20CNM_MK-HB/docs/AUDIT_GIANG_VIEN_HE_THONG.md) | Học thuật & Chức năng | **55.0%** | 🔴 `NO-GO` | 15 lỗi `P0` nghiêm trọng (bảo mật, tương thích, thanh toán) |
| **Vòng 2** | [RE_AUDIT_SAU_SUA_LOI.md](file:///d:/Project%20CNM_MK-HB/docs/RE_AUDIT_SAU_SUA_LOI.md) | Học thuật & Chức năng | **74.0%** | 🟡 `CHƯA ĐẠT` | 12/29 đạt thật; còn khoảng trống RAG, PC Builder & PII |
| **Vòng 3** | [BAO_CAO_NGHIEM_THU_CUOI_CUNG.md](file:///d:/Project%20CNM_MK-HB/docs/BAO_CAO_NGHIEM_THU_CUOI_CUNG.md) | Nghiệm thu KLTN | **89.0%** | 🟡 `CONDITIONAL GO` | 25/29 đạt thật; phát hiện 1 crash trắng trang `AdminDashboardPage` (đã sửa ở `v1.0-defense-ready`) |
| **Vòng 4** | [GO_LIVE_READINESS_REPORT.md](file:///d:/Project%20CNM_MK-HB/docs/GO_LIVE_READINESS_REPORT.md) | Go-Live Production | **59.2%** | 🔴 `BLOCKED` | Đánh giá hạ tầng Internet thật: 10 `[BLOCKER]` + 6 `[HIGH]` |
| **Vòng 5 (Hiện tại)** | **Báo cáo này** | **Kép: KLTN & Production** | **85.3%** | **🟢 KLTN: GO · 🟡 Prod: READY WITH MINOR FIXES** | Hoàn tất `v1.1.0-prod-ready`, `v1.2.0-payment-hardened`, `v1.3.0-modern-checkout`; 0 hồi quy; còn 3 điểm vá nhỏ (~30–60 phút) trước khi mở public Internet |

---

## 2. KẾT LUẬN KÉP (DUAL VERDICT) & PHÂN TẦNG ĐỘ CHÍN 3 NẤC

### 2.1. Phán quyết kép chính thức

- **Góc độ (A) — Bảo vệ Khóa luận Tốt nghiệp (KLTN):** 🟢 **`GO` (Đạt xuất sắc — 94%)**
  - Toàn bộ 4 dịch vụ live (`MySQL :3307`, `Python AI :5001`, `Express API :4000`, `Vite Web :5173`) đều hoạt động khỏe mạnh. Lỗi regression trắng trang `AdminDashboardPage.jsx:113-117` ở Vòng 3 đã được vá dứt điểm. Smart PC Builder 20tr Gaming giữ vững `3/3` phương án `100/100 READY`, bộ test tự động tăng lên `237/237` (API) + `15/15` (Web) + `1/1` (Python) đều xanh tuyệt đối mà không làm biến đổi 1 dòng nào của DB dev `cnm_mk_hb`. Thêm vào đó, chuỗi nâng cấp `v1.2.0` và `v1.3.0` (VietQR cộng dồn, Idempotency-Key, hoàn tiền muộn, đối soát thanh toán, one-page checkout) tạo lợi thế kỹ thuật vượt trội khi hội đồng hỏi xoáy.
- **Góc độ (B) — Go-Live Production trên VPS thật:** 🟡 **`READY WITH MINOR FIXES` (85.3/100 — Sẵn sàng triển khai ngay sau 3 chỉnh sửa nhỏ ~30–60 phút)**
  - Kiến trúc triển khai Docker + Nginx + bảo mật biên đã thoát hoàn toàn trạng thái `🔴 BLOCKED` của Vòng 4. Tuy nhiên, với tư cách SRE Gatekeeper, **không cấp nhãn `🟢 READY TO DEPLOY` ngay lập tức** vì vẫn còn 3 rủi ro cụ thể ở lớp cấu hình/mã nguồn có thể gây sự cố hoặc lộ quyền ngay phút đầu Go-Live:
    1. 3 tài khoản trong `backups/pcmall_production_clean.sql` vẫn mang hash mật khẩu mặc định công khai (`Admin@123`/`Sales@123`/`Tech@123`) kèm STK cá nhân (`Sacombank / 0356565991 / HUA MINH KHUONG`).
    2. `createVnpayUrl` ([orders.controller.ts:796-811](file:///d:/Project%20CNM_MK-HB/services/api/src/modules/orders/orders.controller.ts#L796-L811)) chưa có production guard `503` giống MoMo: nếu triển khai không có key VNPay, khách bấm VNPay vẫn bị chuyển tới `/payment/mock` (ngõ cụt `403`).
    3. `DEFAULT_PROMPTS` ([ai-rule.service.js:64,72,80](file:///d:/Project%20CNM_MK-HB/services/api/src/modules/ai/ai-rule.service.js#L64-L80)) vẫn hardcode `gemini-3-flash-preview` (bằng chứng thực tế chạm trần 20 req/ngày ngay khi chạy test).

### 2.2. Định vị độ hoàn thiện thẳng thắn theo 3 nấc thực tế

| Nấc đánh giá | Mức độ hoàn thiện | Nhận định Principal Architect |
|---|---:|---|
| **1. Đồ án / Khóa luận Tốt nghiệp (KLTN)** | **94%** | **Vượt chuẩn xuất sắc.** Hiếm có KLTN nào hoàn thiện đồng bộ cả kiến trúc EAV, 46 luật tương thích DB, Hybrid RAG (ChromaDB + BM25 + RRF), Payment State Machine khóa `FOR UPDATE` + Idempotency + VietQR cộng dồn, vòng đời Serial → e-Warranty → RMA 6 bước, Live Chat Socket.IO và 253 unit/integration test xanh 100%. |
| **2. MVP Go-Live bán hàng thực tế quy mô nhỏ (Soft Launch)** *(~50–500 đơn/tháng, 1 showroom, 1 VPS 4 vCPU / 8GB RAM)* | **84%** | **Khả thi thực tế ngay sau 3 bản vá nhỏ + cấu hình VPS/SSL/SePay/SMTP thật.** Quy trình vận chuyển thủ công (`manual` — nhân viên dán mã vận đơn) hoàn toàn phù hợp giai đoạn cửa hàng mới mở; thanh toán SePay Auto-VietQR + COD đủ vận hành doanh thu thật mà chưa cần ký hợp đồng MoMo/VNPay ngay ngày đầu. |
| **3. Production Thương mại quy mô lớn (High-Traffic Scale)** *(nghìn đơn/ngày, đa chi nhánh, nhiều instance API)* | **58%** | **Còn thiếu nhiều mảnh ghép hạ tầng phân tán:** chưa có Redis cho Socket.IO adapter / Token Blacklist / Distributed Rate Limiting (hiện lưu `chat-sessions.json` & `ai-rules-store.json` trên đĩa cục bộ); chưa tích hợp API hãng vận chuyển thật (GHN/GHTK/ViettelPost); chưa tách Dual ORM (Prisma + `mysql2`) và chuẩn hóa 100% TypeScript; chưa đẩy ảnh catalog/uploads lên Object Storage + CDN (S3/Cloudflare R2); thiếu Observability thật (Sentry SDK chưa cài, Prometheus/Grafana, log rotation, offsite backup tự động). |

---

## 3. PHÚC KHẢO 10 `[BLOCKER]` & 6 `[HIGH]` TỪ `GO_LIVE_READINESS_REPORT.md`

### 3.1. Bảng kiểm chứng 10 `[BLOCKER]` (`BLK-01..10`)

| Mã | Trạng thái | Bằng chứng thực tế (`file:dòng` / output trực tiếp) | Nhận xét chất lượng |
|---|:---:|---|---|
| **BLK-01** | 🟢 **ĐẠT THẬT** | [docker-compose.prod.yml:64-65](file:///d:/Project%20CNM_MK-HB/docker-compose.prod.yml#L64-L65) (`BACKEND_URL: ${BACKEND_URL:-${FRONTEND_URL:-https://yourdomain.vn}}`, `API_BASE_URL: ${API_BASE_URL:-/api}`); [vnpay.ts:56-62,88-94](file:///d:/Project%20CNM_MK-HB/services/api/src/utils/vnpay.ts#L56-L94); [momo.ts:49-55,71-77](file:///d:/Project%20CNM_MK-HB/services/api/src/utils/momo.ts#L49-L77); [payments.service.js:23-55,85-88](file:///d:/Project%20CNM_MK-HB/services/api/src/modules/payments/payments.service.js#L23-L55); [env.ts:155-159](file:///d:/Project%20CNM_MK-HB/services/api/src/config/env.ts#L155-L159). | Sửa triệt để ở cả 2 tầng: truyền `BACKEND_URL` từ Compose và có hàm `normalizeBackendOrigin()` chỉ chấp nhận `^https?://` và tự cắt đuôi `/api` ở cả 3 module thanh toán. Loại bỏ hoàn toàn nguy cơ rơi về `localhost:4000` hay dính `/api/api/`. |
| **BLK-02** | 🟢 **ĐẠT THẬT** | [docker-compose.prod.yml:69-111](file:///d:/Project%20CNM_MK-HB/docker-compose.prod.yml#L69-L111) truyền đủ toàn bộ nhóm biến: `SEPAY_*` (8 biến `:77-84`), `MAIL_*` (`:89-91`), `MOMO_*` (`:85-88`), `VNPAY_*` (`:74-76`), `GROQ_API_KEY` & `LLM_FALLBACK_*` (`:102-104`), `AI_CONFIG_ENCRYPTION_KEY` (`:108`), `AI_SERVICE_INTERNAL_KEY` (`:110`), `PAYMENT_TIMEOUT_MINUTES`, `JWT_*_EXPIRES_IN`, `ENABLE_MOCK_GOOGLE_AUTH`, `SENTRY_DSN`. Thêm chốt chặn JWT yếu ở [env.ts:76-90](file:///d:/Project%20CNM_MK-HB/services/api/src/config/env.ts#L76-L90). | Đầy đủ và có thêm lớp phòng thủ cấm khởi động nếu JWT secret ngắn hơn 24 ký tự hoặc còn tiền tố `CHANGE_ME`/`your_`. *(Ghi chú phụ: `SENTRY_DSN` được truyền nhưng `@sentry/node` chưa có trong `package.json`.)* |
| **BLK-03** | 🟢 **ĐẠT THẬT** | [app.ts:44,82-85](file:///d:/Project%20CNM_MK-HB/services/api/src/app.ts#L82-L85) bọc `if (!isProd)` quanh `/api-docs` và `/api/docs`; [nginx.conf:85-90](file:///d:/Project%20CNM_MK-HB/nginx/nginx.conf#L85-L90) & [nginx.http.conf:53-57](file:///d:/Project%20CNM_MK-HB/nginx/nginx.http.conf#L53-L57) chặn cứng `location ~ ^/(api-docs\|api/docs)(/\|$)` trả `404` và đổi `location /api` → `location /api/`. | Khóa 2 lớp (Nginx + Express). Không còn khả năng lộ Swagger UI hay tài khoản mẫu trong `swagger.ts:102-103` ra Internet ở `NODE_ENV=production`. |
| **BLK-04** | 🟢 **ĐẠT THẬT** | [docker-compose.prod.yml:133-134,143-144,149,152-157,206](file:///d:/Project%20CNM_MK-HB/docker-compose.prod.yml#L132-L157) đặt `APP_ENV: production`, `NODE_ENV: production`, `AI_SERVICE_INTERNAL_KEY`, `ALLOWED_ORIGINS`, volume `ai_onnx_cache:/root/.cache`, `healthcheck` `start_period: 90s`; [ai-service/Dockerfile:18-19](file:///d:/Project%20CNM_MK-HB/services/ai-service/Dockerfile#L18-L19); [main.py:16-25](file:///d:/Project%20CNM_MK-HB/services/ai-service/main.py#L16-L25) fail-closed `503`/`401`. Kiểm chứng live `GET :5001/v1/rag/models` không header trả **`HTTP 401`**. | Vá chuẩn SRE. *Lưu ý nhỏ:* dòng `:140` truyền `LLM_FALLBACK_MODEL` (vốn là model Groq `llama-3.3-70b-versatile`) vào `ai-service`, nơi [question_engine.py:255,263](file:///d:/Project%20CNM_MK-HB/services/ai-service/src/generation/question_engine.py#L255-L263) gọi endpoint Google Gemini (sẽ bỏ qua khi 404 vì đã thử `gemini-2.5-flash`/`gemini-2.0-flash` trước đó). |
| **BLK-05** | 🟢 **ĐẠT THẬT** | [.gitignore:15](file:///d:/Project%20CNM_MK-HB/.gitignore#L15) thêm `!.env.production.example`; `git ls-files .env.production.example env.production.example` chỉ trả `.env.production.example` (`env.production.example` đã xóa hẳn); [.env.production.example:35-121](file:///d:/Project%20CNM_MK-HB/.env.production.example#L35-L121) dùng 100% placeholder `CHANGE_ME_*` & `gemini-2.5-flash`; [check-env.js:7-26](file:///d:/Project%20CNM_MK-HB/scripts/production/check-env.js#L7-L26), [create-env.js:72-94](file:///d:/Project%20CNM_MK-HB/scripts/production/create-env.js#L72-L94), [backup-db.sh:12-18](file:///d:/Project%20CNM_MK-HB/scripts/production/backup-db.sh#L12-L18) đồng bộ hoàn toàn bộ biến `DB_*`. | Bộ công cụ quản trị `.env` và backup đã nhất quán. *Điểm có thể siết thêm:* `check-env.js` chưa cảnh báo nếu operator quên đổi `CHANGE_ME_*` ở các biến cổng thanh toán/AI/SMTP tùy chọn. |
| **BLK-06** | 🟡 **NỬA VỜI** | Parse trực tiếp 2 tệp SQL:<br>• `backups/pcmall_defense_clean.sql` (`2,552,825 B`, nguyên vẹn 100%: 40 bảng, 1.356 SP, 1.357 SKU, 4.030 `product_tags`, 139 users / 23 `role_id IS NULL`, 457 orders).<br>• `backups/pcmall_production_clean.sql` (`1,774,517 B`, tạo bởi [build-clean-prod-dump.js](file:///d:/Project%20CNM_MK-HB/scripts/production/build-clean-prod-dump.js) sau v1.2.0): **40 bảng** (đủ cột mới `idempotency_key`, `paid_amount`, `received_tx_ids`), **1.356 SP / 1.357 SKU / 4.030 `product_tags` / 46 `compatibility_rules` / 5 `roles`**, **0 orders / 0 payments / 0 tickets / 0 warranties / 0 audit_logs**, **5 coupons chuẩn UTF-8** (đã xóa `#10` lỗi font & 4 mã `SALE*`), **3 users** (`role_id IS NULL = 0`), `online_payment_mode='live'`, `shipping_mode='manual'`.<br>• **NHƯNG** kiểm chứng `bcryptjs.compareSync` trên 3 hash trong `pcmall_production_clean.sql` xác nhận vẫn khớp **`Admin@123`**, **`Sales@123`**, **`Tech@123`**; `system_settings` vẫn chứa STK cá nhân **`Sacombank / 0356565991 / HUA MINH KHUONG`** và `support@yourdomain.vn`. | Phần làm sạch dữ liệu rác & schema v1.2.0 làm rất kỹ. Chấm `🟡 NỬA VỜI` vì 3 tài khoản quản trị vẫn dùng mật khẩu công khai trong lịch sử Git mà chưa có cờ ép đổi mật khẩu lúc đăng nhập đầu tiên (`must_change_password`) hoặc script CLI xoay mật khẩu + đổi STK ngay trong bước nạp dump trên VPS. |
| **BLK-07** | 🟢 **ĐẠT THẬT** | [services/api/scripts/migrate.js:108-111](file:///d:/Project%20CNM_MK-HB/services/api/scripts/migrate.js#L108-L111) gọi `process.exit(1)` khi `NODE_ENV=production` mất kết nối MySQL; [migrate.js:461-470](file:///d:/Project%20CNM_MK-HB/services/api/scripts/migrate.js#L461-L470) tự seed idempotent đủ 5 core roles (`ADMIN`, `CUSTOMER`, `SALES_STAFF`, `TECH_STAFF`, `STAFF`). | Xử lý triệt để lỗi `500 Role CUSTOMER not found` và lỗi nuốt exception khi cold-boot. *(Lưu ý nhỏ: `DEFAULT_SETTINGS` ở `:14-21` vẫn giữ mặc định `sandbox`/`mock`/STK cá nhân — chỉ áp dụng khi boot DB trắng hoàn toàn không nạp dump sạch.)* |
| **BLK-08** | 🟢 **ĐẠT THẬT** | [nginx/nginx.conf:51-53](file:///d:/Project%20CNM_MK-HB/nginx/nginx.conf#L51-L53) & [nginx.http.conf:48-50](file:///d:/Project%20CNM_MK-HB/nginx/nginx.http.conf#L48-L50) đã thêm `location ^~ /.well-known/acme-challenge/ { root /var/www/certbot; }`; [docker-compose.prod.yml:190,207](file:///d:/Project%20CNM_MK-HB/docker-compose.prod.yml#L190) mount `certbot_www`; [nginx/ssl/README.md:29-30](file:///d:/Project%20CNM_MK-HB/nginx/ssl/README.md#L29-L30) sửa thành `chmod 644 fullchain.pem` và `chmod 600 privkey.pem`. | Cấu hình sẵn sàng cho Let's Encrypt auto-renew và phân quyền private key an toàn. Quy trình cấp chứng chỉ thật gắn `[CHƯA THỂ KIỂM CHỨNG - thiếu VPS/Domain thật]`. |
| **BLK-09** | 🟢 **ĐẠT THẬT** | [services/api/src/socket/socket.service.ts:134-148](file:///d:/Project%20CNM_MK-HB/services/api/src/socket/socket.service.ts#L134-L148) đọc `process.env.ALLOWED_ORIGINS` và hợp nhất vào `allowedOrigins` khi `isProd`, khớp 100% logic của Express CORS ([app.ts:44-53](file:///d:/Project%20CNM_MK-HB/services/api/src/app.ts#L44-L53)). | WebSocket chat và thông báo realtime sẽ hoạt động ổn định trên cả `yourdomain.vn` và `www.yourdomain.vn`. |
| **BLK-10** | 🟡 **NỬA VỜI** | `git cat-file blob HEAD:.nvmrc` → `32 32 0a` (`"22\n"` — **hết sạch UTF-8 BOM `ef bb bf`**); nhánh `main`/`develop` đã push khớp `origin`. **NHƯNG** `git status --short` trên máy local vẫn báo bẩn **`8` tệp `M`** (`.env.production.example`, `docker-compose.prod.yml`, `nginx/nginx.conf`, `nginx/nginx.http.conf`, `scripts/production/backup-db.sh`, `check-env.js`, `create-env.js`, `services/ai-service/.dockerignore`). `git diff --numstat --ignore-cr-at-eol` xác nhận **0 dòng khác nội dung** — thuần do repo thiếu `.gitattributes` kết hợp `core.autocrlf=true` trên Windows. | Lỗi BOM nguy hiểm trên GitHub Actions đã được khắc phục triệt để. Chấm `🟡 NỬA VỜI` vì working tree vẫn bẩn LF/CRLF và thiếu `.gitattributes` (tiềm ẩn lỗi CRLF trong `backup-db.sh` nếu sửa trên Windows). |

### 3.2. Bảng kiểm chứng 6 `[HIGH]` (từ bảng 2B của `GO_LIVE_READINESS_REPORT.md`)

| Mã | Trạng thái | Bằng chứng thực tế (`file:dòng` / output trực tiếp) | Nhận xét chất lượng |
|---|:---:|---|---|
| **HIGH-01** *(AI ONNX Cache & Start Period)* | 🟢 **ĐẠT THẬT** | [docker-compose.prod.yml:149,152-157,206](file:///d:/Project%20CNM_MK-HB/docker-compose.prod.yml#L149-L157) (`ai_onnx_cache:/root/.cache`, `start_period: 90s`); [services/ai-service/Dockerfile:18-19](file:///d:/Project%20CNM_MK-HB/services/ai-service/Dockerfile#L18-L19) (`--start-period=90s`). | Không phải tải lại 79MB ONNX mỗi lần recreate container và đủ thời gian warmup (~22s) không bị báo `unhealthy` giả. |
| **HIGH-02** *(SMTP TLS Verification)* | 🟢 **ĐẠT THẬT** | [services/api/src/services/email.service.ts:26-34](file:///d:/Project%20CNM_MK-HB/services/api/src/services/email.service.ts#L26-L34) đã gỡ bỏ hoàn toàn `tls: { rejectUnauthorized: false }`. | Bật lại xác thực chứng chỉ TLS chuẩn khi kết nối `smtp.gmail.com:465`. |
| **HIGH-03** *(Payment Mock Fallback ở Prod)* | 🟡 **NỬA VỜI** | **MoMo ĐÃ VÁ:** [orders.controller.ts:864-869](file:///d:/Project%20CNM_MK-HB/services/api/src/modules/orders/orders.controller.ts#L864-L869) ném `503` ở `production` thay vì trả `/payment/mock`; [CheckoutPage.jsx:112-142](file:///d:/Project%20CNM_MK-HB/apps/web/src/pages/public/CheckoutPage.jsx#L112-L142) chỉ hiển thị `BANK_TRANSFER`, `VNPAY`, `COD`.<br>**NHƯNG VNPay VẪN SÓT LỖI TƯƠNG TỰ:** [orders.controller.ts:796-811](file:///d:/Project%20CNM_MK-HB/services/api/src/modules/orders/orders.controller.ts#L796-L811) viết `const shouldUseMockPayment = (await isMockPaymentEnabled()) \|\| !tmnCode \|\| !hashSecret;` ⇒ ở `production`, nếu chưa cấu hình key VNPay, API vẫn trả `200 { paymentUrl: ".../payment/mock", isMock: true }` đẩy khách vào trang mock bị chặn `403`, bỏ qua luôn luồng đổi phương thức thanh toán mượt đã thiết kế ở [CheckoutPage.jsx:768](file:///d:/Project%20CNM_MK-HB/apps/web/src/pages/public/CheckoutPage.jsx#L768)! | Cần thêm `if (isProd) throw new AppError(..., 503)` ngay khi `!tmnCode \|\| !hashSecret` trong `createVnpayUrl` (tốn ~5 phút) để đồng bộ hoàn toàn với `createMomoUrl`. |
| **HIGH-04** *(Nginx Upload / Rate Limit / Connection)* | 🟢 **ĐẠT THẬT** | [nginx/nginx.conf:25,28-36,91,96,157,162](file:///d:/Project%20CNM_MK-HB/nginx/nginx.conf#L25-L36): `client_max_body_size 105m;`, `map $http_upgrade $connection_upgrade`, `rate=30r/s burst=60 nodelay`, `limit_req_status 429;`. Đồng bộ trên cả [nginx/nginx.http.conf:24-33,63,125](file:///d:/Project%20CNM_MK-HB/nginx/nginx.http.conf#L24-L33). | Chuẩn mực: hỗ trợ đủ 5×20MB đính kèm Ticket, giữ keepalive/SSE sạch và trả đúng mã `429 Too Many Requests`. |
| **HIGH-05** *(phpMyAdmin Production Profile)* | 🟢 **ĐẠT THẬT** | [docker-compose.prod.yml:25-28](file:///d:/Project%20CNM_MK-HB/docker-compose.prod.yml#L25-L28): gắn `profiles: ["debug"]`, khóa tag `phpmyadmin/phpmyadmin:5.2`, bind `127.0.0.1:8080:80`. | Không tự chạy mặc định khi triển khai production, chỉ bật khi vận hành viên chủ động truyền `--profile debug`. |
| **HIGH-06** *(Đóng gói Docker & Dọn Rác Git)* | 🟢 **ĐẠT THẬT** | [services/api/Dockerfile:1](file:///d:/Project%20CNM_MK-HB/services/api/Dockerfile#L1) & [apps/web/Dockerfile:2](file:///d:/Project%20CNM_MK-HB/apps/web/Dockerfile#L2) đồng bộ `FROM node:22-alpine`; [.dockerignore:12-32](file:///d:/Project%20CNM_MK-HB/.dockerignore#L12-L32) và [services/ai-service/.dockerignore:9-10](file:///d:/Project%20CNM_MK-HB/services/ai-service/.dockerignore#L9-L10) đã chặn đủ `.env*`, `backups/`, `data/images/`, `uploads/`, `docs/`, `e2e/`, `*.docx`, `src/generated/`, `.venv/`, `chroma_db/`; `git ls-tree -r --name-only HEAD` trả **0 hit** cho toàn bộ binary rác & dump cũ. | Tiến bộ rõ rệt (commit `3d1ba6e` xóa hơn 134MB binary khỏi Git index). *Nợ kỹ thuật nhẹ:* `api/Dockerfile` vẫn chạy `npx tsx` dưới user `root`, và ảnh sản phẩm vẫn lặp 3 bản trên Git (xem Mục 5.2). |

---

## 4. KẾT QUẢ CHẠY LỆNH KIỂM CHỨNG THỰC TẾ, HỒI QUY & VỆ SINH GIT / CI (RAW EVIDENCE)

### 4.1. Bảng tổng hợp kết quả chạy lệnh thực tế (30/11/2026)

| Thành phần | Lệnh kiểm chứng | Exit Code | Kết quả thực tế (Raw Summary) | Đánh giá |
|---|---|:---:|---|:---:|
| **Docker Compose** | `docker compose -f docker-compose.prod.yml config --quiet` | `0` | Hợp lệ 100%, không lỗi cú pháp/biến | 🟢 PASS |
| **Docker Compose (HTTP)** | `docker compose -f docker-compose.prod.yml -f docker-compose.prod.http.yml config --quiet` | `0` | Hợp lệ 100%, `nginx.http.conf` ghi đè sạch `/etc/nginx/nginx.conf` | 🟢 PASS |
| **Backend API (`tsc`)** | `cd services/api && npx tsc --noEmit` | `0` | `0 errors` | 🟢 PASS |
| **Backend API (`test`)** | `cd services/api && npm test` *(38 files, 72 suites)* | `0` | **`237/237 PASS` · `0 fail` · `0 skipped` · `101.9s`** | 🟢 PASS |
| **Bất biến DB Dev** | Snapshot 40 bảng + `MAX(id)` trên `cnm_mk_hb` TRƯỚC & SAU `npm test` | `0` | **Khớp 100% từng dòng/từng ID** (`users=140`, `orders=461`, `max_order_id=1107`, `max_payment_id=237`) | 🟢 PASS |
| **Frontend Web (`tsc`)** | `cd apps/web && npx tsc --noEmit` | `0` | `0 errors` | 🟢 PASS |
| **Frontend Web (`eslint`)** | `cd apps/web && npx eslint src` *(KHÔNG `--quiet`)* | `0` | **`0 errors`, `141 warnings`** (giảm từ 148 warnings ở Vòng 3) | 🟢 PASS |
| **Frontend Web (`vitest`)** | `cd apps/web && npx vitest run` | `0` | **`2/2 files`, `15/15 PASS`** (`764ms`) | 🟢 PASS |
| **Frontend Web (`build`)** | `cd apps/web && npx vite build` | `0` | **`275 modules transformed`, `built in 43.74s`** (code-splitting chuẩn) | 🟢 PASS |
| **Python AI (`compileall`)** | `.\.venv\Scripts\python.exe -m compileall -q main.py src` | `0` | `0 syntax errors` (Python 3.12.6) | 🟢 PASS |
| **Python AI (`pytest`)** | `.\.venv\Scripts\python.exe -m pytest -v` | `0` | **`1 passed, 2 warnings in 17.97s`** (`test_rag.py::test_rag_pipeline`) | 🟢 PASS |
| **Live Services** | Kiểm tra cổng `3307`, `5001`, `4000`, `5173` + HTTP Health | `0` | **4/4 cổng UP** · `:5001/health` `200` (`1.212` vectors ONNX) · `:5001/v1/rag/models` không key **`401`** · `:4000/api/health` `200` (`cnm_mk_hb`, 109ms) · `:5173/` `200` | 🟢 PASS |
| **Hồi quy Smart PC Builder** | `POST :4000/api/pc-builder/suggest` (`20.000.000đ`, `gaming`) | `0` | **`3/3` phương án `100/100 READY`, `0` failed errors**, `4 / 10 / 6` luật DB `rule_*` kích hoạt thật | 🟢 PASS |

### 4.2. Dẫn chứng output thô (Raw Evidence Excerpts)

#### (a) Docker Compose, Dịch vụ Live & Kiểm chứng Hồi quy PC Builder
```text
=== 1. DOCKER COMPOSE CONFIG ===
prod.yml exit=0
prod.yml+http.yml exit=0

=== 2. DOCKER PS ===
NAMES            IMAGE                          STATUS                    PORTS
cnm_ai_service   projectcnm_mk-hb-ai-service    Up 10 minutes (healthy)   0.0.0.0:5001->5001/tcp, [::]:5001->5001/tcp
cnm_mysql        mysql:8.0                      Up 10 minutes (healthy)   0.0.0.0:3307->3306/tcp, [::]:3307->3306/tcp
cnm_phpmyadmin   phpmyadmin/phpmyadmin:latest   Up 10 minutes             0.0.0.0:8080->80/tcp, [::]:8080->80/tcp

=== 3. LISTENING PORTS (3307, 5001, 4000, 5173) ===
Port 3307 : UP (PID=23668, Local=::1)
Port 5001 : UP (PID=23668, Local=::1)
Port 4000 : UP (PID=18216, Local=::)
Port 5173 : UP (PID=7320, Local=::)

=== 4. LIVE HEALTH & AUTH CHECKS ===
GET :5001/health -> HTTP 200: {"status":"healthy","service":"pcmall-ai-rag-service",...,"total_documents_cached":1212,"chroma_vectors_count":1212,"active_collection":"pcmall_knowledge","gemini_vectors_count":0,"local_vectors_count":1212,"embedding_model":"sentence-transformers/all-MiniLM-L6-v2 (ONNX)",...}
GET :5001/v1/rag/models (no key) -> HTTP 401 (The remote server returned an error: (401) Unauthorized.)
GET :4000/api/health -> HTTP 200: {"status":"ok","service":"api","version":"0.1.0","env":"development","timestamp":"2026-11-30T03:19:22.793Z","uptimeSeconds":494,"memoryUsageMb":{"rss":34,"heapUsed":41,"heapTotal":46},"database":{"connected":true,"latencyMs":109,"database":"cnm_mk_hb","serverTime":"2026-11-30T03:19:22.000Z","pingLatencyMs":109}}
GET :4000/api/products?limit=1 -> HTTP 200 (len=1610)
GET :5173/ -> HTTP 200 (len=2656)

=== 5. PC BUILDER 20TR GAMING LIVE REGRESSION ===
bestValue       {"total":20839000,"score":100,"readiness":"READY","totalChecks":21,"dbRulesCount":4,"failedErrors":0,"bnStatus":"BALANCED"}
bestPerformance {"total":22729000,"score":100,"readiness":"READY","totalChecks":27,"dbRulesCount":10,"failedErrors":0,"bnStatus":"BALANCED"}
budgetSafe      {"total":17580000,"score":100,"readiness":"READY","totalChecks":23,"dbRulesCount":6,"failedErrors":0,"bnStatus":"OPTIMAL"}
```

#### (b) Backend API (`services/api`) + Đối chiếu bất biến DB dev `cnm_mk_hb`
```text
=== API: npx.cmd tsc --noEmit ===
api tsc exit=0

=== API: npm.cmd test ===
1..41
# tests 237
# suites 72
# pass 237
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 101927.082
api npm test exit=0

[Tín hiệu cảnh báo ghi nhận từ raw log npm test:]
# [Unified LLM] Lỗi gọi gemini (gemini-2.5-flash): You exceeded your current quota... limit: 20, model: gemini-3-flash
# [Email] ❌ Failed to send to admin@cnm.local: Invalid login: 535-5.7.8 Username and Password not accepted.

=== DB DEV SNAPSHOT BEFORE & AFTER npm test (100% IDENTICAL) ===
BEFORE: {"database":"cnm_mk_hb","tableCount":40,"counts":{"addresses":24,"ai_chats":2,"ai_messages":320,"attribute_values":9021,"attributes":2690,"audit_logs":352,"brands":104,"cart_items":2,"carts":16,"categories":12,"chat_messages":16,"chat_sessions":4,"compatibility_rules":46,"coupon_usages":1,"coupons":10,"notifications":893,"order_item_serials":2,"order_items":469,"orders":461,"payments":12,"pc_build_items":24,"pc_builds":32,"product_reviews":3,"product_skus":1357,"product_tags":4030,"products":1356,"roles":5,"shipments":1,"sku_attributes":18722,"system_settings":14,"tags":10,"ticket_messages":3,"tickets":6,"token_blacklist":109,"users":140,"warranties":1,"warranty_notifications":76,"warranty_request_attachments":0,"warranty_request_events":8,"warranty_requests":2},"maxIds":{"max_user_id":484,"max_order_id":1107,"max_payment_id":237,"max_coupon_id":10,"max_audit_id":447,"max_ticket_id":35,"max_rma_id":39}}
AFTER:  {"database":"cnm_mk_hb","tableCount":40,"counts":{"addresses":24,"ai_chats":2,"ai_messages":320,"attribute_values":9021,"attributes":2690,"audit_logs":352,"brands":104,"cart_items":2,"carts":16,"categories":12,"chat_messages":16,"chat_sessions":4,"compatibility_rules":46,"coupon_usages":1,"coupons":10,"notifications":893,"order_item_serials":2,"order_items":469,"orders":461,"payments":12,"pc_build_items":24,"pc_builds":32,"product_reviews":3,"product_skus":1357,"product_tags":4030,"products":1356,"roles":5,"shipments":1,"sku_attributes":18722,"system_settings":14,"tags":10,"ticket_messages":3,"tickets":6,"token_blacklist":109,"users":140,"warranties":1,"warranty_notifications":76,"warranty_request_attachments":0,"warranty_request_events":8,"warranty_requests":2},"maxIds":{"max_user_id":484,"max_order_id":1107,"max_payment_id":237,"max_coupon_id":10,"max_audit_id":447,"max_ticket_id":35,"max_rma_id":39}}
```

#### (c) Frontend Web (`apps/web`) & Python AI (`services/ai-service`)
```text
=== WEB: npx.cmd tsc --noEmit ===
tsc exit=0

=== WEB: npx.cmd eslint src ===
✖ 141 problems (0 errors, 141 warnings)
  0 errors and 2 warnings potentially fixable with the `--fix` option.
eslint exit=0

=== WEB: npx.cmd vitest run ===
 ✓ src/pages/public/__tests__/calculateBuilderInsights.test.js (11 tests) 15ms
 ✓ src/utils/__tests__/orderExtras.test.js (4 tests) 13ms
 Test Files  2 passed (2)
      Tests  15 passed (15)
   Duration  764ms
vitest exit=0

=== WEB: npx.cmd vite build ===
vite v6.4.1 building for production...
✓ 275 modules transformed.
...
dist/assets/chunk-checkout-3upirX_8.js          61.27 kB │ gzip:  16.94 kB
dist/assets/chunk-internal-portal-hyvFHHSV.js  197.90 kB │ gzip:  50.67 kB
dist/assets/vendor-react-DGJkKuoN.js           226.18 kB │ gzip:  72.20 kB
dist/assets/chunk-admin-CxPGqiUH.js            288.55 kB │ gzip:  70.41 kB
dist/assets/chunk-pc-builder-DPEy0RJI.js       413.67 kB │ gzip: 116.24 kB
✓ built in 43.74s
vite build exit=0

=== AI: compileall & pytest ===
Using Python: .\.venv\Scripts\python.exe (Python 3.12.6)
compileall exit=0
test_rag.py::test_rag_pipeline PASSED [100%]
1 passed, 2 warnings in 17.97s
pytest exit=0
```

### 4.3. Vệ sinh Git, Nhánh, Tag & Đánh giá CI/CD (`.github/workflows/ci.yml`)

- **Trạng thái Git thực tế:**
  - Nhánh `develop` và `main` đồng bộ `origin/develop` & `origin/main` tại commit `0cfe5b7` (`feat(web): modern one-page checkout, banking VietQR, digital receipt & PC retail extras (v1.3.0)`).
  - 4 tag phát hành rõ ràng, có kỷ luật SemVer: `v1.0-defense-ready`, `v1.1.0-prod-ready`, `v1.2.0-payment-hardened`, `v1.3.0-modern-checkout`.
  - Còn 3 nhánh tích hợp/feature cũ ở local (`feature/pc-builder-enhancement-and-fixes`, `integrate/pc-builder-rag-sync`, `integrate/pc-builder-upgrade`) có thể dọn gọn sau khi bảo vệ.
  - Working tree báo `M` ở 8 tệp do chênh lệch LF/CRLF (0 dòng đổi nội dung; `core.autocrlf=true`, chưa có `.gitattributes`).
- **Kiểm tra `git ls-tree -r --name-only HEAD` (16.532 tệp được theo dõi):**
  - `chroma_db`: **0 hits** · `src/generated`: **0 hits** · `*.dll.node*`: **0 hits** · `cnm_mk_hb_dump.sql`: **0 hits** · `backups/*.sql`: **0 hits** · `*.pem` / `*.key`: **0 hits**.
  - `(^|/)\.env($|\.)`: chỉ có **4 tệp mẫu hợp lệ** (`.env.example`, `.env.production.example`, `apps/web/.env.example`, `services/api/.env.example`).
  - **Bất cập tồn dư về dung lượng Git:** Vẫn theo dõi **15.750 ảnh sản phẩm trùng lặp qua 3 thư mục** (`data/images/` = 7.144, `apps/web/public/data/images/` = 7.144, `apps/web/public/assets/products/` = 1.462 — có tệp 8.65MB nhân bản 3 lần) và `services/api/data/vectors/products.json` (4.4MB).
- **Đánh giá khả năng chạy xanh của [.github/workflows/ci.yml](file:///d:/Project%20CNM_MK-HB/.github/workflows/ci.yml):**
  - **Khả năng chạy xanh job hiện tại (`build-and-test`):** **Cao (dự kiến PASS)** — đã gỡ UTF-8 BOM ở `HEAD:.nvmrc` (`32 32 0a`), `prisma:push` + `db:migrate` áp dụng đủ cột mới của v1.2.0 (`idempotency_key`, `paid_amount`, `received_tx_ids`), `sepay-webhook.test.ts` tự cô lập `SEPAY_WEBHOOK_API_KEY` trong từng test case nên không phụ thuộc `.env`, còn guard JWT ≥ 24 ký tự ở `env.ts:76` chỉ kích hoạt ở `NODE_ENV=production` (CI chạy `NODE_ENV=test`). *Trạng thái thực thi trên runner cloud GitHub:* `[CHƯA THỂ KIỂM CHỨNG - môi trường audit chỉ đọc local, không truy vấn GitHub Actions API]`.
  - **Khoảng trống CI chưa được nâng cấp sau Vòng 4:** Workflow vẫn chỉ có 1 job `build-and-test`, **chưa chạy** `npm run lint -w apps/web`, `npm run test:web` (15 Vitest tests), `pytest` cho `services/ai-service`, hay `docker compose config`; vẫn dùng `npm install` thay vì `npm ci`; và `seed:production` không nạp `product_tags`.

---

## 5. DANH SÁCH ĐIỂM CÒN TỒN ĐỌNG (CHIA 3 NHÓM RÕ RÀNG)

### 🔴 Nhóm 1: Bắt buộc xử lý ngay trước khi Go-Live *(~30–60 phút)*

1. **Xoay mật khẩu thật & cập nhật thông tin doanh nghiệp trong DB Production ngay trước khi mở port 80/443 (`BLK-06`):**
   - *Bằng chứng:* `bcryptjs.compareSync` chứng minh 3 user trong `backups/pcmall_production_clean.sql` (`admin@cnm.local`, `sales@cnm.local`, `tech1@cnm.local`) vẫn dùng mật khẩu công khai `Admin@123`, `Sales@123`, `Tech@123`; `system_settings` vẫn lưu STK cá nhân `Sacombank / 0356565991 / HUA MINH KHUONG` và `support@yourdomain.vn`.
   - *Hành động:* Bổ sung bước đổi mật khẩu ≥ 16 ký tự cho cả 3 tài khoản (hoặc xóa/tạo admin mới với email doanh nghiệp) + cập nhật `bank_name`, `bank_account_number`, `bank_account_holder`, `support_email` vào bảng `system_settings` trước khi mở cổng công khai Nginx.
2. **Chặn nhánh fallback `/payment/mock` ở `createVnpayUrl` khi `NODE_ENV=production` (`HIGH-03`):**
   - *Bằng chứng:* [services/api/src/modules/orders/orders.controller.ts:796-811](file:///d:/Project%20CNM_MK-HB/services/api/src/modules/orders/orders.controller.ts#L796-L811) vẫn trả URL `/payment/mock` khi `!tmnCode || !hashSecret` kể cả ở `production`, đẩy khách vào trang mock bị chặn `403`.
   - *Hành động:* Thêm kiểm tra `if (isProd && (!tmnCode || !hashSecret)) throw new AppError("Cổng thanh toán VNPay hiện chưa khả dụng, vui lòng chọn VietQR hoặc COD.", 503);` để đồng bộ với `createMomoUrl` và kích hoạt luồng fallback UX của [CheckoutPage.jsx:768](file:///d:/Project%20CNM_MK-HB/apps/web/src/pages/public/CheckoutPage.jsx#L768).
3. **Chốt model ổn định `gemini-2.5-flash` trong `DEFAULT_PROMPTS` thay cho `gemini-3-flash-preview`:**
   - *Bằng chứng:* [services/api/src/modules/ai/ai-rule.service.js:64,72,80](file:///d:/Project%20CNM_MK-HB/services/api/src/modules/ai/ai-rule.service.js#L64-L80) và `services/api/src/data/ai-rules-store.json:275,283,291` vẫn hardcode `gemini-3-flash-preview`; log chạy `npm test` ghi nhận trực tiếp lỗi `limit: 20, model: gemini-3-flash`.
   - *Hành động:* Đổi toàn bộ 3 prompt mặc định sang `gemini-2.5-flash` (đồng bộ `DEFAULT_SYSTEM_CONFIG.model` & `.env.production.example`), đồng thời xóa hoặc cập nhật `ai-rules-store.json` khi triển khai.

### 🟡 Nhóm 2: Nợ kỹ thuật chấp nhận được ở giai đoạn Soft Launch *(làm ở Phase sau khi lên sóng)*

1. **Nâng cấp CI/CD ([.github/workflows/ci.yml](file:///d:/Project%20CNM_MK-HB/.github/workflows/ci.yml)):** Thêm job `lint-and-test-web` (`eslint` + `vitest`), `test-ai-service` (`pytest`), `docker-compose-validate` và chuyển `npm install` → `npm ci`.
2. **Đặt `.gitattributes` chuẩn hóa LF/CRLF (`BLK-10`):** Đảm bảo các tệp `*.sh`, `nginx/*.conf`, `docker-compose*.yml`, `.nvmrc` luôn dùng LF (`eol=lf`) để tránh làm bẩn working tree Windows và ngăn lỗi `\r` khi chạy `backup-db.sh` trên Linux.
3. **Dual ORM & Hybrid TS/JS:** Hiện `services/api/src/` có `93` tệp `.ts` / `76` tệp `.js`, `32` tệp gọi `prisma.*` song song `33` tệp gọi `mysql2` raw SQL — cần lộ trình hợp nhất dần sang TypeScript + một lớp truy cập CSDL thống nhất.
4. **Adapter vận chuyển thật (GHN / GHTK / ViettelPost):** [services/api/src/modules/shipments/providers/](file:///d:/Project%20CNM_MK-HB/services/api/src/modules/shipments/providers) mới chỉ có `mock-shipping.provider.js`; Soft Launch chạy tốt ở chế độ `manual`, nhưng cần tích hợp API hãng vận chuyển thật khi lượng đơn tăng.
5. **Observability, Backup Offsite & Container Hardening:** Cài đặt `@sentry/node` + gọi `Sentry.init()` (hoặc gỡ stub `SENTRY_DSN`), cấu hình cron chạy `backup-db.sh` đồng bộ offsite (S3/R2) + Docker `log-driver` rotation, biên dịch JS và chuyển `USER node` cho `services/api/Dockerfile`.
6. **Dọn trùng lặp tài nguyên & tăng độ phủ test FE:** Khử nhân bản 15.750 ảnh catalog trên Git (đưa về 1 nguồn hoặc Object Storage/CDN), nâng cấp unit/component test FE (hiện 2 file / 15 tests trên 43 trang), dọn 141 ESLint warnings, xóa credentials fallback trong [useAuth.js:85-86](file:///d:/Project%20CNM_MK-HB/apps/web/src/hooks/useAuth.js#L85-L86), đồng bộ hotline `1900 8888` trong `ai-rule.service.js`, tách biến `AI_GEMINI_FALLBACK_MODEL` riêng cho `ai-service`, và mở rộng `check-env.js` cảnh báo placeholder `CHANGE_ME_*` trên biến thanh toán/AI/email.

### ⏳ Nhóm 3: Hạng mục `[CHƯA THỂ KIỂM CHỨNG]` cần tự test ngay trên VPS thật

- `[CHƯA THỂ KIỂM CHỨNG - thiếu VPS Linux & Domain công khai]` **Docker build sạch từ đầu (`docker compose -f docker-compose.prod.yml up -d --build`)** trên Linux host, kiểm tra kích thước image, tiêu thụ RAM (đặc biệt giới hạn `NODE_OPTIONS=--max-old-space-size=512` và ONNX warmup ~22s).
- `[CHƯA THỂ KIỂM CHỨNG - thiếu Domain & Certbot thật]` **Cấp chứng chỉ Let's Encrypt qua `/.well-known/acme-challenge/`**, gia hạn tự động `certbot renew`, chuyển đổi từ `docker-compose.prod.http.yml` sang HTTPS 443 và kiểm tra TLS 1.2/1.3 + HSTS + WebSocket `wss://` + SSE qua HTTPS.
- `[CHƯA THỂ KIỂM CHỨNG - thiếu tài khoản Merchant & Webhook công khai]` **Giao dịch tiền thật end-to-end:**
  - **SePay Auto-VietQR:** Khai báo Webhook URL `https://<domain>/api/payments/sepay/webhook` + API Key trên `my.sepay.vn`, chuyển thử 2.000đ (test cả chuyển đủ 1 lần & chuyển cộng dồn 2 lần) xác minh tự duyệt đơn + cập nhật realtime SSE.
  - **VNPay Production / MoMo Business:** Kiểm tra chữ ký HMAC trên cổng live (`pay.vnpayment.vn`), URL Return & IPN thật.
- `[CHƯA THỂ KIỂM CHỨNG - thiếu credentials SMTP thật & hạ tầng mạng VPS]` **Gửi Email SMTP thật** (xác nhận VPS không bị chặn cổng outbound 465/587, Gmail App Password hoặc SES/Resend có đủ DNS SPF/DKIM/DMARC; trên máy dev hiện tại log cho thấy credentials đang bị Gmail từ chối `535-5.7.8`).
- `[CHƯA THỂ KIỂM CHỨNG - thiếu Gemini/Groq API Key có Billing thật]` **Hoạt động AI Advisor & Groq Failover dưới tải thật** khi nhiều người dùng chat đồng thời (vượt giới hạn 15 RPM / 20 RPD của Free Tier).
- `[CHƯA THỂ KIỂM CHỨNG - không truy cập GitHub Actions cloud runner]` **Kết quả chạy trực tiếp `.github/workflows/ci.yml`** trên GitHub Actions sau commit `0cfe5b7` và diễn tập backup/restore `scripts/production/backup-db.sh` trên container `cnm_mysql_prod`.

---

## 6. NHẬN ĐỊNH THẲNG THẮN CUỐI CÙNG (PRINCIPAL ARCHITECT ASSESSMENT)

### 6.1. Dự án PC Mall đang đứng ở đâu trong thực tế nghề nghiệp?

Nếu đặt **PC Mall** lên bàn cân nghề nghiệp thực tế (không ưu ái theo chuẩn sinh viên), dự án này đã **vượt qua ngưỡng "đồ án mô phỏng"** và đạt trình độ tương đương một **sản phẩm MVP thương mại cấp Junior-Mid Full-Stack Engineering Team xây dựng nghiêm túc**. Độ sâu nghiệp vụ không hề hời hợt: mô hình hóa EAV 2.690 thuộc tính + 46 luật tương thích động, cơ chế chống race-condition thanh toán bằng `SELECT ... FOR UPDATE` + `Idempotency-Key` + cộng dồn chuyển khoản VietQR + hoàn tiền muộn, chuỗi định danh Serial 100% gắn bảo hành điện tử & RMA 6 bước, và dịch vụ Hybrid RAG Python tách biệt có xác thực nội bộ fail-closed đều là những bài toán kỹ thuật thật của ngành bán lẻ phần cứng máy tính.

### 6.2. Điểm mạnh đáng tự hào nhất

1. **Kỷ luật kỹ thuật & khả năng kiểm chứng bằng dữ liệu thật:** Bộ kiểm thử Backend **237/237 PASS (0 skip)** cô lập 100% sang `cnm_mk_hb_test` giúp mọi lần sửa lớn (từ `v1.0` qua `v1.3`) giữ được **0 hồi quy** — điều rất hiếm thấy ngay cả ở nhiều dự án startup giai đoạn đầu.
2. **Chất lượng tầng Thanh toán & Bảo mật biên sau chuỗi nâng cấp v1.1–v1.3:** Xử lý bài bản các tình huống thực chiến đau đầu nhất ở Việt Nam (khách chuyển thiếu rồi chuyển bù VietQR, khách bấm đặt hàng 2 lần gây double order, chuyển khoản muộn sau khi đơn đã hủy tự động sang trạng thái hoàn tiền, chặn Swagger/Mock Payment/Google Mock ở production).
3. **Trọng tâm "Smart PC Builder" có thực chất:** Kết hợp bộ máy tính toán xác định phía server (luật DB + bottleneck động + công suất PSU) với tầng Hybrid RAG (ChromaDB Local ONNX + BM25 + RRF) và giao diện đối chiếu rõ ràng, không phải dạng "bọc prompt ChatGPT suông".

### 6.3. 3 rủi ro vận hành lớn nhất cần để mắt trong tuần đầu tiên sau khi Go-Live

1. **Rủi ro #1 — Lệch đối soát thanh toán & quên xoay tài khoản/cấu hình ngày mở bán:** Nếu mở public mà quên đổi mật khẩu `Admin@123`/`Sales@123`/`Tech@123`, quên đổi STK cá nhân sang STK doanh nghiệp trên `system_settings`, hoặc để nút VNPay mở khi chưa có Merchant Key Production (rơi vào lỗi fallback `/payment/mock`), sự cố sẽ xảy ra ngay trong những đơn hàng đầu tiên. *Biện pháp:* Hoàn tất 3 mục ở Nhóm 1 🔴 và tự đặt 1 đơn thật (COD + VietQR 2.000đ) trước khi công bố link.
2. **Rủi ro #2 — Cạn hạn mức (Quota/Rate Limit) AI & tràn bộ nhớ trên VPS đơn:** Khi lượng khách truy cập tăng đột biến trong tuần đầu, Gemini API key không bật Billing sẽ chạm trần RPM/RPD rất nhanh (đặc biệt nếu chưa sửa `gemini-3-flash-preview` → `gemini-2.5-flash`), đẩy tải dồn sang Groq failover; đồng thời container `api` bị giới hạn heap `512MB` cùng với `ai-service` (ONNX + ChromaDB) chạy chung 1 VPS cần được giám sát RAM (`docker stats`) và theo dõi log `pino` hàng ngày.
3. **Rủi ro #3 — Mất dữ liệu đơn hàng/ảnh chứng từ & nghẽn Email SMTP:** `chat-sessions.json`, `ai-rules-store.json`, thư mục `services/api/uploads/` và volume `mysql_prod_data` hiện đều nằm trên đĩa cục bộ của 1 VPS duy nhất mà chưa có cron backup tự động đẩy ra ngoài; song song đó, Gmail SMTP có giới hạn ~500 thư/ngày và dễ bị chặn IP VPS lạ. *Biện pháp:* Thiết lập cronjob chạy `scripts/production/backup-db.sh` mỗi ngày kèm sao lưu `uploads/` ra ngoài VPS ngay trong tuần 1, và theo dõi kỹ log `[Email] ❌` để chuyển sang Resend/Amazon SES sớm khi cần.

