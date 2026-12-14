/**
 * Tầng DOMAIN — nhóm Phân tích kỹ thuật, nửa BIẾN ĐỘNG & KHỐI LƯỢNG (gói WBS 5.x).
 *
 * Chín công thức đọc thẳng chuỗi giá (FR-12): ba dải Bollinger cùng %B, ATR theo Wilder,
 * stochastic %K, VWAP, độ biến động lịch sử năm hoá và tỷ lệ khối lượng.
 *
 * Ba điều đáng nhớ khi đọc file này:
 *
 *   1. KHÔNG công thức nào đọc `ctx.series` thô. Tất cả đi qua `requireCloses` / `requireBars`
 *      của `series-utils.ts` (hoặc hai lớp bọc `requireOhlc` / `requireVolumeBars` ngay dưới),
 *      nên thiếu phiên thì ra MISSING_SERIES chứ không ra một con số dựng từ chuỗi cụt.
 *   2. Độ lệch chuẩn dùng cho Bollinger chia n (`populationStdDev`), đúng như Bollinger: n phiên
 *      trong cửa sổ là cả tổng thể mà dải mô tả. Tới 16/10/2026 nó chia n − 1 (`sampleStdDev`), lệch
 *      với chính nguồn màn trích; chủ dự án khoanh "n − 1" trong khung cách tính của dải trên và chốt
 *      Q1 ở `REVIEW-2.md`. Bảng giá nào chia n − 1 sẽ ra dải rộng hơn của ta một chút — đã ghi trong
 *      mô tả biến và sai lầm thường gặp. Độ biến động lịch sử vẫn dùng `sampleStdDev`: đó là ước
 *      lượng từ mẫu lợi suất, quy ước khác hẳn.
 *   3. Chuỗi xếp phiên CŨ trước, phiên MỚI CUỐI — cùng chiều bảng WF-05.
 *
 * Số trong `tests[]` tính bằng script Node độc lập (viết lại từ định nghĩa gốc, không import
 * file này) rồi mới chép vào, đúng luật của README thư viện công thức. Chuỗi kiểm cố ý ngắn và
 * số tròn để người rà soát tính tay đối chiếu được.
 */

import { fail, ok } from '../calc-output';
import type { CalcContext, FormulaModule } from '../calc/types';
import { displaySeriesDate, parseSeriesDate, type SeriesRow } from '../price-series';
import type { FormulaSource } from '../registry/types';
import type { Bilingual, CalcOutput, CalcWarning, VariableSpec } from '../types';
import { atField, divideByZero, meaningless, missingSeries } from '../warnings';
import { FPT_2026, nenViDu, phienViDu } from './chuoi-vi-du';
import {
  logReturns,
  mean,
  populationStdDev,
  requireBars,
  requireCloses,
  sampleStdDev,
} from './series-utils';
import { SOURCE_CFA, sliderVar, withSymbol } from './shared';

/*
 * ── Nguồn tham khảo của cả nhóm (FR-04) ────────────────────────────────────────────────
 */

const SOURCE_BOLLINGER: FormulaSource = {
  label: {
    vi: 'John Bollinger - Bollinger on Bollinger Bands (McGraw-Hill, 2001), phần II: Dải Bollinger',
    en: 'John Bollinger - Bollinger on Bollinger Bands (McGraw-Hill, 2001), Part II: The Bollinger Bands',
  },
};

const SOURCE_WILDER: FormulaSource = {
  label: {
    vi: 'J. Welles Wilder Jr. - New Concepts in Technical Trading Systems (Trend Research, 1978), phần Average True Range',
    en: 'J. Welles Wilder Jr. - New Concepts in Technical Trading Systems (Trend Research, 1978), the Average True Range section',
  },
};

const SOURCE_MURPHY: FormulaSource = {
  label: {
    vi: 'John J. Murphy - Technical Analysis of the Financial Markets (New York Institute of Finance, 1999)',
    en: 'John J. Murphy - Technical Analysis of the Financial Markets (New York Institute of Finance, 1999)',
  },
};

const SOURCE_HULL: FormulaSource = {
  label: {
    vi: 'John C. Hull - Options, Futures, and Other Derivatives (Pearson), mục "Estimating volatility from historical data"',
    en: 'John C. Hull - Options, Futures, and Other Derivatives (Pearson), the "Estimating volatility from historical data" section',
  },
};

const SOURCE_JOHNSON: FormulaSource = {
  label: {
    vi: 'Barry Johnson - Algorithmic Trading & DMA: An Introduction to Direct Access Trading Strategies (4Myeloma Press, 2010), phần chuẩn so sánh VWAP',
    en: 'Barry Johnson - Algorithmic Trading & DMA: An Introduction to Direct Access Trading Strategies (4Myeloma Press, 2010), the VWAP benchmark section',
  },
};

/*
 * ── Hai lớp bọc quanh requireBars ──────────────────────────────────────────────────────
 *
 * `requireBars` chỉ bảo đảm phiên có giá đóng cửa dương, nhưng ATR và stochastic còn cần giá
 * cao–thấp, VWAP còn cần khối lượng. Lọc thêm ở đây thay vì trong từng thân hàm, để cả bốn
 * công thức đếm phiên DÙNG ĐƯỢC theo cùng một cách và báo thiếu bằng cùng một câu.
 */

/** Một phiên có đủ cao – thấp – đóng cửa. */
interface OhlcBar {
  high: number;
  low: number;
  close: number;
}

/** Một phiên có đủ đóng cửa – khối lượng. Giữ cả ngày, để hình "Khối lượng từng phiên" ghi được tên phiên. */
interface VolumeBar {
  date: string;
  close: number;
  volume: number;
}

function isUsableNumber(value: number | null): value is number {
  return value !== null && Number.isFinite(value);
}

const WHAT_OHLC: Bilingual = {
  vi: 'phiên có đủ giá cao, thấp và đóng cửa',
  en: 'sessions with high, low and close prices',
};
const WHAT_VOLUME: Bilingual = {
  vi: 'phiên có đủ giá đóng cửa và khối lượng',
  en: 'sessions with close price and volume',
};

/**
 * Phiên thiếu hoặc hỏng số liệu nằm trong `min` phiên gần nhất thì báo lỗi, KHÔNG lặng lẽ loại
 * (30/11/2026, lỗi T8 của báo cáo kiểm tra; cùng cách với Beta ngày 29/10/2026).
 *
 * Loại âm thầm làm cửa sổ trượt về quá khứ: phiên cuối mới chỉ có giá đóng cửa thì %K, ATR, VWAP
 * và tỷ lệ khối lượng tả phiên TRƯỚC nó mà không một cảnh báo nào. Phiên hỏng nằm xa hơn cửa sổ
 * (khởi động của ATR…) vẫn được bỏ qua như cũ, vì nó không đổi kết quả đang tính.
 */
function phienHongTrongCuaSo(
  ctx: CalcContext,
  min: number,
  dungDuoc: (bar: SeriesRow) => boolean,
): CalcWarning | null {
  const hong = (ctx.bars ?? []).slice(-min).filter((bar) => !dungDuoc(bar)).length;
  if (hong === 0) return null;
  return meaningless(
    {
      vi: `Trong ${String(min)} phiên gần nhất có ${String(hong)} phiên thiếu hoặc sai số liệu, nên kết quả sẽ tả một phiên cũ hơn phiên cuối.`,
      en: `${String(hong)} of the last ${String(min)} sessions have missing or invalid figures, so the result would describe an older session than the last one.`,
    },
    {
      vi: 'Điền hoặc xoá phiên hỏng ở màn Bảng dữ liệu rồi tính lại.',
      en: 'Fill in or delete the faulty session on the Data table screen, then recalculate.',
    },
  );
}

/**
 * Đòi tối thiểu `min` phiên có đủ giá cao – thấp – đóng cửa.
 *
 * Phiên có giá cao nhỏ hơn giá thấp bị loại hẳn: đó là dòng mâu thuẫn, tính dao động thực
 * trên nó sẽ ra số âm hoặc số vô lý mà không ai nhìn ra. Cùng cách nghĩ với `closesOf()`
 * bên `price-series.ts` — thà bỏ dòng hỏng còn hơn tính trên dữ liệu tự mâu thuẫn.
 */
function requireOhlc(ctx: CalcContext, min: number): OhlcBar[] | CalcWarning {
  const bars = requireBars(ctx, min, WHAT_OHLC);
  if (!Array.isArray(bars)) return bars;
  const hong = phienHongTrongCuaSo(
    ctx,
    min,
    (b) =>
      isUsableNumber(b.high) && isUsableNumber(b.low) && isUsableNumber(b.close) && b.high >= b.low,
  );
  if (hong !== null) return hong;

  const usable: OhlcBar[] = [];
  for (const bar of bars) {
    const { high, low, close } = bar;
    if (!isUsableNumber(high) || !isUsableNumber(low) || !isUsableNumber(close)) continue;
    if (high < low) continue;
    usable.push({ high, low, close });
  }

  return usable.length >= min ? usable : missingSeries(min, WHAT_OHLC);
}

/** Như `requireOhlc` nhưng cho công thức cần khối lượng. Khối lượng âm là dòng hỏng, loại. */
function requireVolumeBars(ctx: CalcContext, min: number): VolumeBar[] | CalcWarning {
  const bars = requireBars(ctx, min, WHAT_VOLUME);
  if (!Array.isArray(bars)) return bars;
  const hong = phienHongTrongCuaSo(
    ctx,
    min,
    (b) => isUsableNumber(b.close) && isUsableNumber(b.volume) && b.volume >= 0,
  );
  if (hong !== null) return hong;

  const usable: VolumeBar[] = [];
  for (const bar of bars) {
    const { close, volume } = bar;
    if (!isUsableNumber(close) || !isUsableNumber(volume) || volume < 0) continue;
    usable.push({ date: bar.date, close, volume });
  }

  return usable.length >= min ? usable : missingSeries(min, WHAT_VOLUME);
}

/** Chu kỳ người dùng nhập luôn quy về số nguyên — nửa phiên thì không có nghĩa gì. */
function periodOf(raw: number): number {
  return Math.round(raw);
}

/**
 * Cảnh báo dùng chung khi chu kỳ nhập quá ngắn để phép tính còn nghĩa.
 *
 * `key` và `label` là ô chu kỳ của chính công thức gọi tới (nhãn bỏ ký hiệu cuối): câu dưới ô
 * (18/11/2026) gọi ô bằng tên của nó. Mốc 1 phiên đọc là "lớn hơn 0" (khuôn `input.errPositive`,
 * chu kỳ là số nguyên); mốc cao hơn theo khuôn `input.errMin`, kèm đơn vị như câu báo miền.
 */
function periodTooShort(
  unit: string,
  least: number,
  why: Bilingual,
  key: string,
  label: Bilingual,
): CalcOutput {
  const duoiO: Bilingual =
    least <= 1
      ? { vi: `${label.vi} lớn hơn 0.`, en: `${label.en} must be greater than 0.` }
      : {
          vi: `${label.vi} nhỏ nhất phải là ${least} phiên.`,
          en: `${label.en} must be at least ${least} sessions.`,
        };
  return fail(
    unit,
    atField(
      meaningless(
        {
          vi: `${why.vi} nên chu kỳ phải từ ${least} phiên trở lên.`,
          en: `${why.en}, so the period must be at least ${least} sessions.`,
        },
        {
          vi: `Nhập chu kỳ ít nhất ${least}.`,
          en: `Enter a period of at least ${least}.`,
        },
      ),
      key,
      duoiO,
    ),
  );
}

/*
 * ── Biến dùng chung của bốn công thức Bollinger ────────────────────────────────────────
 *
 * Bốn công thức chia nhau đúng hai ô nhập này. Khai một lần rồi dùng lại, để đổi mặc định
 * hay đổi lời mô tả thì cả bốn màn đổi theo — `VariableSpec` chỉ được đọc, không ai sửa nó.
 */

const BOLLINGER_PERIOD: VariableSpec = sliderVar(
  'period',
  { vi: 'Chu kỳ dải Bollinger', en: 'Bollinger band period' },
  'phiên',
  20,
  5,
  500,
  1,
  {
    integer: true,
    description: {
      vi: 'Số phiên tính đường giữa và độ lệch chuẩn. Bollinger dùng 20 phiên; chuỗi giá phải có ít nhất bấy nhiêu phiên mới tính được.',
      en: 'Number of sessions used for the middle line and standard deviation. Bollinger uses 20 sessions; the price series must have at least that many sessions to compute it.',
    },
  },
);

