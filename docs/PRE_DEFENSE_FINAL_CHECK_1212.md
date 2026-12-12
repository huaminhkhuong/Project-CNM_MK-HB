# BÁO CÁO KIỂM DUYỆT TỔNG THỂ TRƯỚC GIỜ G — PC MALL (12/12/2026)

- **Vai trò thực hiện:** Kỹ sư QA & SRE Kiểm duyệt Trước Giờ G (Pre-Defense Full-System Readiness Auditor)
- **Thời điểm kiểm duyệt:** Thứ Bảy `12/12/2026` (`08:29 – 08:45 GMT+7`), trước ngày bảo vệ KLTN Chủ Nhật `13/12/2026`
- **Hệ thống Production kiểm tra:** `https://pcmall.id.vn`
- **Kịch bản đối chiếu:** `cheat_sheet_demo_va_phan_bien_1312.md` (kèm `docs/DEMO_CHEATSHEET_DEFENSE.md`)
- **Nguyên tắc an toàn đã tuân thủ:** 100% chỉ đọc trên Production, không sửa mã nguồn, không ghi DB Production, tổng số lần gọi `POST /api/auth/login` = **`4/10`** (đúng 1 lần cho mỗi vai trò, tái sử dụng JWT cho mọi bước sau).

---

## 1. KẾT LUẬN TỔNG THỂ

> ### 🔴 CÓ LỖI CHẶN DEMO (2 lỗi nghiệp vụ thực tế cần vá nhanh hôm nay — toàn bộ hạ tầng, 4 cổng UI, RBAC và 330/330 test Local đều 🟢)

**Tóm lược đánh giá khách quan:**
- **Điểm cực mạnh:** Toàn bộ hạ tầng Production (`TLSv1.3`, `HTTP→HTTPS 301`, `MySQL 1 ms`, `WebSocket 101`, `Swagger 404`), **tất cả 4 cổng giao diện** (`0` console error, `0` pageerror, `0` ảnh vỡ, `0` HTTP `4xx/5xx` bất thường), **RBAC `403`**, **AI Chat + Guardrails**, **Tra cứu bảo hành + RMA `#1` + Ticket `#1`**, và **100% kiểm thử tự động ở Local** (`264/264` API + `19/19` Vitest + `47/47` Pytest + `0` lỗi TypeScript/Build) đều **hoạt động ổn định hoàn hảo**.
- **2 lỗi thực tế bắt được trực tiếp trên Production cần vá ngay hôm nay (tổng thời gian vá ước tính `< 15 phút`):**
  1. **Toàn bộ 3 mã giảm giá trên Production (`PCMALL50K`, `PCMALL10`, `VIPBUILD`) đều trả `discountAmount: 0`** do lệch enum `FIXED`/`PERCENT` trong Production DB so với code chỉ kiểm tra `FIXED_AMOUNT`/`PERCENTAGE`.
  2. **`POST /api/pc-builder/suggest-build` (Gợi ý 20 triệu Gaming) trả về `score: 0` & `BLOCKER COMP-005` trên 2/3 phương án (`Best Value`, `Budget Safe`)** do bộ lọc chọn tản nhiệt không đọc thuộc tính `socket` thống nhất với Rule Engine (`LGA1851` vs CPU `i5-12400F LGA1700`).
- **2 điểm gợn nên xử lý/thống nhất trước khi vào phòng bảo vệ:**
  3. Ngăn kéo XAI (`XAIExplanationDrawer`) hiển thị đối sánh `LGA1700 ≠ AM5` (`COMP-001 • RULE-1420`) rất sắc nét nhưng **chưa hiện hàng nút `Khắc phục nhanh` (1-Click Auto Fix)** do `PcBuilderPage.jsx` thiếu prop `onNavigateComponent`.
  4. Cấu hình model AI thực tế trên Production là **`gemini-3.5-flash-lite`** + failover **`groq / llama-3.3-70b-versatile`** (khác với `gemini-2.5-flash` trong yêu cầu kiểm tra và `qwen/qwen3.8-27b` trong cẩm nang demo), đồng thời có mâu thuẫn danh sách `deprecated` giữa `ai-rule.service.ts` và `unified-llm.service.ts`.

---

## 2. PHẦN 1: SỨC KHỎE HẠ TẦNG & ĐỒNG BỘ MÃ NGUỒN (LOCAL ↔ PRODUCTION)

### 2.1. Trạng thái Git Local (`d:\Project CNM_MK-HB`)
- **Nhánh hiện tại:** `main` tại commit `9c1d13a` (`[origin/main] chore: remove leftover logs and scratch files, add diagram sources`) — đồng bộ hoàn toàn với `origin/main` và `develop`.
- **3 commit gần nhất:**
  - `9c1d13a` — `chore: remove leftover logs and scratch files, add diagram sources`
  - `81e39ae` — `test(e2e): align checkout and pc-builder specs with current UI`
  - `068f587` — `fix(pc-builder): improve Gemini survey reliability`
- **File đang thay đổi (`git status --short`):**
  - ` M services/ai-service/data_store/chroma_db/chroma.sqlite3` *(do container `cnm_ai_service` / `pytest` chạm vào file SQLite được git theo dõi; không có code sửa dở hay file rác mới)*.
