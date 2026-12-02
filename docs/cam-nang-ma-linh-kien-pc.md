# Cẩm nang đọc mã linh kiện và đối chiếu danh mục PC Mall

Ấn bản ngày 28/11/2026. Phạm vi gồm 1.380 SKU, 12 danh mục. Mỗi hồ sơ hãng nêu cách đọc mã, liên kết đối chiếu và họ sản phẩm xuất hiện trong kho. Cuối tài liệu là chỉ mục SKU để tìm lại tên bán hàng. Giá, tồn kho và tình trạng hàng do hệ thống bán hàng cung cấp tại thời điểm lên cấu hình.

## Cách sử dụng nguồn

Ví dụ có mã hãng chính xác và datasheet có thể dùng để kiểm tra thuộc tính ghi rõ. Trang theo dòng hoặc nhãn hiệu dùng để nhận diện và tìm manual phù hợp. Tên bán hàng trong chỉ mục chỉ giúp tìm SKU. Với thuộc tính quyết định khả năng lắp như đầu nguồn, BIOS, chiều dài card, hãy lấy bằng chứng đúng mã và revision. Nếu hai nguồn mâu thuẫn, giữ trạng thái cần xác minh.

## Phạm vi danh mục

CPU (126) · Bo mạch chủ (120) · RAM (120) · Card đồ họa (134) · SSD (120) · Bộ nguồn (120) · Vỏ máy (120) · Tản nhiệt và quạt (120) · HDD (100) · Màn hình (100) · Bàn phím và chuột (100) · Tai nghe (100).

## Đối chiếu nhãn nội bộ và tên hãng

67 nhãn thương hiệu trong DB. Có 269 SKU mang nhãn nội bộ PC Mall. Đối chiếu tên hàng cho ra 97 nhãn hãng/dòng có thể tra cứu và một nhóm PRO BUSINESS gồm 6 SKU vỏ chưa đủ dữ liệu xác định hãng. Intel/AMD trong tên chipset chưa xác định hãng bo. Essential-X là dòng Exascend. Giữ cả tên gốc lẫn SKU để kiểm chứng. Việc phân nhóm phục vụ tra cứu, chưa sửa bản ghi sản phẩm.

## CPU desktop và mobile • Intel H, HK, K, HX

