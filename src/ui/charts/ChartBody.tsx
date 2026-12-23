'use client';

import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { buildChartModel, dangVeCuaHinh, dangVeHieuLuc, lyDoKhongVeDang } from '@/application';
import type {
  Bilingual,
  CalcContext,
  CalcInputs,
  CalcOutput,
  CalcWarning,
  DangDoc,
  DangVe,
  FormulaModule,
  HinhDangXem,
  Level,
} from '@/application';
import { usePick, useT } from '@/application/preferences-context';
import { InlineWarning } from '@/ui/result';

import { ChartFrame } from './ChartFrame';
import { ChartFullscreen } from './ChartFullscreen';
import { ChartKindSelect } from './ChartKindSelect';
import { SweepPicker } from './SweepPicker';
import { ZoomButton } from './ZoomButton';
import {
  ColumnChart,
  DonutChart,
  GaugeChart,
  HistogramChart,
  LineChart,
  ScatterChart,
  WaterfallChart,
} from './renderers';
import styles from './chart.module.css';

/**
 * Thân biểu đồ — NẠP TRỄ.
 *
 * Đây là phía sau ranh giới `next/dynamic` của `FormulaChart`. Toàn bộ mã biểu đồ (động cơ quét,
 * chia vạch, dựng path, renderer SVG) nằm trong chunk này, nên 10 công thức không có biểu đồ cùng
 * trang danh sách, trang chủ và 404 không phải tải một byte nào của nó.
 *
 * Component chỉ có ba việc: giữ biến đang chọn cho trục X, gọi `buildChartModel()` một lần, rồi
 * `switch` theo `kind`. Không tính toán — mọi thứ khó đã xong ở Domain.
 */

export interface ChartBodyProps {
  formula: FormulaModule;
  inputs: CalcInputs;
  ctx: CalcContext;
  /** Kết quả đang hiện ở khối Kết quả, để biểu đồ nói đúng câu ấy khi không vẽ được. */
  output: CalcOutput;
  level: Level;
  /** Mã của bộ số liệu đang nạp, để câu mô tả nói rõ đường vẽ theo phiên của mã nào. */
  seriesLabel?: string;
  /**
   * Nhả tay tại một điểm đang dò trên đường quét thì gọi hàm này với `(khoá biến, giá trị X)`.
   *
   * Chỉ forward xuống `LineChart` khi biến trên trục X hiện là một biến INPUT THẬT của công thức
   * đang xem — xem `canApplyPoint` bên dưới. Không áp dụng cho `WaterfallChart`: mỗi cột thác nước
   * là một THÀNH PHẦN khác nhau của phép bóc tách, không phải các mức khác nhau của một biến.
   */
  onApplyPoint?: (key: string, value: number) => void;
  /**
   * Khoá biến mà màn đang KHOÁ, nên bấm/nhả không ghi được gì vào đó.
   *
   * Màn chi tiết khoá những ô mà mã đang nạp không cấp được số. Không biết tập ấy thì biểu đồ
   * vẫn mời "bấm để áp dụng" trên một trục ghi vào đâu cũng không đổi — một lời mời không giữ
   * lời. `setValue()` bên màn đã chặn cú ghi, đây là chặn nốt lời mời.
   *
   * PHẢI có tham chiếu ổn định giữa các lượt render — prop này đi qua `memo(FormulaChart)`.
   */
  lockedKeys?: ReadonlySet<string>;
  /**
   * Báo lên hình ĐANG HIỆN mỗi khi nó đổi: mục đang chọn ở dòng "Xem kết quả đổi theo", dạng Đường
   * hay Cột đang vẽ, và hình có vẽ được hay khối đang hiện cảnh báo (13/10/2026).
   *
   * Khung hướng dẫn mở từ nút "?" cạnh tiêu đề khối đọc đúng thứ này để chỉ in chữ của hình đang
   * hiện — chủ dự án: *"sau khi lựa chọn một select mới từ đường thì mới hiển thị xem biểu đồ dạng
   * đường, tương tự khi click vào xem biểu đồ dạng cột"*. Trạng thái ấy sống ở đây, sau ranh giới
   * nạp trễ, còn nút "?" và khung thì ở màn chi tiết; một lời báo đi lên là mối nối rẻ nhất. Kéo
   * state lên màn chi tiết thì không được: trục MẶC ĐỊNH do `buildChartModel()` chọn, mà màn chi
   * tiết không được chạm vào bộ dựng biểu đồ (bất biến của `FormulaChart.tsx`).
   *
   * PHẢI có tham chiếu ổn định giữa các lượt render — prop này đi qua `memo(FormulaChart)`, và nó
   * còn là phụ thuộc của effect bên dưới.
   */
  onViewChange?: (hinh: HinhDangXem) => void;
}