- **Ghi chú vị trí cẩm nang:** Tệp `cheat_sheet_demo_va_phan_bien_1312.md` không nằm ở thư mục gốc repo mà nằm ở thư mục artifact phiên trước (`C:\Users\ASUS\.gemini\antigravity\brain\53d9b676-d1b4-483c-9d1b-a2602c4cfade\cheat_sheet_demo_va_phan_bien_1312.md`), trong repo có tệp `docs/DEMO_CHEATSHEET_DEFENSE.md`.

### 2.2. Kiểm tra Hạ tầng Production (`https://pcmall.id.vn`)

| Hạng mục kiểm tra | Trạng thái | Bằng chứng thực tế (HTTP / Latency / Payload) |
| :--- | :---: | :--- |
| **Chứng chỉ SSL/HTTPS** | 🟢 MƯỢT | Let's Encrypt (`YE2`), `CN=pcmall.id.vn`, SAN `pcmall.id.vn, www.pcmall.id.vn`, **`TLSv1.3`** (`TLS_AES_256_GCM_SHA384`), hiệu lực `05/12/2026 → 05/03/2027`, `authorized: true` (`668 ms`). |
| **Chuyển hướng HTTP → HTTPS** | 🟢 MƯỢT | `GET http://pcmall.id.vn/` → **`301 Moved Permanently`** → `Location: https://pcmall.id.vn/` (`454 ms`). |
| **Tải trang chủ HTTPS** | 🟢 MƯỢT | `GET https://pcmall.id.vn/` → **`200 OK`**, TTFB/HTML **`687 ms`** (`< 3s`), có HSTS `max-age=31536000; includeSubDomains`. *(Cold load Playwright full 31 ảnh tới `networkidle`: `5.635 ms`, 0 ảnh vỡ)*. |
| **API Health (`GET /api/health`)** | 🟢 MƯỢT | **`200 OK`** (`229 ms`), `status: "ok"`, `env: "production"`, `uptime: 36.708s` (~10,2h), RAM `rss 168 MB / heap 43 MB`, MySQL `cnm_mk_hb` `connected: true`, **`pingLatencyMs: 1 ms`**. |
| **Dịch vụ AI & ChromaDB (`GET /api/admin/system/overview`, `/api/ai/admin/system-config`, `/api/ai/admin/documents`)** | 🟡 CẢNH BÁO | AI Service **`UP`**, ChromaDB **`1.988 vectors` (`> 0`)**, `7/7` tài liệu RAG đều `indexStatus: "ready"`, 4 đèn hệ thống đều xanh. **Lưu ý:** LLM chính đang lưu là **`gemini-3.5-flash-lite`** (không phải `gemini-2.5-flash`) + failover **`groq / llama-3.3-70b-versatile`** (`autoFailover: true`). |
| **WebSocket `/socket.io/`** | 🟢 MƯỢT | Polling handshake: **`200 OK`** (`229 ms`, `upgrades: ["websocket"]`). WebSocket upgrade: **`101 Switching Protocols`** (`233 ms`, nhận Engine.IO open frame `sid`), `0` lỗi 400/502. |
| **Khóa Swagger Production** | 🟢 MƯỢT | `GET /api-docs` → **`404 Not Found`** (`228 ms`); `GET /api/docs` → **`404 Not Found`** (`227 ms`). |

---

## 3. PHẦN 2: MA TRẬN SỨC KHỎE 8 NHÓM CHỨC NĂNG LIVE TRÊN `https://pcmall.id.vn`