const BOLLINGER_K: VariableSpec = sliderVar(
  'k',
  { vi: 'Hệ số nhân độ lệch chuẩn', en: 'Standard deviation multiplier' },
  'lần',
  2,
  /*
   * 0,1 tới 10, bước 0,1 (16/11/2026): điều kiện của công thức chỉ là k > 0; 0,5 – 4 cũ là khoảng
   * cho tay kéo. Bước 0,1 để lưới của biểu đồ (tính từ min) còn đi qua đúng 1, 2, 3.
   */
  0.1,
  10,
  0.1,
  {
    description: {
      vi: 'Bollinger dùng 2. Độ lệch chuẩn ở đây chia cho n, đúng cách Bollinger tính; bảng giá nào chia cho n − 1 sẽ ra dải rộng hơn một chút.',
      en: 'Bollinger uses 2. The standard deviation here divides by n, as Bollinger computes it; a price table that divides by n − 1 instead will produce a slightly wider band.',
    },
  },
);

/** Cả bốn công thức Bollinger cùng cần ba con số này, tính đúng một lần cho khỏi lệch nhau. */
interface BollingerParts {
  middle: number;
  deviation: number;
  /** σ trơn, chưa nhân k — ký hiệu `σ_n` của hình, cho dải thay số (16/10/2026). */
  sigma: number;
  last: number;
}

/**
 * Các con số của dải Bollinger cho dải thay số: đường giữa, σ, hai dải, giá phiên cuối. Một chỗ cho
 * cả bốn công thức Bollinger, để bốn dải in cùng một bộ số với cùng một tên khoá.
 */
function bollingerExtras(parts: BollingerParts): Record<string, number> {
  return {
    duongGiua: parts.middle,
    sigma: parts.sigma,
    tren: parts.middle + parts.deviation,
    duoi: parts.middle - parts.deviation,
    gia: parts.last,
  };
}

function bollingerParts(ctx: CalcContext, period: number, k: number): BollingerParts | CalcWarning {
  const closes = requireCloses(ctx, period);
  if (!Array.isArray(closes)) return closes;

  const window = closes.slice(-period);
  const last = window[window.length - 1];
  if (last === undefined) return missingSeries(period);

  return {
    middle: mean(window),
    deviation: k * populationStdDev(window),
    sigma: populationStdDev(window),
    last,
  };
}

/*
 * ── Chuỗi dùng cho ca kiểm ─────────────────────────────────────────────────────────────
 *
 * Giữ ở đây chứ không rải vào từng ca: mười phiên số tròn dưới đây cộng trừ tay được, nên
 * người rà soát đối chiếu được kết quả mà không phải chạy chương trình. Chín `example` thì
 * dùng chuỗi giá THẬT của FPT trong `market-series-2026.ts` chứ không dùng chuỗi ở đây.
 */

/** Mười phiên số tròn: trung bình 104,6 · độ lệch chuẩn (chia n) 3,0397. */
const CLOSES_KIEM = [100, 102, 101, 103, 105, 104, 106, 108, 107, 110] as const;

/** Chuỗi cụt để kiểm nhánh thiếu phiên. */
const CLOSES_NGAN = [100, 102, 101, 105, 104] as const;

/** Chuỗi phẳng lì — độ lệch chuẩn bằng 0, dải co lại thành một đường. */
const CLOSES_PHANG = [100, 100, 100, 100, 100, 100, 100, 100, 100, 100] as const;

/** Chuỗi kiểm của độ biến động: mười một phiên. */
const CLOSES_KIEM_11 = [...CLOSES_KIEM, 109] as const;

function bar(
  date: string,
  open: number,
  high: number,
  low: number,
  close: number,
  volume: number,
): SeriesRow {
  return { date, open, high, low, close, volume };
}

/** Sáu phiên OHLCV số tròn — dao động thực lần lượt là 6, 5, 5, 6, 5. */
const BARS_KIEM: ReadonlyArray<SeriesRow> = [
  bar('01/06', 101, 105, 100, 102, 1_000_000),
  bar('02/06', 102, 107, 101, 106, 1_200_000),
  bar('03/06', 106, 109, 104, 105, 800_000),
  bar('04/06', 105, 108, 103, 107, 1_000_000),
  bar('05/06', 107, 112, 106, 111, 1_000_000),
  bar('08/06', 111, 113, 108, 110, 2_000_000),
];

/** Ba phiên đầu của chuỗi trên — dùng cho ca thiếu phiên. */
const BARS_NGAN: ReadonlyArray<SeriesRow> = BARS_KIEM.slice(0, 3);

/** Năm phiên kịch trần: cao = thấp = đóng cửa, biên độ bằng 0. */
const BARS_KICH_TRAN: ReadonlyArray<SeriesRow> = [
  bar('01/06', 100, 100, 100, 100, 500_000),
  bar('02/06', 100, 100, 100, 100, 500_000),
  bar('03/06', 100, 100, 100, 100, 500_000),
  bar('04/06', 100, 100, 100, 100, 500_000),
  bar('05/06', 100, 100, 100, 100, 500_000),
];

/** Sáu phiên bị dán thiếu cột khối lượng nên điền 0 — mọi tổng khối lượng đều bằng 0. */
const BARS_KHONG_KHOI_LUONG: ReadonlyArray<SeriesRow> = BARS_KIEM.map((row) => ({
  ...row,
  volume: 0,
}));

/*
 * ── 1. Dải Bollinger trên ──────────────────────────────────────────────────────────────
 */

