/**
 * Tầng APPLICATION — chỗ cất danh mục của màn WF-06 (gói WBS 3.4.1).
 *
 * Cùng khuôn với `recent-searches.ts` và `price-series-store.ts`: phần thuần nằm ở đây, không
 * import React, nên test được bằng Node; phần chạm `localStorage` do màn gọi trong `useEffect`.
 *
 * NFR-SEC-01 · COM-03: danh mục là thứ riêng tư nhất trong sản phẩm này — nó nói người dùng
 * đang giữ mã gì, bao nhiêu tiền. Không có tài khoản, không có backend, không gửi đi đâu.
 */

import { tongHopLo } from '@/core/portfolio';
import type { Holding, HoldingLot } from '@/core/portfolio';

/** Đổi khoá khi cấu trúc đổi, để bản cũ trong máy không làm hỏng bản mới. */
export const PORTFOLIO_KEY = 'ffb.portfolio.v1';

/** Trần số mã. Danh mục cá nhân dài hơn thế thì màn một cột không còn đọc nổi. */
export const MAX_HOLDINGS = 50;

/** Trần số lô của MỘT mã — chặn một bản lưu hỏng phình vô hạn. */
export const MAX_LOTS = 50;

/** Số hữu hạn hay `null`. Thứ gì khác đều thành `null` chứ không thành 0. */
function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Đọc mảng lô; lô nào thiếu số lượng hay giá hợp lệ thì bỏ. */
function parseLots(value: unknown): HoldingLot[] {
  if (!Array.isArray(value)) return [];
  const lots: HoldingLot[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;
    const quantity = numberOrNull(record.quantity);
    const costPrice = numberOrNull(record.costPrice);
    if (quantity === null || quantity <= 0 || costPrice === null || costPrice <= 0) continue;
    lots.push({
      quantity,
      costPrice,
      buyDate: typeof record.buyDate === 'string' ? record.buyDate.trim().slice(0, 10) : '',
    });
  }
  return lots.slice(0, MAX_LOTS);
}

/**
 * Đọc danh mục từ chuỗi JSON.
 *
 * TUYỆT ĐỐI không ném lỗi, và **bỏ hẳn** mã nào thiếu thứ bắt buộc (mã, số lượng, giá vốn)
 * thay vì điền 0 vào chỗ trống: một mã có số lượng 0 sẽ lặng lẽ kéo tỷ trọng của cả danh mục
 * lệch đi, còn một mã bị bỏ thì người dùng nhìn thấy ngay là thiếu.
 */
export function parseHoldings(raw: string | null | undefined): Holding[] {
  if (raw === null || raw === undefined || raw.trim() === '') return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const clean: Holding[] = [];
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;

    const code =
      typeof record.code === 'string' ? record.code.trim().toUpperCase().slice(0, 12) : '';
    const quantity = numberOrNull(record.quantity);
    const costPrice = numberOrNull(record.costPrice);

    /*
     * Số lượng LẺ (5,35) vẫn đọc vào, cố ý: trước 09/11/2026 form nhận số lẻ, và bỏ dòng ấy lúc đọc
     * là xoá mất khoản nắm giữ người dùng đã lưu. Mở Sửa thì form báo phải là số nguyên, người dùng
     * tự chữa. Luật số nguyên chỉ chặn ở cửa GHI (`addHolding`, `updateHolding`).
     */
    if (code === '' || quantity === null || quantity <= 0 || costPrice === null || costPrice <= 0) {
      continue;
    }

    const name = typeof record.name === 'string' ? record.name.trim().slice(0, 80) : '';

    /*
     * Các lô (07/12/2026): bỏ lô sai, không điền 0. Có từ hai lô hợp lệ thì ba số tổng hợp lấy từ
     * lô (bản lưu không tự mâu thuẫn); còn một lô hay không lô nào thì coi như không có `lots`.
     */
    const lots = parseLots(record.lots);
    const gop = lots.length >= 2 ? tongHopLo(lots) : null;

    clean.push({
      code,
      // Bản lưu cũ không có `name`; bỏ hẳn trường thay vì ghi chuỗi rỗng, để `?? code` ở màn
      // phân biệt được "chưa từng biết tên" với "tên rỗng".
      ...(name === '' ? {} : { name }),
      quantity: gop?.quantity ?? quantity,
      costPrice: gop?.costPrice ?? costPrice,
      buyDate:
        gop?.buyDate ??
        (typeof record.buyDate === 'string' ? record.buyDate.trim().slice(0, 10) : ''),
      beta: numberOrNull(record.beta),
      ...(gop === null ? {} : { lots }),
    });

    if (clean.length >= MAX_HOLDINGS) break;
  }

  return clean;
}

/**
 * Số cổ phiếu ghi xuống phải là số nguyên dương (09/11/2026): thị trường cổ phiếu Việt Nam không
 * mua bán phần lẻ của một cổ phiếu. Form chặn trước và nói lý do (`portfolio.errQuantityWhole`);
 * đây là lớp chắn thứ hai, từ chối im lặng như với số lượng không dương.
 */
function soLuongHopLe(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity > 0;
}

/** Chuỗi JSON để ghi vào localStorage. */
export function serializeHoldings(holdings: ReadonlyArray<Holding>): string {
  return JSON.stringify(holdings.slice(0, MAX_HOLDINGS));
}

