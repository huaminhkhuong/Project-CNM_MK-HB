# Đề xuất tích hợp RAG và LLM vào luồng Build PC

Ngày 28/11/2026. Phạm vi là chức năng đề xuất cấu hình sau đăng nhập. Luồng tự lắp tiếp tục do khách quyết định. Phần cẩm nang đã có thể sử dụng độc lập. Những thay đổi kiến trúc và các ngưỡng nghiệm thu dưới đây là đề xuất triển khai.

## Phần đã triển khai và kiểm tra ngày 29/11/2026

Hai vòng khảo sát truy xuất tri thức theo lời khách và đáp án trước đó. Sau khảo sát, LLM lập tiêu chí dưới dạng JSON. Bộ chọn xét cả hai nhánh đồ họa khi yêu cầu cho phép, giữ các tổ hợp đã kiểm tra, rồi truy xuất bảng đúng model trước quyết định cuối. Khi có hai nhánh đạt trong ngân sách, LLM so sánh các phương án này. Giá và số lượng vẫn lấy từ SQL. Báo cáo kiểm tra phân biệt thiếu đầu PCIe với thiếu bằng chứng về loại đầu. Điều kiện BIOS có bảng theo CPU sẽ được kiểm theo phiên bản, trường hợp thiếu thông tin được ghi rõ trong báo cáo.

Tài liệu RAG chuyên cho model hiện có 15 bản ghi. Khi cập nhật bảng thông số đã đối chiếu, chạy `node --import tsx scripts/sync-builder-model-evidence.ts` từ thư mục `services/api` để công bố lại bản cho `pc_builder`. [Dữ liệu và nguồn hãng](../../services/api/src/modules/pc-builder/hardware-evidence.ts)

Kiểm tra trên kho đang chạy cho ba ngân sách 20, 22 và 40 triệu đồng lần lượt cho bộ thu ngân hai màn dùng đồ họa tích hợp (13.554.000 ₫), bộ game 1080p dùng RTX 3070 Ti SUPRIM và nguồn 850 W (21.873.000 ₫), bộ chạy CUDA với RTX 5060 Ti 16 GB và 32 GB RAM (39.671.000 ₫). Tổng ở cả ba ca khớp đơn giá nhân số lượng. Đây là kết quả từng phiên tại thời điểm thử. Bộ thực nghiệm 120 phiên và các ngưỡng chất lượng ở cuối tài liệu vẫn là kế hoạch đánh giá.

## Quyết định kiến trúc

Đặt một lần truy xuất tri thức trước khi LLM chốt tiêu chí, và một lần truy xuất bằng mã hãng trước khi duyệt các tổ hợp linh kiện. Ở lần đầu, đơn vị cần tìm là **yếu tố làm thay đổi lựa chọn** (ví dụ, với quầy thu ngân, có cần hai đường xuất hình độc lập hay không). Ở lần sau, đơn vị cần tìm là **bằng chứng cho một thuộc tính của một model** (ví dụ, card ASUS cụ thể cần ba đầu PCIe 8-pin). Hai truy vấn có mục tiêu, tập tài liệu và thước đo khác nhau. Lời giải thích cuối sử dụng lại chính những bằng chứng đã ảnh hưởng quyết định.

## Đường xử lý trước khi sửa (mốc so sánh ngày 28/11/2026)

