/**
 * Tầng DOMAIN — nhóm Định giá, nửa chiết khấu dòng tiền (một phần gói WBS 5.2.3).
 *
 * Mười công thức: Gordon (DDM một giai đoạn) · DDM hai giai đoạn · CAPM · WACC ·
 * FCFF từ EBIT · FCFE từ FCFF · giá trị nội tại từ FCFF · PV · FV · biên an toàn. Đây là các mắt xích vô hướng
 * của chuỗi định giá CAPM → WACC → DCF → biên an toàn; beta ở CAPM vẫn là ô NHẬP TAY dù công
 * thức Beta hồi quy (nhóm Rủi ro) đã đăng ký — CAPM không đọc chuỗi giá nào, và người dùng có
 * thể có beta từ một nguồn khác (công ty chứng khoán, báo cáo quỹ) chứ không bắt buộc phải
 * tính lại bằng công thức trong thư viện này.
 *
 * ── Sáu cạnh `dependsOn` của cả Registry đều nằm trong file này (FR-15, gói 5.2.3) ──────────
 *
 *   capm ──► mo-hinh-gordon.requiredReturn ──► bien-an-toan.intrinsic
 *   capm ──► wacc.costEquity ──► gia-tri-noi-tai-fcff.wacc ◄── fcff.fcff  ·  fcff ──► fcfe.fcff
 *
 * Hai nhánh, `runChain()` chạy thật cả hai. Nhánh dưới hội tụ: `gia-tri-noi-tai-fcff` nhận từ
 * HAI công thức khác nhau vào HAI biến khác nhau — đó là hình thoi, không phải hai nguồn cho
 * cùng một ô (trường hợp ấy `runChain()` cũng xử được, xem docblock của nó).
 *
 * Đơn vị hai đầu mỗi cạnh phải khớp nhau; `formulas.test.ts` gác điều đó cho cả sáu cạnh.
 *
 * Thuế suất TNDN trong WACC và FCFF là Ô NHẬP chứ không tra MarketConfig: biểu phí
 * hiện hành (`market/schedules.ts`) chưa có key thuế TNDN, và mức thuế thực nộp của
 * từng doanh nghiệp vốn khác mức phổ thông (ưu đãi, chuyển lỗ). Giá trị mặc định chỉ
 * là số khởi tạo người dùng sửa được, không phải hằng số viết vào thân hàm (LDR-03).
 *
 * Nhánh lỗi kinh điển của DDM: r < g thì mẫu số r − g âm, giá tính ra âm — đó là kết quả
 * VÔ NGHĨA (meaningless) chứ không phải chia cho 0; chỉ khi r đúng bằng g mới là chia cho 0.
 *
 * Số kiểm chứng tính độc lập bằng script dạng đóng (node -e) trước khi chép vào tests[],
 * theo đúng luật của README thư viện công thức.
 */

import { fail, ok } from '../calc-output';
import type { FormulaModule } from '../calc/types';
import type { FormulaSource } from '../registry/types';
import { tenTran, vuotTran } from '../tran-ket-qua';
import { atField, divideByZero, meaningless, vuotQuyMo } from '../warnings';
import {
  SOURCE_CFA,
  SOURCE_CORPORATE_FINANCE,
  SO_DU_TUNG_NAM,
  nhomSoDuTheoNam,
  numberVar,
  sliderVar,
} from './shared';

/*
 * ── Nguồn dùng riêng cho nhóm này (FR-04) ──────────────────────────────────────────────
 */

const SOURCE_DAMODARAN_DDM: FormulaSource = {
  label: {
    vi: 'Aswath Damodaran - Investment Valuation, ấn bản 3 (Wiley, 2012), chương 13: Dividend Discount Models',
    en: 'Aswath Damodaran - Investment Valuation, 3rd edition (Wiley, 2012), chapter 13: Dividend Discount Models',
  },
};

const SOURCE_DAMODARAN_FCF: FormulaSource = {
  label: {
    vi: 'Aswath Damodaran - Investment Valuation, ấn bản 3 (Wiley, 2012), chương 14–15: các mô hình dòng tiền tự do',
    en: 'Aswath Damodaran - Investment Valuation, 3rd edition (Wiley, 2012), chapters 14–15: free cash flow models',
  },
};

const SOURCE_DAMODARAN_COC: FormulaSource = {
  label: {
    vi: 'Aswath Damodaran - Investment Valuation, ấn bản 3 (Wiley, 2012), chương 7–8: lãi suất phi rủi ro, phần bù rủi ro và chi phí vốn',
    en: 'Aswath Damodaran - Investment Valuation, 3rd edition (Wiley, 2012), chapters 7–8: risk-free rates, risk premiums and the cost of capital',
  },
};

const SOURCE_GRAHAM: FormulaSource = {
  label: {
    vi: 'Benjamin Graham - The Intelligent Investor, bản hiệu đính 2003 (HarperBusiness), chương 20: Margin of Safety',
    en: 'Benjamin Graham - The Intelligent Investor, revised edition 2003 (HarperBusiness), chapter 20: Margin of Safety',
  },
};

/*
 * ── 1. Mô hình Gordon — DDM một giai đoạn ──────────────────────────────────────────────
 */

