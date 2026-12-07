import { describe, expect, it } from 'vitest';

import type { CalcContext } from '../calc/types';
import { MARKET_CONFIG } from '../market';
import { scheduleOrDefault } from '../market/resolve';
import { defaultInputs } from '../registry/build';
import { findFormulaModule } from './index';

/**
 * R21 của `REVIEW-3.md`: năm lỗ với thuế suất dương bị từ chối, và câu gợi ý phải chỉ đúng lối thoát
 * của Damodaran là đặt thuế suất 0% cho năm lỗ (ca 0% vẫn tính được, xem `valuation-dcf.ts`).
 */
const CTX: CalcContext = { asOf: '2026-12-01', schedule: scheduleOrDefault(MARKET_CONFIG) };

describe('fcff: EBIT âm với thuế suất dương', () => {
  const found = findFormulaModule('fcff');
  if (found === undefined) throw new Error('thiếu công thức fcff');
  const mod = found;

  function chay(sua: Record<string, number>) {
    const inputs: Record<string, number> = { ...defaultInputs(mod.spec), ...sua };
    return mod.calc((key) => inputs[key] ?? Number.NaN, CTX);
  }

  it('gợi ý đặt thuế suất 0% cho năm lỗ, cả hai ngôn ngữ', () => {
    const out = chay({ ebit: -100, taxRate: 20 });
    expect(out.value).toBeNull();
    expect(out.warning?.fix?.vi).toMatch(/Thuế suất[^.]*0%/);
    expect(out.warning?.fix?.en).toMatch(/tax rate to 0%/);
  });

  it('đặt đúng thuế suất 0% thì tính được, như câu gợi ý hứa', () => {
    expect(chay({ ebit: -100, taxRate: 0 }).value).not.toBeNull();
  });
});