| Điểm trong đường xử lý | Hành vi hiện tại | Hệ quả |
| --- | --- | --- |
| `buildVerifiedProposal` | Gửi nhu cầu, ngân sách và đáp án cho LLM để sinh tiêu chí. Nạp linh kiện và luật từ DB, gọi `searchCatalog`, kiểm tra yêu cầu và tương thích rồi chọn tổ hợp. | LLM có tham gia lập tiêu chí. Bằng chứng trong thư viện tài liệu chưa xuất hiện ở bước chọn SKU này. |
| `streamAiSuggestBuild` | Khi đã có build, lấy tối đa 500 ký tự từ mô tả hoặc tên workload, truy xuất hai đoạn loại `custom_document`, scope `pc_builder`. Đưa tối đa 900 ký tự/đoạn cho LLM giải thích. Nhánh `no_match` kết thúc trước lần truy xuất này. | Hai người dùng cùng mô tả ban đầu nhưng trả lời khác nhau có thể gửi cùng một truy vấn. Việc thêm tài liệu mới chưa thay đổi thuật toán chọn linh kiện. |
| `HybridRAGEngine.search` | Lọc loại và phạm vi, lấy ứng viên dense và BM25, hợp hạng RRF với k=60, giữ top K. Khi K>2 còn đổi thứ tự để xếp ngữ cảnh cho LLM. Nếu dense lỗi có thể dùng riêng BM25. | Kết quả API có văn bản và metadata. Chưa có bằng chứng rằng một hit đứng đầu đã khớp đúng revision hoặc đúng thuộc tính. |
| API `/v1/rag/retrieve` | Trả `documents[{id,text,metadata,score_note}]`, số kết quả và prompt tổng hợp. `score_note` là trường tùy chọn chưa được điền ở tuyến này. | Muốn đánh giá thứ hạng phải ghi hạng trước bước đổi thứ tự, kênh truy xuất và trạng thái suy giảm. |

Điểm đối chiếu trong repo: [Dịch vụ đề xuất](../../services/api/src/modules/pc-builder/pc-builder.service.ts), [Bộ tìm tổ hợp](../../services/api/src/modules/pc-builder/catalog-proposal.ts), [Hybrid retrieval](../../services/ai-service/src/retrieval/hybrid_engine.py), [Hợp đồng API](../../services/ai-service/main.py).

## Kết quả truy xuất thực tế sau khi nạp cẩm nang

Ngày 28/11/2026, Chroma có 440 ID đoạn duy nhất của phiên bản đang hoạt động trong collection `pcmall_knowledge`, tổng chỉ mục từ 1.533 lên 1.973. Đã kiểm tra SHA-256 của file trong repo khớp bản phục vụ. Bảng sau dùng API thật với `doc_type=custom_document`, `target_service=pc_builder`, `top_k=2`, đúng tham số của bước giải thích. Đây là kiểm tra truy xuất có chủ đích, chưa đo kết quả build đầu cuối.

| Truy vấn thử | Quan sát trên phiên bản đã nạp |
| --- | --- |
| “Intel H HK K khác nhau thế nào khi lắp PC desktop?” | Đoạn giải nghĩa của Intel đứng đầu. |
| “KF556C40BBAK2-16 gồm mấy thanh và bao nhiêu GB?” | Đoạn có datasheet xác nhận kit 2×8 GB đứng đầu. |
| “ASUS PRIME-RX9070XT-O16G cần mấy đầu nguồn và dài bao nhiêu mm?” | Đoạn đúng MPN, ba đầu 8-pin và chiều dài 312 mm đứng đầu. |
| “DDR4 là gì và lắp vào khe DDR5 được không?” | Đúng đoạn DDR4/DDR5 đứng đầu. Đoạn thứ hai lấy giá từ tài liệu khác trong thư viện, củng cố yêu cầu tách dữ liệu giá và đọc SQL khi báo giá. |
| “quản lý quán cà phê, dùng KiotViet và hai màn hình” | Trước khi nạp: hai đoạn giáo trình chung. Sau khi nạp: ca POS phù hợp đứng đầu. |
| “Bán đồ uống ở quầy, một màn cho thu ngân một màn cho khách, có cần mua card rời?” | Hai đoạn đầu nói về lắp card và tai nghe. Cả hai bỏ sót quyết định iGPU và hai đường xuất hình. |
| “RAM 16 GB” | Hai kết quả đầu giới thiệu RAM Corsair và ADATA. Câu quá rộng để quyết định 1×16 hay 2×8. |
| “Muốn nâng cấp máy lên 32GB sau này, bây giờ dùng 16GB, main chỉ có 2 khe” | Đoạn so sánh một thanh và hai thanh đứng đầu. |
| “SSD Apacer AS2280P4 M.2 2280 PCIe” | Hồ sơ Apacer đứng đầu, một đoạn Kingston đứng thứ hai. Cần lọc hãng khi truy vấn đã có mã xác định. |
| “Nguồn 550 W chỉ có một dây 8 pin gắn được card 9070 XT bản Prime của Asus không?” | Trang dòng Sapphire đứng đầu; bằng chứng đúng của ASUS đứng thứ hai. Đủ để thấy tài liệu liên quan, chưa đủ để tự động phê duyệt tổ hợp. |

