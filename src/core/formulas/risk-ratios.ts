/**
 * Tầng DOMAIN — nhóm rủi ro & danh mục, phần TỶ SỐ HIỆU QUẢ ĐIỀU CHỈNH RỦI RO (gói WBS 5.1.4).
 *
 * Sáu tỷ số trả lời cùng một câu hỏi theo sáu cách: một đơn vị rủi ro gánh chịu đổi lại được
 * bao nhiêu phần lợi suất. Khác nhau ở chỗ mỗi cái đo "rủi ro" bằng một thước riêng —
 * độ lệch chuẩn (Sharpe), phần giảm (Sortino), beta (Treynor), sai số theo dõi (thông tin),
 * mức sụt giảm sâu nhất (Calmar), hay cỡ lãi so với cỡ lỗ (thắng/thua).
 *
 * Cộng thêm Beta — không phải một tỷ số mà là chính thước đo Treynor đem chia, nhưng đặt cùng
 * file vì cùng ngưỡng 60 phiên tối thiểu và cùng nhóm 'risk'. Từng kẹt vì hồi quy cần HAI
 * chuỗi giá cùng lúc (cổ phiếu và VN-Index) mà bộ mẫu trước đây không có chỉ số nào — xem
 * docblock ngay trên `BETA` bên dưới.
 *
 * Cả sáu đọc chuỗi giá qua `requireCloses()` của `series-utils.ts`, tối thiểu 60 phiên: dưới
 * mức đó độ lệch chuẩn mẫu nhảy loạn theo vài phiên cá biệt và mọi tỷ số ở đây mất ý nghĩa
 * thống kê. Thiếu phiên thì `MISSING_SERIES`, tuyệt đối không tính bừa trên mẫu nhỏ (FR-06).
 *
 * Quy ước chung của cả file:
 *   · chuỗi giá xếp phiên CŨ trước, phiên MỚI CUỐI;
 *   · lãi suất phi rủi ro và lợi suất chuẩn nhập theo %/NĂM, quy về một phiên bằng LÃI KÉP —
 *     `(1 + r)^(1/m) − 1` chứ không chia thẳng cho số phiên, cùng nếp với công thức EAR;
 *   · tỷ số tính trên lợi suất phiên rồi nhân căn bậc hai của số phiên trong năm để quy năm.
 *
 * Con số trong `tests[]` được tính bằng script Node độc lập, viết lại định nghĩa gốc chứ không
 * gọi file này. Chuỗi giá kiểm thử dựng bằng quy tắc một dòng (xem ngay dưới) nên người rà soát
 * đọc là dựng lại được, thay vì phải tin 61 con số dán sẵn.
 */

import { fail, ok } from '../calc-output';
import type { FormulaModule } from '../calc/types';
import type { Bilingual, CalcWarning } from '../types';
import type { FormulaSource } from '../registry/types';
import { atField, divideByZero, meaningless } from '../warnings';
import { FPT_2026, VNINDEX_2026, phienViDu } from './chuoi-vi-du';
import {
  maxDrawdown,
  mean,
  requireCloses,
  requireMarketCloses,
  sampleStdDev,
  simpleReturns,
} from './series-utils';
import { SOURCE_CFA, numberVar, sliderVar, withSymbol } from './shared';

/*
 * ── Nguồn tham khảo ────────────────────────────────────────────────────────────────────
 */

const SOURCE_SHARPE: FormulaSource = {
  label: {
    vi: 'William F. Sharpe - "The Sharpe Ratio", The Journal of Portfolio Management, tập 21 số 1 (mùa thu 1994), trang 49–58',
    en: 'William F. Sharpe - "The Sharpe Ratio", The Journal of Portfolio Management, vol. 21 no. 1 (Fall 1994), pp. 49–58',
  },
};

const SOURCE_SORTINO: FormulaSource = {
  label: {
    vi: 'Frank A. Sortino & Lee N. Price - "Performance Measurement in a Downside Risk Framework", The Journal of Investing, tập 3 số 3 (mùa thu 1994), trang 59–64',
    en: 'Frank A. Sortino & Lee N. Price - "Performance Measurement in a Downside Risk Framework", The Journal of Investing, vol. 3 no. 3 (Fall 1994), pp. 59–64',
  },
};

const SOURCE_TREYNOR: FormulaSource = {
  label: {
    vi: 'Jack L. Treynor - "How to Rate Management of Investment Funds", Harvard Business Review, tập 43 số 1 (1965), trang 63–75',
    en: 'Jack L. Treynor - "How to Rate Management of Investment Funds", Harvard Business Review, vol. 43 no. 1 (1965), pp. 63–75',
  },
};

const SOURCE_SHARPE_CAPM: FormulaSource = {
  label: {
    vi: 'William F. Sharpe - "Capital Asset Prices: A Theory of Market Equilibrium under Conditions of Risk", The Journal of Finance, tập 19 số 3 (1964), trang 425–442',
    en: 'William F. Sharpe - "Capital Asset Prices: A Theory of Market Equilibrium under Conditions of Risk", The Journal of Finance, vol. 19 no. 3 (1964), pp. 425–442',
  },
};

const SOURCE_GRINOLD_KAHN: FormulaSource = {
  label: {
    vi: 'Richard C. Grinold & Ronald N. Kahn - Active Portfolio Management, ấn bản 2 (McGraw-Hill, 1999), chương 5: Residual Risk and Return: The Information Ratio',
    en: 'Richard C. Grinold & Ronald N. Kahn - Active Portfolio Management, 2nd edition (McGraw-Hill, 1999), chapter 5: Residual Risk and Return: The Information Ratio',
  },
};

const SOURCE_CALMAR: FormulaSource = {
  label: {
    vi: 'Terry W. Young - "Calmar Ratio: A Smoother Tool", tạp chí Futures, tháng 10/1991',
    en: 'Terry W. Young - "Calmar Ratio: A Smoother Tool", Futures magazine, October 1991',
  },
};

const SOURCE_KAUFMAN: FormulaSource = {
  label: {
    vi: 'Perry J. Kaufman - Trading Systems and Methods, ấn bản 6 (Wiley, 2020), phần đo hiệu quả hệ thống giao dịch',
    en: 'Perry J. Kaufman - Trading Systems and Methods, 6th edition (Wiley, 2020), section on trading system performance measurement',
  },
};

/*
 * ── Nền chung ──────────────────────────────────────────────────────────────────────────
 */

/**
 * Số phiên giá tối thiểu cho mọi tỷ số trong file.
 *
 * 60 là mức quen dùng của giáo trình đầu tư cho một cửa sổ ước lượng ngắn (khoảng một quý
 * giao dịch). Ít hơn thì một phiên bất thường đủ sức lật ngược dấu của cả tỷ số.
 */
const MIN_SESSIONS = 60;

/** Câu mô tả dùng lại ở ô "Số phiên trong một năm" và ô ngưỡng của tỷ số thắng/thua. */
const SESSIONS_NOTE = `Cần ít nhất ${MIN_SESSIONS} phiên giá thì tỷ số mới có ý nghĩa thống kê.`;
/** Bản tiếng Anh của `SESSIONS_NOTE`, dùng cho các trường `en`. */
const SESSIONS_NOTE_EN = `At least ${MIN_SESSIONS} price sessions are needed for the ratio to be statistically meaningful.`;

/** Lãi suất phi rủi ro — biến nhập tay, không lấy từ biểu phí thị trường. */
const RISK_FREE_VAR = sliderVar(
  'riskFree',
  { vi: 'Lãi suất phi rủi ro / năm', en: 'Risk-free rate / year' },
  '%',
  4.5,
  0,
  100,
  0.1,
  {
    description: {
      vi: 'Mức sinh lời coi như chắc chắn, thường lấy lợi suất trái phiếu chính phủ kỳ hạn 1 năm.',
      en: 'The return treated as essentially certain, usually the yield on a 1-year government bond.',
    },
  },
);

/** Số phiên quy năm — 250 là số phiên giao dịch một năm của HOSE, tuần là 52, tháng là 12. */
const SESSIONS_VAR = sliderVar(
  'sessionsPerYear',
  { vi: 'Số phiên trong một năm', en: 'Sessions per year' },
  'phiên',
  250,
  12,
  365,
  1,
  {
    integer: true,
    description: {
      vi: `Chuỗi theo ngày giao dịch thì để 250, theo tuần để 52, theo tháng để 12. ${SESSIONS_NOTE}`,
      en: `Use 250 for a daily-trading series, 52 for weekly, 12 for monthly. ${SESSIONS_NOTE_EN}`,
    },
  },
);

/** Đổi lãi suất %/năm về lợi suất MỘT PHIÊN theo lãi kép. */
function perSessionRate(annualPercent: number, sessionsPerYear: number): number {
  return Math.pow(1 + annualPercent / 100, 1 / sessionsPerYear) - 1;
}

/**
 * Số phiên trong một năm phải dương thì phép quy năm mới có nghĩa.
 *
 * Mọi nơi gọi đều đọc ô `sessionsPerYear` (`SESSIONS_VAR`), nên câu dưới ô gắn thẳng vào khoá ấy
 * (18/11/2026), khuôn `input.errPositive`, nhãn ô bỏ ký hiệu (m).
 * @returns cảnh báo nếu không dùng được, `null` nếu hợp lệ.
 */
function invalidSessionsPerYear(sessionsPerYear: number): CalcWarning | null {
  if (sessionsPerYear > 0) return null;
  return atField(
    divideByZero(
      { vi: 'kết quả quy năm', en: 'the annualized result' },
      { vi: 'Số phiên trong một năm', en: 'sessions per year' },
      {
        vi: 'Nhập ít nhất 1 phiên mỗi năm - chuỗi theo ngày thường là 250.',
        en: 'Enter at least 1 session per year - a daily series is usually 250.',
      },
    ),
    'sessionsPerYear',
    { vi: 'Số phiên trong một năm lớn hơn 0.', en: 'Sessions per year must be greater than 0.' },
  );
}

/** Cảnh báo dùng chung khi chuỗi giá đứng yên nên độ lệch chuẩn bằng 0. */
function flatSeriesWarning(what: Bilingual): CalcWarning {
  return divideByZero(
    what,
    { vi: 'Độ lệch chuẩn lợi suất', en: 'standard deviation of returns' },
    {
      vi: 'Chuỗi giá đang đứng yên nên không có biến động để chia - nạp chuỗi giá có thay đổi giữa các phiên.',
      en: 'The price series is flat, so there is no volatility to divide by - load a price series that changes between sessions.',
    },
  );
}

/**
 * Độ lệch chuẩn PHẦN GIẢM (downside deviation) quanh một ngưỡng.
 *
 * Chia cho TỔNG số phiên chứ không chỉ số phiên dưới ngưỡng — đúng quy ước Sortino & Price
 * (1994): một danh mục hiếm khi thua lỗ phải được thưởng vì điều đó, chia cho số phiên lỗ thì
 * càng ít lỗ mẫu số càng dễ phình lên.
 */
function downsideDeviation(returns: ReadonlyArray<number>, target: number): number {
  if (returns.length === 0) return Number.NaN;
  const squared = returns.reduce((sum, r) => sum + Math.min(0, r - target) ** 2, 0);
  return Math.sqrt(squared / returns.length);
}

