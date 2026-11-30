/**
 * Tầng DOMAIN — nhóm phí & thuế thị trường Việt Nam, 8 công thức (gói WBS 5.1.2).
 *
 * Đây là phép tính bán hàng của sản phẩm: nhà đầu tư cá nhân hay quên rằng lãi trên bảng giá
 * không phải lãi vào túi. Màn WF-08 dựng trên đúng tám công thức dưới đây.
 *
 * Mọi mức phí và thuế đọc từ MarketConfig qua `rateOf()`, KHÔNG viết số vào thân hàm
 * (LDR-03, CON-10). Nhờ vậy khi biểu phí đổi thì sửa một bản ghi, tám công thức tự đúng theo.
 *
 * Bộ số kiểm chứng lấy đúng ví dụ WF-08: 1.000 CP, giữ 5 tháng, mua 92.000 ₫, bán 97.000 ₫,
 * biểu phí "Mặc định HOSE 2026".
 *
 * ## Vì sao năm công thức ở nhóm này khai `chartType: 'none'`
 *
 * Lý do viết MỘT LẦN ở đây thay vì chép năm lần xuống dưới, vì cả năm cùng đúng một lẽ:
 * `phi-giao-dich-mua`, `phi-giao-dich-ban`, `thue-chuyen-nhuong`, `thue-co-tuc`, `phi-luu-ky` đều
 * có dạng **tích của các đầu vào với một tỉ lệ hằng** (`Q × P × r`, `Q × M × c`). Quét bất kỳ biến
 * nào trong đó cũng ra một ĐOẠN THẲNG đi qua gốc — hình mà người đọc đoán trước được trọn vẹn từ
 * chính dòng `expression` ngay trên nó, nên vẽ ra là thêm một khối chiếm nửa màn mà không thêm
 * một thông tin nào.
 *
 * Đây là ranh giới cần đọc kỹ trước khi mở thêm cái nào: điều kiện KHÔNG phải "công thức đơn
 * giản" mà là "đường quét thẳng". Đợt kiểm kê đã mở `so-hop-dong-toi-da` (có hàm làm tròn xuống →
 * bậc thang) và `gia-von-trung-binh-dca` (ẩn số nằm ở mẫu → đường cong) đúng theo ranh giới đó.
 * Ba công thức còn lại của nhóm — `gia-hoa-von`, `loi-nhuan-rong`, `roi-rong` — đều khai
 * `'sensitivity'`, và đúng theo cùng ranh giới ấy: cả ba cộng/trừ nhiều khoản phí rồi mới chia,
 * nên đường quét không còn đi qua gốc (`gia-hoa-von` có tổng phí ở tử và một hiệu ở mẫu,
 * `roi-rong` có ẩn số ở cả tử lẫn mẫu).
 */

import { ok } from '../calc-output';
import { runFormula } from '../calc/run';
import type { CalcContext, CalcValues, FormulaModule } from '../calc/types';
import { formatNumber } from '../format';
import type { Bilingual, CalcOutput } from '../types';
import { atField, divideByZero, meaningless } from '../warnings';
import {
  SOURCE_FEE_CIRCULAR,
  SOURCE_PIT_LAW,
  SOURCE_VSD,
  constantOf,
  missingConstant,
  numberVar,
  rateOf,
  withSymbol,
} from './shared';

/*
 * ── Biến dùng chung cho cả nhóm ────────────────────────────────────────────────────────
 * Cùng một key mang cùng một ý nghĩa ở cả tám công thức, để màn WF-08 lấy một bộ bốn ô nhập
 * mà chạy được hết.
 */

const quantity = numberVar('quantity', { vi: 'Khối lượng', en: 'Quantity' }, 'CP', 1_000, {
  integer: true,
  min: 0,
  max: 50_000_000,
  description: {
    vi: 'Số cổ phiếu mua vào rồi bán ra.',
    en: 'Number of shares bought and then sold.',
  },
});

const months = numberVar('months', { vi: 'Thời gian nắm giữ', en: 'Holding period' }, 'tháng', 5, {
  min: 0,
  max: 600,
  description: {
    // Câu thứ hai: T4 báo cáo kiểm tra 30/11/2026, chủ dự án chốt giữ đơn vị tháng và nhận số lẻ.
    vi: 'Số tháng cổ phiếu nằm trong tài khoản lưu ký. Nhận số lẻ: 49 ngày là khoảng 1,61 tháng.',
    en: 'Number of months the shares sit in the custody account. Fractions are accepted: 49 days is about 1.61 months.',
  },
});

const buyPrice = numberVar('buyPrice', { vi: 'Giá mua', en: 'Buy price' }, '₫', 92_000, {
  min: 0,
  max: 10_000_000,
  description: {
    vi: 'Giá khớp lệnh mua, tính cho một cổ phiếu.',
    en: 'The matched buy price, per share.',
  },
});

const sellPrice = numberVar('sellPrice', { vi: 'Giá bán', en: 'Sell price' }, '₫', 97_000, {
  min: 0,
  max: 10_000_000,
  description: {
    vi: 'Giá khớp lệnh bán, tính cho một cổ phiếu.',
    en: 'The matched sell price, per share.',
  },
});

const dividendPerShare = numberVar(
  'dividendPerShare',
  { vi: 'Cổ tức tiền mặt', en: 'Cash dividend per share' },
  '₫/CP',
  2_000,
  {
    min: 0,
    max: 1_000_000,
    description: {
      vi: 'Số đồng cổ tức nhận được trên mỗi cổ phiếu, trước thuế. Công ty công bố theo tỷ lệ phần trăm thì nhân với mệnh giá 10.000 ₫: cổ tức 15% là 1.500 ₫.',
      en: 'Dividend in dong received per share, before tax. If announced as a percentage, multiply by the 10.000 ₫ par value: a 15% dividend is 1.500 ₫.',
    },
  },
);

/** Ví dụ WF-08 dùng lại cho `example` và `tests` của cả nhóm. */
const WF08 = { quantity: 1_000, months: 5, buyPrice: 92_000, sellPrice: 97_000 } as const;

/** Câu dưới ô Khối lượng khi ô bằng 0 (18/11/2026), chung cho Giá hoà vốn và ROI ròng. */
const KHOI_LUONG_DUONG = { vi: 'Khối lượng lớn hơn 0.', en: 'Quantity must be greater than 0.' };

/*
 * ── 1. Phí giao dịch mua ───────────────────────────────────────────────────────────────
 */