| # | Nhóm chức năng | Trạng thái | Thời gian phản hồi thực đo | Console / Page / Network / Broken Img | Ghi chú thực tế chi tiết |
| :-: | :--- | :-: | :--- | :---: | :--- |
| **1** | **Khách vãng lai & Danh mục EAV** (`/`, `/products`, `/products/...`, `/compare`) | 🟢 MƯỢT | `/` HTML `687 ms` (full `5.6s`) · `/products` `2.27s` · Tìm kiếm `3.5s` · Detail `1.95s` · Compare `4.47s` | `0 / 0 / 0 / 0` (50/50 ảnh load sạch) | 36 card đầu trang `/products`; tìm `i5-12400F` khớp 8 kết quả; lọc EAV CPU hiện 5 nhóm thuộc tính (Socket, Thương hiệu, Giá...), click `LGA1700` → URL `?category_id=1&attribute_value_ids=1` lọc đúng 24 kết quả; trang chi tiết đầy đủ giá/nút mua/thông số; `/compare?ids=408,409` đối sánh mượt `i5-12400F` vs `Ryzen 5 5600X`. |
| **2** | **Smart PC Builder** (`/pc-builder` + `suggest-build`) | 🔴 LỖI | API `suggest-build` `1.43s` · UI `/pc-builder` `8.95s` (100/100 ảnh) · What-If `+5Tr` `3.05s` | `0 / 0 / 0 / 0` (100/100 ảnh load sạch) | **Điểm đạt:** PSU parser đúng 3/3 phương án (`750W`, `750W`, `550W`); chọn xung đột `i5-12400F (LGA1700)` + `ASUS TUF B650M-E (AM5)` khóa cứng nút đặt mua (`disabled: true`), XAI Drawer hiển thị cực chuẩn `COMP-001 • RULE-1420` (`LGA1700 ≠ AM5`), đổi sang `B760M-PLUS` mở khóa xanh ngay; Build Health 5D & What-If `+5Tr` chạy mượt.<br>**Lỗi phát hiện:** (1) `suggest-build` 20Tr Gaming chỉ có `Best Performance` đạt `100/100`, còn **`Best Value` và `Budget Safe` bị `score: 0` & `BLOCKER COMP-005`** do chọn tản nhiệt ghi spec `LGA1851`; (2) XAI Drawer **không hiện hàng nút 1-Click Auto Fix (`Khắc phục nhanh`)** vì `PcBuilderPage.jsx` thiếu prop `onNavigateComponent`. |
| **3** | **Trợ lý AI & Hybrid RAG** (`/ai-chat`) | 🟢 MƯỢT | Load `3.29s` · Tư vấn DDR4/DDR5 20Tr `2.99s` · Q&A thuần `4.94s` · Guardrail `472–479 ms` | `0 / 0 / 0 / 0` | Câu *"Tư vấn RAM DDR4 hay DDR5 cho bộ PC gaming 20 triệu?"* trả `200 OK` (`1.658` ký tự, rõ ràng, kèm cấu hình bám kho thật `hasBuild: true`); câu Q&A thuần trả bảng so sánh đẹp + 2 sản phẩm thật; cả 2 câu lạc đề (*"Viết một bài thơ về mùa thu"* & *"Hướng dẫn mình cách nấu phở bò ngon"*) đều bị **AI Guardrail chặn tức thì (`rule_blocked`, `0` token LLM)** với phản hồi lịch sự. |
| **4** | **Giỏ hàng, Coupon & Checkout** (`/cart`, `/checkout`) | 🔴 LỖI | Login `790 ms` · `/cart` `3.95s` · Validate Coupon `245 ms` · `/checkout` `2.43s` | `0 / 0 / 0 / 0` | **Điểm đạt:** Giao diện `/cart` và `/checkout` cân đối tuyệt đối: 3 thẻ thanh toán **VietQR SePay (`x=141`), VNPay (`x=369`), COD (`x=597`)** nằm thẳng 1 hàng kích thước đồng nhất `216×176px`; phí ship tính đúng `30.000 đ` cho đơn `3.599.000 đ` (`< 5.000.000 đ`), tổng `3.629.000 đ`; đủ tùy chọn Lắp ráp miễn phí & VAT. Dừng đúng trước nút Đặt hàng.<br>**Lỗi nghiêm trọng:** Cả 3 mã giảm giá Production (`PCMALL50K`, `PCMALL10`, `VIPBUILD`) đều trả `valid: true` nhưng **`discountAmount: 0`** do lệch enum `FIXED`/`PERCENT` vs `FIXED_AMOUNT`/`PERCENTAGE`. |
| **5** | **Tra cứu Bảo hành điện tử & Demo RMA** (`/warranties`) | 🟡 CẢNH BÁO | API lookup `728 ms` · UI `/warranties` `4.18s` · Lookup UI `837 ms` | `0 / 0 / 0 / 0` | API `GET /api/warranties/lookup?q=SN-PCMALL-I512400F-2026-01` trả `200 OK` khớp 100%: `CPU Intel Core i5-12400F`, `BH-SN-PCMALL-I512400F-2026-01`, `ACTIVE 36 tháng`, đơn `#40`, mô tả quá nhiệt `> 90°C`, đủ 6 bước `timeline`, `0` lỗi font/encoding.<br>**Lưu ý nhỏ UI:** Ở chế độ **Khách vãng lai (Guest)**, UI `/warranties` hiển thị đầy đủ thẻ bảo hành + mô tả `> 90°C`, nhưng **không tự render 6 bước `<Timeline>`** (chỉ render khi đã đăng nhập `customer@cnm.local` hoặc xem tại `/tech/warranties`). |
| **6** | **Cổng Nhân viên Bán hàng** (`/staff/orders`, `/staff/chat`) | 🟢 MƯỢT | Login `761 ms` · `/staff/orders` `4.09s` · `/staff/chat` `2.72s` | `0 / 0 / 0 / 0` (11/11 ảnh load sạch) | `/staff/orders` hiển thị đầy đủ KPI (`3` chờ xử lý, `3` đang xử lý kho, giá trị hôm nay `37.556.000 đ`), có sẵn đơn demo `#6`, bấm xem chi tiết đơn hiển thị đầy đủ thông tin + chốt chặn `Serial`. `/staff/chat` tải mượt giao diện 3 cột (`● Trực tuyến`, `2 chờ nhận`), **WebSocket `wss://pcmall.id.vn/socket.io/` kết nối xanh ổn định**. |
| **7** | **Cổng Nhân viên Kỹ thuật** (`/tech/warranties`, `/tech/tickets`, `/tech/compatibility`) | 🟢 MƯỢT | Login `797 ms` · Warranties `3.83s` · Tickets `1.97s` · Compatibility `1.94s` | `0 / 0 / 0 / 0` | `/tech/warranties` hiển thị trọn vẹn **RMA `#1`** của `SN-PCMALL-I512400F-2026-01` (`CPU Intel Core i5-12400F`, quá nhiệt `> 90°C`, đủ quy trình 6 bước). `/tech/tickets` hiển thị đủ **Ticket `#1`** (`RAM Dual-Channel & BIOS`). `/tech/compatibility` tải đầy đủ danh sách luật tương thích. |
| **8** | **Cổng Quản trị viên (`/admin/...`) & RBAC** | 🟡 CẢNH BÁO | Login `773 ms` · Dashboard `3.68s` · Products `2.0s` · Coupons `1.72s` · AI Config `2.16s` · AI Docs `2.15s` · Rules `1.93s` | `0 / 0 / 0 / 0` | **Điểm đạt:** `/admin/dashboard` đủ **6 KPI** (`1.380` SP/SKU, `44` đơn, `6` user, `441` luật) + **4 đèn dịch vụ xanh** (`API: Hoạt động`, `CSDL: Hoạt động`, `Thanh toán: Sẵn sàng (sandbox)`, `Dịch vụ AI: Hoạt động (1988 vectors)`). Tất cả 6 màn hình Admin tải mượt không crash. **RBAC đạt 3/3:** token Customer gọi `GET /api/admin/dashboard`, `/api/admin/system/overview`, `/api/ai/admin/system-config` đều bị chặn **`403 Forbidden`** (`229–705 ms`).<br>**Lưu ý nhỏ:** (1) `/admin/ai-config` hiển thị `gemini-3.5-flash-lite` + `llama-3.3-70b-versatile` (lệch với cẩm nang); (2) `/admin/ai-documents` có 2/7 file `.txt` cũ tên bị lỗi font mojibake (`trÃ_nh_tá...`, `1._Giá__i_thiá...`). |

