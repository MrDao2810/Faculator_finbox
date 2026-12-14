# Bảng kiểm giai đoạn A: các mục "chờ xác nhận" (14/12/2026)

Gom các mục đang chờ chủ dự án xác nhận trong `TASK.md`, từ 16/11/2026 tới nay, thành một lượt thử. Mục cũ hơn đã
được làm tiếp nhiều đợt nên coi như đã nhận. Mở trang bằng `npm run dev` (`http://localhost:3000`). Ghi vào cột cuối:
**OK**, hoặc mô tả lỗi để Claude sửa.

Khổ màn: **PC** = cửa sổ từ 1024px; **ĐT** = điện thoại hoặc DevTools 390px. Không ghi là thử khổ nào cũng được.

## 1. Màn chi tiết công thức: số và kết quả

| #   | Mục (ngày)                                    | Trang                                                                 | Thao tác thử                                        | Mong đợi                                                                              | Kết |
| --- | --------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------- | --- |
| 1   | Nạp mã: ô mã không cấp về số mặc định (08/12) | `/cong-thuc/loi-nhuan-rong/`                                          | Gõ 5000 vào Khối lượng, rồi Nạp mẫu, chọn FPT       | Khối lượng về số mặc định, bị khoá, dòng phụ "dữ liệu mẫu"                            |     |
| 2   | Câu đỏ khi số vi phạm điều kiện (18/11)       | `/cong-thuc/diem-hoa-von/`                                            | Gõ 1222 vào Giá bán                                 | Dưới ô: "Giá bán phải lớn hơn Biến phí một sản phẩm."; thẻ Kết quả báo lỗi            |     |
| 3   | Bỏ thanh trượt, mọi ô là ô số (16/11)         | `/cong-thuc/tra-gop-goc-deu/`                                         | Gõ 150 vào Lãi suất                                 | Không còn thanh kéo; dưới ô "Số liệu lớn nhất là 100."; kết quả giữ số cũ             |     |
| 4   | Ô số không nhận số âm (16/11)                 | `/cong-thuc/lai-kep/`                                                 | Gõ `-1000` vào Số tiền gốc, thử cả dán `-1000`      | Dấu trừ bị chặn, dòng đỏ "Số liệu không được âm."; kết quả không âm                   |     |
| 5   | Kết quả quá dài không vỡ thẻ (25/11)          | `/cong-thuc/lai-kep/`                                                 | Gốc 100 tỷ, 50%/năm, 100 năm; xem ở PC và ĐT        | Số dài nằm gọn trong thẻ Kết quả                                                      |     |
| 6   | Rút trước hạn theo số ngày thực gửi (25/11)   | `/cong-thuc/rut-truoc-han/`                                           | Gõ 45 vào "Số ngày đã gửi (d)"                      | Ô nhận số ngày (không còn số tháng); kết quả đổi theo                                 |     |
| 7   | Ví dụ Treynor và tổng lợi suất (07/12)        | `/cong-thuc/ty-so-treynor/`, `/tong-loi-suat-tai-dau-tu/`             | Đọc khối Ví dụ thực tế                              | Treynor 5,98 %/năm (beta 1 của VN-Index); tổng lợi suất 188,20%                       |     |
| 8   | Chuỗi FCFF theo số StockAnalysis (30/11)      | `/cong-thuc/fcff/`, `fcfe`, `gia-tri-noi-tai-fcff`, `bien-an-toan`    | Đọc Ví dụ thực tế của bốn trang                     | FCFF 5.239,7 · FCFE 10.848,56 · nội tại 61.396,04 ₫ · biên an toàn −18,41%            |     |
| 9   | Phí lưu ký 1,61 tháng (30/11, 09/12, 11/12)   | `/cong-thuc/phi-luu-ky/`, `gia-hoa-von`, `loi-suat-quy-nam-theo-ngay` | Đọc ví dụ, FAQ                                      | Phí 434,7 ₫; hoà vốn 63.152,67 ₫; quy năm 185,40%; không còn "2 tháng"                |     |
| 10  | XIRR có hai nghiệm (30/11)                    | `/cong-thuc/xirr/`                                                    | Ba dòng cách nhau một năm: −100 · +230 · −132       | Kết quả 10%, dưới có câu vàng nghiêng nói còn nghiệm 20%                              |     |
| 11  | Ghi chú chuỗi ở chế độ Cơ bản (11/12)         | `/cong-thuc/mo-hinh-gordon/`, chế độ Cơ bản                           | Xem dưới khối Số liệu                               | Dòng "Ở chế độ Nâng cao, ô … lấy từ kết quả của …, nên kết quả có thể khác số ở đây." |     |
| 12  | Nối thật các ô "Xem công thức" (25/11)        | `/cong-thuc/pe/`, chế độ Nâng cao                                     | Xem ô EPS                                           | EPS nhận số từ EPS cơ bản, có dòng nguồn dưới ô; Ghi đè được                          |     |
| 13  | Giữ số trong một chuỗi (25/11)                | `/cong-thuc/wacc/`, Nâng cao                                          | "Mở màn riêng" của bước CAPM, sửa số, quay lại WACC | Số vừa sửa vẫn còn ở cả hai màn; vào lại từ danh sách thì về mặc định                 |     |

