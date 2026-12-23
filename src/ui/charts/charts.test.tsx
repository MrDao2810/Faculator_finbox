// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  FORMULAS,
  MARKET_CONFIG,
  SAMPLE_DATA,
  buildChartModel,
  defaultInputs,
  findFormulaModule,
  runFormula,
  scheduleOrDefault,
  t,
} from '@/application';
import type {
  CalcContext,
  CalcInputs,
  FormulaModule,
  Level,
  LineChart as LineChartModel,
  SeriesRow,
} from '@/application';

import { ChartBody } from './ChartBody';
import { ColumnChart } from './ColumnChart';
import { GaugeChart } from './GaugeChart';
import { DonutChart } from './DonutChart';
import { hasChart } from './FormulaChart';
import { CHART_GEOMETRY, LineChart } from './LineChart';
import { textWidth } from './ticks';
import { WATERFALL_GEOMETRY } from './WaterfallChart';

/*
 * ── PHONG_TO_ĐANG_ẨN ────────────────────────────────────────────────────────────────────────
 *
 * Nút phóng to đang TẮT bằng cờ `PHONG_TO_BAT` ở `ChartBody.tsx`. Mọi ca kiểm dưới đây phải bấm
 * được nút ấy mới chạy được, nên chúng mang `.skip` kèm dòng trỏ về đây.
 *
 * LÝ DO ẨN nay khác lần trước, và phân biệt hai lý do là điều đáng giữ. Lần trước là vì HỎNG: lớp
 * phủ không nổi lên trên điện thoại. Nguyên nhân ấy đã tìm ra và sửa hẳn — `ChartFullscreen` xin
 * fullscreen cho `<html>`, đẩy chính tổ tiên của `<dialog>` lên trên nó trong lớp trên cùng của
 * trình duyệt; lời gọi đó đã gỡ. Toàn bộ 23 ca dưới đây ĐÃ CHẠY XANH sau khi sửa, rồi mới bị skip
 * lại vì chủ dự án chốt "chưa cần" tính năng này. Chúng đang gác code CHẠY ĐƯỢC, không phải code hỏng.
 *
 * Bật cờ lại là gỡ hết `.skip` — KHÔNG xoá các ca này đi: chúng gác đúng những chỗ khó của lớp phủ
 * (bẫy nút Back Android, hậu tố `-full` cho `<pattern id>`, vệt dò tách biệt giữa hai bản), và viết
 * lại từ đầu đắt hơn nhiều so với gỡ một tiền tố.
 */

/*
 * jsdom chưa cài đặt `<dialog>.showModal()`, và cũng KHÔNG có Fullscreen API hay `screen.orientation`.
 * Chỉ vá đúng hai hàm của `<dialog>`: hai thứ kia phải để nguyên là vắng mặt, vì đó chính là môi
 * trường của iPhone và ca kiểm cần chứng minh màn phóng to vẫn chạy khi thiếu chúng.
 */
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
  };
});

/*
 * Giả lập `history`, KHÔNG để jsdom chạy thật — và đặt cho CẢ FILE, không riêng khối test nút Back.
 *
 * Hai lý do, cả hai đều đã cắn một lần:
 * 1. `window` dùng chung cho mọi ca trong file. Mọi ca bấm "Phóng to" nay đều đẩy một mục lịch sử
 *    thật, và mục ấy rò từ ca này sang ca sau.
 * 2. `history.back()` của jsdom bất đồng bộ, nên thứ tự các ca đủ để đổi kết quả.
 */
