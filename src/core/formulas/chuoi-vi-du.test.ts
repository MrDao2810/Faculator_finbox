import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * `src/test-setup.ts` nạp sẵn bảng 250 phiên cho mọi file test. Ở đây cần đúng trạng thái của trình
 * duyệt lúc mở trang: kho TRỐNG. `vi.resetModules()` cho một bản `chuoi-vi-du` mới tinh, và
 * `market-series-2026` mới tinh đăng ký vào chính bản ấy khi được import lại.
 */
afterEach(() => {
  vi.resetModules();
});

async function banMoi() {
  vi.resetModules();
  return import('./chuoi-vi-du');
}

describe('chuỗi giá ví dụ nạp trễ', () => {
  it('kho trống: siêu dữ liệu đọc được, mảng thì ném chứ không trả undefined', async () => {
    const m = await banMoi();
    expect(m.daNapChuoiViDu()).toBe(false);
    expect(m.FPT_2026.name).toBe('FPT');
    expect(m.FPT_2026.ticker).toBe('FPT');
    expect(() => m.FPT_2026.rows).toThrow(/chưa nạp/);
    expect(() => m.phienViDu('VNINDEX')).toThrow(/chưa nạp/);
  });

  it('hỏi "có ví dụ chuỗi không" mà không gọi getter, nên không ném khi kho trống', async () => {
    const m = await banMoi();
    const viDu = {
      get series(): ReadonlyArray<number> {
        return m.phienViDu('FPT');
      },
      get marketSeries(): ReadonlyArray<number> {
        return m.phienViDu('VNINDEX');
      },
    };
    expect(m.coChuoiViDu(viDu)).toBe(true);
    expect(m.coChuoiThiTruong(viDu)).toBe(true);
    expect(m.coChuoiViDu({ inputs: {} })).toBe(false);
    expect(m.coChuoiThiTruong({ inputs: {} })).toBe(false);
  });

  it('napChuoiViDu() nạp đủ ba chuỗi 250 phiên, cột đóng cửa khớp nến', async () => {
    const m = await banMoi();
    await m.napChuoiViDu();
    expect(m.daNapChuoiViDu()).toBe(true);
    for (const ma of ['FPT', 'VNINDEX', 'STB'] as const) {
      const nen = m.nenViDu(ma);
      expect(nen).toHaveLength(250);
      expect(m.phienViDu(ma)).toEqual(nen.map((r) => r.close));
    }
    expect(m.STB_2026.rows).toBe(m.nenViDu('STB'));
  });
});