/**
 * Thêm một mã.
 *
 * Mã đã có thì **thêm một LÔ mới** vào mã ấy (07/12/2026): vẫn một dòng trong bảng, nhưng mỗi lần
 * mua giữ ngày và giá riêng của nó. Trước đó hàm này cộng dồn số lượng, bình quân giá vốn và chỉ
 * giữ ngày sớm nhất — người dùng mất ngày từng lần mua và XIRR tính trên một mốc duy nhất.
 * Ba số `quantity` / `costPrice` / `buyDate` của dòng là số TỔNG HỢP của các lô (`tongHopLo`).
 * Quá `MAX_LOTS` lô thì từ chối im lặng, như trần số mã; màn chặn trước để nói được lý do.
 */
export function addHolding(list: ReadonlyArray<Holding>, holding: Holding): Holding[] {
  const code = holding.code.trim().toUpperCase();
  if (code === '' || !soLuongHopLe(holding.quantity) || holding.costPrice <= 0) return [...list];

  const existing = list.find((item) => item.code === code);
  if (existing === undefined) {
    if (list.length >= MAX_HOLDINGS) return [...list];
    const { lots: _bo, ...rest } = holding;
    return [...list, { ...rest, code }];
  }

  const oldLots: ReadonlyArray<HoldingLot> =
    existing.lots !== undefined && existing.lots.length > 0
      ? existing.lots
      : [{ quantity: existing.quantity, costPrice: existing.costPrice, buyDate: existing.buyDate }];
  if (oldLots.length >= MAX_LOTS) return [...list];

  const lots: HoldingLot[] = [
    ...oldLots,
    { quantity: holding.quantity, costPrice: holding.costPrice, buyDate: holding.buyDate },
  ];
  const gop = tongHopLo(lots);
  if (gop === null) return [...list];

  return list.map((item) =>
    item.code === code
      ? {
          ...item,
          // Tên mới ghi đè tên cũ nếu lần thêm này có; bản lưu cũ chưa có tên thì nhờ đây mà
          // được điền vào, không phải xoá đi thêm lại.
          ...(holding.name === undefined ? {} : { name: holding.name }),
          ...gop,
          lots,
          // Beta mới ghi đè beta cũ nếu có; không có thì giữ nguyên cái đang dùng.
          beta: holding.beta ?? item.beta ?? null,
        }
      : item,
  );
}

/**
 * Bỏ một lô của một mã (theo vị trí). Còn một lô thì dòng trở lại dạng không có `lots`; mã chỉ có
 * một lô (hoặc vị trí sai) thì trả bản sao nguyên vẹn — muốn bỏ cả mã thì dùng `removeHolding`.
 */
export function removeLot(list: ReadonlyArray<Holding>, code: string, index: number): Holding[] {
  const target = code.trim().toUpperCase();
  return list.map((item) => {
    if (item.code !== target || item.lots === undefined || item.lots.length < 2) return item;
    if (!Number.isInteger(index) || index < 0 || index >= item.lots.length) return item;
    const lots = item.lots.filter((_, i) => i !== index);
    const gop = tongHopLo(lots);
    if (gop === null) return item;
    const { lots: _cu, ...rest } = item;
    return { ...rest, ...gop, ...(lots.length >= 2 ? { lots } : {}) };
  });
}

/**
 * Sửa một mã đã có — **thay thế**, không cộng dồn.
 *
 * Vì sao phải có hàm riêng chứ không dùng lại `addHolding`: `addHolding` cố ý cộng dồn số lượng
 * và bình quân lại giá vốn, vì "thêm FPT lần nữa" nghĩa là mua thêm. Nhưng "sửa FPT" thì ngược
 * hẳn — người dùng đang **đính chính** con số cũ, thường vì gõ nhầm. Dùng chung một hàm thì sửa
 * 500 CP thành 300 CP sẽ ra 800 CP, tức đúng cái lỗi mà việc sửa sinh ra để chữa.
 *
 * Mã không có trong danh sách thì trả về bản sao nguyên vẹn: không tự thêm mới, vì lời gọi ấy
 * gần như chắc chắn là một lỗi lập trình chứ không phải ý định của người dùng.
 */
export function updateHolding(
  list: ReadonlyArray<Holding>,
  code: string,
  next: Omit<Holding, 'code'>,
): Holding[] {
  const target = code.trim().toUpperCase();
  if (!soLuongHopLe(next.quantity) || next.costPrice <= 0) return [...list];

  /*
   * Mã nhiều lô không sửa bằng ba ô tổng hợp: ghi đè sẽ xoá ngày từng lô. Chỉ tên và beta đổi được;
   * số lượng, giá, ngày sửa bằng cách bỏ lô rồi thêm lại.
   */
  return list.map((item) => {
    if (item.code !== target) return item;
    if (item.lots !== undefined && item.lots.length >= 2) {
      return {
        ...item,
        ...(next.name === undefined ? {} : { name: next.name }),
        beta: next.beta ?? null,
      };
    }
    const { lots: _bo, ...rest } = next;
    return { ...rest, code: target };
  });
}

/** Bỏ một mã khỏi danh mục. */
export function removeHolding(list: ReadonlyArray<Holding>, code: string): Holding[] {
  const target = code.trim().toUpperCase();
  return list.filter((item) => item.code !== target);
}