export const MO_HINH_GORDON: FormulaModule = {
  spec: {
    id: 'mo-hinh-gordon',
    categoryId: 'valuation',
    name: {
      vi: 'Mô hình Gordon (DDM một giai đoạn)',
      en: 'Gordon growth model (single-stage DDM)',
    },
    description: {
      vi: 'Giá trị cổ phiếu từ dòng cổ tức tăng trưởng đều mãi mãi, chiết khấu về hiện tại.',
      en: 'Share value from a dividend stream growing at a constant rate forever, discounted back to the present.',
    },
    latex: 'V_0 = \\frac{D_0 (1 + g)}{r - g}',
    expression: {
      vi: 'Giá trị cổ phiếu = Cổ tức vừa trả × (1 + g) ÷ (r − g)',
      en: 'Share value = Past year’s dividend × (1 + g) ÷ (r − g)',
    },
    substitutionDerived: { g: '{growth} ÷ 100', r: '{requiredReturn} ÷ 100' },
    substitution: '{dividend} × (1 + {g}) ÷ ({r} − {g})',
    symbols: [
      {
        latex: 'V_0',
        meaning: { vi: 'giá trị cổ phiếu ở hôm nay, ₫', en: 'share value today, ₫' },
      },
      {
        latex: 'D_0',
        meaning: {
          vi: 'cổ tức vừa trả trên mỗi cổ phiếu, ₫',
          en: 'dividend per share paid over the last 12 months, all payments added, ₫',
        },
      },
      {
        latex: 'g',
        meaning: {
          vi: 'tăng trưởng cổ tức dài hạn, %/năm',
          en: 'long-term dividend growth, %/year',
        },
      },
      {
        latex: 'r',
        meaning: { vi: 'suất sinh lợi yêu cầu, %/năm', en: 'required rate of return, %/year' },
      },
    ],
    chartType: 'sensitivity',
    level: 'advanced',
    tags: ['gordon', 'ddm', 'chiet khau co tuc', 'dinh gia co tuc', 'dividend discount'],
    resultUnit: '₫',
    variables: [
      numberVar(
        'dividend',
        { vi: 'Cổ tức vừa trả (D0)', en: 'Past year’s dividend (D0)' },
        '₫',
        2_000,
        {
          min: 0,
          max: 100_000,
          description: {
            vi: 'Tổng cổ tức tiền mặt trên mỗi cổ phiếu trong 12 tháng gần nhất, tính bằng đồng, cộng mọi đợt. Nghị quyết thường ghi theo tỷ lệ trên mệnh giá 10.000 ₫, nên cổ tức 15% là 1.500 ₫.',
            en: 'Total cash dividend per share over the most recent 12 months, in dong, adding up every payment. Resolutions usually state it as a percentage of the 10.000 ₫ par value, so a 15% dividend is 1.500 ₫.',
          },
        },
      ),
      sliderVar(
        'growth',
        { vi: 'Tăng trưởng cổ tức dài hạn (g)', en: 'Long-term dividend growth (g)' },
        '%',
        5,
        -100,
        50,
        0.1,
        {
          description: {
            vi: 'Tốc độ tăng cổ tức đều đặn mãi mãi, không nên vượt tăng trưởng GDP dài hạn.',
            en: 'The rate at which dividends grow steadily forever, which should not exceed long-term GDP growth.',
          },
        },
      ),
      sliderVar(
        'requiredReturn',
        { vi: 'Suất sinh lợi yêu cầu (r)', en: 'Required rate of return (r)' },
        '%',
        12,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Mức sinh lợi tối thiểu để chấp nhận nắm giữ - thường lấy từ CAPM.',
            en: 'The minimum return needed to justify holding the stock - usually taken from CAPM.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Toàn bộ cổ tức tương lai, giả định tăng đều mãi mãi, đáng giá bao nhiêu tiền ở hôm nay.',
        en: 'How much all future dividends are worth today, assuming they grow at a steady rate forever.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn nhắm một cổ phiếu năm nào cũng trả cổ tức tiền mặt đều đặn, như công ty điện, nước, và muốn biết nó đáng giá bao nhiêu nếu chỉ tính dòng cổ tức ấy.',
        en: 'Use it when you are eyeing a stock that pays a steady cash dividend every year, such as a power or water utility, and want to know what it is worth based on those dividends alone.',
      },
      howToRead: {
        vi: 'So với giá thị trường hiện tại của mã: giá trị tính ra cao hơn nghĩa là riêng dòng cổ tức tăng đều như bạn giả định đã đáng hơn giá đang giao dịch, thấp hơn là giá hiện tại đòi nhiều hơn những gì dòng cổ tức ấy đem lại, tức đắt nếu chỉ tính cổ tức.',
        en: "Compared with the stock's current market price: a higher value means the steadily growing dividend stream you assumed is, on its own, worth more than the trading price, and a lower one means the price asks for more than those dividends deliver, so it is expensive on dividends alone.",
      },
      commonMistakes: {
        vi: 'Chọn g cao gần bằng r làm giá trị phóng đại vô lý - không doanh nghiệp nào tăng cổ tức nhanh hơn nền kinh tế mãi mãi.',
        en: 'Picking a g close to r inflates the value absurdly - no company can grow its dividend faster than the economy forever.',
      },
    },
    example: {
      title: {
        vi: 'FPT: cổ tức 2.000 ₫/CP, tăng trưởng dài hạn 5%/năm, suất sinh lợi yêu cầu 11,92% từ CAPM',
        en: 'FPT: dividend 2,000 ₫/share, long-term growth 5%/year, required return 11.92% from CAPM',
      },
      inputs: { dividend: 2_000, growth: 5, requiredReturn: 11.92 },
      expected: 30_346.82,
      note: {
        vi: 'So với giá FPT phiên 11/09/2026 là 72.700 ₫: giá trị 30.346,82 ₫ thấp hơn 58,26%, nghĩa là nếu chỉ tính dòng cổ tức 2.000 ₫ tăng 5% mỗi năm mãi mãi thì giá đang cao hơn hẳn giá trị dòng cổ tức ấy. Muốn ra bằng giá ấy, giữ suất sinh lợi yêu cầu ở 11,92%, cổ tức phải tăng 8,92% mỗi năm thay vì 5%.',
        en: 'Compared with FPT’s 2026-09-11 price of 72,700 ₫: a value of 30,346.82 ₫ is 58.26% lower, meaning that counting only a 2,000 ₫ dividend growing 5% a year forever, the price is far above what that dividend stream is worth. To reach that price with the required return kept at 11.92%, dividends would have to grow 8.92% a year instead of 5%.',
      },
      source: {
        vi: 'cotuc.vn, lịch sử cổ tức tiền mặt FPT Corp (mã FPT), chốt 15/09/2026.',
        en: 'cotuc.vn, FPT Corp’s (ticker FPT) cash dividend history, locked in 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'ca thường: 2.000 ₫, g 5%, r 12%',
        inputs: { dividend: 2_000, growth: 5, requiredReturn: 12 },
        expected: 30_000,
      },
      {
        name: 'r đúng bằng g thì mẫu số r − g bằng 0',
        inputs: { dividend: 2_000, growth: 10, requiredReturn: 10 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'r nhỏ hơn g thì giá trị âm vô nghĩa, không phải chia cho 0',
        inputs: { dividend: 2_000, growth: 10, requiredReturn: 8 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        // Doanh nghiệp chưa trả cổ tức: phép nhân ra đúng 0 và `ok()` sẽ bày nó như một mức giá
        // cổ phiếu nếu không có chốt chặn này.
        name: 'cổ tức vừa trả bằng 0 thì mô hình cổ tức không định giá được',
        inputs: { dividend: 0, growth: 5, requiredReturn: 12 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_DAMODARAN_DDM, SOURCE_CFA],
    /*
     * Mắt xích giữa của chuỗi định giá (gói 5.2.3).
     *
     * Suất sinh lợi yêu cầu r CHÍNH LÀ chi phí vốn chủ sở hữu — cùng một đại lượng, hai cái tên
     * theo hai giáo trình; chính mô tả của ô cũng ghi "thường lấy từ CAPM". Cạnh này biến câu ấy
     * từ lời khuyên đọc bằng mắt thành đường dẫn số liệu chạy thật.
     *
     * Đơn vị hai đầu đều là '%', và mặc định của CAPM (3,5 + 1,2 × 8 = 13,1%) nằm gọn trong miền
     * [0…30] của thanh trượt này — có ca kiểm chốt cả hai điều đó.
     */
    dependsOn: [{ formulaId: 'capm', variableKey: 'requiredReturn' }],
  },
  calc: (v) => {
    const r = v('requiredReturn');
    const g = v('growth');
    /* Câu dưới ô Suất sinh lợi yêu cầu (18/11/2026), chung cho hai nhánh r = g và r < g. */
    const rPhaiLonHonG = {
      vi: 'Suất sinh lợi yêu cầu phải lớn hơn Tăng trưởng cổ tức dài hạn.',
      en: 'Required rate of return must be greater than long-term dividend growth.',
    };

    /*
     * D0 = 0 là giá trị hợp lệ của ô nhập (min 0) và rất thường gặp — cổ phiếu tăng trưởng chưa
     * trả cổ tức bao giờ. Không chặn thì phép nhân cho ra đúng 0 và `ok()` bày nó như một MỨC GIÁ
     * cổ phiếu, tức con số sai trình bày như số đúng — đúng thứ FR-06 sinh ra để chặn. Hạ nguồn
     * còn nặng hơn: `bien-an-toan` nhận giá trị nội tại 0 rồi báo "chia cho 0", chỉ người dùng đi
     * sửa nhầm ô.
     */
    if (v('dividend') === 0) {
      return fail(
        '₫',
        atField(
          meaningless(
            {
              vi: 'Cổ tức vừa trả bằng 0 thì không có dòng cổ tức nào để chiết khấu - cách này không định giá được doanh nghiệp chưa trả cổ tức.',
              en: 'A dividend of 0 over the past year leaves no dividend stream to discount - this method cannot value a company that pays no dividend.',
            },
            {
              vi: 'Nhập cổ tức tiền mặt 12 tháng gần nhất, hoặc dùng một cách định giá dựa trên dòng tiền nếu doanh nghiệp chưa trả cổ tức.',
              en: 'Enter the cash dividend of the last 12 months, or use a cash-flow based method if the company pays no dividend.',
            },
          ),
          'dividend',
          { vi: 'Cổ tức vừa trả lớn hơn 0.', en: 'Past year’s dividend must be greater than 0.' },
        ),
      );
    }

    if (r === g) {
      return fail(
        '₫',
        atField(
          divideByZero(
            { vi: 'giá trị cổ phiếu', en: 'share value' },
            { vi: 'hiệu r − g', en: 'the r − g spread' },
            {
              vi: 'Nhập suất sinh lợi yêu cầu r lớn hơn tăng trưởng g.',
              en: 'Enter a required return r greater than the growth rate g.',
            },
          ),
          'requiredReturn',
          rPhaiLonHonG,
        ),
      );
    }

    if (r < g) {
      return fail(
        '₫',
        atField(
          meaningless(
            {
              vi: 'Mô hình Gordon chỉ dùng được khi suất sinh lợi yêu cầu r lớn hơn tăng trưởng g; nếu r nhỏ hơn g, giá trị ra âm vô nghĩa.',
              en: 'The Gordon model only works when the required return r is greater than the growth rate g; if r is below g, the value comes out negative and meaningless.',
            },
            {
              vi: 'Giảm g về mức bền vững dài hạn, hoặc dùng DDM hai giai đoạn cho thời kỳ tăng trưởng nhanh.',
              en: 'Lower g to a sustainable long-term level, or use the two-stage DDM for a period of fast growth.',
            },
          ),
          'requiredReturn',
          rPhaiLonHonG,
        ),
      );
    }

    return ok((v('dividend') * (1 + g / 100)) / ((r - g) / 100), '₫');
  },
};

/*
 * ── 2. DDM hai giai đoạn ───────────────────────────────────────────────────────────────
 */

export const DDM_HAI_GIAI_DOAN: FormulaModule = {
  spec: {
    id: 'ddm-hai-giai-doan',
    categoryId: 'valuation',
    name: { vi: 'DDM hai giai đoạn', en: 'Two-stage DDM' },
    description: {
      vi: 'Giá trị cổ phiếu khi cổ tức tăng nhanh vài năm đầu rồi chuyển về tăng trưởng đều dài hạn.',
      en: 'Share value when dividends grow fast for the first few years, then settle into steady long-term growth.',
    },
    latex:
      'V_0 = \\sum_{t=1}^{n} \\frac{D_0 (1+g_1)^t}{(1+r)^t} + \\frac{D_0 (1+g_1)^n (1+g_2)}{(r - g_2)(1+r)^n}',
    expression: {
      // Dòng cũ — "Tổng cổ tức giai đoạn đầu chiết khấu về hiện tại + Giá trị cuối kỳ chiết khấu về
      // hiện tại" — là bản TẢ hình chứ không phải bản ĐỌC hình: bảng ký hiệu gọi tên đủ bảy ký hiệu
      // (V_0, t, n, D_0, g_1, r, g_2) mà dòng chữ không nhắc một cái nào, nên người đọc không có
      // đường nào đi từ chữ sang hình. Cùng lỗi với `gia-hoa-von` (06/10/2026), chỉ nặng hơn vì
      // nuốt cả hình. Dòng dài là cái giá phải trả: hình có hai phân số và sáu dấu cộng thì dòng
      // chữ cũng phải có bấy nhiêu.
      vi: 'Giá trị cổ phiếu = Tổng n năm đầu của [Cổ tức vừa trả × (1 + Tăng trưởng giai đoạn đầu)^t ÷ (1 + Suất sinh lợi yêu cầu)^t] + Cổ tức vừa trả × (1 + Tăng trưởng giai đoạn đầu)^n × (1 + Tăng trưởng dài hạn) ÷ [(Suất sinh lợi yêu cầu − Tăng trưởng dài hạn) × (1 + Suất sinh lợi yêu cầu)^n]',
      en: 'Share value = Sum over the first n years of [Past year’s dividend × (1 + First-stage growth)^t ÷ (1 + Required rate of return)^t] + Past year’s dividend × (1 + First-stage growth)^n × (1 + Long-term growth) ÷ [(Required rate of return − Long-term growth) × (1 + Required rate of return)^n]',
    },
    substitutionDerived: {
      g1: '{growthStage1} ÷ 100',
      g2: '{growthTerminal} ÷ 100',
      r: '{requiredReturn} ÷ 100',
    },
    substitutionRepeat: {
      giaiDoanDau: {
        count: 'years',
        join: '+',
        term: '{dividend} × (1 + {g1})^{#} ÷ (1 + {r})^{#}',
      },
    },
    substitution:
      '{giaiDoanDau} + {dividend} × (1 + {g1})^{years} × (1 + {g2}) ÷ (({r} − {g2}) × (1 + {r})^{years})',
    symbols: [
      {
        latex: 'V_0',
        meaning: { vi: 'giá trị cổ phiếu ở hôm nay, ₫', en: 'share value today, ₫' },
      },
      {
        latex: 't',
        meaning: {
          vi: 'năm đang cộng trong giai đoạn đầu, chạy từ 1 tới n',
          en: 'year being summed in the first stage, running from 1 to n',
        },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số năm của giai đoạn tăng trưởng nhanh',
          en: 'number of years in the fast-growth stage',
        },
      },
      {
        latex: 'D_0',
        meaning: {
          vi: 'cổ tức vừa trả trên mỗi cổ phiếu, ₫',
          en: 'dividend per share paid over the last 12 months, all payments added, ₫',
        },
      },
      {
        latex: 'g_1',
        meaning: {
          vi: 'tăng trưởng cổ tức giai đoạn đầu, %/năm',
          en: 'first-stage dividend growth, %/year',
        },
      },
      {
        latex: 'r',
        meaning: { vi: 'suất sinh lợi yêu cầu, %/năm', en: 'required rate of return, %/year' },
      },
      {
        latex: 'g_2',
        meaning: {
          vi: 'tăng trưởng dài hạn sau giai đoạn đầu, %/năm',
          en: 'long-term growth after the first stage, %/year',
        },
      },
    ],
    chartType: 'stackedBar',
    breakdown: [
      {
        key: 'pvStage1',
        sign: 1,
        /*
         * Rút ngắn 26/10/2026 ("Cổ tức giai đoạn đầu"): quá 19 ký tự, bị cắt trên thanh ngang.
         * "Hiện giá cổ tức GĐ1" / "Hiện giá cuối kỳ" sống một ngày (29/10/2026): chủ dự án hỏi "Hiện
         * nghĩa là sao? Bỏ đi". "Phần …" nói đây là một phần của Giá trị cổ phiếu ở hôm nay (tổng của
         * hình), nên không cần thuật ngữ chiết khấu; "giai đoạn đầu" và "dài hạn" là đúng chữ của hai
         * ô tăng trưởng trên màn.
         */
        shortLabel: { vi: 'Phần giai đoạn đầu', en: 'First-stage part' },
      },
      { key: 'pvTerminal', sign: 1, shortLabel: { vi: 'Phần dài hạn', en: 'Long-run part' } },
    ],
    breakdownTotal: { vi: 'Giá trị cổ phiếu', en: 'Share value' },
    level: 'advanced',
    tags: ['ddm hai giai doan', 'two stage ddm', 'chiet khau co tuc', 'tang truong hai giai doan'],
    resultUnit: '₫',
    variables: [
      numberVar(
        'dividend',
        { vi: 'Cổ tức vừa trả (D0)', en: 'Past year’s dividend (D0)' },
        '₫',
        2_000,
        {
          min: 0,
          max: 100_000,
          description: {
            vi: 'Tổng cổ tức tiền mặt trên mỗi cổ phiếu trong 12 tháng gần nhất, tính bằng đồng, cộng mọi đợt. Nghị quyết thường ghi theo tỷ lệ trên mệnh giá 10.000 ₫, nên cổ tức 15% là 1.500 ₫.',
            en: 'Total cash dividend per share over the most recent 12 months, in dong, adding up every payment. Resolutions usually state it as a percentage of the 10.000 ₫ par value, so a 15% dividend is 1.500 ₫.',
          },
        },
      ),
      sliderVar(
        'growthStage1',
        { vi: 'Tăng trưởng giai đoạn đầu (g1)', en: 'First-stage growth (g1)' },
        '%',
        15,
        -100,
        100,
        0.5,
        {
          description: {
            vi: 'Tốc độ tăng cổ tức trong những năm tăng trưởng nhanh.',
            en: 'The rate at which dividends grow during the fast-growth years.',
          },
        },
      ),
      sliderVar(
        'years',
        { vi: 'Số năm giai đoạn đầu (n)', en: 'Length of the first stage in years (n)' },
        'năm',
        5,
        1,
        100,
        1,
        {
          integer: true,
          description: {
            vi: 'Doanh nghiệp giữ được tăng trưởng nhanh trong bao nhiêu năm.',
            en: 'How many years the company can sustain fast growth.',
          },
        },
      ),
      sliderVar(
        'growthTerminal',
        { vi: 'Tăng trưởng dài hạn (g2)', en: 'Long-term growth (g2)' },
        '%',
        4,
        -100,
        50,
        0.1,
        {
          description: {
            vi: 'Tốc độ tăng đều mãi mãi sau giai đoạn đầu, không nên vượt tăng trưởng GDP.',
            en: 'The steady growth rate forever after the first stage, which should not exceed GDP growth.',
          },
        },
      ),
      sliderVar(
        'requiredReturn',
        { vi: 'Suất sinh lợi yêu cầu (r)', en: 'Required rate of return (r)' },
        '%',
        12,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Mức sinh lợi tối thiểu để chấp nhận nắm giữ - thường lấy từ CAPM.',
            en: 'The minimum return needed to justify holding the stock - usually taken from CAPM.',
          },
        },
      ),
    ],
    dependsOn: [{ formulaId: 'capm', variableKey: 'requiredReturn' }],
    explanation: {
      meaning: {
        vi: 'Một cổ phiếu đáng giá bao nhiêu tiền hôm nay, khi cổ tức được cho là tăng nhanh vài năm đầu rồi mới về mức đều đặn mãi mãi - thay vì đều ngay từ năm đầu.',
        en: 'How much one share is worth today when dividends are assumed to grow fast for the first few years before settling into a steady rate forever - instead of growing steadily from year one.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn nhắm một cổ phiếu có cổ tức tiền mặt đang tăng nhanh qua từng năm và muốn biết nó đáng giá bao nhiêu nếu đà tăng ấy giữ thêm vài năm rồi mới chậm lại.',
        en: 'Use it when you are eyeing a stock whose cash dividend has been rising fast year after year and want to know what it is worth if that pace lasts a few more years before slowing down.',
      },
      howToRead: {
        vi: 'So với giá thị trường hiện tại của mã: con số cao hơn nghĩa là cổ phiếu đang rẻ nếu cổ tức tăng nhanh vài năm rồi chậm lại đúng như bạn giả định, thấp hơn là đắt theo chính các giả định ấy.',
        en: "Compared with the stock's current market price: a higher figure means the stock is cheap if dividends grow fast for a few years and then slow down exactly as you assume, and a lower one means it is expensive under those same assumptions.",
      },
      commonMistakes: {
        vi: 'Để g2 cao gần bằng r khiến giá trị cuối kỳ phồng lên vô lý, hoặc kéo giai đoạn tăng nhanh dài quá mức doanh nghiệp giữ được.',
        en: 'Setting g2 close to r inflates the terminal value absurdly, or stretching the fast-growth stage longer than the company can realistically sustain.',
      },
    },
    example: {
      title: {
        vi: 'FPT: cổ tức 2.000 ₫, tăng 14%/năm trong 5 năm rồi 5% mãi mãi, r 11,92%',
        en: 'FPT: dividend 2,000 ₫, growing 14%/year for 5 years then 5% forever, r 11.92%',
      },
      inputs: {
        dividend: 2_000,
        growthStage1: 14,
        years: 5,
        growthTerminal: 5,
        requiredReturn: 11.92,
      },
      expected: 43_845.09,
      note: {
        vi: 'So với giá FPT phiên 11/09/2026 là 72.700 ₫: giá trị 43.845,09 ₫ thấp hơn 39,69%, nghĩa là với cổ tức tăng 14% mỗi năm trong 5 năm rồi 5% mãi mãi thì giá đang cao hơn giá trị dòng cổ tức ấy. Muốn ra bằng giá ấy, cổ tức 5 năm đầu phải tăng 27,29% mỗi năm thay vì 14%, hoặc từ năm thứ sáu là 8,1% thay vì 5%.',
        en: 'Compared with FPT’s 2026-09-11 price of 72,700 ₫: a value of 43,845.09 ₫ is 39.69% lower, meaning that with dividends growing 14% a year for 5 years and then 5% forever, the price is above what that dividend stream is worth. To reach that price, dividend growth would have to be 27.29% a year in the first 5 years instead of 14%, or 8.1% from year six onward instead of 5%.',
      },
      source: {
        vi: 'CafeF, kết quả kinh doanh 6 tháng đầu 2026 của FPT Corp (mã FPT), chốt 15/09/2026.',
        en: 'CafeF, FPT Corp’s (ticker FPT) first-half 2026 results, locked in 2026-09-15.',
      },
    },
    tests: [
      {
        // Tính tay từng dòng chiết khấu: 2.053,57 + 2.108,58 + 2.165,06 + 2.223,05
        // + 2.282,60 + 29.673,75 = 40.506,60.
        name: 'ca thường: tăng 15% trong 5 năm rồi 4% mãi mãi',
        inputs: {
          dividend: 2_000,
          growthStage1: 15,
          years: 5,
          growthTerminal: 4,
          requiredReturn: 12,
        },
        expected: 40_506.6,
      },
      {
        name: 'g1 bằng g2 thì trùng kết quả mô hình Gordon một giai đoạn',
        inputs: {
          dividend: 3_000,
          growthStage1: 4,
          years: 3,
          growthTerminal: 4,
          requiredReturn: 12,
        },
        expected: 39_000,
      },
      {
        name: 'r nhỏ hơn g2 thì giá trị cuối kỳ âm vô nghĩa',
        inputs: {
          dividend: 2_000,
          growthStage1: 15,
          years: 5,
          growthTerminal: 10,
          requiredReturn: 8,
        },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'r đúng bằng g2 thì mẫu số r − g2 bằng 0',
        inputs: {
          dividend: 2_000,
          growthStage1: 15,
          years: 5,
          growthTerminal: 12,
          requiredReturn: 12,
        },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'cổ tức 0 thì không định giá được, không in "0 ₫"',
        inputs: {
          dividend: 0,
          growthStage1: 15,
          years: 5,
          growthTerminal: 4,
          requiredReturn: 12,
        },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_DAMODARAN_DDM, SOURCE_CFA],
  },
  calc: (v) => {
    const r = v('requiredReturn');
    const g2 = v('growthTerminal');
    /* Câu dưới ô Suất sinh lợi yêu cầu (18/11/2026), chung cho hai nhánh r = g2 và r < g2. */
    const rPhaiLonHonG2 = {
      vi: 'Suất sinh lợi yêu cầu phải lớn hơn Tăng trưởng dài hạn.',
      en: 'Required rate of return must be greater than long-term growth.',
    };

    /*
     * Cùng chặn như `mo-hinh-gordon` (16/10/2026, lượt rà công thức): cổ tức 0 nhân qua mọi giai đoạn
     * vẫn ra 0, và `ok()` sẽ bày "0 ₫" như một mức giá cổ phiếu — FR-06. Gordon chặn từ trước; công
     * thức anh em này nhận cùng ô `dividend` mà quên chặn, CLAUDE.md đã ghi lỗi này từ lượt viết lời.
     */
    if (v('dividend') === 0) {
      return fail(
        '₫',
        atField(
          meaningless(
            {
              vi: 'Cổ tức vừa trả bằng 0 thì không có dòng cổ tức nào để chiết khấu - cách này không định giá được doanh nghiệp chưa trả cổ tức.',
              en: 'A dividend of 0 over the past year leaves no dividend stream to discount - this method cannot value a company that pays no dividend.',
            },
            {
              vi: 'Nhập cổ tức tiền mặt 12 tháng gần nhất, hoặc dùng một cách định giá dựa trên dòng tiền nếu doanh nghiệp chưa trả cổ tức.',
              en: 'Enter the cash dividend of the last 12 months, or use a cash-flow based method if the company pays no dividend.',
            },
          ),
          'dividend',
          { vi: 'Cổ tức vừa trả lớn hơn 0.', en: 'Past year’s dividend must be greater than 0.' },
        ),
      );
    }

    if (r === g2) {
      return fail(
        '₫',
        atField(
          divideByZero(
            { vi: 'giá trị cổ phiếu', en: 'share value' },
            { vi: 'hiệu r − g2', en: 'the r − g2 spread' },
            {
              vi: 'Nhập suất sinh lợi yêu cầu r lớn hơn tăng trưởng dài hạn g2.',
              en: 'Enter a required return r greater than the long-term growth rate g2.',
            },
          ),
          'requiredReturn',
          rPhaiLonHonG2,
        ),
      );
    }

    if (r < g2) {
      return fail(
        '₫',
        atField(
          meaningless(
            {
              vi: 'Giá trị cuối kỳ chỉ có nghĩa khi suất sinh lợi yêu cầu r lớn hơn tăng trưởng dài hạn g2; nếu r nhỏ hơn g2, giá trị ra âm.',
              en: 'The terminal value is only meaningful when the required return r is greater than the long-term growth rate g2; if r is below g2, the value comes out negative.',
            },
            {
              vi: 'Giảm g2 về mức bền vững dài hạn (thường không vượt tăng trưởng GDP) hoặc nâng r.',
              en: 'Lower g2 to a sustainable long-term level (usually not above GDP growth) or raise r.',
            },
          ),
          'requiredReturn',
          rPhaiLonHonG2,
        ),
      );
    }

    const i = r / 100;
    const g1 = v('growthStage1') / 100;
    const n = Math.round(v('years'));

    let dividend = v('dividend');
    let pvStage1 = 0;
    for (let t = 1; t <= n; t += 1) {
      dividend *= 1 + g1;
      pvStage1 += dividend / Math.pow(1 + i, t);
    }

    const terminal = (dividend * (1 + g2 / 100)) / ((r - g2) / 100);
    const pvTerminal = terminal / Math.pow(1 + i, n);

    /*
     * Hai cấu phần tách riêng cho biểu đồ bóc tách. Đây là con số đáng nói nhất của mô hình: ở bộ
     * số mặc định, giá trị cuối kỳ chiếm khoảng bốn phần năm giá trị cổ phiếu — tức phần lớn định
     * giá nằm ở giả định tăng trưởng dài hạn chứ không nằm ở mấy năm tăng nhanh mà người dùng vừa
     * ngồi ước lượng kỹ.
     */
    /* Ngưỡng trần (23/12/2026): cổ tức ghép tăng trưởng g1 qua nhiều năm — xem `tran-ket-qua.ts`. */
    if (vuotTran(pvStage1 + pvTerminal, '₫')) {
      return fail(
        '₫',
        atField(
          vuotQuyMo(tenTran('₫'), {
            vi: 'Giảm tăng trưởng giai đoạn đầu hoặc số năm của giai đoạn ấy.',
            en: 'Lower the first-stage growth or the number of years in that stage.',
          }),
          'growthStage1',
          {
            vi: 'Tăng trưởng giai đoạn đầu phải thấp hơn để kết quả không vượt 1 tỷ tỷ đồng.',
            en: 'First-stage growth must be lower to keep the result under a billion billion dong.',
          },
        ),
      );
    }
    return ok(pvStage1 + pvTerminal, '₫', { extras: { pvStage1, pvTerminal } });
  },
  /*
   * Cổ tức từng năm của giai đoạn đầu (23/10/2026): mỗi năm một cột cao bằng cổ tức dự kiến năm ấy,
   * D0 × (1 + g1)^t; khúc dưới là giá trị hôm nay của nó (chia (1 + r)^t), khúc trên là phần mất đi do
   * chiết khấu. Cộng các khúc dưới ra đúng phần giai đoạn đầu của kết quả. Giá trị cuối kỳ không có cột:
   * nó là một khoản ở năm n thay cho mọi năm sau, và đã có ở hình bóc tách.
   */
  columns: {
    title: { vi: 'Cổ tức từng năm', en: 'Dividend by year' },
    category: { vi: 'Năm', en: 'Year' },
    value: { vi: 'Cổ tức', en: 'Dividend' },
    unit: '₫',
    series: [
      { key: 'presentValue', label: { vi: 'Giá trị hôm nay', en: 'Value today' }, tone: 'primary' },
      {
        key: 'discount',
        label: { vi: 'Phần mất do chiết khấu', en: 'Lost to discounting' },
        tone: 'muted',
      },
    ],
    build: (v, _ctx, output) => {
      if (output.value === null) return null;
      const i = v('requiredReturn') / 100;
      const g1 = v('growthStage1') / 100;
      const n = Math.round(v('years'));
      let dividend = v('dividend');
      const groups = [];
      for (let t = 1; t <= n; t += 1) {
        dividend *= 1 + g1;
        const presentValue = dividend / Math.pow(1 + i, t);
        groups.push({
          label: { vi: `Năm ${String(t)}`, en: `Year ${String(t)}` },
          tick: String(t),
          values: [presentValue, dividend - presentValue],
        });
      }
      return { groups };
    },
  },
};

/*
 * ── 3. CAPM — chi phí vốn chủ sở hữu ───────────────────────────────────────────────────
 * Chỉ biến vô hướng: beta nhập tay, KHÔNG đọc chuỗi giá (beta hồi quy chờ gói 3.3.2).
 */

export const CAPM: FormulaModule = {
  spec: {
    id: 'capm',
    categoryId: 'valuation',
    name: { vi: 'CAPM - chi phí vốn chủ sở hữu', en: 'CAPM - capital asset pricing model' },
    description: {
      vi: 'Suất sinh lợi yêu cầu của cổ đông, tính từ lãi suất phi rủi ro và hệ số beta.',
      en: "Shareholders' required rate of return, computed from the risk-free rate and the beta coefficient.",
    },
    latex: 'r_e = r_f + \\beta \\times ERP',
    expression: {
      vi: 'Chi phí vốn chủ = Lãi suất phi rủi ro + Beta × Phần bù rủi ro thị trường',
      en: 'Cost of equity = Risk-free rate + Beta × Equity risk premium',
    },
    substitution: '{riskFree} + {beta} × {erp}',
    symbols: [
      {
        latex: 'r_e',
        meaning: {
          vi: 'chi phí vốn chủ sở hữu, tức suất sinh lợi cổ đông yêu cầu, %/năm',
          en: 'cost of equity, the return shareholders require, %/year',
        },
      },
      {
        latex: 'r_f',
        meaning: {
          vi: 'lãi suất phi rủi ro, thường là lợi suất trái phiếu Chính phủ, %/năm',
          en: 'risk-free rate, usually the government bond yield, %/year',
        },
      },
      {
        latex: '\\beta',
        meaning: {
          vi: 'hệ số beta, độ nhạy của cổ phiếu so với thị trường, lần',
          en: 'beta coefficient, how much the stock moves relative to the market',
        },
      },
      {
        latex: 'ERP',
        meaning: { vi: 'phần bù rủi ro thị trường, %/năm', en: 'equity risk premium, %/year' },
      },
    ],
    chartType: 'sensitivity',
    level: 'advanced',
    tags: ['capm', 'chi phi von chu', 'beta', 'phan bu rui ro', 'cost of equity'],
    /*
     * Hình tròn của chi phí vốn chủ: phần lãi suất phi rủi ro và phần bù cho rủi ro của mã (22/10/2026).
     * CAPM là một phép cộng, hai múi là hai số hạng của nó: bao nhiêu phần mức sinh lợi đòi hỏi chỉ
     * là lãi suất kiểu trái phiếu, bao nhiêu là tiền công cho rủi ro. Beta âm thì múi bù âm, mục vắng.
     */
    composition: {
      title: { vi: 'Cơ cấu chi phí vốn chủ', en: 'Cost of equity breakdown' },
      /*
       * Nhãn ngắn 26/10/2026: dài hơn 19 ký tự là bị cắt trên hình thanh ngang. Múi phi rủi ro có
       * nhãn riêng thay cho nhãn ô nhập "Lãi suất phi rủi ro (rf)".
       */
      total: { vi: 'Chi phí VCSH (re)', en: 'Cost of equity (re)' },
      unit: '%',
      parts: [
        { key: 'riskFree', label: { vi: 'Lãi phi rủi ro (rf)', en: 'Risk-free rate (rf)' } },
        { key: 'riskPremium', label: { vi: 'Phần bù (β × ERP)', en: 'Premium (β × ERP)' } },
      ],
    },
    resultUnit: '%',
    variables: [
      sliderVar(
        'riskFree',
        { vi: 'Lãi suất phi rủi ro (rf)', en: 'Risk-free rate (rf)' },
        '%',
        3.5,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Thường lấy lợi suất trái phiếu Chính phủ kỳ hạn 10 năm.',
            en: 'Usually taken as the yield on 10-year government bonds.',
          },
        },
      ),
      numberVar('beta', { vi: 'Hệ số beta (β)', en: 'Beta coefficient (β)' }, 'lần', 1.2, {
        min: -10,
        max: 10,
        description: {
          vi: 'Độ nhạy của cổ phiếu so với thị trường. Số liệu được nhập có thể tính bằng công thức Beta của thư viện này (nhóm Rủi ro), hoặc sử dụng từ dữ liệu bên ngoài.',
          en: "The stock's sensitivity relative to the market. The figure you enter can be computed with this library's Beta formula (Risk group), or taken from external data.",
        },
      }),
      sliderVar(
        'erp',
        { vi: 'Phần bù rủi ro thị trường (ERP)', en: 'Equity risk premium (ERP)' },
        '%',
        8,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Mức sinh lợi kỳ vọng của thị trường cổ phiếu vượt trên lãi suất phi rủi ro.',
            en: 'The expected return of the equity market above the risk-free rate.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Nắm cổ phiếu rủi ro hơn giữ trái phiếu chính phủ thì phải đòi hỏi mức sinh lợi cao hơn bấy nhiêu - CAPM lượng hoá con số đó qua beta.',
        en: 'Holding a stock is riskier than a government bond, so it must demand a correspondingly higher return - CAPM quantifies that through beta.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn phân vân giữa giữ trái phiếu chính phủ và mua một cổ phiếu, và muốn biết cổ phiếu đó phải lãi tối thiểu bao nhiêu mỗi năm mới bõ công chịu rủi ro.',
        en: 'Use it when you are torn between a government bond and a stock and want to know the minimum yearly return the stock must earn to be worth its extra risk.',
      },
      howToRead: {
        vi: 'So với mức lãi mỗi năm bạn thực sự kỳ vọng ở cổ phiếu này: kỳ vọng cao hơn con số này nghĩa là phần lãi ấy đủ bù cho rủi ro của mã, thấp hơn là chưa đủ bù, dù có khi vẫn cao hơn lãi gửi tiết kiệm.',
        en: "Compared with the yearly return you really expect from this stock: an expectation above this figure means that return is enough to pay for the stock's risk, and one below it means it is not, even if it still beats a savings deposit.",
      },
      commonMistakes: {
        vi: 'Lấy beta của thị trường khác áp cho cổ phiếu Việt Nam, hoặc quên rằng beta quá khứ không chắc lặp lại trong tương lai.',
        en: 'Applying a beta from a different market to a Vietnamese stock, or forgetting that past beta is not guaranteed to repeat in the future.',
      },
    },
    example: {
      title: {
        vi: 'FPT: lợi suất TPCP 10 năm 4,57%, beta 0,9043, phần bù rủi ro Việt Nam 8,13%',
        en: 'FPT: 10-year government bond yield 4.57%, beta 0.9043, Vietnam risk premium 8.13%',
      },
      inputs: { riskFree: 4.57, beta: 0.9043, erp: 8.13 },
      expected: 11.922,
      note: {
        vi: 'So với lợi suất trái phiếu Chính phủ kỳ hạn 10 năm là 4,57%: chi phí vốn chủ 11,92% cao hơn 7,35 điểm phần trăm, là phần cổ đông FPT đòi thêm mỗi năm để chịu rủi ro cổ phiếu. Con số treo vào beta 0,9043 chỉ đo trên 55 phiên, từ 24/06 đến 11/09/2026, mỗi 0,1 beta thêm hay bớt làm nó đổi 0,81 điểm.',
        en: 'Compared with the 4.57% yield on 10-year government bonds: a cost of equity of 11.92% is 7.35 percentage points higher, the extra FPT shareholders demand each year for carrying stock risk. The figure hangs on a beta of 0.9043 measured over only 55 sessions, from 2026-06-24 to 2026-09-11, and each 0.1 of beta added or removed moves it by 0.81 points.',
      },
      source: {
        vi: 'Trading Economics (lợi suất TPCP 10 năm) và Damodaran (phần bù rủi ro quốc gia), chốt 15/09/2026.',
        en: 'Trading Economics (10-year government bond yield) and Damodaran (country risk premium), locked in 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'ca thường: 3,5 + 1,2 × 8',
        inputs: { riskFree: 3.5, beta: 1.2, erp: 8 },
        expected: 13.1,
      },
      {
        name: 'beta 0 thì chi phí vốn chủ đúng bằng lãi suất phi rủi ro',
        inputs: { riskFree: 3.5, beta: 0, erp: 8 },
        expected: 3.5,
      },
      {
        name: 'beta âm sâu kéo suất sinh lợi yêu cầu xuống dưới 0: vô nghĩa',
        inputs: { riskFree: 2, beta: -1.5, erp: 8 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_DAMODARAN_COC, SOURCE_CFA],
  },
  calc: (v) => {
    /* Số hạng thứ hai, cũng là múi thứ hai của hình "Cơ cấu chi phí vốn chủ". */
    const riskPremium = v('beta') * v('erp');
    const costOfEquity = v('riskFree') + riskPremium;

    /*
     * Ô Lãi suất phi rủi ro và ô Phần bù rủi ro thị trường không nhận số âm, nên chỉ beta âm mới kéo
     * được tổng xuống dưới 0: câu dưới ô beta viết đúng phép cộng của công thức (18/11/2026).
     */
    if (costOfEquity < 0) {
      return fail(
        '%',
        atField(
          meaningless(
            {
              vi: 'Chi phí vốn chủ tính ra âm - beta âm sâu kéo suất sinh lợi yêu cầu xuống dưới 0, không dùng làm suất chiết khấu được.',
              en: 'The cost of equity comes out negative - a deeply negative beta pulls the required return below 0, which cannot be used as a discount rate.',
            },
            {
              vi: 'Kiểm tra lại hệ số beta; cổ phiếu thường có beta trong khoảng 0,5–1,5.',
              en: 'Double-check the beta coefficient; stocks typically have a beta between 0.5 and 1.5.',
            },
          ),
          'beta',
          {
            vi: 'Hệ số beta nhân Phần bù rủi ro thị trường, cộng Lãi suất phi rủi ro, không được âm.',
            en: 'Beta coefficient times equity risk premium, plus the risk-free rate, cannot be negative.',
          },
        ),
      );
    }

    return ok(costOfEquity, '%', { extras: { riskPremium } });
  },
};

/*
 * ── 4. WACC — chi phí vốn bình quân gia quyền ──────────────────────────────────────────
 */

export const WACC: FormulaModule = {
  spec: {
    id: 'wacc',
    categoryId: 'valuation',
    name: {
      vi: 'WACC - chi phí vốn bình quân gia quyền',
      en: 'WACC - weighted average cost of capital',
    },
    description: {
      vi: 'Chi phí huy động một đồng vốn của doanh nghiệp, trộn giữa vốn chủ và nợ vay sau lá chắn thuế.',
      en: 'The cost of raising one unit of capital for a company, blending equity and after-tax debt.',
    },
    latex: 'WACC = \\frac{E}{E+D} \\, r_e + \\frac{D}{E+D} \\, r_d \\, (1 - t)',
    expression: {
      // "Tỷ trọng vốn chủ" / "Tỷ trọng nợ" từng đứng thay cho `E/(E+D)` và `D/(E+D)`, nuốt luôn hai
      // phân số của hình: bảng ký hiệu có hàng `E`, `D` và `E+D` nhưng KHÔNG có hàng nào tên "tỷ
      // trọng", nên hai chữ ấy không nối được với hình (06/10/2026, cùng đợt `gia-hoa-von`). Viết
      // thẳng phép chia thì mỗi chữ trong dòng này đều là một hàng của bảng bên phải.
      vi: 'WACC = (Vốn hoá ÷ Tổng vốn) × Chi phí vốn chủ + (Nợ vay ÷ Tổng vốn) × Chi phí nợ vay × (1 − Thuế suất)',
      en: 'WACC = (Market cap ÷ Total capital) × Cost of equity + (Debt ÷ Total capital) × Cost of debt × (1 − Tax rate)',
    },
    substitutionDerived: { t: '{taxRate} ÷ 100' },
    substitution:
      '{equity} ÷ ({equity} + {debt}) × {costEquity} + {debt} ÷ ({equity} + {debt}) × {costDebt} × (1 − {t})',
    symbols: [
      {
        latex: 'WACC',
        meaning: {
          vi: 'chi phí vốn bình quân gia quyền, %/năm',
          en: 'weighted average cost of capital, %/year',
        },
      },
      {
        latex: 'E',
        meaning: {
          vi: 'vốn chủ sở hữu theo giá thị trường, tỷ ₫',
          en: 'equity at market value, billion ₫',
        },
      },
      {
        latex: 'D',
        meaning: { vi: 'nợ vay chịu lãi, tỷ ₫', en: 'interest-bearing debt, billion ₫' },
      },
      {
        latex: 'E+D',
        meaning: {
          vi: 'tổng vốn, vốn hoá cộng nợ vay, tỷ ₫',
          en: 'total capital, market cap plus debt, billion ₫',
        },
      },
      { latex: 'r_e', meaning: { vi: 'chi phí vốn chủ, %/năm', en: 'cost of equity, %/year' } },
      {
        latex: 'r_d',
        meaning: {
          vi: 'chi phí nợ vay, lãi suất vay bình quân, %/năm',
          en: 'cost of debt, the average borrowing rate, %/year',
        },
      },
      {
        latex: 't',
        meaning: { vi: 'thuế suất thuế TNDN, %', en: 'corporate income tax rate, %' },
      },
      {
        latex: '(1 - t)',
        meaning: {
          vi: 'hệ số sau thuế, vì lãi vay được khấu trừ thuế',
          en: 'after-tax factor, since interest is tax-deductible',
        },
      },
    ],
    chartType: 'stackedBar',
    /* Đúng hai vế của chính công thức, nên cộng lại ra đúng WACC — không cần xử lý gì thêm. */
    breakdown: [
      { key: 'equityPart', sign: 1, shortLabel: { vi: 'Phần vốn chủ', en: 'Equity portion' } },
      { key: 'debtPart', sign: 1, shortLabel: { vi: 'Phần nợ vay', en: 'Debt portion' } },
    ],
    level: 'advanced',
    tags: ['wacc', 'chi phi von binh quan', 'co cau von', 'la chan thue', 'cost of capital'],
    /*
     * Hình tròn của nguồn vốn: vốn chủ và nợ vay (22/10/2026), tức đúng hai tỷ trọng E/(E+D) và
     * D/(E+D) của công thức. Khác bóc tách sẵn có: bóc tách chia KẾT QUẢ WACC thành hai phần đóng góp
     * (điểm %), hình này chia VỐN (tỷ ₫).
     */
    composition: {
      title: { vi: 'Cơ cấu vốn theo giá thị trường', en: 'Capital structure at market value' },
      /* Rút ngắn 26/10/2026 ("Tổng nguồn vốn (E+D)"): quá 19 ký tự, bị cắt trên thanh ngang. */
      total: { vi: 'Tổng vốn (E+D)', en: 'Total capital (E+D)' },
      unit: 'tỷ ₫',
      parts: [
        { key: 'equity', label: { vi: 'Vốn hoá (E)', en: 'Market cap (E)' } },
        { key: 'debt' },
      ],
    },
    resultUnit: '%',
    variables: [
      numberVar(
        'equity',
        { vi: 'Vốn hoá thị trường (E)', en: 'Market capitalization (E)' },
        'tỷ ₫',
        600,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Giá trị thị trường của vốn chủ, với công ty niêm yết là vốn hoá. Không lấy số vốn chủ sở hữu trên bảng cân đối.',
            en: 'The market value of equity, for a listed company its market capitalization. Do not use the equity figure from the balance sheet.',
          },
        },
      ),
      numberVar('debt', { vi: 'Nợ vay (D)', en: 'Debt (D)' }, 'tỷ ₫', 400, {
        min: 0,
        max: 10_000_000,
        description: {
          vi: 'Tổng nợ vay ngắn hạn và dài hạn chịu lãi.',
          en: 'Total interest-bearing short-term and long-term debt.',
        },
      }),
      sliderVar(
        'costEquity',
        { vi: 'Chi phí vốn chủ (re)', en: 'Cost of equity (re)' },
        '%',
        13.1,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Suất sinh lợi cổ đông yêu cầu - thường lấy từ CAPM.',
            en: "Shareholders' required return - usually taken from CAPM.",
          },
        },
      ),
      sliderVar(
        'costDebt',
        { vi: 'Chi phí nợ vay (rd)', en: 'Cost of debt (rd)' },
        '%',
        9,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Lãi suất vay bình quân doanh nghiệp đang chịu.',
            en: 'The average borrowing rate the company currently pays.',
          },
        },
      ),
      sliderVar(
        'taxRate',
        { vi: 'Thuế suất thuế TNDN (t)', en: 'Corporate income tax rate (t)' },
        '%',
        20,
        0,
        100,
        0.5,
        {
          description: {
            vi: 'Thuế suất thu nhập doanh nghiệp bạn áp dụng, mặc định là mức phổ thông; lãi vay được khấu trừ thuế.',
            en: 'The corporate income tax rate you apply, defaulting to the standard rate; interest expense is tax-deductible.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Mỗi đồng vốn doanh nghiệp dùng có giá bao nhiêu, khi trộn vốn cổ đông đắt hơn với nợ vay rẻ hơn nhờ được khấu trừ thuế.',
        en: 'How much each unit of capital a company uses actually costs, blending more expensive equity with cheaper debt made cheaper still by the tax deduction.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đọc tin công ty sắp rót cả tiền vay lẫn tiền cổ đông vào dự án mới, và muốn biết dự án phải sinh lời tối thiểu bao nhiêu mỗi năm mới đủ bù cho cả hai bên.',
        en: "Use it when you read that a company is about to put both bank loans and shareholders' money into a new project, and want to know the minimum yearly return that project must earn to satisfy both its lenders and its shareholders.",
      },
      howToRead: {
        vi: 'So với mức sinh lời mỗi năm mà dự án hay công ty làm ra trên toàn bộ vốn đang dùng: mức ấy cao hơn con số này nghĩa là đủ trả công cho cả chủ nợ lẫn cổ đông mà còn dư, thấp hơn là chưa đủ bù chi phí vốn, dù sổ sách vẫn có thể báo lãi.',
        en: 'Compared with the yearly return the project or company earns on all the capital it uses: a return above this figure means it pays both lenders and shareholders what they ask and has some left over, and a return below it falls short of the cost of that capital, even if the books still show a profit.',
      },
      commonMistakes: {
        vi: 'Lấy giá trị sổ sách của vốn chủ thay vì vốn hoá thị trường, hoặc quên nhân chi phí nợ với (1 − thuế suất).',
        en: 'Using the book value of equity instead of market capitalization, or forgetting to multiply the cost of debt by (1 − tax rate).',
      },
    },
    /*
     * E là VỐN HOÁ, đúng như bảng ký hiệu, mô tả ô và "Sai lầm thường gặp" ở trên (16/10/2026). Ví dụ
     * từng nhập vốn chủ sổ sách 40.995,7 tỷ ₫ ngày 30/06/2026, tức mắc đúng lỗi chính trang này cảnh
     * báo; chủ dự án đọc thấy "vốn chủ" ở tiêu đề và "vốn chủ theo sổ sách" ở dòng Thay số là hai thứ
     * khác nhau. Vốn hoá lấy cùng số với ví dụ `ev` (giá phiên 11/09/2026 × số cổ phiếu 30/06/2026),
     * nợ vay vẫn là số 30/06/2026. Đổi E kéo theo WACC 9,36% → 10,87%, nên ví dụ
     * `gia-tri-noi-tai-fcff` (nhận WACC từ đây) và `bien-an-toan` (nhận giá trị nội tại từ DCF) đổi
     * theo trong cùng lượt.
     */
    example: {
      title: {
        vi: 'FPT: vốn hoá 124.631,5 tỷ ₫ phiên 11/09/2026, nợ vay 17.444 tỷ ngày 30/06/2026, Re 11,92%, Rd 4,2%, thuế 20%',
        en: 'FPT: market cap 124,631.5 billion ₫ at the 2026-09-11 close, debt 17,444 billion at 2026-06-30, Re 11.92%, Rd 4.2%, tax 20%',
      },
      inputs: { equity: 124_631.5, debt: 17_444, costEquity: 11.92, costDebt: 4.2, taxRate: 20 },
      expected: 10.869,
      note: {
        vi: 'So với chi phí vốn chủ 11,92% của FPT: WACC 10,87% chỉ thấp hơn 1,05 điểm phần trăm, vì tính theo vốn hoá thì nợ vay, dù lãi chỉ 4,2%, chỉ chiếm 12,28% nguồn vốn nên kéo xuống không nhiều. Vì vậy kết quả gần như đi theo chi phí vốn chủ, chi phí ấy tăng 1 điểm thì WACC tăng 0,88 điểm.',
        en: 'Compared with FPT’s cost of equity of 11.92%: a WACC of 10.87% is only 1.05 percentage points lower, because at market value debt, though it costs just 4.2%, is only 12.28% of total capital, so it pulls the figure down little. The result therefore largely tracks the cost of equity, and a 1 point rise there lifts WACC by 0.88 points.',
      },
      source: {
        vi: 'CafeF, báo cáo tài chính hợp nhất quý 2/2026 của FPT Corp (mã FPT); vốn hoá theo giá phiên 11/09/2026, chốt 15/09/2026.',
        en: 'CafeF, FPT Corp’s (ticker FPT) consolidated Q2 2026 financial statements; market cap at the 2026-09-11 close, locked in 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'ca thường: 60% vốn chủ, 40% nợ',
        inputs: { equity: 600, debt: 400, costEquity: 13.1, costDebt: 9, taxRate: 20 },
        expected: 10.74,
      },
      {
        name: 'toàn vốn chủ thì WACC đúng bằng chi phí vốn chủ',
        inputs: { equity: 100, debt: 0, costEquity: 13.1, costDebt: 9, taxRate: 20 },
        expected: 13.1,
      },
      {
        name: 'không có đồng vốn nào thì mẫu số E + D bằng 0',
        inputs: { equity: 0, debt: 0, costEquity: 13.1, costDebt: 9, taxRate: 20 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE, SOURCE_CFA],
    dependsOn: [
      { formulaId: 'capm', variableKey: 'costEquity' },
      { formulaId: 'von-hoa-thi-truong', variableKey: 'equity' },
    ],
  },
  calc: (v) => {
    const equity = v('equity');
    const debt = v('debt');
    const total = equity + debt;

    if (total === 0) {
      return fail(
        '%',
        atField(
          divideByZero(
            { vi: 'WACC', en: 'WACC' },
            { vi: 'tổng nguồn vốn E + D', en: 'total capital E + D' },
            {
              vi: 'Nhập vốn chủ sở hữu hoặc nợ vay lớn hơn 0.',
              en: 'Enter equity or debt greater than 0.',
            },
          ),
          'equity',
          {
            vi: 'Vốn hoá thị trường và Nợ vay không được cùng bằng 0.',
            en: 'Market capitalization and debt cannot both be 0.',
          },
        ),
      );
    }

    /* Hai ô đều không nhận số âm, nên nhánh này chỉ tới được khi số đi vòng qua miền nhập. */
    if (equity < 0 || debt < 0) {
      return fail(
        '%',
        atField(
          meaningless(
            {
              vi: 'Vốn chủ sở hữu hoặc nợ vay âm làm tỷ trọng vốn mất ý nghĩa.',
              en: 'Negative equity or debt makes the capital weights meaningless.',
            },
            {
              vi: 'Nhập cả hai cấu phần vốn từ 0 trở lên.',
              en: 'Enter both capital components as 0 or greater.',
            },
          ),
          equity < 0 ? 'equity' : 'debt',
          equity < 0
            ? {
                vi: 'Vốn hoá thị trường không được âm.',
                en: 'Market capitalization cannot be negative.',
              }
            : { vi: 'Nợ vay không được âm.', en: 'Debt cannot be negative.' },
        ),
      );
    }

    const equityPart = (equity / total) * v('costEquity');
    const debtPart = (debt / total) * v('costDebt') * (1 - v('taxRate') / 100);

    return ok(equityPart + debtPart, '%', { extras: { equityPart, debtPart } });
  },
};

/*
 * ── 5. FCFF từ EBIT ────────────────────────────────────────────────────────────────────
 */

export const FCFF: FormulaModule = {
  spec: {
    id: 'fcff',
    categoryId: 'valuation',
    name: { vi: 'FCFF - dòng tiền tự do của doanh nghiệp', en: 'FCFF - free cash flow to firm' },
    description: {
      vi: 'Tiền còn lại cho cả chủ nợ lẫn cổ đông sau thuế và sau khi tái đầu tư, tính từ EBIT.',
      en: 'The cash left for both creditors and shareholders after tax and reinvestment, computed from EBIT.',
    },
    latex: 'FCFF = EBIT \\, (1 - t) + Dep - CapEx - \\Delta NWC',
    expression: {
      vi: 'FCFF = EBIT × (1 − Thuế suất) + Khấu hao − Chi đầu tư − Tăng vốn lưu động ròng',
      en: 'FCFF = EBIT × (1 − Tax rate) + Depreciation and amortization − CapEx − Increase in net working capital',
    },
    substitutionDerived: { t: '{taxRate} ÷ 100' },
    substitution: '{ebit} × (1 − {t}) + {depreciation} − {capex} − {nwcChange}',
    symbols: [
      {
        latex: 'FCFF',
        meaning: {
          vi: 'dòng tiền tự do của doanh nghiệp trong kỳ, tỷ ₫',
          en: 'free cash flow to the firm for the period, billion ₫',
        },
      },
      {
        latex: 'EBIT',
        meaning: {
          vi: 'lợi nhuận trước lãi vay và thuế, tỷ ₫',
          en: 'earnings before interest and tax, billion ₫',
        },
      },
      {
        latex: 't',
        meaning: { vi: 'thuế suất thuế TNDN, %', en: 'corporate income tax rate, %' },
      },
      {
        latex: '(1 - t)',
        meaning: {
          vi: 'hệ số sau thuế, phần còn lại của mỗi đồng EBIT sau khi nộp thuế',
          en: 'after-tax factor, what is left of each unit of EBIT after tax',
        },
      },
      {
        latex: 'Dep',
        meaning: {
          vi: 'khấu hao trong kỳ, chi phí không bằng tiền nên cộng lại, tỷ ₫',
          en: 'depreciation and amortization for the period, non-cash expenses added back, billion ₫',
        },
      },
      {
        latex: 'CapEx',
        meaning: {
          vi: 'chi đầu tư tài sản cố định trong kỳ, tỷ ₫',
          en: 'capital expenditure for the period, billion ₫',
        },
      },
      {
        latex: '\\Delta NWC',
        meaning: {
          vi: 'tăng vốn lưu động ròng trong kỳ, tỷ ₫',
          en: 'increase in net working capital for the period, billion ₫',
        },
      },
      {
        latex: '\\Delta',
        meaning: {
          vi: 'mức thay đổi trong kỳ, cuối kỳ trừ đầu kỳ',
          en: 'change over the period, end minus start',
        },
      },
    ],
    /*
     * Bốn chặng đúng bằng bốn số hạng của công thức. `nwcChange` âm (vốn lưu động GIẢM, tức giải
     * phóng tiền) thì dấu `-1` biến nó thành cột cộng — đúng về toán và đúng về nghĩa, tiền quay
     * về doanh nghiệp thật.
     */
    breakdown: [
      { key: 'ebitAfterTax', sign: 1, shortLabel: { vi: 'EBIT sau thuế', en: 'After-tax EBIT' } },
      { key: 'depreciation', sign: 1, shortLabel: { vi: 'Khấu hao', en: 'D&A' } },
      { key: 'capex', sign: -1, shortLabel: { vi: 'Chi đầu tư', en: 'CapEx' } },
      { key: 'nwcChange', sign: -1, shortLabel: { vi: 'Tăng VLĐ ròng', en: 'Increase in net WC' } },
    ],
    chartType: 'waterfall',
    level: 'advanced',
    tags: ['fcff', 'dong tien tu do', 'ebit', 'dcf', 'free cash flow'],
    resultUnit: 'tỷ ₫',
    variables: [
      numberVar(
        'ebit',
        {
          vi: 'Lợi nhuận trước lãi vay và thuế (EBIT)',
          en: 'Earnings before interest and tax (EBIT)',
        },
        'tỷ ₫',
        500,
        {
          min: -1_000_000,
          max: 10_000_000,
          description: {
            vi: 'Lợi nhuận từ hoạt động kinh doanh, chưa trừ chi phí lãi vay và thuế.',
            en: 'Operating profit before deducting interest expense and tax.',
          },
        },
      ),
      sliderVar(
        'taxRate',
        { vi: 'Thuế suất thuế TNDN (t)', en: 'Corporate income tax rate (t)' },
        '%',
        20,
        0,
        100,
        0.5,
        {
          description: {
            vi: 'Thuế suất thu nhập doanh nghiệp bạn áp dụng, mặc định là mức phổ thông.',
            en: 'The corporate income tax rate you apply, defaulting to the standard rate.',
          },
        },
      ),
      numberVar(
        'depreciation',
        { vi: 'Khấu hao (Dep)', en: 'Depreciation and amortization (Dep)' },
        'tỷ ₫',
        120,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Chi phí không bằng tiền, cộng ngược lại vào dòng tiền.',
            en: 'A non-cash expense, added back into cash flow.',
          },
        },
      ),
      numberVar(
        'capex',
        { vi: 'Chi đầu tư tài sản cố định (CapEx)', en: 'Capital expenditure (CapEx)' },
        'tỷ ₫',
        180,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Tiền chi mua sắm, xây dựng tài sản cố định trong kỳ.',
            en: 'Cash spent purchasing or building fixed assets during the period.',
          },
        },
      ),
      numberVar(
        'nwcChange',
        { vi: 'Tăng vốn lưu động ròng (ΔNWC)', en: 'Increase in net working capital (ΔNWC)' },
        'tỷ ₫',
        40,
        {
          min: -1_000_000,
          max: 1_000_000,
          description: {
            vi: 'Âm nghĩa là vốn lưu động giảm, dòng tiền được cộng thêm.',
            en: 'Negative means working capital decreased, freeing up cash.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Số tiền doanh nghiệp thực sự tạo ra trong kỳ cho tất cả người góp vốn, sau khi đã nộp thuế, chi đầu tư vốn (CapEx) và bù thêm vốn lưu động.',
        en: 'The cash a company actually generates in the period for all capital providers, after paying tax, capital spending (CapEx) and funding extra working capital.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn thấy công ty báo lãi lớn và muốn biết sau khi nộp thuế, xây xưởng, mua máy, ôm thêm hàng tồn kho, thực sự còn dư bao nhiêu tiền cho cả chủ nợ lẫn cổ đông.',
        en: 'Use it when you see a company report a big profit and want to know how much cash is actually left for both its lenders and its shareholders after tax, new factories and machines, and money tied up in inventory.',
      },
      howToRead: {
        vi: 'So với lợi nhuận sau thuế cùng kỳ: ngang hoặc cao hơn nghĩa là lãi trên báo cáo đã thành tiền thật, thấp hơn hẳn là phần lớn lãi đã chi vào tài sản mới hoặc còn nằm trong hàng tồn kho, khoản khách nợ. Số âm nghĩa là kỳ này công ty chi nhiều hơn số tiền làm ra.',
        en: 'Compared with net profit after tax for the same period: about equal or higher means the reported profit has turned into real cash, and much lower means much of it went into new assets or is tied up in inventory and unpaid customer bills. A negative figure means the company spent more this period than it brought in.',
      },
      commonMistakes: {
        vi: 'Lấy lợi nhuận sau thuế thay cho EBIT × (1 − t), vì làm vậy đã trừ lãi vay một lần rồi lại chiết khấu bằng WACC vốn đã chứa chi phí nợ, thành trừ hai lần.',
        en: 'Using net income instead of EBIT × (1 − t), which already deducts interest once, and then discounting by WACC, which already includes the cost of debt, deducts it a second time.',
      },
    },
    example: {
      title: {
        vi: 'FPT năm 2025: EBIT 10.988,5 tỷ ₫, thuế 20%, khấu hao 2.795,9 tỷ, CapEx 5.097,9 tỷ, ΔNWC 1.249,1 tỷ',
        en: 'FPT in 2025: EBIT 10,988.5 billion ₫, tax 20%, depreciation and amortization 2,795.9 billion, CapEx 5,097.9 billion, ΔNWC 1,249.1 billion',
      },
      inputs: {
        ebit: 10_988.5,
        taxRate: 20,
        depreciation: 2_795.9,
        capex: 5_097.9,
        nwcChange: 1_249.1,
      },
      expected: 5_239.7,
      note: {
        vi: 'So với EBIT sau thuế năm 2025 của FPT là 8.790,8 tỷ ₫: dòng tiền tự do 5.239,7 tỷ ₫ bằng 59,60%, tức 40,40% số lãi ấy đã chi vào tài sản cố định mới và vốn lưu động. Riêng vốn lưu động tăng 1.249,1 tỷ ₫ đã lấy 14,21% số lãi ấy, khoản này không tăng thì dòng tiền tự do lên 6.488,8 tỷ ₫.',
        en: 'Compared with FPT’s 2025 after-tax EBIT of 8,790.8 billion ₫: free cash flow of 5,239.7 billion ₫ is 59.60% of it, so 40.40% of that profit went into new fixed assets and working capital. The 1,249.1 billion ₫ rise in working capital alone took 14.21% of that profit, and had it not grown, free cash flow would have been 6,488.8 billion ₫.',
      },
      source: {
        vi: 'StockAnalysis, báo cáo tài chính năm 2025 của FPT Corp (mã FPT): EBIT là dòng Operating Income, ΔNWC là dòng Change in Working Capital đảo dấu, đọc lại 30/11/2026.',
        en: 'StockAnalysis, FPT Corp’s (ticker FPT) 2025 financial statements: EBIT is the Operating Income row and ΔNWC is the Change in Working Capital row with its sign reversed, re-read on 2026-11-30.',
      },
    },
    tests: [
      {
        name: 'ca thường: 500 × 0,8 + 120 − 180 − 40',
        inputs: { ebit: 500, taxRate: 20, depreciation: 120, capex: 180, nwcChange: 40 },
        expected: 300,
      },
      {
        name: 'tái đầu tư đúng bằng khấu hao thì FCFF bằng EBIT sau thuế',
        inputs: { ebit: 200, taxRate: 20, depreciation: 50, capex: 50, nwcChange: 0 },
        expected: 160,
      },
      {
        name: 'EBIT âm thì phần thuế trong công thức mất ý nghĩa',
        inputs: { ebit: -100, taxRate: 20, depreciation: 120, capex: 180, nwcChange: 40 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        // Cùng bộ số trên nhưng thuế suất 0%: không còn khoản hoàn thuế ảo nào, nên phép tính
        // chạy bình thường — −100 + 120 − 180 − 40 = −200.
        name: 'EBIT âm ở thuế suất 0% vẫn tính được, vì không có lá chắn thuế để bịa',
        inputs: { ebit: -100, taxRate: 0, depreciation: 120, capex: 180, nwcChange: 40 },
        expected: -200,
      },
    ],
    source: [SOURCE_DAMODARAN_FCF, SOURCE_CORPORATE_FINANCE],
  },
  calc: (v) => {
    const ebit = v('ebit');

    /*
     * Chốt chặn hẹp lại đúng bằng lý do nó nêu: khoản hoàn thuế ảo CHỈ xuất hiện khi thuế suất
     * dương. Ở thuế suất 0% (giá trị hợp lệ của thanh trượt) số hạng EBIT × (1 − t) suy biến về
     * chính EBIT, và FCFF = EBIT + Khấu hao − CapEx − ΔVLĐ là định nghĩa chuẩn cho một năm lỗ —
     * Damodaran bỏ lá chắn thuế chứ không bỏ phép tính. Chặn rộng như trước là từ chối một ca
     * tính được, kèm một câu giải thích không đúng với bộ số người dùng đang nhập.
     */
    if (ebit < 0 && v('taxRate') > 0) {
      return fail(
        'tỷ ₫',
        atField(
          meaningless(
            {
              vi: 'EBIT âm làm khoản EBIT × (1 − thuế suất) hàm ý một khoản hoàn thuế không có thật, kết quả mất ý nghĩa.',
              en: 'Negative EBIT makes EBIT × (1 − tax rate) imply a tax refund that does not exist, so the result is meaningless.',
            },
            {
              vi: 'Dùng kỳ có EBIT dương, hoặc đặt Thuế suất thuế TNDN về 0% cho năm lỗ (không có lá chắn thuế).',
              en: 'Use a period with positive EBIT, or set the tax rate to 0% for a loss year (there is no tax shield).',
            },
          ),
          'ebit',
          /* Đúng điều kiện của nhánh: ở thuế suất 0% EBIT âm vẫn tính được (18/11/2026). */
          {
            vi: 'Lợi nhuận trước lãi vay và thuế không được âm khi Thuế suất thuế TNDN lớn hơn 0.',
            en: 'Earnings before interest and tax cannot be negative while the tax rate is above 0.',
          },
        ),
      );
    }

    const ebitAfterTax = ebit * (1 - v('taxRate') / 100);
    const value = ebitAfterTax + v('depreciation') - v('capex') - v('nwcChange');
    return ok(value, 'tỷ ₫', { extras: { ebitAfterTax } });
  },
};

