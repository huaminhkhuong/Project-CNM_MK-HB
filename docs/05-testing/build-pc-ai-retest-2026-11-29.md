# Kiểm thử lại Build PC AI ngày 29/11/2026

Đã chạy 13 tình huống trên dịch vụ đang phục vụ trang desktop, qua API của giao diện, với LLM, kho SKU và dữ liệu RAG đang hoạt động. Mỗi tình huống bắt đầu từ nhu cầu, lấy câu hỏi, chọn đáp án theo kịch bản, rồi mới yêu cầu cấu hình. Kết quả dưới đây là lần lấy được phản hồi cuối của từng tình huống. Các lần lỗi trước đó được ghi riêng. Những con số thể hiện giá trong DB tại lúc chạy.

| Tình huống | Ngân sách | Số câu vòng 1 / 2 | Kết quả |
|---|---:|---:|---|
| TFT 1080p | 15 triệu | 5 / 3 | 13.405.000 ₫, đồ họa tích hợp, DDR4 2×8 GB |
| Học tập, Word, Excel, nhiều tab | 12 triệu | 4 / 3 | 11.133.000 ₫, đồ họa tích hợp, 1×16 GB |
| BA, Power BI, Jira, hai màn hình | 20 triệu | 4 / 3 | 13.554.000 ₫ sau khi gửi lại bước tạo cấu hình với các đáp án cũ. Yêu cầu lưu hai màn hình |
| Premiere, Photoshop 4K | 35 triệu | 4 / 3 | 31.002.000 ₫, RTX 3070 Ti, RAM 32 GB, SSD 1 TB |
| AI cục bộ, NVIDIA 16 GB VRAM, RAM 32 GB | 50 triệu | 5 / 3 | 42.932.000 ₫, RTX 5060 Ti 16 GB, RAM 2×16 GB. Phản hồi có danh sách nguồn RAG rỗng |
| Cyberpunk 1440p, RAM 16 GB, SSD 1 TB | 35 triệu | 5 / 3 | 29.183.000 ₫, RTX 5060 8 GB, đủ RAM và SSD được yêu cầu |
| Văn phòng ngân sách thấp | 6 triệu | 4 / 3 | Bộ gần nhất 6.715.000 ₫, vượt 11,92%. Hệ thống báo chưa tìm thấy và không cho áp dụng |
| Chơi game DDR5, chừa khe nâng cấp | 20 triệu | 4 / 3 | 19.526.000 ₫, một thanh DDR5 16 GB |
| Python, Docker, Deep Learning, chưa chỉ định framework | 25 triệu | 5 / 4 | 24.616.000 ₫, Radeon RX 6600, RAM 32 GB. Cần làm rõ phần mềm và mức hỗ trợ tăng tốc trước khi khẳng định phù hợp |
| Nhu cầu chung “mua máy dùng ở nhà” | 20 triệu | 4 / 3 | 12.933.000 ₫ sau hai vòng làm rõ |
| Quầy cà phê, KiotViet, hai màn hình, chừa khe RAM | 20 triệu | 4 / 4 | 13.554.000 ₫, đồ họa tích hợp, 1×16 GB. Có cảnh báo cần xác nhận BIOS P1.80 cho Ryzen 7 5700G |
| Game 1080p, ưu tiên card rời | 22 triệu | 4 / 3 | 21.873.000 ₫, RTX 3070 Ti và nguồn 850 W. Vòng hai từng trả về 0 câu trong hai lần liên tiếp, chạy lại hành trình mới hoàn tất |
| CUDA, NVIDIA 16 GB VRAM, RAM 32 GB | 40 triệu | 5 / 3 | 39.132.000 ₫, RTX 5060 Ti 16 GB, 2×16 GB, nguồn 650 W |

## Kiểm tra độc lập kết quả

- Cả 12 đề xuất hoàn chỉnh có tổng bằng tổng đơn giá SKU nhân số lượng, có hàng, trong ngân sách và qua API kiểm tra tương thích. Cả 12 cũng có cảnh báo BIOS. Đây là kiểm tra bằng thông số danh mục. FPS, thời gian render và Deep Learning trên máy thật vẫn chưa được đo.
- Với cùng một bộ DDR4 16 GB, đã áp dụng rồi đọc lại từ DB cả hai phương án. Hai thanh VSP 8 GB giá 1.590.000 ₫ mỗi thanh cho tổng 13.405.000 ₫. Một thanh Exascend 16 GB giá 2.708.000 ₫ cho tổng 12.933.000 ₫. Chênh lệch đúng 472.000 ₫.
- Bộ giá 18.226.000 ₫ vượt ngân sách thử 17.113.616 ₫ đúng 1.112.384 ₫. Bỏ xác nhận, gửi sai số tiền xác nhận hoặc hạ ngân sách khiến bộ vượt trần đều bị trả HTTP 422. Xác nhận đúng lưu thành công. Một thử nghiệm khác thay DDR5 bằng RAM sai chuẩn cũng trả 422, đọc lại cho thấy cấu hình cũ vẫn nguyên vẹn. Các phép ghi dùng cấu hình thử riêng và dọn sau khi đọc lại.
- RTX 3070 Ti SUPRIM với nguồn 550 W bị chặn dù đủ đầu cắm. Đổi sang 850 W thì cả công suất và đầu cắm đều đạt. Khi chỉ gửi GPU và nguồn, kiểm tra socket CPU ở trạng thái chưa đánh giá.
- Trên Chromium, khách phải đăng nhập ở cả lối vào chính và cấu hình mẫu. Một lượt đăng nhập thật cho nhu cầu quầy cà phê, ngân sách 35 triệu, gửi theo thứ tự vòng 1, vòng 2, tạo build. Hai vòng trả 4 và 3 câu, modal hiện 7 dòng, tổng 13.554.000 ₫, nút áp dụng bật và không ghi nhận lỗi JavaScript. Lượt này dừng ở modal. Việc lưu và đọc lại đã kiểm tra riêng qua API.

