import { describe, expect, it } from 'vitest';

import { ALL_FORMULAS } from './formulas';
import {
  bangChiSo,
  chiSoCuaPhang,
  chuPhang,
  kyHieuCuaNhan,
  kyHieuCuaO,
  nhanCoKyHieu,
  tachChiSoLatex,
  tachNhanChiSo,
} from './o-ky-hieu';
import { kyHieuPhangEn, latexEn } from './latex-en';

/** `rd` của Gửi quay vòng là lãi kỳ dài, không phải chi phí nợ của WACC — xem `input-symbols.test.ts`. */
const KY_HIEU_EN_RIENG: Readonly<Record<string, string>> = {
  'gui-quay-vong.shortRate': 'rshort',
  'gui-quay-vong.longRate': 'rlong',
};
import type { FormulaSpec } from './registry/types';

function spec(id: string): FormulaSpec {
  const found = ALL_FORMULAS.find((s) => s.id === id);
  if (found === undefined) throw new Error(`không có ${id}`);
  return found;
}

function latexCua(id: string, key: string): string | undefined {
  const s = spec(id);
  const k = kyHieuCuaO(s, key);
  return k === null ? undefined : s.symbols?.[k]?.latex;
}

describe('ô nhập → dòng bảng ký hiệu', () => {
  it('WACC: mỗi ô ứng với đúng ký hiệu ghi ở cuối nhãn', () => {
    expect(latexCua('wacc', 'equity')).toBe('E');
    expect(latexCua('wacc', 'debt')).toBe('D');
    expect(latexCua('wacc', 'costEquity')).toBe('r_e');
    expect(latexCua('wacc', 'costDebt')).toBe('r_d');
    expect(latexCua('wacc', 'taxRate')).toBe('t');
  });

  it('hình viết bằng chữ: nhãn không có ký hiệu thì khớp cả nhãn với dòng `\\text{…}`', () => {
    const s = spec('thanh-toan-hien-hanh');
    for (const v of s.variables) {
      const k = kyHieuCuaO(s, v.key);
      expect(k, v.key).not.toBeNull();
      expect(chuPhang(s.symbols?.[k ?? -1]?.latex ?? '')).toBe(v.label.vi);
    }
  });

  it('nhóm lặp: ô "(C1)" ứng với dòng `C_i`, ô "(r2)" với dòng `r_k`, không lẫn `r_{G}`', () => {
    expect(latexCua('gia-von-trung-binh-dca', 'amount1')).toBe('C_i');
    expect(latexCua('gia-von-trung-binh-dca', 'price2')).toBe('P_i');
    expect(latexCua('loi-suat-trung-binh-hinh-hoc', 'r2')).toBe('r_k');
  });

  it('ô không ứng với dòng nào thì trả null, không đoán', () => {
    // `h` chỉ là chỉ số dưới của r̄₊ và r̄₋, không có dòng riêng.
    expect(kyHieuCuaO(spec('ty-so-thang-thua'), 'threshold')).toBeNull();
    // Ô đếm đợt của DCA không có ký hiệu trên nhãn và không có dòng.
    expect(kyHieuCuaO(spec('gia-von-trung-binh-dca'), 'lots')).toBeNull();
    expect(kyHieuCuaO(spec('wacc'), 'khong-co')).toBeNull();
  });

  /*
   * Quét cả Registry: ô đã khớp thì dòng khớp phải mang ĐÚNG chữ của nhãn (hay gốc của nó, ở nhóm lặp).
   * Một ô trỏ nhầm dòng thì khung chú thích nói sai với người dùng về con số họ đang gõ.
   */
  it('cả 111 công thức: ô nào có dòng thì đúng dòng của chính nó', () => {
    let soO = 0;
    for (const s of ALL_FORMULAS) {
      for (const v of s.variables) {
        const k = kyHieuCuaO(s, v.key);
        if (k === null) continue;
        soO += 1;
        const phang = chuPhang(s.symbols?.[k]?.latex ?? '').trim();
        const ky = kyHieuCuaNhan(v.label.vi) ?? v.label.vi.trim();
        const goc = ky.replace(/\d+$/, '');
        expect(phang === ky || (phang.startsWith(goc) && phang.length === goc.length + 1)).toBe(
          true,
        );
      }
    }
    // Đo ngày 28/10/2026: 215 trên 269 ô ứng với một dòng của bảng ký hiệu. 216 ngày 13/11/2026: ô
    // Tiền và đầu tư ngắn hạn của `gia-tri-noi-tai-fcff` ứng với dòng cùng tên (và 270 ô, vì ô nợ ròng tách đôi).
    expect(soO).toBe(217);
  });
});