export const PHI_GIAO_DICH_MUA: FormulaModule = {
  spec: {
    id: 'phi-giao-dich-mua',
    categoryId: 'fees-tax',
    name: { vi: 'Phí giao dịch mua', en: 'Brokerage fee on a buy order' },
    description: {
      vi: 'Phí công ty chứng khoán thu khi lệnh mua khớp.',
      en: 'The fee the broker charges when a buy order is matched.',
    },
    latex: 'F_{mua} = Q \\times P_{mua} \\times r_{mua}',
    expression: {
      vi: 'Phí mua = Khối lượng × Giá mua × Tỷ lệ phí mua',
      en: 'Buy fee = Quantity × Buy price × Buy fee rate',
    },
    /*
     * `{fee.brokerage.buy}` là KHOÁ hằng số chứ không phải một ô nhập: màn tra nó theo biểu phí
     * đang chọn rồi đặt tỷ số (0,15% → 0,0015) vào hình. Bảy mẫu của nhóm này đều viết theo lối ấy,
     * và tuyệt đối không mẫu nào được chép con số 0,15 vào — lý do ở `FormulaSpec.substitution`.
     */
    substitution: '{quantity} × {buyPrice} × {fee.brokerage.buy}',
    symbols: [
      {
        latex: 'F_{mua}',
        meaning: { vi: 'phí giao dịch mua, ₫', en: 'brokerage fee on the buy order, ₫' },
      },
      {
        latex: 'Q',
        meaning: { vi: 'khối lượng cổ phiếu mua, CP', en: 'quantity of shares bought' },
      },
      {
        latex: 'P_{mua}',
        meaning: { vi: 'giá mua một cổ phiếu, ₫', en: 'buy price per share, ₫' },
      },
      {
        latex: 'r_{mua}',
        meaning: {
          vi: 'tỷ lệ phí môi giới lệnh mua, trên giá trị lệnh, dạng thập phân, 1% là 0,01',
          en: 'brokerage fee rate for a buy order, on the order value, as a decimal, 1% is 0.01',
        },
      },
    ],
    // Đường quét là đoạn thẳng qua gốc — lý do đầy đủ ở docblock đầu file.
    chartType: 'none',
    level: 'basic',
    tags: ['phi mua', 'phi moi gioi', 'phi giao dich'],
    resultUnit: '₫',
    variables: [withSymbol(quantity, 'Q'), withSymbol(buyPrice, 'Pmua')],
    explanation: {
      meaning: {
        vi: 'Số tiền công ty chứng khoán thu trên giá trị lệnh mua đã khớp.',
        en: 'The amount the broker collects on the value of a matched buy order.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn sắp đặt lệnh mua và muốn biết ngoài tiền cổ phiếu, công ty chứng khoán sẽ trừ thêm bao nhiêu tiền phí khỏi tài khoản của bạn.',
        en: 'Use it when you are about to place a buy order and want to know how much the broker will take from your account in fees on top of the cost of the shares.',
      },
      howToRead: {
        vi: 'So với tiền mua cổ phiếu của cả lệnh: con số này bị trừ thêm ngoài số tiền ấy, nên giá vốn thật của mỗi cổ phiếu cao hơn giá khớp đúng bằng con số này chia cho khối lượng mua.',
        en: 'Compared with the cost of the shares in the whole order: this amount is charged on top of that cost, so your true cost per share sits above the matched price by exactly this figure divided by the number of shares bought.',
      },
      commonMistakes: {
        vi: 'Tưởng phí đã nằm trong giá khớp lệnh - phí được trừ riêng khỏi tiền trong tài khoản. Và vì phí tính trên giá trị giao dịch chứ không trên khoản lãi, mua rồi bán ngay vẫn mất phí.',
        en: 'Assuming the fee is already baked into the matched price - it is deducted separately from the account balance. And because the fee is charged on the transaction value rather than on any profit, even an immediate buy-and-sell still incurs it.',
      },
    },
    example: {
      title: {
        vi: 'FPT: mua 1.000 CP giá 62.900 ₫ phiên 24/07/2026',
        en: 'FPT: buying 1,000 shares at 62,900 ₫ at the 2026-07-24 close',
      },
      inputs: { quantity: 1_000, buyPrice: 62_900 },
      expected: 94_350,
      note: {
        vi: 'So với 62.900.000 ₫ tiền mua 1.000 cổ phiếu FPT: phí 94.350 ₫ bị trừ thêm ngoài số tiền ấy, nên giá vốn thật của mỗi cổ phiếu là 62.994,35 ₫ chứ không phải giá khớp 62.900 ₫. Con số tính theo mức phí 0,15% của SSI, nếu công ty chứng khoán của bạn thu mức khác thì lấy 62.900.000 ₫ nhân với mức ấy.',
        en: 'Compared with the 62,900,000 ₫ paid for 1,000 FPT shares: the 94,350 ₫ fee is charged on top of that amount, so each share really costs 62,994.35 ₫, not the 62,900 ₫ matched price. The figure uses SSI’s 0.15% fee rate, and if your broker charges a different rate, multiply 62,900,000 ₫ by that rate instead.',
      },
      source: {
        vi: 'Biểu phí giao dịch trực tuyến SSI; giá FPT (mã FPT) phiên 24/07/2026.',
        en: 'SSI’s online trading fee schedule; FPT (ticker FPT) price at the 2026-07-24 close.',
      },
    },
    tests: [
      {
        name: 'ví dụ WF-08',
        inputs: { quantity: WF08.quantity, buyPrice: WF08.buyPrice },
        expected: 138_000,
      },
      {
        name: 'không mua gì thì không mất phí',
        inputs: { quantity: 0, buyPrice: 92_000 },
        expected: 0,
      },
    ],
    usesConstants: ['fee.brokerage.buy'],
    source: [SOURCE_FEE_CIRCULAR],
  },
  calc: (v, ctx) => {
    const rate = rateOf(ctx, 'fee.brokerage.buy');
    if (rate === null)
      return missingConstant('₫', { vi: 'phí môi giới lệnh mua', en: 'buy order brokerage fee' });
    return ok(v('quantity') * v('buyPrice') * rate, '₫');
  },
};

/*
 * ── 2. Phí giao dịch bán ───────────────────────────────────────────────────────────────
 */

export const PHI_GIAO_DICH_BAN: FormulaModule = {
  spec: {
    id: 'phi-giao-dich-ban',
    categoryId: 'fees-tax',
    name: { vi: 'Phí giao dịch bán', en: 'Brokerage fee on a sell order' },
    description: {
      vi: 'Phí công ty chứng khoán thu khi lệnh bán khớp.',
      en: 'The fee the broker charges when a sell order is matched.',
    },
    latex: 'F_{ban} = Q \\times P_{ban} \\times r_{ban}',
    expression: {
      vi: 'Phí bán = Khối lượng × Giá bán × Tỷ lệ phí bán',
      en: 'Sell fee = Quantity × Sell price × Sell fee rate',
    },
    substitution: '{quantity} × {sellPrice} × {fee.brokerage.sell}',
    symbols: [
      {
        latex: 'F_{ban}',
        meaning: { vi: 'phí giao dịch bán, ₫', en: 'brokerage fee on the sell order, ₫' },
      },
      { latex: 'Q', meaning: { vi: 'khối lượng cổ phiếu bán, CP', en: 'quantity of shares sold' } },
      {
        latex: 'P_{ban}',
        meaning: { vi: 'giá bán một cổ phiếu, ₫', en: 'sell price per share, ₫' },
      },
      {
        latex: 'r_{ban}',
        meaning: {
          vi: 'tỷ lệ phí môi giới lệnh bán, trên giá trị lệnh, dạng thập phân, 1% là 0,01',
          en: 'brokerage fee rate for a sell order, on the order value, as a decimal, 1% is 0.01',
        },
      },
    ],
    // Đường quét là đoạn thẳng qua gốc — lý do đầy đủ ở docblock đầu file.
    chartType: 'none',
    level: 'basic',
    tags: ['phi ban', 'phi moi gioi', 'phi giao dich'],
    resultUnit: '₫',
    variables: [withSymbol(quantity, 'Q'), withSymbol(sellPrice, 'Pban')],
    explanation: {
      meaning: {
        vi: 'Số tiền công ty chứng khoán thu trên giá trị lệnh bán đã khớp.',
        en: 'The amount the broker collects on the value of a matched sell order.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn sắp đặt lệnh bán một lô cổ phiếu và muốn biết công ty chứng khoán sẽ giữ lại bao nhiêu tiền phí trên số tiền bán ra.',
        en: 'Use it when you are about to place a sell order for a block of shares and want to know how much of the proceeds the broker will keep as its fee.',
      },
      howToRead: {
        vi: 'So với khoản chênh giữa tiền bán và tiền mua của cả lô: phí bán nhỏ hơn khoản ấy thì lần bán vẫn còn lãi trước thuế và các phí khác, lớn hơn thì lần bán này đã lỗ ngay cả trước khi tính thuế.',
        en: 'Compared with the gap between sale proceeds and purchase cost for the whole lot: a sell fee smaller than that gap leaves the sale in profit before tax and other fees, a larger one means the sale is already a loss before tax is even counted.',
      },
      commonMistakes: {
        vi: 'Chỉ trừ phí mua mà quên phí bán khi ước tính lãi.',
        en: 'Deducting only the buy fee and forgetting the sell fee when estimating profit.',
      },
    },
    example: {
      title: {
        vi: 'FPT: bán 1.000 CP giá 72.700 ₫ phiên 11/09/2026',
        en: 'FPT: selling 1,000 shares at 72,700 ₫ at the 2026-09-11 close',
      },
      inputs: { quantity: 1_000, sellPrice: 72_700 },
      expected: 109_050,
      note: {
        vi: 'So với 72.700.000 ₫ tiền bán 1.000 cổ phiếu FPT: phí 109.050 ₫ bị trừ ngay khỏi số tiền ấy, tức 109,05 ₫ trên mỗi cổ phiếu bán ra. Đây mới là phí của lệnh bán, nếu lô này mua vào ở 62.900 ₫ thì còn 94.350 ₫ phí mua, nên riêng phí môi giới cả vòng mua bán là 203.400 ₫.',
        en: 'Compared with the 72,700,000 ₫ received for 1,000 FPT shares: the 109,050 ₫ fee comes straight out of that amount, which is 109.05 ₫ on every share sold. This is only the sell order’s fee, and if the lot was bought at 62,900 ₫, the buy fee adds 94,350 ₫, making brokerage alone 203,400 ₫ for the round trip.',
      },
      source: {
        vi: 'Biểu phí giao dịch trực tuyến SSI; giá FPT (mã FPT) phiên 11/09/2026.',
        en: 'SSI’s online trading fee schedule; FPT (ticker FPT) price at the 2026-09-11 close.',
      },
    },
    tests: [
      {
        name: 'ví dụ WF-08',
        inputs: { quantity: WF08.quantity, sellPrice: WF08.sellPrice },
        expected: 145_500,
      },
    ],
    usesConstants: ['fee.brokerage.sell'],
    source: [SOURCE_FEE_CIRCULAR],
  },
  calc: (v, ctx) => {
    const rate = rateOf(ctx, 'fee.brokerage.sell');
    if (rate === null)
      return missingConstant('₫', { vi: 'phí môi giới lệnh bán', en: 'sell order brokerage fee' });
    return ok(v('quantity') * v('sellPrice') * rate, '₫');
  },
};

/*
 * ── 3. Thuế chuyển nhượng chứng khoán ──────────────────────────────────────────────────
 */

