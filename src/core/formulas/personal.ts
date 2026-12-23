/**
 * Tầng DOMAIN — nhóm tài chính cá nhân: vay nợ và tiết kiệm (gói WBS 5.1.4).
 *
 * Sáu công thức: ba của nhóm Vay nợ (đúng `expectedCount` của SRS 3.8) và ba của nhóm
 * Tiết kiệm. Màn WF-14 dựng trên ba công thức vay nợ.
 *
 * Con số kiểm chứng lấy từ hai nguồn độc lập:
 *   · WF-14 — vay 800 triệu, 9,5%/năm, 20 năm, trả niên kim;
 *   · tài liệu "FORMULAS & UNIT TEST" của bộ FINANCE CALC — các ca UT-CI-01 và tương đương.
 *
 * Quy ước lãi suất: mọi biến `%` nhập theo mức người đọc thấy trên hợp đồng (9,5 nghĩa là
 * 9,5%/năm), đổi sang lãi suất kỳ ở trong thân hàm — cùng quy ước CON-05 với MarketConfig.
 */

import { ok } from '../calc-output';
import type { CalcValues, ColumnData, ColumnView, FormulaModule } from '../calc/types';
import { tenTran, vuotTran } from '../tran-ket-qua';
import { atField, divideByZero, vuotQuyMo } from '../warnings';
import {
  SOURCE_CORPORATE_FINANCE,
  SO_DU_TUNG_NAM,
  mocCuoiNam,
  nhomSoDuTheoNam,
  numberVar,
  sliderVar,
  withSymbol,
} from './shared';

/*
 * ── Biến dùng chung ────────────────────────────────────────────────────────────────────
 * WF-14 vẽ ba thanh trượt kèm nhãn min–max, nên ba biến chính khai type 'slider'.
 */

/*
 * Lớn hơn 0, tới 1.000.000 tỷ ₫ (16/11/2026). Điều kiện của công thức chỉ là khoản vay lớn hơn 0:
 * chia cho số kỳ, nhân lãi suất kỳ, không có ngưỡng nào khác. Khoảng cũ (100 triệu tới 10 tỷ, nới từ
 * 2 tỷ ngày 16/09/2026 vì ví dụ là khoản vay 3 tỷ có thật) là khoảng cho tay kéo; lượt đầu bỏ thanh
 * trượt từng đặt min 1 triệu và chủ dự án hỏi ngay _"tại sao lại phải cố định nhỏ nhất là 1 triệu ?"_,
 * rồi chốt câu báo _"Số tiền vay lớn hơn 0"_ — nên min 0 kèm `positive`, không phải min 1 ₫.
 * Trần chỉ để con số còn in được trong ô. `step` (10 triệu) chỉ còn là việc của biểu đồ.
 */
const loanAmount = sliderVar(
  'amount',
  { vi: 'Số tiền vay', en: 'Loan amount' },
  '₫',
  800_000_000,
  0,
  1_000_000_000_000,
  10_000_000,
  {
    positive: true,
    description: {
      vi: 'Dư nợ gốc ban đầu của khoản vay.',
      en: 'The initial principal balance of the loan.',
    },
  },
);

const loanRate = sliderVar(
  'rate',
  { vi: 'Lãi suất / năm', en: 'Interest rate / year' },
  '%',
  9.5,
  0,
  100,
  0.1,
  {
    description: {
      vi: 'Lãi suất danh nghĩa theo năm ghi trên hợp đồng. Lãi tính theo tháng tròn, còn ngân hàng có thể tính theo số ngày thực tế chia 365, nên tiền lãi chênh nhẹ.',
      en: 'The nominal annual interest rate stated in the contract. Interest is counted in whole months, while a bank may count actual days over 365, so the interest differs slightly.',
    },
  },
);

const loanYears = sliderVar('years', { vi: 'Kỳ hạn', en: 'Term' }, 'năm', 20, 1, 50, 1, {
  integer: true,
  description: {
    vi: 'Thời gian trả nợ. Mỗi năm 12 kỳ trả hằng tháng.',
    en: 'The repayment period. Each year has 12 monthly installments.',
  },
});

/** Bộ số của WF-14, dùng lại cho `example` và `tests` của cả ba công thức vay nợ. */
const WF14 = { amount: 800_000_000, rate: 9.5, years: 20 } as const;

/** Lãi suất một kỳ, mỗi kỳ là một tháng — từ lãi suất năm dạng phần trăm. */
function monthlyRate(annualPercent: number): number {
  return annualPercent / 100 / 12;
}

/*
 * Câu dưới ô Kỳ hạn của ba công thức vay nợ (18/11/2026). Ô đếm năm nguyên (min 1), nên "lớn hơn
 * 0" đúng bằng điều kiện số kỳ làm tròn từ năm × 12 phải dương; nhánh chỉ tới được khi số đi vòng
 * qua miền nhập.
 */
const KY_HAN_DUONG = { vi: 'Kỳ hạn lớn hơn 0.', en: 'Term must be greater than 0.' };

/*
 * ── 1. Trả góp niên kim (EMI) ──────────────────────────────────────────────────────────
 */