export const DAI_BOLLINGER_TREN: FormulaModule = {
  spec: {
    id: 'dai-bollinger-tren',
    categoryId: 'technical',
    name: { vi: 'Dải Bollinger trên', en: 'Upper Bollinger band' },
    description: {
      vi: 'Mức giá nằm trên đường trung bình đúng k lần độ lệch chuẩn của chính chuỗi giá.',
      en: 'The price level sitting above the moving average by exactly k times the standard deviation of the price series itself.',
    },
    latex: 'BB_{tren} = SMA_{n} + k \\cdot \\sigma_{n}',
    expression: {
      vi: 'Dải trên = Trung bình n phiên + Hệ số k × Độ lệch chuẩn của n phiên đó',
      en: 'Upper band = n-session average + Multiplier k × Standard deviation of those n sessions',
    },
    substitution: '{@duongGiua} + {k} × {@sigma}',
    symbols: [
      {
        latex: 'BB_{tren}',
        meaning: {
          vi: 'dải Bollinger trên, ₫',
          en: 'upper Bollinger band, ₫',
        },
      },
      {
        latex: 'SMA_{n}',
        meaning: {
          vi: 'trung bình cộng giá đóng cửa n phiên gần nhất, là đường giữa, ₫',
          en: 'simple average of the last n closes, the middle line, ₫',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'chu kỳ dải Bollinger, Bollinger dùng 20 phiên',
          en: 'Bollinger band period, Bollinger uses 20 sessions',
        },
      },
      {
        latex: 'k',
        meaning: {
          vi: 'hệ số nhân độ lệch chuẩn, Bollinger dùng hệ số 2',
          en: 'standard deviation multiplier, Bollinger uses 2',
        },
      },
      {
        latex: '\\sigma_{n}',
        meaning: {
          vi: 'độ lệch chuẩn của giá đóng cửa n phiên đó, chia cho n, ₫',
          en: 'population standard deviation of those n closes, squares divided by n, not n − 1, ₫',
        },
      },
    ],
    chartType: 'candlestick',
    /* Kết quả là một mức giá của chính mã: đường theo thời gian mời thêm dạng Nến. */
    priceLevel: true,
    level: 'basic',
    tags: ['bollinger', 'dai tren', 'upper band', 'bien dong', 'ky thuat'],
    resultUnit: '₫',
    variables: [withSymbol(BOLLINGER_PERIOD, 'n'), withSymbol(BOLLINGER_K, 'k')],
    explanation: {
      meaning: {
        vi: 'Ranh giới trên của vùng giá "bình thường": dải tự nở ra khi thị trường động và tự co lại khi thị trường lặng, vì khoảng cách từ đường giữa lên tới nó đúng bằng k lần độ lệch chuẩn của giá.',
        en: 'The upper boundary of the "normal" price zone: the band widens on its own when the market is volatile and narrows when it is quiet, because its distance from the middle line is exactly k times the standard deviation of price.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đặt cảnh báo giá cho một mã trên ứng dụng và muốn biết tới mức giá bao nhiêu thì được coi là cao bất thường so với chính nó trong mấy tuần gần đây.',
        en: 'Use it when you set a price alert for a stock in your trading app and want to know at what price it would count as unusually high compared with its own last few weeks.',
      },
      howToRead: {
        vi: 'So với giá đóng cửa phiên gần nhất của mã: giá chạm hoặc vượt lên trên con số này nghĩa là giá đã ra tới mép trên vùng lên xuống quen thuộc của n phiên vừa qua, còn thấp hơn là giá chưa chạm tới mép trên ấy.',
        en: "Compared with the stock's latest closing price: a close at or above this figure means the price has reached the top edge of its usual range over the last n sessions, and a close below it means the price has not yet reached that top edge.",
      },
      commonMistakes: {
        vi: 'Coi chạm dải trên là tín hiệu bán. Bollinger nói rõ dải chỉ mô tả vùng giá, không phải lệnh mua bán. Ngoài ra độ lệch chuẩn ở đây chia cho n như Bollinger, một số bảng giá chia cho n − 1 nên dải của họ rộng hơn chút ít.',
        en: 'Treating a touch of the upper band as a sell signal. Bollinger himself made clear the band only describes a price zone, not a buy or sell order. Also, the standard deviation here divides by n, as Bollinger does; some price tables divide by n − 1 instead, so their bands come out slightly wider.',
      },
    },
    example: {
      title: {
        vi: 'Dải trên của FPT trên chuỗi 250 phiên 12/09/2025–15/09/2026, chu kỳ 20 phiên, k = 2',
        en: 'FPT upper band over the 250 sessions from 2025-09-12 to 2026-09-15, period 20, k = 2',
      },
      inputs: { period: 20, k: 2 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 74_901.5,
      note: {
        vi: 'So với giá đóng cửa phiên cuối của FPT là 72.700 ₫: dải trên 74.901,5 ₫ cao hơn giá 2.201,5 ₫, bằng 3,03% giá, tức giá chưa chạm tới mép trên vùng lên xuống quen thuộc của 20 phiên vừa qua.',
        en: "Compared with FPT's last closing price of 72,700 ₫: the upper band at 74,901.5 ₫ is 2,201.5 ₫ higher, 3.03% of the price, so the price has not reached the top edge of its usual range over the past 20 sessions.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'mười phiên số tròn, chu kỳ 10 và k = 2',
        inputs: { period: 10, k: 2 },
        series: CLOSES_KIEM,
        expected: 110.6795,
      },
      {
        name: 'hạ k xuống 1 thì dải trên tụt lại gần đường giữa',
        inputs: { period: 10, k: 1 },
        series: CLOSES_KIEM,
        expected: 107.6397,
      },
      {
        name: 'chu kỳ 5 chỉ lấy năm phiên cuối nên dải trên khác hẳn',
        inputs: { period: 5, k: 2 },
        series: CLOSES_KIEM,
        expected: 111,
      },
      {
        name: 'chuỗi phẳng thì dải co lại đúng bằng đường giữa',
        inputs: { period: 10, k: 2 },
        series: CLOSES_PHANG,
        expected: 100,
      },
      {
        name: 'chỉ có 5 phiên mà đòi chu kỳ 10 thì thiếu chuỗi',
        inputs: { period: 10, k: 2 },
        series: CLOSES_NGAN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_BOLLINGER, SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const unit = '₫';
    const period = periodOf(v('period'));
    if (period < 2) {
      return periodTooShort(
        unit,
        2,
        {
          vi: 'Một phiên thì không có độ phân tán nào để đo',
          en: 'A single session has no dispersion to measure',
        },
        'period',
        BOLLINGER_PERIOD.label,
      );
    }

    const parts = bollingerParts(ctx, period, v('k'));
    if (!('middle' in parts)) return fail(unit, parts);

    return ok(parts.middle + parts.deviation, unit, { extras: bollingerExtras(parts) });
  },
};

/*
 * ── 2. Dải Bollinger dưới ──────────────────────────────────────────────────────────────
 */

export const DAI_BOLLINGER_DUOI: FormulaModule = {
  spec: {
    id: 'dai-bollinger-duoi',
    categoryId: 'technical',
    name: { vi: 'Dải Bollinger dưới', en: 'Lower Bollinger band' },
    description: {
      vi: 'Mức giá nằm dưới đường trung bình đúng k lần độ lệch chuẩn của chính chuỗi giá.',
      en: 'The price level sitting below the moving average by exactly k times the standard deviation of the price series itself.',
    },
    latex: 'BB_{duoi} = SMA_{n} - k \\cdot \\sigma_{n}',
    expression: {
      vi: 'Dải dưới = Trung bình n phiên − Hệ số k × Độ lệch chuẩn của n phiên đó',
      en: 'Lower band = n-session average − Multiplier k × Standard deviation of those n sessions',
    },
    substitution: '{@duongGiua} − {k} × {@sigma}',
    symbols: [
      {
        latex: 'BB_{duoi}',
        meaning: {
          vi: 'dải Bollinger dưới, ₫',
          en: 'lower Bollinger band, ₫',
        },
      },
      {
        latex: 'SMA_{n}',
        meaning: {
          vi: 'trung bình cộng giá đóng cửa n phiên gần nhất, là đường giữa, ₫',
          en: 'simple average of the last n closes, the middle line, ₫',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'chu kỳ dải Bollinger, Bollinger dùng 20 phiên',
          en: 'Bollinger band period, Bollinger uses 20 sessions',
        },
      },
      {
        latex: 'k',
        meaning: {
          vi: 'hệ số nhân độ lệch chuẩn, Bollinger dùng hệ số 2',
          en: 'standard deviation multiplier, Bollinger uses 2',
        },
      },
      {
        latex: '\\sigma_{n}',
        meaning: {
          vi: 'độ lệch chuẩn của giá đóng cửa n phiên đó, chia cho n, ₫',
          en: 'population standard deviation of those n closes, squares divided by n, not n − 1, ₫',
        },
      },
    ],
    chartType: 'candlestick',
    /* Kết quả là một mức giá của chính mã: đường theo thời gian mời thêm dạng Nến. */
    priceLevel: true,
    level: 'basic',
    tags: ['bollinger', 'dai duoi', 'lower band', 'bien dong', 'ky thuat'],
    resultUnit: '₫',
    variables: [withSymbol(BOLLINGER_PERIOD, 'n'), withSymbol(BOLLINGER_K, 'k')],
    explanation: {
      meaning: {
        vi: 'Ranh giới dưới của vùng giá "bình thường", đối xứng với dải trên qua đường trung bình n phiên.',
        en: 'The lower boundary of the "normal" price zone, mirroring the upper band around the n-session moving average.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đang giữ một mã bị bán mạnh và muốn biết tới mức giá nào thì đã là thấp bất thường so với chính nó mấy tuần qua, chứ không chỉ là một nhịp lên xuống quen.',
        en: 'Use it when you hold a stock that is being sold off hard and want to know at what price it would count as unusually low for that stock over the past few weeks, rather than just one of its usual swings.',
      },
      howToRead: {
        vi: 'So với giá đóng cửa phiên gần nhất: giá chạm hoặc rơi xuống dưới con số này nghĩa là giá đã ra tới mép dưới vùng dao động thường ngày của mã trong n phiên qua, còn cao hơn là giá chưa chạm tới mép ấy.',
        en: "Compared with the latest closing price: a close at or below this figure means the price has dropped to the bottom edge of the stock's everyday range over the past n sessions, and a close above it means the price has not reached that edge.",
      },
      commonMistakes: {
        vi: 'Mua chỉ vì giá chạm dải dưới. Dải mô tả độ phân tán của giá, không nói gì về việc doanh nghiệp đang tốt hay xấu - chạm dải dưới trong xu hướng giảm là chuyện bình thường.',
        en: 'Buying just because price touched the lower band. The band describes price dispersion, not whether the business is doing well or poorly - touching the lower band during a downtrend is entirely normal.',
      },
    },
    example: {
      title: {
        vi: 'Dải dưới của FPT trên chuỗi 250 phiên 12/09/2025–15/09/2026, chu kỳ 20 phiên, k = 2',
        en: 'FPT lower band over the 250 sessions from 2025-09-12 to 2026-09-15, period 20, k = 2',
      },
      inputs: { period: 20, k: 2 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 68_218.5,
      note: {
        vi: 'So với giá đóng cửa phiên cuối của FPT là 72.700 ₫: dải dưới 68.218,5 ₫ thấp hơn giá 4.481,5 ₫, bằng 6,16% giá, tức giá còn cách xa mép dưới vùng dao động thường ngày của 20 phiên vừa qua, vì đang nằm trên cả đường giữa 71.560 ₫.',
        en: "Compared with FPT's last closing price of 72,700 ₫: the lower band at 68,218.5 ₫ is 4,481.5 ₫ lower, 6.16% of the price, so the price is still well clear of the bottom edge of its usual range over the past 20 sessions, since it sits over even the 71,560 ₫ middle line.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'mười phiên số tròn, chu kỳ 10 và k = 2',
        inputs: { period: 10, k: 2 },
        series: CLOSES_KIEM,
        expected: 98.5205,
      },
      {
        name: 'hạ k xuống 1 thì dải dưới nhích lên gần đường giữa',
        inputs: { period: 10, k: 1 },
        series: CLOSES_KIEM,
        expected: 101.5603,
      },
      {
        name: 'chu kỳ 5 chỉ lấy năm phiên cuối',
        inputs: { period: 5, k: 2 },
        series: CLOSES_KIEM,
        expected: 103,
      },
      {
        name: 'chỉ có 5 phiên mà đòi chu kỳ 10 thì thiếu chuỗi',
        inputs: { period: 10, k: 2 },
        series: CLOSES_NGAN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_BOLLINGER, SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const unit = '₫';
    const period = periodOf(v('period'));
    if (period < 2) {
      return periodTooShort(
        unit,
        2,
        {
          vi: 'Một phiên thì không có độ phân tán nào để đo',
          en: 'A single session has no dispersion to measure',
        },
        'period',
        BOLLINGER_PERIOD.label,
      );
    }

    const parts = bollingerParts(ctx, period, v('k'));
    if (!('middle' in parts)) return fail(unit, parts);

    return ok(parts.middle - parts.deviation, unit, { extras: bollingerExtras(parts) });
  },
};

/*
 * ── 3. Độ rộng dải Bollinger ───────────────────────────────────────────────────────────
 */

export const DO_RONG_DAI_BOLLINGER: FormulaModule = {
  spec: {
    id: 'do-rong-dai-bollinger',
    categoryId: 'technical',
    name: { vi: 'Độ rộng dải Bollinger', en: 'Bollinger bandwidth' },
    description: {
      vi: 'Khoảng cách giữa hai dải, quy ra phần trăm của đường giữa để so được các mã.',
      en: 'The gap between the two bands, expressed as a percentage of the middle line so different stocks can be compared.',
    },
    latex: 'BW = \\frac{BB_{tren} - BB_{duoi}}{SMA_{n}} \\times 100',
    expression: {
      vi: 'Độ rộng dải = (Dải trên − Dải dưới) ÷ Đường giữa × 100',
      en: 'Bandwidth = (Upper band − Lower band) ÷ Middle line × 100',
    },
    substitution: '({@tren} − {@duoi}) ÷ {@duongGiua} × 100',
    symbols: [
      {
        latex: 'BW',
        meaning: {
          vi: 'độ rộng dải Bollinger, % của đường giữa',
          en: 'Bollinger bandwidth, as % of the middle line',
        },
      },
      {
        latex: 'BB_{tren}',
        meaning: {
          vi: 'dải trên: đường giữa cộng hệ số nhân × độ lệch chuẩn của chu kỳ, ₫',
          en: 'upper band: middle line plus multiplier × standard deviation of the period, ₫',
        },
      },
      {
        latex: 'BB_{duoi}',
        meaning: {
          vi: 'dải dưới: đường giữa trừ hệ số nhân × độ lệch chuẩn của chu kỳ, ₫',
          en: 'lower band: middle line minus multiplier × standard deviation of the period, ₫',
        },
      },
      {
        latex: 'SMA_{n}',
        meaning: {
          vi: 'đường giữa, tức trung bình cộng giá đóng cửa n phiên gần nhất, ₫',
          en: 'middle line, the simple average of the last n closes, ₫',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'chu kỳ dải Bollinger, phiên',
          en: 'Bollinger band period, in sessions',
        },
      },
      {
        latex: '100',
        meaning: {
          vi: 'đổi ra phần trăm',
          en: 'converts to percent',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['bollinger', 'do rong dai', 'bandwidth', 'that nut', 'squeeze', 'bien dong'],
    resultUnit: '%',
    variables: [withSymbol(BOLLINGER_PERIOD, 'n'), BOLLINGER_K],
    explanation: {
      meaning: {
        vi: 'Một con số cho biết dải rộng hay hẹp so với đường giữa: chia cho đường giữa nên cổ phiếu giá thấp và cổ phiếu giá cao so sánh với nhau được.',
        en: 'A single number showing how wide or narrow the band is relative to the middle line: dividing by the middle line makes a low-priced stock comparable with a high-priced one.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn thấy một mã mấy tuần nay đi ngang lặng lẽ, giá co vào một khoảng hẹp, và muốn một con số cho biết khoảng ấy đã hẹp tới mức nào.',
        en: 'Use it when you notice a stock drifting quietly sideways for weeks, its price squeezed into a narrow range, and want a single number for how narrow that range has become.',
      },
      howToRead: {
        vi: 'So với độ rộng của chính mã này ở những tháng trước: nhỏ hơn nghĩa là giá đang co vào một khoảng hẹp hơn thường lệ, lớn hơn là giá đang lên xuống mạnh hơn thường lệ. Đúng 0 nghĩa là giá đóng cửa không đổi suốt n phiên, không phải lỗi.',
        en: "Compared with this stock's own width in earlier months: smaller means the price is squeezed into a tighter range than usual, larger means it is swinging harder than usual. Exactly 0 means the closing price did not change at all over the n sessions, not an error.",
      },
      commonMistakes: {
        vi: 'Đoán hướng từ độ rộng. Dải bóp chỉ nói biến động đang thấp, hoàn toàn không nói giá sắp lên hay xuống. Cũng đừng so độ rộng của hai mã có chu kỳ tính khác nhau.',
        en: 'Guessing direction from the bandwidth. A squeeze only says volatility is low - it says nothing about whether price is about to rise or fall. Also avoid comparing the bandwidth of two stocks computed with different periods.',
      },
    },
    example: {
      title: {
        vi: 'Độ rộng dải của FPT trên chuỗi 250 phiên 12/09/2025–15/09/2026, chu kỳ 20 phiên, k = 2',
        en: 'FPT bandwidth over the 250 sessions from 2025-09-12 to 2026-09-15, period 20, k = 2',
      },
      inputs: { period: 20, k: 2 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 9.339,
      note: {
        vi: 'So với độ rộng dải của chính FPT trong năm qua, từ 4,96% đến 34,73%: 9,34% nằm ở khoảng giữa, hẹp hơn 145 trong 230 phiên trước đó, tức giá FPT đang lên xuống ở mức bình thường của nó, dải chưa bóp hẹp bất thường mà cũng chưa nở rộng.',
        en: "Compared with FPT's own bandwidth over the past year, from 4.96% to 34.73%: 9.34% sits in the middle ground, narrower than in 145 of the 230 earlier sessions, so FPT's price is moving by its usual amount, with the bands neither unusually squeezed nor unusually wide.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'mười phiên số tròn, chu kỳ 10 và k = 2',
        inputs: { period: 10, k: 2 },
        series: CLOSES_KIEM,
        expected: 11.6242,
      },
      {
        name: 'hạ k xuống 1 thì độ rộng giảm đúng một nửa',
        inputs: { period: 10, k: 1 },
        series: CLOSES_KIEM,
        expected: 5.8121,
      },
      {
        name: 'chuỗi phẳng lì thì độ rộng đúng bằng 0: đây là số thật, không phải lỗi',
        inputs: { period: 10, k: 2 },
        series: CLOSES_PHANG,
        expected: 0,
      },
      {
        name: 'chỉ có 5 phiên mà đòi chu kỳ 10 thì thiếu chuỗi',
        inputs: { period: 10, k: 2 },
        series: CLOSES_NGAN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_BOLLINGER, SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const unit = '%';
    const period = periodOf(v('period'));
    if (period < 2) {
      return periodTooShort(
        unit,
        2,
        {
          vi: 'Một phiên thì không có độ phân tán nào để đo',
          en: 'A single session has no dispersion to measure',
        },
        'period',
        BOLLINGER_PERIOD.label,
      );
    }

    const parts = bollingerParts(ctx, period, v('k'));
    if (!('middle' in parts)) return fail(unit, parts);

    // Đường giữa luôn dương vì `usableCloses` đã loại mọi giá ≤ 0, nên phép chia này an toàn;
    // dù có lọt thì `ok()` vẫn chặn giá trị không hữu hạn trước khi ra tới màn.
    return ok(((2 * parts.deviation) / parts.middle) * 100, unit, {
      extras: bollingerExtras(parts),
    });
  },
};

/*
 * ── 4. ATR — dao động thực trung bình ──────────────────────────────────────────────────
 */

export const ATR_DAO_DONG_THUC: FormulaModule = {
  spec: {
    id: 'atr-dao-dong-thuc',
    categoryId: 'technical',
    name: { vi: 'ATR - dao động thực trung bình', en: 'ATR - average true range (Wilder)' },
    description: {
      vi: 'Biên độ một phiên thường đi được bao nhiêu đồng, đã tính cả khoảng nhảy giá so với phiên trước.',
      en: 'How many dong a session typically moves, including any price gap versus the previous session.',
    },
    latex:
      'TR_t = \\max(H_t - L_t,\\ |H_t - C_{t-1}|,\\ |L_t - C_{t-1}|), \\quad ATR_t = \\frac{(n-1) ATR_{t-1} + TR_t}{n}',
    /*
     * Hai vế của hình thành hai DÒNG (luật 6, 18/09/2026), và vế sau được VIẾT LẠI: bản cũ
     * "ATR = trung bình làm mượt Wilder của dao động thực" kể ý chứ không đọc ra phép tính trong
     * hình. Nay đọc đúng `((n − 1) × ATR trước + TR) ÷ n`, cũng đúng cách `calc` làm mượt. Gọi `n`
     * là "Chu kỳ ATR" cho trùng từng chữ với nhãn ô nhập và dòng bảng ký hiệu.
     */
    expression: {
      vi: 'Dao động thực phiên này = số lớn nhất trong (Cao − Thấp), |Cao − Đóng cửa phiên trước|, |Thấp − Đóng cửa phiên trước|\nATR phiên này = ((Chu kỳ ATR − 1) × ATR phiên trước + Dao động thực phiên này) ÷ Chu kỳ ATR',
      en: "This session's true range = the largest of (High − Low), |High − Previous close|, |Low − Previous close|\nThis session's ATR = ((ATR period − 1) × Previous ATR + This session's true range) ÷ ATR period",
    },
    /*
     * Hai vế của hình gộp vào một dòng: `TR_t` trong vế ATR được thay bằng chính định nghĩa của nó —
     * số lớn nhất trong ba khoảng cách của phiên cuối (16/10/2026).
     */
    substitution:
      '(({period} − 1) × {@atrTruoc} + max({@h} − {@l}; |{@h} − {@cTruoc}|; |{@l} − {@cTruoc}|)) ÷ {period}',
    symbols: [
      {
        latex: 'ATR_t',
        meaning: {
          vi: 'ATR tại phiên t, tức dao động thực trung bình, ₫',
          en: 'ATR at session t, the average true range, ₫',
        },
      },
      {
        latex: 'TR_t',
        meaning: {
          vi: 'dao động thực của phiên t, lấy số lớn nhất trong ba khoảng cách, ₫',
          en: 'true range of session t, the largest of three gaps, ₫',
        },
      },
      {
        latex: 'H_t',
        meaning: {
          vi: 'giá cao nhất trong phiên t, ₫',
          en: 'high of session t, ₫',
        },
      },
      {
        latex: 'L_t',
        meaning: {
          vi: 'giá thấp nhất trong phiên t, ₫',
          en: 'low of session t, ₫',
        },
      },
      {
        latex: 'C_{t-1}',
        meaning: {
          vi: 'giá đóng cửa phiên liền trước, ₫',
          en: 'close of the previous session, ₫',
        },
      },
      {
        latex: 't',
        meaning: {
          vi: 'phiên đang xét',
          en: 'the session being examined',
        },
      },
      {
        latex: 'ATR_{t-1}',
        meaning: {
          vi: 'ATR của phiên liền trước, riêng phiên đầu lấy trung bình n dao động thực đầu tiên',
          en: 'ATR of the previous session, seeded by averaging the first n true ranges',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'chu kỳ ATR, Wilder dùng 14 phiên',
          en: 'ATR period, Wilder uses 14 sessions',
        },
      },
      {
        latex: 'n-1',
        meaning: {
          vi: 'trọng số Wilder: giữ n − 1 phần ATR cũ, thêm 1 phần dao động mới',
          en: 'Wilder weighting: keep n − 1 parts of the old ATR, add 1 part of the new range',
        },
      },
    ],
    chartType: 'candlestick',
    level: 'basic',
    tags: ['atr', 'dao dong thuc', 'true range', 'wilder', 'bien do', 'cat lo'],
    resultUnit: '₫',
    /*
     * Hình "Dao động thực và ATR" (26/10/2026): ATR (chính kết quả) theo từng phiên, trên nền dao động
     * thực của từng phiên mà nó làm mượt — nét mảnh, vì là bối cảnh.
     */
    componentLines: {
      label: { vi: 'Dao động thực và ATR', en: 'True range and ATR' },
      axis: { vi: 'Biên độ giá', en: 'Price range' },
      unit: '₫',
      lines: [
        {
          label: { vi: 'ATR {n} phiên', en: '{n}-session ATR' },
          periodKey: 'period',
          tone: 'primary',
        },
        {
          key: 'tr',
          label: { vi: 'Dao động thực từng phiên', en: 'True range per session' },
          tone: 'muted',
          thin: true,
        },
      ],
    },
    variables: [
      sliderVar('period', { vi: 'Chu kỳ ATR (n)', en: 'ATR period (n)' }, 'phiên', 14, 5, 500, 1, {
        integer: true,
        description: {
          vi: 'Wilder dùng 14 phiên. Chuỗi phải có ít nhất chu kỳ + 1 phiên, vì phiên đầu tiên chưa có giá đóng cửa hôm trước để tính dao động thực.',
          en: 'Wilder uses 14 sessions. The series must have at least period + 1 sessions, since the first session has no prior close from which to compute a true range.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Thước đo biên độ một phiên tính bằng đồng, cộng cả phần giá nhảy qua đêm - nên nó phản ánh rủi ro thật hơn là lấy giá cao trừ giá thấp.',
        en: "A measure of a session's range in dong that also includes overnight price gaps - so it reflects real risk better than simply taking high minus low.",
      },
      whenToUse: {
        vi: 'Dùng khi bạn sắp đặt lệnh cắt lỗ hay chốt lời cho một mã và muốn biết một phiên bình thường giá của nó lên xuống khoảng bao nhiêu đồng.',
        en: "Use it when you are about to set a stop-loss or take-profit order and want to know roughly how many dong the stock's price moves in an ordinary session.",
      },
      howToRead: {
        vi: 'So với khoảng cách từ giá mua tới mức cắt lỗ bạn định đặt: khoảng cách ấy nhỏ hơn con số này nghĩa là chỉ một phiên lên xuống bình thường cũng có thể chạm mức cắt lỗ, lớn hơn thì một phiên bình thường thường chưa chạm tới.',
        en: 'Compared with the gap between your buying price and the stop-loss level you plan to set: a gap smaller than this figure means one ordinary session could reach your stop-loss, and a larger gap means a single ordinary session usually falls short of it.',
      },
      commonMistakes: {
        vi: 'So ATR giữa hai mã có thị giá khác xa nhau: 500 ₫ trên cổ phiếu 26.000 ₫ khác hẳn 500 ₫ trên cổ phiếu 200.000 ₫. Muốn so thì chia ATR cho giá.',
        en: 'Comparing ATR across two stocks with very different prices: 500 ₫ on a 26,000 ₫ stock is nothing like 500 ₫ on a 200,000 ₫ stock. To compare, divide ATR by price.',
      },
    },
    example: {
      title: {
        vi: 'ATR của FPT trên chuỗi 250 phiên 12/09/2025–15/09/2026, chu kỳ 14 phiên theo Wilder',
        en: 'FPT ATR over the 250 sessions from 2025-09-12 to 2026-09-15, Wilder period 14',
      },
      inputs: { period: 14 },
      get bars() {
        return nenViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 1_502.87,
      note: {
        vi: 'So với giá đóng cửa phiên cuối của FPT là 72.700 ₫: 1.502,87 ₫ bằng 2,07% giá, tức gần đây mỗi phiên giá FPT thường lên xuống trong một khoảng rộng chừng ấy. Đây là mức bình quân, riêng phiên 15/09/2026 chỉ có dao động thực 1.000 ₫.',
        en: "Compared with FPT's last close of 72,700 ₫: 1,502.87 ₫ is 2.07% of the price, so lately FPT's price has typically moved within a range that wide each session. This is an average, and the 2026-09-15 session on its own had a true range of only 1,000 ₫.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'sáu phiên số tròn, chu kỳ 5: trung bình của 6, 5, 5, 6, 5',
        inputs: { period: 5 },
        bars: BARS_KIEM,
        expected: 5.4,
      },
      {
        name: 'chu kỳ 3 thì mồi bằng ba dao động đầu rồi làm mượt Wilder hai lần',
        inputs: { period: 3 },
        bars: BARS_KIEM,
        expected: 5.3704,
      },
      {
        name: 'ba phiên mà đòi chu kỳ 5 thì thiếu chuỗi',
        inputs: { period: 5 },
        bars: BARS_NGAN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
      {
        name: 'chưa nạp bảng phiên nào thì báo thiếu chứ không trả 0',
        inputs: { period: 14 },
        bars: [],
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_WILDER, SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const unit = '₫';
    const period = periodOf(v('period'));
    if (period < 1) {
      return periodTooShort(
        unit,
        1,
        {
          vi: 'ATR là trung bình của ít nhất một dao động thực',
          en: 'ATR is the average of at least one true range',
        },
        'period',
        { vi: 'Chu kỳ ATR', en: 'ATR period' },
      );
    }

    // Cần chu kỳ + 1 phiên: N phiên chỉ cho N−1 dao động thực vì phiên đầu chưa có giá đóng
    // cửa hôm trước để so.
    const bars = requireOhlc(ctx, period + 1);
    if (!Array.isArray(bars)) return fail(unit, bars);

    const trueRanges: number[] = [];
    for (let i = 1; i < bars.length; i += 1) {
      const current = bars[i];
      const previous = bars[i - 1];
      if (current === undefined || previous === undefined) continue;
      trueRanges.push(
        Math.max(
          current.high - current.low,
          Math.abs(current.high - previous.close),
          Math.abs(current.low - previous.close),
        ),
      );
    }

    if (trueRanges.length < period) {
      return fail(unit, missingSeries(period + 1, WHAT_OHLC));
    }

    // Wilder: mồi bằng trung bình cộng của `period` dao động đầu, rồi làm mượt dần về sau.
    let atr = mean(trueRanges.slice(0, period));
    /* ATR phiên trước bước cuối — `ATR_{t−1}` của vế đệ quy, cho dải thay số (16/10/2026). */
    let atrTruoc = Number.NaN;
    for (let i = period; i < trueRanges.length; i += 1) {
      const tr = trueRanges[i];
      if (tr === undefined) continue;
      atrTruoc = atr;
      atr = (atr * (period - 1) + tr) / period;
    }

    /*
     * Phiên cuối và giá đóng cửa phiên trước — ba khoảng cách của `TR_t`. Chuỗi chỉ vừa đủ n + 1
     * phiên thì ATR là trung bình gieo hạt, chưa có phiên trước: không trả `atrTruoc`, màn không in
     * dải.
     */
    const cuoi = bars[bars.length - 1];
    const truoc = bars[bars.length - 2];
    /*
     * Dao động thực của chính phiên cuối, luôn có (26/10/2026): hình "Dao động thực và ATR" vẽ nó ở
     * từng phiên bên dưới đường ATR, lấy từ đúng mảng mà ATR làm mượt.
     */
    const extras: Record<string, number> = { tr: trueRanges[trueRanges.length - 1] ?? Number.NaN };
    if (Number.isFinite(atrTruoc) && cuoi !== undefined && truoc !== undefined) {
      extras['atrTruoc'] = atrTruoc;
      extras['h'] = cuoi.high;
      extras['l'] = cuoi.low;
      extras['cTruoc'] = truoc.close;
    }
    return ok(atr, unit, { extras });
  },
};

/*
 * ── 5. %B — vị trí giá trong dải Bollinger ─────────────────────────────────────────────
 */

export const PHAN_TRAM_B_BOLLINGER: FormulaModule = {
  spec: {
    id: 'phan-tram-b-bollinger',
    categoryId: 'technical',
    name: {
      vi: '%B - vị trí giá trong dải Bollinger',
      en: '%B - price position within the Bollinger bands',
    },
    description: {
      vi: 'Giá đóng cửa đang nằm ở đâu giữa hai dải: 0% là dải dưới, 100% là dải trên.',
      en: 'Where the closing price sits between the two bands: 0% is the lower band, 100% is the upper band.',
    },
    latex: '\\%B = \\frac{C - BB_{duoi}}{BB_{tren} - BB_{duoi}} \\times 100',
    expression: {
      vi: '%B = (Giá đóng cửa − Dải dưới) ÷ (Dải trên − Dải dưới) × 100',
      en: '%B = (Closing price − Lower band) ÷ (Upper band − Lower band) × 100',
    },
    substitution: '({@gia} − {@duoi}) ÷ ({@tren} − {@duoi}) × 100',
    symbols: [
      {
        latex: '\\%B',
        meaning: {
          vi: 'vị trí giá trong dải Bollinger, 0% là dải dưới, 100% là dải trên',
          en: 'price position within the Bollinger bands, 0% at the lower band, 100% at the upper',
        },
      },
      {
        latex: 'C',
        meaning: {
          vi: 'giá đóng cửa phiên gần nhất, ₫',
          en: 'latest closing price, ₫',
        },
      },
      {
        latex: 'BB_{duoi}',
        meaning: {
          vi: 'dải dưới, theo ô Chu kỳ dải Bollinger và ô Hệ số nhân độ lệch chuẩn, ₫',
          en: 'lower band, from the Bollinger band period and Standard deviation multiplier fields, ₫',
        },
      },
      {
        latex: 'BB_{tren}',
        meaning: {
          vi: 'dải trên, theo ô Chu kỳ dải Bollinger và ô Hệ số nhân độ lệch chuẩn, ₫',
          en: 'upper band, from the Bollinger band period and Standard deviation multiplier fields, ₫',
        },
      },
      {
        latex: '100',
        meaning: {
          vi: 'đổi ra phần trăm',
          en: 'converts to percent',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['bollinger', 'phan tram b', 'percent b', 'vi tri gia', 'ky thuat'],
    resultUnit: '%',
    /*
     * 0% và 100% ở đây KHÔNG phải hai đầu thang mà là hai dải Bollinger thật — chính là thứ chỉ
     * báo này đo. Giá ra ngoài dải cho %B âm hoặc trên 100, nên hai mốc này là ranh giới đọc kết
     * quả chứ không phải viền hình: `buildChartModel()` tự bỏ mốc nào nằm ngoài miền Y, nên khi
     * đường quét không chạm tới chúng thì hình vẫn sạch như cũ.
     */
    referenceLines: [
      { value: 0, label: { vi: 'Dải dưới', en: 'Lower band' } },
      { value: 100, label: { vi: 'Dải trên', en: 'Upper band' } },
    ],
    /*
     * Thang đo (23/10/2026): hai ranh giới là hai dải thật, 0% và 100%. Thang kéo ra −25 … 125% vì %B
     * ra ngoài dải là chuyện thường (`howToRead`: "số thật chứ không phải lỗi"); xa hơn nữa thì kim
     * nằm ở đầu thang, chữ dưới kim vẫn in đúng số.
     */
    gauge: {
      min: -25,
      max: 125,
      zones: [
        { to: 0, label: { vi: 'Dưới dải dưới', en: 'Below the lower band' } },
        { to: 100, label: { vi: 'Trong dải', en: 'Inside the band' } },
        { to: 125, label: { vi: 'Trên dải trên', en: 'Above the upper band' } },
      ],
    },
    variables: [BOLLINGER_PERIOD, BOLLINGER_K],
    explanation: {
      meaning: {
        vi: 'Quy vị trí của giá trong dải về một thang chung: 0% là đúng dải dưới, 50% là đường giữa, 100% là đúng dải trên.',
        en: "Converts the price's position within the band to a common scale: 0% is exactly the lower band, 50% is the middle line, 100% is exactly the upper band.",
      },
      whenToUse: {
        vi: 'Dùng khi bạn so vài mã đang theo dõi có giá chênh nhau xa và muốn xem trên cùng một thang mã nào sát mép trên, mã nào sát mép dưới vùng dao động gần đây của nó.',
        en: 'Use it when you are comparing a few stocks on your watchlist with very different prices and want to see, on one common scale, which sit near the top and which near the bottom of their own recent trading range.',
      },
      howToRead: {
        vi: 'So với hai mép 0% và 100%: gần 100% nghĩa là giá đóng cửa đang sát dải trên, gần 0% là đang sát dải dưới, còn ở khoảng giữa là giá vẫn nằm trong dải. Trên 100% hay dưới 0% nghĩa là giá đã ra hẳn ngoài dải, đó là số thật chứ không phải lỗi.',
        en: 'Compared with the 0% and 100% edges: near 100% means the close is hugging the upper band, near 0% means it is hugging the lower band, and in between means the price is still inside the band. Above 100% or below 0% means the price has broken right out of the band, a real value, not an error.',
      },
      commonMistakes: {
        vi: 'Đọc %B như một chỉ báo quá mua quá bán kiểu RSI. Nó chỉ nói vị trí tương đối trong dải; giá trong xu hướng mạnh có thể ở trên 100% nhiều phiên liền.',
        en: 'Reading %B as an overbought/oversold indicator like RSI. It only states relative position within the band; price in a strong trend can stay above 100% for many sessions in a row.',
      },
    },
    example: {
      title: {
        vi: '%B của FPT trên chuỗi 250 phiên 12/09/2025–15/09/2026, chu kỳ 20 phiên, k = 2',
        en: 'FPT %B over the 250 sessions from 2025-09-12 to 2026-09-15, period 20, k = 2',
      },
      inputs: { period: 20, k: 2 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 67.0582,
      note: {
        vi: 'So với hai mép 0% và 100% của dải: 67,06% nghĩa là giá đóng cửa 72.700 ₫ của FPT vẫn nằm trong dải, đã đi được 67,06% quãng từ dải dưới 68.218,5 ₫ lên dải trên 74.901,5 ₫, tức đã qua đường giữa 71.560 ₫ nhưng chưa chạm dải trên.',
        en: "Compared with the band's two edges at 0% and 100%: 67.06% means FPT's close of 72,700 ₫ is still inside the band, 67.06% of the way from the lower band at 68,218.5 ₫ to the upper band at 74,901.5 ₫, so above the 71,560 ₫ middle line but not yet at the upper band.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'mười phiên số tròn, chu kỳ 10 và k = 2',
        inputs: { period: 10, k: 2 },
        series: CLOSES_KIEM,
        expected: 94.4117,
      },
      {
        name: 'k = 1 làm dải hẹp lại nên giá vượt hẳn 100%',
        inputs: { period: 10, k: 1 },
        series: CLOSES_KIEM,
        expected: 138.8235,
      },
      {
        name: 'chuỗi phẳng thì hai dải trùng nhau, không có bề rộng để chia',
        inputs: { period: 10, k: 2 },
        series: CLOSES_PHANG,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'chỉ có 5 phiên mà đòi chu kỳ 10 thì thiếu chuỗi',
        inputs: { period: 10, k: 2 },
        series: CLOSES_NGAN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_BOLLINGER, SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const unit = '%';
    const period = periodOf(v('period'));
    if (period < 2) {
      return periodTooShort(
        unit,
        2,
        {
          vi: 'Một phiên thì không có độ phân tán nào để đo',
          en: 'A single session has no dispersion to measure',
        },
        'period',
        BOLLINGER_PERIOD.label,
      );
    }

    const k = v('k');
    if (k <= 0) {
      return fail(
        unit,
        /* Câu dưới ô k (18/11/2026): 0 và âm cùng hỏng, khuôn `input.errPositive`. */
        atField(
          meaningless(
            {
              vi: 'Hệ số nhân bằng 0 hoặc âm làm hai dải trùng vào đường giữa, không còn khoảng nào để xác định vị trí giá.',
              en: 'A multiplier of zero or negative collapses both bands onto the middle line, leaving no range in which to locate the price.',
            },
            {
              vi: 'Nhập hệ số nhân lớn hơn 0; Bollinger dùng 2.',
              en: 'Enter a multiplier greater than 0; Bollinger uses 2.',
            },
          ),
          'k',
          {
            vi: `${BOLLINGER_K.label.vi} lớn hơn 0.`,
            en: `${BOLLINGER_K.label.en} must be greater than 0.`,
          },
        ),
      );
    }

    const parts = bollingerParts(ctx, period, k);
    if (!('middle' in parts)) return fail(unit, parts);

    const width = 2 * parts.deviation;
    if (width === 0) {
      return fail(
        unit,
        divideByZero(
          { vi: '%B', en: '%B' },
          { vi: 'bề rộng dải', en: 'band width' },
          {
            vi: 'Chuỗi giá đang phẳng lì nên hai dải trùng nhau - nạp chuỗi có dao động thật.',
            en: 'The price series is flat, so the two bands coincide - load a series with actual price movement.',
          },
        ),
      );
    }

    return ok(((parts.last - (parts.middle - parts.deviation)) / width) * 100, unit, {
      extras: bollingerExtras(parts),
    });
  },
};

/*
 * ── 6. Stochastic %K ───────────────────────────────────────────────────────────────────
 */

export const STOCHASTIC_K: FormulaModule = {
  spec: {
    id: 'stochastic-k',
    categoryId: 'technical',
    name: { vi: 'Stochastic %K', en: 'Stochastic oscillator %K' },
    description: {
      vi: 'Giá đóng cửa đang ở đâu trong khoảng cao nhất – thấp nhất của n phiên gần nhất, tính theo phần trăm.',
      en: 'Where the closing price sits within the highest–lowest range of the last n sessions, expressed as a percentage.',
    },
    latex: '\\%K = \\frac{C - L_{n}}{H_{n} - L_{n}} \\times 100',
    expression: {
      vi: '%K = (Giá đóng cửa − Giá thấp nhất n phiên) ÷ (Giá cao nhất n phiên − Giá thấp nhất n phiên) × 100',
      en: '%K = (Closing price − n-session lowest price) ÷ (n-session highest price − n-session lowest price) × 100',
    },
    substitution: '({@c} − {@lN}) ÷ ({@hN} − {@lN}) × 100',
    symbols: [
      {
        latex: '\\%K',
        meaning: {
          vi: 'stochastic %K, tức vị trí giá đóng cửa trong biên độ n phiên, %',
          en: 'stochastic %K, where the close sits within the n-session range, in %',
        },
      },
      {
        latex: 'C',
        meaning: {
          vi: 'giá đóng cửa phiên gần nhất, ₫',
          en: 'latest closing price, ₫',
        },
      },
      {
        latex: 'L_{n}',
        meaning: {
          vi: 'giá thấp nhất trong n phiên gần nhất, ₫',
          en: 'lowest low of the last n sessions, ₫',
        },
      },
      {
        latex: 'H_{n}',
        meaning: {
          vi: 'giá cao nhất trong n phiên gần nhất, ₫',
          en: 'highest high of the last n sessions, ₫',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'chu kỳ stochastic, thông lệ 14 phiên',
          en: 'stochastic period, 14 sessions by convention',
        },
      },
      {
        latex: '100',
        meaning: {
          vi: 'đổi ra phần trăm',
          en: 'converts to percent',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['stochastic', 'phan tram k', 'dao dong', 'qua mua', 'qua ban', 'ky thuat'],
    resultUnit: '%',
    /*
     * Cùng lý do mốc 30/70 của RSI: mục "Cách đọc kết quả" ngay dưới hình đang dạy "trên 80% là
     * đóng cửa sát đỉnh, dưới 20% là sát đáy", mà hình không kẻ hai độ cao ấy thì người đọc phải
     * tự ước lượng trên trục. Hai chỉ báo cùng nhóm, cùng thang 0–100, không có cớ gì hành xử
     * khác nhau. Không thêm mốc 50 — cùng lý lẽ đã ghi ở `rsi-wilder`.
     */
    referenceLines: [
      { value: 20, label: { vi: 'Sát đáy', en: 'Near the low' } },
      { value: 80, label: { vi: 'Sát đỉnh', en: 'Near the high' } },
    ],
    /* Thang đo 0–100 chia đúng hai mốc trên (23/10/2026). */
    gauge: {
      min: 0,
      max: 100,
      zones: [
        { to: 20, label: { vi: 'Sát đáy', en: 'Near the low' } },
        { to: 80, label: { vi: 'Ở giữa', en: 'In between' } },
        { to: 100, label: { vi: 'Sát đỉnh', en: 'Near the high' } },
      ],
    },
    variables: [
      sliderVar(
        'period',
        { vi: 'Chu kỳ stochastic (n)', en: 'Stochastic period (n)' },
        'phiên',
        14,
        5,
        500,
        1,
        {
          integer: true,
          description: {
            vi: 'Số phiên lấy đỉnh và đáy để so. Thông lệ là 14 phiên; chuỗi phải có ít nhất bấy nhiêu phiên đủ giá cao – thấp – đóng cửa.',
            en: 'The number of sessions used to take the high and low for comparison. The convention is 14 sessions; the series must have at least that many sessions with high, low and close prices.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Cho biết giá đóng cửa đang nằm ở đâu trong khoảng cao nhất – thấp nhất của n phiên gần nhất, quy về thang 0–100%. Ý tưởng gốc: thị trường mạnh thì giá đóng cửa nằm gần đỉnh của biên độ, yếu thì nằm gần đáy.',
        en: 'Shows where the closing price sits within the highest–lowest range of the last n sessions, on a 0–100% scale. The original idea: when the market is strong the close sits near the top of that range; when weak, near the bottom.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn theo dõi một mã cứ lên xuống qua lại giữa hai mức giá quen thuộc và muốn biết phiên hôm nay đóng cửa đang gần đỉnh hay gần đáy của mấy tuần qua.',
        en: "Use it when you follow a stock that keeps bouncing between two familiar price levels and want to know whether today's session closed near the top or near the bottom of the past few weeks.",
      },
      howToRead: {
        vi: 'So với hai mốc quen dùng 80 và 20 điểm: trên 80 nghĩa là phiên cuối đóng cửa sát đỉnh của n phiên gần nhất, dưới 20 là sát đáy, ở giữa là chưa nghiêng về mép nào. Đúng 100 là đóng cửa ở mức cao nhất của cả n phiên, đúng 0 là ở mức thấp nhất.',
        en: 'Compared with the usual 80 and 20 marks: above 80 means the last session closed near the top of the last n sessions, below 20 means near the bottom, and in between means it leans toward neither edge. Exactly 100 means it closed at the highest price of all n sessions, and exactly 0 at the lowest.',
      },
      commonMistakes: {
        vi: 'Bán ngay khi %K trên 80 trong một xu hướng tăng mạnh - chỉ báo này có thể nằm trên 80 rất lâu. Nó chỉ dùng tốt khi giá dao động trong biên độ.',
        en: 'Selling immediately when %K is above 80 during a strong uptrend - this indicator can stay above 80 for a long time. It works best when price is range-bound.',
      },
    },
    example: {
      title: {
        vi: 'Stochastic %K của FPT trên chuỗi 250 phiên 12/09/2025–15/09/2026, chu kỳ 14 phiên',
        en: 'FPT stochastic %K over the 250 sessions from 2025-09-12 to 2026-09-15, period 14',
      },
      inputs: { period: 14 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      get bars() {
        return nenViDu('FPT');
      },
      expected: 48.7805,
      note: {
        vi: 'So với hai mốc quen dùng 20% và 80%: 48,78% nằm giữa hai mốc, tức giá đóng cửa 72.700 ₫ của FPT phiên 15/09/2026 nằm trong khoảng từ 70.700 ₫ đến 74.800 ₫ của 14 phiên gần nhất, chỉ thấp hơn điểm giữa 72.750 ₫ có 50 ₫, chưa sát đỉnh cũng chưa sát đáy.',
        en: "Compared with the usual 20% and 80% marks: 48.78% sits between them, so FPT's close of 72,700 ₫ on 2026-09-15 sits inside the 70,700 ₫ to 74,800 ₫ range of the last 14 sessions, only 50 ₫ under its 72,750 ₫ midpoint, close to neither the high nor the low.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'năm phiên cuối: đáy 101, đỉnh 113, đóng cửa 110',
        inputs: { period: 5 },
        bars: BARS_KIEM,
        expected: 75,
      },
      {
        name: 'lấy cả sáu phiên thì đáy tụt về 100 nên %K nhích lên',
        inputs: { period: 6 },
        bars: BARS_KIEM,
        expected: 76.9231,
      },
      {
        name: 'năm phiên kịch trần, cao bằng thấp nên không có biên độ để chia',
        inputs: { period: 5 },
        bars: BARS_KICH_TRAN,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'ba phiên mà đòi chu kỳ 5 thì thiếu chuỗi',
        inputs: { period: 5 },
        bars: BARS_NGAN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_MURPHY, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const unit = '%';
    const period = periodOf(v('period'));
    if (period < 1) {
      return periodTooShort(
        unit,
        1,
        {
          vi: 'Phải có ít nhất một phiên để lấy đỉnh và đáy',
          en: 'At least one session is needed to take the high and low',
        },
        'period',
        { vi: 'Chu kỳ stochastic', en: 'Stochastic period' },
      );
    }

    const bars = requireOhlc(ctx, period);
    if (!Array.isArray(bars)) return fail(unit, bars);

    const window = bars.slice(-period);
    const last = window[window.length - 1];
    if (last === undefined) return fail(unit, missingSeries(period, WHAT_OHLC));

    const highest = Math.max(...window.map((row) => row.high));
    const lowest = Math.min(...window.map((row) => row.low));
    const range = highest - lowest;

    if (range === 0) {
      return fail(
        unit,
        divideByZero(
          { vi: '%K', en: '%K' },
          { vi: 'biên độ n phiên', en: 'n-session range' },
          {
            vi: 'Giá cao nhất đang bằng giá thấp nhất - giá không đổi suốt chu kỳ vừa chọn (mã ngừng giao dịch hoặc đứng giá), chọn chu kỳ dài hơn hoặc chuỗi khác.',
            en: 'The highest price equals the lowest price - the price did not change across the chosen period (a halted or flat stock); choose a longer period or another series.',
          },
        ),
      );
    }

    return ok(((last.close - lowest) / range) * 100, unit, {
      extras: { c: last.close, hN: highest, lN: lowest },
    });
  },
};

/*
 * ── 7. VWAP — giá bình quân theo khối lượng ────────────────────────────────────────────
 */

export const VWAP: FormulaModule = {
  spec: {
    id: 'vwap',
    categoryId: 'technical',
    name: {
      vi: 'VWAP - giá bình quân theo khối lượng',
      en: 'VWAP - volume-weighted average price',
    },
    description: {
      vi: 'Giá trung bình của n phiên gần nhất, nhưng phiên khớp nhiều cổ phiếu được tính nặng hơn.',
      en: 'The average price over the last n sessions, but sessions with heavier matched volume are weighted more.',
    },
    latex: 'VWAP = \\frac{\\sum_{i=1}^{n} C_i V_i}{\\sum_{i=1}^{n} V_i}',
    expression: {
      vi: 'VWAP = Tổng (Giá đóng cửa × Khối lượng) ÷ Tổng Khối lượng',
      en: 'VWAP = Sum of (Closing price × Volume) ÷ Total volume',
    },
    substitution: '{@tongGiaTri} ÷ {@tongKhoiLuong}',
    symbols: [
      {
        latex: 'VWAP',
        meaning: {
          vi: 'giá bình quân theo khối lượng của các phiên gộp, ₫',
          en: 'volume-weighted average price over the last n sessions, ₫',
        },
      },
      {
        latex: 'C_i',
        meaning: {
          vi: 'giá đóng cửa phiên i, ₫',
          en: 'closing price of session i, ₫',
        },
      },
      {
        latex: 'V_i',
        meaning: {
          vi: 'khối lượng khớp của phiên i, cổ phiếu',
          en: 'matched volume of session i, in shares',
        },
      },
      {
        latex: 'i',
        meaning: {
          vi: 'phiên đang xét, chạy qua số phiên gộp gần nhất',
          en: 'the session being examined, running over the last n sessions',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số phiên gộp gần nhất, phiên',
          en: 'number of most recent sessions in the average',
        },
      },
    ],
    chartType: 'candlestick',
    /* Kết quả là một mức giá của chính mã: đường theo thời gian mời thêm dạng Nến. */
    priceLevel: true,
    level: 'basic',
    tags: ['vwap', 'gia binh quan', 'khoi luong', 'volume weighted', 'ky thuat'],
    resultUnit: '₫',
    variables: [
      sliderVar(
        'period',
        { vi: 'Số phiên gộp (n)', en: 'Number of sessions (n)' },
        'phiên',
        20,
        5,
        500,
        1,
        {
          integer: true,
          description: {
            vi: 'Số phiên gần nhất đưa vào bình quân. Mỗi phiên phải có đủ giá đóng cửa và khối lượng.',
            en: 'The number of most recent sessions included in the average. Each session must have both a closing price and volume.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Giá vốn bình quân của cả kỳ: mỗi phiên góp vào theo đúng số cổ phiếu đã khớp, nên phiên giao dịch sôi động kéo con số về phía giá của nó mạnh hơn hẳn phiên ế.',
        en: 'The average cost basis for the whole period: every session contributes in proportion to the shares it actually matched, so a heavily traded session pulls the number toward its own price far more than a quiet one does.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đã mua dần một mã trong mấy tuần và muốn biết giá vốn của mình tốt hay kém so với mức giá bình quân cả thị trường đã trả cho mã đó cùng thời gian.',
        en: 'Use it when you have been buying a stock bit by bit over a few weeks and want to know whether your average cost is better or worse than the average price the whole market paid for it over the same stretch.',
      },
      howToRead: {
        vi: 'So với giá vốn bình quân của bạn trong cùng các phiên ấy: giá vốn thấp hơn con số này nghĩa là bạn đã mua rẻ hơn mức bình quân cả thị trường trả cho mã, cao hơn là bạn đã mua đắt hơn.',
        en: 'Compared with your own average buying price over the same sessions: a cost lower than this figure means you bought cheaper than the market as a whole paid for the stock, and a higher one means you paid more.',
      },
      commonMistakes: {
        vi: 'Nhầm với VWAP trong phiên của bảng giá: bản trong phiên tính theo từng lệnh khớp và giá điển hình (cao + thấp + đóng) chia 3, còn công thức này gộp theo PHIÊN và dùng giá đóng cửa, nên hai con số không trùng nhau.',
        en: 'Confusing this with the intraday VWAP shown on trading boards: the intraday version is computed trade-by-trade using the typical price (high + low + close) ÷ 3, whereas this formula pools by SESSION and uses the closing price - so the two numbers will not match.',
      },
    },
    example: {
      title: {
        vi: 'VWAP của FPT trên chuỗi 250 phiên 12/09/2025–15/09/2026, gộp 20 phiên gần nhất',
        en: 'FPT VWAP over the 250 sessions from 2025-09-12 to 2026-09-15, averaging the last 20 sessions',
      },
      inputs: { period: 20 },
      get bars() {
        return nenViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 71_930.86,
      note: {
        vi: 'So với giá đóng cửa phiên cuối của FPT là 72.700 ₫: VWAP 71.930,86 ₫ thấp hơn giá 769,14 ₫, tức bình quân theo khối lượng, người mua FPT trong 20 phiên ấy đang lãi 1,07% trước phí. VWAP cao hơn 370,86 ₫ so với trung bình cộng 71.560 ₫ của 20 giá đóng cửa vì phiên giá cao khớp nhiều cổ phiếu hơn phiên giá thấp.',
        en: "Compared with FPT's last close of 72,700 ₫: the VWAP of 71,930.86 ₫ is 769.14 ₫ lower, so on a volume-weighted average, buyers of FPT over those 20 sessions are 1.07% in profit before fees. VWAP sits 370.86 ₫ above the 71,560 ₫ plain average of the 20 closes because the higher-priced sessions matched more shares than the lower-priced ones.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'năm phiên cuối, tổng khối lượng 6 triệu cổ phiếu',
        inputs: { period: 5 },
        bars: BARS_KIEM,
        expected: 108.2,
      },
      {
        name: 'gộp cả sáu phiên thì bình quân tụt xuống',
        inputs: { period: 6 },
        bars: BARS_KIEM,
        expected: 107.3143,
      },
      {
        name: 'chuỗi dán thiếu cột khối lượng nên tổng khối lượng bằng 0',
        inputs: { period: 5 },
        bars: BARS_KHONG_KHOI_LUONG,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'ba phiên mà đòi gộp 5 phiên thì thiếu chuỗi',
        inputs: { period: 5 },
        bars: BARS_NGAN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_JOHNSON, SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const unit = '₫';
    const period = periodOf(v('period'));
    if (period < 1) {
      return periodTooShort(
        unit,
        1,
        {
          vi: 'Bình quân cần ít nhất một phiên',
          en: 'An average needs at least one session',
        },
        'period',
        { vi: 'Số phiên gộp', en: 'Number of sessions' },
      );
    }

    const bars = requireVolumeBars(ctx, period);
    if (!Array.isArray(bars)) return fail(unit, bars);

    const window = bars.slice(-period);
    let turnover = 0;
    let volume = 0;
    for (const row of window) {
      turnover += row.close * row.volume;
      volume += row.volume;
    }

    if (volume === 0) {
      return fail(
        unit,
        divideByZero(
          { vi: 'VWAP', en: 'VWAP' },
          { vi: 'tổng khối lượng', en: 'total volume' },
          {
            vi: 'Các phiên đang chọn đều có khối lượng bằng 0. Kiểm tra lại cột khối lượng của bảng dữ liệu.',
            en: 'The selected sessions all have zero volume. Check the volume column of the data table.',
          },
        ),
      );
    }

    return ok(turnover / volume, unit, {
      extras: { tongKhoiLuong: volume, tongGiaTri: turnover },
    });
  },
};

/*
 * ── 8. Độ biến động lịch sử năm hoá ────────────────────────────────────────────────────
 */

/** Ít nhất ba phiên giá, tức hai lợi suất: độ lệch chuẩn MẪU cần chừng ấy. */
const MAU_LOG_TOI_THIEU = 3;

export const DO_BIEN_DONG_LICH_SU: FormulaModule = {
  spec: {
    id: 'do-bien-dong-lich-su',
    categoryId: 'technical',
    name: { vi: 'Độ biến động lịch sử năm hoá', en: 'Annualized historical volatility' },
    description: {
      vi: 'Độ lệch chuẩn của lợi suất log hằng phiên, quy về mức tương đương cả năm bằng cách nhân với căn bậc hai của số phiên giao dịch một năm.',
      en: 'The standard deviation of per-session log returns, scaled to an annual-equivalent level by multiplying by the square root of the number of sessions in a year.',
    },
    /*
     * Hai vế, viết bằng phép tính (30/10/2026). Hình cũ là `\sigma_{n}(\ln \frac{P_t}{P_{t-1}})`: một
     * ký hiệu "gọi" một biểu thức trong ngoặc, đúng lối `ký hiệu(đối số)` chủ dự án đã cấm từ
     * 22/09/2026. Chủ dự án đọc nó là σ đứng cạnh n mà không có dấu nhân chia cộng trừ nào, và hỏi
     * hai thứ ấy liên quan gì. Vế sau giờ viết thẳng độ lệch chuẩn mẫu như `do-lech-chuan-loi-suat-phien`,
     * nên n hiện ra đúng chỗ nó tham gia phép tính: cận của tổng và mẫu số n − 2.
     */
    latex:
      '\\sigma_{nam} = s \\times \\sqrt{N} \\times 100 \\qquad s = \\sqrt{\\frac{\\sum_{t=2}^{n}(u_t - \\bar{u})^2}{n - 2}}',
    expression: {
      vi: 'Độ biến động năm = Độ lệch chuẩn mẫu của lợi suất log × căn bậc hai của Số phiên một năm × 100\nĐộ lệch chuẩn mẫu của lợi suất log = căn bậc hai của [Tổng bình phương (Lợi suất log phiên t − Lợi suất log bình quân) ÷ (Số phiên giá lấy mẫu − 2)]',
      en: 'Annualized volatility = Sample standard deviation of log returns × square root of Trading sessions per year × 100\nSample standard deviation of log returns = square root of [Sum of squares (Log return of session t − Average log return) ÷ (Number of price sessions in the sample − 2)]',
    },
    substitution: '{@sigmaLog} × √{tradingDays} × 100',
    symbols: [
      {
        latex: '\\sigma_{nam}',
        meaning: {
          vi: 'độ biến động lịch sử năm hoá, %/năm',
          en: 'annualized historical volatility, in %/year',
        },
      },
      {
        latex: 's',
        meaning: {
          vi: 'độ lệch chuẩn mẫu của các lợi suất log trong mẫu, tính theo phiên',
          en: 'sample standard deviation of the log returns in the sample, per session',
        },
      },
      {
        latex: 'u_t',
        meaning: {
          vi: 'lợi suất log của phiên t',
          en: 'log return of session t',
        },
      },
      {
        latex: '\\bar{u}',
        meaning: {
          vi: 'lợi suất log bình quân của các phiên trong mẫu',
          en: 'average log return over the sampled sessions',
        },
      },
      {
        latex: 't',
        meaning: {
          vi: 'phiên đang xét, đánh số từ 2 tới n vì phiên 1 chưa có phiên trước để so',
          en: 'the session being examined, numbered 2 to n since session 1 has no previous close',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số phiên giá lấy mẫu',
          en: 'number of price sessions in the sample',
        },
      },
      {
        latex: 'n - 2',
        meaning: {
          vi: 'mẫu số, vì n phiên giá cho n − 1 lợi suất, độ lệch chuẩn mẫu chia số lợi suất trừ 1',
          en: 'denominator, as n prices give n − 1 returns and the sample deviation takes 1 off that',
        },
      },
      {
        latex: 'N',
        meaning: {
          vi: 'số phiên giao dịch một năm, thông lệ 252',
          en: 'trading sessions per year, 252 by convention',
        },
      },
      {
        latex: '\\sqrt{N}',
        meaning: {
          vi: 'căn bậc hai của số phiên một năm, nhân với căn chứ không nhân thẳng số phiên',
          en: 'square root of the sessions per year, so scale by the root, not the count',
        },
      },
      {
        latex: '100',
        meaning: {
          vi: 'đổi ra phần trăm',
          en: 'converts to percent',
        },
      },
    ],
    chartType: 'histogram',
    level: 'advanced',
    tags: ['do bien dong', 'volatility', 'nam hoa', 'loi suat log', 'rui ro', 'ky thuat'],
    resultUnit: '%/năm',
    /*
     * Hình "Phân phối lợi suất" (26/10/2026): chia khoảng đúng dãy LỢI SUẤT LOG mà calc lấy độ lệch
     * chuẩn, trên đúng `sample` phiên cuối (`requireCloses()` đòi đủ ô, nên `fullWindow`). Sàn là
     * sàn của calc; ô nhập vốn kẹp từ 10 phiên nên sàn ấy không bao giờ là thứ cắt cửa sổ.
     */
    seriesView: {
      kind: 'distribution',
      lookbackKey: 'sample',
      min: MAU_LOG_TOI_THIEU,
      fullWindow: true,
      logReturns: true,
    },
    variables: [
      sliderVar(
        'sample',
        { vi: 'Số phiên giá lấy mẫu (n)', en: 'Number of price sessions in the sample (n)' },
        'phiên',
        60,
        10,
        5000,
        1,
        {
          integer: true,
          description: {
            vi: 'n phiên giá cho n − 1 lợi suất. Giáo trình khuyên lấy ít nhất 60 phiên; dưới 20 phiên con số nhảy rất mạnh theo vài phiên cá biệt.',
            en: 'n price sessions yield n − 1 returns. Textbooks recommend at least 60 sessions; below 20 sessions the number swings wildly based on a handful of outlier sessions.',
          },
        },
      ),
      sliderVar(
        'tradingDays',
        { vi: 'Số phiên giao dịch một năm (N)', en: 'Trading sessions per year (N)' },
        'phiên',
        252,
        200,
        366,
        1,
        {
          integer: true,
          description: {
            vi: 'Thông lệ quốc tế là 252 phiên. HOSE thường có khoảng 248–250 phiên mỗi năm sau khi trừ nghỉ lễ.',
            en: 'The international convention is 252 sessions. HOSE typically has around 248–250 sessions per year after excluding holidays.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Một con số duy nhất cho biết giá cổ phiếu dao động mạnh cỡ nào, quy về thang năm để so được với lãi suất và với các mã khác.',
        en: "A single number showing how strongly a stock's price fluctuates, scaled to an annual basis so it can be compared with interest rates and with other stocks.",
      },
      whenToUse: {
        vi: 'Dùng khi bạn để ý một chứng quyền trên bảng giá và muốn biết mấy tháng qua cổ phiếu cơ sở của nó đã thật sự dao động mạnh cỡ nào, gói lại thành một con số cho cả năm.',
        en: 'Use it when you are eyeing a covered warrant on the price board and want to know how strongly its underlying stock has actually swung over the past few months, summed up as a single yearly figure.',
      },
      howToRead: {
        vi: 'So với con số này của các mã cùng ngành trong cùng khoảng thời gian: cao hơn nghĩa là giá mã này đã lên xuống dữ dội hơn, người cầm nó thấy lãi lỗ chao đảo mạnh hơn, thấp hơn là giá đã đi êm hơn.',
        en: "Compared with the same figure for stocks in the same industry over the same period: higher means this stock's price has swung more violently, so holders saw their gains and losses lurch harder, and lower means it has moved more calmly.",
      },
      commonMistakes: {
        vi: 'Quy năm bằng cách nhân với số phiên thay vì nhân với CĂN BẬC HAI của số phiên. Và đây là biến động ĐÃ XẢY RA, không phải dự báo cho kỳ tới.',
        en: 'Annualizing by multiplying by the number of sessions instead of by the SQUARE ROOT of the number of sessions. Also, this is volatility that HAS ALREADY HAPPENED, not a forecast for the coming period.',
      },
    },
    example: {
      title: {
        vi: 'Độ biến động năm hoá của FPT, lấy mẫu 55 phiên cuối trong chuỗi 12/09/2025–15/09/2026',
        en: 'FPT annualized volatility, sampled over the last 55 of the sessions from 2025-09-12 to 2026-09-15',
      },
      inputs: { sample: 55, tradingDays: 252 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 30.3652,
      note: {
        vi: 'So với độ biến động của chính FPT trên cả 250 phiên là 32,31%/năm: 55 phiên gần nhất ra 30,37%/năm, thấp hơn, tức gần đây giá FPT lên xuống êm hơn mức chung cả năm. Mẫu 55 phiên còn ngắn hơn mức tối thiểu 60 phiên mà giáo trình khuyên, lấy đủ 60 phiên thì ra 29,17%/năm.',
        en: "Compared with FPT's own volatility over all 250 sessions, 32.31%/year: the last 55 sessions give 30.37%/year, which is lower, so FPT's price has moved more calmly lately than over the year as a whole. The 55-session sample is also shorter than the minimum of 60 sessions that textbooks recommend, and a full 60 sessions gives 29.17%/year.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'mười phiên cuối của chuỗi số tròn, quy năm theo 252 phiên',
        inputs: { sample: 10, tradingDays: 252 },
        series: CLOSES_KIEM_11,
        expected: 25.7211,
      },
      {
        name: 'đổi sang 250 phiên một năm thì con số nhích xuống chút ít',
        inputs: { sample: 10, tradingDays: 250 },
        series: CLOSES_KIEM_11,
        expected: 25.6188,
      },
      {
        name: 'số phiên một năm bằng 0 thì không quy năm được, không được trả 0',
        inputs: { sample: 10, tradingDays: 0 },
        series: CLOSES_KIEM_11,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chỉ có 5 phiên mà đòi lấy mẫu 10 thì thiếu chuỗi',
        inputs: { sample: 10, tradingDays: 252 },
        series: CLOSES_NGAN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_HULL, SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const unit = '%/năm';
    const sample = periodOf(v('sample'));
    if (sample < MAU_LOG_TOI_THIEU) {
      return periodTooShort(
        unit,
        MAU_LOG_TOI_THIEU,
        {
          vi: 'Độ lệch chuẩn mẫu cần ít nhất hai lợi suất',
          en: 'The sample standard deviation needs at least two returns',
        },
        'sample',
        { vi: 'Số phiên giá lấy mẫu', en: 'Number of price sessions in the sample' },
      );
    }

    const days = v('tradingDays');
    if (days <= 0) {
      return fail(
        unit,
        /* Câu dưới ô (18/11/2026): khuôn `input.errPositive`, nhãn ô bỏ ký hiệu (N). */
        atField(
          meaningless(
            {
              vi: 'Số phiên giao dịch một năm phải lớn hơn 0 thì mới quy được độ biến động về thang năm.',
              en: 'The number of trading sessions per year must be greater than 0 to scale volatility to an annual basis.',
            },
            {
              vi: 'Nhập 252 theo thông lệ quốc tế, hoặc 250 cho lịch giao dịch trong nước.',
              en: 'Enter 252 per international convention, or 250 for the domestic trading calendar.',
            },
          ),
          'tradingDays',
          {
            vi: 'Số phiên giao dịch một năm lớn hơn 0.',
            en: 'Trading sessions per year must be greater than 0.',
          },
        ),
      );
    }

    const closes = requireCloses(ctx, sample);
    if (!Array.isArray(closes)) return fail(unit, closes);

    // Lợi suất log chứ không phải lợi suất đơn: nó cộng dồn được qua các phiên, nên nhân với
    // căn bậc hai của số phiên mới đúng nghĩa quy năm. Cùng hàm với hình "Phân phối lợi suất".
    const loiSuatLog = logReturns(closes.slice(-sample));

    return ok(sampleStdDev(loiSuatLog) * Math.sqrt(days) * 100, unit, {
      extras: { sigmaLog: sampleStdDev(loiSuatLog) },
    });
  },
};

/*
 * ── 9. Tỷ lệ khối lượng so với trung bình n phiên ──────────────────────────────────────
 */

export const TY_LE_KHOI_LUONG: FormulaModule = {
  spec: {
    id: 'ty-le-khoi-luong',
    categoryId: 'technical',
    name: { vi: 'Tỷ lệ khối lượng so với trung bình', en: 'Relative volume' },
    description: {
      vi: 'Khối lượng phiên gần nhất gấp bao nhiêu lần khối lượng trung bình n phiên liền trước.',
      en: "How many times the most recent session's volume is relative to the average volume of the preceding n sessions.",
    },
    latex: 'RVOL = \\frac{V_t}{\\frac{1}{n}\\sum_{i=1}^{n} V_{t-i}}',
    expression: {
      vi: 'Tỷ lệ khối lượng = Khối lượng phiên gần nhất ÷ Trung bình khối lượng n phiên liền trước',
      en: "Relative volume = Most recent session's volume ÷ Average volume of the preceding n sessions",
    },
    /* Mẫu số của hình là một ký hiệu có tên trong bảng ký hiệu (trung bình n phiên liền trước). */
    substitution: '{@khoiLuong} ÷ {@khoiLuongTrungBinh}',
    symbols: [
      {
        latex: 'RVOL',
        meaning: {
          vi: 'tỷ lệ khối lượng so với trung bình, lần',
          en: 'relative volume, in times',
        },
      },
      {
        latex: 'V_t',
        meaning: {
          vi: 'khối lượng khớp của phiên gần nhất, cổ phiếu',
          en: 'matched volume of the most recent session, in shares',
        },
      },
      {
        latex: 't',
        meaning: {
          vi: 'phiên gần nhất, là phiên đem ra so',
          en: 'the most recent session, the one being compared',
        },
      },
      {
        latex: '\\frac{1}{n}\\sum_{i=1}^{n} V_{t-i}',
        meaning: {
          vi: 'trung bình cộng khối lượng của n phiên liền trước, không gộp phiên gần nhất',
          en: 'average volume of the n preceding sessions, the most recent one excluded',
        },
      },
      {
        latex: 'V_{t-i}',
        meaning: {
          vi: 'khối lượng của phiên thứ i trước phiên gần nhất, cổ phiếu',
          en: 'volume of the i-th session before the most recent one, in shares',
        },
      },
      {
        latex: 'i',
        meaning: {
          vi: 'số phiên đếm lùi từ phiên gần nhất, chạy từ 1 tới n',
          en: 'sessions counted back from the latest, running 1 to n',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số phiên lấy trung bình, chỉ gồm các phiên liền trước',
          en: 'number of sessions to average, only the preceding ones',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['khoi luong', 'volume', 'thanh khoan', 'relative volume', 'dot bien', 'ky thuat'],
    resultUnit: 'lần',
    variables: [
      sliderVar(
        'period',
        { vi: 'Số phiên lấy trung bình (n)', en: 'Number of sessions to average (n)' },
        'phiên',
        20,
        5,
        500,
        1,
        {
          integer: true,
          description: {
            vi: 'Số phiên LIỀN TRƯỚC phiên gần nhất dùng làm mốc so sánh. Chuỗi phải có ít nhất số phiên đó cộng thêm phiên gần nhất.',
            en: 'The number of sessions IMMEDIATELY BEFORE the most recent one, used as the comparison baseline. The series must have at least that many sessions plus the most recent one.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Đo mức bất thường của thanh khoản: phiên gần nhất đang giao dịch sôi động hay ảm đạm so với mặt bằng chính nó vài tuần qua.',
        en: 'Measures how unusual liquidity is: whether the most recent session is trading actively or quietly compared with its own level over the past few weeks.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn thấy một mã vừa bứt khỏi vùng giá đi ngang lâu nay và muốn biết khối lượng khớp phiên đó có vượt hẳn mấy tuần trước không, hay chỉ vài lệnh lèo tèo đẩy giá.',
        en: "Use it when you see a stock break out of a long sideways range and want to know whether that session's matched volume far exceeded the weeks before, or just a few thin orders moved the price.",
      },
      howToRead: {
        vi: 'So với mốc 1 lần: lớn hơn 1 nghĩa là phiên gần nhất khớp nhiều hơn mức bình quân của n phiên liền trước, gấp bấy nhiêu lần, nhỏ hơn 1 là thanh khoản đang mỏng hơn thường lệ. Đúng 0 nghĩa là phiên gần nhất không khớp được cổ phiếu nào.',
        en: 'Compared with the 1 mark: above 1 means the latest session traded more shares than the average of the n sessions before it, by that many times, and below 1 means trading is thinner than usual. Exactly 0 means not a single share changed hands in the latest session.',
      },
      commonMistakes: {
        vi: 'Tính trung bình có gộp cả phiên gần nhất - làm vậy thì chính phiên đột biến kéo mốc so sánh lên và tỷ lệ bị nén lại. Ở đây mốc chỉ gồm các phiên LIỀN TRƯỚC.',
        en: 'Including the most recent session in the average - doing so lets the very spike being measured pull up its own baseline, compressing the ratio. Here the baseline consists only of the PRECEDING sessions.',
      },
    },
    example: {
      title: {
        vi: 'Phiên 15/09/2026 của FPT so với trung bình 20 phiên liền trước, trong chuỗi từ 12/09/2025',
        en: "FPT's 2026-09-15 session against the average of the preceding 20, within the series starting 2025-09-12",
      },
      inputs: { period: 20 },
      get bars() {
        return nenViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 0.6998,
      note: {
        vi: 'So với mốc 1 lần: 0,7 lần nghĩa là phiên 15/09/2026 FPT chỉ khớp 3.977.500 cổ phiếu, bằng 69,98% mức bình quân 5.683.560 cổ phiếu của 20 phiên liền trước, tức giao dịch thưa hơn thường lệ. Lấy trung bình 10 hay 60 phiên thì vẫn dưới 1 lần, lần lượt là 0,68 và 0,57 lần.',
        en: 'Compared with the 1 times mark: 0.7 times means FPT matched only 3,977,500 shares on 2026-09-15, 69.98% of the 5,683,560-share average of the preceding 20 sessions, so trading was thinner than usual. Averaging over 10 or 60 sessions instead still stays below 1 times, at 0.68 and 0.57 times respectively.',
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'phiên cuối 2 triệu so với trung bình 1 triệu của 5 phiên trước',
        inputs: { period: 5 },
        bars: BARS_KIEM,
        expected: 2,
      },
      {
        name: 'lấy mốc 3 phiên liền trước thì trung bình khác đi',
        inputs: { period: 3 },
        bars: BARS_KIEM,
        expected: 2.1429,
      },
      {
        name: 'các phiên trước đều khối lượng 0 nên không có mốc để chia',
        inputs: { period: 5 },
        bars: BARS_KHONG_KHOI_LUONG,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'ba phiên mà đòi mốc 5 phiên thì thiếu chuỗi',
        inputs: { period: 5 },
        bars: BARS_NGAN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_MURPHY, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const unit = 'lần';
    const period = periodOf(v('period'));
    if (period < 1) {
      return periodTooShort(
        unit,
        1,
        {
          vi: 'Mốc so sánh cần ít nhất một phiên',
          en: 'The comparison baseline needs at least one session',
        },
        'period',
        { vi: 'Số phiên lấy trung bình', en: 'Number of sessions to average' },
      );
    }

    // Cần n phiên làm mốc CỘNG phiên gần nhất đem so.
    const bars = requireVolumeBars(ctx, period + 1);
    if (!Array.isArray(bars)) return fail(unit, bars);

    const last = bars[bars.length - 1];
    if (last === undefined) return fail(unit, missingSeries(period + 1, WHAT_VOLUME));

    const previous = bars.slice(-(period + 1), -1).map((row) => row.volume);
    const average = mean(previous);

    if (average === 0) {
      return fail(
        unit,
        divideByZero(
          { vi: 'tỷ lệ khối lượng', en: 'relative volume' },
          { vi: 'khối lượng trung bình', en: 'average volume' },
          {
            vi: 'Các phiên làm mốc đều có khối lượng bằng 0. Kiểm tra lại cột khối lượng của bảng dữ liệu.',
            en: 'All baseline sessions have zero volume. Check the volume column of the data table.',
          },
        ),
      );
    }

    return ok(last.volume / average, unit, {
      extras: { khoiLuongTrungBinh: average, khoiLuong: last.volume },
    });
  },
  /*
   * Khối lượng từng phiên (23/10/2026): đúng n + 1 phiên `calc` đọc, mỗi phiên một cột; vạch đứt ở
   * khối lượng trung bình của n phiên làm mốc. Cột cuối là phiên đem so, nên kết quả là cột cuối
   * chia cho vạch. Lọc phiên bằng chính `requireVolumeBars()`, để hình và con số đọc cùng một cửa sổ.
   */
  columns: {
    title: { vi: 'Khối lượng từng phiên', en: 'Volume by session' },
    category: { vi: 'Phiên', en: 'Session' },
    value: { vi: 'Khối lượng', en: 'Volume' },
    unit: 'CP',
    series: [{ key: 'volume', label: { vi: 'Khối lượng', en: 'Volume' }, tone: 'primary' }],
    build: (v, ctx, output) => {
      const average = output.extras?.khoiLuongTrungBinh;
      if (output.value === null || average === undefined) return null;
      const period = periodOf(v('period'));
      const bars = requireVolumeBars(ctx, period + 1);
      if (!Array.isArray(bars)) return null;
      const groups = bars.slice(-(period + 1)).map((bar, index) => ({
        ...tenPhien(bar.date, index + 1),
        values: [bar.volume],
      }));
      return {
        groups,
        lines: [
          {
            value: average,
            label: {
              vi: `Trung bình ${String(period)} phiên trước`,
              en: `Average of the previous ${String(period)} sessions`,
            },
            dash: true,
          },
        ],
      };
    },
  },
};

/**
 * Tên một phiên trên hình cột: ngày đủ ở ô dò và bảng số, chỉ ngày/tháng ở vạch trục (năm đã có ở
 * bảng). Ô ngày trống thì gọi theo thứ tự phiên trong cửa sổ; ô không đọc ra ngày thì in nguyên xi.
 */
function tenPhien(raw: string, thuTu: number): { label: Bilingual; tick: string } {
  const date = parseSeriesDate(raw);
  if (date === null) {
    const text = raw.trim();
    return text === ''
      ? {
          label: { vi: `Phiên ${String(thuTu)}`, en: `Session ${String(thuTu)}` },
          tick: String(thuTu),
        }
      : { label: { vi: text, en: text }, tick: text };
  }
  const full = displaySeriesDate(raw);
  const tick = `${String(date.day).padStart(2, '0')}/${String(date.month).padStart(2, '0')}`;
  return { label: { vi: full, en: full }, tick };
}

/** Chín công thức biến động & khối lượng của nhóm 'technical'. */
export const TECHNICAL_VOLATILITY_FORMULAS: ReadonlyArray<FormulaModule> = [
  DAI_BOLLINGER_TREN,
  DAI_BOLLINGER_DUOI,
  DO_RONG_DAI_BOLLINGER,
  ATR_DAO_DONG_THUC,
  PHAN_TRAM_B_BOLLINGER,
  STOCHASTIC_K,
  VWAP,
  DO_BIEN_DONG_LICH_SU,
  TY_LE_KHOI_LUONG,
];
