/**
 * Tầng DOMAIN — hình CỘT THEO KỲ, mục thêm của ô "Xem theo" (23/10/2026).
 *
 * Chủ dự án chọn bốn kiểu hình mới; ba kiểu đầu là cùng một dạng — mỗi kỳ một cột, nhiều chuỗi thì
 * chồng lên nhau: trả nợ từng năm (gốc + lãi), số dư từng năm (tiền gốc + lãi tích luỹ), từng đợt mua
 * DCA (giá mua, vạch ở giá vốn trung bình). Số do CHÍNH công thức sinh (`FormulaModule.columns`); file
 * này chỉ tra, kiểm và đặt mục vào ô chọn. Mô hình dựng ở `build.ts`, cạnh hình cơ cấu, vì nó cần
 * cùng bộ chia trục và nhãn ở bậc của trục.
 */

import type { CalcContext, CalcInputs, ColumnData, FormulaModule } from '../calc/types';
import { tranCuaDonVi } from '../tran-ket-qua';
import type { CalcOutput } from '../types';
import type { SweepOption } from './types';

/** Khoá của mục trong ô "Xem theo". Hai gạch dưới đầu, cùng nếp `BREAKDOWN_KEY`. */
export const COLUMNS_KEY = '__columns';

/** Mục của ô chọn: chữ là tên hình công thức khai ('Trả nợ từng năm'). */
export function columnsOption(formula: FormulaModule): SweepOption | null {
  const view = formula.columns;
  return view === undefined ? null : { key: COLUMNS_KEY, label: view.title };
}

/**
 * Số của hình cột, đã kiểm — hoặc `null` khi không vẽ được, và đó cũng là điều kiện để mục có mặt
 * trong ô chọn (cùng nếp hình cơ cấu):
 *
 * - công thức không khai, hoặc hàm sinh số trả `null`;
 * - ít hơn hai kỳ: một cột đứng một mình không so được với gì;
 * - một số không hữu hạn, hay thiếu / thừa số so với số chuỗi (FR-06 cho hình);
 * - nhiều chuỗi mà có số ÂM: cột chồng chỉ đọc được khi mọi khúc cộng vào;
 * - mọi số đều bằng 0: không có gì để vẽ.
 */
export function columnData(
  formula: FormulaModule,
  inputs: CalcInputs,
  ctx: CalcContext,
  output: CalcOutput,
): ColumnData | null {
  const ket = kiemCot(formula, inputs, ctx, output);
  return 'data' in ket ? ket.data : null;
}

/**
 * Vì sao số của hình cột không qua được `columnData()` — để câu báo khi người dùng ĐANG CHỌN mục cột
 * nói đúng nguyên nhân (23/10/2026). Một câu chung "có kỳ âm hoặc chưa đủ hai kỳ" nói sai ở ca mọi kỳ
 * bằng 0 (lợi suất từng kỳ đều 0 %, giá trị hiện tại 0 ₫), mà câu sai trông như đúng là thứ FR-06 chặn.
 *
 * - `it-ky`: ít hơn hai kỳ ra số (kể cả `build` trả `null` hay ném);
 * - `am`: hình nhiều chuỗi chồng lên nhau mà có phần âm;
 * - `toan-khong`: mọi số đều bằng 0;
 * - `qua-lon`: một cột (cộng cả các khúc), một vạch hay một đường vượt ngưỡng trần của đơn vị hình
 *   (`tran-ket-qua.ts`, 23/12/2026) — nhãn trục của số như thế dài hơn 20 chữ số và bị cắt;
 * - `khac`: số không hữu hạn, hay thiếu / thừa số so với số chuỗi.
 */
export type LoiCot = 'it-ky' | 'am' | 'toan-khong' | 'qua-lon' | 'khac';

/** Kiểm số của hình cột: trả số đã kiểm, hoặc lý do không dùng được. Một nguồn cho cả hai câu hỏi. */
export function kiemCot(
  formula: FormulaModule,
  inputs: CalcInputs,
  ctx: CalcContext,
  output: CalcOutput,
): { data: ColumnData } | { loi: LoiCot } {
  const view = formula.columns;
  if (view === undefined) return { loi: 'khac' };

  const v = (key: string): number => inputs[key] ?? Number.NaN;
  let data: ColumnData | null;
  try {
    data = view.build(v, ctx, output);
  } catch {
    return { loi: 'it-ky' };
  }
  if (data === null || data.groups.length < 2) return { loi: 'it-ky' };

  const soChuoi = view.series.length;
  const soCotPhu = view.extraColumns?.length ?? 0;
  const chong = soChuoi >= 2;
  let coKhacKhong = false;

  for (const group of data.groups) {
    if (group.values.length !== soChuoi) return { loi: 'khac' };
    if ((group.extras?.length ?? 0) !== soCotPhu) return { loi: 'khac' };
    for (const value of group.values) {
      if (!Number.isFinite(value)) return { loi: 'khac' };
      if (chong && value < 0) return { loi: 'am' };
      if (value !== 0) coKhacKhong = true;
    }
    if (group.extras?.some((value) => !Number.isFinite(value)) === true) return { loi: 'khac' };
  }
  if (data.lines?.some((line) => !Number.isFinite(line.value)) === true) return { loi: 'khac' };
  /* Đường qua từng cột: đúng một số mỗi kỳ; đường theo trục phải thì công thức phải khai trục ấy. */
  for (const path of data.paths ?? []) {
    if (path.values.length !== data.groups.length) return { loi: 'khac' };
    if (path.values.some((value) => !Number.isFinite(value))) return { loi: 'khac' };
    if (path.right === true && view.rightAxis === undefined) return { loi: 'khac' };
  }
  if (
    data.mark !== undefined &&
    !(
      Number.isInteger(data.mark.index) &&
      data.mark.index > 0 &&
      data.mark.index < data.groups.length
    )
  ) {
    return { loi: 'khac' };
  }

  const tran = tranCuaDonVi(view.unit);
  if (tran !== null) {
    const qua = (value: number): boolean => Math.abs(value) > tran;
    const cotQua = data.groups.some(
      (group) =>
        qua(group.values.reduce((tong, value) => tong + value, 0)) || group.values.some(qua),
    );
    const vachQua = data.lines?.some((line) => qua(line.value)) === true;
    const duongQua = (data.paths ?? []).some((path) => !path.right && path.values.some(qua));
    if (cotQua || vachQua || duongQua) return { loi: 'qua-lon' };
  }

  return coKhacKhong ? { data } : { loi: 'toan-khong' };
}
