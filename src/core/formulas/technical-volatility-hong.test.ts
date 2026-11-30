import { describe, expect, it } from 'vitest';

import { runFormula } from '../calc';
import type { SeriesRow } from '../price-series';
import { defaultInputs } from '../registry';
import { ATR_DAO_DONG_THUC, STOCHASTIC_K, TY_LE_KHOI_LUONG, VWAP } from './technical-volatility';

/*
 * Lỗi T8 của báo cáo kiểm tra 30/11/2026: phiên thiếu cao/thấp/khối lượng bị loại âm thầm, nên
 * phiên cuối mới chỉ có giá đóng cửa làm kết quả tả phiên TRƯỚC nó. Nay phiên hỏng nằm trong cửa
 * sổ tính thì báo MEANINGLESS; phiên hỏng nằm xa hơn cửa sổ vẫn được bỏ qua.
 */

function phien(i: number): SeriesRow {
  const close = 100 + i;
  return {
    date: `2026-01-${String(i + 1).padStart(2, '0')}`,
    open: close - 1,
    high: close + 2,
    low: close - 2,
    close,
    volume: 1000 + i,
  };
}

const DAY_DU: SeriesRow[] = Array.from({ length: 25 }, (_, i) => phien(i));

function tinh(module: typeof STOCHASTIC_K, bars: SeriesRow[]) {
  const inputs = { ...defaultInputs(module.spec), period: 5 };
  return runFormula(module, inputs, { asOf: '2026-11-30', bars });
}

describe('phiên hỏng trong cửa sổ không bị loại âm thầm (T8)', () => {
  it.each([
    ['stochastic-k', STOCHASTIC_K],
    ['vwap', VWAP],
    ['ty-le-khoi-luong', TY_LE_KHOI_LUONG],
    ['atr-dao-dong-thuc', ATR_DAO_DONG_THUC],
  ])('%s: phiên cuối chỉ có giá đóng cửa thì báo lỗi, không tả phiên trước', (_ten, module) => {
    const bars = DAY_DU.map((b) => ({ ...b }));
    const cuoi = bars[bars.length - 1] as SeriesRow;
    bars[bars.length - 1] = { ...cuoi, high: null, low: null, volume: null };
    const out = tinh(module, bars);
    expect(out.value).toBeNull();
    expect(out.warning?.code).toBe('MEANINGLESS');
  });

  it('stochastic-k: phiên hỏng nằm xa ngoài cửa sổ vẫn được bỏ qua', () => {
    const bars = DAY_DU.map((b) => ({ ...b }));
    bars[0] = { ...(bars[0] as SeriesRow), high: null, low: null };
    const out = tinh(STOCHASTIC_K, bars);
    expect(out.value).not.toBeNull();
  });
});