export const TRA_GOP_NIEN_KIM: FormulaModule = {
  spec: {
    id: 'tra-gop-nien-kim',
    categoryId: 'loans',
    name: { vi: 'Trả góp niên kim', en: 'Annuity loan payment' },
    description: {
      vi: 'Số tiền như nhau phải trả mỗi tháng cho khoản vay trả góp đều, lãi tính trên dư nợ còn lại.',
      en: 'The same amount due every month on a level-payment installment loan, with interest charged on the remaining balance.',
    },
    // Hai nhánh (11/2026): tại i = 0 vế đầu là 0/0, `annuityPayment()` trả P ÷ n.
    latex:
      'EMI = \\frac{P \\cdot i \\,(1+i)^n}{(1+i)^n - 1}, \\ i \\ne 0 \\qquad EMI = \\frac{P}{n}, \\ i = 0',
    expression: {
      vi: 'Trả hằng tháng = Số tiền vay × Lãi suất kỳ × (1 + Lãi suất kỳ)^Số kỳ ÷ [(1 + Lãi suất kỳ)^Số kỳ − 1], khi Lãi suất kỳ khác 0\nTrả hằng tháng = Số tiền vay ÷ Số kỳ, khi Lãi suất kỳ = 0',
      en: 'Monthly payment = Loan amount × Period rate × (1 + Period rate)^Number of periods ÷ [(1 + Period rate)^Number of periods − 1], when the period rate is not 0\nMonthly payment = Loan amount ÷ Number of periods, when the period rate = 0',
    },
    substitutionDerived: { i: '{rate} ÷ 100 ÷ 12', n: '{years} × 12' },
    substitution: '{amount} × {i} × (1 + {i})^{n} ÷ ((1 + {i})^{n} − 1)',
    substitutionCases: { key: 'rate', byValue: { 0: '{amount} ÷ {n}' } },
    symbols: [
      {
        latex: 'EMI',
        meaning: {
          vi: 'khoản trả cố định hằng tháng, ₫/tháng',
          en: 'fixed monthly payment, ₫ per month',
        },
      },
      { latex: 'P', meaning: { vi: 'số tiền vay ban đầu, ₫', en: 'loan amount, ₫' } },
      {
        latex: 'i',
        meaning: {
          vi: 'lãi suất một kỳ, mỗi kỳ là một tháng, dạng thập phân',
          en: 'rate per period, each period one month, as a decimal',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số kỳ trả, mỗi kỳ là một tháng',
          en: 'number of payment periods, one per month',
        },
      },
      {
        latex: '(1+i)^n - 1',
        meaning: {
          vi: 'tiền lãi kép mà 1 đồng sinh ra sau n kỳ',
          en: 'compound interest that 1 unit earns over n periods',
        },
      },
    ],
    chartType: 'stackedBar',
    /*
     * Bóc tách KỲ ĐẦU, không phải cả kỳ hạn. Khoản trả hằng tháng không đổi suốt 240 kỳ nhưng
     * ruột của nó đổi từng kỳ, và chính câu `howToRead` bên dưới nói điều đó: "những năm đầu
     * phần lớn tiền trả là lãi". Hai cột này là hình của đúng câu ấy — ở kỳ 1 phần lãi cao nhất.
     */
    breakdown: [
      {
        key: 'firstPrincipal',
        sign: 1,
        shortLabel: { vi: 'Gốc kỳ đầu', en: 'Period-1 principal' },
      },
      {
        key: 'firstInterest',
        sign: 1,
        shortLabel: { vi: 'Lãi kỳ đầu', en: 'Period-1 interest' },
      },
    ],
    breakdownTotal: { vi: 'Trả kỳ đầu', en: 'Period-1 payment' },
    level: 'basic',
    isFeatured: true,
    tags: ['tra gop', 'emi', 'nien kim', 'vay mua nha'],
    /*
     * Hình tròn của tổng tiền phải trả CẢ KỲ HẠN: gốc vay và tổng lãi (22/10/2026). Khác bóc tách sẵn
     * có, vốn chia khoản trả KỲ ĐẦU — nên tên tổng nói rõ "cả kỳ hạn", kẻo đọc nhầm thành khoản tháng.
     */
    composition: {
      title: { vi: 'Cơ cấu tổng tiền phải trả', en: 'Total repayment breakdown' },
      /* Rút ngắn 26/10/2026, cùng tên cột tổng của `lich-tra-no`: dài hơn thì bị cắt trên thanh ngang. */
      total: { vi: 'Tổng phải trả', en: 'Total repaid' },
      unit: '₫',
      parts: [
        { key: 'amount' },
        { key: 'totalInterest', label: { vi: 'Tổng tiền lãi', en: 'Total interest' } },
      ],
    },
    resultUnit: '₫/tháng',
    variables: [withSymbol(loanAmount, 'P'), loanRate, loanYears],
    explanation: {
      meaning: {
        vi: 'Khoản tiền giống nhau ở mọi kỳ, trong đó phần lãi giảm dần còn phần gốc tăng dần.',
        en: 'The same amount is paid every period, with the interest portion shrinking and the principal portion growing over time.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn sắp vay mua nhà hay mua xe với cách trả mỗi tháng một khoản như nhau và muốn biết mỗi tháng phải trích ra bao nhiêu để trả ngân hàng.',
        en: 'Use it when you are about to take a home or car loan repaid with the same amount every month and want to know how much you must set aside for the bank each month.',
      },
      howToRead: {
        vi: 'So với số tiền bạn còn dư mỗi tháng sau chi tiêu thiết yếu: thấp hơn nghĩa là tháng nào cũng trả nổi mà không phải cắt bớt sinh hoạt, cao hơn là tháng nào cũng hụt, suốt cả kỳ hạn vay.',
        en: 'Compared with what you have left each month after essential spending: lower means you can meet every payment without cutting back, and higher means you will fall short every month for the whole term of the loan.',
      },
      commonMistakes: {
        vi: 'Chỉ nhìn số tiền hằng tháng thấy vừa sức mà không cộng lại tổng lãi phải trả cả kỳ hạn.',
        en: 'Judging affordability only by the monthly amount, without adding up the total interest paid over the whole term.',
      },
    },
    example: {
      title: {
        vi: 'Vay 3 tỷ ₫ mua nhà ở Hà Nội, 8%/năm, 20 năm, trả niên kim, tháng 3/2026',
        en: 'A 3 billion VND home loan in Hanoi at 8%/year for 20 years, repaid as an annuity, March 2026',
      },
      inputs: { amount: 3_000_000_000, rate: 8, years: 20 },
      expected: 25_093_202.07,
      note: {
        vi: 'So với khoảng 28 triệu ₫/tháng người vay trong trường hợp này phải trả: trả đều ở lãi 8%/năm chỉ cần 25.093.202,07 ₫ mỗi tháng, thấp hơn mức 28 triệu ₫ ấy 2.906.797,93 ₫, nên khoản trả thật không khớp cách trả đều ở mức lãi này. Lãi 8%/năm chỉ cố định 24 tháng đầu, sau đó lãi đổi thì khoản trả mỗi tháng đổi theo.',
        en: 'Compared with the roughly 28 million VND a month the borrower in this case pays: equal payments at 8%/year need only 25,093,202.07 VND a month, 2,906,797.93 VND below that 28 million VND, so the real payment does not match equal payments at this rate. The 8%/year rate is fixed only for the first 24 months, and after that the monthly payment changes whenever the rate does.',
      },
      source: {
        vi: 'VietnamFinance, trường hợp vay mua nhà 3 tỷ ₫ tại Hà Nội, 28/03/2026.',
        en: 'VietnamFinance, a 3 billion VND home-loan case in Hanoi, 2026-03-28.',
      },
    },
    tests: [
      { name: 'ví dụ WF-14', inputs: { ...WF14 }, expected: 7_457_049.5, tolerance: 1 },
      {
        // Không có nhánh này thì mẫu số (1+i)^n − 1 bằng 0 và kết quả ra NaN.
        name: 'lãi suất 0% thì chia đều gốc, không chia cho 0',
        inputs: { amount: 120_000_000, rate: 0, years: 10 },
        expected: 1_000_000,
      },
      {
        name: 'không vay gì thì không phải trả gì',
        inputs: { amount: 0, rate: 9.5, years: 20 },
        expected: 0,
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    const amount = v('amount');
    const payment = annuityPayment(amount, v('rate'), v('years'));
    if (payment === null) {
      return {
        value: null,
        unit: '₫/tháng',
        warning: atField(
          divideByZero(
            { vi: 'khoản trả hằng tháng', en: 'the monthly payment' },
            { vi: 'Kỳ hạn', en: 'Term' },
            { vi: 'Nhập kỳ hạn ít nhất 1 năm.', en: 'Enter a term of at least 1 year.' },
          ),
          'years',
          KY_HAN_DUONG,
        ),
      };
    }

    /*
     * Ruột của kỳ đầu, cho biểu đồ bóc tách. Lãi kỳ 1 tính trên trọn dư nợ gốc, phần còn lại của
     * khoản trả là gốc — nên hai số này cộng lại đúng bằng `payment`, không phải xấp xỉ.
     */
    const firstInterest = amount * monthlyRate(v('rate'));
    /*
     * Tổng lãi cả kỳ hạn = n × EMI − P, đúng dạng đóng mà `lich-tra-no` thay số, cùng phép làm tròn n
     * với `annuityPayment()`. `Math.max`: ở lãi suất 0, (P ÷ n) × n lệch P một hạt bụi âm, và một
     * phần âm làm mục "Cơ cấu tổng tiền phải trả" biến mất. Về toán phần này luôn ≥ 0.
     */
    const n = Math.round(v('years') * 12);
    const totalInterest = Math.max(0, payment * n - amount);
    return ok(payment, '₫/tháng', {
      extras: { firstPrincipal: payment - firstInterest, firstInterest, totalInterest },
    });
  },
  columns: traNoTungNam('annuity'),
};

/**
 * Khoản trả đều mỗi kỳ. Trả null khi số kỳ bằng 0 — nơi gọi đổi thành cảnh báo.
 * Lãi suất 0% có nhánh riêng: công thức niên kim chia cho 0 ở trường hợp đó.
 */
export function annuityPayment(
  amount: number,
  annualPercent: number,
  years: number,
): number | null {
  const n = Math.round(years * 12);
  if (n <= 0) return null;

  const i = monthlyRate(annualPercent);
  if (i === 0) return amount / n;

  const growth = Math.pow(1 + i, n);
  return (amount * i * growth) / (growth - 1);
}

/*
 * ── 2. Trả góp gốc đều ─────────────────────────────────────────────────────────────────
 */

export const TRA_GOP_GOC_DEU: FormulaModule = {
  spec: {
    id: 'tra-gop-goc-deu',
    categoryId: 'loans',
    name: { vi: 'Trả góp gốc đều', en: 'Equal-principal loan payment' },
    description: {
      vi: 'Số tiền phải trả ở kỳ đầu tiên khi trả gốc đều nhau mỗi tháng.',
      en: 'The amount due in the first period when repaying an equal amount of principal each month.',
    },
    latex: 'A_1 = \\frac{P}{n} + P \\cdot i',
    expression: {
      vi: 'Kỳ đầu = Số tiền vay ÷ Số kỳ + Số tiền vay × Lãi suất kỳ',
      en: 'First payment = Loan amount ÷ Number of periods + Loan amount × Period rate',
    },
    substitutionDerived: { i: '{rate} ÷ 100 ÷ 12', n: '{years} × 12' },
    substitution: '{amount} ÷ {n} + {amount} × {i}',
    symbols: [
      {
        latex: 'A_1',
        meaning: {
          vi: 'khoản phải trả ở kỳ đầu tiên, ₫',
          en: 'payment due in the first period, ₫',
        },
      },
      { latex: 'P', meaning: { vi: 'số tiền vay ban đầu, ₫', en: 'loan amount, ₫' } },
      {
        latex: 'n',
        meaning: {
          vi: 'số kỳ trả, mỗi kỳ là một tháng',
          en: 'number of payment periods, one per month',
        },
      },
      {
        latex: 'i',
        meaning: {
          vi: 'lãi suất một kỳ, mỗi kỳ là một tháng, dạng thập phân',
          en: 'rate per period, each period one month, as a decimal',
        },
      },
    ],
    chartType: 'stackedBar',
    /* Kỳ đầu chính là kết quả của công thức này, nên hai chặng ghép lại đúng bằng nó. */
    breakdown: [
      {
        key: 'firstPrincipal',
        sign: 1,
        shortLabel: { vi: 'Gốc mỗi kỳ', en: 'Fixed principal' },
      },
      {
        key: 'firstInterest',
        sign: 1,
        shortLabel: { vi: 'Lãi kỳ đầu', en: 'Period-1 interest' },
      },
    ],
    breakdownTotal: { vi: 'Trả kỳ đầu', en: 'Period-1 payment' },
    level: 'basic',
    tags: ['goc deu', 'tra gop', 'du no giam dan'],
    /* Cùng hình với trả góp niên kim, để hai công thức đọc như một cặp (22/10/2026). */
    composition: {
      title: { vi: 'Cơ cấu tổng tiền phải trả', en: 'Total repayment breakdown' },
      /* Rút ngắn 26/10/2026, cùng tên cột tổng của `lich-tra-no`: dài hơn thì bị cắt trên thanh ngang. */
      total: { vi: 'Tổng phải trả', en: 'Total repaid' },
      unit: '₫',
      parts: [
        { key: 'amount' },
        { key: 'totalInterest', label: { vi: 'Tổng tiền lãi', en: 'Total interest' } },
      ],
    },
    resultUnit: '₫',
    variables: [withSymbol(loanAmount, 'P'), loanRate, loanYears],
    explanation: {
      meaning: {
        vi: 'Mỗi kỳ trả một phần gốc như nhau cộng tiền lãi trên dư nợ còn lại, nên số tiền giảm dần.',
        en: 'Each period repays the same amount of principal plus interest on the remaining balance, so the payment decreases over time.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn được ngân hàng cho chọn trả gốc đều, số tiền trả giảm dần theo tháng, và muốn biết tháng đầu tiên phải trả bao nhiêu để xem thu nhập có kham nổi không.',
        en: 'Use it when you are offered an equal-principal loan whose payments shrink month by month and want to know the first, heaviest payment to see whether your income can cover it.',
      },
      howToRead: {
        vi: 'So với phần thu nhập hằng tháng bạn dành riêng được cho khoản vay: thấp hơn nghĩa là trả nổi ngay từ tháng đầu và mọi tháng sau, cao hơn là ngay tháng đầu đã thiếu, dù những tháng sau có thể nhẹ dần.',
        en: 'Compared with the share of your monthly income you can set aside for the loan: lower means you can pay from the very first month and every month after, and higher means you fall short from the first month, even though later payments may ease.',
      },
      commonMistakes: {
        vi: 'So sánh kỳ đầu của gốc đều với khoản cố định của niên kim rồi kết luận gốc đều đắt hơn.',
        en: 'Comparing the first equal-principal payment to the fixed annuity payment and concluding equal-principal is more expensive.',
      },
    },
    example: {
      title: {
        vi: 'Cũng khoản vay 3 tỷ ₫, 8%/năm, 20 năm nhưng trả gốc đều, kỳ đầu, tháng 3/2026',
        en: 'The same 3 billion VND loan at 8%/year for 20 years but with equal principal, first period, March 2026',
      },
      inputs: { amount: 3_000_000_000, rate: 8, years: 20 },
      expected: 32_500_000,
      note: {
        vi: 'So với 25.093.202,07 ₫/tháng nếu cùng khoản vay trả đều mỗi tháng: tháng đầu trả gốc đều tốn 32.500.000 ₫, nặng hơn 7.406.797,93 ₫, gồm 12,5 triệu ₫ gốc và 20 triệu ₫ lãi. Đây chỉ là tháng nặng nhất, mỗi tháng sau nhẹ đi 83.333,33 ₫ và từ tháng thứ 90 đã thấp hơn khoản trả đều.',
        en: 'Compared with 25,093,202.07 VND a month if the same loan were repaid in equal monthly payments: the first equal-principal month costs 32,500,000 VND, 7,406,797.93 VND more, made up of 12.5 million VND of principal and 20 million VND of interest. This is only the heaviest month, as each later month is 83,333.33 VND lighter and from month 90 it falls below the equal payment.',
      },
      source: {
        vi: 'VietnamFinance, trường hợp vay mua nhà 3 tỷ ₫ tại Hà Nội, 28/03/2026.',
        en: 'VietnamFinance, a 3 billion VND home-loan case in Hanoi, 2026-03-28.',
      },
    },
    tests: [
      { name: 'ví dụ WF-14, kỳ đầu', inputs: { ...WF14 }, expected: 9_666_666.67, tolerance: 1 },
      {
        name: 'lãi suất 0% thì kỳ đầu đúng bằng gốc chia số kỳ',
        inputs: { amount: 120_000_000, rate: 0, years: 10 },
        expected: 1_000_000,
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    const n = Math.round(v('years') * 12);
    if (n <= 0) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          divideByZero(
            { vi: 'khoản trả kỳ đầu', en: 'the first-period payment' },
            { vi: 'Kỳ hạn', en: 'Term' },
            { vi: 'Nhập kỳ hạn ít nhất 1 năm.', en: 'Enter a term of at least 1 year.' },
          ),
          'years',
          KY_HAN_DUONG,
        ),
      };
    }
    const amount = v('amount');
    const firstPrincipal = amount / n;
    const firstInterest = amount * monthlyRate(v('rate'));
    /*
     * Tổng lãi cả kỳ hạn: lãi giảm đều từ P·i xuống P·i ÷ n, cộng lại ra P × i × (n + 1) ÷ 2 — dạng
     * đóng `lich-tra-no` dùng. Múi thứ hai của hình "Cơ cấu tổng tiền phải trả".
     */
    const totalInterest = (firstInterest * (n + 1)) / 2;
    return ok(firstPrincipal + firstInterest, '₫', {
      extras: { firstPrincipal, firstInterest, totalInterest },
    });
  },
  columns: traNoTungNam('equalPrincipal'),
};

/*
 * ── 3. Lịch trả nợ ─────────────────────────────────────────────────────────────────────
 */

const loanMethod: import('../types').VariableSpec = {
  key: 'method',
  label: { vi: 'Phương thức trả', en: 'Repayment method' },
  unit: '',
  type: 'buttonGroup',
  defaultValue: 1,
  level: 'basic',
  description: {
    vi: 'Niên kim trả đều mỗi kỳ; gốc đều trả gốc như nhau, lãi giảm dần.',
    en: 'Annuity pays the same amount each period; equal-principal repays the same principal with decreasing interest.',
  },
  options: [
    { value: 1, label: { vi: 'Niên kim', en: 'Annuity' } },
    { value: 2, label: { vi: 'Gốc đều', en: 'Equal principal' } },
  ],
};

export const LICH_TRA_NO: FormulaModule = {
  spec: {
    id: 'lich-tra-no',
    categoryId: 'loans',
    name: { vi: 'Lịch trả nợ vay', en: 'Loan amortization schedule' },
    description: {
      vi: 'Tổng số tiền lãi phải trả trong cả kỳ hạn, kèm bảng chi tiết từng kỳ.',
      en: 'The total interest payable over the whole term, with a detailed period-by-period table.',
    },
    latex: '\\text{Tổng lãi} = \\sum_{k=1}^{n} L_k',
    expression: {
      vi: 'Tổng lãi = Cộng tiền lãi của tất cả các kỳ',
      en: 'Total interest = Sum of the interest of every period',
    },
    substitutionDerived: {
      i: '{rate} ÷ 100 ÷ 12',
      n: '{years} × 12',
      a: '{amount} × {i} × (1 + {i})^{n} ÷ ((1 + {i})^{n} − 1)',
    },
    substitution: '{n} × {a} − {amount}',
    substitutionCases: { key: 'method', byValue: { 2: '{amount} × {i} × ({n} + 1) ÷ 2' } },
    symbols: [
      {
        latex: '\\text{Tổng lãi}',
        meaning: {
          vi: 'toàn bộ tiền lãi phải trả trong cả kỳ hạn, ₫',
          en: 'total interest paid over the whole term, ₫',
        },
      },
      {
        latex: 'L_k',
        meaning: {
          vi: 'tiền lãi kỳ thứ k, tính trên dư nợ còn lại theo ô Phương thức trả, ₫',
          en: 'interest of period k, on the outstanding balance, per the Repayment method field, ₫',
        },
      },
      {
        latex: 'k',
        meaning: {
          vi: 'số thứ tự kỳ trả, chạy từ 1 tới n',
          en: 'period number, running from 1 to n',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số kỳ trả, mỗi kỳ là một tháng',
          en: 'number of payment periods, one per month',
        },
      },
    ],
    chartType: 'stackedBar',
    /*
     * ── Cạm bẫy của công thức này, và cách né ────────────────────────────────────────────
     *
     * Cột chồng hiển nhiên là "gốc + lãi" — nhưng KẾT QUẢ của công thức chỉ là phần LÃI, nên
     * hình ấy cộng lại ra tổng phải trả, lệch hẳn con số ở khối Kết quả. Bất biến "tổng các
     * chặng bằng kết quả" sẽ đỏ, và đúng ra phải đỏ: một hình bóc tách cộng không ra con số nó
     * đang minh hoạ là hình nói dối.
     *
     * Lối đi đúng là đảo chiều phép tính, vì tổng lãi CHÍNH LÀ phần dôi ra của những gì phải
     * trả so với những gì đã vay: `tổng phải trả − gốc vay = tổng lãi`, đúng từng đồng theo
     * cách `buildAmortisation()` ép kỳ cuối về dư nợ 0. Hình thành ra hai cột và một cột tổng,
     * và nó nói thẳng đúng điều `commonMistakes` cảnh báo — vay 800 triệu mà phải trả 1.790
     * triệu.
     */
    breakdown: [
      { key: 'totalPaid', sign: 1, shortLabel: { vi: 'Tổng phải trả', en: 'Total repaid' } },
      { key: 'amount', sign: -1, shortLabel: { vi: 'Trừ gốc vay', en: 'Less loan principal' } },
    ],
    breakdownTotal: { vi: 'Tổng lãi', en: 'Total interest' },
    level: 'basic',
    isFeatured: true,
    tags: ['lich tra no', 'tong lai', 'bang tra no', 'amortization'],
    resultUnit: '₫',
    variables: [loanAmount, loanRate, loanYears, loanMethod],
    explanation: {
      meaning: {
        vi: 'Toàn bộ tiền lãi phải trả cho ngân hàng từ kỳ đầu tới khi tất toán.',
        en: 'The total interest owed to the bank from the first period until the loan is fully settled.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đang cân một khoản vay mua nhà hay mua xe và muốn biết suốt kỳ hạn phải trả tổng cộng bao nhiêu tiền lãi, để so hai cách trả hay vay ngắn với vay dài.',
        en: 'Use it when you are weighing a home or car loan and want to know the total interest you will pay the bank over the whole term, to compare two repayment methods or a shorter term with a longer one.',
      },
      howToRead: {
        vi: 'So với số tiền gốc đã vay: tổng lãi vượt số gốc nghĩa là mỗi đồng cầm về bạn trả ngân hàng thêm hơn một đồng tiền lãi, thấp hơn là chưa tới một đồng. Kết quả 0 ₫ không phải lỗi mà là khoản vay lãi suất 0%.',
        en: 'Compared with the principal you borrowed: total interest above the principal means that for every dong you received you pay the bank more than one extra dong in interest, and below it means less than one. A result of 0 ₫ is not an error but a loan at 0% interest.',
      },
      commonMistakes: {
        vi: 'Chỉ nhìn lãi suất mà bỏ qua kỳ hạn. Kéo dài kỳ hạn làm khoản trả hằng tháng nhẹ đi nhưng tổng lãi tăng mạnh.',
        en: 'Looking only at the interest rate while ignoring the term. Extending the term lowers the monthly payment but sharply raises total interest.',
      },
    },
    example: {
      title: {
        vi: 'Tổng lãi cả 20 năm của khoản vay 3 tỷ ₫, 8%/năm, trả niên kim, tháng 3/2026',
        en: 'Total interest over 20 years on a 3 billion VND loan at 8%/year repaid as an annuity, March 2026',
      },
      inputs: { amount: 3_000_000_000, rate: 8, years: 20, method: 1 },
      expected: 3_022_368_496.75,
      note: {
        vi: 'So với 3 tỷ ₫ tiền gốc đã vay: tổng lãi 20 năm 3.022.368.496,75 ₫, vượt cả số vay 22.368.496,75 ₫, tức 0,75%, nên mỗi đồng vay về phải trả thêm hơn một đồng tiền lãi. Con số giả định lãi 8%/năm giữ nguyên suốt 20 năm, trong khi khoản vay này chỉ cố định lãi 24 tháng đầu, lãi sau đó cao hơn thì tổng lãi cũng cao hơn.',
        en: 'Compared with the 3 billion VND principal borrowed: total interest over 20 years of 3,022,368,496.75 VND exceeds the loan itself by 22,368,496.75 VND, or 0.75%, so every dong borrowed costs more than one dong in interest. The figure assumes the 8%/year rate holds for all 20 years, while this loan fixes it only for the first 24 months, so a higher rate after that means more total interest.',
      },
      source: {
        vi: 'VietnamFinance, trường hợp vay mua nhà 3 tỷ ₫ tại Hà Nội, 28/03/2026.',
        en: 'VietnamFinance, a 3 billion VND home-loan case in Hanoi, 2026-03-28.',
      },
    },
    tests: [
      {
        name: 'ví dụ WF-14: tổng lãi niên kim',
        inputs: { ...WF14, method: 1 },
        expected: 989_691_880.64,
        tolerance: 100,
      },
      {
        // Đối chiếu bằng dạng đóng: i × P × (n+1) / 2 = 763.166.666,67.
        name: 'gốc đều luôn rẻ hơn niên kim ở cùng kỳ hạn',
        inputs: { ...WF14, method: 2 },
        expected: 763_166_666.67,
        tolerance: 100,
      },
      {
        name: 'lãi suất 0% thì không có đồng lãi nào',
        inputs: { amount: 120_000_000, rate: 0, years: 10, method: 1 },
        expected: 0,
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    const schedule = buildAmortisation(v('amount'), v('rate'), v('years'), methodOf(v('method')));
    if (schedule === null) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          divideByZero(
            { vi: 'lịch trả nợ', en: 'the amortization schedule' },
            { vi: 'Kỳ hạn', en: 'Term' },
            { vi: 'Nhập kỳ hạn ít nhất 1 năm.', en: 'Enter a term of at least 1 year.' },
          ),
          'years',
          KY_HAN_DUONG,
        ),
      };
    }

    const totalInterest = schedule.reduce((sum, row) => sum + row.interest, 0);
    /*
     * Suy ra chứ KHÔNG cộng dồn `row.payment`, dù hai cách bằng nhau về toán.
     *
     * Cộng dồn thì tổng phải trả và số gốc vay đi theo hai đường tích luỹ khác nhau, nên ở lãi
     * suất 0 chúng lệch nhau một hạt bụi dấu phẩy động: đo được 799.999.999,99999988 so với
     * 800.000.000 đúng. Chặng bóc tách "tổng phải trả − gốc vay" khi ấy ra −1,19e−7 thay vì 0,
     * `Math.floor` trong `niceAxis` nới trục xuống trọn một bước, và người dùng thấy vạch
     * "−200 (triệu ₫)" dưới một biểu đồ không có cột nào âm. Đo trên lưới thanh trượt thật:
     * 1.214 bộ số dính, tất cả đều ở lãi suất 0 — kể cả bộ mặc định 800 triệu / 20 năm của WF-14.
     *
     * `buildAmortisation` ép kỳ cuối đóng dư nợ về đúng 0, nên gốc trả trong lịch đúng bằng
     * `amount` và đẳng thức này chặt chứ không phải xấp xỉ.
     */
    const totalPaid = v('amount') + totalInterest;

    return ok(totalInterest, '₫', {
      extras: { totalPaid, periods: schedule.length, firstPayment: schedule[0]?.payment ?? 0 },
    });
  },
  /* Phương thức lấy từ ô Phương thức trả, như `calc`. */
  columns: traNoTungNam('theoO'),
};