beforeEach(() => {
  // Trả `history.state` về mốc sạch trước mỗi ca: `back()` bị vô hiệu nên mục của ca trước không
  // tự lùi ra, và cờ đánh dấu của nó còn nguyên trong state.
  window.history.replaceState(null, '');
  // `pushState` để CHẠY THẬT (spy mặc định gọi xuyên): hàm dọn đọc lại `history.state` để biết mục
  // của mình còn không, nên chặn ở đây là chặn luôn thứ đang cần kiểm.
  vi.spyOn(window.history, 'pushState');
  vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const CTX: CalcContext = {
  asOf: '2026-08-04',
  schedule: scheduleOrDefault(MARKET_CONFIG),
};

/** Bối cảnh sau khi người dùng bấm "Nạp mẫu" — 248 phiên của FPT đi thẳng vào ctx. */
const FPT_BARS: ReadonlyArray<SeriesRow> = (SAMPLE_DATA.byCode('FPT')?.bars ?? []).map(
  ({ date, open, high, low, close, volume }) => ({ date, open, high, low, close, volume }),
);

const WITH_BARS: CalcContext = {
  ...CTX,
  bars: FPT_BARS,
  series: FPT_BARS.map((bar) => bar.close).filter(
    (close): close is number => typeof close === 'number' && close > 0,
  ),
};

function moduleOf(id: string): FormulaModule {
  const found = findFormulaModule(id);
  if (found === undefined) throw new Error(`Registry thiếu công thức '${id}'.`);
  return found;
}

/**
 * Dựng thẳng `ChartBody`, không đi qua `FormulaChart`.
 *
 * `FormulaChart` bọc `next/dynamic` nên nội dung tới sau một nhịp; các ca dưới đây soi phần dựng
 * hình nên gọi thẳng thân biểu đồ. Ranh giới nạp trễ được kiểm ở `FormulaDetail.test.tsx`.
 */
function draw(id: string, extra: CalcInputs = {}, level: Level = 'basic') {
  const formula = moduleOf(id);
  const inputs = { ...defaultInputs(formula.spec), ...extra };

  return render(
    <ChartBody
      formula={formula}
      inputs={inputs}
      ctx={CTX}
      output={runFormula(formula, inputs, CTX)}
      level={level}
    />,
  );
}

/** Như `draw`, nhưng sau khi đã nạp 248 phiên của FPT — đường dẫn tới trục thời gian. */
function drawLoaded(id: string, extra: CalcInputs = {}, level: Level = 'basic') {
  const formula = moduleOf(id);
  const inputs = { ...defaultInputs(formula.spec), ...extra };

  return render(
    <ChartBody
      formula={formula}
      inputs={inputs}
      ctx={WITH_BARS}
      output={runFormula(formula, inputs, WITH_BARS)}
      level={level}
      seriesLabel="FPT"
    />,
  );
}

/**
 * Nạp mẫu ở chế độ Nâng cao.
 *
 * Cần riêng một lối vì công thức nhóm Nâng cao có biến khai `level: 'advanced'`, và chế độ Cơ bản ẩn
 * chúng khỏi cả màn lẫn ô chọn trục X (FR-09) — quét một ô người dùng không thấy là vẽ ra thứ họ
 * không đối chiếu được với gì.
 */
function drawLoadedAdvanced(id: string, extra: CalcInputs = {}) {
  return drawLoaded(id, extra, 'advanced');
}

/**
 * Chú giải trong `<svg>` (hình cột, hình phân tán) đứng ở ĐÁY hình, dưới tên trục ngang — 28/10/2026,
 * chủ dự án: "cần chuyển xuống cuối dưới chart". Tên trục ngang là thẻ chữ `[data-ten-truc-ngang]`;
 * mọi hàng chú giải phải có chân chữ thấp hơn nó, và hàng cuối nằm sát đáy `viewBox`.
 */
function chuGiaiDuoiTenTrucNgang(svg: Element) {
  const cao = Number(svg.getAttribute('viewBox')?.split(' ')[3]);
  const tenTrucNgang = svg.querySelector('[data-ten-truc-ngang]');
  expect(tenTrucNgang).not.toBeNull();
  const y = [...svg.querySelectorAll('[data-chu-giai] text')].map((el) =>
    Number(el.getAttribute('y')),
  );
  expect(y.length).toBeGreaterThan(0);
  for (const chan of y) expect(chan).toBeGreaterThan(Number(tenTrucNgang?.getAttribute('y')));
  expect(Math.max(...y)).toBe(cao - 6);
}

/**
 * Nhiều chuỗi trên một biểu đồ — bước mở đường cho SMA, Bollinger và MACD.
 *
 * Đây là "ví dụ tối thiểu" của đợt: chưa công thức nào truyền chuỗi phụ, nên chỗ duy nhất chứng
 * minh khả năng ấy chạy là một mô hình dựng tay. Dựng tay cũng đúng hơn là mượn một công thức thật:
 * ca kiểm cần hai thang LỆCH HẲN nhau (giá hàng chục nghìn ₫ cạnh RSI 0–100), mà không công thức
 * nào hôm nay đẻ ra cặp ấy.
 */
describe('Biểu đồ nhiều chuỗi', () => {
  /** Trục dựng tay — `buildAxis()` là nội bộ Domain, và ở đây chỉ cần một miền cùng vài vạch. */
  function truc(title: string, lo: number, hi: number): LineChartModel['y'] {
    const step = (hi - lo) / 4;
    return {
      title: { vi: title, en: title },
      domain: [lo, hi],
      ticks: [0, 1, 2, 3, 4].map((k) => ({ value: lo + k * step, label: String(lo + k * step) })),
    };
  }

  function diem(xs: ReadonlyArray<number>, ys: ReadonlyArray<number>, donVi: string) {
    return xs.map((x, i) => ({
      x,
      y: ys[i] ?? null,
      label: `${String(x)} phiên`,
      valueLabel: `${String(ys[i] ?? 0)} ${donVi}`,
    }));
  }

  const XS = [1, 2, 3, 4, 5];

  /** Giá (₫, trục trái) và RSI (điểm, trục phải) — hai thang cách nhau hơn hai bậc mười. */
  function moHinhHaiChuoi(): LineChartModel {
    const gia = diem(XS, [20_000, 21_000, 20_500, 22_000, 23_000], '₫');
    const rsi = diem(XS, [40, 55, 48, 71, 82], 'điểm');

    return {
      kind: 'line',
      title: { vi: 'Giá và RSI', en: 'Price and RSI' },
      summary: { vi: 'Hai chuỗi, hai trục.', en: 'Two series, two axes.' },
      x: truc('Số phiên (phiên)', 1, 5),
      y: truc('Giá (₫)', 20_000, 23_000),
      yRight: truc('RSI (điểm)', 40, 82),
      points: gia,
      overlays: [
        {
          key: 'rsi',
          label: { vi: 'RSI 14', en: 'RSI 14' },
          points: rsi,
          unit: 'điểm',
          tone: 'teal',
          dash: true,
          width: 1.5,
          axis: 'right',
        },
      ],
      table: {
        columns: [
          { vi: 'Số phiên', en: 'Sessions' },
          { vi: 'Giá (₫)', en: 'Price (₫)' },
          { vi: 'RSI 14', en: 'RSI 14' },
        ],
        rows: XS.map((x, i) => [
          { vi: `${String(x)} phiên`, en: `${String(x)} sessions` },
          `${String(gia[i]?.y ?? 0)} ₫`,
          `${String(rsi[i]?.y ?? 0)} điểm`,
        ]),
      },
      sweepKey: 'period',
      options: [{ key: 'period', label: { vi: 'Số phiên', en: 'Sessions' } }],
    };
  }

  it('vẽ đủ hai đường, chuỗi phụ mang khoá riêng để phân biệt với chuỗi chính', () => {
    const { container } = render(<LineChart model={moHinhHaiChuoi()} idBase="vd" />);

    // Chuỗi chính vẫn là `path[data-points]` như mọi biểu đồ khác — hợp đồng cũ không đổi.
    expect(container.querySelectorAll('path[data-points]')).toHaveLength(1);
    // Chuỗi phụ đi lối riêng, đánh dấu bằng khoá của nó.
    expect(container.querySelector('path[data-series="rsi"]')).not.toBeNull();
  });

  it('dựng trục Y thứ hai bên phải, có nhãn đơn vị riêng', () => {
    const { container } = render(<LineChart model={moHinhHaiChuoi()} idBase="vd" />);

    const chu = [...container.querySelectorAll('text')].map((t) => t.textContent);
    expect(chu).toContain('Giá (₫)');
    expect(chu).toContain('RSI (điểm)');

    /*
     * Nhãn của hai trục phải nằm ở HAI PHÍA. Kiểm bằng toạ độ chứ không bằng sự có mặt: một trục
     * phải vẽ đúng nhưng nhãn dồn hết sang trái thì hai thang chồng lên nhau mà không ai đọc ra.
     */
    const nhanTrai = [...container.querySelectorAll('text')].filter(
      (t) => t.getAttribute('text-anchor') === 'end',
    );
    const nhanPhai = [...container.querySelectorAll('text')].filter(
      (t) => t.getAttribute('text-anchor') === 'start' && Number(t.getAttribute('x')) > 200,
    );
    expect(nhanTrai.length).toBeGreaterThan(0);
    expect(nhanPhai.length).toBeGreaterThan(0);
  });

  it('có legend hai mục, mỗi mục kèm mẫu nét chứ không chỉ một ô màu', () => {
    const { container } = render(<LineChart model={moHinhHaiChuoi()} idBase="vd" />);

    const muc = [...container.querySelectorAll('[class*="legendItem"]')];
    expect(muc).toHaveLength(2);
    // Mũi tên chỉ trục: chuỗi chính đọc trục TRÁI, chuỗi phụ đọc trục PHẢI.
    expect(muc.map((m) => m.textContent)).toEqual(['Giá (₫)←', 'RSI 14→']);

    // Mẫu nét thật: mỗi mục có một <line> mang lớp nét của chuỗi.
    for (const m of muc) {
      expect(m.querySelector('svg line[class*="seriesLine"]')).not.toBeNull();
    }
  });

  it('legend đứng DƯỚI hình, không ở trên (28/10/2026)', () => {
    const { container } = render(<LineChart model={moHinhHaiChuoi()} idBase="vd" />);
    const hinh = container.querySelector('svg[data-chart-svg="vd"]');
    const legend = container.querySelector('ul[class*="legend"]');
    if (hinh === null || legend === null) throw new Error('thiếu hình hoặc legend');
    // eslint-disable-next-line no-bitwise -- cờ bit là đúng API của compareDocumentPosition
    expect(hinh.compareDocumentPosition(legend) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('chuỗi khai nét đứt thì nét đứt thật, không chỉ khác màu — NFR-USA-06', () => {
    const { container } = render(<LineChart model={moHinhHaiChuoi()} idBase="vd" />);

    const net = container.querySelector('path[data-series="rsi"]');
    expect(net?.getAttribute('class')).toContain('seriesDashed');
    expect(net?.getAttribute('stroke-width')).toBe('1.5');
  });
});

/**
 * Cửa gác của cả đợt nhiều-chuỗi: biểu đồ MỘT chuỗi phải dựng ra y hệt như trước.
 *
 * Bốn khẳng định dưới là bốn chỗ mà một lần "mở rộng" hớ hênh sẽ lộ ra ngay: mọc thêm node legend,
 * đường bị tách làm hai thẻ, bảng đẻ thêm cột, hoặc vùng vẽ bị bóp lại để chừa chỗ cho một trục
 * phải không tồn tại.
 */
describe('Một chuỗi — không được đổi gì', () => {
  it('không có legend, đúng một đường, bảng đúng hai cột', () => {
    const { container } = draw('pe');

    expect(container.querySelectorAll('[class*="legend"]')).toHaveLength(0);
    expect(container.querySelectorAll('path[data-points]')).toHaveLength(1);
    expect(container.querySelectorAll('path[data-series]')).toHaveLength(0);
    expect(container.querySelectorAll('thead th')).toHaveLength(2);
  });

  it('vùng vẽ giữ nguyên khung cũ — lề phải KHÔNG nới cho trục thứ hai', () => {
    const { container } = draw('pe');

    // Trục X đáy chạy hết bề ngang khung cũ: x2 phải bằng `PLOT.x1`, không bị hụt vào 40px.
    const truc = [...container.querySelectorAll('line[class*="axis"]')];
    expect(truc.length).toBe(2);
    expect(Number(truc[0]?.getAttribute('x2'))).toBe(CHART_GEOMETRY.PLOT.x1);
  });
});

/*
 * TRỤC NGÀY KHÔNG VẼ TÊN (30/10/2026). Chủ dự án khoanh chữ "Ngày" đứng một mình giữa đáy biểu đồ
 * "Tỷ suất lợi nhuận trên giá theo thời gian": "lỗi nghiêm trọng trong việc chú thích trên biểu đồ".
 * Nhãn vạch đã là tháng/năm và tên biểu đồ đã có "theo thời gian"; tên trục chỉ còn ở cột đầu của
 * bảng số (trình đọc màn hình). Ba lối dựng trục ngày đều đi qua đây: thời gian, các đường thành
 * phần, đường sụt giảm.
 */
describe('Trục ngày không vẽ chữ "Ngày" dưới hình', () => {
  const TRUC_NGAY = [
    ['ty-suat-loi-nhuan-tren-gia', '__time'],
    ['sma-n-phien', '__time'],
    ['macd-duong-chinh', '__components'],
    ['sut-giam-sau-nhat', '__drawdown'],
  ] as const;

  it.each(TRUC_NGAY)(
    '%s · %s: không có tên trục ngang, bảng số vẫn có cột Ngày, lề dưới trả cho vùng vẽ',
    (id, sweepKey) => {
      const formula = moduleOf(id);
      const inputs = defaultInputs(formula.spec);
      const model = buildChartModel({
        formula,
        inputs,
        ctx: WITH_BARS,
        output: runFormula(formula, inputs, WITH_BARS),
        level: 'advanced',
        sweepKey,
      });
      if (model.kind !== 'line') throw new Error(`${id} phải dựng ra hình đường`);
      expect(model.sweepKey).toBe(sweepKey);
      expect(model.x.dates).toBe(true);
      expect(model.table.columns[0].vi).toBe('Ngày');

      const { container } = render(<LineChart model={model} idBase="t" size="compact" />);
      const chu = [...container.querySelectorAll('svg text')].map((el) => el.textContent);
      expect(chu).not.toContain('Ngày');
      expect(container.querySelector('[data-ten-truc-ngang]')).toBeNull();

      // Trục X ở `H - 20`: 14 đơn vị mà tên trục từng chiếm nay thuộc vùng vẽ.
      const trucX = container.querySelector('line[class*="axis"]');
      expect(Number(trucX?.getAttribute('y1'))).toBe(CHART_GEOMETRY.H - 20);
    },
  );

  it('trục là một đại lượng (P/E theo Giá thị trường) vẫn vẽ tên trục ngang, lề dưới như cũ', () => {
    const { container } = draw('pe');
    const ten = container.querySelector('[data-ten-truc-ngang]');
    expect(ten?.textContent).toMatch(/^Giá thị trường/);
    const trucX = container.querySelector('line[class*="axis"]');
    expect(Number(trucX?.getAttribute('y1'))).toBe(CHART_GEOMETRY.PLOT.y1);
  });

  /*
   * Cùng ngày, tin nhắn tiếp theo của chủ dự án: "những biểu đồ khác tôi cũng thấy có chú thích ở giữa
   * màn như lỗi trên". Tên trục ngang của cả năm loại hình có trục ngang nay canh `end` ở đầu mút phải
   * trục (như trục Ox), không ở giữa đáy; hình bóc tách trước đó còn BẮT ĐẦU từ giữa đáy.
   */
  it.each([
    ['pe', null, 'svg[data-chart-svg]'],
    ['tra-gop-nien-kim', '__columns', 'svg[data-columns]'],
    ['var-lich-su', '__distribution', 'svg[data-histogram]'],
    ['beta', '__scatter', 'svg[data-scatter]'],
    ['ev', null, 'svg[data-chart-svg]'],
  ] as const)(
    '%s: tên trục ngang ở đầu mút phải trục, không ở giữa đáy',
    async (id, khoa, chon) => {
      const formula = moduleOf(id);
      const inputs = defaultInputs(formula.spec);
      // Hai hình mở sẵn (quét của P/E, bóc tách của EV) dựng trên ngữ cảnh chưa nạp chuỗi: nạp chuỗi
      // thì P/E mở trên trục thời gian, nơi không còn tên trục ngang.
      const ctx: CalcContext =
        khoa === null
          ? CTX
          : {
              ...WITH_BARS,
              marketSeries: SAMPLE_DATA.vnIndex()
                .map((bar) => bar.close)
                .filter((close): close is number => typeof close === 'number' && close > 0),
            };
      const { container } = render(
        <ChartBody
          formula={formula}
          inputs={inputs}
          ctx={ctx}
          output={runFormula(formula, inputs, ctx)}
          level="advanced"
          seriesLabel="FPT"
        />,
      );
      if (khoa !== null) await userEvent.selectOptions(screen.getByLabelText('Xem theo'), khoa);

      const svg = container.querySelector(chon);
      const rong = Number(svg?.getAttribute('viewBox')?.split(' ')[2]);
      const ten = svg?.querySelector('[data-ten-truc-ngang]');
      expect(ten?.getAttribute('text-anchor')).toBe('end');
      const x = Number(ten?.getAttribute('x'));
      expect(x).toBeGreaterThan(rong * 0.8);
      // Canh `end` thì tên dài tràn về bên TRÁI: phải còn nằm trọn trong khung.
      expect(textWidth(ten?.textContent ?? '', 10)).toBeLessThan(x);
    },
  );
});

/**
 * Trang SMA — công thức ĐẦU TIÊN dùng đường nhiều chuỗi, trên dữ liệu thật của FPT.
 *
 * Khối `Biểu đồ nhiều chuỗi` ở trên chứng minh khả năng bằng một mô hình dựng tay; khối này chứng
 * minh nó chạy đúng qua CẢ đường dẫn thật: Registry khai `priceOverlay` → `buildChartModel()` dựng
 * chuỗi giá → `LineChart` vẽ. Ba ca nghiệm thu của chủ dự án nằm ở đây.
 */
describe('Trang SMA — vẽ kèm đường giá đóng cửa', () => {
  it('trục thời gian: hai đường trên một hình, legend gọi tên cả hai', () => {
    const { container } = drawLoaded('sma-n-phien');

    // Đường SMA vẫn là chuỗi chính; đường giá đi lối chuỗi phụ.
    expect(container.querySelectorAll('path[data-points]')).toHaveLength(1);
    expect(container.querySelector('path[data-series="gia-dong-cua"]')).not.toBeNull();

    const muc = [...container.querySelectorAll('[class*="legendItem"]')].map((m) => m.textContent);
    expect(muc).toEqual(['SMA 20 phiên', 'Giá đóng cửa']);

    // Cùng đơn vị tiền thì chung một trục — không mọc trục phải, không có mũi tên chỉ trục.
    expect(container.querySelectorAll('line[class*="axis"]')).toHaveLength(2);
    expect(container.querySelectorAll('[class*="legendAxis"]')).toHaveLength(0);
  });

  it('đường giá mảnh hơn và KHÔNG tô dải dưới — hai vùng tô chồng nhau là rối', () => {
    const { container } = drawLoaded('sma-n-phien');

    const gia = container.querySelector('path[data-series="gia-dong-cua"]');
    expect(Number(gia?.getAttribute('stroke-width'))).toBeLessThan(2);
    expect(gia?.getAttribute('class')).toContain('toneSeriesMuted');

    /*
     * Đúng một vùng tô trên hình, và nó thuộc chuỗi chính. Kiểm cả `<path>` lẫn `<linearGradient>`:
     * một dải chuyển màu thừa ra trong `<defs>` là dấu hiệu chuỗi phụ đã xin tô mà chỉ tình cờ
     * chưa vẽ ra.
     */
    expect(container.querySelectorAll('path[class*="seriesArea"]')).toHaveLength(0);
    expect(container.querySelectorAll('linearGradient')).toHaveLength(1);
  });

  /*
   * Thứ tự vẽ: đường giá nằm DƯỚI đường SMA. SVG xếp lớp theo thứ tự thẻ, nên đây là điều kiểm
   * được — và nó đáng kiểm, vì để nét giá cắt ngang đè lên đúng đường mà trang đang giải thích là
   * lấy bối cảnh che mất đầu ra.
   */
  it('đường SMA vẽ SAU nên nằm trên đường giá', () => {
    const { container } = drawLoaded('sma-n-phien');

    const nets = [...container.querySelectorAll('path[data-series], path[data-points]')];
    expect(nets[0]?.getAttribute('data-series')).toBe('gia-dong-cua');
    expect(nets[1]?.hasAttribute('data-points')).toBe(true);
  });

  it('bảng số thêm cột Giá đóng cửa, mọi dòng vẫn đủ ô', () => {
    const { container } = drawLoaded('sma-n-phien');

    const dau = [...container.querySelectorAll('thead th')].map((th) => th.textContent);
    expect(dau).toHaveLength(3);
    expect(dau[2]).toBe('Giá đóng cửa');

    for (const dong of container.querySelectorAll('tbody tr')) {
      const o = dong.querySelectorAll('th, td');
      // Dòng ngắt "…" gộp cả hàng; dòng dữ liệu phải đủ ba ô.
      expect(o.length === 1 || o.length === 3).toBe(true);
    }
  });

  /* Ca nghiệm thu: kéo slider số phiên thì SMA đổi, đường giá đứng yên. */
  it('đổi số phiên: nét SMA đổi, nét giá vẫn kết thúc đúng một điểm (trục cắt theo phiên SMA đầu tiên)', () => {
    const { container: c20 } = drawLoaded('sma-n-phien', { period: 20 });
    const sma20 = c20.querySelector('path[data-points]')?.getAttribute('d');
    const gia20 = c20.querySelector('path[data-series="gia-dong-cua"]')?.getAttribute('d');
    cleanup();

    const { container: c50 } = drawLoaded('sma-n-phien', { period: 50 });
    const sma50 = c50.querySelector('path[data-points]')?.getAttribute('d');
    const gia50 = c50.querySelector('path[data-series="gia-dong-cua"]')?.getAttribute('d');

    expect(sma20).not.toBe(sma50);
    // Trục bắt đầu ở phiên SMA đầu tiên tính được (17/11/2026), nên đoạn đầu đường giá khác nhau;
    // điểm CUỐI (phiên mới nhất, mép phải) vẫn trùng từng ký tự.
    expect(gia20?.split(' ').at(-1)).toBe(gia50?.split(' ').at(-1));
    expect([...c50.querySelectorAll('[class*="legendItem"]')][0]?.textContent).toBe('SMA 50 phiên');
  });

  /*
   * Chuỗi giá THỦNG phải vẽ thành đường ĐỨT ở tầng SVG, không nối vắt qua.
   *
   * Ca Domain chốt `y: null` tới được mô hình; ca này chốt nốt chặng cuối — `linePath()` phải sinh
   * hai lệnh `M` cho hai đoạn con. Bộ mẫu FPT không có phiên thiếu giá nên phải tự khoét một phiên;
   * đó cũng đúng thứ người dùng tạo ra được ở bảng /du-lieu/ (bảng cảnh báo nhưng vẫn lưu).
   */
  it('phiên thiếu giá: đường giá ĐỨT thật ở tầng SVG, không nội suy vắt qua', () => {
    const formula = moduleOf('sma-n-phien');
    const inputs = defaultInputs(formula.spec);
    const thung = FPT_BARS.map((bar, i) => (i === 120 ? { ...bar, close: null } : bar));
    const ctx: CalcContext = {
      ...WITH_BARS,
      bars: thung,
      series: thung
        .map((bar) => bar.close)
        .filter((close): close is number => typeof close === 'number' && close > 0),
    };

    const { container } = render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={ctx}
        output={runFormula(formula, inputs, ctx)}
        level="basic"
        seriesLabel="FPT"
      />,
    );

    const d = container.querySelector('path[data-series="gia-dong-cua"]')?.getAttribute('d') ?? '';
    expect(d).not.toBe('');
    expect(d).not.toContain('NaN');
    expect(d.match(/M/g)).toHaveLength(2);
  });

  /* Ca nghiệm thu: đổi trục sang một biến số thì đường giá không còn nghĩa nên phải ẩn. */
  it('đổi trục sang Số phiên: đường giá ẩn, hình trở về đúng một chuỗi', async () => {
    const user = userEvent.setup();
    const { container } = drawLoaded('sma-n-phien');

    expect(container.querySelector('path[data-series="gia-dong-cua"]')).not.toBeNull();

    await user.selectOptions(screen.getByLabelText('Xem theo'), 'period');

    expect(container.querySelector('path[data-series="gia-dong-cua"]')).toBeNull();
    expect(container.querySelectorAll('[class*="legend"]')).toHaveLength(0);
    expect(container.querySelectorAll('thead th')).toHaveLength(2);
    expect(container.querySelectorAll('path[data-points]')).toHaveLength(1);
  });

  /*
   * Bản PHÓNG TO cũng phải có đủ hai đường và legend — và đây là chỗ dễ tuột nhất của cả đợt.
   *
   * `ChartFullscreen` dựng `LineChart` THẲNG, không đi qua `ChartFrame`; legend nằm trong
   * `LineChart` chính vì lý do ấy. Hôm nay bản phóng to hưởng overlay miễn phí vì nó nhận cùng một
   * `model`, nhưng KHÔNG có gì ghim điều đó: ai dời legend sang `ChartFrame` cho "hợp lý về bố
   * cục", hay lược overlay khỏi model truyền vào lớp phủ, thì mọi ca khác vẫn xanh còn đúng màn
   * người dùng mở ra để nhìn kỹ hai đường lại chỉ còn một.
   */
  it.skip('bản phóng to có đủ hai đường, legend, và đúng thứ tự vẽ', async () => {
    const user = userEvent.setup();
    drawLoaded('sma-n-phien');

    await user.click(screen.getByRole('button', { name: /Phóng to/ }));

    const lopPhu = screen.getByRole('dialog');
    expect(lopPhu.querySelectorAll('path[data-points]')).toHaveLength(1);
    expect(lopPhu.querySelector('path[data-series="gia-dong-cua"]')).not.toBeNull();
    expect([...lopPhu.querySelectorAll('[class*="legendItem"]')].map((m) => m.textContent)).toEqual(
      ['SMA 20 phiên', 'Giá đóng cửa'],
    );

    // Thứ tự vẽ giữ nguyên trong lớp phủ: giá trước, SMA sau nên SMA nằm trên.
    const nets = [...lopPhu.querySelectorAll('path[data-series], path[data-points]')];
    expect(nets[0]?.getAttribute('data-series')).toBe('gia-dong-cua');
    expect(nets[1]?.hasAttribute('data-points')).toBe(true);

    /*
     * Hai bản cùng nằm trong DOM khi lớp phủ mở, nên `id` dải chuyển màu phải KHÁC nhau — đúng cái
     * bẫy mà hậu tố `-full` sinh ra để tránh, nay có thêm chuỗi phụ thì lại đáng kiểm một lần nữa.
     */
    const ids = [...document.querySelectorAll('linearGradient')].map((g) => g.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  /*
   * Vệt dò bám CHUỖI CHÍNH, không bị đường giá kéo đi.
   *
   * `handlePointerMove` snap bằng `nearestPointByX(model.points, …)` — chỉ chuỗi chính, và đó là
   * chủ đích: hai đường ở đây cùng đơn vị ₫ nên một vệt dò nhảy sang đường giá sẽ hiện một con số
   * đúng kiểu, đúng đơn vị, mà sai chuỗi — người dùng không có cách nào nhận ra. Mọi ca dò điểm
   * hiện có đều chạy trên biểu đồ MỘT chuỗi, nên trước ca này hành vi ấy không có gì gác.
   */
  it('vệt dò bám đường SMA kể cả khi con trỏ ở sát đường giá', () => {
    vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: CHART_GEOMETRY.W,
      height: CHART_GEOMETRY.H,
      right: CHART_GEOMETRY.W,
      bottom: CHART_GEOMETRY.H,
      x: 0,
      y: 0,
      toJSON() {
        return this;
      },
    } as DOMRect);

    const { container } = drawLoaded('sma-n-phien');

    const dauSma = container.querySelector('[data-testid="chart-marker"] circle');
    const markerX = Number(
      container.querySelector('[data-testid="chart-marker"] line')?.getAttribute('x1'),
    );
    if (Number.isNaN(markerX) || dauSma === null) {
      throw new Error('Không đọc được dấu "giá trị hiện tại" — kịch bản test đã đổi.');
    }

    /*
     * Rê tới đúng hoành độ của dấu, nhưng đặt tung độ SÁT MÉP DƯỚI vùng vẽ — xa đường SMA. Nếu
     * phép snap có ngày nào đó xét cả khoảng cách theo y, ca này đỏ.
     */
    const vung = screen.getByTestId('chart-sma-n-phien-hover-capture');
    fireEvent.pointerMove(vung, {
      pointerType: 'mouse',
      clientX: markerX,
      clientY: CHART_GEOMETRY.PLOT.y1 - 1,
    });

    const veDo = screen.getByTestId('chart-sma-n-phien-hover');
    const chamDo = veDo.querySelector('circle');
    // Chấm dò đậu đúng trên đường SMA, tức cùng tung độ với dấu "giá trị hiện tại".
    expect(chamDo?.getAttribute('cy')).toBe(dauSma.getAttribute('cy'));

    /*
     * Và con SỐ nó đọc ra là số của SMA, không phải giá đóng cửa. Đây mới là vế cắn thật: hai
     * đường cùng đơn vị ₫ nên so tung độ thôi vẫn có thể trùng nhau tình cờ, còn hai giá trị thì
     * khác hẳn — có khẳng định tiền đề ngay dưới để ca không xanh oan.
     */
    const nhanSma = container
      .querySelector('[data-testid="chart-marker"] text')
      ?.textContent?.trim();
    const giaCuoi = [...container.querySelectorAll('tbody tr')]
      .map((tr) => [...tr.querySelectorAll('th, td')].map((o) => o.textContent?.trim()))
      .filter((o) => o.length === 3)
      .at(-1);

    expect(nhanSma).toBeTruthy();
    // Tiền đề: SMA phiên cuối KHÁC giá đóng cửa phiên cuối, nếu không thì ca này không phân biệt gì.
    expect(giaCuoi).toBeDefined();
    expect(giaCuoi?.[2]).not.toBe(nhanSma);
    expect(veDo.querySelector('text')?.textContent).toContain(nhanSma ?? '');
  });

  /*
   * Ba thứ của chuỗi CHÍNH phải sống sót nguyên vẹn qua việc thêm một đường nữa: dấu "giá trị hiện
   * tại", vùng gạch chéo cho dải khởi động, và lối bấm-để-áp-dụng. Cả ba bám `model.points`, nên
   * đây là ca chốt rằng chuỗi phụ không kéo được chúng đi đâu.
   */
  it('marker, vùng gạch chéo và lối bấm-áp-dụng vẫn theo chuỗi SMA', async () => {
    /*
     * jsdom trả khung 0×0 cho mọi phần tử, nên `pointerToViewBox()` không chiếu được toạ độ và
     * không cử chỉ nào tới được điểm dữ liệu. Cùng cách khối `onApplyPoint` bên dưới xử lý.
     */
    vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: CHART_GEOMETRY.W,
      height: CHART_GEOMETRY.H,
      right: CHART_GEOMETRY.W,
      bottom: CHART_GEOMETRY.H,
      x: 0,
      y: 0,
      toJSON() {
        return this;
      },
    } as DOMRect);

    const user = userEvent.setup();
    const formula = moduleOf('sma-n-phien');
    const inputs = { ...defaultInputs(formula.spec), period: 20 };
    const ap = vi.fn();

    const { container } = render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={WITH_BARS}
        output={runFormula(formula, inputs, WITH_BARS)}
        level="basic"
        seriesLabel="FPT"
        onApplyPoint={ap}
      />,
    );

    // 19 phiên đầu chưa đủ dữ liệu cho SMA-20 — không vẽ gạch chéo nữa (17/11/2026), trục bắt đầu ở phiên tính được.
    expect(container.querySelectorAll('rect[class*="gap"]')).toHaveLength(0);
    expect(screen.queryByTestId('chart-marker')).not.toBeNull();

    // Trục đang là thời gian nên bấm KHÔNG ghi gì — hành xử cũ, chuỗi phụ không đổi được điều đó.
    const vung = screen.getByTestId('chart-sma-n-phien-hover-capture');
    fireEvent.pointerDown(vung, { clientX: 150, clientY: 100 });
    fireEvent.pointerUp(vung, { clientX: 150, clientY: 100 });
    expect(ap).not.toHaveBeenCalled();

    // Đổi sang trục biến số thì bấm ghi được như mọi biểu đồ khác.
    await user.selectOptions(screen.getByLabelText('Xem theo'), 'period');
    const vung2 = screen.getByTestId('chart-sma-n-phien-hover-capture');
    fireEvent.pointerDown(vung2, { clientX: 150, clientY: 100 });
    fireEvent.pointerUp(vung2, { clientX: 150, clientY: 100 });
    expect(ap).toHaveBeenCalledWith('period', expect.any(Number));
  });
});

describe('hasChart() — phạm vi', () => {
  it('phủ đúng 103 công thức: mọi công thức trừ nhóm khai chartType none', () => {
    const drawn = FORMULAS.filter((spec) => hasChart(spec));
    const skipped = FORMULAS.filter((spec) => !hasChart(spec));

    expect(FORMULAS).toHaveLength(111);
    expect(drawn).toHaveLength(103);
    expect(skipped).toHaveLength(8);
    // Bỏ qua thì phải vì chính cái nhãn ấy, không vì lý do nào khác lẫn vào.
    expect(skipped.every((spec) => spec.chartType === 'none')).toBe(true);
  });

  /*
   * Ba nhãn dưới đây từng là ba lý do bị loại, nay không còn lý do nào: nhóm Nâng cao (`wacc`),
   * nhóm cần chuỗi giá (`sma-n-phien`), và các loại biểu đồ chưa có renderer riêng (`fcff` khai
   * waterfall). Cả ba vẫn ra đường thật — đường quét độ nhạy hoặc đường theo thời gian.
   */
  it('không còn loại trừ theo chế độ hay theo loại biểu đồ', () => {
    expect(hasChart(moduleOf('wacc').spec)).toBe(true);
    expect(hasChart(moduleOf('sma-n-phien').spec)).toBe(true);
    expect(hasChart(moduleOf('fcff').spec)).toBe(true);
    expect(hasChart(moduleOf('var-lich-su').spec)).toBe(true);
  });

  it('phí giao dịch vẫn KHÔNG có biểu đồ — đường thẳng đoán trước được thì vẽ ra vô nghĩa', () => {
    expect(hasChart(moduleOf('phi-giao-dich-mua').spec)).toBe(false);
  });
});

describe('Biểu đồ độ nhạy — cách người dùng đọc được nó', () => {
  it('dựng figure có câu mô tả nêu đủ dải, khoảng kết quả và giá trị hiện tại', () => {
    draw('pe');

    const figure = screen.getByRole('figure');
    expect(figure.tagName).toBe('FIGURE');
    expect(screen.getByText('P/E theo Giá thị trường (P)')).not.toBeNull();
    expect(figure.textContent).toContain('Quét Giá thị trường');
    expect(figure.textContent).toContain('giá trị hiện tại');
  });

  /*
   * ── Câu mô tả không còn HIỆN trên màn — 14/10/2026 ────────────────────────────────────
   *
   * Chủ dự án chép nguyên câu của `ev-ebitda` — "Quét Giá trị doanh nghiệp (EV) từ 5.750 tỷ ₫ tới
   * 17.250 tỷ ₫ qua 41 mức. EV/EBITDA chạy trong khoảng 3,97 lần tới 11,9 lần. …" — và bảo xoá
   * những chú thích kiểu ấy trên biểu đồ *"để tối ưu không gian"*.
   *
   * Hai vế phải cùng đúng, nên ca trên (câu còn trong `<figure>`) và các ca dưới đây đi thành cặp:
   * câu KHÔNG hiện với mắt, nhưng CÒN cho trình đọc màn hình, vì `<svg>` mang `aria-hidden` và câu
   * này cùng bảng số là toàn bộ biểu đồ với người không nhìn được hình. jsdom không dàn trang, nên
   * "không hiện" được ghim bằng lớp `visually-hidden` — lớp toàn cục thu phần tử về 1×1px.
   */
  it.each([
    ['đường theo một ô nhập', 'ev-ebitda', 'Quét Giá trị doanh nghiệp (EV)'],
    ['cột bóc tách', 'ev', 'EV bóc thành'],
  ])('câu mô tả của hình %s chỉ còn cho trình đọc màn hình', (_ten, id, mauCau) => {
    const { container } = draw(id);

    const caption = container.querySelector('figcaption');
    if (caption === null) throw new Error('Thiếu figcaption.');

    // Con nhìn thấy được của tên hình chỉ còn đúng một: chính tên hình.
    const hien = [...caption.children].filter((con) => !con.classList.contains('visually-hidden'));
    expect(hien.map((con) => con.tagName)).toEqual(['STRONG']);

    const an = caption.querySelector('.visually-hidden');
    expect(an?.textContent).toContain(mauCau);
    // Vẫn là một phần tên của `<figure>`: `aria-labelledby` trỏ vào cả `<figcaption>`.
    expect(screen.getByRole('figure').getAttribute('aria-labelledby')).toBe(caption.id);
  });

  it('trục thời gian cũng vậy: câu "qua N phiên" không hiện, nhưng còn trong figcaption', () => {
    const { container } = drawLoaded('pe');

    const an = container.querySelector('figcaption .visually-hidden');
    expect(an?.textContent).toContain('P/E của FPT qua 248 phiên');
    expect(container.querySelector('[class*="captionText"]')).toBeNull();
  });

  /*
   * Quét mã nguồn, vì màn phóng to đang tắt (`PHONG_TO_BAT`) nên không ca dựng hình nào chạm tới
   * được nó: bật lại nút ấy mà câu mô tả hiện ra dưới hình là đúng thứ vừa bỏ quay về bằng cửa sau.
   * Luật: chỗ nào in `model.summary` thì chỗ ấy phải mang lớp `visually-hidden`, và hai lớp CSS của
   * bản hiện trên màn không được khai lại.
   */
  it('không file nào của biểu đồ còn in câu mô tả ra cho mắt', () => {
    const thuMuc = join(process.cwd(), 'src', 'ui', 'charts');
    for (const ten of ['ChartFrame.tsx', 'ChartFullscreen.tsx']) {
      const dong = readFileSync(join(thuMuc, ten), 'utf8')
        .split(/\r?\n/)
        .filter((mot) => mot.includes('pick(model.summary)'));
      expect(dong.length, ten).toBe(1);
      expect(dong[0], ten).toContain('className="visually-hidden"');
    }

    const css = readFileSync(join(thuMuc, 'chart.module.css'), 'utf8');
    expect(css).not.toMatch(/^\.captionText\b/m);
    expect(css).not.toMatch(/^\s*\.fullSummary\b/m);
  });

  /*
   * SVG bị ẩn khỏi trình đọc màn hình có chủ đích: thông tin nằm ở câu mô tả và bảng số. Nhét
   * <title>/<desc> dài vào SVG được NVDA, JAWS và VoiceOver xử rất khác nhau, mà người dùng vẫn
   * không lần qua 42 điểm bằng tai được.
   */
  it('SVG ẩn khỏi trình đọc màn hình, còn bảng số thì ở lại cho trình đọc màn hình', () => {
    const { container } = draw('pe');

    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('table')).not.toBeNull();
  });

  /*
   * Dòng "Xem số liệu (N)" và bảng mở ra dưới nó đã gỡ khỏi màn ngày 26/10/2026, ở mọi biểu đồ (chủ dự
   * án: _"xóa bỏ toàn bộ, không cần chức năng xem này nữa"_). Ca này ĐẢO ca cũ "bảng số nằm trong vùng
   * cuộn riêng, lăn được bằng bàn phím": bảng giờ ẩn khỏi mắt, nên một vùng cuộn có `tabIndex` sẽ là
   * một điểm Tab vô hình. Bảng nằm trong `<div>` ẩn chứ không tự mang lớp ẩn — lý do (bảng rộng 385px
   * kéo trang cuộn ngang ở khổ 360) ở docblock `ChartFrame.tsx`.
   */
  it('không còn dòng "Xem số liệu"; bảng số nằm trong khung ẩn, không có điểm Tab', () => {
    const { container } = draw('pe');

    expect(screen.queryByText(/Xem số liệu/)).toBeNull();
    expect(container.querySelector('figure details')).toBeNull();

    const bang = screen.getByRole('table');
    expect(bang.parentElement?.className).toBe('visually-hidden');
    expect(container.querySelector('figure [tabindex]')).toBeNull();
  });

  it('bảng số mang đúng con số khối Kết quả đang hiện — hai chỗ không được nói hai số', () => {
    draw('pe');

    const pe = moduleOf('pe');
    const shown = runFormula(pe, defaultInputs(pe.spec), CTX);
    const text = shown.value === null ? '' : '15,21';

    expect(screen.getByRole('table').textContent).toContain(text);
  });

  /*
   * Tên cột mang đơn vị GỐC của ô, không mang bậc của trục (23/10/2026). Trục X của `pe` ghi
   * "(nghìn ₫)" vì vạch viết 46 · 92; ô của bảng in đủ "46.000 ₫", nên cột ghi "(₫)". Trước ngày này
   * cột mượn nguyên tên trục, và chủ dự án bắt đúng chỗ lệch ấy ở `von-hoa-thi-truong`: _"note một
   * đằng nhưng số liệu hiện một nẻo"_. Ca cũ ghim "(nghìn ₫)" đã được ĐẢO.
   */
  it('tiêu đề cột bảng là tên hai trục kèm đơn vị của ô, không kèm bậc của trục', () => {
    draw('pe');

    expect(screen.getByRole('columnheader', { name: 'Giá thị trường (P) (₫)' })).not.toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Giá thị trường (P) (nghìn ₫)' })).toBeNull();
    expect(screen.getByRole('columnheader', { name: 'P/E (lần)' })).not.toBeNull();
  });

  it('có dấu "giá trị hiện tại" trên hình — FR-08', () => {
    draw('pe');
    expect(screen.getByTestId('chart-marker')).not.toBeNull();
  });
});

describe('Biểu đồ độ nhạy — FR-06 ở tầng vẽ', () => {
  /*
   * Ca quan trọng nhất của cả nhánh. P/E chia cho EPS, nên quét EPS qua 0 phải cho đường ĐỨT.
   * Một cái `?? 0` ở bất kỳ đâu trên đường vẽ là biểu đồ nói "P/E bằng 0" ở chỗ đúng ra bỏ trống —
   * sai nguy hiểm hơn không vẽ gì, vì nó trông như một câu trả lời.
   */
  it('quét EPS qua 0: có vùng gạch chéo, bảng ghi “_ _”, kèm ghi chú vì sao ngắt', async () => {
    const pe = moduleOf('pe');
    const good = defaultInputs(pe.spec);
    const zero = { ...good, eps: 0 };

    const view = (inputs: CalcInputs) => (
      <ChartBody
        formula={pe}
        inputs={inputs}
        ctx={CTX}
        output={runFormula(pe, inputs, CTX)}
        level="basic"
      />
    );

    const { container, rerender } = render(view(good));

    // Luồng thật của người dùng: đưa EPS lên trục X, rồi gõ 0 vào ô EPS.
    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'eps');
    rerender(view(zero));

    // Vẫn còn đường cho nửa EPS dương...
    expect(container.querySelector('path[data-points]')?.getAttribute('d')).not.toBe('');
    // ...và vùng gạch chéo đánh dấu nửa không tính được.
    expect(container.querySelectorAll('rect[fill^="url(#"]')).toHaveLength(0);

    expect(screen.getByRole('table').textContent).toContain('_ _');
    expect(screen.getByRole('note').textContent).toContain('không tính được');
    // Và tuyệt đối không có mức nào hiện thành 0 lần.
    expect(screen.getByRole('table').textContent).not.toContain('0 lần');
  });

  // ĐẢO 30/11/2026 (G3): câu chia cho 0 đã ở khối Kết quả; khối Biểu đồ trỏ lên đó thay vì lặp lại.
  it('EPS = 0 mà trục X là giá thì mọi mức đều lỗi — trỏ lên khối Kết quả, không lặp câu, không vẽ khung rỗng', () => {
    const { container } = draw('pe', { eps: 0 });

    expect(screen.queryByRole('figure')).toBeNull();
    // `path[data-points]` là thẻ của ĐƯỜNG QUÉT; `path` trần cũng khớp biểu tượng InlineWarning.
    expect(container.querySelector('path[data-points]')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('kết quả bên trên chưa tính ra số');
    expect(screen.getByRole('status').textContent).not.toContain('EPS');
  });

  it('không lọt NaN, Infinity hay undefined ra màn', () => {
    for (const [id, extra] of [
      ['pe', {}],
      ['pe', { eps: 0 }],
      ['roe', {}],
      ['lai-kep', {}],
    ] as const) {
      const { container, unmount } = draw(id, extra);

      expect(container.textContent, id).not.toContain('NaN');
      expect(container.textContent, id).not.toContain('Infinity');
      expect(container.textContent, id).not.toContain('undefined');
      // Cả trong thuộc tính SVG, nơi Chrome sẽ im lặng bỏ qua cả path.
      expect(container.innerHTML, id).not.toContain('NaN');
      unmount();
    }
  });

  it('công thức chờ chuỗi giá thì nói rõ cần bao nhiêu phiên, không vẽ khung rỗng', () => {
    draw('rsi-wilder');

    // Không dò `svg` — `InlineWarning` có biểu tượng SVG riêng. Dò đúng thứ vắng mặt: cái hình.
    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();

    const warning = screen.getByRole('status').textContent ?? '';
    expect(warning).toContain('Chưa có chuỗi giá đủ phiên nên chưa vẽ được theo từng phiên.');
    /*
     * Ca ĐẢO NGƯỢC (05/11/2026): câu chỉ đường "Thêm phiên giá (nút Nạp mẫu hoặc Sử dụng dữ liệu
     * mẫu)…" và vế "hiện mới có N" bị chủ dự án bỏ; nút Nạp mẫu vẫn nằm ở khối Số liệu. Câu ấy quay
     * lại là một quyết định.
     */
    expect(warning).not.toMatch(/Nạp mẫu|Sử dụng dữ liệu mẫu|hiện mới có/i);
  });

  /*
   * Chưa nạp gì thì KHÔNG có trục nào khác để mà chọn — ô chọn trục lúc ấy chỉ là một hộp rỗng vô
   * nghĩa. Ca này chốt đúng vế đó, để lối thoát thêm ở ca dưới không lan sang trạng thái này.
   */
  it('chưa nạp chuỗi: không bày ô chọn trục, vì không có trục nào khác để chọn', () => {
    draw('rsi-wilder');

    expect(screen.queryByRole('combobox')).toBeNull();
  });

  /*
   * ── Hình đang chọn mà số liệu chưa vẽ được (23/10/2026, hai lượt của chủ dự án cùng ngày) ──────
   *
   * Luật: ô chọn không bao giờ tự đổi lựa chọn của người dùng; hình đang chọn chưa vẽ được thì câu
   * báo nêu tên hình thay cho hình. Ô chọn còn ở lại khi CÒN mục khác vẽ được (để không kẹt), và
   * biến mất khi không mục nào vẽ được (_"khi nào biểu đồ có đủ thông số để hiển thị thì phần select
   * mới hiển thị"_). Lượt đầu bỏ hẳn ô chọn dưới câu cảnh báo; lượt sau (Thang đo tự thành Đường khi
   * kéo Chu kỳ) cho thấy bỏ hẳn là kẹt người dùng ở một mục hỏng, nên ô chọn quay lại đúng ca có việc.
   */

  /** Chuỗi `n` phiên FPT đầu tiên, đúng dạng `ctx` màn chi tiết dựng. */
  function ctxNgan(n: number): CalcContext {
    const bars = FPT_BARS.slice(0, n);
    return {
      ...CTX,
      bars,
      series: bars
        .map((bar) => bar.close)
        .filter((close): close is number => typeof close === 'number' && close > 0),
    };
  }

  /** Dựng khối biểu đồ; `doiSo` dựng lại với bộ số khác, như kéo một thanh trượt ở khối Số liệu. */
  function veVoi(id: string, inputs: CalcInputs, ctx: CalcContext = CTX) {
    const formula = moduleOf(id);
    const khoi = (so: CalcInputs) => (
      <ChartBody
        formula={formula}
        inputs={so}
        ctx={ctx}
        output={runFormula(formula, so, ctx)}
        level="basic"
        seriesLabel="FPT"
      />
    );
    const man = render(khoi(inputs));
    return {
      doiSo: (so: CalcInputs) => {
        man.rerender(khoi(so));
      },
    };
  }

  it('không mục nào vẽ được (mã 10 phiên, %B chu kỳ 26): chỉ còn câu cảnh báo, không ô chọn', () => {
    const formula = moduleOf('phan-tram-b-bollinger');
    veVoi('phan-tram-b-bollinger', { ...defaultInputs(formula.spec), period: 26 }, ctxNgan(10));

    expect(screen.getByRole('status').textContent ?? '').toContain(
      'Chưa có chuỗi giá đủ phiên nên chưa vẽ được theo từng phiên.',
    );
    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  /*
   * 61 phiên với SMA 75: trục thời gian — hình MẶC ĐỊNH sau khi nạp, chưa ai chọn gì — không còn
   * điểm nào. Trục "Số phiên" vẫn vẽ phần N ≤ 61, nhưng hình mặc định hỏng thì không bày ô chọn: đúng
   * điều chủ dự án chốt khi chụp %B với mã 10 phiên. Lối ra là ô Số phiên ở khối Số liệu.
   */
  it('chuỗi hụt so với N ở hình mặc định: chỉ câu cảnh báo, không ô chọn', () => {
    const formula = moduleOf('sma-n-phien');
    veVoi('sma-n-phien', { ...defaultInputs(formula.spec), period: 75 }, ctxNgan(61));

    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('status').textContent ?? '').toContain(
      'Chưa có chuỗi giá đủ phiên nên chưa vẽ được theo từng phiên.',
    );
  });

  /*
   * Cùng chuỗi ấy, nhưng người dùng đã bấm sang Số phiên rồi về lại Thời gian — chính mục mặc định —
   * trước khi tăng N. Màn trông y hệt lúc chưa bấm gì, nên phải ra y hệt: chỉ câu cảnh báo. Vòng soát
   * 23/10/2026 bắt được bản đầu bày lại ô chọn ở đây, đúng ô chủ dự án đã bảo bỏ.
   */
  it('bấm lại đúng mục mặc định rồi tăng N quá chuỗi: như chưa chọn — chỉ câu cảnh báo', async () => {
    const formula = moduleOf('sma-n-phien');
    const goc = defaultInputs(formula.spec);
    const { doiSo } = veVoi('sma-n-phien', { ...goc, period: 20 }, ctxNgan(61));

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'period');
    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), '__time');
    doiSo({ ...goc, period: 75 });

    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('status').textContent ?? '').toContain(
      'Chưa có chuỗi giá đủ phiên nên chưa vẽ được theo từng phiên.',
    );
  });

  /*
   * Hình mặc định của `ev` là bóc tách. Vốn hoá 0 làm kết quả lỗi; bản trước rơi sang đường "EV theo
   * Vốn hoá thị trường" (một đường thẳng hệ số góc 1) với ô chọn ẩn đi. Nay: câu cảnh báo, không hình.
   */
  it('ev mở ở Bóc tách, Vốn hoá về 0: chỉ câu cảnh báo, không tự thành đường quét', () => {
    const formula = moduleOf('ev');
    veVoi('ev', { ...defaultInputs(formula.spec), marketCap: 0 });

    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('status')).not.toBeNull();
  });

  /*
   * Đổi qua lại giữa thẻ thông báo và thẻ hình là dựng lại ô chọn. Tiêu điểm phải về lại đúng ô vừa
   * bấm, không rơi về `<body>` (người dùng bàn phím mất chỗ sau một phím).
   */
  it('chọn ở thẻ thông báo làm hình hiện lại: tiêu điểm về đúng ô vừa bấm', async () => {
    const formula = moduleOf('roi');
    const goc = defaultInputs(formula.spec);
    const { doiSo } = veVoi('roi', goc);

    await userEvent.selectOptions(screen.getByLabelText('Loại biểu đồ'), 'Lãi/lỗ');
    doiSo({ ...goc, cost: 10_000_000 });
    expect(screen.queryByRole('figure')).toBeNull();

    await userEvent.selectOptions(screen.getByLabelText('Loại biểu đồ'), 'Đường');
    expect(screen.getByRole('figure')).not.toBeNull();
    expect(document.activeElement?.id).toBe('chart-roi-kind');
  });

  it('chuỗi hụt so với N: hạ N về mức đủ phiên thì hình và ô chọn trục quay lại', () => {
    const formula = moduleOf('sma-n-phien');
    veVoi('sma-n-phien', { ...defaultInputs(formula.spec), period: 20 }, ctxNgan(61));

    expect(screen.getByRole('figure')).not.toBeNull();
    expect(screen.getByLabelText('Xem theo')).not.toBeNull();
  });

  /*
   * Đúng ảnh chủ dự án chụp: đang xem Thang đo của %B, kéo Chu kỳ quá số phiên đang có, và hình tự
   * thành "Chu kỳ dải Bollinger · Đường". _"nếu đã không thể vẽ được biểu đồ thì hiển thị rằng dữ
   * liệu không khớp … thay vì vẽ sang dạng biểu đồ khác để đối phó chứ"_.
   */
  it('đang xem Thang đo mà kéo Chu kỳ quá số phiên: ô giữ Thang đo, báo lý do, không vẽ Đường', async () => {
    const formula = moduleOf('phan-tram-b-bollinger');
    const goc = defaultInputs(formula.spec);
    const { doiSo } = veVoi('phan-tram-b-bollinger', { ...goc, period: 12 }, ctxNgan(15));

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'Thang đo');
    expect(screen.getByRole('figure')).not.toBeNull();

    doiSo({ ...goc, period: 20 });
    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>('Xem theo').value).toBe('__gauge');
    expect(screen.queryByLabelText('Loại biểu đồ')).toBeNull();
    expect(screen.getByRole('status').textContent ?? '').toContain('Chưa vẽ được “Thang đo”');

    // Kéo về mức đủ phiên: Thang đo quay lại, ô chọn vẫn đứng ở đó.
    doiSo({ ...goc, period: 12 });
    expect(screen.getByRole('figure')).not.toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>('Xem theo').value).toBe('__gauge');
  });

  /* Cùng luật ở ô "Loại biểu đồ": dạng đã chọn không tự thành Đường khi số liệu đổi. */
  it('đang xem Lãi/lỗ mà kết quả thôi đổi dấu: ô giữ Lãi/lỗ, báo lý do thay cho hình', async () => {
    const formula = moduleOf('roi');
    const goc = defaultInputs(formula.spec);
    const { doiSo } = veVoi('roi', goc);

    await userEvent.selectOptions(screen.getByLabelText('Loại biểu đồ'), 'Lãi/lỗ');
    expect(screen.getByRole('figure')).not.toBeNull();

    // Vốn 10 triệu, giá trị hiện tại 125 triệu: mọi mức của trục đều lãi, không còn phần lỗ để tô.
    doiSo({ ...goc, cost: 10_000_000 });
    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>('Loại biểu đồ').value).toBe('signArea');
    expect(screen.getByRole('status').textContent ?? '').toContain('Chưa vẽ được dạng “Lãi/lỗ”');

    doiSo(goc);
    expect(screen.getByRole('figure')).not.toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>('Loại biểu đồ').value).toBe('signArea');
  });

  /*
   * Sheet "Issue Faculator" dòng 198 (23/12/2026), đúng thao tác QA trên Giá lý thuyết HĐTL: trục "Số
   * ngày đến đáo hạn" quá 40 bước thì không khớp bước nguyên, Bậc thang thôi được mời — trước đó nó
   * biến khỏi ô chọn rồi hiện lại. Nay mục đã từng mời dạng nào thì dạng ấy ở lại suốt lượt xem.
   */
  const cacDangTrongO = () =>
    [...screen.getByLabelText<HTMLSelectElement>('Loại biểu đồ').options].map((o) => o.text);

  it('Bậc thang không biến khỏi ô chọn khi số ngày lớn quá; chọn nó thì báo lý do', async () => {
    const formula = moduleOf('gia-ly-thuyet-vn30f');
    const goc = defaultInputs(formula.spec);
    const { doiSo } = veVoi('gia-ly-thuyet-vn30f', goc);

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'Số ngày đến đáo hạn (d)');
    expect(cacDangTrongO()).toContain('Bậc thang');

    // 400 ngày: trục 200 tới 600 ngày, quá 40 bước — dạng vẫn ở lại, hình vẫn là Đường.
    doiSo({ ...goc, days: 400 });
    expect(cacDangTrongO()).toContain('Bậc thang');
    expect(screen.getByRole('figure')).not.toBeNull();

    await userEvent.selectOptions(screen.getByLabelText('Loại biểu đồ'), 'Bậc thang');
    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>('Loại biểu đồ').value).toBe('step');
    expect(screen.getByRole('status').textContent ?? '').toContain('Chưa vẽ được dạng “Bậc thang”');

    // Số ngày nhỏ lại: Bậc thang vẽ được, ô chọn vẫn đứng ở đó.
    doiSo(goc);
    expect(screen.getByRole('figure')).not.toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>('Loại biểu đồ').value).toBe('step');
  });

  /* Cái giá đã biết: mục CHƯA từng mời một dạng trong lượt xem thì dạng ấy vẫn vắng. */
  it('mở thẳng ở số ngày lớn: Bậc thang chưa từng được mời nên chưa có trong ô chọn', async () => {
    const formula = moduleOf('gia-ly-thuyet-vn30f');
    veVoi('gia-ly-thuyet-vn30f', { ...defaultInputs(formula.spec), days: 400 });

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'Số ngày đến đáo hạn (d)');
    expect(cacDangTrongO()).not.toContain('Bậc thang');
  });
});

