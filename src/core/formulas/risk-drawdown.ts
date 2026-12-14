/**
 * Tầng DOMAIN — nhóm rủi ro, phần SỤT GIẢM & TỔN THẤT (pha 3 của nhóm 'risk').
 *
 * Bốn công thức ở đây đều đọc CHUỖI GIÁ chứ không chỉ vài ô nhập: mức sụt giảm sâu nhất, mức
 * sụt giảm đang chịu so với đỉnh gần nhất, VaR lịch sử và CVaR (expected shortfall). Chúng lấy
 * chuỗi qua `requireCloses()` của `series-utils.ts` — thiếu phiên thì ra cảnh báo MISSING_SERIES
 * chứ không bao giờ tự chế một chuỗi mặc định (FR-06, FR-12).
 *
 * QUY ƯỚC DẤU của cả file: mọi kết quả là SỐ DƯƠNG NGHĨA LÀ MẤT. Sụt giảm 25 nghĩa là rơi 25%
 * khỏi đỉnh; VaR 2,5 nghĩa là lỗ 2,5% trong phiên tệ. Đây là chỗ người đọc hay hiểu ngược dấu
 * nên mục `howToRead` của từng công thức nhắc lại.
 *
 * Phân vị của VaR/CVaR tính bằng NỘI SUY TUYẾN TÍNH giữa hai quan sát liền kề (cùng cách
 * PERCENTILE.INC của Excel), không làm tròn về một quan sát có sẵn — nêu rõ trong mô tả biến
 * độ tin cậy để người rà soát đối chiếu được.
 *
 * Số kỳ vọng trong `tests[]` được tính bằng script Node độc lập, viết lại công thức từ định
 * nghĩa gốc chứ không gọi chính các hàm dưới đây; chuỗi kiểm cố ý dùng giá tròn để đối chiếu
 * tay được.
 */

import { fail, ok } from '../calc-output';
import type { CalcContext, FormulaModule } from '../calc/types';
import type { CalcWarning, VariableSpec } from '../types';
import { divideByZero, meaningless } from '../warnings';
import type { FormulaSource } from '../registry/types';
import { FPT_2026, VNINDEX_2026, phienViDu } from './chuoi-vi-du';
import { maxDrawdown, mean, requireCloses, simpleReturns } from './series-utils';
import { SOURCE_CFA, sliderVar, withSymbol } from './shared';

/*
 * ── Nguồn tham khảo ────────────────────────────────────────────────────────────────────
 */

/** Sách chuẩn của mảng VaR — phần trình bày phương pháp mô phỏng lịch sử. */
const SOURCE_JORION: FormulaSource = {
  label: {
    vi: 'Philippe Jorion - Value at Risk: The New Benchmark for Managing Financial Risk, ấn bản 3 (McGraw-Hill, 2006), phần phương pháp mô phỏng lịch sử',
    en: 'Philippe Jorion - Value at Risk: The New Benchmark for Managing Financial Risk, 3rd edition (McGraw-Hill, 2006), the historical simulation method section',
  },
};

/** Sách đo lường hiệu quả danh mục — phần các thước đo rủi ro sụt giảm. */
const SOURCE_BACON: FormulaSource = {
  label: {
    vi: 'Carl R. Bacon - Practical Portfolio Performance Measurement and Attribution, ấn bản 2 (Wiley, 2008), phần thước đo rủi ro sụt giảm',
    en: 'Carl R. Bacon - Practical Portfolio Performance Measurement and Attribution, 2nd edition (Wiley, 2008), the drawdown risk measures section',
  },
};

/*
 * ── Ngưỡng số phiên tối thiểu ──────────────────────────────────────────────────────────
 *
 * Sụt giảm chỉ cần đủ dài để có ít nhất một nhịp lên xuống — 30 phiên là khoảng một tháng
 * rưỡi giao dịch. VaR/CVaR là ước lượng PHÂN VỊ nên cần mẫu dày hơn hẳn: với 60 phiên, phân vị
 * 5% mới rơi vào quan sát thứ ba tính từ đáy, dưới mức đó thì một phiên xấu duy nhất quyết định
 * cả kết quả (Jorion, phần mô phỏng lịch sử).
 */
const MIN_DRAWDOWN_BARS = 30;
const MIN_VAR_BARS = 60;

/*
 * ── Tiện ích dùng chung trong file ─────────────────────────────────────────────────────
 */

/** Cắt lấy `lookback` phiên CUỐI, không bao giờ ngắn hơn `min` phiên bắt buộc của công thức. */
function windowOf(closes: ReadonlyArray<number>, lookback: number, min: number): number[] {
  const size = Math.max(min, Math.round(lookback));
  return closes.slice(-size);
}

/**
 * Phân vị mức `p` của một chuỗi ĐÃ SẮP TĂNG DẦN, nội suy tuyến tính giữa hai quan sát liền kề.
 * Vị trí h = (n − 1) × p; phần lẻ của h là trọng số của quan sát đứng sau.
 * Chuỗi rỗng trả NaN — `ok()` đổi thành fail, không có con số bịa nào lọt ra.
 */
function percentileLinear(sorted: ReadonlyArray<number>, p: number): number {
  const parts = percentileParts(sorted, p);
  return parts === null ? Number.NaN : parts.a + parts.w * (parts.b - parts.a);
}

/**
 * Ba con số của phép nội suy phân vị: quan sát đứng trước `a`, quan sát đứng sau `b`, trọng số `w`
 * (phần lẻ của h). Tách khỏi `percentileLinear` ngày 16/10/2026 để dải thay số của VaR in đúng
 * `a + w × (b − a)` mà `calc` vừa tính, không tính lại một lần thứ hai.
 */
function percentileParts(
  sorted: ReadonlyArray<number>,
  p: number,
): { a: number; b: number; w: number } | null {
  if (sorted.length === 0) return null;
  const ratio = Math.min(Math.max(p, 0), 1);
  const h = (sorted.length - 1) * ratio;
  const lower = Math.floor(h);
  const upper = Math.min(lower + 1, sorted.length - 1);
  const a = sorted[lower];
  const b = sorted[upper];
  if (a === undefined || b === undefined) return null;
  return { a, b, w: h - lower };
}

/** Giá trị lựa chọn lạ rơi về 95% — cùng cách xử lý với `methodOf` bên personal.ts. */
function confidenceOf(raw: number): number {
  return raw === 99 ? 99 : 95;
}

interface LossTail {
  /** Chuỗi lợi suất phiên của cửa sổ đang xét. */
  returns: number[];
  /** Ngưỡng VaR dưới dạng lợi suất ÂM, ví dụ −0,01 là mốc lỗ 1%. */
  threshold: number;
  /** Ba con số của phép nội suy ra `threshold` — cho dải thay số của VaR. */
  parts?: { a: number; b: number; w: number };
}