/*
 * ── Bảng lịch trả nợ — khối chính của WF-14 ────────────────────────────────────────────
 */

export type LoanMethod = 'annuity' | 'equalPrincipal';

export interface AmortisationRow {
  /** Số thứ tự kỳ, bắt đầu từ 1. */
  period: number;
  payment: number;
  principal: number;
  interest: number;
  /** Dư nợ còn lại sau kỳ này. Kỳ cuối phải về đúng 0. */
  balance: number;
}

/** Đổi giá trị số của biến `method` thành phương thức. Giá trị lạ rơi về niên kim. */
export function methodOf(value: number): LoanMethod {
  return value === 2 ? 'equalPrincipal' : 'annuity';
}

/**
 * Lịch trả nợ đầy đủ từng kỳ. Trả null khi kỳ hạn bằng 0.
 *
 * Kỳ cuối được ép về dư nợ 0 và bù chênh lệch vào phần gốc: cộng dồn số thực suốt 240 kỳ
 * luôn để lại vài đồng lẻ, mà một bảng trả nợ còn dư nợ ở kỳ cuối thì người dùng không tin.
 */
export function buildAmortisation(
  amount: number,
  annualPercent: number,
  years: number,
  method: LoanMethod,
): AmortisationRow[] | null {
  const n = Math.round(years * 12);
  if (n <= 0 || !Number.isFinite(amount) || !Number.isFinite(annualPercent)) return null;

  const i = monthlyRate(annualPercent);
  const fixedPayment = method === 'annuity' ? annuityPayment(amount, annualPercent, years) : null;
  if (method === 'annuity' && fixedPayment === null) return null;

  const rows: AmortisationRow[] = [];
  let balance = amount;

  for (let period = 1; period <= n; period += 1) {
    const interest = balance * i;
    const last = period === n;

    let principal: number;
    if (method === 'annuity') {
      principal = (fixedPayment ?? 0) - interest;
    } else {
      principal = amount / n;
    }

    // Kỳ cuối trả nốt đúng phần dư nợ còn lại.
    if (last) principal = balance;

    balance = last ? 0 : balance - principal;
    rows.push({ period, payment: principal + interest, principal, interest, balance });
  }

  return rows;
}

