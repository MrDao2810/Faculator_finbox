# Lộ trình phát triển Faculator Finbox (từ 14/12/2026)

Thay cho lộ trình 8 đợt của 07/12/2026 (tóm tắt ở `TASK.md`). Kể từ đó đã xong: bộ mẫu số thật, gỡ `StatTile` và
lối "Tìm mã khác", 10 lỗi sheet "Issue Faculator" (177–191), CSV nạp đúng cột, XIRR giữ bảng và chia sẻ bảng.

Ký hiệu: **[QĐ]** cần chủ dự án quyết trước; **[Code]** làm được ngay khi duyệt; ước lượng theo ngày làm việc.

## Hiện trạng

- Code v0.1 đủ: 111 công thức, biểu đồ nhiều dạng, chuỗi FR-15 (17 công thức nhận số), bài tập 473 câu, FAQ ít
  nhất 3 câu mỗi công thức, Danh mục nhiều lô, xuất PDF song ngữ, chế độ EN.
- Chặn v0.1 còn lại: **bình duyệt 111 phần diễn giải** (nội dung, không phải code).
- Cổng đỏ: `npm run size` (trang chi tiết khoảng 199 tới 309 kB, cổng 200 kB từ 14/12/2026, trước là 180 kB).
- Nhiều mục "chờ xác nhận" trong `TASK.md` chưa được chủ dự án đóng.

## Giai đoạn A: Đóng vòng việc dở (2–3 ngày), ưu tiên 1

1. [QĐ] Chủ dự án duyệt các mục "chờ xác nhận" trong `TASK.md` (sheet 177–191, lô mua, XIRR, CSV, lịch trả nợ,
   Treynor/R19). Claude gom thành một bảng kiểm (mục · link màn · thao tác thử) để duyệt một lượt.
2. [Code] Build trên bản sao, chạy `verify:static`, `check:chrome`, `size` cho cây hiện tại (lần cuối 07/12).
3. [Code] Kiểm Chrome còn nợ: Ghi đè chuỗi sống qua đi về, bảng dòng tiền XIRR khi F5 trong lượt có `?ma=`.
4. [QĐ] Lô mua: cột "Ngày mua" ghi "N lô" hay giữ ngày sớm nhất; có sửa số riêng một lô không.

## Giai đoạn B: Gỡ chặn v0.1 về nội dung (1–2 tuần, song song với C)

1. [QĐ] Bình duyệt 111 diễn giải (4 mục FR-03) và 755 chuỗi EN của hướng dẫn. Đề xuất: Claude xuất bảng duyệt
   (Google Sheets) theo 17 nhóm công thức, mỗi dòng: công thức · mục · VI · EN · cột "OK / sửa". Chủ dự án duyệt
   từng nhóm, Claude sửa theo phản hồi, các cổng `*-rules.test.ts` giữ hình thức.
2. [QĐ] REVIEW-3 còn chờ (R1, R2, R9, R13, R17; T2 VaR nội suy hay Hull, T4–T6, T9, T10). Mỗi mục đổi số kéo
   theo ví dụ, Thay số, bài tập, FAQ, và chạy lại qua `runFormula`.
3. [QĐ] Khớp ví dụ, bài tập, Thay số của 11 công thức nhận số trong chuỗi với số mặc định của chuỗi.
4. [Code] Sửa bảng SRS mục 3.8 (94/13/107 thành 98/13/111) ở tài liệu ngoài repo, khi chủ dự án gửi file.

## Giai đoạn C: Hiệu năng, đưa `size` về xanh (3–5 ngày)

1. **Xong 14/12/2026:** (a) tách 7 renderer theo loại hình bằng `next/dynamic` (`src/ui/charts/renderers.tsx`). Trang
   đường quét giảm 8,9 kB, trang chờ chuỗi giảm tới 14,1 kB (`pe` 244,4 thành 235,5; `wacc` 268,5 thành 259,6). Hướng (b)
   chưa cần xét tới khi làm xong mục 2 và 3.
2. **Xong 14/12/2026:** chuỗi 250 phiên của ví dụ nạp bằng `import()` khi bấm "Sử dụng dữ liệu mẫu"
   (`src/core/formulas/chuoi-vi-du.ts`). 35 trang chuỗi giảm 12 kB (`ema-n-phien` 240,4 thành 228,6), các trang chi tiết
   khác tăng khoảng 0,5 kB (phần nạp).
3. **Bỏ 14/12/2026 (chủ dự án chốt):** khối tĩnh Ví dụ, FAQ, Giải thích thành server component. Đo bằng source map
   trên `pe`: phần bỏ được chỉ khoảng 14 kB thô, 4 tới 5 kB nén (`nut.ts` vẫn phải ở lại vì dải thay số dùng). Cả ba
   khối đổi VI/EN ngay trên màn và có trạng thái thu gọn, nên phải tách từng mẩu chữ thành phần tử client, chuyển việc
   dựng lên `page.tsx` và viết lại các test quét 111 màn. Tốn công, rủi ro lệch HTML tĩnh, mà không trang nào xuống
   dưới 200 kB.
4. **Xong 14/12/2026:** cửa kiểm của `npm run size` nâng từ 180 lên 200 kB, bằng ngân sách NFR-PER-04. Lệnh vẫn đỏ:
   trang chi tiết 201,9 tới 261,6 kB (`pe` 237,5; `wacc` và `gia-tri-noi-tai-fcff` 261,6), `/danh-muc/` 188,2 kB.