/*
 * ── Chuỗi giá dùng cho ca kiểm thử ─────────────────────────────────────────────────────
 *
 * Dựng bằng quy tắc chứ không dán số: mỗi chuỗi mô tả được bằng một câu, ai cũng dựng lại và
 * đối chiếu được. Tất cả đều 61 phiên giá — vừa đủ 60 lợi suất, tức đúng ngưỡng tối thiểu.
 */

/** Chu kỳ 6 phiên lặp lại của chuỗi zigzag: +3, −2, +2, −3, +4, −3 (ròng +1 mỗi chu kỳ). */
const CYCLE_STEPS: ReadonlyArray<number> = [3, -2, 2, -3, 4, -3];

/** Chuỗi zigzag: bắt đầu 100, lặp `CYCLE_STEPS`, sau 60 phiên lên 110. */
function cycleCloses(sessions: number, start = 100): number[] {
  const closes = [start];
  let price = start;
  for (let i = 0; i < sessions; i += 1) {
    price += CYCLE_STEPS[i % CYCLE_STEPS.length] ?? 0;
    closes.push(price);
  }
  return closes;
}

/** Chuỗi ghép từ các đoạn thẳng: mỗi đoạn là [số phiên, mức đổi giá mỗi phiên]. */
function rampCloses(start: number, segments: ReadonlyArray<readonly [number, number]>): number[] {
  const closes = [start];
  let price = start;
  for (const [sessions, step] of segments) {
    for (let i = 0; i < sessions; i += 1) {
      price += step;
      closes.push(price);
    }
  }
  return closes;
}

/** 61 phiên zigzag quanh xu hướng tăng nhẹ: 100 → 110, biến động khoảng 2,8% mỗi phiên. */
const ZIGZAG_CLOSES: ReadonlyArray<number> = cycleCloses(60);

/** 61 phiên hình chữ V: tăng đều 100 → 120, rơi đều về 90, rồi hồi 2 đơn vị mỗi phiên lên 110. */
const DIP_CLOSES: ReadonlyArray<number> = rampCloses(100, [
  [20, 1],
  [30, -1],
  [10, 2],
]);

/** 61 phiên đứng yên ở 100 — độ lệch chuẩn đúng bằng 0. */
const FLAT_CLOSES: ReadonlyArray<number> = Array.from({ length: 61 }, () => 100);

/** 61 phiên tăng đều mỗi phiên 1 đơn vị: 100 → 160, không phiên nào giảm. */
const RISING_CLOSES: ReadonlyArray<number> = Array.from({ length: 61 }, (_, i) => 100 + i);

/** 61 phiên giảm đều mỗi phiên 1 đơn vị: 160 → 100, không phiên nào tăng. */
const FALLING_CLOSES: ReadonlyArray<number> = Array.from({ length: 61 }, (_, i) => 160 - i);

/** 30 phiên zigzag — cố ý ngắn hơn ngưỡng 60 để kiểm ca thiếu dữ liệu chuỗi. */
const SHORT_CLOSES: ReadonlyArray<number> = cycleCloses(29);

/**
 * Chuỗi VN-Index dùng riêng cho ca kiểm Beta — cùng nhịp zigzag nhưng khởi đầu ở 1.000 điểm
 * cho giống thang đo của một chỉ số thật. Chỉ là hình thức: beta tính trên LỢI SUẤT chứ không
 * trên mức giá, nên khởi đầu ở 100 hay 1.000 không đổi kết quả.
 */
const MARKET_CLOSES: ReadonlyArray<number> = cycleCloses(60, 1_000);

/**
 * Dựng một chuỗi giá NGƯỢC từ lợi suất của `marketCloses` nhân hệ số `factor` — cho ra beta
 * ĐÚNG bằng `factor`, không phải xấp xỉ: về đại số, Cov(k·R_m, R_m) / Var(R_m) = k với MỌI
 * chuỗi R_m có phương sai khác 0, không phụ thuộc hình dạng của nó. Nhờ vậy ca kiểm không
 * phải tin một con số dán sẵn — ai đọc hàm này cũng suy ra được kết quả.
 */
function betaScaledCloses(
  marketCloses: ReadonlyArray<number>,
  factor: number,
  start = 100,
): number[] {
  const closes = [start];
  let price = start;
  for (const r of simpleReturns(marketCloses)) {
    price *= 1 + r * factor;
    closes.push(price);
  }
  return closes;
}

/** Cổ phiếu biến động đúng 1,5 lần VN-Index mỗi phiên — beta lý thuyết bằng 1,5. */
const STOCK_BETA_1_5: ReadonlyArray<number> = betaScaledCloses(MARKET_CLOSES, 1.5);

/** Cổ phiếu đi NGƯỢC thị trường, biên độ bằng nửa — beta lý thuyết bằng −0,5. */
const STOCK_BETA_NEG_0_5: ReadonlyArray<number> = betaScaledCloses(MARKET_CLOSES, -0.5);

/*
 * ── 0. Beta ────────────────────────────────────────────────────────────────────────────
 *
 * Không phải một TỶ SỐ như sáu công thức còn lại của file — Beta là chính THƯỚC ĐO rủi ro mà
 * tỷ số Treynor ở mục 3 đem chia cho lợi suất. Đặt trong file này vì cùng ngưỡng tối thiểu
 * 60 phiên và cùng nhóm 'risk', không phải vì cùng loại hình.
 *
 * Từng kẹt vì thiếu dữ liệu: hồi quy cần HAI chuỗi cùng lúc (cổ phiếu và VN-Index), mà
 * `src/data/samples.ts` trước đây chỉ có bốn mã, không mã nào là chỉ số. Gói này thêm
 * `ctx.marketSeries` (xem docblock ở `calc/types.ts`) và một chuỗi VN-Index bản thảo — xem
 * `DataProvider.vnIndex()`. Bộ mẫu bản thảo hiện tại là bốn chuỗi PRNG ĐỘC LẬP không có nhân
 * tố thị trường chung, nên beta tính từ chúng sẽ ra một số GẦN 0 — đúng về mặt toán học, chỉ
 * không minh hoạ được một cổ phiếu thật biến động ra sao. Đó là hạn chế đã biết của bộ số
 * liệu bản thảo, không phải lỗi của công thức; `spec.tests` dưới đây dùng chuỗi dựng riêng
 * để minh hoạ đúng ý nghĩa của beta > 1, beta < 1 và beta âm.
 */