export const THUE_CHUYEN_NHUONG: FormulaModule = {
  spec: {
    id: 'thue-chuyen-nhuong',
    categoryId: 'fees-tax',
    name: { vi: 'Thuế chuyển nhượng chứng khoán', en: 'Securities transfer tax' },
    description: {
      vi: 'Thuế thu nhập cá nhân tính trên giá trị bán, thu cả khi giao dịch lỗ.',
      en: 'Personal income tax charged on the sale value, collected even on a loss-making trade.',
    },
    latex: 'T = Q \\times P_{ban} \\times r_{thue}',
    expression: {
      vi: 'Thuế = Khối lượng × Giá bán × Thuế suất chuyển nhượng',
      en: 'Tax = Quantity × Sell price × Transfer tax rate',
    },
    substitution: '{quantity} × {sellPrice} × {tax.transfer.sell}',
    symbols: [
      {
        latex: 'T',
        meaning: { vi: 'thuế chuyển nhượng chứng khoán, ₫', en: 'securities transfer tax, ₫' },
      },
      { latex: 'Q', meaning: { vi: 'khối lượng cổ phiếu bán, CP', en: 'quantity of shares sold' } },
      {
        latex: 'P_{ban}',
        meaning: { vi: 'giá bán một cổ phiếu, ₫', en: 'sell price per share, ₫' },
      },
      {
        latex: 'r_{thue}',
        meaning: {
          vi: 'thuế suất chuyển nhượng, trên giá trị bán chứ không trên lãi, dạng thập phân, 1% là 0,01',
          en: 'transfer tax rate on the sale value rather than the gain, as a decimal, 1% is 0.01',
        },
      },
    ],
    // Đường quét là đoạn thẳng qua gốc — lý do đầy đủ ở docblock đầu file.
    chartType: 'none',
    level: 'basic',
    tags: ['thue', 'thue cnck', 'chuyen nhuong'],
    resultUnit: '₫',
    variables: [withSymbol(quantity, 'Q'), withSymbol(sellPrice, 'Pban')],
    explanation: {
      meaning: {
        vi: 'Khoản thuế Nhà nước thu khi bán chứng khoán, tính trên giá trị bán.',
        en: 'The tax the state collects when securities are sold, charged on the sale value.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn sắp bán cổ phiếu, kể cả bán cắt lỗ, và muốn biết Nhà nước sẽ khấu trừ bao nhiêu tiền thuế trên số tiền bán trước khi tiền về tài khoản.',
        en: 'Use it when you are about to sell shares, even at a loss, and want to know how much tax the state will withhold from the sale proceeds before the money reaches your account.',
      },
      howToRead: {
        vi: 'So với tiền bán của cả lô: số tiền về tài khoản sẽ ít hơn tiền bán đúng bằng con số này cộng với phí bán, vì cả hai bị trừ trước khi tiền về.',
        en: 'Compared with the sale proceeds for the whole lot: the money reaching your account will be lower than the proceeds by exactly this amount plus the sell fee, since both are taken out before the money arrives.',
      },
      commonMistakes: {
        vi: 'Tưởng lỗ thì được miễn thuế. Cách tính hiện hành thu theo giá trị bán, không theo lãi.',
        en: 'Assuming a loss means the tax is waived. The current rule charges it on the sale value, not on profit.',
      },
    },
    example: {
      title: {
        vi: 'FPT: thuế trên lệnh bán 1.000 CP giá 72.700 ₫ phiên 11/09/2026',
        en: 'FPT: tax on a sale of 1,000 shares at 72,700 ₫, 2026-09-11 close',
      },
      inputs: { quantity: 1_000, sellPrice: 72_700 },
      expected: 72_700,
      note: {
        vi: 'So với 72.700.000 ₫ tiền bán 1.000 cổ phiếu FPT: thuế 72.700 ₫ chỉ bằng 0,1% số tiền ấy, nhưng cộng với 109.050 ₫ phí bán thì tiền thật về tài khoản còn 72.518.250 ₫. Khoản thuế này không phụ thuộc lô lãi hay lỗ vì tính trên tiền bán, nên kể cả khi bán lỗ cả lô ở 55.000 ₫ thì vẫn nộp 55.000 ₫.',
        en: 'Compared with the 72,700,000 ₫ received for 1,000 FPT shares: the 72,700 ₫ tax is just 0.1% of it, but together with the 109,050 ₫ sell fee the cash that actually reaches the account is 72,518,250 ₫. The tax ignores whether the lot made a profit or a loss, since it is charged on the sale value, so even selling the whole lot at a loss at 55,000 ₫ would still cost 55,000 ₫ in tax.',
      },
      source: {
        vi: 'Luật Thuế thu nhập cá nhân 109/2025/QH15, Điều 13 khoản 2, hiệu lực 01/07/2026; giá FPT (mã FPT) phiên 11/09/2026.',
        en: 'Personal Income Tax Law 109/2025/QH15, Article 13 clause 2, in force 2026-07-01; FPT (ticker FPT) price at the 2026-09-11 close.',
      },
    },
    tests: [
      {
        name: 'ví dụ WF-08',
        inputs: { quantity: WF08.quantity, sellPrice: WF08.sellPrice },
        expected: 97_000,
      },
    ],
    usesConstants: ['tax.transfer.sell'],
    source: [SOURCE_PIT_LAW],
  },
  calc: (v, ctx) => {
    const rate = rateOf(ctx, 'tax.transfer.sell');
    if (rate === null)
      return missingConstant('₫', {
        vi: 'thuế chuyển nhượng chứng khoán',
        en: 'securities transfer tax',
      });
    return ok(v('quantity') * v('sellPrice') * rate, '₫');
  },
};

/*
 * ── 4. Thuế cổ tức tiền mặt ────────────────────────────────────────────────────────────
 */

export const THUE_CO_TUC: FormulaModule = {
  spec: {
    id: 'thue-co-tuc',
    categoryId: 'fees-tax',
    name: { vi: 'Thuế cổ tức tiền mặt', en: 'Cash dividend tax' },
    description: {
      vi: 'Thuế khấu trừ trên cổ tức tiền mặt trước khi tiền về tài khoản.',
      en: 'The tax withheld on a cash dividend before the money reaches the account.',
    },
    latex: 'T_{ct} = Q \\times D \\times r_{ct}',
    expression: {
      vi: 'Thuế cổ tức = Khối lượng × Cổ tức mỗi cổ phiếu × Thuế suất cổ tức',
      en: 'Dividend tax = Quantity × Dividend per share × Dividend tax rate',
    },
    substitution: '{quantity} × {dividendPerShare} × {tax.dividend.cash}',
    symbols: [
      { latex: 'T_{ct}', meaning: { vi: 'thuế cổ tức tiền mặt, ₫', en: 'cash dividend tax, ₫' } },
      {
        latex: 'Q',
        meaning: {
          vi: 'khối lượng cổ phiếu nhận cổ tức, CP',
          en: 'quantity of shares receiving the dividend',
        },
      },
      {
        latex: 'D',
        meaning: {
          vi: 'cổ tức tiền mặt trên mỗi cổ phiếu, trước thuế, ₫/CP',
          en: 'cash dividend per share, before tax, ₫/share',
        },
      },
      {
        latex: 'r_{ct}',
        meaning: {
          vi: 'thuế suất cổ tức tiền mặt, trên số cổ tức công bố, dạng thập phân, 1% là 0,01',
          en: 'cash dividend tax rate on the announced dividend, as a decimal, 1% is 0.01',
        },
      },
    ],
    // Đường quét là đoạn thẳng qua gốc — lý do đầy đủ ở docblock đầu file.
    chartType: 'none',
    level: 'basic',
    tags: ['thue co tuc', 'co tuc', 'dividend'],
    resultUnit: '₫',
    variables: [withSymbol(quantity, 'Q'), withSymbol(dividendPerShare, 'D')],
    explanation: {
      meaning: {
        vi: 'Phần cổ tức bị khấu trừ thuế trước khi chuyển về tài khoản nhà đầu tư.',
        en: 'The portion of the dividend withheld as tax before it is transferred to the investor’s account.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đang giữ một cổ phiếu vừa báo chia cổ tức tiền mặt và muốn biết sẽ bị trừ bao nhiêu tiền thuế trước khi cổ tức về tài khoản.',
        en: 'Use it when you hold a stock that has just announced a cash dividend and want to know how much tax will be taken out before the dividend reaches your account.',
      },
      howToRead: {
        vi: 'So với tổng cổ tức công bố cho số cổ phiếu bạn đang giữ: cổ tức thật sự về tài khoản bằng tổng ấy trừ đi con số này.',
        en: 'Compared with the total dividend announced for the shares you hold: the dividend that actually reaches your account is that total minus this figure.',
      },
      commonMistakes: {
        vi: 'Lấy nguyên mức cổ tức công bố để tính tỷ suất cổ tức thực nhận, thành ra cao hơn thực tế.',
        en: 'Using the announced dividend amount as-is to compute the actual dividend yield, which overstates it.',
      },
    },
    example: {
      title: {
        vi: 'FPT: 1.000 CP, cổ tức tiền mặt 1.000 ₫/CP chốt quyền 02/12/2025',
        en: 'FPT: 1,000 shares, a 1,000 ₫/share cash dividend with a 2025-12-02 record date',
      },
      inputs: { quantity: 1_000, dividendPerShare: 1_000 },
      expected: 50_000,
      note: {
        vi: 'So với 1.000.000 ₫ cổ tức công bố cho 1.000 cổ phiếu FPT: thuế 50.000 ₫, tức 5%, bị giữ lại, nên tiền thật về tài khoản là 950.000 ₫. Doanh nghiệp trả cổ tức đã trừ sẵn khoản này trước khi chuyển tiền, nên bạn không phải tự kê khai hay nộp thêm.',
        en: 'Compared with the 1,000,000 ₫ dividend announced for 1,000 FPT shares: 50,000 ₫, or 5%, is withheld as tax, so the cash that actually reaches the account is 950,000 ₫. The paying company deducts it before transferring the money, so there is nothing for you to declare or pay separately.',
      },
      source: {
        vi: 'Cổ tức tiền mặt CTCP FPT (mã FPT) đợt chốt quyền 02/12/2025; thuế suất theo Luật Thuế thu nhập cá nhân 109/2025/QH15, Điều 12.',
        en: 'FPT Corp’s (ticker FPT) cash dividend with a 2025-12-02 record date; rate per Personal Income Tax Law 109/2025/QH15, Article 12.',
      },
    },
    note: {
      vi: 'Áp dụng cho cổ tức tiền mặt của cổ phiếu. Lợi tức chia từ quỹ đầu tư chứng khoán hoặc quỹ bất động sản có mức riêng, không tính bằng công thức này.',
      en: 'This covers cash dividends on stocks. Distributions from securities investment funds or real estate funds are taxed at their own rate and are not computed by this formula.',
    },
    tests: [
      {
        name: 'cổ tức 2.000 ₫/CP trên 1.000 CP',
        inputs: { quantity: 1_000, dividendPerShare: 2_000 },
        expected: 100_000,
      },
      {
        name: 'không chia cổ tức thì không có thuế',
        inputs: { quantity: 1_000, dividendPerShare: 0 },
        expected: 0,
      },
    ],
    usesConstants: ['tax.dividend.cash'],
    source: [SOURCE_PIT_LAW],
  },
  calc: (v, ctx) => {
    const rate = rateOf(ctx, 'tax.dividend.cash');
    if (rate === null)
      return missingConstant('₫', { vi: 'thuế cổ tức tiền mặt', en: 'cash dividend tax' });
    return ok(v('quantity') * v('dividendPerShare') * rate, '₫');
  },
};

