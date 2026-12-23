/**
 * Tầng DOMAIN — nhóm kế hoạch tài chính cá nhân còn thiếu (nhánh 5).
 *
 * Năm công thức khép lại ba nhóm cá nhân: hai của Tiết kiệm (rút trước hạn và so sánh
 * quay vòng kỳ ngắn với kỳ dài — nhóm 'savings' đã có 3 trong personal.ts), hai của
 * Đầu tư (giá vốn trung bình DCA và số kỳ DCA để đạt mục tiêu), một của Thuế TNCN
 * (tổng thuế một giao dịch đầu tư trong năm, cùng khuôn tra biểu phí với fees.ts).
 *
 * Con số kiểm chứng tính độc lập bằng dạng đóng trước khi viết hàm, theo đúng cách
 * tài liệu "FORMULAS & UNIT TEST" của bộ FINANCE CALC đã làm với nhóm tiết kiệm.
 *
 * Quy ước lãi suất giữ nguyên như personal.ts (CON-05): biến `%` nhập theo mức người
 * đọc thấy trên hợp đồng — 5,5 nghĩa là 5,5%/năm — đổi sang lãi suất kỳ trong thân hàm.
 */

import { ok } from '../calc-output';
import type { FormulaModule } from '../calc/types';
import { lamTronLen } from '../lam-tron';
import { clampRepeatCount } from '../registry/repeat';
import type { FormulaSource } from '../registry/types';
import type { VariableSpec } from '../types';
import { tenTran, vuotTran } from '../tran-ket-qua';
import { atField, divideByZero, meaningless, vuotQuyMo } from '../warnings';
import {
  SOURCE_CORPORATE_FINANCE,
  SOURCE_PIT_LAW,
  SO_DU_TUNG_NAM,
  missingConstant,
  mocCuoiNam,
  nhomSoDuTheoNam,
  numberVar,
  rateOf,
  sliderVar,
} from './shared';

/**
 * Văn bản quy định cách trả lãi khi rút tiền gửi trước hạn: nhận theo mức lãi suất
 * tiền gửi không kỳ hạn thấp nhất của chính tổ chức tín dụng đó.
 */
const SOURCE_EARLY_WITHDRAWAL: FormulaSource = {
  label: {
    vi: 'Thông tư 04/2022/TT-NHNN về việc áp dụng lãi suất rút trước hạn tiền gửi',
    en: 'Circular 04/2022/TT-NHNN on applying early-withdrawal interest rates to deposits',
  },
};

/**
 * Văn bản quy định cách ngân hàng tính tiền lãi: số dư × lãi suất năm ÷ 365 × số ngày thực tế
 * duy trì số dư. Là căn cứ để `rut-truoc-han` nhận SỐ NGÀY thực gửi chứ không phải số tháng.
 */
const SOURCE_INTEREST_METHOD: FormulaSource = {
  label: {
    vi: 'Thông tư 14/2017/TT-NHNN quy định phương pháp tính lãi trong hoạt động nhận tiền gửi, cấp tín dụng',
    en: 'Circular 14/2017/TT-NHNN on the method of calculating interest on deposits and credit',
  },
};

/*
 * ── 1. Lãi thực nhận khi rút trước hạn ─────────────────────────────────────────────────
 * Nhóm 'savings'. Rút trước hạn thì toàn bộ thời gian đã gửi chỉ được trả lãi không
 * kỳ hạn — con số nhỏ đến bất ngờ so với mức ghi trên hợp đồng.
 */

