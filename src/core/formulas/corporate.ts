/**
 * Tầng DOMAIN — nhóm Tài chính doanh nghiệp (categoryId 'corporate-finance').
 *
 * Hai công thức đúng theo `expectedCount` của SRS 3.8: điểm hoà vốn doanh nghiệp và
 * đòn bẩy tổng hợp DOL × DFL. Cả hai đều cần người dùng hiểu cấu trúc chi phí
 * (định phí / biến phí) và báo cáo kết quả kinh doanh, nên xếp level 'advanced'.
 *
 * Số kiểm chứng tính độc lập bằng dạng đóng trước khi viết hàm:
 *   · hoà vốn: Q = FC ÷ (P − VC) → 500 triệu ÷ (50.000 − 30.000) = 25.000 sản phẩm;
 *   · đòn bẩy: DTL = (DT − BP) ÷ (EBIT − I) → 800 triệu ÷ (300 triệu − 100 triệu) = 4.
 *
 * Ca lỗi WF-15 cho nhóm này, tách theo đúng quy ước README (cùng cách P/E xử lý EPS):
 *   · mẫu số đúng bằng 0 (giá bán = biến phí đơn vị; EBIT = lãi vay) → DIVIDE_BY_ZERO;
 *   · mẫu số âm (giá bán < biến phí — bán càng nhiều càng lỗ; EBIT < lãi vay hoặc
 *     EBIT ≤ 0 — lợi nhuận hoạt động không đủ trả lãi) → MEANINGLESS.
 */

import { ok } from '../calc-output';
import type { FormulaModule } from '../calc/types';
import { atField, divideByZero, meaningless } from '../warnings';
import { SOURCE_CFA, SOURCE_CORPORATE_FINANCE, numberVar } from './shared';

/*
 * ── 1. Điểm hoà vốn doanh nghiệp ───────────────────────────────────────────────────────
 */

