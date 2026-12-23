import { describe, expect, it } from 'vitest';

import { findFormulaModule } from '@/core/formulas';
import type { Holding } from '@/core/portfolio';

import { O_NHAN_SO_DANH_MUC, holdingInputs, homNayIso } from './holding-inputs';

const FPT: Holding = { code: 'FPT', quantity: 1_000, costPrice: 92_000, buyDate: '2026-11-04' };

/** Đơn vị mỗi vai phải mang — ô sai đơn vị là ô mang nghĩa khác, dù trùng tên khoá. */
const DON_VI: Record<string, string> = {
  soCp: 'CP',
  giaMua: '₫',
  thangNamGiu: 'tháng',
  ngayNamGiu: 'ngày',
};

describe('holdingInputs — số của Danh mục vào ô công thức (sheet 196)', () => {
  it('bảng ghim khớp Registry: khoá có thật, đúng đơn vị của vai', () => {
    for (const [id, vai] of Object.entries(O_NHAN_SO_DANH_MUC)) {
      const mod = findFormulaModule(id);
      expect(mod, id).toBeDefined();
      for (const [ten, khoa] of Object.entries(vai)) {
        const bien = mod?.spec.variables.find((v) => v.key === khoa);
        expect(bien, `${id}.${khoa}`).toBeDefined();
        expect(bien?.unit, `${id}.${khoa}`).toBe(DON_VI[ten]);
      }
    }
  });

  it('điền số CP, giá vốn và thời gian nắm giữ tính tới hôm nay', () => {
    // 04/11 → 23/12 là 49 ngày, đúng ví dụ ô Thời gian nắm giữ tự nêu: "49 ngày là khoảng 1,61 tháng".
    expect(holdingInputs('loi-nhuan-rong', FPT, '2026-12-23')).toEqual({
      quantity: 1_000,
      buyPrice: 92_000,
      months: 1.61,
    });
    expect(holdingInputs('loi-suat-quy-nam-theo-ngay', FPT, '2026-12-23')).toEqual({
      buyPrice: 92_000,
      days: 49,
    });
  });

  it('không có ngày mua, hay mua hôm nay, thì KHÔNG bịa thời gian nắm giữ', () => {
    expect(holdingInputs('phi-luu-ky', { ...FPT, buyDate: '' }, '2026-12-23')).toEqual({
      quantity: 1_000,
    });
    expect(holdingInputs('phi-luu-ky', { ...FPT, buyDate: '2026-12-23' }, '2026-12-23')).toEqual({
      quantity: 1_000,
    });
  });

  it('ô cùng tên khoá mà khác nghĩa không bị điền', () => {
    // `months` của lãi tiền gửi là kỳ hạn gửi; `shares` của EPS là số cổ phiếu lưu hành.
    expect(holdingInputs('lai-tien-gui', FPT, '2026-12-23')).toEqual({});
    expect(holdingInputs('eps-co-ban', FPT, '2026-12-23')).toEqual({});
  });

  it('homNayIso theo giờ địa phương', () => {
    expect(homNayIso(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
