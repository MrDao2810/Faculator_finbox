/**
 * Số của một mã trong Danh mục → ô nhập của công thức (sheet 196, 15/12/2026).
 *
 * Người test mở công thức từ Danh mục cho một mã đang nắm giữ và thấy ô Khối lượng, Giá mua, Thời gian
 * nắm giữ vẫn là số mặc định của ví dụ, dù Danh mục đã có đủ ba số ấy. Chủ dự án chọn (23/12/2026):
 * **mở công thức từ Danh mục** (lối `?ma=`, chỉ Danh mục dựng nó; nút Chia sẻ xoá tham số này) thì các
 * ô ấy nhận số của mã. Phép tính đã lưu (`?luu=`) vẫn mở lại đúng số đã lưu: nhánh `?ma=` không chạy khi
 * có `?luu=`.
 *
 * **Bảng ghim, không suy theo tên khoá.** Khoá `months` ở công thức phí là "thời gian nắm giữ", nhưng ở
 * `lai-tien-gui` là kỳ hạn gửi và ở `tiet-kiem-muc-tieu` là thời gian tiết kiệm; `shares` ở EPS, BVPS,
 * vốn hoá là số cổ phiếu LƯU HÀNH của công ty, không phải số đang giữ. Đoán theo tên là điền số của
 * người dùng vào một ô mang nghĩa khác. `holding-inputs.test.ts` đối chiếu bảng với Registry (khoá có
 * thật, đơn vị đúng).
 *
 * `roi` (ô Vốn bỏ ra) cố ý KHÔNG có mặt: bộ mẫu không cấp được số nào cho nó, nên màn đang báo "không
 * dùng số liệu của mã"; điền riêng Vốn bỏ ra thì phải dựng thêm một trạng thái nửa nạp nửa không.
 */

import type { Holding } from '@/core/portfolio';

/** Vai của một ô: con số nào của dòng Danh mục đi vào nó. */
export type VaiOHolding = 'soCp' | 'giaMua' | 'thangNamGiu' | 'ngayNamGiu';

/** Công thức → vai → khoá ô nhập. */
export const O_NHAN_SO_DANH_MUC: Readonly<
  Record<string, Readonly<Partial<Record<VaiOHolding, string>>>>
> = {
  'phi-giao-dich-mua': { soCp: 'quantity', giaMua: 'buyPrice' },
  'phi-giao-dich-ban': { soCp: 'quantity' },
  'thue-chuyen-nhuong': { soCp: 'quantity' },
  'thue-co-tuc': { soCp: 'quantity' },
  'thue-tncn-dau-tu': { soCp: 'quantity' },
  'phi-luu-ky': { soCp: 'quantity', thangNamGiu: 'months' },
  'gia-hoa-von': { soCp: 'quantity', giaMua: 'buyPrice', thangNamGiu: 'months' },
  'loi-nhuan-rong': { soCp: 'quantity', giaMua: 'buyPrice', thangNamGiu: 'months' },
  'roi-rong': { soCp: 'quantity', giaMua: 'buyPrice', thangNamGiu: 'months' },
  'loi-suat-quy-nam-theo-ngay': { giaMua: 'buyPrice', ngayNamGiu: 'days' },
};

const MS_MOT_NGAY = 86_400_000;

/** Số ngày lịch từ ngày ISO `tu` tới ngày ISO `den`; `null` khi một trong hai không phải ngày ISO. */
function soNgayLich(tu: string, den: string): number | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/;
  const a = iso.exec(tu);
  const b = iso.exec(den);
  if (a === null || b === null) return null;
  const ms = (m: RegExpExecArray): number => Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.round((ms(b) - ms(a)) / MS_MOT_NGAY);
}

/**
 * Bộ số điền vào công thức `formulaId` từ dòng `holding`, tính tới ngày `homNay` (ISO, ngày trên máy
 * người dùng — không phải `asOf` lúc build).
 *
 * - Số CP và giá vốn là số TỔNG HỢP của dòng (nhiều lô thì tổng số lượng và giá vốn bình quân).
 * - Thời gian nắm giữ đếm từ ngày mua (nhiều lô: ngày SỚM NHẤT, như cột Ngày mua của bảng). Tháng là
 *   ngày × 12 ÷ 365, làm tròn 2 chữ số lẻ, đúng cách ô ấy tự giải thích ("49 ngày là khoảng 1,61
 *   tháng"). Không có ngày mua, hay ngày mua chưa qua một ngày, thì KHÔNG điền ô thời gian: để số mặc
 *   định còn hơn bịa một kỳ nắm giữ (FR-06).
 * - Công thức không có trong bảng thì trả object rỗng.
 */
export function holdingInputs(
  formulaId: string,
  holding: Holding,
  homNay: string,
): Record<string, number> {
  const vai = O_NHAN_SO_DANH_MUC[formulaId];
  if (vai === undefined) return {};
  const out: Record<string, number> = {};
  if (vai.soCp !== undefined && holding.quantity > 0) out[vai.soCp] = holding.quantity;
  if (vai.giaMua !== undefined && holding.costPrice > 0) out[vai.giaMua] = holding.costPrice;

  const ngay = soNgayLich(holding.buyDate, homNay);
  if (ngay !== null && ngay >= 1) {
    if (vai.ngayNamGiu !== undefined) out[vai.ngayNamGiu] = ngay;
    if (vai.thangNamGiu !== undefined) {
      out[vai.thangNamGiu] = Math.round(((ngay * 12) / 365) * 100) / 100;
    }
  }
  return out;
}

/**
 * Ngày hôm nay theo giờ ĐỊA PHƯƠNG của máy, dạng ISO. Chỉ gọi trong effect hay trình xử lý sự kiện,
 * không lúc render: HTML dựng lúc build không biết ngày chạy (lệch hydration).
 */
export function homNayIso(now: Date = new Date()): string {
  const thang = String(now.getMonth() + 1).padStart(2, '0');
  const ngay = String(now.getDate()).padStart(2, '0');
  return `${String(now.getFullYear())}-${thang}-${ngay}`;
}