/**
 * Lịch trả nợ GỘP THEO NĂM — số của hình "Trả nợ từng năm" (23/10/2026, chủ dự án chọn kiểu hình này
 * đầu tiên trong bốn kiểu mới). Mỗi năm một cột: khúc dưới là gốc, khúc trên là lãi trả trong 12 kỳ
 * của năm ấy; năm cuối có thể ít kỳ hơn khi kỳ hạn không tròn năm.
 *
 * Gộp từ ĐÚNG `buildAmortisation()` — bảng mà khối Lịch trả nợ in ra — nên cộng các năm lại ra đúng
 * số tiền vay và đúng tổng lãi `lich-tra-no` báo; ca kiểm ở `columns.test.ts` đối chiếu cả hai. Hình
 * nói điều con số không nói: niên kim thì cột cao bằng nhau mà phần lãi teo dần, gốc đều thì cột thấp
 * dần vì lãi giảm.
 *
 * `'theoO'`: phương thức đọc từ ô Phương thức trả (`lich-tra-no`), như `calc` của nó.
 */
function traNoTungNam(method: LoanMethod | 'theoO'): ColumnView {
  return {
    title: { vi: 'Trả nợ từng năm', en: 'Repayment by year' },
    category: { vi: 'Năm', en: 'Year' },
    value: { vi: 'Số tiền trả trong năm', en: 'Paid in the year' },
    unit: '₫',
    series: [
      { key: 'principal', label: { vi: 'Tiền gốc', en: 'Principal' }, tone: 'primary' },
      { key: 'interest', label: { vi: 'Tiền lãi', en: 'Interest' }, tone: 'teal' },
    ],
    rightAxis: { value: { vi: 'Dư nợ', en: 'Balance owed' }, unit: '₫' },
    build: (v): ColumnData | null => {
      const phuongThuc = method === 'theoO' ? methodOf(v('method')) : method;
      const rows = buildAmortisation(v('amount'), v('rate'), v('years'), phuongThuc);
      if (rows === null) return null;

      const nam: Array<{ goc: number; lai: number; duNo: number }> = [];
      for (const row of rows) {
        const k = Math.floor((row.period - 1) / 12);
        const muc = nam[k] ?? { goc: 0, lai: 0, duNo: 0 };
        muc.goc += row.principal;
        muc.lai += row.interest;
        /* Các kỳ đi theo thứ tự, nên kỳ ghi sau cùng của năm để lại dư nợ CUỐI năm. */
        muc.duNo = row.balance;
        nam[k] = muc;
      }

      /*
       * Năm đầu tiên phần gốc trả trong năm vượt phần lãi (02/11/2026). Chỉ đánh dấu khi đó là một
       * lúc "bắt đầu": gốc đã vượt lãi ngay từ năm 1 (lãi suất 0, hay gốc đều với lãi thấp) thì không
       * có mốc nào để chỉ.
       */
      const vuot = nam.findIndex((muc) => muc.goc > muc.lai);
      return {
        groups: nam.map((muc, index) => ({
          label: { vi: `Năm ${String(index + 1)}`, en: `Year ${String(index + 1)}` },
          tick: String(index + 1),
          /* Kẹp về 0: kỳ cuối bù chênh lệch vào gốc, có thể để lại một hạt bụi âm. */
          values: [Math.max(0, muc.goc), Math.max(0, muc.lai)],
        })),
        /*
         * Dư nợ cuối từng năm, trên trục phải: ở mặc định nó gấp chín lần số trả một năm (800 triệu
         * so với 89,5 triệu), vẽ chung trục trái thì cột chỉ còn một phần chín bề cao.
         */
        paths: [
          {
            label: { vi: 'Dư nợ cuối năm', en: 'Balance at year end' },
            values: nam.map((muc) => Math.max(0, muc.duNo)),
            right: true,
          },
        ],
        ...(vuot > 0
          ? {
              mark: {
                index: vuot,
                label: {
                  vi: `Gốc vượt lãi từ năm ${String(vuot + 1)}`,
                  en: `Principal exceeds interest from year ${String(vuot + 1)}`,
                },
              },
            }
          : {}),
      };
    },
  };
}

