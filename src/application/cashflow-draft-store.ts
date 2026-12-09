/**
 * Tầng APPLICATION — bảng dòng tiền XIRR đang gõ, giữ qua F5 trong một lượt xem.
 *
 * Lỗi nó chữa (09/12/2026): XIRR khai `variables: []`, nên bản nháp ô nhập (`input-draft-store.ts`,
 * chỉ cất `Record<string, number>`, bộ rỗng bị bỏ) không có gì để cất. Bảng dòng tiền lại là một
 * `useState` riêng của `FormulaDetail`, nên tải lại trang là bảng về hai dòng trống.
 *
 * `sessionStorage`, cùng vòng đời với mã đang chọn và chuỗi giá đang dùng: sống qua F5 và qua cú
 * sang bảng dữ liệu rồi Back, mất khi vào lại công thức từ màn khác (`clearVisitStores`). Cất CẢ dòng
 * đang gõ dở (ngày chưa thành ISO, ô số trống) — khác link chia sẻ, nơi chỉ ngày ISO được đi.
 *
 * LDR-04 · NFR-SEC-01: nằm trên máy, không gửi đi đâu.
 */
import type { CashflowRow } from '@/core/cashflow-series';

/** Đổi khoá khi cấu trúc đổi. */
export const CASHFLOW_DRAFT_KEY = 'ffb.cashflows.v1';

/** Trần số dòng, cùng mức link chia sẻ. */
const MAX_ROWS = 200;
/** Trần độ dài chữ ở ô ngày: chặn rác đọc từ máy người dùng. */
const MAX_DATE_CHARS = 20;

/** Chuỗi JSON để ghi. Bảng không có dòng nào chứa gì thì trả `null` (không cần cất). */
export function serializeCashflowDraft(rows: ReadonlyArray<CashflowRow>): string | null {
  const kept = rows
    .filter((row) => row.date !== '' || row.amount !== null)
    .slice(0, MAX_ROWS)
    .map((row) => ({
      date: row.date.slice(0, MAX_DATE_CHARS),
      amount: row.amount !== null && Number.isFinite(row.amount) ? row.amount : null,
    }));
  return kept.length === 0 ? null : JSON.stringify(kept);
}

/**
 * Đọc lại bảng. Không bao giờ ném: hỏng thì `[]`. Số không hữu hạn thành `null` (FR-06: không
 * bao giờ thành 0). Mỗi phần tử rác bị bỏ riêng chứ không làm mất cả bảng.
 */
export function parseCashflowDraft(raw: string | null | undefined): CashflowRow[] {
  if (raw === null || raw === undefined || raw.trim() === '') return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const rows: CashflowRow[] = [];
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) continue;
    const { date, amount } = item as { date?: unknown; amount?: unknown };
    const cleanDate = typeof date === 'string' ? date.slice(0, MAX_DATE_CHARS) : '';
    const cleanAmount = typeof amount === 'number' && Number.isFinite(amount) ? amount : null;
    if (cleanDate === '' && cleanAmount === null) continue;
    rows.push({ date: cleanDate, amount: cleanAmount });
    if (rows.length >= MAX_ROWS) break;
  }
  return rows;
}
