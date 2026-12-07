/**
 * Tầng DOMAIN — nhóm Định giá, nửa BỘI SỐ & SO SÁNH (gói WBS 5.2.x).
 *
 * Mười công thức: P/S, giá trị doanh nghiệp (EV), EV/EBITDA, EV/Sales, PEG,
 * vốn hoá thị trường, số Graham, NCAV trên cổ phiếu, tỷ suất lợi nhuận trên giá và giá mục tiêu.
 * Nửa còn lại của nhóm (chiết khấu dòng tiền, cổ tức) do đợt khác đảm nhận.
 *
 * P/E và P/B đã nằm ở nhóm 'fundamentals' theo wireframe WF-02/WF-03, nên không lặp lại
 * ở đây — nhóm này chỉ nhận các bội số chưa có.
 *
 * Quy ước đơn vị: các khoản mục báo cáo tài chính (vốn hoá, nợ, tiền mặt, doanh thu,
 * EBITDA, tài sản, nợ phải trả) nhập theo tỷ ₫; số cổ phiếu lưu hành theo triệu CP;
 * các con số trên mỗi cổ phiếu (giá, EPS, BVPS) theo ₫ — khớp thói quen đọc báo cáo
 * của nhà đầu tư Việt Nam và tránh ô nhập mười ba chữ số.
 *
 * Ca lỗi WF-15 của nhóm này: doanh thu bằng 0 (chia cho 0), EBITDA âm (bội số vô nghĩa),
 * tăng trưởng bằng 0 hoặc âm với PEG.
 */

import { ok } from '../calc-output';
import type { FormulaModule } from '../calc/types';
import type { FormulaSource } from '../registry/types';
import { atField, divideByZero, meaningless } from '../warnings';
import { EPS_LON_HON_0, GIA_THI_TRUONG_LON_HON_0, chanGiaKhongDuong } from './multiples';
import { SOURCE_CFA, numberVar } from './shared';

/*
 * ── Nguồn riêng của các công thức Graham (FR-04) ───────────────────────────────────────
 */

const SOURCE_INTELLIGENT_INVESTOR: FormulaSource = {
  label: {
    vi: 'Benjamin Graham - The Intelligent Investor (bản hiệu đính 2006, chú giải của Jason Zweig), chương 14–15',
    en: 'Benjamin Graham - The Intelligent Investor (2006 revised edition, annotated by Jason Zweig), chapters 14–15',
  },
};

const SOURCE_SECURITY_ANALYSIS: FormulaSource = {
  label: {
    vi: 'Benjamin Graham & David Dodd - Security Analysis (ấn bản 6, McGraw-Hill, 2008)',
    en: 'Benjamin Graham & David Dodd - Security Analysis (6th edition, McGraw-Hill, 2008)',
  },
};

/*
 * ── Biến dùng lại trong nhóm ───────────────────────────────────────────────────────────
 */

/*
 * Nhãn mang theo KÝ HIỆU trong ngoặc khi latex của công thức dùng đúng ký hiệu ấy cho ô này —
 * `P` ở cả ps, von-hoa-thi-truong và ty-suat-loi-nhuan-tren-gia. Không có nó, người đọc phải tự
 * đoán chữ nào trong công thức ứng với ô nào; nhóm định giá dòng tiền (`capm`, `wacc`, `fcff`…)
 * đã làm vậy từ đầu, đây là kéo phần còn lại cho khớp.
 */
const sharePrice = numberVar(
  'price',
  { vi: 'Giá thị trường (P)', en: 'Market price (P)' },
  '₫',
  92_000,
  {
    min: 0,
    max: 10_000_000,
    description: {
      vi: 'Giá đóng cửa gần nhất của một cổ phiếu.',
      en: 'The most recent closing price of one share.',
    },
  },
);

const sharesOutstanding = numberVar(
  'shares',
  // `N` trong latex của von-hoa-thi-truong và ncav-tren-co-phieu — hai công thức duy nhất dùng
  // hằng này.
  { vi: 'Số cổ phiếu lưu hành (N)', en: 'Shares outstanding (N)' },
  'triệu CP',
  118,
  {
    min: 0,
    max: 100_000,
    description: {
      vi: 'Số cổ phiếu đang lưu hành, tính bằng triệu.',
      en: 'Number of shares currently outstanding, in millions.',
    },
  },
);

/** Câu dưới ô `shares` khi số cổ phiếu không dương (atField, 18/11/2026): vốn hoá và NCAV dùng chung. */
const SO_CP_LON_HON_0 = {
  vi: 'Số cổ phiếu lưu hành lớn hơn 0.',
  en: 'Shares outstanding must be greater than 0.',
};

const enterpriseValueInput = numberVar(
  'ev',
  { vi: 'Giá trị doanh nghiệp (EV)', en: 'Enterprise value (EV)' },
  'tỷ ₫',
  11_500,
  {
    min: -1_000_000,
    max: 10_000_000,
    description: {
      vi: 'Vốn hoá cộng nợ vay trừ tiền mặt, tính bằng công thức EV của nhóm này.',
      en: 'Market cap plus debt minus cash, calculated with this group’s EV formula.',
    },
  },
);

/*
 * ── 1. P/S — giá trên doanh thu ────────────────────────────────────────────────────────
 */