/**
 * Chọn những kỳ đáng hiện ra màn hình.
 *
 * WF-14 ghi bảng 240 kỳ "có rút gọn": đổ hết 240 dòng ra DOM vừa chậm vừa không ai đọc.
 * Giữ 12 kỳ đầu (giai đoạn người vay quan tâm nhất), mốc cuối mỗi năm, và kỳ cuối cùng.
 */
export function condenseSchedule(
  rows: ReadonlyArray<AmortisationRow>,
  headCount = 12,
): ReadonlyArray<AmortisationRow> {
  if (rows.length <= headCount) return rows;

  const kept: AmortisationRow[] = [];
  for (const row of rows) {
    const isHead = row.period <= headCount;
    const isYearEnd = row.period % 12 === 0;
    const isLast = row.period === rows.length;
    if (isHead || isYearEnd || isLast) kept.push(row);
  }
  return kept;
}

/** Chỗ đã bỏ bớt kỳ trong bảng rút gọn. Giao diện vẽ nó thành hàng "…". */
export const SCHEDULE_GAP = 'gap';

/** Một ô của bảng rút gọn: hoặc một kỳ thật, hoặc dấu hiệu "đã bỏ bớt ở đây". */
export type ScheduleCell = AmortisationRow | typeof SCHEDULE_GAP;

/**
 * Bảng rút gọn kèm dấu chỗ đã cắt.
 *
 * Vì sao không để giao diện tự so `period` của hai dòng liền nhau: đó là một phép suy luận về
 * dữ liệu, và suy luận về dữ liệu thì phải test được bằng Node. Để trong JSX thì nó chỉ được
 * kiểm bằng mắt trên trình duyệt.
 *
 * Mỗi khoảng trống được một dấu riêng chứ không gộp thành một dấu duy nhất: bảng 240 kỳ bị cắt
 * ở 19 chỗ khác nhau, gộp lại thành một dấu sẽ khiến người đọc tưởng phần giữa là liền mạch.
 */
export function condenseWithGaps(
  rows: ReadonlyArray<AmortisationRow>,
  headCount = 12,
): ReadonlyArray<ScheduleCell> {
  const cells: ScheduleCell[] = [];
  let previous: number | null = null;

  for (const row of condenseSchedule(rows, headCount)) {
    if (previous !== null && row.period > previous + 1) cells.push(SCHEDULE_GAP);
    cells.push(row);
    previous = row.period;
  }

  return cells;
}

/*
 * ── 4. Lãi kép ─────────────────────────────────────────────────────────────────────────
 */

