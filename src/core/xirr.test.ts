import { describe, expect, it } from 'vitest';

import { xirr, xirrNghiemKhac } from './xirr';

/** Ba dòng tiền của lỗi T1 (báo cáo kiểm tra 30/11/2026): −100, +230, −132 cách nhau đúng một năm. */
const HAI_NGHIEM = [
  { date: '2026-01-01', amount: -100 },
  { date: '2027-01-01', amount: 230 },
  { date: '2028-01-01', amount: -132 },
];

describe('xirrNghiemKhac() — báo nghiệm thứ hai (T1)', () => {
  it('dòng tiền đổi dấu hai lần có hai nghiệm: 10% và 20%', () => {
    const chinh = xirr(HAI_NGHIEM);
    expect(chinh).not.toBeNull();
    expect(chinh as number).toBeCloseTo(0.1, 3);
    const khac = xirrNghiemKhac(HAI_NGHIEM, chinh as number);
    expect(khac).toHaveLength(1);
    expect(khac[0] as number).toBeCloseTo(0.2, 3);
  });

  it('dòng tiền chỉ đổi dấu một lần có nghiệm duy nhất: không báo gì', () => {
    const flows = [
      { date: '2026-01-01', amount: -1000 },
      { date: '2027-01-01', amount: 1100 },
    ];
    const chinh = xirr(flows) as number;
    expect(xirrNghiemKhac(flows, chinh)).toEqual([]);
  });

  it('ít hơn ba dòng thì không có nghiệm thứ hai', () => {
    const flows = [
      { date: '2026-01-01', amount: -1000 },
      { date: '2026-07-01', amount: 1100 },
    ];
    expect(xirrNghiemKhac(flows, 0.2)).toEqual([]);
  });
});