export const DIEM_HOA_VON: FormulaModule = {
  spec: {
    id: 'diem-hoa-von',
    categoryId: 'corporate-finance',
    name: { vi: 'Điểm hoà vốn doanh nghiệp', en: 'Break-even point' },
    description: {
      vi: 'Cần bán bao nhiêu sản phẩm để doanh thu vừa đủ bù toàn bộ chi phí.',
      en: 'How many units must be sold for revenue to just cover total costs.',
    },
    latex: 'Q_{hv} = \\frac{FC}{P - VC} \\qquad DT_{hv} = Q_{hv} \\times P',
    expression: {
      /*
       * `\qquad` của hình là hai công thức độc lập, nên hai DÒNG (luật 6). Gọi "Giá bán một sản
       * phẩm" và "Biến phí một sản phẩm" cho trùng từng chữ với nhãn ô nhập và bảng ký hiệu; bản cũ
       * gọi ba tên khác nhau cho cùng một ô.
       */
      vi: 'Sản lượng hoà vốn = Định phí ÷ (Giá bán một sản phẩm − Biến phí một sản phẩm)\nDoanh thu hoà vốn = Sản lượng hoà vốn × Giá bán một sản phẩm',
      en: 'Break-even output = Fixed cost ÷ (Selling price per unit − Variable cost per unit)\nBreak-even revenue = Break-even output × Selling price per unit',
    },
    substitution: '{fixedCost} ÷ ({unitPrice} − {variableCost})',
    symbols: [
      {
        latex: 'Q_{hv}',
        meaning: {
          vi: 'sản lượng hoà vốn, tức số sản phẩm phải bán để không lãi không lỗ',
          en: 'break-even output, the number of units to sell to neither profit nor lose',
        },
      },
      {
        latex: 'FC',
        meaning: {
          vi: 'định phí cả kỳ, ₫, gồm lãi vay chỉ khi bạn muốn hoà vốn sau lãi vay',
          en: 'fixed cost for the period, ₫, includes interest only to break even after interest',
        },
      },
      { latex: 'P', meaning: { vi: 'giá bán một sản phẩm, ₫', en: 'selling price per unit, ₫' } },
      {
        latex: 'VC',
        meaning: { vi: 'biến phí một sản phẩm, ₫', en: 'variable cost per unit, ₫' },
      },
      {
        latex: 'P - VC',
        meaning: {
          vi: 'số dư đảm phí, tức phần mỗi sản phẩm góp vào bù định phí, ₫',
          en: 'contribution margin, what each unit contributes toward fixed cost, ₫',
        },
      },
      { latex: 'DT_{hv}', meaning: { vi: 'doanh thu hoà vốn, ₫', en: 'break-even revenue, ₫' } },
    ],
    chartType: 'sensitivity',
    level: 'advanced',
    tags: ['diem hoa von', 'hoa von', 'break even', 'bep', 'dinh phi', 'bien phi', 'so du dam phi'],
    /*
     * Hình tròn của doanh thu hoà vốn: tổng biến phí và định phí (22/10/2026). Q × P = Q × VC + Q ×
     * (P − VC) = Q × VC + FC, nên múi định phí bằng đúng tỷ lệ số dư đảm phí. Doanh thu hoà vốn có
     * trong hình nhưng khối Kết quả không in, nên con số giữa vòng là thông tin mới.
     */
    composition: {
      title: { vi: 'Cơ cấu doanh thu hoà vốn', en: 'Break-even revenue breakdown' },
      /* Nhãn rút ngắn 26/10/2026: dài hơn 19 ký tự là bị cắt trên hình thanh ngang. */
      total: { vi: 'Doanh thu hoà vốn', en: 'Break-even revenue' },
      unit: '₫',
      parts: [
        { key: 'breakEvenVariableCost', label: { vi: 'Tổng biến phí', en: 'Variable cost' } },
        { key: 'fixedCost' },
      ],
    },
    resultUnit: 'sản phẩm',
    variables: [
      /*
       * Trần 100.000 tỷ ₫ cho mọi ô tiền của nhóm này, nới từ 1.000 tỷ ngày 16/09/2026.
       *
       * Hai công thức trong file đọc thẳng báo cáo tài chính của một doanh nghiệp niêm yết, và ví dụ
       * của chúng dùng số thật của FPT quý 2/2026 — doanh thu 13.788,5 tỷ ₫, định phí 2.431,8 tỷ ₫.
       * Trần cũ thấp hơn cả hai, nên `clampToSpec()` hạ chúng về 1.000 tỷ ngay khi người dùng chạm
       * vào ô: điểm hoà vốn ra 3,2 triệu sản phẩm thay vì 7,8 triệu, còn đòn bẩy tổng hợp thì hỏng
       * hẳn (ba ô cùng bị kẹp về một giá trị nên mẫu số thành 0 và công thức trả cảnh báo).
       */
      numberVar('fixedCost', { vi: 'Định phí (FC)', en: 'Fixed cost (FC)' }, '₫', 500_000_000, {
        min: 0,
        max: 100_000_000_000_000,
        description: {
          vi: 'Chi phí không đổi theo sản lượng: thuê mặt bằng, khấu hao, lương cố định.',
          en: 'Cost that does not change with output volume: rent, depreciation, fixed salaries.',
        },
      }),
      /*
       * Khoá `unitPrice`, KHÔNG phải `price`.
       *
       * Bảy công thức khác dùng khoá `price` với nghĩa "thị giá cổ phiếu", cùng đơn vị ₫. Khi khoá
       * ở đây còn tên `price`, `presetInputs()` (tầng Data) khớp theo tên rồi đổ thị giá HPG vào ô
       * "Giá bán một sản phẩm" — một con số vô nghĩa đội lốt dữ liệu thật, và cửa đơn vị không cứu
       * được vì hai nghĩa trùng cả đơn vị. Tên riêng là cách duy nhất tách được.
       */
      numberVar(
        'unitPrice',
        { vi: 'Giá bán một sản phẩm (P)', en: 'Selling price per unit (P)' },
        '₫',
        50_000,
        {
          min: 0,
          max: 1_000_000_000,
          description: {
            vi: 'Giá bán bình quân của một đơn vị sản phẩm.',
            en: 'Average selling price of one unit of the product.',
          },
        },
      ),
      numberVar(
        'variableCost',
        { vi: 'Biến phí một sản phẩm (VC)', en: 'Variable cost per unit (VC)' },
        '₫',
        30_000,
        {
          min: 0,
          max: 1_000_000_000,
          description: {
            vi: 'Chi phí tăng theo từng sản phẩm bán ra: nguyên liệu, hoa hồng, vận chuyển.',
            en: 'Cost that rises with each unit sold: raw materials, commissions, shipping.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Mốc sản lượng mà tại đó doanh nghiệp không lãi cũng không lỗ; bán vượt mốc này thì mỗi sản phẩm thêm mới bắt đầu sinh lời.',
        en: 'The output level at which the company neither profits nor loses; every unit sold beyond this point starts generating profit.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn định mở một quán nhỏ hay đọc tin một công ty đang hụt doanh thu, và muốn biết mỗi tháng hay mỗi quý phải bán tối thiểu bao nhiêu sản phẩm mới không bị lỗ.',
        en: "Use it when you plan to open a small shop or read that a company's sales are slipping, and want to know the minimum number of units that must be sold each month or quarter to avoid a loss.",
      },
      howToRead: {
        vi: 'So với số sản phẩm thực bán được trong đúng khoảng thời gian của định phí: bán nhiều hơn con số này nghĩa là đang có lãi, phần dôi ra là khoảng sản lượng có thể hụt trước khi lỗ, bán ít hơn là đang lỗ. Kết quả có phần lẻ thì làm tròn lên mới đủ hoà vốn.',
        en: 'Compared with the units actually sold over the same stretch of time the fixed cost covers: selling more than this figure means a profit, and the surplus is how far sales can slip before turning into a loss, while selling fewer means a loss. If the result has a fraction, round it up to reach break-even.',
      },
      commonMistakes: {
        vi: 'Xếp nhầm chi phí nửa cố định nửa biến đổi (điện, lương có thưởng doanh số) vào một cột duy nhất, làm điểm hoà vốn lệch xa thực tế.',
        en: 'Misclassifying semi-fixed, semi-variable costs (electricity, salary plus sales bonus) into a single column, which pushes the break-even point far from reality.',
      },
    },
    example: {
      title: {
        vi: 'FPT quý 2/2026: quy ước một "sản phẩm" là 1 triệu ₫ doanh thu',
        en: 'FPT in Q2 2026: taking one "unit" to mean 1 million ₫ of revenue',
      },
      inputs: { fixedCost: 2_431_800_000_000, unitPrice: 1_000_000, variableCost: 689_600 },
      expected: 7_834_407.22,
      note: {
        vi: 'So với doanh thu quý 2/2026 của FPT, 13.788,5 tỷ ₫: hoà vốn ở 7.834.407,22 sản phẩm, tức 7.834,41 tỷ ₫ doanh thu, thấp hơn 43,18%, nên doanh thu phải hụt quá mức ấy thì việc kinh doanh mới lỗ. Con số coi cả giá vốn là biến phí, chi phí bán hàng cộng quản lý là định phí, nên mức 43,18% chỉ là ước lượng thô.',
        en: "Compared with FPT's Q2 2026 revenue of 13,788.5 billion ₫: break-even is 7,834,407.22 units, or 7,834.41 billion ₫ of revenue, 43.18% lower, so revenue would have to fall by more than that before operations start losing money. The figure treats all cost of goods sold as variable cost and selling plus administrative expense as fixed cost, so the 43.18% is only a rough estimate.",
      },
      source: {
        vi: 'Báo cáo tài chính quý 2/2026 của FPT (mã FPT): doanh thu thuần, giá vốn hàng bán, chi phí bán hàng và chi phí quản lý doanh nghiệp.',
        en: 'FPT’s (ticker FPT) Q2 2026 financial statements: net revenue, cost of goods sold, selling expense and administrative expense.',
      },
    },
    tests: [
      {
        name: 'ca thường: mỗi sản phẩm dư 20.000 ₫ đảm phí',
        inputs: { fixedCost: 500_000_000, unitPrice: 50_000, variableCost: 30_000 },
        expected: 25_000,
      },
      {
        name: 'định phí 200 triệu, đảm phí 40.000 ₫ thì hoà vốn ở 5.000 sản phẩm',
        inputs: { fixedCost: 200_000_000, unitPrice: 120_000, variableCost: 80_000 },
        expected: 5_000,
      },
      {
        name: 'không có định phí thì hoà vốn ngay từ sản phẩm đầu tiên',
        inputs: { fixedCost: 0, unitPrice: 50_000, variableCost: 30_000 },
        expected: 0,
      },
      {
        name: 'giá bán bằng biến phí: mẫu số bằng 0, ca chia cho 0 của WF-15',
        inputs: { fixedCost: 500_000_000, unitPrice: 30_000, variableCost: 30_000 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'giá bán thấp hơn biến phí: bán càng nhiều càng lỗ',
        inputs: { fixedCost: 500_000_000, unitPrice: 25_000, variableCost: 30_000 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE, SOURCE_CFA],
  },
  calc: (v) => {
    const unitPrice = v('unitPrice');
    const variableCost = v('variableCost');
    const margin = unitPrice - variableCost;
    /* Câu dưới ô Giá bán, nguyên văn chủ dự án (18/11/2026) — chung cho hai nhánh bên dưới. */
    const giaBanPhaiLonHon = {
      vi: 'Giá bán phải lớn hơn Biến phí một sản phẩm.',
      en: 'Selling price must be greater than variable cost per unit.',
    };

    if (margin === 0) {
      return {
        value: null,
        unit: 'sản phẩm',
        warning: atField(
          divideByZero(
            { vi: 'điểm hoà vốn', en: 'break-even point' },
            { vi: 'số dư đảm phí đơn vị', en: 'unit contribution margin' },
            {
              vi: 'Nâng giá bán trên mức biến phí đơn vị, hoặc tìm cách giảm biến phí.',
              en: 'Raise the selling price above the variable cost per unit, or find a way to reduce variable cost.',
            },
          ),
          'unitPrice',
          giaBanPhaiLonHon,
        ),
      };
    }

    if (margin < 0) {
      return {
        value: null,
        unit: 'sản phẩm',
        warning: atField(
          meaningless(
            {
              vi: 'Giá bán thấp hơn biến phí đơn vị nên mỗi sản phẩm bán ra càng làm lỗ thêm - doanh nghiệp không bao giờ hoà vốn.',
              en: 'The selling price is below the variable cost per unit, so every unit sold adds to the loss - the company will never break even.',
            },
            {
              vi: 'Nâng giá bán trên mức biến phí đơn vị, hoặc tìm cách giảm biến phí.',
              en: 'Raise the selling price above the variable cost per unit, or find a way to reduce variable cost.',
            },
          ),
          'unitPrice',
          giaBanPhaiLonHon,
        ),
      };
    }

    const quantity = v('fixedCost') / margin;
    return ok(quantity, 'sản phẩm', {
      extras: {
        breakEvenRevenue: quantity * unitPrice,
        unitMargin: margin,
        /* Múi thứ nhất của hình "Cơ cấu doanh thu hoà vốn"; múi kia là định phí. */
        breakEvenVariableCost: quantity * variableCost,
      },
    });
  },
};

/*
 * ── 2. Đòn bẩy tổng hợp DOL × DFL ──────────────────────────────────────────────────────
 */

export const DON_BAY_TONG_HOP: FormulaModule = {
  spec: {
    id: 'don-bay-tong-hop',
    categoryId: 'corporate-finance',
    name: { vi: 'Đòn bẩy tổng hợp (DOL × DFL)', en: 'Degree of total leverage (DOL × DFL)' },
    description: {
      vi: 'Doanh thu thay đổi 1% thì EPS thay đổi bao nhiêu phần trăm, gộp cả đòn bẩy hoạt động và đòn bẩy tài chính.',
      en: 'How many percent EPS changes for a 1% change in revenue, combining both operating leverage and financial leverage.',
    },
    latex: 'DTL = DOL \\times DFL = \\frac{DT - BP}{EBIT - I}',
    /*
     * Hình có ba phần nối bằng hai dấu bằng; dòng chữ từng bỏ phần giữa, nên hình nhắc DOL và DFL mà
     * dưới hình không chỗ nào đọc ra hai cái tên ấy (18/09/2026, cùng lỗi với `ty-so-sortino`).
     */
    expression: {
      vi: 'Đòn bẩy tổng hợp = Đòn bẩy hoạt động × Đòn bẩy tài chính = (Doanh thu − Tổng biến phí) ÷ (EBIT − Lãi vay)',
      en: 'Degree of total leverage = Degree of operating leverage × Degree of financial leverage = (Revenue − Total variable cost) ÷ (EBIT − Interest expense)',
    },
    substitution:
      '({revenue} − {variableCost}) ÷ ({revenue} − {variableCost} − {fixedCost} − {interest})',
    symbols: [
      {
        latex: 'DTL',
        meaning: { vi: 'đòn bẩy tổng hợp, lần', en: 'degree of total leverage, times' },
      },
      {
        latex: 'DOL',
        meaning: {
          vi: 'đòn bẩy hoạt động: (DT − BP) ÷ EBIT, lần',
          en: 'degree of operating leverage: (Rev − TVC) ÷ EBIT, times',
        },
      },
      {
        latex: 'DFL',
        meaning: {
          vi: 'đòn bẩy tài chính: EBIT ÷ (EBIT − I), lần',
          en: 'degree of financial leverage: EBIT ÷ (EBIT − I), times',
        },
      },
      {
        latex: 'DT',
        meaning: { vi: 'doanh thu thuần trong kỳ, ₫', en: 'net revenue for the period, ₫' },
      },
      {
        latex: 'BP',
        meaning: { vi: 'tổng biến phí trong kỳ, ₫', en: 'total variable cost for the period, ₫' },
      },
      {
        latex: 'EBIT',
        meaning: {
          vi: 'lợi nhuận trước lãi vay và thuế: DT − BP − ô Định phí hoạt động, ₫',
          en: 'earnings before interest and tax: Rev − TVC − the Operating fixed cost field, ₫',
        },
      },
      {
        latex: 'I',
        meaning: { vi: 'lãi vay phải trả trong kỳ, ₫', en: 'interest expense for the period, ₫' },
      },
    ],
    chartType: 'sensitivity',
    level: 'advanced',
    tags: [
      'don bay tong hop',
      'dtl',
      'dol',
      'dfl',
      'don bay hoat dong',
      'don bay tai chinh',
      'leverage',
      'eps',
    ],
    /*
     * Hình tròn của doanh thu: biến phí, định phí, lãi vay và phần còn lại là lợi nhuận trước thuế
     * (22/10/2026). Ba múi sau cộng lại là tử số DT − BP của hình, múi cuối là mẫu số EBIT − I, nên
     * vòng cho thấy vì sao múi lợi nhuận càng mỏng thì đòn bẩy càng lớn. EBIT ≤ lãi vay thì mục vắng.
     */
    composition: {
      title: { vi: 'Cơ cấu doanh thu', en: 'Revenue breakdown' },
      total: { vi: 'Doanh thu (DT)', en: 'Revenue (Rev)' },
      unit: '₫',
      /*
       * Nhãn riêng ngắn thay cho nhãn ô nhập ở ba múi đầu, và nhãn múi cuối rút ngắn (26/10/2026): dài
       * hơn 19 ký tự là bị cắt trên hình thanh ngang.
       */
      parts: [
        { key: 'variableCost', label: { vi: 'Tổng biến phí (BP)', en: 'Variable cost (TVC)' } },
        { key: 'fixedCost', label: { vi: 'Định phí hoạt động', en: 'Fixed cost' } },
        { key: 'interest', label: { vi: 'Lãi vay (I)', en: 'Interest (I)' } },
        { key: 'profitBeforeTax', label: { vi: 'Lãi trước thuế', en: 'Pre-tax profit' } },
      ],
    },
    resultUnit: 'lần',
    variables: [
      numberVar('revenue', { vi: 'Doanh thu (DT)', en: 'Revenue (Rev)' }, '₫', 2_000_000_000, {
        min: 0,
        max: 100_000_000_000_000,
        description: { vi: 'Doanh thu thuần trong kỳ.', en: 'Net revenue for the period.' },
      }),
      numberVar(
        'variableCost',
        { vi: 'Tổng biến phí (BP)', en: 'Total variable cost (TVC)' },
        '₫',
        1_200_000_000,
        {
          min: 0,
          max: 100_000_000_000_000,
          description: {
            vi: 'Toàn bộ chi phí biến đổi theo doanh thu trong kỳ.',
            en: 'All costs that vary with revenue during the period.',
          },
        },
      ),
      numberVar(
        'fixedCost',
        { vi: 'Định phí hoạt động', en: 'Operating fixed cost' },
        '₫',
        500_000_000,
        {
          min: 0,
          max: 100_000_000_000_000,
          description: {
            vi: 'Chi phí hoạt động cố định, chưa gồm lãi vay.',
            en: 'Fixed operating cost, not including interest expense.',
          },
        },
      ),
      numberVar('interest', { vi: 'Lãi vay (I)', en: 'Interest expense (I)' }, '₫', 100_000_000, {
        min: 0,
        max: 100_000_000_000_000,
        level: 'advanced',
        description: {
          vi: 'Chi phí lãi vay phải trả trong kỳ.',
          en: 'Interest expense payable during the period.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Hệ số khuếch đại từ doanh thu tới EPS: DOL đo phần khuếch đại do định phí hoạt động, DFL đo phần do lãi vay, nhân lại thành đòn bẩy tổng hợp. EBIT ở đây là lợi nhuận trước lãi vay và thuế, bằng doanh thu trừ biến phí trừ định phí hoạt động.',
        en: 'The amplification factor from revenue to EPS: DOL measures the amplification from operating fixed cost, DFL measures the part from interest expense, and multiplying them gives the degree of total leverage. EBIT here is operating profit before interest and tax, equal to revenue minus variable cost minus operating fixed cost.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đọc kế hoạch doanh thu năm tới công ty trình đại hội cổ đông và muốn biết doanh thu lệch kế hoạch một chút thì lãi mỗi cổ phiếu lệch theo mạnh gấp mấy lần.',
        en: "Use it when you read the revenue plan a company puts to its shareholders' meeting for next year and want to know how many times harder its profit per share would move if revenue misses or beats the plan by a little.",
      },
      howToRead: {
        vi: 'So với mốc 1 lần: bằng 1 nghĩa là lãi trên mỗi cổ phiếu tăng giảm cùng nhịp với doanh thu, còn lớn hơn 1 thì lãi dao động mạnh hơn doanh thu khoảng bấy nhiêu lần, cả khi doanh thu vượt kế hoạch lẫn khi hụt.',
        en: 'Compared with the 1 mark: exactly 1 means profit per share rises and falls in step with revenue, while above 1 means profit swings roughly that many times harder than revenue, whether revenue beats the plan or misses it.',
      },
      commonMistakes: {
        vi: 'Coi đòn bẩy cao là điểm cộng vô điều kiện; nó chỉ có lợi khi doanh thu đi lên, và hệ số này chỉ đúng cho thay đổi nhỏ quanh mức doanh thu hiện tại.',
        en: 'Treating high leverage as an unconditional plus; it only helps when revenue is rising, and the coefficient is only accurate for small changes around the current revenue level.',
      },
    },
    example: {
      title: {
        vi: 'FPT quý 2/2026: độ nhạy của lợi nhuận theo doanh thu',
        en: 'FPT in Q2 2026: how sensitive profit is to revenue',
      },
      inputs: {
        revenue: 13_788_500_000_000,
        variableCost: 9_508_800_000_000,
        fixedCost: 2_431_800_000_000,
        interest: 212_600_000_000,
      },
      expected: 2.6171,
      note: {
        vi: 'So với mốc 1 lần: 2,62 lần nghĩa là doanh thu quý của FPT đổi 1% thì lợi nhuận sau khi trừ lãi vay đổi 2,62% cùng chiều, doanh thu hụt 10% thì lợi nhuận ấy hụt 26,17%. Phần lớn độ nhạy ấy đến từ định phí hoạt động, với đòn bẩy hoạt động 2,32 lần, còn lãi vay chỉ nhân thêm 1,13 lần.',
        en: "Compared with the 1 times mark: 2.62 times means that when FPT's quarterly revenue moves 1%, profit after interest moves 2.62% the same way, so a 10% revenue shortfall cuts that profit by 26.17%. Most of that sensitivity comes from fixed operating costs, an operating leverage of 2.32 times, while interest multiplies it by only 1.13 times.",
      },
      source: {
        vi: 'Báo cáo tài chính quý 2/2026 của FPT (mã FPT): doanh thu thuần, giá vốn hàng bán, chi phí bán hàng và quản lý, chi phí lãi vay.',
        en: 'FPT’s (ticker FPT) Q2 2026 financial statements: net revenue, cost of goods sold, selling and administrative expense, interest expense.',
      },
    },
    tests: [
      {
        name: 'ca thường: DOL 2,67 nhân DFL 1,5 bằng 4',
        inputs: {
          revenue: 2_000_000_000,
          variableCost: 1_200_000_000,
          fixedCost: 500_000_000,
          interest: 100_000_000,
        },
        expected: 4,
      },
      {
        name: 'không vay nợ thì DFL bằng 1, đòn bẩy tổng hợp bằng DOL',
        inputs: {
          revenue: 2_000_000_000,
          variableCost: 1_200_000_000,
          fixedCost: 500_000_000,
          interest: 0,
        },
        expected: 2.6667,
      },
      {
        name: 'EBIT vừa đủ trả lãi vay: mẫu số bằng 0, ca chia cho 0 của WF-15',
        inputs: {
          revenue: 2_000_000_000,
          variableCost: 1_200_000_000,
          fixedCost: 500_000_000,
          interest: 300_000_000,
        },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'EBIT âm: doanh nghiệp đang lỗ hoạt động, đòn bẩy không có ý nghĩa',
        inputs: {
          revenue: 2_000_000_000,
          variableCost: 1_200_000_000,
          fixedCost: 900_000_000,
          interest: 100_000_000,
        },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE, SOURCE_CFA],
  },
  calc: (v) => {
    const contributionMargin = v('revenue') - v('variableCost');
    const ebit = contributionMargin - v('fixedCost');
    const interest = v('interest');
    /*
     * Câu dưới ô Doanh thu, chung cho ba nhánh bên dưới (18/11/2026). Ô Lãi vay không cho gõ số âm,
     * nên tính được khi và chỉ khi EBIT > lãi vay, tức DT > BP + định phí + lãi vay: câu nêu đúng điều
     * kiện ấy. Gắn vào Doanh thu chứ không vào Lãi vay vì ô Lãi vay chỉ hiện ở chế độ Nâng cao.
     */
    const doanhThuPhaiLonHon = {
      vi: 'Doanh thu phải lớn hơn Tổng biến phí, Định phí hoạt động và Lãi vay cộng lại.',
      en: 'Revenue must be greater than total variable cost, fixed cost and interest combined.',
    };

    /*
     * EBIT bằng lãi vay xét TRƯỚC EBIT không dương (30/11/2026, T12 báo cáo kiểm tra): EBIT = lãi vay = 0
     * là mẫu số EBIT − lãi vay bằng 0 thật, nên đúng mã là DIVIDE_BY_ZERO; trước đây nhánh "EBIT không
     * dương" bắt nó với MEANINGLESS. EBIT = lãi vay > 0 vẫn đi nhánh này như cũ.
     */
    if (ebit === interest) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          divideByZero(
            { vi: 'đòn bẩy tổng hợp', en: 'degree of total leverage' },
            { vi: 'EBIT trừ lãi vay', en: 'EBIT minus interest expense' },
            {
              vi: 'Giảm nợ vay hoặc chờ EBIT vượt hẳn lãi vay rồi mới đo đòn bẩy.',
              en: 'Reduce debt or wait until EBIT clearly exceeds interest expense before measuring leverage.',
            },
          ),
          'revenue',
          doanhThuPhaiLonHon,
        ),
      };
    }

    if (ebit <= 0) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          meaningless(
            {
              vi: 'EBIT không dương - doanh nghiệp đang lỗ từ hoạt động kinh doanh nên hệ số đòn bẩy không còn ý nghĩa.',
              en: 'EBIT is not positive - the company is posting an operating loss, so the leverage coefficient is no longer meaningful.',
            },
            {
              vi: 'Xem lại doanh thu và cấu trúc chi phí; dùng điểm hoà vốn để biết cần bán thêm bao nhiêu.',
              en: 'Review revenue and the cost structure; use the break-even point to see how much more needs to be sold.',
            },
          ),
          'revenue',
          doanhThuPhaiLonHon,
        ),
      };
    }

    if (ebit < interest) {
      return {
        value: null,
        unit: 'lần',
        warning: atField(
          meaningless(
            {
              vi: 'EBIT thấp hơn lãi vay - lợi nhuận hoạt động không đủ trả lãi, nên DFL và đòn bẩy tổng hợp vô nghĩa.',
              en: 'EBIT is lower than interest expense - operating profit is not enough to cover interest, so DFL and the degree of total leverage are meaningless.',
            },
            {
              vi: 'Giảm nợ vay hoặc chờ EBIT vượt hẳn lãi vay rồi mới đo đòn bẩy.',
              en: 'Reduce debt or wait until EBIT clearly exceeds interest expense before measuring leverage.',
            },
          ),
          'revenue',
          doanhThuPhaiLonHon,
        ),
      };
    }

    return ok(contributionMargin / (ebit - interest), 'lần', {
      extras: {
        dol: contributionMargin / ebit,
        dfl: ebit / (ebit - interest),
        ebit,
        contributionMargin,
        /* Múi cuối của hình "Cơ cấu doanh thu". */
        profitBeforeTax: ebit - interest,
      },
    });
  },
};

/** Hai công thức tài chính doanh nghiệp của nhóm 'corporate-finance'. */
export const CORPORATE_FORMULAS: ReadonlyArray<FormulaModule> = [DIEM_HOA_VON, DON_BAY_TONG_HOP];