export const PS: FormulaModule = {
  spec: {
    id: 'ps',
    categoryId: 'valuation',
    name: { vi: 'P/S - hệ số giá trên doanh thu', en: 'P/S - price to sales ratio' },
    description: {
      vi: 'Nhà đầu tư trả bao nhiêu đồng cho mỗi đồng doanh thu của doanh nghiệp.',
      en: 'How much investors pay for each dong of the company’s revenue.',
    },
    latex: 'P/S = \\frac{P}{S_{ps}}',
    expression: {
      vi: 'P/S = Giá thị trường ÷ Doanh thu trên mỗi cổ phiếu',
      en: 'P/S = Market price ÷ Revenue per share',
    },
    substitution: '{price} ÷ {salesPerShare}',
    symbols: [
      {
        latex: 'P/S',
        meaning: { vi: 'hệ số giá trên doanh thu, lần', en: 'price to sales ratio, in times' },
      },
      {
        latex: 'P',
        meaning: { vi: 'giá thị trường một cổ phiếu, ₫', en: 'market price of one share, ₫' },
      },
      {
        latex: 'S_{ps}',
        meaning: { vi: 'doanh thu trên mỗi cổ phiếu, ₫', en: 'revenue per share, ₫' },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['ps', 'p s', 'gia tren doanh thu', 'boi so', 'dinh gia', 'price to sales'],
    resultUnit: 'lần',
    variables: [
      sharePrice,
      numberVar(
        'salesPerShare',
        { vi: 'Doanh thu trên mỗi cổ phiếu (Sps)', en: 'Revenue per share (Sps)' },
        '₫',
        45_000,
        {
          min: -1_000_000,
          max: 10_000_000,
          description: {
            vi: 'Doanh thu thuần bốn quý gần nhất chia cho số cổ phiếu đang lưu hành, tính bằng đồng: doanh thu tỷ ₫ nhân 1 tỷ rồi chia số cổ phiếu.',
            en: 'Net revenue over the last four quarters divided by shares outstanding, in dong: revenue in billion ₫ times 1 billion, divided by the share count.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Thị trường đang định giá mỗi đồng doanh thu của doanh nghiệp bằng bao nhiêu đồng vốn.',
        en: 'How much capital the market assigns to each dong of the company’s revenue.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn để ý một công ty mới lên sàn hoặc đang mở rộng nhanh nên chưa có lãi, và muốn biết giá cổ phiếu đắt hay rẻ so với doanh thu công ty bán được.',
        en: 'Use it when you are eyeing a newly listed or fast-expanding company that has no profit yet, and want to know whether its share price is expensive or cheap relative to the revenue it brings in.',
      },
      howToRead: {
        vi: 'So với P/S của các công ty cùng ngành ở cùng thời điểm: thấp hơn nghĩa là mỗi đồng doanh thu của công ty này đang được trả rẻ hơn, cao hơn là đang trả đắt hơn, thường vì thị trường tin doanh thu ấy sẽ sớm thành lợi nhuận hoặc còn tăng mạnh.',
        en: "Compared with the P/S of companies in the same industry at the same time: lower means each dong of this company's revenue is being priced more cheaply, and higher means the market is paying more for it, usually because it believes that revenue will soon turn into profit or keep growing fast.",
      },
      commonMistakes: {
        vi: 'Quên rằng doanh thu lớn không đồng nghĩa có lãi - P/S thấp ở doanh nghiệp biên lợi nhuận mỏng không phải là món hời.',
        en: 'Forgetting that large revenue does not mean profit - a low P/S at a thin-margin company is not necessarily a bargain.',
      },
    },
    example: {
      title: {
        vi: 'FPT: giá 72.700 ₫ phiên 11/09/2026, doanh thu 37.157 ₫/CP',
        en: 'FPT: price 72,700 ₫ at the 2026-09-11 close, revenue 37,157 ₫/share',
      },
      inputs: { price: 72_700, salesPerShare: 37_157 },
      expected: 1.9566,
      note: {
        vi: 'So với 1 đồng doanh thu: 1,96 lần nghĩa là với giá 72.700 ₫ cho phần doanh thu 37.157 ₫ mà một cổ phiếu FPT mang về trong bốn quý gần nhất, thị trường đang trả 1,96 đồng cho mỗi đồng doanh thu một năm.',
        en: 'Compared with 1 dong of revenue: 1.96 times means that, at 72,700 ₫ for the 37,157 ₫ of revenue one FPT share brought in over the last four quarters, the market is paying 1.96 dong for each dong of annual revenue.',
      },
      source: {
        vi: 'stockanalysis.com, doanh thu bốn quý gần nhất của CTCP FPT (mã FPT); giá phiên 11/09/2026.',
        en: 'stockanalysis.com, FPT Corp’s (ticker FPT) last four quarters of revenue; price at the 2026-09-11 close.',
      },
    },
    tests: [
      {
        name: 'ca thường: giá 92.000 ₫, doanh thu 45.000 ₫/CP',
        inputs: { price: 92_000, salesPerShare: 45_000 },
        expected: 2.04,
      },
      {
        name: 'doanh thu bằng 0: ca chia cho 0 của nhóm định giá',
        inputs: { price: 92_000, salesPerShare: 0 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'doanh thu âm là số liệu sai, không trả bội số âm',
        inputs: { price: 92_000, salesPerShare: -5_000 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'giá 0 thì báo lỗi chứ không in "0 lần"',
        inputs: { price: 0, salesPerShare: 45_000 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CFA],
  },
  calc: (v) => {
    const sales = v('salesPerShare');
    /* Câu dưới ô Doanh thu trên mỗi cổ phiếu, chung cho hai nhánh bên dưới. */
    const doanhThuCpLonHon0 = {
      vi: 'Doanh thu trên mỗi cổ phiếu lớn hơn 0.',
      en: 'Revenue per share must be greater than 0.',
    };

    const giaKhongDuong = chanGiaKhongDuong(v('price'), 'P/S');
    if (giaKhongDuong !== null) return giaKhongDuong;

    if (sales === 0) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          divideByZero(
            { vi: 'P/S', en: 'P/S' },
            { vi: 'Doanh thu trên mỗi cổ phiếu', en: 'revenue per share' },
            {
              vi: 'Doanh thu bằng 0 thì bội số không tính được; kiểm tra lại số đã nhập, hoặc dùng P/B.',
              en: 'A revenue of 0 gives no multiple; check the figure you entered, or use P/B.',
            },
          ),
          'salesPerShare',
          doanhThuCpLonHon0,
        ),
      };
    }

    if (sales < 0) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          meaningless(
            {
              vi: 'Doanh thu trên mỗi cổ phiếu không thể âm - số liệu đang nhập sai.',
              en: 'Revenue per share cannot be negative - the entered figure is wrong.',
            },
            {
              vi: 'Kiểm tra lại báo cáo kết quả kinh doanh, doanh thu thuần luôn từ 0 trở lên.',
              en: 'Check the income statement again - net revenue is always zero or positive.',
            },
          ),
          'salesPerShare',
          doanhThuCpLonHon0,
        ),
      };
    }

    return ok(v('price') / sales, 'lần');
  },
};

/*
 * ── 2. EV — giá trị doanh nghiệp ───────────────────────────────────────────────────────
 */

export const EV: FormulaModule = {
  spec: {
    id: 'ev',
    categoryId: 'valuation',
    name: { vi: 'EV - giá trị doanh nghiệp', en: 'EV - enterprise value' },
    description: {
      vi: 'Số tiền cần bỏ ra để mua trọn doanh nghiệp, gồm cả nợ và trừ đi tiền mặt.',
      en: 'The amount needed to buy the whole company, including its debt and net of its cash.',
    },
    latex: 'EV = \\text{Vốn hoá} + \\text{Nợ vay} - \\text{Tiền mặt}',
    expression: {
      vi: 'EV = Vốn hoá thị trường + Nợ vay − Tiền và đầu tư ngắn hạn',
      en: 'EV = Market capitalization + Debt − Cash and short-term investments',
    },
    substitution: '{marketCap} + {totalDebt} − {cash}',
    symbols: [
      {
        latex: 'EV',
        meaning: { vi: 'giá trị doanh nghiệp, tỷ ₫', en: 'enterprise value, billion ₫' },
      },
      {
        latex: '\\text{Vốn hoá}',
        meaning: { vi: 'vốn hoá thị trường, tỷ ₫', en: 'market capitalization, billion ₫' },
      },
      {
        latex: '\\text{Nợ vay}',
        meaning: {
          vi: 'tổng nợ vay ngắn hạn và dài hạn, tỷ ₫',
          en: 'total short-term and long-term debt, billion ₫',
        },
      },
      {
        latex: '\\text{Tiền mặt}',
        meaning: {
          vi: 'số tiền công ty đang có: tiền mặt, tiền gửi và đầu tư ngắn hạn, tỷ ₫',
          en: 'the cash the company holds: cash, deposits and short-term investments, billion ₫',
        },
      },
    ],
    chartType: 'waterfall',
    level: 'basic',
    tags: ['ev', 'gia tri doanh nghiep', 'enterprise value', 'von hoa', 'no vay'],
    resultUnit: 'tỷ ₫',
    variables: [
      numberVar(
        'marketCap',
        { vi: 'Vốn hoá thị trường', en: 'Market capitalization' },
        'tỷ ₫',
        9_200,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Giá thị trường nhân với số cổ phiếu đang lưu hành.',
            en: 'Market price multiplied by shares outstanding.',
          },
        },
      ),
      numberVar('totalDebt', { vi: 'Nợ vay', en: 'Debt' }, 'tỷ ₫', 3_500, {
        min: 0,
        max: 10_000_000,
        description: {
          vi: 'Tổng nợ vay ngắn hạn và dài hạn trên bảng cân đối kế toán.',
          en: 'Total short-term and long-term debt on the balance sheet.',
        },
      }),
      numberVar(
        'cash',
        { vi: 'Tiền và đầu tư ngắn hạn', en: 'Cash and short-term investments' },
        'tỷ ₫',
        1_200,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Số tiền công ty đang có, tính bằng tỷ đồng: tiền mặt, tiền gửi ngân hàng và đầu tư tài chính ngắn hạn dễ bán thành tiền.',
            en: 'The cash the company holds, in billion ₫: cash on hand, bank deposits and short-term financial investments that can be sold quickly for cash.',
          },
        },
      ),
    ],
    dependsOn: [{ formulaId: 'von-hoa-thi-truong', variableKey: 'marketCap' }],
    explanation: {
      meaning: {
        vi: 'Giá mua trọn doanh nghiệp theo góc nhìn người thâu tóm: trả vốn hoá cho cổ đông, gánh thay nợ vay, rồi được cầm luôn tiền mặt trong két.',
        en: 'The price of buying the whole company from an acquirer’s point of view: pay shareholders the market cap, take on its debt, and keep the cash already in the vault.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đọc tin một công ty sắp bị mua lại, hoặc thấy nó vay nợ rất nhiều, và muốn biết mua trọn công ty tốn bao nhiêu khi tính cả nợ phải gánh lẫn tiền mặt có sẵn.',
        en: 'Use it when you read that a company is about to be bought out, or see that it carries heavy debt, and want to know what buying the whole company would cost once the debt you take on and the cash it holds are counted.',
      },
      howToRead: {
        vi: 'So với vốn hoá thị trường của chính công ty: EV lớn hơn nghĩa là nợ vay nhiều hơn tiền mặt, người mua trọn công ty phải gánh thêm phần chênh, nhỏ hơn là tiền mặt nhiều hơn nợ. Số âm nghĩa là tiền mặt còn vượt cả vốn hoá cộng nợ vay.',
        en: "Compared with the company's own market cap: a larger EV means debt exceeds the cash on hand, so a buyer of the whole company takes on that gap, and a smaller one means cash exceeds debt. A negative figure means cash exceeds market cap and debt combined.",
      },
      commonMistakes: {
        vi: 'Lấy vốn hoá làm giá mua doanh nghiệp mà quên khoản nợ người mua phải gánh - hai công ty cùng vốn hoá có thể đắt rẻ rất khác nhau.',
        en: 'Treating market cap as the purchase price and forgetting the debt the buyer must take on - two companies with the same market cap can be very differently priced.',
      },
    },
    example: {
      title: {
        vi: 'FPT: vốn hoá 124.631,5 tỷ ₫, nợ vay 17.444 tỷ ₫, tiền và đầu tư ngắn hạn 28.971,6 tỷ ₫ (30/06/2026)',
        en: 'FPT: market cap 124,631.5 billion ₫, debt 17,444 billion ₫, cash and short-term investments 28,971.6 billion ₫ (2026-06-30)',
      },
      inputs: { marketCap: 124_631.5, totalDebt: 17_444, cash: 28_971.6 },
      expected: 113_103.9,
      note: {
        vi: 'So với vốn hoá 124.631,5 tỷ ₫ của FPT: EV 113.103,9 tỷ ₫ thấp hơn vì FPT đang giữ 28.971,6 tỷ ₫ tiền và đầu tư ngắn hạn, nhiều hơn nợ vay 17.444 tỷ ₫ đúng 11.527,6 tỷ ₫, nên người mua trọn công ty, sau khi gánh nợ và cầm lại tiền, thực chất bỏ ra ít hơn giá của toàn bộ cổ phiếu.',
        en: 'Compared with FPT’s market cap of 124,631.5 billion ₫: an EV of 113,103.9 billion ₫ is lower because FPT holds 28,971.6 billion ₫ of cash and short-term investments, exactly 11,527.6 billion ₫ more than its 17,444 billion ₫ of debt, so a buyer of the whole company, after taking on the debt and keeping the cash, effectively pays less than the price of all its shares.',
      },
      source: {
        vi: 'CafeF, bảng cân đối kế toán CTCP FPT (mã FPT) quý 2/2026; vốn hoá theo giá phiên 11/09/2026.',
        en: 'CafeF, FPT Corp’s (ticker FPT) Q2/2026 balance sheet; market cap at the 2026-09-11 close.',
      },
    },
    tests: [
      {
        name: 'ca thường: vốn hoá 9.200, nợ 3.500, tiền mặt 1.200',
        inputs: { marketCap: 9_200, totalDebt: 3_500, cash: 1_200 },
        expected: 11_500,
      },
      {
        name: 'doanh nghiệp nhiều tiền mặt thì EV thấp hơn vốn hoá',
        inputs: { marketCap: 5_000, totalDebt: 200, cash: 1_500 },
        expected: 3_700,
      },
      {
        name: 'vốn hoá bằng 0 thì không có doanh nghiệp để định giá',
        inputs: { marketCap: 0, totalDebt: 3_500, cash: 1_200 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CFA],
    /*
     * Ba chặng của thác nước chính là ba ô nhập — không cần `extras`, không sửa `calc`.
     * Đây cũng là lý do `ev` được chọn làm công thức chứng minh cho renderer bóc tách.
     */
    breakdown: [
      { key: 'marketCap', sign: 1, shortLabel: { vi: 'Vốn hoá', en: 'Market cap' } },
      { key: 'totalDebt', sign: 1, shortLabel: { vi: 'Nợ vay', en: 'Debt' } },
      { key: 'cash', sign: -1, shortLabel: { vi: 'Tiền mặt', en: 'Cash' } },
    ],
  },
  calc: (v) => {
    const marketCap = v('marketCap');

    if (marketCap <= 0) {
      return {
        value: null,
        unit: 'tỷ ₫',
        warning: atField(
          meaningless(
            {
              vi: 'Vốn hoá bằng 0 nghĩa là chưa có giá thị trường để tính giá trị doanh nghiệp.',
              en: 'Zero market cap means there is no market price yet to calculate enterprise value.',
            },
            {
              vi: 'Tính vốn hoá trước bằng công thức Vốn hoá thị trường trong nhóm này.',
              en: 'Calculate market cap first, using the Market capitalization formula in this group.',
            },
          ),
          'marketCap',
          {
            vi: 'Vốn hoá thị trường lớn hơn 0.',
            en: 'Market capitalization must be greater than 0.',
          },
        ),
      };
    }

    return ok(marketCap + v('totalDebt') - v('cash'), 'tỷ ₫');
  },
};

/*
 * ── 3. EV/EBITDA ───────────────────────────────────────────────────────────────────────
 */

