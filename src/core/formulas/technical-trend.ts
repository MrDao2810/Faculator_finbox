/**
 * Tầng DOMAIN — nhóm Phân tích kỹ thuật, nửa XU HƯỚNG & ĐỘNG LƯỢNG (nhánh 5).
 *
 * Chín công thức đọc chuỗi giá đóng cửa từ `ctx.series` (FR-12): hai đường trung bình động,
 * bộ MACD, RSI của Wilder, ba thước đo động lượng và hai thước đo vị thế của giá so với
 * đường trung bình. Nửa còn lại của nhóm (dải Bollinger, ATR, ADX, các dao động kênh giá)
 * nằm ở file khác.
 *
 * Ba nếp chung của cả file:
 *
 *   1. KHÔNG đọc `ctx.series` thô. Mọi công thức lấy chuỗi qua `requireCloses()` của
 *      `series-utils.ts` — thiếu phiên thì ra `MISSING_SERIES` chứ không tự chế chuỗi mặc
 *      định, cũng không trả 0 (FR-06).
 *   2. Chuỗi xếp phiên CŨ trước, phiên MỚI CUỐI. Mọi kết quả là giá trị chỉ báo tại phiên
 *      cuối cùng của chuỗi.
 *   3. Chu kỳ là BIẾN chứ không viết cứng, nên số phiên tối thiểu phải suy ra từ chu kỳ người
 *      dùng chọn. Mỗi biến chu kỳ đều nêu rõ yêu cầu đó trong `description`.
 *
 * Con số trong `tests[]` được tính bằng một script Node độc lập, viết lại công thức từ định
 * nghĩa gốc chứ không gọi vào chính file này — đúng luật "số kiểm lấy từ nguồn độc lập" của
 * README thư viện công thức. Chuỗi kiểm đều ngắn và theo quy luật đơn giản để đối chiếu lại được.
 */

import { fail, ok } from '../calc-output';
import type { FormulaModule } from '../calc/types';
import type { FormulaSource } from '../registry/types';
import type { Bilingual, CalcOutput } from '../types';
import { atField, meaningless } from '../warnings';
import { FPT_2026, phienViDu } from './chuoi-vi-du';
import { lastEma, lastSma, mean, requireCloses } from './series-utils';
import { labelWithSymbol, sliderVar } from './shared';

/*
 * ── Nguồn tham khảo ────────────────────────────────────────────────────────────────────
 */

const SOURCE_MURPHY: FormulaSource = {
  label: {
    vi: 'John J. Murphy - Technical Analysis of the Financial Markets (New York Institute of Finance, 1999), chương về Moving Averages',
    en: 'John J. Murphy - Technical Analysis of the Financial Markets (New York Institute of Finance, 1999), Moving Averages chapter',
  },
};

const SOURCE_MURPHY_OSC: FormulaSource = {
  label: {
    vi: 'John J. Murphy - Technical Analysis of the Financial Markets (New York Institute of Finance, 1999), chương về Oscillators and Contrary Opinion',
    en: 'John J. Murphy - Technical Analysis of the Financial Markets (New York Institute of Finance, 1999), Oscillators and Contrary Opinion chapter',
  },
};

/** ROC: Murphy trình bày tỷ số giá quanh 100, màn dùng phần trăm thay đổi quanh 0 (R20, 07/12/2026). */
const SOURCE_ROC_QUY_UOC: FormulaSource = {
  label: {
    vi: 'Quy ước hiển thị: dạng tỷ số quanh 100 (giá nay ÷ giá cũ × 100) và dạng phần trăm thay đổi quanh 0 (giá nay ÷ giá cũ − 1, nhân 100) là cùng một đường, lệch nhau đúng 100 điểm. Màn dùng dạng quanh 0',
    en: 'Display convention: the ratio form around 100 (current price ÷ old price × 100) and the percent-change form around 0 (current price ÷ old price − 1, times 100) are the same line, exactly 100 points apart. The screen uses the form around 0',
  },
};

const SOURCE_WILDER: FormulaSource = {
  label: {
    vi: 'J. Welles Wilder - New Concepts in Technical Trading Systems (Trend Research, 1978), phần Relative Strength Index',
    en: 'J. Welles Wilder - New Concepts in Technical Trading Systems (Trend Research, 1978), Relative Strength Index section',
  },
};

/*
 * ── Chuỗi giá dùng cho ví dụ và ca kiểm ────────────────────────────────────────────────
 *
 * Cố ý NGẮN và theo quy luật rõ ràng để người rà soát tính tay lại được. Đơn vị ₫/CP.
 */

/** 20 phiên đi lên theo nhịp hai bước tiến một bước lùi, biên độ tròn 100 ₫. */
const GIA_20_PHIEN: ReadonlyArray<number> = [
  25_000, 25_200, 25_400, 25_100, 25_300, 25_600, 25_800, 25_500, 25_700, 26_000, 26_200, 25_900,
  26_100, 26_400, 26_600, 26_300, 26_500, 26_800, 27_000, 26_700,
];

/** 15 phiên đầu của chuỗi trên — vừa đủ 14 lợi suất cho RSI 14 phiên. */
const GIA_15_PHIEN: ReadonlyArray<number> = GIA_20_PHIEN.slice(0, 15);

/** 15 phiên tăng đều 100 ₫: không có phiên giảm nào, RSI chạm trần 100. */
const GIA_15_PHIEN_TANG: ReadonlyArray<number> = [
  25_000, 25_100, 25_200, 25_300, 25_400, 25_500, 25_600, 25_700, 25_800, 25_900, 26_000, 26_100,
  26_200, 26_300, 26_400,
];

/** Chính chuỗi trên đảo ngược: 15 phiên giảm đều, RSI chạm đáy 0. */
const GIA_15_PHIEN_GIAM: ReadonlyArray<number> = [...GIA_15_PHIEN_TANG].reverse();

/** 15 phiên giá y hệt nhau — không tăng cũng không giảm, RSI không xác định. */
const GIA_15_PHIEN_DUNG_YEN: ReadonlyArray<number> = Array.from({ length: 15 }, () => 25_000);

/** 40 phiên: 20 phiên tăng đều 200 ₫ rồi 20 phiên giảm đều 150 ₫ — một lần đảo chiều gọn. */
const GIA_40_PHIEN: ReadonlyArray<number> = [
  24_000, 24_200, 24_400, 24_600, 24_800, 25_000, 25_200, 25_400, 25_600, 25_800, 26_000, 26_200,
  26_400, 26_600, 26_800, 27_000, 27_200, 27_400, 27_600, 27_800, 27_650, 27_500, 27_350, 27_200,
  27_050, 26_900, 26_750, 26_600, 26_450, 26_300, 26_150, 26_000, 25_850, 25_700, 25_550, 25_400,
  25_250, 25_100, 24_950, 24_800,
];

/** 8 phiên — luôn thiếu so với mọi chu kỳ mặc định, dùng cho ca MISSING_SERIES. */
const GIA_8_PHIEN: ReadonlyArray<number> = [
  25_000, 25_200, 25_400, 25_100, 25_300, 25_600, 25_800, 25_500,
];

/*
 * ── Tiện ích riêng của nhóm ────────────────────────────────────────────────────────────
 */

/** Nhãn biến dùng lại nhiều lần trong các thông điệp lỗi dưới đây. */
const NHAN_SO_PHIEN: Bilingual = { vi: 'Số phiên', en: 'Number of sessions' };
const NHAN_CHU_KY_EMA_NHANH: Bilingual = { vi: 'Chu kỳ EMA nhanh', en: 'Fast EMA period' };
const NHAN_CHU_KY_EMA_CHAM: Bilingual = { vi: 'Chu kỳ EMA chậm', en: 'Slow EMA period' };
const NHAN_CHU_KY_TIN_HIEU: Bilingual = {
  vi: 'Chu kỳ đường tín hiệu',
  en: 'Signal line period',
};
const NHAN_SO_PHIEN_NHIN_LAI: Bilingual = {
  vi: 'Số phiên nhìn lại',
  en: 'Number of sessions to look back',
};
const NHAN_CHU_KY_TRUNG_BINH: Bilingual = {
  vi: 'Số phiên của đường trung bình',
  en: 'Number of sessions in the moving average',
};
const NHAN_CHU_KY_NGAN: Bilingual = { vi: 'Chu kỳ đường ngắn', en: 'Short SMA period' };
const NHAN_CHU_KY_DAI: Bilingual = { vi: 'Chu kỳ đường dài', en: 'Long SMA period' };

/**
 * Chu kỳ không phải số phiên nguyên dương.
 *
 * Thanh trượt đã chặn từ giao diện, nhưng công thức không được tin vào đó: URL chia sẻ hay
 * bộ số dán từ ngoài đều có thể mang chu kỳ 0. Chu kỳ 0 phiên thì trung bình động lấy trên
 * tập rỗng — vô nghĩa chứ không phải bằng 0.
 *
 * `key` là ô chu kỳ đang hỏng: câu dưới ô (18/11/2026) theo khuôn `input.errPositive`, vì chu kỳ
 * là số nguyên nên "từ 1 phiên trở lên" và "lớn hơn 0" là một. `label` là nhãn của ô, bỏ ký hiệu.
 */
function chuKyKhongHopLe(unit: string, label: Bilingual, key: string): CalcOutput {
  return fail(
    unit,
    atField(
      meaningless(
        {
          vi: `${label.vi} phải là một số phiên nguyên dương thì mới có chỉ báo để tính.`,
          en: `The ${label.en} field must be a positive whole number of sessions for the indicator to be calculated.`,
        },
        {
          vi: `Nhập ${label.vi} từ 1 phiên trở lên.`,
          en: `Enter 1 session or more in the ${label.en} field.`,
        },
      ),
      key,
      { vi: `${label.vi} lớn hơn 0.`, en: `${label.en} must be greater than 0.` },
    ),
  );
}

/** Chu kỳ nhanh không nhỏ hơn chu kỳ chậm — bộ MACD mất hết ý nghĩa. */
/**
 * @param viDu cặp chu kỳ nêu trong gợi ý sửa — phải là bộ MẶC ĐỊNH của chính công thức gọi tới.
 * Trước đây câu này viết cứng "12 và 26 phiên" cho cả ba nơi gọi, nên `giao-cat-hai-duong-ma`
 * (mặc định 10 và 20, mô tả biến cũng nói vậy) chỉ người dùng sang một cặp số không phải của nó.
 * @param khoaNgan ô chu kỳ NGẮN, chủ ngữ của câu nguyên nhân: câu dưới ô (18/11/2026) in ở đó dù
 * người dùng vừa sửa ô nào trong hai ô. Tiếng Anh viết thường chữ đầu nhãn ô dài ("slow EMA
 * period"), giữ nguyên chữ viết tắt phía sau.
 */