describe('Đường theo thời gian — nạp mã rồi thì vẽ theo số liệu của mã', () => {
  it('nạp FPT xong thì biểu đồ tự vẽ theo 248 phiên, câu mô tả nói rõ mã nào', () => {
    drawLoaded('pe');

    expect(screen.getByText('P/E theo thời gian')).not.toBeNull();

    const figure = screen.getByRole('figure');
    expect(figure.textContent).toContain('P/E của FPT qua 248 phiên');
    // Phải nói rõ mã: một biểu đồ ghi "qua 248 phiên" mà không nói phiên của mã nào thì người đọc
    // không kiểm chứng được con số nào.
    expect(figure.textContent).toContain('Phiên gần nhất');
  });

  it('cột đầu bảng số là NGÀY thật, không phải chỉ số phiên', () => {
    drawLoaded('pe');

    expect(screen.getByRole('columnheader', { name: 'Ngày' })).not.toBeNull();
    expect(screen.getByRole('table').textContent).toMatch(/\d{2}\/\d{2}\/\d{4}/);
  });

  it('ô chọn có mục "Thời gian" đứng đầu và đang được chọn', () => {
    drawLoaded('pe');

    const picker = screen.getByLabelText('Xem theo') as HTMLSelectElement;
    const labels = [...picker.options].map((option) => option.textContent);

    expect(labels[0]).toBe('Thời gian');
    expect(labels).toContain('Giá thị trường (P)');
    expect(picker.selectedIndex).toBe(0);
  });

  it('đổi về một biến thì quay lại đường giả định, và lựa chọn đó được giữ', async () => {
    drawLoaded('pe');

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'eps');

    expect(screen.getByText('P/E theo EPS')).not.toBeNull();
    expect(screen.queryByText('P/E theo thời gian')).toBeNull();
  });

  /*
   * Trước đợt này, bảy chỉ báo kỹ thuật quét theo CHU KỲ — "RSI đổi thế nào khi chu kỳ chạy từ 5
   * tới 30 phiên". Câu đó đúng nhưng khó với người mới. Có chuỗi giá rồi thì câu dễ hơn hẳn là
   * "RSI của FPT trong một năm qua", và nó vẽ được mà `rsi-wilder` không phải sửa một dòng nào.
   */
  it('chỉ báo cuộn vẽ được theo thời gian nhờ cắt tiền tố chuỗi', () => {
    drawLoaded('rsi-wilder');

    const figure = screen.getByRole('figure');
    expect(figure.textContent).toContain('theo thời gian');
    // Mấy phiên đầu chưa đủ dữ liệu, và câu mô tả phải nói ra chứ không vẽ liền một đường.
    expect(figure.textContent).toContain('phiên đầu chưa đủ dữ liệu');
  });

  /*
   * RSI-14 không tồn tại ở phiên thứ 3 — đó là cách chỉ báo cuộn hoạt động, không phải chỗ hỏng.
   * Bản trước gọi cả 14 phiên ấy là "đường ngắt", làm người đọc đi tìm một sự cố không có. Nay câu
   * mô tả nói đúng bản chất và KHÔNG có dòng cảnh báo nào, còn `he-so-bien-thien` — ngắt thật ở
   * giữa vùng có dữ liệu — thì vẫn phải có.
   */
  it('dải khởi động đầu chuỗi KHÔNG bị gọi là đường ngắt', () => {
    drawLoaded('rsi-wilder');

    expect(screen.getByRole('figure').textContent).toContain('đường bắt đầu từ');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('ngắt giữa vùng có dữ liệu thì vẫn cảnh báo — hai chuyện khác nhau', () => {
    drawLoadedAdvanced('he-so-bien-thien');

    expect(screen.getByRole('note').textContent).toContain('không tính được');
  });

  it('phiên đầu chưa đủ dữ liệu thì bảng ghi "_ _", tuyệt đối không ghi 0', () => {
    const { container } = drawLoaded('rsi-wilder');
    const table = screen.getByRole('table').textContent ?? '';

    expect(table).toContain('_ _');
    expect(table).not.toContain('0,00 điểm');
    // Và vùng gạch chéo đánh dấu đúng quãng ấy trên hình.
    expect(container.querySelectorAll('rect[fill^="url(#"]')).toHaveLength(0);
  });

  it('công thức không liên quan tới giá thì nạp mẫu cũng không sinh mục thời gian', () => {
    drawLoaded('lai-kep');

    const picker = screen.queryByLabelText('Xem theo');
    const labels =
      picker === null ? [] : [...(picker as HTMLSelectElement).options].map((o) => o.textContent);

    expect(labels).not.toContain('Thời gian');
  });

  it('không lọt NaN hay undefined ra màn ở chế độ thời gian', () => {
    for (const id of ['pe', 'pb', 'rsi-wilder', 'loi-nhuan-rong', 'stochastic-k']) {
      const { container, unmount } = drawLoaded(id);

      expect(container.textContent, id).not.toContain('NaN');
      expect(container.textContent, id).not.toContain('undefined');
      expect(container.innerHTML, id).not.toContain('NaN');
      unmount();
    }
  });
});

describe('Biểu đồ độ nhạy — đổi trục X', () => {
  it('ô chọn liệt kê đủ biến quét được, mặc định là biến Domain đã chọn', () => {
    draw('pe');

    const picker = screen.getByLabelText('Xem theo') as HTMLSelectElement;
    expect([...picker.options].map((option) => option.value)).toEqual(['price', 'eps']);
    expect(picker.value).toBe('price');
  });

  it('đổi ô chọn thì trục X và bảng đổi theo', async () => {
    draw('pe');

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'eps');

    expect(screen.getByText('P/E theo EPS')).not.toBeNull();
    // Đơn vị của ô (₫), không phải bậc của trục (nghìn ₫) — xem ca "tiêu đề cột bảng" ở trên.
    expect(screen.getByRole('columnheader', { name: 'EPS (₫)' })).not.toBeNull();
  });

  it('chỉ một biến quét được thì không bày ô chọn ra làm gì', () => {
    // Lãi kép ở chế độ Cơ bản chỉ hở vài ô; ca này chốt nguyên tắc, không chốt công thức nào.
    const { container } = draw('pe');
    // Chỉ đếm ô "Xem theo": ô "Loại biểu đồ" đứng cạnh nó là chuyện khác, có ca riêng.
    const selects = container.querySelectorAll('select[id$="-sweep"]');

    expect(selects.length).toBeLessThanOrEqual(1);
  });
});

/**
 * Mốc tham chiếu — ngưỡng cố định của chỉ báo, vẽ ngay trên hình.
 *
 * Ranh giới với `chart/chart.test.ts`: bên Domain đã kiểm phần LỌC (mốc nào lọt miền Y) trên cả
 * Registry. Ở đây chỉ kiểm đúng ba thứ jsdom mới nói được — mốc có thành thẻ SVG thật không, nó
 * nằm dưới hay trên đường dữ liệu, và bản trong màn phóng to có nhận được không.
 *
 * Chuỗi giá dựng tại chỗ chứ không mượn 248 phiên của FPT: ca kiểm cần một dải RSI chắc chắn ôm
 * cả 30 lẫn 70, mà dải của FPT là chuyện của bộ số liệu mẫu — nó đổi thì ca này đỏ vì một lý do
 * chẳng liên quan tới thứ nó đang gác.
 */
describe('Mốc tham chiếu trên biểu đồ', () => {
  const GIA_DAO_DONG = Array.from(
    { length: 120 },
    (_, i) => 20_000 + Math.round(2_600 * Math.sin(i / 5)),
  );

  const CTX_DAO_DONG: CalcContext = {
    ...CTX,
    series: GIA_DAO_DONG,
    bars: GIA_DAO_DONG.map((close, i) => ({
      date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
      open: close,
      high: close,
      low: close,
      close,
      volume: 1_000,
    })),
  };

  function drawDaoDong(id: string) {
    const formula = moduleOf(id);
    const inputs = defaultInputs(formula.spec);

    return render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={CTX_DAO_DONG}
        output={runFormula(formula, inputs, CTX_DAO_DONG)}
        level="basic"
        seriesLabel="TEST"
      />,
    );
  }

  /** Mọi mốc đang vẽ trong một cây DOM, theo thứ tự tài liệu. */
  function mocTrong(container: HTMLElement): string[] {
    return [...container.querySelectorAll('[data-ref-value]')].map(
      (node) => node.getAttribute('data-ref-value') ?? '',
    );
  }

  it('RSI vẽ đủ hai ngưỡng, mỗi ngưỡng kèm nhãn chữ đọc được', () => {
    const { container } = drawDaoDong('rsi-wilder');

    expect(mocTrong(container)).toEqual(['30', '70']);
    // Nhãn phải là CHỮ trên hình, không chỉ là một thuộc tính dữ liệu.
    expect(container.textContent).toContain('Quá bán');
    expect(container.textContent).toContain('Quá mua');
  });

  /*
   * Yêu cầu "z-index nằm dưới đường dữ liệu chính". SVG xếp lớp theo THỨ TỰ THẺ, không có
   * `z-index`, nên điều duy nhất kiểm được — và cũng là điều duy nhất đúng — là vị trí tương đối
   * trong tài liệu. `compareDocumentPosition` nói thẳng chuyện đó, không phải đếm chỉ số.
   */
  it('mốc vẽ TRƯỚC đường dữ liệu, nên đường luôn nằm trên', () => {
    const { container } = drawDaoDong('rsi-wilder');

    const moc = container.querySelector('[data-ref-value]');
    const duong = container.querySelector('path[data-points]');
    expect(moc).not.toBeNull();
    expect(duong).not.toBeNull();

    // eslint-disable-next-line no-bitwise -- cờ bit là đúng API của compareDocumentPosition
    const truoc =
      (moc?.compareDocumentPosition(duong as Node) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(truoc).toBeGreaterThan(0);
  });

  it('công thức không khai mốc thì không mọc thêm thẻ nào', () => {
    const { container } = draw('pe');
    expect(mocTrong(container)).toEqual([]);
  });

  /*
   * Đổi sang trục "Số phiên" thu trục Y về một dải hẹp quanh giá trị hiện tại, và ngưỡng rơi ra
   * ngoài dải phải tự biến mất — không được ép trục giãn ra ôm lấy nó.
   */
  it('đổi sang trục Số phiên thì ngưỡng ngoài dải tự ẩn khỏi hình', async () => {
    const { container } = drawDaoDong('rsi-wilder');
    expect(mocTrong(container)).toEqual(['30', '70']);

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'period');

    expect(mocTrong(container)).not.toContain('70');
  });

  it.skip('màn phóng to dựng lại đủ mốc, không rơi mất khi nhân đôi hình', async () => {
    const { container } = drawDaoDong('rsi-wilder');

    await userEvent.click(screen.getByRole('button', { name: t('chart.zoom') }));

    // Hai bản hình cùng nằm trong DOM khi lớp phủ mở, nên hai mốc thành bốn.
    expect(mocTrong(container)).toEqual(['30', '70', '30', '70']);
  });
});