Việc lấy đúng các câu sát tiêu đề cẩm nang dễ hơn các cách hỏi mới của khách. Để tránh thổi phồng chất lượng, bộ đánh giá chính thức cần người viết truy vấn độc lập, không xem tiêu đề trước khi viết, và có các câu không tìm thấy bằng chứng trong kho.

## Luồng đề xuất qua một phiên tư vấn

| Thời điểm | LLM và RAG làm gì | Đầu ra được hệ thống kiểm tra |
| --- | --- | --- |
| Khách đã đăng nhập, nhập nhu cầu | Gửi nguyên văn câu tự nhập cho LLM kèm ngân sách. Trả về tác vụ, phủ định, điều đã biết, phần mơ hồ và cụm từ cần tra. Giữ nguyên lời khách song song với bản chuẩn hóa. | Mỗi suy luận lưu nguồn là lời khách, đáp án, tài liệu hay giả định. “Làm BA” có thể cần hỏi về phần mềm, chưa đủ để suy ra nhu cầu chạy mô hình AI. |
| Vòng 1, 4–5 câu | RAG tìm tài liệu theo tác vụ/môi trường desktop. LLM chọn các câu làm thay đổi ít nhất một tiêu chí còn thiếu, chẳng hạn số màn hình cần mua, phần mềm chính hoặc ngân sách có gồm ngoại vi. | Mỗi câu có một mục tiêu, trường tiêu chí bị ảnh hưởng và các lựa chọn tiếng Việt có dấu. Loại câu lặp nhu cầu đã rõ, pin laptop, cách kết nối mạng và câu gộp nhiều quyết định. Yêu cầu LLM sinh lại mục lỗi. |
| Vòng 2, 3–5 câu | Dùng nguyên mô tả cùng **nội dung câu hỏi và đáp án vòng 1** để tìm các đánh đổi còn mở. Ví dụ với quán cà phê, hỏi xem đồng thời camera trên máy thu ngân có cần thiết, hoặc có định bổ sung RAM sau này. | Từng câu có điều kiện phát sinh và tác động cụ thể. Khi LLM lỗi cho thử lại với đáp án đã lưu. Ghi nguồn câu và số lần sinh lại để kiểm tra tình trạng rơi về câu có sẵn. |
| Lập kế hoạch tài nguyên | LLM áp dụng tri thức truy xuất lên các câu trả lời, lập tiêu chí cứng/mềm và giải thích căn cứ. Ví dụ “hai màn đã có HDMI” sinh yêu cầu hai đường xuất phù hợp. | Kiểm schema, đơn vị và phủ định. Giá trị do khách yêu cầu được ưu tiên. Chặn tiêu chí tăng RAM/VRAM tùy ý nếu thiếu tác vụ hoặc bằng chứng. |
| Lấy ứng viên | SQL lấy SKU còn hàng, giá, số lượng bán, thuộc tính có cấu trúc. LLM tách câu hỏi kỹ thuật theo nhóm ứng viên rồi RAG tìm tài liệu hãng, bảng hỗ trợ và luật theo từng MPN. | Chọn nhiều nhánh CPU có iGPU, CPU+GPU rời, hai cách bố trí RAM. Khử trùng SKU; không loại mọi phương án giá tốt chỉ vì trượt top-K vector hoặc vượt tỷ lệ chi phí một linh kiện. |
| Ghép, kiểm thử và giải thích | Bộ tìm tổ hợp giữ các nhánh hợp lệ. LLM so các phương án đã kiểm, trình bày chi phí và đánh đổi theo nhu cầu. Với `no_match`, có thể tra cách giảm chi phí, rồi chạy lại bộ tìm trên điều kiện khách cho phép. | Mỗi kết luận ảnh hưởng khả năng lắp có dữ kiện đủ, luật và kết quả kiểm tra. Dùng chung kết quả này cho thông báo, modal và thao tác áp dụng. |