/**
 * Phần việc chung của VaR và CVaR: lấy chuỗi, đổi ra lợi suất, tìm ngưỡng phân vị.
 *
 * Trả `CalcWarning` khi chưa đủ phiên (MISSING_SERIES, qua `requireCloses`) hoặc khi chuỗi không
 * đủ lợi suất để dựng phân vị.
 *
 * **Không** tự từ chối khi ngưỡng phân vị không âm — đó là quyết định của từng công thức, và hai
 * công thức trả lời hai câu khác nhau:
 *
 *   · VaR đo chính NGƯỠNG, nên ngưỡng không âm là hết chuyện: không có mức lỗ để đọc.
 *   · CVaR đo TRUNG BÌNH PHẦN ĐUÔI, thứ vẫn tồn tại khi ngưỡng dương. Chuỗi 61 giá với 57 phiên
 *     +0,5%, hai phiên −0,05% và một phiên −7% cho ngưỡng +0,4725% (VaR từ chối, đúng) trong khi
 *     đuôi ba phiên vẫn lỗ trung bình 2,3667% — con số có thật, trước đây bị giấu sau một lời từ
 *     chối nói sai sự thật ("ngay cả nhóm phiên tệ nhất vẫn không lỗ").
 *
 * Gộp hai điều kiện vào đây là để một công thức quyết thay công thức kia.
 */
function lossTailOf(
  ctx: CalcContext,
  lookback: number,
  confidence: number,
): LossTail | CalcWarning {
  const closes = requireCloses(ctx, MIN_VAR_BARS);
  if (!Array.isArray(closes)) return closes;

  const returns = simpleReturns(windowOf(closes, lookback, MIN_VAR_BARS));
  const sorted = [...returns].sort((a, b) => a - b);
  const threshold = percentileLinear(sorted, 1 - confidence / 100);
  const parts = percentileParts(sorted, 1 - confidence / 100);

  if (!Number.isFinite(threshold)) {
    return meaningless(
      {
        vi: 'Chuỗi giá hiện tại không đủ lợi suất phiên để dựng phân vị.',
        en: 'The current price series does not have enough session returns to build a percentile.',
      },
      {
        vi: 'Nạp thêm phiên giá rồi tính lại.',
        en: 'Load more price sessions and recalculate.',
      },
    );
  }
  return { returns, threshold, ...(parts === null ? {} : { parts }) };
}

/*
 * ── Chuỗi giá dùng cho ví dụ và ca kiểm ────────────────────────────────────────────────
 *
 * Cố ý ngắn và toàn số tròn để rà soát tay được, theo luật "số kiểm lấy từ nguồn độc lập".
 */

/** 35 phiên: leo từ 100 lên đỉnh 120, rơi về đáy 90, hồi lại 108. */
const CHUOI_DINH_120_DAY_90: ReadonlyArray<number> = [
  100, 102, 104, 106, 108, 110, 112, 114, 116, 118, 120, 118, 116, 114, 112, 110, 108, 106, 104,
  102, 100, 98, 96, 94, 92, 90, 92, 94, 96, 98, 100, 102, 104, 106, 108,
];

/** 31 phiên: cùng nhịp trên nhưng dừng lại đúng lúc còn nằm ở đáy 90. */
const CHUOI_DANG_O_DAY: ReadonlyArray<number> = [
  100, 102, 104, 106, 108, 110, 112, 114, 116, 118, 120, 118, 116, 114, 112, 110, 108, 106, 104,
  102, 100, 98, 96, 94, 92, 90, 90, 90, 90, 90, 90,
];

/** 30 phiên chỉ đi lên, mỗi phiên +1 đồng — không phiên nào rơi khỏi đỉnh. */
const CHUOI_TANG_DEU_30: ReadonlyArray<number> = [
  100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118,
  119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129,
];

/** 20 phiên — cố tình ngắn hơn ngưỡng 30 của nhóm sụt giảm. */
const CHUOI_THIEU_PHIEN_20: ReadonlyArray<number> = [
  100, 102, 104, 106, 108, 110, 112, 114, 116, 118, 120, 118, 116, 114, 112, 110, 108, 106, 104,
  102,
];

/**
 * 61 phiên cho VaR/CVaR — 60 lợi suất, dựng để phân vị rơi vào chỗ đếm tay được:
 * 26 nhịp 100 ↔ 101 (lợi suất −0,990099%), rồi bốn phiên giảm mạnh −10%, −5%, −1%, −1%.
 * Bốn lợi suất tệ nhất theo thứ tự: −10%, −5%, −1%, −1%.
 */
const CHUOI_VAR_MAU: ReadonlyArray<number> = [
  100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100,
  101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101,
  100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 101, 100, 90, 100, 95, 100, 99,
  100, 99, 100,
];

/** 61 phiên chỉ đi lên — mẫu không có phiên lỗ nào, dùng cho ca MEANINGLESS. */
const CHUOI_TANG_DEU_61: ReadonlyArray<number> = Array.from({ length: 61 }, (_, i) => 100 + i);

/**
 * 61 giá dựng từ 57 phiên +0,5%, hai phiên −0,05% và một phiên −7%.
 *
 * Ca tách VaR khỏi CVaR: phân vị 5% rơi vào +0,4725% — DƯƠNG, nên VaR đúng khi từ chối — trong
 * khi ba phiên của phần đuôi vẫn lỗ bình quân 2,3667%, tức CVaR có số thật để trả.
 */
const CHUOI_DUOI_LO_NGUONG_DUONG: ReadonlyArray<number> = (() => {
  const rets = [...Array<number>(57).fill(0.005), -0.0005, -0.0005, -0.07];
  let p = 100;
  const closes = [p];
  for (const r of rets) {
    p = Math.round(p * (1 + r) * 10_000) / 10_000;
    closes.push(p);
  }
  return closes;
})();

/** 40 phiên — cố tình ngắn hơn ngưỡng 60 của VaR/CVaR. */
const CHUOI_THIEU_PHIEN_40: ReadonlyArray<number> = Array.from(
  { length: 40 },
  (_, i) => 100 + (i % 5),
);

/*
 * ── Khuôn biến dùng lại ────────────────────────────────────────────────────────────────
 */

/** Cửa sổ quan sát của hai công thức sụt giảm. */
function drawdownLookback(): VariableSpec {
  return sliderVar(
    'lookback',
    { vi: 'Số phiên gần nhất đưa vào tính', en: 'Number of recent sessions to include' },
    'phiên',
    250,
    30,
    5000,
    10,
    {
      integer: true,
      description: {
        vi: 'Chuỗi dài hơn thì chỉ lấy phần cuối. Tối thiểu 30 phiên, tức khoảng một tháng rưỡi giao dịch - ngắn hơn thì chưa đủ một nhịp lên xuống để nói về sụt giảm.',
        en: 'A longer series only uses its most recent portion. Minimum 30 sessions, roughly a month and a half of trading - anything shorter is not enough for a full up-down swing to talk about drawdown.',
      },
    },
  );
}

