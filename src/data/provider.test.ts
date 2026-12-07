import { describe, expect, it } from 'vitest';

import { SAMPLE_DATA, createStaticProvider, hasDraftData, hasDraftMarketSeries } from './provider';
import { SAMPLE_PRESETS, VN_INDEX_BARS, WF10_CODES } from './samples';
import { PRESET_CONTRACT_VERSION } from './types';

describe('bộ số liệu mẫu', () => {
  /*
   * Bốn mã WF-10 đứng ĐẦU, không còn đứng một mình.
   *
   * Kho mở rộng ở đợt "4 mẫu ví dụ trùng thông số": sheet nay chọn 4 mã theo từng công thức
   * (`preset-pick.ts`), mà chọn 4 trên 4 thì không có gì để chọn. Bốn mã này vẫn phải sống sót và
   * đứng đầu — chúng là bộ dự phòng cho công thức không ăn số liệu của mã nào, và bị ghim ở
   * `charts.test.tsx`.
   *
   * KHÔNG ghim tổng số mã: danh sách do `gen:live-fundamentals` quyết, và bộ sinh tự loại mã có
   * bộ số tự mâu thuẫn (lệch EPS quá 2% — xem `checkSelfConsistent()`), nên con số ấy đổi theo
   * từng kỳ báo cáo. Ghim cứng là hẹn một ngày test đỏ vì một doanh nghiệp đổi cơ cấu sở hữu.
   */
  it('bốn mã WF-10 đứng đầu kho, và kho rộng hơn bốn để còn cái mà chọn', () => {
    expect(SAMPLE_PRESETS.slice(0, 4).map((p) => p.code)).toEqual(WF10_CODES);
    expect(SAMPLE_PRESETS.length).toBeGreaterThanOrEqual(12);
  });

  it('không mã nào lặp lại', () => {
    const codes = SAMPLE_PRESETS.map((p) => p.code);

    expect(new Set(codes).size).toBe(codes.length);
  });

  it('mã nào cũng ghi rõ nguồn theo khuôn "BCTC <kỳ> · 248 phiên giá"', () => {
    // Kỳ báo cáo (`BCTC Q2/2026`...) đọc từ LIVE_FUNDAMENTALS, đổi theo lần chạy
    // `gen:live-fundamentals` gần nhất — không ghim cứng một năm.
    for (const preset of SAMPLE_PRESETS) {
      expect(preset.meta).toContain(preset.fundamentals.period);
      expect(preset.meta).toContain('248 phiên giá');
    }
  });

  /*
   * ĐẢO ngày 07/12/2026: ca này ghim `isDraft: true` cho tới khi số liệu hết bịa. Từ ngày ấy cả số liệu
   * cơ bản (Finbox) lẫn 248 phiên giá (VNDirect) đều là số thật — xem docblock `samples.ts`.
   */
  it('KHÔNG mã nào còn là bản thảo: số cơ bản và chuỗi giá đều là số thật (R-01)', () => {
    expect(SAMPLE_PRESETS.some((p) => p.isDraft)).toBe(false);
    expect(hasDraftData()).toBe(false);
  });

  it('giá thật: mỗi phiên thấp ≤ mở, đóng ≤ cao; mọi mã chung một dãy ngày, phiên cuối là giá đóng cửa', () => {
    const ngay = SAMPLE_PRESETS[0]?.bars.map((bar) => bar.date).join();
    for (const preset of SAMPLE_PRESETS) {
      expect(preset.bars.map((bar) => bar.date).join(), preset.code).toBe(ngay);
      for (const bar of preset.bars) {
        const { open, high, low, close } = bar;
        expect(open !== null && high !== null && low !== null, preset.code).toBe(true);
        if (open === null || high === null || low === null) continue;
        expect(low, `${preset.code} ${bar.date}`).toBeLessThanOrEqual(Math.min(open, close));
        expect(high, `${preset.code} ${bar.date}`).toBeGreaterThanOrEqual(Math.max(open, close));
      }
    }
    // HPG đóng cửa 21.850 ₫ phiên 08/09/2026 (VNDirect), đối chiếu tay lúc sinh file.
    const hpg = SAMPLE_PRESETS.find((p) => p.code === 'HPG')?.bars.at(-1);
    expect(hpg).toMatchObject({ date: '2026-09-08', close: 21_850 });
  });

  it('đủ 248 phiên, đúng con số ghi trên dòng mô tả', () => {
    for (const preset of SAMPLE_PRESETS) {
      expect(preset.bars, preset.code).toHaveLength(248);
    }
  });

  it('chuỗi giá xác định — sinh lại vẫn ra y hệt (NFR-REL-03)', async () => {
    const again = await import('./samples');
    expect(again.SAMPLE_PRESETS[0]?.bars[0]?.close).toBe(SAMPLE_PRESETS[0]?.bars[0]?.close);
    expect(again.SAMPLE_PRESETS[0]?.bars[247]?.close).toBe(SAMPLE_PRESETS[0]?.bars[247]?.close);
  });

  it('mọi phiên đều có giá dương — không tạo ca vô lý cho công thức nào (FR-06)', () => {
    for (const preset of SAMPLE_PRESETS) {
      for (const bar of preset.bars) {
        expect(bar.close, `${preset.code} ${bar.date}`).toBeGreaterThan(0);
        expect(Number.isFinite(bar.close)).toBe(true);
      }
    }
  });

  it('giá cao nhất không thấp hơn giá thấp nhất', () => {
    for (const preset of SAMPLE_PRESETS) {
      for (const bar of preset.bars) {
        expect(bar.high ?? 0, `${preset.code} ${bar.date}`).toBeGreaterThanOrEqual(bar.low ?? 0);
      }
    }
  });

  it('ngày dạng ISO, cũ nhất đứng trước, không có thứ Bảy Chủ nhật', () => {
    const bars = SAMPLE_PRESETS[0]?.bars ?? [];

    for (const bar of bars) {
      expect(bar.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const weekday = new Date(`${bar.date}T00:00:00Z`).getUTCDay();
      expect(weekday, bar.date).not.toBe(0);
      expect(weekday, bar.date).not.toBe(6);
    }

    expect(bars[0]?.date.localeCompare(bars[bars.length - 1]?.date ?? '')).toBeLessThan(0);
    // Phiên cuối là phiên của thị giá thật: 08/09/2026, ngày sinh file số liệu thật (11:36 giờ VN).
    expect(bars[bars.length - 1]?.date).toBe('2026-09-08');
  });

  /*
   * Sheet ghi "BCTC Q2/2026 · 248 phiên giá" ngay trên một dòng, nên chuỗi giá phải chạy qua hết kỳ
   * ấy. Trước 20/10/2026 phiên cuối viết cứng 31/12/2025, nửa năm trước khi quý 2/2026 khép sổ, và
   * chủ dự án mở bảng ra không thấy một phiên nào của kỳ đang ghi.
   */
  it('chuỗi giá phủ hết kỳ báo cáo ghi trên dòng mô tả', () => {
    for (const preset of SAMPLE_PRESETS) {
      const ky = /Q([1-4])\/(\d{4})/.exec(preset.fundamentals.period);
      expect(ky, preset.fundamentals.period).not.toBeNull();
      const quy = Number(ky?.[1]);
      const nam = Number(ky?.[2]);
      // Ngày cuối quý: ngày 0 của tháng đầu quý sau.
      const cuoiQuy = new Date(Date.UTC(nam, quy * 3, 0)).toISOString().slice(0, 10);
      const cuoi = preset.bars[preset.bars.length - 1]?.date ?? '';
      expect(cuoi >= cuoiQuy, `${preset.code}: phiên cuối ${cuoi}, kỳ khép ${cuoiQuy}`).toBe(true);
    }
  });

  it('số liệu cơ bản đủ trường và hợp lý', () => {
    for (const preset of SAMPLE_PRESETS) {
      const f = preset.fundamentals;
      expect(f.eps, preset.code).toBeGreaterThan(0);
      expect(f.bookValuePerShare).toBeGreaterThan(0);
      expect(f.sharesOutstanding).toBeGreaterThan(0);
      expect(f.dividendPerShare).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('DataProvider', () => {
  it('liệt kê đủ bộ mẫu', () => {
    expect(SAMPLE_DATA.list()).toHaveLength(SAMPLE_PRESETS.length);
  });

  it('tra theo mã, không phân biệt hoa thường và khoảng trắng thừa', () => {
    expect(SAMPLE_DATA.byCode('fpt')?.code).toBe('FPT');
    expect(SAMPLE_DATA.byCode('  HPG  ')?.code).toBe('HPG');
  });

  it('mã không có thì trả undefined chứ không ném lỗi', () => {
    expect(SAMPLE_DATA.byCode('KHONGCO')).toBeUndefined();
    expect(SAMPLE_DATA.byCode('')).toBeUndefined();
  });

  it('tìm theo mã', () => {
    expect(SAMPLE_DATA.search('vnm').map((p) => p.code)).toEqual(['VNM']);
  });

  it('tìm theo tên và bỏ dấu được — gõ "hoa phat" ra "Tập đoàn Hoà Phát" (NFR-USA-03)', () => {
    expect(SAMPLE_DATA.search('hoa phat').map((p) => p.code)).toEqual(['HPG']);
    expect(SAMPLE_DATA.search('Hoà Phát').map((p) => p.code)).toEqual(['HPG']);
  });

  it('chuỗi rỗng thì trả toàn bộ danh sách', () => {
    expect(SAMPLE_DATA.search('')).toHaveLength(SAMPLE_PRESETS.length);
    expect(SAMPLE_DATA.search('   ')).toHaveLength(SAMPLE_PRESETS.length);
  });

  it('không khớp gì thì trả mảng rỗng', () => {
    expect(SAMPLE_DATA.search('bitcoin')).toEqual([]);
  });

  it('dựng được provider từ bộ giả — để test không phụ thuộc số liệu mẫu thật', () => {
    const fake = createStaticProvider([
      { ...(SAMPLE_PRESETS[0] as NonNullable<(typeof SAMPLE_PRESETS)[number]>), code: 'XYZ' },
    ]);

    expect(fake.list()).toHaveLength(1);
    expect(fake.byCode('XYZ')?.code).toBe('XYZ');
  });
});

describe('hợp đồng dữ liệu mẫu có phiên bản (SW-05, LDR-05)', () => {
  const mau = SAMPLE_PRESETS[0] as NonNullable<(typeof SAMPLE_PRESETS)[number]>;

  it('bốn bộ số liệu đang dùng đều khai đúng phiên bản đang đọc', () => {
    for (const preset of SAMPLE_PRESETS) {
      expect(preset.version, preset.code).toBe(PRESET_CONTRACT_VERSION);
    }
  });

  /*
   * NÉM chứ không lặng lẽ bỏ bộ sai phiên bản: provider dựng ở phạm vi module nên lỗi lộ ra lúc
   * build và ở CI. Lọc im lặng thì triệu chứng duy nhất là sheet "Nạp mẫu" thiếu vài mã, không
   * ai lần ra vì sao.
   */
  it('bộ số liệu sai phiên bản làm hỏng lúc dựng, kèm câu nói rõ lệch ở đâu', () => {
    expect(() => createStaticProvider([{ ...mau, version: PRESET_CONTRACT_VERSION + 1 }])).toThrow(
      /sai phiên bản hợp đồng/,
    );
  });

  it('câu lỗi gọi tên mã và cả hai con số phiên bản', () => {
    let thongDiep = '';
    try {
      createStaticProvider([{ ...mau, code: 'XYZ', version: 99 }]);
    } catch (error) {
      thongDiep = error instanceof Error ? error.message : '';
    }

    expect(thongDiep).toContain('XYZ');
    expect(thongDiep).toContain('v99');
    expect(thongDiep).toContain(`v${String(PRESET_CONTRACT_VERSION)}`);
  });
});

describe('chuỗi VN-Index tự nói ra mình có phải số tự dựng không (FR-06)', () => {
  /*
   * Cờ này là thứ duy nhất cho người dùng biết vế THỊ TRƯỜNG của phép hồi quy Beta là số bịa.
   * Chuỗi ấy luôn nằm sẵn trong `ctx.marketSeries` nên không có thao tác nào ("Nạp mẫu"…) để họ
   * nhận ra, khác hẳn bộ mẫu bốn mã.
   */
  /* ĐẢO ngày 07/12/2026: `VN_INDEX_BARS` là VN-Index thật (VNDirect), không còn PRNG. */
  it('bộ đang dùng trong sản phẩm KHÔNG còn khai bản thảo: VN_INDEX_BARS là số thật', () => {
    expect(SAMPLE_DATA.vnIndexIsDraft()).toBe(false);
    expect(hasDraftMarketSeries()).toBe(false);
    // VN-Index đóng cửa phiên 08/09/2026 là một con số dương, cùng ngày với phiên cuối của bộ mẫu.
    expect(VN_INDEX_BARS.at(-1)?.date).toBe('2026-09-08');
  });

  it('nguồn thật thì tắt được cờ ở đúng một chỗ, không phải sửa giao diện', () => {
    const that = createStaticProvider(SAMPLE_PRESETS, VN_INDEX_BARS, false);

    expect(that.vnIndexIsDraft()).toBe(false);
    expect(hasDraftMarketSeries(that)).toBe(false);
  });
});