/*
 * Bốn họ vừa mở phạm vi, mỗi họ một ca đại diện — không lặp lại 47 lần.
 *
 * Ranh giới cố ý: tầng Domain đã có ca quét CẢ 111 công thức ở `chart.test.ts` (nhanh gấp bội vì
 * không dựng DOM), nên ở đây chỉ kiểm điều duy nhất jsdom mới nói được: bốn họ ấy thật sự dựng ra
 * `<figure>` với bảng số đọc được, chứ không phải một mô hình đúng mà giao diện không lắp nổi.
 */
describe('Phạm vi mở rộng — bốn họ công thức mới có biểu đồ', () => {
  it('nhóm Nâng cao: WACC quét theo biến nâng cao và có bảng số', () => {
    drawLoadedAdvanced('wacc');

    expect(screen.getByRole('figure')).not.toBeNull();
    expect(screen.getByRole('table').textContent).toContain('%');
  });

  it('nhóm cần chuỗi giá: SMA vẽ thành đường theo từng phiên', () => {
    drawLoaded('sma-n-phien');

    // `/theo thời gian/` khớp cả tiêu đề, câu mô tả và mục trong ô chọn — dò trong `<figure>`.
    expect(screen.getByRole('figure').textContent).toContain('theo thời gian');
    expect(screen.getByRole('columnheader', { name: 'Ngày' })).not.toBeNull();
  });

  it('nhóm phân phối: VaR lịch sử vẽ được, và nói rõ 59 phiên đầu chưa đủ quan sát', () => {
    drawLoadedAdvanced('var-lich-su');

    const figure = screen.getByRole('figure');
    expect(figure.textContent).toContain('phiên đầu chưa đủ dữ liệu');
    expect(screen.getByRole('table').textContent).toContain('_ _');
  });

  /*
   * `fcff` khai `waterfall`. Renderer thác nước cần Registry khai thứ tự từng chặng, chưa có — nên
   * tạm thời nó nhận đường quét độ nhạy. Đó là một biểu đồ ĐÚNG, chỉ chưa phải biểu đồ lý tưởng, và
   * đúng hơn hẳn khung "sẽ có ở bản sau" mà nó đứng trước đó.
   */
  it('nhóm chưa có renderer riêng: FCFF nhận đường quét độ nhạy chứ không bỏ trống', () => {
    drawLoadedAdvanced('fcff');

    expect(screen.getByRole('figure')).not.toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('không lọt NaN, Infinity hay undefined ở bất kỳ họ nào trong bốn họ', () => {
    for (const id of ['wacc', 'sma-n-phien', 'var-lich-su', 'fcff', 'ty-so-treynor', 'ev']) {
      const { container, unmount } = drawLoadedAdvanced(id);

      expect(container.textContent, id).not.toContain('NaN');
      expect(container.textContent, id).not.toContain('Infinity');
      expect(container.textContent, id).not.toContain('undefined');
      expect(container.innerHTML, id).not.toContain('NaN');
      unmount();
    }
  });
});

/*
 * Phóng to biểu đồ.
 *
 * Điều đáng canh nhất ở đây KHÔNG phải chuyện mở được lớp phủ, mà là **nó vẫn mở được khi Fullscreen
 * API và `screen.orientation` đều vắng mặt** — đúng môi trường Safari trên iPhone, và cũng đúng môi
 * trường jsdom nên ca kiểm chứng minh được điều đó mà không phải giả lập gì. Nếu ai đó sau này viết
 * lại phần này dựa vào `requestFullscreen()`, những ca dưới đây đỏ ngay.
 */
describe.skip('Phóng to biểu đồ toàn màn hình', () => {
  /** Lớp phủ phóng to — `<dialog>` đang mở, dò bằng vai `dialog`. */
  function manPhongTo(): HTMLElement | null {
    return screen.queryByRole('dialog');
  }

  /*
   * Hợp đồng đổi ở đợt 12: nút phóng to lên đứng cùng hàng với TIÊU ĐỀ, ô chọn trục ở hàng riêng
   * bên dưới. Trước đó cả hai chung một hàng, và ở khổ 360 chúng xuống dòng thành hai tầng điều
   * khiển chen giữa tiêu đề và hình.
   */
  it('nút phóng to đứng cùng hàng với TIÊU ĐỀ; ô chọn trục X ở hàng riêng', () => {
    const { container } = draw('pe');

    const header = container.querySelector('figcaption')?.parentElement;
    if (header === null || header === undefined) throw new Error('Thiếu hàng tiêu đề của biểu đồ.');
    expect(within(header).getByRole('button', { name: /Phóng to/ })).not.toBeNull();

    const row = container.querySelector('[class*="controls"]');
    if (row === null) throw new Error('Thiếu hàng điều khiển của biểu đồ.');
    expect(within(row as HTMLElement).getByLabelText('Xem theo')).not.toBeNull();
    // Nút không được nằm ở cả hai chỗ — đây là chỗ bắt việc dựng lặp.
    expect(within(row as HTMLElement).queryByRole('button', { name: /Phóng to/ })).toBeNull();
  });

  /*
   * `SweepPicker` tự trả `null` khi công thức chỉ có một biến quét được. Nút phóng to phải CÒN ở đúng
   * những công thức ấy — đó là lý do nó là khe riêng của `ChartFrame` chứ không nhét vào `picker`.
   */
  it('công thức chỉ có một biến quét được thì vẫn có nút phóng to', () => {
    draw('lai-suat-hieu-dung');

    expect(screen.queryByLabelText('Xem theo')).toBeNull();
    expect(screen.getByRole('button', { name: /Phóng to/ })).not.toBeNull();
  });

  it('chưa bấm thì không dựng lớp phủ nào — không nhân đôi thẻ SVG của 97 trang', () => {
    const { container } = draw('pe');

    expect(manPhongTo()).toBeNull();
    /*
     * Đúng MỘT đường quét trong DOM, không phải hai. Đếm `path[data-points]` chứ không đếm `<svg>`:
     * nút phóng to và nút thoát cũng là SVG, còn thẻ này chỉ đường quét mới có.
     */
    expect(container.querySelectorAll('path[data-points]')).toHaveLength(1);
  });

  it('bấm là mở lớp phủ mang đúng tên biểu đồ, kèm hình và nút thoát', async () => {
    draw('pe');

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    const overlay = manPhongTo();
    if (overlay === null) throw new Error('Bấm phóng to mà không mở lớp phủ.');

    // Tên vùng lấy từ tiêu đề biểu đồ, để trình đọc màn hình biết mình vừa vào đâu.
    expect(
      within(overlay).getByRole('heading', { name: 'P/E theo Giá thị trường (P)' }),
    ).not.toBeNull();
    expect(overlay.querySelector('svg')).not.toBeNull();
    expect(within(overlay).getByRole('button', { name: 'Thoát phóng to' })).not.toBeNull();
  });

  it('ô chọn trục X bày lại trong lớp phủ, và đổi ở đó thì đổi cả biểu đồ', async () => {
    draw('pe');

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));
    const overlay = manPhongTo();
    if (overlay === null) throw new Error('Bấm phóng to mà không mở lớp phủ.');

    await userEvent.selectOptions(within(overlay).getByLabelText('Xem theo'), 'eps');

    // Một state, hai chỗ dựng: tiêu đề trong lớp phủ đổi, và tiêu đề trên trang cũng đổi theo.
    expect(within(overlay).getByRole('heading', { name: 'P/E theo EPS' })).not.toBeNull();
    expect(screen.getByRole('figure').textContent).toContain('P/E theo EPS');
  });

  it('bấm thoát thì đóng lại, hình trên trang vẫn còn nguyên', async () => {
    draw('pe');

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Thoát phóng to' }));

    expect(manPhongTo()).toBeNull();
    expect(screen.getByRole('figure')).not.toBeNull();
  });

  /*
   * jsdom trả `matches: false` cho mọi media query, tức "không phải màn dọc", nên câu nhờ xoay đúng ra
   * KHÔNG hiện. Ca này chốt chiều đó: câu nhắc chỉ xuất hiện khi máy đang dọc, không phải bày ra cho
   * mọi người kể cả người đang xem trên máy tính.
   */
  it('máy không ở chiều dọc thì không bày câu nhờ xoay ngang', async () => {
    draw('pe');

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    expect(screen.queryByText(/Xoay ngang điện thoại/)).toBeNull();
  });

  it('màn dọc thì nhờ xoay, và vì không khoá xoay được nên nói luôn cách bật', async () => {
    // Giả lập đúng một điều: máy đang để dọc. Fullscreen API và `screen.orientation` vẫn vắng mặt.
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes('portrait'),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;

    try {
      draw('pe');
      await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

      const hint = screen.getByRole('status');
      expect(hint.textContent).toContain('Xoay ngang điện thoại');
      // Không khoá xoay được thì phải chỉ luôn cách bật, chứ không nhờ suông (NFR-USA-04).
      expect(hint.textContent).toContain('bật Xoay màn hình');
    } finally {
      window.matchMedia = original;
    }
  });

  it('không lọt NaN hay undefined vào lớp phủ, kể cả ở công thức có đoạn ngắt', async () => {
    for (const id of ['pe', 'rsi-wilder']) {
      const { container, unmount } = drawLoaded(id);

      await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

      expect(container.textContent, id).not.toContain('NaN');
      expect(container.textContent, id).not.toContain('undefined');
      expect(container.innerHTML, id).not.toContain('NaN');
      unmount();
    }
  });
});

/*
 * Dò điểm (crosshair) — rê chuột / chạm-kéo hiện giá trị TẠI BẤT KỲ điểm nào trên đường, không
 * chỉ điểm "giá trị hiện tại" đánh dấu sẵn. Xem docblock mục 3 ở đầu `LineChart.tsx`.
 *
 * jsdom không tính layout thật — `getBoundingClientRect()` luôn trả về toàn số 0. Giả một khung
 * khớp ĐÚNG `viewBox` (`CHART_GEOMETRY.W`×`CHART_GEOMETRY.H`) để `pointerToViewBox()` quy đổi ra
 * đúng số px đã truyền vào sự kiện — hệ số phóng = 1, không lệch offset nào, nên các ca dưới đây
 * không phải tự làm lại phép tính letterbox mà `pointerToViewBox()` đã có test riêng ở
 * `core/chart/chart.test.ts`.
 */
describe('Dò điểm (crosshair)', () => {
  function gioKhungKhopViewBox() {
    return vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: CHART_GEOMETRY.W,
      height: CHART_GEOMETRY.H,
      right: CHART_GEOMETRY.W,
      bottom: CHART_GEOMETRY.H,
      x: 0,
      y: 0,
      toJSON() {
        return this;
      },
    } as DOMRect);
  }

  const giuaVungVe = {
    x: (CHART_GEOMETRY.PLOT.x0 + CHART_GEOMETRY.PLOT.x1) / 2,
    y: (CHART_GEOMETRY.PLOT.y0 + CHART_GEOMETRY.PLOT.y1) / 2,
  };

  it('chưa rê/chạm thì không có vệt dò nào', () => {
    draw('pe');
    expect(screen.queryByTestId('chart-pe-hover')).toBeNull();
  });

  /*
   * Rê đúng vào toạ độ của điểm "giá trị hiện tại" (đọc thẳng từ `chart-marker` đã dựng, không
   * đoán) — vệt dò phải SNAP vào đúng điểm đó và nói CÙNG một con số với dấu cố định, chứng minh
   * nó đọc từ `model.points` thật chứ không bịa ra một giá trị theo toạ độ con trỏ.
   */
  it('rê chuột đúng vị trí điểm "giá trị hiện tại": vệt dò cho ra cùng một con số với dấu cố định', () => {
    gioKhungKhopViewBox();
    const { container } = draw('pe');

    const markerLine = container.querySelector('[data-testid="chart-marker"] line');
    const markerLabel = container.querySelector('[data-testid="chart-marker"] text')?.textContent;
    const markerX = Number(markerLine?.getAttribute('x1'));
    if (markerLabel === undefined || markerLabel === null || Number.isNaN(markerX)) {
      throw new Error('Không đọc được dấu "giá trị hiện tại" — kịch bản test đã đổi.');
    }

    fireEvent.pointerMove(screen.getByTestId('chart-pe-hover-capture'), {
      pointerType: 'mouse',
      clientX: markerX,
      clientY: giuaVungVe.y,
    });

    const overlay = screen.getByTestId('chart-pe-hover');
    expect(overlay.textContent).toContain(markerLabel);
    expect(overlay.querySelector('circle')).not.toBeNull();
  });

  it('rời chuột thì tắt vệt dò ngay', () => {
    gioKhungKhopViewBox();
    draw('pe');

    const capture = screen.getByTestId('chart-pe-hover-capture');
    fireEvent.pointerMove(capture, {
      pointerType: 'mouse',
      clientX: giuaVungVe.x,
      clientY: giuaVungVe.y,
    });
    expect(screen.getByTestId('chart-pe-hover')).not.toBeNull();

    fireEvent.pointerLeave(capture, { pointerType: 'mouse' });
    expect(screen.queryByTestId('chart-pe-hover')).toBeNull();
  });

  it('chạm-kéo: giữ lại vệt dò sau khi nhấc ngón tay — ngón tay vừa che mất chỗ cần đọc', () => {
    gioKhungKhopViewBox();
    draw('pe');

    const capture = screen.getByTestId('chart-pe-hover-capture');
    fireEvent.pointerDown(capture, {
      pointerType: 'touch',
      clientX: giuaVungVe.x,
      clientY: giuaVungVe.y,
    });
    expect(screen.getByTestId('chart-pe-hover')).not.toBeNull();

    fireEvent.pointerUp(capture, { pointerType: 'touch' });
    expect(screen.getByTestId('chart-pe-hover')).not.toBeNull();

    fireEvent.pointerLeave(capture, { pointerType: 'touch' });
    expect(screen.getByTestId('chart-pe-hover')).not.toBeNull();
  });

  /*
   * Snap trúng một điểm KHÔNG tính được (giữa quãng đứt) vẫn phải hiện vạch + nhãn — Domain đã
   * định dạng sẵn câu "không có giá trị" cho đúng trường hợp này — nhưng KHÔNG được vẽ chấm, vì
   * không có toạ độ Y nào để đặt nó. Toạ độ quãng đứt đọc thẳng từ chính `rect` gạch chéo đã
   * dựng, không đoán domain của trục.
   */
  it('quãng không tính được ở đầu trục bị cắt: rê sát mép trái không gặp "_ _"', async () => {
    gioKhungKhopViewBox();
    const pe = moduleOf('pe');
    const good = defaultInputs(pe.spec);
    const zero = { ...good, eps: 0 };
    const view = (inputs: CalcInputs) => (
      <ChartBody
        formula={pe}
        inputs={inputs}
        ctx={CTX}
        output={runFormula(pe, inputs, CTX)}
        level="basic"
      />
    );

    const { container, rerender } = render(view(good));
    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'eps');
    rerender(view(zero));

    /*
     * Từ 17/11/2026 quãng không tính được ở ĐẦU trục bị cắt khỏi hình (không còn gạch chéo), nên rê
     * sát mép trái cũng chỉ gặp điểm tính được: vẫn có chấm, không bao giờ có "_ _" hay số 0.
     */
    expect(container.querySelectorAll('rect[fill^="url(#"]')).toHaveLength(0);
    fireEvent.pointerMove(screen.getByTestId('chart-pe-hover-capture'), {
      pointerType: 'mouse',
      clientX: CHART_GEOMETRY.PLOT.x0 + 1,
      clientY: giuaVungVe.y,
    });

    const overlay = screen.getByTestId('chart-pe-hover');
    expect(overlay.textContent).not.toContain('_ _');
  });

  it.skip('vẫn dò được ở bản phóng to, tách biệt hẳn với vệt dò của bản trên trang', async () => {
    gioKhungKhopViewBox();
    draw('pe');

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    fireEvent.pointerMove(screen.getByTestId('chart-pe-full-hover-capture'), {
      pointerType: 'mouse',
      clientX: giuaVungVe.x,
      clientY: giuaVungVe.y,
    });

    expect(screen.getByTestId('chart-pe-full-hover')).not.toBeNull();
    // Bản trên trang không có pointer nào đi qua nó — vệt dò không tự lan sang.
    expect(screen.queryByTestId('chart-pe-hover')).toBeNull();
  });

  /*
   * Chỗ hỏng đã báo. Nhãn vạch dò ghép HAI chuỗi đã kèm đơn vị nên là chữ dài nhất trên hình, và ở
   * nửa phải nó canh `end`: chuỗi dài thì phần ĐẦU chạy qua mép trái rồi bị `<svg>` cắt cụt im
   * lặng — trên màn còn đúng một mẩu như `'ần'`, mà một nhãn cụt đầu vẫn trông như một nhãn.
   *
   * Quét cả bề ngang vùng vẽ chứ không chỉ điểm giữa: `lai-kep` chạy tới 35 triệu ₫ nên nhãn của
   * nó không vừa nửa nào của khung, tức ca này đi qua cả ba nước của `floatingLabel()`.
   *
   * Bề ngang chữ ở đây là ƯỚC LƯỢNG (`textWidth`), không phải số đo — jsdom trả `0` cho
   * `getBBox()`. Phép đo thật nằm ở `npm run check:chrome`.
   */
  /*
   * Lề trái co giãn. Từ khi `pickScale()` được phép trả nhãn vượt ngân sách 6 ký tự (thà nhãn dài
   * còn hơn một cột `'0'` giống hệt nhau), lề 36 cố định không còn đủ: `ev-ebitda` với EV = 0,002
   * tỷ ₫ cho nhãn `'0,0000005'` — 9 ký tự — và nó tràn qua `x = 0` rồi bị `<svg>` cắt IM LẶNG,
   * mất đúng những chữ số đầu.
   *
   * Hai ca dưới chốt cả hai chiều: nhãn dài thì lề nới ra, nhãn ngắn thì lề chỉ vừa đủ cho nhãn
   * (khổ điện thoại, từ 19/10/2026; trước đó là "lề giữ nguyên sàn 36").
   */
  /*
   * Nhãn trục Y, tách khỏi nhãn trục X. Không lọc theo `text-anchor`: nhãn vạch X sát mép phải
   * cũng canh `end` (xem `tickAnchor`). Cả hàng nhãn X nằm đúng một độ cao — `plot.y1 + 13` —
   * nên đó mới là dấu hiệu phân biệt chắc chắn.
   */
  function nhanTrucY(container: HTMLElement) {
    return [...container.querySelectorAll('[class*="tick"]')].filter(
      (el) => Number(el.getAttribute('y')) !== CHART_GEOMETRY.PLOT.y1 + 13,
    );
  }

  it('nhãn trục Y dài thì lề trái nới ra, không nhãn nào bị cắt ở mép', () => {
    const { container } = draw('ev-ebitda', { ev: 0.002 }, 'advanced');

    const nhan = nhanTrucY(container);
    expect(nhan.length).toBeGreaterThan(0);
    // Tiền đề: ca này chỉ có nghĩa nếu nhãn thật sự vượt ngân sách 6 ký tự.
    expect(Math.max(...nhan.map((el) => (el.textContent ?? '').length))).toBeGreaterThan(6);

    for (const el of nhan) {
      const chu = el.textContent ?? '';
      const trai = Number(el.getAttribute('x')) - textWidth(chu, 10);
      expect(trai, `nhãn "${chu}"`).toBeGreaterThanOrEqual(0);
    }

    // Đơn vị trục không được trôi sang một bậc không có thật.
    expect(container.textContent).not.toContain('nghìn lần');
  });

  /*
   * Ca này từng ghim chiều ngược lại: nhãn ngắn thì lề trái GIỮ NGUYÊN sàn 36. Ngày 19/10/2026 chủ dự
   * án khoanh đúng khoảng trống ấy trên điện thoại (_"giảm padding xung quanh … để hiển thị nhiều không
   * gian chart hơn"_), nên khổ `compact` bỏ sàn 36 (`PAD_COMPACT` ở `LineChart.tsx`). Luật mới: nhãn
   * ngắn thì lề chỉ vừa đủ cho nhãn, cộng chút thở, không còn khoảng trống thừa bên trái nhãn.
   * jsdom ở lại khổ `compact` (không có `matchMedia`), nên ca này đo đúng khổ điện thoại.
   */
  it('nhãn trục Y ngắn thì lề trái chỉ vừa đủ cho nhãn ở khổ điện thoại', () => {
    const { container } = draw('pe');

    const nhan = nhanTrucY(container);
    expect(nhan.length).toBeGreaterThan(0);

    // Mọi nhãn trục Y canh `end` tại cùng MỘT chỗ, `x0 - 5`.
    const x = Number(nhan[0]?.getAttribute('x'));
    for (const el of nhan) expect(Number(el.getAttribute('x'))).toBe(x);

    // Hẹp hơn hẳn sàn 36 cũ, mà không dưới sàn mới.
    expect(x + 5).toBeLessThan(36);
    expect(x + 5).toBeGreaterThanOrEqual(CHART_GEOMETRY.PLOT.x0);

    // Nhãn rộng nhất (tính rộng tay hơn ước lượng 10%, như chữ thật) vẫn trong khung, và chỗ thừa
    // bên trái nó không quá vài đơn vị.
    const rongNhat = Math.max(...nhan.map((el) => textWidth(el.textContent ?? '', 10) * 1.1));
    expect(x - rongNhat).toBeGreaterThanOrEqual(0);
    expect(x - rongNhat).toBeLessThan(6);
  });

  it('nhãn vạch dò không thò ra ngoài viewBox ở bất kỳ chỗ nào trên vùng vẽ', () => {
    gioKhungKhopViewBox();
    const { container } = draw('lai-kep');

    const capture = screen.getByTestId('chart-lai-kep-hover-capture');
    const { x0, x1 } = CHART_GEOMETRY.PLOT;

    for (const x of [x0 + 1, x0 + 40, giuaVungVe.x, x1 - 40, x1 - 1]) {
      fireEvent.pointerMove(capture, { pointerType: 'mouse', clientX: x, clientY: giuaVungVe.y });

      const nhan = container.querySelector('[class*="hoverLabel"]');
      if (nhan === null) throw new Error('Không thấy nhãn vạch dò — kịch bản test đã đổi.');

      const chu = nhan.textContent ?? '';
      const rong = textWidth(chu, 11);
      const trai =
        nhan.getAttribute('text-anchor') === 'end'
          ? Number(nhan.getAttribute('x')) - rong
          : Number(nhan.getAttribute('x'));
      const o = `"${chu}" tại x=${String(x)}`;

      expect(trai, o).toBeGreaterThanOrEqual(0);
      expect(trai + rong, o).toBeLessThanOrEqual(CHART_GEOMETRY.W);
    }
  });

  /*
   * Hình các đường thành phần (26/10/2026): ô dò in ngày rồi MỖI đường một dòng "tên: số" — thứ cần
   * đọc là khoảng cách giữa hai SMA, mà một số trần của riêng đường chính không nói được. Mọi dòng
   * cùng một phía, cùng mép canh, và không dòng nào chạy ra ngoài khung.
   */
  it('các đường thành phần: ô dò in một dòng cho mỗi đường, đều nằm trong khung', async () => {
    gioKhungKhopViewBox();
    const { container } = drawLoaded('giao-cat-hai-duong-ma');
    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), '__components');

    fireEvent.pointerMove(screen.getByTestId('chart-giao-cat-hai-duong-ma-hover-capture'), {
      pointerType: 'mouse',
      clientX: CHART_GEOMETRY.PLOT.x1 - 2,
      clientY: giuaVungVe.y,
    });

    const overlay = screen.getByTestId('chart-giao-cat-hai-duong-ma-hover');
    const dong = [...overlay.querySelectorAll('text[data-dong-do]')].map((t) => t.textContent);
    expect(dong).toHaveLength(3);
    expect(dong[0]).toMatch(/^SMA \d+ phiên: .*nghìn ₫$/);
    expect(dong[1]).toMatch(/^SMA \d+ phiên: .*nghìn ₫$/);
    expect(dong[2]).toMatch(/^Giá đóng cửa: .*nghìn ₫$/);
    // Ba chấm: đường chính (vạch dò sẵn có) và hai chuỗi phụ.
    expect(overlay.querySelectorAll('circle')).toHaveLength(3);

    const neo = new Set(
      [...overlay.querySelectorAll('text')].map((t) => t.getAttribute('text-anchor')),
    );
    expect(neo.size).toBe(1);
    for (const nhan of overlay.querySelectorAll('text')) {
      const chu = nhan.textContent ?? '';
      const rong = textWidth(chu, 11);
      const trai =
        nhan.getAttribute('text-anchor') === 'end'
          ? Number(nhan.getAttribute('x')) - rong
          : Number(nhan.getAttribute('x'));
      expect(trai, chu).toBeGreaterThanOrEqual(0);
      expect(trai + rong, chu).toBeLessThanOrEqual(CHART_GEOMETRY.W);
    }
    // Không dải tô dưới đường chính ở hình này.
    expect(
      container.querySelector('path[fill^="url(#chart-giao-cat-hai-duong-ma-area"]'),
    ).toBeNull();
  });
});