export const RUT_TRUOC_HAN: FormulaModule = {
  spec: {
    id: 'rut-truoc-han',
    categoryId: 'savings',
    name: { vi: 'Lãi thực nhận khi rút trước hạn', en: 'Interest received on early withdrawal' },
    description: {
      vi: 'Tiền lãi thực nhận khi rút sổ tiết kiệm trước hạn - chỉ được trả theo lãi suất không kỳ hạn, mức cụ thể tuỳ từng ngân hàng.',
      en: 'The interest actually received when a term deposit is withdrawn before maturity - paid only at the demand-deposit rate, with the exact rate varying by bank.',
    },
    /*
     * Theo NGÀY, không theo tháng (25/11/2026, phản hồi người dùng: "Thời gian chỉ nhận số nguyên
     * tháng, trong khi ngân hàng tính lãi rút trước hạn theo số ngày thực gửi"). Thông tư
     * 14/2017/TT-NHNN: tiền lãi = số dư × lãi suất năm ÷ 365 × số ngày thực tế. Trước đó ô là
     * `monthsHeld` (tháng, số nguyên) và hình vẽ t ÷ 12.
     */
    latex: 'I = P \\times r_{kkh} \\times \\frac{d}{365}',
    expression: {
      vi: 'Lãi thực nhận = Số tiền gửi × Lãi suất không kỳ hạn năm × Số ngày đã gửi ÷ 365',
      en: 'Interest received = Deposit amount × Annual demand-deposit rate × Days held ÷ 365',
    },
    substitutionDerived: { rKkh: '{demandRate} ÷ 100' },
    substitution: '{principal} × {rKkh} × {daysHeld} ÷ 365',
    symbols: [
      {
        latex: 'I',
        meaning: {
          vi: 'lãi thực nhận khi rút trước hạn, ₫',
          en: 'interest actually received on early withdrawal, ₫',
        },
      },
      {
        latex: 'P',
        meaning: { vi: 'số tiền gửi trên sổ, ₫', en: 'deposit amount, ₫' },
      },
      {
        latex: 'r_{kkh}',
        meaning: {
          vi: 'lãi suất không kỳ hạn của ngân hàng một năm, dạng thập phân, tức 1% là 0,01',
          en: "the bank's demand-deposit rate per year, as a decimal, so 1% is 0.01",
        },
      },
      {
        latex: 'd',
        meaning: {
          vi: 'số ngày thực gửi tính tới ngày rút, ngày',
          en: 'actual days held up to the withdrawal date, days',
        },
      },
      {
        latex: '365',
        meaning: {
          vi: 'số ngày một năm, ngân hàng quy lãi suất năm về từng ngày theo mốc này',
          en: 'days in a year, the basis banks use to scale the annual rate to one day',
        },
      },
    ],
    /*
     * ── Vì sao THÁC NƯỚC, sau khi đã là `none` suốt từ đầu ──────────────────────────────────
     *
     * Quét biến nào cũng ra đoạn thẳng qua gốc (tích của ba đầu vào với một hằng, cùng luật với
     * nhóm phí & thuế — xem docblock đầu `fees.ts`), nên đường quét đúng là thứ không đáng vẽ.
     * Nhưng đó chính là tiêu chí của nhóm `waterfall`: bốn công thức mang nhãn ấy đều có đường
     * quét thẳng, nên với chúng BÓC TÁCH mới là cái hình. Công thức này nay là công thức thứ năm.
     *
     * Đường đi tới đây, ghi lại vì nó là một quyết định bị đảo (06/10/2026):
     *
     *   · Chủ dự án kéo thanh trượt "Lãi suất hợp đồng / năm" và hỏi vì sao không có gì đổi. Đúng
     *     vậy, và KHÔNG phải lỗi số học: rút trước hạn thì lãi trả theo lãi suất không kỳ hạn, nên
     *     lãi suất hợp đồng không nằm trong phép tính ra kết quả. Nhưng nó quyết định **số tiền bị
     *     mất vì rút sớm** (`lostInterest`) — thứ `calc` đã tính sẵn mà không khối nào đọc tới.
     *   · Lần chữa đầu khai `breakdown` và giữ `none`, vì lúc ấy khối "Từ các ô trên, công thức
     *     tính ra" đọc thẳng `spec.breakdown` nên hai con số có chỗ bày mà không cần hình.
     *   · Cùng ngày chủ dự án cho bỏ hẳn khối ấy trên cả 9 công thức — đo ra nó chép lại đúng cột
     *     và trị số mà hình bóc tách đã vẽ. Công thức này là ca DUY NHẤT không có hình để chép,
     *     nên bỏ khối mà giữ `none` là ô "Lãi suất hợp đồng" chết trở lại.
     *
     * Nên nó nhận đúng cái hình mà hình dạng đường quét của nó vốn đã đủ tiêu chuẩn. Dấu: kết quả
     * = lãi theo lãi suất hợp đồng TRỪ phần bị mất, nên hai chặng cộng đúng về kết quả — bất biến
     * `chart.test.ts` quét toàn Registry.
     *
     * Điều đáng nói còn lại — rút trước hạn thì lãi tính theo lãi suất KHÔNG KỲ HẠN chứ không theo
     * lãi suất đã cam kết — vẫn do `explanation` và `commonMistakes` lo, như trước.
     */
    chartType: 'waterfall',
    breakdown: [
      {
        key: 'interestAtContractRate',
        sign: 1,
        /* Ba nhãn rút ngắn 26/10/2026: dài hơn 19 ký tự là bị cắt trên hình thanh ngang. */
        shortLabel: { vi: 'Lãi theo hợp đồng', en: 'Contract interest' },
      },
      {
        key: 'lostInterest',
        sign: -1,
        shortLabel: { vi: 'Lãi mất do rút sớm', en: 'Interest lost' },
      },
    ],
    /* Cột tổng: tên công thức "Lãi thực nhận khi rút trước hạn" (31 ký tự) bị cắt trên thanh ngang. */
    breakdownTotal: { vi: 'Lãi thực nhận', en: 'Interest received' },
    level: 'basic',
    tags: ['rut truoc han', 'lai khong ky han', 'tiet kiem', 'early withdrawal'],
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
            vi: 'Số tiền gốc trên sổ tiết kiệm.',
            en: 'The principal held in the term deposit.',
          },
        },
      ),
      sliderVar(
        'contractRate',
        { vi: 'Lãi suất hợp đồng / năm', en: 'Contract rate / year' },
        '%',
        5.5,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Mức lãi ghi trên sổ - chỉ được hưởng nếu gửi đủ kỳ hạn.',
            en: 'The rate stated in the deposit contract - only earned if held for the full term.',
          },
        },
      ),
      sliderVar(
        'termMonths',
        { vi: 'Kỳ hạn hợp đồng', en: 'Contract term' },
        'tháng',
        12,
        1,
        360,
        1,
        {
          integer: true,
          description: {
            vi: 'Kỳ hạn ghi trên sổ tiết kiệm.',
            en: 'The term stated in the deposit contract.',
          },
        },
      ),
      numberVar('daysHeld', { vi: 'Số ngày đã gửi (d)', en: 'Days held (d)' }, 'ngày', 150, {
        min: 0,
        max: 10_950,
        integer: true,
        description: {
          vi: 'Số ngày thực gửi, đếm từ ngày gửi tới ngày rút.',
          en: 'The actual number of days on deposit, counted from the deposit date to the withdrawal date.',
        },
      }),
      numberVar(
        'demandRate',
        { vi: 'Lãi suất không kỳ hạn / năm (rkkh)', en: 'Demand-deposit rate / year (rdemand)' },
        '%',
        0.1,
        {
          min: 0,
          max: 100,
          level: 'advanced',
          description: {
            vi: 'Mỗi ngân hàng một mức, thường rất thấp - xem biểu lãi suất không kỳ hạn của ngân hàng bạn rồi nhập vào đây.',
            en: "Each bank sets its own rate, usually very low - check your bank's demand-deposit rate table and enter it here.",
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Số tiền lãi ít ỏi còn nhận được khi phá vỡ kỳ hạn: toàn bộ thời gian đã gửi bị tính lại theo lãi suất không kỳ hạn.',
        en: 'The meager interest still received when breaking the term early: the entire holding period is recalculated at the demand-deposit rate.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn cần tiền gấp giữa chừng và muốn biết nếu rút sổ tiết kiệm trước ngày đáo hạn thì còn nhận được bao nhiêu tiền lãi.',
        en: 'Use it when you suddenly need cash partway through a term and want to know how much interest you would still get by closing your savings deposit before maturity.',
      },
      howToRead: {
        vi: 'So với tiền lãi tính theo lãi suất ghi trên sổ cho đúng số ngày đã gửi: con số này thấp hơn bao nhiêu thì bạn bỏ lại bấy nhiêu tiền lãi vì rút sớm. Kết quả 0 ₫ nghĩa là rút ngay trong ngày gửi hoặc ngân hàng không trả lãi không kỳ hạn.',
        en: 'Compared with the interest the contract rate of your deposit would pay for the same days held: the gap between the two is the interest you give up by withdrawing early. A result of 0 ₫ means the money was withdrawn on the day it was deposited, or the bank pays no interest on demand deposits.',
      },
      commonMistakes: {
        vi: 'Tưởng gửi được gần hết kỳ hạn thì lãi mất ít. Rút trước hạn dù chỉ một ngày, cả quãng đã gửi vẫn chỉ được trả lãi không kỳ hạn. Đếm số tháng rồi nhân 30 cũng làm lệch kết quả, vì tháng có 28 đến 31 ngày; hãy đếm đúng số ngày thực gửi.',
        en: 'Assuming that holding almost the full term means losing little interest. Withdraw early by even one day and the entire holding period is still paid only at the demand-deposit rate. Counting months and multiplying by 30 also skews the result, since months have 28 to 31 days; count the actual days on deposit.',
      },
    },
    example: {
      title: {
        vi: 'Sổ 1 tỷ ₫ kỳ hạn 6 tháng lãi 8,1%/năm, cần tiền gấp nên rút sau 92 ngày, năm 2026',
        en: 'A 1 billion VND deposit with a 6-month term at 8.1%/year, withdrawn after 92 days for an urgent need, 2026',
      },
      inputs: {
        principal: 1_000_000_000,
        contractRate: 8.1,
        termMonths: 6,
        daysHeld: 92,
        demandRate: 0.1,
      },
      expected: 252_054.79,
      note: {
        vi: 'So với 20.416.438,36 ₫ tiền lãi 92 ngày tính theo mức 8,1%/năm ghi trên sổ: rút sớm chỉ còn 252.054,79 ₫, tức bỏ lại 20.164.383,57 ₫, bằng 98,77% tiền lãi của 92 ngày đã gửi.',
        en: 'Compared with the 20,416,438.36 VND that 92 days would earn at the contract rate of 8.1%/year: withdrawing early leaves only 252,054.79 VND, giving up 20,164,383.57 VND, 98.77% of the interest for the 92 days held.',
      },
      source: {
        vi: 'Thông tư 04/2022/TT-NHNN hiệu lực 01/08/2022; lãi suất không kỳ hạn 0,1%/năm niêm yết năm 2026.',
        en: 'Circular 04/2022/TT-NHNN, effective 2022-08-01; a 0.1%/year demand-deposit rate quoted in 2026.',
      },
    },
    tests: [
      {
        name: 'rút sau 150 ngày chỉ nhận lãi không kỳ hạn',
        inputs: {
          principal: 100_000_000,
          contractRate: 5.5,
          termMonths: 12,
          daysHeld: 150,
          demandRate: 0.1,
        },
        expected: 41_095.89,
        tolerance: 1,
      },
      {
        name: 'rút ngay khi vừa gửi thì không có đồng lãi nào',
        inputs: {
          principal: 100_000_000,
          contractRate: 5.5,
          termMonths: 12,
          daysHeld: 0,
          demandRate: 0.1,
        },
        expected: 0,
      },
      {
        name: 'đã gửi đủ kỳ hạn thì không còn là rút trước hạn',
        inputs: {
          principal: 100_000_000,
          contractRate: 5.5,
          termMonths: 12,
          daysHeld: 365,
          demandRate: 0.1,
        },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_EARLY_WITHDRAWAL, SOURCE_INTEREST_METHOD, SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    /* Kỳ hạn ghi trên sổ theo tháng; quy ra ngày theo năm 365 ngày để so với số ngày đã gửi. */
    if (v('daysHeld') >= (v('termMonths') * 365) / 12) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          meaningless(
            {
              vi: 'Số ngày đã gửi bằng hoặc vượt kỳ hạn nên đây không còn là rút trước hạn.',
              en: 'The days held equal or exceed the term, so this is no longer an early withdrawal.',
            },
            {
              vi: 'Dùng công thức Lãi tiền gửi có kỳ hạn để tính lãi khi gửi đủ kỳ.',
              en: 'Use the Term deposit interest formula to calculate interest for a full term.',
            },
          ),
          'daysHeld',
          {
            vi: 'Số ngày đã gửi phải ít hơn số ngày của Kỳ hạn hợp đồng.',
            en: 'Days held must be fewer than the days in the contract term.',
          },
        ),
      };
    }

    const principal = v('principal');
    const received = ((principal * v('demandRate')) / 100 / 365) * v('daysHeld');
    const atContractRate = ((principal * v('contractRate')) / 100 / 365) * v('daysHeld');

    return ok(received, '₫', {
      extras: {
        interestAtContractRate: atContractRate,
        lostInterest: atContractRate - received,
      },
    });
  },
};

/*
 * ── 2. Gửi quay vòng kỳ ngắn hay gửi kỳ dài ────────────────────────────────────────────
 * Nhóm 'savings'. Quay vòng kỳ ngắn được lãi kép hoá theo số lần quay vòng, đổi lại
 * lãi suất kỳ ngắn thường thấp hơn kỳ dài — công thức này cho biết bên nào thắng.
 */