/** Cửa sổ quan sát của VaR/CVaR — dày hơn vì đây là ước lượng phân vị. */
function varLookback(): VariableSpec {
  return sliderVar(
    'lookback',
    { vi: 'Số phiên gần nhất đưa vào tính', en: 'Number of recent sessions to include' },
    'phiên',
    250,
    60,
    5000,
    10,
    {
      integer: true,
      description: {
        vi: 'Tối thiểu 60 phiên: dưới mức đó phân vị 5% chỉ dựa vào một hai phiên xấu, con số nhảy loạn mỗi khi thêm bớt một phiên.',
        en: 'Minimum 60 sessions: below that, the 5% percentile rests on just one or two bad sessions, and the number swings wildly with every session added or removed.',
      },
    },
  );
}

/** Độ tin cậy 95% hay 99% — hai mức chuẩn của mảng quản trị rủi ro. */
function confidenceVar(): VariableSpec {
  return {
    key: 'confidence',
    label: { vi: 'Độ tin cậy', en: 'Confidence level' },
    unit: '%',
    type: 'select',
    defaultValue: 95,
    level: 'basic',
    description: {
      vi: 'Phân vị lấy ở mức (100% − độ tin cậy) của chuỗi lợi suất, nội suy tuyến tính giữa hai quan sát liền kề, nên số phiên lỗ nặng hơn ngưỡng có thể lệch nhẹ so với đúng 5% hay 1%. Chọn 99% thì con số khắt khe hơn hẳn 95%.',
      en: 'The percentile is taken at (100% − confidence level) of the returns series, linearly interpolated between two adjacent observations, so the count of sessions with a bigger loss than the threshold can differ slightly from exactly 5% or 1%. Choosing 99% gives a noticeably stricter figure than 95%.',
    },
    options: [
      { value: 95, label: { vi: '95%', en: '95%' } },
      { value: 99, label: { vi: '99%', en: '99%' } },
    ],
  } satisfies VariableSpec;
}

/*
 * ── 1. Mức sụt giảm sâu nhất ───────────────────────────────────────────────────────────
 */