---

## 4. PHẦN 3: KẾT QUẢ KIỂM THỬ MÃ NGUỒN & HỒI QUY TỰ ĐỘNG Ở LOCAL

Mọi kiểm thử dưới đây chạy trên môi trường cô lập (`cnm_mk_hb_test` tại Docker MySQL local `:3307`), **không chạm DB dev/Production**.

| Thành phần | Lệnh thực thi | Kết quả | Chi tiết thực đo |
| :--- | :--- | :---: | :--- |
| **`services/api` TypeScript** | `npx tsc --noEmit` | 🟢 PASS | Exit `0` — **`0` lỗi biên dịch**. |
| **`services/api` Integration & Unit Tests** | `npm test` (trên DB cô lập `cnm_mk_hb_test`) | 🟢 PASS | **264 / 264 pass** (`74` suites, `0` fail, `0` skipped, `0` cancelled, `109,08 s`). Bao phủ đầy đủ Checkout ACID, Hủy đơn hoàn kho, Gán Serial, RMA, SePay/VNPay, RBAC, Guardrail, RAG Phase 1–4. |
| **`apps/web` TypeScript** | `npx tsc --noEmit` | 🟢 PASS | Exit `0` — **`0` lỗi**. |
| **`apps/web` Vitest** | `npx vitest run` | 🟢 PASS | **19 / 19 pass** (`3/3` test files, `0` fail, `0` skipped, `890 ms`). |
| **`apps/web` Production Build** | `npx vite build` | 🟢 PASS | Exit `0` — `275` modules biên dịch sạch trong `20,50 s`. Main bundle `index.js` = `88,29 kB` (`gzip 23,72 kB`), đã code-split rõ các chunk Admin / PC Builder / Checkout / Portal. |
| **`services/ai-service` Python Syntax** | `.venv\Scripts\python.exe -m compileall -q src main.py reindex.py` | 🟢 PASS | Exit `0` — **`0` lỗi cú pháp**. |
| **`services/ai-service` Pytest** | `.venv\Scripts\python.exe -m pytest -v` | 🟢 PASS | **47 / 47 pass** (+ 3 subtests, `0` fail, `0` skipped, `13,17 s`, 2 ChromaDB deprecation warnings vô hại). |
| **Quét vệ sinh mã nguồn** (`apps/web/src`, `services/api/src`) | Script quét tĩnh `console.log`, `localhost`, `TODO/FIXME` | 🟢 SẠCH | `0` `console.log` ở Frontend; `0` rò rỉ token/password trong `console.log` Backend (1 cảnh báo giả là chuỗi thông báo standby `SEPAY_API_TOKEN not set yet` ở `sepay-sync.worker.ts:23`); mọi URL `localhost` đều là fallback sau `process.env.*` / `window.location.origin` hoặc dev-only Swagger/Ollama; `0` `TODO`/`FIXME` nghiêm trọng còn tồn đọng. |

---

## 5. DANH SÁCH LỖI & ĐIỂM GỢN PHÁT HIỆN (KÈM VỊ TRÍ CHÍNH XÁC & PHƯƠNG ÁN VÁ AN TOÀN)

### 🔴 `[BẮT BUỘC VÁ NGAY HÔM NAY]` — 2 lỗi ảnh hưởng trực tiếp kịch bản Demo