Nếu một điều kiện đã rõ, hỏi sâu vào yếu tố tiếp theo có khả năng thay đổi lựa chọn. Ví dụ “quản lý quán cà phê bằng KiotViet, đã có hai màn” đã trả lời loại công việc và số màn. Câu về cổng của màn chỉ có giá trị nếu nó đổi phương án đồ họa/cáp. Một câu về camera chỉ có giá trị nếu chạy camera trên chính PC. Nếu mô tả tự do đã nêu cả hai, LLM cần chuyển sang dữ liệu làm việc đồng thời, ngoại vi, khối lượng lưu trữ hoặc kế hoạch nâng cấp còn thiếu.

## Thiết kế nguồn tri thức và quyền quyết định của dữ liệu

| Nguồn | Khóa và nội dung cần giữ | Dùng để quyết định |
| --- | --- | --- |
| Danh mục giao dịch SQL | SKU, giá hiện tại, số đơn vị còn bán, số thanh/hộp, bảo hành của gói, thời điểm đọc | Tổng tiền và khả năng mua. Giá phải đọc lại khi áp dụng. |
| Chỉ mục linh kiện | SKU liên kết MPN, hãng, danh mục, alias, mô tả có thuộc tính và đơn vị, phiên bản đồng bộ | Tìm tên gần đúng, so biến thể rồi liên kết lại SQL. |
| Datasheet, CPU support list, QVL và manual | Hãng, MPN, revision, loại tài liệu, URL, trang/mục, ngày xác minh, mã phiên bản, độ tin cậy, hash và đoạn trích | Xác nhận thuộc tính cho đúng model. Bảng nên cắt theo dòng kèm tên cột, đơn vị và tiêu đề. |
| Tri thức chung và ca sử dụng | Tác vụ, câu hỏi, phạm vi, tiêu chí có thể bị ảnh hưởng, nguồn và ngày rà soát | Gợi câu hỏi, diễn giải thỏa hiệp. Một ví dụ tư vấn riêng không đặt ra yêu cầu bắt buộc cho mọi người cùng nghề. |
| Luật tương thích có phiên bản | ID luật, phạm vi, trường bắt buộc, điều kiện, nguồn, phiên bản và ca kiểm thử | Chạy cùng một phép kiểm ở đề xuất, báo cáo và áp dụng. |

Cẩm nang là điểm bắt đầu cho tri thức chung và ánh xạ nhãn. Cần tách các đoạn “tên bán hàng”, “trang dòng sản phẩm” và “datasheet đúng model” bằng metadata trước khi dùng chúng tự động xác nhận một thông số. Với tài liệu sửa đổi, lập chỉ mục phiên bản mới, kiểm đủ số đoạn rồi chuyển phiên bản hoạt động. Tách vòng đời cập nhật giá theo sự kiện kho khỏi vòng đời tài liệu kỹ thuật. Ưu tiên bổ sung MPN còn thiếu cho GPU/PSU, RAM/bo và CPU/BIOS theo tần suất xuất hiện trong các build.

## Truy vấn và tiêu chuẩn chấp nhận bằng chứng