/**
 * TẠM ẨN nút phóng to — chủ dự án chốt "chưa cần".
 *
 * Lần ẩn trước là vì HỎNG: lớp phủ không nổi lên trên điện thoại. Lần này KHÔNG phải thế, và phân
 * biệt hai lý do là điều đáng ghi lại. Lỗi ấy đã tìm ra nguyên nhân (`ChartFullscreen` xin
 * fullscreen cho `<html>`, đẩy tổ tiên của `<dialog>` lên trên chính nó trong lớp trên cùng của
 * trình duyệt) và đã sửa hẳn; lớp phủ nay chạy đúng ở cả điện thoại lẫn PC, đã chụp màn xác nhận.
 * Nó bị ẩn thuần vì thứ tự ưu tiên sản phẩm.
 *
 * Bật lại là đổi hằng này thành `true` rồi gỡ `.skip` ở `charts.test.tsx`. Giữ nguyên `ZoomButton`,
 * `ChartFullscreen` và state `zoomed` thay vì xoá — 340 dòng lớp phủ ấy gánh những chỗ khó không
 * dựng lại nhanh được: bẫy nút Back của Android, khoá cuộn nền, hậu tố `-full` cho `<pattern id>`,
 * và vệt dò tách biệt giữa hai bản.
 *
 * Kiểu `boolean` tường minh là cố ý: thiếu nó thì TypeScript thu hẹp về kiểu literal `false` và mọi
 * nhánh `true` thành mã chết dưới mắt lint.
 */
const PHONG_TO_BAT: boolean = false;

/**
 * Tên trường kho chữ "Đọc biểu đồ" của từng dạng — thứ báo lên khung "?" (`HinhDangXem.dang`).
 *
 * Mỗi dạng một đoạn riêng từ 03/11/2026: trước đó Nến, Điểm, Bậc thang, Lãi/lỗ đều báo "duong" và
 * Vành khuyên dùng chung đoạn thanh ngang, nên chủ dự án đổi dạng mà khung vẫn in "Dạng Đường".
 * Thang đo có đoạn riêng `thangDo` từ 10/11/2026.
 */
const DANG_DOC: Readonly<Record<DangVe, DangDoc>> = {
  line: 'duong',
  candle: 'nen',
  bar: 'cot',
  dots: 'diem',
  step: 'bac',
  signArea: 'laiLo',
  waterfall: 'thanh',
  donut: 'vanhKhuyen',
  gauge: 'thangDo',
};

/**
 * Chèn các dạng `them` chưa có vào danh sách `goc`, mỗi dạng đứng ngay sau dạng cuối cùng của `goc`
 * đứng trước nó trong `THU_TU_DANG` (đầu danh sách nếu không có). Thứ tự của `goc` giữ nguyên.
 */
function chenDang(goc: ReadonlyArray<DangVe>, them: ReadonlyArray<DangVe>): DangVe[] {
  const ra = [...goc];
  for (const dang of them) {
    if (ra.includes(dang)) continue;
    const viTri = THU_TU_DANG.indexOf(dang);
    let sau = -1;
    ra.forEach((co, i) => {
      if (THU_TU_DANG.indexOf(co) < viTri) sau = i;
    });
    ra.splice(sau + 1, 0, dang);
  }
  return ra;
}

/** Thứ tự in của các dạng — cùng thứ tự `dangVeCuaHinh()` liệt kê, để dạng giữ lại đứng đúng chỗ. */
const THU_TU_DANG: ReadonlyArray<DangVe> = [
  'line',
  'candle',
  'bar',
  'dots',
  'step',
  'signArea',
  'waterfall',
  'donut',
  'gauge',
];

