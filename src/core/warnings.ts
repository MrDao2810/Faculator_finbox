/**
 * Tầng DOMAIN — catalog thông điệp cảnh báo song ngữ (gói WBS 1.3.3, mở rộng gói dịch tiếng Anh).
 *
 * WF-15 chốt đúng sáu loại lỗi chuẩn, mỗi loại phải có:
 *   · một câu nêu NGUYÊN NHÂN cụ thể, viết như nói với người mới (NFR-USA-04);
 *   · một dòng GỢI Ý SỬA, hiện sau mũi tên ↳ trên giao diện — trừ `INCOMPLETE_INPUT` từ 15/10/2026,
 *     xem `incompleteInput()`.
 *
 * Công thức không tự chế thông điệp. Muốn báo lỗi thì gọi hàm trong file này,
 * để cả 111 công thức nói cùng một giọng và đội nội dung sửa được ở một chỗ.
 *
 * Mỗi hàm tự viết CẢ HAI câu vi/en ngay tại chỗ — không import i18n (CON-02), đúng cách
 * `FormulaSummary.name: {vi, en}` đã làm từ trước. Tham số nhãn/nguyên nhân cũng là `Bilingual`
 * để hai câu ghép ra đúng ngôn ngữ của chính nó.
 */

import type { Bilingual, CalcWarning, WarningCode } from './types';

/** Sáu mã cảnh báo, giữ đúng thứ tự của WF-15. Dùng cho vòng lặp và test. */
export const WARNING_CODES = [
  'DIVIDE_BY_ZERO',
  'MEANINGLESS',
  'MISSING_SERIES',
  'MODEL_VIOLATION',
  'INHERITED',
  'INCOMPLETE_INPUT',
] as const satisfies ReadonlyArray<WarningCode>;

/** Nhãn ngắn hiện trên chip cảnh báo. Không phải câu giải thích. */
export const WARNING_LABELS: Readonly<Record<WarningCode, Bilingual>> = {
  DIVIDE_BY_ZERO: { vi: 'Chia cho 0', en: 'Division by zero' },
  MEANINGLESS: { vi: 'Không có ý nghĩa', en: 'Not meaningful' },
  MISSING_SERIES: { vi: 'Thiếu chuỗi giá', en: 'Missing price series' },
  MODEL_VIOLATION: { vi: 'Vi phạm điều kiện mô hình', en: 'Model condition violated' },
  INHERITED: { vi: 'Lỗi từ bước trước', en: 'Error from a previous step' },
  INCOMPLETE_INPUT: { vi: 'Chưa nhập đủ', en: 'Incomplete input' },
};

/**
 * Gắn một cảnh báo vào ô nhập gây ra nó — câu `message` in đỏ ngay dưới ô `key` (18/11/2026).
 *
 * Chủ dự án chụp điểm hoà vốn với giá bán 1.222 ₫ dưới biến phí 30.000 ₫: thẻ kết quả bên trái báo
 * lỗi, còn ô vừa gõ thì không có gì — _"khi nhập số liệu sai hoặc không đáp ứng điều kiện của công
 * thức … cần thông báo đỏ ở bên dưới ô nhập là 'Giá bán phải lớn hơn Biến phí một sản phẩm'. sửa
 * tương tự với những công thức"_. Chủ dự án chốt: thẻ kết quả giữ nguyên câu nguyên nhân và dòng ↳;
 * điều kiện giữa hai ô chỉ in dưới MỘT ô cố định (ô đứng đầu câu); câu hiện ngay theo từng phím.
 *
 * Điều kiện nằm ở đây, trong chính nhánh lỗi của `calc`, chứ không chép sang giao diện: một luật
 * viết hai nơi là hai nơi có thể nói khác nhau. `field-condition.test.ts` đổi từng ô của mọi công
 * thức và đòi mọi lần hỏng do số nhập vào phải chỉ ra một ô có thật.
 */