/*
 * Tên ô cắt quanh phần ký hiệu — chỗ đặt nút mở khung chú thích trong khung "Lấy số liệu ở đâu"
 * (28/10/2026, chủ dự án khoanh '(TSNH)' và '(N)' của `ncav-tren-co-phieu`).
 */
describe('nhanCoKyHieu — phần nào của tên ô là ký hiệu', () => {
  it('NCAV: "(TSNH)" và "(N)" ở cuối tên; "Tổng nợ phải trả" không có dòng nào nên in trơn', () => {
    const s = spec('ncav-tren-co-phieu');
    expect(nhanCoKyHieu(s, 'currentAssets')).toEqual({
      sym: s.symbols?.findIndex((r) => r.latex === '\\text{TSNH}'),
      vi: { truoc: 'Tài sản ngắn hạn ', kyHieu: '(TSNH)', sau: '' },
      /*
       * Hình tiếng Anh viết TSNH bằng chữ 'Current assets' (05/11/2026, `latex-en.ts`), nên nhãn tiếng Anh
       * là đúng cụm ấy, không ngoặc, và cả tên là điểm chạm — như 'Vốn chủ sở hữu' ở bản tiếng Việt.
       */
      en: { truoc: '', kyHieu: 'Current assets', sau: '' },
    });
    expect(nhanCoKyHieu(s, 'shares')?.vi.kyHieu).toBe('(N)');
    expect(nhanCoKyHieu(s, 'totalLiabilities')).toBeNull();
  });

  it('ký hiệu mở đầu tên ("EPS - …"): điểm chạm là đúng chữ EPS, phần giải nghĩa sau là chữ trơn', () => {
    expect(nhanCoKyHieu(spec('pe'), 'eps')).toMatchObject({
      vi: { truoc: '', kyHieu: 'EPS', sau: ' - lợi nhuận trên mỗi cổ phiếu' },
      en: { truoc: '', kyHieu: 'EPS', sau: ' - earnings per share' },
    });
  });

  it('hình viết tên ô bằng chữ: cả tên là điểm chạm, ở cả hai ngôn ngữ', () => {
    const s = spec('thanh-toan-hien-hanh');
    for (const v of s.variables) {
      const nhan = nhanCoKyHieu(s, v.key);
      expect(nhan?.vi).toEqual({ truoc: '', kyHieu: v.label.vi, sau: '' });
      expect(nhan?.en).toEqual({ truoc: '', kyHieu: v.label.en, sau: '' });
    }
  });

  /*
   * Ba khúc ghép lại phải ra ĐÚNG tên ô, không thiếu không thừa một ký tự: khung "?" in ba khúc liền
   * nhau thay cho tên. Và bản tiếng Anh phải cắt ra ĐÚNG BẢN TIẾNG ANH của ký hiệu ấy — từ 05/11/2026
   * hình tiếng Anh dịch chỉ số tiếng Việt ('(Pmua)' thành '(Pbuy)'), nên "cùng một ký hiệu" nghĩa là cùng
   * một dòng bảng ký hiệu đọc ở hai thứ tiếng, không còn là cùng chữ.
   */
  it('cả 111 công thức: ba khúc ghép ra đúng tên ô, hai ngôn ngữ cùng một ký hiệu', () => {
    let soO = 0;
    for (const s of ALL_FORMULAS) {
      for (const v of s.variables) {
        const nhan = nhanCoKyHieu(s, v.key);
        expect(nhan?.sym ?? null, `${s.id}.${v.key}`).toBe(kyHieuCuaO(s, v.key));
        if (nhan === null) continue;
        soO += 1;
        for (const lang of ['vi', 'en'] as const) {
          const k = nhan[lang];
          expect(k.truoc + k.kyHieu + k.sau, `${s.id}.${v.key} ${lang}`).toBe(v.label[lang]);
          expect(k.kyHieu.trim(), `${s.id}.${v.key} ${lang}`).not.toBe('');
        }
        if (nhan.vi.kyHieu !== v.label.vi) {
          const vi = /^\((.+)\)$/.exec(nhan.vi.kyHieu)?.[1];
          const enKy =
            vi === undefined
              ? undefined
              : (KY_HIEU_EN_RIENG[`${s.id}.${v.key}`] ?? kyHieuPhangEn(vi));
          // Hình tiếng Anh viết bằng chữ ('Net income') thì nhãn tiếng Anh là chữ ấy, cả tên là điểm chạm.
          const mongDoi =
            vi === undefined ? nhan.vi.kyHieu : enKy === v.label.en ? v.label.en : `(${enKy})`;
          expect(nhan.en.kyHieu, `${s.id}.${v.key}`).toBe(mongDoi);
        }
      }
    }
    expect(soO).toBe(217);
  });
});

