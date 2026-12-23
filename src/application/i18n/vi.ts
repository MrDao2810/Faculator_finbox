/**
 * Tầng APPLICATION — từ điển tiếng Việt (gói WBS 1.4.1).
 *
 * Tiếng Việt là ngôn ngữ gốc: mọi key đều phải có ở đây, và `MessageKey` sinh ra từ chính
 * object này nên thêm key mà quên viết bản Việt là hỏng lúc typecheck.
 *
 * FR-21 (chuyển VI/EN) xếp ở v1.0. Đợt này chỉ dựng khung, chưa dịch.
 */

import { DISCLAIMER_VI } from '@/core/disclaimer';

export const vi = {
  /* Tên đầy đủ — dùng cho tiêu đề tài liệu trong `layout.tsx`, không hiện trên thanh trên. */
  'app.name': 'Faculator Finbox',
  /* Tên gọn hiện cạnh logo trên thanh trên — bản thiết kế chỉ ghi "Faculator". */
  'app.brand': 'Faculator',

  /*
   * Điều hướng — ba mục. `nav.home` ("Trang chủ") đã BỎ ngày 15/09/2026: trang chủ gộp vào màn
   * Công thức, nên mục ấy không còn màn nào để trỏ tới — xem docblock `NAV_ITEMS`.
   *
   * `nav.settings` KHÔNG còn là mục nav từ 28/10/2026 (Cài đặt rời thanh nav): nó là tên của icon
   * bánh răng trên thanh trên (`SettingsLink`, `aria-label` + `title`) — tên ĐÍCH của link, giữ
   * nguyên chữ của mục cũ.
   */
  'nav.primary': 'Điều hướng chính',
  'nav.skipToContent': 'Bỏ qua điều hướng, tới nội dung',
  'nav.formulas': 'Công thức',
  'nav.portfolio': 'Danh mục',
  'nav.settings': 'Cài đặt',
  'nav.about': 'Về chúng tôi',
  /* Nhãn ngắn của riêng thanh tab dưới — lý do hình học ghi ở `NavItem.shortLabelKey`. */
  'nav.aboutShort': 'Giới thiệu',
  /*
   * Nhãn nút quay lại của các màn trong. CỐ Ý khác `nav.formulas`: màn chi tiết đã có tiêu đề
   * khối "Công thức" cho phần biểu thức, nên dùng lại đúng chữ ấy cho nút quay lại là hai thứ
   * khác nhau mang cùng một tên trên cùng một màn — người dùng lẫn trình đọc màn hình đều rối.
   */
  'nav.backToList': 'Danh sách công thức',
  /** Nhãn nút quay lại khi `/du-lieu/` biết mình được mở từ đúng công thức nào (tham số `from`). */
  'nav.backToFormula': 'Quay lại công thức',

  // Chế độ hiển thị — FR-09
  'mode.label': 'Chế độ hiển thị',
  'mode.basic': 'Cơ bản',
  'mode.advanced': 'Nâng cao',

  // Bảng màu giao diện
  'theme.label': 'Giao diện',
  'theme.light': 'Sáng',
  'theme.dark': 'Tối',
  /* Nhãn cho nút icon trên thanh trên: icon nói đang ở đâu, hai câu này nói bấm vào thì gì xảy
     ra — cùng cách `lang.switchTo*` làm cho nút ngôn ngữ. */
  'theme.switchToDark': 'Chuyển sang giao diện tối',
  'theme.switchToLight': 'Chuyển sang giao diện sáng',

  // Ngôn ngữ — FR-21
  'lang.vi': 'VI',
  'lang.en': 'EN',
  /* Nhãn cho trình đọc màn hình: nút là công tắc hai chiều, chữ trên nút chỉ ghi mã ngôn ngữ. */
  'lang.switchToEn': 'Chuyển sang tiếng Anh',
  'lang.switchToVi': 'Chuyển sang tiếng Việt',

  /*
   * Nhãn cho trình đọc màn hình của nút thoát mọi sheet (`BottomSheet`). Hai chữ này từng gõ
   * thẳng trong primitive, nên ở EN trình đọc màn hình vẫn đọc "Đóng" — đo 15/10/2026.
   */
  'sheet.close': 'Đóng',
  /* `sheet.back` ("Quay lại") gỡ 07/12/2026 cùng dạng nút ‹ của `BottomSheet`. */

  // Trạng thái mạng — FR-23
  'offline.title': 'Hoạt động ngoại tuyến',
  'offline.detail': 'Mất kết nối mạng. Mọi phép tính vẫn chạy vì máy tính nằm ngay trên máy bạn.',

  // Miễn trừ trách nhiệm — FR-24, không được cắt ở bất kỳ bản nào.
  // Đọc lại từ hằng số ở tầng Domain để dải miễn trừ trên màn và câu đính vào file xuất
  // không bao giờ lệch nhau (xem src/core/disclaimer.ts).
  'disclaimer.text': DISCLAIMER_VI,

  // Tìm kiếm — FR-19, NFR-USA-03
  'search.label': 'Tìm công thức',
  /*
   * Ví dụ trong watermark viết CÓ DẤU.
   *
   * Bản trước cố tình viết "dinh gia" không dấu để quảng cáo NFR-USA-03. Chủ dự án đọc ra thành
   * lỗi chính tả chứ không ra thông điệp, nên nó không làm được việc mình sinh ra để làm — mà
   * watermark cũng không phải chỗ giải thích: nó biến mất ngay khi người dùng gõ ký tự đầu tiên.
   *
   * `search.hint` — câu "Gõ không dấu vẫn ra đúng: “dinh gia” ra “Định giá”…" từng đứng dưới ô và
   * trong hai khối rỗng — đã BỎ HẲN theo yêu cầu chủ dự án: nó giải thích một tính năng người dùng
   * không cần biết mới dùng được, cứ gõ là ra. Khả năng bỏ dấu nằm ở `normalizeVi()` tầng Domain,
   * không phụ thuộc câu chữ nào cả.
   */
  /*
   * 'Tên công thức, ví dụ P/E hay định giá' → 'Công thức' (19/10/2026). Chủ dự án khoanh chữ mờ của ô
   * tìm màn Công thức và yêu cầu đổi thành đúng chữ này. EN theo: 'Formula'.
   */
  'search.placeholder': 'Công thức',
  'search.clear': 'Xoá ô tìm kiếm',

  // Màn tìm kiếm WF-09 — gói 3.1.3
  'search.recent.title': 'Tìm gần đây',
  'search.recent.clear': 'Xoá lịch sử',
  'search.tip': 'Nhập tên công thức, tên viết tắt, hoặc điều bạn đang muốn tính.',
  'search.matchNote': 'Khớp không dấu với',
  'search.resultCount': 'kết quả',
  'search.noMatch': 'Không tìm thấy',
  'search.suggest.title': 'Có thể bạn cần',
  /*
   * `search.seeAll` — "Xoá tìm kiếm · xem tất cả" — đã BỎ. Chủ dự án cho gỡ chính cái link ấy khỏi
   * trạng thái không-tìm-thấy (lý do ở `SearchScreen.tsx`), nhưng khoá thì ở lại và thành khoá chết:
   * `i18n.test.ts` báo đỏ đúng nó. Link cuối thẻ nhóm nay dùng `search.folder.seeAll`, khác chữ và
   * khác việc — không phải chỗ để hồi sinh khoá cũ.
   */
  /* Khối lối tắt ở trạng thái chưa gõ gì. Số trên ô là số công thức ĐÃ DÙNG ĐƯỢC. */
  'search.hot.title': 'Nhóm công thức nổi bật',
  /*
   * Thẻ nhóm ở khổ PC — bản vẽ "Thư mục theo nhóm". Hai link cuối thẻ ghép thêm con số hoặc tên
   * nhóm phía sau ("Xem tất cả 20 →", "Mở nhóm Vay nợ →"), nên viết cụt, không dấu chấm.
   * `search.noneIn` mở đầu hàng chip những nhóm KHÔNG có kết quả, đứng cuối trạng thái đang gõ.
   */
  'search.folder.seeAll': 'Xem tất cả',
  'search.folder.open': 'Mở nhóm',
  'search.noneIn': 'Không có kết quả trong:',

  /*
   * Lọc — WF-02. Bốn khoá `filter.segment.*` (Mảng · Tất cả · Chứng khoán · Cá nhân) đã BỎ cùng
   * ba tab mảng khi trang chủ gộp vào màn Công thức: bản vẽ chỉ còn một hàng chip nhóm.
   */
  'filter.category.label': 'Nhóm công thức',
  /*
   * "Tất cả", không còn "Tất cả nhóm" (19/10/2026, chủ dự án). Chữ "nhóm" đã có ở tên của cả hàng chip
   * (`filter.category.label`, đọc cùng nút trên trình đọc màn hình), và chip nào trong hàng cũng là một nhóm.
   */
  'filter.category.all': 'Tất cả',
  /*
   * Chữ thay cho con số trên chip của nhóm mà chế độ Cơ bản giấu sạch — hiện chỉ có
   * `corporate-finance` (2/2 công thức mức nâng cao). Chữ chứ không in `0`: số 0 đọc ra là "nhóm
   * này rỗng", trong khi sự thật là "nhóm này chỉ có ở chế độ kia" — kiểu im lặng FR-06 chặn.
   */
  'filter.category.advancedOnly': 'chỉ ở Nâng cao',
  /*
   * `filter.category.scrollPrev` ('Nhóm phía trước') và `filter.category.scrollNext` ('Xem thêm nhóm')
   * đã XOÁ (02/11/2026) cùng hai nút ‹ › cuộn hàng chip ở khổ PC. Chủ dự án: _"không dùng mũi tên nữa
   * mà cho hiển thị hết ra"_. Từ 1024px hàng chip xuống dòng (`CategoryChips.module.css`).
   */
  'filter.reset': 'Xoá bộ lọc',
  'sort.label': 'Sắp xếp',
  'sort.featured': 'Thiết thực trước',
  /* Hai cách sắp dưới đây chấm điểm từ lịch sử mở công thức trên chính máy này. */
  'sort.recent': 'Vừa xem gần đây',
  'sort.used': 'Hay dùng nhất',
  'sort.basic': 'Cơ bản trước',
  'sort.az': 'Tên A → Z',
  'sort.za': 'Tên Z → A',

  // Cấp độ — FR-09
  'level.basic': 'Cơ bản',
  'level.advanced': 'Nâng cao',

  // Danh sách kết quả — cũng là tiêu đề khối "DANH SÁCH CÔNG THỨC" của màn Công thức
  'list.label': 'Danh sách công thức',
  'list.count': 'công thức',
  /* Mở đầu dòng đếm: "Hiển thị · 79 công thức". */
  'list.showing': 'Hiển thị',
  /* Nhãn nhìn thấy đứng trước cụm Cơ bản / Nâng cao trong hàng tiêu đề danh sách. */
  'list.levelLabel': 'Mức độ',
  'list.empty.registry.title': 'Chưa có công thức nào',
  'list.empty.registry.hint': 'Thư viện công thức đang được bổ sung dần.',
  'list.empty.noMatch.title': 'Không tìm thấy công thức nào',
  /*
   * Mộ chí: `list.empty.noMatch.scope` ('Sản phẩm chỉ có công thức chứng khoán và tài chính cá
   * nhân Việt Nam — không có tiền mã hoá.') và `list.empty.noMatch.hint` ('Thử bớt từ khoá, hoặc
   * xoá bộ lọc để xem lại toàn bộ danh sách.') bỏ 01/10/2026 theo yêu cầu chủ dự án — gọi đích
   * danh là "đoạn text thừa". Đây đảo lại chủ đích WF-09 trạng thái B từng chốt ("phải nói rõ
   * phạm vi sản phẩm"), ghi ở docblock `EmptyState.tsx`: tiêu đề cộng nút xoá lọc/xoá tìm coi là
   * đủ. Dùng ở hai nơi — `FormulaListScreen.tsx` (cả hai dòng) và `SearchScreen.tsx` (chỉ dòng
   * `.scope`) — cả hai nay truyền `lines={[]}` ở đúng nhánh này.
   */

  /*
   * Mộ chí: `list.hiddenByLevel` ('công thức nâng cao đang ẩn') bỏ ngày 19/10/2026. Nó là dòng
   * "N công thức nâng cao đang ẩn · Bật chế độ Nâng cao" trên đầu danh sách `/cong-thuc/` và trong kết
   * quả của `/tim-kiem/`, ở chế độ Cơ bản. Chủ dự án chụp đúng dòng ấy: _"bỏ đoạn giải thích này
   * đi"_. Cùng lối với `quiz.lead`, `quiz.notTranslated`: bỏ CÂU, giữ hành vi.
   *
   * Thứ còn lại, có chủ ý: khi chế độ Cơ bản làm danh sách RỖNG hẳn (nhóm "Tài chính DN" chỉ có công
   * thức nâng cao), khối rỗng `list.empty.basicOnly.*` vẫn nói lý do và vẫn có nút bật bên dưới. Ở đó
   * im lặng là một màn trống không lời, người dùng tưởng nhóm chưa làm. Màn Danh mục vẫn giữ dòng
   * `portfolio.hiddenByLevel` của nó (ẩn Ô số liệu, không ẩn công thức), chờ chủ dự án quyết.
   */
  'list.showAdvanced': 'Bật chế độ Nâng cao',
  'list.empty.basicOnly.title': 'Ở đây chỉ có công thức nâng cao',
  'list.empty.basicOnly.hint':
    'Bạn đang ở chế độ Cơ bản nên danh sách trống. Bật Nâng cao để xem đủ.',

  // Nhập liệu — WF-16, gói 2.3
  // Mũi tên '↳ CAPM' của ô nhận giá trị tự động KHÔNG nằm ở đây: nó do `core/input-state.ts`
  // ghép, mà tầng Domain không được đọc i18n (CON-02).
  'input.lockedBadge': 'nâng cao',
  'input.lockedHint': 'Chuyển sang chế độ Nâng cao để sửa ô này.',
  /*
   * ── Hai dòng phụ của màn nạp mã, và chúng phải dùng CHUNG MỘT DANH TỪ ────────────────
   *
   *   ô mở  → 'dữ liệu của VHM'   (ghép trước tên mã)
   *   ô khoá → 'dữ liệu mẫu'      (đứng một mình: không tên mã, không phủ định)
   *
   * Cùng chữ "dữ liệu", chỉ khác vế sau. Đó là toàn bộ thiết kế của cặp câu này: người đọc
   * so đúng MỘT chỗ khác nhau ('của VHM' ↔ 'mẫu') thay vì phải dịch hai danh từ về cùng một
   * nghĩa trước đã.
   *
   * ── Lịch sử, vì cả hai vế đều đã sai một lần ────────────────────────────────────────
   *
   * Vế ô khoá đổi ba đời, mỗi lần đều vì nó cố nói về MÃ thay vì nói về CON SỐ:
   *
   *   'VHM không có'          → cụt: không có GÌ?
   *   'không phải số của VHM' → đủ nghĩa nhưng là một mệnh đề phủ định; chủ dự án chốt
   *                             *"không cần phải giải thích… ghi là 'dữ liệu mẫu' là được rồi"*.
   *   'dữ liệu mẫu'           → gọi thẳng tên thứ đang nằm trong ô: số của ví dụ minh hoạ
   *                             trong Registry.
   *
   * Vế ô mở thì trước là 'số của VHM', và chính vì vế kia đã đổi sang "dữ liệu" mà nó hỏng
   * theo: chủ dự án đọc hai câu cạnh nhau rồi hỏi *"nếu là dữ liệu của mã thì phải ghi là
   * 'dữ liệu của …' chứ? cứ ghi là 'số của …' nghĩa là gì. ko hiểu"*. Hai danh từ khác nhau
   * cho hai thứ cùng loại đọc ra như hai khái niệm khác nhau.
   *
   * ⚠ Hai vế này sống hay chết cùng nhau. Đổi chữ ở một vế thì phải soi lại vế kia — đúng
   * cái bẫy vừa sập một lần.
   * ⚠ Và đừng ghép tên mã vào 'dữ liệu mẫu' cho "cân". Đó là bản đã bị chê ở đời thứ hai.
   */
  'input.fromTicker': 'dữ liệu của',
  'input.sampleData': 'dữ liệu mẫu',
  'input.sliderMin': 'min',
  'input.sliderMax': 'max',
  'input.sliderStep': 'step',
  /*
   * Dòng đỏ dưới ô số khi giá trị ra ngoài miền (16/11/2026). Thay "! min 0" / "! max 100" của
   * WF-16: chủ dự án chụp ô "Số tiền gốc (P)" đang ghi "! min 0" và hỏi "không hiểu nói gì?".
   * Ô có min ≥ 0 chặn hẳn dấu trừ và hiện câu đầu; hai câu sau cho vượt max hay dưới một min dương.
   */
  /*
   * Cùng ngày, lượt hai và ba: `{ten}` là NHÃN của ô bỏ ký hiệu cuối ("Số tiền vay", xem
   * `tenTrongCau()` ở `src/ui/inputs/mien-nhap.ts`), `{n}` là con số KÈM đơn vị. Chủ dự án trên ô
   * "Số tiền vay": _"Số tiền vay lớn hơn 0"_ — đúng chữ, không thêm "phải". `input.name.value` chỉ
   * còn là chỗ rơi khi ô không có nhãn.
   */
  'input.errPositive': '{ten} lớn hơn 0.',
  'input.errNegative': '{ten} không được âm.',
  'input.errMin': '{ten} nhỏ nhất phải là {n}.',
  'input.errMax': '{ten} không được vượt quá {n}.',
  /** Ô đếm (số phiên, số kỳ, số tháng) gõ số lẻ — `VariableSpec.integer`, 16/11/2026. */
  'input.errInteger': '{ten} phải là số nguyên.',
  'input.name.value': 'Số liệu',
  'input.unitLabel': 'Đơn vị hiển thị',
  /*
   * Nhãn bốn bậc đơn vị tiền ('nghìn' thêm 27/10/2026). Bản gốc là `UNIT_SCALES[].label` ở Domain
   * (CON-05) — một ca kiểm trong i18n.test.ts giữ hai bên khớp từng chữ. Xem `src/ui/i18n/keys.ts`.
   */
  'unit.scale.billion': 'tỷ ₫',
  'unit.scale.million': 'triệu ₫',
  'unit.scale.thousand': 'nghìn ₫',
  'unit.scale.dong': '₫',
  'input.revert': 'Nhận tự động',
  /*
   * Từng là "đã nhập tay". Chủ dự án 20/10/2026: _"ngôn ngữ cứ lấy từ 'Nhập tay' … nó quê mùa và không
   * hay"_ — cả sản phẩm bỏ cụm ấy, `i18n.test.ts` chặn nó quay lại. Nhãn này vẫn là chữ (FR-15 đòi
   * phân biệt bằng chữ, không chỉ bằng màu), chỉ đổi lời: con số tự động ở ô đã bị người dùng sửa.
   */
  'input.overridden': 'đã sửa',
  'input.autoFrom': 'Nhận tự động từ',

  /*
   * ── Khối gộp "Số liệu + Kết quả" ở khổ PC (01/10/2026) ────────────────────────────────────
   *
   * Chỉ hiện từ 1280px; khổ điện thoại giữ nguyên giao diện cũ nên không khoá nào trong nhóm này
   * có mặt trên màn ở đó (CSS `display: none`). Chữ "Bấm" chứ không "Chạm" vì đúng một lý do:
   * khối này không bao giờ xuất hiện ở khổ cảm ứng.
   */
  /*
   * Mộ chí: `tile.countTicker` ('{n} ô · {m} ô lấy theo mã') và `tile.count` ('{n} ô') bỏ
   * 01/10/2026, cùng ảnh chụp và cùng yêu cầu đã bỏ câu "Cách đọc kết quả" khỏi đúng chỗ này —
   * chủ dự án khoanh đỏ cả dòng đếm ô, gọi là chữ thừa.
   *
   * Mộ chí: `tile.editHint` ('Bấm một ô để sửa, kết quả đổi ngay') bỏ 01/10/2026, cùng đợt rà —
   * chủ dự án gọi đây cũng là một câu giải thích thừa. Dòng thay số dưới đáy thẻ gộp
   * (`92.000 ÷ 6.050 = 15,21`) vẫn còn, chỉ bỏ câu chỉ đường bên cạnh nó.
   *
   * Mộ chí: `tile.manual` ('Tự nhập') bỏ 02/10/2026 — câu thứ ba trong nhóm này ra đi vì cùng
   * một lý do, và lần này lý do mạnh hơn hai lần trước: nó in trên GẦN NHƯ MỌI ô. "Tự nhập" là
   * trạng thái mặc định của ô nhập, nên nó không phân biệt được gì; thứ đáng nói là ngoại lệ —
   * ô đang mang số của một mã, hay của một công thức khác. Hai ngoại lệ ấy vẫn giữ con dấu
   * (`SourceMark` với `ticker`/`formula`), và nay chúng nổi hẳn lên vì không còn đứng lẫn giữa
   * một rừng nhãn "Tự nhập". Góc trên bên phải ô trống ra, đơn vị dọn về đó.
   *
   * Hệ quả cần biết nếu khôi phục: nhánh `manual` của `MarkSource` cũng đã bỏ, cùng hình ngòi
   * bút `PencilGlyph` chỉ nó dùng.
   */

  // Kết quả & diễn giải — WF-03, WF-15, gói 2.4
  'result.eyebrow': 'KẾT QUẢ',
  /*
   * Tiêu đề khối Kết quả, ẩn khỏi mắt và chỉ dành cho trình đọc màn hình / điều hướng bằng phím.
   *
   * Là khoá RIÊNG chứ không dùng lại `result.eyebrow`, dù hai chữ gần như nhau. Lý do đo được:
   * `result.eyebrow` viết hoa toàn bộ ngay trong từ điển, và ba ca kiểm ở `FormulaDetail.test.tsx`
   * dò đúng chuỗi 'KẾT QUẢ' để biết khối kết quả CHUNG có mặt hay không — công thức nào tự bày
   * kết quả trong thân riêng thì khối chung phải vắng. Dùng chung một khoá là tiêu đề ẩn luôn
   * khớp, và ba ca kiểm ấy mất hiệu lực trong im lặng.
   */
  'result.heading': 'Kết quả',
  /*
   * `result.live` ("cập nhật tức thì") đã BỎ — chủ dự án chốt 14/09/2026, cũng là mục #34 của
   * bảng feedback test nội bộ.
   *
   * FR-05 vẫn được giữ bằng CHỨC NĂNG chứ không bằng lời: gõ tới đâu con số đổi tới đó, và người
   * dùng thấy điều ấy ngay ở lần gõ đầu tiên. Một nhãn dán thường trực để hứa một hành vi mà bản
   * thân hành vi tự nói ra được thì chỉ chiếm chỗ trên dòng nhãn.
   *
   * Cùng nếp với `settings.data.note` và `portfolio.localOnly` đã gỡ trước đó: bỏ lời, giữ việc.
   */
  'result.unavailable': 'Chưa tính được',
  'result.fixPrefix': '↳',
  'explain.title': 'Giải thích cho người mới',
  'explain.meaning': 'Công thức này nói lên điều gì',
  'explain.whenToUse': 'Khi nào dùng',
  'explain.howToRead': 'Cách đọc kết quả',
  'explain.commonMistakes': 'Sai lầm thường gặp',
  'variable.tableCaption': 'Bảng biến đầu vào',
  'variable.colName': 'BIẾN',
  'variable.colUnit': 'ĐƠN VỊ',
  'variable.colDescription': 'MÔ TẢ',
  'variable.noDescription': '-',
  'example.title': 'Ví dụ thực tế',
  /*
   * `example.editHint` ("Sửa được ngay tại đây — thay bằng số thật của mã bạn đang xem.") đã BỎ,
   * chủ dự án chốt 10/09/2026. Nó là câu hướng dẫn cách dùng đứng ở đúng chỗ người dùng đã tự làm
   * được việc ấy — ô nhập nằm ngay trên. Lý do đầy đủ ở chỗ nó từng đứng trong `ExampleBlock.tsx`.
   */
  /* `example.original` ('Ví dụ gốc cho:') và `example.reset` ('Về số của ví dụ') đã BỎ — 29/09/2026.
     Chủ dự án bỏ phần đó khỏi ExampleBlock để khối gọn hơn. */
  /*
   * Nhãn đứng trước `example.source` — trích dẫn của MỘT ví dụ cụ thể (khác `source.title`, mục
   * lớn "Nguồn tham khảo" trích lý thuyết/pháp lý của cả công thức). Chỉ khoảng một phần ba công
   * thức neo ví dụ vào một trường hợp có thật mới có `example.source`; phần còn lại không hiện
   * dòng này.
   */
  'example.source': 'Nguồn:',
  /*
   * Nhãn dòng cuối của lời giải khối Ví dụ thực tế (29/09/2026): câu diễn giải của ví dụ
   * (`spec.example.note`) — chủ dự án giữ nó thành dòng riêng khi khối chuyển sang hình lời giải
   * của bài tập. Xem `LoiGiai.tsx`.
   */
  'example.docKetQua': 'Đọc kết quả',
  /*
   * Khối "Câu hỏi thường gặp" (10/11/2026), giữa Ví dụ thực tế và Nguồn tham khảo — xem docblock
   * `src/core/hoi-dap/types.ts`. `faq.noAnswer` là chữ của câu chưa có câu trả lời: chủ dự án chọn
   * để câu ấy vẫn hiện cho khách, và quyết câu trả lời sau. `{n}` là số câu còn ẩn.
   */
  'faq.title': 'Câu hỏi thường gặp',
  'faq.noAnswer': 'Chưa có trả lời',
  'faq.answerLabel': 'Trả lời:',
  'faq.askedAt': 'Nguồn:',
  'faq.answerSource': 'Nguồn trả lời:',
  'faq.more': 'Xem thêm {n} câu',
  'faq.less': 'Thu gọn',
  'source.title': 'Nguồn tham khảo',
  /*
   * ── Cả nhóm `flow.*` đã BỎ ngày 16/09/2026 ─────────────────────────────────
   *
   * `flow.title`, `flow.branch`, `flow.alsoFrom`, `flow.stepError`, `flow.cyclicWarning` chỉ
   * phục vụ hình vẽ chuỗi phụ thuộc ở đầu khối Chuỗi công thức. Hình ấy không còn — nó không giữ
   * chức năng nào mà thẻ bước bên dưới không có sẵn, và ba lần viết lời dẫn đều không cứu nổi.
   * Lý do đầy đủ ở docblock `ui/screens/ChainBody.tsx`.
   */

  /*
   * Khối bước cấp số liệu — WF-04, FR-15 (gói 5.2.3).
   *
   * Tiêu đề đổi từ "Chuỗi công thức" ngày 16/09/2026: chữ cũ đặt tên cho một KHÁI NIỆM, và ba
   * vòng sửa cho thấy khái niệm ấy không tự giải thích được. Chữ mới nói thẳng các thẻ dưới nó
   * là gì, nên khối hết cần cả dòng dẫn lẫn tiêu đề nhóm.
   */
  'chain.title': 'Số liệu lấy từ công thức khác',
  /*
   * `chain.intro`, `chain.upstreamHeading` và `chain.downstreamHeading` đều BỎ ngày 16/09/2026.
   *
   * · `chain.intro` — cả ba bản từng viết (10/09 "Kết quả mỗi bước chảy thẳng vào ô của bước
   *   sau…", 16/09 "Số liệu chảy theo chiều mũi tên…", rồi "Mỗi ô là một công thức…") đều làm
   *   cùng một việc: đi giải thích hình vẽ chuỗi. Bỏ hình thì hết việc cho câu dẫn.
   * · Hai `*Heading` — nửa "Bước sau" đã bỏ khỏi sản phẩm, nên không còn hai nhóm để đặt tên;
   *   nhóm duy nhất còn lại thì `chain.title` đã gọi đúng tên.
   */
  /*
   * Dòng thứ hai trong dòng tóm tắt của thẻ bước: "kết quả của <công thức>, dùng cho <công thức>",
   * ngay dưới tên con số. Thêm 17/09/2026 khi chủ dự án khoanh đỏ con số trần "17 %" cạnh tên CAPM
   * và nói người dùng không hiểu nó từ đâu ra; lý do đầy đủ ở docblock `ChainBody.tsx`. Chữ đầu
   * viết thường vì đây là dòng phụ, cùng nếp với nhãn nguồn "↳ …" dưới ô móc nối.
   */
  'chain.resultOf': 'kết quả của',
  'chain.usedFor': 'dùng cho',
  'chain.openStep': 'Mở màn riêng của bước này',
  /* `stat.eyebrow` ("CHỈ SỐ") gỡ 07/12/2026 cùng `StatTile`. */

  // Màn chi tiết công thức — WF-03, gói 3.2.1
  'detail.loadPreset': 'Nạp mẫu',
  /* `detail.preset` ('Đã nạp') bỏ 22/09/2026: nút nạp xong nay thành con chip mang đúng mã,
     nên không còn nhãn "Đã nạp GVR" nào để dựng — xem `FormulaDetail.tsx`. */
  'detail.jumpToExample': 'Xem ví dụ thực tế ↓',
  /*
   * `detail.fundamentalsSource` ('số liệu Finbox_v2 tới' + ngày) ĐÃ BỎ ngày 14/09/2026 cùng với
   * `detail.tickerSticky` — xem chỗ khoá ấy từng nằm, phía dưới. Khoá bỏ hẳn chứ không để lại một
   * chuỗi không ai đọc: cửa khoá mồ côi ở `i18n.test.ts` bắt đúng loại rác đó.
   */
  /*
   * Ba câu dưới đứng SAU mã (“FPT · …”), nên viết thường.
   *
   * `tickerFailed` và `tickerNoData` là hai ca KHÁC HẲN nhau, và trước đợt này chúng dùng chung
   * một câu. Mất mạng thì thử lại là hợp lý; còn mã không có số liệu cơ bản (khoảng 100 trên 1.005
   * mã — báo cáo chưa đủ bốn quý liền nhau, hoặc bộ số không tự khớp) thì thử lại bao nhiêu lần
   * cũng vậy. Một câu chung khiến người dùng bấm lại mãi một thứ không bao giờ chạy.
   *
   * Viết "dữ liệu", không "số liệu" — chủ dự án đổi 29/09/2026 ("chuyển số liệu thành dữ liệu thì
   * hợp lý hơn"). Hai nhãn `ticker.noData*` của sheet chọn mã đổi cùng lượt, vì chúng nói về đúng
   * thứ này. Chữ "Số liệu" ở những chỗ khác (tên khối nhập, "Nạp mẫu") chưa đổi.
   */
  'detail.tickerLoading': 'đang lấy dữ liệu thật của mã…',
  /*
   * Vế sau đổi 09/11/2026: nó từng là "hoặc bấm “Nạp mẫu” để dùng bộ dữ liệu sẵn có". Từ ngày ấy
   * "Nạp mẫu" mở thẳng sheet chọn mã, tức lại gọi đúng nguồn vừa hỏng, nên lời khuyên ấy dẫn người
   * dùng vào một vòng lặp.
   */
  'detail.tickerFailed': 'không lấy được dữ liệu của mã - tự nhập số liệu, hoặc thử lại sau.',
  'detail.tickerNoData':
    'mã này chưa có đủ dữ liệu cơ bản để nạp (báo cáo chưa đủ bốn quý liền nhau, hoặc các con số ' +
    'không khớp nhau). Thử lại cũng vậy - chọn mã khác, hoặc tự nhập số liệu.',
  /*
   * ── Hai nút icon ở hàng tiêu đề ────────────────────────────────────────────
   *
   * Chủ dự án chốt: *"button xuất cần thay đổi sang dạng icon… 1 icon tượng trưng cho download 1
   * icon tượng trưng cho share link"*. Chữ giữ lại bên cạnh icon chứ không bỏ hẳn: icon một mình
   * thì cái mũi tên xuống và cái mắt xích trông na ná nhau ở khổ 16px, mà đây là hai việc khác
   * hẳn — một cái tải file về máy, một cái sao chép đường dẫn.
   *
   * `detail.export` cũ ('↓ Xuất') bỏ: mũi tên nay là icon thật, không còn phải vẽ bằng ký tự.
   */
  // "Tải về" thành "Export" ngày 17/11/2026, theo chữ của chủ dự án; bấm là xuất PDF ngay, không mở sheet.
  'detail.download': 'Export',
  'detail.shareLink': 'Chia sẻ',
  'detail.shareCopied': 'Đã sao chép link',
  /*
   * Câu nói ra thứ link KHÔNG mang. Chỉ hiện với công thức ăn chuỗi giá — xem `share-inputs.ts`:
   * 248 phiên không nhét vừa URL, và cắt bớt cho vừa là để người nhận thấy một con số khác người
   * gửi thấy.
   */
  'detail.shareNoSeries': 'Link mang theo số liệu đang nhập; chuỗi giá thì người nhận phải tự nạp.',

  /*
   * ── Mã dính theo lượt duyệt ────────────────────────────────────────────────
   *
   * `detail.tickerSticky` ('đang dùng cho mọi công thức trong lượt xem này') và
   * `detail.fundamentalsSource` ('số liệu Finbox_v2 tới' + ngày) BỎ ngày 14/09/2026 theo yêu cầu
   * chủ dự án: *"bỏ đoạn text sau ở trong công thức khi mới nạp mã"*.
   *
   * Thanh mã giữ lại huy hiệu mã và hai nút, nên vế "màn phải nói ra đang dùng mã nào" — điều kiện
   * để việc tự điền ô không thành một bất ngờ — vẫn còn. Vế MỐC NGÀY thì nay không còn chỗ nào
   * trên màn nói ra; đó là thay đổi có chủ ý, và docblock của `active-ticker.ts` đã ghi lại.
   */
  'detail.tickerChange': 'Đổi mã',
  'detail.tickerClear': 'Bỏ mã',

  /*
   * ── Lưu phép tính vào tab "Công thức" của màn Danh mục ─────────────────────
   *
   * Nút hiện ở CẢ 111 công thức, không riêng nhóm có mã: người dùng tính một khoản vay hay một
   * mức phí cũng muốn giữ lại kết quả y như khi định giá một mã.
   */
  'detail.saveToPortfolio': '☆ Lưu vào danh mục',
  /*
   * Nút rời màn, đứng BÊN PHẢI nút lưu ở cuối trang (chủ dự án đổi chỗ 24/09/2026).
   *
   * Nhãn là "Thoát" — một chữ, chủ dự án chốt. Bản cũ "Huỷ và thoát" kể ra cả hai việc nút làm
   * (trả mọi ô về mặc định, xoá bản nháp, rồi rời màn) vì sợ người dùng tưởng nó chỉ hoàn tác tại
   * chỗ. Việc nút làm KHÔNG đổi một dòng nào — xem cancelAndLeave() ở FormulaDetail.tsx.
   */
  'detail.cancel': 'Thoát',
  /*
   * Nạp một mã cho công thức KHÔNG dùng số liệu của mã nào (41 công thức: vay, tiết kiệm, phái
   * sinh, lãi kép…). Hai khoá tách rời vì giữa chúng có `<strong>{mã}</strong>` — ghép một chuỗi
   * rồi cắt lại theo dấu là kiểu vỡ ngay khi dịch sang ngôn ngữ khác trật tự.
   */
  'detail.presetNoData': 'Chưa cấp được số nào cho công thức này từ mã',
  'detail.presetNoDataFix':
    'Thường do chưa tra được thị giá. Chọn mã khác, hoặc tự nhập số vào các ô ở trên.',
  /*
   * ── Dải "AAA điền được 2 trong 4 ô…" ĐÃ BỎ, cùng cả cụm khoá `detail.presetPartial*` ──────
   *
   * Chủ dự án bỏ đoạn văn ấy vì nó tốn không gian mà nói một điều đặt sai chỗ: kể tên vài ô rồi
   * để người dùng tự dò xuống dưới xem ô nào là ô nào. Thay bằng `input.sampleData` ngay
   * trên — dòng phụ nằm trên chính cái ô nó nói tới, và ô ấy khoá lại luôn.
   *
   * Đừng dựng lại cụm khoá này. Thiếu lời giải thích thì sửa dòng phụ trên ô, không thêm một
   * đoạn văn thứ hai nói cùng một điều ở xa hơn.
   */
  // Hai câu dưới đứng SAU tên phép tính đã lưu, nên viết thường.
  'detail.restoredNote': 'phép tính đã lưu ngày',
  'detail.restoredMissing': 'không tìm thấy phép tính đã lưu - có thể nó đã bị xoá khỏi máy này.',
  /*
   * Kho lưu KHÔNG cất chuỗi giá (xem docblock `saved-calc-store.ts`), nên mở lại một công thức
   * nhóm chuỗi mà bảng dữ liệu đang khác lúc lưu thì kết quả sẽ khác. Nói thẳng ra còn hơn để
   * người dùng đọc một con số mới dưới một cái tên cũ (FR-06).
   */
  'detail.restoredNeedsSeries':
    'Phép tính này dùng chuỗi giá, mà chuỗi đang có trong máy không khớp lúc lưu - kết quả hiện tại có thể khác con số đã lưu. Nạp lại chuỗi giá trước khi đọc kết quả.',

  'detail.meaning': 'Ý nghĩa',
  'detail.formula': 'Công thức',
  /* Tên vùng (aria-label) của bảng ký hiệu cạnh hình công thức — không in ra màn, bảng tự nói nó là gì. */
  'detail.symbols': 'Ký hiệu trong công thức',
  /*
   * Khung "cách tính" mở ra khi rê chuột hoặc chạm vào một ký hiệu của thẻ Công thức (17/09/2026).
   * `howTo.label` là tên vùng cho trình đọc màn hình, ghép với nghĩa của ký hiệu; `howTo.open` đứng
   * trước tên công thức riêng trong thư viện, ở liên kết cuối khung.
   */
  'detail.howTo.label': 'Cách tính',
  'detail.howTo.open': 'Xem công thức:',
  /*
   * Nút nhỏ góc dưới bên phải thẻ Công thức, chỉ ở khổ điện thoại — bấm để ẩn/hiện bảng ký hiệu
   * (17/09/2026). MỘT chữ cho cả hai trạng thái: chủ dự án bỏ cặp "Ẩn ký hiệu"/"Hiện ký hiệu", nên
   * trạng thái nằm ở mũi tên và `aria-expanded`, không nằm ở chữ.
   */
  'detail.symbols.toggle': 'Chú thích',
  'detail.inputs': 'Số liệu',
  'detail.hiddenInBasic': 'biến nâng cao đang ẩn - chuyển chế độ để xem',
  'detail.constantSource': 'Market Config · CON-10',
  'detail.constantsInUse': 'Đang tính theo các mức sau',
  'detail.constantSince': 'áp dụng từ',
  /* Nút của khối 'Đang tính theo các mức sau' (20/10/2026) — xem `ConstantsNote.tsx`. */
  'detail.constantsCollapse': 'Thu gọn',
  'detail.constantsExpand': 'Mở rộng',
  /*
   * ── Mộ chí: `detail.derivedInUse` — "Từ các ô trên, công thức tính ra" (16/09 → 06/10/2026) ──
   *
   * Đây là mộ chí GỐC của cả khối: `DerivedNote`, `derivedStages()`, `derivedSubstitution`,
   * `derivedShape()`, `datNhanDanXuat`/`datSoDanXuat`/`giaTriChoDanXuat`/`nhanCuaKhoa` và bốn cửa
   * gác của chúng đều bỏ trong cùng một lượt. Chỗ nào gỡ cũng trỏ về đây.
   *
   * Khối sinh ra ngày 16/09/2026 để bịt một lỗ hổng thật: hình bóc tách của `fcfe` có cột "Lãi vay
   * sau thuế" cao 48 tỷ ₫, mà khối Số liệu chỉ có "Chi phí lãi vay" 60 và "Thuế suất" 20% đứng rời
   * nhau — người đọc thấy một đại lượng có tên, có cột vẽ, mà không tra được từ đâu ra. Ngày
   * 05/10/2026 nó được bổ sung dòng công thức, để trả lời nốt "tính ra sao".
   *
   * Chủ dự án hỏi về nó BA LẦN trên `tra-gop-nien-kim` — *"tác dụng của việc đặt 2 công thức này
   * là gì?"*, *"tôi đang không nghĩ nó có tác dụng"* — rồi chốt: *"xoá hẳn cái này đi. cảm giác
   * không có tác dụng và dụng ý gì"*, kèm một điều kiện: *"xác định trước nó có quan trọng không?
   * nếu không thì ở 9 công thức bỏ đi"*.
   *
   * PHÉP ĐO trả lời điều kiện ấy, chạy trên cả 9 công thức có khối: **8 trong 9 vẽ đúng các chặng
   * ấy thành cột bóc tách**, cùng nhãn và cùng trị số đã định dạng, cộng thêm bảng số dưới hình
   * (3–5 dòng). Tức khối là bản sao thứ hai của thứ hình đã nói. Công thức thứ chín,
   * `rut-truoc-han`, là ca duy nhất không có hình — và nó đổi sang `chartType: 'waterfall'` trong
   * cùng lượt, vì đường quét thẳng của nó vốn đã đúng tiêu chí của nhóm thác nước.
   *
   * Nếu lỗ hổng 16/09 quay lại (một cột có tên và trị số mà không tra được từ ô nào), chỗ chữa
   * KHÔNG phải dựng lại khối này: hình đã nói tên và trị số rồi, thứ còn thiếu là "tính ra sao" —
   * mà đó đúng là việc của khung "cách tính" khi rê chuột vào ký hiệu (`src/core/how-to/`).
   */
  /*
   * Mộ chí: `detail.pasteSeries` (nút "Sử dụng dữ liệu mẫu" mở bảng dán) — gộp vào `detail.loadExample`
   * ngày 17/11/2026: nút ấy mở bảng điền sẵn chuỗi đang dùng nên bấm Nạp không đổi gì.
   */
  'detail.loadExample': 'Sử dụng dữ liệu mẫu',
  'detail.exampleLoaded': 'Đã dùng dữ liệu mẫu ✓',
  /* `detail.exampleSeriesLabel` đã BỎ — câu biểu đồ giờ dùng `dataset.name` ('FPT', 'VN-Index')
     thay vì chuỗi i18n cố định; xem `chartSeriesLabel` ở `FormulaDetail.tsx`. Bỏ: 29/09/2026. */
  /*
   * `detail.applyToTable` / `detail.appliedToTable` đã BỎ cùng nút của chúng — chủ dự án chốt
   * 14/09/2026. Việc "đưa chuỗi và mã sang bảng WF-05" nay chạy tự động khi bấm
   * `detail.openDataTable`; xem `handOverToDataTable()` ở `FormulaDetail.tsx`.
   */
  'detail.seriesLoaded': 'Đã nạp số phiên giá:',
  /*
   * Mã lấy từ kho toàn thị trường chỉ có ĐÚNG một phiên giá (`live-preset.ts`) — nguồn Finbox
   * không cấp chuỗi dài. Công thức cần nhiều phiên mà im lặng thì người dùng đọc ra "nạp mã
   * xong vẫn không tính được" và tưởng sản phẩm hỏng; phải nói cả nguyên nhân lẫn lối đi tiếp.
   *
   * Lối đi tiếp thứ hai đổi 09/11/2026: nó từng là "bấm “Nạp mẫu” và chọn một trong bốn mã mẫu",
   * nhưng "Nạp mẫu" không còn bày bốn mã mẫu (xem `openTickerPicker()`). Chuỗi đủ dài còn lại trên
   * màn là ví dụ minh hoạ, nên câu trỏ tới nút ấy bằng đúng nhãn của nó (`detail.loadExample`).
   */
  /*
   * Dòng 181 sheet Issue Faculator (11/12/2026): ở chế độ Cơ bản chuỗi móc nối không chạy, nên trang nói
   * ra ô nào ở Nâng cao lấy số từ công thức khác. Xem `ghiChuChuoiCoBan` trong `FormulaDetail`.
   */
  'detail.chainBasicNote':
    'Ở chế độ Nâng cao, ô {o} lấy từ kết quả của {nguon}, nên kết quả có thể khác số ở đây.',
  'detail.liveSeriesShort':
    'Mã này chỉ có một phiên giá - nguồn số liệu thật không cấp chuỗi dài. Công thức này cần ' +
    'nhiều phiên: bấm “Sử dụng dữ liệu mẫu”, hoặc mở bảng dữ liệu để dán chuỗi giá.',
  /*
   * Chuỗi VN-Index trong bộ mẫu là PRNG (`samples.ts`), mà công thức hồi quy với thị trường thì
   * LUÔN đọc nó qua `ctx.marketSeries` — không ai bấm "Nạp mẫu" cho nó cả. Không có câu này thì
   * người dùng nhận một hệ số beta gần 0 trông hoàn toàn hợp lệ: đúng loại "số sai mà trông có
   * lý" mà FR-06 tồn tại để chặn.
   *
   * ── Câu chữ RÚT GỌN 23/09/2026, chủ dự án đọc bản cũ và chốt lại từng chữ ──────────────────
   *
   * Bản cũ: _"Chuỗi VN-Index dùng để so sánh hiện là số liệu mẫu tự dựng, chưa phải chỉ số thật
   * — con số ra đây chỉ để xem cách đọc, đừng dùng cho quyết định thật."_ Nó nói đúng nguyên
   * nhân, nhưng nguyên nhân ấy đòi người đọc đã biết "chuỗi VN-Index dùng để so sánh" là cái gì
   * và vì sao một công thức lại cần nó — tức đòi đúng thứ người mới chưa có. Chủ dự án: _"đoạn
   * text không quá rõ"_.
   *
   * Thứ giữ lại là điều DUY NHẤT người dùng phải hành động theo: đừng mang con số này ra đời
   * thật. Thứ mất đi là tên của con số chưa thật — nó vẫn còn trong `provider.ts` và trong bộ
   * mẫu, nơi người cần biết sẽ tìm thấy.
   *
   * Một hệ quả phải nhận, ghi ra đây để không ai ngạc nhiên: câu nay nói về "số liệu" nói chung,
   * nên ở ca người dùng mở màn kèm `?ma=` (giá cổ phiếu là số THẬT, chỉ riêng chuỗi VN-Index là
   * số dựng) nó nói rộng hơn sự thật một chút. Đổi lại nó đọc được ngay từ lần đầu.
   */
  'detail.draftMarketSeries': 'Số liệu chỉ mang tính chất minh hoạ, không nên áp dụng cho thực tế.',
  'detail.openDataTable': 'Mở bảng dữ liệu',
  'detail.chart': 'Biểu đồ',
  /*
   * Nhãn ô chọn biến cho trục X của đường quét độ nhạy (FR-08) — mỗi mục là một ô nhập (hình cho
   * thấy kết quả khi CHỈ ô ấy đổi), cộng "Thời gian" khi đã nạp chuỗi giá và "Bóc tách" ở 11 công
   * thức.
   *
   * "Xem kết quả đổi theo" → "Xem theo" (20/10/2026). Chủ dự án hỏi về nhãn này lần thứ hai: lần đầu
   * 06/10 (_"«Xem kết quả đổi theo» là phần nào?"_), lần này _"đang không biết nói đến cái gì mặc
   * dù là thay đổi biểu đồ. đổi lại cho ngắn gọn và dễ hiểu"_. "Xem theo" là đúng chữ chủ dự án tự
   * dùng khi tả ô này ngày 13/10 (_"khi đổi dạng Xem theo thời gian, Khối lượng, thời gian nắm giữ"_),
   * và đọc liền với tiêu đề hình ngay trên ("EV/EBITDA theo Giá trị doanh nghiệp (EV)"). Mục thời
   * gian đổi cùng lượt từ "Theo thời gian" thành "Thời gian" (`HISTORY_LABEL`), kẻo hàng đọc thành
   * "Xem theo · Theo thời gian". Chú thích trong mã còn gọi ô này bằng tên cũ ở nhiều chỗ.
   */
  'chart.sweepLabel': 'Xem theo',
  /*
   * Nhóm nút đổi lối vẽ.
   *
   * Bản trước là 'Kiểu hình', chọn theo lập luận "nhãn nói VIỆC chứ không nói cơ chế". Chủ dự án
   * đổi lại thành 'Loại biểu đồ' ngày 09/09/2026. Lập luận cũ trả giá bằng thứ quan trọng hơn:
   * 'kiểu hình' không phải chữ người đọc gặp ở đâu khác, nên nó bắt người ta dừng lại đoán, ngay
   * cạnh một ô chọn đã dài sẵn. 'Loại biểu đồ' nói đúng thứ hai cái nút làm và ai cũng đọc được.
   * Đừng khôi phục bản cũ.
   */
  'chart.kindLabel': 'Loại biểu đồ',
  'chart.kindLine': 'Đường',
  'chart.kindBar': 'Cột',
  /*
   * Năm dạng vẽ thêm ngày 21/10/2026, khi hai nút Đường / Cột thành ô chọn (`ChartKindSelect`). Mỗi
   * dạng chỉ hiện ở hình hợp với nó — luật ở `dangVeCuaHinh()`. 'Thanh ngang' là dạng sẵn có của hình
   * bóc tách, nay có tên vì nó đứng cạnh 'Vành khuyên' trong cùng ô chọn. 'Nến' thêm cùng ngày, ở
   * đợt sau: chỉ trên đường theo thời gian của năm công thức có kết quả là một mức giá.
   */
  'chart.kindCandle': 'Nến',
  'chart.kindDots': 'Điểm',
  'chart.kindStep': 'Bậc thang',
  'chart.kindSignArea': 'Lãi/lỗ',
  'chart.kindWaterfall': 'Thanh ngang',
  'chart.kindDonut': 'Vành khuyên',
  'chart.kindGauge': 'Thang đo',
  /* Dòng thứ ba của mỗi múi vành khuyên: phần của múi ấy trong tổng, viết rõ để không lẫn với giá trị. */
  'chart.donutShare': 'chiếm {p}',
  /* Dòng tổng trong ô dò của hình cột chồng (gốc + lãi của một năm…), 23/10/2026. */
  'chart.columnsTotal': 'Cộng',
  /* Đuôi chú giải của đường đo theo trục phụ bên phải (dư nợ cuối năm), 02/11/2026. */
  'chart.rightAxis': 'trục phải',
  /*
   * `chart.showData` ("Xem số liệu") đã GỠ ngày 26/10/2026. Nó là dòng "Xem số liệu (N)" mở bảng số
   * dưới mọi biểu đồ; chủ dự án: _"xóa bỏ toàn bộ, không cần chức năng xem này nữa"_. Bảng vẫn còn
   * trong DOM cho trình đọc màn hình, ẩn khỏi mắt (docblock `ChartFrame.tsx`). Đừng dựng lại mà không hỏi.
   */
  /* Caption ẩn của bảng số liệu — cố ý KHÁC tiêu đề hình, ghép "<caption> — <tên hình>". */
  'chart.tableCaption': 'Số liệu',
  /*
   * Xem biểu đồ toàn màn hình. Hai câu nhắc xoay là HAI việc khác nhau, cố ý tách rời:
   * câu đầu nhờ xoay máy, câu sau chỉ hiện khi trình duyệt không tự xoay được — hầu hết là iPhone,
   * hoặc máy Android đang bật khoá xoay.
   */
  /*
   * ── CẢ HAI khoá gợi ý dưới biểu đồ đã BỎ ────────────────────────────────────────────────────
   *
   * `chart.applyHintReady` ("Bấm vào biểu đồ để áp dụng giá trị đó vào ô nhập.") bỏ trước, rồi
   * `chart.applyHintTimeAxis` ("Trục đang là thời gian nên bấm không ghi được gì — đổi mục 'Xem
   * kết quả đổi theo' ở trên sang một biến số…") bỏ nốt ngày 14/09/2026. Cả component `ApplyHint`
   * lẫn luật CSS `.applyHint` đi theo — dưới hình nay không còn dòng gợi ý nào.
   *
   * Cái giá, ghi ở đây vì nó là lý do câu thứ hai từng được giữ lại: trục X mặc định của 35 công
   * thức ăn chuỗi giá LÀ thời gian, và bấm lúc đó không ghi gì vào ô Số liệu. Không còn câu nào
   * nói ra điều ấy, nên cú bấm đầu tiên trên những màn đó trông như tính năng không hoạt động.
   * Tính năng vẫn còn nguyên (`canApplyPoint` ở `ChartBody`); đổi trục sang một biến số thì bấm
   * vẫn áp dụng được.
   */
  'chart.zoom': 'Phóng to',
  'chart.exit': 'Thoát phóng to',
  'chart.rotate': 'Xoay ngang điện thoại để biểu đồ rộng hơn.',
  'chart.rotateUnlock': 'Máy đang khoá xoay thì mở Cài đặt nhanh rồi bật Xoay màn hình.',

  // Màn phí & thuế — WF-08, gói 3.2.3
  'fee.schedule': 'Biểu phí',
  /*
   * Vế "— sửa một chỗ, áp dụng toàn hệ thống." đã BỎ (01/10/2026, chủ dự án). Nó nói về cách
   * hệ thống lưu hằng số, không nói gì về việc người dùng đang làm; còn vế CÒN LẠI vẫn gánh
   * CON-10 — nói ra rằng con số phí có nguồn, không phải app tự bịa.
   */
  'fee.scheduleNote': 'Hằng số lấy từ Market Config',
  'fee.breakdown': 'Bóc tách chi phí',
  'fee.totalCost': 'Tổng chi phí',
  'fee.breakEven': 'Giá hoà vốn thực',
  /*
   * Mộ chí `fee.breakEvenNote` — "bán dưới giá này là lỗ", bỏ 01/10/2026 theo yêu cầu chủ dự án.
   * Hai chữ "hoà vốn" ngay trên nó đã nói đúng điều ấy. Cùng nếp với `quiz.lead`,
   * `quiz.notTranslated`, `portfolio.localOnly` và hai dòng của trạng thái rỗng: bỏ CÂU, giữ
   * HÀNH VI. Ca kiểm ở `screens.test.tsx` đã ĐẢO lại chứ không xoá, để câu này quay về là một
   * quyết định chứ không phải một cú lỡ tay.
   */
  'fee.netProfit': 'Lợi nhuận ròng',
  'fee.grossProfit': 'lãi gộp',
  'fee.netRoi': 'ROI ròng',

  // Màn vay nợ — WF-14, gói 3.2.4
  'loan.monthly': 'Trả hằng tháng',
  'loan.totalInterest': 'Tổng lãi',
  'loan.totalPaid': 'Tổng phải trả',
  'loan.schedule': 'Lịch trả nợ',
  /* Nhãn đơn vị bảng. Bậc đơn vị ghép vào sau, lấy từ cài đặt (WF-13) chứ không viết cứng. */
  'loan.tableUnit': 'ĐVT:',
  // Hàng "…" thay cho những kỳ đã bỏ bớt. Trình đọc màn hình đọc câu này chứ không đọc ba dấu chấm.
  'loan.showAll': 'Xem cả bảng',
  'loan.showLess': 'Thu gọn',
  'loan.condensedShort.after': 'kỳ: 3 kỳ đầu và kỳ cuối.',
  'loan.gapRow': 'đã bỏ bớt các kỳ ở giữa',
  'loan.colPeriod': 'KỲ',
  'loan.colPrincipal': 'GỐC',
  'loan.colInterest': 'LÃI',
  'loan.colBalance': 'CÒN LẠI',
  'loan.condensed.before': 'Bảng đã rút gọn - hiện',
  'loan.condensed.after': 'kỳ: 12 kỳ đầu, mốc cuối mỗi năm, và kỳ cuối.',

  // Nạp bộ số liệu mẫu — WF-10, gói 2.5.1
  'preset.title': 'Nạp bộ số liệu mẫu',
  /*
   * ── Bốn chuỗi của sheet này đã BỎ ngày 09/09/2026, theo yêu cầu của chủ dự án ───────────────
   *
   *   `preset.subtitle`          "Kho mã mẫu — mã nào cũng có sẵn 248 phiên giá…"
   *   `preset.rankedNote`        "Bốn mã chọn theo kết quả của chính công thức này…"
   *   `preset.browseMarketNote`  "Toàn bộ mã đang giao dịch… chỉ có MỘT phiên giá…"
   *   `preset.editableAfterLoad` "Sau khi nạp, ô nào mã có số thì vẫn sửa được…"
   *
   * Và cặp `preset.draftTitle` / `preset.draftDetail` (khối vàng "giá quá khứ tự dựng") ở dưới.
   *
   * Đừng dựng lại một khoá cùng nghĩa dưới tên khác. Cái đáng biết khi quay lại chỗ này: câu
   * `noTickerNote` ngay dưới KHÔNG bị gỡ theo, lý do ghi tại `PresetSheet.tsx`. Câu
   * `seriesOnlyNote` ở lại thêm một tháng rồi cũng đi (13/10/2026) — mộ chí riêng ở dưới.
   *
   */
  'preset.load': 'Nạp',
  /*
   * ── `preset.topPicks` đã BỎ ngày 21/10/2026, theo yêu cầu của chủ dự án ──────────────────────────
   *
   *   "Mẫu ưu tiên — bốn mã hợp nhất để chạy thử công thức này"
   *
   * Nhãn của bốn dòng ở ca có xếp hạng, thay cho câu dài `rankedNote` từ 09/09/2026. Chủ dự án chụp
   * sheet trên điện thoại: _"xóa đoạn text 'Mẫu ưu tiên — …' này ở cả mobile lẫn web"_. Ca ấy nay mở
   * ra là thấy thẳng bốn mã; mỗi dòng đã in kết quả của chính nó. Đừng dựng lại dưới tên khác khi
   * chưa hỏi. `noTickerNote` ngay dưới KHÔNG đi theo — lý do ở `PresetSheet.tsx`.
   */
  /*
   * ── `preset.seriesOnlyNote` đã BỎ ngày 13/10/2026, theo yêu cầu của chủ dự án ────────────────
   *
   *   "Công thức này chạy bằng chuỗi phiên giá. Chỉ phiên gần nhất là giá thật; đường đi trước đó
   *    là số tự dựng, nên đọc bốn con số dưới đây như ví dụ, đừng như so sánh thị trường."
   *
   * Chủ dự án: *"xóa đoạn text thừa"*. Nó là câu dẫn đầu sheet của những công thức CHỈ ăn chuỗi
   * giá (không ô nhập nào lấy số của mã, nên không xếp hạng được); nay ca ấy mở sheet ra là thấy
   * thẳng bốn mã, không có dòng nào phía trên.
   *
   * Cái giá, nói ra để không ai tưởng là sót: đây là câu CUỐI CÙNG trên màn nói rằng 247 phiên
   * trước phiên gần nhất của bộ mẫu là số tự dựng (khối vàng `preset.draftTitle` đã đi từ
   * 09/09/2026 — xem mộ chí phía dưới). Từ nay lời ấy chỉ còn ở hai chỗ người dùng không đọc được
   * lúc bấm Nạp: cờ `isDraft` trong `samples.ts` (ba ca kiểm ghim) và `preset.draftExport` đính
   * vào file xuất ra. Cùng nếp "bỏ câu, giữ hành vi" với `portfolio.localOnly`.
   *
   * Đừng dựng lại, kể cả dưới tên khác hay nhét vào dòng phụ của từng mã, khi chưa hỏi.
   */
  /*
   * Câu dẫn còn lại của sheet cho ca KHÔNG xếp hạng — xem `PresetSheet`: đây đúng chỗ người dùng
   * cần biết bấm Nạp xong sẽ đổi cái gì.
   *
   * Cố ý KHÔNG mở đầu bằng "Công thức này không dùng số liệu của mã" như `detail.presetNoData`.
   * Sheet vẫn nằm trong DOM sau khi đóng, nên hai câu gần trùng làm mọi truy vấn theo chữ trả về
   * hai phần tử — và người dùng nạp xong cũng đọc đúng một câu hai lần. Sheet trả lời "vì sao lại
   * là bốn mã này", còn câu kia trả lời "vừa bấm Nạp thì có gì đổi": hai câu hỏi khác nhau.
   */
  'preset.noTickerNote':
    'Bốn mã dưới đây không đổi được ô nào của công thức này, vì nó chạy bằng số của chính bạn.',
  /*
   * ── `preset.noTickerXirr` đã XOÁ (09/11/2026) ────────────────────────────────────────────────
   *
   * Câu dẫn riêng của XIRR ở đầu sheet nạp mẫu (thêm theo REVIEW-4 L11-01): "Nạp một mã ở đây sẽ thay
   * bảng dòng tiền bằng hai dòng dựng từ giá của mã: chi 100.000.000 ₫ ở phiên đầu, thu giá trị tương
   * ứng ở phiên gần nhất." Chủ dự án bảo xoá cả đoạn. Hành vi không đổi: nạp một mã vẫn thay bảng dòng
   * tiền như câu ấy tả. XIRR không rơi về `noTickerNote` ("Bốn mã dưới đây không đổi được ô nào…"),
   * vì với XIRR câu ấy sai: nạp mã CÓ đổi bảng dòng tiền.
   */
  'preset.cannotCompute': 'không ra kết quả với mã này',
  /* Dòng phụ cho công thức chỉ ăn chuỗi giá: mức giá là thứ duy nhất khác nhau giữa các mã. */
  'preset.lastPrice': 'Giá phiên gần nhất',
  /* Chữ thay cho "BCTC" ở đầu kỳ báo cáo khi dựng lại dòng nguồn của sheet ở EN (`PresetSheet`). */
  'preset.statements': 'BCTC',
  /* `preset.browseMarket` ("Tìm mã khác trong toàn thị trường →") và `preset.browseMarketCount`
     ("Danh sách {n} mã khác →") đã gỡ ngày 07/12/2026: nút ấy chỉ hiện khi màn truyền `onBrowseMarket`,
     và từ 09/11/2026 không màn nào truyền (Nạp mẫu ở màn chi tiết mở thẳng sheet chọn mã). */
  /*
   * Nhãn bản thảo nay nói ĐÚNG NỬA nào là số tự dựng.
   *
   * Trước đợt mở kho mã, câu này là "Số liệu tự dựng, chưa đối chiếu báo cáo thật" — đúng lúc
   * viết, sai từ lúc `gen:live-fundamentals` có mặt: EPS, giá trị sổ sách, số CP, lợi nhuận và
   * cổ tức đọc thẳng từ Finbox_v2, và nay thị giá phiên gần nhất cũng vậy. Phần còn tự dựng là
   * ĐƯỜNG ĐI của giá qua 247 phiên trước đó, vì Finbox_v2 không có lịch sử giá dài.
   *
   * Nói quá cũng hỏng như nói thiếu: dán "chưa đối chiếu báo cáo thật" lên một con số vừa lấy
   * từ báo cáo thật thì lần sau người dùng không tin cả cảnh báo lẫn con số.
   */
  'preset.draftTag': 'giá quá khứ tự dựng',
  /*
   * ⚠ `preset.draftTitle` / `preset.draftDetail` đã BỎ — khối vàng nói rõ 247/248 phiên giá là số
   * tự dựng. Chủ dự án chốt gỡ.
   *
   * Cái giá, đo được chứ không suy đoán: cả bốn mã mẫu đều `isDraft`, nên `mixedDraft` trong
   * `PresetSheet` luôn sai và `preset.draftTag` ngay trên KHÔNG bao giờ hiện với bộ mẫu hiện tại.
   * Tức màn hình không còn câu nào nói ra điều đó. Chỗ còn giữ lời hứa: cờ `isDraft` trong
   * `samples.ts` (ba ca kiểm ghim) và `preset.draftExport` đính vào mọi file xuất ra. Câu
   * `preset.seriesOnlyNote` ở ca công thức ăn chuỗi từng là chỗ thứ ba; nó đã bỏ ngày 13/10/2026.
   *
   * Cùng nếp với `portfolio.localOnly` và `settings.data.note` đã gỡ cùng ngày — quyết định có
   * chủ ý, không phải một cửa gác bị rơi.
   */
  /* Câu ngắn đi kèm ngay CẠNH CON SỐ tiền — dùng ở màn Danh mục và trong file xuất ra. */
  /*
   * `preset.draftInline` đã bị xoá ở gói "Danh mục dùng số liệu thật".
   *
   * Nó chỉ có một nơi dùng: câu cảnh báo bản thảo dưới bốn con số của màn Danh mục. Nay thị giá
   * ở màn đó lấy thật từ Finbox nên không còn gì để cảnh báo, và ca "khoá mồ côi" trong
   * `i18n.test.ts` bắt được ngay lúc gỡ. `preset.draftTag` và `preset.draftExport` vẫn còn dùng
   * (PresetSheet và file xuất), nên giữ nguyên.
   */
  'preset.draftExport': 'Số liệu đầu vào lấy từ bộ mẫu tự dựng, chưa đối chiếu báo cáo thật.',

  // Dán từ Excel / CSV — WF-11, gói 2.5.2
  // ── Danh mục cá nhân WF-06 (gói 3.4.1) ────────────────────────────────────
  /*
   * Nay còn là TÊN MÀN trên thanh trên (`headerTitleKey()`), không chỉ là `<h1>` trong thân màn.
   * Phụ đề `portfolio.subtitle` đi kèm nó đã bỏ hẳn (chủ dự án chốt 09/09/2026).
   */
  /*
   * 'Danh mục' từ 14/10/2026 — bản vẽ khổ điện thoại của chủ dự án ghi đúng một chữ ấy trên thanh
   * trên. Trước đó là 'Danh mục của tôi'.
   */
  'portfolio.title': 'Danh mục',
  'portfolio.totalValue': 'Tổng giá trị',
  'portfolio.beta': 'Beta danh mục',
  'portfolio.xirr': 'XIRR toàn DM',
  /*
   * ── Nút "?" cạnh Beta danh mục và XIRR toàn DM (19/10/2026) ──────────────────────────────────
   *
   * Chủ dự án hỏi cơ chế của hai dòng ấy, rồi: _"thêm hướng dẫn sử dụng vào đằng sau Beta danh mục
   * và XIRR toàn DM"_. Hai dòng gần như luôn là `_ _` với người mới, và câu lý do dưới chúng đã bỏ từ
   * 29/09/2026 (xem `PortfolioSummary.tsx`), nên trên màn không còn chỗ nào nói chúng là gì, cần nhập
   * gì, và vì sao đang trống. Khung bật ra từ "?" trả lời cả ba, lý do lấy nguyên câu cảnh báo của
   * `summarisePortfolio()` nên luôn kể đúng mã đang thiếu.
   *
   * Chữ dưới đây do Claude viết, CHƯA được chủ dự án duyệt. Đọc kết quả theo khuôn "So với [mốc]: …"
   * của `howToRead`, mốc không kết thúc bằng chữ số.
   *
   * Mục "Cách dùng" của Beta do chủ dự án viết lại cùng ngày (bản cũ "chưa rõ ràng và đọc bị quê
   * mùa"): `openEdit`, `beta.step`, `beta.done` lấy nguyên câu của chủ dự án. `openEdit` dùng chung
   * với XIRR, và `xirr.done` được đồng bộ theo cùng khuôn "Lưu ý: … thì "<tên dòng>" mới hiển thị số
   * liệu." — tên dòng gõ tay, khớp `portfolio.beta` / `portfolio.xirr`; đổi nhãn dòng thì đổi cả đây.
   */
  'portfolio.guide.betaHint': 'Hướng dẫn: Beta danh mục',
  'portfolio.guide.xirrHint': 'Hướng dẫn: XIRR toàn danh mục',
  'portfolio.guide.what': 'Là gì',
  'portfolio.guide.use': 'Cách dùng',
  'portfolio.guide.read': 'Đọc kết quả',
  'portfolio.guide.why': 'Tại sao phần này đang để trống',
  'portfolio.guide.openEdit': 'Bạn hãy sửa một mã: Sửa một mã trong bảng.',
  'portfolio.guide.beta.title': 'Beta danh mục',
  'portfolio.guide.beta.what':
    'Cho biết cả danh mục thường lên xuống mạnh hay nhẹ hơn VN-Index bao nhiêu lần. Con số là beta ' +
    'của từng mã, bình quân theo giá trị: mã chiếm phần lớn danh mục kéo kết quả về gần beta của nó.',
  'portfolio.guide.beta.step': 'Nhập beta của mã vào ô Beta rồi lưu.',
  'portfolio.guide.beta.done':
    'Lưu ý: Mọi mã đều phải có beta thì "Beta danh mục" mới hiển thị số liệu.',
  'portfolio.guide.beta.read':
    'So với mốc 1 lần: trên 1 thì danh mục thường biến động mạnh hơn VN-Index, dưới 1 thì nhẹ hơn.',
  'portfolio.guide.xirr.title': 'XIRR toàn danh mục',
  'portfolio.guide.xirr.what':
    'Lợi suất mỗi năm của cả danh mục. Mỗi mã được tính là một khoản chi (số CP × giá vốn) vào ngày ' +
    'mua, còn toàn bộ giá trị hiện tại là một khoản thu vào hôm nay; XIRR là lãi suất năm làm hai ' +
    'phía ấy cân nhau.',
  'portfolio.guide.xirr.step': 'Nhập ngày mua theo dạng ngày/tháng/năm rồi lưu.',
  'portfolio.guide.xirr.done':
    'Lưu ý: Mọi mã đều phải có ngày mua thì "XIRR toàn DM" mới hiển thị số liệu.',
  'portfolio.guide.xirr.read':
    'So với lãi suất gửi tiết kiệm một năm: cao hơn thì danh mục đang sinh lời hơn gửi tiết kiệm, ' +
    'âm là đang lỗ. Mã mới mua vài ngày làm con số bị phóng đại, vì lãi lỗ của vài ngày được quy ra ' +
    'cả năm.',
  'portfolio.guide.xirr.note':
    'Chưa tính cổ tức và các lần bán bớt. Mua một mã nhiều đợt thì được tính như một lần mua vào ' +
    'ngày sớm nhất.',
  /*
   * ── Thiết kế lại màn Danh mục: mười ba khoá đã XOÁ (12/10/2026) ──────────────────────────────
   *
   * Chủ dự án đưa bản thiết kế mới (hai cột: tab dọc và thẻ tóm tắt bên trái, bảng bên phải) và yêu
   * cầu làm lại. Bản mới bỏ hàng mở rộng, cột Doanh nghiệp, cột Giá trị, ô "Số mã" và mọi mảnh chữ
   * đi liền con số của dòng gọn, nên các khoá sau mất chỗ dùng. Ghi lại giá trị cũ vì ba trong số
   * chúng KHÔNG phải chữ thừa ngay từ đầu — nếu khổ điện thoại quay lại với dòng gọn thì đây là danh
   * sách phải dựng lại:
   *
   *   - `portfolio.count` ('Số mã'), nhãn ô thứ sáu. Số mã nay nằm ở số đếm trên tab (con số
   *     "5 / 50" cạnh tiêu đề bảng cũng từng mang nó, đã bỏ cùng ngày).
   *   - `portfolio.shares` ('CP'), `portfolio.costPrice` ('giá vốn'), `portfolio.weight` ('tỷ
   *     trọng'): mảnh chữ đi liền con số trên dòng gọn dưới 560px.
   *   - `portfolio.colName` ('Doanh nghiệp'), `portfolio.colQuantity` ('Số lượng' — nay là `colShares`,
   *     'Số CP'), `portfolio.colValue` ('Giá trị'): ba cột bảng đã bỏ hoặc đổi tên.
   *   - `portfolio.tickerUnit` ('mã'): chữ sau số đếm trong dải "NẮM GIỮ · 2 mã · giá phiên …".
   *   - `portfolio.betaShort` ('beta') và `portfolio.details` ('Chi tiết'): nhãn ô beta trong khối
   *     mở ra, và tên khả truy cập của nút phủ cả dòng. Không còn khối mở, không còn nút phủ.
   *   - `portfolio.savedAt` ('lưu'): tiền tố của ngày trong dòng phụ. Ngày lưu nay có cột riêng.
   *   - `portfolio.tabHoldings` ('Mã') và `portfolio.tabSaved` ('Công thức'): nhãn tab một chữ.
   *     Tab dọc đủ chỗ cho tên đầy đủ, nên tab dùng thẳng `portfolio.holdings` và
   *     `portfolio.savedTitle` — một nguồn chữ, không hai khoá cùng nội dung chờ lệch nhau.
   *
   * Hệ quả cho ngày mua và beta: chúng chỉ còn thấy trong form Sửa.
   */
  /*
   * Chế độ Cơ bản đang giấu hai ô Beta và XIRR — FR-09.
   *
   * Chữ cố ý khác `list.hiddenByLevel` ("công thức nâng cao đang ẩn") và `detail.hiddenInBasic`
   * ("biến nâng cao đang ẩn"): ba chỗ ẩn ba LOẠI thứ khác nhau, dùng chung một câu thì người
   * đọc không biết mình đang thiếu công thức, thiếu biến hay thiếu con số.
   */
  'portfolio.hiddenByLevel': 'ô nâng cao đang ẩn',
  /*
   * Vừa là tiêu đề `<h2>` của tab Mã, vừa là nhãn của tab dọc ở cột trái — cùng một chữ, một khoá
   * (xem khối mộ chí ở đầu danh sách `portfolio.*`).
   *
   * Từng là 'Mã nắm giữ' (bản thiết kế hai cột, sáng 12/10/2026). Chủ dự án rút lại còn 'Mã' cùng
   * ngày, cho cả tab lẫn tiêu đề, cặp với 'Công thức' ở `portfolio.savedTitle`. Chữ này nay TRÙNG với
   * tiêu đề cột đầu của bảng (`portfolio.colCode`), nên ca kiểm tìm tiêu đề bằng vai heading.
   */
  'portfolio.holdings': 'Mã',
  /*
   * ── Tiêu đề cột của bảng Nắm giữ ──────────────────────────────────────────
   *
   * Chữ VIẾT HOA TOÀN BỘ trong bản thiết kế là việc của CSS (`.colLabel`), không nằm trong chuỗi
   * — cùng luật với `.blockTitle`. Viết hoa trong JS là đổi chính chuỗi mà ca kiểm và trình đọc
   * màn hình dò theo.
   *
   * `colShares` là 'Số CP', bản rút gọn của 'Số cổ phiếu nắm giữ' trong form: cột chỉ rộng chừng
   * mười phần trăm bảng. `colPercent` là 'Lãi/lỗ %': cột ngay sau cột Lãi/lỗ (tiền) và đo cùng thứ ấy
   * theo phần trăm. Từ 12/10/2026 chiều chủ dự án đổi nhãn từ một dấu '%' trần sang đủ chữ: một '%'
   * đứng một mình không nói phần trăm của cái gì, còn trình đọc màn hình xướng cột là "phần trăm".
   *
   * Mộ chí: `portfolio.colActions` ('Thao tác' / 'Actions') — tiêu đề ẨN của cột chở hai nút biểu
   * tượng cuối dòng. Bỏ ngày 13/10/2026 cùng cột ấy, ở cả hai bảng: chủ dự án đổi bảng Mã sang "bấm
   * cả dòng, dấu X hiện khi rê chuột" rồi bảo *"đồng bộ cả bên Công thức nữa chứ không phải mỗi bên
   * mã"*. Bảng Mã giao cột cuối cho ngày mua; bảng Công thức còn bốn cột, kết bằng ngày lưu.
   *
   * `colBuyDate` là 'Ngày mua', trùng chữ với nhãn ô `formBuyDate` của form nhưng là khoá RIÊNG: một
   * bên là tiêu đề cột rộng chừng trăm pixel, một bên là nhãn ô nhập, và bản EN của hai chỗ khác nhau
   * ('Bought on' so với 'Purchase date' — chữ dài hơn thì tràn cột).
   */
  'portfolio.colCode': 'Mã',
  'portfolio.colShares': 'Số CP',
  'portfolio.colCostPrice': 'Giá vốn',
  'portfolio.colPercent': 'Lãi/lỗ %',
  'portfolio.colWeight': 'Tỷ trọng',
  'portfolio.colBuyDate': 'Ngày mua',
  /*
   * ── Tỷ trọng: còn ĐÚNG câu cảnh báo, bỏ câu định nghĩa ────────────────────
   *
   * Mộ chí: `portfolio.weightNote` ('Tỷ trọng là phần giá trị của một mã trên tổng giá trị danh
   * mục, tính theo thị giá chứ không theo vốn đã bỏ ra') BỎ 08/10/2026 theo chủ dự án.
   *
   * Ghi lại vì nó KHÔNG phải một câu thừa ngay từ đầu — nó sinh ra ngày 22/09/2026 để trả lời
   * đúng một câu hỏi của chính chủ dự án ("chưa hiểu tác dụng" khi đọc cột ấy): "6%" đứng trần
   * thì mẫu số có hai lựa chọn hợp lý, giá trị thị trường và vốn đã bỏ ra. Chữ "tỷ trọng" còn
   * mang BA nghĩa trong sản phẩm — phần của một mã trong danh mục, tỷ trọng vốn chủ / vốn nợ của
   * `wacc`, và hệ số làm mượt `k` của `ema-n-phien` — tuy ba nghĩa không bao giờ đứng chung một
   * màn. Nếu câu hỏi ấy quay lại thì chỗ sửa là NHÃN CỘT hoặc một chú giải gắn vào đầu cột, đừng
   * dựng lại một đoạn văn dưới chân bảng.
   *
   * `weightPartial` Ở LẠI, và nó không cùng loại: nó chỉ hiện khi có mã chưa tra được giá, và nó
   * là phần THÀNH THẬT về mẫu số — mã ấy bị coi như 0 nên rơi khỏi tổng, khiến tỷ trọng các mã
   * còn lại cộng đủ 100% trong khi danh mục thì chưa đủ. Im lặng chỗ đó đúng là loại "số sai mà
   * trông có lý" FR-06 dựng ra để chặn. Nay nó đứng một mình, nên câu tự mở đầu bằng chủ ngữ.
   */
  'portfolio.weightPartial':
    'Mã chưa tra được thị giá không nằm trong tổng, nên tỷ trọng đang tính trên phần danh mục đã có giá.',
  /*
   * Chú thích của `<table>` — primitive `Table` bắt buộc có, và đây là câu trình đọc màn hình
   * đọc TRƯỚC khi bước vào bảng. Ẩn khỏi mắt bằng `hideCaption`: trên màn đã có `<h2>` "NẮM GIỮ"
   * ngay trên, in thêm một câu nữa là nói hai lần.
   */
  'portfolio.tableCaption': 'Các mã đang nắm giữ',
  /*
   * ── Ô tìm và nút hành động ở góc phải dòng tiêu đề — MỘT cặp chữ cho cả hai tab ──────────────
   *
   * Chủ dự án, 12/10/2026: *"đồng bộ 2 chức năng này để khi đổi tab thì vẫn giữ nguyên … đổi tên
   * thành 'Tìm kiếm', button kia thành 'Thêm mới'"*. Một chữ làm cả nhãn ẩn lẫn chữ mờ của ô tìm.
   * Việc mỗi thứ làm thì theo tab đang mở — xem `headTools` ở `PortfolioScreen.tsx`.
   *
   * ⚠ Bốn chuỗi riêng từng tab đã mất chỗ trên dòng tiêu đề:
   *   - `portfolio.searchTicker` ('Tìm mã') và `portfolio.savedSearch` ('Tìm công thức hoặc mã'):
   *     XOÁ, thay bằng `portfolio.search`.
   *   - `portfolio.savedNew` ('Tính công thức mới'): XOÁ, thay bằng `portfolio.addNew`.
   *   - `portfolio.add` ('Thêm mã') CÒN, nhưng chỉ làm TIÊU ĐỀ của hộp thoại thêm mã — ở đó nó
   *     nói đúng thứ đang thêm, còn trên nút thì chữ chung "Thêm mới" đã thay.
   *
   * Hai chữ chung này nói ÍT hơn bốn chữ cũ (ô tìm không còn nói tìm theo gì, nút không còn nói
   * thêm cái gì); ngữ cảnh do tiêu đề ngay bên trái gánh. Đó là giá của yêu cầu, đã biết.
   */
  'portfolio.search': 'Tìm kiếm',
  'portfolio.addNew': 'Thêm mới',
  /*
   * ⚠ `portfolio.holdingsCountAria` ('{n} trên {max} mã') đã XOÁ — chủ dự án chốt 12/10/2026.
   *
   * Nó là bản đọc thành lời của con số "5 / 50" đứng cạnh tiêu đề "Mã nắm giữ". Chủ dự án khoanh
   * con số ấy, cùng con số "7" cạnh "Phép tính đã lưu", và bảo xoá: cả hai đã có trên tab ở cột
   * trái. Hệ quả cần biết: trần 50 mã không còn hiện thường trực ở đâu, chỉ còn câu
   * `portfolio.errFull` nói ra lúc chạm trần.
   */
  /* Ô "Tìm kiếm" không khớp mã nào ở tab Mã. Khác `portfolio.empty`: danh mục KHÔNG rỗng. */
  'portfolio.noMatch': 'Không có mã nào khớp.',
  /*
   * Nhãn cột trái, đầu màn (12/10/2026). Nhãn chứ không phải `<h1>`: tên màn do thanh trên dựng
   * (`headerTitleKey()` → `portfolio.title`), và thanh ấy vẫn giữ nguyên. Hai chữ gần nhau là
   * đúng bản thiết kế; nếu thấy thừa thì gỡ MỘT dòng ở `PortfolioScreen.tsx`, không đụng `routes.ts`.
   */
  'portfolio.sideTitle': 'Danh mục',
  /*
   * Tiêu đề của hộp thoại thêm mã. Từng là nhãn của CẢ nút mở hộp thoại ấy; từ 12/10/2026 nút mang
   * chữ chung `portfolio.addNew` ("Thêm mới") — xem khối chú thích ở `portfolio.search`.
   */
  'portfolio.add': 'Thêm mã',
  /*
   * Tên của nút thùng rác trên mỗi dòng bảng Mã — vừa là chú thích khi rê chuột, vừa là nửa đầu của
   * `aria-label` ("Xoá FPT"). Từng là 'Bỏ mã'; chủ dự án sửa ngày 12/10/2026: *"khi hover vào ở màn
   * Mã là xóa chứ không phải bỏ mã"*. Nay cùng chữ với `portfolio.savedRemove` của bảng Công thức —
   * một biểu tượng, một tên, ở cả hai bảng. Hai khoá tách theo bảng, nên đổi chữ bên này thì đổi cả
   * bên kia.
   *
   * Đừng lẫn với `detail.tickerClear` ('Bỏ mã') ở màn chi tiết công thức: đó là thôi theo dõi một mã,
   * không xoá gì khỏi danh mục, và nó giữ nguyên chữ.
   */
  'portfolio.remove': 'Xoá',
  /*
   * Một câu, không hai (08/10/2026, chủ dự án). Vế thứ hai ("Thêm mã đầu tiên để xem tổng giá trị
   * và tỷ trọng") chỉ đường tới đúng cái nút "Thêm mã" đang đứng ngay cạnh nó, và kể ra hai thứ
   * người dùng sẽ thấy sau khi thêm — cả hai đều là chữ thừa cạnh một khối trống.
   */
  'portfolio.empty': 'Chưa có mã nào.',
  /*
   * ⚠ `portfolio.localTag` ("CỤC BỘ") và `portfolio.localOnly` đã XOÁ — chủ dự án chốt 09/09/2026.
   *
   * Ghi lại vì hai khoá này không phải chú thích thường. `localOnly` là chỗ DUY NHẤT sản phẩm nói
   * trên màn rằng mã cổ phiếu rời khỏi máy để tra thị giá, còn số lượng và giá vốn thì không —
   * CLAUDE.md gọi tên nó ở mục "The one network call". Cùng đợt, `settings.data.note` cũng xoá.
   *
   * Cam kết bản thân KHÔNG đổi: chỉ mã cổ phiếu vào request, và ca kiểm ở `src/data/finbox/` vẫn
   * gác điều đó. Thứ mất đi là lời nói ra trên màn. Chỗ rẻ nhất để trả lại từng là một dòng ở khối
   * "Về sản phẩm" của màn Cài đặt, nhưng khối ấy cũng đã bỏ (27/10/2026).
   */
  'portfolio.formCode': 'Mã cổ phiếu',
  // "Số cổ phiếu" trần bị đọc nhầm thành số CP LƯU HÀNH — cụm mà Domain dùng cho
  // `sharesOutstanding`. Thêm "nắm giữ" để hai khái niệm không còn trùng chữ.
  'portfolio.formQuantity': 'Số cổ phiếu nắm giữ',
  'portfolio.formCostPrice': 'Giá vốn một cổ phiếu (₫)',
  'portfolio.formBuyDate': 'Ngày mua',
  /*
   * Nhãn trần, KHÔNG kèm "(để trống nếu chưa biết)" — chủ dự án chốt 14/09/2026 bỏ vế ấy.
   *
   * Nó nói một điều mà dòng gợi ý ngay dưới đã nói đủ và nói rõ hơn ("nếu đã có số, bạn nhập vào đây"),
   * nên đặt trong nhãn là bắt người dùng đọc cùng một câu hai lần — mà lại đọc trước, lúc còn chưa
   * biết beta là gì. Nhãn của một ô nhập nên gọi tên thứ nó nhận, không mang theo hướng dẫn.
   */
  'portfolio.formBeta': 'Beta',
  'portfolio.formSubmit': 'Thêm vào danh mục',
  /*
   * Thêm LÔ MUA cho mã đã có (07/12/2026). Đảo quyết định 10/10/2026 ("mã nào đã thêm rồi thì không
   * cho thêm nữa"): lần ấy cộng dồn im lặng và mất ngày từng lần mua; nay mỗi lần là một lô có ngày
   * và giá riêng, và form nói trước điều đó bằng `portfolio.lotNote` + nhãn nút riêng.
   */
  'portfolio.lotNote':
    '{code} đã có trong danh mục. Lưu sẽ thêm một lô mua mới, giữ riêng ngày và giá.',
  'portfolio.formAddLot': 'Thêm lô mua',
  'portfolio.formAddLotOpen': 'Thêm lô và mở công thức',
  'portfolio.lotsTitle': 'Các lô mua',
  'portfolio.lotRemove': 'Bỏ lô',
  'portfolio.errFullLots': 'Mã này đã đủ {max} lô. Bỏ bớt một lô trước khi thêm lô mới.',
  'portfolio.formCancel': 'Huỷ',
  /*
   * Câu này phải NÓI BETA LÀ GÌ trước, rồi mới nói vì sao người dùng phải tự nhập. Vế cuối từng là
   * "nhập tay nếu bạn đã có số" — đổi 20/10/2026 cùng lượt bỏ cụm "nhập tay" (xem `input.overridden`).
   *
   * Bản trước chỉ có vế thứ hai ("chưa tính tự động được — cần chuỗi lợi suất của cả mã lẫn chỉ số
   * thị trường"), và chủ dự án báo đúng chỗ ấy: người chưa biết beta đọc xong vẫn không biết phải
   * gõ con số gì vào ô. Một câu giải thích vì sao KHÔNG có số chỉ có nghĩa với người đã biết số ấy
   * là gì — mà ô này thì đứng trước cả hai loại người dùng.
   *
   * Con số 1,5 lấy đúng khuôn `meaning` của công thức `beta` trong Registry ("VN-Index tăng hay
   * giảm 1% thì cổ phiếu này thường tăng hay giảm khoảng 1,5%"). Cố ý chép ý chứ không chép chữ:
   * hai chỗ nói cùng một điều bằng cùng một ví dụ thì người đọc gặp lại là nhận ra ngay, còn hai
   * cách giải thích khác nhau cho cùng một khái niệm mới là thứ làm họ ngờ mình hiểu sai.
   *
   * Nhắc VN-Index bằng tên thay vì "chỉ số thị trường": đó là chỉ số mà công thức `beta` thật sự
   * hồi quy theo, và người dùng Việt Nam đọc tên ấy ra ngay.
   */
  'portfolio.betaHint':
    'Beta đo mức mã này nhảy mạnh hay yếu hơn VN-Index: beta 1,5 nghĩa là chỉ số nhích 1% thì mã ' +
    'thường nhích khoảng 1,5%, dưới 1 là nhẹ hơn thị trường. Sản phẩm chưa tự tính được vì cần ' +
    'chuỗi lợi suất của cả mã lẫn chỉ số; nếu đã có số, bạn nhập vào đây.',
  /*
   * `portfolio.priceNote` ("Thị giá lấy từ Finbox theo phiên gần nhất, không phải giá khớp lệnh")
   * đã BỎ — chủ dự án chốt 14/09/2026, cùng đợt với "(để trống nếu chưa biết)" và "cập nhật tức thì".
   *
   * Câu ấy trả lời một câu hỏi chưa ai hỏi, ngay trước khi người dùng kịp chọn mã: lúc ô còn trống
   * thì chưa có thị giá nào trên màn để mà đính kèm điều kiện. Thứ giữ lời hứa "số này cũ tới đâu"
   * không mất đi — nó nằm đúng CẠNH CON SỐ, ở dòng ngày phiên mà `PortfolioScreen` bày khi giá lấy
   * từ bộ nhớ đệm (`PriceState = 'stale'`), và ca kiểm ghim dòng ấy vẫn nguyên.
   *
   * Ô mã ở chế độ SỬA cũng đã bỏ nốt câu của nó (`portfolio.editHint`) trong cùng ngày, nên giờ
   * ô mã KHÔNG còn dòng gợi ý nào ở cả hai chế độ — xem bia mộ của khoá ấy.
   */
  'portfolio.pickCode': 'Chọn mã',
  'portfolio.priceLoading': 'Đang lấy thị giá…',
  'portfolio.priceFailed': 'Không lấy được thị giá từ Finbox.',
  'portfolio.priceRetry': 'Thử lại',

  // ── Lãi/lỗ và vốn — hai thẻ thêm vào bốn thẻ gốc của WF-06 ─────────────────
  'portfolio.totalCost': 'Vốn đã bỏ ra',
  'portfolio.gain': 'Lãi/lỗ',

  /*
   * Tiêu đề cột "Thị giá" của bảng Nắm giữ. (Từng còn là nhãn của lưới số liệu trong khối chi tiết
   * mở ra khi bấm một dòng — khối ấy đã bỏ 12/10/2026, xem mộ chí ở đầu danh sách `portfolio.*`.)
   */
  'portfolio.marketPrice': 'Thị giá',
  /*
   * ⚠ `portfolio.priceMissing` ("chưa có giá") đã XOÁ — chủ dự án chốt 22/09/2026.
   *
   * Câu ấy thế chỗ cả cụm bên phải của dòng gọn khi một mã chưa tra được thị giá. Từ đợt bảng
   * tám cột, mã thiếu giá làm BỐN ô cùng vắng (thị giá, giá trị, lãi/lỗ, tỷ trọng) — lặp câu ấy
   * bốn lần trên một hàng thì không đọc được, mà gộp bốn ô lại bằng `colspan` thì cột gãy ngay
   * hàng đó.
   *
   * Chủ dự án chọn ký hiệu `_ _`, đúng ký hiệu "chưa có số" mà cả sản phẩm đang dùng: _"nếu
   * thiếu thì để _ _ ý là đang chưa có dữ liệu và bên trên có button làm mới"_. Lý do và lối xử
   * lý không mất — chúng dời lên dòng tiêu đề khối, chỗ có nút Làm mới, và `portfolio.priceNone`
   * vẫn nói thành câu khi không mã nào có giá.
   *
   * FR-06 không bị nới: `_ _` không phải một con số, nên không có `0 ₫` nào thế chỗ. Ca kiểm
   * "thiếu thị giá: bốn ô hiện _ _" ghim cả hai vế.
   */
  /*
   * Chỉ còn là TÊN KHẢ TRUY CẬP của nút bút chì trên mỗi dòng ("Sửa FPT") và tiêu đề của hộp thoại
   * sửa — biểu tượng không mang chữ. Cùng chuyện với `portfolio.remove` ở trên.
   */
  'portfolio.edit': 'Sửa',
  /*
   * ── `portfolio.editHint` đã XOÁ (14/09/2026) ──────────────────────────────────────────────
   *
   * "Đổi số lượng, giá vốn, ngày mua hoặc beta. Muốn đổi mã thì bỏ rồi thêm lại." Chủ dự án chốt
   * bỏ, cùng đợt với `portfolio.formulaHint`.
   *
   * Vế đầu kể lại thứ form đã tự bày: bốn ô đổi được đang hiện ngay bên dưới câu ấy. Vế sau là
   * lối đi vòng cho một việc hiếm (đổi mã của một dòng đã có), không đáng một dòng chữ thường
   * trực trên MỌI lượt sửa. Còn việc "mã đang khoá" thì nút mã `disabled` đã nói bằng hình.
   */
  'portfolio.formSave': 'Lưu thay đổi',
  /*
   * ── Mã chờ số liệu (13/10/2026) ───────────────────────────────────────────────────────────
   *
   * Mã lấy từ watchlist tài khoản Finbox về đứng ngay trong bảng Mã nhưng chưa có số lượng và giá
   * vốn (một watchlist chỉ chứa mã). Chủ dự án: *"với những mã đó thì sẽ vẫn sẽ được phân loại vào
   * danh mục nhưng sẽ có màu tượng trưng riêng để khi người dùng bấm vào sẽ hiển thị bảng nhập thêm
   * thông số đang thiếu"*.
   *
   * `portfolio.complete` là TÊN của nút đầu cột thao tác trên dòng ấy ("Nhập số liệu FPT" cho trình
   * đọc màn hình, "Nhập số liệu" khi rê chuột) và là tiêu đề hộp thoại. Không dùng lại "Sửa": chưa có
   * con số nào để sửa. `portfolio.formComplete` là nhãn nút lưu của hộp thoại ấy — không dùng lại
   * "Thêm vào danh mục", vì mã đã nằm trong bảng rồi; bản có mở công thức dùng chung
   * `portfolio.formSaveOpen`.
   */
  'portfolio.complete': 'Nhập số liệu',
  'portfolio.formComplete': 'Lưu số liệu',

  /*
   * ── Cả BA khoá "cộng dồn" đã XOÁ (10/10/2026) ──────────────────────────────────────────────
   *
   * `portfolio.mergeNote` — "Mã này đã có trong danh mục. Thêm nữa sẽ cộng dồn số lượng và tính
   * lại giá vốn bình quân, không tạo dòng thứ hai. Muốn sửa số đang có thì huỷ form, bấm vào mã
   * trong danh sách rồi bấm Sửa."
   * `portfolio.formMerge` — "Cộng thêm vào mã đã có" (nhãn nút lưu)
   * `portfolio.formMergeOpen` — "Cộng thêm và mở công thức" (nhãn nút lưu, nhánh có công thức)
   *
   * Chủ dự án chốt: *"mã nào đã thêm rồi thì không cho thêm nữa chứ không phải hiển button 'Cộng
   * thêm' làm gì"*, và chỉ đích danh câu `mergeNote` để bỏ. Sheet chọn mã nay KHOÁ nút "Chọn" của
   * mã đang giữ (`TickerPickerSheet`), nên `form.code` ở form THÊM không còn đường nào nhận một
   * mã đã có — trạng thái cộng dồn của form tắt theo, và cả ba câu trên hết chỗ hiện.
   *
   * Ba câu ấy sinh ra để chữa một lỗi thật: thao tác THÀNH CÔNG nhưng làm việc khác điều người
   * dùng tưởng (thêm 50 CP rồi thấy dòng cũ nhảy lên 150 CP). Cách chữa mới triệt hơn — không
   * cho xảy ra, thay vì giải thích sau khi đã xảy ra. Muốn đổi số của một mã đang giữ thì bấm
   * vào mã trong danh sách rồi bấm Sửa, và `ticker.held` là chỗ nói mã nào đã có.
   *
   * ⚠ Nếu có ngày cho chọn lại mã đang giữ thì phải dựng lại NHÃN NÚT cùng lúc: `addHolding()`
   * vẫn cộng dồn (xem `portfolio-store.ts`), nên một nút ghi "Thêm vào danh mục" sẽ hứa sai ngay
   * trên đích bấm — đúng lỗi mà `formMerge` từng ra đời để chữa.
   */

  /*
   * Câu lỗi của form.
   *
   * Trước khi có chúng, ba ca hỏng đều IM LẶNG: ô trống thì nút không làm gì, số lượng 0 thì
   * form đóng lại như đã thêm xong, và đủ 50 mã cũng thế. Thao tác hỏng mà trông như thành công
   * là thứ NFR-USA-04 muốn chặn.
   *
   * Con số 50 trong `portfolio.errFull` phải khớp `MAX_HOLDINGS`; `i18n.test.ts` có ca ghim.
   */
  'portfolio.errCode': 'Chọn mã cổ phiếu trước đã.',
  'portfolio.errQuantity': 'Nhập số cổ phiếu nắm giữ, lớn hơn 0.',
  /*
   * 09/11/2026, chủ dự án: thị trường cổ phiếu Việt Nam không mua bán phần lẻ của một cổ phiếu, nên
   * ô số lượng không nhận `5,35`. Hiện ngay khi gõ dấu phẩy, không đợi bấm lưu. Nguyên văn câu do chủ
   * dự án đưa, thay bản đầu "Số cổ phiếu phải là số nguyên, vì không mua bán được phần lẻ của một cổ
   * phiếu." cùng ngày.
   */
  'portfolio.errQuantityWhole': 'Nhập lại, số cổ phiếu phải là số nguyên.',
  'portfolio.errCostPrice': 'Nhập giá vốn một cổ phiếu, lớn hơn 0.',
  'portfolio.errBuyDate': 'Thời gian mua mã là ngày hiện tại hoặc ngày đã qua.',
  /*
   * Ô ngày mua là ô CHỮ từ 13/10/2026 (`DateField`), nên nó có thể mang một chuỗi chưa phải ngày:
   * gõ dở, hoặc ngày không có trên lịch như 31/02. Ô `type="date"` cũ không cho gõ ra thứ ấy nên
   * trước đó không cần câu này. Ví dụ trong câu viết đúng dạng ô in ra, ngày trước tháng.
   */
  'portfolio.errBuyDateFormat':
    'Ngày mua chưa đọc được. Nhập theo ngày/tháng/năm, ví dụ 03/10/2026.',
  'portfolio.errBeta': 'Beta phải là một số (ví dụ 1,1), hoặc để trống nếu chưa biết.',
  'portfolio.errFull': 'Danh mục đã đủ 50 mã. Bỏ bớt một mã trước khi thêm mã mới.',
  /*
   * Lượt nhập mã từ ngoài chạm trần của bảng. Chỉ hiện khi CÓ mã bị bỏ lại, và nêu đích danh từng mã:
   * nhập ba mươi mã mà thấy hai mươi dòng thì người dùng phải biết mười mã kia là mã nào. `{max}` do
   * màn thay bằng `MAX_HOLDINGS`, nên con số không viết cứng ở đây như `portfolio.errFull`.
   */
  'portfolio.importFull': 'Danh mục chỉ chứa {max} mã, nên chưa đưa vào được: {codes}.',

  // ── Trạng thái thị giá: luôn hiện, luôn nói rõ giá thuộc phiên nào ─────────
  /*
   * Viết THƯỜNG từ 22/09/2026: dải trạng thái không còn là một dòng riêng nữa mà đã gộp vào
   * dòng tiêu đề khối, nơi nó là mảnh giữa câu — "NẮM GIỮ · 2 mã · giá phiên 22/09/2026".
   * Đúng luật viết hoa ghi ở docblock phía dưới: mảnh chữ đi liền con số thì viết thường.
   *
   * Gộp chứ không thêm: để nguyên cả hai chỗ thì ngày phiên in hai lần trên cùng một màn, và
   * một helper trong `PortfolioScreen.test.tsx` chờ đúng chữ này sẽ báo "nhiều kết quả" — 13 ca
   * đỏ theo.
   */
  'portfolio.priceSession': 'Giá phiên',
  'portfolio.priceRefresh': 'Làm mới',
  /*
   * Icon Làm mới trên thanh trên ở khổ điện thoại, bên phải icon Tìm kiếm. Lịch sử cùng một ngày
   * (14/10/2026): có theo bản vẽ đầu → chủ dự án gạch ("bỏ icon refect ở đầu đi chỉ để lại icon search")
   * → chủ dự án cho về ("thêm lại icon refresh lên để ở bên phải của icon search"), cùng lúc bỏ ngày phiên
   * và nút 'portfolio.priceRefresh' khỏi chân thẻ tab Mã ở khổ ấy. Tên khác nút ở chân thẻ: một icon
   * không có chữ nào nói nó làm mới cái gì.
   */
  'portfolio.refreshPrices': 'Làm mới giá',
  /*
   * Nút mũi tên mở/đóng ở khổ điện thoại (14/10/2026): cuối mỗi dòng của hai bảng ('Chi tiết FPT')
   * và cuối hàng thu gọn của thẻ tóm tắt. Trạng thái mở/đóng nằm ở aria-expanded, không ở chữ.
   */
  'portfolio.details': 'Chi tiết',
  'portfolio.priceStale': 'Chưa làm mới được thị giá - đang dùng giá đã lưu.',
  /*
   * Nguồn trả lời được nhưng không mã nào có giá. Cố ý KHÁC `portfolio.priceFailed`: ở đây mạng
   * không hỏng, chỉ là Finbox không có mã người dùng nhập — nên lời khuyên là soát lại mã, không
   * phải "thử lại". Lý do đầy đủ đã nằm ở ô "Tổng giá trị"; câu này chỉ giữ cho thanh khỏi trống.
   */
  'portfolio.priceNone': 'Chưa có mã nào tra được thị giá.',
  /*
   * ── Ô chọn công thức trong form thêm/sửa mã ───────────────────────────────
   *
   * `portfolio.formulas` từng là nhãn của một NÚT ở dòng mã; từ đợt gộp luồng thêm mã nó là nhãn
   * của một Ô NHẬP trong form. Giữ nguyên chuỗi vì nó vẫn gọi đúng tên việc, chỉ đổi vai.
   */
  /*
   * "Thêm công thức" chứ không "Tính công thức" — chủ dự án chốt 22/09/2026.
   *
   * Đây là nhãn của một Ô TRONG FORM thêm/sửa mã, không phải một nút chạy ngay. Bấm vào nó chỉ
   * CHỌN một công thức để đính kèm; việc tính chỉ xảy ra sau khi lưu, khi màn điều hướng sang
   * trang công thức ấy. "Tính" hứa một hành động lập tức mà ô này không làm.
   *
   * Nhãn cũ vẫn còn trong vài chú thích kể lại lịch sử nút thứ ba đã bỏ ở dòng mã — ở đó nó đúng,
   * vì đó thật sự là tên của nút ấy khi còn tồn tại.
   */
  'portfolio.formulas': 'Thêm công thức',
  'portfolio.pickFormula': 'Chọn công thức',
  /*
   * ── `portfolio.formulaHint` đã XOÁ (14/09/2026) ───────────────────────────────────────────
   *
   * "Tuỳ chọn. Chọn rồi thì lưu xong sẽ mở thẳng công thức đó với số liệu của mã đã điền sẵn."
   *
   * Vế "tuỳ chọn": ô này không có dấu bắt buộc nào và form gửi được khi bỏ trống — không cần một
   * câu nói ra. Vế "lưu xong sẽ mở": nhãn nút gửi ngay bên dưới đã nói đúng thế
   * (`portfolio.formSubmitOpen` "Thêm và mở công thức" / `portfolio.formSaveOpen` "Lưu và mở
   * công thức"), và nhãn nút thì đọc được ĐÚNG LÚC bấm.
   *
   * ⚠ Hai nhãn ấy nay là chỗ DUY NHẤT nói ra điều đó — dòng phụ của sheet
   * (`portfolio.formulasSubtitle`) cũng đã xoá cùng ngày. Đổi chữ trên hai nhãn thì phải giữ
   * nguyên vế "mở", đừng rút gọn thành "Lưu".
   */
  /*
   * Chữ trên NÚT khi chưa có mã, và bấm vào nó là mở sheet chọn mã thật.
   *
   * Từng để nút `disabled` với chữ "Chọn công thức", và chủ dự án báo "bấm vào không thấy hiệu ứng
   * gì" — một nút hứa một việc rồi im lặng. Nút phải nói đúng thứ nó sắp làm.
   */
  'portfolio.pickCodeFirst': 'Chọn mã cổ phiếu trước',
  /*
   * ⚠ `portfolio.formulaNeedsCode` đã XOÁ — chủ dự án chốt 22/09/2026.
   *
   * "Số ô điền sẵn của mỗi công thức phụ thuộc mã, nên phải có mã rồi mới chọn được. Bấm vào ô
   * này để chọn mã."
   *
   * Đây là lượt HAI của cùng một việc: 14/09/2026 đã bỏ `portfolio.formulaHint`, nay bỏ nốt câu
   * còn lại. Lý do giữ nó khi ấy — "nút hứa một việc khác với chữ trên nhãn ô nên phải có chỗ nói
   * vì sao" — nay chính cái nút gánh: nó in thẳng `portfolio.pickCodeFirst` ("Chọn mã cổ phiếu
   * trước"), tức nói cả việc cần làm lẫn thứ tự phải làm, ngay tại chỗ người dùng đang bấm. Hai
   * dòng chữ cho một ý là một dòng thừa.
   *
   * Hành vi KHÔNG đổi: bấm vào ô lúc chưa có mã vẫn mở sheet chọn mã. `aria-describedby` trỏ vào
   * câu này cũng gỡ theo — trỏ vào một id không tồn tại thì trình đọc màn hình lặng thinh, không
   * lỗi, không cảnh báo, chỉ mất phần mô tả.
   */
  /*
   * ⚠ `portfolio.formulaClear` ('Bỏ chọn công thức') đã XOÁ — 19/10/2026. Nút chữ gạch chân dưới ô
   * "Thêm công thức", chỉ hiện khi đã chọn một công thức. Chủ dự án gọi là "text button thừa". Cái
   * giá đã biết: muốn quay về "không mở công thức nào" thì đóng hộp thoại rồi mở lại (lần mở nào cũng
   * đặt lại ô này). Đừng dựng lại nút chữ này mà không hỏi.
   */
  'portfolio.formSubmitOpen': 'Thêm và mở công thức',
  'portfolio.formSaveOpen': 'Lưu và mở công thức',
  /*
   * "Công thức dùng được" từ 09/11/2026. Mã vẫn nối sau dấu "·" ở chỗ dựng tiêu đề. Lịch sử: "dùng được"
   * → "Công thức sử dụng được với mã này" (19/10/2026, chủ dự án), rồi chủ dự án khoanh câu ấy xuống hai
   * dòng trên điện thoại ngay cả ở 14px (_"đang quá to và bị xuống dòng"_) và chọn bản rút gọn này khi được
   * hỏi. Đo trên Chrome: "· ABS" 183px, "· FUEVFVND" 228px, vừa một dòng ở 360px (chỗ có 241px). "với mã
   * này" bỏ đi vì mã đã đứng ngay sau dấu "·". Đừng nối dài lại mà không đo ở 360px.
   */
  'portfolio.formulasTitle': 'Công thức dùng được',
  /*
   * ── `portfolio.formulasSubtitle` đã XOÁ (14/09/2026) ──────────────────────────────────────
   *
   * "Chọn một công thức — lưu xong sẽ mở với số liệu của mã điền sẵn". Chủ dự án cho là chữ
   * thừa, và đúng: tiêu đề sheet đã nói đây là danh sách công thức, mỗi dòng là một nút bấm rõ
   * ràng, còn vế "điền sẵn" thì từng dòng đã in ra bằng con số thật ("2/2 ô điền sẵn") — cụ thể
   * hơn hẳn câu văn.
   *
   * Điều câu ấy giữ được mà chỗ khác không nói: bấm một dòng là CHỌN chứ không MỞ ngay. Nay
   * nhãn nút gửi form gánh vế đó — `portfolio.formSubmitOpen` ("Thêm và mở công thức") /
   * `portfolio.formSaveOpen` ("Lưu và mở công thức") nói đúng lúc nào thì trang mới mở. Đừng
   * dựng lại dòng phụ này mà không xét hai nhãn ấy trước.
   */
  /*
   * ⚠ `portfolio.formulasFilled` ('ô điền sẵn') đã XOÁ — 19/10/2026. Nó đứng sau cặp số trên mỗi
   * dòng của sheet chọn công thức ("2/2 ô điền sẵn"). Chủ dự án hỏi "điền sẵn nghĩa là gì", nghe giải
   * thích xong thì: _"không cần chú thích điền sẵn làm gì. xóa đoạn đó đi"_. Tỷ lệ ấy vẫn quyết định
   * dòng nào có mặt và thứ tự xếp, chỉ không in ra. Bia mộ `portfolio.formulasSubtitle` ngay trên
   * lấy con số này làm lý do bỏ câu phụ; nay cả hai đều không còn, sheet chỉ có tên công thức.
   */
  'portfolio.formulasNoPrice':
    'Chưa tra được thị giá của mã này, nên các công thức cần giá đã bị lược bớt hoặc điền ít ô hơn.',

  /*
   * ── Cụm tab "Mã · Công thức" và khối "Phép tính đã lưu" ở màn Danh mục ───────
   *
   * Lịch sử của cụm tab, để ai thấy ba khoá `tab*`/`savedEmpty` đừng tưởng đó là đồ cũ bỏ sót:
   *
   *   - 14/09/2026: ba khoá `tabHoldings` · `tabSaved` · `savedEmpty` bị XOÁ hẳn. Chủ dự án bỏ cụm
   *     tab: *"bỏ tabbar đi và giữ lại toàn bộ giao diện và logic thêm mã cổ phiếu cũ"*.
   *   - 15/09/2026: bốn khoá `saved*` dưới đây quay lại kèm khoá tiêu đề mới — nút Lưu ở 111 màn
   *     chi tiết vẫn ghi vào kho mà không còn chỗ nào bày kho ra, và chủ dự án báo đó là lỗi. Danh
   *     sách thành khối thứ hai của màn, không tab; `savedEmpty` không quay lại vì khối chỉ dựng
   *     khi kho có mục.
   *   - 10/10/2026: chủ dự án yêu cầu tách màn thành HAI PHẦN riêng, và chọn hình thức tab. Ba
   *     khoá `tabHoldings` · `tabSaved` · `savedEmpty` quay lại, thêm `savedEmptyAction`. Ô rỗng
   *     đúng chỗ ở đây vì người dùng chủ động bấm sang tab — điều kiện bản tab đầu tiên đã dùng.
   *   - 12/10/2026: thiết kế hai cột. Tab dọc đủ chỗ cho tên đầy đủ nên `tabHoldings` · `tabSaved`
   *     đi tiếp một lần nữa, lần này vì tab dùng thẳng `portfolio.holdings` và `portfolio.savedTitle`.
   *     `savedEmpty` ở lại.
   *   - 12/10/2026, chiều: chủ dự án rút hai nhãn về "Mã" và "Công thức" cho cả tab lẫn tiêu đề —
   *     đúng cặp chữ của bản tab 10/10. Vẫn hai khoá ấy, chỉ đổi chữ. `save.nameHint` và
   *     `save.done` đổi theo vì chúng gọi tên chỗ này.
   *   - 19/10/2026: câu cũ của `savedEmpty` ("Chưa lưu phép tính nào. Mở một công thức, nhập số
   *     liệu rồi bấm “Lưu vào danh mục” để giữ lại kết quả ở đây.") bị XOÁ — chủ dự án gọi là "đoạn
   *     text thừa". Cùng ngày họ hỏi icon "fx" còn lại trong ô rỗng là gì, rồi cho thay icon ấy bằng
   *     chữ "Chưa có công thức". Khoá quay lại với đúng mấy chữ đó, ô rỗng không còn icon. Đừng dựng
   *     lại câu hướng dẫn khi chưa hỏi.
   */
  'portfolio.savedEmpty': 'Chưa có công thức',
  'portfolio.savedEmptyAction': 'Mở danh sách công thức',
  /*
   * Vừa là `<h2>` của tab, vừa là nhãn của tab dọc ở cột trái — xem `portfolio.holdings`. Từng là
   * 'Phép tính đã lưu'; trùng chữ với mục "Công thức" trên thanh điều hướng và với tiêu đề cột đầu
   * của bảng (`portfolio.savedColFormula`), nên dò nó theo vai (tab / heading), đừng theo chữ.
   */
  'portfolio.savedTitle': 'Công thức',
  /*
   * ── Bảng "Phép tính đã lưu" (12/10/2026) ──────────────────────────────────────────────────
   *
   * Hai nút ở cuối dòng: "Mở" dẫn tới màn chi tiết với đúng bộ số đã lưu; "Nạp" cũng dẫn tới đó
   * nhưng chỉ xuất hiện ở dòng mà chuỗi giá trong máy KHÔNG khớp lúc lưu, nơi việc người dùng cần
   * làm là nạp lại chuỗi chứ không phải "xem". Hai nhãn khác nhau để nút nói đúng việc sắp xảy ra.
   * (`portfolio.savedOpen` từng là 'Xem'.)
   *
   * Từ chiều 12/10/2026 ba chữ này KHÔNG còn in trên màn: cả ba nút là biểu tượng (chủ dự án: "đổi
   * text button Mở thành Icon mở để đồng bộ"), và chúng chỉ còn sống trong `aria-label` — "Mở HPG ·
   * P/E", "Nạp …", "Xoá …". Vì thế chúng là thứ duy nhất nói nút làm gì; đừng coi là khoá mồ côi.
   *
   * Từ 13/10/2026 hai nút biểu tượng cuối dòng không còn: bảng được dựng lại theo bảng Mã. "Mở" và
   * "Nạp" nay là tên của LIÊN KẾT bọc tên phép tính ở ô đầu (cả dòng cũng bấm được, cùng một đích),
   * "Xoá" là tên của dấu X đỏ hiện sau tên khi rê chuột. Ba chữ vẫn chỉ sống ở `aria-label` và
   * `title`, và vẫn là thứ duy nhất nói mỗi đích bấm làm gì.
   */
  'portfolio.savedOpen': 'Mở',
  'portfolio.savedReload': 'Nạp',
  'portfolio.savedRemove': 'Xoá',
  /*
   * Dòng phụ dưới tên công thức ở dòng bị cờ, và là LÝ DO của ô Kết quả đang hiện `_ _` (FR-06):
   * chuỗi giá trong máy không còn là chuỗi lúc lưu, nên mở lại sẽ ra con số khác con số đã cất.
   * Từng là 'Cần chuỗi giá'. Bản thiết kế đặt dòng này trong cột "Số liệu dùng", cột đã bỏ.
   */
  'portfolio.savedNeedsSeries': 'Cần nạp lại chuỗi giá',
  'portfolio.savedTableCaption': 'Các phép tính đã lưu',
  'portfolio.savedColFormula': 'Công thức',
  'portfolio.savedColResult': 'Kết quả',
  'portfolio.savedColDate': 'Ngày lưu',
  /* `portfolio.savedSearch` và `portfolio.savedNew` đã xoá 12/10/2026 — xem `portfolio.search`. */
  /*
   * ⚠ Bốn khoá đã XOÁ — chủ dự án chốt 12/10/2026, ngay sau khi bản thiết kế hai cột vào màn:
   *
   *   `portfolio.savedFilterLabel` ('Lọc theo mã'), `portfolio.savedFilterAll` ('Tất cả'),
   *   `portfolio.savedSortNewest` ('Mới nhất trước'), `portfolio.savedSortOldest` ('Cũ nhất trước').
   *
   * Đó là hàng chip lọc theo mã ("Tất cả 7 · BHN 1 · AAA 1") cùng ô chọn chiều sắp xếp nằm trên bảng
   * Phép tính đã lưu; chủ dự án chụp đúng hàng ấy và bảo xoá. Lý do hợp lý: ô tìm bên cạnh đã tìm
   * được theo mã, và kho giữ tối đa 30 phép tính nên một chiều xếp cố định — mới nhất trước — là đủ.
   * `sort.label` ở lại vì danh sách công thức vẫn dùng. Muốn có lại bộ lọc thì hỏi trước, đừng dựng
   * lại từ git: chip là radio thật trong `<fieldset>` và tên khả truy cập cần `{' '}` trước số đếm.
   */
  'portfolio.savedNoMatch': 'Không có phép tính nào khớp.',
  /*
   * Thẻ tóm tắt ở cột trái khi đang ở tab Phép tính đã lưu. Mọi số đếm tính trên TOÀN BỘ kho, không
   * theo chữ đang gõ ở ô tìm: thẻ nói về cái kho có, bảng bên phải mới là thứ lọc được.
   */
  'portfolio.savedStatTitle': 'Đã lưu',
  'portfolio.savedStatUnit': 'phép tính',
  'portfolio.savedStatTickers': 'Trên số mã',
  'portfolio.savedStatFormulas': 'Công thức khác nhau',
  'portfolio.savedStatReload': 'Cần nạp lại chuỗi',
  'portfolio.savedStatLast': 'Lưu gần nhất',

  // ── Chọn mã từ toàn thị trường — gói "Danh mục dùng số liệu thật" ──────────
  'ticker.title': 'Chọn mã cổ phiếu',
  /*
   * ⚠ `ticker.subtitle` đã XOÁ — chủ dự án chốt 22/09/2026.
   *
   * "Toàn bộ mã đang giao dịch, lấy từ Finbox."
   *
   * Vế đầu kể lại thứ danh sách ngay dưới đã tự bày ra; vế sau gọi tên một nhà cung cấp mà người
   * dùng không có việc gì phải biết để chọn được mã. Cùng lượt dọn với `portfolio.formulaNeedsCode`
   * ở trên, và cùng một lý do: chữ nói lại điều màn đã nói.
   *
   * Lưu ý cho ca kiểm: `FormulaDetail.test.tsx` từng dò sheet chọn mã bằng chính câu này
   * (`sheetChua(t('ticker.subtitle'))`), nay dò bằng `ticker.title`.
   */
  'ticker.searchLabel': 'Tìm mã hoặc tên doanh nghiệp',
  'ticker.searchPlaceholder': 'Tìm kiếm…',
  'ticker.pick': 'Chọn',
  /*
   * Nhãn của mã ĐANG GIỮ, và từ 10/10/2026 nó là LỜI TỪ CHỐI chứ không còn là lời báo trước.
   *
   * Trước đó mã đang giữ vẫn chọn được — chọn lại là cộng dồn vào dòng cũ — và nhãn này chỉ nói
   * ra điều đó trước khi bấm. Chủ dự án chốt ngược: *"mã nào đã thêm rồi thì không cho thêm nữa
   * chứ không phải hiển button 'Cộng thêm' làm gì"*. Nay nút bên cạnh xám, và nhãn này là thứ
   * duy nhất nói vì sao, nên nó cũng là `aria-describedby` của nút ấy.
   *
   * Vẫn chỉ hai chữ: dòng đã có mã, tên doanh nghiệp và nút chọn, ở khổ 360px. "đã có" đứng cạnh
   * một nút xám trong sheet mở ra từ form THÊM MÃ thì không còn chỗ nào mà hiểu lệch.
   */
  'ticker.held': 'Đã có',
  /*
   * Nhãn cạnh mã chưa có báo cáo dùng được. Ngắn hết mức: nó đứng trong một dòng đã có mã, tên
   * doanh nghiệp và nút chọn, ở khổ 360px.
   *
   * Hai bản vì bảng mã sinh lúc build và cũ đi mỗi kỳ báo cáo. Còn mới thì nói thẳng "chưa có dữ
   * liệu"; quá một kỳ rồi thì hạ giọng thành "có thể chưa có" — khẳng định một mã hợp lệ là không
   * dùng được thì người dùng bỏ qua nó, và đó là cái giá đắt hơn hẳn một cú bấm thừa.
   *
   * "dữ liệu" chứ không "số liệu" từ 29/09/2026, cùng lượt với `detail.tickerFailed`.
   *
   * Viết hoa chữ đầu từ 21/10/2026 (chủ dự án: _"chữ 'Chưa' cần viết hoa chữ cái đầu chứ"_): dưới
   * 1024px nhãn nay đứng một dòng riêng dưới tên doanh nghiệp. `ticker.held` ("Đã có") cùng khuôn nên
   * viết hoa theo, và bản tiếng Anh của cả ba cũng vậy.
   */
  'ticker.noData': 'Chưa có dữ liệu',
  'ticker.noDataStale': 'Có thể chưa có dữ liệu',
  /** Dòng nghiêng dưới mã khi chuỗi giá của mã chưa đủ cho công thức (25/11/2026). Không nêu điều kiện — chủ dự án bỏ phần "ít nhất N phiên giá" cùng ngày. */
  'ticker.notMeet': 'Mã chưa đáp ứng điều kiện của công thức',
  /*
   * ⚠ `ticker.pickHeld` ("Cộng thêm") đã XOÁ 10/10/2026 — nhãn nút của mã đang giữ.
   *
   * Cùng quyết định với ba khoá `portfolio.*merge*` (bia mộ ở trên, có nguyên văn yêu cầu): mã
   * đang giữ không thêm được nữa, nên nút giữ nhãn "Chọn" và chỉ xám đi. Một nhãn riêng ở đây sẽ
   * hứa một việc mà nút không còn làm.
   */
  'ticker.loading': 'Đang tải danh sách mã…',
  'ticker.noMatch': 'Không có mã nào khớp với từ khóa tìm kiếm.',
  /*
   * Hai lúc chờ có vòng xoay của sheet (13/10/2026): đang lọc theo từ khoá vừa gõ, và đang bày
   * thêm một lượt 20 mã khi cuộn tới đáy. Câu sau chỉ trình đọc màn hình nghe — trên màn là vòng
   * xoay trần. Vì sao có hai khoảng chờ ấy: docblock `SEARCH_DELAY_MS` ở `TickerPickerSheet.tsx`.
   */
  'ticker.searching': 'Đang tìm mã…',
  'ticker.loadingMore': 'Đang tải thêm mã…',
  /*
   * ⚠ `ticker.capped` ("mã", đứng sau cặp số "60/1.649") đã XOÁ 13/10/2026.
   *
   * Nó là đuôi của dòng "60/1.649 mã" dưới danh sách, thứ nói ra rằng sheet chỉ dựng 60 dòng đầu.
   * Chủ dự án đọc dòng ấy ngay sau khi nút ngoài tấm mẫu ghi "Danh sách 1.100 mã khác" và hỏi
   * *"tại sao … bên ngoài ghi là 1000 mã mà lúc vào hiển thị có 60/1649 mã?"*: 60 là số DÒNG đang
   * bày, 1.649 là cả thị trường kể cả mã chưa có dữ liệu, và không số nào trong hai là số mã dùng
   * được. Sheet nay bày dần 20 mã một lượt nên không còn gì bị cắt để phải đếm.
   *
   * Đừng dựng lại một dòng "x/y mã" trong sheet này: cặp số đứng cạnh nhau thì người đọc lấy số
   * trước làm "số mã có".
   */
  'ticker.retry': 'Thử lại',
  'ticker.errorNetwork': 'Không tải được danh sách mã. Kiểm tra kết nối mạng rồi thử lại.',
  'ticker.errorSource': 'Nguồn dữ liệu trả về thứ không đọc được. Thử lại sau ít phút.',
  /*
   * ⚠ `ticker.stale` đã XOÁ — chủ dự án chốt 29/09/2026 ("bỏ đoạn text này đi").
   *
   * "Đang hiện danh sách của lần tải trước, có thể đã cũ."
   *
   * Bỏ câu, giữ hành vi: cache quá 24 giờ mà làm mới hỏng thì sheet vẫn hiện danh sách cũ, chỉ
   * không còn dòng ghi chú. Câu này còn nháy lên ở MỖI lần mở sheet sau 24 giờ, trong lúc lượt làm
   * mới ngầm chưa về.
   *
   * Đừng suy ra từ đây rằng giá cũ cũng được im lặng. Danh sách này chỉ có mã và tên doanh nghiệp,
   * không có con số nào. Giá cũ mà không nói là cũ thì đúng là "con số sai trông như đúng" FR-06
   * cấm, nên ngày phiên vẫn bắt buộc đi kèm, xem `price-cache-store.ts`.
   */

  // ── Bảng dữ liệu WF-05 (gói 3.3.1) ────────────────────────────────────────
  'series.title': 'Chuỗi giá OHLCV',
  'series.subtitle': 'dùng cho Beta / Sharpe / VaR',
  'series.codeLabel': 'Mã cổ phiếu',
  'series.loadPreset': 'Nạp mẫu',
  'series.addRow': 'Thêm dòng',
  'series.use': 'Sử dụng',
  'series.paste': 'Dán Excel/CSV',
  'series.downloadCsv': 'Tải CSV',
  'series.clear': 'Xoá',
  'series.clearTitle': 'Xoá toàn bộ bảng?',
  'series.clearConfirm': 'Thao tác này không hoàn tác được.',
  'series.clearCancel': 'Huỷ',
  'series.clearDo': 'Xoá bảng',
  'series.removeRow': 'Xoá dòng',
  'series.colDate': 'Ngày',
  'series.colOpen': 'Mở',
  'series.colHigh': 'Cao',
  'series.colLow': 'Thấp',
  'series.colClose': 'Đóng',
  'series.colVolume': 'Khối lượng',
  'series.empty':
    'Bảng đang trống. Bấm “Thêm dòng” để nhập từng phiên, hoặc nạp một bộ số liệu mẫu.',
  'series.usable': 'phiên dùng được',
  'series.rowLabel': 'Dòng',
  /* Không còn `series.localOnly` / `series.localTag`: màn bảng dữ liệu bỏ dòng ghi chú
     localStorage (25/08/2026). Câu tương đương ở màn Danh mục (`portfolio.localOnly`) cũng đã bỏ
     ngày 09/09/2026 — nay không màn nào còn dòng cam kết dữ liệu. */
  'series.needMore':
    'Beta và Sharpe cần ít nhất 60 phiên để có ý nghĩa thống kê. Hiện chưa đủ, kết quả sẽ báo thiếu dữ liệu.',

  /* Biểu đồ nến và cột kiểm dữ liệu — bản vẽ "Chuỗi giá OHLCV" của chủ dự án (10/09/2026). */
  'series.chartLabel': 'Biểu đồ nến của chuỗi giá',
  'series.chartBlank':
    'Chưa có phiên nào vẽ được. Điền giá đóng cửa, hoặc sửa những dòng đang lỗi.',
  'series.sessions': 'phiên',
  'series.overPeriod': 'cả kỳ',
  'series.rangeLabel': 'Khoảng thời gian',
  'series.range.1m': '1T',
  'series.range.3m': '3T',
  'series.range.6m': '6T',
  'series.range.all': 'Cả chuỗi',
  /* Nút ghi "1T" nhưng cắt theo SỐ PHIÊN — xem docblock `CandleRange`. Nói ra, đừng để đoán. */
  'series.rangeHint': 'Số phiên gần nhất:',
  'series.rangeAllHint': 'Toàn bộ chuỗi trong bảng',
  'series.legendUp': 'Phiên tăng',
  'series.legendDown': 'Phiên giảm',
  'series.legendLast': 'Đóng cửa gần nhất',
  /*
   * Từng là "phiên lỗi — chưa vẽ, sửa ở bảng dưới". Chủ dự án bảo xoá phần đuôi ngày 16/10/2026
   * như chữ dư: chấm đỏ và con số đã nói có phiên bị bỏ, còn cột "Kiểm tra dữ liệu" ngay dưới gọi
   * tên từng dòng kèm nút "Tới dòng N".
   */
  'series.legendSkipped': 'phiên lỗi',

  'series.tableTitle': 'Bảng số liệu',
  /*
   * Mộ chí: `series.tableHint` ("Mới → cũ · sửa trực tiếp trong ô"), dòng nhỏ cạnh tiêu đề "Bảng số
   * liệu". Chủ dự án bảo xoá ngày 16/10/2026 như chữ dư: cột Ngày đã cho thấy thứ tự, và ô có viền
   * đã cho thấy gõ được.
   */
  'series.checkTitle': 'Kiểm tra dữ liệu',
  'series.checkFloor': 'Beta, Sharpe',
  'series.checkCap': 'tối đa',
  'series.goToRow': 'Tới dòng',
  'series.allGood': 'Không dòng nào đang lỗi.',

  'xirr.tableTitle': 'Dòng tiền',
  /*
   * `xirr.hint` ('Số âm là tiền chi ra, số dương là tiền thu về — dòng cuối thường là giá trị hiện
   * tại.') ĐÃ BỎ ngày 15/10/2026, cùng hai câu "Thiếu ngày của dòng tiền này." / "Thiếu số tiền — âm
   * là chi ra, dương là thu về." mà bảng in dưới mỗi dòng còn trống. Chủ dự án gọi cả ba là "đoạn
   * text dư thừa": bảng mở ra với hai dòng trống, nên hai câu "Thiếu …" hiện ngay từ đầu cho từng
   * dòng, nhắc lại đúng điều ô trống đã cho thấy. Hai câu kia vẫn nằm trong `cashflow-series.ts` vì
   * mã lỗi của chúng còn quyết dòng nào dùng được; `XirrBody` chỉ không in chúng nữa. Câu của
   * ngày gõ sai, số tiền bằng 0 và ngày trùng vẫn in: thiếu chúng thì dòng bị đánh dấu "!" mà
   * không ai biết vì sao.
   */
  'xirr.addRow': 'Thêm dòng',
  'xirr.removeRow': 'Xoá dòng',
  'xirr.colDate': 'Ngày',
  'xirr.colAmount': 'Số tiền (₫)',
  'xirr.rowLabel': 'Dòng',
  /** Dòng tiền đổi dấu nhiều lần có thể có hai suất sinh lợi; `{r}` là suất còn lại (30/11/2026). */
  'xirr.otherRoot':
    'Dòng tiền này còn một suất sinh lợi khác là {r}. Khi dòng tiền đổi dấu nhiều lần, phương trình có hơn một nghiệm; số trên là nghiệm tìm được từ mốc 10%.',
  /*
   * `xirr.usable` ("N / M dòng tiền dùng được" dưới bảng) ĐÃ BỎ cùng ngày 15/10/2026 — chủ dự án:
   * "không cần chú thích". Cờ "!" trên từng dòng đã chỉ ra dòng nào chưa dùng được.
   */

  /*
   * Nút lịch của ô ngày (`DateField` ở form Danh mục, `DateCell` ở bảng dòng tiền XIRR). Ô ngày là
   * ô chữ in ngày/tháng/năm từ 13/10/2026; nút này mở bảng lịch của trình duyệt để chọn bằng chuột.
   * Tên của nút, in ở `title`; `aria-label` ghép thêm tên ô đứng trước.
   */
  'date.openCalendar': 'Chọn ngày trên lịch',

  /*
   * Dán dữ liệu — WF-11.
   *
   * Câu chữ viết lại trọn ngày 22/09/2026, rồi cắt bớt ngay trong ngày.
   *
   * Lượt một thêm hai dòng chỉ dẫn ('paste.help1' / 'paste.help2') nói ra lấy dữ liệu ở ĐÂU và
   * cần TỐI THIỂU cột nào. Chủ dự án bác thẳng: "tôi cũng chả muốn đọc vì mô tả quá quê mùa,
   * lạc hậu". Lượt hai bỏ cả hai dòng ấy cùng với ô văn bản mà chúng sinh ra để bù — chỗ nhập
   * giờ là lưới ô, và những gì hai dòng kia phải nói bằng lời thì lưới tự nói bằng hình: tên
   * cột nằm ở đầu cột, hình dạng cần gõ nằm làm chữ mờ ngay trong ô sẽ gõ.
   */
  /*
   * Tên sheet là "Bảng dữ liệu", không còn "Dán dữ liệu" (chủ dự án, 14/10/2026: _"đổi lại tên bảng này là
   * Bảng dữ liệu chứ không phải là Dán dữ liệu"_). Trùng tên màn `/du-lieu/` (WF-05) là có chủ ý của chủ
   * dự án: sheet là cùng một bảng giá, nhập ngay tại chỗ. Khoá vẫn tên `paste.*` để khỏi đổi cả họ khoá.
   */
  'paste.title': 'Bảng dữ liệu',
  /*
   * Mộ chí: `paste.subtitle` ("Gõ vào lưới, hoặc dán từ Excel bằng Ctrl + V"), phụ đề dưới tên sheet.
   * Chủ dự án bảo xoá ngày 14/10/2026: _"xóa cả đoạn text thừa hướng dẫn này đi"_, cùng lượt thu gọn
   * lưới. Lưới trống đã có chữ mờ ví dụ ở dòng đầu; sheet không còn câu hướng dẫn nào.
   */
  'paste.sample': 'Dữ liệu mẫu',
  'paste.loadCsv': 'Tải file CSV',
  /*
   * Mộ chí: `paste.columnsBtn` ("Cột"), nút "Cột 6/6" mở bảng gán loại cho từng cột của lưới. Chủ dự án
   * gạch chéo cả nút lẫn bảng ngày 20/10/2026: _"bỏ tính năng mở cột này đi"_. Lưới luôn đủ sáu cột theo
   * thứ tự cố định nên bảng ấy chỉ nhắc lại tên ở hàng tiêu đề; đầu cột nay là nút sắp xếp.
   */
  'paste.clear': 'Xoá hết',
  /*
   * Mộ chí: `paste.viewing` ("Đang xem dòng") và `paste.inTotal` ("trong") — câu "Đang xem dòng 1 – 8
   * trong 249" mở đầu thanh trạng thái dưới lưới. Chủ dự án bảo xoá ngày 14/10/2026: _"xóa text thừa
   * này đi"_. Thanh cuộn của lưới đã nói đang ở đâu, câu xác nhận đã nói đọc được bao nhiêu phiên.
   */
  'paste.badRows': 'dòng lỗi',
  'paste.seeBad': 'Xem',
  'paste.skipBad': 'Bỏ qua',
  /* Chữ mờ của ô còn trống giữa một dòng đã có dữ liệu — để trống hẳn thì đọc ra như hết bảng. */
  'paste.emptyCell': '– –',
  'paste.gridCaption': 'Lưới nhập chuỗi giá: mỗi dòng một phiên, bấm tên cột để sắp xếp',
  'paste.rowNo': 'Dòng',
  /*
   * Chữ mờ trong ô, chỉ đặt ở dòng đầu.
   *
   * Đây là thứ thay cho hai dòng chỉ dẫn đã bỏ: hình dạng cần gõ nằm ngay trong ô sẽ gõ, không
   * phải một câu dặn ở trên. Viết theo quy ước số Việt Nam — dấu phẩy thập phân, dấu chấm ngăn
   * nghìn — vì ví dụ kiểu Excel tiếng Anh dạy sai đúng chỗ hay đọc sai nhất.
   */
  'paste.egDate': '15/07/2026',
  'paste.egPrice': '25,4',
  'paste.egVolume': '1.000.000',
  'paste.column': 'Cột',
  /*
   * Nhãn HIỂN THỊ của từng vai trò cột. Bản gốc là `COLUMN_LABELS` ở Domain — một ca kiểm
   * trong i18n.test.ts giữ hai bên khớp từng chữ. Từ vựng ĐOÁN cột từ header dán vào
   * (`HEADER_WORDS`) là chuyện khác, vẫn nằm nguyên trong Domain.
   *
   * ĐÚNG SÁU khoá. `paste.col.ignore` ("Không dùng") đã BỎ ngày 13/10/2026: chủ dự án khoanh ô
   * chọn "Cột 6 · Không dùng" và hỏi nó là cái gì — *"tạo đủ dữ liệu của 6 cột là thôi không cần
   * tạo gì nữa và cũng không thể tạo được thêm nữa. nếu khách nạp thừa thêm 1 cột dữ liệu chưa rõ
   * tên thì cứ tạo thêm 1 cột thừa ra đó"*. Chữ ấy từng đứng ở hai chỗ: là lựa chọn thứ bảy của ô
   * chọn vai trò cột, và là nhãn của cột máy không đoán ra. Chọn nó cho một cột là số liệu của
   * cột ấy không được nạp, không có gì báo. Nay ô chọn có sáu lựa chọn và chọn là đổi chỗ hai
   * cột; cột thừa hiện dưới tên của chính nó trong dữ liệu đã dán, không có tên thì là "Cột 7".
   * Đừng dựng lại một lựa chọn "bỏ cột" dưới chữ nào khác — xem `PasteImportSheet.tsx`.
   *
   * `paste.needClose` ("Chưa cột nào được đặt là Giá đóng cửa…") đi theo: lưới luôn có đủ sáu
   * vai trò nên câu ấy không còn ca nào để hiện.
   */
  'paste.col.date': 'Ngày',
  'paste.col.open': 'Giá mở cửa',
  'paste.col.high': 'Giá cao nhất',
  'paste.col.low': 'Giá thấp nhất',
  'paste.col.close': 'Giá đóng cửa',
  'paste.col.volume': 'Khối lượng',
  /*
   * Tên NGẮN in trên đầu cột, theo bản vẽ của chủ dự án (20/10/2026). Tên đầy đủ ở trên vẫn là tên đọc
   * được của nút sắp xếp và của từng ô ("Giá đóng cửa, Dòng 3").
   */
  'paste.short.date': 'Ngày',
  'paste.short.open': 'Mở',
  'paste.short.high': 'Cao',
  'paste.short.low': 'Thấp',
  'paste.short.close': 'Đóng',
  'paste.short.volume': 'KL',
  /*
   * Bia mộ 23/12/2026: `paste.yearOne` ("Năm {nam}") và `paste.yearRange` ("Từ năm {tu} tới {den}")
   * đã bỏ. Từ 20/10/2026 ô ngày ở điện thoại chỉ in ngày/tháng và năm đứng một lần trên lưới; QA
   * (sheet "Issue Faculator" dòng 199) báo bảng trải hai năm thì không biết dòng nào thuộc năm nào.
   * Chủ dự án chọn in dd/mm/yy trong ô và bỏ dòng năm. Đừng dựng lại dòng ấy.
   */
  /*
   * Mộ chí: `paste.validRows` ("phiên đọc được"), `paste.rangeFrom` ("từ"), `paste.rangeTo` ("tới") —
   * câu "250 phiên đọc được, từ 12/09/2025 tới 15/09/2026" ở thanh dưới lưới. Chủ dự án bảo xoá ngày
   * 20/10/2026. Số phiên còn trên nút Nạp, khoảng năm còn ở dòng năm trên lưới.
   */
  'paste.reordered': 'Dữ liệu xếp phiên mới trước. Đã đảo lại cho chuỗi chạy từ cũ tới mới.',
  /*
   * Mộ chí: `paste.orderUnknown` ("Không đọc được thứ tự phiên. Hãy chắc phiên cũ nhất nằm trên cùng,
   * nếu ngược thì kết quả sẽ sai.") — chủ dự án bảo xoá ngày 17/11/2026. Bỏ câu, giữ hành vi: khối
   * dán không có cột ngày vẫn đọc là `order: 'unknown'`, chỉ không còn dòng nhắc.
   */
  'paste.styleAsk': 'Số này đọc là bao nhiêu?',
  'paste.preamble': 'Đã bỏ phần đầu không phải dữ liệu:',
  'paste.skippedRows': 'dòng bỏ qua',
  'paste.truncated': 'Chỉ giữ được phần gần đây nhất, đã bỏ:',
  'paste.rows': 'dòng',
  'paste.cancel': 'Huỷ',
  'paste.import': 'Nạp',

  // Xuất PDF — WF-12, gói 2.5.3
  /*
   * Mộ chí (17/11/2026, lượt hai): cả sheet "Xuất kết quả" bỏ — `export.title` ("Xuất kết quả"),
   * `export.withChart` ("Kèm biểu đồ"), `export.withDetails` ("Kèm bảng biến & giải thích"),
   * `export.doPdf` ("Xuất PDF") và `export.working` ("Đang tạo PDF…"). Chủ dự án: _"phần tải về bây giờ
   * ko cần cái này nữa. bấm tải về thì tự động trả về pdf luôn"_. Nút Export trên màn chi tiết xuất
   * PDF ngay, file luôn kèm biểu đồ (khi màn đang vẽ hình), bảng biến và giải thích. Chỉ còn câu lỗi.
   */
  /*
   * Mộ chí (17/11/2026): `export.formatLabel` ("Định dạng file"), `export.pdf` ("PDF A4"),
   * `export.pdfHint` ("in được"), `export.png` ("PNG"), `export.pngHint` ("chia sẻ nhanh"),
   * `export.doPng` ("Xuất PNG") và `export.chartNone` ("Công thức này không có biểu đồ."). Chủ dự án bỏ
   * định dạng PNG (_"bỏ dạng png đi. chỉ cho xuất file pdf"_), nên không còn thẻ định dạng nào để chọn;
   * PDF nay là file thật dựng bằng pdf-lib chứ không đi qua hộp in. Câu dự phòng biểu đồ không còn
   * chỗ dùng: công tắc "Kèm biểu đồ" đã khoá khi màn không vẽ hình (16/11/2026).
   */
  /*
   * Mộ chí: `export.withChartHint` ("Ảnh biểu đồ của công thức, nếu công thức đó có vẽ"),
   * `export.withDetailsHint` ("Ý nghĩa từng biến và phần giải thích cho người mới"),
   * `export.disclaimerLocked` ("Miễn trừ tự động đính kèm") và `export.disclaimerLockedDetail`
   * ("Không thể tắt — mọi file xuất ra đều mang tuyên bố miễn trừ."). Chủ dự án khoanh cả ba chỗ trên
   * sheet Xuất kết quả: _"xóa các phần khoanh đỏ đi"_ (28/10/2026). Bỏ câu, giữ hành vi: miễn trừ vẫn
   * gắn vào mọi file xuất (`buildExportDocument()` luôn kết thúc bằng khối miễn trừ), chỉ là sheet không nói ra
   * nữa — cùng lối `quiz.localOnly`. Đừng dựng lại mà không hỏi.
   */
  // Dải thông báo ở đáy màn khi nút Export không dựng được file (không tải được font, chặn tải xuống).
  'export.failed': 'Chưa xuất được file. Trình duyệt có thể đang chặn tải xuống.',

  /*
   * ── Sheet "Lưu vào danh mục" ───────────────────────────────────────────────
   *
   * Con số 30 trong `save.errFull` phải khớp `MAX_SAVED_CALCS`; `i18n.test.ts` có ca ghim,
   * y như cách con số 50 của `portfolio.errFull` đang được ghim theo `MAX_HOLDINGS`.
   */
  'save.title': 'Lưu vào danh mục',
  /*
   * `save.subtitle` ("Giữ lại bộ số liệu và kết quả này để mở lại sau") và `save.nameHint` ("Tên
   * hiện ở tab Công thức của màn Danh mục.") đã BỎ ngày 15/10/2026 — chủ dự án gọi cả hai là "text
   * dư thừa". Tiêu đề "Lưu vào danh mục" đã nói việc sheet làm, còn chỗ tên hiện ra thì người dùng
   * thấy ngay sau khi lưu, qua `save.done` và việc màn tự chuyển sang Danh mục. Cùng lối với
   * `quiz.lead` và `preset.seriesOnlyNote`: bỏ câu, giữ hành vi.
   *
   * `save.done` vẫn gọi đúng TÊN CHỖ mà người dùng sẽ thấy ngay sau khi lưu, nên nó đi theo nhãn của
   * tab ("Danh mục › Công thức" từ 12/10/2026). Đổi `portfolio.savedTitle` mà quên câu này là để lại
   * một lời chỉ đường tới cái tên không còn.
   */
  'save.nameLabel': 'Đặt tên cho phép tính',
  /*
   * `save.suggestions` ("Gợi ý tên") đã BỎ ngày 13/10/2026, cùng hàng chip mang nó. Chủ dự án: *"bỏ
   * phần gợi ý tên khi lưu công thức đi, để gọn gàng hơn"*. Ô tên vẫn được điền sẵn gợi ý đầu tiên,
   * nên không có gì phải nói thêm bằng lời — lý do giữ việc điền sẵn ở docblock `SaveCalcSheet`.
   */
  'save.submit': 'Lưu vào danh mục',
  'save.done': 'Đã lưu vào Danh mục › Công thức.',
  'save.goToPortfolio': 'Xem trong danh mục',
  'save.errEmpty': 'Đặt một cái tên trước đã - tên trống thì sau này không tìm lại được.',
  'save.errDuplicate': 'Đã có một phép tính tên này. Đặt tên khác để hai mục không lẫn nhau.',
  'save.errFull': 'Đã lưu đủ 30 phép tính. Xoá bớt một mục trong danh mục trước khi lưu thêm.',
  /*
   * `save.errNoResult` ("Kết quả đang báo lỗi nên chưa lưu được. Sửa số liệu cho tới khi có kết quả
   * rồi lưu lại.") đã BỎ ngày 21/10/2026 — chủ dự án: _"bỏ đoạn giải thích này đi"_. Bỏ câu, giữ hành
   * vi: kết quả lỗi thì ô tên và nút Lưu vẫn khoá, vì cất một con số sai rồi bày nó ra tab Danh mục —
   * nơi không có ô nhập nào để thấy nguyên nhân — đúng là thứ FR-06 chặn. Khối tóm tắt của tấm đã in
   * `_ _` ở chỗ con số. Ca "kết quả đang lỗi…" ở `SaveCalcSheet.test.tsx` ghim câu không quay lại.
   */
  'save.failed':
    'Chưa lưu được. Trình duyệt có thể đang chặn bộ nhớ cục bộ hoặc đã hết dung lượng.',

  /* Nhãn chữ của công tắc. Luôn hiện cạnh nút gạt để trạng thái không phụ thuộc màu
     (NFR-USA-06) — cùng cách `inputs/Toggle` đang làm với nhãn của từng biến. */
  'switch.on': 'Bật',
  'switch.off': 'Tắt',

  /*
   * Khối "Công thức dùng hằng ngày" — FR-20, nay là khối ĐẦU của màn Công thức.
   *
   * Toàn bộ khoá `home.*` đã bỏ ngày 15/09/2026 cùng trang chủ riêng: ô tìm chỉ-lọc-kệ, lưới
   * "Duyệt theo nhóm", khối "Công cụ" và `<h1>` ẩn.
   *
   * Cũng ngày ấy chủ dự án bỏ hai dòng chữ phụ của kệ vì dư thừa: `shelf.personalNote` ("Những công
   * thức bạn hay mở đã được đưa lên đầu. Lịch sử này nằm trên máy bạn…") và `tools.data` /
   * `tools.dataHint` (link "Bảng dữ liệu · Nhập hoặc dán chuỗi giá OHLCV…"). Đó là quyết định có chủ
   * đích, không phải khoá rơi mất: việc cá nhân hoá vẫn được nói ở màn Cài đặt (`data.usage.note`),
   * và bảng dữ liệu vẫn vào được từ màn chi tiết của công thức dùng chuỗi giá.
   */
  'shelf.title': 'Công thức dùng hằng ngày',
  /* Nút cuối hàng tiêu đề kệ — bày nốt các ô đang ẩn ngay tại chỗ; bấm lần nữa thì `shelf.collapse`. */
  'shelf.seeAll': 'Xem tất cả',
  'shelf.collapse': 'Thu gọn',

  // Màn cài đặt — WF-13, gói 3.6.1
  'settings.mode.title': 'Chế độ hiển thị',
  /*
   * "Cơ bản/Nâng cao" và "Sáng/Tối" có gạch chéo, không còn chữ "hay" (27/10/2026, chủ dự án:
   * _"Cơ bản/Nâng cao. Sáng/Tối."_). Gạch chéo ở đây là chữ thường của một nhãn, không đứng cạnh
   * công thức nào, nên không vướng luật "không dùng / trong bảng ký hiệu".
   */
  'settings.mode.label': 'Cơ bản/Nâng cao',
  /*
   * `settings.mode.hint` ("Nâng cao mở thêm công thức phức tạp, toàn bộ biến nâng cao, chuỗi định
   * giá, và ô Beta / XIRR ở màn Danh mục.") đã XOÁ — chủ dự án khoanh nó ngày 27/10/2026: _"bỏ các
   * phần tôi khoanh đỏ đi"_, cùng lượt với `settings.units.scheduleHint` và cả khối "Về sản phẩm".
   * Hàng Cơ bản/Nâng cao nay chỉ còn nhãn và cụm nút. Điều câu ấy nói vẫn đúng trong mã (FR-09).
   */
  'settings.theme.label': 'Sáng/Tối',
  'settings.units.title': 'Đơn vị & biểu thị',
  'settings.units.scale': 'Đơn vị tiền trong bảng',
  /*
   * `settings.theme.hint` và `settings.units.scaleHint` đã xoá — chủ dự án chốt 09/09/2026.
   *
   * Câu theme mang một vế KHÔNG suy ra được từ nhãn: file xuất luôn nền sáng dù giao diện đang tối.
   * Vế ấy nay chỉ còn trong mã (`src/ui/sheets/pdf/ve-pdf.ts`), người dùng không được báo trước.
   */
  'settings.units.schedule': 'Biểu phí giao dịch',
  /*
   * `settings.units.scheduleHint` ("Dùng cho màn lợi nhuận ròng sau phí & thuế. Nguồn: Market
   * Config.") đã XOÁ cùng lượt 27/10/2026 (xem `settings.mode.hint` ngay trên). Màn Cài đặt truyền
   * `hint={null}` cho `FeeScheduleField`, nên hàng biểu phí ở đây không có dòng phụ nào; dòng nguồn
   * `fee.scheduleNote` của màn lợi nhuận ròng (CON-10) KHÔNG đổi.
   */
  /* `settings.data.note` đã xoá cùng đợt với dải "CỤC BỘ" — xem docblock ở `portfolio.formCode`. */
  /*
   * "Dữ liệu của bạn" chứ không còn "Dữ liệu trên máy" — chủ dự án chọn 14/09/2026, khi khối này
   * rút xuống còn tiêu đề và một nút xoá (`HIEN_KHOI_DU_LIEU`).
   *
   * Vế "trên máy" đi cùng bản kiểm kê chín kho: lúc ấy tiêu đề phải nói kho nằm ĐÂU. Bản rút gọn
   * không kể kho nào cả, nên thứ cần nói là dữ liệu ấy THUỘC VỀ AI — và đó cũng là vế hợp với một
   * nút xoá sạch.
   */
  'settings.data.title': 'Dữ liệu của bạn',
  /* `settings.about.title` ("Về sản phẩm") đã XOÁ cùng khối của nó — xem mộ chí `about.*` dưới. */

  /*
   * ── Mỗi kho một CÂU nói trong đó có gì, không phải khoá kho và độ dài chuỗi ─────────────────
   *
   * Dòng phụ trước đây in `ffb.prefs.v1 · 98 ký tự`. Chủ dự án chỉ vào đúng dòng ấy: *"đang không
   * hiểu vùng khoanh tròn biểu thị cho cái gì. không có nghĩa"*. Cả hai vế đều là thứ chỉ người
   * viết mã đọc được — tên khoá là chi tiết cài đặt, còn "ký tự" là độ dài chuỗi JSON, một con số
   * không trả lời câu hỏi nào người dùng đang hỏi.
   *
   * Câu thay vào phải trả lời đúng hai điều: **trong đó có gì** và **nó từ đâu ra** (tức xoá đi
   * thì mất thao tác nào của mình). Viết bằng danh từ đời thường, và gọi đúng TÊN MÀN nơi dữ liệu
   * ấy sinh ra, để người dùng nối được với việc họ đã làm.
   *
   * `data.chars` đã bỏ cùng con số ấy; `i18n.test.ts` có ca bắt khoá mồ côi nên đừng để lại.
   */
  'data.prefs': 'Tuỳ chọn hiển thị',
  'data.prefs.note':
    'Chế độ hiển thị, ngôn ngữ, giao diện sáng/tối, đơn vị và biểu phí bạn đã chọn.',
  'data.recent': 'Từ khoá đã tìm',
  /* Một kho cho cả hai ô tìm từ khi trang chủ gộp vào màn Công thức — `data.recentHome` đã bỏ. */
  'data.recent.note':
    'Tên công thức bạn đã chọn khi tìm ở màn Công thức hoặc màn Tìm kiếm, giữ lại để lần sau bấm cho nhanh.',
  'data.series': 'Chuỗi giá đã nhập',
  'data.series.note': 'Bảng giá theo từng phiên bạn nhập, dán hoặc nạp ở màn Bảng dữ liệu.',
  'data.portfolio': 'Danh mục cá nhân',
  'data.portfolio.note': 'Các mã bạn đã thêm vào Danh mục, kèm số lượng, giá vốn và ngày mua.',
  // Kho mã chờ số liệu — đứng ngay sau Danh mục vì trên màn chúng là một bảng.
  'data.pending': 'Mã chờ nhập số liệu',
  'data.pending.note':
    'Các mã đưa vào Danh mục từ danh sách theo dõi, chưa có số lượng và giá vốn.',
  'data.portfolioSort': 'Cách sắp bảng Mã',
  'data.portfolioSort.note': 'Cột bạn bấm để sắp bảng Mã ở Danh mục, và chiều sắp.',
  'data.saved': 'Phép tính đã lưu',
  'data.saved.note': 'Những phép tính bạn bấm Lưu ở màn công thức, kèm tên bạn đặt cho chúng.',
  'data.savedSort': 'Cách sắp bảng Công thức',
  'data.savedSort.note': 'Cột bạn bấm để sắp bảng Công thức ở Danh mục, và chiều sắp.',
  'data.drafts': 'Số đang nhập dở',
  'data.drafts.note':
    'Số bạn vừa nhập ở màn công thức, giữ tạm để mở bảng dữ liệu hay trang hướng dẫn rồi quay lại không phải nhập lại từ đầu.',
  'data.usage': 'Công thức đã mở',
  'data.usage.note':
    'Công thức bạn hay mở, dùng để xếp lại khối Công thức dùng hằng ngày theo thói quen.',
  'data.quiz': 'Kết quả kiểm tra hiểu bài',
  'data.quiz.note':
    'Số câu đúng và những câu bạn trả lời sai ở khối Kiểm tra hiểu bài cuối màn công thức.',
  'data.tickers': 'Danh sách mã',
  'data.tickers.note':
    'Danh sách mã của sàn, tải về một lần cho ô tìm mã chạy nhanh và vẫn dùng được khi mất mạng.',
  'data.prices': 'Giá đã lưu',
  'data.prices.note':
    'Giá phiên gần nhất của các mã trong Danh mục, giữ lại để vẫn xem được khi mất mạng.',
  'data.empty': 'Chưa có gì',
  'data.remove': 'Xoá',
  'data.clearAll': 'Xoá toàn bộ dữ liệu trên máy',
  /*
   * Thanh hoàn tác sau khi xoá MỘT kho (đợt 13).
   *
   * Bốn mẩu rời chứ không một câu trọn: `t()` không nội suy tham số (xem `i18n/index.ts`), mà
   * câu này phải ghép cả tên kho lẫn số giây đang đếm ngược. Ghép ở component, đúng nếp đã dùng
   * cho câu đếm kết quả ở trang chủ.
   * Ghép ra: "Đã xoá · Từ khoá đã tìm · còn 5 giây".
   */
  'data.removed': 'Đã xoá',
  'data.undo': 'Hoàn tác',
  'data.undoIn': 'còn',
  'data.seconds': 'giây',
  'data.clearConfirm':
    'Xoá toàn bộ dữ liệu đã lưu trên máy? Tuỳ chọn, lịch sử tìm, chuỗi giá và danh mục sẽ mất hết. Thao tác này không hoàn tác được.',

  /*
   * `about.formulas` ("Công thức đang dùng được"), `about.schedule` ("Biểu phí đã nạp"),
   * `about.offline` ("Chạy ngoại tuyến") và `about.offlineValue` ("có") đã XOÁ cùng khối "Về sản
   * phẩm" của màn Cài đặt — chủ dự án khoanh cả khối ngày 27/10/2026: _"bỏ các phần tôi khoanh đỏ
   * đi"_. Màn Cài đặt nay ba khối. Dựng lại khối là một quyết định, không phải sơ suất.
   */

  /*
   * ── Màn "Về chúng tôi" (/ve-chung-toi/) ──────────────────────────────────────────────────────
   *
   * Tiền tố `aboutUs.` chứ KHÔNG phải `about.`: bốn khoá `about.*` từng thuộc về khối "Về sản phẩm"
   * của màn Cài đặt — ba dòng số liệu, không phải văn giới thiệu (khối ấy đã bỏ 27/10/2026, xem mộ
   * chí ngay trên). Trộn hai màn vào một namespace là mời người sửa sau đổi nhầm chỗ.
   *
   * Đây là màn DUY NHẤT của sản phẩm viết bằng giọng quảng bá. Hai luật tự đặt cho nó:
   *
   *   1. Không câu nào được nói quá thứ mã nguồn làm thật. Cụ thể ở `aboutUs.stat.freshNote`
   *      dưới đây, và ở cả khối `aboutUs.not.*` — khối ấy tồn tại chính vì một trang giới thiệu
   *      chỉ đáng tin khi nó chịu nói ra phần mình không làm.
   *   2. Không dựng lại cam kết riêng tư đã gỡ. Khoá `portfolio.localOnly` (dải "CỤC BỘ") và
   *      `settings.data.note` bỏ ngày 09/09/2026 theo yêu cầu chủ dự án; `aboutUs.yourData.*`
   *      dưới đây cố ý chỉ MÔ TẢ kiến trúc ("nằm trong localStorage của thiết bị") chứ không hứa
   *      hẹn gì thay mặt sản phẩm. Xem chú thích ở `settings.data.title`.
   */
  'aboutUs.eyebrow': 'Về Faculator Finbox',
  'aboutUs.title': 'Công cụ tài chính thông minh cho nhà đầu tư hiện đại',
  'aboutUs.lead':
    'Faculator Finbox là ứng dụng web tra cứu, tính toán và trực quan hoá công thức cho thị trường Việt Nam. Điểm khác biệt cốt lõi: các công thức không đứng độc lập mà kết nối thành đồ thị phụ thuộc - đầu ra của bước trước chảy thẳng vào đầu vào của bước sau.',
  'aboutUs.stat.full': 'Đầy đủ',
  'aboutUs.stat.fullNote': 'Công cụ tài chính',
  'aboutUs.stat.fresh': 'Dữ liệu cập nhật',
  /*
   * "Theo phiên gần nhất", KHÔNG phải "Liên tục" như bản vẽ.
   *
   * Thứ sản phẩm thật sự lấy về là thị giá cuối phiên của tab Danh mục, và nó luôn đi kèm ngày
   * phiên (`TickerSnapshot.asOfDate`). Chuỗi giá trong bộ mẫu thì vẫn là số dựng sẵn. Viết "liên
   * tục" là hứa một bảng giá khớp lệnh trực tiếp mà sản phẩm không có — và nó cãi thẳng
   * `aboutUs.not.realtimeNote` cách đó hai màn cuộn.
   */
  'aboutUs.stat.freshNote': 'Theo phiên gần nhất',
  'aboutUs.stat.simple': 'Giao diện đơn giản',
  'aboutUs.stat.simpleNote': 'Dễ sử dụng',

  'aboutUs.can.title': 'Sản phẩm làm được gì',
  'aboutUs.can.lookup': 'Tra cứu có giải thích',
  'aboutUs.can.lookupNote':
    'Mỗi công thức đi kèm ý nghĩa, lúc nào nên dùng, cách đọc kết quả và những lỗi thường gặp.',
  'aboutUs.can.instant': 'Tính toán tức thì',
  /*
   * Viết ở ngôi thứ ba, không nói với người đọc (08/10/2026, chủ dự án) — đây là màn giới thiệu
   * sản phẩm, nên nó MÔ TẢ hành vi chứ không hướng dẫn ai làm gì. Bản cũ ("Gõ số tới đâu thì kết
   * quả và biểu đồ đổi tới đó, không có nút Tính nào phải bấm") còn mang thêm một vế phủ định —
   * kể ra thứ sản phẩm KHÔNG có để khoe thứ nó có.
   */
  'aboutUs.can.instantNote':
    'Biểu đồ thay đổi khi người dùng nhập số liệu mới hoặc thay đổi số liệu.',
  'aboutUs.can.chain': 'Chuỗi móc nối có kiểm soát',
  'aboutUs.can.chainNote':
    'Ví dụ CAPM → Mô hình Gordon → Biên an toàn: ở chế độ Nâng cao, sửa số ở CAPM thì kết quả tự chảy sang các công thức sau; bạn vẫn ghi đè được ô nhận số, và công thức nguồn không bị đổi theo. Ở chế độ Cơ bản mỗi công thức tính bằng số bạn nhập.',
  'aboutUs.can.fees': 'Phí và thuế thị trường Việt Nam',
  'aboutUs.can.feesNote':
    'Phí giao dịch, thuế thu nhập và thuế cổ tức theo quy định trong nước, gom vào một bảng phí và thuế dùng chung cho mọi công thức.',
  'aboutUs.can.data': 'Dữ liệu mẫu và nhập liệu linh hoạt',
  /*
   * "sử dụng số liệu riêng của người dùng" gộp cả hai lối nhập mà bản cũ kể tên ("tự gõ và dán").
   * Chủ dự án chốt 08/10/2026, cùng đợt với hai câu trên dưới: màn giới thiệu nói CÁI GÌ LÀM ĐƯỢC,
   * còn gõ hay dán là thao tác — chỗ dạy thao tác là `paste.subtitle` ngay trên lưới nhập.
   *
   * Đây cũng là chuỗi DUY NHẤT trên màn từng mang chữ "tự gõ"; mọi chỗ còn lại của kho là chú
   * thích mã nguồn. Đừng đưa nó trở lại đây.
   */
  'aboutUs.can.dataNote':
    'Nạp bộ số liệu mẫu theo mã cổ phiếu, hoặc sử dụng số liệu riêng của người dùng.',
  'aboutUs.can.portfolio': 'Danh mục cá nhân tại thiết bị',
  'aboutUs.can.portfolioNote':
    'Theo dõi các mã đang nắm giữ kèm giá vốn, hỗ trợ XIRR và các phép tính liên quan mà người dùng không cần đăng nhập.',

  /*
   * Bia mộ 23/12/2026 (sheet "Issue Faculator" dòng 194): khối "Kiến trúc client-only (zero
   * backend)" và chín khoá `aboutUs.arch.*` của nó đã bỏ. QA: _"Không nên hiện nội dung kỹ thuật,
   * vì cơ bản khách cũng không hiểu client và backend là gì"_. Bốn thẻ (Tầng trình bày, Tầng tính
   * toán, Formula Registry, DataProvider) là sơ đồ nội bộ, người đọc không làm gì được với nó;
   * chủ dự án chọn bỏ hẳn thay vì viết lại. Cùng đợt, "localStorage" và "Market Config" trong các
   * câu còn lại đổi sang lời thường. Đừng dựng lại khối kiến trúc trên màn này.
   */

  'aboutUs.yourData.title': 'Dữ liệu của bạn',
  'aboutUs.yourData.noAccount': 'Không tài khoản, không máy chủ',
  'aboutUs.yourData.noAccountNote':
    'Sản phẩm chạy trọn trong trình duyệt: không có bước đăng ký, không có máy chủ tài khoản. Danh mục và tuỳ chọn hiển thị được lưu trong bộ nhớ của trình duyệt trên chính máy này, nên xoá dữ liệu trình duyệt hoặc đổi máy thì chúng không đi theo.',
  'aboutUs.yourData.sources': 'Nguồn tham khảo công khai',
  'aboutUs.yourData.sourcesNote':
    'Mỗi công thức ghi rõ nguồn - giáo trình, chuẩn mực kế toán hoặc văn bản pháp luật - để bạn kiểm chứng. Mức phí và thuế nằm trong một bảng dùng chung, nên khi quy định đổi chỉ cần cập nhật một lần là mọi công thức theo.',

  'aboutUs.not.title': 'Faculator không phải là gì?',
  'aboutUs.not.broker': 'Không phải sàn giao dịch',
  'aboutUs.not.brokerNote': 'Không đặt lệnh, không kết nối tài khoản chứng khoán.',
  'aboutUs.not.realtime': 'Không phải bảng giá thời gian thực',
  /*
   * Bản vẽ ghi "Không cung cấp giá thị trường thời gian thực ở bản phát hành đầu". Câu ấy đã sai
   * kể từ gói "Danh mục dùng số liệu thật": sản phẩm CÓ gọi `dcs.finbox.vn` lấy thị giá, và
   * `public/_headers` mở `connect-src` cho đúng origin ấy. Nên trục của câu đổi từ "có giá hay
   * không" sang "giá LOẠI NÀO" — vẫn giữ nguyên điều bản vẽ muốn nói (đừng dùng app này để lướt
   * sóng) mà không nói sai về thứ mã nguồn đang làm.
   */
  'aboutUs.not.realtimeNote':
    'Thị giá ở tab Danh mục là giá của phiên gần nhất, lấy từ nhà cung cấp dữ liệu và luôn kèm ngày phiên. Đây không phải bảng giá khớp lệnh trực tiếp.',
  /*
   * Mục này THAY cho thẻ thứ ba của bản vẽ — bản vẽ lặp lại nguyên văn thẻ thứ hai, hiển nhiên là
   * lỗi dựng ảnh. Chọn "kho dữ liệu lịch sử" vì nó vừa đúng sự thật kiểm chứng được (chuỗi giá
   * trong bộ mẫu là số dựng sẵn; API chỉ trả 10 phiên, không đủ cho RSI-14 hay SMA-20), vừa dẫn
   * người đọc sang đúng việc cần làm tiếp là màn Bảng dữ liệu.
   */
  'aboutUs.not.history': 'Không phải kho dữ liệu lịch sử',
  /*
   * Rút còn một vế mô tả cộng một lối đi (08/10/2026, chủ dự án). Bản cũ nói thêm "muốn tính trên
   * chuỗi giá thật và dài, bạn tự nhập hoặc dán" — vế ấy mang lời khẳng định kiểm chứng được ngay
   * trên, nhưng lời khẳng định ấy là việc của TIÊU ĐỀ thẻ, không phải của câu dưới nó.
   *
   * Chủ dự án tự viết "Bạn có thể", nên thứ bị bác ở đợt này là giọng "tự gõ / tự nhập / của riêng
   * bạn" — đẩy việc về phía người đọc — chứ không phải chữ "bạn".
   */
  'aboutUs.not.historyNote':
    'Bộ số liệu mẫu dựng sẵn chỉ đủ để minh hoạ cách một công thức chạy. Bạn có thể thêm dữ liệu riêng vào Bảng dữ liệu.',
  'aboutUs.not.advice': 'Không phải công cụ tư vấn đầu tư',
  'aboutUs.not.adviceNote':
    'Mọi con số trên màn là kết quả tính toán để tham khảo, không phải khuyến nghị mua bán.',

  'aboutUs.cta.eyebrow': 'Bắt đầu ngay hôm nay',
  'aboutUs.cta.title': 'Cùng Faculator Finbox làm chủ thị trường',
  'aboutUs.cta.note':
    'Không cần đăng ký. Mở công thức, nạp bộ số liệu mẫu theo mã cổ phiếu và xem kết quả cập nhật tức thì - hoạt động đầy đủ cả khi ngoại tuyến.',
  'aboutUs.cta.action': 'Truy cập ngay',

  // Tiêu đề <h1> của màn. Chỉ có key cho màn nào THẬT SỰ hiện tiêu đề bằng chữ:
  // danh mục dùng `portfolio.title`.
  'page.formulas.title': 'Công thức',
  'page.settings.title': 'Cài đặt',

  // Trang 404 — trước đợt 14 là bản mặc định tiếng Anh của Next, nằm ngoài AppShell.
  'notFound.title': 'Không tìm thấy trang này',
  /*
   * `notFound.reason` ('Đường dẫn có thể nhập sai, hoặc trang đã được dời chỗ.') và
   * `notFound.suggest` ('Thử tìm công thức theo tên — nhập không dấu vẫn ra đúng.') BỎ 20/10/2026,
   * ở cả mobile lẫn web: chủ dự án khoanh hai câu dưới tiêu đề trang 404 và bảo xoá. Tiêu đề cộng
   * hai nút "Tìm công thức" · "Về danh sách công thức" đã là lối ra. Cùng nếp với `quiz.lead`:
   * bỏ câu, giữ hành vi. Hỏi chủ dự án trước khi dựng lại.
   */
  'notFound.search': 'Tìm công thức',
  /* Thay `notFound.home` — không còn trang chủ riêng, màn Công thức là màn mở đầu. */
  'notFound.formulas': 'Về danh sách công thức',

  /* ── Khối Kiểm tra hiểu bài (WF-19) — gói 23/09/2026 ──────────────────────────────────── */
  'quiz.title': 'Bài tập',
  /*
   * Mộ chí: `quiz.lead` ('Không chấm điểm, chỉ để bạn tự soát lại.') bỏ ngày 24/09/2026, lần thứ
   * hai và lần này là hẳn — chủ dự án bỏ nó sáng, cho dựng lại chiều, rồi bỏ lần nữa ngay sau khi
   * nhìn thấy nó đứng dưới hàng tiêu đề. Khối nghỉ nay chỉ còn ĐÚNG một hàng: nhãn và lối vào.
   * Cần nói lại chuyện "không chấm điểm" thì dựng khoá mới, đừng đoán là bản cũ xoá nhầm.
   *
   * Mộ chí: `quiz.countUnit` ('câu', đơn vị của "4 câu" cạnh nhãn khối) bỏ ngày 29/09/2026 — chủ
   * dự án chụp hàng nghỉ và bảo "không cần hiển thị số câu ở ngoài". Số câu chỉ còn hiện khi đã
   * vào bài, qua `quiz.step`. Muốn đếm lại ở hàng nghỉ thì hỏi trước, đừng khôi phục khoá này.
   */
  /*
   * Vị trí trong bài, đặt ở hàng tiêu đề lúc đang làm: "Câu 2 / 5".
   *
   * Có chữ "Câu" đứng trước chứ không để trần "2 / 5" như bản cũ: ở dòng riêng cũ nó là thứ duy
   * nhất bên trái nên đọc ra ngay, còn nay nó kẹp giữa nhãn khối và thanh tiến độ, không còn gì
   * nói hộ nó đang đếm cái gì.
   */
  'quiz.step': 'Câu {n} / {total}',
  'quiz.start': 'Bắt đầu kiểm tra',
  /*
   * Mộ chí: `quiz.startFew` ('Làm thử') và `quiz.few.body` ('Công thức này mới có ít câu, vì tư
   * liệu thật chỉ có thế — chúng tôi không độn thêm cho đủ.') bỏ ngày 29/09/2026. Hai khoá ấy là
   * trạng thái "ít câu" của bài dưới ba câu (WF-19D · S18), cùng với việc giấu thanh tiến độ. Chủ
   * dự án bảo đồng bộ nút về "Bắt đầu kiểm tra", bỏ câu kia vì thừa, và chỉ ra những bài ít câu
   * đang thiếu thanh tiến độ. Nay mọi bài dựng cùng một hình; đừng dựng lại nhánh "ít câu".
   */
  'quiz.check': 'Kiểm tra',
  /*
   * Mộ chí: `quiz.exit` ('Thoát') bỏ ngày 26/10/2026, khi bài làm chuyển vào popup riêng (chủ dự án:
   * _"điều chỉnh phần bài tập của công thức thành dạng popup riêng"_). Nút X của popup làm đúng việc
   * của nó — xoá tiến trình dở, không ghi gì xuống máy — nên giữ cả hai là hai lối ra cho một việc.
   */
  'quiz.skip': 'Bỏ qua câu này',
  /*
   * Mộ chí: `quiz.skippedNote` ('Dấu ? là câu bạn bỏ qua — chưa trả lời, nên tính là chưa nắm.')
   * bỏ ngày 29/09/2026 — chủ dự án gọi là "quá thừa". Dấu `?` ở màn tổng kết vẫn giữ, chỉ bỏ dòng
   * giải nghĩa nó. Đừng dựng lại mà không hỏi.
   */
  'quiz.next': 'Câu tiếp',
  'quiz.seeResult': 'Xem kết quả',
  'quiz.retry': 'Làm lại từ đầu',
  'quiz.reviewWrong': 'Ôn lại câu sai',
  /*
   * Mộ chí: `quiz.chooseFirst` và `quiz.enterFirst` bỏ ngày 24/09/2026 theo yêu cầu chủ dự án
   * ("xóa luôn text thừa"). Nút Kiểm tra đang xám và không bấm được đã nói đúng điều hai câu này
   * nói, nên chúng chỉ là một dòng chữ nữa phải đọc. Cần nói lại thì dựng khoá mới — đừng đoán
   * rằng bản cũ bị xoá nhầm.
   */
  /* ── Dạng chọn nhiều và điền số (WF-19C, mở 23/09/2026) ──────────────────────────────────── */
  /*
   * Mộ chí: `quiz.pickAll` ('Câu này có nhiều đáp án đúng — chọn đủ cả.') bỏ 02/11/2026. Chủ dự án
   * khoanh nó dưới đề Q338, đề đã tự ghi "(Chọn tất cả đáp án đúng)": _"bỏ đoạn khoanh đỏ này đi.
   * đang thừa và chiếm không gian"_. Bỏ lời, giữ hành vi: câu chọn nhiều vẫn là ô vuông, vẫn chấm
   * trọn gói. Lúc bỏ, 10 trong 18 đề chọn nhiều không tự ghi lời ấy, nên cùng ngày đã gắn
   * "(chọn tất cả đáp án đúng)" vào cuối 10 đề đó; một ca trong `quiz.test.ts` đòi mọi đề chọn
   * nhiều mang lời nhắc. Cần nói lại thì viết vào đề, đừng dựng lại dòng chung mà không hỏi.
   */
  /*
   * Nhãn cho bộ đọc màn hình của từng ô trống trong công thức. `{n}` thay bằng thứ tự ô, tính từ
   * 1 và đếm từ trái sang phải — người dùng bộ đọc không thấy được vị trí ô trong hình, nên số
   * thứ tự là thứ duy nhất phân biệt được bốn ô giống hệt nhau.
   */
  'quiz.slotLabel': 'Ô số {n} trong công thức',
  /* Kết quả của chính công thức ví dụ, lộ ra sau khi chấm — khác `quiz.result` là điểm cả bài. */
  'quiz.workedResult': 'Kết quả',
  'quiz.correctSlots': 'Thứ tự đúng',
  /*
   * Mộ chí: `quiz.numberPlaceholder` ('Nhập kết quả') bỏ ngày 24/09/2026. Ô nhập của câu điền số
   * nay nằm NGAY TRONG công thức, rộng vài ký tự, nên một placeholder bốn chữ tràn ra ngoài. Chỗ
   * trống ấy dùng dấu "?" — trong một công thức thì dấu hỏi đọc rõ hơn mọi câu chữ. Cần đặt lại
   * placeholder thì dựng khoá mới, đừng đoán rằng bản cũ bị xoá nhầm.
   */
  /*
   * Mộ chí: `quiz.decimalHint` bỏ cùng lần ấy. Ô nhập vẫn nhận cả dấu phẩy lẫn dấu chấm
   * (`parseViNumber`), chỉ là thôi nói ra — người Việt gõ dấu phẩy theo phản xạ.
   */
  /*
   * Mộ chí: `quiz.yourAnswer` ('Kết quả bạn tính được') và `quiz.tolerance` ('Chấp nhận sai số')
   * bỏ cuối ngày 24/09/2026, khi câu điền số đổi từ "tính ra đáp số" sang "đặt số liệu vào đúng
   * chỗ trong công thức". Không còn một ô đáp số để đặt nhãn, và việc chấm vị trí thì không có
   * dung sai — chép đúng con số hay không, thế thôi. Sai số vẫn còn trong dữ liệu (`tolerance`)
   * nhưng chỉ cửa gác `quiz.test.ts` đọc, người dùng không cần biết.
   */
  'quiz.right': 'Đúng',
  /*
   * "Sai" chứ không phải "Chưa đúng" — chủ dự án 24/09/2026. Ô chọn sai nay bị GẠCH BỎ, nên
   * nhãn chỉ còn việc xác nhận; một câu vuốt ve dài gấp ba chữ cần thiết đứng cạnh một nét
   * gạch thì đọc ra thành lưỡng lự.
   */
  'quiz.wrong': 'Sai',
  /*
   * Mộ chí: `quiz.correctAnswer` ('Đáp án đúng') bỏ ngày 24/09/2026. Ô đáp án đúng mà người
   * dùng KHÔNG chọn nay cũng mang nhãn "Đúng" như ô chọn trúng — chủ dự án: "câu đúng là đúng
   * là được". Vị trí của nhãn đã nói nó thuộc ô nào, nên thêm chữ "Đáp án" là nói lại thứ mắt
   * đã thấy.
   */
  /* "Tại sao", không "Vì sao": chủ dự án đổi mọi câu hỏi trong đề sang "tại sao" ngày 02/11/2026, tiêu đề hộp theo. */
  'quiz.whyRight': 'Tại sao đúng',
  'quiz.whyWrong': 'Tại sao chưa đúng',
  /* Tiêu đề hộp giải thích của câu dựa trên quy định — không có "vì sao", chỉ có điều đúng là gì. */
  'quiz.rule': 'Quy định hiện hành',
  /* Chip tầng bằng chứng (WF-19D · S14): tầng A và tầng B của ngân hàng câu hỏi. */
  /*
   * Mộ chí: `quiz.evidence.*` (3 khoá — "Ngộ nhận có ghi chép", "Quy định hoặc chuẩn ngành",
   * "Tự tính lại được") bỏ ngày 24/09/2026, chip cuối cùng trong ba chip phân loại bị bỏ trong
   * ngày. Nó tả câu hỏi thuộc loại gì, thứ đội nội dung cần chứ người làm bài thì không.
   *
   * ĐỪNG nhầm: trường `item.evidence` vẫn SỐNG và vẫn quan trọng. `quiz.rule` ngay dưới đây
   * thay tiêu đề hộp lời giải cho câu `quy-dinh`, và hai cửa gác ở `quiz.test.ts` khoá theo
   * trường ấy. Chúng đọc thẳng dữ liệu, không đọc cái chip — nên bỏ chip không mất gì.
   */
  /* Tầng thứ ba, mở 24/09/2026 cho câu tính toán — bằng chứng là chính hàm calc của công thức. */
  /* Nhãn các dòng của khối lời giải có cấu trúc — xem docblock `QuizGiai`. */
  /*
   * Thứ tự và chữ do chủ dự án đặt 25/09/2026: "Công thức áp dụng … để tính Biên an toàn", rồi
   * "Thay số" nói số nào là ký hiệu nào, rồi phép tính. Nhãn "Tính" riêng gộp vào `deTinh`.
   */
  /*
   * "Công thức áp dụng" → "Công thức" (19/10/2026, chủ dự án), cùng ngày dòng này được đứng cạnh hình
   * ở khổ điện thoại: nhãn ngắn hơn ~55px là thêm chỗ cho hình công thức đứng cạnh nó thay vì xuống
   * dòng. Chú thích trong mã còn gọi dòng này bằng tên cũ ở vài chỗ.
   */
  'quiz.giai.congThuc': 'Công thức',
  'quiz.giai.deTinh': 'để tính {x}',
  'quiz.giai.thaySo': 'Thay số',
  /*
   * Nút thu gọn dòng "Thay số" khi có nhiều biến (khổ điện thoại, chủ dự án khoanh dòng này ở
   * `gia-tri-noi-tai-fcff`: quá dài, khó dùng). `{n}` là số biến đang ẩn.
   */
  'result.showMoreVars': 'Xem thêm {n} biến',
  'result.showLess': 'Thu gọn',
  /*
   * "Áp vào công thức" → "Áp dụng công thức" (19/10/2026, chủ dự án). Khoá giữ tên `apVao`: đổi khoá
   * chỉ để khớp chữ là sửa hai từ điển và các test gọi `t('quiz.giai.apVao')` mà màn không đổi gì.
   * Chú thích trong mã còn gọi dòng này bằng tên cũ ở nhiều chỗ; đó là tên lịch sử của cùng một dòng.
   */
  'quiz.giai.apVao': 'Áp dụng công thức',
  'quiz.giai.ketQua': 'Kết quả',
  'quiz.source': 'Nguồn',
  'quiz.effectiveFrom': 'Hiệu lực từ',
  'quiz.result': 'Kết quả kiểm tra',
  /*
   * Mộ chí: `quiz.localOnly` ('Kết quả lưu trên máy bạn, không gửi đi đâu. Xoá dữ liệu trình
   * duyệt là mất.') bỏ ngày 24/09/2026 theo yêu cầu chủ dự án.
   *
   * Ghi lại vì đây KHÔNG phải chú thích thường — nó là chỗ khối Bài tập nói ra kết quả được cất
   * ở đâu (LDR-04 · NFR-SEC-01). Câu thứ ba cùng loại bị gỡ, sau `portfolio.localOnly` và
   * `settings.data.note` ngày 09/09/2026, và cùng một quyết định: bỏ LỜI, giữ VIỆC.
   *
   * Việc không đổi: `recordQuizResult` vẫn chỉ ghi `localStorage`, không có backend nào để gửi
   * đi, `public/_headers` vẫn khoá `connect-src`. Cần nói lại thì dựng khoá mới và hỏi chủ dự
   * án trước — đừng đoán rằng bản cũ bị xoá nhầm.
   */
  /*
   * Mộ chí: `quiz.lastTime` ("Lần gần nhất", in thành "Lần gần nhất: 3/5" dưới hàng tiêu đề Bài tập
   * ở trạng thái nghỉ) BỎ 19/10/2026, ở mọi khổ màn. Chủ dự án chụp thẻ nghỉ: _"không cần phải chú
   * thích như ảnh. bỏ đi cả ở mobile lẫn web"_. Cùng lối với `quiz.lead`, `quiz.localOnly`: bỏ câu,
   * giữ hành vi — điểm vẫn ghi vào `ffb.quiz.v1` khi làm xong, chỉ không còn chỗ nào đọc ra. Dựng
   * lại là quyết định của chủ dự án, không phải sửa sót.
   */
  'quiz.empty.title': 'Công thức này chưa có bộ câu hỏi',
  'quiz.empty.body':
    'Chúng tôi chỉ soạn câu khi tìm được nguồn thật ghi nhận người dùng hay hiểu sai ở đâu. Công thức này chưa có nguồn nào như vậy.',
  /*
   * Mộ chí: `quiz.notTranslated` ('Câu hỏi chưa có bản tiếng Anh — đang hiện bản tiếng Việt.')
   * bỏ ngày 30/09/2026 theo yêu cầu chủ dự án — cùng nếp với `quiz.lead`/`quiz.few.body`: chủ dự
   * án gọi nó là "câu giải thích vô nghĩa", muốn tiết kiệm không gian. Hành vi rơi về tiếng Việt
   * khi câu chưa có `en` (`chu()` trong `QuizBody.tsx`) không đổi — chỉ bỏ câu THÔNG BÁO việc đó.
   */
  /*
   * Mộ chí: `quiz.sourceKind.*` (4 khoá) bị bỏ ngày 24/09/2026 theo yêu cầu chủ dự án — chip
   * "Chuyên gia" / "Tài liệu chuẩn" / "Người trong cuộc" / "Văn bản quy định" không còn hiện cạnh
   * đường dẫn nguồn. Nhãn ấy nói về NGƯỜI nói, không giúp người học quyết định đọc hay không, mà
   * lại chiếm chỗ ngay cạnh thứ họ cần bấm. `source.kind` vẫn còn trong dữ liệu cho đội nội dung
   * phân loại; nếu có ngày cần hiện lại thì dựng khoá mới, đừng đoán rằng bản cũ bị xoá nhầm.
   */
  /*
   * Mộ chí: `quiz.kind.*` (5 khoá) bỏ ngày 24/09/2026, cùng lý do và cùng ngày với
   * `quiz.sourceKind.*` ở trên — chip "D1 · Đọc kết quả" … "D5 · Hậu quả bằng tiền" không còn
   * hiện ở đầu câu hỏi. Nó phân loại KIỂU HIỂU mà câu kiểm tra, thứ đội soạn nội dung cần để
   * soi độ phủ (nhóm phí & thuế gần như toàn D4, nhóm định giá nghiêng về D1/D2), nhưng người
   * làm bài không dùng mã "D5" vào việc gì. Trường `kind` vẫn còn nguyên trong dữ liệu; cần
   * hiện lại thì dựng khoá mới, đừng đoán rằng bản cũ bị xoá nhầm.
   *
   * `quiz.evidence.*` thì SỐNG và không được bỏ theo: nó đổi cả tiêu đề hộp lời giải bên dưới
   * ("Quy định hiện hành" thay cho "Vì sao đúng"), và hai cửa gác ở `quiz.test.ts` khoá theo nó.
   */

  /* ── Hướng dẫn sử dụng từng công thức — WF-21 (02/10/2026) ───────────────────────────────── */

  /*
   * ── ĐỢT 8 (05/10/2026): bài chỉ còn mang chữ chủ dự án giao ─────────────────────────────
   *
   * Lời chốt: *"câu thừa trước đó thì bỏ đi, chỉ để lại những câu đã tạo trong file tôi gửi
   * thôi"*. Nên 36 khoá của đợt 5 đã BỎ, và danh sách ấy đáng đọc một lần vì nó là một bài học
   * về chỗ đứng chứ không phải về chất lượng câu chữ:
   *
   *   · `guide.section.formula` + `guide.formula.*` (5) — cả mục "Đọc hình công thức". Mục này
   *     không bị chê, nó HẾT NỘI DUNG: `guide-111.json` không có chữ nào cho việc đọc hình. Nút
   *     "?" cạnh khối Công thức đi theo, nên `guide.hint.formula` cũng bỏ.
   *   · `guide.load.*` (8) — bốn thẻ "đường nạp số". Chúng tả bốn nút trên màn.
   *   · `guide.input.locked` · `needsSeries` · `advanced` · `whereNumbers` · `fromFormula` —
   *     năm câu điều kiện của mục Nhập số.
   *   · `guide.result.example` · `quiz` · `save` · `export` — bốn bước "làm gì tiếp". Cả bốn kể
   *     tên bốn khối người đọc đang nhìn thấy.
   *   · `guide.chart.*` (7) — bảy bước đọc biểu đồ, thay bằng `guide.chartKind.*` dưới đây.
   *   · `guide.fromFormula` · `openData` · `openSettings` · `openModeSettings` · `openList` ·
   *     `scopeNote` — sáu nhãn và lối ra đi cùng những câu mang chúng.
   *
   * Hai mất mát đã cân nhắc và vẫn chấp nhận, ghi ra để không ai tưởng là sơ suất:
   *
   *   1. `guide.chart.apply` / `applyTime` là bản phục hồi của `chart.applyHintReady` — câu bị bỏ
   *      khỏi dưới hình ngày 14/09/2026, và chú thích khi ấy ghi rõ cái giá: *"cú bấm đầu tiên
   *      trên những màn đó trông như tính năng không hoạt động"*. Nay không còn câu nào nói ra
   *      việc bấm vào hình ghi giá trị vào ô nhập. Tính năng vẫn còn nguyên.
   *   2. `guide.input.locked` là chỗ DUY NHẤT dạy cách mở khoá ô sau khi nạp mã (dấu × trên con
   *      chip mã). Không còn chỗ nào nói điều đó.
   *
   * Cần lại thì `git log` còn nguyên câu chữ. Nhưng đừng thêm một câu nào vào khối này trước khi
   * có nó trong file chủ dự án giao — đó là luật của đợt 8, và nó được giữ bằng cấu trúc:
   * `GuideBody` không còn `<T>` nào cho NỘI DUNG, chỉ còn cho tiêu đề và nhãn khối.
   */

  'guide.howToUse': 'Hướng dẫn sử dụng',
  'guide.toc': 'Trong bài này',
  'guide.openScreen': 'Mở màn thật',
  'guide.related': 'Công thức liên quan',

  /*
   * ── Tiêu đề bốn mục ─────────────────────────────────────────────────────────────────────
   *
   * Mỗi tiêu đề là một CÂU HỎI THAO TÁC, không phải tên một loại thông tin. Đó là khác biệt giữa
   * "Cần số gì" (một danh mục) và "Nhập số vào đâu" (một việc) — và nó là cả nội dung của lời phê
   * đợt 5: *"nó là hướng dẫn sử dụng như nào chứ không phải viết lại thông tin của phần đó"*.
   *
   * `guide.section.result` bỏ đuôi "và làm gì tiếp" ở đợt 8, vì bốn bước ấy đã đi: một tiêu đề
   * hứa một thứ không còn trong mục là loại sai tệ hơn im lặng.
   *
   * `guide.section.input` đổi từ 'Nhập số vào đâu' sang 'Lấy số liệu ở đâu' ngày 05/10/2026, và
   * đó là MỘT NỬA của việc gộp hai tiêu đề thành một — xem mộ chí `guide.input.whereHeading` ngay
   * dưới. Chữ "số liệu" thay chữ "số" theo đúng chỉ dẫn của chủ dự án ở cùng lượt.
   */
  'guide.section.input': 'Lấy số liệu ở đâu',
  'guide.section.result': 'Đọc kết quả',
  'guide.section.chart': 'Đọc biểu đồ',
  'guide.section.blank': 'Khi kết quả hiện _ _',

  /*
   * Mộ chí: `guide.input.whereHeading` ('Lấy số ở đâu') bỏ ngày 05/10/2026, cùng với `<h3>` nó in
   * trong `KhoiNhapSo`.
   *
   * Nó không sai, nó TRÙNG: trên màn, `<h2>` 'Nhập số vào đâu' và `<h3>` 'LẤY SỐ Ở ĐÂU' xếp liền
   * nhau, hai tiêu đề nói cùng một việc trước khi tới hàng ô nhập đầu tiên. Chủ dự án chỉ thẳng
   * vào 'Nhập số vào đâu' và gọi nó là "text dư", rồi ở cùng lượt đổi tên tiêu đề còn lại thành
   * 'Lấy số liệu ở đâu'. Hai chỉ dẫn đó chỉ ăn khớp theo một cách: giữ MỘT tiêu đề, mang tên mới.
   *
   * Tiêu đề sống sót phải là `<h2>` của mục, không phải `<h3>`: mục lục đọc nó, `aria-labelledby`
   * trỏ vào nó, và neo `#nhap-so` là một URL nên tên neo GIỮ NGUYÊN.
   *
   * Khác với 'Đọc biểu đồ' + 'BIỂU ĐỒ QUÉT ĐỘ NHẠY' — cặp ấy KHÔNG trùng, vì `<h3>` ở đó gọi tên
   * LOẠI hình công thức này đang vẽ. Đừng gộp cặp ấy theo.
   */
  /*
   * Mộ chí: `guide.input.advancedField` ('Nâng cao') bỏ ngày 05/11/2026, cùng lớp `.fieldAdvanced`.
   *
   * Nó là thẻ in cạnh tên 11 ô nhập cấp Nâng cao trong khung "Lấy số liệu ở đâu", và cạnh tên hình
   * của các ô ấy ở trang hướng dẫn đầy đủ, để người đọc ở chế độ Cơ bản biết ô đó không có trên màn
   * của họ. Chủ dự án khoanh nó ở `don-bay-tong-hop`: _"tại sao lại có chú thích nâng cao ở đây ? …
   * đây là công thức nâng cao rồi sao lại có cái này ?"_, rồi _"bỏ cái chú thích nâng cao đó đi, tôi
   * thấy nó vô ích vô dụng lắm"_. Đo ngày ấy: 8 trong 11 ô thuộc công thức tự nó đã là Nâng cao, mà
   * danh sách và ô tìm ở chế độ Cơ bản không bày công thức nâng cao; ở chế độ Nâng cao thì ô nào
   * cũng có trên màn, nên thẻ không nói được gì. Đừng dựng lại khi chưa hỏi.
   */

  /* Nhãn mở đầu dòng 'Dễ sai' — ĐÚNG MỘT lỗi, luật của chính tài liệu. */
  'guide.result.pitfall': 'Dễ sai:',

  /*
   * ── Mục "Đọc biểu đồ" — NHÃN dùng chung của mục (13/10/2026) ─────────────────────────────
   *
   * Chữ riêng của từng công thức KHÔNG nằm ở đây: nó ở `src/core/huong-dan/bieu-do/noi-dung/`, chỉ
   * đọc lúc build (sáu trăm đoạn × 2 thứ tiếng là thứ mỗi trang chỉ cần phần của chính nó). Ba khoá
   * dưới là phần đúng cho MỌI công thức: nhãn hai dạng, và một dòng cho hình chỉ vẽ được khi đã nạp
   * chuỗi giá.
   *
   * ⚠ NĂM khoá của chính mục này đã XOÁ cùng ngày 13/10/2026, vài giờ sau khi thêm — chủ dự án chốt:
   *
   *   · `guide.chart.switchAxis` — 'Lựa chọn ở dòng "Xem kết quả đổi theo" ngay trên biểu đồ đổi ô
   *     nhập nằm ở trục ngang, và tên biểu đồ đổi theo ô nhập ấy.'
   *   · `guide.chart.switchKind` — 'Hai nút "Đường" và "Cột" ở dòng "Loại biểu đồ" đổi qua lại giữa
   *     hai dạng.'
   *   · `guide.chart.when.advanced` — 'Ở chế độ Nâng cao, biểu đồ mở ra là hình này.'
   *   · `guide.chart.when.series` — 'Thay cho hình trên khi đã nạp mã cổ phiếu hoặc chuỗi giá.'
   *   · `guide.chart.when.breakdown` — 'Hiện ra khi chọn mục Bóc tách ở dòng "Xem kết quả đổi theo".'
   *
   * Hai câu đầu đóng mục và chỉ tới hai dòng điều khiển ngay trên biểu đồ. Chủ dự án: *"không cần
   * đoạn text sau"*, rồi nêu lỗi thật đứng sau nó: *"ô hướng dẫn sử dụng đang rất dài, sửa logic như
   * sau: sau khi lựa chọn một select mới từ đường thì mới hiển thị xem biểu đồ dạng đường, tương tự
   * khi click vào xem biểu đồ dạng cột. hoặc khi đổi dạng Xem theo thời gian, Khối lượng, thời gian
   * nắm giữ,... với tất cả các loại biểu đồ của tất cả công thức"*. Khung "?" khi ấy in MỌI hình của
   * công thức, mỗi hình hai dạng, rồi tới hai câu này — nên hai câu phải dạy người đọc tự dò xem
   * đoạn nào ứng với hình mình đang nhìn. Nay khung chỉ in đúng hình đang hiện ở đúng dạng đang
   * chọn (`HinhDangXem`), và việc "đổi lựa chọn thì chữ đổi theo" do chính màn làm, không cần câu
   * nào nói ra.
   *
   * Ba dòng `when.*` đi theo cùng lý do: chúng nói "hình này hiện ra lúc nào" cho một danh sách
   * hình đứng cạnh nhau. Khung giờ chỉ có một hình, và nó đang ở trên màn. Còn lại đúng một dòng,
   * `when.seriesOnly`, cho ca hình CHƯA vẽ được vì chưa nạp chuỗi giá.
   *
   * Đừng dựng lại hai câu chỉ đường: thiếu chữ cho một lựa chọn nào đó của ô chọn thì viết chữ cho
   * lựa chọn ấy ở kho, đừng thêm một câu bảo người đọc tự tìm.
   *
   * ⚠ MƯỜI TÁM khoá `guide.chartKind.<loại>.title` / `.body` đã XOÁ — chủ dự án chốt 13/10/2026.
   *
   * Chín loại: sensitivity ('Biểu đồ quét độ nhạy'), waterfall ('Biểu đồ bóc tách'), stackedBar
   * ('Biểu đồ cột chồng'), candlestick ('Biểu đồ nến'), histogram ('Biểu đồ phân phối'), underwater
   * ('Biểu đồ sụt giảm'), scatter ('Biểu đồ hồi quy'), heatmap ('Biểu đồ nhiệt'), tornado ('Biểu đồ
   * xếp hạng ảnh hưởng'). Mỗi loại một tiêu đề và một đoạn, chép từ khối `charts` của
   * `guide-111.json`; bài chọn đoạn theo `spec.chartType`.
   *
   * Chủ dự án đọc tiêu đề đầu tiên trên màn và hỏi: *"Biểu đồ quét độ nhạy nghĩa là sao? đây là biểu
   * đồ về cái gì? đang hướng dẫn sử dụng biểu đồ gì? biểu đồ đang là dạng gì?"* — rồi: *"biểu đồ tên
   * là gì thì ghi vào đó chứ không phải là 'Biểu đồ quét độ nhạy' vì nó vô nghĩa … sửa lại ở tất cả
   * công thức, không được làm đối phó."*
   *
   * Cái tên chỉ là chỗ lộ ra. Phép đo trên `buildChartModel()` cho cả 111 công thức: màn tính chỉ
   * dựng BA hình (đường theo một ô nhập, đường theo thời gian, thanh bóc tách), còn `chartType` là
   * một nhãn khai trong Registry. Nên chọn chữ theo nhãn ấy là tả hình không có trên màn — 26 bài
   * nói về nến, cột phân phối, đường sụt giảm, chấm hồi quy trong khi màn vẽ một đường theo thời
   * gian; 6 bài nói "cột chồng" trong khi màn vẽ đường; 5 bài bóc tách nói "cột cuối vẽ từ 0 lên"
   * trong khi thanh nằm NGANG. Đoạn `sensitivity.body` còn là đoạn chủ dự án tự viết lại ngày
   * 06/10/2026 (chữa "ô" bị dùng cho mục chọn trục, nhãn trần không nói nằm đâu, câu sai khiến) —
   * câu ấy sống thêm vài giờ ở `guide.chart.switchAxis`, rồi đi cùng khoá đó (xem trên).
   *
   * Đừng dựng lại một bảng "loại hình → đoạn chữ": muốn biết màn vẽ gì thì hỏi
   * `keHoachBieuDo()`, đừng hỏi `chartType`.
   */
  'guide.chart.line': 'Dạng Đường',
  'guide.chart.bar': 'Dạng Cột',
  /*
   * Nhãn của sáu dạng còn lại (03/11/2026): mỗi dạng ô "Loại biểu đồ" mời nay có đoạn "Đọc biểu đồ"
   * riêng — chủ dự án đổi dạng mà khung vẫn in "Dạng Đường". Chữ sau "Dạng" đúng tên mục ô chọn in.
   */
  'guide.chart.candle': 'Dạng Nến',
  'guide.chart.dots': 'Dạng Điểm',
  'guide.chart.step': 'Dạng Bậc thang',
  'guide.chart.signArea': 'Dạng Lãi/lỗ',
  'guide.chart.gauge': 'Dạng Thang đo',
  'guide.chart.horizontalBars': 'Dạng Thanh ngang',
  'guide.chart.donut': 'Dạng Vành khuyên',
  'guide.chart.when.seriesOnly': 'Chỉ vẽ sau khi đã nạp mã cổ phiếu hoặc chuỗi giá.',

  /*
   * ── Mục "Khi kết quả hiện _ _" — một câu cho mỗi mã WF-15 ───────────────────────────────
   *
   * Chép nguyên văn khối `warnings` của `guide-111.json`.
   *
   * Trước 05/10/2026 mục này in nguyên câu `calc` viết kèm dòng "cách sửa" của nó — câu riêng của
   * từng công thức ("Chưa tính được P/E vì EPS bằng 0."), lấy bằng cách CHẠY LẠI ca kiểm. Phép
   * chạy ấy GIỮ, vì nó quyết định mã nào xuất hiện trong bài; chỉ câu chữ là đổi sang chữ ở đây.
   *
   * Mất gì: câu của `calc` nói đúng công thức đang đọc, câu ở đây nói chung cho cả sáu mã. Được
   * gì: một nguồn chữ duy nhất, và nó của chủ dự án. `INCOMPLETE_INPUT` vẫn không bao giờ in ra
   * (xem `BO_QUA` ở `bai.ts`), nhưng khoá vẫn khai đủ sáu để bảng mã không khuyết.
   */
  'guide.warn.INCOMPLETE_INPUT': 'Còn ô chưa nhập. Ô thiếu đang được viền đỏ ở khối Số liệu.',
  'guide.warn.DIVIDE_BY_ZERO': 'Một ô ở mẫu số đang bằng 0. Nhập số khác 0 vào ô đó.',
  'guide.warn.MEANINGLESS':
    'Công thức vẫn tính ra một con số, nhưng con số đó không nói lên điều gì với bộ số liệu này.',
  'guide.warn.MISSING_SERIES': 'Chưa đủ số phiên giá. Nạp mã hoặc dán thêm dữ liệu.',
  'guide.warn.MODEL_VIOLATION':
    'Số liệu vi phạm điều kiện của mô hình. Dòng ↳ nói điều kiện nào bị vi phạm.',
  'guide.warn.INHERITED':
    'Công thức nguồn đang lỗi nên công thức này chưa tính được. Sửa ở công thức nguồn.',

  /*
   * Mộ chí: `guide.resultUnit` ('Kết quả tính bằng' + đơn vị) bỏ ngày 03/10/2026 cùng đợt với
   * `guide.constants`, cùng một lý do: đơn vị đã in ngay dưới con số ở khối Kết quả, và nó cũng
   * đứng cạnh mọi ô nhập. Một dòng nữa nói lại đơn vị là dòng thứ ba.
   *
   * Mộ chí: `guide.entry` ('Cách dùng công thức này') và `guide.hintInputs` ('Hướng dẫn: cần số gì
   * và lấy ở đâu') bỏ cùng ngày, khi nút "?" chuyển từ hai chỗ sang ba chỗ và mỗi chỗ cần một nhãn
   * nói đúng mục nó mở — xem `guide.hint.*` dưới đây.
   *
   * Mộ chí: `guide.constants` ('Mức phí và thuế đang hiệu lực do sản phẩm tự tra, bạn không phải
   * nhập ô nào cho chúng.') bỏ ngày 03/10/2026, chủ dự án gọi thẳng tên nó là "text thừa":
   * `ConstantsNote` ở cuối khối Số liệu đã in nhãn, trị số, đơn vị, ngày hiệu lực và căn cứ pháp
   * lý của từng hằng số — màn đã CHỨNG MINH việc sản phẩm tự tra. Link `guide.openSettings` đi
   * theo ở đợt 8, cùng cả trường `BaiHuongDan.hangSo` từng quyết định có bày link hay không.
   */
  'guide.openExample': 'Xem ví dụ thực tế',
  'guide.openQuiz': 'Làm bài tập',
  'guide.openCalc': 'Tính với số liệu của bạn',
  'guide.openFull': 'Mở toàn trang',

  /*
   * Nhãn cho trình đọc màn hình của hai nút "?" — phải nói CHỖ NÀO, vì người dùng bàn phím chỉ gặp
   * một vòng tròn không chữ. Nhãn phải là tiêu đề mục nó mở, nói ra thành câu. Ký tự "?" nhìn thấy
   * được mang `aria-hidden`.
   *
   * BA nút ở đợt 5, hai nút từ đợt 8: nút cạnh khối Công thức đi cùng mục `hieu-cong-thuc`, và
   * `guide.hint.formula` bỏ theo nó.
   */
  'guide.hint.input': 'Hướng dẫn: lấy số liệu ở đâu',
  'guide.hint.chart': 'Hướng dẫn: đọc biểu đồ',
} as const;