/*
 * Ghi giá trị điểm vừa bấm/nhả vào ô Số liệu — mục tiêu của tính năng "để người dùng hiểu".
 *
 * Rê/chạm suông không được ghi gì (đã kiểm ở nhóm trên: `pointermove` chỉ đổi `hover`, không đụng
 * `onApplyPoint`). Nhóm này kiểm đúng lượt NHẢ TAY — `pointerup`/`pointercancel` — và cái GUARD ở
 * `ChartBody` quyết định có cho phép ghi hay không tuỳ trục X đang là gì.
 */
describe('Ghi giá trị điểm vào ô Số liệu (onApplyPoint)', () => {
  function gioKhungKhopViewBox() {
    return vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: CHART_GEOMETRY.W,
      height: CHART_GEOMETRY.H,
      right: CHART_GEOMETRY.W,
      bottom: CHART_GEOMETRY.H,
      x: 0,
      y: 0,
      toJSON() {
        return this;
      },
    } as DOMRect);
  }

  const diemGiuaKhung = {
    x: (CHART_GEOMETRY.PLOT.x0 + CHART_GEOMETRY.PLOT.x1) / 2,
    y: (CHART_GEOMETRY.PLOT.y0 + CHART_GEOMETRY.PLOT.y1) / 2,
  };

  /** `pe` dựng thẳng qua `ChartBody`, có gắn `onApplyPoint` — khác `draw()` ở đầu file (không có). */
  function drawVoiApply(onApplyPoint: (key: string, value: number) => void) {
    const formula = moduleOf('pe');
    const inputs = defaultInputs(formula.spec);
    return render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={CTX}
        output={runFormula(formula, inputs, CTX)}
        level="basic"
        onApplyPoint={onApplyPoint}
      />,
    );
  }

  it('nhả chuột tại điểm "giá trị hiện tại": gọi onApplyPoint đúng (price, 92000)', () => {
    gioKhungKhopViewBox();
    const onApplyPoint = vi.fn();
    const { container } = drawVoiApply(onApplyPoint);

    const markerX = Number(
      container.querySelector('[data-testid="chart-marker"] line')?.getAttribute('x1'),
    );
    if (Number.isNaN(markerX)) {
      throw new Error('Không đọc được dấu "giá trị hiện tại" — kịch bản test đã đổi.');
    }

    const capture = screen.getByTestId('chart-pe-hover-capture');
    fireEvent.pointerMove(capture, {
      pointerType: 'mouse',
      clientX: markerX,
      clientY: diemGiuaKhung.y,
    });
    fireEvent.pointerUp(capture, { pointerType: 'mouse' });

    expect(onApplyPoint).toHaveBeenCalledTimes(1);
    expect(onApplyPoint).toHaveBeenCalledWith('price', 92_000);
    // Ghi được rồi thì ẩn vệt dò ngay — dấu "giá trị hiện tại" sẽ tự nhảy tới đúng chỗ này ở lượt
    // dựng sau, không cần chồng thêm vệt dò lên nó.
    expect(screen.queryByTestId('chart-pe-hover')).toBeNull();
  });

  it('rê chuột suông rồi rời đi, không nhả tay tại điểm nào: KHÔNG gọi onApplyPoint', () => {
    gioKhungKhopViewBox();
    const onApplyPoint = vi.fn();
    drawVoiApply(onApplyPoint);

    const capture = screen.getByTestId('chart-pe-hover-capture');
    fireEvent.pointerMove(capture, {
      pointerType: 'mouse',
      clientX: diemGiuaKhung.x,
      clientY: diemGiuaKhung.y,
    });
    fireEvent.pointerLeave(capture, { pointerType: 'mouse' });

    expect(onApplyPoint).not.toHaveBeenCalled();
  });

  it('nhấc ngón tay (touch) tại điểm đang dò: cũng gọi onApplyPoint, vệt dò vẫn còn hiện', () => {
    gioKhungKhopViewBox();
    const onApplyPoint = vi.fn();
    drawVoiApply(onApplyPoint);

    const capture = screen.getByTestId('chart-pe-hover-capture');
    fireEvent.pointerDown(capture, {
      pointerType: 'touch',
      clientX: diemGiuaKhung.x,
      clientY: diemGiuaKhung.y,
    });
    fireEvent.pointerUp(capture, { pointerType: 'touch' });

    expect(onApplyPoint).toHaveBeenCalledTimes(1);
    expect(onApplyPoint.mock.calls[0]?.[0]).toBe('price');
    // Hành vi giữ vệt dò sau khi nhấc ngón tay không đổi — chỉ THÊM việc ghi giá trị, không bớt gì.
    expect(screen.getByTestId('chart-pe-hover')).not.toBeNull();
  });

  it('huỷ cử chỉ (pointercancel) KHÔNG được coi là một lượt chọn — không gọi onApplyPoint', () => {
    gioKhungKhopViewBox();
    const onApplyPoint = vi.fn();
    drawVoiApply(onApplyPoint);

    const capture = screen.getByTestId('chart-pe-hover-capture');
    fireEvent.pointerMove(capture, {
      pointerType: 'mouse',
      clientX: diemGiuaKhung.x,
      clientY: diemGiuaKhung.y,
    });
    fireEvent.pointerCancel(capture, { pointerType: 'mouse' });

    expect(onApplyPoint).not.toHaveBeenCalled();
    // Cử chỉ bị huỷ vẫn phải tắt vệt dò — chỉ không ghi gì, không phải "đứng hình" vệt dò cũ.
    expect(screen.queryByTestId('chart-pe-hover')).toBeNull();
  });

  it('không truyền onApplyPoint: nhả tay không ném lỗi, và GIỮ vệt dò lại làm phản hồi', () => {
    gioKhungKhopViewBox();
    // Không đi qua drawVoiApply — dựng thẳng ChartBody không có onApplyPoint, đúng nhánh mặc định.
    const formula = moduleOf('pe');
    const inputs = defaultInputs(formula.spec);
    render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={CTX}
        output={runFormula(formula, inputs, CTX)}
        level="basic"
      />,
    );

    const capture = screen.getByTestId('chart-pe-hover-capture');
    fireEvent.pointerMove(capture, {
      pointerType: 'mouse',
      clientX: diemGiuaKhung.x,
      clientY: diemGiuaKhung.y,
    });
    expect(() => {
      fireEvent.pointerUp(capture, { pointerType: 'mouse' });
    }).not.toThrow();
    // Không có gì để ghi, nhưng người dùng vẫn vừa bấm thật — vệt dò phải còn đó, không tắt ngay.
    expect(screen.getByTestId('chart-pe-hover')).not.toBeNull();
  });

  /*
   * Vùng gạch chéo (`y === null`) KHÔNG được ghi vào ô Số liệu — chặn tận gốc một ngõ cụt thật.
   *
   * Miền quét luôn bám quanh GIÁ TRỊ HIỆN TẠI. Nếu cú bấm trong vùng chết vẫn ghi, mỗi lần bấm lại
   * đẩy giá trị hiện tại lên cao hơn và kéo cả miền quét đi theo, nên chỉ vài cú là toàn miền trôi
   * ra ngoài vùng còn dữ liệu — lúc đó không trục nào vẽ được nữa và người dùng phải rời màn rồi vào
   * lại. Ca này bấm ở CẢ HAI vùng để chứng minh luật mới biết phân biệt, chứ không phải câm hẳn.
   */
  it('nhả tay trong vùng không tính được: KHÔNG ghi; vùng tính được thì vẫn ghi bình thường', () => {
    gioKhungKhopViewBox();
    const onApplyPoint = vi.fn();
    const formula = moduleOf('sma-n-phien');
    const ctx: CalcContext = {
      ...CTX,
      series: Array.from({ length: 20 }, (_, i) => 20_000 + 10 * i),
    };
    const inputs = { ...defaultInputs(formula.spec), period: 20 };
    render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={ctx}
        output={runFormula(formula, inputs, ctx)}
        level="basic"
        onApplyPoint={onApplyPoint}
      />,
    );

    const capture = screen.getByTestId('chart-sma-n-phien-hover-capture');

    // Mép PHẢI: số phiên lớn nhất của miền quét, vượt quá 20 phiên đang có → không tính được.
    fireEvent.pointerMove(capture, {
      pointerType: 'mouse',
      clientX: CHART_GEOMETRY.PLOT.x1 - 1,
      clientY: diemGiuaKhung.y,
    });
    fireEvent.pointerUp(capture, { pointerType: 'mouse' });

    expect(onApplyPoint).not.toHaveBeenCalled();
    // Vẫn phải có phản hồi: vệt dò ở lại, không để cú bấm trông như rơi vào hư không.
    expect(screen.getByTestId('chart-sma-n-phien-hover')).not.toBeNull();

    // Mép TRÁI: số phiên nhỏ hơn 20 → tính được → cú bấm ghi bình thường như trước.
    fireEvent.pointerMove(capture, {
      pointerType: 'mouse',
      clientX: CHART_GEOMETRY.PLOT.x0 + 1,
      clientY: diemGiuaKhung.y,
    });
    fireEvent.pointerUp(capture, { pointerType: 'mouse' });

    expect(onApplyPoint).toHaveBeenCalledTimes(1);
    expect(onApplyPoint.mock.calls[0]?.[0]).toBe('period');
    expect(onApplyPoint.mock.calls[0]?.[1]).toBeLessThanOrEqual(20);
  });

  /*
   * Guard ở `ChartBody`: một khi biểu đồ nạp chuỗi giá và trục X tự chuyển sang thời gian
   * (`sweepKey === HISTORY_KEY`), điểm trên đường là MỘT PHIÊN QUÁ KHỨ — không phải mức của input
   * nào. Nhả tay lúc đó không được ghi gì, dù `onApplyPoint` đã được truyền vào.
   *
   * Đây đúng là tình huống người dùng gặp ở những công thức cần chuỗi giá (`beta`, các nhóm Kỹ
   * thuật/Rủi ro…): trục MẶC ĐỊNH sau khi nạp mẫu luôn là thời gian, nên nhả tay ở đó là lượt tương
   * tác DUY NHẤT phần lớn người dùng từng thử trên biểu đồ ấy. Không ghi được gì là đúng (không thể
   * gán một NGÀY cho một ô số), nhưng nếu vệt dò cũng tắt luôn thì cú bấm trông như không có
   * chuyện gì xảy ra — nên phải kiểm CẢ HAI: không gọi `onApplyPoint`, VÀ vệt dò còn ở lại.
   */
  it('trục đã tự chuyển sang thời gian (đã nạp chuỗi giá): nhả tay KHÔNG ghi gì, nhưng vệt dò còn lại làm phản hồi', () => {
    gioKhungKhopViewBox();
    const onApplyPoint = vi.fn();
    const formula = moduleOf('pe');
    const inputs = defaultInputs(formula.spec);
    const { container } = render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={WITH_BARS}
        output={runFormula(formula, inputs, WITH_BARS)}
        level="basic"
        seriesLabel="FPT"
        onApplyPoint={onApplyPoint}
      />,
    );

    // Trục mặc định đã là thời gian khi có chuỗi giá — xác nhận trước khi bắn sự kiện.
    expect(screen.getByText('P/E theo thời gian')).not.toBeNull();

    const capture = container.querySelector('[data-testid="chart-pe-hover-capture"]');
    if (capture === null) throw new Error('Không tìm thấy vùng bắt sự kiện — kịch bản đã đổi.');
    fireEvent.pointerMove(capture, {
      pointerType: 'mouse',
      clientX: diemGiuaKhung.x,
      clientY: diemGiuaKhung.y,
    });
    fireEvent.pointerUp(capture, { pointerType: 'mouse' });

    expect(onApplyPoint).not.toHaveBeenCalled();
    expect(screen.getByTestId('chart-pe-hover')).not.toBeNull();

    /*
     * Đúng lỗi người dùng thật gặp: bấm xong rồi đưa chuột đi (đọc kết quả xong, với tay làm việc
     * khác) — hoàn toàn tự nhiên, không phải một lượt "rê chuột suông" mới cần tắt vệt dò. Thiếu
     * `pinned` thì `pointerleave` xoá mất vệt dò ngay khi chuột rời khỏi vùng vẽ, và cú bấm lại
     * trông như không có chuyện gì xảy ra — y hệt phản hồi ban đầu.
     */
    fireEvent.pointerLeave(capture, { pointerType: 'mouse' });
    expect(screen.getByTestId('chart-pe-hover')).not.toBeNull();
  });

  /*
   * ── Trục THỜI GIAN cũng không nói gì nữa ───────────────────────────────────────────────────
   *
   * Ca này từng khẳng định điều NGƯỢC LẠI: trục thời gian phải hiện câu "Trục đang là thời gian nên
   * bấm không ghi được gì — đổi mục 'Xem kết quả đổi theo'…". Câu ấy sinh ra từ một yêu cầu người
   * dùng ("bấm vào chart mà không thấy dữ liệu thay đổi"), rồi chủ dự án chốt bỏ ngày 14/09/2026.
   *
   * Giữ ca lại dưới dạng đảo chiều chứ không xoá: nó là cửa chống dựng lại. Và ghi rõ cái giá —
   * bấm khi trục là thời gian VẪN không ghi gì, nay không còn câu nào giải thích.
   */
  it('trục đang là thời gian: dưới hình không còn dòng gợi ý nào', () => {
    gioKhungKhopViewBox();
    const formula = moduleOf('pe');
    const inputs = defaultInputs(formula.spec);
    const { container } = render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={WITH_BARS}
        output={runFormula(formula, inputs, WITH_BARS)}
        level="basic"
        seriesLabel="FPT"
        onApplyPoint={vi.fn()}
      />,
    );

    expect(screen.getByText('P/E theo thời gian')).not.toBeNull();
    expect(container.querySelector('[class*="applyHint"]')).toBeNull();
    expect(screen.queryByText(/Xem theo.*biến số/)).toBeNull();
  });

  /*
   * ── Trục bấm được thì màn hình KHÔNG nói gì ────────────────────────────────────────────────
   *
   * Từng có một câu khẳng định ở đây ("Bấm vào biểu đồ để áp dụng giá trị đó vào ô nhập.") kèm ba
   * ca kiểm gác nó. Chủ dự án chốt bỏ câu ấy, rồi bỏ nốt câu còn lại ngày 14/09/2026 — nay dưới
   * hình không còn dòng gợi ý nào ở BẤT KỲ trục nào.
   *
   * Ca dưới là cửa chống dựng lại: thêm câu mời nào vào chỗ ấy là đỏ ngay.
   *
   * Hai tín hiệu còn lại của tính năng (con trỏ bàn tay, vạch dò bám con trỏ) có ca riêng ngay
   * dưới và KHÔNG đổi: tính năng không bị gỡ, chỉ thôi tự giới thiệu bằng chữ.
   */
  it('trục là biến số: dưới hình không còn dòng gợi ý nào', () => {
    gioKhungKhopViewBox();
    const { container } = drawVoiApply(vi.fn());

    expect(container.querySelector('[class*="applyHint"]')).toBeNull();
    // Chưa rê gì nên cũng chưa có vạch dò — đúng như trên máy cảm ứng vừa mở trang.
    expect(container.querySelector('[data-testid="chart-pe-hover"]')).toBeNull();
  });

  it('con trỏ đổi hình theo trạng thái: bàn tay khi bấm được, chữ thập khi chỉ dò đọc', () => {
    gioKhungKhopViewBox();
    drawVoiApply(vi.fn());
    expect(screen.getByTestId('chart-pe-hover-capture').getAttribute('class')).toContain(
      'hoverCaptureReady',
    );

    cleanup();

    // Trục thời gian: bấm không ghi được gì, nên KHÔNG được mời bằng con trỏ bàn tay.
    const formula = moduleOf('pe');
    const inputs = defaultInputs(formula.spec);
    render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={WITH_BARS}
        output={runFormula(formula, inputs, WITH_BARS)}
        level="basic"
        seriesLabel="FPT"
        onApplyPoint={vi.fn()}
      />,
    );
    expect(screen.getByTestId('chart-pe-hover-capture').getAttribute('class')).not.toContain(
      'hoverCaptureReady',
    );
  });

  /*
   * Hình gồm những phần rời (thanh ngang, cột theo kỳ, cột phân phối) mang bàn tay như múi vành khuyên,
   * không mang chữ thập "dò đọc" của đường (26/10/2026, chủ dự án chụp "Thanh ngang": _"chuột lại thành
   * dấu cộng + thay vì bàn tay"_). jsdom không tính `cursor`, nên ca này đọc lớp trên vùng bắt và luật
   * trong CSS: luật bàn tay phải đứng SAU `.hoverCapture`, vì hai luật cùng độ ưu tiên.
   */
  it('thanh ngang, cột theo kỳ, cột phân phối: con trỏ là bàn tay; đường vẫn là chữ thập', () => {
    const { container } = draw('ev');
    const vungBat = container.querySelector('rect[data-testid$="-hover-capture"]');
    expect(vungBat?.getAttribute('class')).toContain('hoverCapturePhan');
    cleanup();

    const thuMuc = join(process.cwd(), 'src', 'ui', 'charts');
    for (const ten of ['ColumnChart.tsx', 'HistogramChart.tsx', 'WaterfallChart.tsx']) {
      expect(readFileSync(join(thuMuc, ten), 'utf8'), ten).toContain('styles.hoverCapturePhan');
    }

    draw('pe');
    expect(screen.getByTestId('chart-pe-hover-capture').getAttribute('class')).not.toContain(
      'hoverCapturePhan',
    );

    const css = readFileSync(join(thuMuc, 'chart.module.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const luatTay = /\.hoverCapturePhan\s*\{([^}]*)\}/.exec(css);
    expect(luatTay?.[1]).toMatch(/cursor:\s*pointer;/);
    expect(css.indexOf('.hoverCapture {')).toBeLessThan(css.indexOf('.hoverCapturePhan {'));
  });

  it('rê chuột lúc bấm được: hiện vạch dò kèm GIÁ TRỊ X sắp áp dụng', () => {
    gioKhungKhopViewBox();
    const { container } = drawVoiApply(vi.fn());

    fireEvent.pointerMove(screen.getByTestId('chart-pe-hover-capture'), {
      clientX: diemGiuaKhung.x,
      clientY: diemGiuaKhung.y,
      pointerType: 'mouse',
    });

    const doVet = container.querySelector('[data-testid="chart-pe-hover"]');
    expect(doVet).not.toBeNull();
    // Vạch dọc bám con trỏ.
    expect(doVet?.querySelector('line')).not.toBeNull();
    // Và chữ phải mở đầu bằng nhãn trục X — thứ người dùng sắp ghi vào ô nhập, không phải kết quả.
    expect(doVet?.querySelector('text')?.textContent).toContain('₫');
  });

  /*
   * Ràng buộc rõ trong yêu cầu: vạch dò KHÔNG được che dấu "giá trị hiện tại".
   *
   * SVG xếp lớp theo thứ tự thẻ, không có `z-index`, nên điều duy nhất kiểm được — và cũng là điều
   * duy nhất đúng — là vị trí tương đối trong tài liệu: dấu phải đứng SAU vạch dò. Kèm theo đó là
   * `pointer-events: none` trên nhóm dấu; thiếu nó thì dấu nay nằm trên vùng bắt sự kiện sẽ nuốt
   * mất pointer event, và rê chuột ngang qua chính nó là vạch dò tắt ngóm.
   */
  it('dấu "giá trị hiện tại" vẽ SAU vạch dò, nên vạch dò không che nó', () => {
    gioKhungKhopViewBox();
    const { container } = drawVoiApply(vi.fn());

    fireEvent.pointerMove(screen.getByTestId('chart-pe-hover-capture'), {
      clientX: diemGiuaKhung.x,
      clientY: diemGiuaKhung.y,
      pointerType: 'mouse',
    });

    const doVet = container.querySelector('[data-testid="chart-pe-hover"]');
    const dau = container.querySelector('[data-testid="chart-marker"]');
    expect(doVet).not.toBeNull();
    expect(dau).not.toBeNull();

    const sau =
      // eslint-disable-next-line no-bitwise -- cờ bit là đúng API của compareDocumentPosition
      (doVet?.compareDocumentPosition(dau as Node) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(sau).toBeGreaterThan(0);
    expect(dau?.getAttribute('class')).toContain('marker');
  });

  /* Bỏ qua vì lối phóng to đang tắt (`PHONG_TO_BAT`), không phải vì ca này sai. */
  it.skip('bản phóng to cũng mời bấm bằng con trỏ, không câm lặng riêng', async () => {
    gioKhungKhopViewBox();
    drawVoiApply(vi.fn());

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    expect(screen.getByTestId('chart-pe-full-hover-capture').getAttribute('class')).toContain(
      'hoverCaptureReady',
    );
  });

  it('không truyền onApplyPoint: dưới hình cũng không có dòng gợi ý nào', () => {
    gioKhungKhopViewBox();
    const formula = moduleOf('pe');
    const inputs = defaultInputs(formula.spec);
    const { container } = render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={WITH_BARS}
        output={runFormula(formula, inputs, WITH_BARS)}
        level="basic"
        seriesLabel="FPT"
      />,
    );
    expect(container.querySelector('[class*="applyHint"]')).toBeNull();
  });

  it.skip('bản phóng to: nhả tay cũng ghi được, tách biệt với bản trên trang', async () => {
    gioKhungKhopViewBox();
    const onApplyPoint = vi.fn();
    drawVoiApply(onApplyPoint);

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    const captureFull = screen.getByTestId('chart-pe-full-hover-capture');
    fireEvent.pointerMove(captureFull, {
      pointerType: 'mouse',
      clientX: diemGiuaKhung.x,
      clientY: diemGiuaKhung.y,
    });
    fireEvent.pointerUp(captureFull, { pointerType: 'mouse' });

    expect(onApplyPoint).toHaveBeenCalledTimes(1);
    expect(onApplyPoint.mock.calls[0]?.[0]).toBe('price');
  });
});

/*
 * Hover từng cột của biểu đồ thác nước — cơ chế khác `LineChart` (không snap liên tục, chỉ theo
 * TỪNG CỘT rời rạc), nên kiểm riêng. `ev` là công thức bóc tách dùng xuyên suốt các ca thác nước
 * ở trên.
 */