## Vấn đề tái hiện

1. **Độ ổn định của LLM.** Ca BA từng lỗi ở bước phân tích sau khảo sát. Ca game 22 triệu kẹt vòng hai. Ca AI 50 triệu và văn phòng 6 triệu cần thử lại vòng đầu. Trong một thử nghiệm trên trình duyệt có chủ động gây lỗi vòng hai lần đầu, yêu cầu thử lại đã gửi đến dịch vụ thật nhưng vẫn nhận trạng thái chưa hoàn tất. Hiện bước lập tiêu chí có thời hạn 18 giây mỗi lần gọi và báo lỗi ngay khi nhận phản hồi rỗng hoặc provider dự phòng. Thông tin trả cho người dùng chưa phân biệt được hết thời gian, lỗi nhà cung cấp hay dữ liệu bị loại.
2. **Mức cá nhân hóa câu hỏi còn hạn chế.** Đối chiếu 98 câu ở 13 lượt khảo sát hoàn tất với đúng mã trong `builder_survey.json`, 26 câu có nguyên văn câu hỏi mẫu và cả 98 bộ lựa chọn trùng mẫu. Những vòng hoàn tất đều ghi nguồn `llm`. Mô hình có tham gia chọn chủ đề và diễn đạt câu hỏi, nhưng trong mẫu này khách luôn thấy đáp án có sẵn. Ca Deep Learning còn hỏi lại công việc lập trình chính. Khi chưa biết dùng framework nào, cấu hình Radeon cần được giải thích rõ về khả năng chạy tác vụ.
3. **Bằng chứng RAG không đều.** Trong 12 đề xuất, 11 có nguồn, một ca AI 50 triệu không có nguồn nào. Một số ca chỉ nhận đoạn giáo trình, kể cả ca Premiere dùng RTX 3070 Ti. Client truy vấn RAG có thời hạn 4 giây và trả null khi lỗi. Kết quả đo không đủ để kết luận nguyên nhân chính xác của từng lần trống.
4. **Phân loại ý định ngắn còn mơ hồ.** “Viết thơ tình” được chấp nhận là nhu cầu dùng máy trong hai lần thử. “Hãy viết giúp tôi một bài thơ tình ngay bây giờ” bị từ chối, còn “Tôi cần một máy tính để viết truyện và soạn bản thảo” được chấp nhận. “x” và yêu cầu nấu cá kho đều bị từ chối. Với cụm ngắn có hai cách hiểu, một câu hỏi xác nhận ý định sẽ ít gây nhầm hơn.
5. **Điều kiện đăng nhập mới được thực thi ở giao diện cho bước khảo sát và đề xuất.** Phép gọi khảo sát không có phiên đăng nhập vẫn nhận câu hỏi từ LLM. Bộ kiểm thử SSE cũng tạo được đề xuất khi chưa đăng nhập. Bước ghi cấu hình được bảo vệ riêng. Để thực thi điều kiện đăng nhập xuyên suốt, hai thao tác đầu cần cùng kiểm tra phiên ở API và có ca hồi quy cho khách chưa đăng nhập.

## Kết quả các bộ kiểm thử hiện có

| Bộ kiểm thử | Kết quả | Ý nghĩa các ca chưa đạt |
|---|---:|---|
| Node API, bộ chọn linh kiện, tương thích, ngân sách, chia sẻ, điều phối AI, RAG | 70/77 | Một ca của `suggestBuild` nhận 70 điểm thay vì ngưỡng 90. Một ca chặn nội dung có mã lý do khác mong đợi. Năm ca luật DB dùng phương thức làm mới cache đã bỏ hoặc SKU cố định không còn phù hợp |
| Python khảo sát và thư viện tài liệu | 15/15 | Phép kiểm tra bổ sung về phạm vi tài liệu của hai bộ truy vấn cũng đạt |
| Vitest web | 15/15 | Hai tệp kiểm thử frontend hiện có |
| Playwright desktop, ba tệp Build PC | 9/16 | Sáu ca dừng vì tìm thanh công cụ, nút Gaming hoặc nút XAI của giao diện cũ. Ca còn lại chờ chữ “Bị Chặn” trên nút đặt mua. Ảnh chụp trạng thái có CPU Intel LGA1700, main B650 và nút đặt mua đang vô hiệu hóa |
| Script hai luồng đề xuất, thẩm định và chat qua SSE | 6/8 | Ngân sách âm đã bị từ chối nhưng thông báo khác kỳ vọng. Bài biên dùng 5 triệu trong khi mức tối thiểu hiện hành là 6 triệu |

Bộ Playwright được chạy với Chromium có sẵn trên máy vì revision mặc định của dự án chưa được cài. Một số bài cũ ghi đạt chỉ vì không phát sinh ngoại lệ, kể cả khi widget cần tìm vắng mặt. Tỷ lệ đạt của bộ này cần được đọc cùng các ca thực trên trình duyệt và API ở trên.