/*
 * Sheet 197 (16/12/2026; phạm vi chủ dự án chọn 23/12/2026): hình vẽ `r_d` mà nhãn ô ghi "(rd)". Nhãn
 * giữ chuỗi viết liền; lúc vẽ thì tách gốc và chỉ số dưới từ đúng dòng bảng ký hiệu.
 */
describe('chỉ số dưới của ký hiệu trong tên ô', () => {
  it('tách gốc và chỉ số dưới từ dòng bảng ký hiệu', () => {
    expect(tachChiSoLatex('r_d')).toEqual({ goc: 'r', duoi: 'd' });
    expect(tachChiSoLatex('P_{mua}')).toEqual({ goc: 'P', duoi: 'mua' });
    expect(tachChiSoLatex('r_{danh\\,nghia}')).toEqual({ goc: 'r', duoi: 'danh nghia' });
    expect(tachChiSoLatex('\\beta_p')).toEqual({ goc: 'β', duoi: 'p' });
    expect(tachChiSoLatex('S_{ps}')).toEqual({ goc: 'S', duoi: 'ps' });
    // Không có chỉ số dưới, có mũ, gạch trên: in trơn.
    expect(tachChiSoLatex('E')).toBeNull();
    expect(tachChiSoLatex('x^2')).toBeNull();
    expect(tachChiSoLatex('\\overline{r}_h')).toBeNull();
  });

  it('cắt tên ô quanh ngoặc cuối; ô của nhóm lặp mang số đợt làm chỉ số', () => {
    const bang = bangChiSo(['r_d', 'C_i', 'E']);
    expect(tachNhanChiSo('Chi phí nợ vay (rd)', bang)).toEqual({
      truoc: 'Chi phí nợ vay ',
      goc: 'r',
      duoi: 'd',
    });
    expect(tachNhanChiSo('Tiền mua đợt 4 (C4)', bang)).toEqual({
      truoc: 'Tiền mua đợt 4 ',
      goc: 'C',
      duoi: '4',
    });
    expect(tachNhanChiSo('Vốn chủ sở hữu (E)', bang)).toBeNull();
    expect(tachNhanChiSo('Giá thị trường', bang)).toBeNull();
    expect(chiSoCuaPhang('rd', bang)).toEqual({ goc: 'r', duoi: 'd' });
  });

  it('mọi ô có ký hiệu chỉ số dưới trong hình đều tách được, ở cả hai ngôn ngữ', () => {
    let soO = 0;
    for (const spec of ALL_FORMULAS) {
      const dong = (spec.symbols ?? []).map((symbol) => symbol.latex);
      const vi = bangChiSo(dong);
      const en = bangChiSo(dong.map((latex) => latexEn(latex, spec.id)));
      for (const o of spec.variables) {
        const a = tachNhanChiSo(o.label.vi, vi);
        const b = tachNhanChiSo(o.label.en, en);
        expect(a === null, `${spec.id}.${o.key}: vi và en phải cùng có hoặc cùng không`).toBe(
          b === null,
        );
        if (a !== null) soO += 1;
        const hang = kyHieuCuaO(spec, o.key);
        const latex = hang === null ? '' : (spec.symbols?.[hang]?.latex ?? '');
        if (kyHieuCuaNhan(o.label.vi) !== null && tachChiSoLatex(latex) !== null) {
          expect(a, `${spec.id}.${o.key} (${latex})`).not.toBeNull();
        }
      }
    }
    // Đo 23/12/2026: 47 ô. Số đổi khi thêm hay bớt ô mang ký hiệu có chỉ số dưới.
    expect(soO).toBe(47);
  });
});