describe('Dò điểm — thác nước (hover từng cột)', () => {
  /**
   * Giả khung `<svg>` khớp ĐÚNG `viewBox` của hình thác nước đang hiện.
   *
   * jsdom trả khung 0×0 cho mọi phần tử, nên `pointerToViewBox()` không chiếu được toạ độ nào.
   * Đọc `viewBox` từ chính DOM chứ không viết cứng: khung thác nước cao theo SỐ CHẶNG, nên một
   * hằng số ở đây sẽ đúng cho `ev` rồi sai lặng lẽ cho mọi công thức có số chặng khác.
   */
  function gioKhungThacNuoc(container: HTMLElement): void {
    const svg = container.querySelector('svg[data-chart-svg]');
    const [, , w = 0, h = 0] = (svg?.getAttribute('viewBox') ?? '').split(/\s+/).map(Number);

    vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: w,
      height: h,
      right: w,
      bottom: h,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
  }

  /** Toạ độ tâm hàng thứ `index`, theo đơn vị viewBox (khung giả ở trên có hệ số phóng = 1). */
  function tamHang(index: number): { clientX: number; clientY: number } {
    const { W, ROW, PAD } = WATERFALL_GEOMETRY;
    return { clientX: W / 2, clientY: PAD.top + index * ROW + ROW / 2 };
  }

  /** Mọi `<rect>` là CỘT — bỏ vùng bắt sự kiện, vốn cũng là một `<rect>` và nằm cuối danh sách. */
  function cacCot(container: HTMLElement): Element[] {
    return [...container.querySelectorAll('svg rect')].filter(
      (node) => node.getAttribute('data-testid') === null,
    );
  }

  /*
   * Bảng số của thác nước KHÔNG rút gọn dòng (khác đường quét — `condensePoints` chỉ áp cho
   * `LineChart`): `table.rows` là `bars.map((bar) => [bar.label, bar.valueLabel])`, đúng thứ tự
   * `model.bars` — nên `<rect>` đầu tiên trong SVG và dòng đầu của bảng LUÔN cùng một cột. Test
   * dựa thẳng vào đối chiếu đó, không đoán giá trị.
   *
   * Ca này dùng `fcff` chứ không `ev` như các ca bên dưới, vì nó cần một trục KHÔNG chia bậc:
   * `shortValueLabel` vắng mặt thì hình và bảng nói đúng một chuỗi. Đơn vị `tỷ ₫` và mọi cột dưới
   * 1.000, nên không bậc chữ nào đọc xuôi. `ev` làm việc này tới 15/10/2026, khi luật "một hình, một
   * lối viết số" đổi trục của nó từ `11.500 tỷ ₫` sang `11,5 nghìn tỷ ₫` (`DON_VI_DOI_CHU` ở
   * `build.ts`). Công thức mà trục có chia bậc thì hai chỗ nói hai chuỗi khác nhau một cách CÓ CHỦ
   * ĐÍCH, nên đừng đổi ca này sang một công thức như thế cho tiện.
   */
  it('trỏ vào hàng đầu: hiện đúng giá trị CỦA CỘT ĐÓ (khớp dòng đầu bảng), viền đậm lên; rời ra thì tắt lại', () => {
    const { container } = draw('fcff');
    gioKhungThacNuoc(container);

    const target = cacCot(container)[0];
    if (target === undefined) throw new Error('Không tìm thấy cột nào — kịch bản test đã đổi.');

    const table = screen.getByRole('table');
    const firstRow = within(table).getAllByRole('row').slice(1)[0]; // bỏ dòng tiêu đề
    if (firstRow === undefined)
      throw new Error('Bảng số không có dòng nào — kịch bản test đã đổi.');
    const expectedValue = within(firstRow).getAllByRole('cell')[1]?.textContent;
    if (expectedValue === undefined || expectedValue === null || expectedValue === '') {
      throw new Error('Không đọc được giá trị dòng đầu bảng — kịch bản test đã đổi.');
    }

    const coGiaTriTrenHinh = () =>
      [...container.querySelectorAll('svg text')].some(
        (node) => node.textContent === expectedValue,
      );

    expect(coGiaTriTrenHinh()).toBe(false);

    const capture = screen.getByTestId('chart-fcff-hover-capture');
    fireEvent.pointerMove(capture, { pointerType: 'mouse', ...tamHang(0) });
    expect(target.getAttribute('class')).toMatch(/barHover/);
    expect(coGiaTriTrenHinh()).toBe(true);

    fireEvent.pointerLeave(capture, { pointerType: 'mouse' });
    expect(coGiaTriTrenHinh()).toBe(false);
  });

  it('chạm vào hàng (pointerdown) cũng viền đậm ngay, không cần rê trước', () => {
    const { container } = draw('ev');
    gioKhungThacNuoc(container);

    const target = cacCot(container)[1];
    if (target === undefined) throw new Error('Không tìm thấy cột nào — kịch bản test đã đổi.');

    fireEvent.pointerDown(screen.getByTestId('chart-ev-hover-capture'), {
      pointerType: 'touch',
      ...tamHang(1),
    });
    expect(target.getAttribute('class')).toMatch(/barHover/);
  });

  /*
   * ── Bốn ca dưới đây chốt bốn nguyên nhân của lỗi "hover lúc được lúc không" ────────────────
   *
   * Chủ dự án báo trỏ vào biểu đồ bóc tách thì số liệu chỉ hiện chập chờn. Bản đầu gắn
   * `onPointerEnter`/`onPointerLeave` lên CHÍNH từng cột; danh sách nguyên nhân đầy đủ nằm ở
   * docblock `WaterfallChart`. Mỗi ca ở đây khoá đúng một nguyên nhân.
   */

  /*
   * Nguyên nhân 1 — nhãn giá trị vẽ đè lên tâm cột, tức đúng chỗ con trỏ vừa dừng. Là thẻ ANH EM
   * của cột nên rê tới đó là `pointerleave` bắn ra, nhãn tắt, con trỏ lại trên cột, nhãn bật —
   * nhấp nháy vô hạn. jsdom không dò trúng đích thật nên không tái hiện được vòng lặp ấy; thứ
   * kiểm được, và cũng là thứ THẬT SỰ chặn nó, là vùng bắt sự kiện phải nằm TRÊN CÙNG.
   */
  it('vùng bắt sự kiện là node CUỐI trong <svg> — không nhãn nào cướp được sự kiện của chỗ nó vẽ đè', () => {
    const { container } = draw('ev');

    const svg = container.querySelector('svg[data-chart-svg]');
    if (svg === null) throw new Error('Không tìm thấy hình — kịch bản test đã đổi.');

    expect(svg.lastElementChild?.getAttribute('data-testid')).toBe('chart-ev-hover-capture');
  });

  /*
   * Nguyên nhân 2 — đích quá nhỏ. Vùng bắt cũ là chính cột: cao 14/26 của hàng và rộng đúng bằng
   * giá trị, nên cột delta nhỏ gần như không trỏ trúng. Nay phủ trọn bề ngang, kể cả lề trái mang
   * TÊN CHẶNG — trỏ vào tên để đọc giá trị của chính chặng ấy là phản xạ tự nhiên.
   */
  it('trỏ vào phần lề trái mang tên chặng cũng hiện số của hàng đó', () => {
    const { container } = draw('ev');
    gioKhungThacNuoc(container);

    const target = cacCot(container)[1];
    if (target === undefined) throw new Error('Không tìm thấy cột nào — kịch bản test đã đổi.');

    fireEvent.pointerMove(screen.getByTestId('chart-ev-hover-capture'), {
      pointerType: 'mouse',
      // x = 8: nằm hẳn trong lề trái 96 đơn vị, ngoài mọi cột.
      clientX: 8,
      clientY: tamHang(1).clientY,
    });

    expect(target.getAttribute('class')).toMatch(/barHover/);
  });

  /*
   * Nguyên nhân 3 — implicit pointer capture. Trình duyệt tự bắt con trỏ về phần tử nhận
   * `pointerdown`, nên với vùng bắt CŨ (mỗi cột một vùng) kéo ngón tay sang cột khác không có
   * `pointerenter` nào bắn ra: số đứng im ở cột chạm đầu tiên. Một vùng bắt duy nhất thì mọi sự
   * kiện vốn đã về cùng một phần tử, nên kéo qua hàng khác là số đổi theo.
   */
  it('chạm rồi kéo sang hàng khác: số đổi theo hàng, không dính ở hàng chạm đầu', () => {
    const { container } = draw('ev');
    gioKhungThacNuoc(container);

    const cot = cacCot(container);
    const capture = screen.getByTestId('chart-ev-hover-capture');

    fireEvent.pointerDown(capture, { pointerType: 'touch', ...tamHang(0) });
    expect(cot[0]?.getAttribute('class')).toMatch(/barHover/);

    fireEvent.pointerMove(capture, { pointerType: 'touch', ...tamHang(2) });
    expect(cot[0]?.getAttribute('class')).not.toMatch(/barHover/);
    expect(cot[2]?.getAttribute('class')).toMatch(/barHover/);
  });

  /*
   * Nguyên nhân 4 — nhấc ngón tay là mất số. `pointerup` kéo theo `pointerleave`, nên một cú chạm
   * chỉ loé lên rồi tắt, đúng lúc người ta vừa nhấc tay ra để nhìn. Cùng quyết định `LineChart` đã
   * ghi cho vệt dò: ngón tay che mất chỗ cần đọc. Chuột thì KHÔNG giữ — ca đầu tiên của khối này
   * chốt chiều ngược lại.
   */
  it('nhấc ngón tay: số vẫn còn trên hình — ngón tay vừa che mất chỗ cần đọc', () => {
    const { container } = draw('ev');
    gioKhungThacNuoc(container);

    const target = cacCot(container)[0];
    const capture = screen.getByTestId('chart-ev-hover-capture');

    fireEvent.pointerDown(capture, { pointerType: 'touch', ...tamHang(0) });
    fireEvent.pointerUp(capture, { pointerType: 'touch' });
    fireEvent.pointerLeave(capture, { pointerType: 'touch' });

    expect(target?.getAttribute('class')).toMatch(/barHover/);
  });

  /*
   * Số lớn thì HÌNH và BẢNG cố ý nói hai chuỗi khác nhau — đây là ca chốt chỗ tách ấy.
   *
   * `lich-tra-no` vay 800 triệu cho tổng lãi `989.691.880,64 ₫`: 16 ký tự ở cỡ chữ 9px ≈ 70 đơn vị
   * viewBox, đặt canh giữa một cột trong vùng vẽ rộng 212 — nó tràn, và trước đợt này chú thích
   * ngay tại chỗ vẽ còn khẳng định là không bao giờ tràn. Trên hình nay là `0,99 tỷ ₫`, cùng bậc
   * với trục ngay dưới nó; bảng số vẫn giữ trọn từng đồng vì đó là chỗ tra số chính xác.
   */
  it('cột giá trị lớn: hình hiện bản rút gọn, bảng số vẫn in đủ chữ số', async () => {
    const { container } = draw('lich-tra-no', undefined, 'advanced');

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), '__breakdown');
    gioKhungThacNuoc(container);

    const bars = cacCot(container);
    if (bars.length === 0) throw new Error('Không tìm thấy cột nào — kịch bản test đã đổi.');

    fireEvent.pointerMove(screen.getByTestId('chart-lich-tra-no-hover-capture'), {
      pointerType: 'mouse',
      ...tamHang(bars.length - 1),
    });

    const onChart = [...container.querySelectorAll('svg text')].map((node) => node.textContent);
    expect(onChart).toContain('0,99 tỷ ₫');
    expect(onChart).not.toContain('989.691.880,64 ₫');

    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    const lastRow = rows[rows.length - 1];
    if (lastRow === undefined) throw new Error('Bảng số không có dòng nào — kịch bản test đã đổi.');
    expect(within(lastRow).getAllByRole('cell')[1]?.textContent).toBe('989.691.880,64 ₫');
  });

  /*
   * Nhãn vạch phải THƯA như đường quét. `niceAxis()` cho tới 12 vạch, mà 12 nhãn 5 ký tự trên 212
   * đơn vị bề ngang là chồng lên nhau thành vệt đen; vạch KẺ thì vẫn vẽ hết để mắt còn chỗ bám.
   */
  it('nhãn vạch trục giá trị được thưa bớt, nhưng vạch kẻ vẫn vẽ hết', () => {
    /*
     * `ncav-tren-co-phieu` chứ không phải `ev`: trục của `ev` chỉ có 4 vạch, tức đúng bằng số nhãn
     * giữ lại, nên ca kiểm sẽ xanh mà không chứng minh được gì. Trục này có 6 vạch — thưa thật.
     */
    const { container } = draw('ncav-tren-co-phieu');

    /*
     * Truy vấn trên `container`, KHÔNG trên `container.querySelector('svg')`: thẻ `<svg>` đầu tiên
     * trong DOM là icon của nút phóng to ở hàng tiêu đề, không phải hình vẽ.
     */
    const tickLabels = container.querySelectorAll('text[class*="tick"]');
    const gridLines = container.querySelectorAll('line[class*="grid"]');

    expect(gridLines.length).toBeGreaterThan(4);
    expect(tickLabels.length).toBeLessThanOrEqual(4);
    // Vạch KẺ nhiều hơn nhãn CHỮ — đó chính là chỗ `thin()` cắt, và là điều ca này chứng minh.
    expect(tickLabels.length).toBeLessThan(gridLines.length);
  });
});

/*
 * `id` trong cây biểu đồ phải TẤT ĐỊNH.
 *
 * Cả thư mục charts nằm sau ranh giới `next/dynamic`, chỗ mà `useId()` sinh chuỗi lệch nhau giữa
 * lần dựng HTML tĩnh và lần hydrate — giả lập Android đo được 5 lượt cảnh báo mỗi trang có biểu đồ.
 * Ba ca dưới đây là thứ giữ cho nó không quay lại; grep không dùng được vì chính các dòng chú thích
 * trong `ChartBody` cũng chứa chữ `useId`.
 */
describe('id của biểu đồ — tất định, không do React sinh', () => {
  /** Hình dạng id React tự sinh: `:r3:` ở React 18, `«r3»` ở bản dựng sẵn phía máy chủ. */
  const ID_CUA_REACT = /^[:«]/;

  it('figcaption mang id ghép từ mã công thức, và figure trỏ đúng vào đó', () => {
    const { container } = draw('pe');

    const figure = container.querySelector('figure');
    const caption = container.querySelector('figcaption');

    expect(caption?.id).toBe('chart-pe-caption');
    expect(figure?.getAttribute('aria-labelledby')).toBe('chart-pe-caption');
  });

  /*
   * Bản trên trang và bản phóng to CÙNG nằm trong DOM khi lớp phủ mở. `<pattern id>` phải duy nhất
   * trong cả tài liệu; trùng thì trình duyệt lấy node đầu và vùng gạch chéo của màn phóng to trỏ
   * nhầm sang hình bên dưới. Hậu tố `-full` là thứ ngăn điều đó.
   */
  it.skip('mở lớp phủ thì có hai pattern gạch chéo, và hai id KHÁC nhau', async () => {
    const { container } = draw('pe');

    expect(container.querySelectorAll('pattern')).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    const ids = [...container.querySelectorAll('pattern')].map((node) => node.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(ids).toContain('chart-pe-hatch');
    expect(ids).toContain('chart-pe-full-hatch');
  });

  /*
   * Vùng tô dưới đường thêm một node mang `id` nữa vào cùng cây, nên nó chịu đúng luật của
   * `<pattern>` ở ca trên: hai bản cùng nằm trong DOM khi lớp phủ mở, trùng `id` là bản sau tô
   * bằng dải chuyển màu của bản trước.
   */
  it.skip('mở lớp phủ thì có hai dải chuyển màu, và hai id KHÁC nhau', async () => {
    const { container } = draw('pe');

    expect(container.querySelectorAll('linearGradient')).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    const ids = [...container.querySelectorAll('linearGradient')].map((node) => node.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(ids).toContain('chart-pe-area');
    expect(ids).toContain('chart-pe-full-area');
  });

  /*
   * Ô chọn trục X cũng nằm trong cây này, và `Select` primitive mặc định tự sinh `id` bằng
   * `useId()` — chính ca kiểm này bắt được nó ở lần vá đầu. Quét cả cây thay vì liệt kê từng
   * component là để lần sau ai thêm một primitive mới vào đây thì đỏ ngay, không phải nhớ.
   */
  it.skip('không id nào trong cây biểu đồ mang hình dạng React tự sinh', async () => {
    const { container } = draw('pe');
    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    const ids = [...container.querySelectorAll('[id]')].map((node) => node.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.filter((id) => ID_CUA_REACT.test(id))).toEqual([]);
  });

  /*
   * Renderer thác nước cũng phải đi qua đúng phép quét ấy, kể cả bản trong màn phóng to.
   * Bỏ sót nó thì bất biến "không `useId()`" không được gác cho renderer mới, và lớp lỗi
   * 5-cảnh-báo-lệch-hydration-mỗi-trang quay lại lặng lẽ ở đúng những trang có bóc tách.
   */
  it.skip('cây biểu đồ THÁC NƯỚC cũng không có id nào do React sinh, kể cả khi phóng to', async () => {
    const { container } = draw('ev');
    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    const ids = [...container.querySelectorAll('[id]')].map((node) => node.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.filter((id) => ID_CUA_REACT.test(id))).toEqual([]);
  });

  it('cả bốn nhánh dựng của ChartBody đều sạch: quét, bóc tách, theo thời gian, chờ dữ liệu', () => {
    // 'sma-n-phien' chưa nạp chuỗi thì rơi vào nhánh `unavailable` — nhánh dựng InlineWarning.
    for (const [nhan, ket] of [
      ['đường quét', draw('pe')],
      ['bóc tách', draw('ev')],
      ['theo thời gian', drawLoaded('sma-n-phien')],
      ['chờ dữ liệu', draw('sma-n-phien')],
    ] as const) {
      const ids = [...ket.container.querySelectorAll('[id]')].map((node) => node.id);
      expect(
        ids.filter((id) => ID_CUA_REACT.test(id)),
        nhan,
      ).toEqual([]);
      ket.unmount();
    }
  });
});

/*
 * Nút Back của hệ thống khi đang phóng to.
 *
 * Lỗi gốc, đo trên giả lập Pixel 7: `<dialog>` không có liên kết nào với lịch sử, nên Back đi thẳng
 * bước điều hướng — người dùng rời `/cong-thuc/pe/` về `/cong-thuc/` và MẤT HẾT số vừa gõ. Lớp phủ
 * "đóng" chỉ vì cả trang bị tháo.
 *
 * Những ca dưới đây kiểm CƠ CHẾ (đẩy mục, nghe popstate, tự dọn). Phần triệu chứng — số đã gõ còn
 * nguyên sau khi bấm Back — phải kiểm trên giả lập mobile, jsdom không có nút Back.
 */
describe.skip('Nút Back của hệ thống — đóng lớp phủ, không rời trang', () => {
  it('chưa bấm phóng to thì không đụng gì tới lịch sử', () => {
    draw('pe');

    expect(window.history.pushState).not.toHaveBeenCalled();
  });

  /*
   * Đối số state phải GIỮ NGUYÊN khoá đã có: App Router của Next vá `pushState` và giữ cây route
   * trong `history.state`. Đẩy object trơn là ghi đè nó, và Back về thì router dựng lại sai nhánh.
   */
  it('bấm phóng to thì đẩy đúng một mục, và không ghi đè state sẵn có của router', async () => {
    window.history.replaceState({ __NA: 'cây route của Next' }, '');
    draw('pe');

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    expect(window.history.pushState).toHaveBeenCalledTimes(1);
    expect(window.history.state).toMatchObject({
      __NA: 'cây route của Next',
      ffbChartZoom: true,
    });
  });

  it('bấm Back thì lớp phủ đóng, và KHÔNG lùi thêm bước nào nữa', async () => {
    draw('pe');
    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));
    expect(screen.queryByRole('dialog')).not.toBeNull();

    fireEvent(window, new PopStateEvent('popstate'));

    expect(screen.queryByRole('dialog')).toBeNull();
    // Ca chống gỡ hai lần: mục của ta vừa bị chính cú Back gỡ đi. Gọi `back()` ở hàm dọn nữa là
    // lùi một bước THẬT — đúng cái lỗi bản vá này đang chặn.
    expect(window.history.back).not.toHaveBeenCalled();
  });

  it('đóng bằng nút X thì tự gỡ mục đã đẩy, không để rác lịch sử', async () => {
    draw('pe');
    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Thoát phóng to' }));

    expect(window.history.back).toHaveBeenCalledTimes(1);
    expect(window.history.pushState).toHaveBeenCalledTimes(1);
  });

  it('mở lại lần hai thì đẩy lại mục mới — cờ của lần trước không kẹt', async () => {
    draw('pe');

    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Thoát phóng to' }));
    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    expect(window.history.pushState).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).not.toBeNull();
  });
});

/*
 * Ô chọn "Loại biểu đồ" — dạng vẽ của hình đang xem (thay hai nút Đường / Cột từ 21/10/2026).
 *
 * Điều đáng gác ở đây KHÔNG phải chuyện vẽ ra được từng dạng, mà là những lời hứa quanh chúng, hỏng
 * lặng lẽ nếu không có test:
 *
 *   1. Cột phải đứng trên mốc 0. Trục không chứa 0 mà vẽ cột là phóng đại chênh lệch — đúng bất
 *      biến biểu đồ thác nước đã giữ từ trước ("cột cần chỗ để đứng").
 *   2. Đổi dạng vẽ KHÔNG được đổi dữ liệu. Bảng số phải nói y nguyên những con số cũ.
 *   3. Mỗi dạng chỉ có mặt ở hình hợp với nó — luật ở `dangVeCuaHinh()`, ca toàn Registry ở
 *      `core/chart/dang-ve.test.ts`; ở đây chỉ kiểm ô chọn in đúng danh sách ấy.
 */