export const GUI_QUAY_VONG: FormulaModule = {
  spec: {
    id: 'gui-quay-vong',
    categoryId: 'savings',
    name: {
      vi: 'Gửi quay vòng kỳ ngắn hay gửi kỳ dài',
      en: 'Rolling short-term vs long-term deposit',
    },
    description: {
      vi: 'Chênh lệch tiền cuối kỳ giữa gửi kỳ ngắn quay vòng liên tục và gửi một sổ kỳ dài.',
      en: 'The difference in ending balance between continuously rolling over short-term deposits and holding a single long-term deposit.',
    },
    latex:
      '\\Delta = P\\left(1 + \\frac{r_n \\, m}{12}\\right)^{k} - P\\left(1 + \\frac{r_d \\, T}{12}\\right)',
    expression: {
      vi: 'Chênh lệch = Tiền gửi × (1 + Lãi suất kỳ ngắn × Kỳ hạn ngắn ÷ 12)^Số vòng quay − Tiền gửi × (1 + Lãi suất kỳ dài × Tổng số tháng ÷ 12)',
      en: 'Difference = Deposit × (1 + Short-term rate × Short deposit term ÷ 12)^Number of rounds − Deposit × (1 + Long-term rate × Total months ÷ 12)',
    },
    substitutionDerived: { rNgan: '{shortRate} ÷ 100', rDai: '{longRate} ÷ 100' },
    substitution:
      '{principal} × (1 + {rNgan} × {shortMonths} ÷ 12)^({totalMonths} ÷ {shortMonths}) − {principal} × (1 + {rDai} × {totalMonths} ÷ 12)',
    symbols: [
      {
        latex: '\\Delta',
        meaning: {
          vi: 'chênh lệch tiền cuối kỳ, quay vòng kỳ ngắn trừ gửi kỳ dài, ₫',
          en: 'difference in ending balance, rolling short terms minus the long-term deposit, ₫',
        },
      },
      { latex: 'P', meaning: { vi: 'số tiền gửi ban đầu, ₫', en: 'initial deposit amount, ₫' } },
      {
        latex: 'r_n',
        meaning: {
          vi: 'lãi suất kỳ ngắn một năm, dạng thập phân, tức 1% là 0,01',
          en: 'short-term rate per year, as a decimal, so 1% is 0.01',
        },
      },
      { latex: 'm', meaning: { vi: 'kỳ hạn ngắn, tháng', en: 'short deposit term, months' } },
      {
        latex: '12',
        meaning: {
          vi: 'số tháng một năm, quy lãi suất năm về số tháng đang gửi',
          en: 'months in a year, scaling the annual rate to the months on deposit',
        },
      },
      {
        latex: 'k',
        meaning: {
          vi: 'số vòng gửi kỳ hạn ngắn nối tiếp nhau',
          en: 'number of short deposits rolled over one after another',
        },
      },
      {
        latex: 'r_d',
        meaning: {
          vi: 'lãi suất kỳ dài một năm, dạng thập phân, tức 1% là 0,01',
          en: 'long-term rate per year, as a decimal, so 1% is 0.01',
        },
      },
      {
        latex: 'T',
        meaning: {
          vi: 'tổng thời gian so sánh, cũng là kỳ hạn của sổ dài, tháng',
          en: 'total comparison time, also the term of the long-term deposit, months',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['quay vong', 'ky ngan', 'ky dai', 'tiet kiem', 'rollover', 'lai kep'],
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
            vi: 'Số tiền gửi ban đầu, giữ nguyên suốt thời gian so sánh.',
            en: 'The initial deposit amount, held constant throughout the comparison period.',
          },
        },
      ),
      sliderVar(
        'shortRate',
        { vi: 'Lãi suất kỳ ngắn / năm (rn)', en: 'Short-term rate / year (rshort)' },
        '%',
        4.7,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Lãi suất của kỳ hạn ngắn định quay vòng. Lãi tính theo tháng tròn, còn ngân hàng có thể tính theo số ngày thực tế chia 365, nên tiền lãi chênh nhẹ.',
            en: 'The rate of the short deposit term you intend to roll over. Interest is counted in whole months, while a bank may count actual days over 365, so the interest differs slightly.',
          },
        },
      ),
      sliderVar(
        'shortMonths',
        { vi: 'Kỳ hạn ngắn (m)', en: 'Short deposit term (m)' },
        'tháng',
        3,
        1,
        60,
        1,
        {
          integer: true,
          description: {
            vi: 'Hết mỗi kỳ, cả gốc lẫn lãi được gửi tiếp kỳ mới.',
            en: 'At the end of each short term, both principal and interest are redeposited for a new term.',
          },
        },
      ),
      sliderVar(
        'longRate',
        { vi: 'Lãi suất kỳ dài / năm (rd)', en: 'Long-term rate / year (rlong)' },
        '%',
        5.5,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Lãi suất của sổ kỳ dài gửi một lần tới đáo hạn. Lãi tính theo tháng tròn, còn ngân hàng có thể tính theo số ngày thực tế chia 365, nên tiền lãi chênh nhẹ.',
            en: 'The rate of the long-term deposit, placed once and held to maturity. Interest is counted in whole months, while a bank may count actual days over 365, so the interest differs slightly.',
          },
        },
      ),
      sliderVar(
        'totalMonths',
        { vi: 'Tổng thời gian (T)', en: 'Total time (T)' },
        'tháng',
        12,
        1,
        360,
        1,
        {
          integer: true,
          description: {
            vi: 'Tổng thời gian so sánh - cũng là kỳ hạn của sổ dài.',
            en: 'The total comparison period - also the term of the long-term deposit.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Quay vòng kỳ ngắn thì tiền lãi mỗi vòng được nhập gốc gửi tiếp, nên dù lãi suất thấp hơn vẫn có thể đuổi kịp sổ kỳ dài.',
        en: "When rolling over short terms, each round's interest is folded back into the principal for the next round, so even a lower rate can catch up with a long-term deposit.",
      },
      whenToUse: {
        vi: 'Dùng khi bạn có khoản tiền chưa cần dùng tới trong một thời gian và phân vân giữa gửi kỳ ngắn, hết kỳ lại gửi tiếp, hay khoá luôn một sổ kỳ dài lãi cao hơn.',
        en: 'Use it when you have cash you will not need for a while and are torn between short deposits you keep rolling over and locking it into one longer deposit at a higher rate.',
      },
      howToRead: {
        vi: 'So với mốc 0 đồng: dương nghĩa là quay vòng kỳ ngắn rốt cuộc cầm về nhiều hơn sổ kỳ dài đúng chừng ấy đồng, âm là sổ kỳ dài cầm về nhiều hơn chừng ấy. Số âm không có nghĩa là mất tiền gốc, chỉ là quay vòng thu về ít lãi hơn.',
        en: 'Compared with the 0 mark: positive means rolling over short terms ends with that many more dong than the long-term deposit, and negative means the long-term deposit ends with that much more. A negative figure does not mean losing principal, only that rolling over earns less interest.',
      },
      commonMistakes: {
        vi: 'Quên rằng khi quay vòng, lãi suất kỳ ngắn của các vòng sau có thể đã đổi - công thức giả định mức lãi giữ nguyên suốt các vòng.',
        en: 'Forgetting that when rolling over, the short-term rate of later rounds may have changed - the formula assumes the rate stays constant across all rounds.',
      },
    },
    example: {
      title: {
        vi: '1 tỷ ₫: quay vòng hai kỳ 6 tháng lãi 6,6%/năm so với một sổ 12 tháng lãi 6,8%/năm, tháng 9/2026',
        en: '1 billion VND: rolling two 6-month terms at 6.6%/year versus a single 12-month deposit at 6.8%/year, September 2026',
      },
      inputs: {
        principal: 1_000_000_000,
        shortRate: 6.6,
        shortMonths: 6,
        longRate: 6.8,
        totalMonths: 12,
      },
      expected: -911_000,
      note: {
        vi: 'So với mốc 0 đồng: âm 911.000 ₫ nghĩa là sau 12 tháng, sổ 12 tháng lãi 6,8%/năm cầm về nhiều hơn quay vòng hai sổ 6 tháng đúng số tiền ấy, không phải mất gốc. Lãi năm cao hơn 0,2 điểm phần trăm đáng 2.000.000 ₫, gửi tiếp lãi vòng đầu chỉ bù lại 1.089.000 ₫, và chỉ khi vòng hai vẫn được 6,6%/năm.',
        en: "Compared with the 0 dong mark: minus 911,000 VND means that after 12 months the 12-month deposit at 6.8%/year returns exactly that much more than rolling two 6-month deposits, not that principal is lost. The 0.2 percentage-point higher annual rate is worth 2,000,000 VND, and redepositing the first round's interest wins back only 1,089,000 VND, if the second round still pays 6.6%/year.",
      },
      source: {
        vi: 'Biểu lãi suất tiết kiệm trực tuyến nhóm Big4, VietNamNet 09/09/2026.',
        en: 'The Big4 banks’ online savings rate table, VietNamNet, 2026-09-09.',
      },
    },
    tests: [
      {
        name: 'kỳ 3 tháng 4,7% quay 4 vòng thua sổ 12 tháng 5,5%',
        inputs: {
          principal: 100_000_000,
          shortRate: 4.7,
          shortMonths: 3,
          longRate: 5.5,
          totalMonths: 12,
        },
        expected: -716_511.7,
        tolerance: 1,
      },
      {
        name: 'cùng lãi suất thì quay vòng thắng nhờ lãi kép',
        inputs: {
          principal: 100_000_000,
          shortRate: 5,
          shortMonths: 6,
          longRate: 5,
          totalMonths: 12,
        },
        expected: 62_500,
        tolerance: 1,
      },
      {
        name: 'kỳ ngắn bằng 0 thì không chia được số vòng',
        inputs: {
          principal: 100_000_000,
          shortRate: 4.7,
          shortMonths: 0,
          longRate: 5.5,
          totalMonths: 12,
        },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'tổng thời gian không chia hết cho kỳ ngắn thì không so sánh được',
        inputs: {
          principal: 100_000_000,
          shortRate: 4.7,
          shortMonths: 5,
          longRate: 5.5,
          totalMonths: 12,
        },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    const shortMonths = Math.round(v('shortMonths'));
    if (shortMonths <= 0) {
      return {
        value: null,
        unit: '₫',
        /* Ô đếm tháng nguyên nên "lớn hơn 0" đúng bằng "từ 1 tháng" của dòng gợi ý (18/11/2026). */
        warning: atField(
          divideByZero(
            { vi: 'số vòng quay', en: 'number of rollover rounds' },
            { vi: 'Kỳ hạn ngắn', en: 'Short deposit term' },
            {
              vi: 'Nhập kỳ hạn ngắn từ 1 tháng trở lên.',
              en: 'Enter a short deposit term of 1 month or more.',
            },
          ),
          'shortMonths',
          { vi: 'Kỳ hạn ngắn lớn hơn 0.', en: 'Short deposit term must be greater than 0.' },
        ),
      };
    }

    const totalMonths = Math.round(v('totalMonths'));
    if (totalMonths % shortMonths !== 0) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          meaningless(
            {
              vi: 'Tổng thời gian không chia hết cho kỳ hạn ngắn nên vòng cuối bị dở dang, hai phương án không so sánh được.',
              en: 'The total time is not evenly divisible by the short term, so the final round is incomplete and the two options cannot be compared.',
            },
            {
              vi: 'Chọn tổng thời gian là bội số của kỳ hạn ngắn, ví dụ kỳ 3 tháng thì so ở mốc 6, 9 hay 12 tháng.',
              en: 'Choose a total time that is a multiple of the short term - for a 3-month term, compare at 6, 9, or 12 months.',
            },
          ),
          'totalMonths',
          {
            vi: 'Tổng thời gian phải chia hết cho Kỳ hạn ngắn.',
            en: 'Total time must be evenly divisible by the short deposit term.',
          },
        ),
      };
    }

    const principal = v('principal');
    const cycles = totalMonths / shortMonths;
    const finalShort =
      principal * Math.pow(1 + ((v('shortRate') / 100) * shortMonths) / 12, cycles);
    const finalLong = principal * (1 + ((v('longRate') / 100) * totalMonths) / 12);
    /* Ngưỡng trần (23/12/2026): lãi kỳ ngắn nhập gốc qua nhiều vòng — xem `tran-ket-qua.ts`. */
    if (vuotTran(finalShort, '₫')) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          vuotQuyMo(tenTran('₫'), {
            vi: 'Giảm lãi suất kỳ ngắn hoặc tổng thời gian.',
            en: 'Lower the short-term rate or the total time.',
          }),
          'shortRate',
          {
            vi: 'Lãi suất kỳ ngắn phải thấp hơn để kết quả không vượt 1 tỷ tỷ đồng.',
            en: 'Short-term rate must be lower to keep the result under a billion billion dong.',
          },
        ),
      };
    }

    return ok(finalShort - finalLong, '₫', {
      extras: { finalShort, finalLong, cycles },
    });
  },
  /*
   * Tiền lãi sau từng vòng gửi kỳ ngắn (23/10/2026): mỗi vòng một cột, cao bằng lãi đã nhập gốc tới
   * hết vòng ấy; vạch đứt là tiền lãi nếu gửi một lần kỳ dài, LÚC ĐÁO HẠN (giữa chừng thì rút trước hạn,
   * lãi khác hẳn, nên vạch không có nghĩa ở các vòng trước). Cột cuối trừ vạch ra đúng kết quả.
   *
   * Chỉ vẽ phần LÃI, không chồng tiền gốc bên dưới: bản đầu chồng gốc 100 triệu ₫ dưới vài triệu
   * tiền lãi, và chỗ chênh giữa hai cách gửi (chính là kết quả) chỉ còn vài điểm ảnh (đo 23/10/2026).
   */
  columns: {
    title: { vi: 'Tiền lãi sau từng vòng', en: 'Interest after each round' },
    category: { vi: 'Hết tháng', en: 'End of month' },
    value: { vi: 'Tiền lãi', en: 'Interest' },
    unit: '₫',
    series: [
      {
        key: 'rolling',
        label: { vi: 'Gửi quay vòng kỳ ngắn', en: 'Rolling short deposits' },
        tone: 'primary',
      },
    ],
    build: (v, _ctx, output) => {
      const finalLong = output.extras?.finalLong;
      const cycles = output.extras?.cycles;
      if (output.value === null || finalLong === undefined || cycles === undefined) return null;
      const principal = v('principal');
      const shortMonths = Math.round(v('shortMonths'));
      const perRound = 1 + ((v('shortRate') / 100) * shortMonths) / 12;
      const groups = Array.from({ length: Math.round(cycles) }, (_, k) => {
        const month = (k + 1) * shortMonths;
        return {
          label: {
            vi: `Vòng ${String(k + 1)}, hết tháng ${String(month)}`,
            en: `Round ${String(k + 1)}, end of month ${String(month)}`,
          },
          tick: String(month),
          values: [principal * Math.pow(perRound, k + 1) - principal],
        };
      });
      const totalMonths = Math.round(v('totalMonths'));
      return {
        groups,
        lines: [
          {
            value: finalLong - principal,
            label: {
              vi: `Gửi một lần ${String(totalMonths)} tháng`,
              en: `One ${String(totalMonths)}-month deposit`,
            },
            dash: true,
          },
        ],
      };
    },
  },
};