function chuKyNguoc(
  unit: string,
  ngan: Bilingual,
  dai: Bilingual,
  viDu: { ngan: number; dai: number },
  khoaNgan: string,
): CalcOutput {
  return fail(
    unit,
    atField(
      meaningless(
        {
          vi: `${ngan.vi} đang bằng hoặc dài hơn ${dai.vi}, nên hiệu hai đường không còn nói lên chiều của xu hướng.`,
          en: `${ngan.en} is currently equal to or longer than ${dai.en}, so the difference between the two lines no longer reflects the trend direction.`,
        },
        {
          vi: `Đặt ${ngan.vi} nhỏ hơn ${dai.vi}, ví dụ ${viDu.ngan} và ${viDu.dai} phiên.`,
          en: `Set ${ngan.en} shorter than ${dai.en}, for example ${viDu.ngan} and ${viDu.dai} sessions.`,
        },
      ),
      khoaNgan,
      {
        vi: `${ngan.vi} phải ngắn hơn ${dai.vi}.`,
        en: `${ngan.en} must be shorter than ${dai.en.charAt(0).toLowerCase()}${dai.en.slice(1)}.`,
      },
    ),
  );
}

/**
 * Chuỗi EMA tại TỪNG phiên, phần tử đầu ứng với phiên thứ `period` (mồi bằng trung bình đơn
 * của `period` phiên đầu, hệ số k = 2/(period+1) — cùng cách tính với `lastEma`).
 *
 * `series-utils` chỉ có `lastEma`, tức một con số ở phiên cuối. Đường tín hiệu MACD lại là
 * EMA của cả một CHUỖI giá trị MACD, nên phần này viết tại chỗ chứ không có sẵn để dùng lại.
 */
function emaSeries(closes: ReadonlyArray<number>, period: number): number[] {
  const k = 2 / (period + 1);
  let ema = mean(closes.slice(0, period));
  const out: number[] = [ema];

  for (let i = period; i < closes.length; i += 1) {
    const close = closes[i];
    if (close !== undefined) {
      ema = close * k + ema * (1 - k);
      out.push(ema);
    }
  }

  return out;
}

/**
 * Chuỗi giá trị MACD = EMA nhanh − EMA chậm, tính từ phiên thứ `slow` trở đi.
 *
 * Hai chuỗi EMA bắt đầu ở hai phiên khác nhau (`fast` và `slow`), nên phải dóng lại theo
 * phiên trước khi trừ — lệch một ô là cả đường MACD sai.
 */
function macdSeries(closes: ReadonlyArray<number>, fast: number, slow: number): number[] {
  const fastLine = emaSeries(closes, fast);
  const slowLine = emaSeries(closes, slow);
  const offset = slow - fast;
  const out: number[] = [];

  for (let i = 0; i < slowLine.length; i += 1) {
    const nhanh = fastLine[i + offset];
    const cham = slowLine[i];
    if (nhanh !== undefined && cham !== undefined) out.push(nhanh - cham);
  }

  return out;
}

/** Hai trung bình làm mượt kiểu Wilder — nguyên liệu duy nhất của RSI. */
interface TrungBinhWilder {
  avgGain: number;
  avgLoss: number;
}

/**
 * Trung bình tăng / giảm theo đúng cách làm mượt của Wilder (1978):
 * `period` lợi suất đầu lấy trung bình ĐƠN để khởi tạo, các phiên sau làm mượt bằng
 * `(trung bình cũ × (period − 1) + giá trị mới) ÷ period`.
 *
 * Không phải EMA hệ số 2/(n+1) — nhầm hai thứ này là chỗ RSI hay lệch so với bảng giá.
 */