#### Lỗi 1: Tất cả 3 mã giảm giá Production (`PCMALL50K`, `PCMALL10`, `VIPBUILD`) tính ra `discountAmount = 0 đ`
- **Vị trí gốc:**
  - `services/api/src/modules/coupons/coupons.service.ts:228-237`
  - `services/api/src/modules/coupons/coupons.controller.ts:153, 208`
  - Các nơi gọi kế thừa lỗi: `services/api/src/modules/orders/order-creation.service.js:86`, `services/api/src/modules/orders/orders.controller.ts:230`
- **Nguyên nhân:** Bảng `coupons` trên Production đang lưu `discount_type` là `"FIXED"` (`PCMALL50K`, `VIPBUILD`) và `"PERCENT"` (`PCMALL10`), trong khi `validateAndCalculateCoupon` chỉ so sánh chuỗi cứng `coupon.discount_type === "FIXED_AMOUNT"` và `"PERCENTAGE"`. Kết quả: API trả `valid: true` nhưng `discountAmount: 0`, khiến khách áp mã `PCMALL50K` chỉ được giảm `0 đ`.
- **Phương án vá an toàn nhất (chờ bạn duyệt):**
  1. Tại `coupons.service.ts:228-237`, chuẩn hóa:
     ```ts
     const normalizedType = String(coupon.discount_type || "").trim().toUpperCase();
     if (normalizedType === "FIXED_AMOUNT" || normalizedType === "FIXED") {
       discountAmount = Math.min(discountVal, eligibleAmount);
     } else if (normalizedType === "PERCENTAGE" || normalizedType === "PERCENT") {
       const rawDiscount = (eligibleAmount * discountVal) / 100;
       discountAmount = coupon.max_discount_amount
         ? Math.min(rawDiscount, Number(coupon.max_discount_amount))
         : rawDiscount;
     }
     ```
  2. Tại `coupons.controller.ts:153, 208`, chuẩn hóa giá trị lưu mới/cập nhật (`PERCENT`→`PERCENTAGE`, `FIXED`→`FIXED_AMOUNT`).
  3. Thêm 1 unit test cho `FIXED` & `PERCENT` trong `services/api/tests/promotions-coupons.test.ts` để khóa hồi quy vĩnh viễn.

#### Lỗi 2: `POST /api/pc-builder/suggest-build` (20 triệu Gaming) trả về `score: 0` & `BLOCKER COMP-005` cho 2/3 phương án (`Best Value`, `Budget Safe`)
- **Vị trí gốc:**
  - `services/api/src/modules/pc-builder/pc-builder.service.ts:1440-1449` *(bước chọn tản nhiệt chỉ đọc `specs["socket_support"]` và `specs["socket hỗ trợ"]`, bỏ sót key `specs["socket"]` mà `getCoolerSockets()` ở dòng `208` có đọc)*
  - `services/api/src/modules/pc-builder/pc-builder.service.ts:1508-1522` *(vòng hạ giá ngân sách `Strict Budget Optimization Pass` thay đổi `cooling` nhưng không kiểm tra lại `socketMatches`)*
- **Nguyên nhân:** 2 tản nhiệt `ID-COOLING FROZN A620 PRO SE ARGB` và `Jonsbo CR-3000E Black` trên Production DB có thuộc tính `"socket": "LGA1851"`. Vì bước chọn tản nhiệt không đọc key `"socket"`, chúng lọt vào cấu hình CPU `i5-12400F` (`LGA1700`), rồi sau đó bị `evaluateCompatibility` (`pc-builder.service.ts:2711`) gắn cờ đỏ `BLOCKER COMP-005` (`score: 0`).
- **Phương án vá an toàn nhất (chờ bạn duyệt):**
  1. Tại `pc-builder.service.ts:1440-1449`, thay bộ lọc socket thủ công bằng chính hàm dùng chung của Rule Engine:
     ```ts
     const coolerSockets = this.getCoolerSockets(String(c?.name || ""), c?.specs || {});
     if (coolerSockets) {
       return this.socketMatches(cpuSocket, coolerSockets);
     }
     ```
  2. Tại `pc-builder.service.ts:1511-1522`, bổ sung nhánh `else if (fType === "cooling")`:
     ```ts
     } else if (fType === "cooling") {
       validPool = validPool.filter((p) =>
         this.socketMatches(cpuSocket, this.getCoolerSockets(String(p?.name || ""), p?.specs || {}))
       );
     }
     ```
  3. Kiểm chứng lại `POST /api/pc-builder/suggest-build` (20Tr Gaming) đảm bảo cả 3/3 phương án đều đạt `100/100 READY` (`blockerCount === 0`).

---

### 🟡 `[NÊN CÂN NHẮC VÁ NHANH HOẶC LƯU Ý KHI DEMO]` — 2 điểm gợn UX / đồng bộ cấu hình