/**
 * Khối biểu đồ khi hình người dùng đã chọn — một mục của "Xem theo" hay một dạng của "Loại biểu đồ" —
 * chưa vẽ được với số liệu hiện tại mà ô chọn vẫn còn việc để làm (23/10/2026): cùng thẻ, cùng hàng
 * tiêu đề và hàng điều khiển của một hình, câu lý do đứng thay cho hình. `<div>` chứ không `<figure>`:
 * không có hình nào để đặt tên, và mọi ca kiểm "không vẽ được" dò đúng sự vắng mặt của `figure`.
 *
 * Hàng tiêu đề KHÔNG phải trang trí: từ 1280px thẻ là lưới hai cột, tiêu đề cột trái, ô chọn cột phải
 * với nhãn ẩn khỏi mắt. Thiếu tiêu đề thì ô chọn đứng trơ ở góc phải một hàng trống, không nhãn.
 */
function ThongBaoHinh({
  title,
  warning,
  picker,
}: {
  title: Bilingual;
  warning: CalcWarning;
  picker: ReactNode;
}) {
  const pick = usePick();
  return (
    <div className={styles.chart}>
      <div className={styles.captionRow}>
        <strong className={styles.captionTitle}>{pick(title)}</strong>
      </div>
      <div className={styles.controls}>{picker}</div>
      <InlineWarning warning={warning} />
    </div>
  );
}

