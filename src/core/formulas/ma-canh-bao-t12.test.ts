import { describe, expect, it } from 'vitest';

import type { CalcContext } from '../calc/types';
import { MARKET_CONFIG } from '../market';
import { scheduleOrDefault } from '../market/resolve';
import { defaultInputs } from '../registry/build';
import { findFormulaModule } from './index';

/**
 * T12 của báo cáo kiểm tra 30/11/2026: năm chặn trả mã cảnh báo sai nguyên nhân. Luật chung, chủ dự án
 * chốt: `DIVIDE_BY_ZERO` chỉ khi có phép chia thật cho 0; số kỳ/số năm ≤ 0 mà không chia thì
 * `MEANINGLESS`. Gọi thẳng `calc` vì ô nhập chặn các số này trước khi tới đây.
 */
const CTX: CalcContext = { asOf: '2026-11-30', schedule: scheduleOrDefault(MARKET_CONFIG) };

function maLoi(id: string, sua: Record<string, number>): string | undefined {
  const mod = findFormulaModule(id);
  if (mod === undefined) throw new Error(`thiếu công thức ${id}`);
  const inputs: Record<string, number> = { ...defaultInputs(mod.spec), ...sua };
  const out = mod.calc((key) => inputs[key] ?? Number.NaN, CTX);
  expect(out.value).toBeNull();
  return out.warning?.code;
}

describe('T12 — mã cảnh báo đúng nguyên nhân', () => {
  it('loi-suat-nam-hoa: 0 kỳ một năm là vô nghĩa, không phải chia cho 0', () => {
    expect(maLoi('loi-suat-nam-hoa', { periodsPerYear: 0 })).toBe('MEANINGLESS');
  });

  it('tong-loi-suat-tai-dau-tu: 0 năm nắm giữ là vô nghĩa', () => {
    expect(maLoi('tong-loi-suat-tai-dau-tu', { years: 0 })).toBe('MEANINGLESS');
  });

  it('irr-nien-kim: 0 kỳ nhận tiền là vô nghĩa', () => {
    expect(maLoi('irr-nien-kim', { periods: 0 })).toBe('MEANINGLESS');
  });

  it('cagr: số năm âm là vô nghĩa, số năm 0 vẫn là chia cho 0 (1 ÷ t)', () => {
    expect(maLoi('cagr', { years: -2 })).toBe('MEANINGLESS');
    expect(maLoi('cagr', { years: 0 })).toBe('DIVIDE_BY_ZERO');
  });

  it('don-bay-tong-hop: EBIT = lãi vay = 0 là chia cho 0 thật; EBIT âm vẫn là vô nghĩa', () => {
    const mod = findFormulaModule('don-bay-tong-hop');
    if (mod === undefined) throw new Error('thiếu công thức');
    const d = defaultInputs(mod.spec);
    const revenue = d['revenue'] ?? 0;
    const variableCost = d['variableCost'] ?? 0;
    // Định phí bằng đúng phần đóng góp: EBIT = 0, lãi vay 0.
    expect(maLoi('don-bay-tong-hop', { fixedCost: revenue - variableCost, interest: 0 })).toBe(
      'DIVIDE_BY_ZERO',
    );
    expect(maLoi('don-bay-tong-hop', { fixedCost: revenue - variableCost + 1, interest: 0 })).toBe(
      'MEANINGLESS',
    );
  });
});