#### Điểm gợn 3: XAI Drawer trên `/pc-builder` chưa hiển thị hàng nút `⚡ Khắc phục nhanh` (1-Click Auto Fix)
- **Vị trí:** `apps/web/src/pages/public/PcBuilderPage.jsx:2515-2522` (so với `apps/web/src/components/pc-builder/XAIExplanationDrawer.jsx:513`).
- **Nguyên nhân:** `XAIExplanationDrawer` đã viết sẵn nút 1-Click Auto Fix (`Đổi Vi xử lý (CPU)` / `Đổi bo mạch chủ` / `Đổi bộ nguồn`), nhưng chỉ render khi nhận prop `onNavigateComponent`. Tại `PcBuilderPage.jsx:2515-2522`, prop này chưa được truyền vào.
- **Phương án xử lý an toàn:** Nếu đã deploy lại cùng Lỗi 1 & Lỗi 2, thêm 1 prop nhỏ:
  ```jsx
  onNavigateComponent={(targetCat) => {
    setIsXaiDrawerOpen(false);
    handleSelectSection(targetCat);
  }}
  ```
  *(Rủi ro gần như bằng 0, tăng độ "ăn điểm" cực mạnh khi demo XAI Drawer).*

#### Điểm gợn 4: Lệch tên model AI giữa Production DB, code và cẩm nang demo
- **Vị trí:**
  - `services/api/src/modules/ai/ai-rule.service.ts:417-428` *(đánh dấu `gemini-3.5-flash-lite` là deprecated → đổi về `gemini-2.5-flash`)*
  - `services/api/src/modules/ai/unified-llm.service.ts:563-583` *(ngược lại: đánh dấu `gemini-2.5-flash` là deprecated → giữ `gemini-3.5-flash-lite` / `gemini-3.1-flash-lite`)*
  - Production hiện chạy: Primary **`gemini-3.5-flash-lite`** + Failover **`groq / llama-3.3-70b-versatile`** (`autoFailover: true`).
  - `cheat_sheet_demo_va_phan_bien_1312.md:69, 81` ghi Failover là `groq / qwen/qwen3.8-27b`.
- **Phương án xử lý an toàn:** Không cần đổi model vội nếu AI Chat đang trả lời mượt (`2,99s – 4,94s`), chỉ cần **cập nhật lời thoại khớp với màn hình `/admin/ai-config`** (`Gemini 3.5 Flash Lite` + Failover `Groq Llama 3.3 70B Versatile`). Nếu bạn muốn chuẩn hóa về `gemini-2.5-flash`, cần xóa `"gemini-2.5-flash"` khỏi `deprecated` tại `unified-llm.service.ts:568` trước khi đổi trong Admin.

---

### 🟢 `[KHÔNG ẢNH HƯỞNG DEMO - GIỮ NGUYÊN]` — 4 điểm nhỏ ghi nhận

1. **Timeline 6 bước trên `/warranties` khi chưa đăng nhập (`Guest`):**
   - `apps/web/src/pages/public/WarrantiesPage.jsx:419, 618-631` chỉ gọi `setLookupResult(response.data)` mà chưa gọi `setSelectedWarranty(response.data)`, nên ở chế độ Guest chỉ hiện thẻ tóm tắt (`Còn bảo hành`, `BH-SN-PCMALL-I512400F-2026-01`, `Đơn #40`, mô tả `> 90°C`). Khi demo ở **Cửa sổ 1 (đã đăng nhập `customer@cnm.local`)** hoặc **Cửa sổ 3 (`/tech/warranties`)**, Timeline 6 bước hiển thị đầy đủ. *(Có thể giữ nguyên hoặc bổ sung 1 dòng `setSelectedWarranty(response.data)` nếu tiện rebuild).*
2. **2 tên file `.txt` cũ trong danh sách tài liệu RAG (`/admin/ai-documents`) bị lỗi encoding tên file:**
   - `trÃ_nh_tá___chá__n_chá__n_tÆ_Æ_ng_thÃ_ch_pc.txt` (`25` chunks) và `1._Giá__i_thiá__u_chung_vá___pháº_n_cá__ng_mÃ_.txt` (`16` chunks) — cả 2 đều `indexStatus: "ready"`, không ảnh hưởng chất lượng truy xuất RAG (`1.988` vectors). Giữ nguyên để tránh phải reindex lại ChromaDB trước ngày bảo vệ.
3. **Header bảo mật trùng nhẹ giữa Nginx và Helmet trên `/api/*`:**
   - `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options` xuất hiện 2 giá trị; không gây lỗi trình duyệt/API. Giữ nguyên.
4. **File `services/ai-service/data_store/chroma_db/chroma.sqlite3` modified ở local git:**
   - Không ảnh hưởng Production. Chạy `git checkout -- services/ai-service/data_store/chroma_db/chroma.sqlite3` khi cần làm sạch working tree trước khi commit bản vá.

---

## 6. XÁC NHẬN AN TOÀN SAU KIỂM TRA