export const EV_EBITDA: FormulaModule = {
  spec: {
    id: 'ev-ebitda',
    categoryId: 'valuation',
    name: { vi: 'EV/EBITDA', en: 'EV/EBITDA' },
    description: {
      vi: 'Giá mua trọn doanh nghiệp gấp bao nhiêu lần lợi nhuận trước lãi vay, thuế và khấu hao.',
      en: 'How many times the price to buy the whole company sits above earnings before interest, tax, depreciation and amortization.',
    },
    latex: 'EV/EBITDA = \\frac{EV}{EBITDA}',
    expression: {
      vi: 'EV/EBITDA = Giá trị doanh nghiệp ÷ EBITDA',
      en: 'EV/EBITDA = Enterprise value ÷ EBITDA',
    },
    substitution: '{ev} ÷ {ebitda}',
    symbols: [
      {
        latex: 'EV/EBITDA',
        meaning: { vi: 'bội số EV trên EBITDA, lần', en: 'EV to EBITDA multiple, in times' },
      },
      {
        latex: 'EV',
        meaning: { vi: 'giá trị doanh nghiệp, tỷ ₫', en: 'enterprise value, billion ₫' },
      },
      {
        latex: 'EBITDA',
        meaning: {
          vi: 'lợi nhuận trước lãi vay, thuế và khấu hao, tỷ ₫',
          en: 'earnings before interest, tax, depreciation and amortization, billion ₫',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'advanced',
    isFeatured: true,
    tags: ['ev ebitda', 'boi so', 'dinh gia', 'khau hao', 'enterprise multiple'],
    resultUnit: 'lần',
    variables: [
      enterpriseValueInput,
      numberVar('ebitda', { vi: 'EBITDA', en: 'EBITDA' }, 'tỷ ₫', 1_450, {
        min: -1_000_000,
        max: 10_000_000,
        description: {
          vi: 'Lợi nhuận trước lãi vay, thuế và khấu hao, bốn quý gần nhất.',
          en: 'Earnings before interest, tax, depreciation and amortization over the last four quarters.',
        },
      }),
    ],
    dependsOn: [{ formulaId: 'ev', variableKey: 'ev' }],
    explanation: {
      meaning: {
        vi: 'Giá mua trọn doanh nghiệp, đã tính nợ và tiền mặt, bằng bao nhiêu năm EBITDA, tức lợi nhuận trước lãi vay, thuế và khấu hao; đây không phải số năm hoàn vốn, vì EBITDA chưa trừ thuế, chi đầu tư và vốn lưu động.',
        en: 'How many years of EBITDA, profit before interest, tax, depreciation and amortization, the price of the whole company equals; it is not a payback period, because EBITDA comes before tax, capital spending and working capital.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn so hai công ty cùng ngành mà một bên vay nợ nặng, một bên gần như không vay, và muốn biết bên nào đang đắt hơn so với khoản lãi làm ra từ kinh doanh chính.',
        en: 'Use it when you compare two companies in the same industry, one heavily in debt and the other barely borrowing, and want to know which is pricier relative to the profit its core business earns.',
      },
      howToRead: {
        vi: 'So với EV/EBITDA của các công ty cùng ngành, dù họ vay nhiều hay ít: thấp hơn nghĩa là mua trọn công ty này rẻ hơn tính trên mỗi đồng lãi từ kinh doanh chính, cao hơn là đắt hơn. Số âm nghĩa là tiền mặt công ty giữ đã vượt cả vốn hoá cộng nợ vay.',
        en: 'Compared with the EV/EBITDA of companies in the same industry, however much they borrow: lower means buying this whole company costs less per dong of core operating profit, and higher means it costs more. A negative figure means the company holds more cash than its market cap and debt combined.',
      },
      commonMistakes: {
        vi: 'Coi EBITDA là dòng tiền thật - nó bỏ qua chi đầu tư và thay đổi vốn lưu động, dùng cho ngành nặng tài sản dễ lạc quan quá mức.',
        en: 'Treating EBITDA as real cash flow - it ignores capital expenditure and working-capital changes, so using it for asset-heavy industries is easy to be too optimistic about.',
      },
    },
    example: {
      title: {
        vi: 'FPT: EV 113.103,9 tỷ ₫, EBITDA quy năm 13.901,9 tỷ ₫ (6 tháng đầu 2026)',
        en: 'FPT: EV 113,103.9 billion ₫, annualized EBITDA 13,901.9 billion ₫ (H1 2026)',
      },
      inputs: { ev: 113_103.9, ebitda: 13_901.9 },
      expected: 8.1359,
      note: {
        vi: 'So với EBITDA quy năm 13.901,9 tỷ ₫ của FPT: giá mua trọn công ty, đã cộng nợ và trừ tiền mặt, gấp 8,14 lần, nhưng đó không phải 8,14 năm hoàn vốn vì EBITDA chưa trừ thuế, tiền chi đầu tư và vốn lưu động. EBITDA này là nửa đầu 2026 nhân đôi, nếu nửa cuối năm FPT làm ra nhiều hơn thì bội số cả năm sẽ thấp hơn.',
        en: 'Compared with FPT’s annualized EBITDA of 13,901.9 billion ₫: the price of the whole company, with debt added and cash taken off, is 8.14 times that, but this is not an 8.14-year payback, because EBITDA comes before tax, capital spending and working capital. This EBITDA is the first half of 2026 doubled, so if the second half is stronger, it would make the full-year multiple lower.',
      },
      source: {
        vi: 'CafeF, báo cáo tài chính CTCP FPT (mã FPT) 6 tháng đầu 2026; EV lấy từ công thức EV của nhóm này.',
        en: 'CafeF, FPT Corp’s (ticker FPT) H1 2026 financial statements; EV from this group’s EV formula.',
      },
    },
    tests: [
      {
        name: 'ca thường: EV 11.500, EBITDA 1.450',
        inputs: { ev: 11_500, ebitda: 1_450 },
        expected: 7.93,
      },
      {
        name: 'EBITDA bằng 0: chia cho 0',
        inputs: { ev: 11_500, ebitda: 0 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'EBITDA âm thì bội số vô nghĩa: ca WF-15 của nhóm',
        inputs: { ev: 11_500, ebitda: -300 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CFA],
  },
  calc: (v) => {
    const ebitda = v('ebitda');
    /* Câu dưới ô EBITDA, chung cho hai nhánh bên dưới. */
    const ebitdaLonHon0 = { vi: 'EBITDA lớn hơn 0.', en: 'EBITDA must be greater than 0.' };

    if (ebitda === 0) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          divideByZero({ vi: 'EV/EBITDA', en: 'EV/EBITDA' }, { vi: 'EBITDA', en: 'EBITDA' }),
          'ebitda',
          ebitdaLonHon0,
        ),
      };
    }

    if (ebitda < 0) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          meaningless(
            {
              vi: 'EV/EBITDA không có ý nghĩa khi EBITDA âm - hoạt động kinh doanh đang lỗ trước cả khấu hao.',
              en: 'EV/EBITDA is meaningless when EBITDA is negative - the business is losing money even before depreciation and amortization.',
            },
            {
              vi: 'Dùng EV/Sales hoặc P/B để thay thế.',
              en: 'Use EV/Sales or P/B instead.',
            },
          ),
          'ebitda',
          ebitdaLonHon0,
        ),
      };
    }

    return ok(v('ev') / ebitda, 'lần');
  },
};

/*
 * ── 4. EV/Sales ────────────────────────────────────────────────────────────────────────
 */

export const EV_SALES: FormulaModule = {
  spec: {
    id: 'ev-sales',
    categoryId: 'valuation',
    name: { vi: 'EV/Sales - hệ số EV trên doanh thu', en: 'EV/Sales - ratio of EV to sales' },
    description: {
      vi: 'Giá mua trọn doanh nghiệp gấp bao nhiêu lần doanh thu một năm.',
      en: 'How many times the price to buy the whole company sits above one year of revenue.',
    },
    latex: 'EV/Sales = \\frac{EV}{\\text{Doanh thu}}',
    expression: {
      vi: 'EV/Sales = Giá trị doanh nghiệp ÷ Doanh thu thuần',
      en: 'EV/Sales = Enterprise value ÷ Net revenue',
    },
    substitution: '{ev} ÷ {revenue}',
    symbols: [
      {
        latex: 'EV/Sales',
        meaning: { vi: 'bội số EV trên doanh thu, lần', en: 'EV to sales multiple, in times' },
      },
      {
        latex: 'EV',
        meaning: { vi: 'giá trị doanh nghiệp, tỷ ₫', en: 'enterprise value, billion ₫' },
      },
      {
        latex: '\\text{Doanh thu}',
        meaning: {
          vi: 'doanh thu thuần bốn quý gần nhất, tỷ ₫',
          en: 'net revenue over the last four quarters, billion ₫',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'advanced',
    tags: ['ev sales', 'ev doanh thu', 'boi so', 'dinh gia', 'ev to sales'],
    resultUnit: 'lần',
    variables: [
      enterpriseValueInput,
      numberVar('revenue', { vi: 'Doanh thu thuần', en: 'Net revenue' }, 'tỷ ₫', 9_800, {
        min: -1_000_000,
        max: 10_000_000,
        description: {
          vi: 'Doanh thu thuần bốn quý gần nhất trên báo cáo kết quả kinh doanh.',
          en: 'Net revenue over the last four quarters on the income statement.',
        },
      }),
    ],
    dependsOn: [{ formulaId: 'ev', variableKey: 'ev' }],
    explanation: {
      meaning: {
        vi: 'Mỗi đồng doanh thu đang được định giá bằng bao nhiêu đồng, đã tính cả phần nợ người mua phải gánh.',
        en: 'How much each dong of revenue is being valued at, including the debt the buyer must take on.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn xem một công ty lỗ ngay từ hoạt động kinh doanh mà vẫn còn nợ vay lớn, và muốn biết nó đắt hay rẻ so với doanh thu khi tính cả nợ người mua phải gánh.',
        en: 'Use it when you are looking at a company that loses money even from its core business yet still carries large debt, and want to know whether it is expensive or cheap relative to its revenue, counting the debt a buyer takes on.',
      },
      howToRead: {
        vi: 'So với EV/Sales của các công ty cùng ngành, cùng cỡ biên lợi nhuận: thấp hơn nghĩa là mỗi đồng doanh thu của công ty này, tính cả nợ phải gánh, đang được định giá rẻ hơn, cao hơn là đắt hơn. Số âm nghĩa là tiền mặt đang giữ nhiều hơn cả vốn hoá cộng nợ vay.',
        en: "Compared with the EV/Sales of same-industry companies with similar profit margins: lower means each dong of this company's revenue, debt included, is valued more cheaply, and higher means more expensively. A negative figure means the company is holding more cash than its market cap plus debt.",
      },
      commonMistakes: {
        vi: 'Dùng vốn hoá thay cho EV ở tử số - như vậy hai doanh nghiệp cùng doanh thu nhưng nợ khác hẳn nhau lại trông giống nhau.',
        en: 'Using market cap instead of EV in the numerator - this makes two companies with the same revenue but very different debt look alike.',
      },
    },
    example: {
      title: {
        vi: 'FPT: EV 113.103,9 tỷ ₫, doanh thu quy năm 52.537 tỷ ₫ theo nền hợp nhất mới',
        en: 'FPT: EV 113,103.9 billion ₫, annualized revenue 52,537 billion ₫ on the new consolidation basis',
      },
      inputs: { ev: 113_103.9, revenue: 52_537 },
      expected: 2.1528,
      note: {
        vi: 'So với doanh thu quy năm 52.537 tỷ ₫ của FPT: giá mua trọn công ty, đã cộng nợ và trừ tiền mặt, gấp 2,15 lần, tức mỗi 1 ₫ doanh thu một năm đang được định giá 2,15 ₫. Doanh thu này là nửa đầu 2026 nhân đôi và đã bỏ FPT Telecom, nên khi so với công ty khác, doanh thu của họ cũng phải tính cùng cách.',
        en: 'Compared with FPT’s annualized revenue of 52,537 billion ₫: the price of the whole company, with debt added and cash taken off, is 2.15 times that, so each 1 ₫ of yearly revenue is valued at 2.15 ₫. This revenue is the first half of 2026 doubled and already excludes FPT Telecom, so when comparing with other companies, their revenue has to be measured the same way.',
      },
      source: {
        vi: 'CafeF, báo cáo kết quả kinh doanh CTCP FPT (mã FPT) quý 2/2026; EV lấy từ công thức EV của nhóm này.',
        en: 'CafeF, FPT Corp’s (ticker FPT) Q2/2026 income statement; EV from this group’s EV formula.',
      },
    },
    tests: [
      {
        name: 'ca thường: EV 11.500, doanh thu 9.800',
        inputs: { ev: 11_500, revenue: 9_800 },
        expected: 1.17,
      },
      {
        name: 'doanh thu bằng 0: chia cho 0, ca WF-15 của nhóm',
        inputs: { ev: 11_500, revenue: 0 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'doanh thu âm là số liệu sai',
        inputs: { ev: 11_500, revenue: -100 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CFA],
  },
  calc: (v) => {
    const revenue = v('revenue');
    /* Câu dưới ô Doanh thu thuần, chung cho hai nhánh bên dưới. */
    const doanhThuLonHon0 = {
      vi: 'Doanh thu thuần lớn hơn 0.',
      en: 'Net revenue must be greater than 0.',
    };

    if (revenue === 0) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          divideByZero(
            { vi: 'EV/Sales', en: 'EV/Sales' },
            { vi: 'Doanh thu thuần', en: 'net revenue' },
            {
              vi: 'Doanh thu bằng 0 thì bội số không tính được; kiểm tra lại số đã nhập, hoặc dùng P/B.',
              en: 'A revenue of 0 gives no multiple; check the figure you entered, or use P/B.',
            },
          ),
          'revenue',
          doanhThuLonHon0,
        ),
      };
    }

    if (revenue < 0) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          meaningless(
            {
              vi: 'Doanh thu thuần không thể âm - số liệu đang nhập sai.',
              en: 'Net revenue cannot be negative - the entered figure is wrong.',
            },
            {
              vi: 'Kiểm tra lại báo cáo kết quả kinh doanh, doanh thu thuần luôn từ 0 trở lên.',
              en: 'Check the income statement again - net revenue is always zero or positive.',
            },
          ),
          'revenue',
          doanhThuLonHon0,
        ),
      };
    }

    return ok(v('ev') / revenue, 'lần');
  },
};

