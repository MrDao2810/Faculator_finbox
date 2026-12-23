/**
 * Ngưỡng trần của kết quả ghép lãi (23/12/2026, sheet "Issue Faculator" dòng 200).
 *
 * QA nhập lãi suất ~94,65%/năm trong 84 năm vào "Giá trị tương lai (FV)": kết quả ra cỡ 10^33 ₫, dải thay
 * số in một con số 40 chữ số, và nhãn trục dọc của biểu đồ dài hơn 20 chữ số nên bị cắt ở lề trái. Bậc
 * chữ lớn nhất của biểu đồ là "nghìn tỷ", nên thêm bậc cũng không cứu được một con số như thế. Chủ dự án
 * chọn chặn ở gốc: một kết quả vượt mọi quy mô có thật thì không còn là con số để đọc, nên công thức báo
 * lỗi (FR-06) kèm dòng đỏ dưới ô gây ra nó, và biểu đồ vẽ gạch chéo ở những mức vượt ngưỡng.
 *
 * Hai ngưỡng, theo đơn vị của kết quả:
 * - Tiền: 10^18 ₫ ("1 tỷ tỷ đồng"), gấp hàng trăm lần GDP cả thế giới. Đơn vị có bậc ('tỷ ₫', 'triệu ₫')
 *   được quy về đồng trước khi so.
 * - Phần trăm: 10^9 %, tức tăng gấp 10 triệu lần. 50 năm ở 30%/năm mới gấp khoảng 500 nghìn lần.
 *
 * Đo trên Registry (`tran-ket-qua.test.ts`): chỉ tám công thức có luỹ thừa của số người dùng nhập mới
 * tới được ngưỡng (lãi kép, FV, gửi quay vòng, DDM hai giai đoạn, tổng lợi suất tái đầu tư, lợi suất quy
 * năm theo ngày, CAGR, lợi suất năm hoá), và chính tám công thức ấy gọi `vuotTran()`. Các công thức chỉ
 * cộng hay nhân hai ô (EV, FCFF, vốn hoá…) dừng ở cỡ 10^16 đến 10^18 ₫ vì miền nhập của ô đã chặn.
 *
 * CHƯA có ngưỡng: bốn công thức tỷ số (ROI, HPR, biên lợi nhuận gộp, biên an toàn) vượt 1 tỷ % khi mẫu
 * số được gõ cực nhỏ. Chủ dự án chốt ngưỡng cho công thức ghép lãi; thêm cho tỷ số là quyết định riêng
 * (danh sách ghim ở `TY_SO_NGOAI_LE` của test).
 */

import type { Bilingual } from './types';

/** Ngưỡng của kết quả tiền, tính bằng đồng. */
export const TRAN_TIEN_DONG = 1e18;

/** Ngưỡng của kết quả phần trăm. */
export const TRAN_PHAN_TRAM = 1e9;

const BAC_TIEN: ReadonlyArray<readonly [string, number]> = [
  ['nghìn tỷ ₫', 1e12],
  ['tỷ ₫', 1e9],
  ['triệu ₫', 1e6],
  ['nghìn ₫', 1e3],
  ['₫', 1],
];

/**
 * Ngưỡng của một đơn vị kết quả, theo chính đơn vị ấy; `null` khi đơn vị không có ngưỡng ('lần',
 * 'phiên'…). Đơn vị tiền có hậu tố ('₫/CP', '₫/tháng') tính như đồng.
 */
export function tranCuaDonVi(unit: string): number | null {
  const u = unit.trim();
  if (u === '%') return TRAN_PHAN_TRAM;
  const goc = u.split('/')[0]?.trim() ?? '';
  const bac = BAC_TIEN.find(([ten]) => goc === ten);
  return bac === undefined ? null : TRAN_TIEN_DONG / bac[1];
}

/** Giá trị vượt ngưỡng của đơn vị ấy (theo trị tuyệt đối), hay không hữu hạn. */
export function vuotTran(value: number, unit: string): boolean {
  if (!Number.isFinite(value)) return true;
  const tran = tranCuaDonVi(unit);
  return tran !== null && Math.abs(value) > tran;
}

/** Cách gọi ngưỡng trong câu, theo đơn vị của kết quả. */
export function tenTran(unit: string): Bilingual {
  return unit.trim() === '%'
    ? { vi: '1 tỷ %', en: 'a billion %' }
    : { vi: '1 tỷ tỷ đồng', en: 'a billion billion dong' };
}