export const SUT_GIAM_SAU_NHAT: FormulaModule = {
  spec: {
    id: 'sut-giam-sau-nhat',
    categoryId: 'risk',
    name: { vi: 'Mức sụt giảm sâu nhất', en: 'Maximum drawdown' },
    description: {
      vi: 'Khoảng rơi lớn nhất từ một đỉnh xuống đáy sau đó, đo trong cả cửa sổ quan sát.',
      en: 'The largest drop from a peak to a subsequent trough, measured across the whole observation window.',
    },
    latex:
      'MDD = \\max_{t \\le N} \\frac{\\max_{s \\le t} P_s - P_t}{\\max_{s \\le t} P_s} \\times 100',
    expression: {
      vi: 'Sụt giảm sâu nhất = lớn nhất của (Đỉnh cao nhất tính tới phiên đó − Giá phiên đó) ÷ Đỉnh cao nhất tính tới phiên đó × 100',
      en: 'Maximum drawdown = largest of (highest peak up to that session − price at that session) ÷ highest peak up to that session × 100',
    },
    /* Thay số tại đúng phiên mà vế `max` của hình đạt: đỉnh tính tới phiên ấy và giá phiên ấy. */
    substitution: '({@dinh} − {@day}) ÷ {@dinh} × 100',
    symbols: [
      {
        latex: 'MDD',
        meaning: {
          vi: 'mức sụt giảm sâu nhất so với đỉnh, %',
          en: 'maximum drawdown from the peak, %',
        },
      },
      {
        latex: '\\max_{t \\le N}',
        meaning: {
          vi: 'lấy giá trị lớn nhất qua mọi phiên t trong cửa sổ N phiên',
          en: 'the largest value across every session t in the N-session window',
        },
      },
      {
        latex: 't',
        meaning: {
          vi: 'phiên đang xét, chạy qua từng phiên của cửa sổ',
          en: 'the session being examined, running through each session of the window',
        },
      },
      {
        latex: '\\max_{s \\le t} P_s',
        meaning: {
          vi: 'đỉnh cao nhất từ đầu cửa sổ tới phiên t, ₫',
          en: 'highest peak from the start of the window up to session t, ₫',
        },
      },
      {
        latex: 's',
        meaning: {
          vi: 'một phiên bất kỳ từ đầu cửa sổ tới phiên t',
          en: 'any session from the start of the window up to session t',
        },
      },
      {
        latex: 'P_s',
        meaning: { vi: 'giá đóng cửa phiên s, ₫', en: 'closing price of session s, ₫' },
      },
      {
        latex: 'P_t',
        meaning: { vi: 'giá đóng cửa phiên t, ₫', en: 'closing price of session t, ₫' },
      },
      {
        latex: 'N',
        meaning: {
          vi: 'số phiên trong cửa sổ, lớn nhất của 30 và ô Số phiên gần nhất, tối đa cả chuỗi',
          en: 'window size, larger of 30 and Number of recent sessions to include, up to the full series',
        },
      },
      {
        latex: '100',
        meaning: {
          vi: 'đổi tỷ lệ ra phần trăm',
          en: 'converts the ratio to a percentage',
        },
      },
    ],
    chartType: 'underwater',
    level: 'basic',
    tags: ['sut giam', 'max drawdown', 'mdd', 'rui ro', 'dinh day'],
    resultUnit: '%',
    /* Hình "Đường sụt giảm": cùng cửa sổ `windowOf()`, dấu ở phiên sụt sâu nhất (21/10/2026). */
    seriesView: {
      kind: 'drawdown',
      lookbackKey: 'lookback',
      min: MIN_DRAWDOWN_BARS,
      mark: 'deepest',
    },
    variables: [withSymbol(drawdownLookback(), 'N')],
    explanation: {
      meaning: {
        vi: 'Nếu mua đúng đỉnh xấu nhất và bán đúng đáy sau đó thì mất bao nhiêu phần trăm - thước đo nỗi đau lớn nhất mà chuỗi giá này từng bắt người nắm giữ chịu.',
        en: 'How much you would lose if you bought at the worst possible peak and sold at the trough that followed - a measure of the deepest pain this price series has ever put a holder through.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn định cầm một cổ phiếu lâu dài và muốn biết quãng vừa qua nó từng rơi từ đỉnh xuống đáy sâu nhất bao nhiêu, để tự hỏi mình có chịu nổi cú rơi như thế không.',
        en: 'Use it when you plan to hold a stock for a long time and want to know the deepest peak-to-trough fall it went through recently, so you can ask yourself whether you could sit through one like it.',
      },
      howToRead: {
        vi: 'So với mức rơi từ đỉnh mà bạn chịu được trước khi muốn bán tháo: con số lớn hơn nghĩa là mã này từng rơi quá sức chịu ấy, nhỏ hơn là cú rơi tệ nhất vẫn trong sức chịu. Kết quả 0 nghĩa là trong các phiên đã chọn giá chưa từng rơi khỏi đỉnh.',
        en: 'Compared with the drop from a peak you could sit through without wanting to sell in a panic: a larger figure means this stock has already fallen further than that, a smaller one means its worst fall stayed within it. A result of 0 means the price never fell back from a peak in the sessions chosen.',
      },
      commonMistakes: {
        vi: 'Đo trên cửa sổ quá ngắn rồi kết luận cổ phiếu ít rủi ro - chưa gặp phiên xấu không có nghĩa là không có. Sụt giảm sâu nhất luôn phụ thuộc độ dài chuỗi, so hai mã thì phải so trên cùng một cửa sổ.',
        en: 'Measuring over too short a window and concluding a stock is low-risk - not having hit a bad stretch yet does not mean one cannot happen. Maximum drawdown always depends on the length of the series, so comparing two tickers requires using the same window for both.',
      },
    },
    example: {
      title: {
        vi: 'Mua đúng đỉnh FPT trong 55 phiên tính tới 15/09/2026 thì lỗ sâu nhất tới đâu',
        en: 'How deep the loss runs if you buy FPT at the peak of the 55 sessions through 2026-09-15',
      },
      inputs: { lookback: 55 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 15.0273,
      note: {
        vi: 'So với giá đỉnh 73.200 ₫ của FPT: từ đỉnh ấy ngày 07/07/2026, giá đóng cửa rơi xuống 62.200 ₫ ngày 27/07/2026, nên ai mua ở đỉnh ấy mà bán ở đáy thì lỗ 15,03%, cú rơi sâu nhất trong 55 phiên. Giá cao nhất cả 55 phiên là 74.500 ₫ ngày 10/09/2026, sau đó chỉ lùi về 72.400 ₫, nên ai mua ở giá ấy lỗ nhiều nhất 2,82%.',
        en: "Compared with FPT's peak close of 73,200 ₫: from that peak on 2026-07-07 the close fell to 62,200 ₫ on 2026-07-27, so anyone who bought at that peak and sold at the bottom lost 15.03%, the deepest fall in the 55 sessions. The highest close of all 55 sessions was 74,500 ₫ on 2026-09-10, after which the price only slipped to 72,400 ₫, so anyone who bought there lost at most 2.82%.",
      },
      source: {
        vi: 'VNDirect, giá đóng cửa CTCP FPT (mã FPT), chuỗi 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT Corp’s (ticker FPT) closing prices, a 250-session series from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'đỉnh 120 đáy 90 thì sụt giảm sâu nhất 25%',
        inputs: { lookback: 250 },
        series: CHUOI_DINH_120_DAY_90,
        expected: 25,
      },
      {
        name: 'chuỗi chỉ đi lên thì chưa từng rơi khỏi đỉnh',
        inputs: { lookback: 250 },
        series: CHUOI_TANG_DEU_30,
        expected: 0,
      },
      {
        name: 'chuỗi dừng ở đáy 90 vẫn tính đúng khoảng rơi',
        inputs: { lookback: 250 },
        series: CHUOI_DANG_O_DAY,
        expected: 25,
      },
      {
        name: 'chưa đủ 30 phiên thì không đo được',
        inputs: { lookback: 250 },
        series: CHUOI_THIEU_PHIEN_20,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_BACON, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const closes = requireCloses(ctx, MIN_DRAWDOWN_BARS);
    if (!Array.isArray(closes)) return fail('%', closes);

    const window = windowOf(closes, v('lookback'), MIN_DRAWDOWN_BARS);
    /*
     * Đỉnh và giá của ĐÚNG phiên cho ra mức sụt sâu nhất — vế `max` của hình đạt tại đó — cho dải
     * thay số (16/10/2026). Cùng vòng lặp với `maxDrawdown`, chỉ ghi lại thêm cặp số ấy; chuỗi không
     * hề sụt thì cặp số là hai lần đỉnh, và dải in ra đúng 0.
     */
    let dinh = window[0] ?? Number.NaN;
    let day = dinh;
    let dinhChay = Number.NEGATIVE_INFINITY;
    let sauNhat = 0;
    for (const close of window) {
      if (close > dinhChay) dinhChay = close;
      else if (dinhChay > 0 && (dinhChay - close) / dinhChay > sauNhat) {
        sauNhat = (dinhChay - close) / dinhChay;
        dinh = dinhChay;
        day = close;
      }
    }
    return ok(maxDrawdown(window) * 100, '%', {
      extras: { barsUsed: window.length, dinh, day },
    });
  },
};

/*
 * ── 2. Mức sụt giảm hiện tại so với đỉnh gần nhất ──────────────────────────────────────
 */

export const SUT_GIAM_HIEN_TAI: FormulaModule = {
  spec: {
    id: 'sut-giam-hien-tai',
    categoryId: 'risk',
    name: { vi: 'Mức sụt giảm hiện tại', en: 'Current drawdown from peak' },
    description: {
      vi: 'Giá phiên gần nhất đang thấp hơn đỉnh cao nhất trong cửa sổ bao nhiêu phần trăm.',
      en: 'How many percent the most recent session price sits below the highest peak in the window.',
    },
    latex: 'DD_{t} = \\frac{P_{max} - P_{t}}{P_{max}} \\times 100',
    expression: {
      vi: 'Sụt giảm hiện tại = (Đỉnh cao nhất trong cửa sổ − Giá phiên gần nhất) ÷ Đỉnh cao nhất trong cửa sổ × 100',
      en: 'Current drawdown = (highest peak in the window − most recent session price) ÷ highest peak in the window × 100',
    },
    substitution: '({@peak} − {@lastClose}) ÷ {@peak} × 100',
    symbols: [
      {
        latex: 'DD_{t}',
        meaning: {
          vi: 'mức sụt giảm hiện tại so với đỉnh, %',
          en: 'current drawdown from the peak, %',
        },
      },
      {
        latex: 'P_{max}',
        meaning: {
          vi: 'đỉnh cao nhất trong cửa sổ, dài theo ô Số phiên gần nhất đưa vào tính, ₫',
          en: 'highest peak in the window set by Number of recent sessions to include, ₫',
        },
      },
      {
        latex: 'P_{t}',
        meaning: {
          vi: 'giá đóng cửa phiên gần nhất, ₫',
          en: 'closing price of the most recent session, ₫',
        },
      },
      {
        latex: 't',
        meaning: { vi: 'phiên gần nhất trong cửa sổ', en: 'the most recent session in the window' },
      },
      {
        latex: '100',
        meaning: {
          vi: 'đổi tỷ lệ ra phần trăm',
          en: 'converts the ratio to a percentage',
        },
      },
    ],
    chartType: 'underwater',
    level: 'basic',
    tags: ['sut giam hien tai', 'current drawdown', 'duoi dinh', 'underwater', 've dinh'],
    resultUnit: '%',
    /* Hình "Đường sụt giảm": cùng cửa sổ `windowOf()`, dấu ở phiên cuối (21/10/2026). */
    seriesView: { kind: 'drawdown', lookbackKey: 'lookback', min: MIN_DRAWDOWN_BARS, mark: 'last' },
    variables: [drawdownLookback()],
    explanation: {
      meaning: {
        vi: 'Giá hiện tại đang thấp hơn đỉnh cũ bao nhiêu phần trăm, tính trên giá đỉnh: phần "chìm dưới mặt nước" mà người đang nắm giữ chịu ngay lúc này. Muốn về lại đỉnh, giá phải tăng nhiều hơn con số này, vì phần tăng được tính trên giá hiện tại thấp hơn.',
        en: 'How far the current price sits below its old peak, as a percent of the peak price: the "underwater" portion a current holder is sitting through right now. Getting back to the peak takes a larger rise than this figure, since that rise is measured from the lower current price.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đang cầm một cổ phiếu đã lùi khỏi mức cao nhất gần đây và muốn biết giá hôm nay còn cách mức đó bao xa, trước khi quyết định mua thêm hay cắt lỗ.',
        en: "Use it when you hold a stock that has slipped from its highest point of recent months and want to know how far today's price still sits below that high, before deciding whether to add more or cut the loss.",
      },
      howToRead: {
        vi: 'So với mức sụt giảm hiện tại của VN-Index hay một mã cùng ngành, đo trên cùng số phiên: lớn hơn nghĩa là mã này đang nằm dưới đỉnh sâu hơn, nhỏ hơn là đang ở gần đỉnh hơn. Kết quả 0 nghĩa là phiên cuối chính là đỉnh của các phiên đã chọn.',
        en: 'Compared with the current drawdown of the VN-Index or a stock in the same industry, over the same number of sessions: larger means this stock sits further below its peak, smaller means it sits closer to its peak. A result of 0 means the last session is itself the peak of the sessions chosen.',
      },
      commonMistakes: {
        vi: 'Nhầm sang mức sụt giảm sâu nhất: chỉ số này đo đúng khoảng cách tới đỉnh HIỆN TẠI, giá hồi lên là nó giảm ngay, còn sụt giảm sâu nhất thì đã ghi vào lịch sử và không bao giờ giảm.',
        en: 'Confusing it with maximum drawdown: this indicator measures the distance to the CURRENT peak, so it shrinks the moment price recovers, whereas maximum drawdown is already locked into history and never decreases.',
      },
    },
    example: {
      title: {
        vi: 'FPT đang thấp hơn đỉnh của 55 phiên gần nhất bao nhiêu, tính tới phiên 15/09/2026',
        en: 'How far FPT sits below the peak of its 55 most recent sessions, as of the 2026-09-15 close',
      },
      inputs: { lookback: 55 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 2.4161,
      note: {
        vi: 'So với đỉnh 74.500 ₫ của FPT trong 55 phiên gần nhất: giá đóng cửa 72.700 ₫ phiên 15/09/2026 thấp hơn đỉnh ấy 2,42%, tức chỉ cần tăng 2,48% là về lại đỉnh. Con số nhỏ vì chỉ xét 55 phiên, xét cả 250 phiên thì đỉnh là 106.100 ₫ ngày 29/01/2026 và FPT đang thấp hơn đỉnh ấy 31,48%.',
        en: "Compared with FPT's peak close of 74,500 ₫ in the last 55 sessions: the 72,700 ₫ close on 2026-09-15 is 2.42% below that peak, so a rise of only 2.48% would take it back there. The figure is small because only 55 sessions are counted, and over the full 250 sessions the peak is 106,100 ₫ on 2026-01-29, with FPT now 31.48% below it.",
      },
      source: {
        vi: 'VNDirect, giá đóng cửa CTCP FPT (mã FPT), chuỗi 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT Corp’s (ticker FPT) closing prices, a 250-session series from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'giá 108 so với đỉnh 120 là còn chìm 10%',
        inputs: { lookback: 250 },
        series: CHUOI_DINH_120_DAY_90,
        expected: 10,
      },
      {
        name: 'chuỗi dừng ngay ở đáy thì chìm đúng bằng khoảng rơi sâu nhất',
        inputs: { lookback: 250 },
        series: CHUOI_DANG_O_DAY,
        expected: 25,
      },
      {
        name: 'phiên gần nhất là đỉnh mới thì không chìm chút nào',
        inputs: { lookback: 250 },
        series: CHUOI_TANG_DEU_30,
        expected: 0,
      },
      {
        name: 'chưa đủ 30 phiên thì không đo được',
        inputs: { lookback: 250 },
        series: CHUOI_THIEU_PHIEN_20,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_BACON, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const closes = requireCloses(ctx, MIN_DRAWDOWN_BARS);
    if (!Array.isArray(closes)) return fail('%', closes);

    const window = windowOf(closes, v('lookback'), MIN_DRAWDOWN_BARS);
    const peak = window.reduce((best, close) => Math.max(best, close), Number.NEGATIVE_INFINITY);
    const last = window[window.length - 1];

    // `usableCloses()` đã lọc bỏ giá 0 và giá âm nên hai nhánh dưới gần như không chạm tới —
    // vẫn giữ để không có đường nào rơi vào phép chia cho 0 (FR-06).
    if (last === undefined || !Number.isFinite(peak) || peak <= 0) {
      return fail(
        '%',
        divideByZero(
          { vi: 'mức sụt giảm hiện tại', en: 'current drawdown' },
          { vi: 'Đỉnh cao nhất trong cửa sổ', en: 'highest peak in the window' },
          {
            vi: 'Kiểm tra lại chuỗi giá: phải có ít nhất một phiên giá dương.',
            en: 'Check the price series: there must be at least one session with a positive price.',
          },
        ),
      );
    }

    return ok(((peak - last) / peak) * 100, '%', { extras: { peak, lastClose: last } });
  },
};

/*
 * ── 3. VaR lịch sử theo phân vị ────────────────────────────────────────────────────────
 */

export const VAR_LICH_SU: FormulaModule = {
  spec: {
    id: 'var-lich-su',
    categoryId: 'risk',
    name: { vi: 'VaR lịch sử theo phân vị', en: 'Historical VaR (percentile method)' },
    description: {
      vi: 'Mức lỗ một phiên mà chỉ một tỷ lệ nhỏ số phiên trong quá khứ từng vượt qua, đọc thẳng từ phân vị chuỗi lợi suất.',
      en: 'The single-session loss level that only a small share of past sessions have ever exceeded, read directly off a percentile of the returns series.',
    },
    latex: 'VaR_{\\alpha} = -Q_{1-\\alpha}(r_N) \\times 100',
    expression: {
      vi: 'VaR = − Phân vị mức (1 − Độ tin cậy) của chuỗi lợi suất phiên × 100',
      en: 'VaR = − percentile at level (1 − confidence level) of the series of session returns × 100',
    },
    /*
     * Phân vị Q viết bằng chính phép nội suy `calc` dùng: quan sát đứng trước, cộng trọng số nhân
     * khoảng cách tới quan sát đứng sau — cùng dạng khối Ví dụ thực tế đã in.
     */
    substitution: '−({@a} + {@w} × ({@b} − {@a})) × 100',
    symbols: [
      {
        latex: 'VaR_{\\alpha}',
        meaning: {
          vi: 'ngưỡng lỗ một phiên ở độ tin cậy α, số dương nghĩa là mất, %',
          en: 'one-session loss threshold at confidence α, positive means loss, %',
        },
      },
      {
        latex: '\\alpha',
        meaning: {
          vi: 'độ tin cậy 95% hay 99%, nên 1 − α là 5% hay 1%',
          en: 'confidence level of 95% or 99%, so 1 − α is 5% or 1%',
        },
      },
      {
        latex: 'Q_{1-\\alpha}(r_N)',
        meaning: {
          vi: 'phân vị mức 1 − α của chuỗi lợi suất, là số âm nên đổi dấu thành mức lỗ dương',
          en: 'percentile at level 1 − α of the returns, a negative return flipped to a positive loss',
        },
      },
      {
        latex: 'r',
        meaning: {
          vi: 'lợi suất từng phiên trong cửa sổ quan sát, dạng thập phân',
          en: 'return of each session in the observation window, as a decimal',
        },
      },
      {
        latex: 'N',
        meaning: {
          vi: 'số phiên trong cửa sổ, lớn nhất của 60 và ô Số phiên gần nhất, tối đa cả chuỗi',
          en: 'window size, larger of 60 and Number of recent sessions to include, up to the full series',
        },
      },
      {
        latex: '100',
        meaning: {
          vi: 'đổi lợi suất thập phân ra phần trăm',
          en: 'converts the decimal return to a percentage',
        },
      },
    ],
    chartType: 'histogram',
    level: 'advanced',
    tags: ['var', 'value at risk', 'gia tri chiu rui ro', 'phan vi', 'mo phong lich su'],
    resultUnit: '%',
    /* Hình "Phân phối lợi suất": cùng cửa sổ `lossTailOf()`, vạch tại −VaR (21/10/2026). */
    seriesView: {
      kind: 'distribution',
      lookbackKey: 'lookback',
      min: MIN_VAR_BARS,
      resultIsLoss: true,
    },
    variables: [withSymbol(confidenceVar(), 'α'), withSymbol(varLookback(), 'N')],
    explanation: {
      meaning: {
        vi: 'Ngưỡng lỗ của một phiên xấu: trong cửa sổ quan sát, chỉ số ít phiên nằm ngoài mức độ tin cậy đang chọn mới lỗ nặng hơn con số này.',
        en: 'The loss threshold of a bad session: within the observation window, only the few sessions falling outside the confidence level you set lose more than this figure.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đang cầm một cổ phiếu và muốn biết một phiên xấu kiểu thỉnh thoảng vẫn gặp có thể làm mình mất bao nhiêu chỉ trong một ngày.',
        en: 'Use it when you hold a stock and want to know how much an ordinary bad session, the kind that comes around every so often, could cost you in a single day.',
      },
      howToRead: {
        vi: 'So với mức lỗ một phiên bạn chịu được: con số lớn hơn nghĩa là những phiên xấu đã vượt sức chịu ấy, nhỏ hơn là còn trong sức chịu. Kết quả dương nghĩa là lỗ, không phải lãi.',
        en: 'Compared with the one-session loss you can live with: a larger figure means bad sessions already go beyond it, a smaller one means they stay within it. A positive result means a loss, not a gain.',
      },
      commonMistakes: {
        vi: 'Coi VaR là mức lỗ tối đa và bỏ qua phần đuôi phía sau nó. Hai sai lầm khác cũng phổ biến: nhân thẳng VaR ngày với số ngày để ra VaR tuần (phải nhân với căn bậc hai của số ngày nếu chấp nhận giả định lợi suất độc lập), và dùng cửa sổ toàn thị trường tăng rồi tưởng rủi ro thấp.',
        en: 'Treating VaR as the maximum possible loss and ignoring the tail beyond it. Two other common mistakes: multiplying daily VaR straight by the number of days to get weekly VaR (it should be scaled by the square root of the number of days under an independent-returns assumption), and using a window from an all-rising market and mistaking that for low risk.',
      },
    },
    example: {
      title: {
        vi: 'Ngưỡng lỗ một phiên của danh mục bám VN-Index, độ tin cậy 95%, 71 phiên tính tới 15/09/2026',
        en: 'One-session loss threshold for a VN-Index-tracking portfolio, 95% confidence, 71 sessions through 2026-09-15',
      },
      inputs: { confidence: 95, lookback: 71 },
      get series() {
        return phienViDu('VNINDEX');
      },
      dataset: VNINDEX_2026,
      expected: 1.9755,
      note: {
        vi: 'So với số vốn bỏ vào danh mục bám VN-Index: mất 1,98% số vốn ấy trong một phiên là mức mà 66 trong 70 lần đổi giá của 71 phiên tới 15/09/2026, tức 94,29%, không vượt qua, chỉ 4 lần mất nhiều hơn. Phiên tệ nhất, 22/07/2026, mất 3,58%, nên 1,98% là ngưỡng của phiên xấu chứ chưa phải mức lỗ lớn nhất.',
        en: 'Compared with the money put into a portfolio tracking the VN-Index: losing 1.98% of it in one session is a level that 66 of the 70 price changes across the 71 sessions through 2026-09-15, or 94.29%, stayed within, with only 4 losing more. The worst one, on 2026-07-22, lost 3.58%, so 1.98% marks a bad session, not the largest possible loss.',
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử VN-Index, chuỗi 250 phiên 12/09/2025–15/09/2026; 71 phiên cuối trùng số liệu Investing.com, đối chiếu chéo Vietstock.',
        en: 'VNDirect, VN-Index historical data, a 250-session series from 2025-09-12 to 2026-09-15; the last 71 sessions match the Investing.com figures, cross-checked against Vietstock.',
      },
    },
    tests: [
      {
        name: 'độ tin cậy 95% cho ngưỡng lỗ 1%',
        inputs: { confidence: 95, lookback: 250 },
        series: CHUOI_VAR_MAU,
        expected: 1,
      },
      {
        name: 'độ tin cậy 99% khắt khe hơn, ngưỡng lỗ 7,05%',
        inputs: { confidence: 99, lookback: 250 },
        series: CHUOI_VAR_MAU,
        expected: 7.05,
      },
      {
        name: 'chuỗi chỉ đi lên thì không có mức lỗ để đo',
        inputs: { confidence: 95, lookback: 250 },
        series: CHUOI_TANG_DEU_61,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chưa đủ 60 phiên thì không dựng được phân vị',
        inputs: { confidence: 95, lookback: 250 },
        series: CHUOI_THIEU_PHIEN_40,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_JORION, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const confidence = confidenceOf(v('confidence'));
    const tail = lossTailOf(ctx, v('lookback'), confidence);
    if ('code' in tail) return fail('%', tail);

    // Ngưỡng không âm: thứ VaR đo CHÍNH LÀ ngưỡng ấy, nên không còn mức lỗ nào để đọc. Câu chữ
    // nói đúng thứ đang kiểm — ngưỡng — chứ không khẳng định cả cửa sổ không có phiên giảm.
    if (tail.threshold >= 0) {
      return fail(
        '%',
        meaningless(
          {
            vi: `Ở mức tin cậy ${confidence}%, ngưỡng lỗ của một phiên xấu vẫn là một mức TĂNG, nên không có ngưỡng lỗ để đọc.`,
            en: `At the ${confidence}% confidence level the threshold for a bad session is still a GAIN, so there is no loss threshold to read.`,
          },
          {
            vi: 'Chọn cửa sổ dài hơn để phần đuôi có phiên giảm, hoặc xem CVaR nếu chỉ cần mức lỗ trung bình của nhóm phiên tệ nhất.',
            en: 'Pick a longer window so the tail contains down sessions, or read CVaR if you only need the average loss of the worst group.',
          },
        ),
      );
    }

    /* `a`, `b`, `w` cho dải thay số (16/10/2026): Q = a + w × (b − a), đúng phép nội suy vừa chạy. */
    return ok(-tail.threshold * 100, '%', {
      extras: { observations: tail.returns.length, ...(tail.parts ?? {}) },
    });
  },
};

/*
 * ── 4. CVaR — tổn thất kỳ vọng phần đuôi ───────────────────────────────────────────────
 */

export const CVAR_LICH_SU: FormulaModule = {
  spec: {
    id: 'cvar-lich-su',
    categoryId: 'risk',
    name: { vi: 'CVaR - tổn thất kỳ vọng phần đuôi', en: 'CVaR - expected shortfall' },
    description: {
      vi: 'Mức lỗ trung bình của riêng những phiên không tốt hơn ngưỡng VaR - trả lời câu "nếu ngày xấu thật sự xảy ra thì mất bao nhiêu".',
      en: 'The average loss of just the sessions no better than the VaR threshold - answering "if the bad day actually happens, how much do I lose".',
    },
    latex: 'CVaR_{\\alpha} = -E\\left[r_N \\mid r_N \\le Q_{1-\\alpha}(r_N)\\right] \\times 100',
    expression: {
      vi: 'CVaR = − Trung bình các lợi suất phiên không cao hơn ngưỡng VaR × 100',
      en: 'CVaR = − average of the session returns no higher than the VaR threshold × 100',
    },
    /* Phép trung bình E[…] viết đủ: tổng từng lợi suất của nhóm đuôi chia số phiên của nhóm. */
    substitutionRepeat: { duoi: { count: '@tailCount', join: '+', term: '{@r#}' } },
    substitution: '−({duoi}) ÷ {@tailCount} × 100',
    symbols: [
      {
        latex: 'CVaR_{\\alpha}',
        meaning: {
          vi: 'mức lỗ bình quân của nhóm phiên không tốt hơn ngưỡng VaR, số dương là mất, %',
          en: 'average loss of the sessions no better than the VaR threshold, positive means loss, %',
        },
      },
      {
        latex: '\\alpha',
        meaning: {
          vi: 'độ tin cậy 95% hay 99%, nên 1 − α là 5% hay 1%',
          en: 'confidence level of 95% or 99%, so 1 − α is 5% or 1%',
        },
      },
      {
        latex: 'E',
        meaning: {
          vi: 'trung bình (kỳ vọng) của các lợi suất thoả điều kiện, đổi dấu thành mức lỗ dương',
          en: 'expected value, the average of returns meeting the condition, flipped to a positive loss',
        },
      },
      {
        latex: 'r',
        meaning: {
          vi: 'lợi suất từng phiên trong cửa sổ quan sát, dạng thập phân',
          en: 'return of each session in the observation window, as a decimal',
        },
      },
      {
        latex: 'N',
        meaning: {
          vi: 'số phiên trong cửa sổ, lớn nhất của 60 và ô Số phiên gần nhất, tối đa cả chuỗi',
          en: 'window size, larger of 60 and Number of recent sessions to include, up to the full series',
        },
      },
      {
        latex: '\\mid',
        meaning: {
          vi: 'đọc là "với điều kiện": chỉ giữ những phiên thoả vế bên phải',
          en: 'reads "given that": keep only the sessions meeting the right-hand condition',
        },
      },
      {
        latex: 'Q_{1-\\alpha}(r_N)',
        meaning: {
          vi: 'phân vị mức 1 − α của chuỗi lợi suất, tức ngưỡng VaR trước khi đổi dấu',
          en: 'percentile at level 1 − α of the returns, the VaR threshold before the sign flip',
        },
      },
      {
        latex: '100',
        meaning: {
          vi: 'đổi lợi suất thập phân ra phần trăm',
          en: 'converts the decimal return to a percentage',
        },
      },
    ],
    chartType: 'histogram',
    level: 'advanced',
    tags: ['cvar', 'expected shortfall', 'ton that ky vong', 'duoi phan phoi', 'es'],
    resultUnit: '%',
    /* Hình "Phân phối lợi suất": cùng cửa sổ `lossTailOf()`, vạch tại −CVaR (21/10/2026). */
    seriesView: {
      kind: 'distribution',
      lookbackKey: 'lookback',
      min: MIN_VAR_BARS,
      resultIsLoss: true,
    },
    variables: [withSymbol(confidenceVar(), 'α'), withSymbol(varLookback(), 'N')],
    explanation: {
      meaning: {
        vi: 'Trung bình của phần đuôi trái: gom đúng những phiên lỗ nặng hơn ngưỡng VaR rồi lấy bình quân, nên nó đo độ sâu của kịch bản xấu chứ không chỉ đo mốc bắt đầu xấu.',
        en: 'The average of the left tail: it gathers exactly the sessions that lost more than the VaR threshold and averages them, so it measures how deep a bad scenario runs rather than just where "bad" starts.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn lo những phiên sập mạnh nhất, tệ hơn cả một phiên xấu thường gặp, và muốn biết mỗi lần gặp phiên như thế thì cổ phiếu mình cầm mất trung bình bao nhiêu.',
        en: 'Use it when you worry about the sharpest crashes, the sessions worse than an ordinary bad day, and want to know how much the stock you hold loses on average each time one hits.',
      },
      howToRead: {
        vi: 'So với mức lỗ một phiên bạn chịu được: lớn hơn nghĩa là những phiên sập của mã này trung bình đã làm mất quá sức chịu ấy, nhỏ hơn là trung bình vẫn còn trong sức chịu. Kết quả dương là mức mất bình quân của nhóm phiên tệ nhất, không phải lãi.',
        en: "Compared with the one-session loss you can live with: larger means this stock's crash sessions on average already cost more than that, smaller means on average they stay within it. A positive result is the average loss of the worst group of sessions, not a gain.",
      },
      commonMistakes: {
        vi: 'Dừng lại ở VaR rồi quên phần đuôi. Sai lầm thứ hai là tính CVaR trên cửa sổ quá ngắn: ở mức 99% với 60 phiên, phần đuôi chỉ còn một quan sát nên con số phụ thuộc hoàn toàn vào đúng phiên đó.',
        en: 'Stopping at VaR and forgetting the tail beyond it. The second mistake is computing CVaR on too short a window: at 99% confidence with only 60 sessions, the tail contains just one observation, so the figure depends entirely on that single session.',
      },
    },
    example: {
      title: {
        vi: 'Mức lỗ bình quân của nhóm phiên tệ nhất trên VN-Index, độ tin cậy 95%, 71 phiên tính tới 15/09/2026',
        en: 'Average loss across the worst VN-Index sessions, 95% confidence, 71 sessions through 2026-09-15',
      },
      inputs: { confidence: 95, lookback: 71 },
      get series() {
        return phienViDu('VNINDEX');
      },
      dataset: VNINDEX_2026,
      expected: 2.6858,
      note: {
        vi: 'So với ngưỡng VaR 1,98% của cùng 71 phiên: 4 phiên VN-Index lỗ vượt ngưỡng ấy mất trung bình 2,69% số vốn mỗi phiên, sâu hơn ngưỡng 0,71% số vốn. Bình quân ấy chỉ dựa trên 4 phiên, xét cả 250 phiên thì nhóm phiên tệ nhất có 13 phiên và mất trung bình 3,18% mỗi phiên.',
        en: 'Compared with the 1.98% VaR threshold of the same 71 sessions: the 4 VN-Index sessions that went past it lost 2.69% of capital on average, 0.71% of capital deeper than the threshold. That average rests on only 4 sessions, and over the full 250 sessions the group of worst sessions has 13 sessions, losing 3.18% each on average.',
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử VN-Index, chuỗi 250 phiên 12/09/2025–15/09/2026; 71 phiên cuối trùng số liệu Investing.com, đối chiếu chéo Vietstock.',
        en: 'VNDirect, VN-Index historical data, a 250-session series from 2025-09-12 to 2026-09-15; the last 71 sessions match the Investing.com figures, cross-checked against Vietstock.',
      },
    },
    tests: [
      {
        name: 'độ tin cậy 95% cho tổn thất đuôi 4,25%',
        inputs: { confidence: 95, lookback: 250 },
        series: CHUOI_VAR_MAU,
        expected: 4.25,
      },
      {
        name: 'độ tin cậy 99% chỉ còn phiên tệ nhất, tổn thất 10%',
        inputs: { confidence: 99, lookback: 250 },
        series: CHUOI_VAR_MAU,
        expected: 10,
      },
      {
        /*
         * Ngưỡng phân vị dương nhưng đuôi vẫn lỗ: VaR từ chối ca này (đúng — nó đo ngưỡng), CVaR
         * thì không được từ chối theo, vì trung bình ba phiên đuôi là một khoản lỗ có thật.
         */
        name: 'ngưỡng phân vị dương nhưng đuôi vẫn lỗ: CVaR vẫn phải trả 2,3667%',
        inputs: { confidence: 95, lookback: 250 },
        series: CHUOI_DUOI_LO_NGUONG_DUONG,
        expected: 2.3667,
      },
      {
        name: 'chuỗi chỉ đi lên thì không có phiên nào tệ hơn ngưỡng để lấy trung bình',
        inputs: { confidence: 95, lookback: 250 },
        series: CHUOI_TANG_DEU_61,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chưa đủ 60 phiên thì không dựng được phân vị',
        inputs: { confidence: 95, lookback: 250 },
        series: CHUOI_THIEU_PHIEN_40,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_JORION, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const confidence = confidenceOf(v('confidence'));
    const tail = lossTailOf(ctx, v('lookback'), confidence);
    if ('code' in tail) return fail('%', tail);

    // Ngưỡng nội suy luôn nằm không thấp hơn lợi suất nhỏ nhất, nên nhóm này chắc chắn có ít
    // nhất một phần tử — `mean()` không rơi vào NaN. Vẫn để `ok()` làm lưới cuối.
    const worst = tail.returns.filter((r) => r <= tail.threshold);
    const trungBinhDuoi = mean(worst);

    // CVaR chỉ hết nghĩa khi CHÍNH PHẦN ĐUÔI không lỗ — điều kiện này khác ngưỡng của VaR: ngưỡng
    // dương vẫn có thể kèm một đuôi lỗ thật (xem docblock `lossTailOf`).
    if (trungBinhDuoi >= 0) {
      return fail(
        '%',
        meaningless(
          {
            vi: `Ở mức tin cậy ${confidence}%, ngay cả nhóm phiên tệ nhất cũng lãi bình quân, nên không có mức lỗ để đo.`,
            en: `At the ${confidence}% confidence level even the worst group of sessions averages a gain, so there is no loss to measure.`,
          },
          {
            vi: 'Chọn cửa sổ dài hơn hoặc chuỗi có phiên giảm - mẫu mà nhóm tệ nhất vẫn lãi thì mọi thước đo tổn thất đều rỗng nghĩa.',
            en: 'Pick a longer window or a series that includes down sessions - when even the worst group gains, every loss measure is empty.',
          },
        ),
      );
    }

    /* Từng lợi suất của nhóm đuôi (`r1`… `rk`), cho dải thay số viết đủ phép trung bình (16/10/2026). */
    const extras: Record<string, number> = { tailCount: worst.length };
    worst.forEach((r, i) => {
      extras[`r${i + 1}`] = r;
    });
    return ok(-trungBinhDuoi * 100, '%', { extras });
  },
};

/** Bốn công thức sụt giảm & tổn thất của nhóm 'risk'. */
export const RISK_DRAWDOWN_FORMULAS: ReadonlyArray<FormulaModule> = [
  SUT_GIAM_SAU_NHAT,
  SUT_GIAM_HIEN_TAI,
  VAR_LICH_SU,
  CVAR_LICH_SU,
];