/*
 * ── 5. PEG ─────────────────────────────────────────────────────────────────────────────
 */

export const PEG: FormulaModule = {
  spec: {
    id: 'peg',
    categoryId: 'valuation',
    name: { vi: 'PEG - hệ số P/E trên tăng trưởng', en: 'PEG - ratio of P/E to growth' },
    description: {
      vi: 'P/E đã chia cho tốc độ tăng trưởng lợi nhuận, để so cổ phiếu tăng trưởng với nhau.',
      en: 'P/E divided by the earnings growth rate, so growth stocks can be compared with each other.',
    },
    latex: 'PEG = \\frac{P/E}{g}',
    expression: {
      vi: 'PEG = P/E ÷ Tăng trưởng lợi nhuận kỳ vọng (%/năm)',
      en: 'PEG = P/E ÷ Expected earnings growth (%/year)',
    },
    substitution: '{pe} ÷ {growth}',
    symbols: [
      {
        latex: 'PEG',
        meaning: { vi: 'hệ số P/E trên tăng trưởng, lần', en: 'P/E to growth ratio, in times' },
      },
      {
        latex: 'P/E',
        meaning: {
          vi: 'P/E hiện tại, tức hệ số giá trên lợi nhuận, lần',
          en: 'current P/E, the price to earnings ratio, in times',
        },
      },
      {
        latex: 'g',
        meaning: {
          vi: 'tăng trưởng lợi nhuận kỳ vọng, số %/năm: 12% thì g = 12, không phải 0,12',
          en: 'expected earnings growth, as a %/year figure: 12% means g = 12, not 0.12',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'advanced',
    tags: ['peg', 'tang truong', 'boi so', 'dinh gia', 'growth'],
    resultUnit: 'lần',
    variables: [
      numberVar('pe', { vi: 'P/E hiện tại', en: 'Current P/E' }, 'lần', 15.2, {
        min: 0,
        max: 1_000,
        description: {
          vi: 'Hệ số giá trên lợi nhuận - tính bằng công thức P/E của nhóm Chỉ số DN.',
          en: 'The price-to-earnings ratio - calculated with the P/E formula of this library.',
        },
      }),
      numberVar(
        'growth',
        { vi: 'Tăng trưởng lợi nhuận kỳ vọng (g)', en: 'Expected earnings growth (g)' },
        '%/năm',
        12,
        {
          min: -100,
          max: 200,
          description: {
            vi: 'Tốc độ tăng EPS dự kiến vài năm tới, nhập 12 nghĩa là 12%/năm.',
            en: 'Expected EPS growth rate over the next few years - entering 12 means 12%/year.',
          },
        },
      ),
    ],
    dependsOn: [{ formulaId: 'pe', variableKey: 'pe' }],
    explanation: {
      meaning: {
        vi: 'P/E cao có xứng đáng hay không tuỳ vào tốc độ tăng lợi nhuận - PEG đưa hai thứ đó về một con số.',
        en: 'Whether a high P/E is justified depends on the earnings growth rate - PEG folds both into one number.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn thấy một công ty có lợi nhuận tăng nhanh và P/E cao hơn hẳn các mã cùng ngành, rồi muốn biết nó đắt thật hay chỉ trông đắt khi tính cả đà tăng bạn kỳ vọng.',
        en: 'Use it when you see a company with fast-rising profits trading at a much higher P/E than its peers and want to know whether it is truly expensive or only looks that way once the profit growth you expect is counted.',
      },
      howToRead: {
        vi: 'So với mốc 1 lần: dưới 1 nghĩa là giá đang rẻ so với tốc độ tăng lợi nhuận bạn kỳ vọng, trên 1 là giá đã cao hơn mức đà tăng ấy xứng đáng, bằng 1 là hai bên tương xứng.',
        en: 'Compared with the 1 mark: below 1 means the price is cheap relative to the profit growth you expect, above 1 means the price is already more expensive than that growth justifies, and exactly 1 means the two are in balance.',
      },
      commonMistakes: {
        vi: 'Dùng con số tăng trưởng quá lạc quan, vì g là một dự phóng, không chắc chắn như P/E vốn tính từ số liệu đã có, nên sai lệch vài điểm phần trăm ở g dễ kéo PEG lệch xa kết luận ban đầu.',
        en: 'Using an overly optimistic growth figure, since g is a forecast, less certain than P/E which is computed from data already on hand, so an error of a few percentage points in g can easily pull PEG far from the original conclusion.',
      },
    },
    example: {
      title: {
        vi: 'FPT: P/E 12,39 lần, lợi nhuận 6 tháng đầu 2026 tăng 14,1% so với cùng kỳ',
        en: 'FPT: P/E 12.39x, H1 2026 earnings up 14.1% year on year',
      },
      inputs: { pe: 12.39, growth: 14.1 },
      expected: 0.8787,
      note: {
        vi: 'So với mốc 1 lần: 0,88 lần nghĩa là con số P/E 12,39 của FPT còn nhỏ hơn con số tăng lợi nhuận 14,1, tức giá đang rẻ so với đà tăng ấy. Nhưng 14,1% là mức tăng đã qua của nửa đầu 2026, còn g phải là mức tăng kỳ vọng vài năm tới, và chỉ cần mức ấy dưới 12,39% một năm là PEG vượt mốc 1 lần.',
        en: 'Compared with the 1 times mark: 0.88 times means FPT’s P/E figure of 12.39 is still smaller than its earnings growth figure of 14.1, so the price is cheap relative to that growth. But 14.1% is growth already booked in the first half of 2026, while g should be the growth expected over the next few years, and if that falls under 12.39% a year, PEG rises past the 1 times mark.',
      },
      source: {
        vi: 'CafeF, kết quả kinh doanh 6 tháng đầu 2026 của CTCP FPT (mã FPT); P/E theo giá phiên 11/09/2026.',
        en: 'CafeF, FPT Corp’s (ticker FPT) H1 2026 results; P/E at the 2026-09-11 close.',
      },
    },
    tests: [
      {
        name: 'ca thường: P/E 15,2 và tăng trưởng 12%',
        inputs: { pe: 15.2, growth: 12 },
        expected: 1.27,
      },
      {
        name: 'tăng trưởng bằng 0: chia cho 0, ca WF-15 của nhóm',
        inputs: { pe: 15.2, growth: 0 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'tăng trưởng âm thì PEG vô nghĩa',
        inputs: { pe: 15.2, growth: -5 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'P/E bằng 0 thì không có gì để so với tăng trưởng',
        inputs: { pe: 0, growth: 12 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CFA],
  },
  calc: (v) => {
    const pe = v('pe');
    const growth = v('growth');
    /* Câu dưới ô Tăng trưởng lợi nhuận kỳ vọng, chung cho hai nhánh "bằng 0" và "âm". */
    const tangTruongLonHon0 = {
      vi: 'Tăng trưởng lợi nhuận kỳ vọng lớn hơn 0.',
      en: 'Expected earnings growth must be greater than 0.',
    };

    if (pe <= 0) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          meaningless(
            {
              vi: 'PEG cần một P/E dương; P/E bằng 0 hoặc âm nghĩa là chính P/E đang không dùng được.',
              en: 'PEG needs a positive P/E; a P/E of zero or negative means P/E itself is unusable.',
            },
            {
              vi: 'Tính lại P/E trước; doanh nghiệp đang lỗ thì dùng P/B hoặc P/S.',
              en: 'Recalculate P/E first; for a loss-making company use P/B or P/S instead.',
            },
          ),
          'pe',
          { vi: 'P/E hiện tại lớn hơn 0.', en: 'Current P/E must be greater than 0.' },
        ),
      };
    }

    if (growth === 0) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          divideByZero(
            { vi: 'PEG', en: 'PEG' },
            { vi: 'Tăng trưởng lợi nhuận kỳ vọng', en: 'expected earnings growth' },
            {
              vi: 'PEG chỉ dành cho doanh nghiệp có tăng trưởng. Không tăng trưởng thì so thẳng P/E với ngành.',
              en: 'PEG is only for growing companies. Without growth, compare P/E directly with the industry instead.',
            },
          ),
          'growth',
          tangTruongLonHon0,
        ),
      };
    }

    if (growth < 0) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          meaningless(
            {
              vi: 'PEG không có ý nghĩa khi lợi nhuận dự kiến đi lùi - chia cho tăng trưởng âm cho ra số âm không diễn giải được.',
              en: 'PEG is meaningless when earnings are expected to decline - dividing by negative growth gives a negative number with no sensible interpretation.',
            },
            {
              vi: 'Với doanh nghiệp suy giảm, so thẳng P/E với ngành hoặc dùng P/B.',
              en: 'For a declining company, compare P/E directly with the industry or use P/B instead.',
            },
          ),
          'growth',
          tangTruongLonHon0,
        ),
      };
    }

    return ok(pe / growth, 'lần');
  },
};