/*
 * ── 3. Giá vốn trung bình DCA ──────────────────────────────────────────────────────────
 * Nhóm 'investing'. Mỗi đợt mua một cặp tiền/giá; đợt nào chưa có thì để 0 ở cả hai ô.
 *
 * Số đợt do người dùng quyết (13/10/2026). Trước đó công thức khai cứng ba đợt và `calc` chạy vòng
 * `[1, 2, 3]`; chủ dự án hỏi người muốn thử bốn, năm, sáu đợt thì làm sao. Nay ba đợt đầu vẫn khai
 * sẵn trong `variables` (màn mở ra y như cũ), còn từ đợt thứ tư thì sinh từ mẫu ở `repeat` khi
 * người dùng bấm "Thêm đợt mua" — xem `RepeatGroup` ở `registry/types.ts`.
 */

/** Miền của số đợt mua. Một nguồn cho cả biến đếm lẫn vòng lặp của `calc`. */
const DCA_LOTS_MIN = 1;
const DCA_LOTS_MAX = 12;

/**
 * Biến đếm số đợt mua. Màn KHÔNG dựng ô cho nó: hai nút Thêm / Bỏ ở cuối khối Số liệu là điều
 * khiển của nó. Nó vẫn là một biến thật để con số đi cùng bộ số liệu qua bản nháp, phép tính đã
 * lưu và link chia sẻ.
 */
const dcaLotCount: VariableSpec = {
  key: 'lots',
  label: { vi: 'Số đợt mua', en: 'Number of purchase rounds' },
  unit: '',
  type: 'number',
  defaultValue: 3,
  min: DCA_LOTS_MIN,
  max: DCA_LOTS_MAX,
  step: 1,
  level: 'basic',
  description: {
    // Câu của chủ dự án, 20/10/2026 (thay "Số đợt đang nhập, từ 1 tới 12. Đổi bằng nút …").
    vi: 'Số đợt có thể hiển thị là 12 đợt. Có thể thêm đợt mới, tối đa 12 đợt.',
    en: 'Up to 12 rounds can be shown. You can add new rounds, up to 12.',
  },
};