export const BETA: FormulaModule = {
  spec: {
    id: 'beta',
    categoryId: 'risk',
    name: { vi: 'Beta - hệ số rủi ro hệ thống', en: 'Beta - systematic risk coefficient' },
    description: {
      vi: 'Mức một cổ phiếu thường lên xuống theo nhịp thị trường chung, đo bằng VN-Index.',
      en: "How strongly a stock tends to move with the market's ups and downs, measured against the VN-Index.",
    },
    latex: '\\beta_i = \\frac{\\text{Cov}(R_i, R_m)}{\\text{Var}(R_m)}',
    expression: {
      vi: 'Beta = Hiệp phương sai(lợi suất cổ phiếu, lợi suất VN-Index) ÷ Phương sai(lợi suất VN-Index)',
      en: 'Beta = Covariance(stock return, VN-Index return) ÷ Variance(VN-Index return)',
    },
    substitution: '{@cov} ÷ {@var}',
    symbols: [
      {
        latex: '\\beta_i',
        meaning: {
          vi: 'hệ số beta của cổ phiếu i, đo độ nhạy theo nhịp thị trường, lần',
          en: 'beta of stock i, its sensitivity to the way the market moves, times',
        },
      },
      {
        latex: '\\text{Cov}',
        meaning: {
          vi: 'hiệp phương sai, đo mức hai chuỗi lợi suất cùng lên xuống với nhau',
          en: 'covariance, how much two return series rise and fall together',
        },
      },
      {
        latex: 'R_i',
        meaning: { vi: 'lợi suất từng phiên của cổ phiếu i', en: 'per-session return of stock i' },
      },
      {
        latex: 'R_m',
        meaning: {
          vi: 'lợi suất từng phiên của thị trường, đo bằng VN-Index',
          en: 'per-session return of the market, measured by the VN-Index',
        },
      },
      {
        latex: '\\text{Var}',
        meaning: {
          vi: 'phương sai, đo mức lợi suất thị trường dao động quanh trung bình',
          en: 'variance, how far market returns spread around their mean',
        },
      },
      { latex: 'i', meaning: { vi: 'cổ phiếu đang xét', en: 'the stock being examined' } },
    ],
    chartType: 'scatter',
    level: 'advanced',
    tags: ['beta', 'he so beta', 'rui ro he thong', 'capm', 'systematic risk', 'hoi quy'],
    resultUnit: 'lần',
    /*
     * Hình "Phân tán lợi suất" (26/10/2026): mỗi phiên một chấm, đúng cửa sổ calc hồi quy — số
     * phiên cuối của ô (kẹp lên MIN_SESSIONS), đủ ở CẢ chuỗi cổ phiếu lẫn chuỗi VN-Index.
     */
    seriesView: { kind: 'scatter', lookbackKey: 'sessions', min: MIN_SESSIONS, fullWindow: true },
    variables: [
      sliderVar(
        'sessions',
        { vi: 'Số phiên lấy để hồi quy', en: 'Number of sessions used for the regression' },
        'phiên',
        60,
        MIN_SESSIONS,
        5000,
        1,
        {
          integer: true,
          description: {
            vi: `Lấy bao nhiêu phiên gần nhất của CẢ HAI chuỗi giá - cổ phiếu và VN-Index - để hồi quy. ${SESSIONS_NOTE}`,
            en: `How many of the most recent sessions of BOTH price series - the stock and the VN-Index - to use for the regression. ${SESSIONS_NOTE_EN}`,
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Mức nhạy của cổ phiếu với nhịp chung của thị trường: hệ số góc của đường hồi quy lợi suất cổ phiếu theo lợi suất VN-Index, cho biết cổ phiếu khuếch đại hay làm dịu nhịp của chỉ số.',
        en: "How sensitive the stock is to the market's own swings: the slope of the regression line of the stock's return against the VN-Index return, showing whether the stock amplifies or dampens the index.",
      },
      whenToUse: {
        vi: 'Dùng khi bạn thấy VN-Index đang chao đảo và muốn biết mỗi khi chỉ số lên hay xuống thì cổ phiếu mình cầm thường đi theo mạnh hơn hay nhẹ hơn.',
        en: 'Use it when you see the VN-Index swinging hard and want to know whether, each time the index moves, the stock you hold tends to follow it by more or by less.',
      },
      howToRead: {
        vi: 'So với mốc 1 của thị trường: lớn hơn nghĩa là mỗi khi VN-Index lên hay xuống, cổ phiếu thường lên hay xuống mạnh hơn, nhỏ hơn là nhẹ hơn. Beta âm nghĩa là cổ phiếu thường đi ngược chiều VN-Index trong các phiên đã chọn.',
        en: 'Compared with the 1 mark: above means that whenever the VN-Index moves, the stock usually moves further in the same direction, below means it moves less. A negative beta means the stock usually moved against the VN-Index over the sessions chosen.',
      },
      commonMistakes: {
        vi: 'Lấy beta của vài chục phiên gần nhất rồi coi là con số cố định lâu dài - beta đổi theo thời gian, nhất là sau các sự kiện lớn của doanh nghiệp như tăng vốn hay đổi ngành nghề kinh doanh chính.',
        en: 'Computing beta from a few dozen recent sessions and treating it as a fixed, permanent number - beta drifts over time, especially after major corporate events such as a capital raise or a change in core business.',
      },
    },
    example: {
      title: {
        vi: 'Beta của FPT theo VN-Index, 60 phiên tới 15/09/2026',
        en: "FPT's beta against the VN-Index, 60 sessions to 2026-09-15",
      },
      inputs: { sessions: 60 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      get marketSeries() {
        return phienViDu('VNINDEX');
      },
      expected: 0.8126,
      note: {
        vi: 'So với mốc 1 lần của thị trường: beta 0,81 nghĩa là trong 60 phiên tới 15/09/2026, khi VN-Index lên hay xuống 1% thì FPT trung bình đi cùng chiều 0,81%. Beta dưới 1 chưa có nghĩa FPT êm hơn chỉ số, vì trong cùng 60 phiên ấy giá FPT dao động 29,24% một năm, còn VN-Index chỉ 18,36%.',
        en: "Compared with the 1 mark set by the market: a beta of 0.81 means that over the 60 sessions to 2026-09-15, whenever the VN-Index moved 1%, FPT moved 0.81% the same way on average. A beta under 1 does not mean FPT is calmer than the index, since over those same 60 sessions FPT's price swung 29.24% a year, against only 18.36% for the VN-Index.",
      },
      source: {
        vi: 'VNDirect, giá đóng cửa CTCP FPT (mã FPT) và VN-Index, chuỗi 250 phiên 12/09/2025 → 15/09/2026.',
        en: 'VNDirect, closing prices of FPT Corp (ticker FPT) and the VN-Index, a 250-session series 2025-09-12 → 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'cổ phiếu biến động gấp rưỡi thị trường: beta 1,5',
        inputs: { sessions: 60 },
        series: STOCK_BETA_1_5,
        marketSeries: MARKET_CLOSES,
        expected: 1.5,
      },
      {
        name: 'cổ phiếu đúng bằng thị trường: beta 1',
        inputs: { sessions: 60 },
        series: MARKET_CLOSES,
        marketSeries: MARKET_CLOSES,
        expected: 1,
      },
      {
        name: 'cổ phiếu đi ngược thị trường, biên độ nửa: beta −0,5',
        inputs: { sessions: 60 },
        series: STOCK_BETA_NEG_0_5,
        marketSeries: MARKET_CLOSES,
        expected: -0.5,
      },
      {
        name: 'VN-Index đứng yên thì phương sai bằng 0, không chia được',
        inputs: { sessions: 60 },
        series: STOCK_BETA_1_5,
        marketSeries: FLAT_CLOSES,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'cổ phiếu mới 30 phiên thì chưa đủ dữ liệu để hồi quy',
        inputs: { sessions: 60 },
        series: SHORT_CLOSES,
        marketSeries: MARKET_CLOSES,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
      {
        name: 'chưa nạp chuỗi VN-Index thì chưa hồi quy được, dù cổ phiếu đủ phiên',
        inputs: { sessions: 60 },
        series: STOCK_BETA_1_5,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_SHARPE_CAPM, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const unit = 'lần';
    const sessions = Math.max(MIN_SESSIONS, Math.round(v('sessions')));

    const stockCloses = requireCloses(ctx, sessions);
    if (!Array.isArray(stockCloses)) return fail(unit, stockCloses);

    const marketCloses = requireMarketCloses(ctx, sessions);
    if (!Array.isArray(marketCloses)) return fail(unit, marketCloses);

    /*
     * Phiên thiếu hoặc hỏng giá đóng cửa nằm trong cửa sổ thì KHÔNG được lặng lẽ lọc đi (29/10/2026):
     * hai chuỗi ghép với nhau theo vị trí tính từ phiên cuối, bỏ một phiên ở giữa chuỗi cổ phiếu thì mọi
     * cặp đứng trước chỗ trống lệch nhau một phiên, và Beta 0,8126 nhảy thành 0,4070 mà không một cảnh
     * báo nào. Chuỗi thị trường không mang ngày nên không ghép theo ngày được; báo thẳng là an toàn nhất.
     */
    const phienHong = (ctx.bars ?? [])
      .slice(-sessions)
      .filter((bar) => typeof bar.close !== 'number' || !(bar.close > 0)).length;
    if (phienHong > 0) {
      return fail(
        unit,
        meaningless(
          {
            vi: `Trong ${String(sessions)} phiên gần nhất có ${String(phienHong)} phiên thiếu hoặc sai giá đóng cửa, nên không ghép được từng phiên của cổ phiếu với VN-Index.`,
            en: `${String(phienHong)} of the last ${String(sessions)} sessions have a missing or invalid close, so the stock cannot be paired session by session with the VN-Index.`,
          },
          {
            vi: 'Điền hoặc xoá phiên hỏng ở màn Bảng dữ liệu rồi tính lại.',
            en: 'Fill in or delete the faulty session on the Data table screen, then recalculate.',
          },
        ),
      );
    }

    const stockReturns = simpleReturns(stockCloses.slice(-sessions));
    const marketReturns = simpleReturns(marketCloses.slice(-sessions));

    const avgStock = mean(stockReturns);
    const avgMarket = mean(marketReturns);

    let covariance = 0;
    let varianceMarket = 0;
    for (let i = 0; i < marketReturns.length; i += 1) {
      const dm = (marketReturns[i] ?? 0) - avgMarket;
      const di = (stockReturns[i] ?? 0) - avgStock;
      covariance += dm * di;
      varianceMarket += dm * dm;
    }

    if (varianceMarket === 0) {
      return fail(
        unit,
        divideByZero(
          { vi: 'Beta', en: 'Beta' },
          { vi: 'Phương sai lợi suất VN-Index', en: 'variance of VN-Index returns' },
          {
            vi: 'VN-Index đứng yên suốt cửa sổ này nên không có biến động để so - chọn cửa sổ dài hơn.',
            en: 'The VN-Index was flat over this window, so there is no volatility to compare against - choose a longer window.',
          },
        ),
      );
    }

    /* Cho dải thay số: hiệp phương sai và phương sai MẪU (chia n − 1), theo %², đúng ký hiệu của hình. */
    const nMau = marketReturns.length - 1;
    return ok(covariance / varianceMarket, unit, {
      extras: { cov: (covariance / nMau) * 1e4, var: (varianceMarket / nMau) * 1e4 },
    });
  },
};

/*
 * ── 1. Tỷ số Sharpe ────────────────────────────────────────────────────────────────────
 */

export const TY_SO_SHARPE: FormulaModule = {
  spec: {
    id: 'ty-so-sharpe',
    categoryId: 'risk',
    name: { vi: 'Tỷ số Sharpe', en: 'Sharpe ratio' },
    description: {
      vi: 'Mỗi đơn vị biến động phải chịu đổi lại được bao nhiêu phần lợi suất vượt trên lãi suất phi rủi ro.',
      en: 'How much excess return over the risk-free rate is earned for each unit of volatility endured.',
    },
    latex: 'S = \\frac{\\bar{r}_p - r_f}{\\sigma_p} \\times \\sqrt{m}',
    expression: {
      vi: 'Tỷ số Sharpe = (Lợi suất bình quân một phiên − Lãi suất phi rủi ro một phiên) ÷ Độ lệch chuẩn lợi suất phiên × căn bậc hai của Số phiên trong một năm',
      en: 'Sharpe ratio = (Average per-session return − Per-session risk-free rate) ÷ Standard deviation of per-session returns × square root of Sessions per year',
    },
    substitution: '({@rTb} − {@rf}) ÷ {@sigma} × √{sessionsPerYear}',
    symbols: [
      {
        latex: 'S',
        meaning: { vi: 'tỷ số Sharpe đã quy năm, lần', en: 'annualized Sharpe ratio, times' },
      },
      {
        latex: '\\bar{r}_p',
        meaning: {
          vi: 'lợi suất bình quân một phiên của danh mục',
          en: 'average per-session return of the portfolio',
        },
      },
      {
        latex: 'r_f',
        meaning: {
          vi: 'lãi suất phi rủi ro / năm, quy về phiên theo lãi kép: (1 + năm)^(1/m) − 1',
          en: 'per-session risk-free rate, which compounds to the Risk-free rate / year over m sessions',
        },
      },
      {
        latex: '\\sigma_p',
        meaning: {
          vi: 'độ lệch chuẩn lợi suất phiên của danh mục',
          en: "standard deviation of the portfolio's per-session returns",
        },
      },
      {
        latex: '\\sqrt{m}',
        meaning: {
          vi: 'hệ số quy năm, bằng căn bậc hai của số phiên trong một năm',
          en: 'annualization factor, the square root of sessions per year',
        },
      },
      {
        latex: 'm',
        meaning: {
          vi: 'số phiên trong một năm, phiên (250 cho chuỗi theo ngày)',
          en: 'sessions per year, 250 for a daily series',
        },
      },
    ],
    chartType: 'histogram',
    level: 'advanced',
    tags: ['sharpe', 'ty so sharpe', 'rui ro dieu chinh', 'risk adjusted', 'do bien dong'],
    resultUnit: 'lần',
    /* Hình "Phân phối lợi suất": cả chuỗi, như `requireCloses()` ở `calc` (21/10/2026). */
    seriesView: { kind: 'distribution', min: MIN_SESSIONS },
    variables: [RISK_FREE_VAR, withSymbol(SESSIONS_VAR, 'm')],
    explanation: {
      meaning: {
        vi: 'Lãi nhiều mà đường giá gập ghềnh thì chưa chắc hơn lãi ít mà êm. Sharpe đặt phần lãi vượt trên lãi suất phi rủi ro lên bàn cân với độ lệch chuẩn của lợi suất từng phiên.',
        en: 'A high return on a bumpy price line is not necessarily better than a lower, smoother one. Sharpe weighs the return earned above the risk-free rate against the standard deviation of session-by-session returns.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn cân nhắc để tiền vào quỹ hay cổ phiếu thay vì giữ trái phiếu chính phủ, và muốn biết phần lãi hơn mức phi rủi ro có xứng với độ lên xuống không.',
        en: 'Use it when you are weighing a fund or a stock portfolio against a government bond and want to know whether the extra return over the risk-free rate is worth the ups and downs you have to sit through.',
      },
      howToRead: {
        vi: 'So với tỷ số Sharpe của một quỹ hay danh mục khác, cùng kỳ và cùng lãi suất phi rủi ro: cao hơn nghĩa là mỗi phần lên xuống phải chịu đổi được nhiều lãi vượt mức phi rủi ro hơn, thấp hơn là kém hơn. Số âm nghĩa là danh mục sinh lời kém lãi suất phi rủi ro.',
        en: 'Compared with the Sharpe ratio of another fund or portfolio over the same period and risk-free rate: higher means each unit of swinging you sit through earns more return above the risk-free rate, lower means it earns less. A negative figure means the portfolio earned less than the risk-free rate over the period.',
      },
      commonMistakes: {
        vi: 'So Sharpe của hai kỳ dài ngắn khác nhau, hoặc quên rằng độ lệch chuẩn phạt cả những phiên TĂNG mạnh - danh mục lãi đột biến vài phiên có thể bị Sharpe chấm điểm thấp oan.',
        en: 'Comparing Sharpe ratios computed over periods of different lengths, or forgetting that standard deviation penalizes strongly RISING sessions too - a portfolio with a few outsized gains can be unfairly marked down by Sharpe.',
      },
    },
    example: {
      title: {
        vi: 'VN-Index 250 phiên tới 15/09/2026, lãi suất phi rủi ro 4,57%/năm',
        en: 'The VN-Index over 250 sessions to 2026-09-15, risk-free rate 4.57%/year',
      },
      inputs: { riskFree: 4.57, sessionsPerYear: 250 },
      get series() {
        return phienViDu('VNINDEX');
      },
      dataset: VNINDEX_2026,
      expected: 0.2896,
      note: {
        vi: 'So với lãi suất phi rủi ro 4,57%/năm: tỷ số dương vì VN-Index lãi hơn mức ấy, nhưng chỉ số dao động tới 20,65% một năm, nên mỗi 1% dao động chỉ đổi được 0,29% lãi vượt mức ấy. Mức 4,57% là lợi suất trái phiếu chính phủ kỳ hạn 10 năm, hạ xuống 3,57%/năm thì tỷ số lên 0,34 lần.',
        en: 'Compared with the 4.57%/year risk-free rate: the ratio is positive because the VN-Index earned more than that rate, but the index swung as much as 20.65% a year, so each 1% of swing bought only 0.29% of return above that rate. That 4.57% is a 10-year government bond yield, and lowering it to 3.57%/year lifts the ratio to 0.34 times.',
      },
      source: {
        vi: 'Chuỗi VN-Index 250 phiên 12/09/2025 → 15/09/2026 (VNDirect); lợi suất trái phiếu chính phủ kỳ hạn 10 năm, chốt 15/09/2026.',
        en: 'VN-Index series of 250 sessions 2025-09-12 → 2026-09-15 (VNDirect); 10-year government bond yield, locked in 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'chuỗi zigzag 60 phiên, phi rủi ro 4,5%/năm ra 1,0217 lần',
        inputs: { riskFree: 4.5, sessionsPerYear: 250 },
        series: ZIGZAG_CLOSES,
        expected: 1.0217,
      },
      {
        name: 'bỏ lãi suất phi rủi ro thì tỷ số cao hơn',
        inputs: { riskFree: 0, sessionsPerYear: 250 },
        series: ZIGZAG_CLOSES,
        expected: 1.1222,
      },
      {
        name: 'coi chuỗi là dữ liệu tuần (52 kỳ/năm) thì quy năm nhẹ hơn hẳn',
        inputs: { riskFree: 4.5, sessionsPerYear: 52 },
        series: ZIGZAG_CLOSES,
        expected: 0.2913,
      },
      {
        name: 'chuỗi giá đứng yên thì độ lệch chuẩn bằng 0',
        inputs: { riskFree: 4.5, sessionsPerYear: 250 },
        series: FLAT_CLOSES,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'mới 30 phiên thì chưa đủ dữ liệu chuỗi',
        inputs: { riskFree: 4.5, sessionsPerYear: 250 },
        series: SHORT_CLOSES,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
      {
        name: 'số phiên trong năm bằng 0 thì không quy năm được',
        inputs: { riskFree: 4.5, sessionsPerYear: 0 },
        series: ZIGZAG_CLOSES,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
    ],
    source: [SOURCE_SHARPE, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const unit = 'lần';

    const closes = requireCloses(ctx, MIN_SESSIONS);
    if (!Array.isArray(closes)) return fail(unit, closes);

    const sessions = v('sessionsPerYear');
    const badSessions = invalidSessionsPerYear(sessions);
    if (badSessions !== null) return fail(unit, badSessions);

    const returns = simpleReturns(closes);
    const deviation = sampleStdDev(returns);
    if (deviation === 0)
      return fail(unit, flatSeriesWarning({ vi: 'tỷ số Sharpe', en: 'the Sharpe ratio' }));

    const excess = mean(returns) - perSessionRate(v('riskFree'), sessions);
    return ok((excess / deviation) * Math.sqrt(sessions), unit, {
      extras: {
        meanReturn: mean(returns) * 100,
        volatility: deviation * Math.sqrt(sessions) * 100,
        /* Ba ký hiệu của hình, theo % một phiên, cho dải thay số. */
        rTb: mean(returns) * 100,
        rf: perSessionRate(v('riskFree'), sessions) * 100,
        sigma: deviation * 100,
      },
    });
  },
};

/*
 * ── 2. Tỷ số Sortino ───────────────────────────────────────────────────────────────────
 */

export const TY_SO_SORTINO: FormulaModule = {
  spec: {
    id: 'ty-so-sortino',
    categoryId: 'risk',
    name: { vi: 'Tỷ số Sortino', en: 'Sortino ratio' },
    description: {
      vi: 'Như Sharpe nhưng mẫu số chỉ đếm phần biến động ĐI XUỐNG - phần rủi ro mà nhà đầu tư thật sự sợ.',
      en: 'Like Sharpe, but the denominator counts only DOWNSIDE volatility - the kind of risk investors actually fear.',
    },
    latex:
      'Sortino = \\frac{\\bar{r}_p - r_f}{\\sigma_d} \\times \\sqrt{m}, \\quad \\sigma_d = \\sqrt{\\frac{1}{n} \\sum_{t=1}^{n} \\min(0, r_t - r_f)^2}',
    /*
     * Hình hai vế thì dòng chữ hai DÒNG, ngắt đúng chỗ `\quad` (luật 6, `expression-rules.ts`).
     * Bản đầu chỉ đọc vế tỷ số; bản vá nối vế sau bằng ", với" và chủ dự án bác tiếp vì dấu phẩy
     * khó nhìn (18/09/2026). Vế sau chia cho TỔNG số phiên, đúng `downsideDeviation()`.
     */
    expression: {
      vi: 'Tỷ số Sortino = (Lợi suất bình quân một phiên − Ngưỡng phi rủi ro một phiên) ÷ Độ lệch chuẩn phần giảm × căn bậc hai của Số phiên trong một năm\nĐộ lệch chuẩn phần giảm = căn bậc hai của (Tổng bình phương phần hụt dưới ngưỡng ÷ Tổng số phiên)',
      en: 'Sortino ratio = (Average per-session return − Per-session risk-free threshold) ÷ Downside deviation × square root of Sessions per year\nDownside deviation = square root of (Sum of squared shortfalls below the threshold ÷ Total number of sessions)',
    },
    substitution: '({@rTb} − {@rf}) ÷ √(1 ÷ {@n} × {@tongHut}) × √{sessionsPerYear}',
    symbols: [
      {
        latex: 'Sortino',
        meaning: { vi: 'tỷ số Sortino đã quy năm, lần', en: 'annualized Sortino ratio, times' },
      },
      {
        latex: '\\bar{r}_p',
        meaning: {
          vi: 'lợi suất bình quân một phiên của danh mục',
          en: 'average per-session return of the portfolio',
        },
      },
      {
        latex: 'r_f',
        meaning: {
          vi: 'lãi phi rủi ro / năm, quy về phiên theo lãi kép (1 + năm)^(1/m) − 1, làm ngưỡng',
          en: 'per-session risk-free threshold, compounding to the Risk-free rate / year over m sessions',
        },
      },
      {
        latex: '\\sigma_d',
        meaning: {
          vi: 'độ lệch chuẩn phần giảm: chỉ cộng phần hụt dưới ngưỡng, chia cho cả n phiên',
          en: 'downside deviation: only shortfalls below the threshold are summed, divided by all n',
        },
      },
      {
        latex: '\\sqrt{m}',
        meaning: {
          vi: 'hệ số quy năm, bằng căn bậc hai của số phiên trong một năm',
          en: 'annualization factor, the square root of sessions per year',
        },
      },
      {
        latex: 'm',
        meaning: {
          vi: 'số phiên trong một năm, phiên (250 cho chuỗi theo ngày)',
          en: 'sessions per year, 250 for a daily series',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'tổng số phiên lợi suất trong chuỗi, kể cả phiên không dưới ngưỡng',
          en: 'total number of return sessions, including those not below the threshold',
        },
      },
      { latex: 'r_t', meaning: { vi: 'lợi suất của phiên t', en: 'return of session t' } },
      {
        latex: 't',
        meaning: {
          vi: 'phiên đang xét, đánh số từ 1 tới n',
          en: 'the session being examined, numbered 1 to n',
        },
      },
      {
        latex: '\\min(0, r_t - r_f)',
        meaning: {
          vi: 'phần hụt dưới ngưỡng của phiên t; phiên trên ngưỡng tính là 0',
          en: 'shortfall below the threshold in session t; a session above it counts as 0',
        },
      },
    ],
    chartType: 'histogram',
    level: 'advanced',
    tags: ['sortino', 'ty so sortino', 'downside risk', 'rui ro giam gia', 'do lech phan giam'],
    resultUnit: 'lần',
    /* Hình "Phân phối lợi suất": cả chuỗi, như `requireCloses()` ở `calc` (21/10/2026). */
    seriesView: { kind: 'distribution', min: MIN_SESSIONS },
    variables: [RISK_FREE_VAR, withSymbol(SESSIONS_VAR, 'm')],
    explanation: {
      meaning: {
        vi: 'Sharpe phạt cả những phiên tăng vọt vì chúng cũng làm độ lệch chuẩn phình ra. Sortino chỉ đo phần lợi suất rơi dưới ngưỡng chấp nhận được, nên đúng với cảm nhận rủi ro của người bỏ tiền.',
        en: 'Sharpe penalizes even sharply rising sessions, since they also inflate the standard deviation. Sortino measures only the return that falls below an acceptable threshold, matching how investors actually perceive risk.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn so hai quỹ mà một quỹ hay có phiên tăng vọt, và muốn biết phần lãi hơn mức phi rủi ro có xứng với các phiên lỗ không, không coi cú tăng vọt là rủi ro.',
        en: 'Use it when you are comparing two funds, one of which has the odd session that shoots up, and want to know whether its return above the risk-free rate is worth its losing sessions, without counting jumps as risk.',
      },
      howToRead: {
        vi: 'So với tỷ số Sortino của quỹ hay danh mục bạn đang đặt cạnh, cùng kỳ và cùng lãi suất phi rủi ro: cao hơn nghĩa là phần lãi vượt mức phi rủi ro bù cho các phiên lỗ tốt hơn, thấp hơn là kém hơn. Số âm nghĩa là lãi bình quân còn thua mức phi rủi ro.',
        en: 'Compared with the Sortino ratio of the fund or portfolio you are weighing it against, over the same period and risk-free rate: higher means its return above the risk-free rate pays better for the losing sessions, lower means it pays worse. A negative figure means the average return fell short of the risk-free rate.',
      },
      commonMistakes: {
        vi: 'So thẳng Sortino với Sharpe rồi kết luận danh mục "tốt hơn" - hai thước đo có mẫu số khác nhau. Ngoài ra mẫu số chia cho TỔNG số phiên, nên chuỗi hầu như không có phiên giảm sẽ cho ra con số rất lớn, cần cảnh giác.',
        en: 'Comparing Sortino directly against Sharpe and concluding the portfolio is "better" - the two measures use different denominators. Also, the denominator divides by the TOTAL number of sessions, so a series with almost no losing sessions produces a suspiciously huge number.',
      },
    },
    example: {
      title: {
        vi: 'VN-Index 250 phiên tới 15/09/2026, ngưỡng là lãi suất phi rủi ro 4,57%/năm',
        en: 'The VN-Index over 250 sessions to 2026-09-15, threshold at the 4.57%/year risk-free rate',
      },
      inputs: { riskFree: 4.57, sessionsPerYear: 250 },
      get series() {
        return phienViDu('VNINDEX');
      },
      dataset: VNINDEX_2026,
      expected: 0.3896,
      note: {
        vi: 'So với lãi suất phi rủi ro 4,57%/năm: VN-Index lãi hơn mức ấy nên tỷ số dương, và tính riêng dao động của các phiên lãi kém mức ấy, 15,35% một năm, thì mỗi 1% đổi được 0,39% lãi vượt. Tỷ số Sharpe của cùng chuỗi chỉ 0,29 lần vì tính cả phiên tăng mạnh là rủi ro, nên 0,39 cao hơn không có nghĩa lãi nhiều hơn.',
        en: 'Compared with the 4.57%/year risk-free rate: the VN-Index earned more than that rate, so the ratio is positive, and counting only the swing of sessions that earned less, 15.35% a year, each 1% of it bought 0.39% of extra return. The Sharpe ratio of the same series is only 0.29 because it also counts strong up sessions as risk, so the higher 0.39 does not mean more profit.',
      },
      source: {
        vi: 'Chuỗi VN-Index 250 phiên 12/09/2025 → 15/09/2026 (VNDirect); lợi suất trái phiếu chính phủ kỳ hạn 10 năm, chốt 15/09/2026.',
        en: 'VN-Index series of 250 sessions 2025-09-12 → 2026-09-15 (VNDirect); 10-year government bond yield, locked in 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'chuỗi zigzag 60 phiên ra 1,5819 lần, cao hơn Sharpe cùng chuỗi',
        inputs: { riskFree: 4.5, sessionsPerYear: 250 },
        series: ZIGZAG_CLOSES,
        expected: 1.5819,
      },
      {
        name: 'chuỗi hình chữ V ra 3,4014 lần',
        inputs: { riskFree: 4.5, sessionsPerYear: 250 },
        series: DIP_CLOSES,
        expected: 3.4014,
      },
      {
        name: 'chuỗi đứng yên thì mọi phiên đều dưới ngưỡng, tỷ số âm',
        inputs: { riskFree: 4.5, sessionsPerYear: 250 },
        series: FLAT_CLOSES,
        expected: -15.8114,
      },
      {
        name: 'chuỗi tăng đều không có phiên nào dưới ngưỡng nên mẫu số bằng 0',
        inputs: { riskFree: 4.5, sessionsPerYear: 250 },
        series: RISING_CLOSES,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'mới 30 phiên thì chưa đủ dữ liệu chuỗi',
        inputs: { riskFree: 4.5, sessionsPerYear: 250 },
        series: SHORT_CLOSES,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_SORTINO, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const unit = 'lần';

    const closes = requireCloses(ctx, MIN_SESSIONS);
    if (!Array.isArray(closes)) return fail(unit, closes);

    const sessions = v('sessionsPerYear');
    const badSessions = invalidSessionsPerYear(sessions);
    if (badSessions !== null) return fail(unit, badSessions);

    const returns = simpleReturns(closes);
    const target = perSessionRate(v('riskFree'), sessions);
    const deviation = downsideDeviation(returns, target);

    if (deviation === 0) {
      return fail(
        unit,
        divideByZero(
          { vi: 'tỷ số Sortino', en: 'the Sortino ratio' },
          { vi: 'Độ lệch chuẩn phần giảm', en: 'downside deviation' },
          {
            vi: 'Chuỗi này không có phiên nào rơi dưới ngưỡng phi rủi ro nên không có rủi ro giảm giá để chia - dùng tỷ số Sharpe hoặc kéo dài chuỗi giá.',
            en: 'This series has no session falling below the risk-free threshold, so there is no downside risk to divide by - use the Sharpe ratio instead, or extend the price series.',
          },
        ),
      );
    }

    return ok(((mean(returns) - target) / deviation) * Math.sqrt(sessions), unit, {
      extras: {
        meanReturn: mean(returns) * 100,
        downsideDeviation: deviation * Math.sqrt(sessions) * 100,
        /*
         * Cho dải thay số, theo % một phiên: σ_d thay bằng chính định nghĩa của nó ở vế thứ hai của
         * hình, √(1 ÷ n × tổng bình phương phần hụt dưới ngưỡng).
         */
        rTb: mean(returns) * 100,
        rf: target * 100,
        n: returns.length,
        tongHut: returns.reduce((sum, r) => sum + Math.min(0, r - target) ** 2, 0) * 1e4,
      },
    });
  },
};

/*
 * ── 3. Tỷ số Treynor ───────────────────────────────────────────────────────────────────
 */

export const TY_SO_TREYNOR: FormulaModule = {
  spec: {
    id: 'ty-so-treynor',
    categoryId: 'risk',
    name: { vi: 'Tỷ số Treynor', en: 'Treynor ratio' },
    description: {
      vi: 'Phần lợi suất vượt lãi suất phi rủi ro tính trên mỗi đơn vị beta - rủi ro không thể phân tán bằng cách đa dạng hoá.',
      en: 'The excess return over the risk-free rate earned per unit of beta - the risk that diversification cannot remove.',
    },
    latex: 'T = \\frac{(\\bar{r}_p - r_f) \\times m}{\\beta_p}',
    expression: {
      vi: 'Tỷ số Treynor = (Lợi suất bình quân một phiên − Lãi suất phi rủi ro một phiên) × Số phiên trong một năm ÷ Hệ số beta',
      en: 'Treynor ratio = (Average per-session return − Per-session risk-free rate) × Sessions per year ÷ Beta coefficient',
    },
    substitution: '({@rTb} − {@rf}) × {sessionsPerYear} ÷ {beta}',
    symbols: [
      {
        latex: 'T',
        meaning: {
          vi: 'tỷ số Treynor, tức lợi suất vượt phi rủi ro quy năm trên mỗi đơn vị beta, %/năm',
          en: 'Treynor ratio, the annualized excess return per unit of beta, %/year',
        },
      },
      {
        latex: '\\bar{r}_p',
        meaning: {
          vi: 'lợi suất bình quân một phiên của danh mục',
          en: 'average per-session return of the portfolio',
        },
      },
      {
        latex: 'r_f',
        meaning: {
          vi: 'lãi suất phi rủi ro / năm, quy về phiên theo lãi kép: (1 + năm)^(1/m) − 1',
          en: 'per-session risk-free rate, which compounds to the Risk-free rate / year over m sessions',
        },
      },
      {
        latex: 'm',
        meaning: {
          vi: 'số phiên trong một năm, nhân vào để quy năm',
          en: 'sessions per year, the multiplier that annualizes',
        },
      },
      {
        latex: '\\beta_p',
        meaning: {
          vi: 'hệ số beta của danh mục, lần',
          en: 'portfolio beta coefficient, times',
        },
      },
    ],
    chartType: 'scatter',
    level: 'advanced',
    tags: ['treynor', 'ty so treynor', 'beta', 'rui ro he thong', 'risk adjusted'],
    resultUnit: '%/năm',
    /* Hình "Phân phối lợi suất": cả chuỗi, như `requireCloses()` ở `calc` (21/10/2026). */
    seriesView: { kind: 'distribution', min: MIN_SESSIONS },
    variables: [
      RISK_FREE_VAR,
      withSymbol(SESSIONS_VAR, 'm'),
      numberVar(
        'beta',
        { vi: 'Hệ số beta của danh mục (βp)', en: 'Portfolio beta coefficient (βp)' },
        'lần',
        1.2,
        {
          min: -10,
          max: 10,
          // Trước gói này câu mô tả cố ý KHÔNG nhắc "công thức Beta" vì thư viện chưa có — nay
          // đã đăng ký (`BETA` phía trên), nên nêu lại làm một nguồn thật.
          description: {
            vi: 'Số liệu được nhập sẽ được tính bằng công thức Beta của thư viện này (cần cả chuỗi giá cổ phiếu lẫn chuỗi VN-Index, mỗi chuỗi tối thiểu 60 phiên), hoặc lấy từ bảng dữ liệu công ty chứng khoán, báo cáo quỹ hay trang thống kê của sở giao dịch. Beta 1 nghĩa là danh mục thường lên xuống đúng theo nhịp thị trường.',
            en: "The figure you enter comes from this library's Beta formula (it needs both the stock price series and the VN-Index series, at least 60 sessions each), or from a brokerage data table, a fund report or an exchange statistics page. A beta of 1 means the portfolio tends to move in step with the market.",
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Sharpe chia cho TOÀN BỘ biến động, Treynor chỉ chia cho phần biến động đi cùng thị trường. Ai đã nắm một danh mục đa dạng thì phần riêng lẻ coi như đã triệt tiêu, chỉ còn beta là đáng tính tiền.',
        en: 'Sharpe divides by TOTAL volatility, Treynor divides only by the volatility that moves with the market. Anyone holding a diversified portfolio has already eliminated the idiosyncratic part, so only beta is worth pricing.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đã chia tiền ra nhiều mã và muốn chấm riêng một quỹ hay một phần, xem phần lãi hơn mức phi rủi ro có xứng với mức nó lên xuống theo thị trường không.',
        en: 'Use it when you have already spread your money across many stocks and want to grade one fund or one slice of those holdings, checking whether its return above the risk-free rate is worth how much it moves with the market.',
      },
      howToRead: {
        vi: 'So với phần VN-Index lãi hơn lãi suất phi rủi ro trong cùng kỳ, tính theo năm: cao hơn nghĩa là mỗi phần rủi ro theo thị trường mà danh mục gánh được trả công hơn chính thị trường, thấp hơn là kém hơn. Số âm nghĩa là lãi của danh mục còn thua mức phi rủi ro.',
        en: "Compared with how much the VN-Index earned above the risk-free rate over the same period, per year: higher means each unit of market risk the portfolio carries is paid better than the market itself, lower means it is paid worse. A negative figure means the portfolio's return fell short of the risk-free rate.",
      },
      commonMistakes: {
        vi: 'Dùng Treynor cho một danh mục chỉ có vài mã: khi chưa đa dạng hoá thì rủi ro riêng lẻ còn rất lớn mà beta không hề đo tới, nên tỷ số vẽ ra bức tranh quá đẹp.',
        en: 'Using Treynor for a portfolio holding only a handful of stocks: without diversification, idiosyncratic risk is still large and beta does not capture it at all, so the ratio paints too flattering a picture.',
      },
    },
    example: {
      title: {
        vi: 'VN-Index 250 phiên tới 15/09/2026, beta bằng 1 và lãi suất phi rủi ro 4,57%/năm',
        en: 'The VN-Index over 250 sessions to 2026-09-15, beta of 1 and risk-free rate 4.57%/year',
      },
      inputs: { riskFree: 4.57, sessionsPerYear: 250, beta: 1 },
      get series() {
        return phienViDu('VNINDEX');
      },
      dataset: VNINDEX_2026,
      expected: 5.9818,
      note: {
        vi: 'So với mức không của một khoản chỉ lãi ngang lãi suất phi rủi ro: 5,98% một năm là phần VN-Index lãi hơn lãi suất phi rủi ro 4,57%, tính trên mỗi đơn vị beta. Beta của chính VN-Index bằng 1, nên ghép beta của cổ phiếu khác vào lãi của chỉ số sẽ cho con số không còn cùng một danh mục.',
        en: 'Compared with zero, the figure for an investment that only matches the risk-free rate: 5.98% a year is how much the VN-Index earned above the 4.57% risk-free rate, per unit of beta. The VN-Index’s own beta is 1, so pairing another stock’s beta with the index’s return would give a figure that no longer describes one portfolio.',
      },
      source: {
        vi: 'Chuỗi VN-Index 250 phiên 12/09/2025 → 15/09/2026 (VNDirect); lợi suất trái phiếu chính phủ kỳ hạn 10 năm, chốt 15/09/2026; beta của chính VN-Index bằng 1.',
        en: 'VN-Index series of 250 sessions 2025-09-12 → 2026-09-15 (VNDirect); 10-year government bond yield, locked in 2026-09-15; the VN-Index’s own beta is 1.',
      },
    },
    tests: [
      {
        name: 'beta 1,2 ra 37,2819%/năm cho mỗi đơn vị beta',
        inputs: { riskFree: 4.5, sessionsPerYear: 250, beta: 1.2 },
        series: ZIGZAG_CLOSES,
        expected: 37.2819,
      },
      {
        name: 'beta bằng 1 thì tỷ số đúng bằng lợi suất vượt chuẩn quy năm',
        inputs: { riskFree: 4.5, sessionsPerYear: 250, beta: 1 },
        series: ZIGZAG_CLOSES,
        expected: 44.7383,
      },
      {
        name: 'beta bằng 0 thì không có rủi ro hệ thống để chia',
        inputs: { riskFree: 4.5, sessionsPerYear: 250, beta: 0 },
        series: ZIGZAG_CLOSES,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'beta âm làm tỷ số không còn diễn giải được',
        inputs: { riskFree: 4.5, sessionsPerYear: 250, beta: -0.5 },
        series: ZIGZAG_CLOSES,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'mới 30 phiên thì chưa đủ dữ liệu chuỗi',
        inputs: { riskFree: 4.5, sessionsPerYear: 250, beta: 1.2 },
        series: SHORT_CLOSES,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_TREYNOR, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const unit = '%/năm';

    const closes = requireCloses(ctx, MIN_SESSIONS);
    if (!Array.isArray(closes)) return fail(unit, closes);

    const sessions = v('sessionsPerYear');
    const badSessions = invalidSessionsPerYear(sessions);
    if (badSessions !== null) return fail(unit, badSessions);

    const beta = v('beta');
    /*
     * Câu dưới ô beta (18/11/2026), chung cho hai nhánh bên dưới: 0 và âm cùng hỏng, nên đúng khuôn
     * `input.errPositive`, nhãn ô bỏ ký hiệu (βp).
     */
    const betaLonHon0 = {
      vi: 'Hệ số beta của danh mục lớn hơn 0.',
      en: 'Portfolio beta coefficient must be greater than 0.',
    };
    if (beta === 0) {
      return fail(
        unit,
        atField(
          divideByZero(
            { vi: 'tỷ số Treynor', en: 'the Treynor ratio' },
            { vi: 'Hệ số beta', en: 'beta coefficient' },
            {
              vi: 'Beta bằng 0 nghĩa là danh mục không hề đi theo thị trường - dùng tỷ số Sharpe thay thế.',
              en: 'A beta of 0 means the portfolio does not move with the market at all - use the Sharpe ratio instead.',
            },
          ),
          'beta',
          betaLonHon0,
        ),
      );
    }
    if (beta < 0) {
      return fail(
        unit,
        atField(
          meaningless(
            {
              vi: 'Beta âm làm tỷ số Treynor đảo dấu: danh mục lãi vẫn cho ra con số âm, và danh mục lỗ lại cho ra con số dương.',
              en: 'A negative beta flips the sign of the Treynor ratio: a gaining portfolio still produces a negative number, and a losing portfolio produces a positive one.',
            },
            {
              vi: 'Nhập beta dương, hoặc dùng tỷ số Sharpe cho danh mục đi ngược thị trường.',
              en: 'Enter a positive beta, or use the Sharpe ratio for a portfolio that moves opposite the market.',
            },
          ),
          'beta',
          betaLonHon0,
        ),
      );
    }

    const returns = simpleReturns(closes);
    const excess = mean(returns) - perSessionRate(v('riskFree'), sessions);
    return ok(((excess * sessions) / beta) * 100, unit, {
      extras: {
        excessReturn: excess * sessions * 100,
        /* Hai ký hiệu của hình, theo % một phiên, cho dải thay số. */
        rTb: mean(returns) * 100,
        rf: perSessionRate(v('riskFree'), sessions) * 100,
      },
    });
  },
};

/*
 * ── 4. Tỷ số thông tin ─────────────────────────────────────────────────────────────────
 */

export const TY_SO_THONG_TIN: FormulaModule = {
  spec: {
    id: 'ty-so-thong-tin',
    categoryId: 'risk',
    name: { vi: 'Tỷ số thông tin', en: 'Information ratio' },
    description: {
      vi: 'Phần lợi suất thắng được chuẩn so sánh, tính trên mỗi đơn vị rủi ro phải chấp nhận để đi lệch khỏi chuẩn.',
      en: 'The return earned above a benchmark, per unit of risk taken on by deviating from that benchmark.',
    },
    latex: 'IR = \\frac{\\bar{r}_p - \\bar{r}_b}{\\sigma_{p-b}} \\times \\sqrt{m}',
    expression: {
      vi: 'Tỷ số thông tin = (Lợi suất bình quân một phiên − Lợi suất chuẩn một phiên) ÷ Độ lệch chuẩn phần chênh lệch × căn bậc hai của Số phiên trong một năm',
      en: 'Information ratio = (Average per-session return − Per-session benchmark return) ÷ Standard deviation of the difference × square root of Sessions per year',
    },
    substitution: '({@rTb} − {@rb}) ÷ {@sigma} × √{sessionsPerYear}',
    symbols: [
      {
        latex: 'IR',
        meaning: {
          vi: 'tỷ số thông tin đã quy năm, lần',
          en: 'annualized information ratio, times',
        },
      },
      {
        latex: '\\bar{r}_p',
        meaning: {
          vi: 'lợi suất bình quân một phiên của danh mục',
          en: 'average per-session return of the portfolio',
        },
      },
      {
        latex: '\\bar{r}_b',
        meaning: {
          vi: 'lợi suất chuẩn / năm đã nhập, quy về phiên theo lãi kép: (1 + năm)^(1/m) − 1',
          en: 'per-session benchmark return, compounding to the Benchmark return / year over m sessions',
        },
      },
      {
        latex: '\\sigma_{p-b}',
        meaning: {
          vi: 'sai số theo dõi, tức độ lệch chuẩn của phần chênh danh mục trừ chuẩn',
          en: 'tracking error, the standard deviation of the portfolio-minus-benchmark gap',
        },
      },
      {
        latex: '\\sqrt{m}',
        meaning: {
          vi: 'hệ số quy năm, bằng căn bậc hai của số phiên trong một năm',
          en: 'annualization factor, the square root of sessions per year',
        },
      },
      {
        latex: 'm',
        meaning: {
          vi: 'số phiên trong một năm, phiên (250 cho chuỗi theo ngày)',
          en: 'sessions per year, 250 for a daily series',
        },
      },
    ],
    chartType: 'histogram',
    level: 'advanced',
    tags: ['information ratio', 'ty so thong tin', 'vuot chuan', 'benchmark', 'sai so theo doi'],
    resultUnit: 'lần',
    /* Hình "Phân phối lợi suất": cả chuỗi, như `requireCloses()` ở `calc` (21/10/2026). */
    seriesView: { kind: 'distribution', min: MIN_SESSIONS },
    variables: [
      numberVar(
        'benchmarkReturn',
        { vi: 'Lợi suất chuẩn so sánh / năm', en: 'Benchmark return / year' },
        '%',
        12,
        {
          min: -100,
          max: 200,
          description: {
            vi: 'Mức tăng cả năm của chuẩn dùng để so, ví dụ VN-Index. Nhập một con số duy nhất chứ không phải cả chuỗi.',
            en: 'The full-year gain of the benchmark used for comparison, such as the VN-Index. Enter a single number, not a whole series.',
          },
        },
      ),
      withSymbol(SESSIONS_VAR, 'm'),
    ],
    explanation: {
      meaning: {
        vi: 'Phần thắng so với chuẩn, chia cho mức độ đi lệch khỏi chuẩn: thắng bằng cách bám sát chuẩn được chấm cao hơn thắng cùng chừng ấy bằng một cú đánh cược lệch hẳn.',
        en: 'Outperformance against the benchmark divided by how far the portfolio strays from it: beating the benchmark while tracking it closely scores higher than beating it by the same margin through a bold bet away from it.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn cầm một quỹ hay một danh mục tự chọn mã và muốn biết nó có thắng VN-Index không, và phần thắng ấy có xứng với độ lên xuống không.',
        en: 'Use it when you hold a fund or a portfolio of hand-picked stocks and want to know whether it beat the VN-Index, and whether that edge was worth the ups and downs it took.',
      },
      howToRead: {
        vi: 'So với tỷ số thông tin của chính danh mục ở kỳ trước, nhập mức chuẩn theo cùng cách: cao hơn nghĩa là phần thắng chuẩn kỳ này xứng với độ lên xuống phải chịu hơn kỳ trước, thấp hơn là kém đi. Số âm nghĩa là danh mục đang thua mức chuẩn bạn nhập.',
        en: "Compared with the same portfolio's information ratio in an earlier period, with the benchmark entered the same way: higher means its lead over the benchmark now pays better for the swings you sit through, lower means it pays worse. A negative figure means the portfolio is trailing the benchmark you entered.",
      },
      commonMistakes: {
        vi: 'Đọc tỷ số thông tin như Sharpe. Sharpe so với lãi suất phi rủi ro, tỷ số thông tin so với chuẩn thị trường - một danh mục có thể tốt theo thước này và tệ theo thước kia.',
        en: 'Reading the information ratio the same way as Sharpe. Sharpe compares against the risk-free rate, the information ratio against a market benchmark - a portfolio can look good by one measure and poor by the other.',
      },
    },
    note: {
      vi: 'Bản rút gọn: chuẩn so sánh nhập bằng MỘT con số %/năm thay vì cả chuỗi, nên sai số theo dõi ở mẫu số chính là độ lệch chuẩn lợi suất của danh mục. Muốn sai số theo dõi đúng nghĩa thì cần chuỗi giá của chuẩn để trừ theo từng phiên - phần đó chờ gói nhập hai chuỗi.',
      en: "Simplified version: the benchmark is entered as a SINGLE %/year figure rather than a full series, so the tracking error in the denominator is simply the standard deviation of the portfolio's own returns. A true tracking error needs the benchmark's own price series to subtract session by session - that awaits the two-series input package.",
    },
    example: {
      title: {
        vi: 'VN-Index 250 phiên tới 15/09/2026 so với chuẩn gửi tiết kiệm 6,8%/năm',
        en: 'The VN-Index over 250 sessions to 2026-09-15 against a 6.8%/year savings benchmark',
      },
      inputs: { benchmarkReturn: 6.8, sessionsPerYear: 250 },
      get series() {
        return phienViDu('VNINDEX');
      },
      dataset: VNINDEX_2026,
      expected: 0.1874,
      note: {
        vi: 'So với mốc 0 lần: 0,19 lần là số dương nhưng nhỏ, tức VN-Index lãi bình quân hơn gửi tiết kiệm 6,8%/năm một khoản 3,87% một năm, song khoản ấy chỉ bằng 18,74% mức lên xuống 20,65% một năm của chỉ số. Chuẩn ở đây là lãi cố định chứ không phải chỉ số, nên con số trùng đúng tỷ số Sharpe của cùng chuỗi với cùng mức lãi ấy.',
        en: "Compared with the 0 mark: 0.19 times is positive but small, meaning that the VN-Index's average return beat a 6.8%/year savings deposit by 3.87% a year, yet that extra return is only 18.74% of the index's 20.65% yearly swing. The benchmark here is a fixed rate rather than an index, so this figure is exactly the Sharpe ratio of the same series at that same rate.",
      },
      source: {
        vi: 'Chuỗi VN-Index 250 phiên 12/09/2025 → 15/09/2026 (VNDirect); lãi suất tiết kiệm trực tuyến 12 tháng nhóm ngân hàng Big4, tháng 9/2026.',
        en: 'VN-Index series of 250 sessions 2025-09-12 → 2026-09-15 (VNDirect); 12-month online savings rate at the Big4 banks, September 2026.',
      },
    },
    tests: [
      {
        name: 'chuẩn 12%/năm cho tỷ số 0,8634 lần',
        inputs: { benchmarkReturn: 12, sessionsPerYear: 250 },
        series: ZIGZAG_CLOSES,
        expected: 0.8634,
      },
      {
        name: 'chuẩn 0%/năm thì tỷ số trùng Sharpe khi bỏ lãi suất phi rủi ro',
        inputs: { benchmarkReturn: 0, sessionsPerYear: 250 },
        series: ZIGZAG_CLOSES,
        expected: 1.1222,
      },
      {
        name: 'chuẩn tăng 60%/năm thì phần thắng gần như biến mất',
        inputs: { benchmarkReturn: 60, sessionsPerYear: 250 },
        series: ZIGZAG_CLOSES,
        expected: 0.0479,
      },
      {
        name: 'chuỗi giá đứng yên thì mẫu số bằng 0',
        inputs: { benchmarkReturn: 12, sessionsPerYear: 250 },
        series: FLAT_CLOSES,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'mới 30 phiên thì chưa đủ dữ liệu chuỗi',
        inputs: { benchmarkReturn: 12, sessionsPerYear: 250 },
        series: SHORT_CLOSES,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_GRINOLD_KAHN, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const unit = 'lần';

    const closes = requireCloses(ctx, MIN_SESSIONS);
    if (!Array.isArray(closes)) return fail(unit, closes);

    const sessions = v('sessionsPerYear');
    const badSessions = invalidSessionsPerYear(sessions);
    if (badSessions !== null) return fail(unit, badSessions);

    const returns = simpleReturns(closes);
    // Chuẩn là một con số vô hướng nên trừ đi cùng một lượng ở mọi phiên: độ lệch chuẩn của
    // phần chênh lệch bằng đúng độ lệch chuẩn lợi suất danh mục (xem `note` của spec).
    const deviation = sampleStdDev(returns);
    if (deviation === 0)
      return fail(unit, flatSeriesWarning({ vi: 'tỷ số thông tin', en: 'the information ratio' }));

    const active = mean(returns) - perSessionRate(v('benchmarkReturn'), sessions);
    return ok((active / deviation) * Math.sqrt(sessions), unit, {
      extras: {
        activeReturn: active * sessions * 100,
        trackingError: deviation * Math.sqrt(sessions) * 100,
        /* Ba ký hiệu của hình, theo % một phiên, cho dải thay số. */
        rTb: mean(returns) * 100,
        rb: perSessionRate(v('benchmarkReturn'), sessions) * 100,
        sigma: deviation * 100,
      },
    });
  },
};

/*
 * ── 5. Tỷ số Calmar ────────────────────────────────────────────────────────────────────
 */

export const TY_SO_CALMAR: FormulaModule = {
  spec: {
    id: 'ty-so-calmar',
    categoryId: 'risk',
    name: { vi: 'Tỷ số Calmar', en: 'Calmar ratio' },
    description: {
      vi: 'Lợi suất năm hoá chia cho mức sụt giảm sâu nhất - đo phần lãi đổi lại bằng cú đau lớn nhất đã phải chịu.',
      en: 'Annualized return divided by the maximum drawdown - the return earned in exchange for the biggest pain endured.',
    },
    latex: 'Calmar = \\frac{r_{nam}}{MDD}',
    expression: {
      vi: 'Tỷ số Calmar = Lợi suất năm hoá ÷ Mức sụt giảm sâu nhất từ đỉnh',
      en: 'Calmar ratio = Annualized return ÷ Maximum drawdown from peak',
    },
    substitution: '{@rNam} ÷ {@mdd}',
    symbols: [
      { latex: 'Calmar', meaning: { vi: 'tỷ số Calmar, lần', en: 'Calmar ratio, times' } },
      {
        latex: 'r_{nam}',
        meaning: {
          vi: 'lợi suất năm hoá theo lãi kép, dạng thập phân, quy đổi theo ô Số phiên trong một năm',
          en: 'annualized compound return, as a decimal, converted using the Sessions per year field',
        },
      },
      {
        latex: 'MDD',
        meaning: {
          vi: 'mức sụt giảm sâu nhất trên cả chuỗi đã nạp, không cắt ở 36 tháng, dạng thập phân',
          en: 'maximum drawdown over the whole loaded series, not cut to 36 months, as a decimal',
        },
      },
    ],
    chartType: 'underwater',
    level: 'advanced',
    tags: ['calmar', 'ty so calmar', 'max drawdown', 'sut giam sau nhat', 'mdd'],
    resultUnit: 'lần',
    /* Hình "Đường sụt giảm": cả chuỗi, như `maxDrawdown(closes)` ở `calc`, dấu ở phiên sụt sâu nhất (21/10/2026). */
    seriesView: { kind: 'drawdown', min: MIN_SESSIONS, mark: 'deepest' },
    variables: [SESSIONS_VAR],
    explanation: {
      meaning: {
        vi: 'Độ lệch chuẩn đo mức gập ghềnh trung bình, còn mức sụt giảm sâu nhất đo đúng cái làm người ta bán tháo. Calmar hỏi: mỗi 1% sụt giảm sâu nhất đã phải chịu đổi lại được bao nhiêu phần lợi suất năm.',
        en: 'Standard deviation measures average bumpiness, while maximum drawdown captures exactly what triggers panic selling. Calmar asks: for each 1% of maximum drawdown endured, how much annual return was earned in return.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn sợ nhất là một cú rơi sâu làm mình bán tháo, và muốn biết mỗi năm một quỹ hay chiến lược lãi được bao nhiêu so với cú rơi sâu nhất nó từng gây ra.',
        en: 'Use it when you dread a deep plunge that could scare you into selling, and want to know how much a fund or strategy earns each year compared with the worst fall it has put you through.',
      },
      howToRead: {
        vi: 'So với mốc 1 lần: trên 1 nghĩa là lãi một năm đã lớn hơn cú sụt sâu nhất phải chịu, dưới 1 là cú sụt ấy còn lớn hơn phần lãi một năm. Số âm nghĩa là giá cuối kỳ thấp hơn đầu kỳ, tức cả giai đoạn đang lỗ.',
        en: "Compared with the 1 mark: above it means one year's return is larger than the deepest drop you had to sit through, below it means that drop is still bigger than a year's return. A negative figure means the price ended the period below where it started, so the whole stretch is a loss.",
      },
      commonMistakes: {
        vi: 'Chạy Calmar trên một chuỗi ngắn, ít nhịp điều chỉnh: mức sụt giảm sâu nhất nhỏ làm tỷ số bị thổi phồng lên hàng chục lần dù lợi suất năm hoá chẳng có gì đặc biệt. Chuỗi tăng đều tuyệt đối, chưa từng sụt giảm, thì mẫu số đúng bằng 0 và công thức báo lỗi rõ ràng - không âm thầm trả về một con số sai.',
        en: 'Running Calmar on a short series with few corrections: a small maximum drawdown inflates the ratio by tens of times even though the annualized return is nothing special. A series that rises perfectly steadily, never drawing down, makes the denominator exactly zero, and the formula reports an error clearly rather than silently returning a wrong number.',
      },
    },
    example: {
      title: {
        vi: 'VN-Index 250 phiên tới 15/09/2026, gồm cả nhịp giảm quý 1/2026',
        en: 'The VN-Index over 250 sessions to 2026-09-15, including the Q1 2026 slide',
      },
      inputs: { sessionsPerYear: 250 },
      get series() {
        return phienViDu('VNINDEX');
      },
      dataset: VNINDEX_2026,
      expected: 0.529,
      note: {
        vi: 'So với mốc 1 lần: 0,53 lần nghĩa là VN-Index lãi 8,67% một năm nhưng trên đường đi đã có lúc sụt 16,38% từ đỉnh, tức cú sụt sâu nhất ấy lớn gấp 1,89 lần phần lãi cả năm.',
        en: "Compared with the 1 mark: 0.53 times means the VN-Index earned 8.67% a year but at one point fell 16.38% from its peak along the way, so that deepest drop was 1.89 times the size of the year's gain.",
      },
      source: {
        vi: 'Chuỗi VN-Index 250 phiên, 12/09/2025 → 15/09/2026 (VNDirect).',
        en: 'VN-Index series of 250 sessions, 2025-09-12 → 2026-09-15 (VNDirect).',
      },
    },
    tests: [
      {
        name: 'chuỗi hình chữ V ra 1,9502 lần',
        inputs: { sessionsPerYear: 250 },
        series: DIP_CLOSES,
        expected: 1.9502,
      },
      {
        name: 'chuỗi zigzag ít sụt giảm cho con số phóng đại 16,74 lần',
        inputs: { sessionsPerYear: 250 },
        series: ZIGZAG_CLOSES,
        expected: 16.739,
      },
      {
        name: 'chuỗi giảm đều cho tỷ số âm',
        inputs: { sessionsPerYear: 250 },
        series: FALLING_CLOSES,
        expected: -2.2904,
      },
      {
        name: 'chuỗi tăng đều chưa từng sụt giảm nên mẫu số bằng 0',
        inputs: { sessionsPerYear: 250 },
        series: RISING_CLOSES,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'mới 30 phiên thì chưa đủ dữ liệu chuỗi',
        inputs: { sessionsPerYear: 250 },
        series: SHORT_CLOSES,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_CALMAR, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const unit = 'lần';

    const closes = requireCloses(ctx, MIN_SESSIONS);
    if (!Array.isArray(closes)) return fail(unit, closes);

    const sessions = v('sessionsPerYear');
    const badSessions = invalidSessionsPerYear(sessions);
    if (badSessions !== null) return fail(unit, badSessions);

    const drawdown = maxDrawdown(closes);
    if (drawdown === 0) {
      return fail(
        unit,
        divideByZero(
          { vi: 'tỷ số Calmar', en: 'the Calmar ratio' },
          { vi: 'Mức sụt giảm sâu nhất', en: 'maximum drawdown' },
          {
            vi: 'Chuỗi này chưa có phiên nào thấp hơn đỉnh trước đó - kéo dài chuỗi giá qua một nhịp điều chỉnh, hoặc dùng tỷ số Sharpe.',
            en: 'This series has no session lower than its previous peak - extend the price series through a correction, or use the Sharpe ratio instead.',
          },
        ),
      );
    }

    // Giá đầu và giá cuối luôn dương vì `requireCloses` đã loại phiên giá 0 hoặc âm.
    const first = closes[0] ?? Number.NaN;
    const last = closes[closes.length - 1] ?? Number.NaN;
    const elapsed = closes.length - 1;
    const annualised = Math.pow(last / first, sessions / elapsed) - 1;

    return ok(annualised / drawdown, unit, {
      /* `rNam` và `mdd` dạng thập phân, đúng như bảng ký hiệu của hình — cho dải thay số. */
      extras: {
        annualisedReturn: annualised * 100,
        maxDrawdown: drawdown * 100,
        rNam: annualised,
        mdd: drawdown,
      },
    });
  },
};

/*
 * ── 6. Tỷ số thắng/thua ────────────────────────────────────────────────────────────────
 */

export const TY_SO_THANG_THUA: FormulaModule = {
  spec: {
    id: 'ty-so-thang-thua',
    categoryId: 'risk',
    name: { vi: 'Tỷ số thắng/thua', en: 'Win/loss (payoff) ratio' },
    description: {
      vi: 'Trung bình mức tăng của các phiên tăng so với trung bình mức giảm của các phiên giảm.',
      en: 'The average gain of rising sessions compared with the average loss of falling sessions.',
    },
    latex: 'W/L = \\frac{\\overline{r^{+}}_h}{\\left| \\overline{r^{-}}_h \\right|}',
    expression: {
      vi: 'Tỷ số thắng/thua = Trung bình mức tăng của các phiên tăng ÷ Trung bình mức giảm của các phiên giảm',
      en: 'Win/loss ratio = Average gain of rising sessions ÷ Average loss of falling sessions',
    },
    substitution: '{@averageGain} ÷ |{@averageLoss}|',
    symbols: [
      { latex: 'W/L', meaning: { vi: 'tỷ số thắng/thua, lần', en: 'win/loss ratio, times' } },
      {
        latex: '\\overline{r^{+}}_h',
        meaning: {
          vi: 'mức tăng bình quân của các phiên tăng vượt ngưỡng h, tức ô Ngưỡng bỏ qua phiên đi ngang',
          en: 'average gain of sessions rising more than h, h is the Threshold to ignore flat sessions',
        },
      },
      {
        latex: '\\overline{r^{-}}_h',
        meaning: {
          vi: 'mức giảm bình quân của các phiên giảm vượt ngưỡng h, tức ô Ngưỡng bỏ qua phiên đi ngang',
          en: 'average loss of sessions falling more than h, h is the Threshold to ignore flat sessions',
        },
      },
      {
        latex: 'r',
        meaning: {
          vi: 'lợi suất một phiên, dương là phiên tăng, âm là phiên giảm',
          en: 'one session’s return, positive when the session rises, negative when it falls',
        },
      },
      {
        latex: '\\left| \\overline{r^{-}}_h \\right|',
        meaning: {
          vi: 'giá trị tuyệt đối, bỏ dấu âm để hai vế cùng dương',
          en: 'absolute value, dropping the minus sign so both sides are positive',
        },
      },
    ],
    chartType: 'histogram',
    level: 'basic',
    tags: ['thang thua', 'win loss', 'payoff ratio', 'phien tang phien giam', 'bien do'],
    resultUnit: 'lần',
    /* Hình "Phân phối lợi suất": cả chuỗi, như `requireCloses()` ở `calc` (21/10/2026). */
    seriesView: { kind: 'distribution', min: MIN_SESSIONS },
    variables: [
      sliderVar(
        'threshold',
        { vi: 'Ngưỡng bỏ qua phiên đi ngang (h)', en: 'Threshold to ignore flat sessions (h)' },
        '%',
        0,
        0,
        20,
        0.1,
        {
          description: {
            vi: `Phiên biến động trong khoảng cộng trừ ngưỡng này bị coi là đi ngang và không được tính vào cả hai vế. Để 0 nghĩa là tính hết. ${SESSIONS_NOTE}`,
            en: `A session that moves within plus or minus this threshold is treated as flat and excluded from both sides. Leave it at 0 to count every session. ${SESSIONS_NOTE_EN}`,
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Đo độ "lệch vai" của chuỗi giá: khi tăng thì tăng bao nhiêu, khi giảm thì giảm bao nhiêu. Trên 1 nghĩa là các nhịp tăng có biên độ lớn hơn các nhịp giảm.',
        en: 'Measures the "lopsidedness" of a price series: how much it rises when it rises, and how much it falls when it falls. Above 1 means rising moves are larger in magnitude than falling ones.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn thấy một cổ phiếu có nhiều phiên xanh mà giá vẫn không đi lên, và muốn biết phiên tăng của nó thường tăng mạnh hơn hay yếu hơn phiên giảm.',
        en: 'Use it when you see a stock with plenty of green sessions whose price still is not going anywhere, and want to know whether its up sessions usually rise by more or by less than its down sessions fall.',
      },
      howToRead: {
        vi: 'So với số phiên giảm chia cho số phiên tăng trong cùng kỳ, bỏ các phiên đi ngang: cao hơn nghĩa là phần tăng cộng lại của các phiên xanh đã nhiều hơn phần giảm cộng lại của các phiên đỏ, thấp hơn là phần giảm đang lấn phần tăng.',
        en: 'Compared with the number of down sessions divided by the number of up sessions in the same period, flat sessions left out: higher means the gains of the green sessions add up to more than the losses of the red ones, lower means the losses outweigh the gains.',
      },
      commonMistakes: {
        vi: 'Coi tỷ số trên 1 là chắc chắn có lãi. Phải cân với tỷ lệ thắng: kỳ vọng bằng tỷ lệ thắng × mức lãi bình quân TRỪ tỷ lệ thua × mức lỗ bình quân, nên với tỷ lệ thắng 30% thì tỷ số phải hơn 2,3 lần mới hoà, còn 1,2 lần vẫn là một chiến lược thua.',
        en: 'Assuming a ratio above 1 guarantees a profit. It has to be weighed against the win rate: expectancy equals the win rate times the average gain MINUS the loss rate times the average loss, so at a 30% win rate the ratio must exceed about 2.3 just to break even, and 1.2 is still a losing strategy.',
      },
    },
    example: {
      title: {
        vi: 'VN-Index 250 phiên tới 15/09/2026, tính hết mọi phiên tăng và giảm',
        en: 'The VN-Index over 250 sessions to 2026-09-15, counting every rising and falling session',
      },
      inputs: { threshold: 0 },
      get series() {
        return phienViDu('VNINDEX');
      },
      dataset: VNINDEX_2026,
      expected: 0.9991,
      note: {
        vi: 'So với mốc 1 lần: kết quả 1 lần, tức một phiên tăng bình quân của VN-Index lên 0,96%, còn một phiên giảm bình quân xuống cũng 0,96%. Cả năm chỉ số vẫn đi lên vì có 130 phiên tăng so với 119 phiên giảm, nên tổng mức tăng lớn hơn tổng mức giảm.',
        en: 'Compared with the 1 times mark: the result is 1 times, so an average up session of the VN-Index rose 0.96% and an average down session fell 0.96% too. The index still ended the year higher because it had 130 up sessions against 119 down sessions, so the total gains outweighed the total losses.',
      },
      source: {
        vi: 'Chuỗi VN-Index 250 phiên, 12/09/2025 → 15/09/2026 (VNDirect).',
        en: 'VN-Index series of 250 sessions, 2025-09-12 → 2026-09-15 (VNDirect).',
      },
    },
    tests: [
      {
        name: 'chuỗi zigzag tính hết mọi phiên ra 1,1589 lần',
        inputs: { threshold: 0 },
        series: ZIGZAG_CLOSES,
        expected: 1.1589,
      },
      {
        name: 'bỏ qua các phiên nhỏ hơn 2% thì tỷ số nhích lên 1,2058',
        inputs: { threshold: 2 },
        series: ZIGZAG_CLOSES,
        expected: 1.2058,
      },
      {
        name: 'ngưỡng 3% lọc sạch phiên giảm nên mẫu số bằng 0',
        inputs: { threshold: 3 },
        series: ZIGZAG_CLOSES,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'chuỗi giá đứng yên thì không có phiên giảm nào để chia',
        inputs: { threshold: 0 },
        series: FLAT_CLOSES,
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'chuỗi giảm đều không có phiên tăng nào nên tỷ số vô nghĩa',
        inputs: { threshold: 0 },
        series: FALLING_CLOSES,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'mới 30 phiên thì chưa đủ dữ liệu chuỗi',
        inputs: { threshold: 0 },
        series: SHORT_CLOSES,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_KAUFMAN, SOURCE_CFA],
  },
  calc: (v, ctx) => {
    const unit = 'lần';

    const closes = requireCloses(ctx, MIN_SESSIONS);
    if (!Array.isArray(closes)) return fail(unit, closes);

    const threshold = Math.abs(v('threshold')) / 100;
    const returns = simpleReturns(closes);
    const gains = returns.filter((r) => r > threshold);
    const losses = returns.filter((r) => r < -threshold);

    if (losses.length === 0) {
      return fail(
        unit,
        divideByZero(
          { vi: 'tỷ số thắng/thua', en: 'the win/loss ratio' },
          { vi: 'Trung bình mức giảm của các phiên giảm', en: 'average loss of falling sessions' },
          {
            vi: 'Chuỗi này không có phiên giảm nào vượt ngưỡng - hạ ngưỡng bỏ qua phiên đi ngang, hoặc kéo dài chuỗi giá.',
            en: 'This series has no falling session past the threshold - lower the Threshold to ignore flat sessions, or extend the price series.',
          },
        ),
      );
    }
    if (gains.length === 0) {
      return fail(
        unit,
        meaningless(
          {
            vi: 'Chuỗi này không có phiên tăng nào vượt ngưỡng nên không có vế thắng để đem so.',
            en: 'This series has no rising session past the threshold, so there is no winning side to compare against.',
          },
          {
            vi: 'Hạ ngưỡng bỏ qua phiên đi ngang, hoặc chọn giai đoạn có cả nhịp tăng.',
            en: 'Lower the Threshold to ignore flat sessions, or choose a period that includes an uptrend.',
          },
        ),
      );
    }

    return ok(mean(gains) / Math.abs(mean(losses)), unit, {
      extras: {
        gainCount: gains.length,
        lossCount: losses.length,
        averageGain: mean(gains) * 100,
        averageLoss: mean(losses) * 100,
      },
    });
  },
};

/** Sáu tỷ số hiệu quả điều chỉnh rủi ro, bổ sung cho nhóm 'risk'. */
export const RISK_RATIO_FORMULAS: ReadonlyArray<FormulaModule> = [
  BETA,
  TY_SO_SHARPE,
  TY_SO_SORTINO,
  TY_SO_TREYNOR,
  TY_SO_THONG_TIN,
  TY_SO_CALMAR,
  TY_SO_THANG_THUA,
];
