# Kiểm kê thông số linh kiện Build PC ngày 29/11/2026

Đã đọc 1.380 SKU đang hoạt động trong 12 danh mục. Tại thời điểm kiểm kê, cả 1.380 SKU có giá dương và tồn kho. [Bảng kiểm kê theo SKU](./kiem-ke-thong-so-linh-kien-2026-11-29.csv) ghi các trường chuẩn còn trống, socket mà bộ chọn nhận diện được, nguồn đối chiếu theo model nếu có và tình trạng dữ liệu BIOS.

Một trường chuẩn trống có thể được bộ chọn nhận diện bằng tên sản phẩm hoặc trường thay thế. Trường đã có giá trị cũng cần đối chiếu nguồn trước khi dùng làm điều kiện bắt buộc. Báo cáo kiểm tra độ phủ của dữ liệu, chỉ xác nhận độc lập những mục có nguồn hãng ghi rõ.

| Danh mục | SKU | Khoảng trống cần xử lý |
|---|---:|---|
| CPU | 126 | 10 thiếu trường socket chuẩn, 6 thiếu công suất |
| Bo mạch chủ | 120 | 23 thiếu trường socket chuẩn, 20 thiếu số khe RAM, 119 thiếu số màn hình đồng thời, 118 thiếu số HDMI, 120 thiếu BIOS đã ghi nhận trong kho |
| RAM | 120 | 20 thiếu trường dung lượng và số thanh |
| GPU | 134 | 30 thiếu chiều dài hoặc đầu cấp nguồn trong trường chuẩn, 121 chưa có nguồn đối chiếu đúng model trong bộ chọn. Dung lượng đồ họa hiện thường được đọc từ tên |
| SSD | 120 | 20 thiếu trường dung lượng, 100 thiếu trường loại ổ chuẩn |
| HDD | 100 | 100 thiếu trường loại ổ chuẩn |
| Nguồn | 120 | 113 chưa có bảng thông số hãng theo model trong bộ chọn để kiểm tra số đầu cấp GPU |
| Vỏ | 120 | 20 thiếu trường khoảng trống GPU, 100 thiếu trường kích thước bo chuẩn |
| Tản nhiệt | 120 | 101 thiếu trường socket chuẩn, 4 thiếu chiều cao. Chỉ kiểm tra kích thước radiator khi linh kiện là tản nước |
| Màn hình | 100 | 100 thiếu trường độ phân giải và tần số quét chuẩn |
| Bàn phím, chuột | 100 | Đã kiểm kê SKU. Bộ chọn Build PC chưa có quy tắc tương thích phần cứng cho nhóm này |
| Tai nghe | 100 | Đã kiểm kê SKU. Bộ chọn Build PC chưa có quy tắc tương thích phần cứng cho nhóm này |

## BIOS cho cặp CPU và bo mạch

BIOS tối thiểu do hãng công bố là thuộc tính của **cặp model CPU và bo mạch**, có thể phụ thuộc mã CPU hoặc revision. BIOS đang có trên bo phải lấy từ phiên bản ghi nhận của chiếc bo hoặc lô đã kiểm tra. Nếu một SKU gồm nhiều lô, một bản ghi chung chỉ có giá trị xác nhận khi kho có căn cứ cho tất cả bo có thể được cấp. Tem ASRock cho biết phiên bản xuất xưởng. Màn hình UEFI cho biết phiên bản đang cài. [Hướng dẫn xác định phiên bản BIOS của ASRock](https://www.asrock.com/support/index.asp?Cat=FindBIOS)

| CPU trên ASRock B550M Pro4 | BIOS tối thiểu | Nguồn hãng |
|---|---|---|
| Ryzen 7 5700G | P1.80 | [ASRock 5700G](https://www.asrock.com/support/cpu.asp?s=AM4&u=664) |
| Ryzen 5 5600G | P1.80 | [ASRock 5600G](https://www.asrock.com/support/cpu.asp?s=AM4&u=663) |
| Ryzen 5 5600X | P1.20 cho hai mã được đối chiếu | [ASRock B0](https://www.asrock.com/support/cpu.asp?s=AM4&u=654), [ASRock B2](https://www.asrock.com/support/cpu.asp?s=AM4&u=677) |
| Ryzen 5 5500 | P2.30 | [ASRock 5500](https://www.asrock.com/support/cpu.asp?s=AM4&u=684) |
| Ryzen 7 5700X | P2.30 | [ASRock 5700X](https://www.asrock.com/support/cpu.asp?s=AM4&u=694) |
| Ryzen 5 5600GT | P3.20 | [ASRock 5600GT](https://www.asrock.com/support/cpu.asp?s=AM4&u=743) |
| Ryzen 5 5500GT | P3.20 | [ASRock 5500GT](https://www.asrock.com/support/cpu.asp?s=AM4&u=744) |
| Ryzen 5 4600G | Mọi phiên bản | [ASRock 4600G](https://www.asrock.com/support/cpu.asp?s=AM4&u=642) |

Tám yêu cầu BIOS trên đã vào bộ chọn. Với ASRock B760M-HDV/M.2 D4, đã bổ sung socket LGA1700, hai khe DDR4 và ba cổng hình gồm một HDMI. Mức BIOS theo từng CPU của bo này vẫn cần đối chiếu bảng hỗ trợ. [Thông số ASRock B760M-HDV/M.2 D4](https://www.asrock.com/mb/Intel/B760M-HDVM.2%20D4/)

Khi hãng công bố mức BIOS tối thiểu mà kho chưa có phiên bản của bo thực tế, giao diện chỉ rõ cần đối chiếu ở khâu kỹ thuật. Khi không có mức tối thiểu của đúng cặp trong danh mục, giao diện ghi rõ danh mục còn thiếu dữ liệu. Phiên bản dưới mức yêu cầu tiếp tục bị chặn. Trường hợp hãng hỗ trợ từ mọi phiên bản được xác nhận ngay.

## Kết quả điền dữ liệu sau kiểm kê

Đã ghi thêm 102 thông số đối chiếu từ hãng, 998 thông số đọc từ tên SKU và 2.161 mục ghi nguồn hoặc trạng thái vào MySQL. Tổng số SKU được xử lý là 1.380. Các thông số đã có dữ liệu được giữ theo bản ghi hiện hành. RTX A5000 và ASUS PRIME H610M-F WIFI D4 được bổ sung vào bộ thông số theo đúng model. [Datasheet RTX A5000](https://www.nvidia.com/content/dam/en-zz/Solutions/products/workstations/nvidia-rtx-a5000-datasheet.pdf) · [Tài liệu ASUS PRIME H610M-F WIFI D4](https://dlcdnets.asus.com/pub/ASUS/mb/LGA1700/PRIME_H610M-F_WIFI_D4/E25670_PRIME_H610M-F_WIFI_D4_EM_WEB.pdf)

Có 1.184 trường cần đối chiếu thêm, gồm cả trường nguồn tài liệu hãng. Trạng thái chờ được ghi riêng để bộ kiểm tra tương thích vẫn nhận biết dữ liệu kỹ thuật chưa đủ. BIOS trên hàng thực tế chỉ được điền khi có thông tin kiểm hàng. Lượt xem trước sau khi ghi trả về 0 mục mới. [Kết quả theo SKU](./ket-qua-dien-thong-so-linh-kien-2026-11-29.csv)