export function ChartBody({
  formula,
  inputs,
  ctx,
  output,
  level,
  seriesLabel,
  onApplyPoint,
  lockedKeys,
  onViewChange,
}: ChartBodyProps) {
  const t = useT();

  /*
   * `null` nghĩa là "chưa chọn gì, dùng trục Domain tự chọn". Cố ý không khởi tạo bằng biến mặc
   * định: nếu chép nó vào state thì lúc đổi chế độ Cơ bản / Nâng cao, state còn giữ một biến giờ
   * đã bị ẩn, và biểu đồ vẽ theo ô người dùng không còn thấy trên màn.
   *
   * Cũng chính nhờ để `null` mà việc nạp bộ số liệu đổi được trục mặc định sang đường thời gian:
   * Domain thấy có phiên giá thì chọn nó, còn khi người dùng đã tự bấm một mục thì `sweepKey` có
   * giá trị và lựa chọn ấy được tôn trọng.
   */
  const [sweepKey, setSweepKey] = useState<string | null>(null);

  /** Đang xem toàn màn hình hay không. */
  const [zoomed, setZoomed] = useState(false);

  /*
   * Dạng vẽ người dùng chọn ở ô "Loại biểu đồ". Mặc định ĐƯỜNG, và giữ nguyên như thế qua mọi lần đổi trục.
   *
   * Không đặt lại về `'line'` khi người dùng đổi trục: lối vẽ là sở thích ĐỌC của họ, không phải
   * thuộc tính của trục đang xem. Bắt chọn lại cột sau mỗi lần đổi trục là bắt nói lại một ý đã nói.
   *
   * Mỗi dạng chỉ vẽ được khi hình mời nó — xem `dangVeCuaHinh()` bên Domain. State vẫn giữ dạng đã
   * chọn cả khi điều kiện tạm mất (đổi sang trục thời gian có đường giá chồng lên thì không còn Cột),
   * nên đổi về trục cũ là dạng ấy quay lại đúng như họ để. Hình bóc tách cũng vậy: chọn Vành khuyên,
   * sang một trục quét (về Đường), quay lại bóc tách là Vành khuyên trở lại.
   */
  const [kind, setKind] = useState<DangVe>('line');

  /*
   * Một lượt dựng đường quét là khoảng 42 lần gọi `runFormula`, cỡ vài chục micro giây; đường theo
   * thời gian nặng nhất là 248 lần có cắt tiền tố chuỗi, đo được 1,76ms. Cộng cả phần xếp hạng biến
   * vẫn xa ngưỡng 100ms của NFR-PER-02, nên không cần debounce, không cần `requestAnimationFrame`,
   * không cần worker; `useMemo` là đủ.
   */
  const model = useMemo(
    () =>
      buildChartModel({
        formula,
        inputs,
        ctx,
        output,
        level,
        ...(sweepKey === null ? {} : { sweepKey }),
        ...(seriesLabel === undefined ? {} : { seriesLabel }),
        /*
         * Xin trục chứa mốc 0 khi người dùng đang xem CỘT.
         *
         * Phải xin ở đây, lúc DỰNG model, chứ không nới miền ở tầng vẽ: nhãn vạch do Domain sinh
         * cùng lúc với miền, nên nới miền một mình bên kia là nhãn nói một đằng, hình vẽ một nẻo.
         * Lý do vì sao cột bắt buộc phải có mốc 0 nằm ở `ChartArgs.zeroBaseline`.
         *
         * Xin cả khi model hoá ra không vẽ cột được (nhiều chuỗi chẳng hạn) là vô hại: `kind` sống
         * qua mọi lần đổi trục nên cờ vẫn tới Domain, nhưng `buildChartModel` chỉ nới tới 0 khi
         * hình không có đường kèm — đúng điều kiện ô chọn mời Cột.
         */
        ...(kind === 'bar' ? { zeroBaseline: true } : {}),
        /*
         * Xin trục ôm giá cao và giá thấp của mọi phiên khi người dùng đang xem NẾN — cùng lẽ với
         * mốc 0 của Cột ngay trên, chi tiết ở `ChartArgs.candleRange`. Hình không có nến thì Domain
         * bỏ qua cờ này, nên đổi sang một trục quét mà `kind` còn là Nến vẫn ra đúng trục cũ.
         */
        ...(kind === 'candle' ? { candleRange: true } : {}),
      }),
    [formula, inputs, ctx, output, level, sweepKey, seriesLabel, kind],
  );

  /*
   * Những dạng hình đang mời, theo luật của `dangVeCuaHinh()` bên Domain (Cột chỉ khi một chuỗi,
   * Bậc thang chỉ ở trục rời rạc, Lãi/lỗ chỉ khi kết quả đổi dấu, Vành khuyên chỉ khi mọi
   * phần bóc tách đều cộng vào). Dạng không hợp thì VẮNG MẶT khỏi ô chọn chứ không bị làm mờ: một
   * lựa chọn không bao giờ chọn được ở hình này thì bày ra chỉ để người dùng thử rồi thất vọng. Ngoại
   * lệ từ 23/12/2026: dạng mục này ĐÃ TỪNG mời thì ở lại — xem `dangDaThay` ngay dưới.
   *
   * Tính ở ĐÂY, trước nhánh `unavailable`, vì effect báo hình ngay dưới cần nó và hook thì không
   * được đứng sau một lệnh `return` sớm.
   */
  const dangMoi = model.kind === 'unavailable' ? [] : dangVeCuaHinh(model, formula.spec);

  /*
   * Mục của ô "Xem theo" mà dạng đang chọn VỪA ĐƯỢC VẼ trên đó lần gần nhất (23/10/2026).
   *
   * Phân biệt hai lý do khiến dạng đã chọn không còn trong danh sách mời:
   * - người dùng ĐỔI MỤC sang một hình không có dạng ấy (Cột trên trục thời gian có đường giá chồng
   *   lên): hình ấy vẽ dạng mặc định của nó, như trước — lựa chọn dạng vẫn giữ trong state cho lúc họ
   *   quay lại;
   * - vẫn đứng ở mục cũ mà SỐ LIỆU đổi (kéo thanh trượt làm một phần cơ cấu âm, nạp chuỗi thiếu giá
   *   cao / thấp): KHÔNG lặng lẽ đổi sang dạng khác. Giữ dạng đã chọn trong ô và in lý do thay cho
   *   hình. Chủ dự án: _"thay vì vẽ sang dạng biểu đồ khác để đối phó chứ, select là để phân biệt
   *   dạng biểu đồ"_.
   */
  const [dangDaVe, setDangDaVe] = useState<{ khoa: string; dang: DangVe } | null>(null);
  const khoaHinh = model.kind === 'unavailable' ? null : model.sweepKey;

  /*
   * Danh sách dạng CỐ ĐỊNH theo từng mục "Xem theo" (23/12/2026, sheet "Issue Faculator" dòng 198).
   *
   * QA trên Giá lý thuyết HĐTL: ở trục "Số ngày đến ngày đáo hạn", số ngày lớn quá 40 bước thì trục
   * không còn khớp bước nguyên, "Bậc thang" biến khỏi ô chọn; số ngày nhỏ lại thì nó hiện lại. Chủ
   * dự án chọn: mục nào đã từng mời một dạng thì dạng ấy ở lại trong ô chọn suốt lượt xem; chọn nó
   * khi số liệu chưa cho vẽ thì hiện câu lý do (`matDang`), không vẽ dạng khác thay. Điều này đảo
   * luật 21/10/2026 "dạng không vẽ được thì vắng mặt", ở mức một mục đã từng vẽ được dạng ấy.
   *
   * Nhớ trong state của khối, theo khoá mục; đổi công thức là dựng khối mới nên danh sách về trắng.
   * Một dạng mục CHƯA từng mời trong lượt xem thì vẫn vắng: không có cách rẻ nào biết trước ở máy
   * khách một mục có thể mời những dạng nào (bản đo đủ là `keHoachBieuDo()`, chạy lúc build).
   */
  const [dangDaThay, setDangDaThay] = useState<Readonly<Record<string, ReadonlyArray<DangVe>>>>({});
  const daThayO = khoaHinh === null ? [] : (dangDaThay[khoaHinh] ?? []);
  const chuoiDangMoi = dangMoi.join(',');
  useEffect(() => {
    if (khoaHinh === null || chuoiDangMoi === '') return;
    const moi = chuoiDangMoi.split(',') as DangVe[];
    setDangDaThay((cu) => {
      const co = cu[khoaHinh] ?? [];
      const them = moi.filter((dang) => !co.includes(dang));
      return them.length === 0 ? cu : { ...cu, [khoaHinh]: [...co, ...them] };
    });
  }, [khoaHinh, chuoiDangMoi]);
  /*
   * Dạng in trong ô chọn: đúng thứ tự Domain đang mời (phần tử đầu là dạng mặc định, hình cơ cấu mở
   * bằng Vành khuyên), cộng các dạng đã từng mời ở mục này, mỗi dạng chèn về chỗ của nó.
   */
  const dangTrongO = chenDang(dangMoi, daThayO);

  const matDang =
    model.kind !== 'unavailable' &&
    !dangMoi.includes(kind) &&
    (daThayO.includes(kind) ||
      (dangDaVe !== null && dangDaVe.khoa === khoaHinh && dangDaVe.dang === kind));

  /* Dạng THẬT SỰ đang vẽ — `kind` là ý muốn, còn đây là ý muốn đã lọc qua điều kiện. */
  const variant: DangVe =
    model.kind === 'unavailable' || matDang ? kind : dangVeHieuLuc(model, kind, formula.spec);

  useEffect(() => {
    if (khoaHinh === null || matDang || variant !== kind) return;
    setDangDaVe((cu) =>
      cu?.khoa === khoaHinh && cu.dang === kind ? cu : { khoa: khoaHinh, dang: kind },
    );
  }, [khoaHinh, matDang, variant, kind]);

  /*
   * Báo hình đang hiện lên màn chi tiết — xem `ChartBodyProps.onViewChange`.
   *
   * Khoá báo lên là `model.sweepKey`, tức mục mà ô chọn đang chỉ vào, kể cả khi chưa ai chọn gì và
   * trục do Domain tự quyết. Lúc khối hiện cảnh báo trơn (không ô chọn) thì chỉ báo lựa chọn người
   * dùng ĐÃ TỰ bấm (`sweepKey` của state, có thể là `null`): với 35 công thức đang chờ chuỗi giá, hình
   * sẽ hiện ra khi nạp xong là hình theo thời gian, nên báo `null` để khung "?" nói về hình màn sẽ mở
   * ra. (Mô hình ấy từng mang `sweepKey` của ô nhập bộ dựng thử đầu tiên; từ 23/10/2026 không còn.)
   *
   * Phụ thuộc là ba giá trị nguyên thuỷ, nên effect chỉ chạy khi hình thật sự đổi — không chạy theo
   * từng phím gõ ở khối Số liệu.
   */
  const daVe = model.kind !== 'unavailable' && !matDang;
  /*
   * Mô hình `unavailable` mang `sweepKey` chỉ khi ô chọn còn ở lại (mục NGƯỜI DÙNG ĐÃ CHỌN, khác mục
   * mặc định, chưa vẽ được, mà còn mục khác vẽ được) — lúc ấy đó đúng là mục ô chọn đang chỉ. Không
   * mang thì báo lựa chọn người dùng đã tự bấm, có thể là `null`, như trên.
   */
  const khoaDangHien = model.kind === 'unavailable' ? (model.sweepKey ?? sweepKey) : model.sweepKey;
  /*
   * Dạng đang hiện, theo tên kho chữ — mỗi dạng một đoạn riêng (03/11/2026, xem `DANG_DOC`). Khi
   * dạng đã chọn hết vẽ được (`matDang`), `variant` là chính dạng ấy và `daVe` là `false`: khung nói
   * về dạng ô chọn đang giữ, cạnh câu lý do.
   */
  const dangDangVe = DANG_DOC[variant];
  /* Mọi mục đều có chữ từ 10/11/2026: không còn cờ im theo loại mục (`HinhDangXem`). */
  useEffect(() => {
    onViewChange?.({ khoa: khoaDangHien, dang: dangDangVe, daVe });
  }, [onViewChange, khoaDangHien, dangDangVe, daVe]);

  /* Gốc `id` của hai ô chọn — cùng một chuỗi ở thẻ hình lẫn thẻ thông báo. */
  const goc = `chart-${formula.spec.id}`;

  /*
   * Giữ tiêu điểm bàn phím khi đổi giữa thẻ hình và thẻ thông báo (23/10/2026).
   *
   * Hai thẻ là hai cây DOM khác nhau (`<figure>` và `<div>`), nên chọn một mục ở ô chọn làm hình hiện
   * lại hay mất đi là dựng lại chính ô chọn ấy: tiêu điểm rơi về `<body>`, và trên Chrome Windows phím
   * ↑/↓ đầu tiên trên một ô chọn đóng đã đổi lựa chọn — người dùng bàn phím mất chỗ sau một phím. Hai
   * hàm chọn ghi lại `id` của ô vừa bấm; sau lượt vẽ, ô ấy được trả tiêu điểm nếu không ai giữ nó.
   */
  const oVuaChon = useRef<string | null>(null);
  const chonTruc = (khoa: string) => {
    oVuaChon.current = `${goc}-sweep`;
    setSweepKey(khoa);
  };
  const chonDang = (dang: DangVe) => {
    oVuaChon.current = `${goc}-kind`;
    setKind(dang);
  };
  useLayoutEffect(() => {
    const id = oVuaChon.current;
    if (id === null) return;
    oVuaChon.current = null;
    const dangGiu = document.activeElement;
    if (dangGiu === null || dangGiu === document.body) document.getElementById(id)?.focus();
  });

  if (model.kind === 'unavailable') {
    /*
     * Không vẽ được thì nói ĐÚNG câu khối Kết quả đang nói, kèm câu chỉ đường (NFR-USA-04).
     * Không thêm nút "Nạp mẫu" / "Dán chuỗi giá" ở đây: hai nút ấy đã nằm ngay khối Số liệu phía
     * trên cho cả 34 công thức ăn chuỗi (đợt trước), và bày lần hai là hai lối vào cho một việc.
     *
     * Ô chọn chỉ ở lại khi Domain gửi kèm `options` — tức mục NGƯỜI DÙNG ĐÃ CHỌN (khác mục mặc
     * định) chưa vẽ được mà mục khác thì được. Hình mặc định hỏng, hay không mục nào vẽ được, thì chỉ
     * còn câu cảnh báo (chủ dự án, 23/10/2026: _"khi nào biểu đồ có đủ thông số để hiển thị thì phần
     * select mới hiển thị"_). Lý do đầy đủ ở docblock `UnavailableChart`.
     */
    const mucCon = model.options ?? [];
    if (mucCon.length < 2 || model.sweepKey === undefined) {
      return <InlineWarning warning={model.warning} />;
    }
    return (
      <ThongBaoHinh
        title={model.title}
        warning={model.warning}
        picker={
          <SweepPicker idBase={goc} options={mucCon} value={model.sweepKey} onChange={chonTruc} />
        }
      />
    );
  }

  /*
   * Dạng đã chọn hết vẽ được vì số liệu đổi, ngay ở mục đang xem — xem `matDang` ở trên. Ô "Loại
   * biểu đồ" giữ đúng dạng ấy (thêm vào danh sách mời đúng chỗ của nó), hình nhường chỗ cho lý do.
   */
  if (matDang) {
    const giuDang = chenDang(dangTrongO, [kind]);
    return (
      <ThongBaoHinh
        title={model.title}
        warning={lyDoKhongVeDang(kind)}
        picker={
          <>
            <SweepPicker
              idBase={goc}
              options={model.options}
              value={model.sweepKey}
              onChange={chonTruc}
            />
            <ChartKindSelect idBase={goc} options={giuDang} value={kind} onChange={chonDang} />
          </>
        }
      />
    );
  }

  /*
   * Chỉ cho phép ghi ngược vào ô Số liệu khi trục X hiện đang là một biến INPUT THẬT của công thức
   * đang xem — `sweepKey` có thể là `HISTORY_KEY` ('__time', trục thời gian, tự chọn làm mặc định
   * sau khi nạp chuỗi giá) hoặc `BREAKDOWN_KEY` ('__breakdown', chỉ ở `kind: 'waterfall'`), cả hai
   * đều không phải mức của một input nào — nhả tay lúc đó không được ghi gì. Không cần biết tên
   * hai khoá đặc biệt ấy: mọi `sweepKey` do người dùng TỰ CHỌN đã được `sweepCandidates()` đảm bảo
   * là một `VariableSpec.key` thật (xem `core/chart/sweep.ts`), nên chỉ cần hỏi thẳng Registry.
   */
  const canApplyPoint =
    model.kind === 'line' &&
    formula.spec.variables.some((v) => v.key === model.sweepKey) &&
    lockedKeys?.has(model.sweepKey) !== true;

  /*
   * ── Dòng gợi ý dưới hình đã BỎ HẲN ─────────────────────────────────────────────────────────
   *
   * Ở đây từng có `chiDuongDoiTruc` + component `ApplyHint`, dựng câu "Trục đang là thời gian nên
   * bấm không ghi được gì — đổi mục 'Xem kết quả đổi theo' ở trên sang một biến số…". Chủ dự án
   * chốt bỏ ngày 14/09/2026; câu khẳng định đi cùng nó ("Bấm vào biểu đồ để áp dụng…") đã bỏ từ
   * một đợt trước, nên nay dưới hình không còn dòng gợi ý nào.
   *
   * Cái giá, ghi lại vì nó không hiện ra ở đâu khác: bấm vào hình khi trục X là THỜI GIAN vẫn
   * không ghi gì vào ô Số liệu, và nay không còn câu nào nói ra điều đó — người dùng bấm thử rồi
   * tự đoán. Tính năng KHÔNG bị gỡ: `canApplyPoint`, con trỏ và vạch dò giữ nguyên, đổi trục sang
   * một biến số thì bấm vẫn ăn như cũ.
   */

  /*
   * Gốc của mọi `id` trong cây biểu đồ — sinh từ prop, KHÔNG từ `useId()`.
   *
   * Vì sao: cả thư mục này nằm sau ranh giới `next/dynamic` của `FormulaChart`. React đánh số
   * `useId()` theo vị trí trong cây, mà cây lúc dựng HTML tĩnh khác cây lúc hydrate — phía máy
   * khách còn thêm một bậc `lazy` đang chờ. Kết quả là chuỗi hai bên lệch nhau, và giả lập Android
   * đo được 5 lượt cảnh báo lệch hydration trên mỗi trang có biểu đồ (trang `chartType: 'none'`
   * thì 0). Hậu quả thực tế nhỏ — React giữ giá trị của máy chủ cho cả hai thuộc tính nên
   * `aria-labelledby` vẫn trỏ đúng — nhưng cảnh báo là thật, và nó nuốt mất tín hiệu của mọi lỗi
   * hydration sau này.
   *
   * `spec.id` an toàn làm gốc: nó chính là đoạn URL của công thức, Registry đã kiểm trùng, và nó
   * đến từ prop chứ không từ nội bộ React — nên hai bên giống nhau theo cấu tạo, không theo may rủi.
   *
   * Hậu tố `-full`: bản phóng to là bản THỨ HAI của cùng một hình và nó cùng nằm trong DOM khi lớp
   * phủ mở. Thiếu hậu tố là hai node trùng `<pattern id>`, trình duyệt lấy node đầu, vùng gạch chéo
   * của màn phóng to trỏ nhầm. Có ca kiểm chốt điều này.
   *
   * Bất biến này được chốt bằng CA KIỂM, không bằng grep: `charts.test.tsx` quét cả cây biểu đồ và
   * đỏ nếu có `id` nào mang hình dạng React tự sinh (`:r…:` hoặc `«…»`). Grep không dùng được vì
   * chính những dòng chú thích này đã chứa chữ ấy.
   */
  const idBase = `chart-${formula.spec.id}`;

  /*
   * MỘT ô chọn, dựng hai lần ở hai chỗ.
   *
   * Nó không giữ state riêng — giá trị đọc từ `model.sweepKey`, thay đổi bắn về `setSweepKey` — nên
   * ô trên trang và ô trong màn phóng to luôn nói cùng một biến. Đúng cách đã dùng cho khối Ví dụ
   * thực tế: hai chỗ hiện cùng con số vì chúng LÀ cùng con số.
   *
   * Nhưng `id` thì phải KHÁC nhau, nên đây là một HÀM DỰNG chứ không phải một biến giữ sẵn element:
   * hai bản cùng nằm trong DOM khi lớp phủ mở, và `<label for>` trỏ vào node đầu tiên trùng `id`.
   * Dùng chung một element là ô chọn trong màn phóng to mất nhãn.
   */
  /*
   * MỘT ô chọn trục và MỘT ô chọn dạng vẽ, dựng hai lần ở hai chỗ — cùng lý do đã ghi ngay dưới:
   * `id` phải khác nhau nên đây là hàm dựng, không phải element giữ sẵn.
   */
  const pickerVoi = (base: string) => (
    <>
      <SweepPicker
        idBase={base}
        options={model.options}
        value={model.sweepKey}
        onChange={chonTruc}
      />
      <ChartKindSelect idBase={base} options={dangTrongO} value={variant} onChange={chonDang} />
    </>
  );

  /* Dạng của `LineChart` — hai dạng của hình bóc tách không bao giờ tới được nhánh đó. */
  const dangDuong = variant === 'waterfall' || variant === 'donut' ? 'line' : variant;

  return (
    <>
      <ChartFrame
        model={model}
        idBase={idBase}
        picker={pickerVoi(idBase)}
        /*
         * Nút phóng to BẬT LẠI từ đợt này. Nó từng bị tắt vì trên điện thoại bấm xong máy xoay
         * ngang mà lớp phủ không nổi lên; nguyên nhân là `ChartFullscreen` xin fullscreen cho
         * `<html>`, đẩy chính tổ tiên của `<dialog>` lên trên nó trong lớp trên cùng của trình
         * duyệt. Lời gọi ấy đã gỡ hẳn — xem docblock `ChartFullscreen`.
         */
        action={
          PHONG_TO_BAT ? (
            <ZoomButton
              onClick={() => {
                setZoomed(true);
              }}
            />
          ) : undefined
        }
      >
        {/*
          Một `switch` trên `kind`, đúng lời hứa ở đầu `chart/types.ts`: mọi phần khó đã xong ở
          Domain, chỗ này chỉ chọn renderer. Thêm loại thứ tư sau này cũng chỉ thêm một nhánh —
          `ChartFrame` và màn phóng to nhận `DrawableChart` nên không phải sửa.
        */}
        {model.kind === 'waterfall' ? (
          variant === 'donut' ? (
            <DonutChart model={model} idBase={idBase} />
          ) : (
            <WaterfallChart model={model} idBase={idBase} />
          )
        ) : model.kind === 'histogram' ? (
          <HistogramChart model={model} idBase={idBase} />
        ) : model.kind === 'columns' ? (
          <ColumnChart model={model} idBase={idBase} />
        ) : model.kind === 'gauge' ? (
          <GaugeChart model={model} idBase={idBase} />
        ) : model.kind === 'scatter' ? (
          <ScatterChart model={model} idBase={idBase} />
        ) : (
          <LineChart
            model={model}
            idBase={idBase}
            variant={dangDuong}
            onApplyPoint={canApplyPoint ? onApplyPoint : undefined}
          />
        )}
      </ChartFrame>

      {PHONG_TO_BAT ? (
        <ChartFullscreen
          open={zoomed}
          onClose={() => {
            setZoomed(false);
          }}
          model={model}
          idBase={`${idBase}-full`}
          controls={pickerVoi(`${idBase}-full`)}
          onApplyPoint={canApplyPoint ? onApplyPoint : undefined}
          variant={variant}
        />
      ) : null}
    </>
  );
}
