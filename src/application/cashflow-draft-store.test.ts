import { describe, expect, it } from 'vitest';

import { parseCashflowDraft, serializeCashflowDraft } from './cashflow-draft-store';

describe('cashflow-draft-store', () => {
  it('khứ hồi giữ cả dòng đang gõ dở', () => {
    const rows = [
      { date: '2025-01-01', amount: -10_000_000 },
      { date: '01/0', amount: null },
      { date: '', amount: 5.5 },
    ];
    const raw = serializeCashflowDraft(rows);
    expect(parseCashflowDraft(raw)).toEqual(rows);
  });

  it('bảng toàn dòng trống thì không cất gì', () => {
    expect(
      serializeCashflowDraft([
        { date: '', amount: null },
        { date: '', amount: null },
      ]),
    ).toBeNull();
  });

  it('rác thì ra mảng rỗng, không ném, không biến thành 0', () => {
    expect(parseCashflowDraft(null)).toEqual([]);
    expect(parseCashflowDraft('{hỏng')).toEqual([]);
    expect(parseCashflowDraft('{"a":1}')).toEqual([]);
    expect(parseCashflowDraft('[1,"x",null,{"date":"2025-01-01","amount":"7"}]')).toEqual([
      { date: '2025-01-01', amount: null },
    ]);
  });
});