5. [QĐ] Muốn `size` xanh thật: giảm phần dùng chung trên mọi trang chi tiết (React và router, từ điển tiếng Việt
   khoảng 31 kB, `FormulaDetail` khoảng 32 kB). Đợt riêng, lớn hơn C.1 tới C.3.

Kiểm: `size`, `verify:static` (thêm assertion chunk), `scripts/perf-probe.mjs`, `check:chrome`.

## Giai đoạn D: Kiểm thử còn thiếu (1 tuần)

1. [Code] Pha 1 lớp L1: tính tay độc lập 111 công thức (bộ tham chiếu viết riêng, không gọi `calc`).
2. [Code] Pha 2: ma trận giao diện 111 công thức × {360, 390, 768, 1024, 1440} × 2 palette × 2 ngôn ngữ; đo tràn
   ngang, chữ bị cắt, chữ có dấu ở EN.
3. [Code] Thêm assertion `check:chrome` cho các luật đang chỉ đo tay: popup vành khuyên, chú giải dưới biểu đồ,
   mũi tên sắp xếp Danh mục, nút quay lại về đúng thẻ, ô số đơn ở mobile.
4. [QĐ] Kiểm truy cập tự động (axe-core chạy trong `check:chrome` trên khoảng 10 trang tiêu biểu); cần duyệt vì
   thêm dependency dev.
5. [QĐ] Thử máy thật iPhone và Android: xuất PDF (Safari canvas, app màn hình chính), giữ localStorage.

## Giai đoạn E: Phát hành v0.1 (2–3 ngày)

1. [QĐ] Chốt tên miền production trước (đổi origin là mất dữ liệu người dùng).
2. [Code] Cloudflare Pages: `_headers` (CSP chỉ `dcs.finbox.vn`), `_redirects`, service worker v6, `sitemap`.
3. [Code] Chạy đủ chuỗi CI; thêm `check:chrome` vào CI nếu runner có Chrome.
4. [Code] Trang "Có gì mới" ngắn (changelog tĩnh) cho người dùng đầu tiên.

## Giai đoạn F: Tính năng mới sau v0.1 (đề xuất, mỗi mục cần duyệt phạm vi)

Xếp theo giá trị trên chi phí. Mọi mục giữ nguyên "không máy chủ, không thêm origin".

1. **Sao lưu và khôi phục dữ liệu** (xuất, nhập một file JSON: danh mục, mã chờ, phép tính đã lưu). Cách duy nhất
   cứu dữ liệu khi trình duyệt xoá kho hoặc đổi máy. Nút đặt ở màn Danh mục (Cài đặt đang ẩn). 2–3 ngày.
2. **So sánh kịch bản**: lưu hai bộ số của cùng một công thức và xem cạnh nhau (kết quả, chênh lệch, hai đường
   trên cùng biểu đồ). Dựa trên `SavedCalc` sẵn có. 3–4 ngày.
3. **Chạy một công thức cho cả danh mục**: chọn công thức (P/E, ROE, Beta…) và xem bảng kết quả theo từng mã
   đang nắm giữ, dùng `presetFromSnapshot()`. Nạp nhóm công thức trễ để không đội JS của `/danh-muc/`. 4–5 ngày.
4. **Lộ trình học**: xếp 111 công thức thành chuỗi bài theo độ khó và cạnh `dependsOn`, đánh dấu bài đã làm (đọc
   `ffb.quiz.v1` sẵn có). 3 ngày.
5. **Cập nhật bộ mẫu định kỳ**: chạy `gen:preset-bars` theo lịch (GitHub Actions có mạng) và mở PR tự động. [QĐ]
   vì đổi số mẫu làm lệch các ví dụ đang tham chiếu.

**Gác lại (chủ dự án, 14/12/2026):** bật lại Cài đặt (quá ít chức năng, chưa cần; `SETTINGS_ENABLED` giữ `false`) và
đăng nhập Finbox lấy watchlist (chưa cần; 7 câu cần chốt vẫn ở `TASK.md`). Không làm cho tới khi chủ dự án mở lại.

## Giai đoạn G: Nội dung và nợ kỹ thuật (làm xen kẽ)

- Bài tập: 205 câu chưa có tiếng Anh; 47 công thức chưa có câu điền số; `beta` và `chuoi-phien-giam-dai-nhat`
  chưa có câu điền số có nguồn.
- FAQ: thay dần 209 câu tự soạn bằng câu thật có nguồn (ưu tiên Việt Nam).
- Dọn: `SliderInput` và CSS thanh trượt không còn nơi dùng; lưới ảo `/du-lieu/` (Tab, Ctrl+F không tới dòng chưa
  dựng); số kiểu "1.00M" và ngày `20260102` khi nạp CSV.
- Rút gọn `CLAUDE.md`: tách lịch sử quyết định sang `docs/decisions/`, giữ luật đang hiệu lực.

## Thứ tự đề xuất

A → (B song song C) → D → E (phát hành v0.1) → F theo thứ tự 1, 2, 3, 4, 5. G làm xen kẽ.

## Kiểm chứng chung mỗi đợt

- `npm run check` xanh.
- Build trên bản sao khi dev giữ :3000, rồi `verify:static`, `size`, `check:chrome`.
- Mỗi số đổi chạy lại qua `runFormula`; mỗi đoạn chữ đổi qua các cổng `*-rules.test.ts`.
- Ghi `TASK.md`; đề xuất commit Conventional Commits tối đa 50 ký tự, không tự commit.