- **Số lần đăng nhập đã sử dụng trên Production (`https://pcmall.id.vn`):** **`4 / 10`** (trong cửa sổ 15 phút), gồm đúng 1 lần cho `customer@cnm.local`, `sales@cnm.local`, `tech1@cnm.local`, `admin@cnm.local`. Toàn bộ kiểm tra chuyên sâu đợt 2 và kiểm tra RBAC đều tái sử dụng JWT đã lưu (**`0`** lần đăng nhập thêm).
- **Dữ liệu ghi / dữ liệu rác trên Production:** **`0`** đơn hàng được đặt (`orderSubmitted: false`), **`0`** sản phẩm bị thêm vào giỏ hàng server (`customerCartCountBefore: 0 → customerCartCountAfter: 0`), **`0`** tin nhắn lưu vào `ai_chat_history` (test AI ở vai trò Guest), **`0`** ticket/RMA mới, **`0`** tài khoản bị khóa.
- **Tính toàn vẹn dữ liệu demo `SN-PCMALL-I512400F-2026-01`:** Đã kiểm chứng lại sau khi kết thúc toàn bộ kịch bản — **nguyên vẹn 100%** (`warrantyId: 1`, `warrantyCode: BH-SN-PCMALL-I512400F-2026-01`, `status: ACTIVE`, `36 tháng`, đơn `#40`, RMA `#1` `status: RECEIVED`, mô tả lỗi quá nhiệt trên `90°C`).
- **Mã nguồn Local:** Không chỉnh sửa bất kỳ tệp mã nguồn nào; chỉ xuất báo cáo kiểm duyệt này tại `docs/PRE_DEFENSE_FINAL_CHECK_1212.md`.



---

## 7. CẬP NHẬT SAU KHI KHẮC PHỤC TRIỆT ĐỂ CẢ 3 NHÓM VẤN ĐỀ (LOCAL — ĐÃ VERIFY 100%)

Sau khi được duyệt, toàn bộ 3 nhóm vấn đề đã được vá triệt để trên mã nguồn Local và kiểm chứng lại bằng toàn bộ bộ test tự động (`333/333 pass`, `0` lỗi build):

| Nhóm | Hạng mục đã khắc phục | Tệp đã chỉnh sửa | Kiểm chứng sau vá |
| :-: | :--- | :--- | :--- |
| **Nhóm 1** | **#1 Coupon `FIXED`/`PERCENT` trả `0 đ`** | `services/api/src/modules/coupons/coupons.service.ts`, `coupons.controller.ts`, `tests/promotions-coupons.test.ts` | Thêm test #5 kiểm chứng `FIXED` (`50.000đ`) & `PERCENT` (`10%`, cap `200.000đ`) — **PASS**. |
| **Nhóm 1** | **#2 `suggest-build` lệch `cooling_socket`** | `services/api/src/modules/pc-builder/pc-builder.service.ts`, `src/__tests__/pc-builder.integration.test.ts` | Đồng nhất `getCoolerSockets()` + `socketMatches()` ở bước chọn tản nhiệt & bước tối ưu ngân sách; kiểm chứng cả **3/3 phương án** (`bestValue`, `bestPerformance`, `budgetSafe`) đều `score >= 90` & `READY` — **PASS**. |
| **Nhóm 2** | **#3 Nút `1-Click Auto Fix` trên XAI Drawer** | `apps/web/src/pages/public/PcBuilderPage.jsx`, `apps/web/src/components/pc-builder/__tests__/XAIExplanationDrawer.test.jsx` | Truyền prop `onNavigateComponent` đóng drawer & cuộn tới danh mục linh kiện cần đổi; thêm Vitest kiểm chứng — **PASS**. |
| **Nhóm 2** | **#4 Đồng bộ Model AI** | `services/api/src/modules/ai/ai-rule.service.ts`, `apps/web/src/pages/admin/AdminAiConfigPage.jsx` | Đồng bộ nhất quán `gemini-3.5-flash-lite` (alternate `gemini-3.1-flash-lite`) + failover `groq / llama-3.3-70b-versatile` giữa `ai-rule.service`, `unified-llm.service`, `question_engine.py` và Admin UI — **PASS**. |
| **Nhóm 2** | **#5 Timeline 6 bước cho Guest trên `/warranties`** | `apps/web/src/pages/public/WarrantiesPage.jsx` | `runLookupQuery` tự set `selectedWarranty` + đọc `latestRequest.timeline` để Guest tra cứu serial thấy ngay đủ 6 bước Timeline — **PASS**. |
| **Nhóm 3** | **#6 Tên hiển thị 2 file RAG mojibake** | `services/ai-service/main.py`, `services/ai-service/test_document_library.py`, `apps/web/src/pages/admin/AdminAiConfigPage.jsx` | Chuẩn hóa tên hiển thị tiếng Việt sạch (`title` + `displayFileName`) mà vẫn giữ nguyên `fileName` làm khóa API và giữ nguyên `1.988` vectors ChromaDB — **PASS**. |
| **Nhóm 3** | **#7 Trùng lặp Security Headers Nginx/Helmet** | `nginx/nginx.conf` | Thêm `proxy_hide_header` ở `location /api/` và `location ^~ /uploads/` để Nginx xuất đúng 1 bộ header chuẩn duy nhất. |
| **Nhóm 3** | **#8 Tối ưu tải ảnh `/pc-builder`** | `apps/web/src/components/pc-builder/BuilderProductCard.jsx` | Bổ sung `loading="lazy"` song song `decoding="async"` giảm tải 100 ảnh cùng lúc khi cold-load. |
| **Nhóm 3** | **#9 Vệ sinh môi trường test Local** | `services/api/src/services/email.service.ts` + hoàn trả `chroma.sqlite3` | Chặn gọi Gmail SMTP thật khi `NODE_ENV=test` (hết log `535 BadCredentials`), giảm thời gian test xuống `93,96 s`. |