Chip H là CPU Intel hiệu năng cao cho máy di động. HK cũng dành cho máy di động, mở khóa hệ số nhân. K trên CPU desktop như Core i5-13600K chỉ khả năng mở khóa. HX thuộc dòng di động hiệu năng cao. Khi lắp máy bàn socket rời, tra package và danh sách CPU của bo mạch trước khi đưa vào giỏ. Chữ H ở chipset H610 có nghĩa khác với hậu tố H của CPU. [Tài liệu đối chiếu](https://www.intel.com/content/www/us/en/support/articles/000058567/processors/intel-core-processors.html)

## Intel F, KF, T, U và tên Core Ultra

F cần card đồ họa rời để xuất hình. KF kết hợp mở khóa và yêu cầu GPU rời. T chỉ biến thể tối ưu điện năng, U chỉ dòng di động tiết kiệm điện. Core i5-12400 và i5-12400F là hai mã khác nhau. Với Core Ultra, đọc số series theo hệ tên riêng, sau đó tra socket, đồ họa tích hợp và công suất tối đa của chính model. [Tài liệu đối chiếu](https://www.intel.com/content/www/us/en/processors/processor-numbers.html)

## CPU Intel • BOX, TRAY và tản kèm

BOX và TRAY mô tả cách phân phối. Giữ riêng mã CPU, mã hàng bán và phần phụ kiện trong hộp. Khi tính giá trọn bộ, kiểm tra từng gói có tản hay cần mua tản riêng, socket gá lắp và chế độ bảo hành do bên bán áp dụng. [Tài liệu đối chiếu](https://www.intel.com/content/www/us/en/support/articles/000029613/processors.html)

## Ryzen AMD • đọc mã desktop và kiểm tra iGPU

Ryzen 5 5600X dùng socket AM4 và cần GPU rời. Ryzen 5 7500F là mẫu AM5 cũng cần card rời. Đừng suy diễn mọi CPU Ryzen thiếu chữ G đều cần GPU rời. Đọc mục Graphics Capabilities của đúng model. Với PC thu ngân hoặc văn phòng, kiểm tra đường xuất hình trước khi dành ngân sách cho GPU. [Ryzen 5 7500F](https://www.amd.com/en/products/processors/desktops/ryzen/7000-series/amd-ryzen-5-7500F.html) [Tài liệu đối chiếu](https://www.amd.com/en/products/processors/desktops/ryzen/5000-series/amd-ryzen-5-5600x.html)

## Ryzen AMD • X, G, F và X3D

Trong danh mục Ryzen desktop, G thường xuất hiện trên các mẫu có đồ họa tích hợp mạnh cho dòng tương ứng. X phân biệt một biến thể hiệu năng trong họ, X3D gắn với 3D V-Cache. F là dấu hiệu cần kiểm tra yêu cầu GPU rời. Việc chọn giữa hai đời Ryzen còn phụ thuộc nền tảng AM4/AM5, DDR, ứng dụng và giá cả bộ. [Tài liệu đối chiếu](https://www.amd.com/content/dam/amd/en/documents/partner-hub/ryzen/amd-consumer-pocket-guide-ryzen-radeon-july-2024.pdf)

## Mainboard • socket đúng, chipset và BIOS

Một CPU chỉ được xác nhận hỗ trợ khi mã CPU xuất hiện trong danh sách của đúng bo mạch và phiên bản BIOS đạt mức yêu cầu. Tra cả revision bo. Chữ H, B, Z trên H610, B760, Z790 là tên chipset Intel. Với AMD, B550 và B650 thuộc hai nền tảng khác nhau. Hãy lưu tên bo, mã CPU và BIOS tối thiểu cùng một bản ghi. [Tài liệu đối chiếu](https://www.asus.com/au/support/faq/1045511/)

## Bo mạch • D4, M.2, M, WIFI và cổng xuất hình

ASRock B760M-HDV/M.2 D4 dùng DDR4. M.2 mô tả loại khe, phải đọc giao tiếp được hỗ trợ. Tên B760 hoặc socket LGA1700 riêng lẻ chưa cho biết bo dùng DDR4 hay DDR5. Với hai màn hình tra số cổng HDMI/DP dùng đồng thời và đồ họa của CPU hoặc card xuất hình. [Tài liệu đối chiếu](https://asrock.com/MB/Intel/B760M-HDVM.2%20D4/index.us.asp)

## RAM DDR4 là gì? DDR5 là gì?

DDR4 và DDR5 là hai thế hệ bộ nhớ làm việc tạm thời. Khi chọn RAM desktop, đối chiếu thế hệ trên bo và CPU, kiểu thanh UDIMM và dung lượng hỗ trợ. Khe DDR4 và DDR5 có vị trí rãnh khóa khác nhau, không lắp chéo. DDR5 có băng thông và cách tổ chức kênh con khác DDR4. Nâng RAM khác thế hệ thường phải đổi nền tảng. [Tài liệu đối chiếu](https://www.kingston.com/en/blog/pc-performance/ddr-memory-generation-differences)

## RAM • dung lượng GB, tốc độ MT/s và CL

GB là lượng dữ liệu RAM chứa được. MT/s là triệu lượt truyền mỗi giây. CL là số chu kỳ chờ truy cập cột. Ví dụ tính phần độ trễ CAS của DDR4-3200 CL16 là 2000 × 16 / 3200 = 10 ns. Đây là phép tính một thành phần của độ trễ, hiệu năng ứng dụng còn phụ thuộc dung lượng đủ, kênh nhớ và CPU. [Tài liệu đối chiếu](https://www.kingston.com/en/blog/pc-performance/ddr-memory-generation-differences)

## RAM desktop • một thanh 16 GB hay hai thanh 8 GB?

Cả 1×16 GB và 2×8 GB đều cho tổng 16 GB. Hai thanh lắp đúng khe trên nền tảng hai kênh có thể tăng băng thông, đáng xét với iGPU. Một thanh giữ thêm khe trống, có lợi khi dự định lên 32 GB trên bo hai khe. So cả giá combo, số khe, loại RAM và ý định nâng cấp. Hỏi người dùng về công việc, không bắt họ tự chọn thuật ngữ. [Tài liệu đối chiếu](https://www.kingston.com/en/blog/pc-performance/ddr-memory-generation-differences)

## Kingston KF556C40BBAK2-16 • RAM DDR5 16 GB 2×8 GB

SKU 815, Kingston FURY Beast RGB KF556C40BBAK2-16 là một kit gồm hai thanh 8 GB. Hãng ghi DDR5-5600 CL40 theo XMP, SPD JEDEC DDR5-4800. Một hộp chiếm hai khe và thanh toán một đơn vị SKU. Hai hộp sẽ thành bốn thanh, tổng 32 GB. Khi tìm RAM 16 GB phải phân biệt tổng dung lượng và dung lượng mỗi thanh. [Tài liệu đối chiếu](https://www.kingston.com/datasheets/KF556C40BBAK2-16.pdf)

## RAM • XMP, EXPO, QVL và số khe

XMP và EXPO là profile thiết lập bộ nhớ. Tốc độ ở profile có thể khác tốc độ mặc định. QVL công bố tổ hợp kit và nền tảng đã kiểm thử. Tra đúng part number, số DIMM lắp, giới hạn của CPU và hướng dẫn chọn khe trên bo. Kit ngoài danh sách cần thêm bằng chứng trước khi hứa tốc độ ép xung. [Tài liệu đối chiếu](https://www.amd.com/en/products/processors/ryzen-compatible-memory.html)

## RAM • UDIMM, SO-DIMM, RDIMM và ECC

UDIMM desktop và SO-DIMM nhỏ gọn có kích thước khác nhau. RDIMM dùng thanh ghi, thường gặp trên máy chủ. Khi tái sử dụng RAM, xác định thế hệ DDR, kiểu thanh, khả năng ECC của CPU và bo. On-die ECC bên trong chip DDR5 khác với cơ chế bảo vệ trên toàn đường truyền của nền tảng ECC. [Tài liệu đối chiếu](https://www.kingston.com/en/blog/pc-performance/ddr-memory-generation-differences)

## GPU • hãng chip, hãng card, Ti, SUPER, XT, OC

GeForce RTX và Radeon RX chỉ họ GPU. NVIDIA dùng các tên biến thể như Ti và SUPER, AMD dùng XT ở một số dòng. ASUS, Gigabyte, MSI và các đối tác có nhiều thiết kế cho cùng GPU. Phải so VRAM, kích thước, đầu nguồn và cổng xuất theo mã card. OC là biến thể xung của hãng. Tên hậu tố chưa đủ để dự báo FPS. [Tài liệu đối chiếu](https://www.nvidia.com/en-us/geforce/graphics-cards/compare/)

## ASUS PRIME-RX9070XT-O16G • kích thước card và đầu nguồn

Card ASUS PRIME-RX9070XT-O16G dài 312 mm, rộng 130 mm, dày 50 mm, dùng 3 đầu PCIe 8-pin. ASUS khuyến nghị nguồn hệ thống 750 W. Đây là công suất nguồn cho máy, khác công suất tiêu thụ riêng của GPU. Khi ráp SKU 878, đối chiếu nguồn có đủ đầu cắm và chiều dài khả dụng của case sau khi lắp quạt hoặc két trước. [Tài liệu đối chiếu](https://www.asus.com/us/motherboards-components/graphics-cards/prime/prime-rx9070xt-o16g/techspec/)

## SSD • SATA, NVMe, PCIe và kích thước M.2 2280

M.2 là kiểu dáng, 2280 cho biết thanh rộng 22 mm và dài 80 mm. M.2 có thể sử dụng SATA hoặc PCIe/NVMe. Một SSD SATA 2,5 inch thường cần dây dữ liệu SATA và đầu nguồn SATA. Trước khi chọn kiểm tra giao tiếp, chiều dài vít giữ, số lane và chia sẻ cổng trong manual bo mạch. [Tài liệu đối chiếu](https://www.kingston.com/en/ssd/ssd-faq)

## SSD • dung lượng, TBW và số đọc/ghi

TBW biểu thị lượng dữ liệu ghi theo điều kiện độ bền được công bố. Khi dựng video hoặc ghi liên tục, tra đúng mức dung lượng, bảo hành và tải làm việc. Cùng họ AS2280P4 có bảng hiệu năng theo từng dung lượng. Tốc độ tuần tự tối đa trong datasheet không mô tả toàn bộ trải nghiệm mở ứng dụng. [Tài liệu đối chiếu](https://www.apacer.com/upload/media/download/Personal-biz/Specification%20Sheet/Data_Sheet_AS2280P4.pdf)

## Apacer AS2280P4 • SSD M.2 2280 PCIe Gen3 x4 theo mã hãng

Apacer AS2280P4 dùng PCIe Gen3 x4 và định dạng M.2 2280. Bản 256 GB có mã AP256GAS2280P4-1, bản 512 GB là AP512GAS2280P4-1. Mức đọc tối đa quảng bá cho cả dòng không đại diện cho mọi dung lượng. Khi hai phiên bản datasheet ghi khác nhau, xác minh revision trước khi công bố tốc độ cụ thể. [Datasheet Apacer](https://www.apacer.com/upload/media/download/Personal-biz/Specification%20Sheet/Data_Sheet_AS2280P4.pdf)

## HDD • desktop, NAS, camera và công nghệ CMR/SMR

Đọc đúng mã ổ và dung lượng trước khi suy ra công nghệ ghi. Seagate có bảng CMR/SMR theo dòng và dung lượng. Với máy lưu camera, hỏi số luồng và thời gian giữ dữ liệu. Với NAS, kiểm tra danh sách hỗ trợ của thiết bị. Với PC phổ thông, phân biệt ổ hệ điều hành và ổ lưu trữ dung lượng lớn. [Tài liệu đối chiếu](https://www.seagate.com/products/cmr-smr-list/)

## PSU • công suất, đầu EPS/PCIe và cáp modular

Tổng watt là một điều kiện. Kiểm tra riêng đầu nguồn CPU EPS, đầu GPU PCIe 6+2 hoặc 16 chân, chuẩn dây, đường 12 V và kích thước PSU. Dây modular phía nguồn có pinout phụ thuộc dòng sản phẩm. Khi đổi nguồn, dùng dây được hãng xác nhận cho đúng mẫu. Huy hiệu Bronze/Gold nói về hiệu suất chuyển đổi, chưa xác nhận đủ đầu cấp GPU. [Tài liệu đối chiếu](https://www.corsair.com/us/en/s/psu-cable-compatibility)

## Case • ATX, microATX, Mini-ITX và khoảng hở

Kiểm tra các chuẩn bo được case hỗ trợ, độ dài nguồn và card, số slot mở rộng, chiều cao tản. Với két ở mặt trước, tra mức dài GPU còn lại ở cách bố trí đó. Mini Tower, Mid Tower hay XL là tên phân hạng, các kích thước thực tế phụ thuộc bản vỏ và cách lắp. [Tài liệu đối chiếu](https://www.fractal-design.com/products/cases/north/north-xl/)

## Tản khí, AIO và quạt case

Với tản khí cần tra ngàm socket, chiều cao tháp và khoảng trống RAM. Ở NH-D15, nâng quạt trước để tránh RAM cao sẽ tăng chiều cao tổng. Với AIO kiểm tra vị trí két, độ dày két cộng quạt, đầu bơm/quạt trên bo. Quạt case đơn lẻ không thay cho bộ tản CPU. [Tài liệu đối chiếu](https://www.noctua.at/en/support/faqs/how-can-i-ensure-both-case-and-ram-compatibility-with-my-nh-d15)

## Màn hình desktop • độ phân giải, tần số, cổng

Kích thước inch, số điểm ảnh và Hz là ba thuộc tính riêng. Với văn phòng hai màn, kiểm tra hai đường xuất độc lập và cổng đầu vào thực tế. Với thiết kế, tra không gian màu, độ phủ và điều kiện đo. Với game, ghép độ phân giải/tần số mong muốn với GPU, cổng và dây phù hợp. [Tài liệu đối chiếu](https://www.viewsonic.com/global/products/lcd/VA2708-2K-MHD)

## Bàn phím và chuột • layout, switch, phương thức kết nối

Bàn phím full-size có cụm phím số, TKL bỏ cụm này. Với nhập liệu tại quầy, hỏi có dùng phím số thường xuyên. Kiểm tra layout, dây USB, receiver 2,4 GHz hoặc Bluetooth theo đúng model. Tần số polling mô tả tốc độ báo cáo, riêng con số này chưa đủ so độ trễ toàn hệ thống. [Tài liệu đối chiếu](https://www.razer.com/gaming-keyboards/razer-huntsman-v3-pro-tenkeyless-8khz)

## Tai nghe và micro • analog, USB, Bluetooth

Cùng tên họ có thể có bản jack 3,5 mm, USB hoặc không dây qua receiver. Đối chiếu cổng sẵn có và nhu cầu họp thoại. Mono và Duo phân biệt thiết kế một hoặc hai bên tai ở dòng Jabra Biz. Nếu tai nghe dùng Bluetooth, kiểm tra máy có bộ thu phù hợp. Tách ngân sách ngoại vi khỏi thân máy theo yêu cầu khách. [Tài liệu đối chiếu](https://www.jabra.com/_/media/Jabra_VXi_Product-Documentation/Jabra-Biz-1100/Technical-specifications/RevA/Jabra-Biz-1100-Tech-Specs-WEB-250424.pdf)

## PC quản lý quán cà phê • POS, KiotViet và hai màn hình

Với mô tả quản lý quán cà phê dùng phần mềm bán hàng, hỏi những yếu tố có thể đổi bộ linh kiện, chẳng hạn tại giờ cao điểm có mở camera hoặc bảng tính trên cùng máy không, hai màn dùng độc lập hay trình chiếu cùng nội dung, có sẵn màn và cổng nào. Kiểm tra cổng xuất trên bo và khả năng đồ họa của đúng CPU. Đây là tình huống tư vấn, chưa phải yêu cầu cấu hình do nhà cung cấp POS công bố. [Tài liệu đối chiếu](https://asrock.com/MB/Intel/B760M-HDVM.2%20D4/index.us.asp)

## Hồ sơ theo hãng

Mỗi hồ sơ nêu danh mục tìm thấy trong kho, ví dụ và phạm vi của tài liệu tham khảo. Liên kết có thể là datasheet một mẫu, thư viện sản phẩm hoặc trang nhãn hiệu tại thị trường địa phương. Mức xác minh cần xét đối với từng thuộc tính và từng SKU.

### 1STPLAYER • Bộ nguồn

ACK-BRZ-750 thuộc nhóm nguồn ACK Bronze. Khi so bản 650/750 W, tra bảng đầu cắm của từng bản. [1STPLAYER – tài liệu tra cứu](https://1stplayer.com/product/power-supply-ack-bronze/)

### ADATA • RAM, SSD

XPG là nhãn hiệu năng của ADATA. SPECTRIX D50 có nhiều part number theo dung lượng, tốc độ và màu. Giữ nguyên mã AX… khi đối chiếu profile. [ADATA – tài liệu tra cứu](https://webapi3.adata.com/storage/downloadfile/datasheet_xpg_spectrix_d50_ddr4_rgb_dram_20250926_v2.pdf)

### AGI • SSD

AI238 có biến thể 2,5 inch và M.2 SATA. Phải giữ trường kiểu dáng kể cả khi dung lượng và họ sản phẩm giống nhau. [AGI – tài liệu tra cứu](https://agi-gear.com/wp-content/uploads/2026/04/Datasheet_2.5_AI238_0120.pdf)

### AIGO • Bộ nguồn, Vỏ máy

Tên nội bộ VK550 có dòng ghi 500 W. Khi thiếu ảnh tem hoặc datasheet đúng mã, để công suất ở trạng thái chờ xác minh. [AIGO – tài liệu tra cứu](https://aigovietnam.vn/danh-muc-san-pham/san-pham/)

### AMD • CPU

Ryzen 3/5/7/9 là cấp sản phẩm trong từng thế hệ. Tra socket, bộ nhớ và mục Graphics Capabilities của từng mã. Radeon RX là họ GPU của AMD. [AMD – tài liệu tra cứu](https://www.amd.com/en/products/processors/desktops/ryzen/5000-series/amd-ryzen-5-5600x.html)

### Antec • Bộ nguồn

Meta V550 EC, Meta V650 EC và G750 là các tên trong kho. Danh mục nguồn hãng có nhiều dòng và bản theo thị trường. Cần bảng cáp của đúng bản EC trước khi duyệt GPU. [Antec – tài liệu tra cứu](https://antec.com/product/power-series)

### AOC • Màn hình

Giữ nguyên toàn bộ model như 24B36X và 16T20. Với màn di động tra cách cấp nguồn và tín hiệu hình ảnh từ máy bàn. [AOC – tài liệu tra cứu](https://saas.aoc.com/product/24B36X)

### Apacer • RAM, SSD

PANTHER là dòng bộ nhớ. AS2280P4 là SSD M.2 PCIe. Hai SKU gõ APCER trong tên được tra theo mã AS2280P4 của Apacer. [Apacer – tài liệu tra cứu](https://www.apacer.com/en/product/personal-product/detail/personal_ssd/as2280p4_m2_pcie_gen3x4)

### Apple • Tai nghe

AirPods 4 có các phiên bản tính năng khác nhau. Tra đúng phiên bản khi cần khử ồn, đối chiếu Bluetooth và khả năng dùng micro trên máy khách. [Apple – tài liệu tra cứu](https://support.apple.com/en-ie/121203)

### ASRock • Bo mạch chủ, Card đồ họa, Bộ nguồn

B760M-HDV/M.2 D4 tách được chipset B760 và biến thể RAM D4. Với B550M PRO4 hoặc card Challenger cần mở tài liệu đúng danh mục. [ASRock – tài liệu tra cứu](https://asrock.com/MB/Intel/B760M-HDVM.2%20D4/index.us.asp)

### ASUS • Bo mạch chủ, Card đồ họa, Bộ nguồn, Vỏ máy, Màn hình, Bàn phím và chuột, Tai nghe

PRIME, TUF Gaming, ROG xuất hiện ở nhiều danh mục. Với bo giữ hậu tố D4/WIFI và revision. Với GPU giữ trọn chuỗi PRIME-RX9070XT-O16G để lấy kích thước và đầu nguồn. [ASUS – tài liệu tra cứu](https://www.asus.com/us/motherboards-components/graphics-cards/prime/prime-rx9070xt-o16g/techspec/)

### AULA • Bàn phím và chuột

L99, HERO75HE và AG60 Pro là các mã riêng. Khi mua cho nhập liệu, tra ảnh layout, cụm số và loại switch cho đúng mã. [AULA – tài liệu tra cứu](https://www.aulastar.com/keyboard/638.html)

### Baseus • Tai nghe

Bass EP10 NC là mẫu tai nghe không dây. Xác minh khả năng ghép nối của desktop trước khi thêm vào ngân sách. [Baseus – tài liệu tra cứu](https://eu.baseus.com/products/bass-ep10-nc-in-ear-true-wireless-earbuds)

### Colorful • SSD, Bo mạch chủ, RAM, Card đồ họa

iGame là họ card, CVN và BATTLE-AX xuất hiện trong tên bo của kho, SL500 xuất hiện ở SSD. Ghép đúng danh mục với model trước khi tra. [Colorful – tài liệu tra cứu](https://www.colorful.cn/home/product?id=1805&mid=102)

### Cooler Master • Bộ nguồn, Vỏ máy, Tản nhiệt và quạt

MWE có nhiều mức công suất, thế hệ V2/V3 và bản 230V. Kiểm tra dây liền hay tháo rời, dải điện áp và số đầu PCIe trên đúng bản. [Cooler Master – tài liệu tra cứu](https://www.coolermaster.com/en-global/products/mwe-bronze-750-v3-230v.html)

### Corsair • RAM, Bộ nguồn, SSD, Vỏ máy, Bàn phím và chuột, Tai nghe

Vengeance LPX CMK16GX4M1E3200C16 là một thanh 16 GB DDR4-3200 CL16. Dòng CX là PSU. Giữ nguyên toàn bộ chuỗi CMK khi ghép RAM. [Corsair – tài liệu tra cứu](https://www.corsair.com/ww/en/p/memory/cmk16gx4m1e3200c16/vengeancea-lpx-16gb-1-x-16gb-ddr4-dram-3200mhz-c16-memory-kit-black-cmk16gx4m1e3200c16)

### Dahua • Màn hình

LM27-E241B có tài liệu kèm V1. Kiểm tra revision và bảng cổng trước khi hứa đạt tần số mong muốn. [Dahua – tài liệu tra cứu](https://www.dahuasecurity.com/mena/products/Display--Control/Monitors/Gaming-Series/LM27-E241B%3DV1)

### Dareu • Bàn phím và chuột, Tai nghe

LM115G là chuột, LK185 và LK135 là bàn phím trong kho. Xác định cổng hoặc đầu thu chiếm trên máy khi dùng trọn bộ. [Dareu – tài liệu tra cứu](https://dareuvn.com/san-pham/chuot-khong-day-dareu-lm115g-black/)

### darkFlash • Bộ nguồn, Vỏ máy

PMT, EMT là các dòng nguồn khác nhau. Giữ mức watt, hiệu suất công bố và kiểu modular trước khi đối chiếu đầu dây. [darkFlash – tài liệu tra cứu](https://www.darkflash.com/ph/product/001220)

### DeepCool • Bộ nguồn, Vỏ máy, Tản nhiệt và quạt

PF650, PF650X và PF750D V2 là các chuỗi khác nhau. Hậu tố X, D, V2 phải được giữ khi tra dây và công suất. [DeepCool – tài liệu tra cứu](https://global.deepcool.com/products/PowerSupplyUnits/powersupplyunits/2021/15137.shtml?status=authorization)

### Dell • Màn hình, Bàn phím và chuột

UltraSharp U2424H và U2424HE là hai mẫu riêng. Khi cần nối chuỗi hoặc USB-C, mở bảng connectivity của đúng hậu tố. [Dell – tài liệu tra cứu](https://www.dell.com/en-us/shop/monitors/apd/dell-ultrasharp-24-monitor-u2424h/u2424h_monitor/-)

### E-Dra • Màn hình, Bàn phím và chuột, Tai nghe

EGM xuất hiện ở màn hình và EK ở bàn phím trong kho. Tìm cả cách viết EDRA. Với EK398, tra đúng biến thể layout và kết nối. [E-Dra – tài liệu tra cứu](https://edravn.com/ban-phim-choi-game-co-e-dra-ek398-alpha-new-update.html)

### Edifier • Tai nghe

W80 là mẫu tai nghe chụp tai có khử ồn. Với nhu cầu họp thoại, đối chiếu chế độ mic, cổng và cách kết nối. [Edifier – tài liệu tra cứu](https://www.edifier.com/global/p/over-ear-on-ear-headphones/w80)

### Einarex • Tản nhiệt và quạt, Bộ nguồn, Vỏ máy

VENTUS V50/V80 xuất hiện ở tản khí. AXIS MASTER L5 là nguồn. Tên VENTUS cũng được hãng khác dùng cho GPU, cần thêm hãng vào truy vấn. [Einarex – tài liệu tra cứu](https://einarex.com/psu/)

### Exascend • RAM, SSD

Essential-X là dòng của Exascend, gồm DRAM và SSD. Cần đưa cả loại linh kiện vào truy vấn khi đọc một nhãn Essential-X. [Exascend – tài liệu tra cứu](https://prosumer.exascend.com/products/essential-x/dram-series/) [Essential-X SSD](https://prosumer.exascend.com/products/essential-x/ssd-series/)

### Fractal Design • Vỏ máy

Mood và North XL có cách bố trí khác nhau. Với North XL tra bảng giới hạn GPU theo lắp quạt/két mặt trước và đúng bản Mesh/TG. [Fractal Design – tài liệu tra cứu](https://www.fractal-design.com/products/cases/north/north-xl/)

### Fuhlen • Bàn phím và chuột

L102 là chuột, L411 là bàn phím, A120G là combo trong kho. Kiểm tra bộ bán có bao nhiêu thiết bị và dùng chung đầu thu hay không. [Fuhlen – tài liệu tra cứu](https://fuhlen.vn/product/fuhlen_l102_black/)

### G.Skill • RAM

Ripjaws V, Trident Z5 RGB và Z5 Neo RGB là các họ RAM. Dùng mã F4/F5 đầy đủ, số thanh và bảng QVL để kiểm tra profile của kit. [G.Skill – tài liệu tra cứu](https://www.gskill.com/specification/165/390/1772001452/F5-6000J3038F16GH2-TZ5NR-Specification)

### Gamer Storm • Bộ nguồn

PF500X được hãng liệt kê ở nhóm nguồn. Khi tên có thêm DeepCool, giữ nguyên nhãn bán và đối chiếu chính xác phần đuôi PF500X. [Gamer Storm – tài liệu tra cứu](https://www.gamerstorm.com/product/PowerSupply/2025-03/2595_15325.shtml)

### Gigabyte • Card đồ họa, SSD, Bộ nguồn, Bo mạch chủ, Vỏ máy, Màn hình

GV-N5070WF3OC-12GD chỉ một mẫu RTX 5070 WINDFORCE OC. SFF là một phần tên biến thể, vẫn tra chiều dài và độ dày trước khi chọn vỏ. [Gigabyte – tài liệu tra cứu](https://www.gigabyte.com/us/Graphics-Card/GV-N5070WF3OC-12GD/sp)

### GravaStar • Tai nghe

Sirius Plus ANC thuộc nhóm tai nghe. Tra giao thức dùng trên desktop và tính năng của đúng bản Plus. [GravaStar – tài liệu tra cứu](https://www.gravastar.com/products/sirius-plus-black)

### Greatwall • Bo mạch chủ, RAM

Kho có RAM và bo Great Wall H610M-A DDR4. Trang Great Wall Power dưới đây chỉ bao phủ nhóm nguồn. Chưa xác minh được datasheet gốc cho các mẫu RAM/bo này. [Greatwall – danh mục nguồn](https://www.gwpst.com/ProductSelection.html?cat_id=2)

### Havit • Tai nghe

H603BT, OWS929 và TW992 nhận diện các mẫu tai nghe khác nhau. Kiểm tra loại đeo, cách kết nối và chức năng micro trên từng mẫu. [Havit – tài liệu tra cứu](https://havitsmart.com/products/tw992)

### HIKSEMI • RAM, SSD

Future/Armor xuất hiện ở RAM, WAVE ở SSD. Tra đúng mã HS-… theo danh mục, tách dung lượng khỏi tên dòng. [HIKSEMI – tài liệu tra cứu](https://www.hiksemitech.com/en/hiksemi/all-products/solid-state-drive/consumer-ssd/hs-ssd-wave-s.html)

### Hikvision • HDD

Kho ghi HDD cho camera theo dung lượng. Yêu cầu số model trên tem và danh sách ổ tương thích đầu ghi trước khi kết luận nhà sản xuất cơ khí hoặc giới hạn ghi. [Hikvision – tài liệu tra cứu](https://tpp.hikvision.com/solution/SolutionDetail?Id=284&v=en)

### HKC • Màn hình

MB24V39, MB21V13-U và MG25H320 là các mã độc lập. Tra độ phân giải, tấm nền và cổng theo cả phần hậu tố. [HKC – tài liệu tra cứu](https://www.hkcdisplay.com/)

### HP • Màn hình

Series 3 Pro là họ màn hình. 322pf là mã để tra bảng thông số và manual. HyperX có hồ sơ riêng trong cẩm nang. [HP – tài liệu tra cứu](https://support.hp.com/us-en/product/product-specs/hp-series-3-pro-21.5-inch-fhd-monitor-322pf/2102196980)

### Huntkey • Bộ nguồn

GX750 PRO và GX750PRO V2 cần phân biệt. Với PSU đang bán, tra revision trên hộp và bảng đầu dây. [Huntkey – tài liệu tra cứu](https://en.huntkey.com/product/gx750pro-power-supply/)

### HyperX • Bàn phím và chuột, Tai nghe

Pulsefire là họ chuột và Cloud là họ tai nghe. Giữ phần III, S, Core, Wireless để xác định đúng loại kết nối và phụ kiện đi kèm. [HyperX – tài liệu tra cứu](https://hyperx.com/collections/gaming-headsets/products/hyperx-cloud-jet-wireless-gaming-headset?linkId=821226987&variant=46592844431517)

### HYTE • Vỏ máy

X50 Snow White và Taro Milk thể hiện biến thể màu. Dùng mã X50 và phiên bản khung để tra sơ đồ lắp. [HYTE – tài liệu tra cứu](https://hyte.com/store/x50/cs-hyte-x50g-mm)

### ID-COOLING • Tản nhiệt và quạt

FROZN A620 PRO SE và SE-214-XT là các thiết kế riêng. Đối chiếu ngàm socket và chiều cao theo biến thể. [ID-COOLING – tài liệu tra cứu](https://idcooling.com/product/detail?id=541&name=FROZN+A620+PRO+SE+ARGB+SNOW)

### Inno3D • Card đồ họa

TWIN X2 và iCHILL X3 là các thiết kế card. Giữ chip, VRAM, OC và mã bản để tra đầu nguồn, độ dày. [Inno3D – tài liệu tra cứu](https://www.inno3d.com/product/inno3d-geforce-rtx-5060-twin-x2)

### Intel • CPU, Tản nhiệt và quạt

Đọc nhãn Core, Core Ultra, model và hậu tố riêng. Với i5-12400F, chữ F có tác động trực tiếp tới khả năng xuất hình. H610 là chipset bo mạch. [Intel – tài liệu tra cứu](https://www.intel.com/content/www/us/en/support/articles/000058567/processors/intel-core-processors.html)

### Jabra • Tai nghe

Biz 1100 có các cấu hình Mono và Duo, cùng nhiều đầu kết nối. Tra đúng part number khi cần micro và jack hoặc USB. [Jabra – tài liệu tra cứu](https://www.jabra.com/_/media/Jabra_VXi_Product-Documentation/Jabra-Biz-1100/Technical-specifications/RevA/Jabra-Biz-1100-Tech-Specs-WEB-250424.pdf)

### Jonsbo • Vỏ máy, Tản nhiệt và quạt

D32 STD và D32 PRO là biến thể case. CR-1000 EVO là tản khí. Dùng hướng dẫn khung đúng phiên bản khi chọn vị trí quạt. [Jonsbo – tài liệu tra cứu](https://www.jonsbo.com/en/product/ComputerCase/MATXMotherboardSeries.html)

### Jungle Leopard • Tản nhiệt và quạt

Tra K400, KF400 và FK400 theo đúng trật tự chữ. Hình giống nhau chưa đủ xác định ngàm và chiều cao. [Jungle Leopard – tài liệu tra cứu](https://m.jlcpucooler.com/jungle-leopard-fk400-argb-4-copper-cpu-cooler-product/)

### KENOO • Vỏ máy, Bộ nguồn, Tản nhiệt và quạt

ESPORT AF13-3F khác AF302-3F. Xác nhận số quạt kèm theo gói bán, chuẩn bo và chiều dài card. [KENOO – tài liệu tra cứu](https://kenoo.vn/vo-may-tinh-kenoo-esport-af13-3f-mau-trang)

### Keychron • Bàn phím và chuột

Q6U-M1 là mã cần khớp khi tra Q6. Kiểm tra layout, switch và phương thức kết nối cho bản cụ thể. [Keychron – tài liệu tra cứu](https://www.keychron.com/blogs/news/keychron-q-series-guide)

### KINGMAX • RAM, SSD

BLADEX/HORIZON thuộc các tên RAM trong kho. PQ3480 thuộc SSD M.2. Số 3480 là một phần mã sản phẩm. [KINGMAX – tài liệu tra cứu](https://www.kingmax.com/en/sys-pd/39.html)

### KingSpec • RAM

Heatsink mô tả tản trên thanh RAM. Đọc part number trên nhãn để xác định DDR, số thanh, tốc độ và dung lượng. [KingSpec – tài liệu tra cứu](https://www.kingspec.com/product/desktop-udimm-memory-ram-ddr4--heatsink-black-pc.html)

### Kingston • RAM, SSD

FURY Beast có cả DDR4, DDR5, RGB và nhiều profile. KF556C40BBAK2-16 là kit hai thanh 8 GB. Đọc nguyên part number kể cả K2 và dung lượng cuối. [Kingston – tài liệu tra cứu](https://www.kingston.com/datasheets/KF556C40BBAK2-16.pdf)

### KIOXIA • SSD

EXCERIA PLUS G3 là SSD NVMe. Kho cũng có EXCERIA dạng SATA 2,5 inch. Giữ phần PLUS G3 khi tra khe cần dùng. [KIOXIA – tài liệu tra cứu](https://europe.kioxia.com/en-europe/personal/ssd/exceria-plus-g3-nvme-ssd.html)

### KZ • Tai nghe

KZ / Knowledge Zenith xuất hiện dưới nhãn nội bộ KNOWLEDGE ZEITH (KZ). EDX, EDX Lite và ZSN Pro là các mẫu tai nghe riêng. [KZ – tài liệu tra cứu](https://kz-audio.com/kz-zsn-pro.html)

### Leadtek • Card đồ họa

RTX PRO 2000 Blackwell là card workstation. Giữ chữ PRO và kiến trúc Blackwell khi tìm VRAM, kích cỡ hoặc cổng hình. [Leadtek – tài liệu tra cứu](https://www.leadtek.com/eng/products/workstation_graphics%282%29/nvidia_rtx_pro_2000_blackwell%2851042%29/detail)

### Lenovo • Màn hình

ThinkVision S24i-30 có tra cứu PSREF theo machine type/model. So đúng mã địa phương khi cần bộ cổng và phụ kiện. [Lenovo – tài liệu tra cứu](https://psref.lenovo.com/Detail/ThinkVision_S24i_30_Monitor?M=63DEKAR3CN)

### Lexar • RAM, SSD

NM790 là SSD NVMe M.2 2280 PCIe Gen4 x4. Kho còn có NM620 và NS100, cùng RAM Lexar. Tách giao tiếp trước khi so giá. [Lexar – tài liệu tra cứu](https://americas.lexar.com/product/lexar-nm790-m-2-2280-pcie-gen-4x4-nvme-ssd/)

### LG • Màn hình

UltraGear là họ màn hình. Giữ đuôi như 27G440A-B khi tra tấm nền, độ phân giải và bảng tần số theo cổng. [LG – tài liệu tra cứu](https://www.lg.com/us/monitors/lg-27g440a-b-gaming-monitor)

### Lian Li • Bộ nguồn, Vỏ máy

EDGE có các công suất và phiên bản như EDGE GOLD. Đọc chiều dài, vị trí bảng dây và cách lắp với case hai khoang. [Lian Li – tài liệu tra cứu](https://lian-li.com/product/edge-gold/)

### Linktech • Vỏ máy

BAHAMUT 4FA và BAHAMUT M 4F là tên riêng. Giữ chữ M khi tra chuẩn bo và thể tích vỏ. [Linktech – tài liệu tra cứu](https://linktechvn.com/san-pham/case-linktech-bahamut-4fa/)

### Logitech • Bàn phím và chuột, Tai nghe

PRO X2 SUPERSTRIKE và PRO X3 là mã chuột khác nhau. Tra receiver, phụ kiện và cách kết nối theo đúng tên. [Logitech – tài liệu tra cứu](https://www.logitechg.com/en-us/shop/p/pro-x2-superstrike-mouse.910-007700)

### MIK • Vỏ máy

MORAX 3FA, BARBATOS M và H3 là các dòng vỏ trong kho. Tra chiều dài GPU và quạt kèm theo từng dòng. [MIK – tài liệu tra cứu](https://mikvn.com/)

### Montech • Tản nhiệt và quạt

AX140 PWM là quạt vỏ, không thay vai trò tản CPU. Tra hướng gió giữa AX/RX và kích thước lỗ lắp của case. [Montech – tài liệu tra cứu](https://www.montechpc.com/fans-ax-rx-series)

### MSI • Card đồ họa, Bộ nguồn, Vỏ máy, Tản nhiệt và quạt, Bo mạch chủ, Màn hình

VENTUS 2X 12G OC chỉ một cấu hình card, MAG cũng xuất hiện ở PSU. Phải gắn danh mục vào truy vấn để tránh tra sai họ. [MSI – tài liệu tra cứu](https://www.msi.com/Graphics-Card/GeForce-RTX-3060-VENTUS-2X-12G-OC/Specification)

### Noctua • Tản nhiệt và quạt

NH-D15 và NH-D15S khác hình học/thiết lập quạt. Với NH-D15, kiểm tra chiều cao RAM, vị trí quạt trước và khoảng hở nắp case cùng lúc. [Noctua – tài liệu tra cứu](https://www.noctua.at/en/support/faqs/what-is-the-ram-clearance-of-my-noctua-cpu-cooler)

### Nvidia • Card đồ họa

GeForce RTX, RTX A và RTX PRO thuộc những họ có mục tiêu khác nhau. Giữ A, PRO, Ti hoặc SUPER khi tra, sau đó khớp hãng sản xuất card. [Nvidia – tài liệu tra cứu](https://www.nvidia.com/en-us/geforce/graphics-cards/compare/)

### OCPC • RAM, SSD

XT II xuất hiện trên RAM, XTL-200 là SSD SATA 2,5 inch. Truy vấn chính xác chuỗi XT/XTL để tránh kết quả sai danh mục. [OCPC – tài liệu tra cứu](https://www.ocpcgaming.com/product-page/xtreme-lite-1tb)

### Ocypus • Tản nhiệt và quạt

Delta A40 SE có nhiều bản quạt và màu. Tra đúng bản SE/BK/ARGB và bộ gá lắp theo manual. [Ocypus – tài liệu tra cứu](https://www.ocypus.com/uploads/file/20251212/3f76f84edfdd4a82afde12a152da32b0.pdf)

### Patriot • RAM

Signature Line Premium DDR4 là một họ RAM. Đọc part number để tách dung lượng, tốc độ và số thanh bán trong gói. [Patriot – tài liệu tra cứu](https://www.patriotmemory.com/products/signature-line-premium-ddr4)

### PCCOOLER • Tản nhiệt và quạt

RT620, RT500 và PALADIN EX400 là những mã tản khác nhau. Giữ cả ký hiệu Digital, mã tháp và tên hãng viết liền hoặc PC COOLER. [PCCOOLER – tài liệu tra cứu](https://www.pccooler.com/details/14/)

### Phanteks • Vỏ máy

Evolv X2 có manual theo phiên bản. Khi tra biến thể Matrix hoặc TG, kiểm tra sơ đồ lắp và khoảng hở theo vị trí thực tế. [Phanteks – tài liệu tra cứu](https://phanteks.com/product/evolv-x2-black/)

### Philips • Màn hình

Giữ cả mã 24E1N1100D và hậu tố thị trường sau dấu / nếu có. Đối chiếu cổng, tần số và phụ kiện trong hướng dẫn. [Philips – tài liệu tra cứu](https://www.usa.philips.com/c-p/24E1N1100D_27/monitor-full-hd-lcd-monitor/support)

### QDT • Màn hình

QT22MF nằm trong nhóm màn hình của QDT. Khi cần tần số hoặc cổng cụ thể, tra trang riêng theo mã trên tem. [QDT – tài liệu tra cứu](https://manhinh.qdt.com.vn/)

### Rapoo • Tai nghe

H120 là tai nghe USB có dây. H100 và VH360 là các model khác. Kiểm tra giao tiếp theo từng phiên bản. [Rapoo – tài liệu tra cứu](https://rapoo.africa/product/h120/)

### Razer • Bàn phím và chuột, Tai nghe

Huntsman là bàn phím, Viper là chuột. Tenkeyless/TKL ở dòng Huntsman chỉ bố cục bỏ cụm số, 8KHz là tính năng cần host hỗ trợ. [Razer – tài liệu tra cứu](https://www.razer.com/gaming-keyboards/razer-huntsman-v3-pro-tenkeyless-8khz)

### SAMA • Tản nhiệt và quạt

X20 và X30 xuất hiện trên tản khí. Màu hoặc RGB chưa xác định chiều cao hay sức tải nhiệt của mẫu. [SAMA – tài liệu tra cứu](https://es.samagears.com/x20/)

### Samsung • SSD, Màn hình

870 EVO là SSD SATA 2,5 inch. 990 PRO là dòng SSD khác. Dùng đầy đủ mã MZ… và dung lượng để lấy bảng độ bền hoặc firmware. [Samsung – tài liệu tra cứu](https://download.semiconductor.samsung.com/resources/data-sheet/Samsung_SSD_870_EVO_Data_Sheet_Rev1.1_230509.pdf)

### Sapphire • Card đồ họa

PULSE, PURE và NITRO+ là các dòng card Radeon. Cho cùng RX 9070 XT, tra riêng kích thước, cổng và nguồn của bản đang bán. [Sapphire – tài liệu tra cứu](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-9060-xt-8g-gddr6)

### Seagate • HDD

BarraCuda, IronWolf và SkyHawk phục vụ các tải khác nhau. Tra mã ST… và bảng CMR/SMR theo dung lượng để chọn ổ cho NAS hay camera. [Seagate – tài liệu tra cứu](https://www.seagate.com/products/cmr-smr-list/)

### Segotep • Bộ nguồn

PM850W có các phiên bản theo chuẩn ATX. Cần tra đúng model/revision trước khi xác nhận có cáp GPU 16 chân. [Segotep – tài liệu tra cứu](https://www.segotep.com/EN/home/product?id=566)

### Silicon Power • SSD

Slim S56 là SSD SATA 2,5 inch. Khi nâng từ HDD, kiểm tra khay, dây nguồn/dữ liệu và dung lượng cần giữ. [Silicon Power – tài liệu tra cứu](https://www.silicon-power.com/product-detail/Slim_S56/)

### Simorchip • RAM, Card đồ họa

Kho có RAM và GTX 1660S mang nhãn Simorchip. Danh mục GPU của hãng là điểm tra cứu, cần mã card để xác nhận đầu cấp nguồn. [Simorchip – tài liệu tra cứu](https://www.simorchip.com/gpu)

### Sony • Tai nghe

WH-CH520 và WF-C510 khác kiểu tai nghe. Tra từng model khi cần Bluetooth, mic và hỗ trợ thiết bị. [Sony – tài liệu tra cứu](https://www.sony.com/electronics/support/wireless-headphones-bluetooth-headphones/wh-ch520/specifications)

### SoundPEATS • Tai nghe

H3 là mã tai nghe true wireless. Tính năng codec cần được cả tai nghe và thiết bị phát hỗ trợ. [SoundPEATS – tài liệu tra cứu](https://soundpeats.com/en-gb/blogs/news/soundpeats-new-h3-true-wireless-earbuds-with-triple-driver-system-deliver-dynamic-hi-res-sound)

### Synology • HDD

HAT3300/HAT3310 là mã ổ Plus Series. Chọn ổ NAS theo đúng mã ổ, dung lượng và danh sách thiết bị NAS hỗ trợ. [Synology – tài liệu tra cứu](https://www.synology.com/en-us/products/drives/hdd/plus-hat)

### TEAMGROUP • RAM, SSD

ELITE, DELTA RGB, VULCAN Z là các họ RAM. Tra mã module/kit để xác định DDR, tổng GB, số thanh và profile. [TEAMGROUP – tài liệu tra cứu](https://images.teamgroupinc.com/products/memory/u-dimm/ddr4/elite/edm/elite-en.pdf)

### Thermalright • Bộ nguồn, Tản nhiệt và quạt

SGFX850 là nguồn, còn nhiều mã Thermalright thuộc tản nhiệt. Giữ danh mục và kiểu nguồn khi đối chiếu kích thước. [Thermalright – tài liệu tra cứu](https://www.thermalright.com/product/sgfx850/)

### Thermaltake • Bộ nguồn, Vỏ máy, Tản nhiệt và quạt

TOUGHPOWER GT chỉ nguồn, The Tower 600 chỉ case. Tra sơ đồ chính The Tower khi chọn chiều card và vị trí két. [Thermaltake – tài liệu tra cứu](https://thermaltake.com/products/the-tower-600-mid-tower-chassis)

### Toshiba • HDD

P300 là họ HDD desktop, có nhiều model và dung lượng. Đối chiếu mã HD… trước khi dùng giá trị RPM, cache hoặc công nghệ ghi. [Toshiba – tài liệu tra cứu](https://www.toshiba-storage.com/products/p300-desktop-pc-hard-drive-2025/)

### Transcend • SSD

115S và 112S là hai dòng SSD PCIe M.2. Đọc mã TS… theo dung lượng khi tra độ bền và tốc độ. [Transcend – tài liệu tra cứu](https://us.transcend-info.com/product/internal-ssd/mte115s)

### TRYX • Vỏ máy

LUCA L70 là case. Dùng sơ đồ lắp của L70 để kiểm tra nguồn, vị trí két và kích thước card. [TRYX – tài liệu tra cứu](https://shop.tryx.com/products/luca-l70-pc-case)

### ViewSonic • Màn hình

VA2708-2K-MHD và VA2708-4K-MHD có tên gần giống. Giữ phần 2K/4K và đối chiếu độ phân giải được hãng ghi. [ViewSonic – tài liệu tra cứu](https://www.viewsonic.com/global/products/lcd/VA2708-2K-MHD)

### VITRA • Vỏ máy

CERES V305-G có các gói quạt khác nhau. Lấy số quạt thực kèm và khoảng hở GPU của đúng gói V305-G. [VITRA – tài liệu tra cứu](https://vitrapc.com/)

### VSP • RAM, SSD, Bộ nguồn, Màn hình

Kho có RAM, SSD và nguồn VSP. Delta P450W là một mẫu PSU. Với RAM hoặc SSD ghi tên chung, cần tem part number. [VSP – tài liệu tra cứu](https://vsp.vn/bo-nguon-may-tinh-vsp-delta-p450w)

### WD • SSD, HDD

WD_BLACK SN7100 là SSD NVMe. Các HDD WD cần tra riêng mã WD… và mục đích lưu trữ của dòng. Giữ dung lượng trong truy vấn. [WD – tài liệu tra cứu](https://www.sandisk.com/products/ssd/internal-ssd/wd-black-sn7100-nvme-internal-ssd?sku=WDS200T4X0E-00CJA)

### Xigmatek • Vỏ máy, Bộ nguồn

Anubis Pro 4FX và VIEW II 3F là các mã vỏ khác nhau. Kiểm tra phiên bản quạt và giới hạn lắp card theo trang model. [Xigmatek – tài liệu tra cứu](https://www.xigmatek.com/product/anubis-pro/)

### XTIA • Vỏ máy

XPROTO-Mini và Xproto-ATX V2 có bố trí khung khác nhau. Cần tra loại nguồn, riser và kích thước linh kiện theo đúng chassis. [XTIA – tài liệu tra cứu](https://www.xtia.design/products/xproto-mini)

### Zalman • Tản nhiệt và quạt

Turbo ZET5 và CNPS9X ECO DS là các mẫu tản riêng. Tra đúng phụ kiện gá socket, chiều cao và khoảng trống RAM. [Zalman – tài liệu tra cứu](https://www.zalman.com/JP/Product/ProductDetail.do?pageIndex=1&pageSize=10&productSeq=1526)

### PRO BUSINESS • vỏ máy chưa xác định hãng

Tên bán xuất hiện dưới nhãn PRO và PC Mall. Các SKU 532, 543, 1269, 1283, 1308, 1309 mang tên PRO BUSINESS hoặc V3/V9/V10. Cần tem nhãn hoặc manual trước khi xác nhận hãng và khoảng trống lắp linh kiện.

## Chỉ mục model và SKU

Các dòng dưới đây dùng mã SKU, tên model rút gọn và mã linh kiện nhận diện từ danh mục nội bộ. Đã bỏ phần mô tả quảng cáo và các con số hiệu năng trong ngoặc; có thể tra nguyên văn tên bán bằng SKU. Một số tên rút gọn giống nhau vẫn có SKU khác nhau. Khi xác nhận thông số, dùng mục có liên kết hãng.

### 1STPLAYER • Bộ nguồn • chỉ mục SKU 1

- SKU 1266 · Nguồn 1STPLAYER ACK-BRZ-750 750W ĐEN

### ADATA • RAM • chỉ mục SKU 1

- SKU 453, 774 · Ram Desktop Adata XPG Spectrix D50 RGB White · AX4U320016G16A-SW50 · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 800 · RAM Desktop Adata XPG D35 Black · AX4U320016G16ASBKD35 · 16GB · 1x 16GB · DDR4
- SKU 814 · Ram Desktop Adata XPG Spectrix D50 RGB Grey · AX4U32008G16A-ST50 · 8GB · 1x8GB · DDR4
- SKU 827 · Ram Desktop Adata XPG Spectrix D50 RGB Grey · AX4U320016G16A-ST50 · 1x16GB · 16GB · 1x16GB · DDR4

### ADATA • RAM • chỉ mục SKU 2

- SKU 849 · RAM Desktop Adata XPG D35G RGB Black · AX4U320016G16A-SBKD35G · 16GB · 1x 16GB · DDR4

### ADATA • SSD • chỉ mục SKU 1

- SKU 1065 · Ổ Cứng SSD ADATA SU650 480GB 2.5 inch SATA II · ASU650SS-480GT-R

### AGI • SSD • chỉ mục SKU 1

- SKU 1049 · Ổ cứng SSD AGI 256GB 2.5 inch SATA3 · AGI250GIMAI238

### AIGO • Bộ nguồn • chỉ mục SKU 1

- SKU 510, 1169 · Nguồn máy tính AIGO VK550 - 500W
- SKU 511, 1170 · Nguồn máy tính AIGO VK650 - 650W
- SKU 513, 1172 · Nguồn máy tính AIGO VK450 - 450W
- SKU 515, 1173 · Nguồn máy tính AIGO GB750 - 750W
- SKU 516, 1174 · Nguồn máy tính AIGO GB650 - 650W
- SKU 517, 1175 · Nguồn máy tính AIGO VK350 - 350W

### AIGO • Bộ nguồn • chỉ mục SKU 2

- SKU 518, 1176 · Nguồn máy tính AIGO GB550 - 550W
- SKU 1227 · Nguồn máy tính AIGO CK550 550W 80+ EFFICIENCY
- SKU 1229 · Nguồn máy tính AIGO VK750 - 750W
- SKU 1231 · Nguồn máy tính AIGO CK650 650W 80+ EFFICIENCY
- SKU 1236 · Nguồn máy tính AIGO CK450 450W
- SKU 1240 · Nguồn máy tính AIGO CK350 - 350W
- SKU 1242 · Nguồn máy tính AIGO GP650 - 650W

### AIGO • Vỏ máy • chỉ mục SKU 1

- SKU 535, 1273 · Vỏ case AIGO C218M BLACK
- SKU 1289 · Vỏ case AIGO C218M WHITE

### AMD • CPU • chỉ mục SKU 1

- SKU 409, 569 · CPU AMD Ryzen 5 5600X
- SKU 410, 570 · CPU AMD Ryzen 3 3200G
- SKU 411, 571 · CPU AMD Ryzen 5 3400G
- SKU 412, 572 · CPU AMD Ryzen 5 5600G

### AMD • CPU • chỉ mục SKU 2

- SKU 413, 573 · CPU AMD Athlon 3000G
- SKU 414, 574 · CPU AMD Ryzen 5 5500
- SKU 416, 575 · CPU AMD Ryzen 7 5700G
- SKU 421, 582 · CPU AMD Ryzen 7 7800X3D

### AMD • CPU • chỉ mục SKU 3

- SKU 423, 619 · CPU AMD Ryzen 9 7900X
- SKU 424, 584 · CPU AMD Ryzen 5 5600GT
- SKU 591 · CPU AMD Ryzen 5 5500GT
- SKU 599 · CPU AMD Ryzen 7 9800X3D

### AMD • CPU • chỉ mục SKU 4

- SKU 601 · CPU AMD Ryzen Ryzen 5 7500F
- SKU 603 · CPU AMD RYZEN 9 9950X3D
- SKU 606 · CPU AMD Ryzen 7 9850X3D

### AMD • CPU • chỉ mục SKU 5

- SKU 607 · CPU AMD Ryzen 5 5500GT
- SKU 611 · CPU AMD Ryzen 9 9950X3D2
- SKU 614 · CPU AMD Ryzen 5 7600X
- SKU 616 · CPU AMD Ryzen 5 7600

### AMD • CPU • chỉ mục SKU 6

- SKU 617 · CPU AMD Ryzen 7 7800X3D
- SKU 618 · CPU AMD Ryzen 7 7700X
- SKU 620 · CPU AMD Ryzen 5 8500G
- SKU 621 · CPU AMD Ryzen 7 9800X3D

### AMD • CPU • chỉ mục SKU 7

- SKU 622 · CPU AMD Ryzen 5 8600G
- SKU 625 · CPU AMD Ryzen 7 8700G
- SKU 627 · CPU AMD Ryzen 7 9700X
- SKU 628 · CPU AMD RYZEN 9 9950X3D

### AMD • CPU • chỉ mục SKU 8

- SKU 630 · CPU AMD Ryzen 9 9950X
- SKU 632 · CPU AMD RYZEN 9 9900X3D
- SKU 636 · CPU AMD Ryzen 7 5700X
- SKU 637 · CPU AMD Ryzen 5 4600G
- SKU 639 · CPU AMD Ryzen Ryzen 5 7500F

### AMD • CPU • chỉ mục SKU 9

- SKU 640 · CPU AMD Ryzen 9 9950X
- SKU 641 · CPU AMD Ryzen 9 9900X
- SKU 646 · CPU AMD Ryzen Ryzen 5 8400F
- SKU 649 · CPU AMD Ryzen Ryzen 5 8700F

### AMD • CPU • chỉ mục SKU 10

- SKU 653 · CPU AMD Ryzen 7 9700X
- SKU 657 · CPU AMD Ryzen 5 7500X3D
- SKU 660 · CPU AMD Ryzen 9 9950X3D2
- SKU 661 · CPU AMD Ryzen Threadripper 9980X

### AMD • CPU • chỉ mục SKU 11

- SKU 662 · CPU AMD Ryzen Threadripper 9960X
- SKU 663 · CPU AMD Ryzen 7 9850X3D
- SKU 664 · CPU AMD Ryzen Threadripper 9970X
- SKU 667 · CPU AMD Ryzen Threadripper PRO 9955WX

### AMD • CPU • chỉ mục SKU 12

- SKU 1782 · CPU AMD Ryzen 9 7950X
- SKU 1785 · CPU AMD Ryzen 9 7950X3D
- SKU 1786 · CPU AMD Ryzen 9 9950X
- SKU 1787 · CPU AMD Ryzen Threadripper 7960X

### Antec • Bộ nguồn • chỉ mục SKU 1

- SKU 1189 · Nguồn ANTEC Meta V550 EC - 550W
- SKU 1196 · Nguồn ANTEC G750 - 750W
- SKU 1215 · Nguồn ANTEC Meta V650 EC - 650W
- SKU 1238 · Nguồn ANTEC G850 - 850W

### AOC • Màn hình • chỉ mục SKU 1

- SKU 1512 · Màn hình AOC 24B36X
- SKU 1517 · Màn hình di động AOC 16T20
- SKU 1549 · Màn hình AOC U27G4

### Apacer • RAM • chỉ mục SKU 1

- SKU 816 · RAM Desktop Apacer OC Panther-Golden · AH4U08G32C28Y7GAA-1 · 8GB · 1x8GB · DDR4
- SKU 818 · RAM Desktop Apacer OC Panther-Golden · AH4U16G32C28Y7GAA-1 · 1x16GB · 16GB · 1x16GB · DDR4

### Apacer • SSD • chỉ mục SKU 1

- SKU 1023 · Ổ Cứng SSD APCER AS2280P4 256GB · AP256GAS2280P4-1
- SKU 1026 · Ổ Cứng SSD APCER AS2280P4 512GB · AP512GAS2280P4-1

### Apple • Tai nghe • chỉ mục SKU 1

- SKU 1669 · Tai nghe Apple AirPods 4

### ASRock • Bo mạch chủ • chỉ mục SKU 1

- SKU 717 · Mainboard ASROCK B550M PRO4
- SKU 719 · Mainboard ASROCK B760M-HDV/M.2 D4

### ASRock • Card đồ họa • chỉ mục SKU 1

- SKU 960 · Card màn hình ASROCK RX 6600 CHALLENGER WHITE 8GB
- SKU 1773 · Card màn hình ASRock AMD Radeon RX 7900 XT Phantom Gaming 20GB

### ASRock • Bộ nguồn • chỉ mục SKU 1

- SKU 1208 · Nguồn ASROCK PRO-750B - 750W

### ASUS • Bo mạch chủ • chỉ mục SKU 1

- SKU 428, 668 · Mainboard ASUS TUF GAMING B760M-PLUS WIFI D4
- SKU 429, 669 · Mainboard ASUS TUF GAMING Z890-PLUS WIFI DDR5
- SKU 430, 689 · Mainboard ASUS PRIME Z890-P WIFI-CSM
- SKU 431, 737 · Mainboard ASUS PRIME Z890-P-CSM DDR5
- SKU 432, 670 · Mainboard ASUS TUF GAMING B760M-PLUS D4
- SKU 433, 671 · Mainboard ASUS PRIME B760M-K D4
- SKU 434, 672 · Mainboard ASUS PRIME B550M-A
- SKU 435, 673 · Mainboard ASUS PRIME A520M-K

### ASUS • Bo mạch chủ • chỉ mục SKU 2

- SKU 436, 674 · Mainboard ASUS PRIME H510M-K R2.0
- SKU 437, 675 · Mainboard ASUS PRIME Z790-P WIFI-CSM DDR5
- SKU 438, 676 · Mainboard ASUS TUF GAMING B650M-E WIFI DDR5
- SKU 439, 744 · Mainboard ASUS PRIME B760M-A D4-CSM
- SKU 440, 677 · Mainboard ASUS TUF GAMING X870-PLUS WIFI
- SKU 441, 752 · Mainboard ASUS CROSSHAIR X870E HERO
- SKU 442, 678 · Mainboard ASUS ROG STRIX X870E-E GAMING WIFI
- SKU 443, 679 · Mainboard ASUS ROG STRIX X870-F GAMING WIFI

### ASUS • Bo mạch chủ • chỉ mục SKU 3

- SKU 444, 758 · Mainboard ASUS ROG MAXIMUS Z890 EXTREME DDR5
- SKU 445, 680 · Mainboard ASUS PRIME X870-P-CSM
- SKU 446, 682 · Mainboard ASUS ROG STRIX Z890-F GAMING WIFI DDR5
- SKU 447, 762 · Mainboard ASUS PRIME B860M-A-CSM
- SKU 681 · Mainboard ASUS ROG STRIX Z890-E GAMING WIFI DDR5
- SKU 683 · Mainboard ASUS ProArt Z890-CREATOR WIFI DDR5
- SKU 684 · Mainboard Asus PRIME H610M-K D4
- SKU 685 · Mainboard ASUS PRIME H610M-F WIFI D4

### ASUS • Bo mạch chủ • chỉ mục SKU 4

- SKU 686 · Mainboard Asus B760M-AYW WIFI D4
- SKU 709 · Mainboard Asus PRIME B760M-F D4
- SKU 712 · Mainboard ASUS PRIME B760M-K
- SKU 728 · Mainboard Asus H610M-K D4
- SKU 734 · Mainboard Asus ROG CROSSHAIR X870E EDITION 20
- SKU 738 · Mainboard ASUS TUF GAMING B550M-PLUS
- SKU 739 · Mainboard ASUS TUF GAMING Z790 PLUS WIFI DDR5
- SKU 740 · Mainboard ASUS PRIME B760M-A WIFI D4

### ASUS • Bo mạch chủ • chỉ mục SKU 5

- SKU 741 · Mainboard ASUS ROG MAXIMUS Z790 HERO DDR5
- SKU 742 · Mainboard ASUS TUF GAMING B650M-PLUS WIFI
- SKU 743 · Mainboard ASUS PRIME Z790-P-CSM DDR5
- SKU 745 · Mainboard ASUS ROG MAXIMUS Z790 EXTREME DDR5
- SKU 746 · Mainboard ASUS PRIME B760M-A WIFI D4-CSM
- SKU 747 · Mainboard ASUS TUF GAMING B550M-PLUS WIFI II
- SKU 748 · Mainboard ASUS TUF GAMING Z790-PLUS D4
- SKU 749 · Mainboard ASUS ROG STRIX Z790-I GAMING WIFI DDR5

### ASUS • Bo mạch chủ • chỉ mục SKU 6

- SKU 750 · Mainboard ASUS TUF GAMING Z790-PLUS WIFI D4
- SKU 751 · Mainboard ASUS PRIME Z790-A WIFI-CSM DDR5
- SKU 753 · Mainboard ASUS ROG MAXIMUS Z790 APEX DDR5
- SKU 754 · Mainboard ASUS ROG STRIX Z790-A GAMING WIFI II
- SKU 755 · Mainboard ASUS ROG STRIX Z790-E GAMING WIFI II
- SKU 756 · Mainboard ASUS ROG STRIX Z890-A GAMING WIFI DDR5
- SKU 757 · Mainboard ASUS ProArt X870E-CREATOR WIFI
- SKU 759 · Mainboard ASUS PRIME X870-P-WIFI-CSM

### ASUS • Bo mạch chủ • chỉ mục SKU 7

- SKU 760 · Mainboard ASUS TUF Gaming Z790-BTF WIFI DDR5
- SKU 761 · Mainboard ASUS ROG MAXIMUS Z790 HERO BTF
- SKU 763 · Mainboard ASUS ROG MAXIMUS Z890 APEX DDR5
- SKU 764 · Mainboard ASUS PRIME B760M-F DDR5
- SKU 765 · Mainboard ASUS ROG STRIX Z890-I GAMING WIFI DDR5
- SKU 766 · Mainboard ASUS TUF GAMING Z890-PRO WIFI DDR5
- SKU 767 · Mainboard ASUS PRIME Z890M-PLUS WIFI DDR5

### ASUS • Card đồ họa • chỉ mục SKU 1

- SKU 471, 871 · Card màn hình Asus ROG ASTRAL RTX 5090 32G GAMING GDDR7 OC
- SKU 472, 934 · Card màn hình Asus DUAL-RTX 3050-6G
- SKU 473, 872 · Card màn hình Asus DUAL-RTX 3050-O6G
- SKU 474, 874 · Card màn hình Asus DUAL RTX 3050-O8G-V2
- SKU 475, 935 · Card màn hình Asus ROG ASTRAL RTX 5080 16G GAMING GDDR7 OC
- SKU 476, 878 · Card màn hình Asus PRIME RX 9070XT-O16G
- SKU 477, 877 · Card màn hình ASUS DUAL GeForce RTX 5050-8G OC GDDR6

### ASUS • Card đồ họa • chỉ mục SKU 2

- SKU 478 · Card màn hình Asus TUF GAMING GeForce RTX 5070 Ti 16G GDDR7 WHITE OC
- SKU 479, 879 · Card màn hình Asus DUAL RTX 5060 Ti 16G OC
- SKU 482, 882 · Card màn hình Asus GT730-SL-2GD5 BRK
- SKU 483, 883 · Card màn hình Asus DUAL-RTX 3060-O12G-V2
- SKU 486, 886 · Card màn hình Asus DUAL-RX 6500 XT-O4G-V2
- SKU 873 · Card màn hình Asus DUAL RTX 5060 8G OC GDDR7 · DUAL-RTX5060-O8G
- SKU 875 · Card màn hình Asus DUAL RTX 5070 12G OC GDDR7

### ASUS • Card đồ họa • chỉ mục SKU 3

- SKU 876 · Card màn hình Asus PRIME RTX 5070 12G OC
- SKU 916 · Card màn hình ASUS GT1030-SL-2G-BRK
- SKU 919 · Card màn hình Asus DUAL RTX 5060 8GB OC Advanced
- SKU 920 · Card màn hình Asus T1 RTX 5060 Ti 8G OC GAMING
- SKU 921 · Card màn hình Asus ROG ASTRAL GeForce RTX 5090 32GB OC GDDR7 Edition 20
- SKU 924 · Card màn hình Asus T1 RTX 5070 12G OC GAMING
- SKU 925 · Card màn hình Asus PROART RTX 5080 16G OC Edition GDDR7

### ASUS • Card đồ họa • chỉ mục SKU 4

- SKU 936 · Card màn hình Asus TUF GAMING RTX 5080 16G GDDR7 OC
- SKU 937 · Card màn hình Asus PRIME RTX 5060 Ti 16G OC
- SKU 938 · Card màn hình Asus PRIME RTX 5070TI 16G GDDR7 OC
- SKU 939 · Card màn hình Asus TUF GAMING RTX 5090 32G GDDR7
- SKU 940 · Card màn hình Asus ROG STRIX RTX 5070 12G GDDR7 OC
- SKU 942 · Card màn hình Asus PRIME RTX 5060 Ti 16G
- SKU 943 · Card màn hình ASUS PH-GT1030-O2G · 64-bit

### ASUS • Card đồ họa • chỉ mục SKU 5

- SKU 961 · Card màn hình Asus Nvidia A40 48GB GDDR6
- SKU 966 · Card màn hình Asus Nvidia RTX A2000 12GB GDDR6
- SKU 1770 · Card màn hình ASUS PRIME GeForce RTX 5070 12GB GDDR7
- SKU 1771 · Card màn hình ASUS Dual GeForce RTX 4070 SUPER OC 12GB GDDR6X
- SKU 1775 · Card màn hình ASUS TUF Gaming GeForce RTX 4070 Ti SUPER 16GB GDDR6X
- SKU 1778 · Card màn hình ASUS TUF Gaming GeForce RTX 5070 Ti 16GB GDDR7

### ASUS • Card đồ họa • chỉ mục SKU 6

- SKU 1780 · Card màn hình ASUS ROG Strix GeForce RTX 4080 SUPER 16GB

### ASUS • Bộ nguồn • chỉ mục SKU 1

- SKU 508, 1168 · Nguồn Asus PRIME 750B BLACK
- SKU 509, 1220 · Nguồn Asus PRIME 650B BLACK
- SKU 1194 · Nguồn ASUS ROG THOR 1600W Titanium III - 1600W
- SKU 1195 · Nguồn Asus ROG THOR 1200P3 Gaming
- SKU 1197 · Nguồn Asus ROG STRIX 1200P GAMING - 1200W

### ASUS • Bộ nguồn • chỉ mục SKU 2

- SKU 1209 · Nguồn Asus TUF Gaming 1000W Gold ATX3.1 White
- SKU 1210 · Nguồn Asus PRIME 750B WHITE - 750W
- SKU 1244 · Nguồn Asus ROG STRIX 1000P GAMING - 1000W
- SKU 1264 · Nguồn ASUS PRO WORKSTATION 2200P - 2200W

### ASUS • Vỏ máy • chỉ mục SKU 1

- SKU 531 · Vỏ Case Asus TUF Gaming GT302 ARGB White
- SKU 1290 · Vỏ Case Asus PROART PA401 WOOD TG PWM BLACK
- SKU 1296 · Vỏ Case ASUS Prime AP202TG Black
- SKU 1314 · Vỏ Case ASUS Prime AP202TG White
- SKU 1345 · Vỏ Case ASUS ROG GR20 Edition 20
- SKU 1349 · Vỏ Case ASUS Proart PA602 WALNUT WOOD TG PWM Modern Black

### ASUS • Vỏ máy • chỉ mục SKU 2

- SKU 1355 · Vỏ Case ASUS A32 TG Black
- SKU 1358 · Vỏ Case ASUS ROG STRIX GX601S HELIOS II - Black

### ASUS • Màn hình • chỉ mục SKU 1

- SKU 1472 · Màn hình Asus TUF VG249Q5R
- SKU 1473 · Màn hình ASUS TUF VG249QE5A
- SKU 1474 · Màn hình ASUS TUF VG279QE5A
- SKU 1475 · Màn hình ASUS VY249HGR
- SKU 1480 · Màn hình ASUS VA249HG
- SKU 1485 · Màn hình ASUS ProArt PA279CV

### ASUS • Màn hình • chỉ mục SKU 2

- SKU 1496 · Màn hình Asus TUF VG259Q5A
- SKU 1504 · Màn hình ASUS VA279HG
- SKU 1518 · Màn hình Asus TUF VG27AQM5A
- SKU 1519 · Màn hình Asus TUF VG279Q5R
- SKU 1538 · Màn hình ASUS ProArt PA247CV
- SKU 1546 · Màn hình Asus TUF VG34WQML5A

### ASUS • Màn hình • chỉ mục SKU 3

- SKU 1548 · Màn hình Asus VA27AQ
- SKU 1552 · Màn hình ASUS VU249CFE-M
- SKU 1553 · Màn hình ASUS VU249CFE-B
- SKU 1565 · Màn hình ASUS VA259HGA
- SKU 1567 · Màn hình Asus ProArt PA278QGV

### ASUS • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1569 · Bàn phím ASUS ROG Azoth Extreme Edition 20
- SKU 1576 · Chuột ASUS ROG Harpe II Extreme Edition 20
- SKU 1578 · Bàn phím cơ gaming không dây ASUS ROG Azoth X
- SKU 1589 · Chuột gaming Asus ROG Strix Impact III WL _ 90MP03D0-BMUA00
- SKU 1635 · Chuột game không dây Asus TUF M4 Wireless
- SKU 1636 · Bàn phím game Asus TUF K1
- SKU 1639 · Chuột Gaming có dây ASUS TUF M3 GEN II - 90MP0320-BMUA00

### ASUS • Tai nghe • chỉ mục SKU 1

- SKU 1672 · Tai nghe Gaming không dây ASUS ROG Delta II
- SKU 1675 · Tai nghe gaming Asus TUF GAMING H1 GEN II
- SKU 1684 · Tai nghe chơi game Asus ROG Cetra II Core 90YH02V0/V1-B2UA00
- SKU 1733 · Tai nghe có dây Gaming Asus TUF H3 Gun Metal
- SKU 1748 · Tai nghe Gaming có dây ASUS TUF H1 Gen II - Hatsune Miku Edition
- SKU 1753 · Tai nghe ASUS ROG Kithara · 90YH0470-BHUA00

### AULA • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1586 · Bàn phím cơ AULA L99
- SKU 1587 · Bàn phím cơ gaming AULA HERO75HE
- SKU 1588 · Bàn phím cơ AULA AG60 Pro

### Baseus • Tai nghe • chỉ mục SKU 1

- SKU 1766 · Tai nghe không dây Baseus Bass EP10 NC - Màu đen

### Colorful • Bo mạch chủ • chỉ mục SKU 1

- SKU 691 · Mainboard COLORFUL CVN B860M Gaming FROZEN
- SKU 730 · Mainboard Colorful BATTLE-AX B650M-PLUS WIFI V15
- SKU 735 · Mainboard Colorful BATTLE AX B760M PLUS S WIFI7 DDR4

### Colorful • RAM • chỉ mục SKU 1

- SKU 847 · RAM Desktop Colorful Jedec · CD16G3200D4NP22 · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 853 · RAM Desktop Colorful Jedec · CD08G3200D4NP22 · 8GB · 1x8GB · DDR4

### Colorful • Card đồ họa • chỉ mục SKU 1

- SKU 904 · Card màn hình Colorful RTX 3050 6GB V4-V
- SKU 907 · Card màn hình Colorful iGame RTX 5060 Battle AX DUO 8GB-V
- SKU 923 · Card màn hình Colorful GeForce RTX 5060 Gaming DUO 8GB-V
- SKU 928 · Card màn hình Colorful iGame GeForce RTX 5070 Ultra OC 12GB-V

### Colorful • SSD • chỉ mục SKU 1

- SKU 507, 981 · Ổ Cứng SSD Colorful SL500 256GB 2.5 inch SATA III · SL500256GB
- SKU 1045 · Ổ Cứng SSD Colorful CN600 512GB · CN600512GB
- SKU 1050 · Ổ Cứng SSD Colorful CN600 256GB · CN600256GB
- SKU 1052 · Ổ Cứng SSD Colorful SL500 512GB 2.5 inch SATA III · SL500512GB

### Colorful • SSD • chỉ mục SKU 2

- SKU 1055 · Ổ Cứng SSD Colorful CN600 512GB PRO · CN600512GBPRO
- SKU 1057 · Ổ Cứng SSD Colorful SL300 128GB 2.5 inch SATA III · SL300128GB
- SKU 1058 · Ổ Cứng SSD Colorful CN700 1TB PRO · CN7001TBPRO

### Cooler Master • Bộ nguồn • chỉ mục SKU 1

- SKU 522, 1178 · Nguồn máy tính Cooler Master MWE V3 230V 750 - 750W
- SKU 524, 1228 · Nguồn máy tính Cooler Master MWE Gold 750 V3 NM FR - 750W
- SKU 1182 · Nguồn máy tính Cooler Master MWE V3 230V 650 - 650W
- SKU 1187 · Nguồn máy tính Cooler Master M2000 Platinum 230V - 2000W
- SKU 1190 · Nguồn Cooler Master Elite NEX PN600 230V

### Cooler Master • Bộ nguồn • chỉ mục SKU 2

- SKU 1191 · Nguồn Cooler Master Elite NEX PN500 230V
- SKU 1193 · Nguồn Cooler Master Elite NEX PN700 230V
- SKU 1198 · Nguồn máy tính Cooler Master X Mighty Platinum 2000W 230V - 2000W
- SKU 1216 · Nguồn Cooler Master MWE Gold V4 850 FM BL - 850W
- SKU 1235 · Nguồn máy tính Cooler Master MWE Gold 850 V3 NM FR - 850W

### Cooler Master • Bộ nguồn • chỉ mục SKU 3

- SKU 1260 · Nguồn máy tính Cooler Master V Platinum 1600 V2 - 1600W
- SKU 1261 · Nguồn máy tính Cooler Master V Platinum 1300 V2 - 1300W

### Cooler Master • Vỏ máy • chỉ mục SKU 1

- SKU 1282 · Vỏ Case Cooler Master SNEAKER
- SKU 1298 · Vỏ Case COOLER MASTER Elite 502 Lite Black
- SKU 1304 · Vỏ Case Cooler Master SHARK X - Black
- SKU 1319 · Vỏ Case COOLER MASTER MasterFrame 360 Stage LCD
- SKU 1324 · Vỏ Case COOLER MASTER MasterFrame 360 Panorama
- SKU 1365 · Vỏ Case COOLER MASTER HAF II 500 Black

### Cooler Master • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1372 · Tản nhiệt khí Cooler Master HYPER 620S
- SKU 1400 · Tản nhiệt khí COOLER MASTER Hyper 212 3DHP Black ARGB
- SKU 1411 · Tản Nhiệt Khí Coolermaster Hyper 212 Spectrum V3
- SKU 1439 · Tản nhiệt khí COOLER MASTER Hyper 212 3DHP Black
- SKU 1441 · Tản nhiệt khí COOLER MASTER V4 Alpha 3DHP Black
- SKU 1445 · Tản nhiệt khí COOLER MASTERHyper 612 APEX

### Corsair • RAM • chỉ mục SKU 1

- SKU 451, 772 · Ram Desktop Corsair Vengeance LPX · CMK16GX4M1E3200C16 · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 794 · RAM Desktop Corsair Vengeance RGB · CMH32GX5M2B6000Z38 · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 805 · RAM Desktop Corsair Vengeance RGB · CMH16GX5M1D6000Z38 · 1x16GB · 16GB · 1x16GB · DDR5
- SKU 807 · Ram Desktop Corsair Vengeance LPX · CMK8GX4M1E3200C16 · 8GB · 1x8GB · DDR4

### Corsair • RAM • chỉ mục SKU 2

- SKU 822 · Ram Desktop Corsair Vengeance RGB Heatspreader · CMH32GX5M2E6000C36 · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 824 · Ram Desktop Corsair Vengeance LPX Heatspreader · CMK16GX5M1B5200C40 · 1x16GB · 16GB · 1x16GB · DDR5
- SKU 826 · Ram Desktop Corsair DOMINATOR PLATINUM RGB White · CMT64GX5M2B5200C40W · 2x32GB · 64GB · 2x32GB · DDR5
- SKU 832 · Ram Desktop Corsair Vengeance RGB White Heatspreader · CMH32GX5M2E6000C36W · 2x16GB · 32GB · 2x16GB · DDR5

### Corsair • RAM • chỉ mục SKU 3

- SKU 834 · RAM Desktop Corsair Vengeance RGB · 2x32GB · 64GB · 2x32GB · DDR5
- SKU 836 · Ram Desktop Corsair Vengeance RGB White Heatspreader · CMH32GX5M2B5600C40W · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 840 · Ram Desktop Corsair Vengeance RGB Heatspreader · CMH32GX5M2B5600C40K · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 842 · Ram Desktop Corsair Vengeance RGB White Heatspreader · CMH32GX5M2B5200C40W · 2x16GB · 32GB · 2x16GB · DDR5

### Corsair • RAM • chỉ mục SKU 4

- SKU 845 · Ram Desktop Corsair DOMINATOR TITANIUM RGB · CMP96GX5M2B6600C32 · 2x48GB · 96GB · 2x48GB · DDR5
- SKU 851 · Ram Desktop Corsair DOMINATOR TITANIUM RGB White · CMP32GX5M2B6000C30W · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 854 · Ram Desktop Corsair Vengeance LPX · CMK16GX5M1B5600C40 · 1x16GB · 16GB · 1x16GB · DDR5
- SKU 859 · Ram Desktop Corsair DOMINATOR TITANIUM RGB White · CMP64GX5M2B6000C30W · 2x32GB · 64GB · 2x32GB · DDR5

### Corsair • RAM • chỉ mục SKU 5

- SKU 860 · Ram Desktop Corsair Dominator Platinum RGB White · CMT64GX5M2B5600C40W · 2x32GB · 64GB · 2x32GB · DDR5
- SKU 865 · RAM Desktop Corsair Dominator Platinum RGB · CMT32GX5M2X6000C36 · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 867 · Ram Desktop Corsair DOMINATOR TITANIUM RGB White · CMP96GX5M2B6600C32W · 2x48GB · 96GB · 2x48GB · DDR5

### Corsair • SSD • chỉ mục SKU 1

- SKU 1008 · Ổ cứng SSD Corsair MP600 CORE XT 1TB PCIe Gen 4×4
- SKU 1044 · Ổ Cứng SSD CORSAIR MP600 CORE XT 1TB · CSSD-F1000GBMP600CXTR2

### Corsair • Bộ nguồn • chỉ mục SKU 1

- SKU 519, 1225 · Nguồn máy tính Corsair CX750 750W
- SKU 520, 1177 · Nguồn máy tính Corsair CX650 650W
- SKU 521, 1226 · Nguồn máy tính Corsair CX550 550W
- SKU 527, 1232 · Nguồn máy tính Corsair RM750e ATX 3.1 750W
- SKU 1184 · Nguồn máy tính Corsair RM1000e ATX 3.1 1000W
- SKU 1233 · Nguồn máy tính Corsair RM850e ATX 3.1 850W

### Corsair • Bộ nguồn • chỉ mục SKU 2

- SKU 1246 · Nguồn Corsair HX1500i 2023

### Corsair • Vỏ máy • chỉ mục SKU 1

- SKU 1330 · Vỏ máy tính Corsair FRAME 4000D RS ARGB - Black
- SKU 1348 · Vỏ máy tính Corsair 3200D RS - Black
- SKU 1352 · Vỏ máy tính Corsair 3200D RS - Smoke
- SKU 1357 · Vỏ máy tính Corsair WARTHOG - Black
- SKU 1366 · Vỏ máy tính Corsair FRAME 5000D RS ARGB Black

### Corsair • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1573 · Chuột không dây Corsair SABRE v3 PRO Ultralight Black · CH-931G400-WW
- SKU 1575 · Chuột không dây Corsair SABRE v3 PRO ERGO White · CH-931H001-WW
- SKU 1579 · Bàn phím Corsair GALLEON 100 SD-BLK-MLX PULSE · CH-912A31I-NA
- SKU 1616 · Chuột chơi game Corsair Harpoon RGB PRO · CH-9301111AP
- SKU 1618 · Chuột Corsair Katar Pro · PAW3327 · CH-930C011-AP
- SKU 1667 · Bàn phím gaming Corsair K55 CORE RGB _ CH-9226C65-NA

### Corsair • Tai nghe • chỉ mục SKU 1

- SKU 1703 · Tai nghe Gaming Corsair HS35 V2 Carbon
- SKU 1756 · Tai nghe Corsair HS55 Stereo Carbon CA-9011260-AP
- SKU 1761 · Tai nghe không dây Corsair VOID v2 Carbon
- SKU 1763 · Tai nghe không dây Corsair VOID v2 White

### Dahua • Màn hình • chỉ mục SKU 1

- SKU 1537 · Màn hình Dahua DHI-LM27-E241B

### Dareu • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1609 · Chuột chơi game Dareu LM115G Wireless Black
- SKU 1612 · Bàn phím Dareu LK185 USB Black
- SKU 1615 · Bàn phím Dareu LK135 USB Black
- SKU 1624 · Bàn Phím cơ Dareu EK810 Multi-Led Black
- SKU 1627 · Chuột chơi game Dareu LM103 Black
- SKU 1638 · Chuột Dareu LM130S đen
- SKU 1641 · Chuột không dây Dareu LM106G Black
- SKU 1642 · Bàn phím quang cơ Dareu EK810X Black

### Dareu • Bàn phím và chuột • chỉ mục SKU 2

- SKU 1650 · Bàn phím quang cơ Dareu EK1280X Black Grey Optical switch

### Dareu • Tai nghe • chỉ mục SKU 1

- SKU 1674 · Tai Nghe Dareu EH416 RGB
- SKU 1700 · Tai nghe gaming có dây Dareu EH406
- SKU 1704 · Tai nghe gaming có dây Dareu EH925L
- SKU 1705 · Tai Nghe gaming Dareu EH722X Pro
- SKU 1718 · Tai Nghe gaming Dareu EH733

### darkFlash • Bộ nguồn • chỉ mục SKU 1

- SKU 1185 · Nguồn máy tính DARKFLASH PMT750 GOLD - 750W
- SKU 1200 · Nguồn máy tính DARKFLASH PMT850 GOLD - 850W White
- SKU 1206 · Nguồn máy tính DARKFLASH EMT 650W
- SKU 1213 · Nguồn máy tính DARKFLASH PMT750 GOLD - 750W White

### darkFlash • Bộ nguồn • chỉ mục SKU 2

- SKU 1241 · Nguồn máy tính DARKFLASH PMT850 GOLD - 850W
- SKU 1262 · Nguồn máy tính DARKFLASH PMT1050 GOLD - 1050W

### darkFlash • Vỏ máy • chỉ mục SKU 1

- SKU 1306 · Vỏ case DarkFlash A290

### DeepCool • Bộ nguồn • chỉ mục SKU 1

- SKU 1214 · Nguồn DEEPCOOL GAMER STORM PF650X - 650W
- SKU 1217 · Nguồn DEEPCOOL GAMER STORM PQ850G - 850W
- SKU 1219 · Nguồn DEEPCOOL PF750D V2 - 750W

### DeepCool • Vỏ máy • chỉ mục SKU 1

- SKU 1323 · Vỏ Case DEEPCOOL CC550 4F - Black
- SKU 1341 · Vỏ Case DEEPCOOL CG330 3F - Black
- SKU 1351 · Vỏ Case DEEPCOOL CG380 3F - Black
- SKU 1354 · Vỏ Case DEEPCOOL CL600 ATX - Black

### DeepCool • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1391 · Tản nhiệt khí CPU DEEPCOOL AG400 G2 PLUS Black
- SKU 1393 · Tản nhiệt khí CPU DEEPCOOL AG400 G2 ARGB Black
- SKU 1394 · Tản nhiệt khí CPU DEEPCOOL AG620 G2 ARGB Black
- SKU 1395 · Tản nhiệt khí CPU DEEPCOOL AK400 DIGITAL SE Black
- SKU 1402 · Tản nhiệt khí CPU DEEPCOOL AG400 G2 ARGB WH White
- SKU 1404 · Tản nhiệt khí CPU DEEPCOOL AK620 G2 DIGITAL NYX Black
- SKU 1405 · Tản nhiệt khí CPU DEEPCOOL AK400 G2 Black

### DeepCool • Tản nhiệt và quạt • chỉ mục SKU 2

- SKU 1406 · Tản nhiệt khí CPU DEEPCOOL AG620 G2 ARGB Dual Tower WH White
- SKU 1408 · Tản nhiệt khí CPU DEEPCOOL AK400 G2 DIGITAL NYX Black
- SKU 1437 · Tản nhiệt khí CPU DEEPCOOL AK620 DIGITAL SE Dual Tower Black
- SKU 1447 · Tản nhiệt khí CPU DEEPCOOL ASSASSIN VC ELITE Black
- SKU 1459 · Tản nhiệt khí CPU DEEPCOOL AK700 DIGITAL NYX Black
- SKU 1462 · Tản nhiệt khí CPU DEEPCOOL AK620 G2 Black
- SKU 1465 · Tản nhiệt khí CPU DEEPCOOL ASSASSIN VC ELITE WH White

### Dell • Màn hình • chỉ mục SKU 1

- SKU 1481 · Màn hình Dell Ultrasharp U2424H
- SKU 1483 · Màn hình Dell Ultrasharp U2724D
- SKU 1487 · Màn hình Dell Ultrasharp U2424HE
- SKU 1491 · Màn hình Dell Pro E2425HM
- SKU 1498 · Màn hình Dell Pro Plus P2725D
- SKU 1506 · Màn hình Dell Ultrasharp U2725QE

### Dell • Màn hình • chỉ mục SKU 2

- SKU 1509 · Màn hình Dell Pro E2225HM
- SKU 1521 · Màn hình Dell Pro E2225HSM
- SKU 1522 · Màn hình Dell Pro Plus P3225QE
- SKU 1542 · Màn hình Dell Ultrasharp U3425WE
- SKU 1543 · Màn hình Dell Pro E2725HM
- SKU 1550 · Màn hình Dell Pro E2425HSM

### Dell • Màn hình • chỉ mục SKU 3

- SKU 1551 · Màn hình Dell Pro Plus P3425WE
- SKU 1558 · Màn hình Dell Alienware AW2725DM
- SKU 1559 · Màn hình Dell Pro P2725DE
- SKU 1560 · Màn hình Dell Pro Plus P2425DE

### Dell • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1625 · Chuột Dell MS116

### E-Dra • Màn hình • chỉ mục SKU 1

- SKU 1497 · Màn hình Edra EGM22F100H
- SKU 1527 · Màn hình Edra EGM25F200H
- SKU 1557 · Màn hình Edra EGM27F120H

### E-Dra • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1652 · Bàn phím cơ gaming Edra EK398 Alpha Blue switch
- SKU 1662 · Chuột game Edra EM6102 đen
- SKU 1664 · Bàn phím cơ gaming Edra EK398 Beta Blue switch

### E-Dra • Tai nghe • chỉ mục SKU 1

- SKU 1693 · Tai nghe E-Dra EH414 Pro USB 7.1
- SKU 1696 · Tai nghe gaming Edra EH404 USB LED RGB
- SKU 1707 · Tai nghe không dây Gaming EDRA EH496W
- SKU 1710 · Tai nghe gaming EDRA EH406 - Màu Đen
- SKU 1711 · Tai nghe gaming EDRA EH416 Pro
- SKU 1713 · Tai nghe không dây Gaming EDRA EH414W
- SKU 1715 · Tai nghe không dây Gaming EDRA EH414W
- SKU 1730 · Tai nghe không dây Edra EH497W

### Edifier • Tai nghe • chỉ mục SKU 1

- SKU 1743 · Tai nghe EDIFIER W80

### Einarex • Bộ nguồn • chỉ mục SKU 1

- SKU 1203 · Nguồn máy tính EINAREX AXIS MASTER L5 750W
- SKU 1204 · Nguồn máy tính EINAREX AXIS MASTER L1 650W
- SKU 1207 · Nguồn máy tính EINAREX NEXUS Lite 850W
- SKU 1212 · Nguồn máy tính EINAREX NEXUS Lite 1000W

### Einarex • Vỏ máy • chỉ mục SKU 1

- SKU 1302 · Vỏ Case EINAREX P800 Core White
- SKU 1312 · Vỏ Case EINAREX PM400 Core Black
- SKU 1317 · Vỏ Case EINAREX PM150 RGB Black
- SKU 1332 · Vỏ Case EINAREX PM150 RGB White
- SKU 1333 · Vỏ Case EINAREX PM400 Core White

### Einarex • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 565, 1386 · Tản nhiệt khí EINAREX VENTUS V50 Black
- SKU 566, 1387 · Tản nhiệt khí EINAREX VENTUS V80 Black
- SKU 1397 · Tản nhiệt khí EINAREX GLIDE G100 Black
- SKU 1399 · Tản nhiệt khí EINAREX GLIDE G300 White
- SKU 1403 · Tản nhiệt khí EINAREX GLIDE G100 White
- SKU 1407 · Tản nhiệt khí EINAREX VENTUS V300 White
- SKU 1442 · Tản nhiệt khí EINAREX GLIDE G300 Black

### Einarex • Tản nhiệt và quạt • chỉ mục SKU 2

- SKU 1449 · Tản nhiệt khí EINAREX VENTUS V300 Black

### Exascend • RAM • chỉ mục SKU 1

- SKU 803 · RAM Desktop Exascend Essential-X · ES16G4U3200AU · 1x16GB · 16GB · 1x16GB · DDR4

### Exascend • SSD • chỉ mục SKU 1

- SKU 997 · Ổ Cứng SSD Exascend Essential-X 240GB 2.5 inch SATA III · ES240GSSD25SAU
- SKU 998 · Ổ Cứng SSD Exascend Essential-X 480GB 2.5 inch SATA III · ES480GSSD25SAU

### Fractal Design • Vỏ máy • chỉ mục SKU 1

- SKU 1322 · Vỏ Case Fractal Design Mood Black
- SKU 1329 · Vỏ Case Fractal Design Mood Light Gray
- SKU 1331 · Vỏ Case Fractal Design North XL Charcoal Black TG Dark

### Fuhlen • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1591 · Chuột Fuhlen L102
- SKU 1592 · Bàn phím Fuhlen L411
- SKU 1602 · Bộ Bàn phím chuột không dây Fuhlen A120G
- SKU 1613 · Bàn phím Fuhlen L500S Black
- SKU 1617 · Chuột không dây Fuhlen A09B
- SKU 1630 · Chuột Gaming Fuhlen G90 Pro X Black

### G.Skill • RAM • chỉ mục SKU 1

- SKU 452, 773 · RAM Desktop Gskill RIPJAWS V · F4-3200C16S-16GVK · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 466 · RAM Desktop Gskill Trident Z5 Neo RGB Black · F5-6000J3636F16GX2-TZ5NR · 32GB · 2x 16GB · DDR5
- SKU 467 · RAM Desktop Gskill Trident Z5 Neo RGB Black · F5-6000J3636F32GX2-TZ5NR · 64GB · 2x 32GB · DDR5
- SKU 788 · RAM Desktop Gskill Trident Z5 RGB Silver · F5-6000J3636F16GX1-TZ5RS · 1x16GB · 16GB · 1x16GB · DDR5

### G.Skill • RAM • chỉ mục SKU 2

- SKU 790 · RAM Desktop Gskill TRIDENT Z5 White RGB · F5-6000J3636F32GX2-TZ5RW · 2x32GB · 64GB · 2x32GB · DDR5
- SKU 795 · RAM Desktop Gskill TRIDENT Z5 RGB Black · F5-6000J3636F32GX1-TZ5RK · 1x32GB · 32GB · 1x32GB · DDR5
- SKU 797 · RAM Desktop Gskill TRIDENT Z5 RGB White · F5-6000J3636F32GX1-TZ5RW · 1x32GB · 32GB · 1x32GB · DDR5
- SKU 812 · Ram Desktop Gskill Aegis · F4-3200C16S-8GIS · 8GB · 1x8GB · DDR4
- SKU 820 · Ram Desktop Gskill Aegis · F4-3200C16S-16GIS · 1x16GB · 16GB · 1x16GB · DDR4

### G.Skill • RAM • chỉ mục SKU 3

- SKU 841 · RAM Desktop Gskill Trident Z5 RGB Black · F5-6400J3239G16GX2-TZ5RK · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 850 · RAM Desktop Gskill Ripjaws M5 RGB · F5-5200J4040A16GX2-RM5RW · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 857 · RAM Desktop Gskill TRIDENT Z5 RGB · F5-6400J3239G16GX2-TZ5RW · 32GB · 2 x 16GB · DDR5
- SKU 866 · RAM Desktop Gskill Ripjaws M5 RGB · F5-5200J4040A32GX2-RM5RW · 2x32GB · 64GB · 2x32GB · DDR5

### Gamer Storm • Bộ nguồn • chỉ mục SKU 1

- SKU 1199 · Nguồn GAMER STORM PF500X 500W

### Gigabyte • Bo mạch chủ • chỉ mục SKU 1

- SKU 687 · Mainboard Gigabyte X870 AORUS ELITE WIFI7
- SKU 688 · Mainboard Gigabyte X870 EAGLE WIFI7
- SKU 690 · Mainboard Gigabyte Z890 EAGLE
- SKU 692 · Mainboard Gigabyte Z890 AORUS ELITE WIFI7 PLUS
- SKU 693 · Mainboard Gigabyte B760M DS3H DDR4
- SKU 696 · Mainboard Gigabyte B760M GAMING PLUS WIFI DDR4
- SKU 697 · Mainboard Gigabyte B760M D2H DDR4
- SKU 700 · Mainboard Gigabyte H610M S2H V2 DDR4
- SKU 701 · Mainboard Gigabyte B760M D DDR4

### Gigabyte • Bo mạch chủ • chỉ mục SKU 2

- SKU 702 · Mainboard Gigabyte Z790 D DDR4
- SKU 703 · Mainboard Gigabyte Z790M AORUS ELITE AX
- SKU 705 · Mainboard Gigabyte Z790 UD AX DDR5
- SKU 706 · Mainboard Gigabyte H610M H V3 DDR4
- SKU 710 · Mainboard Gigabyte Z890M AORUS ELITE WIFI7 ICE
- SKU 711 · Mainboard Gigabyte Z890M AORUS ELITE WIFI7
- SKU 713 · Mainboard Gigabyte X870E AORUS PRO ICE DDR5
- SKU 714 · Mainboard Gigabyte X870 GAMING X WIFI7
- SKU 715 · Mainboard Gigabyte B760M DS3H GEN5

### Gigabyte • Bo mạch chủ • chỉ mục SKU 3

- SKU 716 · Mainboard Gigabyte B860M GAMING X WIFI 6E
- SKU 718 · Mainboard Gigabyte Z790 AORUS ELITE AX DDR5
- SKU 721 · Mainboard Gigabyte B760M GAMING WIFI6 PLUS GEN5
- SKU 722 · Mainboard Gigabyte B650M GAMING PLUS WIFI
- SKU 723 · Mainboard Gigabyte Z890 UD
- SKU 724 · Mainboard Gigabyte B860M DS3H
- SKU 725 · Mainboard Gigabyte B860M EAGLE PLUS WIFI 6E
- SKU 726 · Mainboard Gigabyte X870 GAMING WIFI6
- SKU 727 · Mainboard Gigabyte A520M-K V2

### Gigabyte • Bo mạch chủ • chỉ mục SKU 4

- SKU 736 · Mainboard Gigabyte B760M AORUS ELITE WIFI6E GEN5 DDR4

### Gigabyte • Card đồ họa • chỉ mục SKU 1

- SKU 468, 868 · Card màn hình Gigabyte RTX 5070 WINDFORCE OC SFF 12G GDDR7 · GV-N5070WF3OC-12GD
- SKU 469, 896 · Card màn hình Gigabyte RTX 5060 WINDFORCE MAX OC 8GB
- SKU 470, 870 · Card màn hình Gigabyte RTX 3050 WINFORCE OC V2-6G
- SKU 480 · Card màn hình Gigabyte RTX 5060 Ti WINDFORCE MAX OC 8GB
- SKU 484, 884 · Card màn hình Gigabyte RX 6500 XT EAGLE-4GD
- SKU 485, 885 · Card màn hình Gigabyte RTX 3060 WINDFORCE OC 12G

### Gigabyte • Card đồ họa • chỉ mục SKU 2

- SKU 869 · Card màn hình Gigabyte RTX 5080 WINDFORCE OC SFF 16G GDDR7 · GV-N5080WF3OC-16GD
- SKU 880 · Card màn hình Gigabyte RTX 5080 GAMING OC 16G GDDR7 · GV-N5080GAMING · OC-16GD
- SKU 889 · Card màn hình Gigabyte RTX 3050 WINDFORCE OC V2 8G
- SKU 890 · Card màn hình Gigabyte RTX 5060 WINDFORCE-8GD GDDR7 · GV-N5060WF2-8GD
- SKU 892 · Card màn hình Gigabyte RTX 5060 Ti GAMING OC 16GD · GV-N506TGAMINGOC-16GD

### Gigabyte • Card đồ họa • chỉ mục SKU 3

- SKU 893 · Card màn hình Gigabyte RTX 5060 Ti WINDFORCE OC 16GD · GV-N506TWF2OC-16GD
- SKU 895 · Card màn hình Gigabyte RTX 5060 WINDFORCE OC-8GD · GV-N5060WF2OC-8GD
- SKU 898 · Card màn hình Gigabyte RTX 5070 Ti EAGLE OC SFF 16G GDDR7 · GV-N507TEAGLE · OC-16GD
- SKU 906 · Card màn hình Gigabyte RTX 5070 GAMING OC 12G GDDR7 · GV-N5070GAMING · OC-12GD
- SKU 911 · Card màn hình Gigabyte RTX 5060 Ti GAMING OC 8GD · GV-N506TGAMINGOC-8GD

### Gigabyte • Card đồ họa • chỉ mục SKU 4

- SKU 914 · Card màn hình Gigabyte RTX 5060 Ti WINDFORCE OC 8GD
- SKU 918 · Card màn hình Gigabyte RTX 3060 GAMING OC 12G
- SKU 926 · Card màn hình Gigabyte RTX 5060 Ti EAGLE MAX OC 8GB
- SKU 930 · Card màn hình Gigabyte RTX 5060 GAMING OC V2-8GB
- SKU 931 · Card màn hình Gigabyte RTX 5060 EAGLE MAX OC-8GB
- SKU 932 · Card màn hình Gigabyte RTX 5060 WINDFORCE MAX OC 8GB V2
- SKU 933 · Card màn hình Gigabyte RTX 5070 Ti INFINITY 16G

### Gigabyte • Card đồ họa • chỉ mục SKU 5

- SKU 947 · Card màn hình Gigabyte RTX 5070 Ti WINDFORCE OC SFF 16G
- SKU 1774 · Card màn hình Gigabyte GeForce RTX 4070 Ti SUPER WINDFORCE OC 16G
- SKU 1776 · Card màn hình Gigabyte GeForce RTX 5070 Ti EAGLE OC 16G GDDR7
- SKU 1781 · Card màn hình Gigabyte GeForce RTX 5080 WINDFORCE OC SFF 16G

### Gigabyte • SSD • chỉ mục SKU 1

- SKU 504, 979 · Ổ Cứng SSD Gigabyte 4000E 500GB · G440E500G
- SKU 987 · Ổ cứng SSD Gigabyte 240GB SATA 2 · GP-GSTFS31240GNTD
- SKU 1019 · Ổ Cứng SSD Gigabyte 256GB 2.5 inch SATA III · GP-GSTFS31256GTND
- SKU 1053 · Ổ Cứng SSD Gigabyte 480Gb 2.5 inch SATA III · GAGPGSTFS31480GNTD

### Gigabyte • Bộ nguồn • chỉ mục SKU 1

- SKU 512, 1171 · Nguồn Gigabyte GP- P750GM 750W
- SKU 514, 1223 · Nguồn Gigabyte GP- P850GM 850W
- SKU 523, 1179 · Nguồn máy tính GIGABYTE P650SS 650W
- SKU 1192 · Nguồn máy tính GIGABYTE P550SS 550W
- SKU 1243 · Nguồn GIGABYTE AORUS GP-AE850PM PG5 850W

### Gigabyte • Bộ nguồn • chỉ mục SKU 2

- SKU 1245 · Nguồn GIGABYTE AORUS GP-AE1000PM PG5 1000W
- SKU 1248 · Nguồn GIGABYTE AORUS GP-AE850PM PG5 ICE 850W

### Gigabyte • Vỏ máy • chỉ mục SKU 1

- SKU 1292 · Vỏ Case GIGABYTE AORUS AC601G Black

### Gigabyte • Màn hình • chỉ mục SKU 1

- SKU 1469 · Màn hình Gigabyte MO27Q2
- SKU 1479 · Màn hình Gigabyte GS24F14
- SKU 1534 · Màn hình Gigabyte G34WQC2

### GravaStar • Tai nghe • chỉ mục SKU 1

- SKU 1668 · Tai nghe GravaStar Sirius Plus ANC

### Greatwall • Bo mạch chủ • chỉ mục SKU 1

- SKU 729 · Mainboard Great Wall H610M-A DDR4

### Greatwall • RAM • chỉ mục SKU 1

- SKU 787 · Ram Desktop Greatwall · GCPC16GD43200T · 1x16GB · 16GB · 1x16GB · DDR4

### Havit • Tai nghe • chỉ mục SKU 1

- SKU 1737 · Tai nghe Bluetooth Havit H603BT
- SKU 1742 · Tai nghe Bluetooth True Wireless Havit OWS929 - Black
- SKU 1745 · Tai nghe Bluetooth True Wireless Havit OWS929 - White
- SKU 1750 · Tai nghe Bluetooth True Wireless Havit TW992 - Black
- SKU 1751 · Tai nghe Bluetooth True Wireless Havit TW992 - Grey
- SKU 1752 · Tai nghe Bluetooth True Wireless Havit TW992 - Purple
- SKU 1754 · Tai nghe Bluetooth True Wireless Havit TW992 - Green

### Havit • Tai nghe • chỉ mục SKU 2

- SKU 1758 · Tai nghe Bluetooth Havit H2590BT PRO Đen
- SKU 1765 · Tai nghe bluetooth Havit Space S1 - Màu bạc

### HIKSEMI • RAM • chỉ mục SKU 1

- SKU 460, 779 · RAM Desktop HIKSEMI Future · HSC408U32C2 · 8GB · 1x 8GB · DDR4
- SKU 464, 783 · RAM Desktop HIKSEMI Armor · HSC408U32D2 · 8GB · 1x8GB · DDR4
- SKU 777 · RAM Desktop HIKSEMI Armor · HSC416U32D2 · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 846 · RAM Desktop HIKSEMI Future RGB · HSC416U32C4 · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 864 · RAM Desktop HIKSEMI Future · HSC416U32C2 · 1x16GB · 16GB · 1x16GB · DDR4

### HIKSEMI • SSD • chỉ mục SKU 1

- SKU 1041 · Ổ Cứng SSD HIKSEMI WAVE 512GB
- SKU 1047 · Ổ Cứng SSD HIKSEMI WAVE 256GB

### Hikvision • HDD • chỉ mục SKU 1

- SKU 1100 · Ổ Cứng HDD Hikvision 4TB · DS-40HKVS-VX1
- SKU 1101 · Ổ Cứng HDD Hikvision 2TB · DS-20HKVS-VX1
- SKU 1102 · Ổ Cứng HDD Hikvision 6TB · DS-60HKVS-VX1
- SKU 1103 · Ổ Cứng HDD Hikvision AI 8TB · DS80HKAI-VX1

### Hikvision • HDD • chỉ mục SKU 2

- SKU 1153 · Ổ Cứng HDD Hikvision AI 16TB · DS160HKAI-VX1
- SKU 1154 · Ổ Cứng HDD Hikvision 8TB · DS-80HKVS-VX1
- SKU 1155 · Ổ Cứng HDD Hikvision AI 12TB · DS120HKAI-VX1
- SKU 1156 · Ổ Cứng HDD Hikvision AI 10TB · DS100HKAI-VX1

### Hikvision • HDD • chỉ mục SKU 3

- SKU 1157 · Ổ Cứng HDD Hikvision AI 20TB · DS200HKAI-VX1
- SKU 1159 · Ổ Cứng HDD Hikvision AI 6TB · DS60HKAI-VX1
- SKU 1160 · Ổ Cứng HDD Hikvision AI 4TB · DS40HKAI-VX1

### HKC • Màn hình • chỉ mục SKU 1

- SKU 1478 · Màn hình HKC MB24V39
- SKU 1500 · Màn hình HKC MB21V13-U
- SKU 1526 · Màn hình HKC MG25H320
- SKU 1562 · Màn hình HKC MG25H29

### HP • Màn hình • chỉ mục SKU 1

- SKU 1535 · Màn hình HP Series 3 Pro 322pf · 9U5B0UT

### Huntkey • Bộ nguồn • chỉ mục SKU 1

- SKU 1258 · Nguồn HUNTKEY GX750 PRO - 750W

### HyperX • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1582 · Chuột gaming HyperX Pulsefire Surge RGB - Likenew

### HyperX • Tai nghe • chỉ mục SKU 1

- SKU 1676 · Tai Nghe Gaming HyperX Cloud III S Wireless
- SKU 1688 · Tai nghe Gaming HyperX Cloud Stinger Core II_683L9AA
- SKU 1697 · Tai Nghe Gaming có dây HP HyperX Cloud III Black 727A8AA
- SKU 1722 · Tai nghe HP HyperX Cloud Jet Wireless Black
- SKU 1746 · Tai nghe HyperX Cloud Flight 2 Wireless - Màu Trắng
- SKU 1767 · Tai Nghe HyperX Cloud Earbuds III Black

### HYTE • Vỏ máy • chỉ mục SKU 1

- SKU 1346 · Vỏ case HYTE X50 Snow White
- SKU 1367 · Vỏ case HYTE X50 Taro Milk

### ID-COOLING • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 551, 1373 · Tản nhiệt khí ID-COOLING FROZN A620 PRO SE
- SKU 552, 1374 · Tản nhiệt khí ID-Cooling SE-207-XT ADVANCED
- SKU 553 · Tản nhiệt khí ID-Cooling CPU SE-214-XT
- SKU 555, 1376 · Tản nhiệt khí ID-COOLING FROZN A720 BLACK
- SKU 556, 1377 · Tản nhiệt khí ID-COOLING FROZN A620 PRO SE ARGB
- SKU 557, 1378 · Tản nhiệt khí ID-COOLING BLITZ X4
- SKU 561, 1382 · Tản nhiệt khí ID-COOLING SE-903-XT
- SKU 564, 1385 · Tản nhiệt khí ID-Cooling SE-414-XT BLACK

### ID-COOLING • Tản nhiệt và quạt • chỉ mục SKU 2

- SKU 1401 · Tản nhiệt khí CPU ID-COOLING A8 SP3
- SKU 1413 · Tản nhiệt khí ID-COOLING FROZN A410 ARGB
- SKU 1414 · Tản nhiệt SSD M2 NVME ID-COOLING ZERO M05
- SKU 1415 · Tản nhiệt khí ID-COOLING FROZN A610 ARGB
- SKU 1416 · Khung chống cong ID-COOLING ABF-1700
- SKU 1428 · Tản nhiệt khí ID-COOLING FROZN A410 GDL
- SKU 1431 · Tản nhiệt khí ID-COOLING FROZN A620 GDL

### ID-COOLING • Tản nhiệt và quạt • chỉ mục SKU 3

- SKU 1435 · Tản nhiệt khí ID-COOLING FROZN A410 TD

### Inno3D • Card đồ họa • chỉ mục SKU 1

- SKU 913 · Card màn hình INNO3D RTX 5060 Twin X2 8GB
- SKU 964 · Card màn hình Inno3D RTX 3060 Ti ICHILL X3-8GB
- SKU 965 · Card màn hình Inno3D RTX 3070 TWIN X2 OC 8GB LHR

### Intel • CPU • chỉ mục SKU 1

- SKU 408, 568 · CPU Intel Core i5-12400F
- SKU 415, 612 · CPU Intel Core i5-14400F
- SKU 417, 576 · CPU Intel Core i5-12400F TRAY NEW

### Intel • CPU • chỉ mục SKU 2

- SKU 418, 577 · CPU INTEL CORE I9-14900K
- SKU 419, 579 · CPU Intel Core i5-14400F TRAY NEW
- SKU 420, 580 · CPU Intel Core i7-14700F

### Intel • CPU • chỉ mục SKU 3

- SKU 422, 583 · CPU Intel Core i5-14600KF TRAY NEW
- SKU 425, 585 · CPU Intel Core i5-12400 TRAY NEW
- SKU 426, 586 · CPU Intel Core Ultra 9 285K

### Intel • CPU • chỉ mục SKU 4

- SKU 427, 623 · CPU Intel Core Ultra 7 265K
- SKU 578 · CPU Intel Core i7-14700K
- SKU 581 · CPU Intel Core i5-14400

### Intel • CPU • chỉ mục SKU 5

- SKU 587 · CPU Intel Core i7-14700
- SKU 588 · CPU Intel Core i3-14100
- SKU 589 · CPU Intel Core i3-12100 TRAY NEW

### Intel • CPU • chỉ mục SKU 6

- SKU 590 · CPU Intel Core i5-14400 TRAY NEW
- SKU 592 · CPU Intel Core Ultra 5 245K
- SKU 593 · CPU Intel Core i7-14700F TRAY NEW

### Intel • CPU • chỉ mục SKU 7

- SKU 594 · CPU Intel Core i7-14700KF TRAY NEW
- SKU 595 · CPU Intel Core i7-14700 TRAY NEW
- SKU 596 · CPU Intel Core i3-14100 TRAY NEW
- SKU 597 · CPU Intel Core i5-14600K TRAY NEW

### Intel • CPU • chỉ mục SKU 8

- SKU 598 · CPU Intel Core Ultra 5 245KF
- SKU 600 · CPU Intel Core Ultra 9 285K TRAY NEW
- SKU 602 · CPU Intel Core Ultra 7 270K Plus

### Intel • CPU • chỉ mục SKU 9

- SKU 604 · CPU Intel Core Ultra 5 250K Plus
- SKU 605 · CPU Intel Core i5-14400
- SKU 608 · CPU Intel Core Ultra 7 265K Tray New

### Intel • CPU • chỉ mục SKU 10

- SKU 609 · CPU Intel Core i3-14100
- SKU 610 · CPU Intel Core Ultra 7 265KF TRAY NEW
- SKU 613 · CPU Intel Core i5-14600KF

### Intel • CPU • chỉ mục SKU 11

- SKU 615 · CPU Intel Core i7-14700KF
- SKU 624 · CPU Intel Core i3-12100F TRAY NEW
- SKU 626 · CPU Intel Core i9-14900KF

### Intel • CPU • chỉ mục SKU 12

- SKU 629 · CPU Intel Core Ultra 7 265KF
- SKU 631 · CPU Intel Core i7-14700K TRAY NEW
- SKU 633 · CPU Intel Core i7-14700KF
- SKU 634 · CPU Intel Core i5-12600K

### Intel • CPU • chỉ mục SKU 13

- SKU 635 · CPU Intel Core i9-12900K
- SKU 638 · CPU Intel Core i3-13100F
- SKU 642 · CPU Intel Core i9-14900KS

### Intel • CPU • chỉ mục SKU 14

- SKU 643 · CPU Intel Core i9-14900
- SKU 644 · CPU Intel Core i7-12700 TRAY NEW
- SKU 645 · CPU Intel Core i5-10400 TRAY NEW

### Intel • CPU • chỉ mục SKU 15

- SKU 647 · CPU Intel Core i9-14900F
- SKU 648 · CPU Intel Core i9-14900K TRAY NEW
- SKU 650 · CPU Intel Core i7-14700K BOX NK
- SKU 651 · CPU Intel Core Ultra 5 225

### Intel • CPU • chỉ mục SKU 16

- SKU 652 · CPU Intel Core i9-14900K BOX NK
- SKU 654 · CPU Intel Core i7-12700F TRAY NEW
- SKU 655 · CPU Intel Core i7-12700K TRAY NEW

### Intel • CPU • chỉ mục SKU 17

- SKU 656 · CPU Intel Core Ultra 5 225F Tray New
- SKU 658 · CPU Intel Core Ultra 5 225F
- SKU 659 · CPU Intel Core Ultra 5 250KF Plus
- SKU 665 · CPU Intel Core Ultra 5 235

### Intel • CPU • chỉ mục SKU 18

- SKU 666 · CPU Intel Core Ultra 5 250K Plus
- SKU 1783 · CPU Intel Core Ultra 9 285K
- SKU 1784 · CPU Intel Core i9-14900KS

### Intel • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1417 · Quạt tản nhiệt intel socket 1700
- SKU 1419, 1433 · Tản nhiệt CPU Intel Socket 1200

### Jabra • Tai nghe • chỉ mục SKU 1

- SKU 1725 · Tai nghe Jabra Evolve 10 MS Stereo
- SKU 1757 · Tai nghe Jabra Biz 1100 Duo USB
- SKU 1759 · Tai nghe Jabra Biz 1100 Mono USB

### Jonsbo • Vỏ máy • chỉ mục SKU 1

- SKU 544, 1284 · Vỏ case JONSBO D32 PRO Black
- SKU 547, 1288 · Vỏ case JONSBO D32 STD Black
- SKU 1293 · Vỏ case JONSBO D300 BLACK
- SKU 1313 · Vỏ case JONSBO D200 Black
- SKU 1326 · Vỏ case JONSBO X400 Gray
- SKU 1327 · Vỏ case JONSBO D33 BLACK
- SKU 1334 · Vỏ case JONSBO TK-4 Black
- SKU 1344 · Vỏ case JONSBO D34 Black

### Jonsbo • Vỏ máy • chỉ mục SKU 2

- SKU 1347 · Vỏ case JONSBO D33 WHITE
- SKU 1350 · Vỏ case JONSBO D33 WOOD WHITE

### Jonsbo • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 550, 1371 · Tản Nhiệt Khí Jonsbo CR-1000 EVO ARGB Black
- SKU 554, 1375 · Tản Nhiệt Khí Jonsbo CR-3000E Black
- SKU 559, 1380 · Tản Nhiệt Khí Jonsbo CR-1000 EVO Color Black
- SKU 562, 1383 · Tản Nhiệt Khí Jonsbo CR-3000E ARGB - Black
- SKU 563, 1384 · Tản nhiệt khí CPU JONSBO CR-1200E RGB BLACK
- SKU 1390 · Tản nhiệt khí JONSBO CA90 BLACK
- SKU 1396 · Tản nhiệt khí JONSBO CA80 BLACK
- SKU 1409 · Tản nhiệt khí JONSBO HP-400S BLACK

### Jonsbo • Tản nhiệt và quạt • chỉ mục SKU 2

- SKU 1412 · Tản Nhiệt Khí Jonsbo CR-1000 EVO ARGB White
- SKU 1438 · Tản nhiệt khí JONSBO CA40 BLACK
- SKU 1440 · Tản nhiệt khí JONSBO CR-1000E RGB BLACK
- SKU 1446 · Tản nhiệt khí JONSBO CB40 BLACK

### Jungle Leopard • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 560, 1381 · Tản nhiệt khí JUNGLE LEOPARD K400 đen
- SKU 1427 · Tản nhiệt khí JUNGLE LEOPARD K400 trắng
- SKU 1429 · Tản nhiệt khí JUNGLE LEOPARD KF400 RGB đen
- SKU 1430 · Tản nhiệt khí JUNGLE LEOPARD KF400 RGB trắng
- SKU 1436 · Tản nhiệt khí JUNGLE LEOPARD A220

### KENOO • Bộ nguồn • chỉ mục SKU 1

- SKU 1186 · Nguồn KENOO ESPORT E750 - 750W

### KENOO • Vỏ máy • chỉ mục SKU 1

- SKU 533, 1270 · Vỏ case KENOO ESPORT AF13 - 3F Black
- SKU 534, 1272 · Vỏ case KENOO ESPORT AF302-3F Black
- SKU 539, 1278 · Vỏ case KENOO ESPORT MK200 - Đen
- SKU 541, 1280 · Vỏ case KENOO ESPORT AK400 - Đen
- SKU 546, 1286 · Vỏ case KENOO ESPORT MK200 - Trắng
- SKU 1275 · Vỏ case KENOO ESPORT MK400 - Đen

### KENOO • Vỏ máy • chỉ mục SKU 2

- SKU 1279 · Vỏ case KENOO ESPORT EM700- 3F - Đen
- SKU 1291 · Vỏ case KENOO ESPORT AF100 - 3F - Trắng
- SKU 1303 · Vỏ case KENOO KENOO ESPORT MK120 - Đen
- SKU 1305 · Vỏ case KENOO ESPORT M362 - Đen
- SKU 1310 · Vỏ case KENOO KENOO ESPORT EM730- 3F- Đen
- SKU 1311 · Vỏ case KENOO ESPORT MCK600 - Đen

### KENOO • Vỏ máy • chỉ mục SKU 3

- SKU 1318 · Vỏ case KENOO KENOO ESPORT AKC300 - Đen
- SKU 1321 · Vỏ case KENOO ESPORT MK360
- SKU 1325 · Vỏ case KENOO ESPORT M300-3F
- SKU 1328 · Vỏ case KENOO ESPORT AF301-3F
- SKU 1335 · Vỏ case KENOO MCK100
- SKU 1338 · Vỏ case KENOO ESPORT MCK300
- SKU 1339 · Vỏ case KENOO ESPORT AF241-3F
- SKU 1342 · Vỏ case KENOO ESPORT MCK200 - Black

### KENOO • Vỏ máy • chỉ mục SKU 4

- SKU 1343 · Vỏ case KENOO ESPORT FM800 V2 - Black

### KENOO • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1389 · Tản nhiệt khí KENOO ESPORT C1000 RGB - Black

### Keychron • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1585 · Bàn phím Keychron Q6U-M1 Red Switch

### KINGMAX • RAM • chỉ mục SKU 1

- SKU 449, 769 · RAM Desktop Kingmax BLADEX-Heatsink · KM-LD4A-3200-08GSBK18 · 1x8GB · DDR4
- SKU 786 · RAM Desktop Kingmax BLADEX-Heatsink · KM-LD4A-3200-16GSBK18 · 1x16GB · 1x16GB · DDR4
- SKU 792 · RAM Desktop Kingmax HORIZON Heatsink · KM-LD54-5600-16GSHZ38 · 1x16GB · 1x16GB · DDR5
- SKU 796 · RAM Desktop Kingmax HORIZON Heatsink · KM-LD54-6000-16GSHZ38 · 1x16GB · 1x16GB · DDR5
- SKU 804 · RAM Desktop Kingmax · KM-LD5-5600-16GS · 1x16GB · 1x16GB · DDR5

### KINGMAX • SSD • chỉ mục SKU 1

- SKU 493, 973 · Ổ Cứng SSD KINGMAX Zeus PQ3480 256GB · KMAXPQ3480256G
- SKU 986 · Ổ Cứng SSD KINGMAX SMV32 240GB 2.5 inch SATA III
- SKU 996 · Ổ Cứng SSD KINGMAX Zeus PQ3480 Lite 512GB
- SKU 1003 · Ổ Cứng SSD KINGMAX AX4480 256GB · KM256GAX4480

### KINGMAX • SSD • chỉ mục SKU 2

- SKU 1004 · Ổ Cứng SSD KINGMAX AX4480 512GB · KM512GAX4480
- SKU 1018 · Ổ Cứng SSD KINGMAX Zeus PQ3480 512GB · KMAXPQ3480512GB
- SKU 1033 · Ổ Cứng SSD KINGMAX Zeus PQ4480 500GB · KM500GPQ4480

### KingSpec • RAM • chỉ mục SKU 1

- SKU 844 · RAM Desktop KingSpec Heatsink · KS3200D4M13516G · 1x16GB · 16GB · 1x16GB · DDR4

### Kingston • RAM • chỉ mục SKU 1

- SKU 448, 770 · RAM Desktop Kingston Fury Beast · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 450, 771 · RAM Desktop Kingston Fury Beast · 8GB · 1x8GB · DDR4
- SKU 454, 811 · RAM Desktop Kingston Fury Beast · KF556C40BBK2-32 · KF556C40BBK2-32WP · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 456, 768 · RAM Desktop Kingston Fury Beast · KF556C40BB-16 · KF556C40BB-16WP · 1x16GB · 16GB · 1x16GB · DDR5

### Kingston • RAM • chỉ mục SKU 2

- SKU 457, 778 · RAM Desktop Kingston Fury Beast Black EXPO · KF560C36BBE2-16 · KF560C36BBE2-16WP · 1x16GB · 16GB · 1x16GB · DDR5
- SKU 458, 838 · RAM Desktop Kingston · KVR56U46BS6-8 · 8GB · 1x 8GB · DDR5
- SKU 459, 839 · RAM Desktop Kingston Fury Beast RGB EXPO · KF560C36BBE2AK2-32 · KF560C36BBE2AK2-32WP · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 465, 784 · RAM Desktop Kingston Fury Beast Black EXPO · KF560C36BBE2K2-32 · KF560C36BBE2K2-32WP · 2x16GB · 32GB · 2x16GB · DDR5

### Kingston • RAM • chỉ mục SKU 3

- SKU 808 · RAM Desktop Kingston Fury Beast · KF552C40BBK2-32 · KF552C40BBK2-32WP · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 810 · RAM Desktop Kingston Fury Beast RGB · KF556C40BBAK2-32 · KF556C40BBAK2-32WP · 2x16GB · 32GB · 2x16GB · DDR5
- SKU 815 · RAM Desktop Kingston Fury Beast RGB · KF556C40BBAK2-16 · 16GB · 2x8GB · DDR5
- SKU 817 · RAM Desktop Kingston Fury Beast RGB · KF552C40BBAK2-32 · KF552C40BBAK2-32WP · 2x16GB · 32GB · 2x16GB · DDR5

### Kingston • RAM • chỉ mục SKU 4

- SKU 823 · RAM Desktop Kingston · 8GB · 1x8GB · DDR4
- SKU 837 · Ram Desktop Kingston · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 852 · RAM Desktop Kingston Fury Beast RGB EXPO · KF560C36BBE2A-16 · KF560C36BBE2A-16WP · 1x16GB · 16GB · 1x16GB · DDR5
- SKU 855 · RAM Desktop Kingston Fury Beast Black EXPO · KF560C36BBE-32 · KF560C36BBE2-32 · 1x32GB · 32GB · 1x32GB · DDR5

### Kingston • RAM • chỉ mục SKU 5

- SKU 861 · RAM Desktop Kingston Fury Beast RGB EXPO · KF560C36BBEA-32 · KF560C36BBE2A-32 · 1x32GB · 32GB · 1x32GB · DDR5
- SKU 862 · RAM Desktop Kingston · 1x16GB · 16GB · 1x16GB · DDR5
- SKU 863 · RAM Desktop Kingston Fury Beast · KF556C40BB-8 · 8GB · 1x 8GB · DDR5

### Kingston • SSD • chỉ mục SKU 1

- SKU 488, 971 · Ổ Cứng SSD KINGSTON SKC600 256GB 2.5 inch SATA III
- SKU 491, 1015 · Ổ Cứng SSD KINGSTON SKC600 512GB 2.5 inch SATA III
- SKU 495, 968 · Ổ Cứng SSD KINGSTON SNV3S 1TB
- SKU 496, 1020 · Ổ Cứng SSD KINGSTON KC3000 512GB

### Kingston • SSD • chỉ mục SKU 2

- SKU 497, 969 · Ổ Cứng SSD KINGSTON SNV3S 500GB
- SKU 499, 1028 · Ổ Cứng SSD KINGSTON KC3000 2048GB
- SKU 970 · Ổ Cứng SSD KINGSTON A400 480GB 2.5 inch SATA III
- SKU 1009 · Ổ Cứng SSD KINGSTON A400 240GB 2.5 inch SATA III

### Kingston • SSD • chỉ mục SKU 3

- SKU 1017 · Ổ Cứng SSD KINGSTON KC3000 1024GB
- SKU 1031 · Ổ Cứng SSD KINGSTON A400 960GB 2.5 inch SATA III
- SKU 1035 · Ổ cứng SSD Kingston SNV3S 2TB NVMe M.2 2280 PCIe Gen 4x4
- SKU 1040 · Ổ Cứng SSD KINGSTON KC3000 4096GB

### Kingston • SSD • chỉ mục SKU 4

- SKU 1056 · Ổ cứng SSD Kingston Fury Renegade G5 1TB
- SKU 1064 · Ổ cứng SSD Kingston SNVS 2TB NVMe M.2 2280 PCIe Gen 3 x 4
- SKU 1066 · Ổ Cứng SSD KINGSTON SKC600 1024GB 2.5 inch SATA III

### KIOXIA • SSD • chỉ mục SKU 1

- SKU 1032 · Ổ Cứng SSD KIOXIA Exceria Plus G3 1TB · LSD10Z001TG8
- SKU 1046 · Ổ Cứng SSD KIOXIA Exceria 480Gb 2.5 inch SATA III · LTC10Z480GG8

### KZ • Tai nghe • chỉ mục SKU 1

- SKU 1720 · Tai nghe có dây KZ EDX Pro - Màu Đen
- SKU 1723 · Tai nghe có dây KZ EDX Lite
- SKU 1727 · Tai nghe có dây KZ ZSN Pro - Màu Tím
- SKU 1747 · Tai nghe có dây KZ ZST X - Màu Tím

### Leadtek • Card đồ họa • chỉ mục SKU 1

- SKU 927 · Card màn hình Leadtek Nvidia RTX Pro 2000 Blackwell 16GB

### Lenovo • Màn hình • chỉ mục SKU 1

- SKU 1545 · Màn hình Lenovo Think Vision S24i-30 · 63DEKAR3WW

### Lexar • RAM • chỉ mục SKU 1

- SKU 461, 780 · RAM Desktop Lexar · LD5U16G56C46ST-BGS · 1x16GB · 16GB · 1x16GB · DDR5
- SKU 798 · RAM Desktop Lexar Thor · LD5U08G60C380V-RGS · 8GB · 1x8GB · DDR5
- SKU 801 · RAM Desktop Lexar · LD5U08G56C46ST-BGS · 8GB · 1x8GB · DDR5
- SKU 809 · Ram Desktop Lexar · LD4BU008G-R3200GSXG · 8GB · 1x8GB · DDR4
- SKU 813 · Ram Desktop Lexar · 8GB · 1x8GB · DDR4

### Lexar • RAM • chỉ mục SKU 2

- SKU 821 · Ram Desktop Lexar · LD4AU016G-B3200GSST · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 843 · Ram Desktop Lexar Thor · LD4BU016G-R3200GSXG · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 848 · Ram Desktop Lexar ARES RGB · LD5U16G64C32LA-RGS · 1x16GB · 16GB · 1x16GB · DDR5

### Lexar • SSD • chỉ mục SKU 1

- SKU 489, 1012 · Ổ Cứng SSD LEXAR NM620 256GB · LNM620X256G-RNNNG
- SKU 492, 972 · Ổ Cứng SSD LEXAR NS100 256GB 2.5 inch SATA III · LNS100-256RB
- SKU 498, 975 · Ổ Cứng SSD LEXAR NS100 512GB 2.5 inch SATA III · LNS100-512RB
- SKU 505, 1036 · Ổ Cứng SSD LEXAR NQ780 1TB · LNQ780X001T-RNNNG

### Lexar • SSD • chỉ mục SKU 2

- SKU 988 · Ổ Cứng SSD LEXAR NQ710 500GB · LNQ710X500G-RNNNG
- SKU 990 · Ổ cứng SSD Lexar NQ780 512GB · LNQ780X512G-RNNNG
- SKU 993 · Ổ cứng SSD Lexar NQ790 512GB M.2 2280 PCIe 4x4 · LNQ790X512G-RNNNG
- SKU 994 · Ổ cứng SSD Lexar NQ100 1TB 2.5 inch SATA III · LNQ100X001T-RNNNG

### Lexar • SSD • chỉ mục SKU 3

- SKU 1005 · Ổ cứng SSD Lexar NM790 512GB · LNM790X512G-RNNNG
- SKU 1021 · Ổ Cứng SSD LEXAR NM620 512GB · LNM620X512G-RNNNG
- SKU 1025 · Ổ Cứng SSD LEXAR LNM610 Pro 500GB · LNM610P500G-RNNNG
- SKU 1038 · Ổ Cứng SSD LEXAR NM710 500GB · LNM710X500G-RNNNG

### Lexar • SSD • chỉ mục SKU 4

- SKU 1043 · Ổ cứng SSD Lexar NQ790 2TB M.2 2280 PCIe 4.0x4 · LNQ790X002T-RNNNG
- SKU 1051 · Ổ Cứng SSD LEXAR NM710 1TB · LNM710X001T-RNNNG
- SKU 1054 · Ổ Cứng SSD LEXAR NQ790 500GB · LNQ790X500G-RNNNG
- SKU 1059 · Ổ Cứng SSD LEXAR NQ780 2TB · LNQ780X002T-RNNNG

### Lexar • SSD • chỉ mục SKU 5

- SKU 1060 · Ổ cứng SSD Lexar NM1090 Pro 2TB · LNM109P002T-RNNNG
- SKU 1063 · Ổ Cứng SSD LEXAR NS100 128GB 2.5 inch SATA III · LNS100-128RB

### LG • Màn hình • chỉ mục SKU 1

- SKU 1471 · Màn hình LG UltraGear G4 27G440A-B
- SKU 1477 · Màn hình LG 24U411A-B
- SKU 1488 · Màn Hình LG UltraGear 27GX790A
- SKU 1493 · Màn Hình LG 27U631A-B
- SKU 1495 · Màn hình LG OLED 32GS95UV-B
- SKU 1499 · Màn hình LG UltraWide 29U531A-W

### LG • Màn hình • chỉ mục SKU 2

- SKU 1505 · Màn hình LG 24U631A-B
- SKU 1514 · Màn hình LG UltraGear 34GX90SA-W
- SKU 1516 · Màn hình LG UltraGear 27G850A-B
- SKU 1520 · Màn hình LG 22U401A-B
- SKU 1523 · Màn hình LG UltraGear 32GX870A-B

### LG • Màn hình • chỉ mục SKU 3

- SKU 1554 · Màn hình LG UltraGear 45GX950A
- SKU 1566 · Màn hình LG UltraGear 27G610A-B

### Lian Li • Bộ nguồn • chỉ mục SKU 1

- SKU 1239 · Nguồn LIAN LI Edge series EG850 - 850W
- SKU 1249 · NguồnLIAN LI Edge series EG1000 - 1000W
- SKU 1250 · Nguồn LIAN LI Edge series EG1000 White - 1000W
- SKU 1253 · NguồnLIAN LI Edge series EG1300 - 1300W

### Lian Li • Bộ nguồn • chỉ mục SKU 2

- SKU 1256 · NguồnLIAN LI Edge series EG1300 White - 1300W

### Lian Li • Vỏ máy • chỉ mục SKU 1

- SKU 1281 · Vỏ case Lian Li O11 VISION Compact - Black
- SKU 1294 · Vỏ case Lian Li O11 VISION Compact - White

### Linktech • Vỏ máy • chỉ mục SKU 1

- SKU 529 · Vỏ Case Linktech Bahamut 4FA
- SKU 1315 · Vỏ Case Linktech BAHAMUT M 4F
- SKU 1364 · Vỏ Case Linktech Bahamut 4FA White

### Logitech • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1568 · Chuột Gaming không dây Logitech Pro X2 Superstrike
- SKU 1570 · Chuột không dây Logitech G Pro X3 Superstrike - Màu Đen
- SKU 1571 · Chuột không dây Logitech G Pro X3 Superstrike Magenta Eclipse
- SKU 1581 · Bàn phím Logitech G512 X 75 - Màu Đen
- SKU 1583 · Chuột không dây Logitech Pro X Superlight Black
- SKU 1590 · Chuột game Logitech G102 Gen2 Black

### Logitech • Bàn phím và chuột • chỉ mục SKU 2

- SKU 1593 · Chuột game không dây Logitech G304 Đen
- SKU 1594 · Bàn phím Logitech K120
- SKU 1595 · Chuột game Logitech G402 Hyperion Fury
- SKU 1596 · Bàn phím giả cơ Logitech G213 Prodigy RGB Gaming
- SKU 1597 · Chuột chơi game Logitech G703 Hero Lightspeed Wireless Gaming
- SKU 1598 · Chuột game Logitech G403 Hero
- SKU 1599 · Bộ bàn phím chuột không dây Logitech MK220 Wireless

### Logitech • Bàn phím và chuột • chỉ mục SKU 3

- SKU 1600 · Chuột Logitech B100 Black
- SKU 1601 · Bộ Bàn phím Chuột Logitech MK120
- SKU 1603 · Chuột game Logitech G502 Hero
- SKU 1604 · Chuột game Logitech G102 Gen2 White
- SKU 1605 · Chuột không dây Logitech M185 Wireless
- SKU 1606 · Bộ Bàn phím chuột Logitech MK200
- SKU 1607 · Bộ bàn phím chuột không dây Logitech MK240 Nano Wireless

### Logitech • Bàn phím và chuột • chỉ mục SKU 4

- SKU 1608 · Chuột không dây Logitech M331
- SKU 1610 · Chuột không dây Logitech B175 Optical Wireless
- SKU 1611 · Bộ bàn phím chuột không dây Logitech MK235 Wireless
- SKU 1614 · Bàn phím không dây Logitech K270 Wireless
- SKU 1619 · Chuột không dây Logitech M650 Signature Graphite
- SKU 1620 · Bộ bàn phím chuột không dây Logitech MK270/MK270R Wireless Desktop

### Logitech • Bàn phím và chuột • chỉ mục SKU 5

- SKU 1621 · Bàn phím cơ Logitech G512 Lightsync RGB Tactile
- SKU 1623 · Chuột game không dây Logitech G304 Trắng
- SKU 1626 · Chuột game Logitech G502X đen
- SKU 1628 · Chuột không dây Logitech M221 đen
- SKU 1629 · Bộ bàn phím chuột không dây Logitech MK295 màu đen
- SKU 1631 · Chuột không dây Logitech M331
- SKU 1632 · Chuột không dây Logitech MX Anywhere 3S Graphite

### Logitech • Bàn phím và chuột • chỉ mục SKU 6

- SKU 1633 · Bàn phím cơ Logitech G512 Lightsync RGB Clicky
- SKU 1637 · Bàn phím cơ Logitech G413 SE TKL Tactile sw
- SKU 1640 · Bàn phím cơ Logitech G413 SE Tactile sw
- SKU 1644 · Chuột không dây Logitech MX Anywhere 3S Pale Gray
- SKU 1645 · Bộ bàn phím + chuột không dây Logitech MK470
- SKU 1646 · Bàn phím Gaming không dây Logitech Pro X TKL Lightspeed Màu đen Tactile Switch _ 920-012137

### Logitech • Bàn phím và chuột • chỉ mục SKU 7

- SKU 1647 · Bàn phím không dây Logitech Pebble keys 2 K380s Màu Đen
- SKU 1648 · Chuột không dây Logitech M650L Signature Graphite
- SKU 1649 · Chuột Gaming không dây Logitech Pro X Superlight 2 Lightspeed White _ 910-006640
- SKU 1651 · Chuột không dây Logitech Pebble M350s Màu Đen
- SKU 1653 · Bàn phím không dây Logitech Pebble keys 2 K380s Màu Trắng

### Logitech • Bàn phím và chuột • chỉ mục SKU 8

- SKU 1654 · Chuột không dây Logitech MX Anywhere 3S Rose
- SKU 1655 · Chuột không dây Logitech M650 Signature Rose
- SKU 1656 · Bàn phím Gaming không dây Logitech Pro X TKL Lightspeed Màu Trắng Tactile Switch _ 920-012149
- SKU 1657 · Bàn phím không dây Logitech K580 Graphite
- SKU 1658 · Chuột không dây Logitech Pebble M350s Màu Hồng

### Logitech • Bàn phím và chuột • chỉ mục SKU 9

- SKU 1659 · Chuột không dây Logitech Pebble M350s Màu Trắng
- SKU 1660 · Bàn phím không dây Logitech Pebble keys 2 K380s Màu Hồng
- SKU 1661 · Chuột không dây Logitech M331
- SKU 1663 · Chuột không dây Logitech Lift Vertical Ergonomic Graphite
- SKU 1665 · Chuột không dây Logitech M650 Signature Off-white

### Logitech • Tai nghe • chỉ mục SKU 1

- SKU 1670 · Tai nghe chơi game không dây Logitech PRO X 2 LIGHTSPEED Black 981-001264
- SKU 1677 · Tai nghe Gaming Logitech G Pro X
- SKU 1678 · Tai nghe Logitech H150
- SKU 1679 · Tai nghe Logitech H110
- SKU 1680 · Tai nghe Logitech H111
- SKU 1681 · Tai nghe Logitech H340
- SKU 1682 · Tai nghe Gaming Logitech G733 LIGHTSPEED Wireless 7.1 RGB
- SKU 1683 · Tai nghe Logitech H390
- SKU 1685 · Tai nghe Gaming Logitech G733 LIGHTSPEED Wireless 7.1 RGB White

### Logitech • Tai nghe • chỉ mục SKU 2

- SKU 1689 · Tai nghe Logitech G333 Black
- SKU 1691 · Tai nghe Logitech H540
- SKU 1692 · Tai nghe không dây Logitech G535 Lightspeed wireless Black
- SKU 1694 · Tai nghe Logitech G333 White
- SKU 1695 · Tai nghe Gaming Logitech LIGHTSPEED G733 Wireless RGB Tím
- SKU 1698 · Tai nghe Logitech H570e
- SKU 1699 · Tai Nghe Logitech H151
- SKU 1702 · Tai nghe chơi game không dây Logitech PRO X 2 LIGHTSPEED White 981-001270

### Logitech • Tai nghe • chỉ mục SKU 3

- SKU 1706 · Tai nghe không dây Logitech Zone 300 Graphite
- SKU 1708 · Tai nghe không dây Logitech Zone Vibe 100
- SKU 1709 · Tai Nghe Logitech H390 Rose
- SKU 1712 · Tai Nghe Logitech H390 White
- SKU 1714 · Tai nghe không dây Logitech Zone Vibe 100
- SKU 1716 · Tai nghe Logitech Pro X SE Black
- SKU 1717 · Tai nghe không dây Logitech Zone 300 Rose

### Logitech • Tai nghe • chỉ mục SKU 4

- SKU 1724 · Tai nghe Logitech G321 Lightspeed - Màu Đen
- SKU 1728 · Tai nghe không dây Logitech G522 Lightspeed - White
- SKU 1731 · Tai nghe không dây Logitech G522 Lightspeed - Black

### MIK • Vỏ máy • chỉ mục SKU 1

- SKU 536, 1274 · Vỏ Case MIK MORAX 3FA BLACK
- SKU 538, 1277 · Vỏ Case MIK BARBATOS M BLACK
- SKU 1336 · Vỏ Case MIK H3 Black

### Montech • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1458 · Fan Case Tản Nhiệt MONTECH AX 140 PWM BLACK

### MSI • Bo mạch chủ • chỉ mục SKU 1

- SKU 694 · Mainboard MSI PRO B760M-E DDR4
- SKU 695 · Mainboard MSI PRO H610M-E DDR4
- SKU 698 · Mainboard MSI B760M GAMING PLUS WIFI DDR5
- SKU 699 · Mainboard MSI PRO B760M-P DDR4
- SKU 704 · Mainboard MSI B650M GAMING PLUS WIFI
- SKU 707 · Mainboard MSI B760M GAMING PLUS WIFI DDR4
- SKU 708 · Mainboard MSI Z790 GAMING PLUS WIFI DDR5
- SKU 720 · Mainboard MSI PRO H610M-S WIFI DDR4
- SKU 731 · Mainboard MSI MAG X870E TOMAHAWK WIFI
- SKU 732 · Mainboard MSI PRO H810M-E DDR5

### MSI • Bo mạch chủ • chỉ mục SKU 2

- SKU 733 · Mainboard MSI PRO A520M-S DDR4

### MSI • Card đồ họa • chỉ mục SKU 1

- SKU 481, 881 · Card màn hình MSI RTX 3060 VENTUS 2X OC 12 GB · 192-bit · 1x8-pin
- SKU 487, 888 · Card màn hình MSI RTX 3050 VENTUS 2X XS 8G OC
- SKU 887 · Card màn hình MSI RTX 3050 VENTUS 2X 6G OC
- SKU 891 · Card màn hình MSI RTX 5060 8G VENTUS 2X OC GDDR7
- SKU 894 · Card màn hình MSI RTX 5070 Ti 16GB VENTUS 3X OC
- SKU 897 · Card màn hình MSI RTX 5060 Ti 16G VENTUS 2X OC PLUS
- SKU 899 · Card màn hình MSI RTX 5070 12G VENTUS 2X OC

### MSI • Card đồ họa • chỉ mục SKU 2

- SKU 901 · Card màn hình MSI RTX 3050 VENTUS 2X E 6G OC
- SKU 903 · Card màn hình MSI RTX 5060 8G SHADOW OC 2X GDDR7
- SKU 905 · Card màn hình MSI RTX 5070 12G SHADOW 2X OC
- SKU 909 · Card màn hình MSI RTX 5070 12G GAMING TRIO OC
- SKU 912 · Card màn hình MSI RTX 5060 Ti 16G GAMING TRIO OC WHITE
- SKU 915 · Card màn hình MSI RTX 5060 Ti 8G VENTUS 2X OC PLUS
- SKU 922 · Card màn hình MSI RTX 5060 Ti 8G SHADOW 2X OC PLUS

### MSI • Card đồ họa • chỉ mục SKU 3

- SKU 929 · Card màn hình MSI RTX 5060 8G VENTUS 2X OC V1
- SKU 948 · Card màn hình MSI GeForce RTX 5060 Ti 16G SHADOW 2X OC PLUS
- SKU 962 · Card màn hình MSI RTX 3070 Ti SUPRIM 8G
- SKU 967 · Card màn hình MSI RTX 3080 Ti GAMING TRIO 12G
- SKU 1769 · Card màn hình MSI GeForce RTX 5070 12G VENTUS 2X OC
- SKU 1772 · Card màn hình MSI GeForce RTX 4070 SUPER 12G GAMING X SLIM
- SKU 1779 · Card màn hình MSI GeForce RTX 4080 SUPER 16G VENTUS 3X OC

### MSI • Bộ nguồn • chỉ mục SKU 1

- SKU 525, 1180 · Nguồn máy tính MSI MAG A500N-H 500W
- SKU 526, 1181 · Nguồn máy tính MSI MAG A650BNL - 650W
- SKU 1183 · Nguồn máy tính MSI MAG A550BNL 550W
- SKU 1188 · Nguồn máy tính MSI MAG A650BN 650W
- SKU 1201 · Nguồn máy tính MSI MAG A850GL PCIE5 850W
- SKU 1202 · Nguồn máy tính MSI MAG A750BN PCIE5 III 750W

### MSI • Bộ nguồn • chỉ mục SKU 2

- SKU 1205 · Nguồn máy tính MSI MAG A1000GL PCIE5 1000W
- SKU 1211 · Nguồn MSI PRO A1000PL PCIE5 - 1000W
- SKU 1218 · Nguồn MSI PRO A650BN - 650W

### MSI • Vỏ máy • chỉ mục SKU 1

- SKU 528 · Vỏ case MSI MEG MAESTRO 700L PZ
- SKU 542 · Vỏ case MSI MAG FORGE 320R AIRFLOW
- SKU 1276 · Vỏ case MSI MAG FORGE 120A AIRFLOW

### MSI • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 567, 1388 · Tản nhiệt khí MSI MAG COREFROZR AA13 Black
- SKU 1432 · Tản nhiệt nước AIO MSI MAG CORELIQUID D360 BLACK
- SKU 1467 · Tản nhiệt khí MSI MAG COREFROZR AA13 White

### MSI • Màn hình • chỉ mục SKU 1

- SKU 1476 · Màn hình MSI PRO MP242 E14A
- SKU 1508 · Màn hình MSI Pro MP275 E2
- SKU 1556 · Màn hình MSI PRO MP251 E14L

### Noctua • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 548, 1369 · Fan CPU Noctua NH-D15
- SKU 549, 1370 · Tản nhiệt khí NOCTUA NH-D15 Chromax Black
- SKU 558, 1379 · Fan CPU Noctua NH-U12A
- SKU 1418 · Tản nhiệt khí NOCTUA NH-U12A Chromax Black · NH-U12A-CH.BK
- SKU 1420 · Tản nhiệt khí Noctua NH-U12S Chromax Black
- SKU 1421 · Fan CPU Noctua NH-L12S
- SKU 1422 · Fan CPU Noctua NH-D15S
- SKU 1423 · Fan CPU Noctua NH-U12S
- SKU 1425 · Fan CPU Noctua NH-D15S Chromax Black

### Nvidia • Card đồ họa • chỉ mục SKU 1

- SKU 900 · Card màn hình NVIDIA RTX A400 4GB GDDR6
- SKU 902 · Card màn hình NVIDIA RTX A1000 8GB GDDR6
- SKU 941 · Card màn hình NVIDIA RTX 2000 ADA 16GB GDDR6 BULK
- SKU 944 · Card màn hình NVIDIA T1000 · 128-bit
- SKU 945 · Card màn hình NVIDIA T400
- SKU 946 · Card màn hình Nvidia T400 4GB
- SKU 950 · Card màn hình NVIDIA RTX A2000 12GB BULK

### Nvidia • Card đồ họa • chỉ mục SKU 2

- SKU 951 · Card màn hình NVIDIA T400 4GB GDDR6
- SKU 952 · VGA Card nVidia Quadro GV100 32GB HBM2
- SKU 953 · Card màn hình NVIDIA RTX A2000 6GB GDDR6
- SKU 954 · Card màn hình NVIDIA RTX A5000
- SKU 955 · Card màn hình NVIDIA RTX 6000 Ada Generation
- SKU 956 · Card màn hình NVIDIA T1000 8GB GDDR6
- SKU 957 · Card màn hình NVIDIA RTX A2000 12GB GDDR6
- SKU 958 · Card màn hình NVIDIA RTX 4000 SFF Ada Generation

### Nvidia • Card đồ họa • chỉ mục SKU 3

- SKU 959 · Card màn hình NVIDIA RTX A4500
- SKU 963 · Card màn hình NVIDIA RTX A5500
- SKU 1768 · Card màn hình NVIDIA RTX A2000 12GB GDDR6 Workstation

### OCPC • RAM • chỉ mục SKU 1

- SKU 799 · RAM Desktop OCPC XT II · MMX8GD432C16U · 8GB · 1x8GB · DDR4

### OCPC • SSD • chỉ mục SKU 1

- SKU 999 · Ổ cứng SSD OCPC XTL-200 SSD 512GB 2.5 icnh SATA III
- SKU 1001 · Ổ cứng SSD OCPC XTL-200 SSD 256GB 2.5 icnh SATA III
- SKU 1006 · Ổ cứng SSD OCPC MFL-200 512GB
- SKU 1007 · Ổ cứng SSD OCPC MFL-200 256GB

### Ocypus • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1448 · Tản nhiệt khí CPU OCYPUS Delta A40 SE BK ARGB

### Patriot • RAM • chỉ mục SKU 1

- SKU 856 · RAM Desktop Patriot Signature Premium · PSP416G32002H1 · 16GB · 1x 16GB · DDR4
- SKU 858 · RAM Desktop Patriot Signature Premium · PSP48G32002H1 · 8GB · 1x8GB · DDR4

### PCCOOLER • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1450 · Tản nhiệt khí PC COOLER RT620 Digital BK Black
- SKU 1451 · Tản nhiệt khí PC COOLER RT500 Digital BK Black
- SKU 1452 · Tản nhiệt khí PC COOLER PALADIN EX400 Black
- SKU 1453 · Tản nhiệt khí PC COOLER RZ700D Black
- SKU 1455 · Tản nhiệt khí PC COOLER RZ820 Black
- SKU 1456 · Tản nhiệt khí PC COOLER RZ620 Black
- SKU 1457 · Tản nhiệt khí PC COOLER RZ620 White
- SKU 1460 · Tản nhiệt khí PC COOLER RZ400 V2 WH White
- SKU 1461 · Tản nhiệt khí PC COOLER RZ820 White

### PCCOOLER • Tản nhiệt và quạt • chỉ mục SKU 2

- SKU 1463 · Tản nhiệt khí PC COOLER RT400 ARGB BK Black
- SKU 1466 · Tản nhiệt khí PC COOLER RZ400 V2 BK Black

### Phanteks • Vỏ máy • chỉ mục SKU 1

- SKU 1353 · Vỏ case Phanteks Evolv X2 Matrix

### Philips • Màn hình • chỉ mục SKU 1

- SKU 1547 · Màn hình Philips 24E1N1100D

### QDT • Màn hình • chỉ mục SKU 1

- SKU 1563 · Màn hình QDT QT22MF

### Rapoo • Tai nghe • chỉ mục SKU 1

- SKU 1686 · Tai nghe Rapoo H120
- SKU 1687 · Tai nghe có dây Rapoo H100 Đen
- SKU 1690 · Tai nghe gaming có dây Rapoo VH360 USB

### Razer • Bàn phím và chuột • chỉ mục SKU 1

- SKU 1572 · Bàn phím Razer Huntsman V3 Pro Tenkeyless 8KHz - Sentinels Edition · RZ03-05521700-R3M1
- SKU 1574 · Chuột Razer Viper V3 Pro - Counter-Strike 2 Edition
- SKU 1577 · Chuột Razer Viper V4 Pro · RZ01-05630100-R3A1
- SKU 1580 · Bàn phím Razer Huntsman V3 Pro Tenkeyless 8KHz - White Edition
- SKU 1584 · Chuột Razer Basilisk V3 Pro 35K - Phantom Green Edition
- SKU 1622 · Chuột Razer DeathAdder Essential Ergonomic đen · RZ01-03850100-R3M1

### Razer • Bàn phím và chuột • chỉ mục SKU 2

- SKU 1634 · Chuột Razer Basilisk V3 · RZ01-04000100-R3M1
- SKU 1643 · Chuột Razer DeathAdder Essential Ergonomic trắng · RZ01-03850200-R3M1
- SKU 1666 · Chuột game không dây Razer Basilisk V3 Pro Ergonomic Wireless · RZ01-04620100-R3A1

### Razer • Tai nghe • chỉ mục SKU 1

- SKU 1671 · Tai nghe Razer BlackShark V3 Pro - NiKo Edition · RZ04-05401200-R3M1
- SKU 1673 · Tai Nghe không dây Razer Barracuda X Chroma - White Edition · RZ04-05220200-R3M1
- SKU 1701 · Tai nghe Gaming có dây Razer Kraken V3 X - RZ04-03750300-R3M1
- SKU 1719 · Tai nghe Gaming Razer Kraken V4 X · RZ04-05180100-R3M1
- SKU 1721 · Tai nghe Razer Hammerhead V3 · RZ12-05590100-R3AC
- SKU 1726 · Tai Nghe không dây Razer Barracuda X Chroma · RZ04-05220100-R3M1

### Razer • Tai nghe • chỉ mục SKU 2

- SKU 1729 · Tai nghe Razer BlackShark V3 X HyperSpeed
- SKU 1732 · Tai nghe Razer Barracuda X Chroma - Phantom Green Edition
- SKU 1735 · Tai nghe Razer BlackShark V3
- SKU 1736 · Tai nghe Razer Hammerhead V3 - White Edition · RZ12-05590200-R3AC
- SKU 1738 · Tai nghe Razer BlackShark V3 Pro - Màu Đen
- SKU 1740 · Tai nghe Razer Barracuda X Chroma - Phantom White Edition
- SKU 1741 · Tai nghe Razer BlackShark V3 Pro - Màu Trắng

### Razer • Tai nghe • chỉ mục SKU 3

- SKU 1744 · Tai nghe Razer Blackshark V3 Pro - CounterStrike 2 Edition
- SKU 1755 · Tai nghe Razer BlackShark V2 X - Wired Gaming Headset - RZ04-03240100-R3M1
- SKU 1762 · Tai nghe Razer BlackShark V3 Pro 2XKO Edition · RZ04-05401100-R3M1
- SKU 1764 · Tai nghe Razer BlackShark V3 - Màu Trắng · RZ04-05410400-R3M1

### SAMA • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1392 · Tản nhiệt khí CPU SAMA X20 RGB - Black
- SKU 1464 · Tản nhiệt khí CPU SAMA X30 Black

### Samsung • SSD • chỉ mục SKU 1

- SKU 490, 1014 · Ổ Cứng SSD Samsung 870 EVO 1TB 2.5 inch SATA III · MZ-77E1T0BW
- SKU 494, 974 · Ổ Cứng SSD Samsung 990 Pro 1TB · MZ-V9P1T0BW
- SKU 500, 1030 · Ổ Cứng SSD Samsung 870 EVO 2TB 2.5 inch SATA III · MZ-77E2T0BW
- SKU 501, 976 · Ổ Cứng SSD Samsung 990 EVO Plus 1TB · MZ-V9S1T0BW

### Samsung • SSD • chỉ mục SKU 2

- SKU 985 · Ổ Cứng SSD Samsung 990 EVO Plus 4TB · MZ-V9S4T0BW
- SKU 1010 · Ổ Cứng SSD Samsung 870 EVO 500GB 2.5 inch SATA III · MZ-77E500BW
- SKU 1011 · Ổ Cứng SSD Samsung 980 500GB · MZ-V8V500BW
- SKU 1013 · Ổ Cứng SSD Samsung 870 EVO 250GB 2.5 inch SATA III · MZ-77E250BW

### Samsung • SSD • chỉ mục SKU 3

- SKU 1016 · Ổ Cứng SSD Samsung 980 250GB · MZ-V8V250BW
- SKU 1024 · Ổ Cứng SSD Samsung 990 Pro 2TB · MZ-V9P2T0BW
- SKU 1037 · Ổ Cứng SSD Samsung 870 EVO 4TB 2.5 inch SATA III · MZ-77E4T0BW
- SKU 1039 · Ổ Cứng SSD Samsung 990 Pro with Heatsink 1TB · MZ-V9P1T0CW

### Samsung • SSD • chỉ mục SKU 4

- SKU 1042 · Ổ Cứng SSD Samsung 990 Pro with Heatsink 4TB · MZ-V9P4T0CW
- SKU 1048 · Ổ Cứng SSD Samsung 990 EVO Plus 2TB · MZ-V9S2T0BW

### Samsung • Màn hình • chỉ mục SKU 1

- SKU 1468 · Màn hình Samsung Odyssey G5 G53F LS27FG530EEXXV
- SKU 1470 · Màn hình Samsung Odyssey G5 G50SF LS27FG502SEXXV
- SKU 1482 · Màn hình Samsung LC34G55TWWEXXV
- SKU 1484 · Màn hình Samsung ViewFinity S8 LS27B800PXEXXV
- SKU 1486 · Màn hình Samsung ViewFinity LS32B800PXEXXV

### Samsung • Màn hình • chỉ mục SKU 2

- SKU 1492 · Màn hình Samsung LS24D300GAEXXV
- SKU 1494 · Màn hình Samsung S3 S32GF LS24F320GAEXXV
- SKU 1501 · Màn hình Samsung LS27D300GAEXXV
- SKU 1507 · Màn hình Samsung S3 S32GF LS27F320GAEXXV
- SKU 1513 · Màn hình Samsung Odyssey G8 LS34DG850SEXXV

### Samsung • Màn hình • chỉ mục SKU 3

- SKU 1524 · Màn hình thông minh Samsung M7 LS32FM701UEXXV
- SKU 1525 · Màn hình Samsung Odyssey 3D G90XF LS27FG900XEXXV
- SKU 1531 · Màn hình Samsung Odyssey G6 G60SF LS27FG602SEXXV
- SKU 1532 · Màn hình Samsung Odyssey OLED G8 G81SF LS27FG812SEXXV
- SKU 1533 · Màn hình thông minh Samsung M70D LS43FM702UEXXV

### Samsung • Màn hình • chỉ mục SKU 4

- SKU 1544 · Màn hình Samsung Odyssey OLED G8 LS34BG850SEXXV
- SKU 1561 · Màn hình Samsung Odyssey G9 G91F LS49FG912EEXXV

### Sapphire • Card đồ họa • chỉ mục SKU 1

- SKU 908 · Card màn hình SAPPHIRE NITRO+ RX 9070 XT GAMING OC 16GB
- SKU 910 · Card màn hình SAPPHIRE PURE RX 9070 XT GAMING OC 16GB
- SKU 949 · Card màn hình SAPPHIRE PULSE RX 9060 XT GAMING OC 8GB
- SKU 1777 · Card màn hình SAPPHIRE NITRO+ AMD Radeon RX 7900 XTX 24GB GDDR6

### Seagate • HDD • chỉ mục SKU 1

- SKU 1069 · Ổ Cứng HDD SEAGATE Barracuda 2TB · ST2000DM008
- SKU 1070 · Ổ Cứng HDD SEAGATE Barracuda 4TB · ST4000DM004
- SKU 1071 · Ổ Cứng HDD SEAGATE SkyHawk AI 8TB · ST8000VE001
- SKU 1073 · Ổ Cứng HDD SEAGATE IronWolf 4TB · ST4000VN006

### Seagate • HDD • chỉ mục SKU 2

- SKU 1074 · Ổ Cứng HDD SEAGATE SkyHawk 1TB · ST1000VX013
- SKU 1075 · Ổ Cứng HDD SEAGATE SkyHawk 2TB · ST2000VX017
- SKU 1076 · Ổ Cứng HDD SEAGATE IronWolf 2TB · ST2000VN003
- SKU 1077 · Ổ Cứng HDD SEAGATE Ironwolf Pro 16TB · ST16000NT001

### Seagate • HDD • chỉ mục SKU 3

- SKU 1080 · Ổ Cứng HDD SEAGATE Skyhawk 6TB · ST6000VX009
- SKU 1086 · Ổ Cứng HDD SEAGATE IronWolf 8TB · ST8000VN004
- SKU 1088 · Ổ Cứng HDD SEAGATE SkyHawk AI 10TB · ST10000VE001
- SKU 1091 · Ổ Cứng HDD SEAGATE BarraCuda 1TB · ST1000DM014

### Seagate • HDD • chỉ mục SKU 4

- SKU 1092 · Ổ Cứng HDD SEAGATE SkyHawk 4TB · ST4000VX016
- SKU 1093 · Ổ Cứng HDD SEAGATE IronWolf 10TB · ST10000VN000
- SKU 1094 · Ổ Cứng HDD SEAGATE SkyHawk AI 20TB · ST20000VE003
- SKU 1096 · Ổ Cứng HDD SEAGATE Ironwolf Pro 10TB · ST10000NT001

### Seagate • HDD • chỉ mục SKU 5

- SKU 1097 · Ổ Cứng HDD SEAGATE Ironwolf Pro 20TB · ST20000NT001
- SKU 1111 · Ổ Cứng HDD SEAGATE IronWolf 12TB · ST12000VN0008
- SKU 1112 · Ổ cứng HDD Seagate Ironwolf Pro 14TB · ST14000NE0008
- SKU 1115 · Ổ Cứng HDD SEAGATE FireCuda 4TB · ST4000DX005

### Seagate • HDD • chỉ mục SKU 6

- SKU 1132 · Ổ cứng HDD Seagate SkyHawk 8TB · ST8000VX009
- SKU 1135 · Ổ Cứng HDD SEAGATE IronWolf 6TB · ST6000VN006
- SKU 1136 · Ổ Cứng HDD SEAGATE Ironwolf Pro 8TB · ST8000NT001
- SKU 1137 · Ổ Cứng HDD SEAGATE Ironwolf Pro 6TB · ST6000NT001

### Seagate • HDD • chỉ mục SKU 7

- SKU 1138 · Ổ Cứng HDD SEAGATE Ironwolf Pro 12TB · ST12000NT001
- SKU 1141 · Ổ cứng HDD Seagate SkyHawk 6TB · ST6000VX008
- SKU 1142 · Ổ cứng HDD Seagate Exos 24TB · ST24000NM002H
- SKU 1143 · Ổ cứng HDD Seagate SkyHawk AI 10TB · ST10000VX000
- SKU 1144 · Ổ cứng HDD Seagate Exos 16TB · ST16000NM000J

### Seagate • HDD • chỉ mục SKU 8

- SKU 1145 · Ổ cứng HDD Seagate Exos 8TB · ST8000NM017B
- SKU 1146 · Ổ cứng HDD Seagate Exos 4TB · ST4000NM002A
- SKU 1147 · Ổ cứng HDD Seagate Exos 20TB · ST20000NM007D
- SKU 1149 · Ổ cứng HDD Seagate Exos 22TB · ST22000NM001E
- SKU 1151 · Ổ cứng HDD Seagate Exos 6TB · ST6000NM019B
- SKU 1152 · Ổ cứng HDD Seagate Exos 18TB · ST18000NM000J
- SKU 1165 · Ổ Cứng HDD Seagate SkyHawk 4TB · ST4000VX015

### Segotep • Bộ nguồn • chỉ mục SKU 1

- SKU 1252 · Nguồn SEGOTEP PM850W · SG-950
- SKU 1257 · Nguồn SEGOTEP SG-D600A-U5
- SKU 1263 · Nguồn SEGOTEP SG-1350G · GM1250W

### Silicon Power • SSD • chỉ mục SKU 1

- SKU 1067 · Ổ cứng SSD SILICON POWER S56 480GB SATA3 6Gb/s 2.5 inch

### Simorchip • RAM • chỉ mục SKU 1

- SKU 791 · RAM Desktop Simorchip · CR3200XNX1-8G · 1x8GB · DDR4

### Simorchip • Card đồ họa • chỉ mục SKU 1

- SKU 917 · Card màn hình Simorchip GTX 1660S 6GB DDR6

### Sony • Tai nghe • chỉ mục SKU 1

- SKU 1734 · Tai nghe không dây Sony WH-CH520
- SKU 1739 · Tai nghe không dây Sony WH-CH520
- SKU 1749 · Tai nghe không dây Sony WF-C510

### SoundPEATS • Tai nghe • chỉ mục SKU 1

- SKU 1760 · Tai nghe bluetooth SoundPEATS H3

### Synology • HDD • chỉ mục SKU 1

- SKU 1078 · Ổ cứng HDD Synology Plus HAT3310 16TB
- SKU 1079 · Ổ cứng HDD Synology Plus HAT3300 6TB
- SKU 1098 · Ổ cứng HDD Synology Plus HAT3300 4TB
- SKU 1099 · Ổ cứng HDD Synology Plus HAT3310 12TB
- SKU 1161 · Ổ cứng HDD Synology Plus HAT5300 12TB

### TEAMGROUP • RAM • chỉ mục SKU 1

- SKU 455, 776 · Ram Desktop TeamGroup Elite · TED416G3200C22BK · TED416G3200C2201 · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 462, 781 · RAM Desktop TEAMGROUP DELTA RGB White · TF4D48G3200HC16F01 · 8GB · 1x8GB · DDR4
- SKU 463, 782 · RAM Desktop TEAMGROUP VULCAN Z Grey · TLZGD48G3200HC16F01 · 8GB · 1x8GB · DDR4
- SKU 789 · RAM Desktop TEAMGROUP ELITE Plus · TPD416G3200HC2201 · 1x16GB · 16GB · 1x16GB · DDR4

### TEAMGROUP • RAM • chỉ mục SKU 2

- SKU 793 · RAM Desktop TEAMGROUP ELITE Plus · TPD48G3200HC2201 · 8GB · 1x8GB · DDR4
- SKU 819 · RAM Desktop TEAMGROUP VULCAN Z Red · TLZRD416G3200HC16F01 · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 825 · RAM Desktop TEAMGROUP VULCAN Z Red · TLZRD48G3200HC16F01 · 8GB · 1x8GB · DDR4
- SKU 828 · RAM Desktop TEAMGROUP DELTA RGB · TF3D48G3200HC16F01 · 8GB · 1x8GB · DDR4
- SKU 829 · RAM Desktop TEAMGROUP DELTA RGB Back · 1x16GB · 16GB · 1x16GB · DDR5

### TEAMGROUP • RAM • chỉ mục SKU 3

- SKU 830 · RAM Desktop TEAMGROUP ELITE · TED48G3200C22BK · 8GB · 1x8GB · DDR4
- SKU 831 · RAM Desktop TEAMGROUP DELTA RGB White · TF4D416G3200HC16F01 · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 833 · RAM Desktop TEAMGROUP DELTA RGB · TF3D416G3200HC16F01 · 1x16GB · 16GB · 1x16GB · DDR4
- SKU 835 · RAM Desktop TeamGroup VULCAN Black · 1x16GB · 16GB · 1x16GB · DDR5

### TEAMGROUP • SSD • chỉ mục SKU 1

- SKU 502, 977 · Ổ Cứng SSD TeamGroup MP33 512GB · TM8FP6512G0C101
- SKU 503, 978 · Ổ Cứng SSD TeamGroup CX2 512GB 2.5 inch SATA III · T253X6512G0C101
- SKU 983 · Ổ Cứng SSD TeamGroup VULCAN Z 512GB 2.5 inch SATA III · T253TZ512G0C101
- SKU 984 · Ổ Cứng SSD TeamGroup VULCAN Z 256GB 2.5 inch SATA III · T253TZ256G0C101

### TEAMGROUP • SSD • chỉ mục SKU 2

- SKU 1000 · Ổ Cứng SSD TeamGroup G50 512GB · TM8FFE512G0C129
- SKU 1034 · Ổ Cứng SSD TeamGroup MP33 256GB · TM8FP6256G0C101

### Thermalright • Bộ nguồn • chỉ mục SKU 1

- SKU 1251 · Nguồn THERMALRIGHT TR-SGFX 850 - 850W
- SKU 1254 · Nguồn THERMALRIGHT TR-SGFX 650 - 650W
- SKU 1259 · Nguồn THERMALRIGHT TR-SGFX 650W - 650W
- SKU 1265 · Nguồn THERMALRIGHT TR-SGFX 850W - 850W

### Thermalright • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1410 · Tản nhiệt khí Thermalright Peerless Assassin 120 SE
- SKU 1424 · Tản nhiệt khí Thermalright Peerless Assassin 120 SE ARGB
- SKU 1426 · Tản nhiệt khí Thermalright Peerless Assassin 120 SE White ARGB
- SKU 1444 · Tản nhiệt khí THERMALRIGHT Phantom Spirit 120 SE

### Thermaltake • Bộ nguồn • chỉ mục SKU 1

- SKU 1247 · Nguồn Thermaltake TOUGHPOWER GT 850W
- SKU 1267 · Nguồn Thermaltake TOUGHPOWER GT 1200W

### Thermaltake • Vỏ máy • chỉ mục SKU 1

- SKU 1361 · Case Thermaltake The Tower 600 Gravel Sand Edition
- SKU 1363 · Vỏ Case THERMALTAKE CAPO X Dual System

### Thermaltake • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1398 · Tản nhiệt khí CPU THERMALTAKE Wair CPU Cooler

### Toshiba • HDD • chỉ mục SKU 1

- SKU 1163 · Ổ Cứng HDD Toshiba P300 2TB Red

### Transcend • SSD • chỉ mục SKU 1

- SKU 989 · Ổ Cứng SSD Transcend 115S 500GB · TS500GMTE115S
- SKU 992 · Ổ Cứng SSD Transcend 112S 512GB · TS512GMTE112S
- SKU 1002 · Ổ Cứng SSD Transcend 115S 250GB · TS250GMTE115S
- SKU 1061 · Ổ Cứng SSD Transcend MTE255S 1TB · TS1TMTE255S

### Transcend • SSD • chỉ mục SKU 2

- SKU 1062 · Ổ Cứng SSD Transcend MTE255S 2TB · TS2TMTE255S

### TRYX • Vỏ máy • chỉ mục SKU 1

- SKU 530, 1268 · Vỏ Case TRYX LUCA L70 WHITE

### ViewSonic • Màn hình • chỉ mục SKU 1

- SKU 1489 · Màn hình ViewSonic VA2708-2K-MHD
- SKU 1490 · Màn hình ViewSonic VA220-H
- SKU 1502 · Màn hình ViewSonic VA2708-4K-MHD
- SKU 1503 · Màn hình cảm ứng ViewSonic TD2423
- SKU 1510 · Màn hình Viewsonic VA2432-H-2
- SKU 1511 · Màn hình ViewSonic VA2732A-H

### ViewSonic • Màn hình • chỉ mục SKU 2

- SKU 1515 · Màn hình ViewSonic VA240A-H
- SKU 1528 · Màn hình di động ViewSonic VA1655-3
- SKU 1529 · Màn hình ViewSonic TD1630-3
- SKU 1530 · Màn hình ViewSonic VX3418C-2K
- SKU 1536 · Màn hình ViewSonic VG3820C
- SKU 1539 · Màn hình di động ViewSonic TD1655

### ViewSonic • Màn hình • chỉ mục SKU 3

- SKU 1540 · Màn hình ViewSonic VA2215-H
- SKU 1541 · Màn hình ViewSonic VX2479A-HD-Pro
- SKU 1555 · Màn hình ViewSonic VX3480-2K-PRO

### VITRA • Vỏ máy • chỉ mục SKU 1

- SKU 1271 · Vỏ Case VITRA CERES V305-G 3FRGB BLACK
- SKU 1287 · Vỏ Case VITRA ATLANTIS X6 Lite Black
- SKU 1295 · Vỏ Case VITRA TITAN R220 AIR Black
- SKU 1307 · Vỏ Case VITRA Cruise Ax5 Black RGB
- SKU 1359 · Vỏ Case VITRA PANORAMA II BLACK
- SKU 1360 · Vỏ Case VITRA Cruise VX6 Black RGB

### VSP • RAM • chỉ mục SKU 1

- SKU 775 · Ram Desktop VSP · 1x16GB · DDR4 · 16GB · 1x16GB
- SKU 785 · RAM Desktop VSP · DD04-8GDDR40173 · 8GB · 1x 8GB · DDR4
- SKU 802 · RAM Desktop VSP · DD04-8GNDDR0188 · 8GB · 1x 8GB · DDR4
- SKU 806 · RAM Desktop VSP · DD05-16GDDR50173 · 16GB · 1x 16GB · DDR5

### VSP • SSD • chỉ mục SKU 1

- SKU 995 · Ổ Cứng SSD VSP-256G 256GB 2.5 inch SATA III

### VSP • Bộ nguồn • chỉ mục SKU 1

- SKU 1230 · Nguồn VSP Master Vision ATX-750W
- SKU 1234 · Nguồn VSP Delta P450W
- SKU 1237 · Nguồn VSP Delta P350W
- SKU 1255 · Nguồn VSP TEREX VXP850TGD v2 - 850W

### VSP • Màn hình • chỉ mục SKU 1

- SKU 1564 · Màn hình di động cảm ứng VSP VP1560FST1

### WD • SSD • chỉ mục SKU 1

- SKU 506, 980 · Ổ Cứng SSD WD SN7100 Black 1TB · WDS100T4X0E
- SKU 982 · Ổ Cứng SSD WD SN7100 Black 500GB · WDS500G4X0E
- SKU 991 · Ổ Cứng SSD WD SN5100 Blue 500GB · WDS500G5B0E
- SKU 1022 · Ổ Cứng SSD WD Blue 500GB 2.5 inch SATA III · WDS500G3B0A

### WD • SSD • chỉ mục SKU 2

- SKU 1027 · Ổ Cứng SSD WD SA510 Blue 1TB 2.5 inch SATA III · WDS100T3B0A
- SKU 1029 · Ổ Cứng SSD WD Green 1TB 2.5 inch SATA III · WDS100T3G0A

### WD • HDD • chỉ mục SKU 1

- SKU 1068 · Ổ cứng HDD WD Ultrastar DC HA340 8TB · WUS721208BLE6L4
- SKU 1072 · Ổ Cứng HDD WD 2TB Purple
- SKU 1081 · Ổ Cứng HDD WD Purple 8TB
- SKU 1082 · Ổ cứng HDD WD 12TB Red Plus · WD120EFGX
- SKU 1083 · Ổ Cứng HDD WD 1TB Blue

### WD • HDD • chỉ mục SKU 2

- SKU 1084 · Ổ Cứng HDD WD 4TB Red Plus
- SKU 1085 · Ổ Cứng HDD WD 2TB Blue
- SKU 1087 · Ổ Cứng HDD WD 2TB Blue
- SKU 1089 · Ổ Cứng HDD WD 4TB Purple
- SKU 1090 · Ổ cứng HDD WD Gold · WD2005FBYZ

### WD • HDD • chỉ mục SKU 3

- SKU 1095 · Ổ cứng WD Ultrastar DC HC330 · WUS721010ALE6L4
- SKU 1104 · Ổ Cứng HDD WD Purple 1TB
- SKU 1105 · Ổ Cứng HDD WD 2TB Black · WD2003FZEX
- SKU 1106 · HDD WD Gold · WD4003FRYZ
- SKU 1107 · HDD WD Gold · WD6003FRYZ

### WD • HDD • chỉ mục SKU 4

- SKU 1108 · HDD WD Gold · WD102KRYZ
- SKU 1109 · HDD WD Gold · WD8004FRYZ
- SKU 1110 · Ổ cứng HDD WD Gold · WD1005FBYZ
- SKU 1113 · Ổ Cứng HDD WD Purple Pro 8TB · WD8001PURP
- SKU 1114 · Ổ Cứng HDD WD Purple Pro 18TB · WD181PURP

### WD • HDD • chỉ mục SKU 5

- SKU 1116 · Ổ Cứng HDD WD 4TB Red Plus
- SKU 1117 · Ổ Cứng HDD WD 6TB Black · WD6004FZBX
- SKU 1118 · Ổ Cứng HDD WD Purple 6TB
- SKU 1119 · Ổ Cứng HDD WD 6TB Blue
- SKU 1120 · Ổ Cứng HDD WD Purple 1TB

### WD • HDD • chỉ mục SKU 6

- SKU 1121 · HDD Western Digital Ultrastar DC HC550 · WUH721816ALE6L4
- SKU 1122 · Ổ Cứng HDD WD 6TB Red Plus
- SKU 1123 · Ổ Cứng HDD WD Purple Pro 22TB · WD221PURP
- SKU 1124 · Ổ Cứng HDD WD 2TB Red Plus

### WD • HDD • chỉ mục SKU 7

- SKU 1125 · HDD WD Enterprise Ultrastar DC HC310 4TB / 7200 · HUS726T4TALA6L4
- SKU 1126 · HDD WD Gold · WD141KRYZ
- SKU 1127 · HDD WD Gold · WD121KRYZ
- SKU 1128 · HDD Western Digital Ultrastar DC HC320 8TB · HUS728T8TALE6L4
- SKU 1129 · HDD Western Digital Ultrastar DC HC310 6TB · HUS726T6TALE6L4

### WD • HDD • chỉ mục SKU 8

- SKU 1130 · Ổ cứng HDD WD Enterprise Ultrastar DC HC520 12TB/3.5inch/7200rpm/Sata/256MB - HUH721212ALE604
- SKU 1131 · Ổ cứng HDD WD Enterprise Ultrastar DC HA210 2TB/3.5inch/7200rpm/Sata/128MB - HUS722T2TALA604
- SKU 1133 · Ổ Cứng HDD WD Purple Pro 10TB · WD102PURP
- SKU 1134 · Ổ cứng HDD WD Enterprise Ultrastar DC HC530 14TB/3.5inch/7200rpm/Sata/512MB - WUH721414ALE6L4

### WD • HDD • chỉ mục SKU 9

- SKU 1139 · Ổ Cứng HDD WD 8TB Red Plus
- SKU 1140 · Ổ Cứng HDD WD 4TB Black · WD4006FZBX
- SKU 1148 · Ổ cứng HDD WD 10TB Red Plus · WD100EFGX
- SKU 1150 · HDD WD Ultrastar 20TB HC560 · WUH722020ALE6L4
- SKU 1158 · Ổ cứng HDD WD 14TB Red Plus · WD140EFGX

### WD • HDD • chỉ mục SKU 10

- SKU 1162 · Ổ Cứng HDD WD 4TB Blue
- SKU 1164 · Ổ Cứng HDD WD 4TB Purple
- SKU 1166 · Ổ Cứng HDD WD Ultrastar HA340 4TB · WUS721204BLE6L4
- SKU 1167 · Ổ cứng HDD WD Ultrastar DC HA340 12TB · WUS721212BLE6L4

### Xigmatek • Bộ nguồn • chỉ mục SKU 1

- SKU 1221 · Nguồn Xigmatek X-POWER III 650 - 600W EN45990
- SKU 1222 · Nguồn Xigmatek X-POWER III 350 - 250W EN49608
- SKU 1224 · Nguồn Xigmatek X-POWER III 550 - 500W EN45983

### Xigmatek • Vỏ máy • chỉ mục SKU 1

- SKU 537 · Vỏ case XIGMATEK Anubis Pro 4FX
- SKU 540 · Vỏ case XIGMATEK VIEW II 3F Black
- SKU 545, 1285 · Vỏ case XIGMATEK OSIRIS Pro 4FX
- SKU 1316 · Vỏ case XIGMATEK Star 3F
- SKU 1320 · Vỏ case XIGMATEK Amun 3F
- SKU 1337 · Vỏ case XIGMATEK CLOUD DGT
- SKU 1340 · Vỏ case XIGMATEK Amun Arctic 3F
- SKU 1356 · Vỏ case XIGMATEK OCEAN II DGT

### Xigmatek • Vỏ máy • chỉ mục SKU 2

- SKU 1362 · Vỏ case XIGMATEK MOON ML DGT 3AF Arctic

### XTIA • Vỏ máy • chỉ mục SKU 1

- SKU 1297 · Vỏ Case XTIA Xproto-ATX V2
- SKU 1299 · Vỏ Case XTIA XPROTO-Mini
- SKU 1300 · Vỏ Case XTIA Xproto-N V2
- SKU 1301 · Vỏ Case XTIA Xproto-L V2

### Zalman • Tản nhiệt và quạt • chỉ mục SKU 1

- SKU 1368 · Tản nhiệt khí CPU ZALMAN Turbo ZET5 - Black
- SKU 1434 · Tản nhiệt khí CPU ZALMAN Turbo ZET5 - White
- SKU 1443 · Tản nhiệt khí CPU ZALMAN CNPS9X ECO DS
- SKU 1454 · Tản nhiệt khí CPU ZALMAN CNPS14X DUO BLACK

### PRO BUSINESS • Vỏ máy • chỉ mục SKU 1

- SKU 532, 1269 · Vỏ Case máy tính PRO BUSINESS
- SKU 543, 1283 · Vỏ Case máy tính PRO BUSINESS V3 - Trắng
- SKU 1308 · Vỏ case máy tính PRO BUSINESS V9
- SKU 1309 · Vỏ case máy tính PRO BUSINESS V10