export const GIA_VON_TRUNG_BINH_DCA: FormulaModule = {
  spec: {
    id: 'gia-von-trung-binh-dca',
    categoryId: 'investing',
    name: { vi: 'Giá vốn trung bình khi mua DCA', en: 'DCA average cost per share' },
    description: {
      vi: 'Giá vốn bình quân sau nhiều đợt mua với số tiền và giá khác nhau. Mua nhiều hơn ba đợt thì bấm Thêm đợt mua; đợt nào không có thì nhập 0 vào cả ô tiền lẫn ô giá, đợt đó được bỏ qua.',
      en: 'The average cost basis after several purchase rounds at different amounts and prices. For more than three rounds, press Add a purchase round; for any round that did not happen, enter 0 in both the amount and price fields and that round is skipped.',
    },
    latex: '\\bar{P} = \\frac{\\sum_i C_i}{\\sum_i C_i / P_i}',
    expression: {
      vi: 'Giá vốn trung bình = Tổng tiền đã mua ÷ Tổng số cổ phiếu mua được',
      en: 'Average cost = Total amount invested ÷ Total shares acquired',
    },
    substitutionRepeat: {
      tongTien: { count: 'lots', join: '+', term: '{amount#}', skipZero: 'amount#' },
      tongCp: { count: 'lots', join: '+', term: '{amount#} ÷ {price#}', skipZero: 'amount#' },
    },
    substitution: '{tongTien} ÷ {tongCp}',
    symbols: [
      {
        latex: '\\bar{P}',
        meaning: { vi: 'giá vốn trung bình của một cổ phiếu, ₫', en: 'average cost per share, ₫' },
      },
      {
        latex: 'i',
        meaning: {
          vi: 'số thứ tự đợt mua, từ 1 tới số đợt bạn nhập',
          en: 'purchase round number, 1 to the number of rounds entered',
        },
      },
      { latex: 'C_i', meaning: { vi: 'tiền mua đợt i, ₫', en: 'amount invested in round i, ₫' } },
      { latex: 'P_i', meaning: { vi: 'giá mua đợt i, ₫', en: 'purchase price in round i, ₫' } },
      {
        latex: '\\sum_i C_i',
        meaning: {
          vi: 'tổng tiền đã mua qua các đợt, ₫',
          en: 'total amount invested across the rounds, ₫',
        },
      },
      {
        latex: '\\sum_i C_i / P_i',
        meaning: {
          vi: 'tổng số cổ phiếu mua được qua các đợt, CP',
          en: 'total shares acquired across the rounds',
        },
      },
    ],
    /*
     * MỞ biểu đồ ở đợt kiểm kê — trước đó khai `'none'`. Luật chung "hàm bậc nhất thì đừng vẽ"
     * không áp được: giá vốn bình quân có ẩn số ở MẪU (`Σ Cᵢ/Pᵢ`), nên quét giá một đợt mua ra
     * ĐƯỜNG CONG chứ không phải đường thẳng. Đo trên Registry: 41 điểm cho 40 bước khác nhau, giảm
     * dần 754 → 728 → 703 → 679…
     *
     * Đường cong ấy chính là điều khó thấy nhất của DCA: mua thêm ở giá cao thì giá vốn nhích lên
     * NGÀY CÀNG CHẬM, chứ không tăng đều theo giá.
     */
    chartType: 'sensitivity',
    level: 'basic',
    isFeatured: true,
    tags: ['dca', 'gia von trung binh', 'trung binh gia', 'average cost', 'dau tu dinh ky'],
    resultUnit: '₫',
    variables: [
      dcaLotCount,
      numberVar(
        'amount1',
        { vi: 'Tiền mua đợt 1 (C1)', en: 'Amount invested, round 1 (C1)' },
        '₫',
        10_000_000,
        {
          min: 0,
          max: 100_000_000_000,
          description: {
            vi: 'Số tiền bỏ ra ở đợt mua thứ nhất.',
            en: 'The amount spent in the first purchase round.',
          },
        },
      ),
      numberVar(
        'price1',
        { vi: 'Giá mua đợt 1 (P1)', en: 'Purchase price, round 1 (P1)' },
        '₫',
        50_000,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Giá khớp lệnh của đợt thứ nhất.',
            en: 'The matched price of the first round.',
          },
        },
      ),
      numberVar(
        'amount2',
        { vi: 'Tiền mua đợt 2 (C2)', en: 'Amount invested, round 2 (C2)' },
        '₫',
        10_000_000,
        {
          min: 0,
          max: 100_000_000_000,
          description: {
            vi: 'Nhập 0 nếu không có đợt này.',
            en: 'Enter 0 if this round did not happen.',
          },
        },
      ),
      numberVar(
        'price2',
        { vi: 'Giá mua đợt 2 (P2)', en: 'Purchase price, round 2 (P2)' },
        '₫',
        40_000,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Nhập 0 nếu không có đợt này.',
            en: 'Enter 0 if this round did not happen.',
          },
        },
      ),
      numberVar(
        'amount3',
        { vi: 'Tiền mua đợt 3 (C3)', en: 'Amount invested, round 3 (C3)' },
        '₫',
        10_000_000,
        {
          min: 0,
          max: 100_000_000_000,
          description: {
            vi: 'Nhập 0 nếu không có đợt này.',
            en: 'Enter 0 if this round did not happen.',
          },
        },
      ),
      numberVar(
        'price3',
        { vi: 'Giá mua đợt 3 (P3)', en: 'Purchase price, round 3 (P3)' },
        '₫',
        25_000,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Nhập 0 nếu không có đợt này.',
            en: 'Enter 0 if this round did not happen.',
          },
        },
      ),
    ],
    /*
     * Đợt thứ tư trở đi. Ô của đợt mới mang số 0, đúng quy ước "0 là không có đợt này" đã có từ
     * trước: bấm Thêm thì kết quả đứng yên cho tới khi người dùng gõ, và gõ tiền mà chưa gõ giá thì
     * `calc` báo đúng tên ô giá của đợt ấy. Ô số của màn không có trạng thái "để trống"
     * (`NumberInput` không bao giờ đẩy ô trống lên, FR-06), nên 0 là cách duy nhất nói "chưa có".
     */
    repeat: {
      countKey: 'lots',
      fields: [
        numberVar(
          'amount',
          { vi: 'Tiền mua đợt {n} (C{n})', en: 'Amount invested, round {n} (C{n})' },
          '₫',
          0,
          {
            min: 0,
            max: 100_000_000_000,
            description: {
              vi: 'Nhập 0 nếu không có đợt này.',
              en: 'Enter 0 if this round did not happen.',
            },
          },
        ),
        numberVar(
          'price',
          { vi: 'Giá mua đợt {n} (P{n})', en: 'Purchase price, round {n} (P{n})' },
          '₫',
          0,
          {
            min: 0,
            max: 10_000_000,
            description: {
              vi: 'Nhập 0 nếu không có đợt này.',
              en: 'Enter 0 if this round did not happen.',
            },
          },
        ),
      ],
      addLabel: { vi: 'Thêm đợt mua', en: 'Add a purchase round' },
      removeLabel: { vi: 'Bỏ đợt {n}', en: 'Remove round {n}' },
    },
    explanation: {
      meaning: {
        vi: 'Mức giá bình quân thực sự đã trả cho mỗi cổ phiếu sau khi gom nhiều đợt mua rải đều theo thời gian (DCA) ở các mức giá cao lẫn thấp.',
        en: 'The average price actually paid per share after combining several purchases spread out over time (DCA) at both high and low prices.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đã mua một cổ phiếu nhiều đợt ở các giá khác nhau và muốn biết bình quân mình đã trả bao nhiêu cho mỗi cổ phiếu, trước khi quyết định mua thêm hay chờ.',
        en: 'Use it when you have bought the same stock in several rounds at different prices and want to know what you really paid per share on average, before deciding whether to buy more or wait.',
      },
      howToRead: {
        vi: 'So với giá khớp hiện tại của mã trên bảng giá: giá thị trường cao hơn giá vốn này nghĩa là tính gộp mọi đợt mua, bạn đang lãi, thấp hơn là đang lỗ, chưa trừ phí và thuế.',
        en: "Compared with the stock's current market price: a market price above this average cost means that, taking all rounds together, you are in profit, and below it means a loss, before fees and taxes.",
      },
      commonMistakes: {
        vi: 'Cộng các mức giá rồi chia cho số đợt, coi đó là giá vốn. Cách tính này bỏ qua số tiền khác nhau ở mỗi đợt, nên có thể lệch khá xa so với giá vốn thực - lệch theo hướng nào còn tuỳ đợt nào được rót nhiều tiền hơn.',
        en: 'Adding up the prices and dividing by the number of rounds, treating that as the cost basis. This ignores the different amount invested each round, so it can be well off the real average cost - which direction it drifts depends on which round received more money.',
      },
    },
    example: {
      title: {
        vi: 'Chia vốn mua FPT làm ba đợt 10 triệu ₫, các phiên 15/07 – 21/08/2026',
        en: 'Splitting capital into three 10 million VND FPT purchases, sessions from 2026-07-15 to 2026-08-21',
      },
      inputs: {
        lots: 3,
        amount1: 10_000_000,
        price1: 66_800,
        amount2: 10_000_000,
        price2: 62_900,
        amount3: 10_000_000,
        price3: 72_000,
      },
      expected: 67_028.32,
      note: {
        vi: 'So với giá 72.000 ₫ của đợt mua cuối: giá vốn trung bình 67.028,32 ₫ thấp hơn 4.971,68 ₫, tức nếu bán hết ở giá ấy thì 30 triệu ₫ đã bỏ ra đang lãi 7,42%, chưa trừ phí và thuế. Tính cả phí mua, phí bán và thuế bán thì giá phải từ 67.297,11 ₫ trở lên mới thật sự hoà vốn.',
        en: 'Compared with the 72,000 VND paid in the last round: the 67,028.32 VND average cost is 4,971.68 VND lower, so selling everything at that price would leave the 30 million VND invested 7.42% ahead, before fees and tax. Counting the buy fee, sell fee and transfer tax, the price has to reach 67,297.11 VND before the position truly breaks even.',
      },
      source: {
        vi: 'Giá đóng cửa FPT các phiên 15/07, 24/07 và 21/08/2026, Investing.com.',
        en: 'FPT closing prices for the 2026-07-15, 2026-07-24 and 2026-08-21 sessions, Investing.com.',
      },
    },
    tests: [
      {
        name: 'ba đợt cùng số tiền, giá khác nhau',
        inputs: {
          lots: 3,
          amount1: 10_000_000,
          price1: 50_000,
          amount2: 10_000_000,
          price2: 40_000,
          amount3: 10_000_000,
          price3: 25_000,
        },
        expected: 35_294.12,
        tolerance: 1,
      },
      {
        name: 'đợt 3 nhập 0 thì chỉ tính hai đợt đầu',
        inputs: {
          lots: 3,
          amount1: 10_000_000,
          price1: 50_000,
          amount2: 10_000_000,
          price2: 40_000,
          amount3: 0,
          price3: 0,
        },
        expected: 44_444.44,
        tolerance: 1,
      },
      {
        name: 'có tiền mua nhưng giá đợt đó bằng 0 thì không chia được',
        inputs: {
          lots: 3,
          amount1: 10_000_000,
          price1: 0,
          amount2: 0,
          price2: 0,
          amount3: 0,
          price3: 0,
        },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'cả ba đợt đều 0 thì chưa có đợt mua nào',
        inputs: { lots: 3, amount1: 0, price1: 0, amount2: 0, price2: 0, amount3: 0, price3: 0 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        // 40.000.000 ÷ (200 + 250 + 400 + 500) cổ phiếu.
        name: 'thêm đợt thứ tư thì đợt ấy vào cả tử lẫn mẫu',
        inputs: {
          lots: 4,
          amount1: 10_000_000,
          price1: 50_000,
          amount2: 10_000_000,
          price2: 40_000,
          amount3: 10_000_000,
          price3: 25_000,
          amount4: 10_000_000,
          price4: 20_000,
        },
        expected: 29_629.63,
        tolerance: 1,
      },
      {
        name: 'đợt vừa thêm còn để 0 ở cả hai ô thì kết quả chưa đổi',
        inputs: {
          lots: 4,
          amount1: 10_000_000,
          price1: 50_000,
          amount2: 10_000_000,
          price2: 40_000,
          amount3: 10_000_000,
          price3: 25_000,
          amount4: 0,
          price4: 0,
        },
        expected: 35_294.12,
        tolerance: 1,
      },
      {
        name: 'đợt thứ tư có tiền mà chưa có giá thì không chia được',
        inputs: {
          lots: 4,
          amount1: 10_000_000,
          price1: 50_000,
          amount2: 10_000_000,
          price2: 40_000,
          amount3: 10_000_000,
          price3: 25_000,
          amount4: 10_000_000,
          price4: 0,
        },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'số đợt là 4 mà thiếu ô của đợt thứ tư thì báo chưa nhập đủ',
        inputs: {
          lots: 4,
          amount1: 10_000_000,
          price1: 50_000,
          amount2: 10_000_000,
          price2: 40_000,
          amount3: 10_000_000,
          price3: 25_000,
        },
        expected: null,
        expectedWarning: 'INCOMPLETE_INPUT',
      },
      {
        // Bỏ bớt đợt: ô của đợt 2 và 3 còn số nhưng không còn được tính.
        name: 'chỉ còn một đợt thì giá vốn bằng đúng giá đợt ấy',
        inputs: {
          lots: 1,
          amount1: 10_000_000,
          price1: 50_000,
          amount2: 10_000_000,
          price2: 40_000,
          amount3: 10_000_000,
          price3: 25_000,
        },
        expected: 50_000,
        tolerance: 1,
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    let totalInvested = 0;
    let totalShares = 0;

    // Cùng phép kẹp với `runFormula()`, nên vòng lặp đi qua đúng những đợt đã được kiểm là có số.
    const lots = clampRepeatCount(v('lots'), DCA_LOTS_MIN, DCA_LOTS_MAX);

    for (let lot = 1; lot <= lots; lot += 1) {
      const amount = v(`amount${lot}`);
      if (amount === 0) continue; // Đợt bỏ trống — nhập 0 nghĩa là không có đợt này.

      const price = v(`price${lot}`);
      if (price === 0) {
        return {
          value: null,
          unit: '₫',
          warning: atField(
            divideByZero(
              { vi: 'số cổ phiếu mua được', en: 'shares acquired' },
              { vi: `Giá mua đợt ${lot}`, en: `Purchase price, round ${lot}` },
              {
                vi: `Nhập giá mua đợt ${lot} lớn hơn 0, hoặc đưa cả tiền mua đợt ${lot} về 0 nếu không có đợt này.`,
                en: `Enter a purchase price greater than 0 for round ${lot}, or set the amount for round ${lot} to 0 if this round did not happen.`,
              },
            ),
            `price${lot}`,
            /* Giá 0 chỉ hỏng khi đợt ấy có tiền mua: đợt bỏ trống nhập 0 ở cả hai ô (18/11/2026). */
            {
              vi: `Giá mua đợt ${lot} lớn hơn 0 khi Tiền mua đợt ${lot} khác 0.`,
              en: `Purchase price, round ${lot} must be greater than 0 when amount invested, round ${lot} is not 0.`,
            },
          ),
        };
      }

      totalInvested += amount;
      totalShares += amount / price;
    }

    /* Tới đây mọi đợt có tiền đều có giá dương, nên tổng cổ phiếu 0 nghĩa là mọi đợt đều bỏ trống. */
    if (totalShares === 0) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          divideByZero(
            { vi: 'giá vốn trung bình', en: 'average cost' },
            { vi: 'Tổng số cổ phiếu', en: 'Total shares' },
            {
              vi: 'Nhập ít nhất một đợt mua với số tiền và giá lớn hơn 0.',
              en: 'Enter at least one purchase round with an amount and price greater than 0.',
            },
          ),
          'amount1',
          {
            vi: 'Tiền mua của ít nhất một đợt phải lớn hơn 0.',
            en: 'At least one round must have an amount invested greater than 0.',
          },
        ),
      };
    }

    return ok(totalInvested / totalShares, '₫', {
      extras: { totalInvested, totalShares },
    });
  },
  /*
   * Từng đợt mua (23/10/2026): mỗi đợt có tiền một cột cao bằng giá mua; vạch liền ở giá vốn trung
   * bình (kết quả), vạch đứt ở trung bình cộng các giá mua. Hai vạch lệch nhau là điều DCA muốn nói:
   * đợt giá thấp mua được nhiều cổ phiếu hơn, nên giá vốn nằm dưới trung bình cộng giá. Tiền mua và
   * số cổ phiếu từng đợt đi vào bảng số và ô dò. Đợt bỏ trống (tiền mua 0) không có cột, như `calc`.
   */
  columns: {
    title: { vi: 'Từng đợt mua', en: 'Purchase rounds' },
    category: { vi: 'Đợt mua', en: 'Round' },
    value: { vi: 'Giá mua', en: 'Purchase price' },
    unit: '₫',
    series: [{ key: 'price', label: { vi: 'Giá mua', en: 'Purchase price' }, tone: 'primary' }],
    extraColumns: [
      { label: { vi: 'Tiền mua', en: 'Amount invested' }, unit: '₫' },
      { label: { vi: 'Số cổ phiếu mua được', en: 'Shares bought' }, unit: 'CP' },
    ],
    build: (v, _ctx, output) => {
      const average = output.value;
      if (average === null) return null;
      const lots = clampRepeatCount(v('lots'), DCA_LOTS_MIN, DCA_LOTS_MAX);
      const groups = [];
      for (let lot = 1; lot <= lots; lot += 1) {
        const amount = v(`amount${lot}`);
        const price = v(`price${lot}`);
        if (amount === 0 || !(price > 0)) continue;
        groups.push({
          label: { vi: `Đợt ${lot}`, en: `Round ${lot}` },
          tick: String(lot),
          values: [price],
          extras: [amount, amount / price],
        });
      }
      const meanPrice =
        groups.reduce((sum, group) => sum + (group.values[0] ?? 0), 0) / Math.max(1, groups.length);
      return {
        groups,
        lines: [
          { value: average, label: { vi: 'Giá vốn trung bình', en: 'Average cost' } },
          {
            value: meanPrice,
            label: { vi: 'Trung bình cộng giá mua', en: 'Simple average of prices' },
            dash: true,
          },
        ],
      };
    },
  },
};

