/**
 * Ngưỡng trần của kết quả ghép lãi (23/12/2026, sheet "Issue Faculator" dòng 200) — xem `tran-ket-qua.ts`.
 *
 * Gác bằng ĐO trên cả Registry: với từng công thức, đẩy từng ô (và từng cặp ô) tới hai đầu miền nhập và
 * sát cận dưới, rồi chạy `runFormula`. Không kết quả nào được in ra mà vượt ngưỡng của đơn vị nó: hoặc
 * nằm dưới ngưỡng, hoặc là lỗi. Đây là máy dò (hai ô một lúc), không phải chứng minh.
 */

import { describe, expect, it } from 'vitest';

import { runFormula } from './calc/run';
import type { CalcContext } from './calc/types';
import { FORMULA_MODULES } from './formulas';
import { MARKET_CONFIG } from './market';
import { scheduleOrDefault } from './market/resolve';
import { defaultInputs } from './registry/build';
import { TRAN_PHAN_TRAM, TRAN_TIEN_DONG, tranCuaDonVi, vuotTran } from './tran-ket-qua';

const CTX: CalcContext = { asOf: '2026-08-04', schedule: scheduleOrDefault(MARKET_CONFIG) };

/*
 * Bốn công thức là TỶ SỐ giữa hai ô, không ghép lãi: chỉ vượt 1 tỷ % khi mẫu số được gõ cực nhỏ (giá
 * vốn 0,1 ₫, doanh thu 1 ₫). Chủ dự án chốt ngưỡng cho "các công thức ghép lãi" (23/12/2026), nên bốn
 * công thức này chưa có ngưỡng; thêm cho chúng là một quyết định riêng.
 */
const TY_SO_NGOAI_LE = new Set(['roi', 'hpr', 'bien-loi-nhuan-gop', 'bien-an-toan']);

function modun(id: string) {
  const m = FORMULA_MODULES.find((f) => f.spec.id === id);
  if (m === undefined) throw new Error(`thiếu ${id}`);
  return m;
}

describe('ngưỡng trần của kết quả (tran-ket-qua.ts)', () => {
  it('quy đơn vị tiền có bậc về đồng; % có ngưỡng riêng; đơn vị khác không có ngưỡng', () => {
    expect(tranCuaDonVi('₫')).toBe(TRAN_TIEN_DONG);
    expect(tranCuaDonVi('₫/CP')).toBe(TRAN_TIEN_DONG);
    expect(tranCuaDonVi('tỷ ₫')).toBe(TRAN_TIEN_DONG / 1e9);
    expect(tranCuaDonVi('%')).toBe(TRAN_PHAN_TRAM);
    expect(tranCuaDonVi('lần')).toBeNull();
    expect(vuotTran(Number.POSITIVE_INFINITY, 'lần')).toBe(true);
    expect(vuotTran(2e9, 'tỷ ₫')).toBe(true);
    expect(vuotTran(-2e18, '₫')).toBe(true);
    expect(vuotTran(9e17, '₫')).toBe(false);
  });

  /* Đúng ca QA chụp: FV ~94,65%/năm trong 84 năm ra cỡ 10^33 ₫. */
  it('FV của ảnh QA báo lỗi, gắn dòng đỏ dưới ô Tỷ suất sinh lợi', () => {
    const m = modun('gia-tri-tuong-lai');
    const out = runFormula(m, { ...defaultInputs(m.spec), rate: 94.65, years: 84 }, CTX);
    expect(out.value).toBeNull();
    expect(out.warning?.code).toBe('MEANINGLESS');
    expect(out.warning?.field?.key).toBe('rate');
    expect(out.warning?.message.vi).toContain('1 tỷ tỷ đồng');
  });

  it('không công thức nào in ra kết quả vượt ngưỡng ở hai đầu miền nhập', () => {
    const vuot: string[] = [];
    for (const m of FORMULA_MODULES) {
      if (TY_SO_NGOAI_LE.has(m.spec.id)) continue;
      const base = defaultInputs(m.spec);
      const so = m.spec.variables.filter((v) => v.type === 'number');
      const muc = (v: (typeof so)[number]): number[] =>
        [v.max, v.min, v.min === undefined ? undefined : v.min + 0.1].filter(
          (x): x is number => x !== undefined,
        );
      const thu = (inputs: Record<string, number>, nhan: string): void => {
        const out = runFormula(m, inputs, CTX);
        if (out.value !== null && vuotTran(out.value, out.unit)) {
          vuot.push(`${m.spec.id} ${nhan}: ${String(out.value)} ${out.unit}`);
        }
      };
      for (const a of so) {
        for (const x of muc(a)) thu({ ...base, [a.key]: x }, `${a.key}=${String(x)}`);
        for (const b of so) {
          if (a === b) continue;
          for (const x of muc(a)) {
            for (const y of muc(b)) thu({ ...base, [a.key]: x, [b.key]: y }, `${a.key},${b.key}`);
          }
        }
      }
      const tatCa = { ...base };
      for (const v of so) if (v.max !== undefined) tatCa[v.key] = v.max;
      thu(tatCa, 'mọi ô ở max');
    }
    expect(vuot).toEqual([]);
  });

  it('ngoại lệ tỷ số vẫn còn vượt thật — bỏ khỏi danh sách khi có ngưỡng', () => {
    for (const id of TY_SO_NGOAI_LE)
      expect(
        FORMULA_MODULES.some((f) => f.spec.id === id),
        id,
      ).toBe(true);
  });

  /*
   * Tám công thức có luỹ thừa của số người dùng nhập. Mỗi công thức ở hai đầu miền nhập phải chạm
   * ngưỡng và báo lỗi gắn ô; nếu một công thức thôi chạm (miền nhập hẹp lại), bỏ nó khỏi danh sách.
   */
  it.each([
    ['lai-kep', { rate: 100, years: 100, principal: 100_000_000_000 }, 'rate'],
    ['gia-tri-tuong-lai', { rate: 94.65, years: 84 }, 'rate'],
    ['gui-quay-vong', { shortRate: 100, totalMonths: 1200, shortMonths: 1 }, 'shortRate'],
    ['ddm-hai-giai-doan', { growthStage1: 100, years: 100 }, 'growthStage1'],
    [
      'tong-loi-suat-tai-dau-tu',
      { priceGrowth: 100, dividendYield: 100, years: 100 },
      'priceGrowth',
    ],
    ['loi-suat-quy-nam-theo-ngay', { buyPrice: 1, sellPrice: 1_000_000, days: 1 }, 'days'],
    ['cagr', { start: 1, end: 1_000_000, years: 0.1 }, 'years'],
    ['loi-suat-nam-hoa', { periodReturn: 1000, periodsPerYear: 365 }, 'periodReturn'],
  ] as const)('%s chạm ngưỡng thì báo lỗi dưới ô %s', (id, patch, field) => {
    const m = modun(id);
    const out = runFormula(m, { ...defaultInputs(m.spec), ...patch }, CTX);
    expect(out.value).toBeNull();
    expect(out.warning?.field?.key).toBe(field);
  });
});