export function atField(warning: CalcWarning, key: string, message: Bilingual): CalcWarning {
  return { ...warning, field: { key, message } };
}

/**
 * Chia cho 0.
 * Ví dụ WF-15: P/E khi EPS bằng 0.
 *
 * @param what    tên kết quả đang tính, ví dụ 'P/E'
 * @param divisor nhãn của mẫu số đang bằng 0, ví dụ 'EPS'
 */
export function divideByZero(what: Bilingual, divisor: Bilingual, fix?: Bilingual): CalcWarning {
  return {
    code: 'DIVIDE_BY_ZERO',
    message: {
      vi: `Số liệu ${divisor.vi} đang bằng 0, không thể tính.`,
      en: `The ${divisor.en} figure is 0, so it cannot be calculated.`,
    },
    fix,
  };
}

/**
 * Tính ra số nhưng con số đó vô nghĩa với người dùng.
 * Ví dụ WF-15: P/E khi doanh nghiệp đang lỗ.
 *
 * @param reason câu nêu nguyên nhân, viết đủ nghĩa vì đây là phần người dùng đọc
 */
export function meaningless(reason: Bilingual, fix?: Bilingual): CalcWarning {
  return { code: 'MEANINGLESS', message: reason, fix };
}

/**
 * Kết quả ghép lãi vượt ngưỡng trần (23/12/2026) — xem `tran-ket-qua.ts`. Câu nguyên nhân nêu ngưỡng
 * bằng chữ ("1 tỷ tỷ đồng"), câu gợi ý do từng công thức truyền vào vì mỗi công thức có ô gây ra khác.
 *
 * @param ten cách gọi ngưỡng, từ `tenTran(unit)`
 */
export function vuotQuyMo(ten: Bilingual, fix: Bilingual): CalcWarning {
  return meaningless(
    {
      vi: `Kết quả vượt ${ten.vi}, lớn hơn mọi quy mô có thật nên không còn ý nghĩa.`,
      en: `The result exceeds ${ten.en}, beyond any real-world scale, so it no longer means anything.`,
    },
    fix,
  );
}

/**
 * Thiếu dữ liệu chuỗi.
 * Ví dụ WF-15: Beta cần ít nhất 60 phiên giá.
 *
 * Câu chỉ nói CẦN bao nhiêu phiên, và không có dòng ↳ gợi ý sửa (05/11/2026, chủ dự án): vế
 * "…, hiện mới có 10." và dòng "↳ Thêm phiên giá (nút Nạp mẫu hoặc Sử dụng dữ liệu mẫu), hoặc giảm
 * số phiên hay chu kỳ ở khối Số liệu." đều bị bỏ. Cùng kiểu với `incompleteInput()`. Vì thế hàm
 * không còn nhận số phiên đang có. Câu gợi ý quay lại là một quyết định, không phải sơ suất:
 * `ErrorState.test.tsx` ghim chiều ngược lại.
 *
 * @param needed số phiên tối thiểu
 */
export function missingSeries(needed: number, what?: Bilingual): CalcWarning {
  const label = what ?? { vi: 'phiên giá', en: 'price sessions' };
  return {
    code: 'MISSING_SERIES',
    message: {
      vi: `Cần ít nhất ${needed} ${label.vi}.`,
      en: `Need at least ${needed} ${label.en}.`,
    },
    condition: {
      vi: `ít nhất ${needed} ${label.vi}`,
      en: `at least ${needed} ${label.en}`,
    },
  };
}

/**
 * Vi phạm điều kiện của mô hình — số vẫn tính ra được nhưng mô hình không còn đúng.
 * Ví dụ WF-15: DCF khi tốc độ tăng trưởng g ≥ WACC.
 *
 * @param condition điều kiện bị vi phạm, viết bằng ký hiệu người dùng nhìn thấy trên màn
 */