function wilderAverages(closes: ReadonlyArray<number>, period: number): TrungBinhWilder {
  const gains: number[] = [];
  const losses: number[] = [];

  for (let i = 1; i < closes.length; i += 1) {
    const truoc = closes[i - 1];
    const nay = closes[i];
    if (truoc === undefined || nay === undefined) continue;
    const chenh = nay - truoc;
    gains.push(chenh > 0 ? chenh : 0);
    losses.push(chenh < 0 ? -chenh : 0);
  }

  let avgGain = mean(gains.slice(0, period));
  let avgLoss = mean(losses.slice(0, period));

  for (let i = period; i < gains.length; i += 1) {
    const gain = gains[i];
    const loss = losses[i];
    if (gain === undefined || loss === undefined) continue;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  return { avgGain, avgLoss };
}

/** Giá đóng cửa của phiên gần nhất trong chuỗi đã lọc. */
function giaPhienCuoi(closes: ReadonlyArray<number>): number {
  return closes[closes.length - 1] ?? Number.NaN;
}

/*
 * ── 1. Trung bình động đơn giản (SMA) ──────────────────────────────────────────────────
 */

export const SMA_N_PHIEN: FormulaModule = {
  spec: {
    id: 'sma-n-phien',
    categoryId: 'technical',
    name: { vi: 'Trung bình động đơn giản (SMA)', en: 'Simple moving average (SMA)' },
    description: {
      vi: 'Giá đóng cửa bình quân của n phiên gần nhất - đường xu hướng cơ bản nhất.',
      en: 'The average closing price over the most recent n sessions - the most basic trend line.',
    },
    latex: 'SMA_{n} = \\frac{1}{n}\\sum_{i=0}^{n-1} P_{t-i}',
    expression: {
      vi: 'SMA = Tổng giá đóng cửa của n phiên gần nhất ÷ n',
      en: 'SMA = Sum of closing prices over the most recent n sessions ÷ n',
    },
    substitution: '1 ÷ {period} × {@tong}',
    symbols: [
      {
        latex: 'SMA_{n}',
        meaning: {
          vi: 'trung bình động đơn giản của n phiên gần nhất, ₫',
          en: 'simple moving average of the last n sessions, ₫',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số phiên trong cửa sổ tính trung bình',
          en: 'number of sessions in the averaging window',
        },
      },
      {
        latex: 'i',
        meaning: {
          vi: 'số thứ tự đếm lùi từ 0 tới n−1, 0 là phiên cuối',
          en: 'counter running back from 0 to n−1, 0 being the last session',
        },
      },
      {
        latex: 'P_{t-i}',
        meaning: {
          vi: 'giá đóng cửa của phiên đứng trước phiên t đúng i phiên, ₫',
          en: 'closing price of the session i sessions before session t, ₫',
        },
      },
      {
        latex: 't',
        meaning: {
          vi: 'phiên đang xét, phiên cuối của chuỗi giá',
          en: 'session being measured, the last one in the price series',
        },
      },
    ],
    chartType: 'candlestick',
    /* Kết quả là một mức giá của chính mã: đường theo thời gian mời thêm dạng Nến. */
    priceLevel: true,
    level: 'basic',
    tags: ['sma', 'trung binh dong', 'moving average', 'ma20', 'ma50', 'duong xu huong'],
    resultUnit: '₫',
    variables: [
      sliderVar('period', labelWithSymbol(NHAN_SO_PHIEN, 'n'), 'phiên', 20, 2, 1000, 1, {
        integer: true,
        description: {
          vi: 'Chuỗi giá phải có ít nhất đúng bằng số phiên này. Mốc phổ thông: 20 phiên cho xu hướng ngắn hạn, 50 và 200 phiên cho trung và dài hạn.',
          en: 'The price series must have at least this many sessions. Common benchmarks: 20 sessions for a short-term trend, 50 and 200 sessions for medium- and long-term.',
        },
      }),
    ],
    /*
     * Vẽ kèm đường giá đóng cửa trên trục thời gian: cả `meaning` lẫn `howToRead` ở dưới đều nói
     * về tương quan giá–SMA (giá nằm trên/dưới đường, giá cắt đường), nên một mình đường SMA là
     * hình không cho thấy điều chính nó đang dạy. `periodKey` để legend ghi 'SMA 20 phiên' theo
     * đúng số phiên đang nhập.
     */
    priceOverlay: {
      shortName: { vi: 'SMA', en: 'SMA' },
      periodKey: 'period',
    },
    explanation: {
      meaning: {
        vi: 'Mức giá bình quân mà thị trường đã trả trong n phiên vừa qua, làm phẳng các phiên nhiễu để lộ ra chiều đi của giá.',
        en: 'The average price the market has paid over the last n sessions, smoothing out noisy sessions to reveal the direction of price.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn mở biểu đồ một cổ phiếu đang giữ, thấy giá lên xuống lộn xộn từng phiên và muốn biết mấy tuần qua giá nhìn chung đang đi lên hay đi xuống.',
        en: 'Use it when you open the chart of a stock you hold, see the price zigzag from session to session, and want to know whether over the past few weeks it has been heading up or down overall.',
      },
      howToRead: {
        vi: 'So với giá đóng cửa phiên gần nhất của mã: giá cao hơn con số này nghĩa là giá đang đứng trên mặt bằng của n phiên vừa qua, hay gặp khi giá đang đi lên, thấp hơn là đứng dưới mặt bằng ấy, hay gặp khi giá đang đi xuống.',
        en: "Compared with the stock's latest closing price: a close above this figure means the price sits above its average level of the last n sessions, as is common when prices are rising, and a close below it means it sits under that level, as is common when prices are falling.",
      },
      commonMistakes: {
        vi: 'Dùng chu kỳ dài cho giao dịch ngắn hạn rồi trách đường báo trễ. SMA luôn nhìn về quá khứ - nó xác nhận xu hướng chứ không dự báo.',
        en: 'Using a long period for short-term trading and then blaming the line for lagging. SMA always looks backward - it confirms a trend rather than predicting one.',
      },
    },
    example: {
      title: {
        vi: 'SMA 20 phiên của FPT, chuỗi 250 phiên đến 15/09/2026',
        en: '20-session SMA for FPT over the 250 sessions ending 2026-09-15',
      },
      inputs: { period: 20 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 71_560,
      note: {
        vi: 'So với giá đóng cửa phiên cuối của FPT là 72.700 ₫: đường SMA 20 phiên ở 71.560 ₫ thấp hơn giá 1.140 ₫, bằng 1,57% giá, tức giá đang đứng trên mặt bằng 20 phiên vừa qua. Khoảng chênh ấy đến từ 10 phiên đầu, 14/08 đến 27/08/2026, bình quân chỉ 70.370 ₫, còn 10 phiên gần nhất bình quân 72.750 ₫, chỉ cao hơn giá 50 ₫.',
        en: "Compared with FPT's last closing price of 72,700 ₫: the 20-session SMA at 71,560 ₫ is 1,140 ₫ lower than the price, 1.57% of it, meaning the price is sitting over the average level of the past 20 sessions. That gap comes from the first 10 sessions, 2026-08-14 to 2026-08-27, which averaged only 70,370 ₫, while the 10 most recent sessions averaged 72,750 ₫, only 50 ₫ above the price.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'SMA 5 phiên bằng bình quân 5 giá cuối',
        inputs: { period: 5 },
        series: GIA_20_PHIEN,
        expected: 26_660,
      },
      {
        name: 'SMA 20 phiên bằng bình quân cả chuỗi',
        inputs: { period: 20 },
        series: GIA_20_PHIEN,
        expected: 25_955,
      },
      {
        name: 'chu kỳ 0 phiên thì không có trung bình nào',
        inputs: { period: 0 },
        series: GIA_20_PHIEN,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chuỗi 8 phiên không đủ cho SMA 20',
        inputs: { period: 20 },
        series: GIA_8_PHIEN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const period = Math.round(v('period'));
    if (period < 1) return chuKyKhongHopLe('₫', NHAN_SO_PHIEN, 'period');

    const closes = requireCloses(ctx, period);
    if (!Array.isArray(closes)) return fail('₫', closes);

    /* Tổng giá đóng cửa của cửa sổ — vế `Σ P_{t−i}` của hình, cho dải thay số (16/10/2026). */
    const tong = closes.slice(-period).reduce((sum, close) => sum + close, 0);
    return ok(lastSma(closes, period), '₫', { extras: { tong } });
  },
};

/*
 * ── 2. Trung bình động luỹ thừa (EMA) ──────────────────────────────────────────────────
 */

export const EMA_N_PHIEN: FormulaModule = {
  spec: {
    id: 'ema-n-phien',
    categoryId: 'technical',
    name: { vi: 'Trung bình động luỹ thừa (EMA)', en: 'Exponential moving average (EMA)' },
    description: {
      vi: 'Trung bình động đặt trọng số nặng hơn cho các phiên gần đây nên bám giá nhanh hơn SMA.',
      en: 'A moving average that weights recent sessions more heavily, so it tracks price faster than SMA.',
    },
    latex: 'EMA_t = P_t \\cdot k + EMA_{t-1} \\cdot (1 - k), \\quad k = \\frac{2}{n+1}',
    expression: {
      vi: 'EMA phiên này = Giá đóng cửa × Hệ số k + EMA phiên trước × (1 − k)\nHệ số k = 2 ÷ (Số phiên + 1)',
      en: "This session's EMA = Closing price × Factor k + Previous session's EMA × (1 − k)\nFactor k = 2 ÷ (Number of sessions + 1)",
    },
    substitution: '{@gia} × (2 ÷ ({period} + 1)) + {@emaTruoc} × (1 − 2 ÷ ({period} + 1))',
    symbols: [
      {
        latex: 'EMA_t',
        meaning: {
          vi: 'trung bình động luỹ thừa tại phiên t, ₫',
          en: 'exponential moving average at session t, ₫',
        },
      },
      {
        latex: 't',
        meaning: {
          vi: 'phiên đang xét, phiên cuối của chuỗi giá',
          en: 'session being measured, the last one in the price series',
        },
      },
      {
        latex: 'P_t',
        meaning: { vi: 'giá đóng cửa phiên t, ₫', en: 'closing price of session t, ₫' },
      },
      {
        latex: 'k',
        meaning: {
          vi: 'hệ số làm mượt, tỷ trọng dành cho giá của phiên mới nhất',
          en: "smoothing factor, the weight given to the newest session's price",
        },
      },
      {
        latex: 'EMA_{t-1}',
        meaning: {
          vi: 'EMA của phiên ngay trước phiên t, ₫',
          en: 'EMA of the session just before session t, ₫',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số phiên của đường EMA',
          en: 'EMA length, in sessions',
        },
      },
    ],
    chartType: 'candlestick',
    /* Kết quả là một mức giá của chính mã: đường theo thời gian mời thêm dạng Nến. */
    priceLevel: true,
    level: 'basic',
    tags: ['ema', 'trung binh luy thua', 'exponential moving average', 'ema12', 'ema26'],
    resultUnit: '₫',
    variables: [
      sliderVar('period', labelWithSymbol(NHAN_SO_PHIEN, 'n'), 'phiên', 12, 2, 1000, 1, {
        integer: true,
        description: {
          vi: 'Chuỗi giá cần ít nhất đúng bằng số phiên này để mồi đường bằng trung bình đơn. Nạp được gấp ba lần chu kỳ thì phần mồi gần như hết ảnh hưởng.',
          en: 'The price series needs at least this many sessions to seed the line with a simple average. Once about three times the period has been fed in, the seed effect has nearly worn off.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Cũng là giá bình quân nhưng phiên càng mới càng nặng ký, nên đường phản ứng sớm hơn khi giá đổi chiều.',
        en: 'Also an average price, but the more recent a session is, the more weight it carries, so the line reacts sooner when price changes direction.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn lướt sóng ngắn hạn và cần một đường giá bình quân bám sát những phiên mới nhất, để không phải chờ lâu mới thấy giá đã quay đầu.',
        en: 'Use it when you trade short-term swings and need an average price line that hugs the latest sessions, so you do not have to wait long to see the price turn.',
      },
      howToRead: {
        vi: 'So với giá đóng cửa phiên gần nhất: giá nằm trên con số này nghĩa là đà của những phiên mới nhất vẫn đang kéo giá lên, nằm dưới là đà ấy đã yếu đi hoặc giá vừa quay đầu giảm.',
        en: 'Compared with the latest closing price: a close above this figure means the most recent sessions are still pulling the price up, and a close below it means that pull has faded or the price has just turned down.',
      },
      commonMistakes: {
        vi: 'Đọc EMA tính trên chuỗi quá ngắn: khi chuỗi vừa đúng bằng chu kỳ, EMA rơi về đúng SMA vì mới chỉ có phần mồi, chưa có phiên nào được làm mượt.',
        en: 'Reading an EMA computed on a series that is too short: when the series length exactly equals the period, the EMA falls back to the SMA because it only has the seed value - no session has been smoothed yet.',
      },
    },
    example: {
      title: {
        vi: 'EMA 12 phiên của FPT sau cú sụt tháng 7/2026',
        en: '12-session EMA for FPT after the July 2026 slump',
      },
      inputs: { period: 12 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 72_389.04,
      note: {
        vi: 'So với giá đóng cửa phiên 15/09/2026 của FPT là 72.700 ₫: đường EMA 12 phiên ở 72.389,04 ₫, tức giá chỉ nằm trên đường 0,43%. Đường thấp hơn giá vì 13,47% trọng số của nó vẫn rơi vào các phiên trước 26/08/2026, bình quân theo trọng số chỉ 70.098,43 ₫, trong khi 12 phiên gần nhất bình quân 72.691,67 ₫.',
        en: "Compared with FPT's close of 72,700 ₫ in the 2026-09-15 session: the 12-session EMA is at 72,389.04 ₫, so the price sits only 0.43% over the line. The line sits below the price because 13.47% of its weight still falls on the sessions before 2026-08-26, whose weighted average is only 70,098.43 ₫, while the last 12 sessions averaged 72,691.67 ₫.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'EMA 5 phiên trên chuỗi 20 phiên',
        inputs: { period: 5 },
        series: GIA_20_PHIEN,
        expected: 26_678.5705,
      },
      {
        name: 'EMA 12 phiên trên chuỗi 20 phiên',
        inputs: { period: 12 },
        series: GIA_20_PHIEN,
        expected: 26_347.5928,
      },
      {
        name: 'chuỗi vừa đúng bằng chu kỳ thì EMA trùng SMA vì mới chỉ có phần mồi',
        inputs: { period: 20 },
        series: GIA_20_PHIEN,
        expected: 25_955,
      },
      {
        name: 'chu kỳ 0 phiên thì không có đường nào',
        inputs: { period: 0 },
        series: GIA_20_PHIEN,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chuỗi 8 phiên không đủ mồi cho EMA 12',
        inputs: { period: 12 },
        series: GIA_8_PHIEN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const period = Math.round(v('period'));
    if (period < 1) return chuKyKhongHopLe('₫', NHAN_SO_PHIEN, 'period');

    const closes = requireCloses(ctx, period);
    if (!Array.isArray(closes)) return fail('₫', closes);

    /*
     * Cho dải thay số (16/10/2026): giá phiên cuối và EMA phiên trước — hai ký hiệu của vế đệ quy
     * `P_t · k + EMA_{t−1} · (1 − k)`. EMA phiên trước là `lastEma` của chuỗi bỏ phiên cuối, tức đúng
     * con số vòng lặp đang mang trước bước cuối. Chuỗi chỉ vừa đủ n phiên thì EMA là trung bình gieo
     * hạt, chưa có phiên trước — không trả hai số này và màn không in dải.
     */
    const extras: Record<string, number> =
      closes.length > period
        ? {
            gia: closes[closes.length - 1] ?? Number.NaN,
            emaTruoc: lastEma(closes.slice(0, -1), period),
          }
        : {};
    return ok(lastEma(closes, period), '₫', { extras });
  },
};

/*
 * ── 3. Đường MACD ──────────────────────────────────────────────────────────────────────
 */

export const MACD_DUONG_CHINH: FormulaModule = {
  spec: {
    id: 'macd-duong-chinh',
    categoryId: 'technical',
    name: { vi: 'Đường MACD', en: 'MACD line' },
    description: {
      vi: 'Hiệu giữa EMA nhanh và EMA chậm - đo xem xu hướng ngắn hạn đang kéo giá đi đâu.',
      en: 'The difference between the fast EMA and the slow EMA - measures where the short-term trend is pulling price.',
    },
    // Chỉ số viết theo TÊN chu kỳ, không viết cứng 12/26: hai chu kỳ là thanh trượt (2–100 và
    // 3–200), đặt khác đi là công thức in trên màn nói một đằng còn kết quả tính một nẻo. Cùng
    // lối viết với `giao-cat-hai-duong-ma` và khớp luôn `expression` ngay dưới, vốn đã tổng quát.
    // Bộ 12/26 vẫn còn ở giá trị mặc định và ở mô tả biến.
    latex: 'MACD = EMA_{nhanh} - EMA_{cham}',
    expression: {
      vi: 'MACD = EMA chu kỳ nhanh − EMA chu kỳ chậm',
      en: 'MACD = Fast-period EMA − Slow-period EMA',
    },
    substitution: '{@emaFast} − {@emaSlow}',
    symbols: [
      {
        latex: 'MACD',
        meaning: {
          vi: 'đường MACD, hiệu giữa EMA nhanh và EMA chậm, ₫',
          en: 'MACD line, the fast EMA minus the slow EMA, ₫',
        },
      },
      {
        latex: 'EMA_{nhanh}',
        meaning: {
          vi: 'EMA tính theo ô Chu kỳ EMA nhanh, đường bám giá, ₫',
          en: 'EMA over the Fast EMA period field, the price-tracking line, ₫',
        },
      },
      {
        latex: 'EMA_{cham}',
        meaning: {
          vi: 'EMA tính theo ô Chu kỳ EMA chậm, đường nền, ₫',
          en: 'EMA over the Slow EMA period field, the baseline, ₫',
        },
      },
    ],
    chartType: 'candlestick',
    level: 'advanced',
    tags: ['macd', 'ema12 ema26', 'phan ky hoi tu', 'dong luong', 'xu huong'],
    resultUnit: '₫',
    /*
     * Hình "Hai đường EMA" (26/10/2026): EMA nhanh và EMA chậm theo từng phiên, kèm giá đóng cửa —
     * MACD là khoảng cách giữa hai đường ấy, đọc thẳng trên hình. Số lấy từ `extras` của calc.
     */
    componentLines: {
      label: { vi: 'Hai đường EMA', en: 'Both EMAs' },
      axis: { vi: 'Giá', en: 'Price' },
      unit: '₫',
      lines: [
        {
          key: 'emaFast',
          label: { vi: 'EMA {n} phiên', en: '{n}-session EMA' },
          periodKey: 'fastPeriod',
          tone: 'primary',
        },
        {
          key: 'emaSlow',
          label: { vi: 'EMA {n} phiên', en: '{n}-session EMA' },
          periodKey: 'slowPeriod',
          tone: 'violet',
          dash: true,
        },
      ],
      closePrice: true,
    },
    variables: [
      sliderVar('fastPeriod', NHAN_CHU_KY_EMA_NHANH, 'phiên', 12, 2, 500, 1, {
        integer: true,
        description: {
          vi: 'Đường bám giá. Bộ tham số kinh điển của Appel là 12 phiên.',
          en: "The price-tracking line. Appel's classic parameter set uses 12 sessions.",
        },
      }),
      sliderVar('slowPeriod', NHAN_CHU_KY_EMA_CHAM, 'phiên', 26, 3, 1000, 1, {
        integer: true,
        description: {
          vi: 'Đường nền, phải dài hơn chu kỳ nhanh. Chuỗi giá cần ít nhất đúng bằng số phiên này, tức 26 phiên với bộ mặc định.',
          en: 'The baseline, must be longer than the fast period. The price series needs at least this many sessions, i.e. 26 sessions with the default set.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Khoảng cách giữa hai đường trung bình: dương nghĩa là đường nhanh đang ở trên đường chậm, tức đà tăng đang thắng thế.',
        en: 'The gap between the two moving averages: a positive value means the fast line is above the slow line, i.e. upward momentum is dominant.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đang giữ một mã đã chạy một thời gian và muốn biết đà giá mấy phiên gần đây còn đang kéo lên hay đã quay sang kéo xuống so với mặt bằng dài hơn của nó.',
        en: "Use it when you hold a stock that has been moving for a while and want to know whether the price's push over the last couple of weeks is still upward or has turned downward against its longer-run level.",
      },
      howToRead: {
        vi: 'So với mốc 0 đồng: dương nghĩa là mặt bằng giá mấy phiên gần đây đang cao hơn mặt bằng của một quãng dài hơn, tức đà đang kéo giá lên, âm là đang thấp hơn, tức đà đang kéo giá xuống.',
        en: "Compared with the 0 mark: positive means the recent price level is above the stock's own longer-run level, so the price is being pulled up, and negative means it is below that level, so the price is being pulled down.",
      },
      commonMistakes: {
        vi: 'So MACD của cổ phiếu 25.000 ₫ với cổ phiếu 200.000 ₫ rồi kết luận mã nào mạnh hơn - đơn vị là đồng nên độ lớn phụ thuộc thị giá.',
        en: 'Comparing the MACD of a 25,000 ₫ stock with a 200,000 ₫ stock and concluding which one is stronger - since the unit is the dong, its magnitude depends on the share price.',
      },
    },
    example: {
      title: {
        vi: 'MACD 12/26 của FPT sau nhịp hồi tháng 8/2026',
        en: '12/26 MACD for FPT after the August 2026 rebound',
      },
      inputs: { fastPeriod: 12, slowPeriod: 26 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 893.4114,
      note: {
        vi: 'So với mốc 0 đồng: 893,41 ₫ là số dương, tức EMA 12 phiên của FPT đang cao hơn EMA 26 phiên, nghĩa là mặt bằng giá gần đây cao hơn mặt bằng của quãng dài hơn. Khoảng cách ấy chỉ bằng 1,23% giá 72.700 ₫ và đã hẹp lại ba phiên liền, từ 1.042,42 ₫ ở phiên 10/09/2026.',
        en: "Compared with the 0 ₫ mark: 893.41 ₫ is positive, so FPT's 12-session EMA is higher than its 26-session EMA, meaning the price level of recent sessions is higher than that of a longer stretch. The gap is only 1.23% of the 72,700 ₫ price and has narrowed for three sessions in a row, from 1,042.42 ₫ in the 2026-09-10 session.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'bộ 12/26 kinh điển trên chuỗi 40 phiên đảo chiều',
        inputs: { fastPeriod: 12, slowPeriod: 26 },
        series: GIA_40_PHIEN,
        expected: -247.3478,
      },
      {
        name: 'bộ 3/6 rút gọn trên chuỗi 20 phiên còn dương',
        inputs: { fastPeriod: 3, slowPeriod: 6 },
        series: GIA_20_PHIEN,
        expected: 119.6227,
      },
      {
        name: 'chu kỳ nhanh dài hơn chu kỳ chậm là đặt ngược',
        inputs: { fastPeriod: 26, slowPeriod: 12 },
        series: GIA_40_PHIEN,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chuỗi 20 phiên không đủ cho EMA chậm 26 phiên',
        inputs: { fastPeriod: 12, slowPeriod: 26 },
        series: GIA_20_PHIEN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_MURPHY_OSC],
  },
  calc: (v, ctx) => {
    const fast = Math.round(v('fastPeriod'));
    const slow = Math.round(v('slowPeriod'));

    if (fast < 1) return chuKyKhongHopLe('₫', NHAN_CHU_KY_EMA_NHANH, 'fastPeriod');
    if (slow < 1) return chuKyKhongHopLe('₫', NHAN_CHU_KY_EMA_CHAM, 'slowPeriod');
    if (fast >= slow)
      return chuKyNguoc(
        '₫',
        NHAN_CHU_KY_EMA_NHANH,
        NHAN_CHU_KY_EMA_CHAM,
        { ngan: 12, dai: 26 },
        'fastPeriod',
      );

    const closes = requireCloses(ctx, slow);
    if (!Array.isArray(closes)) return fail('₫', closes);

    const emaFast = lastEma(closes, fast);
    const emaSlow = lastEma(closes, slow);

    return ok(emaFast - emaSlow, '₫', { extras: { emaFast, emaSlow } });
  },
};

/*
 * ── 4. Đường tín hiệu MACD ─────────────────────────────────────────────────────────────
 */

export const MACD_DUONG_TIN_HIEU: FormulaModule = {
  spec: {
    id: 'macd-duong-tin-hieu',
    categoryId: 'technical',
    name: { vi: 'Đường tín hiệu MACD', en: 'MACD signal line' },
    description: {
      vi: 'EMA 9 phiên của chính đường MACD - mốc so sánh để bắt điểm cắt mua bán.',
      en: 'A 9-session EMA of the MACD line itself - the reference used to catch buy/sell crossover points.',
    },
    // Cùng lẽ với latex của `macd-duong-chinh`: chu kỳ tín hiệu là thanh trượt 2–100 nên không
    // viết cứng 9.
    latex: 'Signal = EMA_{tin hieu}(MACD)',
    expression: {
      vi: 'Đường tín hiệu = EMA chu kỳ tín hiệu tính trên chuỗi giá trị MACD',
      en: 'Signal line = EMA of the signal period computed on the series of MACD values',
    },
    substitution:
      '{@macd} × (2 ÷ ({signalPeriod} + 1)) + {@signalTruoc} × (1 − 2 ÷ ({signalPeriod} + 1))',
    symbols: [
      {
        latex: 'Signal',
        meaning: { vi: 'đường tín hiệu MACD, ₫', en: 'MACD signal line, ₫' },
      },
      {
        latex: 'EMA_{tin hieu}',
        meaning: {
          vi: 'EMA theo ô Chu kỳ đường tín hiệu, lấy trên chuỗi MACD chứ không trên giá',
          en: 'EMA over the Signal line period field, taken on the MACD series, not on price',
        },
      },
      {
        latex: 'MACD',
        meaning: {
          vi: 'chuỗi giá trị MACD từng phiên, theo hai ô Chu kỳ EMA nhanh và chậm, ₫',
          en: 'MACD values session by session, from the Fast and Slow EMA period fields, ₫',
        },
      },
    ],
    chartType: 'candlestick',
    level: 'advanced',
    tags: ['macd signal', 'duong tin hieu', 'ema9', 'giao cat macd', 'histogram'],
    resultUnit: '₫',
    /*
     * Hình "MACD và đường tín hiệu" (26/10/2026): đường MACD và đường tín hiệu (chính kết quả) theo
     * từng phiên — hai đường cắt nhau là chỗ người đọc chỉ báo này nhìn vào.
     */
    componentLines: {
      label: { vi: 'Hai đường MACD và tín hiệu', en: 'Both the MACD and signal lines' },
      axis: { vi: 'MACD', en: 'MACD' },
      unit: '₫',
      lines: [
        { key: 'macd', label: { vi: 'Đường MACD', en: 'MACD line' }, tone: 'primary' },
        {
          label: { vi: 'Đường tín hiệu {n} phiên', en: '{n}-session signal line' },
          periodKey: 'signalPeriod',
          tone: 'violet',
          dash: true,
        },
      ],
    },
    variables: [
      sliderVar('fastPeriod', NHAN_CHU_KY_EMA_NHANH, 'phiên', 12, 2, 500, 1, {
        integer: true,
        description: {
          vi: 'Chu kỳ đường nhanh của MACD, mặc định 12 phiên.',
          en: 'The fast-line period of the MACD, defaulting to 12 sessions.',
        },
      }),
      sliderVar('slowPeriod', NHAN_CHU_KY_EMA_CHAM, 'phiên', 26, 3, 1000, 1, {
        integer: true,
        description: {
          vi: 'Chu kỳ đường chậm của MACD, phải dài hơn chu kỳ nhanh.',
          en: 'The slow-line period of the MACD, must be longer than the fast period.',
        },
      }),
      sliderVar('signalPeriod', NHAN_CHU_KY_TIN_HIEU, 'phiên', 9, 2, 500, 1, {
        integer: true,
        description: {
          vi: 'EMA lấy trên chính chuỗi MACD. Chuỗi giá cần ít nhất Chu kỳ chậm + Chu kỳ tín hiệu − 1 phiên, tức 34 phiên với bộ mặc định 12/26/9.',
          en: 'The EMA taken on the MACD series itself. The price series needs at least Slow EMA period + Signal line period − 1 sessions, i.e. 34 sessions with the default 12/26/9 set.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Bản làm mượt của đường MACD. Vì làm mượt nên nó luôn đi sau, và chỗ hai đường cắt nhau chính là lúc đà vừa đổi nhịp.',
        en: 'A smoothed version of the MACD line. Because it is smoothed it always lags, and the point where the two lines cross is exactly when momentum has just shifted.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đã quen xem đường MACD của một mã và muốn có một mốc rõ ràng để biết lúc nào đà giá vừa đổi nhịp, thay vì tự đoán bằng mắt.',
        en: "Use it when you already watch a stock's MACD line and want a clear marker for the moment the price's drive has just shifted, instead of judging it by eye.",
      },
      howToRead: {
        vi: 'So với đường MACD ở cùng phiên: MACD nằm trên con số này nghĩa là đà giá đang nghiêng lên, nằm dưới là đang nghiêng xuống, còn hai số gần bằng nhau là đà chưa rõ nghiêng về bên nào.',
        en: 'Compared with the MACD line on the same session: MACD above this figure means momentum is tilting up, MACD below it means momentum is tilting down, and two nearly equal numbers mean it has not yet leaned either way.',
      },
      commonMistakes: {
        vi: 'Ngạc nhiên khi đường tín hiệu còn dương trong lúc MACD đã âm - đó đúng là bản chất của một đường trung bình chạy sau, không phải lỗi tính toán.',
        en: 'Being surprised that the signal line is still positive while MACD has already turned negative - that is exactly the nature of a lagging average, not a calculation error.',
      },
    },
    example: {
      title: {
        vi: 'Đường tín hiệu 12/26/9 của FPT, chốt phiên 15/09/2026',
        en: '12/26/9 signal line for FPT as of the 2026-09-15 session',
      },
      inputs: { fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 879.0329,
      note: {
        vi: 'So với đường MACD cùng phiên là 893,41 ₫: đường tín hiệu 879,03 ₫ thấp hơn 14,38 ₫, tức MACD vẫn nằm trên đường này và đà giá còn nghiêng lên, nhưng hai số đã gần bằng nhau. Khoảng cách ấy co lại nhanh, từ 216,44 ₫ ở phiên 10/09/2026, vì MACD giảm ba phiên liền.',
        en: 'Compared with the MACD line in the same session, 893.41 ₫: the signal line at 879.03 ₫ is 14.38 ₫ lower, so MACD is still on top and momentum still leans up, but the two figures are now almost equal. That gap has shrunk fast, from 216.44 ₫ in the 2026-09-10 session, because MACD fell three sessions in a row.',
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'bộ 12/26/9 trên chuỗi 40 phiên',
        inputs: { fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 },
        series: GIA_40_PHIEN,
        expected: 25.0651,
      },
      {
        name: 'bộ 3/6/3 rút gọn trên chuỗi 20 phiên',
        inputs: { fastPeriod: 3, slowPeriod: 6, signalPeriod: 3 },
        series: GIA_20_PHIEN,
        expected: 146.4859,
      },
      {
        name: 'chu kỳ nhanh dài hơn chu kỳ chậm là đặt ngược',
        inputs: { fastPeriod: 26, slowPeriod: 12, signalPeriod: 9 },
        series: GIA_40_PHIEN,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chuỗi 20 phiên chưa đủ 34 phiên cho bộ mặc định',
        inputs: { fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 },
        series: GIA_20_PHIEN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_MURPHY_OSC],
  },
  calc: (v, ctx) => {
    const fast = Math.round(v('fastPeriod'));
    const slow = Math.round(v('slowPeriod'));
    const signal = Math.round(v('signalPeriod'));

    if (fast < 1) return chuKyKhongHopLe('₫', NHAN_CHU_KY_EMA_NHANH, 'fastPeriod');
    if (slow < 1) return chuKyKhongHopLe('₫', NHAN_CHU_KY_EMA_CHAM, 'slowPeriod');
    if (signal < 1) return chuKyKhongHopLe('₫', NHAN_CHU_KY_TIN_HIEU, 'signalPeriod');
    if (fast >= slow)
      return chuKyNguoc(
        '₫',
        NHAN_CHU_KY_EMA_NHANH,
        NHAN_CHU_KY_EMA_CHAM,
        { ngan: 12, dai: 26 },
        'fastPeriod',
      );

    // Cần đủ phiên để có `signal` giá trị MACD: chuỗi MACD chỉ bắt đầu từ phiên thứ `slow`.
    const closes = requireCloses(ctx, slow + signal - 1);
    if (!Array.isArray(closes)) return fail('₫', closes);

    const macdLine = macdSeries(closes, fast, slow);
    const signalValue = lastEma(macdLine, signal);
    const macdValue = macdLine[macdLine.length - 1] ?? Number.NaN;

    return ok(signalValue, '₫', {
      extras: {
        macd: macdValue,
        histogram: macdValue - signalValue,
        /* Đường tín hiệu phiên trước, cho vế đệ quy của dải thay số — cùng lối với `ema-n-phien`. */
        ...(macdLine.length > signal
          ? { signalTruoc: lastEma(macdLine.slice(0, -1), signal) }
          : {}),
      },
    });
  },
};

/*
 * ── 5. RSI 14 phiên theo Wilder ────────────────────────────────────────────────────────
 */

export const RSI_WILDER: FormulaModule = {
  spec: {
    id: 'rsi-wilder',
    categoryId: 'technical',
    name: { vi: 'RSI 14 phiên (Wilder)', en: '14-session RSI (Wilder)' },
    description: {
      vi: 'Chỉ số sức mạnh tương đối 0–100, đo tỷ lệ giữa đà tăng và đà giảm gần đây.',
      en: 'A 0–100 relative strength index that measures the ratio between recent upward and downward momentum.',
    },
    latex:
      'RSI = 100 - \\frac{100}{1 + RS}, \\quad RS = \\frac{\\overline{Gain}_n}{\\overline{Loss}_n} \\qquad RSI = 100, \\ \\overline{Loss}_n = 0',
    /*
     * Hình hai vế thì dòng chữ hai DÒNG (luật 6). Bản đầu gộp vế RS vào trong ngoặc của vế đầu;
     * bản vá nối bằng ", với" và bị bác (18/09/2026). Mệnh đề "hai trung bình làm mượt theo Wilder"
     * bám dòng của vế nó bổ nghĩa, không đứng riêng một dòng: nó không phải một vế.
     */
    expression: {
      vi: 'RSI = 100 − 100 ÷ (1 + Sức mạnh tương đối)\nSức mạnh tương đối = Trung bình tăng ÷ Trung bình giảm, hai trung bình làm mượt theo Wilder\nRSI = 100, khi Trung bình giảm = 0',
      en: 'RSI = 100 − 100 ÷ (1 + Relative strength)\nRelative strength = Average gain ÷ Average loss, both averages smoothed the Wilder way\nRSI = 100, when Average loss = 0',
    },
    substitution: '100 − 100 ÷ (1 + {@avgGain} ÷ {@avgLoss})',
    symbols: [
      {
        latex: 'RSI',
        meaning: {
          vi: 'chỉ số sức mạnh tương đối, thang điểm từ 0 đến 100',
          en: 'relative strength index on a scale from 0 to 100, points',
        },
      },
      {
        latex: '100',
        meaning: {
          vi: 'trần của thang điểm, kéo RS về khoảng từ 0 đến 100',
          en: 'ceiling of the scale, mapping RS onto a range from 0 to 100',
        },
      },
      {
        latex: 'RS',
        meaning: {
          vi: 'sức mạnh tương đối, trung bình tăng chia trung bình giảm, lần',
          en: 'relative strength, average gain divided by average loss, times',
        },
      },
      {
        latex: '\\overline{Gain}_n',
        meaning: {
          vi: 'trung bình mức tăng giá mỗi phiên, làm mượt theo Wilder với chu kỳ ô Số phiên, ₫',
          en: 'average per-session price gain, Wilder-smoothed over the Number of sessions field, ₫',
        },
      },
      {
        latex: '\\overline{Loss}_n',
        meaning: {
          vi: 'trung bình mức giảm giá mỗi phiên, làm mượt theo Wilder với chu kỳ ô Số phiên, ₫',
          en: 'average per-session price loss, Wilder-smoothed over the Number of sessions field, ₫',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    isFeatured: true,
    tags: ['rsi', 'suc manh tuong doi', 'wilder', 'qua mua qua ban', 'dao dong'],
    resultUnit: 'điểm',
    /*
     * Hai ngưỡng của Wilder, đúng hai con số mà `explanation.howToRead` ngay dưới đang nói bằng
     * chữ. Trước khi có khai báo này, đoạn ấy nói "trên 70 là quá mua, dưới 30 là quá bán" ngay
     * dưới một biểu đồ không vẽ 70 và 30 — người đọc phải tự ước lượng hai độ cao đó trên trục.
     *
     * Không thêm mốc 50 ("cân bằng") dù câu chữ có nhắc: ba đường kẻ ngang trên một hình 320×200
     * là hình trông như giấy kẻ ô, và 50 không phải ranh giới ai dùng để ra quyết định — nó chỉ là
     * điểm giữa thang.
     */
    referenceLines: [
      { value: 30, label: { vi: 'Quá bán', en: 'Oversold' } },
      { value: 70, label: { vi: 'Quá mua', en: 'Overbought' } },
    ],
    /* Thang đo 0–100 chia đúng hai mốc trên (23/10/2026) — `gauge.test.ts` giữ hai thứ trùng nhau. */
    gauge: {
      min: 0,
      max: 100,
      zones: [
        { to: 30, label: { vi: 'Quá bán', en: 'Oversold' } },
        { to: 70, label: { vi: 'Trung tính', en: 'Neutral' } },
        { to: 100, label: { vi: 'Quá mua', en: 'Overbought' } },
      ],
    },
    variables: [
      sliderVar('period', labelWithSymbol(NHAN_SO_PHIEN, 'n'), 'phiên', 14, 2, 1000, 1, {
        integer: true,
        description: {
          vi: 'Wilder dùng 14 phiên. Chuỗi giá phải có ít nhất số phiên này cộng thêm 1 để đủ lợi suất, tức 15 giá cho RSI 14. Cách làm mượt của Wilder còn kéo theo cả phần chuỗi phía trước, nên nạp chuỗi dài ngắn khác nhau thì con số cũng lệch nhau vài điểm.',
          en: "Wilder used 14 sessions. The price series must have at least this many sessions plus 1 to have enough returns, i.e. 15 prices for a 14-session RSI. Wilder's smoothing also carries the earlier part of the series with it, so a longer or shorter series shifts the figure by a few points.",
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Phần tăng chiếm bao nhiêu so với tổng biến động của giá, làm mượt theo Wilder nên các phiên gần nhất nặng ký hơn - quy về thang 0 tới 100.',
        en: 'How much of the total price movement was upward, Wilder-smoothed so the latest sessions weigh most - rescaled to a 0-to-100 range.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn thấy giá vừa tăng hoặc giảm liền nhiều phiên và muốn biết nhịp đó đã đi quá đà chưa, trước khi quyết định mua đuổi hay bán tháo.',
        en: 'Use it when you see a price rise or fall for many sessions in a row and want to know whether the move has overshot, before deciding to chase it or sell in a panic.',
      },
      howToRead: {
        vi: 'So với hai mốc quen dùng 70 và 30 điểm: trên 70 nghĩa là phần tăng giá gần đây đang lấn át phần giảm, dưới 30 là ngược lại, quanh 50 là hai phần ngang nhau. Đúng 100 là cả chuỗi giá không có phiên giảm nào, đúng 0 là không có phiên tăng nào, không phải lỗi.',
        en: 'Compared with the usual 70 and 30 marks: above 70 means recent gains clearly outweigh recent losses, below 30 means the reverse, and around 50 means the two are balanced. Exactly 100 means the whole price series has no down session and exactly 0 means it has no up session, neither being an error.',
      },
      commonMistakes: {
        vi: 'Bán ngay khi RSI vượt 70: trong một xu hướng tăng mạnh, RSI có thể nằm lì trên 70 hàng chục phiên. Sai thứ hai là làm mượt bằng EMA hệ số 2/(n+1) thay vì cách làm mượt của Wilder, khiến số lệch hẳn so với bảng giá.',
        en: "Selling as soon as RSI crosses above 70: in a strong uptrend, RSI can stay above 70 for dozens of sessions. The second mistake is smoothing with the EMA factor 2/(n+1) instead of Wilder's smoothing method, which makes the figure diverge noticeably from the price chart.",
      },
    },
    example: {
      title: {
        vi: 'RSI 14 phiên của FPT sau nhịp hồi tháng 9/2026',
        en: '14-session RSI for FPT after the September 2026 rebound',
      },
      inputs: { period: 14 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 55.5886,
      note: {
        vi: 'So với hai mốc quen dùng 70 và 30 điểm: 55,59 điểm nằm giữa hai mốc và trên mức 50, tức phần tăng giá bình quân gần đây của FPT chỉ bằng 1,25 lần phần giảm. Con số tính nối tiếp từ đầu chuỗi, nên chỉ nạp 20 phiên cuối sẽ ra 63,18 điểm, còn nạp từ 123 phiên trở lên thì đều ra 55,59 điểm.',
        en: "Compared with the usual 70 and 30 marks: 55.59 points sits between them and over 50, meaning FPT's recent average gain is only 1.25 times its average loss. The figure is computed continuously from the start of the series, so loading only the last 20 sessions gives 63.18 points, while loading 123 sessions or more always gives 55.59 points.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'chuỗi 15 giá cho đúng 14 lợi suất, chưa có bước làm mượt nào',
        inputs: { period: 14 },
        series: GIA_15_PHIEN,
        expected: 73.5294,
      },
      {
        name: 'chuỗi 20 phiên có 5 bước làm mượt Wilder',
        inputs: { period: 14 },
        series: GIA_20_PHIEN,
        expected: 67.0666,
      },
      {
        name: 'mọi phiên đều tăng thì RSI chạm trần 100, không phải chia cho 0',
        inputs: { period: 14 },
        series: GIA_15_PHIEN_TANG,
        expected: 100,
      },
      {
        name: 'mọi phiên đều giảm thì RSI chạm đáy 0',
        inputs: { period: 14 },
        series: GIA_15_PHIEN_GIAM,
        expected: 0,
      },
      {
        name: 'giá đứng yên suốt kỳ thì không có sức mạnh nào để đo',
        inputs: { period: 14 },
        series: GIA_15_PHIEN_DUNG_YEN,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chuỗi 8 phiên không đủ 15 giá cho RSI 14',
        inputs: { period: 14 },
        series: GIA_8_PHIEN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_WILDER, SOURCE_MURPHY_OSC],
  },
  calc: (v, ctx) => {
    const unit = 'điểm';
    const period = Math.round(v('period'));
    if (period < 1) return chuKyKhongHopLe(unit, NHAN_SO_PHIEN, 'period');

    // N phiên RSI cần N lợi suất, tức N+1 giá đóng cửa.
    const closes = requireCloses(ctx, period + 1);
    if (!Array.isArray(closes)) return fail(unit, closes);

    const { avgGain, avgLoss } = wilderAverages(closes, period);

    if (avgGain === 0 && avgLoss === 0) {
      return fail(
        unit,
        meaningless(
          {
            vi: 'Giá đóng cửa không đổi suốt cả kỳ nên không có đà tăng hay đà giảm nào để so sánh.',
            en: 'The closing price stayed unchanged throughout the period, so there is no upward or downward momentum to compare.',
          },
          {
            vi: 'Chọn chuỗi giá có biến động trong những phiên gần nhất; giá đứng yên thì RSI không có nghĩa.',
            en: 'Choose a price series that moved in the most recent sessions; with a flat price RSI has no meaning.',
          },
        ),
      );
    }

    // Không phiên nào giảm: RS tiến ra vô cực, RSI đúng bằng trần 100 — đây là giá trị hợp lệ
    // chứ không phải phép chia cho 0, nên trả ok() chứ không fail().
    if (avgLoss === 0) return ok(100, unit, { extras: { avgGain, avgLoss } });

    const rs = avgGain / avgLoss;
    return ok(100 - 100 / (1 + rs), unit, { extras: { avgGain, avgLoss, rs } });
  },
};

/*
 * ── 6. Tốc độ thay đổi giá (ROC) ───────────────────────────────────────────────────────
 */

export const ROC_TOC_DO_THAY_DOI: FormulaModule = {
  spec: {
    id: 'roc-toc-do-thay-doi',
    categoryId: 'technical',
    name: { vi: 'Tốc độ thay đổi giá (ROC)', en: 'Rate of change (ROC)' },
    description: {
      vi: 'Giá phiên cuối của chuỗi cao hơn hay thấp hơn giá của n phiên trước bao nhiêu phần trăm.',
      en: "How many percent the last session's price is above or below the price from n sessions ago.",
    },
    latex: 'ROC = \\left(\\frac{P_t}{P_{t-n}} - 1\\right) \\times 100',
    expression: {
      vi: 'ROC = (Giá phiên cuối ÷ Giá của n phiên trước − 1) × 100',
      en: 'ROC = (Last closing price ÷ Price from n sessions ago − 1) × 100',
    },
    substitution: '({@giaNay} ÷ {@giaTruoc} − 1) × 100',
    symbols: [
      {
        latex: 'ROC',
        meaning: {
          vi: 'tốc độ thay đổi giá sau n phiên, %',
          en: 'rate of change of price over n sessions, %',
        },
      },
      {
        latex: 'P_t',
        meaning: {
          vi: 'giá đóng cửa phiên cuối của chuỗi, ₫',
          en: 'closing price of the last session in the series, ₫',
        },
      },
      {
        latex: 't',
        meaning: {
          vi: 'phiên đang xét, phiên cuối của chuỗi giá',
          en: 'session being measured, the last one in the price series',
        },
      },
      {
        latex: 'P_{t-n}',
        meaning: {
          vi: 'giá đóng cửa của phiên cách đó n phiên về trước, ₫',
          en: 'closing price n sessions earlier, ₫',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số phiên nhìn lại',
          en: 'number of sessions to look back',
        },
      },
      {
        latex: '100',
        meaning: { vi: 'đổi tỷ lệ thành phần trăm', en: 'converts the ratio to percent' },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['roc', 'toc do thay doi', 'rate of change', 'dong luong', 'phan tram'],
    resultUnit: '%',
    variables: [
      sliderVar('period', labelWithSymbol(NHAN_SO_PHIEN_NHIN_LAI, 'n'), 'phiên', 12, 1, 1000, 1, {
        integer: true,
        description: {
          vi: 'So giá phiên cuối với giá của bấy nhiêu phiên trước. Chuỗi giá cần ít nhất số phiên này cộng 1.',
          en: 'Compares the last closing price with the price that many sessions earlier. The price series needs at least this many sessions plus 1.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Động lượng đo bằng phần trăm: giá đã chạy nhanh tới mức nào trong cửa sổ n phiên vừa qua.',
        en: 'Momentum measured in percent: how fast price has moved within the last n-session window.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đang cân vài mã có giá chênh nhau rất xa, như mã giá chục nghìn với mã giá vài trăm nghìn, và muốn biết mã nào đã chạy nhanh hơn trong cùng mấy tuần qua.',
        en: 'Use it when you are weighing a few stocks whose prices are far apart, say one near ten thousand dong and one near several hundred thousand, and want to know which moved faster over the same few weeks.',
      },
      howToRead: {
        vi: 'So với mức tăng giảm của VN-Index trong đúng số phiên ấy: cao hơn nghĩa là mã đã đi khoẻ hơn thị trường chung, thấp hơn là yếu hơn. Số âm nghĩa là giá đang thấp hơn n phiên trước, 0 là giá đứng đúng chỗ cũ.',
        en: 'Compared with the VN-Index change over exactly the same number of sessions: higher means the stock has moved more strongly than the market as a whole, lower means more weakly. A negative figure means the price is below where it was n sessions ago, and 0 means it is right where it was.',
      },
      commonMistakes: {
        vi: 'Chọn cửa sổ n trùng đúng một nhịp sóng của cổ phiếu, khiến ROC luôn quanh 0 dù giá vẫn đang chạy - đổi vài chu kỳ để đối chiếu trước khi kết luận.',
        en: "Choosing a window n that happens to match one full wave of the stock's cycle, which keeps ROC hovering around 0 even though price is still moving - try a few different periods before drawing a conclusion.",
      },
    },
    example: {
      title: {
        vi: 'ROC 12 phiên của FPT, chốt phiên 15/09/2026',
        en: '12-session ROC for FPT as of the 2026-09-15 session',
      },
      inputs: { period: 12 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 2.8289,
      note: {
        vi: 'So với mức tăng 1,10% của VN-Index trong cùng 12 phiên: FPT tăng 2,83%, gấp 2,57 lần chỉ số, tức trong quãng ấy FPT đã đi khoẻ hơn thị trường chung. Con số treo nhiều vào phiên đem ra so, vì nhìn lại 10 phiên thay vì 12 thì FPT chỉ tăng 0,69%, dù vẫn khoẻ hơn VN-Index, vốn giảm 1,11% cùng kỳ.',
        en: "Compared with the VN-Index's 1.10% rise over the same 12 sessions: FPT rose 2.83%, 2.57 times as much, so over that stretch FPT moved more strongly than the market as a whole. The figure depends heavily on which session it is measured from, since looking back 10 sessions instead of 12 gives FPT only 0.69%, though that still beats the VN-Index, which fell 1.11% over the same stretch.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'ROC 12 phiên trên chuỗi đi lên',
        inputs: { period: 12 },
        series: GIA_20_PHIEN,
        expected: 4.7059,
      },
      {
        name: 'cửa sổ ngắn 5 phiên bắt đúng nhịp chỉnh nên gần 0',
        inputs: { period: 5 },
        series: GIA_20_PHIEN,
        expected: 0.3759,
      },
      {
        name: 'chuỗi đã đảo chiều thì ROC âm',
        inputs: { period: 10 },
        series: GIA_40_PHIEN,
        expected: -5.7034,
      },
      {
        name: 'chu kỳ 0 phiên thì không có mốc để so',
        inputs: { period: 0 },
        series: GIA_20_PHIEN,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chuỗi 8 phiên không đủ nhìn lại 12 phiên',
        inputs: { period: 12 },
        series: GIA_8_PHIEN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_MURPHY_OSC, SOURCE_ROC_QUY_UOC],
  },
  calc: (v, ctx) => {
    const period = Math.round(v('period'));
    if (period < 1) return chuKyKhongHopLe('%', NHAN_SO_PHIEN_NHIN_LAI, 'period');

    const closes = requireCloses(ctx, period + 1);
    if (!Array.isArray(closes)) return fail('%', closes);

    const giaNay = giaPhienCuoi(closes);
    // `usableCloses` đã bỏ mọi giá không dương, nên mẫu số ở đây luôn lớn hơn 0.
    const giaTruoc = closes[closes.length - 1 - period] ?? Number.NaN;

    return ok((giaNay / giaTruoc - 1) * 100, '%', { extras: { giaNay, giaTruoc } });
  },
};

/*
 * ── 7. Động lượng (Momentum) ───────────────────────────────────────────────────────────
 */

export const DONG_LUONG_MOMENTUM: FormulaModule = {
  spec: {
    id: 'dong-luong-momentum',
    categoryId: 'technical',
    name: { vi: 'Động lượng (Momentum)', en: 'Momentum' },
    description: {
      vi: 'Chênh lệch tuyệt đối giữa giá phiên cuối và giá của n phiên trước, tính bằng đồng.',
      en: 'The absolute difference between the last closing price and the price from n sessions ago, measured in dong.',
    },
    latex: 'M = P_t - P_{t-n}',
    expression: {
      vi: 'Động lượng = Giá phiên cuối − Giá của n phiên trước',
      en: 'Momentum = Last closing price − Price from n sessions ago',
    },
    substitution: '{@giaNay} − {@giaTruoc}',
    symbols: [
      {
        latex: 'M',
        meaning: {
          vi: 'động lượng, giá đã đi được bao nhiêu sau n phiên, ₫',
          en: 'momentum, how far price has moved over n sessions, ₫',
        },
      },
      {
        latex: 'P_t',
        meaning: {
          vi: 'giá đóng cửa phiên cuối của chuỗi, ₫',
          en: 'closing price of the last session in the series, ₫',
        },
      },
      {
        latex: 't',
        meaning: {
          vi: 'phiên đang xét, phiên cuối của chuỗi giá',
          en: 'session being measured, the last one in the price series',
        },
      },
      {
        latex: 'P_{t-n}',
        meaning: {
          vi: 'giá đóng cửa của phiên cách đó n phiên về trước, ₫',
          en: 'closing price n sessions earlier, ₫',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số phiên nhìn lại',
          en: 'number of sessions to look back',
        },
      },
    ],
    chartType: 'candlestick',
    level: 'basic',
    tags: ['momentum', 'dong luong', 'chenh lech gia', 'da tang', 'da giam'],
    resultUnit: '₫',
    /*
     * Hình "Giá nay và giá n phiên trước" (26/10/2026): giá đóng cửa từng phiên và giá n phiên trước
     * nó — động lượng là khoảng cách giữa hai đường ở mỗi phiên.
     */
    componentLines: {
      label: { vi: 'Giá nay và giá {n} phiên trước', en: 'Price now and {n} sessions earlier' },
      periodKey: 'period',
      axis: { vi: 'Giá', en: 'Price' },
      unit: '₫',
      lines: [
        { key: 'giaNay', label: { vi: 'Giá đóng cửa', en: 'Closing price' }, tone: 'primary' },
        {
          key: 'giaTruoc',
          label: { vi: 'Giá {n} phiên trước', en: 'Price {n} sessions earlier' },
          periodKey: 'period',
          tone: 'violet',
          dash: true,
        },
      ],
    },
    variables: [
      sliderVar('period', labelWithSymbol(NHAN_SO_PHIEN_NHIN_LAI, 'n'), 'phiên', 10, 1, 1000, 1, {
        integer: true,
        description: {
          vi: 'Khoảng cách tới phiên đem ra so sánh. Chuỗi giá cần ít nhất số phiên này cộng 1.',
          en: 'The distance to the session being compared against. The price series needs at least this many sessions plus 1.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Giá đã đi được bao nhiêu đồng trong n phiên - bản gốc, thô nhất của mọi chỉ báo động lượng.',
        en: 'How many dong the price has moved over n sessions - the original, rawest form of every momentum indicator.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn theo dõi sát một mã quen và muốn biết giá mỗi cổ phiếu đã lên hay xuống bao nhiêu đồng so với vài tuần trước, tính thẳng bằng tiền chứ không quy ra tỷ lệ.',
        en: 'Use it when you follow one familiar stock closely and want to know how many dong a share has gained or lost compared with a few weeks ago, counted in money rather than as a percentage.',
      },
      howToRead: {
        vi: 'So với mốc 0 đồng: dương nghĩa là giá mỗi cổ phiếu lúc này cao hơn giá đóng cửa của n phiên trước đúng bấy nhiêu đồng, âm là đang thấp hơn bấy nhiêu đồng, còn đúng 0 là giá đứng yên ở chỗ cũ.',
        en: 'Compared with the 0 mark: positive means each share now trades that many dong above its closing price n sessions ago, negative means that many dong below it, and exactly 0 means the price is right where it was.',
      },
      commonMistakes: {
        vi: 'Đem động lượng của hai mã khác thị giá ra so: 1.000 ₫ trên cổ phiếu 25.000 ₫ mạnh hơn hẳn 1.000 ₫ trên cổ phiếu 200.000 ₫. Muốn so ngang thì dùng ROC.',
        en: 'Comparing momentum between two stocks with different share prices: 1,000 ₫ on a 25,000 ₫ stock is far stronger than 1,000 ₫ on a 200,000 ₫ stock. Use ROC for an apples-to-apples comparison.',
      },
    },
    example: {
      title: {
        vi: 'Động lượng 10 phiên của FPT, chốt phiên 15/09/2026',
        en: '10-session momentum for FPT as of the 2026-09-15 session',
      },
      inputs: { period: 10 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 500,
      note: {
        vi: 'So với mốc 0 đồng: 500 ₫ là số dương, tức giá FPT phiên 15/09/2026 cao hơn 10 phiên trước đúng 500 ₫ một cổ phiếu. Mức ấy chỉ bằng 0,69% giá 72.200 ₫ của phiên đem ra so, nên sau 10 phiên giá mới nhích lên rất ít.',
        en: "Compared with the 0 ₫ mark: 500 ₫ is positive, so FPT's price in the 2026-09-15 session is exactly 500 ₫ a share higher than 10 sessions earlier. That is only 0.69% of the 72,200 ₫ price of the comparison session, so over those 10 sessions the price has barely moved up.",
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'nhìn lại 10 phiên trên chuỗi đi lên',
        inputs: { period: 10 },
        series: GIA_20_PHIEN,
        expected: 700,
      },
      {
        name: 'nhìn lại 5 phiên rơi đúng nhịp chỉnh nên gần như đứng yên',
        inputs: { period: 5 },
        series: GIA_20_PHIEN,
        expected: 100,
      },
      {
        name: 'chuỗi đã đảo chiều thì động lượng âm',
        inputs: { period: 10 },
        series: GIA_40_PHIEN,
        expected: -1_500,
      },
      {
        name: 'chu kỳ 0 phiên thì không có mốc để trừ',
        inputs: { period: 0 },
        series: GIA_20_PHIEN,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chuỗi 8 phiên không đủ nhìn lại 10 phiên',
        inputs: { period: 10 },
        series: GIA_8_PHIEN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_MURPHY_OSC],
  },
  calc: (v, ctx) => {
    const period = Math.round(v('period'));
    if (period < 1) return chuKyKhongHopLe('₫', NHAN_SO_PHIEN_NHIN_LAI, 'period');

    const closes = requireCloses(ctx, period + 1);
    if (!Array.isArray(closes)) return fail('₫', closes);

    const giaNay = giaPhienCuoi(closes);
    const giaTruoc = closes[closes.length - 1 - period] ?? Number.NaN;

    return ok(giaNay - giaTruoc, '₫', { extras: { giaNay, giaTruoc } });
  },
};

/*
 * ── 8. Khoảng cách giá so với SMA ──────────────────────────────────────────────────────
 */

export const KHOANG_CACH_GIA_SO_SMA: FormulaModule = {
  spec: {
    id: 'khoang-cach-gia-so-sma',
    categoryId: 'technical',
    name: { vi: 'Khoảng cách giá so với SMA', en: 'Price distance from SMA' },
    description: {
      vi: 'Giá phiên cuối đang cao hơn hay thấp hơn đường trung bình động bao nhiêu phần trăm.',
      en: 'How many percent the last closing price is above or below the moving average.',
    },
    latex: 'D = \\left(\\frac{P_t}{SMA_n} - 1\\right) \\times 100',
    expression: {
      vi: 'Khoảng cách = (Giá phiên cuối ÷ SMA n phiên − 1) × 100',
      en: 'Distance = (Last closing price ÷ n-session SMA − 1) × 100',
    },
    substitution: '({@giaNay} ÷ {@sma} − 1) × 100',
    symbols: [
      {
        latex: 'D',
        meaning: {
          vi: 'khoảng cách giữa giá và đường SMA, %',
          en: 'distance between price and the SMA line, %',
        },
      },
      {
        latex: 'P_t',
        meaning: {
          vi: 'giá đóng cửa phiên cuối của chuỗi, ₫',
          en: 'closing price of the last session in the series, ₫',
        },
      },
      {
        latex: 't',
        meaning: {
          vi: 'phiên đang xét, phiên cuối của chuỗi giá',
          en: 'session being measured, the last one in the price series',
        },
      },
      {
        latex: 'SMA_n',
        meaning: {
          vi: 'trung bình động đơn giản của n phiên gần nhất, ₫',
          en: 'simple moving average of the last n sessions, ₫',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số phiên của đường trung bình đem ra so',
          en: 'number of sessions in the moving average being compared',
        },
      },
      {
        latex: '100',
        meaning: { vi: 'đổi tỷ lệ thành phần trăm', en: 'converts the ratio to percent' },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['khoang cach sma', 'do lech gia', 'price deviation', 'ma20', 'qua xa duong trung binh'],
    resultUnit: '%',
    variables: [
      sliderVar('period', labelWithSymbol(NHAN_CHU_KY_TRUNG_BINH, 'n'), 'phiên', 20, 2, 1000, 1, {
        integer: true,
        description: {
          vi: 'Chu kỳ của SMA đem ra so. Chuỗi giá phải có ít nhất đúng bằng số phiên này. Mốc quen dùng là 20 và 50 phiên.',
          en: 'The period of the SMA being compared against. The price series must have at least this many sessions. Common benchmarks are 20 and 50 sessions.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Giá đang đứng cách đường trung bình bao xa, quy ra phần trăm nên so được giữa các cổ phiếu khác thị giá.',
        en: 'How far price currently stands from the moving average, expressed as a percentage so it can be compared across stocks with different prices.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn sắp đặt lệnh mua một mã và muốn biết giá lúc này đang cách giá bình quân mấy tuần gần đây bao xa, cao hơn hay thấp hơn, thay vì ước bằng mắt.',
        en: 'Use it when you are about to place a buy order and want to know how far the current price sits above or below its average of the past few weeks, instead of eyeballing it on the chart.',
      },
      howToRead: {
        vi: 'So với khoảng cách mà chính mã này thường có trong vài tháng qua: xa 0 hơn mức ấy nghĩa là giá đang giãn khỏi đường trung bình nhiều hơn thường lệ, gần 0 hơn là vẫn trong mức quen thuộc. Số dương là giá nằm trên đường trung bình, số âm là nằm dưới.',
        en: 'Compared with the distance this stock usually shows over the past few months: further from 0 than that means the price has stretched away from its moving average more than usual, closer to 0 means it is still within its normal range. A positive figure means the price is above the average, a negative one below it.',
      },
      commonMistakes: {
        vi: 'Áp một ngưỡng cố định kiểu “trên 10% là quá xa” cho mọi cổ phiếu. Mã biến động mạnh thường xuyên lệch 15–20% mà chưa có gì bất thường.',
        en: 'Applying a fixed threshold like "above 10% is too far" to every stock. A highly volatile stock can routinely swing 15–20% away without anything being unusual.',
      },
    },
    example: {
      title: {
        vi: 'Khoảng cách giá FPT so với SMA 20 phiên, chốt 15/09/2026',
        en: 'FPT price gap to its 20-session SMA as of 2026-09-15',
      },
      inputs: { period: 20 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 1.5931,
      note: {
        vi: 'So với khoảng cách FPT thường có trong ba tháng qua: 1,59% là số dương nên giá đang nằm trên đường SMA 20 phiên, nhưng vẫn sát đường, vì từ 15/06 đến 15/09/2026 con số này dao động trong khoảng từ −9,71% đến 6,58% và 45 trong 63 phiên trước đó còn cách xa đường hơn bây giờ.',
        en: 'Compared with the gap FPT has usually had over the past three months: 1.59% is positive, so the price sits over the 20-session SMA, but still close to it, since from 2026-06-15 to 2026-09-15 this figure ranged between −9.71% and 6.58% and in 45 of the 63 earlier sessions the price was further from the line than now.',
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'giá đứng trên SMA 20 gần 3%',
        inputs: { period: 20 },
        series: GIA_20_PHIEN,
        expected: 2.8704,
      },
      {
        name: 'so với SMA 5 thì gần như dính đường',
        inputs: { period: 5 },
        series: GIA_20_PHIEN,
        expected: 0.15,
      },
      {
        name: 'chuỗi đã đảo chiều thì giá tụt xuống dưới đường',
        inputs: { period: 20 },
        series: GIA_40_PHIEN,
        expected: -5.4337,
      },
      {
        name: 'chu kỳ 0 phiên thì không có đường nào để so',
        inputs: { period: 0 },
        series: GIA_20_PHIEN,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chuỗi 8 phiên không đủ cho SMA 20',
        inputs: { period: 20 },
        series: GIA_8_PHIEN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const period = Math.round(v('period'));
    if (period < 1) return chuKyKhongHopLe('%', NHAN_CHU_KY_TRUNG_BINH, 'period');

    const closes = requireCloses(ctx, period);
    if (!Array.isArray(closes)) return fail('%', closes);

    // `usableCloses` chỉ giữ giá dương nên trung bình của chúng luôn lớn hơn 0.
    const sma = lastSma(closes, period);
    const giaNay = giaPhienCuoi(closes);

    return ok((giaNay / sma - 1) * 100, '%', { extras: { sma, giaNay } });
  },
};

/*
 * ── 9. Giao cắt hai đường trung bình ───────────────────────────────────────────────────
 */

export const GIAO_CAT_HAI_DUONG_MA: FormulaModule = {
  spec: {
    id: 'giao-cat-hai-duong-ma',
    categoryId: 'technical',
    name: { vi: 'Giao cắt hai đường trung bình', en: 'Moving average crossover' },
    description: {
      vi: 'Chênh lệch giữa SMA ngắn hạn và SMA dài hạn - dấu của nó cho biết cắt lên hay cắt xuống.',
      en: 'The difference between the short-term SMA and the long-term SMA - its sign tells you whether a crossover occurred upward or downward.',
    },
    latex: 'C = SMA_{ngan} - SMA_{dai}',
    expression: {
      vi: 'Chênh lệch = SMA chu kỳ ngắn − SMA chu kỳ dài',
      en: 'Difference = Short-period SMA − Long-period SMA',
    },
    substitution: '{@smaShort} − {@smaLong}',
    symbols: [
      {
        latex: 'C',
        meaning: {
          vi: 'chênh lệch giữa hai đường trung bình, ₫',
          en: 'difference between the two moving averages, ₫',
        },
      },
      {
        latex: 'SMA_{ngan}',
        meaning: {
          vi: 'SMA tính theo ô Chu kỳ đường ngắn, đường bám giá, ₫',
          en: 'SMA over the Short SMA period field, the price-tracking line, ₫',
        },
      },
      {
        latex: 'SMA_{dai}',
        meaning: {
          vi: 'SMA tính theo ô Chu kỳ đường dài, đường nền, ₫',
          en: 'SMA over the Long SMA period field, the baseline, ₫',
        },
      },
    ],
    chartType: 'candlestick',
    level: 'basic',
    tags: ['giao cat ma', 'golden cross', 'death cross', 'ma50 ma200', 'cat len cat xuong'],
    resultUnit: '₫',
    /*
     * Hình "Hai đường trung bình" (26/10/2026): SMA ngắn và SMA dài theo từng phiên, kèm giá đóng cửa
     * — chỗ hai đường cắt nhau là chỗ kết quả đổi dấu.
     */
    componentLines: {
      label: { vi: 'Hai đường trung bình', en: 'Both moving averages' },
      axis: { vi: 'Giá', en: 'Price' },
      unit: '₫',
      lines: [
        {
          key: 'smaShort',
          label: { vi: 'SMA {n} phiên', en: '{n}-session SMA' },
          periodKey: 'shortPeriod',
          tone: 'primary',
        },
        {
          key: 'smaLong',
          label: { vi: 'SMA {n} phiên', en: '{n}-session SMA' },
          periodKey: 'longPeriod',
          tone: 'violet',
          dash: true,
        },
      ],
      closePrice: true,
    },
    variables: [
      sliderVar('shortPeriod', NHAN_CHU_KY_NGAN, 'phiên', 10, 2, 500, 1, {
        integer: true,
        description: {
          vi: 'Đường bám giá. Cặp quen dùng: 10 và 20 phiên cho ngắn hạn, 50 và 200 cho dài hạn.',
          en: 'The price-tracking line. Common pairs: 10 and 20 sessions for short-term, 50 and 200 for long-term.',
        },
      }),
      sliderVar('longPeriod', NHAN_CHU_KY_DAI, 'phiên', 20, 3, 1000, 1, {
        integer: true,
        description: {
          vi: 'Đường nền, phải dài hơn đường ngắn. Chuỗi giá phải có ít nhất đúng bằng số phiên này.',
          en: 'The baseline, must be longer than the short line. The price series must have at least this many sessions.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Hiệu hai đường trung bình. Dấu dương nghĩa là đường ngắn đang ở trên - cắt lên đã xảy ra; dấu âm là đường ngắn đã cắt xuống.',
        en: 'The difference between the two moving averages. A positive sign means the short line is above - an upward crossover has occurred; a negative sign means the short line has crossed below.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đang giữ một mã và muốn quyết định giữ tiếp hay thoát theo một mốc rõ ràng là đường giá bình quân ngắn nằm trên hay dưới đường dài, thay vì theo cảm tính.',
        en: 'Use it when you hold a stock and want to decide whether to keep it or exit by one clear marker, namely whether its short average price line sits above or below the long one, rather than by gut feeling.',
      },
      howToRead: {
        vi: 'So với con số này ở phiên liền trước: đổi từ âm sang dương nghĩa là đường trung bình ngắn vừa cắt lên đường dài, từ dương sang âm là vừa cắt xuống, giữ nguyên dấu là chưa có lần cắt mới. Rất gần 0 là hai đường đang chồng lên nhau, chưa ngả về phía nào.',
        en: 'Compared with this figure on the previous session: a switch from negative to positive means the short moving average has just crossed above the long one, from positive to negative means it has just crossed below, and an unchanged sign means no new cross. Very close to 0 means the two lines overlap and point neither way.',
      },
      commonMistakes: {
        vi: 'Giao dịch mọi lần cắt trong thị trường đi ngang: cặp đường sẽ cắt qua cắt lại liên tục và phí giao dịch ăn hết phần lãi. Sai thứ hai là quên rằng tín hiệu chỉ chốt khi phiên đã đóng cửa.',
        en: 'Trading every crossover in a sideways market: the pair of lines will cross back and forth repeatedly and transaction fees eat up all the profit. The second mistake is forgetting that the signal is only confirmed once the session has closed.',
      },
    },
    example: {
      title: {
        vi: 'Cặp trung bình 10 và 20 phiên của FPT, chốt 15/09/2026',
        en: 'The 10- and 20-session moving average pair for FPT as of 2026-09-15',
      },
      inputs: { shortPeriod: 10, longPeriod: 20 },
      get series() {
        return phienViDu('FPT');
      },
      dataset: FPT_2026,
      expected: 1_190,
      note: {
        vi: 'So với con số này ở phiên liền trước là 1.315 ₫: 1.190 ₫ hẹp lại 125 ₫ nhưng vẫn dương, tức đường SMA 10 phiên vẫn nằm trên đường SMA 20 phiên, chưa có lần cắt mới. Đường ngắn mới nằm trên được 10 phiên, kể từ lần cắt lên phiên 28/08/2026, và lần cắt lên ấy đến chỉ hai phiên sau một lần cắt xuống.',
        en: 'Compared with this figure in the previous session, 1,315 ₫: 1,190 ₫ is 125 ₫ narrower but still positive, so the 10-session SMA is still over the 20-session SMA and there is no new crossing. The short line has been on top for only 10 sessions, since the upward crossing in the 2026-08-28 session, and that crossing came just two sessions after a downward one.',
      },
      source: {
        vi: 'VNDirect, dữ liệu lịch sử FPT, 250 phiên 12/09/2025–15/09/2026.',
        en: 'VNDirect, FPT historical data, 250 sessions from 2025-09-12 to 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'đường 5 phiên đang ở trên đường 20 phiên',
        inputs: { shortPeriod: 5, longPeriod: 20 },
        series: GIA_20_PHIEN,
        expected: 705,
      },
      {
        name: 'cặp 10 và 20 phiên vẫn dương trên chuỗi đi lên',
        inputs: { shortPeriod: 10, longPeriod: 20 },
        series: GIA_20_PHIEN,
        expected: 495,
      },
      {
        name: 'chuỗi đã đảo chiều thì hiệu chuyển sang âm',
        inputs: { shortPeriod: 10, longPeriod: 20 },
        series: GIA_40_PHIEN,
        expected: -750,
      },
      {
        name: 'đường ngắn đặt dài hơn đường dài là đặt ngược',
        inputs: { shortPeriod: 20, longPeriod: 10 },
        series: GIA_20_PHIEN,
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'chuỗi 8 phiên không đủ cho đường dài 20 phiên',
        inputs: { shortPeriod: 10, longPeriod: 20 },
        series: GIA_8_PHIEN,
        expected: null,
        expectedWarning: 'MISSING_SERIES',
      },
    ],
    source: [SOURCE_MURPHY],
  },
  calc: (v, ctx) => {
    const short = Math.round(v('shortPeriod'));
    const long = Math.round(v('longPeriod'));

    if (short < 1) return chuKyKhongHopLe('₫', NHAN_CHU_KY_NGAN, 'shortPeriod');
    if (long < 1) return chuKyKhongHopLe('₫', NHAN_CHU_KY_DAI, 'longPeriod');
    if (short >= long)
      return chuKyNguoc(
        '₫',
        NHAN_CHU_KY_NGAN,
        NHAN_CHU_KY_DAI,
        { ngan: 10, dai: 20 },
        'shortPeriod',
      );

    const closes = requireCloses(ctx, long);
    if (!Array.isArray(closes)) return fail('₫', closes);

    const smaShort = lastSma(closes, short);
    const smaLong = lastSma(closes, long);

    return ok(smaShort - smaLong, '₫', { extras: { smaShort, smaLong } });
  },
};

/** Chín công thức xu hướng & động lượng — nửa đầu nhóm 'technical' theo SRS 3.8. */
export const TECHNICAL_TREND_FORMULAS: ReadonlyArray<FormulaModule> = [
  SMA_N_PHIEN,
  EMA_N_PHIEN,
  MACD_DUONG_CHINH,
  MACD_DUONG_TIN_HIEU,
  RSI_WILDER,
  ROC_TOC_DO_THAY_DOI,
  DONG_LUONG_MOMENTUM,
  KHOANG_CACH_GIA_SO_SMA,
  GIAO_CAT_HAI_DUONG_MA,
];