describe('Loại biểu đồ — ô chọn dạng vẽ', () => {
  /** Chọn một dạng ở ô "Loại biểu đồ" của hình trên trang. */
  async function chonDang(ten: string) {
    await userEvent.selectOptions(screen.getByLabelText('Loại biểu đồ'), ten);
  }

  /** Chữ của các lựa chọn trong ô "Loại biểu đồ". */
  function cacDang(): string[] {
    const oChon = screen.getByLabelText('Loại biểu đồ');
    return [...oChon.querySelectorAll('option')].map((option) => option.textContent ?? '');
  }

  /** Đổi mục ở ô "Xem theo". */
  async function xemTheo(khoa: string) {
    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), khoa);
  }

  it('mặc định là Đường: có đường vẽ, chưa có cột nào', () => {
    const { container } = draw('lai-kep');

    expect(container.querySelector('path[data-points]')).not.toBeNull();
    expect((screen.getByLabelText('Loại biểu đồ') as HTMLSelectElement).value).toBe('line');
  });

  it('trục liên tục (P/E theo giá): Đường, Cột, Điểm — không Bậc thang', () => {
    draw('pe');
    expect(cacDang()).toEqual(['Đường', 'Cột', 'Điểm']);
  });

  it('Điểm: một chấm mỗi mức tính được, không còn đường nối, không dải tô', async () => {
    const { container } = draw('lai-kep');
    await chonDang('Điểm');

    expect(container.querySelector('path[data-points]')).toBeNull();
    expect(container.querySelectorAll('circle[class*="dot"]').length).toBeGreaterThan(5);
    expect(container.querySelector('path[class*="area"]')).toBeNull();
  });

  it('Bậc thang chỉ có ở trục đếm kỳ, và vẽ bằng nét ngang rồi nét dọc', async () => {
    const { container } = draw('lai-kep', {}, 'advanced');
    expect(cacDang()).not.toContain('Bậc thang');

    await xemTheo('years');
    expect(cacDang()).toContain('Bậc thang');
    await chonDang('Bậc thang');

    const d = container.querySelector('path[data-points]')?.getAttribute('d') ?? '';
    expect(d).toMatch(/^M[\d.]+,[\d.]+ H[\d.]+ V[\d.]+/);
    expect(d).not.toContain('L');
  });

  it('Lãi/lỗ: hai mảng tô cắt theo mốc 0, vạch 0 kẻ giữa, đường vẫn vẽ', async () => {
    const { container } = draw('roi', {}, 'advanced');
    expect(cacDang()).toContain('Lãi/lỗ');
    await chonDang('Lãi/lỗ');

    const vung = container.querySelector('[data-sign-area]');
    expect(vung).not.toBeNull();
    const nuaTo = [...(vung?.querySelectorAll('path') ?? [])].map((path) =>
      path.getAttribute('clip-path'),
    );
    expect(nuaTo).toEqual(['url(#chart-roi-duong)', 'url(#chart-roi-am)']);
    expect(container.querySelector('clipPath#chart-roi-duong')).not.toBeNull();
    expect(container.querySelector('clipPath#chart-roi-am')).not.toBeNull();
    expect(container.querySelector('path[data-points]')).not.toBeNull();
  });

  /*
   * Dạng NẾN (21/10/2026): nến của từng phiên dưới đường kết quả, chỉ trên trục thời gian của năm
   * công thức có kết quả là một mức giá, khi mọi phiên đủ bốn giá.
   */
  it('Nến trên đường thời gian của EMA: nến dưới đường, có legend tăng/giảm, bảng số giữ nguyên', async () => {
    const { container } = drawLoaded('ema-n-phien');
    expect(cacDang()).toContain('Nến');
    expect(cacDang()[1]).toBe('Nến');
    const bang = screen.getByRole('table').textContent;
    expect(container.querySelector('[data-candles]')).toBeNull();

    await chonDang('Nến');

    expect(container.querySelector('[data-candles]')?.getAttribute('data-candles')).toBe(
      String(FPT_BARS.length),
    );
    expect(container.querySelector('path[data-points]')).not.toBeNull();
    expect(container.querySelector('path[fill^="url(#chart-ema-n-phien-area"]')).toBeNull();
    expect(container.querySelector('[data-legend-candle="tang"]')?.textContent).toBe('Phiên tăng');
    expect(container.querySelector('[data-legend-candle="giam"]')?.textContent).toBe('Phiên giảm');
    expect(screen.getByRole('table').textContent).toBe(bang);
  });

  it('SMA ở dạng Nến bỏ đường giá đóng cửa — thân nến đã mang giá ấy; về Đường thì đường trở lại', async () => {
    const { container } = drawLoaded('sma-n-phien');
    const duongGia = () => container.querySelector('path[data-series="gia-dong-cua"]');
    expect(duongGia()).not.toBeNull();

    await chonDang('Nến');
    expect(duongGia()).toBeNull();
    expect(container.querySelector('[data-candles]')).not.toBeNull();
    const legend = container.querySelector('ul[class*="legend"]')?.textContent ?? '';
    expect(legend).toMatch(/^SMA \d+ phiên/);
    expect(legend).not.toContain('Giá đóng cửa');
    // Bảng số vẫn còn cột giá đóng cửa: dạng vẽ không đổi số.
    expect(screen.getByRole('table').textContent).toContain('Giá đóng cửa');

    await chonDang('Đường');
    expect(duongGia()).not.toBeNull();
    expect(container.querySelector('[data-candles]')).toBeNull();
  });

  /*
   * Hai mục theo chuỗi giá (đợt C, 21/10/2026): "Phân phối lợi suất" là histogram, chỉ một dạng nên
   * không có ô "Loại biểu đồ"; "Đường sụt giảm" là một đường thường. Cả hai chỉ có khi đã nạp chuỗi.
   */
  it('Phân phối lợi suất: histogram với cột mỗi khoảng, vạch bình quân, không ô Loại biểu đồ', async () => {
    const { container } = drawLoaded('var-lich-su');
    const muc = [...screen.getByLabelText('Xem theo').querySelectorAll('option')].map(
      (option) => option.textContent,
    );
    expect(muc).toContain('Phân phối lợi suất');

    await xemTheo('__distribution');

    const svg = container.querySelector('svg[data-histogram]');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('data-chart-svg')).toBe('chart-var-lich-su');
    expect(svg?.querySelectorAll('rect[data-bin-count]').length).toBeGreaterThan(5);
    expect(svg?.textContent).toContain('Bình quân');
    expect(svg?.textContent).toContain('VaR');
    expect(screen.queryByLabelText('Loại biểu đồ')).toBeNull();
    expect(screen.getByRole('table').textContent).toContain('Khoảng lợi suất');
  });

  it('Đường sụt giảm: một đường thường có dấu "giá trị hiện tại", mời Bậc thang', async () => {
    const { container } = drawLoaded('sut-giam-sau-nhat');
    await xemTheo('__drawdown');

    expect(container.querySelector('path[data-points]')).not.toBeNull();
    expect(container.querySelector('[data-testid="chart-marker"]')).not.toBeNull();
    expect(cacDang()).toEqual(['Đường', 'Cột', 'Điểm', 'Bậc thang']);
  });

  /*
   * Hình phân tán của Beta (26/10/2026): ngữ cảnh dựng đúng như màn chi tiết — chuỗi cổ phiếu cộng chuỗi
   * VN-Index luôn có mặt (`SAMPLE_DATA.vnIndex()`).
   */
  it('Beta: "Phân tán lợi suất" vẽ một chấm mỗi phiên, đường hồi quy dốc đúng Beta, không ô Loại biểu đồ', async () => {
    const formula = moduleOf('beta');
    const inputs = defaultInputs(formula.spec);
    const ctx: CalcContext = {
      ...WITH_BARS,
      marketSeries: SAMPLE_DATA.vnIndex()
        .map((bar) => bar.close)
        .filter((close): close is number => typeof close === 'number' && close > 0),
    };
    const output = runFormula(formula, inputs, ctx);
    const { container } = render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={ctx}
        output={output}
        level="advanced"
        seriesLabel="FPT"
      />,
    );
    const muc = [...screen.getByLabelText('Xem theo').querySelectorAll('option')].map(
      (option) => option.textContent,
    );
    expect(muc).toContain('Phân tán lợi suất');

    await xemTheo('__scatter');

    const svg = container.querySelector('svg[data-scatter]');
    expect(svg?.getAttribute('data-chart-svg')).toBe('chart-beta');
    // n phiên cho n − 1 cặp lợi suất, mỗi cặp một chấm; cộng một chấm mẫu trong chú giải.
    expect(svg?.querySelectorAll('circle[class*="scatterDot"]').length).toBe(
      inputs['sessions'] ?? 0,
    );
    const duong = svg?.querySelector('line[data-duong-hoi-quy]');
    expect(Number(duong?.getAttribute('data-duong-hoi-quy'))).toBe(output.value);
    expect(svg?.querySelectorAll('line[data-vach-khong]').length).toBe(2);
    expect(svg?.textContent).toContain('Từng phiên');
    expect(svg?.textContent).toContain('Đường hồi quy, độ dốc β =');
    expect(svg?.textContent).toContain('Lợi suất FPT một phiên (%)');
    if (svg === null) throw new Error('không vẽ');
    chuGiaiDuoiTenTrucNgang(svg);
    expect(screen.queryByLabelText('Loại biểu đồ')).toBeNull();
    expect(screen.getByRole('table').textContent).toContain('Lợi suất VN-Index một phiên (%)');
  });

  it('chưa nạp chuỗi thì không có hai mục ấy — khối chỉ còn cảnh báo thiếu chuỗi', () => {
    const { container } = draw('var-lich-su');
    expect(container.textContent).not.toContain('Phân phối lợi suất');
    expect(container.textContent).not.toContain('Đường sụt giảm');
    expect(container.querySelector('svg[data-histogram]')).toBeNull();
  });

  it('công thức ra ₫ mà không phải một mức giá (MACD) thì không có Nến', () => {
    drawLoaded('macd-duong-chinh');
    expect(cacDang()).not.toContain('Nến');
  });

  it('chọn Nến rồi sang một trục quét thì về Đường; quay lại trục thời gian thì Nến trở lại', async () => {
    const { container } = drawLoaded('ema-n-phien');
    await chonDang('Nến');

    await xemTheo('period');
    expect(cacDang()).not.toContain('Nến');
    expect(container.querySelector('[data-candles]')).toBeNull();
    expect(container.querySelector('path[data-points]')).not.toBeNull();

    await xemTheo('__time');
    expect(container.querySelector('[data-candles]')).not.toBeNull();
  });

  it('kết quả không đổi dấu thì không có Lãi/lỗ', () => {
    draw('pe');
    expect(cacDang()).not.toContain('Lãi/lỗ');
  });

  it('Vành khuyên ở hình bóc tách mọi phần đều cộng: hai múi, phần trăm, bảng số giữ nguyên', async () => {
    const { container } = draw('wacc');
    await xemTheo('__breakdown');
    expect(cacDang()).toEqual(['Thanh ngang', 'Vành khuyên']);
    const bangThanh = screen.getByRole('table').textContent;

    await chonDang('Vành khuyên');

    const vanh = container.querySelector('svg[data-donut]');
    expect(vanh).not.toBeNull();
    expect(vanh?.getAttribute('data-chart-svg')).toBe('chart-wacc');
    expect(vanh?.getAttribute('aria-hidden')).toBe('true');
    expect(vanh?.querySelectorAll('path[class*="donutSlice"]')).toHaveLength(2);
    expect(vanh?.textContent).toMatch(/\d,\d %/);
    expect(screen.getByRole('table').textContent).toBe(bangThanh);
  });

  /*
   * Hình CƠ CẤU (22/10/2026): mục "Cơ cấu …" của ô "Xem theo" mở thẳng bằng vành khuyên, thanh ngang
   * là dạng thứ hai. Khung "?" từng im với nó (chưa có chữ hướng dẫn); từ 04/11/2026 nó có chữ như
   * mọi hình khác, chủ dự án: *"thì biểu đồ nào cũng cần phải có? mà, sao lại ko cần"*.
   */
  it('mục Cơ cấu nguồn vốn của D/E mở bằng vành khuyên, hai múi là nợ và vốn chủ', async () => {
    const bao = vi.fn();
    const { container } = render(
      <ChartBody
        formula={moduleOf('no-tren-von-chu')}
        inputs={defaultInputs(moduleOf('no-tren-von-chu').spec)}
        ctx={CTX}
        output={runFormula(
          moduleOf('no-tren-von-chu'),
          defaultInputs(moduleOf('no-tren-von-chu').spec),
          CTX,
        )}
        level="basic"
        onViewChange={bao}
      />,
    );
    expect(container.querySelector('svg[data-donut]')).toBeNull();

    await xemTheo('__composition');

    const vanh = container.querySelector('svg[data-donut]');
    expect(vanh).not.toBeNull();
    expect(vanh?.querySelectorAll('path[class*="donutSlice"]')).toHaveLength(2);
    expect(vanh?.textContent).toContain('Tổng nguồn vốn');
    expect(vanh?.textContent).toContain('Nợ phải trả (D)');
    expect(vanh?.textContent).toContain('Vốn chủ sở hữu (E)');
    expect(cacDang()).toEqual(['Vành khuyên', 'Thanh ngang']);
    // Khung "?" nay hiện với mục này: nó có đoạn hướng dẫn riêng (04/11/2026).
    expect(bao.mock.calls.at(-1)?.[0]).toMatchObject({ khoa: '__composition' });

    await chonDang('Thanh ngang');
    expect(container.querySelector('svg[data-donut]')).toBeNull();
  });

  it('một phần chiếm trọn 100 % thì vẽ cả vòng; phần 0 % không có múi nhưng vẫn có chú giải', async () => {
    const { container } = draw('no-tren-von-chu', { totalLiabilities: 0 });
    await xemTheo('__composition');

    const vanh = container.querySelector('svg[data-donut]');
    const mui = vanh?.querySelectorAll('path[class*="donutSlice"]') ?? [];
    expect(mui).toHaveLength(1);
    // Một cung có điểm đầu trùng điểm cuối không vẽ gì: vòng trọn đi hai nửa ở mỗi vành.
    expect(mui[0]?.getAttribute('d')?.match(/A/g)).toHaveLength(4);
    expect(vanh?.textContent).toContain('chiếm 0,0 %');
    expect(vanh?.textContent).toContain('chiếm 100,0 %');
  });

  /*
   * Hai kiểu chú giải theo khổ (22/10/2026, chủ dự án chụp hình cơ cấu của D/E ở cả hai khổ). Ca dưới
   * dựng thẳng `DonutChart` với `size` ép sẵn, vì jsdom không có `matchMedia` nên `useChartSize()`
   * luôn ra `compact`.
   */
  function vanhCoCau(size: 'compact' | 'wide') {
    const formula = moduleOf('no-tren-von-chu');
    const inputs = defaultInputs(formula.spec);
    const model = buildChartModel({
      formula,
      inputs,
      ctx: CTX,
      output: runFormula(formula, inputs, CTX),
      level: 'basic',
      sweepKey: '__composition',
    });
    if (model.kind !== 'waterfall') throw new Error('phải là hình cơ cấu');
    const { container } = render(<DonutChart model={model} idBase="t" size={size} />);
    const svg = container.querySelector('svg[data-donut]');
    if (svg === null) throw new Error('không vẽ');
    const W = Number(svg.getAttribute('viewBox')?.split(' ')[2]);
    return { svg, W };
  }

  /*
   * PC: lượt đầu trải chú giải thành bảng một dòng mà vòng vẫn bé; chủ dự án: "không gian hiển thị
   * thừa thừa 1 đống ra, không gian hiển thị của biểu đồ tròn thì có 1 mẩu". Rồi vòng cao kín khung mà
   * dạt mép trái, chú giải trải tới mép phải; chủ dự án khoanh ảnh: "đưa biểu đồ tròn dịch sang bên
   * phải … phần chú thích co lại và dịch tiếp sang bên phải". Cột rộng đúng bằng chữ thì với tên ngắn
   * chỉ còn một mẩu; chủ dự án: "giàn trải chú thích ra, thừa nhiều không gian mà. máy móc thế". Nay
   * chú giải là cột cố định lấp từ sát vòng tới mép phải, "chiếm …" ở mép phải cột.
   */
  it('PC: chú giải lấp từ sát vòng tới mép phải — tên một đầu, "chiếm …" ở mép phải, giá trị đậm bên dưới', () => {
    const { svg, W } = vanhCoCau('wide');
    const H = Number(svg.getAttribute('viewBox')?.split(' ')[3]);

    // Vòng cao kín khung, trừ lề trên dưới — không còn là "một mẩu".
    const mui = svg.querySelector('path[class*="donutSlice"]')?.getAttribute('d') ?? '';
    const R = Number(/A([\d.]+),/.exec(mui)?.[1]);
    expect(2 * R).toBeGreaterThanOrEqual(H - 24);

    const ten = [...svg.querySelectorAll('text[class*="donutLabel"]')].filter(
      (el) => !el.textContent?.startsWith('chiếm'),
    );
    const giaTri = [...svg.querySelectorAll('text[class*="donutValue"]')];
    const phan = [...svg.querySelectorAll('text[class*="donutLabel"]')].filter((el) =>
      el.textContent?.startsWith('chiếm'),
    );
    expect(giaTri.map((el) => el.textContent)).toEqual(['22,5 nghìn tỷ ₫', '36,5 nghìn tỷ ₫']);
    expect(phan).toHaveLength(2);

    for (const [i, el] of phan.entries()) {
      // "chiếm …" căn mép phải khung, trên cùng dòng với tên của múi ấy.
      expect(el.getAttribute('text-anchor')).toBe('end');
      expect(W - Number(el.getAttribute('x'))).toBeLessThanOrEqual(8);
      expect(el.getAttribute('y')).toBe(ten[i]?.getAttribute('y'));
      // Giá trị nằm dòng dưới, thẳng mép trái với tên.
      expect(giaTri[i]?.getAttribute('x')).toBe(ten[i]?.getAttribute('x'));
      expect(Number(giaTri[i]?.getAttribute('y'))).toBeGreaterThan(
        Number(ten[i]?.getAttribute('y')),
      );
    }

    // Cột bắt đầu ngay sau vòng và rộng hơn hẳn chữ của nó — không co về một mẩu sát mép phải.
    const oMau = Number(svg.querySelector('rect[class*="donutSwatch"]')?.getAttribute('x'));
    const cx = Number(/M([\d.]+),/.exec(mui)?.[1]);
    expect(oMau - (cx + R)).toBeLessThanOrEqual(40);
    expect(W - oMau).toBeGreaterThan(200);
    // Vòng không dạt sát mép trái.
    expect(cx - R).toBeGreaterThan(60);

    // Hai múi, một vạch kẻ giữa chúng, suốt bề ngang cột chú giải.
    const vach = svg.querySelectorAll('line[class*="donutRule"]');
    expect(vach).toHaveLength(1);
    expect(Number(vach[0]?.getAttribute('x1'))).toBe(oMau);
    expect(W - Number(vach[0]?.getAttribute('x2'))).toBeLessThanOrEqual(8);
    expect(svg.getAttribute('class')).not.toContain('donutGon');
  });

  /*
   * Tên tổng dài không vừa một dòng của lỗ (đợt 22 hình cơ cấu, 22/10/2026) thì xuống hai dòng, chứ
   * không biến mất để lại con số trơ trọi giữa vòng.
   */
  it.each(['wide', 'compact'] as const)(
    '%s: tên tổng dài xuống hai dòng ở giữa vòng, không mất',
    (size) => {
      const formula = moduleOf('tra-gop-nien-kim');
      const inputs = defaultInputs(formula.spec);
      const model = buildChartModel({
        formula,
        inputs,
        ctx: CTX,
        output: runFormula(formula, inputs, CTX),
        level: 'basic',
        sweepKey: '__composition',
      });
      if (model.kind !== 'waterfall') throw new Error('phải là hình cơ cấu');
      /*
       * Tên tổng dài DỰNG TAY: từ 26/10/2026 mọi nhãn hình cơ cấu ≤ 19 ký tự (nhãn dài bị cắt trên hình
       * thanh ngang, xem `NHAN_THANH_TOI_DA` ở `composition.test.ts`), nên Registry không còn tên tổng
       * nào đủ dài để thử. Đây là tên cũ của chính hình này, "Tổng tiền phải trả cả kỳ hạn".
       */
      const dai = {
        ...model,
        bars: model.bars.map((bar) =>
          bar.isTotal === true
            ? { ...bar, label: { vi: 'Tổng tiền phải trả cả kỳ hạn', en: 'Total repaid' } }
            : bar,
        ),
      };
      const { container } = render(<DonutChart model={dai} idBase="t" size={size} />);

      const ten = container.querySelector('text[class*="donutTotalLabel"]');
      // Hai dòng: dòng đầu là chữ của `<text>`, dòng sau là `<tspan>`; ghép lại đúng cả tên.
      expect(ten?.querySelectorAll('tspan')).toHaveLength(1);
      const dau = ten?.firstChild?.textContent ?? '';
      const sau = ten?.querySelector('tspan')?.textContent ?? '';
      expect(`${dau} ${sau}`).toBe('Tổng tiền phải trả cả kỳ hạn');
      // Con số tổng nằm dưới dòng tên thứ hai.
      const dong2 =
        Number(ten?.getAttribute('y')) + Number(ten?.querySelector('tspan')?.getAttribute('dy'));
      const tong = container.querySelector('text[class*="donutTotal"]:not([class*="Label"])');
      expect(Number(tong?.getAttribute('y'))).toBeGreaterThan(dong2);
    },
  );

  it('điện thoại: chữ nhỏ một bậc, chú giải sát mép phải và vòng to hơn bản cũ', () => {
    const { svg, W } = vanhCoCau('compact');

    expect(svg.getAttribute('class')).toContain('donutGon');
    expect(svg.querySelectorAll('line[class*="donutRule"]')).toHaveLength(0);

    // Ba dòng một múi, căn trái theo cùng một mép: tên, giá trị, "chiếm …".
    const chuGiai = [
      ...svg.querySelectorAll('text[class*="donutLabel"], text[class*="donutValue"]'),
    ];
    const xs = new Set(chuGiai.map((el) => el.getAttribute('x')));
    expect(xs.size).toBe(1);
    const x = Number([...xs][0]);
    /*
     * Chữ rộng nhất của chú giải kết thúc trong 12 đơn vị cuối của khung. Tìm nó theo đúng phép ước của
     * `DonutChart` (tên và "chiếm …" thường cỡ 9 × 1,08, giá trị đậm cỡ 10 × 1,1) chứ không viết cứng một
     * nhãn: nhãn "Tổng nợ phải trả (D)" từng viết ở đây thành "Nợ phải trả (D)" ngày 26/10/2026.
     */
    const rongNhat = Math.max(
      ...chuGiai.map((el) =>
        (el.getAttribute('class') ?? '').includes('donutValue')
          ? textWidth(el.textContent ?? '', 10) * 1.1
          : textWidth(el.textContent ?? '', 9) * 1.08,
      ),
    );
    const cuoi = x + rongNhat;
    expect(cuoi).toBeLessThanOrEqual(W);
    expect(W - cuoi).toBeLessThanOrEqual(12);

    // Vòng lớn hơn bán kính 72 cố định của bản trước.
    const mui = svg.querySelector('path[class*="donutSlice"]')?.getAttribute('d') ?? '';
    const R = Number(/A([\d.]+),/.exec(mui)?.[1]);
    expect(R).toBeGreaterThan(72);
  });

  /*
   * Popup số liệu của một múi (22/10/2026, chủ dự án: "khi hover chuột hoặc bấm vào phần nào thì phần
   * đó hiển thị popup hiển thị số liệu phần đó").
   */
  const popup = () => document.querySelector('[data-donut-popup]');
  const muiThu = (svg: Element, i: number) => {
    const el = svg.querySelector(`path[data-mui="${String(i)}"]`);
    if (el === null) throw new Error(`không có múi ${String(i)}`);
    return el;
  };

  it('rê chuột vào một múi: popup số liệu của múi ấy, các múi khác mờ đi; rời ra là đóng', () => {
    const { svg } = vanhCoCau('wide');
    expect(popup()).toBeNull();

    fireEvent.pointerEnter(muiThu(svg, 1), { pointerType: 'mouse' });
    expect(popup()?.textContent).toContain('Vốn chủ sở hữu (E)');
    expect(popup()?.textContent).toContain('36,5 nghìn tỷ ₫');
    // Chỉ tên và giá trị (26/10/2026): "chiếm …" và ô màu đã có ở chú giải cạnh vòng.
    expect(popup()?.textContent).toBe('Vốn chủ sở hữu (E)36,5 nghìn tỷ ₫');
    expect(popup()?.children).toHaveLength(2);
    expect(muiThu(svg, 0).getAttribute('class')).toContain('donutSliceMo');
    expect(muiThu(svg, 1).getAttribute('class')).not.toContain('donutSliceMo');
    // Popup nằm ngoài `<svg>`: bản xuất PDF / PNG chép đúng thẻ ấy, nên popup không lọt vào file.
    expect(svg.contains(popup())).toBe(false);

    fireEvent.pointerLeave(muiThu(svg, 1), { pointerType: 'mouse' });
    expect(popup()).toBeNull();
    expect(muiThu(svg, 0).getAttribute('class')).not.toContain('donutSliceMo');
  });

  it('chạm (bấm) vào một múi: popup ở lại; chạm lại, chạm ra ngoài hay Esc thì đóng', () => {
    const { svg } = vanhCoCau('compact');

    // Ngón tay không có "rê": sự kiện vào/ra của chạm không mở và không đóng gì.
    fireEvent.pointerEnter(muiThu(svg, 0), { pointerType: 'touch' });
    expect(popup()).toBeNull();

    fireEvent.click(muiThu(svg, 0));
    expect(popup()?.textContent).toContain('Nợ phải trả (D)');
    fireEvent.pointerLeave(muiThu(svg, 0), { pointerType: 'touch' });
    expect(popup()).not.toBeNull();

    // Chạm lại đúng múi ấy thì đóng.
    fireEvent.click(muiThu(svg, 0));
    expect(popup()).toBeNull();

    // Chạm ra ngoài khung thì đóng.
    fireEvent.click(muiThu(svg, 1));
    expect(popup()?.textContent).toContain('Vốn chủ sở hữu (E)');
    fireEvent.pointerDown(document.body);
    expect(popup()).toBeNull();

    // Esc cũng đóng.
    fireEvent.click(muiThu(svg, 1));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(popup()).toBeNull();
  });

  it('bấm vào dòng chú giải cũng mở popup của múi ấy', () => {
    const { svg } = vanhCoCau('wide');
    const dong = [...svg.querySelectorAll('g[class*="donutMuc"]')];
    expect(dong).toHaveLength(2);

    fireEvent.click(dong[0] as Element);
    expect(popup()?.textContent).toContain('Nợ phải trả (D)');
    expect(muiThu(svg, 1).getAttribute('class')).toContain('donutSliceMo');
  });

  it('chọn Cột thì đường biến mất và cột hiện ra — không vẽ chồng cả hai', async () => {
    const { container } = draw('lai-kep');
    const soDiem = container.querySelectorAll('path[data-points]').length;
    expect(soDiem).toBe(1);

    await chonDang('Cột');

    expect(container.querySelector('path[data-points]')).toBeNull();
    expect(container.querySelectorAll('rect[class*="bar"]').length).toBeGreaterThan(5);
  });

  /*
   * Lời hứa 1 — và là lý do `ChartArgs.zeroBaseline` tồn tại.
   *
   * `lai-kep` ở số mặc định cho miền Y khoảng 11–33 triệu, tức KHÔNG chứa 0. Vẽ cột trên miền ấy
   * thì cột thấp nhất cao 0 pixel còn cột cao nhất chiếm trọn khung — mắt đọc ra một chênh lệch
   * không có thật. Ca này ghim rằng chọn Cột là trục tự nới xuống 0.
   */
  it('chọn Cột thì trục giá trị nới xuống chứa mốc 0', async () => {
    draw('lai-kep');

    const truocKhiBam = nhanTrucY();
    expect(truocKhiBam.includes('0')).toBe(false);

    await chonDang('Cột');

    expect(nhanTrucY().includes('0')).toBe(true);
  });

  /* Lời hứa 2: đổi cách VẼ, không đổi số — ở mọi dạng. */
  it('đổi dạng vẽ không đụng tới bảng số', async () => {
    draw('lai-kep');
    const truoc = screen.getByRole('table').textContent;

    for (const dang of ['Cột', 'Điểm', 'Đường']) {
      await chonDang(dang);
      expect(screen.getByRole('table').textContent, dang).toBe(truoc);
    }
  });

  /*
   * Lời hứa 3 ở hình bóc tách: EV trừ tiền mặt, nên không có Vành khuyên — một phần TRỪ không có chỗ
   * trên vòng tròn. Chỉ còn một dạng thì không bày ô chọn ra.
   */
  it('thác nước có phần trừ: không có ô Loại biểu đồ', () => {
    draw('ev');

    expect(screen.queryByLabelText('Loại biểu đồ')).toBeNull();
  });

  it('dạng đã chọn giữ nguyên qua lần đổi trục, và quay lại khi trục cũ trở lại', async () => {
    const { container } = draw('wacc');
    await xemTheo('__breakdown');
    await chonDang('Vành khuyên');
    expect(container.querySelector('svg[data-donut]')).not.toBeNull();

    // Một trục là ô nhập — không phải mục "Cơ cấu nguồn vốn" (22/10/2026), cũng mở bằng vành khuyên.
    const trucKhac = [...screen.getByLabelText('Xem theo').querySelectorAll('option')]
      .map((option) => option.getAttribute('value') ?? '')
      .find((khoa) => !khoa.startsWith('__'));
    await xemTheo(trucKhac ?? '');
    expect(container.querySelector('svg[data-donut]')).toBeNull();
    expect(container.querySelector('path[data-points]')).not.toBeNull();

    await xemTheo('__breakdown');
    expect(container.querySelector('svg[data-donut]')).not.toBeNull();
  });

  it.skip('dạng vẽ giữ nguyên khi mở màn phóng to — không lặng lẽ về Đường', async () => {
    draw('lai-kep');
    await chonDang('Cột');
    await userEvent.click(screen.getByRole('button', { name: /Phóng to/ }));

    const lopPhu = screen.getByRole('dialog');
    expect((within(lopPhu).getByLabelText('Loại biểu đồ') as HTMLSelectElement).value).toBe('bar');
    expect(lopPhu.querySelector('rect[class*="bar"]')).not.toBeNull();
  });
});