/*
 * ── 4. Số kỳ DCA để đạt mục tiêu ───────────────────────────────────────────────────────
 * Nhóm 'investing'. Giải ngược công thức giá trị tương lai của dòng tiền đều theo n,
 * rồi làm tròn lên vì không góp được nửa kỳ.
 */

export const SO_KY_DCA: FormulaModule = {
  spec: {
    id: 'so-ky-dca',
    categoryId: 'investing',
    name: { vi: 'Số kỳ DCA để đạt mục tiêu', en: 'DCA periods to reach a goal' },
    description: {
      vi: 'Cần góp đều bao nhiêu tháng để khoản đầu tư định kỳ đạt số tiền mục tiêu, với lợi suất kỳ vọng cho trước.',
      en: 'How many months of equal contributions are needed for a periodic investment to reach a target amount, given an expected rate of return.',
    },
    // Hai nhánh (11/2026): tại i = 0 vế đầu là 0/0, `calc` trả ⌈FV ÷ C⌉.
    latex:
      'n = \\left\\lceil \\frac{\\ln(1 + FV \\cdot i / C)}{\\ln(1 + i)} \\right\\rceil, \\ i \\ne 0 \\qquad n = \\left\\lceil \\frac{FV}{C} \\right\\rceil, \\ i = 0',
    expression: {
      vi: 'Số kỳ = ln(1 + Mục tiêu × Lợi suất kỳ ÷ Mức góp mỗi kỳ) ÷ ln(1 + Lợi suất kỳ), làm tròn lên, khi Lợi suất kỳ khác 0\nSố kỳ = Mục tiêu ÷ Mức góp mỗi kỳ, làm tròn lên, khi Lợi suất kỳ = 0',
      en: 'Number of periods = ln(1 + Target amount × Period rate ÷ Monthly contribution) ÷ ln(1 + Period rate), rounded up, when the period rate is not 0\nNumber of periods = Target amount ÷ Monthly contribution, rounded up, when the period rate = 0',
    },
    /*
     * `{rate}` nhập theo %/năm còn công thức chạy theo lợi suất MỖI THÁNG, nên nó xuất hiện hai
     * lần và lần nào cũng kèm `÷ 100 ÷ 12` — đúng phép `calc` làm. Viết gọn thành một biến phụ thì
     * dòng in ra có một ký hiệu không ô nhập nào mang.
     */
    substitutionDerived: { i: '{rate} ÷ 100 ÷ 12' },
    substitution: '⌈ln(1 + {target} × {i} ÷ {contribution}) ÷ ln(1 + {i})⌉',
    substitutionCases: { key: 'rate', byValue: { 0: '⌈{target} ÷ {contribution}⌉' } },
    symbols: [
      {
        latex: 'n',
        meaning: {
          vi: 'số kỳ góp cần thiết, tháng',
          en: 'number of contribution periods needed, months',
        },
      },
      {
        latex: '\\lceil',
        meaning: {
          vi: 'dấu làm tròn lên: lấy số kỳ trọn vẹn kế tiếp',
          en: 'ceiling bracket: round up to the next whole period',
        },
      },
      { latex: '\\ln', meaning: { vi: 'logarit tự nhiên', en: 'natural logarithm' } },
      { latex: 'FV', meaning: { vi: 'số tiền mục tiêu, ₫', en: 'target amount, ₫' } },
      {
        latex: 'i',
        meaning: {
          vi: 'lợi suất mỗi tháng dạng thập phân: lợi suất năm ÷ 100 ÷ 12',
          en: 'monthly rate as a decimal: the annual rate ÷ 100 ÷ 12',
        },
      },
      {
        latex: 'C',
        meaning: {
          vi: 'mức góp cuối mỗi tháng, ₫',
          en: 'contribution at the end of each month, ₫',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['dca', 'so ky', 'muc tieu', 'gop deu', 'dau tu dinh ky', 'periods to goal'],
    /*
     * Hình tròn của số dư lúc chạm đích: tổng tiền tự góp và lợi nhuận tích luỹ (22/10/2026). Tổng là
     * SỐ DƯ, không phải mục tiêu: số tháng làm tròn lên nên tháng cuối số dư nhỉnh hơn mục tiêu (câu
     * Cách đọc kết quả đã nói), còn lấy mục tiêu làm tổng thì phải bịa phần lãi cho khớp.
     */
    composition: {
      title: { vi: 'Cơ cấu số dư khi đạt mục tiêu', en: 'Balance at the goal breakdown' },
      /* Rút ngắn 26/10/2026: dài hơn 19 ký tự thì bị cắt trên hình thanh ngang. */
      total: { vi: 'Số dư đạt mục tiêu', en: 'Balance at goal' },
      unit: '₫',
      parts: [
        { key: 'totalContributed', label: { vi: 'Tổng tiền góp', en: 'Total contributed' } },
        {
          key: 'accumulatedReturn',
          label: { vi: 'Lợi nhuận tích luỹ', en: 'Accumulated return' },
        },
      ],
    },
    resultUnit: 'tháng',
    variables: [
      numberVar(
        'target',
        { vi: 'Số tiền mục tiêu (FV)', en: 'Target amount (FV)' },
        '₫',
        500_000_000,
        {
          min: 0,
          max: 100_000_000_000,
          description: {
            vi: 'Giá trị danh mục muốn đạt được.',
            en: 'The portfolio value you want to reach.',
          },
        },
      ),
      numberVar(
        'contribution',
        { vi: 'Mức góp mỗi tháng (C)', en: 'Monthly contribution (C)' },
        '₫',
        10_000_000,
        {
          min: 0,
          max: 10_000_000_000,
          description: {
            vi: 'Số tiền bỏ vào đều đặn cuối mỗi tháng.',
            en: 'The amount contributed regularly at the end of each month.',
          },
        },
      ),
      sliderVar(
        'rate',
        { vi: 'Lợi suất kỳ vọng / năm', en: 'Expected rate of return / year' },
        '%',
        8,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Lợi suất bình quân năm kỳ vọng của kênh đầu tư. Đây là lãi suất danh nghĩa theo năm: màn chia cho 12 rồi ghép từng tháng, nên lợi suất thực nhận trong một năm cao hơn con số nhập một chút.',
            en: 'The expected average annual return of the investment channel. This is a nominal yearly rate: the screen divides it by 12 and compounds month by month, so the return actually earned over a year is slightly higher than the figure entered.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Số tháng góp đều tối thiểu - theo cách đầu tư định kỳ số tiền cố định mỗi tháng (DCA) - để tổng tiền góp cộng lợi nhuận tích luỹ chạm mức mục tiêu.',
        en: 'The minimum number of months of contributing a fixed amount each period (DCA) for total contributions plus accumulated returns to reach the target.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đã biết mỗi tháng góp được bao nhiêu vào quỹ hay cổ phiếu và muốn biết phải góp đều bao nhiêu tháng mới chạm số tiền mình đặt ra.',
        en: 'Use it when you know how much you can put into a fund or stocks each month and want to know how many months of steady contributions it takes to reach your target sum.',
      },
      howToRead: {
        vi: 'So với số tháng còn lại tới lúc bạn cần tiền: ít hơn nghĩa là kịp đích nếu góp đều và lợi suất đúng kỳ vọng, nhiều hơn là phải góp nhiều hơn mỗi tháng hoặc lùi mốc. Kết quả đã làm tròn lên tháng trọn vẹn, nên tháng cuối số tiền có thể nhỉnh hơn mục tiêu.',
        en: 'Compared with the months left until you need the money: fewer means you get there on time if you contribute steadily and the return matches your expectation, and more means you must contribute more each month or push the date back. The result is rounded up to a whole month, so by the last month the balance may slightly exceed the goal.',
      },
      commonMistakes: {
        vi: 'Lấy mục tiêu chia cho mức góp rồi coi đó là số tháng - cách đó bỏ qua lợi nhuận tích luỹ nên cho thời gian dài hơn hoặc bằng thực tế (bằng nhau khi lợi suất kỳ vọng là 0%), chênh lệch rõ nhất ở kế hoạch nhiều năm.',
        en: 'Dividing the target by the contribution and treating that as the number of months - this ignores accumulated returns, so it gives a time that is longer than or equal to the actual one (equal when the expected return is 0%), with the gap becoming clearest for multi-year plans.',
      },
    },
    example: {
      title: {
        vi: 'Góp 10 triệu ₫ mỗi tháng vào quỹ mở để có 500 triệu ₫, kỳ vọng 6,8%/năm, tháng 9/2026',
        en: 'Contributing 10 million VND a month to an open-end fund toward 500 million VND at an expected 6.8%/year, September 2026',
      },
      inputs: { target: 500_000_000, contribution: 10_000_000, rate: 6.8 },
      expected: 45,
      note: {
        vi: 'So với 50 tháng nếu 10 triệu ₫ góp mỗi tháng không sinh lời đồng nào: cần 45 tháng, tức lợi suất 6,8%/năm rút ngắn được 5 tháng, đủ 500 triệu ₫ sau 3 năm 9 tháng thay vì 4 năm 2 tháng. Con số chỉ đúng nếu quỹ thật sự sinh lời 6,8%/năm, quỹ chỉ sinh lời 3%/năm thì cần 48 tháng.',
        en: 'Compared with 50 months if the 10 million VND contributed each month earned nothing: it takes 45 months, so the 6.8%/year return saves 5 months and reaches 500 million VND after 3 years and 9 months instead of 4 years and 2 months. The figure holds only if the fund really earns 6.8%/year, and at just 3%/year it takes 48 months.',
      },
      source: {
        vi: 'Lãi suất tiết kiệm 12 tháng nhóm Big4 lấy làm mức kỳ vọng thận trọng, VietNamNet 09/09/2026.',
        en: 'The Big4 banks’ 12-month savings rate taken as a conservative expectation, VietNamNet, 2026-09-09.',
      },
    },
    tests: [
      {
        name: '500 triệu với mức góp 10 triệu, kỳ vọng 8%/năm',
        inputs: { target: 500_000_000, contribution: 10_000_000, rate: 8 },
        expected: 44,
      },
      {
        name: 'lợi suất 0% thì đúng bằng mục tiêu chia mức góp',
        inputs: { target: 120_000_000, contribution: 10_000_000, rate: 0 },
        expected: 12,
      },
      {
        name: 'mục tiêu xa với mức góp nhỏ, kỳ vọng 10%/năm',
        inputs: { target: 100_000_000, contribution: 5_000_000, rate: 10 },
        expected: 19,
      },
      {
        name: 'không góp đồng nào thì không bao giờ tới đích',
        inputs: { target: 500_000_000, contribution: 0, rate: 8 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    const contribution = v('contribution');
    if (contribution <= 0) {
      return {
        value: null,
        unit: 'tháng',
        warning: atField(
          divideByZero(
            { vi: 'số kỳ cần góp', en: 'number of periods needed' },
            { vi: 'Mức góp mỗi tháng', en: 'Monthly contribution' },
            {
              vi: 'Nhập mức góp lớn hơn 0, vì không góp thì không có kế hoạch nào tới đích.',
              en: 'Enter a contribution greater than 0. With no contribution, no plan ever reaches the goal.',
            },
          ),
          'contribution',
          {
            vi: 'Mức góp mỗi tháng lớn hơn 0.',
            en: 'Monthly contribution must be greater than 0.',
          },
        ),
      };
    }

    const target = v('target');
    if (target <= 0) return ok(0, 'tháng');

    const i = v('rate') / 100 / 12;
    if (i === 0) {
      const n = lamTronLen(target / contribution);
      return ok(n, 'tháng', {
        extras: { totalContributed: contribution * n, accumulatedReturn: 0 },
      });
    }

    const exact = Math.log(1 + (target * i) / contribution) / Math.log(1 + i);
    const n = lamTronLen(exact);
    const totalContributed = contribution * n;
    /*
     * Số dư cuối tháng n theo đúng công thức giá trị tương lai mà phương trình trên giải ngược — hai
     * múi của hình "Cơ cấu số dư khi đạt mục tiêu". `Math.max`: ở n = 1, ((1 + i) − 1) ÷ i lệch 1 một
     * hạt bụi (đo: −1,02e−7 ₫), và một phần âm làm mục cơ cấu biến mất.
     */
    const balance = (contribution * (Math.pow(1 + i, n) - 1)) / i;
    return ok(n, 'tháng', {
      extras: {
        withoutReturn: lamTronLen(target / contribution),
        totalContributed,
        accumulatedReturn: Math.max(0, balance - totalContributed),
      },
    });
  },
  /*
   * Số dư cuối từng năm tới tháng chạm đích (23/10/2026): khúc dưới là tiền đã góp, khúc trên là lợi
   * nhuận tích luỹ; vạch ngang ở mục tiêu, nên thấy được cột nào vượt qua nó.
   */
  columns: {
    ...SO_DU_TUNG_NAM,
    unit: '₫',
    series: [
      {
        key: 'contributed',
        label: { vi: 'Tiền đã góp', en: 'Contributed so far' },
        tone: 'primary',
      },
      {
        key: 'return',
        label: { vi: 'Lợi nhuận tích luỹ', en: 'Accumulated return' },
        tone: 'teal',
      },
    ],
    build: (v, _ctx, output) => {
      const n = output.value;
      if (n === null || !(n >= 1)) return null;
      const contribution = v('contribution');
      const i = v('rate') / 100 / 12;
      const moc = mocCuoiNam(n).map((t) => ({
        boVao: contribution * t,
        soDu: i === 0 ? contribution * t : (contribution * (Math.pow(1 + i, t) - 1)) / i,
      }));
      return {
        groups: nhomSoDuTheoNam(moc),
        lines: [{ value: v('target'), label: { vi: 'Mục tiêu', en: 'Goal' } }],
      };
    },
  },
};

/*
 * ── 5. Thuế TNCN một giao dịch đầu tư trong năm ────────────────────────────────────────
 * Nhóm 'personal-tax'. Cùng khuôn với fees.ts: hai thuế suất đọc từ MarketConfig qua
 * rateOf(), tra không ra thì báo lỗi chứ không coi là 0 (LDR-03, CON-10).
 */

export const THUE_TNCN_DAU_TU: FormulaModule = {
  spec: {
    id: 'thue-tncn-dau-tu',
    categoryId: 'personal-tax',
    name: {
      vi: 'Thuế TNCN một giao dịch đầu tư trong năm',
      en: 'Personal income tax on an investment in a year',
    },
    description: {
      vi: 'Tổng thuế thu nhập cá nhân phải nộp trong năm cho một khoản đầu tư: thuế chuyển nhượng khi bán cộng thuế cổ tức tiền mặt.',
      en: 'The total personal income tax payable in a year on an investment: transfer tax on the sale plus tax on cash dividends.',
    },
    latex: 'T = Q \\cdot P_{ban} \\cdot r_{cn} + Q \\cdot D \\cdot r_{ct}',
    expression: {
      vi: 'Tổng thuế = Khối lượng × Giá bán × Thuế suất chuyển nhượng + Khối lượng × Cổ tức mỗi cổ phiếu × Thuế suất cổ tức',
      en: 'Total tax = Quantity × Sell price × Transfer tax rate + Quantity × Dividend per share × Dividend tax rate',
    },
    // Hai thuế suất là KHOÁ hằng số, màn tra theo biểu phí đang chọn — xem `FormulaSpec.substitution`.
    substitution:
      '{quantity} × {sellPrice} × {tax.transfer.sell} + {quantity} × {dividendPerShare} × {tax.dividend.cash}',
    symbols: [
      {
        latex: 'T',
        meaning: {
          vi: 'tổng thuế TNCN của khoản đầu tư trong năm, ₫',
          en: 'total personal income tax on the investment for the year, ₫',
        },
      },
      {
        latex: 'Q',
        meaning: { vi: 'khối lượng cổ phiếu nắm giữ, CP', en: 'quantity of shares held' },
      },
      {
        latex: 'P_{ban}',
        meaning: { vi: 'giá bán một cổ phiếu, ₫', en: 'sell price per share, ₫' },
      },
      {
        latex: 'r_{cn}',
        meaning: {
          vi: 'thuế suất chuyển nhượng, tính trên giá trị bán',
          en: 'transfer tax rate, charged on the sale value',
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
          vi: 'thuế suất cổ tức tiền mặt, tính trên số cổ tức công bố',
          en: 'cash dividend tax rate, charged on the announced dividend',
        },
      },
    ],
    chartType: 'stackedBar',
    /*
     * Hai khoản bị khấu trừ ở hai thời điểm khác nhau, và đó chính là điều `howToRead` muốn nói.
     * `extras` đã có sẵn từ trước, không phải sửa `calc`.
     */
    breakdown: [
      {
        key: 'transferTax',
        sign: 1,
        shortLabel: { vi: 'Thuế chuyển nhượng', en: 'Transfer tax' },
      },
      { key: 'dividendTax', sign: 1, shortLabel: { vi: 'Thuế cổ tức', en: 'Dividend tax' } },
    ],
    breakdownTotal: { vi: 'Tổng thuế', en: 'Total tax' },
    level: 'basic',
    tags: ['thue tncn', 'thue dau tu', 'chuyen nhuong', 'co tuc', 'personal income tax'],
    resultUnit: '₫',
    variables: [
      numberVar('quantity', { vi: 'Khối lượng (Q)', en: 'Quantity (Q)' }, 'CP', 1_000, {
        integer: true,
        min: 0,
        max: 50_000_000,
        description: {
          vi: 'Số cổ phiếu nắm giữ, nhận cổ tức rồi bán ra trong năm.',
          en: 'The number of shares held, receiving dividends and then sold during the year.',
        },
      }),
      numberVar('sellPrice', { vi: 'Giá bán (Pban)', en: 'Sell price (Psell)' }, '₫', 97_000, {
        min: 0,
        max: 10_000_000,
        description: {
          vi: 'Giá khớp lệnh bán, tính cho một cổ phiếu. Nhập 0 nếu năm nay chưa bán.',
          en: 'The matched sell price, per share. Enter 0 if no sale has happened this year.',
        },
      }),
      numberVar(
        'dividendPerShare',
        { vi: 'Cổ tức tiền mặt (D)', en: 'Cash dividend per share (D)' },
        '₫/CP',
        2_000,
        {
          min: 0,
          max: 1_000_000,
          description: {
            vi: 'Cổ tức tiền mặt trên mỗi cổ phiếu, tính bằng đồng, trước thuế. Nghị quyết thường ghi theo tỷ lệ trên mệnh giá 10.000 ₫, nên cổ tức 15% là 1.500 ₫. Nhập 0 nếu không có.',
            en: 'The cash dividend per share, in dong, before tax. Resolutions usually state it as a percentage of the 10.000 ₫ par value, so a 15% dividend is 1.500 ₫. Enter 0 if there is none.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Toàn bộ thuế thu nhập cá nhân Nhà nước thu từ một khoản đầu tư trong năm, gom hai khoản bị khấu trừ ở hai thời điểm khác nhau.',
        en: 'The total personal income tax the state collects on an investment during the year, combining two amounts withheld at two different points in time.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn nhận cổ tức tiền mặt của một mã rồi bán số cổ phiếu ấy trong năm, và muốn cộng lại xem cả hai lần bị khấu trừ bao nhiêu tiền thuế thu nhập cá nhân.',
        en: 'Use it when you receive a cash dividend on a stock and then sell those shares during the year, and want to add up how much personal income tax was withheld across both.',
      },
      howToRead: {
        vi: 'So với khoản lời của khoản đầu tư này trong năm, gồm tiền chênh giữa giá bán với giá mua cộng cổ tức: thấp hơn nghĩa là nộp thuế xong bạn vẫn còn lời, cao hơn nghĩa là sau thuế bạn lỗ, dù trước thuế có thể vẫn lời.',
        en: "Compared with this investment's profit for the year, the gap between sale and purchase price plus dividends: lower means you still keep a profit after paying the tax, and higher means you are at a loss after tax, even if you were in profit before it.",
      },
      commonMistakes: {
        vi: 'Tưởng bán lỗ thì cả năm không mất đồng thuế nào - thuế chuyển nhượng thu theo giá trị bán, không theo lãi.',
        en: 'Assuming that selling at a loss means no tax is owed for the year - transfer tax is charged on the sale value, not on the profit.',
      },
    },
    example: {
      title: {
        vi: '1.000 CP FPT: nhận cổ tức 1.000 ₫/CP trong năm rồi bán giá 72.700 ₫, quyết toán 2026',
        en: '1,000 FPT shares: receiving a 1,000 ₫/share dividend during the year then selling at 72,700 ₫, 2026 filing',
      },
      inputs: { quantity: 1_000, sellPrice: 72_700, dividendPerShare: 1_000 },
      expected: 122_700,
      note: {
        vi: 'So với 73,7 triệu ₫ tiền bán 1.000 CP cộng cổ tức, trước thuế: tổng thuế 122.700 ₫ chỉ bằng 0,17%, gồm 72.700 ₫ thuế khi bán và 50.000 ₫ thuế cổ tức. Cả hai khoản bị trừ thẳng trước khi tiền về tài khoản, và thuế khi bán vẫn bị trừ kể cả khi lần bán này lỗ.',
        en: 'Compared with the 73.7 million ₫ from selling 1,000 shares plus the dividend, before tax: the 122,700 ₫ total tax is only 0.17%, made up of 72,700 ₫ on the sale and 50,000 ₫ on the dividend. Both amounts are withheld before the money reaches your account, and the transfer tax is withheld even if this sale is at a loss.',
      },
      source: {
        vi: 'Luật Thuế TNCN 2025 số 109/2025/QH15 hiệu lực 01/07/2026; giá FPT phiên 11/09/2026 và cổ tức đợt 02/12/2025.',
        en: 'Personal Income Tax Law 2025 No. 109/2025/QH15, effective 2026-07-01; FPT’s price on 2026-09-11 and the dividend paid on 2025-12-02.',
      },
    },
    note: {
      vi: 'Công thức tính cho cổ phiếu niêm yết. Luật thuế mới có hai ưu đãi nằm ngoài phạm vi: giảm 50% thuế với lợi tức từ quỹ đầu tư chứng khoán/BĐS, và miễn thuế chuyển nhượng chứng chỉ quỹ mở nắm giữ từ 2 năm.',
      en: 'This formula applies to listed shares. The new tax law has two incentives outside its scope: a 50% tax reduction on income from securities/real-estate investment funds, and a transfer-tax exemption for open-end fund certificates held for 2 years or more.',
    },
    tests: [
      {
        name: 'vừa bán vừa nhận cổ tức trong năm',
        inputs: { quantity: 1_000, sellPrice: 97_000, dividendPerShare: 2_000 },
        expected: 197_000,
      },
      {
        name: 'năm nay chưa bán thì chỉ còn thuế cổ tức',
        inputs: { quantity: 1_000, sellPrice: 0, dividendPerShare: 2_000 },
        expected: 100_000,
      },
      {
        name: 'không bán cũng không có cổ tức thì chưa có căn cứ tính thuế',
        inputs: { quantity: 1_000, sellPrice: 0, dividendPerShare: 0 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    usesConstants: ['tax.transfer.sell', 'tax.dividend.cash'],
    source: [SOURCE_PIT_LAW],
  },
  calc: (v, ctx) => {
    const transferRate = rateOf(ctx, 'tax.transfer.sell');
    const dividendRate = rateOf(ctx, 'tax.dividend.cash');
    if (transferRate === null || dividendRate === null) {
      return missingConstant('₫', {
        vi: 'thuế chuyển nhượng và thuế cổ tức',
        en: 'transfer tax and dividend tax',
      });
    }

    const q = v('quantity');
    const sellValue = q * v('sellPrice');
    const dividendValue = q * v('dividendPerShare');

    /*
     * Hai giá trị cùng bằng 0 vì một trong hai lẽ: khối lượng 0 (thì giá nào cũng hỏng), hoặc cả giá
     * bán lẫn cổ tức đều 0. Câu dưới ô nói đúng lẽ đang xảy ra (18/11/2026).
     */
    if (sellValue === 0 && dividendValue === 0) {
      return {
        value: null,
        unit: '₫',
        warning: atField(
          meaningless(
            {
              vi: 'Chưa có giá trị bán hay cổ tức nào trong năm nên không có căn cứ tính thuế.',
              en: 'There is no sale value or dividend for the year yet, so there is no basis for calculating tax.',
            },
            {
              vi: 'Nhập giá bán hoặc cổ tức lớn hơn 0.',
              en: 'Enter a sell price or dividend greater than 0.',
            },
          ),
          q === 0 ? 'quantity' : 'sellPrice',
          q === 0
            ? { vi: 'Khối lượng lớn hơn 0.', en: 'Quantity must be greater than 0.' }
            : {
                vi: 'Giá bán và Cổ tức tiền mặt không được cùng bằng 0.',
                en: 'Sell price and cash dividend per share cannot both be 0.',
              },
        ),
      };
    }

    const transferTax = sellValue * transferRate;
    const dividendTax = dividendValue * dividendRate;

    return ok(transferTax + dividendTax, '₫', {
      extras: { transferTax, dividendTax },
    });
  },
};

/** Năm công thức khép lại ba nhóm cá nhân còn thiếu. */
export const PLANNING_FORMULAS: ReadonlyArray<FormulaModule> = [
  RUT_TRUOC_HAN,
  GUI_QUAY_VONG,
  GIA_VON_TRUNG_BINH_DCA,
  SO_KY_DCA,
  THUE_TNCN_DAU_TU,
];