## 2. Màn chi tiết: lưu, mở lại, chia sẻ, xuất file

| #   | Mục (ngày)                                  | Trang                               | Thao tác thử                                                          | Mong đợi                                                                   | Kết |
| --- | ------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------- | --- |
| 14  | XIRR giữ bảng khi F5 (09/12)                | `/cong-thuc/xirr/`                  | Điền hai dòng, nhấn F5; rồi ra danh sách và vào lại                   | Sau F5 bảng còn nguyên; vào lại từ danh sách thì bảng trống                |     |
| 15  | XIRR chia sẻ mang bảng (08/12)              | `/cong-thuc/xirr/`                  | Điền hai dòng, bấm Chia sẻ, dán link vào tab mới                      | Tab mới mở đúng bảng đó                                                    |     |
| 16  | XIRR lưu khi bảng điền dở (07/12, 10/12)    | `/cong-thuc/xirr/`                  | Bảng trống: thử Lưu. Điền một dòng: thử Lưu                           | Bảng trống thì nút khoá; đã điền thì lưu được                              |     |
| 17  | Lưu được khi đã nạp mã, kể cả lỗi (25/11)   | `/cong-thuc/beta/`                  | Nạp mẫu một mã (kết quả có thể lỗi vì 10 phiên), bấm Lưu              | Lưu được                                                                   |     |
| 18  | Mở lại phép tính đã lưu đủ dữ liệu (25/11)  | `/cong-thuc/xirr/`, `/sma-n-phien/` | Lưu (XIRR hai dòng; SMA sau "Xem ví dụ minh hoạ"), mở lại từ Danh mục | Bảng dòng tiền, chuỗi giá còn nguyên, kết quả như lúc lưu                  |     |
| 19  | Export ra PDF ngay, có vòng xoay (17–18/11) | `/cong-thuc/pe/`                    | Bấm Export ở PC và ĐT                                                 | Không mở sheet; vòng xoay thay biểu tượng khoảng nửa giây; file PDF tải về |     |
| 20  | PDF theo ngôn ngữ, có bảng nguồn (11/12)    | `/cong-thuc/pe/`, chế độ EN         | Nạp FPT, bấm Export                                                   | File tiếng Anh; có bảng "Data sources" ghi mã, tên doanh nghiệp, ngày      |     |
| 21  | PDF chụp đúng biểu đồ đang xem (17/11)      | `/cong-thuc/sma-n-phien/`           | "Xem ví dụ minh hoạ", chọn dạng Nến, Export                           | File có tên hình in đậm, hình Nến và chú giải                              |     |
| 22  | PDF trên máy thật                           | iPhone và Android                   | Bấm Export (cả trong app thêm vào màn hình chính)                     | File PDF tải về hoặc mở hộp chia sẻ, đọc được, copy chữ không lỗi          |     |

## 3. Màn chi tiết: giao diện