### Kết quả kiểm thử lại toàn hệ thống ở Local sau khi vá
- **`services/api`:** `tsc --noEmit` (`0` lỗi) · `npm test` (**265/265 pass**, 74 suites, `0` fail, `0` skip, `93,96 s`).
- **`apps/web`:** `tsc --noEmit` (`0` lỗi) · `vitest run` (**20/20 pass**, 3 files) · `vite build` (`0` lỗi, 275 modules, `20,50 s`).
- **`services/ai-service`:** `compileall` (`0` lỗi) · `pytest` (**48/48 pass**, `0` fail, `0` skip, `9,92 s`).
- **Tổng cộng:** **333 / 333 tests PASS (`100%`)** — Sẵn sàng commit & deploy lên Production `https://pcmall.id.vn` khi người dùng xác nhận!


---

## 8. KẾT QUẢ HẬU KIỂM TRỰC TIẾP TRÊN PRODUCTION `https://pcmall.id.vn` SAU DEPLOY (CHỐT SẴN SÀNG BẢO VỆ)

> ### 🟢 KẾT LUẬN CUỐI CÙNG: SẴN SÀNG 100% BẢO VỆ (13/12/2026)

- **Commits đã triển khai thành công lên EC2 (qua GitHub Actions CI/CD):** `03346f3` + `445815f`
- **Trạng thái 5 container Production:** `cnm_nginx_prod`, `cnm_web_prod`, `cnm_api_prod`, `cnm_ai_service_prod`, `cnm_mysql_prod` — **5/5 `healthy`**, ổ đĩa trống **`5.7 GB` (`70%`)**, không còn lỗi `seed-reviews` khi khởi động `api`.

| Hạng mục hậu kiểm live trên `https://pcmall.id.vn` | Kết quả | Bằng chứng thực đo (12/12/2026 09:15 GMT+7) |
| :--- | :---: | :--- |
| **#1 Mã giảm giá Production** (`POST /api/coupons/validate`) | 🟢 MƯỢT | `PCMALL50K` (`3.599.000đ` → giảm **`50.000đ`**, còn `3.549.000đ`) · `PCMALL10` (`3.000.000đ` → giảm **`300.000đ`**, còn `2.700.000đ`) · `VIPBUILD` (`20.000.000đ` → giảm **`1.000.000đ`**, còn `19.000.000đ`). |
| **#2 Gợi ý PC Builder 20Tr Gaming** (`POST /api/pc-builder/suggest-build`) | 🟢 MƯỢT | **`1.612 ms`** · **3/3 phương án đều `100/100 READY`, `0` blocker**: `Best Value` (`20.976.000đ`, 8 LK), `Best Performance` (`22.898.000đ`, 8 LK), `Budget Safe` (`17.825.000đ`, 8 LK). |
| **#3 XAI Drawer `1-Click Auto Fix`** (`/pc-builder`) | 🟢 MƯỢT | `hasQuickFixHeader: true`, hiện đủ nút **`Đổi Vi xử lý (CPU)`** & **`Đổi bo mạch chủ`**, bấm trực tiếp tự đóng drawer & nhảy sang Mainboard (`autoFixNavigated: true`), **`0` lỗi console/page**. |
| **#4 Đồng bộ Model AI & 4 đèn hệ thống** | 🟢 MƯỢT | `API: UP` · `MySQL: UP` · `AI Service: UP (1.988 vectors)` · Primary **`gemini-3.5-flash-lite`** + Failover **`groq / llama-3.3-70b-versatile`**. |
| **#5 Timeline 6 bước cho Guest** (`/warranties?lookup=SN-PCMALL-I512400F-2026-01`) | 🟢 MƯỢT | Tự động render đủ **`6/6` bước Timeline** (`Đã tiếp nhận → Đang kiểm tra → Đang sửa → Chờ linh kiện → Đổi mới → Hoàn tất`), `CPU Intel Core i5-12400F`, lỗi `> 90°C`, **`0` lỗi**. |
| **#6 Tài liệu RAG sạch tiếng Việt** (`/admin/ai-documents`) | 🟢 MƯỢT | Hiện sạch *"Trình tự chọn chuẩn tương thích PC"* & *"1. Giới thiệu chung về phần cứng máy tính"*, **`hasMojibakeLeft: false`**, **`0` lỗi**, bảo toàn nguyên **`1.988` vectors ChromaDB**. |
| **#7 Security Headers không trùng lặp** (`/api/health`) | 🟢 MƯỢT | `hasAnyDuplicateComma: false` — đúng 1 lớp `HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`. |
| **#8 Tối ưu Lazy Image** (`/pc-builder`) | 🟢 MƯỢT | `100 / 100` ảnh linh kiện đã mang `loading="lazy" decoding="async"`. |
| **#9 An toàn dữ liệu & Rate Limit** | 🟢 MƯỢT | Hậu kiểm dùng đúng **`2/10`** lượt login, `SN-PCMALL-I512400F-2026-01` nguyên vẹn `ACTIVE` + RMA `#1` `RECEIVED`, giỏ hàng Customer giữ nguyên `0` món. |