export function modelViolation(condition: Bilingual, fix?: Bilingual): CalcWarning {
  return {
    code: 'MODEL_VIOLATION',
    message: {
      vi: `Mô hình không dùng được khi ${condition.vi}.`,
      en: `The model does not apply when ${condition.en}.`,
    },
    fix,
  };
}

/**
 * Cảnh báo kế thừa — thượng nguồn lỗi thì hạ nguồn không được âm thầm cho ra số (FR-15).
 * WF-15 yêu cầu gợi ý sửa phải chỉ ra hai lối đi: sửa thượng nguồn, hoặc nhập thẳng tại chỗ.
 * Không viết "nhập tay" — chủ dự án gọi cụm ấy là quê mùa (20/10/2026), xem `i18n.test.ts`.
 *
 * @param upstreamLabel tên công thức thượng nguồn đang lỗi, ví dụ 'Beta'
 * @param selfLabel     tên biến đang bị kế thừa lỗi, ví dụ 'WACC'
 */
export function inheritedFrom(upstreamLabel: Bilingual, selfLabel?: Bilingual): CalcWarning {
  /* Nhãn thượng nguồn là tên đầy đủ có gạch dài; câu chỉ cần phần trước gạch (REVIEW-4 L11-04). */
  const ten = (b: Bilingual): Bilingual => ({
    vi: b.vi.split(' - ')[0] ?? b.vi,
    en: b.en.split(' - ')[0] ?? b.en,
  });
  const tenTren = ten(upstreamLabel);
  const fix: Bilingual = selfLabel
    ? {
        vi: `Sửa số ở thẻ ${tenTren.vi} trong khối "Số liệu lấy từ công thức khác", hoặc gõ thẳng vào ô "${selfLabel.vi}" ở khối Số liệu.`,
        en: `Fix the number on the ${tenTren.en} card in the "Numbers taken from other formulas" block, or type straight into the "${selfLabel.en}" field in the Inputs block.`,
      }
    : {
        vi: `Sửa số ở thẻ ${tenTren.vi} trong khối "Số liệu lấy từ công thức khác", hoặc gõ thẳng giá trị này.`,
        en: `Fix the number on the ${tenTren.en} card in the "Numbers taken from other formulas" block, or type this value in.`,
      };
  return {
    code: 'INHERITED',
    message: {
      vi: `Chưa tính được vì bước ${tenTren.vi} ở khối "Số liệu lấy từ công thức khác" đang lỗi.`,
      en: `Cannot calculate because the ${tenTren.en} step in the "Numbers taken from other formulas" block is broken.`,
    },
    fix,
  };
}

/**
 * Còn ô chưa nhập.
 *
 * Mã DUY NHẤT trong sáu mã không mang dòng gợi ý sửa. Câu cũ "↳ Nhập nốt các ô còn trống rồi kết
 * quả hiện ngay." bỏ ngày 15/10/2026 theo yêu cầu của chủ dự án: "Còn thiếu: …" ngay trên nó đã nói
 * thiếu ô nào, nên cách sửa — điền ô ấy — không cần một dòng thứ hai. Đừng thêm lại một câu gợi ý
 * chung cho mã này; ca kiểm ở `ErrorState.test.tsx` giữ điều đó.
 *
 * @param missingLabels nhãn các ô còn trống
 */
export function incompleteInput(missingLabels: ReadonlyArray<Bilingual>): CalcWarning {
  const vi = missingLabels.map((label) => label.vi).filter((label) => label.trim() !== '');
  const en = missingLabels.map((label) => label.en).filter((label) => label.trim() !== '');
  return {
    code: 'INCOMPLETE_INPUT',
    message: {
      vi: vi.length > 0 ? `Còn thiếu: ${vi.join(', ')}.` : 'Còn ô chưa nhập.',
      en: en.length > 0 ? `Still missing: ${en.join(', ')}.` : 'There are empty fields.',
    },
  };
}