/*
 * ── 6. Vốn hoá thị trường ──────────────────────────────────────────────────────────────
 */

export const VON_HOA: FormulaModule = {
  spec: {
    id: 'von-hoa-thi-truong',
    categoryId: 'valuation',
    name: { vi: 'Vốn hoá thị trường', en: 'Market capitalization' },
    description: {
      vi: 'Tổng giá trị thị trường của toàn bộ cổ phiếu đang lưu hành.',
      en: 'The total market value of all outstanding shares.',
    },
    latex: '\\text{Vốn hoá} = P \\times N \\div 1000',
    expression: {
      vi: 'Vốn hoá = Giá thị trường × Số cổ phiếu lưu hành ÷ 1.000',
      en: 'Market cap = Market price × Shares outstanding ÷ 1,000',
    },
    substitution: '{price} × {shares} ÷ 1.000',
    symbols: [
      {
        latex: '\\text{Vốn hoá}',
        meaning: { vi: 'vốn hoá thị trường, tỷ ₫', en: 'market capitalization, billion ₫' },
      },
      {
        latex: 'P',
        meaning: { vi: 'giá thị trường một cổ phiếu, ₫', en: 'market price of one share, ₫' },
      },
      {
        latex: 'N',
        meaning: {
          vi: 'số cổ phiếu lưu hành, triệu CP',
          en: 'shares outstanding, in millions of shares',
        },
      },
      {
        latex: '1000',
        meaning: {
          vi: 'đổi triệu ₫ (giá ₫ nhân triệu CP) ra tỷ ₫',
          en: 'converts million ₫ (price in ₫ times millions of shares) into billion ₫',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    isFeatured: true,
    tags: ['von hoa', 'market cap', 'quy mo', 'gia tri thi truong'],
    resultUnit: 'tỷ ₫',
    variables: [sharePrice, sharesOutstanding],
    explanation: {
      meaning: {
        vi: 'Số tiền cần có để mua hết cổ phiếu của doanh nghiệp theo giá thị trường hiện tại.',
        en: 'The amount of money needed to buy every share of the company at its current market price.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn gặp một mã cổ phiếu lạ và muốn biết công ty đó lớn hay nhỏ so với các công ty khác trên sàn, thay vì đoán qua giá một cổ phiếu cao hay thấp.',
        en: 'Use it when you come across an unfamiliar ticker and want to know how big the company is next to others on the exchange, instead of guessing from whether one share looks pricey or cheap.',
      },
      howToRead: {
        vi: 'So với vốn hoá của các công ty cùng ngành ở cùng một phiên: lớn hơn nghĩa là thị trường đang trả cho toàn bộ cổ phiếu công ty này nhiều tiền hơn, tức xếp nó vào hàng lớn hơn trong ngành, nhỏ hơn là xếp vào hàng nhỏ hơn.',
        en: "Compared with the market caps of same-industry companies in the same session: larger means the market is paying more for all of this company's shares, ranking it among the bigger players in the industry, and smaller means ranking it among the smaller ones.",
      },
      commonMistakes: {
        vi: 'Nhầm vốn hoá với giá mua trọn doanh nghiệp - người mua còn phải gánh nợ vay, con số đó là EV.',
        en: 'Confusing market cap with the price to buy the whole company - the buyer must also take on debt, which is what EV captures.',
      },
    },
    example: {
      title: {
        vi: 'FPT: giá 72.700 ₫ phiên 11/09/2026, 1.714,33 triệu cổ phiếu lưu hành',
        en: 'FPT: price 72,700 ₫ at the 2026-09-11 close, 1,714.33 million shares outstanding',
      },
      inputs: { price: 72_700, shares: 1_714.33 },
      expected: 124_631.79,
      note: {
        vi: 'So với giá 72.700 ₫ của một cổ phiếu FPT: vốn hoá 124.631,79 tỷ ₫ là số tiền cần để mua hết 1.714,33 triệu cổ phiếu đang lưu hành ở đúng giá ấy. Con số chỉ đúng cho phiên 11/09/2026, vì giá mỗi cổ phiếu lên hay xuống 1.000 ₫ là vốn hoá đổi 1.714,33 tỷ ₫ dù công ty không có gì khác đi.',
        en: 'Compared with FPT’s price of 72,700 ₫ a share: a market cap of 124,631.79 billion ₫ is what it would take to buy all 1,714.33 million shares outstanding at exactly that price. The figure holds only for the 2026-09-11 session, because each 1,000 ₫ the share price moves up or down shifts the market cap by 1,714.33 billion ₫ even though nothing has changed at the company.',
      },
      source: {
        vi: 'Investing.com, giá lịch sử CTCP FPT (mã FPT), phiên 11/09/2026.',
        en: 'Investing.com, FPT Corp’s (ticker FPT) historical prices, 2026-09-11 session.',
      },
    },
    tests: [
      {
        name: 'ca thường: giá 92.000 ₫ nhân 118 triệu CP',
        inputs: { price: 92_000, shares: 118 },
        expected: 10_856,
      },
      {
        name: 'giá 25.000 ₫ với 500 triệu CP',
        inputs: { price: 25_000, shares: 500 },
        expected: 12_500,
      },
      {
        name: 'số cổ phiếu bằng 0 thì không có gì để định giá, không trả 0',
        inputs: { price: 92_000, shares: 0 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CFA],
  },
  calc: (v) => {
    const price = v('price');
    const shares = v('shares');

    if (shares <= 0) {
      return {
        value: null,
        unit: 'tỷ ₫',
        warning: atField(
          meaningless(
            {
              vi: 'Số cổ phiếu lưu hành bằng 0 nghĩa là chưa có doanh nghiệp để tính vốn hoá.',
              en: 'Zero shares outstanding means there is no company to calculate a market cap for.',
            },
            {
              vi: 'Nhập số cổ phiếu đang lưu hành, xem ở báo cáo thường niên hoặc trang công bố thông tin.',
              en: 'Enter the number of shares outstanding, found in the annual report or disclosure filings.',
            },
          ),
          'shares',
          SO_CP_LON_HON_0,
        ),
      };
    }

    if (price <= 0) {
      return {
        value: null,
        unit: 'tỷ ₫',
        warning: atField(
          meaningless(
            {
              vi: 'Giá thị trường bằng 0 thì vốn hoá không phản ánh giá trị nào.',
              en: 'A market price of zero means market cap does not reflect any real value.',
            },
            {
              vi: 'Nhập giá đóng cửa gần nhất của cổ phiếu.',
              en: 'Enter the most recent closing price of the share.',
            },
          ),
          'price',
          GIA_THI_TRUONG_LON_HON_0,
        ),
      };
    }

    // Giá (₫) × số CP (triệu) ra triệu ₫; chia 1.000 để về tỷ ₫.
    return ok((price * shares) / 1_000, 'tỷ ₫');
  },
};

/*
 * ── 7. Số Graham ───────────────────────────────────────────────────────────────────────
 */

export const SO_GRAHAM: FormulaModule = {
  spec: {
    id: 'so-graham',
    categoryId: 'valuation',
    name: { vi: 'Số Graham', en: 'Graham number' },
    description: {
      vi: 'Mức giá tối đa Benjamin Graham cho là hợp lý, dựa trên EPS và giá trị sổ sách.',
      en: 'The maximum price Benjamin Graham considered reasonable, based on EPS and book value.',
    },
    latex: '\\text{Graham} = \\sqrt{22{,}5 \\times EPS \\times BVPS}',
    expression: {
      vi: 'Số Graham = Căn bậc hai của (22,5 × EPS × Giá trị sổ sách mỗi cổ phiếu)',
      en: 'Graham number = Square root of (22.5 × EPS × Book value per share)',
    },
    substitution: '√(22,5 × {eps} × {bvps})',
    symbols: [
      {
        latex: '\\text{Graham}',
        meaning: {
          vi: 'số Graham, tức mức giá tối đa hợp lý theo chuẩn Graham, ₫',
          en: 'Graham number, the maximum reasonable price by Graham’s standard, ₫',
        },
      },
      {
        latex: '22{,}5',
        meaning: {
          vi: 'P/E tối đa 15 nhân P/B tối đa 1,5 mà Graham đặt ra',
          en: 'Graham’s P/E cap of 15 multiplied by his P/B cap of 1.5',
        },
      },
      {
        latex: 'EPS',
        meaning: { vi: 'lợi nhuận trên mỗi cổ phiếu, ₫', en: 'earnings per share, ₫' },
      },
      {
        latex: 'BVPS',
        meaning: { vi: 'giá trị sổ sách trên mỗi cổ phiếu, ₫', en: 'book value per share, ₫' },
      },
    ],
    chartType: 'sensitivity',
    level: 'advanced',
    tags: ['so graham', 'graham number', 'gia tri noi tai', 'dau tu gia tri', 'value investing'],
    resultUnit: '₫',
    variables: [
      numberVar(
        'eps',
        { vi: 'EPS - lợi nhuận trên mỗi cổ phiếu', en: 'EPS - earnings per share' },
        '₫',
        6_050,
        {
          min: -1_000_000,
          max: 1_000_000,
          description: {
            vi: 'Lợi nhuận sau thuế chia cho số cổ phiếu đang lưu hành. Graham gốc dùng EPS bình quân ba năm gần nhất để san phẳng năm đột biến, ô này nhận đúng số bạn nhập, nên muốn theo Graham gốc hãy nhập EPS bình quân ba năm.',
            en: 'Net profit after tax divided by shares outstanding. Graham originally used the average EPS of the last three years to smooth out an unusual year; this field takes exactly the figure you enter, so enter the three-year average EPS to follow Graham’s original.',
          },
        },
      ),
      numberVar(
        'bvps',
        { vi: 'Giá trị sổ sách / CP (BVPS)', en: 'Book value / share (BVPS)' },
        '₫',
        24_800,
        {
          min: -1_000_000,
          max: 10_000_000,
          description: {
            vi: 'Vốn chủ sở hữu chia cho số cổ phiếu đang lưu hành.',
            en: 'Shareholders’ equity divided by shares outstanding.',
          },
        },
      ),
    ],
    dependsOn: [
      { formulaId: 'eps-co-ban', variableKey: 'eps' },
      { formulaId: 'bvps', variableKey: 'bvps' },
    ],
    explanation: {
      meaning: {
        vi: 'Trần giá gộp hai giới hạn Graham đặt ra: P/E không quá 15 và P/B không quá 1,5 (15 × 1,5 = 22,5).',
        en: 'A price ceiling combining two limits Graham set: P/E no more than 15 and P/B no more than 1.5 (15 × 1.5 = 22.5).',
      },
      whenToUse: {
        vi: 'Dùng khi bạn lọc nhanh một danh sách dài công ty làm ăn ổn định lâu năm và muốn có cho từng mã một mức giá trần thận trọng, chỉ từ lợi nhuận và giá trị sổ sách.',
        en: 'Use it when you are quickly screening a long list of steady, long-established companies and want a cautious price ceiling for each ticker, worked out only from its earnings and book value per share.',
      },
      howToRead: {
        vi: 'So với giá thị trường hiện tại của mã: giá đang thấp hơn số Graham nghĩa là cổ phiếu còn nằm dưới mức giá trần thận trọng theo chuẩn Graham, giá cao hơn là đã vượt trần ấy, tức đắt theo chuẩn này.',
        en: "Compared with the stock's current market price: a price below the Graham number means the stock is still under the cautious ceiling set by Graham's standard, and a price above it means it has broken through that ceiling and is expensive by this standard.",
      },
      commonMistakes: {
        vi: 'Áp cho doanh nghiệp tăng trưởng hoặc công ty công nghệ ít tài sản hữu hình - chuẩn 22,5 sinh ra cho doanh nghiệp truyền thống ổn định.',
        en: 'Applying it to growth companies or tech companies with few tangible assets - the 22.5 standard was designed for stable, traditional businesses.',
      },
    },
    example: {
      title: {
        vi: 'FPT: EPS 5.867 ₫, giá trị sổ sách 23.246 ₫/CP tại 30/06/2026',
        en: 'FPT: EPS 5,867 ₫, book value 23,246 ₫/share as of 2026-06-30',
      },
      inputs: { eps: 5_867, bvps: 23_246 },
      expected: 55_395.36,
      note: {
        vi: 'So với giá FPT phiên 11/09/2026 là 72.700 ₫: số Graham 55.395,36 ₫ thấp hơn 23,80%, tức giá đã vượt mức trần thận trọng theo chuẩn Graham. Lý do nằm ở giá trị sổ sách, giá gấp 3,13 lần mức 23.246 ₫ mỗi cổ phiếu, quá xa mức 1,5 lần Graham đặt ra, còn P/E 12,39 lần vẫn dưới mức 15.',
        en: 'Compared with FPT’s 2026-09-11 price of 72,700 ₫: a Graham number of 55,395.36 ₫ is 23.80% lower, so the price has already passed the cautious ceiling of Graham’s standard. The reason lies in book value, with the price at 3.13 times the 23,246 ₫ of book value per share, far above the 1.5 times Graham set, while the P/E of 12.39 times is still under the 15 mark.',
      },
      source: {
        vi: 'stockanalysis.com, EPS bốn quý gần nhất và BVPS 30/06/2026 của CTCP FPT (mã FPT).',
        en: 'stockanalysis.com, FPT Corp’s (ticker FPT) last-four-quarters EPS and 2026-06-30 BVPS.',
      },
    },
    tests: [
      {
        name: 'ca thường: EPS 6.050 ₫ và BVPS 24.800 ₫',
        inputs: { eps: 6_050, bvps: 24_800 },
        expected: 58_102.5,
        tolerance: 1,
      },
      {
        name: 'EPS 3.000 ₫ và BVPS 15.000 ₫',
        inputs: { eps: 3_000, bvps: 15_000 },
        expected: 31_819.81,
        tolerance: 1,
      },
      {
        name: 'doanh nghiệp lỗ thì không có số Graham',
        inputs: { eps: -1_200, bvps: 24_800 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'vốn chủ sở hữu âm cũng không tính được',
        inputs: { eps: 6_050, bvps: -5_000 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_INTELLIGENT_INVESTOR, SOURCE_SECURITY_ANALYSIS],
  },
  calc: (v) => {
    const eps = v('eps');
    const bvps = v('bvps');

    if (eps <= 0) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          meaningless(
            {
              vi: 'Số Graham cần EPS dương - doanh nghiệp đang lỗ hoặc không có lợi nhuận thì căn bậc hai không có nghĩa.',
              en: 'The Graham number needs a positive EPS - for a loss-making or unprofitable company, the square root has no meaning.',
            },
            {
              vi: 'Dùng NCAV trên cổ phiếu hoặc P/B để đánh giá doanh nghiệp đang lỗ.',
              en: 'Use net current asset value per share or P/B to assess a loss-making company.',
            },
          ),
          'eps',
          EPS_LON_HON_0,
        ),
      };
    }

    if (bvps <= 0) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          meaningless(
            {
              vi: 'Số Graham cần giá trị sổ sách dương - vốn chủ sở hữu đang âm hoặc bằng 0.',
              en: 'The Graham number needs a positive book value - shareholders’ equity is negative or zero.',
            },
            {
              vi: 'Xem lại bảng cân đối kế toán trước khi định giá theo trường phái giá trị.',
              en: 'Review the balance sheet before applying value-investing valuation.',
            },
          ),
          'bvps',
          {
            vi: 'Giá trị sổ sách / CP lớn hơn 0.',
            en: 'Book value / share must be greater than 0.',
          },
        ),
      };
    }

    return ok(Math.sqrt(22.5 * eps * bvps), '₫');
  },
};

/*
 * ── 8. NCAV trên cổ phiếu ──────────────────────────────────────────────────────────────
 */

export const NCAV: FormulaModule = {
  spec: {
    id: 'ncav-tren-co-phieu',
    categoryId: 'valuation',
    name: { vi: 'NCAV trên cổ phiếu', en: 'NCAV per share' },
    description: {
      vi: 'Giá trị tài sản ngắn hạn còn lại cho mỗi cổ phiếu sau khi trả hết mọi khoản nợ.',
      en: 'The current-asset value left per share after paying off every liability.',
    },
    latex: 'NCAV = \\frac{\\text{TSNH} - \\text{Tổng nợ}}{N} \\times 1000',
    expression: {
      vi: 'NCAV mỗi cổ phiếu = (Tài sản ngắn hạn − Tổng nợ phải trả) ÷ Số cổ phiếu lưu hành × 1.000',
      en: 'NCAV per share = (Current assets − Total liabilities) ÷ Shares outstanding × 1,000',
    },
    substitution: '({currentAssets} − {totalLiabilities}) ÷ {shares} × 1000',
    symbols: [
      {
        latex: 'NCAV',
        meaning: {
          vi: 'giá trị tài sản ngắn hạn ròng trên mỗi cổ phiếu, ₫',
          en: 'net current asset value per share, ₫',
        },
      },
      {
        latex: '\\text{TSNH}',
        meaning: { vi: 'tài sản ngắn hạn, tỷ ₫', en: 'current assets, billion ₫' },
      },
      {
        latex: '\\text{Tổng nợ}',
        meaning: { vi: 'tổng nợ phải trả, tỷ ₫', en: 'total liabilities, billion ₫' },
      },
      {
        latex: 'N',
        meaning: {
          vi: 'số cổ phiếu lưu hành, triệu CP',
          en: 'shares outstanding, in millions of shares',
        },
      },
      {
        latex: '1000',
        meaning: {
          vi: 'đổi tỷ ₫ chia triệu CP thành ₫ trên mỗi cổ phiếu',
          en: 'converts billion ₫ per million shares into ₫ per share',
        },
      },
    ],
    chartType: 'waterfall',
    /*
     * Chặng phải là số TRÊN MỖI CỔ PHIẾU, không phải tài sản và nợ thô.
     *
     * Công thức này có phép CHIA sau phép trừ, nên khai thẳng `currentAssets` và `totalLiabilities`
     * là hai cột đơn vị `tỷ ₫` cộng lại ra 2.200 trong khi kết quả là 18.644 `₫/CP` — lệch bốn chữ
     * số và lệch cả đơn vị. Bất biến "tổng các chặng bằng kết quả" bắt đúng ca này, nên hai số dưới
     * đây được chia sẵn ở `calc` rồi mới đưa lên hình.
     */
    breakdown: [
      {
        key: 'assetsPerShare',
        sign: 1,
        /* Nhãn tiếng Anh rút ngắn 26/10/2026: quá 19 ký tự, bị cắt trên thanh ngang. */
        shortLabel: { vi: 'TSNH mỗi CP', en: 'Current assets' },
      },
      {
        key: 'liabilitiesPerShare',
        sign: -1,
        shortLabel: { vi: 'Trừ nợ mỗi CP', en: 'Less liabilities' },
      },
    ],
    breakdownTotal: { vi: 'NCAV', en: 'NCAV' },
    level: 'advanced',
    tags: ['ncav', 'net net', 'graham', 'tai san ngan han', 'dau tu gia tri'],
    resultUnit: '₫',
    variables: [
      numberVar(
        'currentAssets',
        { vi: 'Tài sản ngắn hạn (TSNH)', en: 'Current assets' },
        'tỷ ₫',
        4_800,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Tiền, phải thu, hàng tồn kho - mục A trên bảng cân đối kế toán.',
            en: 'Cash, receivables, inventory - section A on the balance sheet.',
          },
        },
      ),
      numberVar(
        'totalLiabilities',
        { vi: 'Tổng nợ phải trả', en: 'Total liabilities' },
        'tỷ ₫',
        2_600,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Toàn bộ nợ ngắn hạn và dài hạn, không riêng nợ vay.',
            en: 'All short-term and long-term liabilities, not just borrowed debt.',
          },
        },
      ),
      sharesOutstanding,
    ],
    explanation: {
      meaning: {
        vi: 'Phép định giá bi quan nhất của Graham: coi tài sản dài hạn bằng 0, chỉ tính tài sản ngắn hạn trừ hết nợ.',
        en: 'Graham’s most pessimistic valuation: treat long-term assets as worthless and count only current assets minus all liabilities.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn thấy cổ phiếu rơi giá sâu và muốn biết nếu công ty dừng hẳn, chỉ gom tiền mặt, tiền khách còn thiếu, hàng tồn kho trả hết nợ, thì mỗi cổ phiếu còn bao nhiêu.',
        en: 'Use it when you see a stock fall very hard and want to know what each share would still be worth if the company shut down and paid off all its debts using only its cash, the money customers still owe it and its inventory.',
      },
      howToRead: {
        vi: 'So với giá thị trường hiện tại của mã: giá thấp hơn nghĩa là cổ phiếu đang bán rẻ hơn cả phần tài sản ngắn hạn đã trừ hết nợ, cao hơn là thị trường trả thêm cho nhà xưởng và lợi nhuận sau này. Số âm không phải lỗi, chỉ là tổng nợ lớn hơn tài sản ngắn hạn.',
        en: "Compared with the stock's current market price: a lower price means the share sells for less than its current assets net of every debt, and a higher price means the market is paying extra for factories and future profit. A negative figure is not an error and only means total liabilities exceed current assets.",
      },
      commonMistakes: {
        vi: 'Quên rằng phải thu và hàng tồn kho có thể không thu hồi đủ giá trị sổ sách - Graham còn khuyên chỉ mua dưới hai phần ba NCAV.',
        en: 'Forgetting that receivables and inventory may not recover their full book value - Graham himself recommended buying only below two-thirds of NCAV.',
      },
    },
    example: {
      title: {
        vi: 'FPT: tài sản ngắn hạn 45.702 tỷ ₫, tổng nợ phải trả 32.738,4 tỷ ₫, 1.714,33 triệu CP (30/06/2026)',
        en: 'FPT: current assets 45,702 billion ₫, total liabilities 32,738.4 billion ₫, 1,714.33 million shares (2026-06-30)',
      },
      inputs: { currentAssets: 45_702, totalLiabilities: 32_738.4, shares: 1_714.33 },
      expected: 7_561.9,
      note: {
        vi: 'So với giá FPT phiên 11/09/2026 là 72.700 ₫: NCAV 7.561,9 ₫ chỉ bằng 10,40% giá ấy, nghĩa là ngoài phần tài sản ngắn hạn còn lại sau khi trừ hết nợ, thị trường đang trả thêm 65.138,1 ₫ mỗi cổ phiếu cho tài sản dài hạn và lợi nhuận FPT sẽ làm ra sau này.',
        en: 'Compared with FPT’s 2026-09-11 price of 72,700 ₫: an NCAV of 7,561.9 ₫ is only 10.40% of it, meaning that beyond the current assets left after paying off all liabilities, the market is paying 65,138.1 ₫ more per share for long-term assets and the profit FPT will earn later.',
      },
      source: {
        vi: 'CafeF, bảng cân đối kế toán CTCP FPT (mã FPT) quý 2/2026.',
        en: 'CafeF, FPT Corp’s (ticker FPT) Q2/2026 balance sheet.',
      },
    },
    tests: [
      {
        name: 'ca thường: TSNH 4.800, nợ 2.600, 118 triệu CP',
        inputs: { currentAssets: 4_800, totalLiabilities: 2_600, shares: 118 },
        expected: 18_644.07,
        tolerance: 1,
      },
      {
        name: 'nợ vượt tài sản ngắn hạn thì NCAV âm: không phải net-net, vẫn là con số thật',
        inputs: { currentAssets: 1_000, totalLiabilities: 1_500, shares: 100 },
        expected: -5_000,
        tolerance: 1,
      },
      {
        name: 'số cổ phiếu bằng 0: chia cho 0',
        inputs: { currentAssets: 4_800, totalLiabilities: 2_600, shares: 0 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
    ],
    source: [SOURCE_SECURITY_ANALYSIS, SOURCE_INTELLIGENT_INVESTOR],
  },
  calc: (v) => {
    const shares = v('shares');

    if (shares <= 0) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          divideByZero(
            { vi: 'NCAV trên cổ phiếu', en: 'NCAV per share' },
            { vi: 'Số cổ phiếu lưu hành', en: 'shares outstanding' },
            {
              vi: 'Nhập số cổ phiếu đang lưu hành lớn hơn 0.',
              en: 'Enter a number of shares outstanding greater than 0.',
            },
          ),
          'shares',
          SO_CP_LON_HON_0,
        ),
      };
    }

    // (tỷ ₫) ÷ (triệu CP) ra nghìn ₫/CP; nhân 1.000 để về ₫/CP.
    const assetsPerShare = (v('currentAssets') / shares) * 1_000;
    const liabilitiesPerShare = (v('totalLiabilities') / shares) * 1_000;

    return ok(assetsPerShare - liabilitiesPerShare, '₫', {
      extras: { assetsPerShare, liabilitiesPerShare },
    });
  },
};