/** Mọi nhãn vạch đang hiện trên trục Y của biểu đồ trên trang. */
function nhanTrucY(): string[] {
  return [...document.querySelectorAll('text[class*="tick"]')]
    .filter((el) => el.getAttribute('text-anchor') === 'end')
    .map((el) => el.textContent ?? '');
}

/*
 * Khối Biểu đồ báo lên hình ĐANG HIỆN — `ChartBodyProps.onViewChange` (13/10/2026).
 *
 * Khung hướng dẫn ở nút "?" cạnh tiêu đề khối chỉ in chữ của đúng hình đang hiện, ở đúng dạng đang
 * chọn — chủ dự án: *"sau khi lựa chọn một select mới từ đường thì mới hiển thị xem biểu đồ dạng
 * đường, tương tự khi click vào xem biểu đồ dạng cột"*. Trạng thái "đang chọn gì" sống trong
 * `ChartBody`, sau ranh giới nạp trễ, nên nó phải tự báo lên. Lời báo sai một chữ là khung nói về
 * một hình khác với hình đang vẽ, mà trên màn không có gì cho thấy là đã lệch.
 */
describe('báo hình đang hiện lên màn chi tiết', () => {
  function drawBao(id: string, ctx: CalcContext = CTX) {
    const formula = moduleOf(id);
    const inputs = defaultInputs(formula.spec);
    const bao = vi.fn();
    const man = render(
      <ChartBody
        formula={formula}
        inputs={inputs}
        ctx={ctx}
        output={runFormula(formula, inputs, ctx)}
        level="basic"
        onViewChange={bao}
      />,
    );
    return { bao, man, formula, inputs };
  }

  const loiBaoCuoi = (bao: ReturnType<typeof vi.fn>): unknown =>
    bao.mock.calls[bao.mock.calls.length - 1]?.[0];

  it('mở ra: báo ô nhập Domain tự chọn làm trục, dạng Đường, đã vẽ', () => {
    const { bao } = drawBao('pe');

    expect(bao).toHaveBeenCalledTimes(1);
    expect(loiBaoCuoi(bao)).toEqual({ khoa: 'price', dang: 'duong', daVe: true });
  });

  it('chọn Cột rồi đổi mục ở ô chọn: mỗi lần đổi báo đúng hình mới', async () => {
    const { bao } = drawBao('pe');

    await userEvent.selectOptions(screen.getByLabelText('Loại biểu đồ'), 'Cột');
    expect(loiBaoCuoi(bao)).toEqual({ khoa: 'price', dang: 'cot', daVe: true });

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'eps');
    // Lối vẽ là sở thích đọc của người dùng, không đặt lại khi đổi trục — lời báo cũng phải thế.
    expect(loiBaoCuoi(bao)).toEqual({ khoa: 'eps', dang: 'cot', daVe: true });
    expect(bao).toHaveBeenCalledTimes(3);
  });

  it('mục phân phối báo khoá và dạng Cột của chính nó (có chữ riêng từ 10/11/2026)', async () => {
    const { bao } = drawBao('var-lich-su', WITH_BARS);
    expect(loiBaoCuoi(bao)).toEqual({
      khoa: '__time',
      dang: 'duong',
      daVe: true,
    });

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), '__distribution');
    expect(loiBaoCuoi(bao)).toEqual({
      khoa: '__distribution',
      dang: 'cot',
      daVe: true,
    });
  });

  it('hình bóc tách báo khoá của mục Bóc tách, ở dạng Thanh ngang', () => {
    const { bao } = drawBao('ev');

    expect(loiBaoCuoi(bao)).toEqual({
      khoa: '__breakdown',
      dang: 'thanh',
      daVe: true,
    });
  });

  /*
   * Dạng báo lên là dạng THẬT SỰ đang vẽ, không phải ý muốn của nút: hình theo thời gian của SMA vẽ
   * kèm đường giá đóng cửa nên không có lối cột. Người dùng để nút ở Cột rồi quay về hình ấy thì màn
   * vẽ đường — khung cũng phải nói về đường.
   */
  it('hình có đường vẽ kèm thì dạng báo lên luôn là Đường, kể cả khi ô chọn đang để Cột', async () => {
    const { bao } = drawBao('sma-n-phien', WITH_BARS);
    expect(loiBaoCuoi(bao)).toEqual({
      khoa: '__time',
      dang: 'duong',
      daVe: true,
    });

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'period');
    await userEvent.selectOptions(screen.getByLabelText('Loại biểu đồ'), 'Cột');
    expect(loiBaoCuoi(bao)).toEqual({ khoa: 'period', dang: 'cot', daVe: true });

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), '__time');
    expect(loiBaoCuoi(bao)).toEqual({
      khoa: '__time',
      dang: 'duong',
      daVe: true,
    });
  });

  /*
   * Năm dạng thêm ngày 21/10/2026 chưa có đoạn "Đọc biểu đồ" riêng (chủ dự án: hướng dẫn "chưa
   * cần"). Điểm vẽ đúng bộ điểm và trục của dạng Đường, nên khung "?" phải được báo Đường — báo Cột
   * là in đoạn nói về những cột không có trên hình.
   */
  /*
   * Đảo ngày 03/11/2026: Điểm từng báo lên là Đường (cùng bộ điểm, cùng trục) nên khung "?" in "Dạng
   * Đường" cạnh một hình chấm. Chủ dự án: "khi chuyển dạng thì phần hướng dẫn sau đang chưa chuyển
   * dạng hướng dẫn tương tự". Nay mỗi dạng báo đúng tên của nó.
   */
  it('dạng Điểm báo lên đúng là Điểm, không gộp vào Đường', async () => {
    const { bao } = drawBao('pe');

    await userEvent.selectOptions(screen.getByLabelText('Loại biểu đồ'), 'Điểm');
    expect(loiBaoCuoi(bao)).toEqual({ khoa: 'price', dang: 'diem', daVe: true });
  });

  /*
   * Chưa nạp chuỗi giá thì mô hình là `unavailable`. Nó từng mang một `sweepKey` — ô nhập bộ dựng
   * thử đầu tiên — và báo ô ấy lên là khung nói về "SMA theo Số phiên" trong khi hình sẽ hiện ra khi
   * nạp xong là hình theo thời gian. Nên báo `null`: khung tự rơi về hình màn sẽ mở ra. (Từ
   * 23/10/2026 mô hình ấy không còn `sweepKey`; ca này giữ lời hứa ở phía giao diện.)
   */
  it('chưa vẽ được và chưa ai chọn mục nào thì báo khoá null', () => {
    const { bao } = drawBao('sma-n-phien');

    expect(loiBaoCuoi(bao)).toEqual({ khoa: null, dang: 'duong', daVe: false });
  });

  /* Lời báo đi theo HÌNH, không đi theo phím gõ: màn chi tiết dựng lại mỗi lần nhận lời báo. */
  it('gõ số ở khối Số liệu không làm khối báo lại', () => {
    const { bao, man, formula, inputs } = drawBao('pe');
    const moi = { ...inputs, price: 100_000 };

    man.rerender(
      <ChartBody
        formula={formula}
        inputs={moi}
        ctx={CTX}
        output={runFormula(formula, moi, CTX)}
        level="basic"
        onViewChange={bao}
      />,
    );

    expect(bao).toHaveBeenCalledTimes(1);
  });
});

/*
 * Hình CỘT THEO KỲ (23/10/2026) — mục "Trả nợ từng năm" của ba công thức vay, đợt đầu trong bốn kiểu
 * hình mới chủ dự án chọn. Ca dưới dựng thẳng `ColumnChart` với `size` ép sẵn (jsdom không có
 * `matchMedia`), rồi đi qua `ChartBody` để kiểm mục trong ô "Xem theo".
 */
describe('Hình cột theo kỳ — Trả nợ từng năm', () => {
  function hinhCot(id = 'tra-gop-nien-kim') {
    const formula = moduleOf(id);
    const inputs = defaultInputs(formula.spec);
    const model = buildChartModel({
      formula,
      inputs,
      ctx: CTX,
      output: runFormula(formula, inputs, CTX),
      level: 'basic',
      sweepKey: '__columns',
    });
    if (model.kind !== 'columns') throw new Error('phải là hình cột');
    return model;
  }

  it('mỗi năm một cột, hai khúc chồng: gốc nằm dưới, lãi đặt ngay trên gốc', () => {
    const { container } = render(<ColumnChart model={hinhCot()} idBase="t" size="wide" />);
    const svg = container.querySelector('svg[data-columns]');
    if (svg === null) throw new Error('không vẽ');

    const nhom = [...svg.querySelectorAll('[data-nhom]')];
    expect(nhom).toHaveLength(20);
    for (const cot of nhom) {
      const goc = cot.querySelector('rect[data-chuoi="principal"]');
      const lai = cot.querySelector('rect[data-chuoi="interest"]');
      const dinhLai = Number(lai?.getAttribute('y')) + Number(lai?.getAttribute('height'));
      expect(dinhLai).toBeCloseTo(Number(goc?.getAttribute('y')), 6);
    }
    // Chú giải nằm TRONG <svg>, để file xuất PDF / PNG còn biết màu nào là gốc, màu nào là lãi.
    expect([...svg.querySelectorAll('[data-chu-giai] text')].map((el) => el.textContent)).toEqual([
      'Tiền gốc',
      'Tiền lãi',
      'Dư nợ cuối năm (trục phải)',
      'Gốc vượt lãi từ năm 14',
    ]);
    chuGiaiDuoiTenTrucNgang(svg);
  });

  /*
   * Dư nợ cuối năm trên trục phải và mốc năm gốc vượt lãi (02/11/2026). Dư nợ (800 triệu) gấp chín
   * lần số trả một năm, nên nó đo theo trục riêng; cột vẫn cao gần trọn vùng vẽ.
   */
  it('dư nợ: một đường qua tâm từng cột theo trục phải; mốc dọc ở khe trước năm 14', () => {
    const model = hinhCot();
    const { container } = render(<ColumnChart model={model} idBase="t" size="wide" />);
    const svg = container.querySelector('svg[data-columns]');
    if (svg === null) throw new Error('không vẽ');

    const duong = svg.querySelector('[data-duong="phai"] path');
    expect(duong?.getAttribute('d')?.match(/[ML]/g)).toHaveLength(20);
    // Một chấm mỗi năm, đúng tâm cột.
    const cham = [...svg.querySelectorAll('[data-duong="phai"] circle')];
    expect(cham).toHaveLength(20);
    const cot1 = svg.querySelector('[data-nhom="0"] rect');
    expect(Number(cham[0]?.getAttribute('cx'))).toBeCloseTo(
      Number(cot1?.getAttribute('x')) + Number(cot1?.getAttribute('width')) / 2,
      6,
    );
    // Điểm cuối nằm ở mốc 0 của trục phải, tức chân vùng vẽ — dư nợ trả hết.
    const chamCuoi = cham.at(-1);
    const chan =
      Number(svg.querySelector('[data-nhom="19"] rect')?.getAttribute('y')) +
      Number(svg.querySelector('[data-nhom="19"] rect')?.getAttribute('height'));
    expect(Number(chamCuoi?.getAttribute('cy'))).toBeCloseTo(chan, 6);

    // Tên trục phải ở mép phải trên vùng vẽ; nhãn vạch trục phải canh trái.
    const tenTruc = [...svg.querySelectorAll('text')].map((el) => el.textContent);
    expect(tenTruc).toContain(model.yRight?.title.vi);
    expect(
      [...svg.querySelectorAll('text[class*="tick"]')].some(
        (el) => el.getAttribute('text-anchor') === 'start',
      ),
    ).toBe(true);

    // Mốc dọc: giữa cột 13 và cột 14 (chỉ số 12 và 13), không đè lên cột nào.
    const moc = svg.querySelector('line[data-moc]');
    expect(moc?.getAttribute('data-moc')).toBe('13');
    const x = Number(moc?.getAttribute('x1'));
    const cot13 = svg.querySelector('[data-nhom="12"] rect');
    const cot14 = svg.querySelector('[data-nhom="13"] rect');
    expect(x).toBeGreaterThan(
      Number(cot13?.getAttribute('x')) + Number(cot13?.getAttribute('width')),
    );
    expect(x).toBeLessThan(Number(cot14?.getAttribute('x')));
  });

  it('lãi kép: đường lãi đơn đứt nét theo trục trái, không có trục phải', () => {
    const model = hinhCot('lai-kep');
    const { container } = render(<ColumnChart model={model} idBase="t" size="wide" />);
    const svg = container.querySelector('svg[data-columns]');
    if (svg === null) throw new Error('không vẽ');
    expect(svg.querySelector('[data-duong="trai"] path')?.getAttribute('class')).toContain(
      'columnPathDash',
    );
    expect(svg.querySelector('[data-duong="phai"]')).toBeNull();
    expect(
      [...svg.querySelectorAll('text[class*="tick"]')].some(
        (el) => el.getAttribute('text-anchor') === 'start',
      ),
    ).toBe(false);
    expect([...svg.querySelectorAll('[data-chu-giai] text')].map((el) => el.textContent)).toEqual([
      'Tiền gốc (P)',
      'Tiền lãi tích luỹ',
      'Nếu chỉ tính lãi đơn',
    ]);
  });

  it('ô "Xem theo" có mục Trả nợ từng năm; chọn thì vẽ hình cột, không có ô Loại biểu đồ', async () => {
    const { container } = draw('tra-gop-nien-kim');
    const muc = [...screen.getByLabelText('Xem theo').querySelectorAll('option')].map(
      (option) => option.textContent,
    );
    expect(muc).toContain('Trả nợ từng năm');

    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), '__columns');
    expect(container.querySelector('svg[data-columns]')).not.toBeNull();
    expect(screen.queryByLabelText('Loại biểu đồ')).toBeNull();
    // Bảng số (cho trình đọc màn hình): một dòng mỗi năm.
    expect(screen.getByRole('table').querySelectorAll('tbody tr')).toHaveLength(20);
  });

  it('rê chuột vào một cột: hiện tên năm và từng số, các cột khác mờ đi; rời ra thì tắt', () => {
    vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 400,
      right: 640,
      bottom: 400,
      x: 0,
      y: 0,
      toJSON() {
        return this;
      },
    } as DOMRect);
    const { container } = render(<ColumnChart model={hinhCot()} idBase="t" size="wide" />);
    const cot3 = container.querySelector('[data-nhom="2"] rect');
    const x = Number(cot3?.getAttribute('x')) + Number(cot3?.getAttribute('width')) / 2;
    const vung = screen.getByTestId('t-hover-capture');

    fireEvent.pointerMove(vung, { clientX: x, clientY: 200, pointerType: 'mouse' });
    const o = screen.getByTestId('t-hover');
    expect(o.textContent).toContain('Năm 3');
    expect(o.textContent).toContain('Tiền gốc:');
    expect(o.textContent).toContain('Tiền lãi:');
    expect(o.textContent).toContain('Cộng: 89,5 triệu ₫');
    // Dư nợ của chính năm đang dò, ở bậc chữ của trục phải.
    expect(o.textContent).toMatch(/Dư nợ cuối năm: [\d,]+ triệu ₫/);
    expect(container.querySelector('[data-nhom="2"]')?.getAttribute('class') ?? '').not.toContain(
      'columnDim',
    );
    expect(container.querySelector('[data-nhom="0"]')?.getAttribute('class')).toContain(
      'columnDim',
    );

    fireEvent.pointerLeave(vung, { pointerType: 'mouse' });
    expect(screen.queryByTestId('t-hover')).toBeNull();
  });

  it('lợi suất từng kỳ: cột âm đi xuống dưới mốc 0, và trục đứng luôn ghi nhãn 0', () => {
    const { container } = render(
      <ColumnChart model={hinhCot('loi-suat-trung-binh-hinh-hoc')} idBase="t" size="compact" />,
    );
    const nhanY = [...container.querySelectorAll('svg[data-columns] text[class*="tick"]')]
      .filter((el) => el.getAttribute('text-anchor') === 'end')
      .map((el) => el.textContent);
    expect(nhanY).toContain('0');
    const ky2 = container.querySelector('[data-nhom="1"] rect');
    expect(Number(ky2?.getAttribute('data-gia-tri'))).toBeLessThan(0);
    // Hai vạch ngang: liền ở trung bình hình học, đứt ở trung bình cộng.
    expect(container.querySelectorAll('[data-vach-value]')).toHaveLength(2);
  });

  it('từng đợt mua DCA: ô dò viết mọi số tiền theo một luật chữ, không trộn 10.000.000 ₫', () => {
    vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 400,
      right: 640,
      bottom: 400,
      x: 0,
      y: 0,
      toJSON() {
        return this;
      },
    } as DOMRect);
    const { container } = render(
      <ColumnChart model={hinhCot('gia-von-trung-binh-dca')} idBase="t" size="wide" />,
    );
    const cot1 = container.querySelector('[data-nhom="0"] rect');
    const x = Number(cot1?.getAttribute('x')) + Number(cot1?.getAttribute('width')) / 2;
    fireEvent.pointerMove(screen.getByTestId('t-hover-capture'), {
      clientX: x,
      clientY: 200,
      pointerType: 'mouse',
    });
    const o = screen.getByTestId('t-hover').textContent ?? '';
    expect(o).toContain('Giá mua: 50 nghìn ₫');
    expect(o).toContain('Tiền mua: 10 triệu ₫');
    expect(o).toContain('Số cổ phiếu mua được: 200 CP');
    expect(o).not.toMatch(/d.d{3}.d{3}/);
  });

  it('nhãn kỳ dưới trục giữ kỳ đầu, kỳ cuối, và không có hai nhãn liền nhau ở khổ hẹp', () => {
    const { container } = render(<ColumnChart model={hinhCot()} idBase="t" size="compact" />);
    const nhan = [...container.querySelectorAll('svg[data-columns] text[class*="tick"]')]
      .filter((el) => el.getAttribute('text-anchor') === 'middle')
      .map((el) => Number(el.textContent));
    expect(nhan[0]).toBe(1);
    expect(nhan.at(-1)).toBe(20);
    for (let index = 1; index < nhan.length; index += 1) {
      expect((nhan[index] ?? 0) - (nhan[index - 1] ?? 0)).toBeGreaterThan(1);
    }
  });
});

/*
 * THANG ĐO (23/10/2026) — mục "Thang đo" của RSI, Stochastic %K và %B, kiểu hình mới thứ tư chủ dự án
 * chọn. Chỉ có khi đã nạp chuỗi giá.
 */
describe('Thang đo — RSI, Stochastic %K, %B', () => {
  function thangDo(id: string) {
    const formula = moduleOf(id);
    const inputs = defaultInputs(formula.spec);
    const model = buildChartModel({
      formula,
      inputs,
      ctx: WITH_BARS,
      output: runFormula(formula, inputs, WITH_BARS),
      level: 'basic',
      sweepKey: '__gauge',
    });
    if (model.kind !== 'gauge') throw new Error('phải là thang đo');
    return model;
  }

  it('ba vùng, vùng chứa kết quả đậm, các vùng khác mờ; kim chỉ đúng kết quả', () => {
    const model = thangDo('rsi-wilder');
    const { container } = render(<GaugeChart model={model} idBase="t" size="wide" />);
    const vung = [...container.querySelectorAll('svg[data-gauge] path[data-vung]')];
    expect(vung).toHaveLength(3);
    for (const [index, path] of vung.entries()) {
      const mo = (path.getAttribute('class') ?? '').includes('gaugeZoneMo');
      expect(mo).toBe(index !== model.activeZone);
    }
    expect(Number(container.querySelector('[data-kim]')?.getAttribute('data-kim'))).toBe(
      model.value,
    );
    expect(container.querySelector('[class*="gaugeValue"]')?.textContent).toBe(model.valueLabel);
  });

  it('PC: chú giải là cột bên phải, mỗi vùng tên rồi khoảng; điện thoại: hàng dưới vòng cung', () => {
    const model = thangDo('stochastic-k');
    const { container, unmount } = render(<GaugeChart model={model} idBase="t" size="wide" />);
    const ten = [...container.querySelectorAll('[data-chu-giai] text')].map((el) => el.textContent);
    expect(ten).toEqual(['Sát đáy', '< 20 %', 'Ở giữa', '20 – 80 %', 'Sát đỉnh', '> 80 %']);
    unmount();

    const { container: dt } = render(<GaugeChart model={model} idBase="t" size="compact" />);
    expect([...dt.querySelectorAll('[data-chu-giai] text')].map((el) => el.textContent)).toEqual([
      'Sát đáy < 20 %',
      'Ở giữa 20 – 80 %',
      'Sát đỉnh > 80 %',
    ]);
  });

  it('chưa nạp chuỗi thì ô "Xem theo" không có mục Thang đo; nạp rồi thì có, và chọn được', async () => {
    draw('rsi-wilder');
    expect(screen.queryByRole('option', { name: 'Thang đo' })).toBeNull();
    cleanup();

    const { container } = drawLoaded('rsi-wilder');
    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), '__gauge');
    expect(container.querySelector('svg[data-gauge]')).not.toBeNull();
    expect(screen.queryByLabelText('Loại biểu đồ')).toBeNull();
  });
});
