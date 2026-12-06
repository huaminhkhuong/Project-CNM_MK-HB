# Kế hoạch triển khai PC Builder AI

Tài liệu này đặc tả luồng đề xuất cấu hình PC để bàn cho người có kiến thức cơ bản về máy tính. Các tên trường, mã trạng thái và ngưỡng triển khai mới là thiết kế đề xuất. Mã nguồn hiện tại được đối chiếu tại commit `3347a36`. Các ví dụ dùng dữ liệu giả lập để mô tả hành vi.

- [Mục tiêu và flow](#muc-tieu)
- [Hồ sơ nhu cầu và khảo sát](#ho-so-va-khao-sat)
- [RAG, catalog và pool 32 SKU](#rag-va-pool)
- [Gemini chọn build và bổ sung tối đa 16 SKU](#gemini-chon-build)
- [Trả kết quả và áp dụng](#ket-qua-va-ap-dung)
- [Kiểm thử và bàn giao](#kiem-thu-va-ban-giao)

<a id="muc-tieu"></a>

## 1. Kết quả cần đạt

1. Khi tải vòng 1, **một request Gemini trả cả hồ sơ nhu cầu và 4–5 câu hỏi**. Tag nội bộ chuẩn hóa bằng tiếng Anh, còn lời khách và câu hỏi hiển thị giữ tiếng Việt.
2. Khi tải vòng 2, **một request Gemini** dùng lại hồ sơ và đáp án vòng 1 để tạo 3–5 câu hỏi. Cả hai vòng có **0 lần truy vấn RAG**.
3. Sau khảo sát, backend tổng hợp yêu cầu, truy xuất tài liệu RAG và đọc catalog. RAG giúp Gemini hiểu vai trò linh kiện, thứ tự ưu tiên theo tác vụ và những đánh đổi khi lập cấu hình.
4. Backend chuẩn bị pool tối đa **32 SKU**. Trong pool có ít nhất một cấu hình hoàn chỉnh qua kiểm tra và mỗi SKU thuộc ít nhất một tổ hợp đã qua kiểm tra.
5. Gemini nhận hồ sơ, đáp án, tài liệu và toàn bộ pool để **chọn linh kiện lẫn giải thích trong cùng một lượt**. Backend kiểm tra lại tổ hợp cụ thể Gemini đề xuất.
6. Khi có căn cứ, backend bổ sung tối đa **16 SKU mới** có liên quan trực tiếp đến điểm thiếu. Lượt chọn lại nhận pool gộp tối đa **48 SKU**. Mỗi lần tạo đề xuất với cùng bộ yêu cầu có tối đa **hai lượt gọi Gemini để chọn build**.
7. Khách có thể xem, chỉnh nhu cầu, thử lại đúng bước và áp dụng cấu hình. Giá, tồn kho, yêu cầu khách và tương thích được kiểm tra lại lúc áp dụng.

Phạm vi sửa gồm wizard khảo sát, API câu hỏi, API đề xuất AI và phần hiển thị kết quả. Luồng tự lắp, chat, RAG quản trị, kiểm tra tương thích, thẩm định và báo giá thay thế tiếp tục dùng các contract hiện có. Đề xuất tận dụng dữ liệu phiên khảo sát đang lưu phía web và các bảng catalog hiện có, chưa cần migration database.

## 2. Mốc đối chiếu trong repo

| Điểm vào hiện tại | Hành vi liên quan | Thay đổi cần đạt |
| --- | --- | --- |
| `POST /api/ai/builder/questions` và GET tương thích | API chuyển sang Python. Đường xử lý khảo sát đã đo gọi Gemini để phân loại rồi gọi lần nữa để sinh câu hỏi vòng 1. | Gộp hai công việc vào một request Gemini vòng 1, chuyển hồ sơ xuyên hai vòng và gắn đáp án từ danh mục đã duyệt. Không truy xuất RAG trong khảo sát. |
| `generate_dynamic_questions()` | Chọn chủ đề từ danh mục. `valid_wording()` có thể đổi câu của Gemini về câu mẫu. | Gemini xử lý ngữ nghĩa bằng prompt. Backend kiểm tra cấu trúc, dữ liệu đã biết và điều kiện nhánh. Ghi riêng trường hợp dùng câu mẫu. |
| `buildVerifiedProposal()` | RAG theo nhu cầu, LLM lập tiêu chí, backend tìm tổ hợp, có thể lấy nguồn theo model rồi hỏi LLM chọn giữa hai nhánh đồ họa. | Dùng tiêu chí đã tổng hợp sau khảo sát, tạo pool từ cấu hình hoàn chỉnh, cho Gemini chọn SKU trực tiếp trong pool có kiểm soát. |
| `streamAiSuggestBuild()` | Gọi thêm LLM để giải thích phương án đã chốt. | Nhận lựa chọn và lý do từ cùng một phản hồi. SSE vẫn báo tiến độ, kết quả và lỗi. |
| `applyProposal()` | Khóa và kiểm tra build, SKU, giá, tồn kho, vị trí và điều kiện tương thích. | Tái sử dụng với dữ liệu đề xuất đã xác thực và tổng vượt ngân sách mà khách đã chấp nhận, nếu có. |

Mã cần đối chiếu khi triển khai. [Wizard](../../apps/web/src/components/pc-builder/RequirementWizardModal.jsx) · [Question engine](../../services/ai-service/src/generation/question_engine.py) · [API Python](../../services/ai-service/main.py) · [Dịch vụ build](../../services/api/src/modules/pc-builder/pc-builder.service.ts) · [Bộ tìm tổ hợp](../../services/api/src/modules/pc-builder/catalog-proposal.ts). Tài liệu [đề xuất RAG trước đây](de-xuat-rag-llm-build-pc.md) ghi nhận flow và kết quả thử lịch sử. Thiết kế mục tiêu cho luồng mới nằm trong tài liệu này.

## 3. Luồng tổng thể và các điểm dừng

```mermaid
flowchart TD
    A[Nhập nhu cầu và ngân sách] --> B[Một request Gemini trả hồ sơ và câu hỏi vòng 1]
    B --> D[Khách trả lời vòng 1]
    D --> E[Một request Gemini tạo vòng 2 từ hồ sơ và đáp án]
    E --> F[Khách trả lời vòng 2]
    F --> G[Backend tổng hợp và xác thực yêu cầu]
    G --> H[RAG tìm tài liệu theo tác vụ]
    G --> I[Đọc catalog và tìm cấu hình tham chiếu]
    I --> J{Có cấu hình hoàn chỉnh trong pool?}
    J -- Chưa --> K[Mở rộng tìm trong catalog]
    K --> L{Tìm được phương án?}
    L -- Chưa --> M[Báo điều kiện còn vướng]
    L -- Có --> N[Gemini chọn và giải thích từ pool tối đa 32 SKU]
    J -- Có --> N
    H --> N
    N --> O[Backend kiểm tra phản hồi và tổ hợp SKU]
    O -- Đạt --> P[Hiển thị cấu hình]
    O -- Thiếu quyết định của khách --> Q[Hỏi một ý cụ thể và giữ khảo sát]
    O -- Có thể sửa --> R[Chọn lại một lần, thêm tối đa 16 SKU nếu có căn cứ]
    R --> S[Kiểm tra lại hoặc dùng cấu hình tham chiếu còn hợp lệ]
    S -- Có phương án --> P
    S -- Không có phương án --> M
    P --> T[Khách xác nhận áp dụng]
    T --> U[Kiểm tra lại trong giao dịch và lưu build]
```

Mở rộng tìm trong catalog là tăng phạm vi kiểm tra của backend trước khi tạo pool. Bổ sung tối đa 16 SKU là thay đổi dữ liệu có mặt trong prompt sau khi Gemini đã phản hồi lượt đầu. Hai thao tác có bộ đếm riêng.

## 4. Bước 0. Đo mốc trước khi thay đổi

1. Chọn bộ case cố định đủ các nhóm văn phòng, gaming, dựng nội dung, máy tại quầy và nhu cầu hỗn hợp. Dùng các ca ở mục 12. Giữ nguyên văn nhu cầu, ngân sách, đáp án và snapshot catalog cho phép so sánh.
2. Với mỗi case, ghi thời gian phân loại, tạo câu hỏi mỗi vòng, RAG khảo sát, rà soát đáp án, tổng thời gian của từng vòng. Với bước build, ghi số lượt gọi model, thời gian đọc kho, truy xuất tri thức, tìm tổ hợp và thời gian đến kết quả cuối.
3. Ghi phiên bản prompt, cấu hình model, số lần thử thực tế và trạng thái lần đo. Tính trung vị, P95, tỷ lệ thành công và tỷ lệ dùng câu mẫu. Công bố số mẫu của mỗi phép đo.
4. Chạy lại sau từng đợt với cùng đầu vào và catalog. Dữ liệu provider thật dùng để đánh giá thời gian và chất lượng. Dữ liệu mock dùng để kiểm tra quy tắc, số lần gọi và các lỗi hiếm.

Đầu ra của bước này là một bảng mốc có dữ liệu so sánh. Nếu chỉ đo được test mock, đánh dấu rõ phần hiệu năng provider thật còn chờ đo.

<a id="ho-so-va-khao-sat"></a>

## 5. Bước 1. Tạo hồ sơ nhu cầu

### 5.1. Nhận và giữ dữ liệu gốc

- Frontend gửi nguyên văn mô tả, ngân sách, chế độ preset hoặc tự nhập và số vòng. Backend xác thực kiểu dữ liệu, nội dung rỗng và ngân sách theo hợp đồng PC Builder. Giữ văn bản gốc cho đối chiếu bằng chứng, đồng thời tạo bản chuẩn hóa cho việc so khớp.
- Quy tắc chuẩn hóa gồm Unicode, khoảng trắng, tiền và kiểu dữ liệu. Phủ định như “không chơi game” và các cụm “ít nhất”, “không quá”, “đã có” phải còn nguyên nghĩa.
- Mô tả, đáp án, tag và đoạn RAG là dữ liệu gửi vào từng trường riêng. Các hướng dẫn điều khiển kết quả nằm trong system prompt. Giá trị từ người dùng, tài liệu hoặc model đều qua kiểm tra trước khi trở thành dữ liệu nghiệp vụ.

### 5.2. Contract hồ sơ đề xuất

```json
{
  "version": 1,
  "domain": "office",
  "tags": ["office_accounting", "microsoft_excel", "multi_monitor"],
  "facts": [
    {
      "key": "display_count",
      "value": 2,
      "state": "confirmed",
      "source": "original_need",
      "evidence": "dùng hai màn hình"
    },
    {
      "key": "gaming",
      "value": false,
      "state": "confirmed",
      "source": "original_need",
      "evidence": "không chơi game"
    }
  ],
  "openTopics": ["display_ports", "multitask_habit", "local_files"]
}
```

| Trường | Quy tắc xác thực và sử dụng |
| --- | --- |
| `version` | Kiểm đúng phiên bản schema. Trường hợp hồ sơ cũ hoặc thiếu thì phục hồi ở lần sinh câu hỏi thích hợp. |
| `domain` | Dùng nhóm hiện có trong danh mục khảo sát. Chỉ chuyển nhóm không hợp lệ thành lỗi khi nội dung thực sự ngoài phạm vi PC để bàn. Nghề ít gặp có thể dùng nhóm tổng quát. |
| `tags` | Dùng tiếng Anh `snake_case`, bỏ trùng, ánh xạ alias về bộ tag đã duyệt. Tag ngoài bộ từ vựng có thể giữ như gợi ý tìm kiếm đã làm sạch hoặc bỏ qua. Chỉ trường có quy tắc xác thực mới ảnh hưởng quyết định có tính bắt buộc. |
| `facts` | Kiểm key, kiểu giá trị, đơn vị, phủ định và bằng chứng. Số màn hình, HDMI, RAM, SSD và VRAM là các trường riêng. |
| `state` | `confirmed` khi đối chiếu được lời khách hoặc mã đáp án. `inferred` dùng làm ưu tiên tìm kiếm. `unknown` được giữ để xử lý tiếp nếu ảnh hưởng đến build. |
| `source` | Mô tả gốc hoặc mã câu hỏi và mã đáp án. Lưu dấu vết đủ để xác định đâu là lời khách, đâu là suy luận. |
| `openTopics` | Gợi ý cho prompt tạo câu hỏi. Backend vẫn kiểm tra lại chủ đề đã xác nhận và điều kiện của nhánh trước khi dùng. |

Ví dụ `gaming = false` loại câu hỏi game. Nó vẫn cho phép một cấu hình có card rời nếu công việc thực tế hay yêu cầu xuất hình cần đến. Tương tự “dựng video 4K” mô tả công việc và chưa xác nhận màn hình máy đang dùng là 4K.

### 5.3. Điểm sửa và tiêu chí

Trong `generate_dynamic_questions()`, gộp nhiệm vụ của prompt `CLASSIFY` với prompt tạo câu hỏi vòng 1. Gửi mô tả gốc, ngân sách và danh mục chủ đề theo từng nhóm trong một request. Chỉ dẫn Gemini xác định nhóm và ý đã biết, sau đó chọn 4–5 chủ đề còn thiếu và diễn đạt câu hỏi. Gemini trả một JSON dạng `{ "need_profile": { ... }, "questions": [{ "topicId": "...", "label": "..." }] }`.

Backend kiểm tra hồ sơ trước, sau đó kiểm tra các chủ đề Gemini chọn theo nhóm đã xác thực và dữ kiện khách đã xác nhận. Toàn bộ việc kiểm tra và gắn đáp án diễn ra cục bộ. Không gọi Gemini lần hai để xác nhận phân loại hoặc sinh lại câu. Hồ sơ hợp lệ được trả cùng kết quả vòng 1 để tái sử dụng cho vòng 2 và khi truy xuất RAG sau khảo sát. Nếu số câu chưa đủ, trả lỗi vòng 1, giữ mô tả và ngân sách, có thể giữ hồ sơ đã xác thực. Khi khách chủ động thử lại, lượt mới có giới hạn một request Gemini. [Question engine](../../services/ai-service/src/generation/question_engine.py)

Kiểm thử tối thiểu có yêu cầu rõ, phủ định, dữ liệu số với nhiều loại linh kiện, mô tả nghề ít gặp, model trả tag ngoài danh mục và model trích dẫn một cụm không có trong lời khách. Kết quả đạt khi tag vẫn có ích để tìm kiếm mà yêu cầu bắt buộc khớp dữ liệu đã xác nhận.

## 6. Bước 2 và 3. Tạo hai vòng câu hỏi

### 6.1. Đầu vào và mục tiêu từng vòng

| Vòng | Đầu vào Gemini | Câu hỏi cần tạo |
| --- | --- | --- |
| 1 | Mô tả nguyên văn, ngân sách, nhóm nhu cầu và danh mục chủ đề cùng lựa chọn tương ứng. | Cùng một phản hồi có hồ sơ nhu cầu và 4–5 câu về phần mềm, mức tải hoặc nhu cầu còn thiếu có thể thay đổi build. |
| 2 | Toàn bộ ngữ cảnh trên, câu hỏi vòng 1, `topic`, `answerValue` và nhãn đáp án khách thực sự đã chọn. | 3–5 câu đi sâu theo nhánh đã xác nhận. Ưu tiên thông tin còn thiếu về đa nhiệm, dữ liệu, màn hình, mức tải hoặc nâng cấp nếu có liên quan. |

Prompt yêu cầu mỗi câu làm rõ một ý có thể thay đổi cấu hình, dùng từ người mua phổ thông hiểu và tránh hỏi lại bằng câu chữ khác. Gửi cả nội dung gốc lẫn các trường cấu trúc để model nhận ra ngữ nghĩa. Ví dụ câu hỏi có thể là “Trong lúc bán hàng, bạn thường mở cùng lúc những ứng dụng nào?” khi khách làm việc tại quầy. Nhãn và giá trị lựa chọn phải khớp kiểu câu hỏi bên trên.

Các thuật ngữ đồ họa, RAM, dây nguồn và socket chủ yếu do backend xử lý. Khi cần biết một cổng kết nối cụ thể, hỏi bằng hành động khách có thể làm, ví dụ “Bạn đang cắm cả hai màn hình bằng dây HDMI hay một màn dùng dây khác?”. Cho phép lựa chọn “Mình chưa biết” tại các chủ đề phù hợp và giữ trạng thái chưa xác nhận cho bước build.

### 6.2. Kiểm tra câu hỏi theo hai lớp

1. **Ngữ nghĩa do prompt dẫn dắt.** Cho Gemini thấy ý đã biết, câu đã hỏi, câu trả lời, thông tin bị phủ định và tiêu chí của vòng hiện tại. Cung cấp ví dụ hai cách diễn đạt khác nhau hỏi cùng ý để model tránh lặp.
2. **Kiểm tra chắc chắn bằng mã.** Xác minh schema, số câu, mã chủ đề, chủ đề đã trả lời, điều kiện nhánh, mã đáp án khả dụng, câu trùng chính xác sau chuẩn hóa và những lỗi khiến câu không thể dùng. Tái sử dụng kiểm tra về PC để bàn và phạm vi chủ đề. Rà lại kiểm tra câu chữ để bỏ các quy tắc loại nhầm câu tiếng Việt tự nhiên.
3. **Lắp lựa chọn từ danh mục.** Cho model sinh `topicId` và `label`. Backend gắn lựa chọn đã duyệt từ `builder_survey.json`. Bản đầu giữ nguyên mã và thang đáp án. Chỉ tùy biến câu chữ của câu hỏi, qua đó bỏ lượt gọi `reviewed_options()` khỏi đường mới.
4. **Xử lý lỗi từng câu.** Giữ các câu đạt. Nếu một câu có chủ đề hợp lệ nhưng nhãn không thể dùng, sử dụng mẫu đúng chủ đề khi mẫu khớp ngữ cảnh và thang đo, rồi ghi `wording_fallback`. Nếu kết quả vẫn thiếu số câu, trả trạng thái thử lại và giữ dữ liệu khảo sát. Giá trị timeout, lỗi provider và JSON không đạt đều phải tuân thủ giới hạn một request Gemini mỗi lần tải vòng. Bỏ retry tự động hoặc đổi model ngầm trên đường khảo sát mới.

Các giới hạn 4–5 và 3–5 áp dụng với vòng hoàn tất. Khi khách mô tả rất đầy đủ và số chủ đề hữu ích ít hơn mức tối thiểu, ghi riêng ca này để đánh giá sản phẩm. Nếu muốn cho phép hoàn tất sớm, đó là một thay đổi contract cần quyết định riêng dựa trên các ca thực tế.

### 6.3. Request và response giữa web, Node và Python

Giữ `POST /api/ai/builder/questions`. Giữ khả năng đọc các trường cũ trong giai đoạn chuyển tiếp. Thêm `need_profile` và giữ `previous_answers`, `previous_domain` để phục vụ client cũ. Dùng một cách ánh xạ rõ giữa tên snake_case ở API Python và tên trường nội bộ của web.

```json
{
  "purpose": "Quản lý cửa hàng, có xem camera",
  "budget": 15000000,
  "step": 2,
  "personalized": true,
  "need_profile": {"version": 1, "domain": "retail", "tags": ["retail_pos"], "facts": [], "openTopics": []},
  "previous_answers": {
    "retail_camera": {"topic": "retail_camera", "question": "Bạn có mở camera khi bán hàng không?", "value": "continuous", "answer": "Có, mở thường xuyên"}
  }
}
```

Trong envelope `success/data` hiện có, trả `is_valid`, `step`, `domain`, `source`, `need_profile`, `questions` và `error` nếu có. Mỗi câu giữ `id`, `topic`, `label`, `type`, `required`, `options[{value,label}]` để wizard và bước build dùng được. Cho phép `error_code` phân biệt nhu cầu ngoài phạm vi, provider tạm lỗi, kết quả thiếu câu và hồ sơ cần tạo lại. Với GET hoặc POST cũ thiếu hồ sơ, Python xử lý bằng dữ liệu hiện có, bỏ callback RAG ở cả hai route.

### 6.4. Lưu và phục hồi trên giao diện

- `loadRound(1)` lưu hồ sơ trả về ngay khi hợp lệ. `loadRound(2)` truyền hồ sơ, câu đã hỏi và đáp án vòng 1. `finish()` chuyển nguyên hồ sơ và cả hai nhóm đáp án cho luồng tạo đề xuất.
- Liên kết hồ sơ với mô tả, mode và ngân sách đã dùng. Liên kết bộ câu hỏi vòng 2 với phiên bản hồ sơ và tập đáp án vòng 1. So sánh theo mã và giá trị đáp án, giữ thứ tự ổn định để khóa cache nhất quán.
- Khi đổi nhu cầu hoặc ngân sách, hủy kết quả khảo sát cũ gắn với đầu vào khác. Khi sửa vòng 1, giữ bộ câu hỏi vòng 1 và đánh dấu vòng 2 cần tải lại. Chỉ phục hồi đáp án cũ ở vòng 2 khi câu hỏi và thang đáp án vẫn khớp.
- Khi timeout, giữ nhu cầu, ngân sách và đáp án đã xác nhận. Thử lại đúng giai đoạn lỗi. Nếu người dùng đóng wizard hoặc bắt đầu request mới, bỏ kết quả đến trễ của request cũ.
- Tăng `SURVEY_VERSION` cho dữ liệu lưu. Đọc lại mô tả, ngân sách và các đáp án của bản cũ nếu ánh xạ được. Sinh lại hồ sơ hoặc vòng thiếu dữ liệu khi khách tiếp tục. Kiểm thử cả preset và tự nhập.

Điểm sửa là [wizard](../../apps/web/src/components/pc-builder/RequirementWizardModal.jsx), [web AI client](../../apps/web/src/services/ai.service.js), [AI controller](../../services/api/src/modules/ai/ai-document.controller.ts), [RAG client](../../services/api/src/modules/ai/rag-client.service.ts) và [API Python](../../services/ai-service/main.py). Tiêu chí hoàn thành gồm tối đa một request Gemini thực mỗi lần tải vòng, 0 truy xuất RAG khi tải câu hỏi, 0 lượt rà soát đáp án riêng và lỗi vòng 2 không làm mất đáp án vòng 1.

<a id="rag-va-pool"></a>

## 7. Bước 4. Tổng hợp yêu cầu, truy vấn RAG và đọc catalog

### 7.1. Tổng hợp yêu cầu bằng dữ liệu đã thu thập

1. `handleRequirementSubmit()` và `handleAutoRecommend()` gửi `budget`, mô tả gốc, `surveyDomain`, `surveyAnswers` và `needProfile` tới `POST /api/pc-builder/ai-suggest-stream`. Giữ endpoint và yêu cầu đăng nhập hiện có.
2. API xác thực payload và đối chiếu lại dữ kiện. Dùng mã đáp án đã duyệt để suy ra điều kiện của câu hỏi có mapping. Dùng lời khách để xác nhận yêu cầu số hoặc phủ định. Nếu một đáp án và mô tả gốc mâu thuẫn về điều kiện bắt buộc, hỏi rõ điều kiện đó trước khi chốt build. Lựa chọn chỉnh sửa gần nhất được áp dụng khi giao diện đã xác nhận khách muốn thay yêu cầu trước đó.
3. Mở rộng `build-requirements.ts` bằng đường tạo `BuildRequirements` từ dữ kiện đã xác thực. Tách hoặc tái sử dụng các hàm chuẩn hóa dung lượng, số màn hình và HDMI của `readBuildRequirements()`. Luồng mới không phụ thuộc JSON từ một lượt Gemini lập kế hoạch riêng.
4. Tách yêu cầu bắt buộc khỏi ưu tiên mềm. Ví dụ `minRam=32` khi khách yêu cầu ít nhất 32 GB. Một mức RAM hệ thống đánh giá là hợp lý đi vào `preferredRam`. Việc không stream làm giảm ưu tiên cho tác vụ stream và không được tự chuyển thành lệnh cấm GPU rời.
5. Giữ trạng thái chưa biết nếu khách chưa cho thông tin. Với thông tin chưa biết mà các cấu hình vẫn đáp ứng mọi yêu cầu đã xác nhận, backend có thể chọn phương án và nêu điểm cần kiểm tra thêm. Với một lựa chọn có thể thay đổi tính hợp lệ của cấu hình, trả đúng câu hỏi cần khách xác nhận.

| Loại dữ liệu | Ví dụ | Tác động |
| --- | --- | --- |
| Bắt buộc | Hai cổng HDMI trực tiếp, RAM ít nhất 32 GB, chừa khe RAM nếu khách chọn rõ. | Dùng khi lọc, tìm tổ hợp, kiểm tra kết quả và áp dụng. |
| Ưu tiên | Ưu tiên tiết kiệm, ưu tiên nền tảng dễ nâng cấp, đa nhiệm nhiều. | Dùng chấm điểm, chọn hướng tìm và giải thích đánh đổi. |
| Suy luận của hệ thống | Có thể cân nhắc đồ họa tích hợp, lưu trữ cục bộ nên rộng hơn. | Dùng để tạo nhiều phương án. Không ghi thành lời khách. |
| Chưa rõ | Cả hai màn hình có bắt buộc HDMI hay có thể dùng hai loại cổng. | Hỏi lại khi câu trả lời quyết định phương án. |

Mỗi câu hỏi trong danh mục cần có mục đích sử dụng downstream. Khi một đáp án ảnh hưởng một điều kiện hoặc điểm ưu tiên, ghi rõ mapping và thêm case kiểm thử. Giữ logic đơn vị nhất quán với mã hiện có, bao gồm cách diễn giải TB sang GB. [Build requirements](../../services/api/src/modules/pc-builder/build-requirements.ts) · [Trang PC Builder](../../apps/web/src/pages/public/PcBuilderPage.jsx)

### 7.2. Đọc hai nguồn song song

| Nguồn | Cách lấy | Dữ liệu dùng trong prompt |
| --- | --- | --- |
| RAG theo tác vụ | Tạo truy vấn từ tag, văn bản gốc và các đáp án có ảnh hưởng lớn. Lọc tài liệu theo `pc_builder`, chấm mức liên quan và bỏ trùng. | Trích đoạn giải thích vai trò linh kiện, thứ tự ưu tiên theo nhu cầu, đánh đổi kỹ thuật, kèm ID nguồn. |
| Database catalog và luật | Chạy `fetchCompatibilityRows()` và `fetchCompatibilityRules()` song song với RAG. Chuẩn hóa thành `CatalogPart` và luật tương thích. | SKU, tên, nhóm, giá, tồn và thông số của pool. Giá và tồn lấy từ database. |

Ví dụ truy vấn RAG có thể kết hợp `office_accounting microsoft_excel multi_monitor` với “làm kế toán, dùng hai màn hình, mở nhiều bảng tính”. Các đoạn tìm được đi thẳng vào lượt Gemini chọn build. Khi cần bằng chứng theo model đã shortlist, ưu tiên dùng thông số đã đối chiếu trong `hardware-evidence.ts` hoặc truy vấn bổ sung có giới hạn trước lượt chọn, nếu thật sự ảnh hưởng quyết định. Không gọi model để xử lý riêng các đoạn này. [RAG client](../../services/api/src/modules/ai/rag-client.service.ts) · [Hardware evidence](../../services/api/src/modules/pc-builder/hardware-evidence.ts)

Tách `ragStatus` thành `available`, `empty` và `unavailable` nếu adapter cung cấp đủ thông tin. Adapter hiện có thể trả `null` cho nhiều loại lỗi. Nếu mở rộng contract, giữ tương thích với caller khác và phân loại cho builder ở mức adapter hoặc wrapper. Với RAG suy giảm, vẫn kiểm tra cấu hình bằng catalog và luật. Nguồn nào thiếu thì bỏ khỏi phần nguồn hiển thị. Với catalog lỗi, trả lỗi dữ liệu rõ ràng và dừng lượt chọn. RAG không thể cung cấp giá, tồn hay thay cho dữ liệu SKU.

Giữ phần ngữ cảnh liên quan đầy đủ. Dùng payload có cấu trúc, loại bản sao của cùng thông số và ghi số token thực tế. Việc rút bớt ngữ cảnh chỉ nên đặt ra nếu số đo hoặc giới hạn provider cho thấy cần thiết.

## 8. Bước 5. Tìm cấu hình tham chiếu và tạo pool tối đa 32 SKU

### 8.1. Chuẩn bị inventory

1. Chuẩn hóa SKU có thể bán và các vị trí cần lắp. Tận dụng `buildCatalogParts()`, loại sản phẩm sai nhóm và SKU không còn bán hoặc không đủ số lượng. Giá và số lượng mua là hai trường khác nhau.
2. Lập chỉ mục theo nhóm, socket, thế hệ RAM, loại xuất hình và dữ liệu cần cho đối chiếu. Tách dữ liệu chưa biết khỏi dữ liệu xác định là không tương thích.
3. Áp yêu cầu cứng có thể lọc sớm, ví dụ dung lượng SSD tối thiểu, hãng GPU đã xác nhận hoặc GPU rời bắt buộc. Với RAM, xét cả dung lượng bộ kit và số lượng theo SKU. Với cổng màn hình, dùng thiết bị thực sự xuất hình trong tổ hợp. Một món có thể vượt mức phân bổ tham khảo cho riêng nhóm nếu tổng build vẫn đáp ứng ngân sách.

### 8.2. Chọn nhiều hướng thay vì lấy top theo từng nhóm

| Tác vụ | Điểm bắt đầu | Nhánh cần giữ nếu đủ điều kiện |
| --- | --- | --- |
| Văn phòng hoặc máy tại quầy | CPU, nền tảng và điều kiện xuất hình. Chọn khoảng bốn CPU thuộc các nhóm giá, nền tảng hoặc khả năng xuất hình khác nhau. | Đồ họa tích hợp tiết kiệm và phương án dùng GPU khi có lý do từ tác vụ hoặc yêu cầu đầu ra. |
| Gaming hoặc tác vụ phụ thuộc GPU | Cặp CPU–GPU đại diện các mức giá và điều kiện đồ họa đã xác nhận. | Các cặp có đánh đổi rõ về hiệu năng, giá và chi phí nguồn. |
| Dựng nội dung hoặc nhu cầu hỗn hợp | Thử cả hướng CPU/RAM và CPU/GPU theo phần mềm, mức độ đa nhiệm và dữ liệu khách mô tả. | Ưu tiên GPU, CPU hoặc RAM/lưu trữ theo các tác vụ thực tế. |

“Khoảng bốn CPU” là điểm bắt đầu tìm kiếm. Nếu chỉ có hai điểm bắt đầu hợp lệ, xét hai. Nếu bốn điểm đầu chưa tạo được build, tăng độ rộng tìm hoặc mở thêm nền tảng trước khi kết luận. Với một CPU cố định, chọn mainboard, RAM, GPU nếu cần, nguồn, case, tản và lưu trữ theo các ràng buộc phụ thuộc nhau. Một GPU khớp mainboard chưa đủ nếu nguồn thiếu đầu cấp hoặc case không vừa.

### 8.3. Tạo và kiểm tra từng tổ hợp

- Tái sử dụng `searchCatalog()` để tìm theo nhóm và tổ hợp. Có thể truyền tập điểm bắt đầu hoặc nhóm ứng viên đã giới hạn cho lần tìm đầu. Giữ nhánh tìm rộng hơn hiện có và đo số tổ hợp xét trước khi tăng giới hạn.
- Ước lượng chi phí tối thiểu của các nhóm còn thiếu để cắt nhánh rõ ràng vượt ngân sách. Khi ưu tiên mềm chưa đạt, giữ nhánh nếu yêu cầu cứng và giá vẫn đạt.
- Với mỗi cấu hình hoàn chỉnh, kiểm tra lại `requirementIssues()` và `evaluateCompatibility()` bằng đúng SKU và số lượng. Xem đủ nhóm linh kiện bắt buộc, GPU nếu CPU cần card rời, socket, BIOS có căn cứ, RAM và khe RAM, M.2, cổng xuất hình, PSU và đầu cấp điện, kích thước GPU/case, tản và khoảng trống.
- Phân loại kết quả thành đạt, đạt có cảnh báo theo chính sách, hoặc lỗi chặn. Thiếu bằng chứng về một yêu cầu bắt buộc cần đánh dấu là chưa xác nhận được. Giữ cảnh báo BIOS hoặc điều kiện cần kho xác minh theo chính sách kiểm tra hiện có. Báo cáo và điều kiện phải đi cùng cấu hình vào prompt và giao diện.
- Đặt tên từ đặc tính quan sát được, ví dụ “tiết kiệm”, “có khe RAM dự phòng” hoặc “phù hợp tác vụ cần GPU”. Xếp hạng dựa trên yêu cầu, độ phù hợp, giá và cảnh báo. Chọn đại diện có đánh đổi khác nhau, tránh giữ nhiều cấu hình gần như giống nhau chỉ vì chênh một SKU không ảnh hưởng đến nhu cầu.

### 8.4. Cách đóng pool

1. Đưa trọn cấu hình tham chiếu có thứ hạng cao nhất vào pool. Khi tồn tại phương án trong ngân sách, giữ ít nhất một phương án như vậy. Ghi `referenceId`, SKU và số lượng theo từng vị trí.
2. Thử thêm từng cấu hình tham chiếu đa dạng theo thứ hạng. Tính `deltaSkuIds = referenceSkuIds - currentPoolSkuIds`. Chỉ thêm khi số SKU sau khi gộp không vượt 32. Khi cấu hình vượt giới hạn, xét cấu hình khác có thể chia sẻ nhiều linh kiện hơn.
3. Có thể bổ sung SKU đơn nếu tìm được cấu hình hoàn chỉnh đã kiểm tra chứa SKU đó và toàn bộ SKU còn lại của cấu hình có trong pool. Lưu cấu hình chứng minh để backend kiểm toán và giúp Gemini chọn khi gặp lỗi.
4. Sau khi đóng pool, kiểm tra mỗi reference chỉ dùng SKU trong pool, mỗi SKU có ít nhất một reference chứa nó, và reference còn hợp lệ theo dữ liệu của request. Nếu chỉ có 21 SKU đạt, gửi 21.
5. Nếu không tìm được cấu hình tham chiếu, mở rộng tìm trong catalog. Khi hết giới hạn tìm mà vẫn không có phương án, trả `no_match` và điểm vướng có căn cứ. Gọi Gemini chọn **0 lần** trong nhánh này. Mô tả kết quả là “chưa tìm được trong kho theo các điều kiện này”.

```text
requirements = mergeValidatedProfileAndAnswers(request)
rag, inventory, rules = loadBuildInputsInParallel(requirements)
references = findAndValidateCompleteBuilds(inventory, rules, requirements)
if references is empty:
    references = widenSearchAndValidate(inventory, rules, requirements)
if references is empty:
    return no_match with supported reasons

pool = packWholeReferences(references, maxUniqueSkus = 32)
assert each SKU belongs to a valid reference inside pool
assert pool includes a complete valid reference
```

Các tên trong mã giả mô tả trách nhiệm. Khi ghép vào repo, ưu tiên dùng lại `catalog-proposal.ts`, `buildVerifiedProposal()`, các hàm kiểm tra và kiểu `CatalogPart` trước khi tách thêm module. [Bộ tìm cấu hình](../../services/api/src/modules/pc-builder/catalog-proposal.ts) · [Dịch vụ PC Builder](../../services/api/src/modules/pc-builder/pc-builder.service.ts)

<a id="gemini-chon-build"></a>

## 9. Bước 6 và 7. Gemini chọn, kiểm tra và mở rộng 32 + 16

### 9.1. Prompt chọn và giải thích trong cùng lượt

Gửi một đối tượng gồm nhu cầu gốc, ngân sách, hồ sơ, đáp án hai vòng, yêu cầu đã xác nhận, ưu tiên mềm, toàn bộ pool, cấu hình tham chiếu và các nguồn RAG dùng được. Mỗi SKU có `skuId`, nhóm linh kiện, tên, giá, tồn và các thông số liên quan. Mỗi reference có ID, SKU theo vị trí, số lượng, tổng, thế mạnh, đánh đổi và cảnh báo. Cấu hình tham chiếu là lựa chọn có sẵn để Gemini dùng. Nó vẫn có thể chọn tổ hợp SKU khác trong pool.

Prompt yêu cầu chọn đủ linh kiện, tôn trọng điều kiện bắt buộc, giải thích vì sao ưu tiên từng nhóm và mỗi món giúp gì cho công việc. Viết tiếng Việt dễ hiểu, giữ đơn vị và tên model. Trường hợp nêu nguồn, sử dụng ID nguồn đã cung cấp. Điểm chưa đủ dữ liệu phải được mô tả là cần xác minh. Backend còn chịu trách nhiệm xác nhận kết quả và sử dụng dữ liệu catalog cho con số hiển thị.

### 9.2. Ba dạng phản hồi

| `status` | Trường bắt buộc | Ý nghĩa |
| --- | --- | --- |
| `selected` | `items[{slot,skuId,quantity}]`, `summary`, `reasons[{slot,text,sourceIds}]` | Gemini chọn từng SKU và giải thích vai trò. Backend xác định giá, số lượng hợp lệ và báo cáo. |
| `need_more_candidates` | `gaps[{slot,criterion,evidenceRef}]` | Gemini nêu chính xác nhóm còn thiếu, điều kiện và căn cứ từ hồ sơ, luật hoặc phương án. Backend xác minh gap trước khi mở rộng. |
| `need_clarification` | `topic`, `question`, `whyItMatters` | Phản hồi dành cho câu hỏi mà chính khách mới có thể quyết định và có ảnh hưởng đến tính hợp lệ hoặc lựa chọn. |

Ví dụ rút gọn về cấu hình văn phòng chọn đồ họa tích hợp. Các SKU là giả lập.

```json
{
  "status": "selected",
  "items": [
    {"slot": "cpu", "skuId": 101, "quantity": 1},
    {"slot": "mainboard", "skuId": 201, "quantity": 1},
    {"slot": "ram", "skuId": 301, "quantity": 2},
    {"slot": "storage", "skuId": 401, "quantity": 1},
    {"slot": "psu", "skuId": 501, "quantity": 1},
    {"slot": "case", "skuId": 601, "quantity": 1}
  ],
  "summary": "Ưu tiên làm việc đồng thời trên hai màn hình trong ngân sách.",
  "reasons": [
    {"slot": "cpu", "text": "Đáp ứng tác vụ bảng tính và có đồ họa tích hợp.", "sourceIds": ["office-workload-01"]},
    {"slot": "ram", "text": "Có thêm bộ nhớ để mở báo cáo và các ứng dụng cùng lúc.", "sourceIds": []}
  ]
}
```

Ví dụ yêu cầu mở rộng hợp lệ có thể nêu `slot=mainboard`, `criterion=2_native_hdmi`, trỏ tới đáp án khách xác nhận cần hai cổng trực tiếp. Trước khi mở rộng, backend kiểm tra xem yêu cầu này đã có trong `requirements` hay chưa và pool đã có build đáp ứng chưa. Nếu hai cổng HDMI đã là yêu cầu cứng mà pool thực sự không có build đạt, đây là lỗi ở bước tạo pool hoặc tình huống dữ liệu thay đổi. Cần kiểm tra và tạo lại các cấu hình tham chiếu trước khi dùng kết quả từ model.

### 9.3. Xác thực phản hồi của Gemini

1. Dùng schema phân biệt ba trạng thái. Kiểm tra độ đầy đủ của cấu trúc, trường kiểu số, mã nhóm, vị trí không trùng và ID nguồn thuộc tập đã gửi.
2. Tra đúng SKU trong pool đã gửi ở lượt đó. Kiểm tra vị trí phù hợp với nhóm, cộng dồn số lượng nếu cùng SKU có thể xuất hiện nhiều lần và đối chiếu tồn tổng. Dựng dữ liệu hiển thị từ catalog.
3. Tự tính tổng bằng đơn giá và số lượng. Chạy `requirementIssues()` và `evaluateCompatibility()` với tổ hợp thực tế. Giữ chính sách yêu cầu xác nhận riêng cho đề xuất vượt ngân sách có thể chấp nhận.
4. Chỉ gắn lý do cho các vị trí, SKU và nguồn mà backend xác nhận. Nếu một lời giải thích thiếu căn cứ, giữ thông tin đã kiểm tra và bỏ mệnh đề sai. Giá, tình trạng tồn và cảnh báo phải do backend tạo.
5. Sau lượt chọn cuối, đọc lại các SKU đã chọn nếu dữ liệu đang dùng đã cũ hoặc lần chọn đã chờ lâu. Mọi lần áp dụng đều đọc lại và kiểm tra trong giao dịch. Nếu SKU, giá hoặc tồn thay đổi trước khi có kết quả, tái xác thực phương án thay thế trước khi hiển thị.

### 9.4. Bảng quyết định sau lượt đầu

| Kết quả | Điều kiện xác minh | Hành động |
| --- | --- | --- |
| `selected`, tất cả kiểm tra đạt | Tổ hợp đáp ứng yêu cầu và dữ liệu còn hợp lệ. | Trả `ready`. Dùng một lượt chọn. |
| `selected`, tổ hợp sai hoặc SKU ngoài pool | Pool vẫn có reference hợp lệ. | Cho chọn lại một lượt từ pool cũ, kèm lỗi cụ thể và reference. |
| `need_more_candidates` | Backend xác nhận thiếu lựa chọn cho ưu tiên có căn cứ, hoặc dữ liệu mới làm thay đổi pool. | Tìm phần bổ sung có mục tiêu rồi dùng lượt chọn lại. |
| `need_more_candidates` nhưng điều kiện đã được đáp ứng | Reference hiện tại làm bằng chứng. | Dùng reference hoặc cho chọn lại từ pool cũ với căn cứ đó. |
| `need_clarification`, khách đã trả lời | Trích từ hồ sơ hoặc đáp án. | Gửi lại ngữ cảnh gốc và phần làm rõ từ dữ liệu sẵn có. |
| `need_clarification`, thực sự thiếu quyết định | Câu trả lời có thể thay đổi build và backend không suy ra an toàn. | Trả một câu hỏi ngắn. Sau khi khách xác nhận, bắt đầu lần tạo đề xuất cho bộ yêu cầu mới. |
| Model timeout hoặc JSON sai | Xem thời gian còn lại và reference. | Nếu còn ngân sách cho lần gọi lại thì dùng lượt thứ hai, hoặc trả reference đã xác thực theo chính sách. |

### 9.5. Thuật toán bổ sung tối đa 16 SKU

1. Chuẩn hóa gap thành nhóm và điều kiện backend hiểu được. Ví dụ thiếu bo có hai HDMI, thiếu case đủ không gian hoặc thiếu lựa chọn có khe RAM dự phòng. Nếu gap mơ hồ, ưu tiên thử reference đã đạt hoặc cho model chọn lại từ pool cũ.
2. Tìm SKU mới ngoài pool 32 theo đúng gap. Có thể thêm linh kiện phụ thuộc cùng lúc, chẳng hạn bo mới kéo theo CPU hoặc RAM cùng nền tảng. Một tổ hợp bổ sung cần được kiểm tra đầy đủ trước khi đưa vào prompt.
3. Tính delta theo SKU, loại trùng giữa các cấu hình bổ sung, giữ tối đa 16. Có thể thêm ít hơn. Nếu cấu hình bổ sung không thể đưa trọn vào giới hạn, thử phương án khác hoặc báo phần còn vướng. Sau khi gộp, mọi SKU mới phải thuộc một cấu hình đã kiểm tra trong pool gộp.
4. Gửi lượt hai với pool cũ còn hợp lệ, SKU mới, lý do bổ sung, lỗi của lượt trước và cấu hình tham chiếu cập nhật. Pool gộp có tối đa 48 SKU. Giữ các SKU cũ hữu ích để Gemini có thể dùng chúng trong cấu hình mới.
5. Kiểm tra kết quả lượt hai bằng cùng các bước ở 9.3. Nếu model vẫn chọn sai, có thể dùng reference còn hợp lệ với đúng bộ yêu cầu và hiển thị lý do từ dữ liệu của reference đó. Nếu không còn reference hợp lệ, trả `no_match` hoặc lỗi dữ liệu phù hợp. Giới hạn hai lượt áp dụng cho cùng bộ yêu cầu.

### 9.6. Phạm vi giới hạn số call và deadline

- Một lượt chọn tương ứng tối đa một request thực gửi tới Gemini trong luồng mới. Nếu cần retry provider, retry đó tiêu thụ lượt thứ hai. Thêm tùy chọn theo lời gọi ở `unifiedLlmService` hoặc dùng adapter hiện có với giới hạn rõ. Kiểm thử số lần gọi SDK hoặc transport. Dịch vụ hiện có thể thử nhiều model và nhà cung cấp ngầm trong một lần gọi service. [LLM service](../../services/api/src/modules/ai/unified-llm.service.ts)
- Dùng deadline chung cho RAG, tìm kiếm, chọn và xác thực cuối. Truyền phần thời gian còn lại xuống từng lời gọi. Lượt hai chỉ bắt đầu khi còn thời gian hợp lý để kiểm tra kết quả. Đặt các giá trị sau khi đo baseline và kiểm tra timeout của proxy, Node, provider và web.
- Khi người dùng đóng modal hoặc gửi yêu cầu mới, hủy request nếu còn chạy và bỏ sự kiện đến muộn. Dùng request ID để ghép với yêu cầu đang hoạt động. Phía server tránh bắt đầu thêm truy vấn hoặc model call sau khi luồng bị hủy nếu có thể nhận tín hiệu hủy.

<a id="ket-qua-va-ap-dung"></a>

## 10. Bước 8. Trả kết quả, làm rõ và áp dụng

### 10.1. Sự kiện SSE và trạng thái giao diện

Giữ envelope SSE đang có ở `streamAiSuggestBuild()`. Bổ sung `progress` theo cách client cũ có thể bỏ qua. Chỉ phát một trạng thái kết thúc cho mỗi request và đóng stream sau đó.

| Sự kiện đề xuất | Khi phát | Giao diện |
| --- | --- | --- |
| `{type: "progress", stage: "searching"}` | Đang đọc dữ liệu và tìm cấu hình. | “Đang tìm linh kiện phù hợp”. |
| `{type: "progress", stage: "selecting"}` | Đang gọi Gemini lượt đầu. | “Đang chọn cấu hình”. |
| `{type: "progress", stage: "retrying"}` | Kiểm tra lỗi, mở rộng có mục tiêu hoặc chuẩn bị lượt hai. | “Đang kiểm tra lại phương án”. |
| `{type: "done", status: "ready"}` | Build đã được xác thực. | Hiển thị card, nguồn, giá và nút xác nhận. |
| `{type: "done", status: "needs_clarification"}` | Thiếu một quyết định ảnh hưởng đến build. | Hiện một câu hỏi với lựa chọn phù hợp, giữ dữ liệu khảo sát. |
| `{type: "done", status: "no_match"}` | Tìm kiếm không có build đạt hoặc không còn phương án hợp lệ. | Nêu điều kiện vướng và cho chỉnh nhu cầu/ngân sách. |
| `{type: "error", error, code}` | Dữ liệu hoặc dịch vụ lỗi, không thể trả kết quả hợp lệ. | Cho thử lại bước tạo build. |

`ready` giữ các trường UI đang dùng như `selectedComponents`, `totalPrice`, `requirements`, `compatibilityReport`, `checks`, `sources`, `maximumProposalTotal` và `advice`. Khi kết quả dùng cấu hình tham chiếu do model lỗi, trả nguồn đề xuất phù hợp hợp đồng UI hiện có, ví dụ `catalog_rules`, và lời giải thích của chính cấu hình đó. Dữ liệu lần chọn, số SKU và lý do chuyển nhánh dành cho log và kiểm thử, trừ khi có ích để khách ra quyết định.

Ví dụ sự kiện làm rõ và hai đáp án có tác động khác nhau đến build.

```json
{
  "type": "done",
  "status": "needs_clarification",
  "clarification": {
    "topic": "display_ports",
    "question": "Bạn có cần cắm cả hai màn hình bằng HDMI không?",
    "options": [
      {"value": "two_native_hdmi", "label": "Có, cả hai màn hình dùng HDMI"},
      {"value": "mixed_ports", "label": "Một màn dùng được dây DisplayPort"},
      {"value": "unknown", "label": "Mình chưa chắc"}
    ]
  }
}
```

`topic` và `value` phải có mapping đã định nghĩa ở backend. `two_native_hdmi` thêm điều kiện hai cổng, `mixed_ports` cho phép phương án có cả hai loại cổng, còn `unknown` giữ điều kiện chưa xác nhận. Với `unknown`, tránh hỏi lại cùng câu trong cùng phiên tạo đề xuất. Có thể hiển thị phương án kèm điều kiện xác minh cổng nếu mọi yêu cầu đã xác nhận vẫn đạt.

Tại `onDone` trong `handleAutoRecommend()`, rẽ nhánh theo `status` trước khi xây danh sách linh kiện. `ready` tạo card. `needs_clarification` giữ profile, form và những câu đã trả lời. Khi có đáp án bổ sung, ghép vào yêu cầu và gửi request mới. `no_match` giữ thông báo và nút chỉnh yêu cầu, đồng thời xóa ứng viên của request đó. UI chỉ hiển thị kết quả của request đang hoạt động và vẫn nhận được lỗi nếu stream bị ngắt trước terminal event.

Số liệu hiển thị gồm giá và tổng tiền, lý do theo nhu cầu, điều kiện cần xác minh và nguồn liên quan. Giữ giá và thông số do backend cung cấp ngay cả khi lời giải thích của model mâu thuẫn. Không hiển thị text từng phần chưa kiểm tra của kết quả chọn. Phần tiến độ đủ để người dùng biết hệ thống đang xử lý.

[SSE controller](../../services/api/src/modules/pc-builder/pc-builder.controller.ts) · [SSE client](../../apps/web/src/utils/aiStreamClient.js) · [Trang PC Builder](../../apps/web/src/pages/public/PcBuilderPage.jsx) · [Modal đề xuất](../../apps/web/src/components/pc-builder/AiBuildProposalModal.jsx)

### 10.2. Áp dụng cấu hình

1. `handleApplyCandidateBuild()` lấy đúng product ID, SKU, giá đã xem, vị trí và số lượng từ đề xuất. `batchApplyComponents()` gửi thêm requirements và tổng tiền khách đã đồng ý, nếu cần.
2. `applyProposal()` kiểm tra quyền sở hữu build rồi mở giao dịch. Khóa và đọc lại SKU, đối chiếu trạng thái bán, nhóm, tồn cộng dồn và giá kỳ vọng. Dựng lại danh sách với dữ liệu mới để kiểm tra tương thích và yêu cầu bắt buộc.
3. Tổng trong ngân sách được áp dụng sau khi kiểm tra đạt. Với phương án nằm trong phần vượt tối đa 10% theo chính sách hiện tại, hiển thị số tiền khách cần xác nhận. Backend đối chiếu `acceptedTotal` với tổng cần thanh toán.
4. Nếu giá hoặc tồn thay đổi, trả lỗi cập nhật đề xuất. Giữ build đang có và cho khách tạo lại từ hồ sơ cũ. Cấu hình chỉ được thay khi giao dịch thành công.
5. Kiểm thử báo giá có chữ ký của luồng thẩm định theo contract riêng. Một đề xuất build mới và một đề xuất thay linh kiện sau thẩm định dùng các điều kiện áp dụng tương ứng.

[Hook lưu PC Builder](../../apps/web/src/hooks/usePcBuilder.js) · [Dịch vụ áp dụng cấu hình](../../services/api/src/modules/pc-builder/pc-builder.service.ts) · [Kiểm thử contract](../../services/api/tests/pc-builder-ai-contract.test.ts)

## 11. Ba ví dụ đi trọn luồng

### 11.1. Văn phòng hai màn hình, một lượt chọn

1. Khách nhập “Làm Excel, hai màn hình, không chơi game”, ngân sách 15 triệu. Một request Gemini trả hồ sơ gồm `office`, tag `microsoft_excel`, `multi_monitor`, số màn hình `2`, phủ định gaming, cùng các câu hỏi còn thiếu ở vòng 1.
2. Vòng 1 hỏi mức đa nhiệm và dữ liệu. Vòng 2 dùng hồ sơ và đáp án vòng 1. Nếu khách muốn dùng lâu dài, Gemini có thể hỏi khả năng bổ sung RAM hoặc loại cổng màn hình khi câu trả lời thực sự ảnh hưởng đến build. Hai vòng không gọi RAG.
3. Sau khảo sát, khách xác nhận dùng một HDMI và một DisplayPort. Backend tạo yêu cầu hai đường xuất hình đồng thời và kiểm tra các loại cổng đã xác nhận trước khi đề xuất. Truy vấn RAG lấy kiến thức về tác vụ văn phòng và xuất hình. Catalog tìm các cấu hình CPU có đồ họa tích hợp hoặc lựa chọn khác nếu phù hợp.
4. Backend tìm được vài cấu hình hoàn chỉnh, đóng pool giả định 24 SKU. Gửi 24 SKU, các reference và tài liệu cho Gemini. Gemini chọn một cấu hình và giải thích lý do ưu tiên khả năng xuất hình, RAM và chi phí.
5. Backend kiểm tra đúng hai đường xuất hình, linh kiện và tổng giá. Card hiển thị tổng từ database. Khi khách nhấn áp dụng, kiểm tra lại giá, tồn rồi lưu.

### 11.2. Build đã hợp lệ, bổ sung SKU để đáp ứng ưu tiên nâng cấp

1. Khách muốn dựng video, mong còn khe RAM để nâng cấp nhưng coi đây là ưu tiên mềm. Pool đầu có một cấu hình hợp lệ, các lựa chọn RAM trong pool đều lấp hết khe ở dung lượng đang chọn.
2. Gemini trả `need_more_candidates` cho nhóm RAM/mainboard và trỏ vào đáp án nâng cấp. Backend kiểm tra đây đúng là ưu tiên chưa có phương án trong pool, sau đó tìm một kit RAM khác và một bo chung nền tảng.
3. Khi tổ hợp hoàn chỉnh vượt ngân sách, backend không đưa các SKU đó vào pool. Nếu tìm được một tổ hợp hợp lệ dùng bốn SKU mới, bổ sung bốn SKU và dùng lượt hai với pool gộp.
4. Gemini chọn lại và giải thích đánh đổi giữa chi phí và khe nâng cấp. Nếu lựa chọn thứ hai sai, backend có thể dùng reference ban đầu còn hợp lệ, ghi rõ mức đáp ứng ưu tiên nâng cấp từ dữ liệu của reference.

### 11.3. Chưa biết cổng màn hình hoặc kho thiếu phương án

1. Khách xác nhận hai màn hình, dữ liệu chưa rõ có bắt buộc hai cổng HDMI. Nếu các phương án hiện có tạo ra lựa chọn khác nhau đáng kể, hệ thống hỏi một câu về dây kết nối và giữ khảo sát.
2. Nếu khách xác nhận cần hai HDMI trực tiếp, áp điều kiện đó vào tìm kiếm mới. Nếu cả tìm thông thường và tìm rộng đều chưa có build hợp lệ, trả thông báo chưa tìm được phương án trong kho với điều kiện đã chọn.
3. Nếu tìm được một phương án gần nhất trên giới hạn ngân sách, cho khách xem khoản chênh để quyết định có tăng ngân sách hay đổi điều kiện. Tổ hợp ngoài giới hạn không xuất hiện như một đề xuất sẵn sàng áp dụng.

<a id="kiem-thu-va-ban-giao"></a>

## 12. Kế hoạch kiểm thử

### 12.1. Kiểm thử Python và API khảo sát

| Ca kiểm thử | Điều cần xác nhận |
| --- | --- |
| Kế toán Excel, “không chơi game” | Giữ phủ định. Không hỏi game. Hồ sơ tiếng Anh và bằng chứng tiếng Việt cùng tồn tại. |
| Gaming đã nêu tên game, 1080p và 60 FPS | Các ý đã xác nhận bị loại khỏi chủ đề cần hỏi. Câu vẫn tự nhiên và có ích. |
| Máy tại quầy có hoặc không có camera | Chỉ câu trả lời có camera mới mở nhánh số camera hoặc mức xem đồng thời. |
| Dựng video có SSD 1 TB và RAM 32 GB | Hai dung lượng ánh xạ đúng nhóm, cùng giữ được đơn vị. |
| Nghề ít gặp | Cho phép nhóm tổng quát và câu hỏi gắn với tác vụ mô tả. |
| Tag lạ, trích dẫn sai hoặc số lượng bị suy diễn | Không biến thành yêu cầu bắt buộc. Giữ hoặc bỏ tag theo chính sách gợi ý tìm kiếm. |
| Model trả câu trùng ý, trùng ID, sai nhánh hoặc nhãn hỏng | Chặn vi phạm cấu trúc. Đánh giá trùng nghĩa trên tập câu hỏi. Chỉ dùng mẫu ở câu có lý do và ghi metric. |
| Vòng 1 thành công, vòng 2 timeout | Giữ hồ sơ và đáp án. Thử lại đúng vòng. |
| Khách đổi đáp án vòng 1 | Không phục hồi vòng 2 của câu trả lời cũ. |
| Vào lại từ phiên lưu cũ | Phục hồi mô tả, ngân sách và các đáp án còn hợp lệ. |
| Khách chưa đăng nhập | Endpoint trả lỗi xác thực, không gọi dịch vụ bên dưới. |
| Cả hai vòng thành công | 0 lần truy vấn RAG. Vòng 1 đúng một request Gemini trả hồ sơ và 4–5 câu. Vòng 2 đúng một request Gemini nhận hồ sơ và tạo 3–5 câu. |
| Lượt Gemini trả lỗi, timeout, JSON sai hoặc thiếu câu | Mỗi lần tải vòng vẫn có tối đa một request thật. Trả lỗi của vòng và giữ dữ liệu cần cho lần thử lại do khách khởi động. |

Thay các test đang kiểm tra việc gọi RAG trong khảo sát bằng test kiểm tra hồ sơ và chính sách không truy xuất tài liệu ở hai vòng. Giữ các ca phủ định, camera, câu tiếng Việt và thang đáp án đang có. [Builder survey tests](../../services/ai-service/test_builder_questions.py) · [API AI contract](../../services/api/tests/pc-builder-ai-contract.test.ts)

### 12.2. Kiểm thử chọn ứng viên và build

| Ca kiểm thử | Điều cần xác nhận |
| --- | --- |
| Hai nhánh đồ họa khả thi | Có reference đại diện cho các đánh đổi phù hợp. Sắp xếp và tie-break nhất quán trên cùng snapshot catalog. |
| Bốn CPU đầu đều không tạo được build, CPU phía sau có phương án | Backend tìm rộng và tạo pool hợp lệ trước lần gọi Gemini đầu tiên. |
| Cặp linh kiện hợp lệ nhưng tổ hợp sai toàn cục | Loại ca sai đầu nguồn, kích thước case, BIOS theo điều kiện kiểm tra, RAM, khe M.2 hoặc xuất hình. |
| Các reference dùng chung nhiều SKU | Pool tính SKU duy nhất, mỗi reference đủ toàn bộ món và mỗi SKU thuộc một reference hợp lệ. |
| RAM 2 thanh cùng SKU | Tính đúng số thanh/dung lượng, tồn cộng dồn và tổng giá. |
| Bộ 32 SKU có reference, model trả SKU ngoài pool hoặc sai vị trí | Backend từ chối và chọn lại tối đa một lần với lỗi cụ thể. |
| Gemini yêu cầu bổ sung có căn cứ | Lọc theo điều kiện, tối đa 16 SKU mới, mỗi SKU có reference, pool gộp tối đa 48 SKU. |
| Gemini yêu cầu bổ sung mơ hồ hoặc hỏi điều đã có | Dùng dữ liệu hồ sơ hoặc reference. Số SKU bổ sung bằng 0 nếu không có căn cứ. |
| Kho thực sự không tạo được build trong phạm vi tìm | Trả `no_match` và 0 lần gọi Gemini chọn. |
| RAG rỗng, timeout hoặc trả nguồn sai phạm vi | Protocol ghi trạng thái đúng. Chỉ hiển thị nguồn hợp lệ. Bộ kiểm tra tương thích vẫn chạy. |
| Lượt hai tiếp tục lỗi | Dùng reference còn hợp lệ hoặc trả lỗi cuối. Tổng số lần gọi Gemini thực tế không vượt hai. |
| Vượt ngân sách trong phạm vi cho phép | Hiển thị chênh lệch. Áp dụng cần xác nhận đúng tổng. |
| Kết quả model vi phạm điều kiện cứng | Không hiển thị dưới dạng build sẵn sàng áp dụng. |
| Giá/tồn thay đổi lúc áp dụng | Không thay build cũ. Người dùng nhận lỗi cập nhật đề xuất. |

Mở rộng [catalog-proposal tests](../../services/api/src/modules/pc-builder/__tests__/catalog-proposal.test.ts), [compatibility tests](../../services/api/src/modules/pc-builder/__tests__/compatibility.test.ts), [budget tests](../../services/api/tests/pc-builder-budget.test.ts) và [API AI contract](../../services/api/tests/pc-builder-ai-contract.test.ts). Các case cần xác nhận cả kết quả và số lần gọi provider/RAG.

### 12.3. Kiểm thử giao diện và kiểm thử thật

- Playwright kiểm tra đăng nhập, hoàn thành hai vòng, phục hồi khi lỗi, chỉnh đáp án vòng 1, hiển thị tiến độ, kết quả chỉ xuất hiện sau xác thực, câu hỏi làm rõ, áp dụng thành công, giá đổi và xác nhận vượt ngân sách. Kiểm tra trên desktop và một viewport điện thoại vì wizard có nhiều trạng thái. [Playwright regression](../../e2e/pc-builder-ai-regression.spec.ts)
- Kiểm thử Gemini thật bằng cùng ca trước và sau thay đổi. Ghi số mẫu, trung vị, P95, tỷ lệ hoàn tất, số request thực tế, số câu dùng mẫu, tỷ lệ chọn lại và tỷ lệ mở rộng cứu được đề xuất. Đọc thủ công câu hỏi theo ba tiêu chí gồm phù hợp ngữ cảnh, dễ hiểu với người mới và tránh lặp ý.
- Dùng database thử nghiệm đã xác minh cho test có ghi dữ liệu. Kiểm tra `TEST_DATABASE_URL` hoặc database `_test` do `load-env.ts` dẫn xuất trước khi tạo fixture. Dọn dữ liệu của ca thử sau khi kết thúc. [Thiết lập môi trường test](../../services/api/tests/load-env.ts)

### 12.4. Lệnh xác minh dự kiến

Chạy Python từ thư mục `services/ai-service` với môi trường đã cài phụ thuộc.

```powershell
python -m unittest test_builder_questions
```

Chạy test tập trung từ `services/api` với môi trường test đã xác minh.

```powershell
node --import tsx --import ./tests/load-env.ts --test --test-concurrency=1 tests/pc-builder-ai-contract.test.ts tests/pc-builder-budget.test.ts src/modules/pc-builder/__tests__/catalog-proposal.test.ts src/modules/pc-builder/__tests__/compatibility.test.ts
```

Chạy từ thư mục gốc. Khởi động môi trường web/API thử nghiệm trước khi chạy Playwright vì cấu hình đang dùng URL có sẵn.

```powershell
npm run build -w services/api
npm run build -w apps/web
npx playwright test e2e/pc-builder-ai-regression.spec.ts --project=chromium
```

## 13. Thứ tự triển khai và điều kiện bàn giao

| Đợt | Thay đổi | Đầu ra kiểm tra được |
| --- | --- | --- |
| 0. Đo mốc | Chọn bộ ca, đo survey và build theo giai đoạn, ghi số call thực. | Có bảng mốc so sánh, mock và provider thật được ghi riêng. |
| 1. Hồ sơ và khảo sát | Gộp phân loại và tạo câu hỏi vòng 1, chuyển tiếp hồ sơ, giữ RAG ở bước build. | Vòng 1 một request trả hồ sơ và câu hỏi, vòng 2 một request dùng lại hồ sơ, 0 truy xuất RAG trong khảo sát và giữ đáp án khi thử lại. |
| 2. Chuẩn hóa build và tạo pool | Tạo requirements từ hồ sơ và đáp án. Đọc catalog song song RAG. Tạo reference, kiểm tra và đóng pool. | Tối đa 32 SKU, có build hoàn chỉnh, mỗi SKU có reference và có case tìm mở rộng cứu được phương án. |
| 3. Chọn và mở rộng | Gộp chọn/giải thích, xác thực phản hồi, bổ sung tối đa 16 SKU nếu có căn cứ và giới hạn call thực. | Bình thường một lượt chọn, tối đa hai. Pool gộp tối đa 48 SKU. Kết quả model sai không thành đề xuất hợp lệ. |
| 4. Giao diện và hồi quy | Thêm progress, câu hỏi làm rõ, giữ trạng thái khi lỗi, kiểm tra áp dụng và báo giá thẩm định. | Đầu cuối hoạt động từ khảo sát đến lưu, trường hợp thất bại có thông báo và thao tác phù hợp. |
| 5. Đo lại và nghiệm thu | Chạy cùng bộ ca, đối chiếu chất lượng câu hỏi, độ phủ pool, tỷ lệ retry và thời gian chờ. | Có bằng chứng về tốc độ, chất lượng câu hỏi và độ hợp lệ của build. Ghi giới hạn quan sát và những ca còn vướng nếu có. |

Triển khai phần đọc hồ sơ trước phần ghi. API nhận trường mới và dữ liệu cũ trước khi web bắt đầu phụ thuộc vào hồ sơ. Khi chuyển sang đường chọn mới, giữ envelope SSE cho client hiện có. Nếu dự án dùng cờ tính năng cho rollout, có thể bật cho nhóm kiểm thử trước và quay về đường đề xuất cũ trong thời gian xác minh. Rà soát caller rồi dọn nhánh chuyển tiếp khi client và dữ liệu lưu cũ đã được kiểm tra tương thích.

Log liên kết theo request ID, không cần ghi toàn văn mô tả, prompt hoặc khóa. Các trường nên có gồm `stage`, `durationMs`, `round`, `status`, `attempt`, `providerAttempts`, `ragStatus`, `poolSize`, `addedSkuCount`, `referenceCount`, `validationCodes` và `wordingFallbackCount`. Mỗi chỉ số cần có định nghĩa và mẫu số rõ, ví dụ tỷ lệ mở rộng thành công tính trên các yêu cầu đã mở rộng thật.

### Checklist bàn giao

- [ ] Hồ sơ có bằng chứng và có thể tái sử dụng qua hai vòng lẫn RAG cuối.
- [ ] Vòng 1 chỉ gọi Gemini một lần để trả cả hồ sơ và câu hỏi. Vòng 2 gọi một lần để tạo câu hỏi từ hồ sơ và đáp án.
- [ ] Câu hỏi đọc được với người dùng phổ thông và mỗi vòng giữ đúng phạm vi số câu.
- [ ] Không truy xuất RAG khi tạo câu hỏi. Không gọi model rà soát đáp án riêng trong đường mới.
- [ ] Model bước build nhận hồ sơ, đáp án, pool và nguồn trong cùng lượt chọn.
- [ ] Backend tạo pool từ reference hoàn chỉnh, tối đa 32 SKU và 0 model call nếu không có phương án hợp lệ.
- [ ] Sau một lượt chọn chưa đạt, chỉ bổ sung SKU khi có căn cứ. Tối đa 16 SKU mới và tối đa 48 SKU trong pool gộp.
- [ ] Số lần gọi thực đến Gemini để chọn build không quá hai trên cùng một lần tạo đề xuất.
- [ ] Mọi cấu hình được hiển thị và áp dụng có kết quả kiểm tra từ backend, giá từ catalog và cảnh báo phù hợp.
- [ ] Khách không mất khảo sát khi model lỗi, giá đổi hoặc cần làm rõ một điều kiện.
- [ ] Đã chạy unit, contract, E2E và build. Chất lượng và tốc độ provider thật có số liệu riêng hoặc được ghi là chưa xác minh.