/*
 * ── 5. Phí lưu ký ──────────────────────────────────────────────────────────────────────
 */

export const PHI_LUU_KY: FormulaModule = {
  spec: {
    id: 'phi-luu-ky',
    categoryId: 'fees-tax',
    name: { vi: 'Phí lưu ký', en: 'Custody fee' },
    description: {
      vi: 'Phí giữ hộ cổ phiếu, tính theo số cổ phiếu và số tháng nắm giữ.',
      en: 'The fee for holding shares in custody, charged by share count and months held.',
    },
    latex: 'F_{lk} = Q \\times M \\times c',
    expression: {
      vi: 'Phí lưu ký = Khối lượng × Số tháng nắm giữ × Mức phí mỗi cổ phiếu mỗi tháng',
      en: 'Custody fee = Quantity × Holding period × Fee per share per month',
    },
    // Phí lưu ký tính bằng ₫/CP/tháng chứ không phải %, nên vào hình nguyên trị số (0,27).
    substitution: '{quantity} × {months} × {fee.custody}',
    symbols: [
      {
        latex: 'F_{lk}',
        meaning: {
          vi: 'phí lưu ký cho cả kỳ nắm giữ, ₫',
          en: 'custody fee for the whole holding period, ₫',
        },
      },
      {
        latex: 'Q',
        meaning: { vi: 'khối lượng cổ phiếu nắm giữ, CP', en: 'quantity of shares held' },
      },
      { latex: 'M', meaning: { vi: 'thời gian nắm giữ, tháng', en: 'holding period, months' } },
      {
        latex: 'c',
        meaning: {
          vi: 'mức phí lưu ký mỗi cổ phiếu mỗi tháng theo biểu phí, ₫/CP/tháng',
          en: 'custody fee per share per month from the schedule, ₫/share/month',
        },
      },
    ],
    // Đường quét là đoạn thẳng qua gốc — lý do đầy đủ ở docblock đầu file.
    chartType: 'none',
    level: 'basic',
    tags: ['phi luu ky', 'vsd', 'custody', 'depository fee'],
    resultUnit: '₫',
    variables: [withSymbol(quantity, 'Q'), withSymbol(months, 'M')],
    explanation: {
      meaning: {
        vi: 'Khoản phí nhỏ thu hằng tháng cho việc lưu giữ cổ phiếu trên tài khoản.',
        en: 'A small fee charged monthly for holding shares in the account.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn định giữ một lô cổ phiếu nhiều tháng hay nhiều năm và muốn biết tiền phí giữ hộ cổ phiếu cộng dồn cả quãng đó là bao nhiêu.',
        en: 'Use it when you plan to hold a block of shares for many months or years and want to know how much the fee for keeping them in custody adds up to over that whole stretch.',
      },
      howToRead: {
        vi: 'So với phí mua bạn đã trả cho cùng lô: nhỏ hơn nghĩa là tiền giữ hộ vẫn chỉ là khoản phụ trong chi phí của lô, lớn hơn nghĩa là riêng tiền giữ hộ đã tốn hơn cả lúc mua vào. Đây là tổng cho cả thời gian nắm giữ, không phải phí mỗi tháng.',
        en: 'Compared with the buy fee you paid on the same lot: smaller means keeping the shares is still a minor part of what the lot has cost you, larger means keeping them has already cost more than buying them did. This is the total for the whole holding period, not a monthly fee.',
      },
      commonMistakes: {
        vi: 'Bỏ hẳn phí lưu ký khỏi giá hoà vốn vì thấy nó nhỏ. Khoản này đã bị trừ khỏi tài khoản trước khi bạn bán, nên không cộng vào thì giá hoà vốn tính ra thấp hơn thực tế.',
        en: 'Dropping the custody fee out of the break-even price because it looks small. It has already left the account before you sell, so leaving it out makes the break-even price come out lower than it really is.',
      },
    },
    example: {
      title: {
        vi: 'FPT: 1.000 CP nằm trong tài khoản 49 ngày (1,61 tháng), 24/07 đến 11/09/2026',
        en: 'FPT: 1,000 shares sitting in the account for 49 days (1.61 months), 2026-07-24 to 2026-09-11',
      },
      inputs: { quantity: 1_000, months: 1.61 },
      expected: 434.7,
      note: {
        vi: 'So với 94.350 ₫ phí mua lô 1.000 cổ phiếu FPT này ở giá 62.900 ₫: phí lưu ký 434,7 ₫ chỉ bằng 0,46% phí mua, một khoản rất nhỏ trong chi phí của lô. Biểu phí tính theo tháng nên 49 ngày được quy ra 1,61 tháng, lấy 12 tháng bằng 365 ngày, và ô Thời gian nắm giữ nhận số lẻ như vậy.',
        en: 'Compared with the 94,350 ₫ buy fee on this lot of 1,000 FPT shares at 62,900 ₫: the 434.7 ₫ custody fee is only 0.46% of it, a very small part of the lot’s costs. The schedule charges by the month, so the 49 days are converted to 1.61 months, taking 12 months as 365 days, and the Holding period field accepts a fraction like that.',
      },
      source: {
        vi: 'Quyết định 1541/QĐ-BTC về giá dịch vụ lưu ký, hiệu lực 07/05/2025; thời gian nắm giữ 24/07 đến 11/09/2026.',
        en: 'Decision 1541/QD-BTC on custody service pricing, in force 2025-05-07; holding period 2026-07-24 to 2026-09-11.',
      },
    },
    tests: [
      {
        name: 'ví dụ WF-08',
        inputs: { quantity: WF08.quantity, months: WF08.months },
        expected: 1_350,
      },
      {
        name: 'giữ trọn một tháng thì tính đúng một tháng phí',
        inputs: { quantity: 1_000, months: 1 },
        expected: 270,
      },
    ],
    usesConstants: ['fee.custody'],
    source: [SOURCE_VSD],
  },
  calc: (v, ctx) => {
    const constant = constantOf(ctx, 'fee.custody');
    if (constant === undefined)
      return missingConstant('₫', { vi: 'phí lưu ký', en: 'custody fee' });
    return ok(v('quantity') * v('months') * constant.value, '₫');
  },
};

/*
 * ── 6. Giá hoà vốn thực ────────────────────────────────────────────────────────────────
 */