1. Tạo truy vấn theo **ý định** từ nguyên văn, đáp án và các điều phủ định. Ví dụ “POS tại quầy, hai màn HDMI độc lập, đã có màn, không chơi game”. Truy vấn riêng cho tác vụ, điều kiện xuất hình và khả năng nâng cấp. Phủ định trở thành ràng buộc có cấu trúc, tránh để từ “game” chi phối lần tìm ngữ nghĩa.
2. Tạo truy vấn **theo thuộc tính** sau khi lấy ứng viên SQL, ví dụ “PRIME-RX9070XT-O16G power connectors dimensions”. Chuẩn hóa khoảng trắng/dấu gạch khi tìm, giữ mã gốc để xác nhận. Ưu tiên khớp MPN chính xác và revision; dùng bộ lọc category, brand, document kind, version, scope. Với yêu cầu tài liệu ở cấp họ, ghi rõ cấp áp dụng.
3. Lấy ứng viên bằng BM25 cho mã, dense đa ngữ cho diễn đạt tiếng Việt/Anh. Hợp hạng rồi xếp lại dựa trên độ khớp model, thuộc tính và nguồn. Thử nghiệm độ sâu 10/20/40 cho mỗi kênh trên tập phát triển. RRF kết hợp thứ hạng; giá trị của nó không phải xác suất một thông số đúng. Hiệu chỉnh ngưỡng từ chối riêng cho mã sản phẩm và ca sử dụng.
4. Trả một gói bằng chứng có thể tái hiện. Ví dụ rút gọn: `{sku:878, mpn:"PRIME-RX9070XT-O16G", field:"pcie_8pin_required", value:3, unit:"connector", sourceKind:"manufacturer_spec", locator:"Tech Specs / Power Connectors", url, chunkId, documentVersion}`. Lưu cả giá trị xuất xứ khác nhau khi có mâu thuẫn.
5. Bộ kiểm chứng xét từng điều kiện theo ba trạng thái **đạt / không đạt / thiếu dữ liệu**. Trang của cùng họ GPU chỉ đủ hỗ trợ tìm kiếm; để khẳng định khả năng cấp điện phải có dữ kiện card **và** nguồn. Khi thiếu dữ liệu cứng, thử SKU có bằng chứng tốt hơn hoặc báo cần xác minh. LLM mô tả lý do với người dùng. Thẩm định lại khi nguồn thay revision hoặc người dùng đổi linh kiện.

## Ba ca quyết định trên desktop

