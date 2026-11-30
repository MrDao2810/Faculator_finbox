'use client';

import { useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

import {
  CLOSE_PRICE_KEY,
  areaPath,
  fixed,
  linePath,
  lonePoints,
  linearScale,
  nearestPointByX,
  pointerToViewBox,
  seriesOf,
  stepPath,
} from '@/application';
import type { ChartPoint, DangVe, LineChart as LineChartModel, SeriesTone } from '@/application';
import { usePick, useT } from '@/application/preferences-context';
import { useLabelText } from '@/ui/i18n/units';

import styles from './chart.module.css';
import { floatingLabel, textWidth, thin, tickAnchor, xAxisTitlePlace } from './ticks';
import { useChartSize } from './use-chart-size';
import type { ChartSize } from './use-chart-size';

/**
 * Đường quét độ nhạy — FR-08.
 *
 * Component này KHÔNG tính gì: miền, vạch chia, nhãn số và điểm đứt đã xong hết ở
 * `buildChartModel()` bên Domain. Ở đây chỉ còn chiếu toạ độ và xếp thẻ SVG.
 *
 * Năm quyết định đáng giải thích:
 *
 * 1. **`aria-hidden` trên `<svg>`.** Thông tin nằm trọn ở `<figcaption>` và bảng số do `ChartFrame`
 *    dựng. Nhét `<title>`/`<desc>` dài vào SVG được NVDA, JAWS và VoiceOver xử rất khác nhau, mà
 *    người dùng vẫn không có cách nào lần qua 42 điểm bằng tai. Ẩn hình, dựng lối đọc thật.
 * 2. **`viewBox` cố định, KHÔNG đo DOM LÚC DỰNG.** Không `ResizeObserver`, không đo trong thân
 *    component hay `useEffect` chạy vô điều kiện lúc mount. Trang dựng sẵn lúc build phải khớp
 *    hệt lần render đầu ở máy khách, và mọi lần đo DOM ở ĐÓ là một đường lệch hydration.
 *    `handlePointerMove` bên dưới VẪN gọi `getBoundingClientRect()` — an toàn vì nó chỉ chạy SAU
 *    một sự kiện con trỏ thật của người dùng, tức luôn sau khi hydrate đã xong và khớp; không có
 *    "lần đầu" nào mà phép đo chạy trước khi hai bên so khớp.
 * 3. **Bảng số vẫn là lối đọc CHÍNH — lớp dò điểm không thay nó.** Quyết định gốc "không tooltip"
 *    (42 vùng chạm 44px trên khổ 320 là bất khả thi) vẫn đúng CHO TRÌNH ĐỌC MÀN HÌNH: SVG vẫn
 *    `aria-hidden`, bảng số ẩn của `ChartFrame` vẫn là nguồn duy nhất họ đọc được —
 *    điều đó không đổi. Điều đổi: thêm một lớp tương tác cho người có chuột/ngón tay — rê chuột
 *    hoặc chạm-kéo hiện vạch dò SNAP vào đúng điểm dữ liệu gần nhất trong `model.points` (không
 *    nội suy, xem `nearestPointByX`), vẽ bằng `.hover*`, tách hẳn khỏi `.marker*` (dành riêng cho
 *    ĐÚNG MỘT điểm cố định: giá trị người dùng đang nhập). Không hiện gì mà bảng số không nói được
 *    — chỉ hiện NHANH HƠN, đúng con số bảng đã liệt kê. Nhả tay (không phải rê/chạm suông) tại
 *    điểm đang dò còn ghi giá trị X của điểm đó ngược vào ô Số liệu tương ứng (`onApplyPoint`) —
 *    dò xong thấy đúng ý thì áp dụng luôn, không phải gõ lại bằng tay. Hai trường hợp nhả tay KHÔNG
 *    ghi gì: trục hiện không áp dụng được (`onApplyPoint` vắng mặt, ví dụ đang xem theo thời gian),
 *    và điểm vừa bấm không tính được (`y === null`, phần vẽ gạch chéo). Cả hai giữ vệt dò lại thay
 *    vì tắt ngay — xem quyết định 5.
 * 4. **`id` của `<pattern>` nhận từ ngoài, KHÔNG gọi `useId()`.** Xem docblock của `ChartBody`:
 *    cả thư mục này nằm dưới ranh giới `next/dynamic`, chỗ mà `useId()` sinh chuỗi lệch nhau giữa
 *    máy chủ và máy khách.
 * 5. **`pointerup` và `pointercancel` KHÔNG dùng chung một hàm**, dù cả hai đều "kết thúc cử chỉ".
 *    Nhả tay tại điểm đang dò là một lượt CHỌN thật — gọi `onApplyPoint()` (nếu có) để ghi giá trị
 *    đó ngược vào ô Số liệu tương ứng, đúng lời yêu cầu "bấm vào biểu đồ để lưu lại giá trị". Còn
 *    `pointercancel` là trình duyệt TỰ HUỶ cử chỉ (ví dụ nhận nhầm thành cuộn trang) — không phải
 *    một lượt chọn của người dùng, ghi giá trị lúc đó là ghi nhầm ý. `handlePointerUp` còn phân
 *    biệt thêm một lần nữa BÊN TRONG: ghi được thì ẩn vệt dò ngay (chuột — dấu "giá trị hiện tại"
 *    đã tự nhảy tới đúng chỗ, không cần chồng thêm vệt dò); ghi KHÔNG được (trục đang là thời gian,
 *    hoặc điểm không tính được) thì GIỮ vệt dò lại — nếu tắt ngay như ghi được, cú bấm trên một biểu
 *    đồ không áp dụng được sẽ trông như không có chuyện gì xảy ra, dù người dùng vừa bấm thật.
 */

/*
 * Khung vẽ theo đơn vị viewBox. Trục Y chiếm lề trái cho nhãn số.
 *
 * Lề trái 36 chứ không phải 46 như trước: từ khi nhãn vạch trục Y bị `buildAxis()` ép xuống tối đa
 * `MAX_TICK_CHARS_Y = 6` ký tự (bên `core/chart/build.ts` — nó chọn bậc hiển thị THEO ĐỘ DÀI NHÃN
 * chứ không theo một mốc thập phân cố định), con số 46 là chỗ trống thừa. Sáu ký tự cỡ chữ 10px đo
 * ước lượng rộng tay là ~29 đơn vị viewBox (4,9 mỗi ký tự — mốc bi quan dùng cho `HALF_LABEL` ở
 * `ticks.ts`), nhãn lại canh `end` tại `x0 - 5`. Vùng vẽ nhờ đó rộng thêm 10 đơn vị, tức +3,8%.
 *
 * Số dự phòng THẬT thì rộng hơn ước lượng nhiều: bốn phép đo "không nhãn nào tràn khỏi viewBox" ở
 * `check:chrome` nay in ra mép trái gần nhất của từng hình, và chỗ sát nhất trong bốn hình là
 * **13,8** đơn vị (`diem-hoa-von`) — chữ số thật hẹp hơn mốc 4,9/ký tự khá nhiều.
 *
 * Chính bốn phép đo ấy là cửa giữ lề này: chúng quét MỌI thẻ `<text>` trong hình và đỏ khi
 * `x < -0,5`. Nới `MAX_TICK_CHARS_Y` mà không nới lại lề trái là nhãn trục Y bị cắt cụt bên mép, và
 * ba chữ số đầu của một con số tiền là thứ mất đi thầm lặng nhất trên cả biểu đồ.
 */
/*
 * Lề TRÊN 14 chứ không phải 10: tên trục Y đứng trong lề này (xem chỗ vẽ nó bên dưới), cỡ chữ
 * 10px, nên với lề 10 thì phần trên của chữ vượt qua `y = 0` và bị `<svg>` cắt, còn descender của
 * cặp ngoặc trong `'EV/Sales (lần)'` thì chạm đúng đường lưới trên cùng. Bốn đơn vị đổi lấy chỗ
 * đứng thật cho một dòng chữ 10px — vùng vẽ hẹp đi 2,5%, tên trục thôi đè lên hình.
 */
/*
 * HAI khổ khung vẽ, không phải một — xem `use-chart-size.ts` về lý do đầy đủ.
 *
 * Tóm tắt: chữ SVG đo bằng đơn vị viewBox nên phóng y hệt hình, và mọi khoảng cách quanh chữ ở
 * file này đều tính theo chữ 10 đơn vị. Muốn hình to hơn mà chữ vẫn đúng cỡ đọc thì phải NỚI KHUNG
 * (chữ nhỏ đi theo tỉ lệ), không phải thu chữ (khoảng cách trôi hết).
 *
 * `wide` nhân đôi đúng hai con số này và KHÔNG đụng `PAD` — lề vẫn phải đủ chỗ cho chữ 10 đơn vị,
 * mà chữ thì không đổi. Nên toàn bộ phần nới ra rơi vào VÙNG VẼ: rộng 274 → 594, cao 152 → 352.
 */
const SIZES = {
  compact: { W: 320, H: 240 },
  wide: { W: 640, H: 400 },
} as const;

/*
 * Chiều cao khổ `compact` là 240 chứ không phải 200 như trước.
 *
 * Lề trên/dưới cộng lại đã ăn 48 đơn vị, nên khung 200 chỉ còn 152 cho vùng vẽ — hình bẹt, và bẹt
 * nhất đúng ở chỗ nó cần cao nhất: điện thoại, nơi khung chỉ rộng bằng bề ngang màn. Nới lên 240
 * cho vùng vẽ 192 đơn vị (+26%) mà KHÔNG đụng bề ngang, nên cỡ chữ hiện ra trên điện thoại không
 * đổi một pixel nào. Tỉ lệ khung thành 4/3 — `chart.module.css` phải đổi `aspect-ratio` theo, kẻo
 * `preserveAspectRatio` để lại viền trống trên dưới.
 */
const PAD = { top: 14, right: 10, bottom: 34, left: 36 } as const;

/**
 * Lề dưới của trục NGÀY (`ChartAxis.dates`), nơi tên trục không vẽ (30/10/2026, xem `dates`).
 *
 * `PAD.bottom = 34` chở hai dòng: nhãn vạch (baseline `y1 + 13`) và tên trục (baseline `H - 6`).
 * Bỏ dòng thứ hai thì còn 20: baseline nhãn vạch ở `H - 7`, cùng khoảng hở đáy mà tên trục để lại,
 * nên chữ không tì mép khung. 14 đơn vị trả cho vùng vẽ, không để thành một dải trống dưới hình.
 */
const PAD_BOTTOM_DATES = 20;

/**
 * Lề trái/phải của khổ `compact` — khổ của điện thoại (dưới 768px) — gọn hơn `PAD` (19/10/2026).
 *
 * Chủ dự án khoanh khoảng trống hai bên vùng vẽ trên điện thoại: _"điều chỉnh giảm padding xung quanh
 * … để hiển thị nhiều không gian chart hơn"_. Đo ở 360px trên `capm`: nhãn trục Y "20" chỉ cần 16 đơn
 * vị mà sàn `PAD.left = 36` giữ 36, nên bên trái nhãn trống 20 đơn vị; bên phải nhãn trục X cuối đã canh
 * `end` tại `x1` (`tickAnchor`), nên 10 đơn vị lề phải chỉ còn chở dấu chấm ở đầu đường.
 *
 * - Trái: không còn sàn 36. Lề vừa đủ cho nhãn Y dài nhất, cộng `TICK_GAP` và 3 đơn vị thở, với sàn 14
 *   cho trục chỉ có nhãn một ký tự. Bề ngang nhãn lấy `textWidth` NHÂN 1,1, và đó là con số ĐO: với
 *   phông của sản phẩm trên Chrome, chữ số thật rộng chừng 5,4 đơn vị chứ không 4,9 như ước lượng. Bản
 *   đầu cộng phẳng 1 đơn vị thì nhãn "20" chạm mép trái SVG (cách 0,2), và phần hụt lớn dần theo số ký
 *   tự, nên phải nhân chứ không cộng. Nhãn trục X đầu tiên tự canh `start` khi `x0 < HALF_LABEL` (25),
 *   nên lề hẹp không làm nó tràn mép.
 * - Phải: 10 → 6, đủ cho chấm "giá trị hiện tại" (bán kính 4, nét 2) đứng ở đầu đường.
 *
 * Khổ `wide` (từ 768px) giữ `PAD` cũ: ở đó hình đã rộng tới 940px và chủ dự án không khoanh.
 */
const PAD_COMPACT = { right: 6, leftMin: 14, chuThat: 1.1, tho: 3 } as const;

/**
 * Cỡ chữ của hai nhãn NỔI — vạch dò và dấu "giá trị hiện tại".
 *
 * Chép từ `.hoverLabel` / `.markerLabel` trong `chart.module.css` (cả hai đều 11px) vì `floatingLabel()`
 * phải ước lượng bề ngang chuỗi mà không được đọc DOM. Đổi cỡ chữ bên CSS thì đổi cả con số này,
 * kẻo nhãn dài lại tràn ra ngoài khung đúng như cũ.
 */
const FLOAT_LABEL_SIZE = 11;

/** Nhịp dòng của ô dò nhiều dòng (hình các đường thành phần) — chữ 11px cộng 2 đơn vị hở. */
const HOVER_LINE_H = 13;

/**
 * Khổ `compact` (điện thoại): chữ ô dò 9 đơn vị, nhịp dòng 11 (chủ dự án, 10/11/2026, khoanh ô dò của hình
 * các đường thành phần: "quá lớn"). Khung vẽ 320 đơn vị bị kéo ~1,3 lần lên màn nên 11 đơn vị thành ~14px.
 * Chép với `.hoverGon .hoverLabel` trong `chart.module.css`.
 */
const HOVER_SIZE_GON = 9;
const HOVER_LINE_H_GON = 11;

/**
 * Vùng vẽ của khổ `compact` — mốc tĩnh cho `labelYFor()` và cho `CHART_GEOMETRY` mà test đọc.
 *
 * Chỉ đúng cho khổ `compact`. Thân component KHÔNG dùng hằng này mà gọi `plotOf()`, vì lề trái còn
 * co theo bề ngang nhãn trục Y thật; `x0` ở đây là SÀN của lề ấy, vùng vẽ thật bắt đầu từ đó trở vào.
 */
const PLOT = {
  x0: PAD_COMPACT.leftMin,
  x1: SIZES.compact.W - PAD_COMPACT.right,
  y0: PAD.top,
  y1: SIZES.compact.H - PAD.bottom,
} as const;

/**
 * Lề phải khi có trục Y thứ hai — đủ chỗ cho nhãn vạch của nó.
 *
 * Nới lề CHỈ khi thật sự có trục phải, không nới sẵn: 100 biểu đồ hiện có không có trục ấy, và nới
 * sẵn là bóp vùng vẽ của cả trăm hình để chừa chỗ cho thứ chúng không dùng.
 */
const PAD_RIGHT_AXIS = 40;

/** Cỡ chữ nhãn vạch, khớp `.tick` trong `chart.module.css`. */
const TICK_FONT_SIZE = 10;

/** Khoảng hở giữa nhãn vạch Y và trục — nhãn canh `end` tại `x0 - 5`. */
const TICK_GAP = 5;

/**
 * Trần của lề trái co giãn.
 *
 * Lề nuốt vùng vẽ, nên phải có điểm dừng: 80 đơn vị là một phần tư khung, đủ cho nhãn 15 ký tự
 * (`decimalsOf()` chặn ở 12 chữ số thập phân, cộng `'0,'` là 14). Chạm trần rồi thì thà để một
 * nhãn cực đoan bị cắt còn hơn bóp vùng vẽ xuống dưới mức đọc được.
 */
const MAX_PAD_LEFT = 80;

/**
 * Khung vẽ, tính theo trục Y phải có hay không VÀ theo bề ngang nhãn trục Y thật.
 *
 * Lề trái co giãn kể từ khi `pickScale()` được phép trả nhãn vượt ngân sách 6 ký tự (bên
 * `core/chart/build.ts`): với kết quả siêu nhỏ, mọi bậc hiển thị đều làm nhãn co về `'0'`, nên luật
 * ở đó nay chọn "nhãn dài nhưng phân biệt" thay vì "nhãn ngắn nhưng sai". Đổi lại, lề 36 cố định
 * không còn đủ, và một nhãn tràn qua `x = 0` bị `<svg>` cắt IM LẶNG — mất đúng những chữ số đầu.
 *
 * Ở khổ `wide`, `PAD.left = 36` vẫn là sàn, nên nhãn tối đa 6 ký tự không xê dịch một đơn vị nào —
 * đo được: `textWidth('123456', 10) + 5 = 34,4`, dưới sàn. Khổ `compact` bỏ sàn ấy từ 19/10/2026,
 * xem `PAD_COMPACT`: lề trái chỉ vừa đủ cho nhãn, nên trục mang nhãn ngắn được vùng vẽ rộng hơn.
 */
function plotOf(
  size: ChartSize,
  hasRightAxis: boolean,
  yLabels: ReadonlyArray<{ label: string }> = [],
  dates = false,
) {
  const { W, H } = SIZES[size];
  const rongNhat = Math.max(0, ...yLabels.map((tick) => textWidth(tick.label, TICK_FONT_SIZE)));
  const x0 = Math.min(
    MAX_PAD_LEFT,
    size === 'compact'
      ? Math.max(
          PAD_COMPACT.leftMin,
          Math.ceil(rongNhat * PAD_COMPACT.chuThat) + TICK_GAP + PAD_COMPACT.tho,
        )
      : Math.max(PAD.left, Math.ceil(rongNhat) + TICK_GAP),
  );
  const lePhai = size === 'compact' ? PAD_COMPACT.right : PAD.right;

  return {
    x0,
    x1: hasRightAxis ? W - PAD_RIGHT_AXIS : W - lePhai,
    y0: PAD.top,
    y1: H - (dates ? PAD_BOTTOM_DATES : PAD.bottom),
  } as const;
}

/**
 * Số nhãn vạch giữ lại trên mỗi trục, theo khổ khung.
 *
 * Khổ `compact` giữ 3 nhãn trục X chứ không phải 2 như bản đợt 12. Lý do bản ấy hạ xuống 2 là hàng
 * nhãn dày trở thành thứ nặng nhất dưới hình sau khi bỏ nền và viền vùng vẽ — đúng, nhưng 2 nhãn
 * thì chỉ còn hai đầu miền, và người đọc mất luôn mốc giữa để ước lượng. `thin()` luôn giữ vạch đầu
 * và vạch cuối, nên 3 là "hai đầu cộng một mốc giữa": rẻ nhất mà đọc được.
 *
 * Khổ `wide` có vùng vẽ rộng 594 đơn vị trong khi nhãn vẫn 10 đơn vị chữ, tức thưa gấp đôi ở cùng
 * số nhãn — nên nâng lên 5. Trục Y cũng vậy: vùng vẽ cao 352 thay vì 192.
 */
const LABEL_BUDGET = {
  compact: { x: 3, y: 6 },
  wide: { x: 5, y: 8 },
} as const;

/**
 * Phần bề rộng một bậc mà thân cột chiếm, ở lối vẽ CỘT. Phần dư là khe giữa hai cột.
 *
 * 0,7 chứ không phải 1: cột dính liền nhau đọc thành một mảng đặc, mất luôn thứ khiến người ta chọn
 * lối cột — đếm được từng mức một.
 */
const BAR_FILL = 0.7;

/**
 * Trần bề rộng một cột.
 *
 * Đường quét ít điểm (một biến chỉ có 5 mức chẳng hạn) sẽ cho bậc rất rộng, và cột rộng 100 đơn vị
 * trông như một khối hộp chứ không như dữ liệu. Chặn lại để hình còn ra hình.
 */
const BAR_MAX_WIDTH = 28;

/**
 * Phần bề rộng một phiên mà thân NẾN chiếm — cùng 0,68 của biểu đồ nến ở màn bảng chuỗi giá, để hai
 * chỗ vẽ nến trông như một. Sàn 0,6 đơn vị: 250 phiên trên khổ 320 chỉ còn ~1,1 đơn vị một phiên,
 * và thân mảnh hơn thế thì bấc che hết.
 */
const CANDLE_FILL = 0.68;
const CANDLE_MIN_WIDTH = 0.6;

/**
 * Lớp CSS của một tông chuỗi.
 *
 * Lớp tông chỉ đặt `color`; nét, dải chuyển màu và mẫu trong legend đều đọc `currentColor` — nhờ
 * vậy MỘT lớp mỗi tông là đủ cho cả ba, thay vì ba lớp nhân bốn tông. Ánh xạ tay để tên lớp băm
 * của CSS Module không bị gọi động (cùng nếp `toneClass()` của `CategoryIcon`).
 */
const TONE_CLASS: Readonly<Record<SeriesTone, string>> = {
  primary: styles.tonePrimary ?? '',
  teal: styles.toneSeriesTeal ?? '',
  violet: styles.toneSeriesViolet ?? '',
  muted: styles.toneSeriesMuted ?? '',
};

/**
 * Chiều cao đặt nhãn của một mốc tham chiếu, tính từ chiều cao của chính đường ấy.
 *
 * Bình thường nhãn nằm ngay TRÊN đường — mắt đọc "chữ rồi tới đường" tự nhiên hơn chiều ngược
 * lại. Nhưng mốc sát mép trên (RSI 70 khi miền Y dừng ở 72 chẳng hạn) thì nhãn ở trên sẽ tràn ra
 * ngoài vùng vẽ và bị cắt cụt, nên lật xuống dưới đường. Ngưỡng 9 là chiều cao một dòng chữ 9px.
 */
function labelYFor(y: number): number {
  return y - 4 < PLOT.y0 + 9 ? y + 11 : y - 4;
}

/** Các dạng vẽ của `LineChart` — hai dạng của hình bóc tách vẽ ở `WaterfallChart` / `DonutChart`. */
export type LineVariant = Exclude<DangVe, 'waterfall' | 'donut'>;

/**
 * Bán kính chấm của dạng Điểm, theo mật độ: chuỗi thưa (41 mức quét) chấm to dễ thấy, chuỗi dày
 * (248 phiên) chấm nhỏ để các chấm không dính thành một vệt.
 */
function banKinhCham(soDiem: number): number {
  return soDiem <= 60 ? 2.6 : 1.6;
}

export interface LineChartProps {
  model: LineChartModel;
  /**
   * Gốc để ghép `id` của `<pattern>`.
   *
   * Bắt buộc, không có mặc định: `<pattern id>` phải duy nhất trong CẢ tài liệu, mà bản trên trang
   * và bản trong màn phóng to cùng nằm trong DOM khi lớp phủ đang mở. Một giá trị mặc định là hai
   * node trùng `id`, và trình duyệt lấy node đầu — tức vùng gạch chéo của màn phóng to trỏ nhầm.
   * Bắt người gọi truyền vào khiến chỗ phân biệt nằm ở `ChartBody`, nơi nhìn thấy cả hai bản.
   */
  idBase: string;
  /**
   * Cho hình CHOÁN HẾT chỗ được cấp thay vì giữ tỉ lệ 16/10 — dùng ở màn phóng to.
   *
   * Không đổi `viewBox`, chỉ đổi cách khung ngoài chiếm chỗ: `preserveAspectRatio` đã lo phần nội
   * dung không bị méo, nên hình lớn lên đúng tỉ lệ và tự căn giữa phần dư.
   */
  fill?: boolean;
  /**
   * Nhả tay tại một điểm đang dò thì gọi hàm này với `(khoá biến trên trục X, giá trị X của điểm)`
   * — nơi gọi (`ChartBody`) tự quyết định có truyền hay không: `undefined` khi trục X hiện không
   * phải một biến input thật (ví dụ đang xem theo thời gian), lúc đó nhả tay chỉ tắt vệt dò như
   * cũ, không ghi gì.
   */
  onApplyPoint?: (key: string, value: number) => void;
  /**
   * Ép một khổ khung cụ thể thay vì để hook tự đo bề ngang màn hình.
   *
   * Màn phóng to truyền `'wide'`: lớp phủ chiếm trọn màn ở MỌI bề ngang, kể cả điện thoại xoay
   * ngang, nên nó không được ăn theo mốc 1024px vốn dành cho biểu đồ nằm trong dòng chảy trang.
   */
  size?: ChartSize;
  /**
   * Dạng vẽ chuỗi CHÍNH — đường liền (mặc định), cột đứng, chấm, bậc thang, hay vùng âm/dương.
   *
   * Chỉ đổi cách vẽ, không đổi dữ liệu: cùng `model.points`, cùng trục, cùng vạch dò, cùng lối
   * bấm-áp-dụng. Người gọi (`ChartBody`) chịu trách nhiệm hai điều kiện mà component này không tự
   * kiểm được: chỉ mời lối cột khi biểu đồ có ĐÚNG MỘT chuỗi (chồng cột với đường phụ thì không
   * đọc được), và dựng model với `zeroBaseline` để cột có mốc 0 mà đứng. Bốn dạng còn lại theo
   * luật của `dangVeCuaHinh()`; component không tự hỏi lại.
   */
  variant?: LineVariant;
}

export function LineChart({
  model,
  idBase,
  fill = false,
  onApplyPoint,
  size: sizeProp,
  variant = 'line',
}: LineChartProps) {
  const pick = usePick();
  const t = useT();
  const labelText = useLabelText();

  /*
   * Hook LUÔN được gọi, kể cả khi `sizeProp` đã quyết định tất cả — quy tắc hook của React không
   * cho gọi có điều kiện. Rẻ: nó chỉ giữ một chuỗi và đăng ký một `matchMedia`.
   */
  const sizeTuDo = useChartSize();
  const size = sizeProp ?? sizeTuDo;
  const { W, H } = SIZES[size];
  const areaId = `${idBase}-area`;
  const svgRef = useRef<SVGSVGElement>(null);

  /*
   * Điểm đang dò (rê chuột / chạm-kéo) — `null` là không đang dò. Cục bộ trong component: bản
   * trên trang và bản trong `ChartFullscreen` là hai instance riêng, không có lý do phải đồng bộ
   * vệt dò giữa chúng.
   */
  const [hover, setHover] = useState<ChartPoint | null>(null);

  /*
   * Vệt dò vừa GIỮ LẠI vì nhả tay không ghi được gì (xem `handlePointerUp`) — `true` thì
   * `handlePointerLeave` không được xoá `hover`, vì di chuột đi sau khi bấm là chuyện đương nhiên
   * (đọc kết quả xong, đưa tay đi làm việc khác), không phải một lượt "rê chuột suông" mới cần tắt
   * ngay. Đặt lại `false` ở đầu MỖI cử chỉ mới (`pointerdown`) và khi cử chỉ bị huỷ
   * (`pointercancel`) — chỉ giữ đúng một lượt bấm, không giữ mãi qua các lần dò tiếp theo.
   */
  const [pinned, setPinned] = useState(false);

  /*
   * Gom mọi phần TÍNH TOÁN từ `model` vào một `useMemo` duy nhất, khoá theo `[model]`.
   *
   * Bắt buộc từ khi thêm dò điểm: `hover` đổi theo mỗi `pointermove` (hàng chục lần/giây khi rê),
   * mỗi lần đổi là một lượt re-render — thiếu `useMemo` thì `linePath()` (~1,76ms cho chuỗi 248
   * điểm, theo số đo ở docblock `ChartBody`) và `gapsOf()` chạy lại vô ích mỗi lần, dù `model`
   * không hề đổi. `model` là tham chiếu ổn định giữa các lần re-render do hover (nó đến từ
   * `useMemo` ở `ChartBody`, chỉ đổi khi input/kết quả/trục thật sự đổi).
   */
  const {
    plot,
    sx,
    sy,
    syRight,
    lines,
    drawOrder,
    marked,
    refs,
    bars,
    dots,
    sign,
    candles,
    xLabels,
    yLabels,
    yRightLabels,
  } = useMemo(() => {
    /*
     * Nhãn trục Y phải thưa TRƯỚC khi dựng khung: lề trái co theo bề ngang nhãn thật, mà nhãn thật
     * là tập đã thưa chứ không phải toàn bộ vạch — thưa xong mới đo là đo đúng thứ sắp vẽ.
     */
    const budget = LABEL_BUDGET[size];
    const nhanY = thin(model.y.ticks, budget.y);
    const box = plotOf(size, model.yRight !== undefined, nhanY, model.x.dates === true);
    /*
     * Bỏ phần đầu trục chưa tính được (khởi động của chỉ báo: n phiên đầu của EMA, SMA…): trước đây
     * nó được tô gạch chéo và chiếm phần lớn bề ngang, chủ dự án thấy vô nghĩa (17/11/2026) và muốn
     * phần có số liệu rộng ra. Trục bắt đầu từ phiên ĐẦU TIÊN chuỗi chính tính được; mọi thứ nằm trước
     * mốc ấy (đường phụ, nến, nhãn vạch) bị bỏ khỏi hình, vẫn còn nguyên trong bảng số. Dạng Cột giữ
     * trục cũ: bề rộng cột chia theo số điểm, cắt đầu trục là lệch cột.
     */
    const dauTrai = model.points.find((point) => point.y !== null && Number.isFinite(point.y));
    const tuX =
      variant !== 'bar' && dauTrai !== undefined && dauTrai.x > model.x.domain[0]
        ? dauTrai.x
        : model.x.domain[0];
    const trongTruc = (x: number) => x >= tuX;
    const scaleX = linearScale([tuX, model.x.domain[1]], [box.x0, box.x1]);
    // Trục Y lật chiều: toạ độ SVG đi xuống, giá trị đi lên.
    const scaleY = linearScale(model.y.domain, [box.y1, box.y0]);
    const scaleYRight =
      model.yRight === undefined ? null : linearScale(model.yRight.domain, [box.y1, box.y0]);

    /*
     * MỘT danh sách đường, không phải "đường chính rồi mấy đường phụ".
     *
     * `seriesOf()` bên Domain là chỗ duy nhất biết ghép chuỗi chính (`model.points`) với chuỗi phụ
     * (`model.overlays`); ở đây chỉ lặp. Biểu đồ một chuỗi vẫn ra đúng một phần tử, đi qua đúng
     * `linePath`/`areaPath` như trước — không có nhánh riêng nào cho "trường hợp cũ".
     */
    const drawn = seriesOf(model).map((series, index) => {
      const toY = series.axis === 'right' && scaleYRight !== null ? scaleYRight : scaleY;
      /*
       * Bốn dạng Nến, Điểm, Bậc thang và Lãi/lỗ bỏ dải chuyển màu dưới chuỗi CHÍNH: dải tô
       * dưới đường phủ mờ lên nến; chấm rời mà có dải tô nối liền dưới chúng là nói giữa hai chấm có
       * dữ liệu; bậc thang tô theo đường gấp khúc thì sai hình; còn vùng âm/dương có mảng tô riêng.
       * Chuỗi phụ giữ nguyên.
       */
      const boDaiTo =
        index === 0 &&
        (variant === 'candle' ||
          variant === 'dots' ||
          variant === 'step' ||
          variant === 'signArea');
      return {
        key: series.key,
        label: series.label,
        tone: series.tone,
        dash: series.dash === true,
        width: series.width ?? 2,
        /* Bất biến của `seriesOf()`: phần tử đầu LÀ chuỗi chính. */
        primary: index === 0,
        /*
         * Điểm tính được đứng một mình (G11, 30/11/2026): nét đường không hiện gì ở đó, nên dạng Đường
         * vẽ một chấm. Chỉ chuỗi chính ở dạng Đường; Điểm đã có chấm, Cột có cột, Bậc thang giữ luật riêng.
         */
        lone:
          index === 0 && variant === 'line'
            ? lonePoints(
                series.points.filter((p) => trongTruc(p.x)),
                scaleX,
                toY,
              )
            : [],
        onRight: series.axis === 'right' && scaleYRight !== null,
        d:
          index === 0 && variant === 'step'
            ? stepPath(
                series.points.filter((p) => trongTruc(p.x)),
                scaleX,
                toY,
              )
            : linePath(
                series.points.filter((p) => trongTruc(p.x)),
                scaleX,
                toY,
              ),
        area:
          series.area === true && !boDaiTo
            ? areaPath(
                series.points.filter((p) => trongTruc(p.x)),
                scaleX,
                toY,
                box.y1,
              )
            : '',
      };
    });
    /*
     * Dạng Nến bỏ đường giá đóng cửa vẽ kèm (SMA): thân nến đã mang giá đóng cửa của từng phiên, nối
     * chúng thêm một đường là vẽ giá hai lần chồng lên nhau. Bỏ ở ĐÂY nên legend và dải chuyển màu
     * cũng không còn nó. Mô hình vẫn mang chuỗi ấy — bảng số còn cột Giá đóng cửa, và ô chọn đọc
     * cùng một mô hình ở mọi dạng nên danh sách dạng không đổi khi chọn Nến.
     */
    const ve =
      variant === 'candle' && model.candles !== undefined
        ? drawn.filter((series) => series.key !== CLOSE_PRICE_KEY)
        : drawn;

    return {
      plot: box,
      sx: scaleX,
      sy: scaleY,
      syRight: scaleYRight,
      lines: ve,
      /*
       * Thứ tự VẼ, khác thứ tự đọc: chuỗi chính vẽ SAU CÙNG nên nó nằm trên mọi chuỗi phụ.
       *
       * Không phải chuyện thẩm mỹ — chuỗi chính là đầu ra của công thức, còn chuỗi phụ là bối
       * cảnh; để đường giá cắt ngang đè lên đúng đường SMA mà trang đang giải thích là lấy nền
       * che mất hình.
       *
       * `lines` giữ nguyên thứ tự chính-trước, và có HAI chỗ đọc nó theo thứ tự ấy: legend (nơi
       * chuỗi chính phải đứng đầu, khớp cột bảng số mà Domain đã xếp chính-trước), và khối
       * `<defs>` dựng dải chuyển màu cho chuỗi phụ bằng `lines.slice(1)` — phép cắt ấy NGẦM dựa
       * vào bất biến "phần tử đầu là chuỗi chính" của `seriesOf()`. Đảo thứ tự `lines` là đụng cả
       * hai chỗ, không riêng legend.
       *
       * Biểu đồ MỘT chuỗi: cả hai mảng có đúng một phần tử giống nhau, nên DOM không đổi.
       */
      drawOrder: [...ve.slice(1), ...ve.slice(0, 1)],
      /* Gạch chéo và dấu "giá trị hiện tại" bám CHUỖI CHÍNH, không bám chuỗi phụ nào. */
      marked: model.points.find((point) => point.marked === true),
      /*
       * Mốc tham chiếu — chỉ CHIẾU toạ độ, không lọc gì.
       *
       * Việc hỏi "mốc này có nằm trong khung không" đã xong ở `buildChartModel()`; mảng tới đây
       * chỉ còn những mốc chắc chắn lọt. Lọc lại lần nữa ở đây là dựng lên nguồn sự thật thứ hai
       * cho cùng một câu hỏi, và hai nguồn ấy sẽ lệch nhau vào ngày ai đó đổi quy tắc ở một chỗ.
       *
       * Nhãn đặt TRÊN đường một nhịp, trừ khi đường sát mép trên đến mức nhãn bị cắt — lúc đó
       * lật xuống dưới. Không có phép đo DOM nào ở đây: cả hai số đều suy từ `viewBox`.
       */
      refs: (model.referenceLines ?? []).map((line) => {
        const yPos = scaleY(line.value);
        return { value: line.value, label: line.label, y: yPos, labelY: labelYFor(yPos) };
      }),
      /*
       * Cột của lối vẽ CỘT — mảng rỗng ở lối đường, nên nhánh render không phải hỏi lại `variant`.
       *
       * Chân cột là toạ độ của SỐ 0, kẹp vào trong vùng vẽ. Kẹp là lớp phòng thân, không phải luật:
       * `ChartBody` chỉ bật lối cột kèm `zeroBaseline`, nên 0 luôn nằm trong miền. Nhưng nếu một
       * ngày nào đó ai đó gọi thẳng component này mà quên cờ ấy, kẹp giữ cột nằm trong khung thay
       * vì cho nó chạy ra ngoài rồi bị `<svg>` cắt im lặng.
       *
       * Điểm `y === null` (chỗ không tính được, đang vẽ gạch chéo) bị loại hẳn — vẽ một cột cao 0
       * ở đó là nói "giá trị bằng không", đúng thứ FR-06 cấm.
       */
      bars:
        variant !== 'bar'
          ? []
          : (() => {
              const soDiem = model.points.length;
              const buoc = soDiem > 1 ? (box.x1 - box.x0) / (soDiem - 1) : box.x1 - box.x0;
              const rong = Math.max(1, Math.min(BAR_MAX_WIDTH, buoc * BAR_FILL));
              const chanY = Math.min(Math.max(scaleY(0), box.y0), box.y1);

              return model.points.flatMap((point, index) => {
                if (point.y === null || !trongTruc(point.x)) return [];
                const dinhY = scaleY(point.y);
                return [
                  {
                    // Chỉ số điểm, không phải nhãn x: nhãn in ít chữ số nên trùng nhau (41 mức quét chỉ có
                    // 11 nhãn khác nhau trên `rut-truoc-han`), và chuỗi không ngày thì mọi nhãn rỗng. Khoá
                    // trùng làm React không gỡ được `<rect>` cũ: cột "ma" tích tụ mỗi lần gõ (29/10/2026).
                    key: String(index),
                    x: scaleX(point.x) - rong / 2,
                    y: Math.min(dinhY, chanY),
                    w: rong,
                    /* Sàn 1 đơn vị: giá trị bằng đúng 0 vẫn phải để lại một vệt, không biến mất. */
                    h: Math.max(1, Math.abs(dinhY - chanY)),
                    marked: point.marked === true,
                  },
                ];
              });
            })(),
      /*
       * Chấm của dạng ĐIỂM — mảng rỗng ở mọi dạng khác. Điểm không tính được bị loại hẳn, đúng như
       * cột: một chấm ở đó là nói nó có giá trị.
       */
      dots:
        variant !== 'dots'
          ? []
          : model.points.flatMap((point, index) =>
              /*
               * Khoá theo vị trí, không theo nhãn: hai mức quét kề nhau có thể in ra cùng một nhãn
               * sau khi làm tròn ("1,2 tỷ ₫"), và hai khoá trùng là React nhập nhầm hai chấm.
               */
              point.y === null || !trongTruc(point.x)
                ? []
                : [{ key: String(index), cx: scaleX(point.x), cy: scaleY(point.y) }],
            ),
      /*
       * Mảng tô của dạng VÙNG ÂM/DƯƠNG: một vùng giữa đường và mốc 0, vẽ hai lần qua hai vùng cắt
       * (trên mốc 0 và dưới mốc 0) để mỗi nửa mang màu của nó. `null` ở mọi dạng khác.
       *
       * Mốc 0 luôn nằm trong miền ở dạng này — hình chỉ mời nó khi kết quả có cả số dương lẫn số âm
       * (`coDoiDau()`), tức miền trải qua 0. Vẫn kẹp vào vùng vẽ để phòng thân, cùng lối chân cột.
       */
      sign:
        variant !== 'signArea'
          ? null
          : (() => {
              const zeroY = Math.min(Math.max(scaleY(0), box.y0), box.y1);
              return {
                zeroY,
                d: areaPath(
                  model.points.filter((p) => trongTruc(p.x)),
                  scaleX,
                  scaleY,
                  zeroY,
                ),
              };
            })(),
      /*
       * Nến của dạng NẾN — `null` ở mọi dạng khác. Bốn đường `<path>` (bấc và thân, tăng và giảm)
       * chứ không phải ba thẻ cho mỗi phiên: 250 phiên là 750 nút SVG mà file xuất PDF/PNG phải chép
       * lại, trong khi màu chỉ có hai.
       *
       * Phần tử thứ i là phiên x = i (bất biến của `LineChart.candles`), nên toạ độ ngang đi qua
       * đúng thang x của đường kết quả và cây nến đứng thẳng dưới điểm của chính phiên nó. Thân phiên
       * đứng giá (mở = đóng) nới lên 1 đơn vị, không thì cây nến biến mất hẳn — cùng luật với biểu đồ
       * nến ở màn bảng chuỗi giá.
       */
      candles:
        variant !== 'candle' || model.candles === undefined
          ? null
          : (() => {
              const nen = model.candles;
              const soBuoc = model.x.domain[1] - tuX;
              const buoc = soBuoc > 0 ? (box.x1 - box.x0) / soBuoc : box.x1 - box.x0;
              const rong = Math.max(CANDLE_MIN_WIDTH, Math.min(BAR_MAX_WIDTH, buoc * CANDLE_FILL));
              const d = { bacTang: '', thanTang: '', bacGiam: '', thanGiam: '' };
              nen.forEach((cay, index) => {
                if (!trongTruc(index)) return;
                const x = scaleX(index);
                const yMo = scaleY(cay.open);
                const yDong = scaleY(cay.close);
                const dinh = Math.min(yMo, yDong);
                const cao = Math.max(1, Math.abs(yDong - yMo));
                const bac = `M${fixed(x)},${fixed(scaleY(cay.high))}V${fixed(scaleY(cay.low))}`;
                const than = `M${fixed(x - rong / 2)},${fixed(dinh)}h${fixed(rong)}v${fixed(cao)}h${fixed(-rong)}Z`;
                if (cay.up) {
                  d.bacTang += bac;
                  d.thanTang += than;
                } else {
                  d.bacGiam += bac;
                  d.thanGiam += than;
                }
              });
              /* Bấc mảnh hơn thân khi phiên dày, nếu không bấc rộng 1 đơn vị nuốt thân 0,75 đơn vị. */
              return { ...d, soPhien: nen.length, netBac: Math.min(1, Math.max(0.4, rong / 2)) };
            })(),
      /* Số nhãn theo khổ khung — xem `LABEL_BUDGET` về lý do 3 chứ không phải 2. */
      xLabels: thin(
        model.x.ticks.filter((tick) => trongTruc(tick.value)),
        budget.x,
      ),
      yLabels: nhanY,
      /* Trục Y phải: cùng số nhãn với trục trái để hai bên đọc ngang hàng nhau. */
      yRightLabels: model.yRight === undefined ? [] : thin(model.yRight.ticks, budget.y),
    };
  }, [model, size, variant]);

  function handlePointerMove(event: ReactPointerEvent<SVGRectElement>) {
    const svg = svgRef.current;
    if (svg === null) return;

    // Đọc DOM ở ĐÂY, trong handler — hợp lệ, xem quyết định 2 ở docblock đầu file.
    const rect = svg.getBoundingClientRect();
    const viewPoint = pointerToViewBox(rect, event.clientX, event.clientY, W, H);
    if (viewPoint === null) return;

    const clampedX = Math.min(Math.max(viewPoint.x, plot.x0), plot.x1);
    setHover(nearestPointByX(model.points, clampedX, sx) ?? null);
  }

  function handlePointerDown(event: ReactPointerEvent<SVGRectElement>) {
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Trình duyệt cũ hoặc jsdom không có API này — bỏ qua an toàn, cùng nếp `ChartFullscreen`.
    }
    // Cử chỉ MỚI bắt đầu — vệt dò của lượt bấm trước (nếu có) hết hạn từ đây.
    setPinned(false);
    handlePointerMove(event);
  }

  function handlePointerUp(event: ReactPointerEvent<SVGRectElement>) {
    /*
     * Nhả tay tại điểm đang dò — một lượt CHỌN thật, ghi giá trị đó vào ô Số liệu (nếu cho phép).
     *
     * KHÔNG ghi điểm `y === null` — phần đường vẽ gạch chéo, tức mức mà chính biểu đồ đang nói là
     * không tính được. Ghi nó vào ô Số liệu là lấy đúng thứ hình vừa từ chối làm giá trị mới, và nó
     * từng tạo ra một ngõ cụt thật: mỗi cú bấm trong vùng chết đẩy giá trị hiện tại lên cao hơn, mà
     * miền quét luôn bám quanh giá trị hiện tại, nên chỉ vài cú là cả miền trôi ra khỏi vùng còn dữ
     * liệu — lúc ấy không trục nào vẽ được nữa. Chặn ngay từ cú bấm là chặn tận gốc, thay vì chữa
     * hậu quả ở `buildChartModel`.
     */
    const ghiDuoc = hover !== null && hover.y !== null && onApplyPoint !== undefined;
    if (ghiDuoc) onApplyPoint(model.sweepKey, hover.x);

    // Chạm: giữ lại vệt dò sau khi nhấc ngón tay — ngón tay vừa che mất đúng chỗ cần đọc.
    if (event.pointerType === 'touch') return;

    /*
     * Cú bấm KHÔNG ghi được gì — trục hiện không áp dụng được (`onApplyPoint` vắng mặt, xem guard ở
     * `ChartBody`), hoặc điểm vừa bấm nằm trong vùng không tính được. Người dùng vẫn vừa bấm thật,
     * nên GHIM vệt dò lại làm phản hồi DUY NHẤT của cú bấm đó — `pinned=true` khiến
     * `handlePointerLeave` bên dưới bỏ qua, vì đưa chuột đi sau khi bấm là chuyện đương nhiên, không
     * phải lúc để xoá. Ghi được rồi thì khác hẳn: dấu "giá trị hiện tại" đã tự nhảy tới đúng chỗ vừa
     * bấm, vệt dò xong việc, ẩn ngay để khỏi chồng lên dấu đó.
     */
    if (hover !== null && !ghiDuoc) {
      setPinned(true);
      return;
    }
    setHover(null);
  }

  /*
   * Huỷ cử chỉ (ví dụ trình duyệt nhận nhầm thành cuộn trang) KHÔNG phải một lượt chọn — chỉ tắt
   * vệt dò như `pointerup` từng làm trước khi có `onApplyPoint`, không gọi callback ghi giá trị.
   */
  function handlePointerCancel(event: ReactPointerEvent<SVGRectElement>) {
    if (event.pointerType === 'touch') return;
    setPinned(false);
    setHover(null);
  }

  function handlePointerLeave(event: ReactPointerEvent<SVGRectElement>) {
    // Chạm: `pointerup` đã lo; `pointerleave` do cuộn trang không được xoá vệt dò oan.
    if (event.pointerType === 'touch') return;
    // Vừa GHIM ở `pointerup` (nhả tay không ghi được gì) — đưa chuột đi không được xoá mất phản hồi.
    if (pinned) return;
    setHover(null);
  }

  const hoverX = hover !== null ? sx(hover.x) : null;
  const hoverOnRight = hoverX !== null && hoverX > (plot.x0 + plot.x1) / 2;

  /*
   * Chỗ đứng của hai nhãn NỔI, tính trước JSX vì `floatingLabel()` cần đọc chính chuỗi sắp vẽ.
   *
   * Luật chọn bên giữ nguyên — trái của vạch khi vạch ở nửa phải VÙNG VẼ — nên nhãn nào vốn đã vừa
   * thì không nhúc nhích; `floatingLabel()` chỉ can thiệp đúng lúc chuỗi sắp chạy qua mép khung.
   */
  /*
   * Ô dò nhiều dòng (hình các đường thành phần, 26/10/2026): dòng đầu là ngày, rồi mỗi đường một dòng
   * "tên: số" ở cùng phiên — thứ cần đọc là khoảng cách giữa các đường, mà một số trần của riêng
   * đường chính không nói được. Mọi chuỗi cùng lưới x với chuỗi chính, nên chỉ số của điểm đang dò
   * trỏ đúng phiên ở mọi chuỗi.
   */
  const hoverIndex = hover === null ? -1 : model.points.indexOf(hover);
  const moiChuoi = hover !== null && model.hoverAllSeries === true ? seriesOf(model) : [];
  const dongDo = moiChuoi.map((series) => {
    const point = series.points[hoverIndex];
    return `${pick(series.label)}: ${labelText(point?.shortValueLabel ?? point?.valueLabel ?? '')}`;
  });
  const hoverText =
    hover === null
      ? ''
      : dongDo.length > 0
        ? labelText(hover.shortLabel ?? hover.label)
        : `${labelText(hover.shortLabel ?? hover.label)} · ${labelText(hover.shortValueLabel ?? hover.valueLabel)}`;
  /* Đặt theo dòng DÀI NHẤT: mọi dòng cùng một phía của vạch dò, cùng một mép canh. */
  const dongDaiNhat = [hoverText, ...dongDo].reduce(
    (dai, dong) => (dong.length > dai.length ? dong : dai),
    '',
  );
  const hoverPlace =
    hoverX === null
      ? null
      : floatingLabel(
          hoverX,
          hoverOnRight ? 'end' : 'start',
          dongDaiNhat,
          size === 'compact' ? HOVER_SIZE_GON : FLOAT_LABEL_SIZE,
          W,
        );

  const markedText =
    marked === undefined ? '' : labelText(marked.shortValueLabel ?? marked.valueLabel);
  const markedPlace =
    marked === undefined
      ? null
      : floatingLabel(
          sx(marked.x),
          sx(marked.x) > (plot.x0 + plot.x1) / 2 ? 'end' : 'start',
          markedText,
          FLOAT_LABEL_SIZE,
          W,
        );

  /*
   * Legend — CHỈ khi có từ hai chuỗi trở lên.
   *
   * Trả về `null` khi một chuỗi, và cả khối dưới bọc trong `<>…</>`: một fragment chứa `null` dựng
   * ra ĐÚNG cùng DOM như trả về một mình thẻ `<div>`, nên 100 biểu đồ hiện có không mọc thêm một
   * node nào. Đó là điều kiện của cả đợt này.
   *
   * Dựng ở đây chứ không ở `ChartFrame`: `ChartFullscreen` dựng `LineChart` thẳng, không đi qua
   * `ChartFrame` — đặt ở đây thì bản phóng to có legend miễn phí, đặt ở kia thì nó câm.
   *
   * Mỗi mục có MẪU NÉT thật (cùng lớp tông, cùng nét đứt, cùng độ dày) chứ không phải một ô màu:
   * màu không được là dấu hiệu duy nhất (NFR-USA-06), và mẫu nét nói luôn cả kiểu nét lẫn độ dày.
   *
   * Đứng DƯỚI hình, canh giữa như tên trục ngang, từ 28/10/2026 — cùng lượt với chú giải trong `<svg>`
   * của hình cột và hình phân tán (`chu-giai-duoi.ts`, lời chủ dự án ở đó). Trước đó nó ở trên hình.
   */
  /*
   * Dạng Nến luôn có legend, kể cả khi chỉ một đường: hình có hai lớp (nến và đường kết quả), và
   * người mới không tự biết đường xanh đậm kia là EMA hay là giá. Hai mẫu nến tăng và giảm đứng sau
   * mục của đường — màu không phải dấu hiệu duy nhất (NFR-USA-06): mẫu là một cây nến có bấc.
   */
  const legend =
    lines.length < 2 && candles === null ? null : (
      // `data-chu-giai`: dấu để `chart-snapshot.ts` tìm và vẽ chú giải này vào hình trong file PDF —
      // nó nằm NGOÀI `<svg>`, nên bản chép hình một mình sẽ mất nó.
      <ul className={styles.legend} data-chu-giai="">
        {lines.map((series) => (
          <li
            key={`leg-${series.key}`}
            className={`${styles.legendItem} ${TONE_CLASS[series.tone]}`}
          >
            <svg
              className={styles.legendSwatch}
              width="18"
              height="8"
              viewBox="0 0 18 8"
              aria-hidden="true"
            >
              <line
                className={`${styles.seriesLine}${series.dash ? ` ${String(styles.seriesDashed)}` : ''}`}
                x1="0"
                y1="4"
                x2="18"
                y2="4"
                strokeWidth={series.width}
              />
            </svg>
            <span className={styles.legendLabel}>{pick(series.label)}</span>
            {/*
              Chuỗi nào đọc trục nào — chỉ nói khi thật sự có hai trục. Không có nó thì hai thang
              lệch hẳn nhau nằm chồng lên nhau mà người đọc không có cách nào biết đường nào đo theo
              mép nào.
            */}
            {model.yRight !== undefined && (
              <span className={styles.legendAxis}>{series.onRight ? '→' : '←'}</span>
            )}
          </li>
        ))}
        {candles !== null &&
          (
            [
              {
                key: 'tang',
                bac: styles.candleWickUp,
                than: styles.candleBodyUp,
                nhan: 'series.legendUp',
              },
              {
                key: 'giam',
                bac: styles.candleWickDown,
                than: styles.candleBodyDown,
                nhan: 'series.legendDown',
              },
            ] as const
          ).map((mau) => (
            <li
              key={`leg-nen-${mau.key}`}
              className={styles.legendItem}
              data-legend-candle={mau.key}
            >
              <svg
                className={styles.legendSwatch}
                width="10"
                height="12"
                viewBox="0 0 10 12"
                aria-hidden="true"
              >
                <path className={mau.bac} d="M5,0V12" />
                <path className={mau.than} d="M2,3h6v6h-6Z" />
              </svg>
              <span className={styles.legendLabel}>{t(mau.nhan)}</span>
            </li>
          ))}
      </ul>
    );

  return (
    <>
      <div className={fill ? `${styles.plot} ${styles.plotFill}` : styles.plot}>
        <svg
          ref={svgRef}
          className={fill ? `${styles.svg} ${styles.svgFill}` : styles.svg}
          /*
            Dấu để đường xuất file tìm lại đúng hình NÀY trong DOM (`cloneChartSvg`).

            Giá trị là `idBase` chứ không phải một chuỗi hằng: bản trên trang và bản trong màn
            phóng to cùng nằm trong DOM khi lớp phủ mở, và chúng khác nhau đúng ở hậu tố `-full`
            của `idBase`. Hỏi thẳng theo `idBase` thì file xuất luôn lấy bản trên trang, không
            phụ thuộc thứ tự node hay việc lớp phủ có đang mở hay không.
          */
          data-chart-svg={idBase}
          viewBox={`0 0 ${String(W)} ${String(H)}`}
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            {/*
            Dải chuyển màu của vùng dưới đường. `id` suy từ `idBase` y như `<pattern>` ở trên và
            vì đúng một lý do: bản trên trang và bản trong màn phóng to cùng nằm trong DOM khi lớp
            phủ đang mở, trùng `id` là bản sau trỏ nhầm vào node của bản trước. Tuyệt đối KHÔNG
            dùng `useId()` — cả thư mục này nằm sau ranh giới `next/dynamic`, nơi id React sinh ra
            khác nhau giữa HTML tĩnh và lượt hydrate.
          */}
            <linearGradient id={areaId} x1="0" y1="0" x2="0" y2="1">
              <stop className={styles.areaTop} offset="0" />
              <stop className={styles.areaBottom} offset="1" />
            </linearGradient>

            {/*
            Dải chuyển màu riêng cho từng chuỗi PHỤ có xin tô vùng.

            Lớp tông đặt trên chính thẻ `<linearGradient>` chứ không trên `<path>`: hai `<stop>` bên
            trong đọc `stop-color: var(--series-ink)`, mà biến ấy thừa kế theo cây DOM của CHÍNH
            gradient, không theo hình đang tham chiếu tới nó. Đặt nhầm chỗ là cả dải tô rơi về giá
            trị mặc định của khe.

            `id` ghép thêm `key` của chuỗi vì `idBase` đã phân biệt bản trên trang với bản phóng to,
            còn `key` phân biệt các chuỗi trong cùng một bản.
          */}
            {/*
            Hai vùng cắt của dạng Lãi/lỗ: nửa trên và nửa dưới mốc 0. `id` suy từ `idBase`
            như mọi `id` khác ở đây; bản xuất file đổi tên chúng cùng mọi `url(#…)` trỏ tới.
          */}
            {sign !== null && (
              <>
                <clipPath id={`${idBase}-duong`}>
                  <rect
                    x={plot.x0}
                    y={plot.y0}
                    width={plot.x1 - plot.x0}
                    height={Math.max(0, sign.zeroY - plot.y0)}
                  />
                </clipPath>
                <clipPath id={`${idBase}-am`}>
                  <rect
                    x={plot.x0}
                    y={sign.zeroY}
                    width={plot.x1 - plot.x0}
                    height={Math.max(0, plot.y1 - sign.zeroY)}
                  />
                </clipPath>
              </>
            )}

            {lines.slice(1).map((series) =>
              series.area === '' ? null : (
                <linearGradient
                  key={`grad-${series.key}`}
                  id={`${areaId}-${series.key}`}
                  className={TONE_CLASS[series.tone]}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop className={styles.seriesAreaTop} offset="0" />
                  <stop className={styles.seriesAreaBottom} offset="1" />
                </linearGradient>
              ),
            )}
          </defs>

          {/* Lưới ngang: đủ để đọc độ cao, không kẻ dọc cho khỏi rối. */}
          {model.y.ticks.map((tick) => (
            <line
              key={`grid-${String(tick.value)}`}
              className={styles.grid}
              x1={plot.x0}
              y1={sy(tick.value)}
              x2={plot.x1}
              y2={sy(tick.value)}
            />
          ))}

          {/* Hai trục. */}
          <line className={styles.axis} x1={plot.x0} y1={plot.y1} x2={plot.x1} y2={plot.y1} />
          <line className={styles.axis} x1={plot.x0} y1={plot.y0} x2={plot.x0} y2={plot.y1} />

          {/* Trục Y thứ hai — chỉ có khi một chuỗi phụ thật sự xin nó. */}
          {model.yRight !== undefined && (
            <line className={styles.axis} x1={plot.x1} y1={plot.y0} x2={plot.x1} y2={plot.y1} />
          )}

          {/*
          Mốc tham chiếu — ngưỡng cố định của chỉ báo, ví dụ 30 và 70 của RSI.

          Vẽ Ở ĐÂY, sau hai trục và TRƯỚC vùng tô lẫn đường quét: SVG xếp lớp theo thứ tự thẻ, nên
          đây là chỗ duy nhất mốc nằm dưới đường dữ liệu. Nó là nền để đọc, không phải thứ đáng
          che mất đường.

          Nhãn bám mép TRÁI, không phải mép phải: trên trục thời gian, dấu "giá trị hiện tại" luôn
          rơi vào phiên cuối, nên nhãn của nó neo bên phải — hai nhãn cùng dồn về đó là chồng lên
          nhau. Quầng nền sau chữ (`.refLabel`) lo nốt những lần đường quét đi ngang qua.

          Khoá theo `value` an toàn: hai mốc trùng giá trị là hai mốc trùng nhau.
        */}
          {refs.map((ref) => (
            <g key={`ref-${String(ref.value)}`} data-ref-value={ref.value}>
              <line className={styles.refRule} x1={plot.x0} y1={ref.y} x2={plot.x1} y2={ref.y} />
              <text className={styles.refLabel} x={plot.x0 + 4} y={ref.labelY} textAnchor="start">
                {pick(ref.label)}
              </text>
            </g>
          ))}

          {/*
          Các chuỗi dữ liệu. Vùng tô của MỌI chuỗi vẽ trước, rồi mới tới nét của mọi chuỗi — nếu
          vẽ xen kẽ (tô rồi nét, tô rồi nét) thì dải tô của chuỗi sau phủ mờ lên nét của chuỗi trước.

          Cả hai vòng chạy trên `drawOrder` (chuỗi phụ trước, chuỗi CHÍNH sau cùng), không phải
          `lines` — xem lý do ở chỗ dựng `drawOrder`. Chuỗi chính dùng đúng lớp `.line` và `.area`
          cũ với `id` dải chuyển màu cũ, nên biểu đồ một chuỗi ra đúng cùng chuỗi HTML như trước
          khi mở đường cho nhiều chuỗi. Chuỗi phụ đi lối `.seriesLine`, màu theo lớp tông.
        */}
          {/*
            Lối vẽ CỘT thay hẳn hai vòng dưới, không vẽ chồng lên chúng.

            Một cột mang đúng thông tin mà một điểm trên đường mang, nên vẽ cả hai là in dữ liệu hai
            lần. Vạch dò, dấu "giá trị hiện tại", mốc tham chiếu và lối bấm-áp-dụng đều nằm NGOÀI
            nhánh này nên chúng chạy y nguyên ở cả hai lối — đó là cả lý do lối cột chỉ là một cách
            vẽ khác, không phải một biểu đồ khác.
          */}
          {/*
            Dạng NẾN: nến vẽ TRƯỚC đường kết quả, như đường giá đóng cửa vẽ trước SMA — nến là bối
            cảnh, đường mới là đầu ra của công thức. `data-candles` mang số phiên để test và
            `check:chrome` đếm được mà không phải bóc chuỗi `d`.
          */}
          {candles !== null && (
            <g data-candles={candles.soPhien}>
              <path
                className={styles.candleWickUp}
                d={candles.bacTang}
                strokeWidth={candles.netBac}
              />
              <path
                className={styles.candleWickDown}
                d={candles.bacGiam}
                strokeWidth={candles.netBac}
              />
              <path className={styles.candleBodyUp} d={candles.thanTang} />
              <path className={styles.candleBodyDown} d={candles.thanGiam} />
            </g>
          )}

          {bars.map((bar) => (
            <rect
              key={`bar-${bar.key}`}
              className={
                bar.marked ? `${String(styles.bar)} ${String(styles.barMarked)}` : styles.bar
              }
              x={bar.x}
              y={bar.y}
              width={bar.w}
              height={bar.h}
            />
          ))}

          {/* Dạng Lãi/lỗ: nửa trên mốc 0 một màu, nửa dưới một màu, rồi vạch 0 lên trên. */}
          {sign !== null && sign.d !== '' && (
            <g data-sign-area="">
              <path className={styles.signPositive} d={sign.d} clipPath={`url(#${idBase}-duong)`} />
              <path className={styles.signNegative} d={sign.d} clipPath={`url(#${idBase}-am)`} />
              <line
                className={styles.zeroRule}
                x1={plot.x0}
                y1={sign.zeroY}
                x2={plot.x1}
                y2={sign.zeroY}
              />
            </g>
          )}

          {/* Dạng Điểm: một chấm ở mỗi mức đã tính, không nối. */}
          {dots.map((dot) => (
            <circle
              key={`dot-${dot.key}`}
              className={styles.dot}
              cx={dot.cx}
              cy={dot.cy}
              r={banKinhCham(model.points.length)}
            />
          ))}

          {drawOrder.map((series) =>
            variant === 'bar' || series.area === '' ? null : (
              <path
                key={`area-${series.key}`}
                className={series.primary ? styles.area : styles.seriesArea}
                d={series.area}
                fill={`url(#${series.primary ? areaId : `${areaId}-${series.key}`})`}
              />
            ),
          )}

          {drawOrder.map((series) =>
            series.d === '' ||
            (series.primary &&
              (variant === 'bar' || variant === 'dots')) ? null : series.primary ? (
              <path
                key={`line-${series.key}`}
                className={styles.line}
                d={series.d}
                data-points={model.points.length}
              />
            ) : (
              <path
                key={`line-${series.key}`}
                className={`${styles.seriesLine} ${TONE_CLASS[series.tone]}${
                  series.dash ? ` ${String(styles.seriesDashed)}` : ''
                }`}
                d={series.d}
                strokeWidth={series.width}
                data-series={series.key}
              />
            ),
          )}

          {/* Điểm đứng một mình ở dạng Đường (G11): nét không hiện ở đó nên vẽ một chấm. */}
          {drawOrder.flatMap((series) =>
            series.lone.map((p, i) => (
              <circle
                key={`le-${series.key}-${String(i)}`}
                className={styles.dot}
                cx={p.x}
                cy={p.y}
                r={banKinhCham(model.points.length)}
                data-diem-le=""
              />
            )),
          )}

          {/* Nhãn trục Y, canh phải sát trục. */}
          {yLabels.map((tick) => (
            <text
              key={`y-${String(tick.value)}`}
              className={styles.tick}
              x={plot.x0 - 5}
              y={sy(tick.value) + 3}
              textAnchor="end"
            >
              {tick.label}
            </text>
          ))}

          {/* Nhãn trục Y phải, canh trái sát trục — đối xứng với nhãn trục trái. */}
          {syRight !== null &&
            yRightLabels.map((tick) => (
              <text
                key={`yr-${String(tick.value)}`}
                className={styles.tick}
                x={plot.x1 + 5}
                y={syRight(tick.value) + 3}
                textAnchor="start"
              >
                {tick.label}
              </text>
            ))}

          {/*
            Nhãn trục X. `thin(x.ticks, 2)` giữ đúng vạch đầu và vạch cuối, mà vạch cuối nằm tại
            `plot.x1 = 310` trên khung 320 — canh giữa ở đó là mất đuôi chữ. `tickAnchor` lật nó
            vào trong; các vạch giữa không đổi.
          */}
          {xLabels.map((tick) => (
            <text
              key={`x-${String(tick.value)}`}
              className={styles.tick}
              x={sx(tick.value)}
              y={plot.y1 + 13}
              textAnchor={tickAnchor(sx(tick.value), W)}
            >
              {tick.label}
            </text>
          ))}

          {/*
          Tên hai trục bằng chữ, không xoay dọc: chữ xoay 90 độ ở khổ 360 vừa khó đọc vừa ăn thêm
          lề trái. Tên trục Y đứng ở đầu trên trục dọc, tên trục X ở đầu mút phải trục ngang, như trục Oy và
          Ox trong sách giáo khoa. Trục ngày không có tên trục X (`ChartAxis.dates`).

          Tên trục X từng canh GIỮA đáy; chủ dự án đọc nó là một chú thích đứng trơ trọi giữa hình
          (30/10/2026: _"những biểu đồ khác tôi cũng thấy có chú thích ở giữa màn như lỗi trên"_). Nay
          nó canh `end` tại `plot.x1`, cùng mép phải với nhãn vạch cuối (`tickAnchor`), nên đọc là
          tên của trục chứ không phải một dòng chú thích. Hình cột, phân bố, phân tán và bóc tách theo
          cùng luật; cả năm mang `data-ten-truc-ngang` để test tìm.

          `y = plot.y0 - 4` chứ không phải `- 2`: baseline lùi xuống 4 đơn vị thì cả dòng chữ 10px
          nằm gọn giữa `y = 0` và đường lưới trên cùng, thay vì thò lên trên khung và tì xuống lưới
          cùng một lúc. Đi kèm `PAD.top = 14` ở đầu file — hai con số này là một cặp.

          Nay là `- 3` (30/11/2026, G1 báo cáo kiểm tra): ở baseline 10 (`14 - 4`) hộp chữ của tên có dấu
          tiếng Việt cao tới y = −0,8, tức chạm và vượt mép trên khung (4 phép đo Chrome đỏ trên
          `lich-tra-no`, `diem-hoa-von`, `lai-kep`). Hạ 1 đơn vị: hộp chữ nằm từ y ≈ 0,2, phần thò xuống của
          chữ 10px (~2,3) vẫn chưa tới đường lưới trên cùng.
        */}
          <text className={styles.axisTitle} x={plot.x0 - 2} y={plot.y0 - 3}>
            {pick(model.y.title)}
          </text>

          {/*
            Tên trục Y PHẢI — góc trên bên phải, canh mép phải.

            Bắt buộc chứ không phải trang trí: hai trục mang hai đơn vị khác hẳn nhau (₫ cạnh điểm),
            nên một trục không nói tên mình là người đọc không biết đường nào đo theo thang nào —
            đúng thứ mà cả trục thứ hai sinh ra để giải quyết.

            Canh `end` ở mép viewBox chứ không đặt ngay sau `plot.x1`: chỗ còn lại bên phải chỉ 40
            đơn vị, không đủ cho một tên trục. Đặt ở y trên mép khung vẽ nên nó không đè lên hình,
            cùng cách tên trục trái đang làm.
          */}
          {model.yRight !== undefined && (
            <text className={styles.axisTitle} x={W - 2} y={plot.y0 - 3} textAnchor="end">
              {pick(model.yRight.title)}
            </text>
          )}

          {/* Trục ngày không vẽ tên: nhãn vạch đã là ngày tháng (xem `ChartAxis.dates`). */}
          {model.x.dates !== true && (
            <text
              className={styles.axisTitle}
              x={xAxisTitlePlace(pick(model.x.title), plot.x1).x}
              y={H - 6}
              textAnchor={xAxisTitlePlace(pick(model.x.title), plot.x1).anchor}
              data-ten-truc-ngang=""
            >
              {pick(model.x.title)}
            </text>
          )}

          {/*
          Vùng bắt sự kiện dò điểm — trong suốt, phủ đúng vùng vẽ, đặt SAU mọi thẻ khác (trừ
          overlay dò điểm ngay dưới) để luôn là đích nhận pointer event, bất kể chữ/nét nào đè
          lên nó (`pointer-events: all` trong CSS giữ nguyên vùng bắt dù `fill: transparent`).
        */}
          <rect
            /*
            Con trỏ NÓI RA trạng thái: bàn tay khi bấm ghi được giá trị, chữ thập khi chỉ dò đọc.
            Trước đợt này lúc nào cũng là chữ thập, kể cả trên trục thời gian nơi bấm không làm gì
            — tức dấu hiệu duy nhất mà con trỏ đưa ra là một dấu hiệu sai.
          */
            className={
              onApplyPoint === undefined
                ? styles.hoverCapture
                : `${styles.hoverCapture} ${styles.hoverCaptureReady}`
            }
            data-testid={`${idBase}-hover-capture`}
            x={plot.x0}
            y={plot.y0}
            width={plot.x1 - plot.x0}
            height={plot.y1 - plot.y0}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onPointerLeave={handlePointerLeave}
          />

          {/*
          Vạch dò: vẽ SAU vùng bắt sự kiện nên luôn nổi trên cùng, nhưng `pointer-events: none`
          (CSS) để không tự chặn mất pointer event của chính vùng bắt bên trên nó.
        */}
          {hover !== null && hoverX !== null && hoverPlace !== null && (
            <g
              className={`${styles.hoverOverlay} ${size === 'compact' ? styles.hoverGon : ''}`}
              data-testid={`${idBase}-hover`}
            >
              <line
                className={styles.hoverLine}
                x1={hoverX}
                y1={plot.y0}
                x2={hoverX}
                y2={plot.y1}
              />
              {hover.y !== null && (
                <circle className={styles.hoverDot} cx={hoverX} cy={sy(hover.y)} r="3.5" />
              )}
              {/*
                Bản ở BẬC TRỤC khi Domain có dựng — nhãn này ghép HAI chuỗi đã kèm đơn vị, nên nó là
                chữ dài nhất trên cả hình (xem `hoverText` bên trên). Rơi về bản đầy đủ đúng khi trục
                không chia bậc (xem `ChartPoint.shortLabel`), tức lúc bản đầy đủ chính là bản ở bậc
                trục. Chính vì là chuỗi dài nhất mà nó phải đi qua `floatingLabel()`: canh `end` sát
                mép trái là mất ĐẦU chuỗi, và một nhãn cụt đầu vẫn trông như một nhãn.
              */}
              <text
                className={styles.hoverLabel}
                x={hoverPlace.x}
                y={plot.y0 + 22}
                textAnchor={hoverPlace.anchor}
              >
                {hoverText}
              </text>
              {/* Chấm và dòng số của từng chuỗi — chỉ ở hình các đường thành phần. */}
              {moiChuoi.slice(1).map((series) => {
                const point = series.points[hoverIndex];
                return point === undefined || point.y === null || series.axis === 'right' ? null : (
                  <circle
                    key={`do-cham-${series.key}`}
                    className={styles.hoverDot}
                    cx={hoverX}
                    cy={sy(point.y)}
                    r="3"
                  />
                );
              })}
              {dongDo.map((dong, index) => (
                <text
                  key={`do-dong-${String(index)}`}
                  className={styles.hoverLabel}
                  data-dong-do={index}
                  x={hoverPlace.x}
                  y={
                    plot.y0 +
                    22 +
                    (size === 'compact' ? HOVER_LINE_H_GON : HOVER_LINE_H) * (index + 1)
                  }
                  textAnchor={hoverPlace.anchor}
                >
                  {dong}
                </text>
              ))}
            </g>
          )}

          {/*
          Dấu "giá trị hiện tại": vạch dọc nét đứt + chấm + nhãn chữ (FR-08).

          Vẽ SAU vạch dò, và đó là chủ ý chứ không phải tiện tay. Vạch dò đi theo con trỏ nên nó
          quét qua đúng vị trí của dấu này mỗi lần người dùng rê ngang; ở thứ tự cũ (dấu vẽ trước,
          vạch dò vẽ sau) thì chấm rỗng của vạch dò đè lên chấm đặc của dấu, và người dùng mất chỗ
          neo ngay lúc họ đang so "giá trị hiện tại" với điểm sắp bấm — tức đúng lúc cần nó nhất.

          Đổi lại phải có `pointer-events: none` (lớp `.marker`): nó nay nằm TRÊN vùng bắt sự kiện,
          nên thiếu dòng đó thì rê chuột ngang qua chính cái dấu này sẽ mất luôn vạch dò.
        */}
          {marked !== undefined && markedPlace !== null && (
            <g className={styles.marker} data-testid="chart-marker">
              <line
                className={styles.markerLine}
                x1={sx(marked.x)}
                y1={plot.y0}
                x2={sx(marked.x)}
                y2={plot.y1}
              />
              {marked.y !== null && (
                <circle className={styles.markerDot} cx={sx(marked.x)} cy={sy(marked.y)} r="4" />
              )}
              <text
                className={styles.markerLabel}
                x={markedPlace.x}
                y={plot.y0 + 10}
                textAnchor={markedPlace.anchor}
              >
                {markedText}
              </text>
            </g>
          )}
        </svg>
      </div>
      {legend}
    </>
  );
}

/**
 * Dùng cho test và cho bản in — cùng một hình học, không đoán lại.
 *
 * Là khổ `compact`, và đó là khổ ĐÚNG cho cả hai chỗ dùng: jsdom không cài `matchMedia` nên
 * `useChartSize()` ở lại `'compact'` trong mọi ca kiểm, còn bản in thì `@media print` vốn dựng
 * theo khổ giấy hẹp. Chỗ nào cần khổ rộng thì đọc thẳng `SIZES.wide`, đừng suy từ hằng này.
 */
export const CHART_GEOMETRY = { ...SIZES.compact, PLOT } as const;