| #   | Mục (ngày)                                | Trang                              | Thao tác thử                                                                   | Mong đợi                                                                | Kết |
| --- | ----------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | --- |
| 23  | Hình công thức không cụt đỉnh (16/11)     | `/cong-thuc/ty-suat-co-tuc/`       | Nhìn chữ D ở tử số, ở PC và ĐT                                                 | Đủ nét trên và dưới                                                     |     |
| 24  | Ô thẻ gộp: viền 1px, ô thấp (16/11)       | `/cong-thuc/roe/`, PC              | Bấm vào một ô                                                                  | Viền focus mỏng, ô thấp hơn trước                                       |     |
| 25  | Popup ký hiệu không nói ba lần (10/12)    | `/cong-thuc/tra-gop-goc-deu/`      | Rê chuột vào `n` và `i` trên hình công thức                                    | Nghĩa ngắn; phép tính chỉ ở phần bước                                   |     |
| 26  | Biểu đồ đường bỏ vùng gạch chéo (17/11)   | `/cong-thuc/ema-n-phien/`          | "Xem ví dụ minh hoạ", xem dạng Đường và Nến                                    | Trục bắt đầu từ phiên tính được, không còn mảng gạch chéo               |     |
| 27  | Điểm rời hiện thành chấm (30/11, G11)     | `/cong-thuc/gui-quay-vong/`        | Xem theo "Tổng thời gian", dạng Đường                                          | Mỗi mức tính được là một chấm                                           |     |
| 28  | Trục số nguyên (30/11, G12)               | `/cong-thuc/sut-giam-sau-nhat/`    | "Xem ví dụ minh hoạ", Xem theo "Số phiên gần nhất đưa vào tính", rê trên đường | Mọi mức là số phiên nguyên, không có "31,5 phiên"                       |     |
| 29  | Biểu đồ không lặp câu Kết quả (30/11, G3) | `/cong-thuc/rsi-wilder/`           | Mở trang, chưa nạp chuỗi                                                       | Khung biểu đồ báo thiếu chuỗi, không chép lại câu của thẻ Kết quả       |     |
| 30  | Trục mở màn của EPS cơ bản (30/11, G13)   | `/cong-thuc/eps-co-ban/`, Nâng cao | Mở trang                                                                       | Biểu đồ mở theo Lợi nhuận sau thuế, không theo Cổ tức ưu đãi            |     |
| 31  | Tấm "Chọn mã cổ phiếu" (25–26/11)         | `/cong-thuc/pe/`, PC               | Bấm Nạp mẫu                                                                    | Mã đạt điều kiện lên trước; dòng gọn, mã và tên cùng hàng, nút Chọn cân |     |
| 32  | Nút "Xem thêm N biến" (24–25/11)          | `/cong-thuc/wacc/`, ĐT             | Cuộn tới Bảng biến                                                             | Nút gọn, dạt mép phải                                                   |     |
| 33  | FAQ ít nhất 3 câu (18/11)                 | `/cong-thuc/ty-so-sortino/`        | Cuộn tới "Câu hỏi thường gặp"                                                  | Có ít nhất 3 câu, đều có trả lời                                        |     |
| 34  | Bài tập: độ dài phương án (16/11)         | `/cong-thuc/pe/`                   | Làm bài tập                                                                    | Đáp án đúng không phải lúc nào cũng dài nhất                            |     |
| 35  | Câu P/E với EPS âm (10/12)                | `/cong-thuc/pe/`                   | Làm tới câu EPS âm, xem lời giải                                               | Không còn chữ "MEANINGLESS"                                             |     |

## 4. Danh sách, bảng dữ liệu, Danh mục

| #   | Mục (ngày)                               | Trang                                         | Thao tác thử                                             | Mong đợi                                                        | Kết |
| --- | ---------------------------------------- | --------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------- | --- |
| 36  | Thẻ ghi tên nhóm ngắn (24/11)            | `/cong-thuc/`                                 | Chọn chip "Kỹ thuật"                                     | Thẻ ghi "Kỹ thuật", khớp chip                                   |     |
| 37  | Chỉ "Sử dụng" mới đưa bảng vào (26/11)   | `/cong-thuc/sma-n-phien/` → "Mở bảng dữ liệu" | Nạp một mã ở bảng, KHÔNG bấm Sử dụng, quay lại công thức | Công thức giữ chuỗi cũ                                          |     |
| 38  | Báo ngay dưới ô sai (26/11)              | Popup "Bảng dữ liệu"                          | Gõ giá cao thấp hơn giá thấp, để trống ô bắt buộc        | Câu báo hiện ngay dưới ô đó, không đợi xong bảng                |     |
| 39  | Ngày thiếu năm (10/12)                   | Popup "Bảng dữ liệu"                          | Gõ "15/07" vào ô Ngày                                    | Ô báo "thiếu năm", nút Nạp khoá                                 |     |
| 40  | CSV nạp đúng cột (09/12)                 | `/du-lieu/` hoặc popup                        | Tải file CSV của Investing hoặc VNDirect                 | Mỗi cột vào đúng chỗ (số "1.00M" và ngày `20260102` chưa xử lý) |     |
| 41  | Popup nổi từ 1024px (30/11, G10)         | Popup "Bảng dữ liệu", cửa sổ 800px            | Mở popup                                                 | Dạng tấm đáy như các tấm khác ở khổ này                         |     |
| 42  | Bảng tối: cột khối lượng một màu (16/11) | `/du-lieu/`, chế độ Tối                       | Nạp mẫu, xem biểu đồ                                     | Cột khối lượng xanh dương nhạt, khớp ô chú thích                |     |
| 43  | Nhiều lô mua cho một mã (07/12)          | `/danh-muc/`                                  | Thêm FPT hai lần với ngày, giá khác nhau; bấm dòng FPT   | Một dòng FPT; hộp Sửa liệt kê hai lô, mỗi lô có X               |     |
| 44  | Không lặp câu "chưa có mã" (30/11, G4)   | `/danh-muc/`, danh mục trống                  | Mở màn                                                   | Câu lý do chỉ in một lần trong thẻ tổng                         |     |

## 5. Câu cần chủ dự án quyết (không phải thử)

1. **Lô mua, cột "Ngày mua"** của mã nhiều lô: giữ ngày sớm nhất (hiện tại), hay ghi "N lô"?
2. **Sửa số của riêng một lô**: giữ cách hiện tại (bỏ lô rồi thêm lại), hay thêm nút sửa từng lô?

Các quyết định về nội dung (REVIEW-3, VaR, khớp ví dụ chuỗi) để ở giai đoạn B của `docs/ROADMAP.md`.