export const GIA_HOA_VON: FormulaModule = {
  spec: {
    id: 'gia-hoa-von',
    categoryId: 'fees-tax',
    name: { vi: 'Giá hoà vốn thực', en: 'True break-even price' },
    description: {
      vi: 'Giá bán tối thiểu để không lỗ sau khi trừ hết phí và thuế.',
      en: 'The minimum sell price to avoid a loss after all fees and taxes.',
    },
    latex: 'P_{hv} = \\frac{Q \\cdot P_{mua} + F_{mua} + F_{lk}}{Q\\,(1 - r_{ban} - r_{thue})}',
    expression: {
      // "Tiền mua" từng đứng ở chỗ `Khối lượng × Giá mua` bây giờ — một danh từ tự nghĩ ra, không
      // có hàng nào trong bảng ký hiệu bên phải, nên người đọc không nối được nó với `Q · P_mua`
      // của hình. Chủ dự án khoanh đúng hai ô ấy: "Q.P mua bên trên ký hiệu ra sao thì bên dưới
      // giải thích y nguyên. tôi có cần bạn ăn bớt vậy đâu?" (06/10/2026). Hai công thức anh em
      // `roi-rong` và `loi-nhuan-rong` gộp cũng gộp cụm, nhưng chúng KHAI cụm ấy thành một hàng
      // bảng ký hiệu, nên trang có gọi tên; `gia-hoa-von` thì không, và đó là chỗ khác nhau.
      vi: 'Giá hoà vốn = (Khối lượng × Giá mua + Phí mua + Phí lưu ký) ÷ [Khối lượng × (1 − Tỷ lệ phí bán − Thuế suất bán)]',
      en: 'Break-even price = (Quantity × Buy price + Buy fee + Custody fee) ÷ [Quantity × (1 − Sell fee rate − Transfer tax rate)]',
    },
    /*
     * Hình viết `F_mua` và `F_lk` thành hai KÝ HIỆU, nên dải thay số đặt vào đó hai con số đã tính
     * (thay số ở mức ký hiệu, không khai triển — luật 05/10/2026), còn `r_ban` và `r_thue` thì hình
     * vẽ thẳng nên lấy thẳng từ biểu phí.
     */
    substitutionDerived: {
      fMua: '{quantity} × {buyPrice} × {fee.brokerage.buy}',
      fLk: '{quantity} × {months} × {fee.custody}',
    },
    substitution:
      '({quantity} × {buyPrice} + {fMua} + {fLk}) ÷ ({quantity} × (1 − {fee.brokerage.sell} − {tax.transfer.sell}))',
    symbols: [
      {
        latex: 'P_{hv}',
        meaning: {
          vi: 'giá hoà vốn thực của một cổ phiếu, ₫',
          en: 'true break-even price per share, ₫',
        },
      },
      {
        latex: 'Q',
        meaning: {
          vi: 'khối lượng cổ phiếu mua rồi bán, CP',
          en: 'quantity of shares bought then sold',
        },
      },
      {
        latex: 'P_{mua}',
        meaning: { vi: 'giá mua một cổ phiếu, ₫', en: 'buy price per share, ₫' },
      },
      {
        latex: 'F_{mua}',
        meaning: { vi: 'phí giao dịch mua, ₫', en: 'brokerage fee on the buy order, ₫' },
      },
      {
        latex: 'F_{lk}',
        meaning: {
          vi: 'phí lưu ký cả kỳ, tính theo ô Thời gian nắm giữ, ₫',
          en: 'custody fee for the whole period, from the Holding period field, ₫',
        },
      },
      {
        latex: 'r_{ban}',
        meaning: {
          vi: 'tỷ lệ phí môi giới lệnh bán, trên giá trị bán, dạng thập phân, 1% là 0,01',
          en: 'brokerage fee rate for a sell order, on the sale value, as a decimal, 1% is 0.01',
        },
      },
      {
        latex: 'r_{thue}',
        meaning: {
          vi: 'thuế suất chuyển nhượng, trên giá trị bán, dạng thập phân, 1% là 0,01',
          en: 'transfer tax rate on the sale value, as a decimal, 1% is 0.01',
        },
      },
      {
        latex: '1 - r_{ban} - r_{thue}',
        meaning: {
          vi: 'phần thực còn lại của mỗi 1 ₫ bán ra sau khi trừ phí bán và thuế',
          en: 'the share of each 1 ₫ of sale proceeds left after the sell fee and transfer tax',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    isFeatured: true,
    tags: ['gia hoa von', 'hoa von', 'break even'],
    resultUnit: '₫',
    variables: [withSymbol(quantity, 'Q'), months, withSymbol(buyPrice, 'Pmua')],
    explanation: {
      meaning: {
        vi: 'Mức giá bán mà tại đó tiền thu về vừa đúng bằng tiền đã bỏ ra, không lãi không lỗ.',
        en: 'The sell price at which the proceeds exactly equal the money put in - no profit, no loss.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đang cầm một cổ phiếu, giá vừa nhích qua giá mua một chút, và muốn biết phải bán ở giá nào thì tiền về mới bù đủ tiền mua cùng mọi khoản phí và thuế.',
        en: 'Use it when you are holding a stock, the price has just crept a little above what you paid, and you want to know what sell price brings back enough to cover your purchase plus every fee and tax.',
      },
      howToRead: {
        vi: 'So với giá thị trường hiện tại của mã: giá thị trường cao hơn con số này thì bán lúc này là có lãi sau mọi khoản phí và thuế, thấp hơn thì bán lúc này vẫn lỗ.',
        en: "Compared with the stock's current market price: if the market price is higher, selling now leaves a profit after every fee and tax, and if it is lower, selling now is still a loss.",
      },
      commonMistakes: {
        vi: 'Lấy đúng giá mua làm mốc hoà vốn. Bán bằng giá mua là đã lỗ đúng bằng tổng chi phí.',
        en: 'Treating the buy price itself as the break-even mark. Selling at the buy price is already a loss equal to the total costs.',
      },
    },
    example: {
      title: {
        vi: 'FPT: mua 1.000 CP giá 62.900 ₫ ngày 24/07/2026, giữ 49 ngày (1,61 tháng)',
        en: 'FPT: buy 1,000 shares at 62,900 ₫ on 2026-07-24 and hold for 49 days (1.61 months)',
      },
      inputs: { quantity: 1_000, months: 1.61, buyPrice: 62_900 },
      expected: 63_152.67,
      note: {
        vi: 'So với giá mua 62.900 ₫: phải bán được từ 63.152,67 ₫ mỗi cổ phiếu mới hoà vốn, cao hơn giá mua 252,67 ₫, tức 0,4%, để bù phí mua, phí bán, thuế bán và phí lưu ký. Nếu bán đúng giá mua thì 1.000 cổ phiếu này vẫn lỗ 252.034,7 ₫ dù giá không hề giảm.',
        en: 'Compared with the 62,900 ₫ buy price: each share has to sell for at least 63,152.67 ₫ to break even, 252.67 ₫ or 0.4% higher, to cover the buy fee, sell fee, transfer tax and custody fee. Selling at exactly the buy price would still lose 252,034.7 ₫ on these 1,000 shares even though the price never fell.',
      },
      source: {
        vi: 'Biểu phí giao dịch trực tuyến SSI; giá mua FPT (mã FPT) phiên 24/07/2026.',
        en: 'SSI’s online trading fee schedule; FPT (ticker FPT) buy price at the 2026-07-24 close.',
      },
    },
    tests: [
      {
        name: 'ví dụ WF-08',
        inputs: { quantity: WF08.quantity, months: WF08.months, buyPrice: WF08.buyPrice },
        expected: 92_370.28,
      },
      {
        name: 'không có cổ phiếu nào thì không có giá hoà vốn',
        inputs: { quantity: 0, months: 5, buyPrice: 92_000 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
    ],
    usesConstants: ['fee.brokerage.buy', 'fee.brokerage.sell', 'tax.transfer.sell', 'fee.custody'],
    source: [SOURCE_FEE_CIRCULAR, SOURCE_PIT_LAW],
  },
  calc: (v, ctx) => breakEvenPrice(v, ctx),
};

function breakEvenPrice(v: CalcValues, ctx: CalcContext): CalcOutput {
  const q = v('quantity');
  if (q === 0) {
    return {
      value: null,
      unit: '₫',
      warning: atField(
        divideByZero(
          { vi: 'giá hoà vốn', en: 'break-even price' },
          { vi: 'Khối lượng', en: 'Quantity' },
          { vi: 'Nhập số cổ phiếu lớn hơn 0.', en: 'Enter a share quantity greater than 0.' },
        ),
        'quantity',
        KHOI_LUONG_DUONG,
      ),
    };
  }

  const rBuy = rateOf(ctx, 'fee.brokerage.buy');
  const rSell = rateOf(ctx, 'fee.brokerage.sell');
  const rTax = rateOf(ctx, 'tax.transfer.sell');
  const custody = constantOf(ctx, 'fee.custody');
  if (rBuy === null || rSell === null || rTax === null || custody === undefined) {
    return missingConstant('₫', { vi: 'phí và thuế giao dịch', en: 'transaction fees and taxes' });
  }

  const netRatio = 1 - rSell - rTax;
  if (netRatio <= 0) {
    return {
      value: null,
      unit: '₫',
      warning: meaningless(
        {
          vi: 'Tổng phí bán và thuế bán từ 100% trở lên nên không có giá bán nào hoà vốn được.',
          en: 'The sell fee and the transfer tax add up to 100% or more, so no sell price can break even.',
        },
        {
          vi: 'Kiểm tra lại biểu phí đang chọn.',
          en: 'Check the fee schedule currently selected.',
        },
      ),
    };
  }

  const costBasis = q * v('buyPrice') * (1 + rBuy) + q * v('months') * custody.value;
  return ok(costBasis / (q * netRatio), '₫');
}

/*
 * ── 7. Lợi nhuận ròng sau phí & thuế ───────────────────────────────────────────────────
 * Đây là công thức mà màn WF-08 dựng quanh nó.
 */

export const LOI_NHUAN_RONG: FormulaModule = {
  spec: {
    id: 'loi-nhuan-rong',
    categoryId: 'fees-tax',
    name: { vi: 'Lợi nhuận ròng sau phí & thuế', en: 'Net profit after fees and taxes' },
    description: {
      vi: 'Số tiền lãi thực sự còn lại sau khi trừ hết phí giao dịch và thuế.',
      en: 'The actual profit left over after deducting all transaction fees and taxes.',
    },
    latex: 'L_{rong} = Q\\,(P_{ban} - P_{mua}) - (F_{mua} + F_{ban} + T + F_{lk})',
    expression: {
      vi: 'Lợi nhuận ròng = Khối lượng × (Giá bán − Giá mua) − Tổng chi phí',
      en: 'Net profit = Quantity × (Sell price − Buy price) − Total cost',
    },
    substitutionDerived: {
      fMua: '{quantity} × {buyPrice} × {fee.brokerage.buy}',
      fBan: '{quantity} × {sellPrice} × {fee.brokerage.sell}',
      thue: '{quantity} × {sellPrice} × {tax.transfer.sell}',
      fLk: '{quantity} × {months} × {fee.custody}',
    },
    substitution: '{quantity} × ({sellPrice} − {buyPrice}) − ({fMua} + {fBan} + {thue} + {fLk})',
    symbols: [
      {
        latex: 'L_{rong}',
        meaning: {
          vi: 'lợi nhuận ròng sau phí và thuế, ₫',
          en: 'net profit after fees and taxes, ₫',
        },
      },
      {
        latex: 'Q',
        meaning: {
          vi: 'khối lượng cổ phiếu mua rồi bán, CP',
          en: 'quantity of shares bought then sold',
        },
      },
      {
        latex: 'P_{ban}',
        meaning: { vi: 'giá bán một cổ phiếu, ₫', en: 'sell price per share, ₫' },
      },
      {
        latex: 'P_{mua}',
        meaning: { vi: 'giá mua một cổ phiếu, ₫', en: 'buy price per share, ₫' },
      },
      {
        latex: 'F_{mua}',
        meaning: { vi: 'phí giao dịch mua, ₫', en: 'brokerage fee on the buy order, ₫' },
      },
      {
        latex: 'F_{ban}',
        meaning: { vi: 'phí giao dịch bán, ₫', en: 'brokerage fee on the sell order, ₫' },
      },
      {
        latex: 'T',
        meaning: { vi: 'thuế chuyển nhượng khi bán, ₫', en: 'transfer tax on the sale, ₫' },
      },
      {
        latex: 'F_{lk}',
        meaning: {
          vi: 'phí lưu ký cả kỳ, tính theo ô Thời gian nắm giữ, ₫',
          en: 'custody fee for the whole period, from the Holding period field, ₫',
        },
      },
      {
        latex: 'F_{mua} + F_{ban} + T + F_{lk}',
        meaning: {
          vi: 'tổng chi phí của cả vòng mua rồi bán, ₫',
          en: 'total cost of the whole buy-then-sell round trip, ₫',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    isFeatured: true,
    tags: ['loi nhuan rong', 'lai rong', 'phi va thue'],
    /*
     * Hình tròn của lãi gộp: phần về tay và phần phí, thuế ăn mất (22/10/2026). Lãi gộp = lợi nhuận
     * ròng + tổng chi phí, đúng phép trừ của `calc`; "lãi gộp" cũng là chữ thân WF-08 đang in. Lỗ, hoặc
     * lãi chưa đủ bù phí, thì múi ròng âm và mục vắng.
     */
    composition: {
      title: { vi: 'Cơ cấu lãi gộp', en: 'Gross profit breakdown' },
      total: { vi: 'Lãi gộp', en: 'Gross profit' },
      unit: '₫',
      /* "Lợi nhuận ròng (Lrong)" → "Lãi ròng (Lrong)" 26/10/2026: quá 19 ký tự, bị cắt trên thanh ngang. */
      parts: [
        { key: 'netProfit', label: { vi: 'Lãi ròng (Lrong)', en: 'Net profit' } },
        { key: 'totalCost', label: { vi: 'Tổng chi phí', en: 'Total cost' } },
      ],
    },
    resultUnit: '₫',
    variables: [
      withSymbol(quantity, 'Q'),
      months,
      withSymbol(buyPrice, 'Pmua'),
      withSymbol(sellPrice, 'Pban'),
    ],
    explanation: {
      meaning: {
        vi: 'Phần tiền thật sự vào túi sau một vòng mua – bán, đã trừ mọi khoản phải nộp.',
        en: 'The money that actually ends up in your pocket after a buy-sell round trip, net of everything owed.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn vừa bán xong một lô cổ phiếu, hoặc đang nhắm một giá bán, và muốn biết sau mọi khoản phí và thuế mình thực sự lãi hay lỗ bao nhiêu đồng.',
        en: 'Use it when you have just sold a block of shares, or have a target sell price in mind, and want to know how many dong you actually gain or lose after every fee and tax.',
      },
      howToRead: {
        vi: 'So với số tiền lãi bạn nhắm tới cho lần mua bán này: cao hơn nghĩa là đã đạt mục tiêu ngay cả sau mọi khoản phí và thuế, thấp hơn là chưa đạt. Số âm nghĩa là lỗ thật, dù giá bán có thể đang cao hơn giá mua một chút.',
        en: 'Compared with the profit you were aiming for on this round trip: higher means you have hit that target even after every fee and tax, lower means you have not. A negative figure is a real loss, even if the sell price sits slightly above the buy price.',
      },
      commonMistakes: {
        vi: 'Lấy chênh lệch giá nhân khối lượng rồi coi đó là lãi. Với biên lãi mỏng, chi phí có thể nuốt hết.',
        en: 'Taking the price difference times the quantity as the profit. With a thin margin, costs can eat it all.',
      },
    },
    example: {
      title: {
        vi: 'FPT: mua 1.000 CP giá 62.900 ₫ ngày 24/07/2026, bán 72.700 ₫ ngày 11/09/2026',
        en: 'FPT: buy 1,000 shares at 62,900 ₫ on 2026-07-24, sell at 72,700 ₫ on 2026-09-11',
      },
      inputs: { quantity: 1_000, months: 1.61, buyPrice: 62_900, sellPrice: 72_700 },
      expected: 9_523_465.3,
      note: {
        vi: 'So với khoản chênh 9.800.000 ₫ giữa tiền bán và tiền mua: lãi thật về túi là 9.523.465,3 ₫, vì phí và thuế của cả vòng lấy đi 276.534,7 ₫, tức 2,82% khoản chênh. Tỷ lệ ấy nhỏ chỉ vì lần này giá lên mạnh, nếu giá bán chỉ cao hơn giá mua 1% thì phí và thuế sẽ lấy đi 40,32% khoản chênh.',
        en: 'Compared with the 9,800,000 ₫ gap between sale proceeds and purchase cost: the profit that actually lands is 9,523,465.3 ₫, because fees and tax on the round trip take 276,534.7 ₫, or 2.82% of the gap. That share is small only because the price rose strongly this time, and if the sale price were just 1% over the buy price, fees and tax would take 40.32% of the gap.',
      },
      source: {
        vi: 'Biểu phí giao dịch trực tuyến SSI; giá FPT (mã FPT) phiên 24/07/2026 và 11/09/2026.',
        en: 'SSI’s online trading fee schedule; FPT (ticker FPT) prices at the 2026-07-24 and 2026-09-11 closes.',
      },
    },
    tests: [
      { name: 'ví dụ WF-08', inputs: { ...WF08 }, expected: 4_618_150 },
      {
        // 138.000 phí mua + 138.000 phí bán + 92.000 thuế + 1.350 lưu ký = 369.350.
        name: 'bán đúng giá mua thì lỗ đúng bằng tổng chi phí',
        inputs: { quantity: 1_000, months: 5, buyPrice: 92_000, sellPrice: 92_000 },
        expected: -369_350,
      },
    ],
    // Bốn khoá `totalCostOf()` tra tới. Khai thiếu thì khối hằng số trên màn chi tiết không in
    // mức nào, dù con số kết quả tính theo đúng bốn mức ấy — `roi-rong` ngay dưới khai đủ từ đầu.
    usesConstants: ['fee.brokerage.buy', 'fee.brokerage.sell', 'tax.transfer.sell', 'fee.custody'],
    source: [SOURCE_FEE_CIRCULAR, SOURCE_PIT_LAW, SOURCE_VSD],
  },
  calc: (v, ctx) => {
    const costs = totalCostOf(v, ctx);
    if (costs === null)
      return missingConstant('₫', {
        vi: 'phí và thuế giao dịch',
        en: 'transaction fees and taxes',
      });

    const gross = v('quantity') * (v('sellPrice') - v('buyPrice'));
    const net = gross - costs.total;
    return ok(net, '₫', {
      extras: {
        grossProfit: gross,
        totalCost: costs.total,
        costBasis: costs.costBasis,
        /* Kết quả, trả thêm vì hình "Cơ cấu lãi gộp" chỉ đọc ô nhập và `extras`. */
        netProfit: net,
      },
    });
  },
};

/*
 * ── 8. ROI ròng ────────────────────────────────────────────────────────────────────────
 */

export const ROI_RONG: FormulaModule = {
  spec: {
    id: 'roi-rong',
    categoryId: 'fees-tax',
    name: { vi: 'ROI ròng sau phí & thuế', en: 'Net ROI after fees and taxes' },
    description: {
      vi: 'Tỷ suất lợi nhuận thực trên số vốn đã thực sự bỏ ra.',
      en: 'The actual return rate on the capital actually put in.',
    },
    latex: 'ROI_{rong} = \\frac{L_{rong}}{Q \\cdot P_{mua} + F_{mua} + F_{lk}} \\times 100',
    expression: {
      vi: 'ROI ròng = Lợi nhuận ròng ÷ Vốn thực bỏ ra × 100',
      en: 'Net ROI = Net profit ÷ Capital actually deployed × 100',
    },
    /*
     * Chủ dự án mở `roi-rong`, thấy `cagr` có dải thay số còn màn này thì không, và hỏi vì sao
     * (13/10/2026). Hình có ba ký hiệu phải tính trước — `L_rong`, `F_mua`, `F_lk` — nên chúng là
     * ba khoá dẫn xuất. `fBan` và `thue` không có trong hình này (chúng nằm trong `L_rong`, là
     * `F_ban` và `T` của hình `loi-nhuan-rong`), khai ra chỉ để dòng `lRong` đọc được bằng mắt.
     *
     * Giới hạn đã biết và đã nói với chủ dự án trước khi làm: trong dải, ba con số dẫn xuất không
     * mang tên, và hai ô Giá bán, Thời gian nắm giữ không hiện ra vì chúng nằm trong `L_rong` và
     * `F_lk`. Muốn biết từng con số từ đâu thì rê vào ký hiệu ở hình phía trên.
     */
    substitutionDerived: {
      fMua: '{quantity} × {buyPrice} × {fee.brokerage.buy}',
      fBan: '{quantity} × {sellPrice} × {fee.brokerage.sell}',
      thue: '{quantity} × {sellPrice} × {tax.transfer.sell}',
      fLk: '{quantity} × {months} × {fee.custody}',
      lRong: '{quantity} × ({sellPrice} − {buyPrice}) − ({fMua} + {fBan} + {thue} + {fLk})',
    },
    substitution: '{lRong} ÷ ({quantity} × {buyPrice} + {fMua} + {fLk}) × 100',
    symbols: [
      {
        latex: 'ROI_{rong}',
        meaning: { vi: 'ROI ròng sau phí và thuế, %', en: 'net ROI after fees and taxes, %' },
      },
      {
        latex: 'L_{rong}',
        meaning: {
          vi: 'lợi nhuận ròng sau phí và thuế, phụ thuộc cả ô Giá bán, ₫',
          en: 'net profit after fees and taxes, also depends on the Sell price field, ₫',
        },
      },
      {
        latex: 'Q',
        meaning: {
          vi: 'khối lượng cổ phiếu mua rồi bán, CP',
          en: 'quantity of shares bought then sold',
        },
      },
      {
        latex: 'P_{mua}',
        meaning: { vi: 'giá mua một cổ phiếu, ₫', en: 'buy price per share, ₫' },
      },
      {
        latex: 'F_{mua}',
        meaning: { vi: 'phí giao dịch mua, ₫', en: 'brokerage fee on the buy order, ₫' },
      },
      {
        latex: 'F_{lk}',
        meaning: {
          vi: 'phí lưu ký cả kỳ, tính theo ô Thời gian nắm giữ, ₫',
          en: 'custody fee for the whole period, from the Holding period field, ₫',
        },
      },
      {
        latex: 'Q \\cdot P_{mua} + F_{mua} + F_{lk}',
        meaning: {
          vi: 'vốn thực bỏ ra: tiền mua cộng phí mua và phí lưu ký, ₫',
          en: 'capital actually deployed: buy value plus buy fee and custody fee, ₫',
        },
      },
      { latex: '100', meaning: { vi: 'đổi ra phần trăm', en: 'converts to a percentage' } },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['roi rong', 'ty suat loi nhuan', 'hieu qua'],
    resultUnit: '%',
    variables: [withSymbol(quantity, 'Q'), months, withSymbol(buyPrice, 'Pmua'), sellPrice],
    explanation: {
      meaning: {
        vi: 'Sau khi trừ hết phí và thuế, mỗi trăm đồng vốn thật sự bỏ ra mang về bao nhiêu đồng lãi.',
        en: 'After every fee and tax, how many dong of profit each hundred dong of capital actually deployed brings back.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn tổng kết các lần mua rồi bán trong năm và muốn so một lần bỏ ít vốn với một lần bỏ nhiều vốn, xem lần nào tiền bỏ ra sinh lãi tốt hơn sau phí và thuế.',
        en: 'Use it when you review the trades you bought and sold this year and want to compare a small one with a large one to see which put your money to better use after fees and taxes.',
      },
      howToRead: {
        vi: 'So với lãi tiết kiệm tính cho đúng số tháng bạn giữ cổ phiếu, không phải lãi suất cả năm: cao hơn nghĩa là sau mọi khoản phí và thuế lần mua bán này vẫn lời hơn gửi tiền, thấp hơn là gửi tiết kiệm còn lời hơn. Số âm nghĩa là lần này lỗ.',
        en: 'Compared with the savings interest earned over exactly the months you held the shares, not the annual rate: higher means this round trip beat a deposit even after every fee and tax, lower means a deposit would have paid more. A negative figure means this round trip lost money.',
      },
      commonMistakes: {
        vi: 'Chia lãi ròng cho giá trị mua thuần thay vì cho tổng vốn bỏ ra, làm tỷ suất đẹp hơn thực tế.',
        en: 'Dividing net profit by the raw buy value instead of the total capital deployed, which flatters the rate beyond reality.',
      },
    },
    example: {
      title: {
        vi: 'FPT: vòng mua 62.900 ₫ ngày 24/07/2026, bán 72.700 ₫ ngày 11/09/2026',
        en: 'FPT: a round trip bought at 62,900 ₫ on 2026-07-24 and sold at 72,700 ₫ on 2026-09-11',
      },
      inputs: { quantity: 1_000, months: 1.61, buyPrice: 62_900, sellPrice: 72_700 },
      expected: 15.1179,
      note: {
        vi: 'So với mức lãi 15,58% nếu chỉ tính chênh lệch giá mua và giá bán: sau mọi khoản phí và thuế, mỗi 100 ₫ vốn thật bỏ ra còn lãi 15,12 ₫, tức phí và thuế kéo mức lãi xuống 0,46 điểm phần trăm. Đây là lãi của 49 ngày chứ không phải một năm, nên không so thẳng được với lãi suất tiết kiệm theo năm.',
        en: 'Compared with the 15.58% return from the gap between the buy and sell prices alone: after every fee and tax, each 100 ₫ of capital actually put in earns 15.12 ₫, so fees and tax pull the return down by 0.46 percentage points. This is the return over 49 days, not over a year, so it cannot be set directly against an annual savings rate.',
      },
      source: {
        vi: 'Biểu phí giao dịch trực tuyến SSI; giá FPT (mã FPT) phiên 24/07/2026 và 11/09/2026.',
        en: 'SSI’s online trading fee schedule; FPT (ticker FPT) prices at the 2026-07-24 and 2026-09-11 closes.',
      },
    },
    tests: [
      { name: 'ví dụ WF-08', inputs: { ...WF08 }, expected: 5.01, tolerance: 0.01 },
      {
        name: 'chưa bỏ vốn nào thì không có tỷ suất',
        inputs: { quantity: 0, months: 5, buyPrice: 92_000, sellPrice: 97_000 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
    ],
    usesConstants: ['fee.brokerage.buy', 'fee.brokerage.sell', 'tax.transfer.sell', 'fee.custody'],
    source: [SOURCE_FEE_CIRCULAR],
  },
  calc: (v, ctx) => {
    const costs = totalCostOf(v, ctx);
    if (costs === null)
      return missingConstant('%', {
        vi: 'phí và thuế giao dịch',
        en: 'transaction fees and taxes',
      });

    if (costs.costBasis === 0) {
      /*
       * Vốn bỏ ra = Khối lượng × (Giá mua × (1 + phí mua) + Thời gian nắm giữ × phí lưu ký), nên nó
       * bằng 0 vì một trong hai lẽ: khối lượng 0, hoặc phần trong ngoặc bằng 0. Phần ấy bằng 0 khi
       * giá mua 0 và (phí lưu ký dương) thời gian nắm giữ cũng 0; biểu phí nào không thu lưu ký thì
       * chỉ cần giá mua 0. Câu dưới ô nói đúng lẽ đang xảy ra (18/11/2026).
       */
      const custody = constantOf(ctx, 'fee.custody');
      const field =
        v('quantity') === 0
          ? { key: 'quantity', message: KHOI_LUONG_DUONG }
          : custody !== undefined && custody.value > 0
            ? {
                key: 'buyPrice',
                message: {
                  vi: 'Giá mua và Thời gian nắm giữ không được cùng bằng 0.',
                  en: 'Buy price and holding period cannot both be 0.',
                },
              }
            : {
                key: 'buyPrice',
                message: { vi: 'Giá mua lớn hơn 0.', en: 'Buy price must be greater than 0.' },
              };
      return {
        value: null,
        unit: '%',
        warning: atField(
          divideByZero(
            { vi: 'ROI ròng', en: 'Net ROI' },
            { vi: 'Vốn bỏ ra', en: 'Capital deployed' },
            {
              vi: 'Nhập khối lượng và giá mua lớn hơn 0.',
              en: 'Enter a quantity and buy price greater than 0.',
            },
          ),
          field.key,
          field.message,
        ),
      };
    }

    const gross = v('quantity') * (v('sellPrice') - v('buyPrice'));
    const net = gross - costs.total;
    return ok((net / costs.costBasis) * 100, '%', {
      extras: { netProfit: net, costBasis: costs.costBasis },
    });
  },
};

/*
 * ── Bảng bóc tách chi phí — khối chính của WF-08 ───────────────────────────────────────
 */

export interface FeeBreakdownRow {
  key: string;
  /** Nhãn hiện ở cột trái, ví dụ 'Phí giao dịch mua'. */
  label: Bilingual;
  /** Công thức hiện ngay dưới nhãn, ví dụ '0,15% × 92.000.000 ₫' — WF-08 đòi hiện trong dòng. */
  formula: Bilingual;
  /** Số tiền. Là CalcOutput chứ không phải number, để một dòng lỗi không kéo sập cả bảng. */
  output: CalcOutput;
}

export interface FeeBreakdown {
  rows: ReadonlyArray<FeeBreakdownRow>;
  totalCost: CalcOutput;
  grossProfit: CalcOutput;
  netProfit: CalcOutput;
  netRoi: CalcOutput;
  breakEven: CalcOutput;
}

/**
 * Dựng trọn khối kết quả của WF-08 từ một bộ bốn ô nhập.
 *
 * Gom ở tầng Domain chứ không ở component: chuỗi công thức trong dòng phải khớp đúng con số
 * bên cạnh nó, mà việc đó test bằng Node dễ hơn nhiều so với soi DOM.
 */
export function buildFeeBreakdown(
  inputs: Readonly<Record<string, number>>,
  ctx: CalcContext,
): FeeBreakdown {
  const v: CalcValues = (key) => inputs[key] ?? Number.NaN;

  const rBuy = rateOf(ctx, 'fee.brokerage.buy');
  const rSell = rateOf(ctx, 'fee.brokerage.sell');
  const rTax = rateOf(ctx, 'tax.transfer.sell');
  const custody = constantOf(ctx, 'fee.custody');

  const buyValue = v('quantity') * v('buyPrice');
  const sellValue = v('quantity') * v('sellPrice');

  // Đi qua runFormula chứ không gọi thẳng `calc`: nhờ vậy ô để trống ra đúng cảnh báo
  // "Chưa nhập đủ" của WF-15, và chỉ dòng nào thiếu mới hỏng — đúng câu wireframe ghi
  // "Nhập giá bán để xem lợi nhuận ròng. Các ô còn lại đã đủ."
  const custodyFormula: Bilingual =
    custody === undefined
      ? { vi: '-', en: '-' }
      : {
          vi: `${formatNumber(custody.value, { maxDecimals: 2 })} ₫/CP/tháng × ${formatNumber(v('quantity'))} × ${formatNumber(v('months'))}`,
          en: `${formatNumber(custody.value, { maxDecimals: 2 })} ₫/share/month × ${formatNumber(v('quantity'))} × ${formatNumber(v('months'))}`,
        };

  const rows: FeeBreakdownRow[] = [
    {
      key: 'fee.brokerage.buy',
      label: { vi: 'Phí giao dịch mua', en: 'Brokerage fee on a buy order' },
      formula: percentTimes(rBuy, buyValue),
      output: runFormula(PHI_GIAO_DICH_MUA, inputs, ctx),
    },
    {
      key: 'fee.brokerage.sell',
      label: { vi: 'Phí giao dịch bán', en: 'Brokerage fee on a sell order' },
      formula: percentTimes(rSell, sellValue),
      output: runFormula(PHI_GIAO_DICH_BAN, inputs, ctx),
    },
    {
      key: 'tax.transfer.sell',
      label: { vi: 'Thuế CNCK (khi bán)', en: 'Securities transfer tax (on the sale)' },
      formula: percentTimes(rTax, sellValue),
      output: runFormula(THUE_CHUYEN_NHUONG, inputs, ctx),
    },
    {
      key: 'fee.custody',
      label: { vi: 'Phí lưu ký', en: 'Custody fee' },
      formula: custodyFormula,
      output: runFormula(PHI_LUU_KY, inputs, ctx),
    },
  ];

  // Tổng chi phí cộng từ chính bốn dòng trên, không tính lại bằng đường khác — nếu một dòng
  // chưa tính được thì tổng cũng phải chịu, chứ không được âm thầm bỏ qua dòng đó.
  const totalCost = sumRows(rows);
  const gross = v('quantity') * (v('sellPrice') - v('buyPrice'));

  return {
    rows,
    totalCost,
    grossProfit: ok(gross, '₫'),
    netProfit: runFormula(LOI_NHUAN_RONG, inputs, ctx),
    netRoi: runFormula(ROI_RONG, inputs, ctx),
    breakEven: runFormula(GIA_HOA_VON, inputs, ctx),
  };
}

/** Cộng bốn dòng bóc tách. Một dòng lỗi thì tổng kế thừa đúng cảnh báo của dòng đó (FR-15). */
function sumRows(rows: ReadonlyArray<FeeBreakdownRow>): CalcOutput {
  let total = 0;
  for (const row of rows) {
    if (row.output.value === null) {
      return { value: null, unit: '₫', warning: row.output.warning };
    }
    total += row.output.value;
  }
  return ok(total, '₫');
}

/** '0,15% × 92.000.000 ₫'. Không tra được mức thì trả dấu gạch, không trả '0% × …'. */
function percentTimes(rate: number | null, base: number): Bilingual {
  if (rate === null || !Number.isFinite(base)) return { vi: '-', en: '-' };
  // minDecimals 2 để thuế 0,1% hiện thành '0,10%' đúng như wireframe, không thành '0,1%'.
  const text = `${formatNumber(rate * 100, { minDecimals: 2, maxDecimals: 3 })}% × ${formatNumber(base)} ₫`;
  return { vi: text, en: text };
}

/**
 * Tổng chi phí một vòng mua – bán, và vốn thực bỏ ra.
 * Trả null khi biểu phí thiếu khoản mục — nơi gọi đổi thành cảnh báo, không coi là 0.
 */
function totalCostOf(v: CalcValues, ctx: CalcContext): { total: number; costBasis: number } | null {
  const rBuy = rateOf(ctx, 'fee.brokerage.buy');
  const rSell = rateOf(ctx, 'fee.brokerage.sell');
  const rTax = rateOf(ctx, 'tax.transfer.sell');
  const custody = constantOf(ctx, 'fee.custody');
  if (rBuy === null || rSell === null || rTax === null || custody === undefined) return null;

  const q = v('quantity');
  const feeBuy = q * v('buyPrice') * rBuy;
  const feeSell = q * v('sellPrice') * rSell;
  const tax = q * v('sellPrice') * rTax;
  const feeCustody = q * v('months') * custody.value;

  return {
    total: feeBuy + feeSell + tax + feeCustody,
    // Vốn thực bỏ ra: tiền mua cộng những khoản đã chi trước khi bán.
    costBasis: q * v('buyPrice') + feeBuy + feeCustody,
  };
}

/** Tám công thức của nhóm, đúng thứ tự hiện trong bảng bóc tách WF-08. */
export const FEE_FORMULAS: ReadonlyArray<FormulaModule> = [
  PHI_GIAO_DICH_MUA,
  PHI_GIAO_DICH_BAN,
  THUE_CHUYEN_NHUONG,
  THUE_CO_TUC,
  PHI_LUU_KY,
  GIA_HOA_VON,
  LOI_NHUAN_RONG,
  ROI_RONG,
];