export const LAI_KEP: FormulaModule = {
  spec: {
    id: 'lai-kep',
    categoryId: 'savings',
    name: { vi: 'Lãi kép', en: 'Compound interest' },
    description: {
      vi: 'Số tiền tích luỹ khi tiền lãi được nhập vào gốc theo định kỳ.',
      en: 'The accumulated amount when interest is periodically compounded into the principal.',
    },
    latex: 'A = P \\left(1 + \\frac{r}{n}\\right)^{n t}',
    expression: {
      vi: 'Số tiền cuối = Gốc × (1 + Lãi suất năm ÷ Số lần nhập lãi)^(Số lần nhập lãi × Số năm)',
      en: 'Final amount = Principal × (1 + Annual rate ÷ Compounding frequency)^(Compounding frequency × Years)',
    },
    substitutionDerived: { r: '{rate} ÷ 100' },
    substitution: '{principal} × (1 + {r} ÷ {perYear})^({perYear} × {years})',
    symbols: [
      {
        latex: 'A',
        meaning: {
          vi: 'số tiền cuối kỳ, gồm cả gốc lẫn lãi, ₫',
          en: 'final amount, principal plus interest, ₫',
        },
      },
      {
        latex: 'P',
        meaning: { vi: 'số tiền gốc gửi ban đầu, ₫', en: 'initial principal deposited, ₫' },
      },
      {
        latex: 'r',
        meaning: {
          vi: 'lãi suất / năm, dạng thập phân (8% là 0,08)',
          en: 'annual interest rate as a decimal, so 8% is 0.08',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số lần nhập lãi mỗi năm, lần',
          en: 'number of times interest compounds per year',
        },
      },
      {
        latex: 't',
        meaning: { vi: 'thời gian gửi, năm', en: 'time the money is deposited, years' },
      },
      {
        latex: 'n t',
        meaning: {
          vi: 'tổng số kỳ nhập lãi trong suốt thời gian gửi',
          en: 'total number of compounding periods over the whole time',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    isFeatured: true,
    tags: ['lai kep', 'compound', 'tich luy'],
    /*
     * Hình tròn của kết quả: số tiền cuối kỳ chia ra gốc và lãi (22/10/2026). Tiền lãi không ô nào
     * mang sẵn nên `calc` trả nó trong `extras.interest`, tính bằng đúng phép trừ A − P.
     */
    composition: {
      title: { vi: 'Cơ cấu số tiền cuối kỳ', en: 'Final amount breakdown' },
      total: { vi: 'Số tiền cuối kỳ (A)', en: 'Final amount (A)' },
      unit: '₫',
      parts: [
        { key: 'principal', label: { vi: 'Tiền gốc (P)', en: 'Principal (P)' } },
        { key: 'interest', label: { vi: 'Tiền lãi', en: 'Interest' } },
      ],
    },
    resultUnit: '₫',
    variables: [
      numberVar(
        'principal',
        { vi: 'Số tiền gốc (P)', en: 'Principal amount (P)' },
        '₫',
        10_000_000,
        {
          min: 0,
          max: 100_000_000_000,
          description: { vi: 'Số tiền gửi ban đầu.', en: 'The initial deposit amount.' },
        },
      ),
      sliderVar(
        'rate',
        { vi: 'Lãi suất / năm (r)', en: 'Interest rate / year (r)' },
        '%',
        8,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Lãi suất danh nghĩa theo năm.',
            en: 'The nominal annual interest rate.',
          },
        },
      ),
      sliderVar('years', { vi: 'Thời gian (t)', en: 'Time (t)' }, 'năm', 10, 1, 100, 1, {
        description: {
          vi: 'Số năm để tiền sinh lãi.',
          en: 'The number of years the money earns interest.',
        },
      }),
      {
        key: 'perYear',
        label: { vi: 'Số lần nhập lãi / năm (n)', en: 'Compounding frequency / year (n)' },
        unit: 'lần',
        type: 'select',
        defaultValue: 12,
        level: 'advanced',
        description: {
          vi: 'Nhập lãi càng dày thì số tiền cuối kỳ càng lớn.',
          en: 'The more frequently interest compounds, the larger the final amount.',
        },
        /*
         * `{ value: 2, ... }` thêm ngày 16/09/2026: ví dụ thật của công thức là một sổ tiết kiệm
         * kỳ hạn 6 tháng (ngân hàng nhập lãi mỗi 6 tháng) — sản phẩm rất phổ biến, không phải số
         * bịa ra cho vừa dữ liệu. Thiếu lựa chọn này thì ô chọn không có mục nào khớp `perYear: 2`
         * của ví dụ, và bấm "về số của ví dụ" sẽ đặt ô chọn ở một giá trị không tồn tại trong danh
         * sách hiện ra.
         */
        options: [
          { value: 1, label: { vi: 'Mỗi năm', en: 'Annually' } },
          { value: 2, label: { vi: 'Mỗi nửa năm', en: 'Semi-annually' } },
          { value: 4, label: { vi: 'Mỗi quý', en: 'Quarterly' } },
          { value: 12, label: { vi: 'Mỗi tháng', en: 'Monthly' } },
          { value: 365, label: { vi: 'Mỗi ngày', en: 'Daily' } },
        ],
      },
    ],
    explanation: {
      meaning: {
        vi: 'Tiền lãi của kỳ trước cũng sinh lãi ở kỳ sau, nên số dư tăng nhanh dần.',
        en: 'The interest from a previous period itself earns interest in later periods, so the balance grows at an accelerating pace.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn có một khoản tiền để dành gửi lâu năm, lãi đến hạn lại gộp vào gốc gửi tiếp, và muốn biết sau nhiều năm số tiền sẽ thành bao nhiêu.',
        en: 'Use it when you have a lump sum to leave on deposit for years, with each round of interest added back to the principal, and want to know what it will grow to.',
      },
      howToRead: {
        vi: 'So với số tiền bạn cần có khi hết thời gian gửi: cao hơn nghĩa là chỉ cần gửi một lần rồi để yên là đủ, thấp hơn là phải gửi thêm hoặc chờ lâu hơn. Con số đã gồm cả tiền gốc, phần lãi là con số này trừ đi số tiền gốc.',
        en: 'Compared with the amount you need by the end of the deposit period: higher means a single deposit left alone is enough, and lower means you must add more or wait longer. The figure already includes the principal, and the interest is this figure minus the amount you put in.',
      },
      commonMistakes: {
        vi: 'Nhầm lãi suất danh nghĩa với lãi suất thực nhận. Nhập lãi 12 lần một năm cho kết quả cao hơn nhập lãi một lần.',
        en: 'Confusing the nominal rate with the effective rate actually received. Compounding 12 times a year yields more than compounding once.',
      },
    },
    example: {
      title: {
        vi: 'Gửi 1 tỷ ₫ kỳ hạn 6 tháng lãi 8,1%/năm rồi tái tục thêm một kỳ nữa, năm 2026',
        en: 'Deposit 1 billion VND for a 6-month term at 8.1%/year, then roll it over once more, 2026',
      },
      inputs: { principal: 1_000_000_000, rate: 8.1, years: 1, perYear: 2 },
      expected: 1_082_640_250,
      note: {
        vi: 'So với 1 tỷ ₫ gửi ban đầu: cuối năm có 1.082.640.250 ₫, tức lãi bằng 8,26% số gửi, cao hơn mức 8,1%/năm ghi trên sổ 0,16 điểm phần trăm vì lãi sáu tháng đầu được gửi tiếp và sinh thêm 1.640.250 ₫. Con số giả định lúc tái tục ngân hàng vẫn trả 8,1%/năm, lãi kỳ sau thấp hơn thì cuối năm nhận ít hơn.',
        en: "Compared with the 1 billion VND deposited at the start: the year ends with 1,082,640,250 VND, interest of 8.26% of the deposit, 0.16 percentage points more than the stated 8.1%/year rate because the first six months' interest is redeposited and earns 1,640,250 VND more. The figure assumes the bank still pays 8.1%/year at the rollover, and a lower rate for the second term means less at year end.",
      },
      source: {
        vi: 'Diễn đàn VOZ, thớt lãi suất tiết kiệm các ngân hàng năm 2026: kỳ hạn 6 tháng 8,1%/năm tại Cake by VPBank.',
        en: 'The VOZ forum thread on 2026 bank savings rates: a 6-month term at 8.1%/year with Cake by VPBank.',
      },
    },
    tests: [
      {
        name: 'UT-CI-01: 10 triệu, 8%, 10 năm, nhập lãi tháng',
        inputs: { principal: 10_000_000, rate: 8, years: 10, perYear: 12 },
        expected: 22_196_402.35,
        tolerance: 1,
      },
      {
        name: 'lãi suất 0% thì số tiền giữ nguyên',
        inputs: { principal: 10_000_000, rate: 0, years: 10, perYear: 12 },
        expected: 10_000_000,
      },
      {
        name: 'nhập lãi hằng năm cho kết quả thấp hơn hằng tháng',
        inputs: { principal: 10_000_000, rate: 8, years: 10, perYear: 1 },
        expected: 21_589_249.97,
        tolerance: 1,
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    const perYear = v('perYear');
    if (perYear <= 0) {
      return {
        value: null,
        unit: '₫',
        warning: divideByZero(
          { vi: 'lãi kép', en: 'compound interest' },
          { vi: 'Số lần nhập lãi', en: 'Compounding frequency' },
          {
            vi: 'Chọn ít nhất 1 lần nhập lãi mỗi năm.',
            en: 'Choose at least 1 compounding per year.',
          },
        ),
      };
    }
    const growth = Math.pow(1 + v('rate') / 100 / perYear, perYear * v('years'));
    const amount = v('principal') * growth;
    /* Ngưỡng trần của kết quả ghép lãi (23/12/2026) — xem `tran-ket-qua.ts`. */
    if (vuotTran(amount, '₫')) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          vuotQuyMo(tenTran('₫'), {
            vi: 'Giảm lãi suất hoặc thời gian gửi.',
            en: 'Lower the interest rate or the time.',
          }),
          'rate',
          {
            vi: 'Lãi suất phải thấp hơn để kết quả không vượt 1 tỷ tỷ đồng.',
            en: 'Interest rate must be lower to keep the result under a billion billion dong.',
          },
        ),
      };
    }
    return ok(amount, '₫', { extras: { interest: amount - v('principal') } });
  },
  /*
   * Số dư cuối từng năm (23/10/2026): khúc dưới là tiền gốc, khúc trên là lãi tích luỹ tới năm ấy.
   * Luỹ thừa viết đúng thứ tự phép tính của `calc`, nên cột năm cuối bằng đúng số tiền cuối kỳ (A).
   */
  columns: {
    ...SO_DU_TUNG_NAM,
    unit: '₫',
    series: [
      { key: 'principal', label: { vi: 'Tiền gốc (P)', en: 'Principal (P)' }, tone: 'primary' },
      {
        key: 'interest',
        label: { vi: 'Tiền lãi tích luỹ', en: 'Accumulated interest' },
        tone: 'teal',
      },
    ],
    build: (v) => {
      const perYear = v('perYear');
      if (!(perYear > 0)) return null;
      const principal = v('principal');
      const moc = Array.from({ length: Math.round(v('years')) }, (_, k) => ({
        boVao: principal,
        soDu: principal * Math.pow(1 + v('rate') / 100 / perYear, perYear * (k + 1)),
      }));
      return {
        groups: nhomSoDuTheoNam(moc),
        /*
         * Số dư nếu chỉ tính lãi đơn, P × (1 + r × năm) (02/11/2026): khoảng hở giữa nó và đỉnh cột
         * là phần lãi sinh ra từ lãi — đúng thứ làm lãi kép đáng xem, và nó lớn dần theo năm.
         */
        paths: [
          {
            label: { vi: 'Nếu chỉ tính lãi đơn', en: 'With simple interest only' },
            values: moc.map((_, k) => principal * (1 + (v('rate') / 100) * (k + 1))),
            dash: true,
          },
        ],
      };
    },
  },
};

/*
 * ── 5. Lãi tiền gửi có kỳ hạn ──────────────────────────────────────────────────────────
 */

