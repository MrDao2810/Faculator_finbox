/**
 * Ma trận kiểm thử logic, lớp L2/L3 của đợt kiểm thử lại 111 công thức (02/12/2026).
 *
 * `field-condition.test.ts` đổi MỘT ô mỗi lần. Phép đo ở đây đổi HAI ô cùng lúc (mọi cặp ô, mỗi ô nhận
 * biên dưới, biên trên, 0 và gấp đôi số gốc) và đổi TẤT CẢ ô sang một biên, vì nhánh lỗi chỉ tới được
 * khi hai ô cùng xấu thì lưới một ô không thấy. Ba điều phải đúng ở mọi ô lưới, mọi công thức:
 *
 * 1. Không nhánh nào văng lỗi: `runFormula()` bắt `throw` và đổi thành câu "gặp lỗi ngoài dự kiến",
 *    nên một `throw` ngầm chỉ lộ ra ở đây (người dùng đọc câu đó thì không biết sửa ô nào).
 * 2. Kết quả là số hữu hạn, hoặc `null` kèm cảnh báo mang một trong sáu mã của WF-15 (FR-06).
 * 3. Thuần: gọi hai lần cùng bộ số cho cùng kết quả, từng chữ.
 */

import { describe, expect, it } from 'vitest';

import { runFormula } from '../calc/run';
import type { CalcContext } from '../calc/types';
import { isOutOfRange } from '../input-state';
import { MARKET_CONFIG } from '../market';
import { scheduleOrDefault } from '../market/resolve';
import { defaultInputs } from '../registry/build';
import type { FormulaSpec } from '../registry/types';
import type { VariableSpec } from '../types';
import { FORMULA_MODULES } from './index';

const CTX: CalcContext = { asOf: '2026-12-02', schedule: scheduleOrDefault(MARKET_CONFIG) };

const MA_HOP_LE = new Set([
  'DIVIDE_BY_ZERO',
  'MEANINGLESS',
  'MISSING_SERIES',
  'MODEL_VIOLATION',
  'INHERITED',
  'INCOMPLETE_INPUT',
]);

/** Câu `runFormula()` in khi bắt được một `throw` của `calc`. */
const CAU_LOI_NGOAI_DU_KIEN = 'Phép tính gặp lỗi ngoài dự kiến';

function ctxCuaViDu(spec: FormulaSpec): CalcContext {
  const ex = spec.example;
  return {
    ...CTX,
    series: ex.series,
    bars: ex.bars,
    marketSeries: ex.marketSeries,
    cashflows: ex.cashflows,
  };
}

/** Giá trị thử cho một ô: hai biên, 0, gấp đôi số gốc; ô chọn thì mọi lựa chọn. Chỉ lấy số gõ được. */
function bienCuaO(v: VariableSpec, d: number): number[] {
  const ung =
    v.options !== undefined
      ? v.options.map((o) => o.value)
      : [v.min, v.max, 0, d * 2].filter((x): x is number => x !== undefined);
  return [...new Set(ung)].filter((x) => Number.isFinite(x) && !isOutOfRange(x, v));
}

interface Loi {
  id: string;
  bo: string;
  vi: string;
}

function kiem(): { loi: Loi[]; soLan: number } {
  const loi: Loi[] = [];
  let soLan = 0;
  for (const formula of FORMULA_MODULES) {
    const spec = formula.spec;
    const ctx = ctxCuaViDu(spec);
    const goc = defaultInputs(spec);
    for (const base of [goc, { ...goc, ...spec.example.inputs }]) {
      const bien = spec.variables.map((v) => ({ v, gt: bienCuaO(v, base[v.key] ?? 0) }));

      const chay = (bo: Record<string, number>, ten: string) => {
        soLan++;
        const out = runFormula(formula, bo, ctx);
        const lai = runFormula(formula, bo, ctx);
        if (JSON.stringify(out) !== JSON.stringify(lai)) {
          loi.push({ id: spec.id, bo: ten, vi: 'hai lần gọi cho kết quả khác nhau' });
        }
        if (out.value === null) {
          if (out.warning === undefined || !MA_HOP_LE.has(out.warning.code)) {
            loi.push({ id: spec.id, bo: ten, vi: 'kết quả null không kèm cảnh báo hợp lệ' });
          } else if (out.warning.message.vi.startsWith(CAU_LOI_NGOAI_DU_KIEN)) {
            loi.push({ id: spec.id, bo: ten, vi: 'calc văng lỗi ngầm (throw)' });
          }
        } else if (!Number.isFinite(out.value)) {
          loi.push({ id: spec.id, bo: ten, vi: `giá trị không hữu hạn: ${String(out.value)}` });
        }
      };

      // Đổi hai ô cùng lúc.
      for (let i = 0; i < bien.length; i++) {
        for (let j = i + 1; j < bien.length; j++) {
          const a = bien[i];
          const b = bien[j];
          if (a === undefined || b === undefined) continue;
          for (const x of a.gt) {
            for (const y of b.gt) {
              chay({ ...base, [a.v.key]: x, [b.v.key]: y }, `${a.v.key}=${x}, ${b.v.key}=${y}`);
            }
          }
        }
      }

      // Đổi tất cả ô sang cùng một biên.
      const kieu: Array<[string, (v: VariableSpec, d: number) => number | undefined]> = [
        ['tất cả ô ở biên dưới', (v) => v.options?.[0]?.value ?? v.min],
        ['tất cả ô ở biên trên', (v) => v.options?.at(-1)?.value ?? v.max],
        ['tất cả ô bằng 0', () => 0],
      ];
      for (const [ten, lay] of kieu) {
        const bo: Record<string, number> = { ...base };
        for (const { v } of bien) {
          const x = lay(v, base[v.key] ?? 0);
          if (x !== undefined && !isOutOfRange(x, v)) bo[v.key] = x;
        }
        chay(bo, ten);
      }
    }
  }
  return { loi, soLan };
}

const KET_QUA = kiem();

describe('ma trận logic: đổi hai ô cùng lúc, và mọi ô cùng biên (111 công thức)', () => {
  it('phép đo có chạy: lưới không rỗng và phủ đủ 111 công thức', () => {
    expect(FORMULA_MODULES.length).toBe(111);
    expect(KET_QUA.soLan).toBeGreaterThan(5000);
  });

  it('không có chỗ nào văng lỗi ngầm, trả số không hữu hạn, mất cảnh báo hay không thuần', () => {
    if (KET_QUA.loi.length > 0) {
      const dong = KET_QUA.loi
        .slice(0, 60)
        .map((l) => `${l.id} | ${l.bo} | ${l.vi}`)
        .join('\n');
      throw new Error(`${KET_QUA.loi.length} chỗ:\n${dong}`);
    }
    expect(KET_QUA.loi).toEqual([]);
  });
});