/*
 * ── 6. FCFE từ FCFF ────────────────────────────────────────────────────────────────────
 */

export const FCFE: FormulaModule = {
  spec: {
    id: 'fcfe',
    categoryId: 'valuation',
    name: { vi: 'FCFE - dòng tiền tự do của cổ đông', en: 'FCFE - free cash flow to equity' },
    description: {
      vi: 'Tiền còn lại riêng cho cổ đông sau khi trả lãi vay sau thuế và điều chỉnh vay nợ ròng.',
      en: 'The cash left specifically for shareholders after paying after-tax interest and adjusting for net borrowing.',
    },
    latex: 'FCFE = FCFF - I \\, (1 - t) + \\Delta B',
    expression: {
      vi: 'FCFE = FCFF − Lãi vay sau thuế (Chi phí lãi vay × (1 − Thuế suất)) + Vay ròng mới',
      en: 'FCFE = FCFF − After-tax interest (Interest expense × (1 − Tax rate)) + Net borrowing',
    },
    /*
     * FCFE và FCFF KHÔNG ghi lại tên "dòng tiền tự do của …" (17/09/2026): hai dòng đứng sát nhau từng
     * ghi "dòng tiền tự do của cổ đông" và "dòng tiền tự do của doanh nghiệp", và chủ dự án khoanh cả
     * hai là "trùng nội dung". Công ty vốn là của cổ đông, nên hai cái tên đọc như một; chỗ khác nhau
     * thật là TRƯỚC hay SAU phần trả chủ nợ, nên bảng nói đúng điều đó. Tên đầy đủ vẫn ở tiêu đề trang
     * và nhãn ô FCFF.
     */
    substitutionDerived: { t: '{taxRate} ÷ 100' },
    substitution: '{fcff} − {interest} × (1 − {t}) + {netBorrowing}',
    symbols: [
      {
        latex: 'FCFE',
        meaning: {
          vi: 'phần dòng tiền dành riêng cho cổ đông, sau khi đã trả chủ nợ, tỷ ₫',
          en: 'cash flow left for shareholders alone, after creditors are paid, billion ₫',
        },
      },
      {
        latex: 'FCFF',
        meaning: {
          vi: 'dòng tiền kinh doanh sau thuế và tái đầu tư, chưa trả chủ nợ, tỷ ₫',
          en: 'cash flow after taxes and reinvestment, before creditors are paid, billion ₫',
        },
      },
      {
        latex: 'I',
        meaning: {
          vi: 'chi phí lãi vay trong kỳ, tỷ ₫',
          en: 'interest expense for the period, billion ₫',
        },
      },
      {
        latex: 't',
        meaning: { vi: 'thuế suất thuế TNDN, %', en: 'corporate income tax rate, %' },
      },
      {
        latex: '(1 - t)',
        meaning: {
          vi: 'hệ số sau thuế, chỉ phần lãi vay sau thuế mới bị trừ',
          en: 'after-tax factor, only the after-tax interest is subtracted',
        },
      },
      {
        latex: '\\Delta B',
        meaning: {
          vi: 'vay ròng mới, tiền vay thêm trừ nợ gốc đã trả trong kỳ, tỷ ₫',
          en: 'net borrowing, new debt minus principal repaid in the period, billion ₫',
        },
      },
      {
        latex: '\\Delta',
        meaning: {
          vi: 'mức thay đổi trong kỳ, cuối kỳ trừ đầu kỳ',
          en: 'change over the period, end minus start',
        },
      },
    ],
    chartType: 'waterfall',
    /*
     * Nhãn chặng 'Lãi vay sau thuế' phải khớp chữ với cụm trong `expression` phía trên — chủ dự
     * án báo hình bóc tách hiện một chặng mà khối Công thức và khối Số liệu không nhắc tới ở đâu
     * cả, chỉ có "(1 − Thuế suất)" ẩn trong công thức chứ không đặt tên cho chặng.
     */
    breakdown: [
      { key: 'fcff', sign: 1, shortLabel: { vi: 'FCFF', en: 'FCFF' } },
      {
        key: 'interestAfterTax',
        sign: -1,
        shortLabel: { vi: 'Lãi vay sau thuế', en: 'After-tax interest' },
      },
      { key: 'netBorrowing', sign: 1, shortLabel: { vi: 'Vay ròng mới', en: 'Net borrowing' } },
    ],
    level: 'advanced',
    tags: ['fcfe', 'dong tien tu do co dong', 'dcf', 'free cash flow to equity'],
    resultUnit: 'tỷ ₫',
    variables: [
      numberVar(
        'fcff',
        { vi: 'Dòng tiền tự do của doanh nghiệp (FCFF)', en: 'Free cash flow to firm (FCFF)' },
        'tỷ ₫',
        300,
        {
          min: -1_000_000,
          max: 10_000_000,
          description: {
            vi: 'Số liệu được nhập là kết quả của công thức FCFF, hoặc con số bạn đã có sẵn. Nhập số cả năm 12 tháng, không nhập số một quý hay nửa năm.',
            en: 'The figure you enter is the result of the FCFF formula, or a figure you already have. Enter the full 12 months, not a quarter or half a year.',
          },
        },
      ),
      numberVar('interest', { vi: 'Chi phí lãi vay (I)', en: 'Interest expense (I)' }, 'tỷ ₫', 60, {
        min: 0,
        max: 1_000_000,
        description: {
          vi: 'Tiền lãi phải trả cho chủ nợ trong kỳ.',
          en: 'Interest owed to creditors during the period.',
        },
      }),
      sliderVar(
        'taxRate',
        { vi: 'Thuế suất thuế TNDN (t)', en: 'Corporate income tax rate (t)' },
        '%',
        20,
        0,
        100,
        0.5,
        {
          description: {
            vi: 'Lãi vay được khấu trừ thuế nên chỉ trừ phần sau thuế.',
            en: 'Interest is tax-deductible, so only the after-tax portion is subtracted.',
          },
        },
      ),
      numberVar('netBorrowing', { vi: 'Vay ròng mới (ΔB)', en: 'Net borrowing (ΔB)' }, 'tỷ ₫', 30, {
        min: -1_000_000,
        max: 1_000_000,
        description: {
          vi: 'Tiền vay mới trừ nợ gốc đã trả trong kỳ; âm nghĩa là trả nợ nhiều hơn vay.',
          en: 'New borrowing minus principal repaid during the period; negative means repayments exceeded new borrowing.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Phần tiền cuối cùng thuộc về cổ đông sau khi chủ nợ đã nhận lãi và các khoản vay được vay thêm hay trả bớt.',
        en: 'The cash ultimately belonging to shareholders after creditors have received their interest and debt has been raised or repaid.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn cầm cổ phiếu một công ty có vay ngân hàng và muốn biết sau khi trả lãi, vay thêm hay trả bớt nợ, còn bao nhiêu tiền thật thuộc về cổ đông như bạn.',
        en: 'Use it when you own shares in a company that borrows from banks and want to know how much real cash is left for shareholders like you after it pays interest and takes on or repays debt.',
      },
      howToRead: {
        vi: 'So với tổng cổ tức tiền mặt đã chi cùng kỳ: cao hơn nghĩa là tiền còn lại cho cổ đông đủ trả cổ tức ấy mà còn dư, thấp hơn là phần cổ tức vượt ra đang lấy từ tiền để dành. Số âm nghĩa là kỳ này không còn đồng nào cho cổ đông, phải bù bằng tiền đang có.',
        en: 'Compared with total cash dividends paid in the same period: higher means the cash left for shareholders covers those dividends with some to spare, and lower means the excess dividend is coming out of savings. A negative figure means nothing is left for shareholders this period and the gap is covered from cash on hand.',
      },
      commonMistakes: {
        vi: 'Chiết khấu FCFE bằng WACC, trong khi FCFE là dòng tiền của riêng cổ đông nên phải chiết khấu bằng chi phí vốn chủ.',
        en: 'Discounting FCFE with WACC, when FCFE is a cash flow belonging solely to shareholders and so must be discounted with the cost of equity.',
      },
    },
    example: {
      title: {
        vi: 'FPT năm 2025: FCFF 5.239,7 tỷ ₫, lãi vay 809,8 tỷ, thuế 20%, vay ròng thêm 6.256,7 tỷ',
        en: 'FPT in 2025: FCFF 5,239.7 billion ₫, interest 809.8 billion, tax 20%, net borrowing 6,256.7 billion',
      },
      inputs: { fcff: 5_239.7, interest: 809.8, taxRate: 20, netBorrowing: 6_256.7 },
      expected: 10_848.56,
      note: {
        vi: 'So với dòng tiền tự do của doanh nghiệp 5.239,7 tỷ ₫: dòng tiền còn lại cho cổ đông FPT năm 2025 là 10.848,56 tỷ ₫, gấp 2,07 lần, vì được cộng thêm 6.256,7 tỷ ₫ vay ròng mới. Nếu vay ròng bằng 0 thì chỉ còn 4.591,86 tỷ ₫, nên 57,67% con số này là tiền đi vay chứ không do kinh doanh làm ra.',
        en: 'Compared with the 5,239.7 billion ₫ of free cash flow to the firm: the cash left for FPT shareholders in 2025 is 10,848.56 billion ₫, 2.07 times as much, because 6,256.7 billion ₫ of net borrowing is added on top. With net borrowing at zero only 4,591.86 billion ₫ would remain, so 57.67% of this figure is borrowed money rather than cash the business earned.',
      },
      source: {
        vi: 'StockAnalysis, bảng cân đối kế toán và kết quả kinh doanh 2024–2025 của FPT Corp (mã FPT), chốt 15/09/2026.',
        en: 'StockAnalysis, FPT Corp’s (ticker FPT) 2024–2025 balance sheet and income statement, locked in 2026-09-15.',
      },
    },
    tests: [
      {
        name: 'ca thường: 300 − 48 + 30',
        inputs: { fcff: 300, interest: 60, taxRate: 20, netBorrowing: 30 },
        expected: 282,
      },
      {
        name: 'kỳ trả bớt nợ thì vay ròng âm kéo FCFE xuống',
        inputs: { fcff: 300, interest: 60, taxRate: 20, netBorrowing: -50 },
        expected: 202,
      },
      {
        name: 'chi phí lãi vay âm không có ý nghĩa',
        inputs: { fcff: 300, interest: -10, taxRate: 20, netBorrowing: 30 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_DAMODARAN_FCF, SOURCE_CORPORATE_FINANCE],
    dependsOn: [{ formulaId: 'fcff', variableKey: 'fcff' }],
  },
  calc: (v) => {
    const interest = v('interest');

    if (interest < 0) {
      return fail(
        'tỷ ₫',
        atField(
          meaningless(
            {
              vi: 'Chi phí lãi vay âm không có ý nghĩa - doanh nghiệp không được chủ nợ trả lãi.',
              en: 'A negative interest expense makes no sense - a company is not paid interest by its creditors.',
            },
            {
              vi: 'Nhập chi phí lãi vay từ 0 trở lên; thu nhập lãi ghi ở dòng khác của báo cáo.',
              en: 'Enter interest expense as 0 or greater; interest income is recorded on a different line of the statement.',
            },
          ),
          'interest',
          { vi: 'Chi phí lãi vay không được âm.', en: 'Interest expense cannot be negative.' },
        ),
      );
    }

    const interestAfterTax = interest * (1 - v('taxRate') / 100);
    return ok(v('fcff') - interestAfterTax + v('netBorrowing'), 'tỷ ₫', {
      extras: { interestAfterTax },
    });
  },
};

/*
 * ── 7. Giá trị nội tại từ FCFF ─────────────────────────────────────────────────────────
 *
 * Mắt xích khép nhánh FCFF của chuỗi định giá (gói 5.2.3). Trước khi có nó, `wacc`, `fcff` và
 * `fcfe` là ba công thức KHÔNG AI tiêu thụ kết quả — chuỗi có đầu mà không có chỗ đi tới.
 *
 * Ba phép nối tiếp nhau, và chỗ dễ sai nhất là phép thứ ba:
 *   EV = FCFF × (1 + g) ÷ (WACC − g)   → tỷ ₫  (Gordon áp lên dòng tiền doanh nghiệp)
 *   Vốn chủ = EV − Nợ vay ròng          → tỷ ₫
 *   Giá trị nội tại = Vốn chủ ÷ Số CP   → ₫/CP, nhân 1.000 vì tỷ ÷ triệu
 *
 * Hệ số 1.000 ấy đúng theo tiền lệ của `ncav-tren-co-phieu`: `tỷ ₫ ÷ triệu CP` ra `nghìn ₫/CP`.
 * Quên nó là sai đúng ba chữ số mà con số vẫn trông hợp lý.
 *
 * **Cố ý KHÔNG khai cạnh sang `bien-an-toan`**, dù ô "Giá trị nội tại ước tính" bên đó nhận đúng
 * đơn vị này. Ô ấy đã nhận từ mô hình Gordon; thêm nguồn thứ hai thì `runChain()` xử được (nó ưu
 * tiên nguồn đầu tiên cấp được số), nhưng trên màn hình người dùng chỉ thấy MỘT nhãn nguồn và
 * không có cách nào chọn nguồn kia — tức bày ra một lựa chọn không bấm được. Chọn nguồn nào là
 * việc của người định giá, và cho tới khi giao diện hỏi được câu đó thì ô kia để nhập tay.
 */

export const GIA_TRI_NOI_TAI_FCFF: FormulaModule = {
  spec: {
    id: 'gia-tri-noi-tai-fcff',
    categoryId: 'valuation',
    name: { vi: 'Giá trị nội tại từ FCFF (DCF)', en: 'Intrinsic value from FCFF (DCF)' },
    description: {
      vi: 'Chiết khấu dòng tiền tự do của doanh nghiệp bằng WACC, trừ nợ ròng, chia cho số cổ phiếu.',
      en: "Discounting the firm's free cash flow by WACC, subtracting net debt, and dividing by the share count.",
    },
    latex:
      '\\begin{array}{l} V_0 = \\frac{\\dfrac{FCFF \\, (1+g)}{WACC - g} - D_{\\text{ròng}}}{\\text{Số CP}} \\times 1000 \\\\ D_{\\text{ròng}} = D - \\text{Tiền và các khoản tương đương tiền} - \\text{Đầu tư tài chính ngắn hạn} \\end{array}',
    expression: {
      vi: 'Giá trị nội tại = (FCFF × (1 + g) ÷ (WACC − g) − Nợ vay ròng) ÷ Số cổ phiếu lưu hành × 1.000\nNợ vay ròng = Nợ vay chịu lãi − Tiền và các khoản tương đương tiền − Đầu tư tài chính ngắn hạn',
      en: 'Intrinsic value = (FCFF × (1 + g) ÷ (WACC − g) − Net debt) ÷ Shares outstanding × 1,000\nNet debt = Interest-bearing debt − Cash and cash equivalents − Short-term financial investments',
    },
    substitutionDerived: { g: '{growth} ÷ 100', w: '{wacc} ÷ 100' },
    substitution:
      '({fcff} × (1 + {g}) ÷ ({w} − {g}) − ({debt} − {cash} − {shortInvest})) ÷ {shares} × 1000',
    symbols: [
      {
        latex: 'V_0',
        meaning: {
          vi: 'giá trị nội tại của mỗi cổ phiếu ở hôm nay, ₫',
          en: 'intrinsic value per share today, ₫',
        },
      },
      {
        latex: 'FCFF',
        meaning: {
          vi: 'dòng tiền tự do của doanh nghiệp năm gần nhất, đủ 12 tháng, tỷ ₫',
          en: 'free cash flow to the firm for the latest full 12 months, billion ₫',
        },
      },
      {
        latex: 'g',
        meaning: { vi: 'tăng trưởng FCFF dài hạn, %/năm', en: 'long-term FCFF growth, %/year' },
      },
      {
        latex: 'WACC',
        meaning: {
          vi: 'chi phí vốn bình quân, dùng làm suất chiết khấu, %/năm',
          en: 'weighted average cost of capital, used as the discount rate, %/year',
        },
      },
      {
        latex: '\\dfrac{FCFF \\, (1+g)}{WACC - g}',
        meaning: {
          vi: 'giá trị doanh nghiệp, toàn bộ dòng tiền tương lai quy về hôm nay, tỷ ₫',
          en: 'enterprise value, all future cash flow brought back to today, billion ₫',
        },
      },
      {
        latex: 'D_{\\text{ròng}}',
        meaning: {
          vi: 'nợ vay ròng, bằng nợ vay chịu lãi trừ tiền và trừ đầu tư ngắn hạn, tỷ ₫',
          en: 'net debt, interest-bearing debt minus cash and minus short-term investments, billion ₫',
        },
      },
      {
        latex: 'D',
        meaning: {
          vi: 'nợ vay chịu lãi, các khoản đang vay phải trả lãi, ngắn và dài hạn, tỷ ₫',
          en: 'interest-bearing debt, borrowings that carry interest, short and long term, billion ₫',
        },
      },
      {
        latex: '\\text{Tiền và các khoản tương đương tiền}',
        meaning: {
          vi: 'tiền mặt và tiền gửi ngân hàng rút ra dùng ngay hoặc trong vòng ba tháng, tỷ ₫',
          en: 'cash and bank deposits that can be withdrawn at once or within three months, billion ₫',
        },
      },
      {
        latex: '\\text{Đầu tư tài chính ngắn hạn}',
        meaning: {
          vi: 'tiền gửi kỳ hạn trên ba tháng tới một năm, trái phiếu và chứng khoán ngắn hạn, tỷ ₫',
          en: 'term deposits over three months up to a year, bonds and short-term securities, billion ₫',
        },
      },
      {
        latex: '\\text{Số CP}',
        meaning: { vi: 'số cổ phiếu lưu hành, triệu CP', en: 'shares outstanding, millions' },
      },
      {
        latex: '1000',
        meaning: {
          vi: 'đổi tỷ ₫ chia triệu CP thành ₫ trên mỗi cổ phiếu',
          en: 'converts billion ₫ per million shares into ₫ per share',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'advanced',
    tags: ['dcf', 'gia tri noi tai', 'chiet khau dong tien', 'fcff', 'intrinsic value'],
    resultUnit: '₫',
    variables: [
      numberVar(
        'fcff',
        { vi: 'Dòng tiền tự do của doanh nghiệp (FCFF)', en: 'Free cash flow to firm (FCFF)' },
        'tỷ ₫',
        300,
        {
          min: -1_000_000,
          max: 10_000_000,
          description: {
            vi: 'Số liệu được nhập là kết quả của công thức FCFF, hoặc con số bạn đã có sẵn. Nhập số cả năm 12 tháng, không nhập số một quý hay nửa năm.',
            en: 'The figure you enter is the result of the FCFF formula, or a figure you already have. Enter the full 12 months, not a quarter or half a year.',
          },
        },
      ),
      sliderVar(
        'growth',
        { vi: 'Tăng trưởng FCFF dài hạn (g)', en: 'Long-term FCFF growth (g)' },
        '%',
        4,
        -100,
        50,
        0.1,
        {
          description: {
            vi: 'Tốc độ tăng dòng tiền đều mãi mãi, không nên vượt tăng trưởng GDP dài hạn.',
            en: 'The rate at which cash flow grows steadily forever, which should not exceed long-term GDP growth.',
          },
        },
      ),
      sliderVar(
        'wacc',
        { vi: 'Chi phí vốn bình quân (WACC)', en: 'Weighted average cost of capital (WACC)' },
        '%',
        10.7,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Suất chiết khấu cho dòng tiền của cả doanh nghiệp - thường lấy từ WACC.',
            en: "The discount rate for the whole firm's cash flow - usually taken from the WACC formula.",
          },
        },
      ),
      /*
       * Hai ô thay cho một ô "Nợ vay ròng" (13/11/2026). Chủ dự án chỉ vào "nợ vay − tiền mặt" trên
       * bảng ký hiệu: _"nợ vay ví dụ là 10000000 thì tiền mặt là con số cụ thể nào?"_. Một ô duy nhất
       * bắt người dùng tự lấy nợ vay, tự lấy tiền, tự trừ ở NGOÀI rồi gõ hiệu, mà trang không có chỗ nào
       * cho hai con số ấy. Nay hai số vào thẳng đây và `calc` tự trừ; hình vẽ cả hai vế.
       */
      numberVar(
        'debt',
        { vi: 'Nợ vay chịu lãi (D)', en: 'Interest-bearing debt (D)' },
        'tỷ ₫',
        400,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Tổng các khoản công ty đang vay và phải trả lãi, cả ngắn hạn lẫn dài hạn (vay ngân hàng, trái phiếu đã phát hành), tính bằng tỷ đồng. Không tính tiền còn nợ nhà cung cấp.',
            en: 'All the borrowings the company is paying interest on, short-term and long-term (bank loans, bonds it has issued), in billion ₫. Do not include amounts owed to suppliers.',
          },
        },
      ),
      numberVar(
        'cash',
        {
          vi: 'Tiền và các khoản tương đương tiền',
          en: 'Cash and cash equivalents',
        },
        'tỷ ₫',
        60,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Lấy đúng dòng "Tiền và các khoản tương đương tiền" trong bảng cân đối kế toán (mã số 110), tính bằng tỷ đồng: tiền mặt, tiền gửi ngân hàng không kỳ hạn và tiền gửi kỳ hạn tới ba tháng. Bị trừ khỏi nợ vay chịu lãi để ra nợ vay ròng.',
            en: 'Take the “Tiền và các khoản tương đương tiền” (cash and cash equivalents) line of the balance sheet (code 110), in billion ₫: cash on hand, demand deposits and term deposits of up to three months. It is subtracted from the debt to give net debt.',
          },
        },
      ),
      numberVar(
        'shortInvest',
        {
          vi: 'Đầu tư tài chính ngắn hạn',
          en: 'Short-term financial investments',
        },
        'tỷ ₫',
        40,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Lấy đúng dòng "Đầu tư tài chính ngắn hạn" trong bảng cân đối kế toán (mã số 120), tính bằng tỷ đồng: tiền gửi kỳ hạn trên ba tháng tới một năm, trái phiếu và chứng khoán nắm giữ ngắn hạn. Cũng bị trừ khỏi nợ vay chịu lãi.',
            en: 'Take the “Đầu tư tài chính ngắn hạn” (short-term financial investments) line of the balance sheet (code 120), in billion ₫: term deposits over three months up to a year, bonds and short-term securities. It is also subtracted from the debt.',
          },
        },
      ),
      numberVar(
        'shares',
        { vi: 'Số cổ phiếu lưu hành', en: 'Shares outstanding' },
        'triệu CP',
        118,
        {
          min: 0,
          max: 100_000,
          description: {
            vi: 'Số cổ phiếu đang lưu hành, tính bằng triệu.',
            en: 'The number of shares outstanding, in millions.',
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Toàn bộ dòng tiền doanh nghiệp tạo ra trong tương lai, quy về hôm nay, trả nợ xong rồi chia đều cho từng cổ phiếu.',
        en: 'All the cash a company will generate in the future, brought back to today, with debt paid off and the remainder split evenly across shares.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn nhắm một công ty làm ra tiền đều đặn nhưng chia cổ tức ít, và muốn tự ước mỗi cổ phiếu đáng giá bao nhiêu từ dòng tiền của cả công ty sau khi trừ nợ vay.',
        en: "Use it when you are eyeing a company that generates cash steadily but pays small dividends, and want to estimate for yourself what each share is worth from the whole company's cash flow after its debt.",
      },
      howToRead: {
        vi: 'So với giá thị trường hiện tại của mã: giá trị nội tại cao hơn nghĩa là với dòng tiền và các giả định bạn nhập, mỗi cổ phiếu đáng hơn giá đang bán, thấp hơn là thị trường đang trả nhiều hơn mức dòng tiền ấy biện minh được.',
        en: "Compared with the stock's current market price: a higher intrinsic value means that, on the cash flow and assumptions you entered, each share is worth more than it is selling for, and a lower one means the market is paying more than that cash flow can justify.",
      },
      commonMistakes: {
        vi: 'Chọn g gần bằng WACC làm giá trị phồng lên vô lý; và quên trừ nợ vay ròng - đó là phần thuộc về chủ nợ, không phải cổ đông.',
        en: 'Picking a g close to WACC inflates the value absurdly; and forgetting to subtract net debt - that portion belongs to creditors, not shareholders.',
      },
    },
    example: {
      title: {
        vi: 'FPT: FCFF 5.239,7 tỷ ₫, tăng 5%/năm, WACC 10,87%, nợ vay 17.444 tỷ, tiền 9.065,5 tỷ, đầu tư ngắn hạn 19.906,1 tỷ, 1.714,33 triệu CP',
        en: 'FPT: FCFF 5,239.7 billion ₫, growing 5%/year, WACC 10.87%, debt 17,444 billion, cash 9,065.5 billion, short-term investments 19,906.1 billion, 1,714.33 million shares',
      },
      // WACC là kết quả ví dụ của `wacc` (10,869%) làm tròn như màn hiện; từng là 9,37 khi ví dụ ấy
      // còn tính vốn chủ theo sổ sách (16/10/2026, xem ghi chú ở ví dụ `wacc`).
      inputs: {
        fcff: 5_239.7,
        growth: 5,
        wacc: 10.87,
        debt: 17_444,
        cash: 9_065.5,
        shortInvest: 19_906.1,
        shares: 1_714.33,
      },
      expected: 61_396.04,
      note: {
        vi: 'So với thị giá FPT phiên 11/09/2026 là 72.700 ₫: giá trị nội tại 61.396,04 ₫ thấp hơn 15,55%, tức theo các giả định này, mỗi cổ phiếu đáng ít hơn giá đang bán. Con số rất nhạy với giả định dòng tiền tăng đều 5%/năm, hạ còn 4% thì chỉ 52.993,1 ₫, nâng lên 6% thì 73.249,88 ₫, cao hơn thị giá 0,76%.',
        en: 'Compared with FPT’s market price of 72,700 ₫ on the 2026-09-11 session: the intrinsic value of 61,396.04 ₫ is 15.55% lower, so on these assumptions each share is worth less than it trades for. The figure is very sensitive to the assumed steady 5%/year growth in cash flow, dropping to only 52,993.1 ₫ at 4% and reaching 73,249.88 ₫ at 6%, which is 0.76% above the market price.',
      },
      source: {
        vi: 'CafeF, bảng cân đối kế toán ngày 30/06/2026 của FPT Corp (mã FPT), chốt 15/09/2026.',
        en: 'CafeF, FPT Corp’s (ticker FPT) balance sheet at 2026-06-30, locked in 2026-09-15.',
      },
    },
    tests: [
      {
        // Tính độc lập dạng đóng: 300 × 1,04 ÷ 0,067 = 4.656,7164 tỷ; − 300 = 4.356,7164;
        // ÷ 118 × 1.000 = 36.921,3256 ₫.
        name: 'ca thường: FCFF 300, g 4%, WACC 10,7%, nợ vay 400, tiền 60, đầu tư ngắn hạn 40 (nợ ròng 300), 118 triệu CP',
        inputs: {
          fcff: 300,
          growth: 4,
          wacc: 10.7,
          debt: 400,
          cash: 60,
          shortInvest: 40,
          shares: 118,
        },
        expected: 36_921.33,
        tolerance: 1,
      },
      {
        name: 'tiền cộng đầu tư ngắn hạn bằng đúng nợ vay thì nợ ròng bằng 0 và toàn bộ giá trị doanh nghiệp thuộc về cổ đông',
        inputs: {
          fcff: 300,
          growth: 4,
          wacc: 10.7,
          debt: 100,
          cash: 60,
          shortInvest: 40,
          shares: 118,
        },
        expected: 39_463.7,
        tolerance: 1,
      },
      {
        name: 'WACC đúng bằng g thì mẫu số WACC − g bằng 0',
        inputs: {
          fcff: 300,
          growth: 4,
          wacc: 4,
          debt: 400,
          cash: 60,
          shortInvest: 40,
          shares: 118,
        },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'WACC nhỏ hơn g thì giá trị âm vô nghĩa, không phải chia cho 0',
        inputs: {
          fcff: 300,
          growth: 6,
          wacc: 4,
          debt: 400,
          cash: 60,
          shortInvest: 40,
          shares: 118,
        },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'số cổ phiếu bằng 0 thì chia cho 0',
        inputs: {
          fcff: 300,
          growth: 4,
          wacc: 10.7,
          debt: 400,
          cash: 60,
          shortInvest: 40,
          shares: 0,
        },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'FCFF âm thì mô hình tăng trưởng đều mất ý nghĩa',
        inputs: {
          fcff: -100,
          growth: 4,
          wacc: 10.7,
          debt: 400,
          cash: 60,
          shortInvest: 40,
          shares: 118,
        },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
      {
        name: 'nợ vay trừ tiền vượt cả giá trị doanh nghiệp thì phần cổ đông âm',
        inputs: {
          fcff: 300,
          growth: 4,
          wacc: 10.7,
          debt: 6_000,
          cash: 0,
          shortInvest: 0,
          shares: 118,
        },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_DAMODARAN_FCF, SOURCE_CORPORATE_FINANCE],
    /*
     * Hai cạnh, hai biến khác nhau — không phải hai nguồn cho cùng một ô. Đơn vị khớp cả hai đầu:
     * `fcff` ra 'tỷ ₫', `wacc` ra '%'; ca kiểm đơn vị ở `formulas.test.ts` gác điều đó.
     */
    dependsOn: [
      { formulaId: 'fcff', variableKey: 'fcff' },
      { formulaId: 'wacc', variableKey: 'wacc' },
    ],
  },
  calc: (v) => {
    const fcff = v('fcff');
    const growth = v('growth');
    const wacc = v('wacc');
    const shares = v('shares');
    /* Câu dưới ô WACC (18/11/2026), chung cho hai nhánh WACC = g và WACC < g. */
    const waccPhaiLonHonG = {
      vi: 'Chi phí vốn bình quân phải lớn hơn Tăng trưởng FCFF dài hạn.',
      en: 'Weighted average cost of capital must be greater than long-term FCFF growth.',
    };

    if (shares <= 0) {
      return fail(
        '₫',
        atField(
          divideByZero(
            { vi: 'giá trị nội tại', en: 'intrinsic value' },
            { vi: 'Số cổ phiếu lưu hành', en: 'shares outstanding' },
            {
              vi: 'Nhập số cổ phiếu đang lưu hành lớn hơn 0.',
              en: 'Enter a share count greater than 0.',
            },
          ),
          'shares',
          {
            vi: 'Số cổ phiếu lưu hành lớn hơn 0.',
            en: 'Shares outstanding must be greater than 0.',
          },
        ),
      );
    }

    if (fcff <= 0) {
      return fail(
        '₫',
        atField(
          meaningless(
            {
              vi: 'FCFF bằng 0 hoặc âm thì mô hình tăng trưởng đều cho ra giá trị doanh nghiệp bằng 0 hoặc âm - không còn gì để chia cho cổ đông, nên cách này không định giá được.',
              en: 'A zero or negative FCFF makes the steady-growth model produce a negative enterprise value - this method cannot value the company.',
            },
            {
              vi: 'Dùng kỳ có dòng tiền dương, hoặc ước tính FCFF bình thường hoá của vài năm gần nhất.',
              en: 'Use a period with positive cash flow, or estimate a normalized FCFF from recent years.',
            },
          ),
          'fcff',
          {
            vi: 'Dòng tiền tự do của doanh nghiệp lớn hơn 0.',
            en: 'Free cash flow to firm must be greater than 0.',
          },
        ),
      );
    }

    if (wacc === growth) {
      return fail(
        '₫',
        atField(
          divideByZero(
            { vi: 'giá trị doanh nghiệp', en: 'enterprise value' },
            { vi: 'hiệu WACC − g', en: 'the WACC − g spread' },
            {
              vi: 'Nhập WACC lớn hơn tăng trưởng dài hạn g.',
              en: 'Enter a WACC greater than the long-term growth rate g.',
            },
          ),
          'wacc',
          waccPhaiLonHonG,
        ),
      );
    }

    if (wacc < growth) {
      return fail(
        '₫',
        atField(
          meaningless(
            {
              vi: 'Mô hình chỉ dùng được khi WACC lớn hơn tăng trưởng g; nếu g vượt WACC, giá trị ra âm vô nghĩa.',
              en: 'The model only works when WACC is greater than the growth rate g; if g exceeds WACC, the value comes out negative and meaningless.',
            },
            {
              vi: 'Giảm g về mức bền vững dài hạn (thường không vượt tăng trưởng GDP) hoặc xem lại WACC.',
              en: 'Lower g to a sustainable long-term level (usually not above GDP growth) or review WACC.',
            },
          ),
          'wacc',
          waccPhaiLonHonG,
        ),
      );
    }

    const enterpriseValue = (fcff * (1 + growth / 100)) / ((wacc - growth) / 100);
    // Nợ vay ròng = nợ vay chịu lãi trừ số tiền công ty đang có; âm khi tiền nhiều hơn nợ.
    const netDebt = v('debt') - v('cash') - v('shortInvest');
    const equityValue = enterpriseValue - netDebt;

    if (equityValue <= 0) {
      return fail(
        '₫',
        meaningless(
          {
            vi: 'Nợ vay trừ số tiền công ty đang có (nợ vay ròng) lớn hơn cả giá trị doanh nghiệp, nên phần còn lại cho cổ đông là số âm.',
            en: 'Debt minus the cash the company holds (net debt) exceeds the enterprise value itself, so the remainder for shareholders is negative.',
          },
          {
            vi: 'Kiểm tra lại nợ vay và số tiền công ty đang có, hoặc xem lại giả định tăng trưởng và WACC.',
            en: 'Double-check the debt and the cash the company holds, or review the growth and WACC assumptions.',
          },
        ),
      );
    }

    // tỷ ₫ chia cho triệu CP ra nghìn ₫ mỗi cổ phiếu — nhân 1.000 để về đơn vị đồng.
    return ok((equityValue / shares) * 1_000, '₫', {
      extras: { enterpriseValue, equityValue },
    });
  },
};

/*
 * ── 8. Giá trị hiện tại (PV) ───────────────────────────────────────────────────────────
 */

export const GIA_TRI_HIEN_TAI: FormulaModule = {
  spec: {
    id: 'gia-tri-hien-tai',
    categoryId: 'valuation',
    name: { vi: 'Giá trị hiện tại (PV)', en: 'Present value (PV)' },
    description: {
      vi: 'Một khoản tiền trong tương lai đáng giá bao nhiêu ở hôm nay.',
      en: 'How much a future sum of money is worth today.',
    },
    latex: 'PV = \\frac{FV}{(1 + r)^n}',
    expression: {
      vi: 'Giá trị hiện tại = Số tiền tương lai ÷ (1 + Tỷ lệ chiết khấu)^Số năm',
      en: 'Present value = Future amount ÷ (1 + Discount rate)^Years',
    },
    substitutionDerived: { r: '{rate} ÷ 100' },
    substitution: '{futureValue} ÷ (1 + {r})^{years}',
    symbols: [
      {
        latex: 'PV',
        meaning: {
          vi: 'giá trị hiện tại, số tiền hôm nay tương đương khoản tương lai, ₫',
          en: 'present value, the amount today equivalent to the future sum, ₫',
        },
      },
      {
        latex: 'FV',
        meaning: {
          vi: 'số tiền sẽ nhận trong tương lai, ₫',
          en: 'amount to be received in the future, ₫',
        },
      },
      { latex: 'r', meaning: { vi: 'tỷ lệ chiết khấu, %/năm', en: 'discount rate, % per year' } },
      {
        latex: 'n',
        meaning: {
          vi: 'số năm từ hôm nay tới lúc nhận tiền',
          en: 'number of years from today until the money is received',
        },
      },
      {
        latex: '(1 + r)^n',
        meaning: {
          vi: 'hệ số lãi kép sau n năm, lần',
          en: 'compounding factor after n years, times',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['pv', 'gia tri hien tai', 'chiet khau', 'present value'],
    /*
     * Hình tròn của số tiền tương lai: giá trị hiện tại và phần sinh lợi phải có để từ PV lớn lên FV
     * (22/10/2026). Hai phần đều do `calc` trả, vì PV là kết quả chứ không phải một ô nhập.
     */
    composition: {
      title: { vi: 'Cơ cấu số tiền tương lai', en: 'Future amount breakdown' },
      /* Nhãn ngắn 26/10/2026: dài hơn 19 ký tự là bị cắt trên hình thanh ngang. */
      total: { vi: 'Số tiền tương lai', en: 'Future amount (FV)' },
      unit: '₫',
      parts: [
        { key: 'presentValue', label: { vi: 'Giá trị hiện tại', en: 'Present value (PV)' } },
        { key: 'returnEarned', label: { vi: 'Phần sinh lợi', en: 'Return earned' } },
      ],
    },
    resultUnit: '₫',
    variables: [
      numberVar(
        'futureValue',
        { vi: 'Số tiền trong tương lai (FV)', en: 'Future amount (FV)' },
        '₫',
        1_000_000_000,
        {
          min: 0,
          max: 1_000_000_000_000,
          description: {
            vi: 'Khoản tiền sẽ nhận được vào cuối kỳ.',
            en: 'The amount to be received at the end of the period.',
          },
        },
      ),
      sliderVar(
        'rate',
        { vi: 'Tỷ lệ chiết khấu / năm (r)', en: 'Discount rate / year (r)' },
        '%',
        8,
        0,
        100,
        0.1,
        {
          description: {
            vi: 'Mức sinh lợi lẽ ra kiếm được nếu có tiền ngay hôm nay.',
            en: 'The return that could otherwise be earned if the money were available today.',
          },
        },
      ),
      sliderVar('years', { vi: 'Số năm (n)', en: 'Years (n)' }, 'năm', 10, 1, 100, 1, {
        integer: true,
        description: {
          vi: 'Khoảng cách từ hôm nay tới lúc nhận tiền.',
          en: 'The time from today until the money is received.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Tiền nhận sau mới rẻ hơn tiền nhận ngay, vì tiền có ngay còn sinh lợi được - PV quy mọi khoản tương lai về cùng thước đo hôm nay.',
        en: 'Money received later is worth less than money received now, because money in hand can earn a return - PV converts every future amount to the same measuring stick, today.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn sẽ nhận một khoản tiền sau vài năm, như bán nhà cho trả chậm hay bảo hiểm đáo hạn, và muốn biết khoản đó đáng bao nhiêu nếu quy về tiền hôm nay.',
        en: "Use it when you are due to receive a sum some years from now, such as from a house sold on deferred payment or a maturing insurance policy, and want to know what it is worth in today's money.",
      },
      howToRead: {
        vi: 'So với số tiền bạn có thể nhận ngay hôm nay thay cho khoản tương lai ấy: số nhận ngay lớn hơn con số này thì nhận ngay có lợi hơn, nhỏ hơn thì chờ nhận sau có lợi hơn, tính theo tỷ lệ chiết khấu bạn đã chọn.',
        en: 'Compared with the amount you could take today instead of that future sum: if the amount today is larger than this figure, taking it now is the better deal, and if it is smaller, waiting pays more, judged at the discount rate you chose.',
      },
      commonMistakes: {
        vi: 'Chọn tỷ lệ chiết khấu tuỳ hứng - nó phải phản ánh mức rủi ro của chính khoản tiền đó, tiền chắc chắn chiết khấu thấp, tiền bấp bênh chiết khấu cao.',
        en: 'Picking a discount rate arbitrarily - it should reflect the riskiness of that specific cash flow: a sure amount is discounted lightly, an uncertain one heavily.',
      },
    },
    example: {
      title: {
        vi: 'Cần bao nhiêu hôm nay để có 1 tỷ ₫ sau 10 năm, lãi suất gửi 6,8%/năm (tháng 9/2026)',
        en: 'How much is needed today to hold 1 billion ₫ in 10 years at a 6.8%/year deposit rate (September 2026)',
      },
      inputs: { futureValue: 1_000_000_000, rate: 6.8, years: 10 },
      expected: 517_949_565.49,
      note: {
        vi: 'So với mục tiêu 1 tỷ ₫: chỉ cần gửi 517.949.565,49 ₫ hôm nay, bằng 51,79% mục tiêu, còn 482.050.434,51 ₫ là lãi kép 6,8%/năm làm ra trong 10 năm. Con số chỉ đúng khi lãi suất giữ nguyên suốt 10 năm, nếu lãi hạ còn 5,8%/năm thì phải gửi 569.040.690,93 ₫.',
        en: 'Compared with the 1 billion ₫ target: depositing 517,949,565.49 ₫ today is enough, 51.79% of the target, and compounding at 6.8%/year earns the remaining 482,050,434.51 ₫ over 10 years. The figure holds only if the rate stays put for all 10 years, and at 5.8%/year you would need to deposit 569,040,690.93 ₫.',
      },
      source: {
        vi: 'VietNamNet, lãi suất tiết kiệm trực tuyến 12 tháng của Agribank, BIDV, Vietcombank và VietinBank, tháng 9/2026.',
        en: 'VietNamNet, 12-month online deposit rates at Agribank, BIDV, Vietcombank and VietinBank, September 2026.',
      },
    },
    tests: [
      {
        name: 'ca thường: 1 tỷ sau 10 năm, chiết khấu 8%',
        inputs: { futureValue: 1_000_000_000, rate: 8, years: 10 },
        expected: 463_193_488.08,
        tolerance: 1,
      },
      {
        name: 'chiết khấu 0% thì tiền tương lai bằng đúng tiền hôm nay',
        inputs: { futureValue: 1_000_000_000, rate: 0, years: 10 },
        expected: 1_000_000_000,
      },
      {
        name: 'tỷ lệ −100% làm mẫu số (1 + r)^n bằng 0',
        inputs: { futureValue: 1_000_000_000, rate: -100, years: 10 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE, SOURCE_CFA],
  },
  calc: (v) => {
    const base = 1 + v('rate') / 100;
    /*
     * Câu dưới ô Tỷ lệ chiết khấu (18/11/2026), chung cho hai nhánh dưới. Ô không nhận số âm nên hai
     * nhánh chỉ tới được khi số đi vòng qua miền nhập; vẫn gắn để điều kiện nằm cạnh phép tính.
     */
    const rateLonHonAm100 = {
      vi: 'Tỷ lệ chiết khấu / năm phải lớn hơn −100%.',
      en: 'Discount rate / year must be greater than −100%.',
    };

    if (base === 0) {
      return fail(
        '₫',
        atField(
          divideByZero(
            { vi: 'giá trị hiện tại', en: 'present value' },
            { vi: 'mẫu số (1 + r) lũy thừa n', en: 'the (1 + r)^n denominator' },
            {
              vi: 'Nhập tỷ lệ chiết khấu lớn hơn −100%.',
              en: 'Enter a discount rate greater than −100%.',
            },
          ),
          'rate',
          rateLonHonAm100,
        ),
      );
    }

    if (base < 0) {
      return fail(
        '₫',
        atField(
          meaningless(
            {
              vi: 'Tỷ lệ chiết khấu dưới −100% mỗi năm không có ý nghĩa kinh tế.',
              en: 'A discount rate below −100% per year has no economic meaning.',
            },
            {
              vi: 'Nhập tỷ lệ chiết khấu lớn hơn −100%.',
              en: 'Enter a discount rate greater than −100%.',
            },
          ),
          'rate',
          rateLonHonAm100,
        ),
      );
    }

    const futureValue = v('futureValue');
    const presentValue = futureValue / Math.pow(base, Math.round(v('years')));
    /* Hai múi của hình "Cơ cấu số tiền tương lai". */
    return ok(presentValue, '₫', {
      extras: { presentValue, returnEarned: futureValue - presentValue },
    });
  },
  /*
   * Số tiền hôm nay lớn lên từng năm (23/10/2026), hình anh em của `gia-tri-tuong-lai`: khúc dưới là
   * giá trị hiện tại (kết quả), khúc trên là phần sinh lợi tích luỹ; cột cuối bằng số tiền tương lai
   * đã nhập. Tỷ lệ âm thì phần ấy âm và mục vắng — xem `nhomSoDuTheoNam()`.
   */
  columns: {
    ...SO_DU_TUNG_NAM,
    unit: '₫',
    series: [
      {
        key: 'presentValue',
        label: { vi: 'Giá trị hiện tại (PV)', en: 'Present value (PV)' },
        tone: 'primary',
      },
      { key: 'returnEarned', label: { vi: 'Phần sinh lợi', en: 'Return earned' }, tone: 'teal' },
    ],
    build: (v, _ctx, output) => {
      const presentValue = output.value;
      if (presentValue === null) return null;
      const base = 1 + v('rate') / 100;
      const moc = Array.from({ length: Math.round(v('years')) }, (_, k) => ({
        boVao: presentValue,
        soDu: presentValue * Math.pow(base, k + 1),
      }));
      return { groups: nhomSoDuTheoNam(moc) };
    },
  },
};

/*
 * ── 9. Giá trị tương lai (FV) ──────────────────────────────────────────────────────────
 */

export const GIA_TRI_TUONG_LAI: FormulaModule = {
  spec: {
    id: 'gia-tri-tuong-lai',
    categoryId: 'valuation',
    name: { vi: 'Giá trị tương lai (FV)', en: 'Future value (FV)' },
    description: {
      vi: 'Một khoản tiền hôm nay lớn thành bao nhiêu sau nhiều năm sinh lợi kép.',
      en: 'How much a sum of money today grows to after years of compounding.',
    },
    latex: 'FV = PV \\, (1 + r)^n',
    expression: {
      vi: 'Giá trị tương lai = Số tiền hiện tại × (1 + Tỷ suất sinh lợi)^Số năm',
      en: 'Future value = Present amount × (1 + Rate of return)^Years',
    },
    substitutionDerived: { r: '{rate} ÷ 100' },
    substitution: '{presentValue} × (1 + {r})^{years}',
    symbols: [
      {
        latex: 'FV',
        meaning: {
          vi: 'giá trị tương lai, số tiền có được ở cuối kỳ, ₫',
          en: 'future value, the amount held at the end of the period, ₫',
        },
      },
      {
        latex: 'PV',
        meaning: { vi: 'số tiền đang có ở hôm nay, ₫', en: 'amount of money available today, ₫' },
      },
      {
        latex: 'r',
        meaning: { vi: 'tỷ suất sinh lợi kép, %/năm', en: 'compound rate of return, % per year' },
      },
      {
        latex: 'n',
        meaning: {
          vi: 'số năm khoản tiền sinh lợi',
          en: 'number of years the money is invested',
        },
      },
      {
        latex: '(1 + r)^n',
        meaning: {
          vi: 'hệ số lãi kép sau n năm, lần',
          en: 'compounding factor after n years, times',
        },
      },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    tags: ['fv', 'gia tri tuong lai', 'lai gop', 'future value'],
    /*
     * Hình tròn của giá trị tương lai: số tiền hiện tại và phần sinh lợi (22/10/2026), cùng nếp hình
     * của Lãi kép. Tỷ suất âm thì phần sinh lợi âm, mục vắng.
     */
    composition: {
      title: { vi: 'Cơ cấu giá trị tương lai', en: 'Future value breakdown' },
      /*
       * Nhãn ngắn 26/10/2026: dài hơn 19 ký tự là bị cắt trên hình thanh ngang. Múi đầu có nhãn riêng
       * thay cho nhãn ô nhập "Số tiền hiện tại (PV)".
       */
      total: { vi: 'Giá trị tương lai', en: 'Future value (FV)' },
      unit: '₫',
      parts: [
        { key: 'presentValue', label: { vi: 'Số tiền hiện tại', en: 'Present amount (PV)' } },
        { key: 'returnEarned', label: { vi: 'Phần sinh lợi', en: 'Return earned' } },
      ],
    },
    resultUnit: '₫',
    variables: [
      numberVar(
        'presentValue',
        { vi: 'Số tiền hiện tại (PV)', en: 'Present amount (PV)' },
        '₫',
        100_000_000,
        {
          min: 0,
          max: 1_000_000_000_000,
          description: {
            vi: 'Khoản tiền đang có ở hôm nay.',
            en: 'The amount of money available today.',
          },
        },
      ),
      sliderVar(
        'rate',
        { vi: 'Tỷ suất sinh lợi / năm (r)', en: 'Rate of return / year (r)' },
        '%',
        10,
        -100,
        100,
        0.1,
        {
          description: {
            vi: 'Mức sinh lợi kép mỗi năm; âm nếu tài sản mất giá.',
            en: 'The compound return each year; negative if the asset loses value.',
          },
        },
      ),
      sliderVar('years', { vi: 'Số năm (n)', en: 'Years (n)' }, 'năm', 15, 1, 100, 1, {
        integer: true,
        description: {
          vi: 'Thời gian để khoản tiền sinh lợi.',
          en: 'The length of time the money is invested.',
        },
      }),
    ],
    explanation: {
      meaning: {
        vi: 'Chiều ngược của giá trị hiện tại: tiền hôm nay cộng dồn sinh lợi kép sẽ thành bao nhiêu vào một mốc tương lai.',
        en: 'The mirror of present value: how much money today becomes, after accumulating compound returns, at a future point in time.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn định bỏ một khoản tiền vào quỹ hay cổ phiếu rồi để yên nhiều năm, và muốn biết nếu mỗi năm sinh lời đều một mức bạn giả định thì cuối cùng sẽ có bao nhiêu.',
        en: 'Use it when you plan to put a lump sum into a fund or stocks just once and leave it for years, and want to know how much you will end up with if it earns a steady yearly return you assume.',
      },
      howToRead: {
        vi: 'So với số tiền bạn cần có vào đúng mốc thời gian ấy: cao hơn nghĩa là khoản tiền hôm nay đủ cho mục tiêu nếu mức sinh lời giả định giữ được suốt chặng, thấp hơn là còn thiếu đúng phần chênh.',
        en: "Compared with the amount you need at that exact date: higher means today's money is enough for the goal if the assumed return holds the whole way, and lower means you are short by exactly the difference.",
      },
      commonMistakes: {
        vi: 'Quên trừ lạm phát: con số tương lai là tiền danh nghĩa, sức mua thực của nó thấp hơn con số hiện ra.',
        en: 'Forgetting to account for inflation: the future figure is nominal money, and its real purchasing power is lower than the number shown.',
      },
    },
    example: {
      title: {
        vi: 'Gửi 100 triệu ₫ kỳ hạn 12 tháng, lãi 6,8%/năm (tháng 9/2026), giữ 10 năm',
        en: 'Depositing 100 million ₫ on a 12-month term at 6.8%/year (September 2026), held for 10 years',
      },
      inputs: { presentValue: 100_000_000, rate: 6.8, years: 10 },
      expected: 193_068_991,
      note: {
        vi: 'So với 100 triệu ₫ gửi ban đầu: sau 10 năm khoản gửi thành 193.068.991 ₫, gấp 1,93 lần, trong đó 93.068.991 ₫ là lãi. Con số chỉ đúng khi lãi được nhập gốc mỗi năm và lãi suất giữ nguyên 6,8% suốt 10 năm, nếu lãi hạ còn 5,8%/năm thì chỉ được 175.734.357,13 ₫.',
        en: 'Compared with the 100 million ₫ deposited at the start: after 10 years the deposit grows to 193,068,991 ₫, 1.93 times as much, of which 93,068,991 ₫ is interest. The figure holds only if interest is rolled into the principal every year and the rate stays at 6.8% throughout, and at 5.8%/year you would end up with only 175,734,357.13 ₫.',
      },
      source: {
        vi: 'VietNamNet, lãi suất tiết kiệm trực tuyến kỳ hạn 12 tháng nhóm Big4, tháng 9/2026.',
        en: 'VietNamNet, 12-month online deposit rates across the Big 4 banks, September 2026.',
      },
    },
    tests: [
      {
        name: 'ca thường: 100 triệu, 10%/năm, 15 năm',
        inputs: { presentValue: 100_000_000, rate: 10, years: 15 },
        expected: 417_724_816.94,
        tolerance: 1,
      },
      {
        name: 'sinh lợi 0% thì tiền giữ nguyên',
        inputs: { presentValue: 100_000_000, rate: 0, years: 15 },
        expected: 100_000_000,
      },
      {
        name: 'mất quá 100% mỗi năm là vô nghĩa',
        inputs: { presentValue: 100_000_000, rate: -150, years: 15 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_CORPORATE_FINANCE, SOURCE_CFA],
  },
  calc: (v) => {
    const base = 1 + v('rate') / 100;

    /* Ô có min −100% nên nhánh này chỉ tới được khi số đi vòng qua miền nhập (18/11/2026). */
    if (base < 0) {
      return fail(
        '₫',
        atField(
          meaningless(
            {
              vi: 'Tỷ suất sinh lợi dưới −100% mỗi năm không có ý nghĩa, vì không thể mất nhiều hơn toàn bộ số tiền.',
              en: 'A rate of return below −100% per year makes no sense, since you cannot lose more than the entire amount.',
            },
            {
              vi: 'Nhập tỷ suất sinh lợi từ −100% trở lên.',
              en: 'Enter a rate of return of −100% or greater.',
            },
          ),
          'rate',
          {
            vi: 'Tỷ suất sinh lợi / năm không được nhỏ hơn −100%.',
            en: 'Rate of return / year cannot be below −100%.',
          },
        ),
      );
    }

    const presentValue = v('presentValue');
    const futureValue = presentValue * Math.pow(base, Math.round(v('years')));
    /* Ngưỡng trần của kết quả ghép lãi (23/12/2026, sheet dòng 200) — xem `tran-ket-qua.ts`. */
    if (vuotTran(futureValue, '₫')) {
      return fail(
        '₫',
        atField(
          vuotQuyMo(tenTran('₫'), {
            vi: 'Giảm tỷ suất sinh lợi hoặc số năm.',
            en: 'Lower the rate of return or the number of years.',
          }),
          'rate',
          {
            vi: 'Tỷ suất sinh lợi phải thấp hơn để kết quả không vượt 1 tỷ tỷ đồng.',
            en: 'Rate of return must be lower to keep the result under a billion billion dong.',
          },
        ),
      );
    }
    /* Múi thứ hai của hình "Cơ cấu giá trị tương lai". */
    return ok(futureValue, '₫', { extras: { returnEarned: futureValue - presentValue } });
  },
  /*
   * Giá trị cuối từng năm (23/10/2026): khúc dưới là số tiền hiện tại, khúc trên là phần sinh lợi
   * tích luỹ. Tỷ suất âm thì phần ấy âm và mục vắng — xem `nhomSoDuTheoNam()`.
   */
  columns: {
    ...SO_DU_TUNG_NAM,
    unit: '₫',
    series: [
      {
        key: 'presentValue',
        label: { vi: 'Số tiền hiện tại (PV)', en: 'Present amount (PV)' },
        tone: 'primary',
      },
      { key: 'returnEarned', label: { vi: 'Phần sinh lợi', en: 'Return earned' }, tone: 'teal' },
    ],
    build: (v) => {
      const base = 1 + v('rate') / 100;
      if (!(base > 0)) return null;
      const presentValue = v('presentValue');
      const moc = Array.from({ length: Math.round(v('years')) }, (_, k) => ({
        boVao: presentValue,
        soDu: presentValue * Math.pow(base, k + 1),
      }));
      return {
        groups: nhomSoDuTheoNam(moc),
        /*
         * Đường "nếu chỉ tính lãi đơn", PV × (1 + r × năm) — cùng đường và cùng nhãn với "Số dư từng
         * năm" của `lai-kep` (02/11/2026): khoảng hở tới đỉnh cột là phần sinh lợi từ chính phần sinh lợi.
         */
        paths: [
          {
            label: { vi: 'Nếu chỉ tính lãi đơn', en: 'With simple interest only' },
            values: moc.map((_, k) => presentValue * (1 + (v('rate') / 100) * (k + 1))),
            dash: true,
          },
        ],
      };
    },
  },
};

/*
 * ── 10. Biên an toàn ───────────────────────────────────────────────────────────────────
 */

export const BIEN_AN_TOAN: FormulaModule = {
  spec: {
    id: 'bien-an-toan',
    categoryId: 'valuation',
    name: { vi: 'Biên an toàn', en: 'Margin of safety' },
    description: {
      vi: 'Thị giá đang thấp hơn giá trị nội tại ước tính bao nhiêu phần trăm.',
      en: 'How many percent the market price sits below the estimated intrinsic value.',
    },
    latex: 'MOS = \\frac{V - P}{V} \\times 100\\%',
    expression: {
      vi: 'Biên an toàn = (Giá trị nội tại − Thị giá) ÷ Giá trị nội tại × 100%',
      en: 'Margin of safety = (Intrinsic value − Market price) ÷ Intrinsic value × 100%',
    },
    substitution: '({intrinsic} − {price}) ÷ {intrinsic} × 100',
    symbols: [
      { latex: 'MOS', meaning: { vi: 'biên an toàn, %', en: 'margin of safety, %' } },
      {
        latex: 'V',
        meaning: {
          vi: 'giá trị nội tại ước tính từ một mô hình định giá, ₫',
          en: 'estimated intrinsic value from a valuation model, ₫',
        },
      },
      {
        latex: 'P',
        meaning: {
          vi: 'thị giá hiện tại của cổ phiếu, ₫',
          en: 'current market price of the stock, ₫',
        },
      },
      { latex: '100\\%', meaning: { vi: 'đổi ra phần trăm', en: 'converts to a percentage' } },
    ],
    chartType: 'sensitivity',
    level: 'basic',
    isFeatured: true,
    tags: ['bien an toan', 'margin of safety', 'gia tri noi tai', 'graham', 'dinh gia'],
    resultUnit: '%',
    variables: [
      numberVar(
        'intrinsic',
        // `V` và `P` là đúng hai ký hiệu latex của công thức này (MOS = (V − P) ÷ V) — buổi test
        // nội bộ nêu đích danh Biên an toàn là chỗ thiếu ký hiệu ở ô nhập.
        { vi: 'Giá trị nội tại ước tính (V)', en: 'Estimated intrinsic value (V)' },
        '₫',
        40_000,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Kết quả từ một mô hình định giá: Gordon, DDM hai giai đoạn, DCF…',
            en: 'The result from a valuation model: Gordon, two-stage DDM, DCF…',
          },
        },
      ),
      numberVar(
        'price',
        { vi: 'Thị giá hiện tại (P)', en: 'Current market price (P)' },
        '₫',
        30_000,
        {
          min: 0,
          max: 10_000_000,
          description: {
            vi: 'Giá đóng cửa gần nhất của cổ phiếu.',
            en: "The stock's most recent closing price.",
          },
        },
      ),
    ],
    explanation: {
      meaning: {
        vi: 'Khoảng đệm giữa giá mua và giá trị ước tính - chỗ dựa khi chính ước tính của mình sai lệch.',
        en: 'The cushion between the purchase price and the estimated value - a buffer for when your own estimate turns out to be wrong.',
      },
      whenToUse: {
        vi: 'Dùng khi bạn đã tự ước được một cổ phiếu đáng giá bao nhiêu và muốn biết giá trên bảng đang rẻ hơn con số ấy bao xa, trước khi quyết định mua thêm hay chờ.',
        en: 'Use it when you have already estimated what a stock is worth and want to know how far below that figure the quoted price sits, before deciding whether to buy more or wait.',
      },
      howToRead: {
        vi: 'So với mức bạn nghĩ ước tính giá trị của mình có thể sai: biên lớn hơn nghĩa là dù ước tính cao quá cỡ ấy, giá mua vẫn chưa vượt giá trị thật, nhỏ hơn là chỉ cần sai cỡ ấy là đã trả đắt. Số âm nghĩa là giá thị trường đã cao hơn chính giá trị bạn ước tính.',
        en: 'Compared with how far off you think your own value estimate could be: a larger margin means that even if the estimate is too high by that much, the price still does not exceed the true value, and a smaller one means an error that size already makes you overpay. A negative figure means the market price is already above your own estimate.',
      },
      commonMistakes: {
        vi: 'Tin con số tuyệt đối của biên trong khi giá trị nội tại chỉ là ước tính - biên an toàn lớn không cứu được một mô hình định giá sai đầu vào.',
        en: "Trusting the margin's absolute number when the intrinsic value is only an estimate - a large margin of safety cannot rescue a valuation model built on wrong inputs.",
      },
    },
    example: {
      title: {
        vi: 'FPT: thị giá 72.700 ₫ phiên 11/09/2026 so với giá trị nội tại 61.396,04 ₫ từ DCF',
        en: 'FPT: market price 72,700 ₫ on 2026-09-11 against an intrinsic value of 61,396.04 ₫ from DCF',
      },
      // Giá trị nội tại là kết quả ví dụ DCF; từng là 79.161 ₫ (biên +8,16%) khi WACC còn tính vốn chủ
      // theo sổ sách (16/10/2026, xem ghi chú ở ví dụ `wacc`).
      inputs: { intrinsic: 61_396.04, price: 72_700 },
      expected: -18.41,
      note: {
        vi: 'So với giá trị nội tại 61.396,04 ₫ mà mô hình DCF ước ra: biên âm 18,41% nghĩa là thị giá 72.700 ₫ đã cao hơn giá trị ấy 11.303,96 ₫, nên không có khoảng đệm nào. Chỉ khi DCF giả định dòng tiền FPT tăng 6% thay vì 5% mỗi năm thì giá trị nội tại mới lên 73.249,88 ₫ và biên dương 0,75%, một khoảng đệm rất mỏng.',
        en: 'Compared with the 61,396.04 ₫ intrinsic value the DCF model estimates: a margin of minus 18.41% means the 72,700 ₫ market price is already 11,303.96 ₫ above that value, so there is no cushion at all. Only if the DCF model assumes FPT’s cash flow grows 6% instead of 5% a year does the intrinsic value reach 73,249.88 ₫ and the margin turn positive, at 0.75%, a very thin cushion.',
      },
      source: {
        vi: 'Investing.com, giá đóng cửa FPT Corp (mã FPT) phiên 11/09/2026.',
        en: 'Investing.com, FPT Corp’s (ticker FPT) closing price on 2026-09-11.',
      },
    },
    tests: [
      {
        name: 'ca thường: mua rẻ hơn ước tính 25%',
        inputs: { intrinsic: 40_000, price: 30_000 },
        expected: 25,
      },
      {
        name: 'thị giá cao hơn giá trị nội tại thì biên âm',
        inputs: { intrinsic: 30_000, price: 36_000 },
        expected: -20,
      },
      {
        name: 'giá trị nội tại bằng 0 thì chia cho 0',
        inputs: { intrinsic: 0, price: 30_000 },
        expected: null,
        expectedWarning: 'DIVIDE_BY_ZERO',
      },
      {
        name: 'giá trị nội tại âm thì biên không có ý nghĩa',
        inputs: { intrinsic: -5_000, price: 30_000 },
        expected: null,
        expectedWarning: 'MEANINGLESS',
      },
    ],
    source: [SOURCE_GRAHAM, SOURCE_CFA],
    /*
     * Mắt xích cuối của chuỗi định giá (gói 5.2.3): giá trị nội tại đến từ mô hình Gordon.
     *
     * Chọn Gordon chứ không phải DDM hai giai đoạn vì Gordon là mô hình định giá **cơ bản nhất**
     * ra đơn vị '₫' cho mỗi cổ phiếu, và cả hai mắt xích trước nó đều đã có sẵn — chuỗi chạy được
     * ngay mà không phải thêm công thức nào vào nhóm Định giá vốn đã đủ 18/18.
     *
     * Ô này vẫn nhập tay được: ai định giá bằng DDM hai giai đoạn hay bằng bội số thì gõ đè lên.
     * Đó là lối thoát mà WF-15 hứa, và `resolveLinked()` cho ghi đè thắng cả khi Gordon đang lỗi.
     */
    dependsOn: [{ formulaId: 'mo-hinh-gordon', variableKey: 'intrinsic' }],
  },
  calc: (v) => {
    const intrinsic = v('intrinsic');
    /* Câu dưới ô Giá trị nội tại (18/11/2026), chung cho hai nhánh bằng 0 và âm. */
    const intrinsicDuong = {
      vi: 'Giá trị nội tại ước tính lớn hơn 0.',
      en: 'Estimated intrinsic value must be greater than 0.',
    };

    if (intrinsic === 0) {
      return fail(
        '%',
        atField(
          divideByZero(
            { vi: 'biên an toàn', en: 'margin of safety' },
            { vi: 'giá trị nội tại', en: 'intrinsic value' },
            {
              vi: 'Ước tính giá trị nội tại bằng một mô hình định giá trước.',
              en: 'Estimate the intrinsic value with a valuation model first.',
            },
          ),
          'intrinsic',
          intrinsicDuong,
        ),
      );
    }

    if (intrinsic < 0) {
      return fail(
        '%',
        atField(
          meaningless(
            {
              vi: 'Giá trị nội tại âm làm biên an toàn mất ý nghĩa.',
              en: 'A negative intrinsic value makes the margin of safety meaningless.',
            },
            {
              vi: 'Xem lại mô hình định giá - bộ giả định đầu vào đang cho ra giá trị âm.',
              en: 'Review the valuation model - the current input assumptions are producing a negative value.',
            },
          ),
          'intrinsic',
          intrinsicDuong,
        ),
      );
    }

    return ok(((intrinsic - v('price')) / intrinsic) * 100, '%');
  },
};

/** Mười công thức chiết khấu dòng tiền của nhóm Định giá. */
export const VALUATION_DCF_FORMULAS: ReadonlyArray<FormulaModule> = [
  MO_HINH_GORDON,
  DDM_HAI_GIAI_DOAN,
  CAPM,
  WACC,
  FCFF,
  FCFE,
  GIA_TRI_NOI_TAI_FCFF,
  GIA_TRI_HIEN_TAI,
  GIA_TRI_TUONG_LAI,
  BIEN_AN_TOAN,
];