export const LAI_TIEN_GUI: FormulaModule = {
  spec: {
    id: 'lai-tien-gui',
    categoryId: 'savings',
    name: { vi: 'Lãi tiền gửi có kỳ hạn', en: 'Term deposit interest' },
    description: {
      vi: 'Tiền lãi đơn nhận được cho một khoản gửi tiết kiệm có kỳ hạn.',
      en: 'The simple interest earned on a fixed-term savings deposit.',
    },
    latex: 'I = P \\times \\frac{r}{12} \\times T',
    expression: {
      vi: 'Tiền lãi = Số tiền gửi × Lãi suất năm ÷ 12 × Số tháng',
      en: 'Interest = Deposit amount × Annual rate ÷ 12 × Number of months',
    },
    substitutionDerived: { r: '{rate} ÷ 100' },
    substitution: '{principal} × {r} ÷ 12 × {months}',
    symbols: [
      {
        latex: 'I',
        meaning: {
          vi: 'tiền lãi nhận được khi hết kỳ hạn, ₫',
          en: 'interest received at maturity, ₫',
        },
      },
      { latex: 'P', meaning: { vi: 'số tiền gửi, ₫', en: 'deposit amount, ₫' } },
      {
        latex: 'r',
        meaning: {
          vi: 'lãi suất / năm, dạng thập phân (8% là 0,08)',
          en: 'annual interest rate, as a decimal, so 8% is 0.08',
        },
      },
      {
        latex: '12',
        meaning: {
          vi: 'số tháng một năm, dùng để đổi lãi suất năm thành lãi suất tháng',
          en: 'months in a year, used to turn the annual rate into a monthly one',
        },
      },
      { latex: 'T', meaning: { vi: 'kỳ hạn gửi, tháng', en: 'deposit term, months' } },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['lai tien gui', 'tiet kiem', 'ky han', 'lai don'],
    /*
     * Hình tròn của số tiền nhận khi đáo hạn: tiền gửi và tiền lãi (22/10/2026). Kết quả chỉ là tiền
     * lãi, chưa cộng gốc, đúng câu Cách đọc kết quả; vòng tròn cho thấy lãi ấy chiếm bao nhiêu.
     */
    composition: {
      title: { vi: 'Cơ cấu số tiền nhận khi đáo hạn', en: 'Amount at maturity breakdown' },
      /* Rút ngắn 26/10/2026: dài hơn 19 ký tự thì bị cắt trên hình thanh ngang. */
      total: { vi: 'Nhận khi đáo hạn', en: 'Paid at maturity' },
      unit: '₫',
      parts: [
        { key: 'principal' },
        { key: 'interest', label: { vi: 'Tiền lãi (I)', en: 'Interest (I)' } },
      ],
    },
    resultUnit: '₫',
    variables: [
      numberVar(
        'principal',
        { vi: 'Số tiền gửi (P)', en: 'Deposit amount (P)' },
        '₫',
        100_000_000,
        {
          min: 0,
          max: 100_000_000_000,
          description: {
            vi: 'Số tiền gốc gửi vào. Lãi chỉ tính trên số gốc này, không nhập vào gốc.',
            en: 'The principal deposited. Interest is earned on this principal only and is not added back to it.',
          },
        },
      ),
      sliderVar(
        'rate',
        { vi: 'Lãi suất / năm (r)', en: 'Interest rate / year (r)' },
        '%',
        5.5,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Lãi suất theo năm mà ngân hàng áp cho kỳ hạn bạn gửi. Lãi tính theo tháng tròn, còn ngân hàng có thể tính theo số ngày thực tế chia 365, nên tiền lãi chênh nhẹ.',
            en: 'The annual rate the bank applies to the term you deposit for. Interest is counted in whole months, while a bank may count actual days over 365, so the interest differs slightly.',
          },
        },
      ),
      sliderVar('months', { vi: 'Kỳ hạn (T)', en: 'Term (T)' }, 'tháng', 12, 1, 360, 1, {
        integer: true,
        description: {
          vi: 'Số tháng của kỳ hạn, từ ngày gửi tới ngày đáo hạn.',
          en: 'The number of months in the term, from the deposit date to maturity.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Số tiền lãi ngân hàng trả khi gửi tiết kiệm tới hết kỳ hạn.',
        en: 'The interest amount the bank pays when a savings deposit is held to full maturity.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn sắp gửi tiết kiệm có kỳ hạn và muốn biết tới ngày đáo hạn sẽ nhận bao nhiêu tiền lãi, hoặc đang cân hai kỳ hạn hay hai ngân hàng với nhau.',
        en: 'Use it when you are about to open a fixed-term savings deposit and want to know how much interest you will get at maturity, or are weighing two terms or two banks against each other.',
      },
      howToRead: {
        vi: 'So với tiền lãi mà ngân hàng khác trả cho cùng số tiền và cùng kỳ hạn: cao hơn nghĩa là nơi bạn đang tính trả nhiều lãi hơn, thấp hơn là ít hơn. Con số là tiền lãi của cả kỳ hạn, chưa cộng tiền gốc và không phải lãi mỗi tháng.',
        en: 'Compared with the interest another bank pays on the same amount for the same term: higher means the bank you are pricing pays more, and lower means less. The figure is the interest for the whole term, not including the principal and not a monthly amount.',
      },
      commonMistakes: {
        vi: 'Rút trước hạn thì phần lớn ngân hàng chỉ trả lãi không kỳ hạn, thấp hơn nhiều con số này.',
        en: 'Withdrawing early: most banks then pay only demand-deposit interest, which is far less than this figure.',
      },
    },
    example: {
      title: {
        vi: 'Gửi 1 tỷ ₫ kỳ hạn 6 tháng, lãi suất 8,1%/năm, năm 2026',
        en: 'Deposit 1 billion VND for a 6-month term at 8.1%/year, 2026',
      },
      inputs: { principal: 1_000_000_000, rate: 8.1, months: 6 },
      expected: 40_500_000,
      note: {
        vi: 'So với 1 tỷ ₫ gửi vào: hết 6 tháng nhận 40.500.000 ₫ tiền lãi, bằng 4,05% số gửi, đúng một nửa mức 8,1%/năm vì chỉ gửi nửa năm. Ngân hàng tính theo số ngày gửi thực trên năm 365 ngày, kỳ 6 tháng dài 181 tới 184 ngày, nên tiền lãi thật có thể thấp hơn hoặc cao hơn con số này tới 332.876,71 ₫.',
        en: 'Compared with the 1 billion VND deposited: after 6 months you receive 40,500,000 VND of interest, 4.05% of the deposit, exactly half the 8.1%/year rate because the money is held for half a year. Banks count the actual days held over a 365-day year, and a 6-month term runs 181 to 184 days, so the real interest can be lower or higher than this figure by up to 332,876.71 VND.',
      },
      source: {
        vi: 'Diễn đàn VOZ, thớt lãi suất tiết kiệm các ngân hàng năm 2026: kỳ hạn 6 tháng 8,1%/năm tại Cake by VPBank.',
        en: 'The VOZ forum thread on 2026 bank savings rates: a 6-month term at 8.1%/year with Cake by VPBank.',
      },
    },
    tests: [
      {
        name: 'gửi 100 triệu 12 tháng lãi 5,5%',
        inputs: { principal: 100_000_000, rate: 5.5, months: 12 },
        expected: 5_500_000,
        tolerance: 1,
      },
      {
        name: 'gấp đôi kỳ hạn thì gấp đôi tiền lãi',
        inputs: { principal: 100_000_000, rate: 5.5, months: 24 },
        expected: 11_000_000,
        tolerance: 1,
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    const interest = ((v('principal') * (v('rate') / 100)) / 12) * v('months');
    /* Kết quả, trả thêm trong `extras` vì hình "Cơ cấu …" chỉ đọc ô nhập và `extras`. */
    return ok(interest, '₫', { extras: { interest } });
  },
};

/*
 * ── 6. Tiết kiệm theo mục tiêu ─────────────────────────────────────────────────────────
 */

export const TIET_KIEM_MUC_TIEU: FormulaModule = {
  spec: {
    id: 'tiet-kiem-muc-tieu',
    categoryId: 'savings',
    name: { vi: 'Tiết kiệm theo mục tiêu', en: 'Goal-based savings' },
    description: {
      vi: 'Số tiền cần gửi đều mỗi tháng để đạt một mục tiêu tài chính.',
      en: 'The equal monthly deposit needed to reach a financial goal.',
    },
    // Hai nhánh (11/2026): tại i = 0 vế đầu là 0/0 nên không tính được, đáp án là FV ÷ n (`calc`).
    latex:
      'PMT = \\frac{FV \\cdot i}{(1+i)^n - 1}, \\ i \\ne 0 \\qquad PMT = \\frac{FV}{n}, \\ i = 0',
    expression: {
      vi: 'Gửi hằng tháng = Mục tiêu × Lãi suất kỳ ÷ [(1 + Lãi suất kỳ)^Số tháng − 1], khi Lãi suất kỳ khác 0\nGửi hằng tháng = Mục tiêu ÷ Số tháng, khi Lãi suất kỳ = 0',
      en: 'Monthly deposit = Target amount × Period rate ÷ [(1 + Period rate)^Number of months − 1], when the period rate is not 0\nMonthly deposit = Target amount ÷ Number of months, when the period rate = 0',
    },
    substitutionDerived: { i: '{rate} ÷ 100 ÷ 12' },
    substitution: '{target} × {i} ÷ ((1 + {i})^{months} − 1)',
    // Lãi 0%: dải thay số theo nhánh thứ hai của hình, không in 0/0.
    substitutionCases: { key: 'rate', byValue: { 0: '{target} ÷ {months}' } },
    symbols: [
      {
        latex: 'PMT',
        meaning: {
          vi: 'khoản gửi đều hằng tháng, ₫/tháng',
          en: 'equal monthly deposit, ₫ per month',
        },
      },
      {
        latex: 'FV',
        meaning: {
          vi: 'số tiền mục tiêu muốn có ở cuối kỳ, ₫',
          en: 'target amount to have at the end of the period, ₫',
        },
      },
      {
        latex: 'i',
        meaning: {
          vi: 'lãi suất một kỳ, mỗi kỳ là một tháng, dạng thập phân',
          en: 'rate per period, each period one month, as a decimal',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số tháng gửi, mỗi tháng một khoản gửi vào cuối tháng',
          en: 'number of months, one deposit at the end of each month',
        },
      },
      {
        latex: '(1+i)^n - 1',
        meaning: {
          vi: 'tiền lãi kép mà 1 đồng sinh ra sau n kỳ',
          en: 'compound interest that 1 unit earns over n periods',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['tiet kiem muc tieu', 'goal savings', 'gui dinh ky'],
    /*
     * Hình tròn của số tiền mục tiêu: tổng tiền tự gửi vào và phần lãi tích luỹ góp thêm (22/10/2026).
     * Gửi đều PMT trong n tháng thì FV = PMT × n + phần lãi, và phần lãi ≥ 0 vì (1+i)^n − 1 ≥ n·i.
     */
    composition: {
      title: { vi: 'Cơ cấu số tiền mục tiêu', en: 'Target amount breakdown' },
      /* Rút ngắn 26/10/2026: dài hơn 19 ký tự thì bị cắt trên hình thanh ngang. */
      total: { vi: 'Tiền mục tiêu (FV)', en: 'Target amount (FV)' },
      unit: '₫',
      parts: [
        { key: 'totalDeposits', label: { vi: 'Tổng tiền gửi', en: 'Total deposited' } },
        { key: 'interestEarned', label: { vi: 'Tiền lãi tích luỹ', en: 'Interest earned' } },
      ],
    },
    resultUnit: '₫/tháng',
    variables: [
      numberVar(
        'target',
        { vi: 'Số tiền mục tiêu (FV)', en: 'Target amount (FV)' },
        '₫',
        1_000_000_000,
        {
          min: 0,
          max: 100_000_000_000,
          description: {
            vi: 'Số tiền muốn có được vào cuối kỳ.',
            en: 'The amount you want to have by the end of the period.',
          },
        },
      ),
      sliderVar(
        'rate',
        { vi: 'Lãi suất kỳ vọng / năm', en: 'Expected interest rate / year' },
        '%',
        6,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Lợi suất bình quân mỗi năm bạn kỳ vọng cho các khoản đã góp, lãi nhập gốc hằng tháng. Đây là lãi suất danh nghĩa theo năm: màn chia cho 12 rồi ghép từng tháng, nên lãi thực nhận trong một năm cao hơn con số nhập một chút.',
            en: 'The average yearly return you expect on the money set aside, with interest added to the balance every month. This is a nominal yearly rate: the screen divides it by 12 and compounds month by month, so the interest actually earned over a year is slightly higher than the figure entered.',
          },
        },
      ),
      sliderVar(
        'months',
        { vi: 'Thời gian (n)', en: 'Number of months (n)' },
        'tháng',
        60,
        1,
        600,
        1,
        {
          integer: true,
          description: {
            vi: 'Số tháng góp tiền, mỗi tháng một khoản bằng nhau, tính tới lúc cần đủ số tiền mục tiêu.',
            en: 'The number of months of equal monthly deposits, up to when the target amount is needed.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Khoản gửi đều hằng tháng vừa đủ để tích luỹ tới con số mục tiêu.',
        en: 'The equal monthly deposit that is just enough to accumulate to the target amount.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đặt mục tiêu có một khoản tiền vào một mốc cụ thể, như mua xe sau ba năm, và muốn biết mỗi tháng phải để dành bao nhiêu.',
        en: 'Use it when you have set a goal of having a certain sum by a fixed date, such as buying a car in three years, and want to know how much to put aside each month.',
      },
      howToRead: {
        vi: 'So với số tiền bạn thực sự để dành được mỗi tháng: thấp hơn nghĩa là mục tiêu nằm trong tầm với đúng hạn nếu lãi thực nhận bằng mức kỳ vọng, cao hơn là cần kéo dài thời gian, hạ mục tiêu hoặc tăng thu nhập.',
        en: 'Compared with what you can actually put aside each month: lower means the goal is within reach on time if the interest you earn matches your expectation, and higher means you need a longer timeline, a smaller goal or more income.',
      },
      commonMistakes: {
        vi: 'Lấy mục tiêu chia đều cho số tháng rồi coi là đủ - cách đó bỏ qua phần tiền lãi tích luỹ.',
        en: 'Simply dividing the goal evenly by the number of months and assuming that is enough - this ignores the interest that accumulates.',
      },
    },
    example: {
      title: {
        vi: 'Vợ chồng trẻ muốn có 1 tỷ ₫ sau 48 tháng, lãi kỳ vọng 6,8%/năm, tháng 9/2026',
        en: 'A young couple aiming for 1 billion VND in 48 months at an expected 6.8%/year, September 2026',
      },
      inputs: { target: 1_000_000_000, rate: 6.8, months: 48 },
      expected: 18_186_897.31,
      note: {
        vi: 'So với 20.833.333,33 ₫/tháng nếu chia đều 1 tỷ ₫ cho 48 tháng: chỉ cần gửi 18.186.897,31 ₫/tháng, nhẹ hơn 2.646.436,02 ₫, vì tiền lãi gánh hộ 127.028.929,12 ₫ trong bốn năm. Khoản này chỉ đủ nếu lãi giữ được 6,8%/năm suốt 48 tháng, lãi chỉ 4,8%/năm thì phải gửi 18.938.805,57 ₫/tháng.',
        en: 'Compared with 20,833,333.33 VND a month from splitting 1 billion VND evenly over 48 months: the deposit is only 18,186,897.31 VND a month, 2,646,436.02 VND lighter, because interest carries 127,028,929.12 VND over the four years. That holds only if the rate stays at 6.8%/year for all 48 months, and at just 4.8%/year the deposit becomes 18,938,805.57 VND a month.',
      },
      source: {
        vi: 'Biểu lãi suất tiết kiệm trực tuyến 12 tháng nhóm Big4, VietNamNet 09/09/2026.',
        en: 'The Big4 banks’ 12-month online savings rate table, VietNamNet, 2026-09-09.',
      },
    },
    tests: [
      {
        name: '1 tỷ sau 60 tháng, lãi 6%',
        inputs: { target: 1_000_000_000, rate: 6, months: 60 },
        expected: 14_332_801.53,
        tolerance: 1,
      },
      {
        name: 'lãi suất 0% thì chia đều mục tiêu cho số tháng',
        inputs: { target: 1_200_000_000, rate: 0, months: 60 },
        expected: 20_000_000,
      },
      {
        // Cùng mã cảnh báo với hai công thức vay nợ ở trên: kỳ hạn 0 ở đâu cũng là chia cho 0.
        name: 'thời gian bằng 0 thì không có kế hoạch nào',
        inputs: { target: 1_000_000_000, rate: 6, months: 0 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    const n = Math.round(v('months'));
    if (n <= 0) {
      return {
        value: null,
        unit: '₫/tháng',
        /* Ô đếm tháng nguyên (min 1): nhánh chỉ tới được khi số đi vòng qua miền nhập (18/11/2026). */
        warning: atField(
          divideByZero(
            { vi: 'khoản gửi hằng tháng', en: 'the monthly deposit' },
            { vi: 'Thời gian', en: 'Number of months' },
            { vi: 'Nhập thời gian từ 1 tháng trở lên.', en: 'Enter at least 1 month.' },
          ),
          'months',
          { vi: 'Thời gian lớn hơn 0.', en: 'Number of months must be greater than 0.' },
        ),
      };
    }

    const target = v('target');
    const i = monthlyRate(v('rate'));
    if (i === 0) {
      return ok(target / n, '₫/tháng', { extras: { totalDeposits: target, interestEarned: 0 } });
    }

    const payment = (target * i) / (Math.pow(1 + i, n) - 1);
    /*
     * `Math.min`: ở n = 1, (1 + i) − 1 lệch i một hạt bụi dấu phẩy động nên PMT × n nhỉnh hơn mục
     * tiêu (đo: 1.000.000.000,0000213 ở 6 %/năm). Phần lãi khi ấy ra −2e−5, và một phần âm làm mục
     * "Cơ cấu số tiền mục tiêu" biến mất. Về toán PMT × n ≤ FV.
     */
    const totalDeposits = Math.min(payment * n, target);
    return ok(payment, '₫/tháng', {
      extras: { totalDeposits, interestEarned: target - totalDeposits },
    });
  },
  /*
   * Số dư cuối từng năm khi gửi đều khoản hằng tháng mà `calc` vừa tính (23/10/2026): khúc dưới là
   * tiền đã gửi tới lúc ấy, khúc trên là lãi tích luỹ. Cột cuối nằm ở đúng tháng cuối và bằng mục tiêu.
   */
  columns: {
    ...SO_DU_TUNG_NAM,
    unit: '₫',
    series: [
      { key: 'deposits', label: { vi: 'Tiền đã gửi', en: 'Deposited so far' }, tone: 'primary' },
      {
        key: 'interest',
        label: { vi: 'Tiền lãi tích luỹ', en: 'Accumulated interest' },
        tone: 'teal',
      },
    ],
    build: (v, _ctx, output) => {
      const payment = output.value;
      if (payment === null) return null;
      const i = monthlyRate(v('rate'));
      const moc = mocCuoiNam(Math.round(v('months'))).map((t) => ({
        boVao: payment * t,
        soDu: i === 0 ? payment * t : (payment * (Math.pow(1 + i, t) - 1)) / i,
      }));
      return {
        groups: nhomSoDuTheoNam(moc),
        /*
         * Vạch ngang ở mục tiêu (02/11/2026), cùng nếp `so-ky-dca`: các cột lớn dần tới đúng vạch ở
         * cột cuối — khoản góp hằng tháng tính ra để số dư chạm mục tiêu đúng tháng cuối.
         */
        lines: [{ value: v('target'), label: { vi: 'Mục tiêu', en: 'Goal' } }],
      };
    },
  },
};

/** Sáu công thức tài chính cá nhân của đợt này. */
export const PERSONAL_FORMULAS: ReadonlyArray<FormulaModule> = [
  TRA_GOP_NIEN_KIM,
  TRA_GOP_GOC_DEU,
  LICH_TRA_NO,
  LAI_KEP,
  LAI_TIEN_GUI,
  TIET_KIEM_MUC_TIEU,
];

/** Dùng ở màn WF-14 để lấy lịch trả nợ từ chính bộ ô nhập của công thức. */
export function amortisationFor(
  inputs: Readonly<Record<string, number>>,
): AmortisationRow[] | null {
  const v: CalcValues = (key) => inputs[key] ?? Number.NaN;
  return buildAmortisation(v('amount'), v('rate'), v('years'), methodOf(v('method')));
}