/*
 * ── 9. Tỷ suất lợi nhuận trên giá ──────────────────────────────────────────────────────
 */

export const TY_SUAT_LOI_NHUAN_TREN_GIA: FormulaModule = {
  spec: {
    id: 'ty-suat-loi-nhuan-tren-gia',
    categoryId: 'valuation',
    name: { vi: 'Tỷ suất lợi nhuận trên giá', en: 'Earnings yield' },
    description: {
      vi: 'Mỗi 100 đồng bỏ ra mua cổ phiếu đang tạo ra bao nhiêu đồng lợi nhuận - nghịch đảo của P/E.',
      en: 'How much profit each 100 dong spent buying the stock generates - the inverse of P/E.',
    },
    latex: 'E/P = \\frac{EPS}{P} \\times 100\\%',
    expression: {
      vi: 'Tỷ suất lợi nhuận trên giá = EPS ÷ Giá thị trường × 100',
      en: 'Earnings yield = EPS ÷ Market price × 100',
    },
    substitution: '{eps} ÷ {price} × 100',
    symbols: [
      {
        latex: 'E/P',
        meaning: { vi: 'tỷ suất lợi nhuận trên giá, %', en: 'earnings yield, %' },
      },
      {
        latex: 'EPS',
        meaning: { vi: 'lợi nhuận trên mỗi cổ phiếu, ₫', en: 'earnings per share, ₫' },
      },
      {
        latex: 'P',
        meaning: { vi: 'giá thị trường một cổ phiếu, ₫', en: 'market price of one share, ₫' },
      },
      {
        latex: '100\\%',
        meaning: { vi: 'đổi tỷ lệ ra phần trăm', en: 'converts the ratio to a percentage' },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['earnings yield', 'ty suat loi nhuan', 'nghich dao pe', 'e p', 'so voi lai suat'],
    resultUnit: '%',
    variables: [
      numberVar(
        'eps',
        { vi: 'EPS - lợi nhuận trên mỗi cổ phiếu', en: 'EPS - earnings per share' },
        '₫',
        6_050,
        {
          min: -1_000_000,
          max: 1_000_000,
          description: {
            vi: 'Lợi nhuận sau thuế của bốn quý gần nhất chia cho số cổ phiếu đang lưu hành. Đừng dán EPS của một quý hoặc nửa năm.',
            en: 'Net income of the last four quarters divided by the number of shares outstanding. Do not paste the EPS of one quarter or six months.',
          },
        },
      ),
      sharePrice,
    ],
    dependsOn: [{ formulaId: 'eps-co-ban', variableKey: 'eps' }],
    explanation: {
      meaning: {
        vi: 'Đảo ngược P/E thành một tỷ suất phần trăm, để so trực tiếp cổ phiếu với lãi suất tiền gửi hay trái phiếu.',
        en: 'Flips P/E into a percentage yield, so a stock can be compared directly with a deposit rate or bond yield.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn có tiền nhàn rỗi, nhìn lãi suất ngân hàng rồi nhìn một cổ phiếu, và muốn biết ở giá hôm nay, mỗi năm công ty làm ra bao nhiêu lợi nhuận trên số tiền bỏ ra.',
        en: "Use it when you have idle cash, look at the bank's deposit rate and then at a stock, and want to know how much profit the company earns each year for every dong you would pay at today's price.",
      },
      howToRead: {
        vi: 'So với lãi suất tiết kiệm kỳ hạn một năm: cao hơn nghĩa là lợi nhuận công ty làm ra một năm, tính trên giá bạn trả, nhiều hơn tiền lãi cùng số tiền ấy gửi ngân hàng, thấp hơn là ít hơn. Số âm nghĩa là công ty đang lỗ.',
        en: 'Compared with the one-year savings deposit rate: higher means the profit the company earns in a year, measured against the price you pay, is more than the interest the same money would earn in a bank, and lower means less. A negative figure means the company is making a loss.',
      },
      commonMistakes: {
        vi: 'Coi tỷ suất này là tiền thật về túi - doanh nghiệp thường chỉ chia một phần lợi nhuận làm cổ tức, phần còn lại giữ lại tái đầu tư.',
        en: 'Treating this yield as actual cash in hand - a company usually pays out only part of its profit as dividends and retains the rest for reinvestment.',
      },
    },
    example: {
      title: {
        vi: 'FPT: EPS 5.867 ₫, giá 72.700 ₫ phiên 11/09/2026',
        en: 'FPT: EPS 5,867 ₫, price 72,700 ₫ at the 2026-09-11 close',
      },
      inputs: { eps: 5_867, price: 72_700 },
      expected: 8.0702,
      note: {
        vi: 'So với lãi tiết kiệm kỳ hạn một năm: 8,07% nghĩa là mỗi 100 ₫ trả cho cổ phiếu FPT ở giá 72.700 ₫ ứng với 8,07 ₫ lợi nhuận công ty làm ra một năm, nhiều hơn tiền lãi nếu lãi suất gửi của bạn dưới 8,07%. Nhưng 8,07 ₫ ấy không về túi bạn hết, vì công ty chỉ chia một phần làm cổ tức.',
        en: 'Compared with a one-year savings rate: 8.07% means each 100 ₫ paid for FPT shares at 72,700 ₫ corresponds to 8.07 ₫ of profit the company earns in a year, more than the interest if your deposit rate is under 8.07%. But those 8.07 ₫ do not all reach your pocket, because the company pays out only part of it as dividends.',
      },
      source: {
        vi: 'Investing.com, giá phiên 11/09/2026 và EPS bốn quý gần nhất của CTCP FPT (mã FPT).',
        en: 'Investing.com, FPT Corp’s (ticker FPT) 2026-09-11 close and last-four-quarters EPS.',
      },
    },
    tests: [
      {
        name: 'ca thường: nghịch đảo ví dụ P/E của WF-03',
        inputs: { eps: 6_050, price: 92_000 },
        expected: 6.58,
      },
      {
        name: 'EPS 5.000 ₫ với giá 40.000 ₫ cho tỷ suất 12,5%',
        inputs: { eps: 5_000, price: 40_000 },
        expected: 12.5,
      },
      {
        name: 'giá bằng 0: chia cho 0',
        inputs: { eps: 6_050, price: 0 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        /*
         * EPS âm KHÔNG phải ca vô nghĩa: E/P là tỷ lệ đơn nên giữ nguyên dấu, và đây đúng là lý do
         * kinh điển người ta dùng E/P thay P/E khi mẫu so sánh có công ty lỗ (P/E thì đảo ngược
         * thứ hạng, E/P thì không). −1.200 ÷ 92.000 × 100 = −1,3%.
         */
        name: 'doanh nghiệp lỗ cho tỷ suất âm: vẫn là con số đọc được, khác P/E',
        inputs: { eps: -1_200, price: 92_000 },
        expected: -1.3,
      },
    ],
    source: [SOURCE_CFA],
  },
  calc: (v) => {
    const price = v('price');
    const eps = v('eps');

    if (price === 0) {
      /* Ô giá có `min: 0`, nên "lớn hơn 0" đúng trọn với nhánh `=== 0` này. */
      return {
        value: null,
        unit: '%',
        warning: atField(
          divideByZero(
            { vi: 'tỷ suất lợi nhuận trên giá', en: 'earnings yield' },
            { vi: 'Giá thị trường', en: 'market price' },
            {
              vi: 'Nhập giá đóng cửa gần nhất của cổ phiếu.',
              en: 'Enter the most recent closing price of the share.',
            },
          ),
          'price',
          GIA_THI_TRUONG_LON_HON_0,
        ),
      };
    }

    /*
     * KHÔNG chặn EPS ≤ 0. E/P là một TỶ LỆ ĐƠN (EPS ÷ Giá), không phải bội số nghịch đảo như P/E:
     * nó giữ nguyên dấu, nên doanh nghiệp lỗ cho ra một tỷ suất ÂM đọc được — và đó đúng là lý do
     * kinh điển E/P được ưa dùng hơn P/E khi mẫu so sánh có công ty lỗ (P/E đảo ngược thứ hạng,
     * E/P thì không). Chặn ở đây còn mâu thuẫn với chính "Khi nào dùng" và "Cách đọc kết quả" của
     * công thức, vốn dạy đem tỷ suất này so thẳng với lãi suất tiết kiệm — đúng lúc nó âm là lúc
     * phép so ấy nói được nhiều nhất.
     */
    return ok((eps / price) * 100, '%');
  },
};

/*
 * ── 10. Giá mục tiêu ───────────────────────────────────────────────────────────────────
 *
 * Cố ý ĐỘC LẬP, không phải một mắt xích của chuỗi FR-15: ứng viên cạnh duy nhất là
 * `pe → targetPe`, nhưng P/E hiện tại khác hẳn P/E mục tiêu về ý nghĩa — nối chúng bằng
 * `dependsOn` là dạy sai người dùng rằng hai con số đó là một. Xem `formulas/README.md`
 * mục "Còn thiếu".
 */

export const GIA_MUC_TIEU: FormulaModule = {
  spec: {
    id: 'gia-muc-tieu',
    categoryId: 'valuation',
    name: { vi: 'Giá mục tiêu', en: 'Target price' },
    description: {
      vi: 'Mức giá kỳ vọng nếu thị trường định giá cổ phiếu theo đúng P/E mục tiêu đã chọn.',
      en: 'The expected price if the market values the stock exactly at the chosen target P/E.',
    },
    latex: 'P_{\\text{mục tiêu}} = P/E_{\\text{mục tiêu}} \\times EPS',
    expression: {
      vi: 'Giá mục tiêu = P/E mục tiêu × EPS',
      en: 'Target price = Target P/E × EPS',
    },
    substitution: '{targetPe} × {eps}',
    symbols: [
      {
        latex: 'P_{\\text{mục tiêu}}',
        meaning: { vi: 'giá mục tiêu, ₫', en: 'target price, ₫' },
      },
      {
        latex: 'P/E_{\\text{mục tiêu}}',
        meaning: {
          vi: 'P/E mục tiêu, tức bội số kỳ vọng thị trường sẽ trả, lần',
          en: 'target P/E, the multiple the market is expected to pay, in times',
        },
      },
      {
        latex: 'EPS',
        meaning: {
          vi: 'lợi nhuận trên mỗi cổ phiếu hiện tại, ₫',
          en: 'current earnings per share, ₫',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['gia muc tieu', 'target price', 'dinh gia', 'pe muc tieu'],
    resultUnit: '₫',
    variables: [
      numberVar('targetPe', { vi: 'P/E mục tiêu', en: 'Target P/E' }, 'lần', 15, {
        min: 0,
        max: 1_000,
        description: {
          vi: 'Bội số P/E kỳ vọng thị trường sẽ trả, ví dụ P/E trung bình ngành.',
          en: 'The P/E multiple the market is expected to pay, for example the industry average P/E.',
        },
      }),
      numberVar(
        'eps',
        { vi: 'EPS - lợi nhuận trên mỗi cổ phiếu', en: 'EPS - earnings per share' },
        '₫',
        6_050,
        {
          min: -1_000_000,
          max: 1_000_000,
          description: {
            vi: 'Lợi nhuận sau thuế của bốn quý gần nhất chia cho số cổ phiếu đang lưu hành. Đừng dán EPS của một quý hoặc nửa năm.',
            en: 'Net income of the last four quarters divided by the number of shares outstanding. Do not paste the EPS of one quarter or six months.',
          },
        },
      ),
    ],
    dependsOn: [{ formulaId: 'eps-co-ban', variableKey: 'eps' }],
    explanation: {
      meaning: {
        vi: 'Mức giá cổ phiếu sẽ có nếu thị trường định giá đúng theo một P/E mục tiêu do người dùng chọn, giữ nguyên EPS hiện tại.',
        en: 'The price the stock would reach if the market valued it at a user-chosen target P/E, holding current EPS constant.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn cầm một cổ phiếu và muốn tính sẵn giá chốt lời, nếu thị trường trả cho mỗi đồng lợi nhuận của nó ngang công ty cùng ngành hay ngang chính nó những năm trước.',
        en: 'Use it when you hold a stock and want to work out a take-profit price in advance, assuming the market pays as much for each dong of its profit as it does for industry peers or did for the stock itself in past years.',
      },
      howToRead: {
        vi: 'So với giá thị trường hiện tại của mã: giá mục tiêu cao hơn nghĩa là hôm nay thị trường đang trả cho mỗi đồng lợi nhuận ít hơn mức bạn chọn, thấp hơn là đang trả nhiều hơn, còn khoảng chênh cho biết giá phải đi bao xa để khớp đúng mức ấy.',
        en: "Compared with the stock's current market price: a higher target means the market today pays less for each dong of profit than the multiple you chose, a lower one means it already pays more, and the gap shows how far the price would have to move to match your multiple exactly.",
      },
      commonMistakes: {
        vi: 'Lấy P/E mục tiêu từ một doanh nghiệp khác ngành, hoặc quên rằng giá mục tiêu tính trên EPS HIỆN TẠI, mà EPS có thể đổi trước khi P/E kịp đạt mức mục tiêu.',
        en: 'Taking the target P/E from a company in a different industry, or forgetting that the target price is based on CURRENT EPS, and EPS can change before P/E reaches the target level.',
      },
    },
    example: {
      title: {
        vi: 'FPT: EPS 5.867 ₫, P/E mục tiêu 15 lần theo trung bình lịch sử',
        en: 'FPT: EPS 5,867 ₫, target P/E of 15x from its historical average',
      },
      inputs: { eps: 5_867, targetPe: 15 },
      expected: 88_005,
      note: {
        vi: 'So với giá FPT phiên 11/09/2026 là 72.700 ₫: giá mục tiêu 88.005 ₫ cao hơn 21,05%, nghĩa là hôm ấy giá mỗi cổ phiếu chỉ bằng 12,39 lần lợi nhuận một năm của nó, thấp hơn mức 15 lần theo trung bình lịch sử của FPT. Mỗi 1 lần chọn cao hay thấp hơn mức 15 lần ấy làm giá mục tiêu đổi 5.867 ₫.',
        en: 'Compared with FPT’s 2026-09-11 price of 72,700 ₫: a target price of 88,005 ₫ is 21.05% higher, meaning the share price that day was only 12.39 times a year’s earnings per share, below the 15 times of FPT’s historical average. Each 1 times chosen above or below that 15 times moves the target price by 5,867 ₫.',
      },
      source: {
        vi: 'stockanalysis.com, EPS bốn quý gần nhất của CTCP FPT (mã FPT); so với giá phiên 11/09/2026.',
        en: 'stockanalysis.com, FPT Corp’s (ticker FPT) last-four-quarters EPS; compared with the 2026-09-11 close.',
      },
    },
    tests: [
      {
        name: 'ca thường: EPS 6.050 ₫ với P/E mục tiêu 18 lần',
        inputs: { eps: 6_050, targetPe: 18 },
        expected: 108_900,
      },
      {
        name: 'P/E mục tiêu thấp hơn P/E hiện tại thì giá mục tiêu thấp hơn thị giá',
        inputs: { eps: 6_050, targetPe: 10 },
        expected: 60_500,
      },
      {
        name: 'doanh nghiệp đang lỗ thì không có giá mục tiêu theo P/E',
        inputs: { eps: -1_200, targetPe: 15 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'P/E mục tiêu bằng 0 hoặc âm không phải một kỳ vọng hợp lý',
        inputs: { eps: 6_050, targetPe: 0 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CFA],
  },
  calc: (v) => {
    const eps = v('eps');
    const targetPe = v('targetPe');

    if (eps <= 0) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          meaningless(
            {
              vi: 'Giá mục tiêu cần EPS dương; nhân P/E mục tiêu với lợi nhuận âm hoặc bằng 0 không cho ra một mức giá có nghĩa.',
              en: 'Target price needs a positive EPS; multiplying the target P/E by zero or negative earnings does not give a meaningful price.',
            },
            {
              vi: 'Dùng NCAV trên cổ phiếu hoặc P/B để định giá doanh nghiệp đang lỗ.',
              en: 'Use net current asset value per share or P/B to value a loss-making company.',
            },
          ),
          'eps',
          EPS_LON_HON_0,
        ),
      };
    }

    if (targetPe <= 0) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          meaningless(
            {
              vi: 'P/E mục tiêu phải dương - một mức bội số bằng 0 hoặc âm không phải là kỳ vọng định giá hợp lý.',
              en: 'The target P/E must be positive - a multiple of zero or negative is not a reasonable valuation expectation.',
            },
            {
              vi: 'Nhập một P/E mục tiêu dương, ví dụ P/E trung bình ngành hoặc P/E lịch sử của chính cổ phiếu.',
              en: 'Enter a positive target P/E, for example the industry average P/E or the stock’s own historical P/E.',
            },
          ),
          'targetPe',
          { vi: 'P/E mục tiêu lớn hơn 0.', en: 'Target P/E must be greater than 0.' },
        ),
      };
    }

    return ok(targetPe * eps, '₫');
  },
};

/** Mười công thức bội số & so sánh của nhóm Định giá. */
export const VALUATION_MULTIPLE_FORMULAS: ReadonlyArray<FormulaModule> = [
  PS,
  EV,
  EV_EBITDA,
  EV_SALES,
  PEG,
  VON_HOA,
  SO_GRAHAM,
  NCAV,
  TY_SUAT_LOI_NHUAN_TREN_GIA,
  GIA_MUC_TIEU,
];