**Hai thanh RAM.** Với mục tiêu 16 GB, lập ba ứng viên: một SKU 1×16, một kit 2×8 và hai đơn vị SKU 1×8. Số khe dùng = số thanh/hộp × số hộp. Thành tiền = giá/hộp × số hộp. Dùng datasheet để xác nhận kit, dùng SQL để lấy giá/tồn, kiểm DDR và khe còn trống. Với iGPU, LLM có thể ưu tiên hai kênh theo nhu cầu; với bo hai khe và kế hoạch lên 32 GB, so chi phí 1×16 hôm nay. Chỉ hứa mức xung cụ thể khi nền tảng và điều kiện áp dụng cho phép. [Datasheet kit Kingston](https://www.kingston.com/datasheets/KF556C40BBAK2-16.pdf)

**GPU và nguồn.** Với PRIME-RX9070XT-O16G, hãng ghi dài 312 mm, cần ba đầu 8-pin và khuyến nghị PSU 750 W. Nếu dữ liệu nội bộ ghi một đầu 8-pin, lưu xung đột, đối chiếu SKU/revision rồi bỏ phương án chưa chắc chắn khỏi danh sách tự động áp dụng. Số 750 W là khuyến nghị nguồn hệ thống. Phải kiểm riêng số/cấu hình dây của PSU và khoảng hở case sau lắp két. Cùng báo cáo kỹ thuật cấp dữ liệu cho cả toast lẫn cửa sổ giải thích. [Thông số ASUS](https://www.asus.com/us/motherboards-components/graphics-cards/prime/prime-rx9070xt-o16g/techspec/)

**Vượt ngân sách.** Ưu tiên một build trong trần đáp ứng tất cả yêu cầu cứng. Ví dụ ngân sách 20.000.000 ₫, phương án 21.305.000 ₫ vượt 1.305.000 ₫, khoảng 6,53%. Nếu đây là phương án đã kiểm đạt, hiển thị tổng, mức chênh, lựa chọn thay thế đã kiểm nếu có và nút xác nhận riêng. Trên ngưỡng 10% hiện hành, yêu cầu khách điều chỉnh ngân sách rồi tính lại. Khi áp dụng, đọc lại giá/tồn và kiểm đúng SKU, số lượng, tổng đã đồng ý. Nếu giỏ thay đổi, lấy lại xác nhận. Không gắn nhãn “rẻ nhất thị trường”; bộ tìm chỉ biết các phương án đã xét trong kho.

## Thiết kế thực nghiệm cho khóa luận

**Giả thuyết H1.** Truy xuất sớm theo ngữ cảnh giúp giảm câu hỏi trùng/sai chủ đề và tăng số tiêu chí hữu ích được làm rõ. **H2.** Tra theo MPN và thuộc tính trước bước duyệt giúp giảm kết luận tương thích sai, đặc biệt khi hai mẫu cùng tên họ có thông số khác nhau. **H3.** Lợi ích còn đủ lớn sau khi tính độ trễ và chi phí truy xuất.

| Biến thể so sánh | Thay đổi duy nhất cần quan sát |
| --- | --- |
| A • luồng hiện tại | SQL + tiêu chí do LLM lập + hai đoạn RAG ở bước giải thích. |
| B • truy xuất sớm | Giữ cách chọn SKU của A, thêm tài liệu theo tác vụ vào hai vòng hỏi và lập tiêu chí. |
| C • bằng chứng theo MPN | Giữ B, thêm lọc nguồn, truy xuất thuộc tính và kiểm chứng ba trạng thái trước khi duyệt tổ hợp. |
| D • xếp hạng lại | Giữ C, thêm reranker. So thêm BM25 đơn, dense đơn và hybrid trên chính tập truy vấn của C để biết lợi ích của từng kênh. |

Lập ít nhất 120 phiên có lời nhu cầu tự nhiên và đáp án cố định, trải đều văn phòng/POS, game, sáng tạo, lập trình/AI và nhiều mức ngân sách. Bao gồm phủ định, tiếng Việt thiếu dấu, từ viết tắt, tên model gần nhau, sai nhãn hãng, thiếu đầu nguồn, BIOS chưa biết, thiếu hàng và giá vừa đổi. Tách train/dev/test theo họ sản phẩm và biến thể lời hỏi; giữ riêng một tập theo thời gian với catalog mới. Khóa snapshot giá/stock, phiên bản luật, embedding, cẩm nang, prompt và model. Hai người am hiểu phần cứng gán độc lập dữ kiện/đoạn cần tìm, câu hỏi có ích và tính hợp lệ của build, ghi bất đồng rồi phân xử. Một nhu cầu có thể có nhiều build đúng.

| Tầng đo | Chỉ số và mẫu số | Mục tiêu thí điểm trước khi mở rộng |
| --- | --- | --- |
| Tìm tài liệu | Recall@5 với tập đoạn liên quan; nDCG@5 theo mức đúng model/đúng thuộc tính; top-1 exact MPN. Chấm trên hạng trước khi sắp ngữ cảnh. | Recall@5 ≥ 90% cho thuộc tính trọng yếu có tài liệu, báo riêng nhóm không có nguồn. |
| Câu hỏi khảo sát | Tỷ lệ câu trùng thông tin, lệch desktop hoặc không thay đổi tiêu chí trên tổng câu. Chấm riêng mỗi vòng và nhánh tự nhập. | Câu pin laptop/kết nối mạng ngoài phạm vi = 0 trên tập kiểm. Mục tiêu giảm ít nhất một nửa tỷ lệ câu vô ích so với A. |
| Bằng chứng và build | Tỷ lệ phát biểu kỹ thuật có nguồn đúng thuộc tính/model; tỷ lệ “đạt” sai trong bộ lỗi cứng; tỷ lệ đề xuất khả dụng khi có nghiệm; tỷ lệ từ chối sai. | Không quan sát false-pass lỗi cứng trong tập kiểm; ≥ 95% phát biểu kỹ thuật được nguồn hỗ trợ. Công bố số mẫu và khoảng tin cậy. |
| Giá và trải nghiệm | Sai lệch tổng theo SKU × số lượng, số lần áp vượt trần chưa xác nhận, số phiên tới build đầu tiên; p50/p95 độ trễ từng bước và chi phí LLM/phiên. | Tổng tiền khớp SQL, mọi lần vượt trần đều có xác nhận. So p95 và chi phí với A trước khi chọn D. |

Đánh giá A–D trên cùng phiên, lặp với nhiều lần sinh; báo chênh lệch ghép cặp và khoảng tin cậy bootstrap 95% theo **phiên**. Kiểm tra riêng nhóm dữ liệu thiếu để tránh bộ kiểm “an toàn” bằng cách từ chối mọi build. Chỉ số kiểu RAGAs có thể giúp rà phát biểu không có căn cứ; chuyên gia và phép kiểm phần cứng vẫn là chuẩn cho kết quả lắp được. Các tỷ lệ trên là tiêu chí đề xuất, cần báo kết quả đo thực tế riêng.

## Thứ tự triển khai

1. **Dữ liệu gốc và đo hiện trạng.** Bổ sung MPN, revision, số thanh/hộp, số đầu PCIe, khoảng hở và nguồn xác nhận. Chạy bộ câu kiểm chuẩn trên A. Tách rank tìm kiếm khỏi thứ tự prompt. Ghi query, ID đoạn và phiên bản, hạn chế lưu thông tin cá nhân trong mô tả tự do.
2. **Thử nghiệm kín trên ba cặp linh kiện.** GPU–PSU/case, CPU–bo/BIOS, RAM–bo. Chạy B/C song song A trên cùng dữ liệu. Kiểm tra tay các trường hợp kết quả khác nhau, nhất là khi C từ chối build A xem là hợp lệ.
3. **Tích hợp giao diện Build PC.** Giữ hai vòng làm rõ. Hiển thị tổng tiền, cách bố trí RAM, mức vượt trần và lý do liên quan đến nhu cầu. Lưu nguồn theo quyết định để nhân viên/khách mở khi cần. Màn hình chính chỉ hiện tư vấn ngắn.
4. **Phát hành có kiểm soát.** Chọn biến thể đạt tiêu chí, bật theo nhóm phiên. Theo dõi lỗi cứng, thiếu bằng chứng, bỏ dở khảo sát và p95. Giữ phiên bản model/index/luật trước để quay lại. Khi LLM hoặc RAG lỗi, báo đúng bước bị gián đoạn và giữ câu trả lời của khách.

## Cơ sở nghiên cứu

- Lewis và cộng sự giới thiệu kết hợp bộ nhớ tham số của mô hình với kho tài liệu có thể cập nhật. Áp dụng ở đây là buộc quyết định cần kiến thức ngoài mô hình đi kèm đoạn nguồn tương ứng. [NeurIPS 2020](https://proceedings.neurips.cc/paper/2020/hash/6b493230205f780e1bc26945df7481e5-Abstract.html)
- Cormack, Clarke và Büttcher đưa ra Reciprocal Rank Fusion để hợp nhiều bảng thứ hạng. Tại PC Mall cần thử trên cả mã chính xác và mô tả tiếng Việt, rồi đo lợi ích từng kênh. [SIGIR 2009, bản của tác giả](https://cormack.uwaterloo.ca/cormack/cormacksigir09-rrf.pdf)
- BEIR so sánh nhiều họ retriever trên các miền khác nhau và ghi nhận đánh đổi giữa hiệu quả và chi phí của reranking. Đây là cơ sở cho so sánh BM25, dense, hybrid và rerank trong kho linh kiện. [Thakur và cộng sự, 2021](https://arxiv.org/abs/2104.08663)
- RAGAs tách việc đo chất lượng ngữ cảnh khỏi độ bám nguồn của câu trả lời. Thiết kế đánh giá ở trên bổ sung hai điều kiện đặc thù thương mại là khả năng lắp thực tế và tổng tiền tại thời điểm áp dụng. [Es và cộng sự, EACL 2024](https://aclanthology.org/2024.eacl-demo.16/)
