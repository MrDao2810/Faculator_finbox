import { describe, expect, it } from 'vitest';
import { chuTiLe } from './substitution-cay';

/*
 * Sheet 201 (23/12/2026): dải thay số của công thức trả % kết thúc bằng số thập phân như hình
 * ("= 0,0485 = 4,85 %"), không còn "× 100". `chuTiLe` dời dấu phẩy của chuỗi % đã in, nên hai con số
 * trên dải là MỘT con số viết hai cách, không làm tròn lần hai.
 */
describe('chuTiLe — chuỗi % đã in thành tỷ lệ thập phân', () => {
  it.each([
    ['14,87', '0,1487'],
    ['4,85', '0,0485'],
    ['0,5', '0,005'],
    ['100', '1'],
    ['250', '2,5'],
    ['2.129,58', '21,2958'],
    ['123.456', '1.234,56'],
    ['−19,87', '−0,1987'],
    ['0', '0'],
  ])('%s %% → %s', (vao, ra) => {
    expect(chuTiLe(vao)).toBe(ra);
  });

  it('chuỗi không phải số thì trả lại nguyên văn', () => {
    expect(chuTiLe('_ _')).toBe('_ _');
  });
});
