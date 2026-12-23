/**
 * Tầng DOMAIN — nội dung của file PDF xuất ra (gói WBS 2.5.3, viết lại 17/11/2026).
 *
 * FR-22: xuất kết quả kèm biểu đồ và bảng biến.
 * FR-24: **miễn trừ đính kèm là bắt buộc, KHÔNG có tuỳ chọn tắt.** `buildExportDocument()` là cổng
 * duy nhất dựng nội dung file, và nó luôn kết thúc bằng khối `disclaimer`. Không có tham số nào bỏ
 * được khối ấy — cùng cách nghĩ với `ok()` giữ FR-06.
 *
 * ── Vì sao viết lại (17/11/2026) ──
 * Bản cũ có hai đường: PDF bằng `window.print()` (trên iOS/Android mở hộp in của hệ điều hành, file
 * ra hỏng hoặc không lưu được) và thẻ PNG vẽ tay. Chủ dự án bỏ PNG và đòi một file `.pdf` thật, tải
 * thẳng xuống trên mọi máy, mang: tên công thức · ý nghĩa · công thức + chú thích · số liệu đã nhập
 * và kết quả · bảng biến · bảng riêng của công thức · chuỗi giá đã nạp · giải thích cho người mới ·
 * bài tập (đáp án ở cuối file). Mọi bảng vẽ sẵn khung.
 *
 * Ở đây chỉ dựng NỘI DUNG, thành một dãy khối thuần dữ liệu; việc dàn trang và vẽ thuộc
 * `src/ui/sheets/pdf/`, nạp trễ lúc bấm Xuất. Module này kéo theo hai file nhóm công thức (lịch trả
 * nợ, phí) và bộ đọc dòng điền số, nên CHỈ được nạp qua `@/application/export-document` từ chunk nạp
 * trễ ấy — barrel chỉ xuất kiểu.
 *
 * File theo NGÔN NGỮ ĐANG HIỆN trên màn (11/12/2026, dòng 189 sheet Issue Faculator: "Ở chế độ English,
 * file PDF xuất ra vẫn hoàn toàn bằng tiếng Việt"). Trước đó file luôn tiếng Việt. Nay `options.locale`
 * chọn chữ: mọi tiêu đề mục, tên cột, nhãn, đơn vị, hình công thức (`latexEn`), câu miễn trừ
 * (`DISCLAIMER_EN`). Con số giữ kiểu Việt ở cả hai ngôn ngữ, như giao diện EN (CON-05). Chữ nào chưa có
 * bản tiếng Anh (câu hỏi bài tập của đợt đầu) rơi về tiếng Việt, đúng như màn làm.
 */

import type { CashflowRow } from './cashflow-series';
import type { CalcContext } from './calc/types';
import { DISCLAIMER_EN, DISCLAIMER_VI, DRAFT_DATA_NOTE_EN, DRAFT_DATA_NOTE_VI } from './disclaimer';
import { NO_VALUE, formatCalcOutput, formatIsoDate, formatNumber, unitLabel } from './format';
import { buildFeeBreakdown } from './formulas/fees';
import { amortisationFor } from './formulas/personal';
import { latexThanhChu } from './latex-chu';
import { latexEn } from './latex-en';
import { displaySeriesDate, type SeriesRow } from './price-series';
import { QUIZ_CHOICE_KEYS, type QuizItem, type QuizText } from './quiz/types';
import { arithmeticOf } from './quiz/worked-line';
import { variablesForLevel } from './registry/build';
import { isLaterRepeatSlot } from './registry/repeat';
import type { FormulaSpec } from './registry/types';
import type { CalcOutput, Level, VariableSpec } from './types';

export { DISCLAIMER_VI };

export interface ExportOptions {
  /** Kèm biểu đồ (FR-22). Nơi gọi đã trừ trường hợp màn không vẽ hình nào. */
  includeChart: boolean;
  /** Kèm bảng biến và phần giải thích cho người mới. */
  includeDetails: boolean;
  /** Chế độ hiển thị — quyết định bảng số liệu và bảng biến kê những biến nào (FR-09). */
  mode?: Level;
  /**
   * Người dùng vừa nạp một bộ số liệu MẪU (bản thảo). File rời khỏi ứng dụng, người nhận không có
   * cách nào khác để biết, nên file phải tự nói. Nơi gọi đặt theo trạng thái thật.
   */
  fromDraftData?: boolean;
  /** Ngôn ngữ đang hiện trên màn. Mặc định tiếng Việt. */
  locale?: NgonNguXuat;
}

export type NgonNguXuat = 'vi' | 'en';

/** Số liệu ngoài `inputs` mà màn đang giữ — có thì file mới in được bảng tương ứng. */
export interface ExportData {
  /** Chuỗi giá đang dùng; chỉ truyền khi công thức ăn chuỗi giá. */
  bars?: ReadonlyArray<SeriesRow> | null;
  /** Bảng dòng tiền của `xirr`. */
  cashflows?: ReadonlyArray<CashflowRow> | null;
  /** Ngữ cảnh tính — bảng phí của `loi-nhuan-rong` cần biểu phí đang dùng. */
  ctx?: CalcContext | null;
  /** Câu hỏi của khối Bài tập. */
  quiz?: ReadonlyArray<QuizItem> | null;
  /**
   * Mã cổ phiếu đang nạp trên màn (10/12/2026, góp ý tester dòng 190 sheet Issue Faculator: file in
   * "Giá thị trường (P) · EPS · Kết quả" mà không nói của mã nào, giá ngày nào). `priceDate` là ngày
   * của phiên giá cuối trong bộ số đã nạp, `fundamentalsAsOf` ngày đối chiếu số liệu tài chính; cả hai
   * dạng ISO hoặc dd/mm/yyyy, thiếu thì không in dòng ấy.
   */
  ticker?: {
    code: string;
    name?: string;
    priceDate?: string;
    fundamentalsAsOf?: string;
  } | null;
}

export type CanhLe = 'left' | 'right';

export interface ExportColumn {
  title: string;
  align: CanhLe;
  /** Tỷ lệ bề ngang tương đối giữa các cột. */
  weight: number;
}

export type ExportBlock =
  | { kind: 'title'; text: string }
  | { kind: 'subtitle'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'subheading'; text: string }
  | { kind: 'paragraph'; text: string; tone?: 'strong' | 'muted' | 'quote' }
  /** Hình công thức chính. Bộ vẽ chèn ảnh chụp nếu có; `fallback` là dòng chữ thay thế. */
  | { kind: 'formula'; fallback: string; expression: ReadonlyArray<string> }
  /** Kết quả, in nổi bật. */
  | { kind: 'result'; label: string; value: string }
  | {
      kind: 'table';
      columns: ReadonlyArray<ExportColumn>;
      rows: ReadonlyArray<ReadonlyArray<string>>;
      /** Số dòng cuối in đậm (dòng tổng). */
      boldLast?: number;
    }
  /**
   * Chỗ chèn ảnh biểu đồ. `title` là tên hình ĐANG hiện trên màn ("P/E theo Giá thị trường") — chỉ
   * trình duyệt biết người dùng đang chọn mục "Xem theo" nào, nên nó được điền lúc chụp, không phải ở đây.
   */
  | { kind: 'chart'; title?: string }
  /** Lựa chọn của câu hỏi, thụt lề. */
  | { kind: 'choice'; key: string; text: string }
  | { kind: 'disclaimer'; text: string };

export interface ExportDocument {
  /** Tên công thức — cũng là tiêu đề metadata của file PDF. */
  title: string;
  blocks: ReadonlyArray<ExportBlock>;
  /**
   * Ngôn ngữ của file, cho những chữ phần vẽ tự thêm (chân trang "Trang 1/5", thẻ ngôn ngữ của PDF).
   * Thiếu thì coi là tiếng Việt. Sheet 193 (14/12/2026): file tiếng Anh vẫn ghi "Trang 1/5".
   */
  locale?: NgonNguXuat;
}

/** Ô trống của câu điền số trong file in. */
export const O_TRONG_IN = '______';

/** Mọi chữ cố định của file, hai ngôn ngữ. Tiếng Anh bám từ điển giao diện (`en.ts`). */
const CHU = {
  yNghia: { vi: 'Ý nghĩa', en: 'Meaning' },
  congThuc: { vi: 'Công thức', en: 'Formula' },
  chuThich: { vi: 'Chú thích ký hiệu', en: 'Symbol legend' },
  kyHieu: { vi: 'Ký hiệu', en: 'Symbol' },
  soLieuKetQua: { vi: 'Số liệu và kết quả', en: 'Inputs and result' },
  maCoPhieu: { vi: 'Mã cổ phiếu', en: 'Ticker' },
  giaPhien: { vi: 'Giá theo phiên ngày', en: 'Price as of session' },
  taiChinh: { vi: 'Số liệu tài chính cập nhật ngày', en: 'Financial data as of' },
  nguonSoLieu: { vi: 'Nguồn số liệu', en: 'Data source' },
  giaTri: { vi: 'Giá trị', en: 'Value' },
  soLieu: { vi: 'Số liệu', en: 'Input' },
  ketQua: { vi: 'Kết quả', en: 'Result' },
  bieuDo: { vi: 'Biểu đồ', en: 'Chart' },
  bangBien: { vi: 'Bảng biến', en: 'Variable table' },
  bien: { vi: 'Biến', en: 'Variable' },
  donVi: { vi: 'Đơn vị', en: 'Unit' },
  moTa: { vi: 'Mô tả', en: 'Description' },
  giaiThich: { vi: 'Giải thích cho người mới', en: 'Explained for beginners' },
  khiNao: { vi: 'Khi nào dùng', en: 'When to use' },
  cachDoc: { vi: 'Cách đọc kết quả', en: 'How to read the result' },
  saiLam: { vi: 'Sai lầm thường gặp', en: 'Common mistakes' },
  nguon: { vi: 'Nguồn tham khảo', en: 'References' },
  lichTraNo: { vi: 'Lịch trả nợ (đơn vị: ₫)', en: 'Repayment schedule (unit: ₫)' },
  ky: { vi: 'Kỳ', en: 'Period' },
  phaiTra: { vi: 'Phải trả', en: 'Payment' },
  goc: { vi: 'Gốc', en: 'Principal' },
  lai: { vi: 'Lãi', en: 'Interest' },
  conLai: { vi: 'Còn lại', en: 'Balance' },
  bocTach: { vi: 'Bóc tách chi phí', en: 'Cost breakdown' },
  khoan: { vi: 'Khoản', en: 'Item' },
  cachTinh: { vi: 'Cách tính', en: 'How it is computed' },
  soTien: { vi: 'Số tiền', en: 'Amount' },
  tongChiPhi: { vi: 'Tổng chi phí', en: 'Total cost' },
  hoaVon: { vi: 'Giá hoà vốn thực', en: 'Real break-even price' },
  laiGop: { vi: 'Lãi gộp', en: 'Gross profit' },
  loiNhuanRong: { vi: 'Lợi nhuận ròng', en: 'Net profit' },
  roiRong: { vi: 'ROI ròng', en: 'Net ROI' },
  dongTien: { vi: 'Dòng tiền', en: 'Cash flows' },
  ngay: { vi: 'Ngày', en: 'Date' },
  soTienDong: { vi: 'Số tiền (₫)', en: 'Amount (₫)' },
  moCua: { vi: 'Mở cửa', en: 'Open' },
  caoNhat: { vi: 'Cao nhất', en: 'High' },
  thapNhat: { vi: 'Thấp nhất', en: 'Low' },
  dongCua: { vi: 'Đóng cửa', en: 'Close' },
  khoiLuong: { vi: 'Khối lượng', en: 'Volume' },
  baiTap: { vi: 'Bài tập', en: 'Practice' },
  dapAn: { vi: 'Đáp án', en: 'Answers' },
  cau: { vi: 'Câu', en: 'Question' },
  thaySo: { vi: 'Thay số', en: 'Values' },
  apDung: { vi: 'Áp dụng công thức', en: 'Apply the formula' },
  nguonCau: { vi: 'Nguồn', en: 'Source' },
} as const;

type Chu = { vi: string; en?: string };

/** Chọn chữ theo ngôn ngữ; bản tiếng Anh trống thì rơi về tiếng Việt, như `pick()` trên màn. */
function chon(text: Chu, lang: NgonNguXuat): string {
  if (lang === 'en' && text.en !== undefined && text.en.trim() !== '') return text.en;
  return text.vi;
}

/** Đơn vị theo ngôn ngữ: `lần` → `times`, `tỷ ₫` → `billion ₫`. */
function donVi(unit: string, lang: NgonNguXuat): string {
  return lang === 'en' ? unitLabel(unit).en : unit;
}

const MO_TA_GIAI_THICH: ReadonlyArray<{
  key: 'whenToUse' | 'howToRead' | 'commonMistakes';
  label: Chu;
}> = [
  { key: 'whenToUse', label: CHU.khiNao },
  { key: 'howToRead', label: CHU.cachDoc },
  { key: 'commonMistakes', label: CHU.saiLam },
];

/**
 * Dựng nội dung file PDF.
 *
 * @param inputs giá trị đang dùng để tính, khoá là `VariableSpec.key` (kể cả số chảy từ bước trước)
 */
export function buildExportDocument(
  formula: FormulaSpec,
  output: CalcOutput,
  inputs: Readonly<Record<string, number>>,
  options: ExportOptions,
  data: ExportData = {},
  interpretation?: string,
): ExportDocument {
  const mode = options.mode ?? 'advanced';
  const lang: NgonNguXuat = options.locale ?? 'vi';
  const c = (text: Chu): string => chon(text, lang);
  /* Hình công thức theo ngôn ngữ: bản tiếng Anh thay chữ Việt trong \text{} và chỉ số dưới. */
  const hinh = (latex: string): string =>
    latexThanhChu(lang === 'en' ? latexEn(latex, formula.id) : latex);
  const shown = variablesForLevel(formula, mode);
  const blocks: ExportBlock[] = [];

  /* 1. Tên + mô tả ngắn. */
  blocks.push({ kind: 'title', text: c(formula.name) });
  blocks.push({ kind: 'subtitle', text: c(formula.description) });

  /* 2. Ý nghĩa. */
  blocks.push({ kind: 'heading', text: c(CHU.yNghia) });
  blocks.push({ kind: 'paragraph', text: c(formula.explanation.meaning) });

  /* 3. Công thức + chú thích ký hiệu. */
  blocks.push({ kind: 'heading', text: c(CHU.congThuc) });
  blocks.push({
    kind: 'formula',
    fallback: hinh(formula.latex),
    expression: (formula.expression === undefined ? '' : c(formula.expression))
      .split('\n')
      .filter((d) => d.trim().length > 0),
  });
  const symbols = formula.symbols ?? [];
  if (symbols.length > 0) {
    blocks.push({ kind: 'subheading', text: c(CHU.chuThich) });
    blocks.push({
      kind: 'table',
      columns: [
        { title: c(CHU.kyHieu), align: 'left', weight: 1 },
        { title: c(CHU.yNghia), align: 'left', weight: 3 },
      ],
      rows: symbols.map((s) => [hinh(s.latex), c(s.meaning)]),
    });
  }

  /* 4. Số liệu đã nhập + kết quả. */
  blocks.push({ kind: 'heading', text: c(CHU.soLieuKetQua) });
  const ma = data.ticker;
  if (ma !== undefined && ma !== null && ma.code.trim() !== '') {
    const dong: string[][] = [
      [
        c(CHU.maCoPhieu),
        ma.name === undefined || ma.name === '' ? ma.code : `${ma.code} · ${ma.name}`,
      ],
    ];
    if (ma.priceDate !== undefined && ma.priceDate !== '') {
      dong.push([c(CHU.giaPhien), displaySeriesDate(ma.priceDate)]);
    }
    if (ma.fundamentalsAsOf !== undefined && ma.fundamentalsAsOf !== '') {
      dong.push([c(CHU.taiChinh), displaySeriesDate(ma.fundamentalsAsOf)]);
    }
    blocks.push({
      kind: 'table',
      columns: [
        { title: c(CHU.nguonSoLieu), align: 'left', weight: 3 },
        { title: c(CHU.giaTri), align: 'right', weight: 2 },
      ],
      rows: dong,
    });
  }
  if (shown.length > 0) {
    blocks.push({
      kind: 'table',
      columns: [
        { title: c(CHU.soLieu), align: 'left', weight: 3 },
        { title: c(CHU.giaTri), align: 'right', weight: 2 },
      ],
      rows: shown.map((v) => [c(v.label), describeInput(inputs[v.key], v, lang)]),
    });
  }
  blocks.push({
    kind: 'result',
    label: c(CHU.ketQua),
    value: formatCalcOutput(output, undefined, donVi(output.unit, lang)),
  });
  if (output.value === null && output.warning !== undefined) {
    blocks.push({ kind: 'paragraph', text: c(output.warning.message), tone: 'muted' });
  }
  if (interpretation !== undefined && interpretation.trim().length > 0) {
    blocks.push({ kind: 'paragraph', text: interpretation });
  }

  /* 5. Biểu đồ. */
  if (options.includeChart && formula.chartType !== 'none') {
    blocks.push({ kind: 'heading', text: c(CHU.bieuDo) });
    blocks.push({ kind: 'chart' });
  }

  /* 6. Bảng riêng của công thức. */
  blocks.push(...bangRieng(formula, inputs, data, lang));

  /* 7. Chuỗi giá đã nạp. */
  blocks.push(...bangChuoiGia(data.bars, lang));

  /* 8–9. Bảng biến + giải thích cho người mới. */
  if (options.includeDetails) {
    /*
     * Bảng biến chỉ mô tả nhóm 1 của nhóm lặp, như Bảng biến trên màn (20/10/2026): đợt 2, 3, 4… lặp
     * lại đúng câu của đợt 1. Bảng số liệu ở trên thì giữ mọi đợt — đó là con số người dùng đã nhập.
     */
    const bien = shown.filter((v) => !isLaterRepeatSlot(formula, v.key));
    if (bien.length > 0) {
      blocks.push({ kind: 'heading', text: c(CHU.bangBien) });
      blocks.push({
        kind: 'table',
        columns: [
          { title: c(CHU.bien), align: 'left', weight: 3 },
          { title: c(CHU.donVi), align: 'left', weight: 1 },
          { title: c(CHU.moTa), align: 'left', weight: 4 },
        ],
        rows: bien.map((v) => [
          c(v.label),
          v.unit.length > 0 ? donVi(v.unit, lang) : '-',
          // Gạch NGANG, không phải `NO_VALUE`: ô chữ trống chứ không phải con số còn thiếu.
          v.description === undefined ? '-' : c(v.description),
        ]),
      });
    }

    blocks.push({ kind: 'heading', text: c(CHU.giaiThich) });
    for (const muc of MO_TA_GIAI_THICH) {
      blocks.push({ kind: 'subheading', text: c(muc.label) });
      blocks.push({ kind: 'paragraph', text: c(formula.explanation[muc.key]) });
    }
  }

  /* 10–11. Bài tập + đáp án. */
  blocks.push(...baiTap(data.quiz, lang));

  /* 12. Nguồn, bản thảo, miễn trừ. */
  if (formula.source.length > 0) {
    blocks.push({ kind: 'heading', text: c(CHU.nguon) });
    for (const source of formula.source) {
      blocks.push({ kind: 'paragraph', text: `• ${c(source.label)}` });
    }
  }
  if (options.fromDraftData === true) {
    blocks.push({
      kind: 'paragraph',
      text: lang === 'en' ? DRAFT_DATA_NOTE_EN : DRAFT_DATA_NOTE_VI,
      tone: 'muted',
    });
  }
  // KHÔNG nhận từ tham số, KHÔNG có nhánh nào bỏ qua. Đây chính là FR-24. Ngôn ngữ chỉ chọn CÂU nào.
  blocks.push({ kind: 'disclaimer', text: lang === 'en' ? DISCLAIMER_EN : DISCLAIMER_VI });

  return { title: c(formula.name), blocks, locale: lang };
}

/** Bảng mà màn chi tiết của chính công thức ấy đang bày (lịch trả nợ, phí, dòng tiền). */
function bangRieng(
  formula: FormulaSpec,
  inputs: Readonly<Record<string, number>>,
  data: ExportData,
  lang: NgonNguXuat,
): ExportBlock[] {
  const c = (text: Chu): string => chon(text, lang);
  if (formula.id === 'lich-tra-no') {
    const rows = amortisationFor(inputs);
    if (rows === null || rows.length === 0) return [];
    const tien = (n: number): string => formatNumber(n, { maxDecimals: 0 });
    return [
      { kind: 'heading', text: c(CHU.lichTraNo) },
      {
        kind: 'table',
        columns: [
          { title: c(CHU.ky), align: 'right', weight: 1 },
          { title: c(CHU.phaiTra), align: 'right', weight: 3 },
          { title: c(CHU.goc), align: 'right', weight: 3 },
          { title: c(CHU.lai), align: 'right', weight: 3 },
          { title: c(CHU.conLai), align: 'right', weight: 3 },
        ],
        rows: rows.map((r) => [
          String(r.period),
          tien(r.payment),
          tien(r.principal),
          tien(r.interest),
          tien(r.balance),
        ]),
      },
    ];
  }

  if (formula.id === 'loi-nhuan-rong' && data.ctx !== undefined && data.ctx !== null) {
    const b = buildFeeBreakdown(inputs, data.ctx);
    const tien = (out: CalcOutput): string =>
      formatCalcOutput(out, { maxDecimals: 0 }, donVi(out.unit, lang));
    return [
      { kind: 'heading', text: c(CHU.bocTach) },
      {
        kind: 'table',
        columns: [
          { title: c(CHU.khoan), align: 'left', weight: 3 },
          { title: c(CHU.cachTinh), align: 'left', weight: 4 },
          { title: c(CHU.soTien), align: 'right', weight: 2 },
        ],
        rows: [
          ...b.rows.map((r) => [c(r.label), c(r.formula), tien(r.output)]),
          [c(CHU.tongChiPhi), '', tien(b.totalCost)],
          [c(CHU.hoaVon), '', tien(b.breakEven)],
          [c(CHU.laiGop), '', tien(b.grossProfit)],
          [c(CHU.loiNhuanRong), '', tien(b.netProfit)],
          [
            c(CHU.roiRong),
            '',
            formatCalcOutput(
              b.netRoi,
              { minDecimals: 2, maxDecimals: 2 },
              donVi(b.netRoi.unit, lang),
            ),
          ],
        ],
        boldLast: 5,
      },
    ];
  }

  if (formula.id === 'xirr' && data.cashflows !== undefined && data.cashflows !== null) {
    const rows = data.cashflows.filter((r) => r.date.trim().length > 0 || r.amount !== null);
    if (rows.length === 0) return [];
    return [
      { kind: 'heading', text: c(CHU.dongTien) },
      {
        kind: 'table',
        columns: [
          { title: c(CHU.ngay), align: 'left', weight: 1 },
          { title: c(CHU.soTienDong), align: 'right', weight: 2 },
        ],
        rows: rows.map((r) => [
          /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? formatIsoDate(r.date) : r.date.trim() || NO_VALUE,
          r.amount === null ? NO_VALUE : formatNumber(r.amount, { maxDecimals: 2 }),
        ]),
      },
    ];
  }

  return [];
}

/** Chuỗi giá đang dùng, phiên mới nhất trước — thứ tự mặc định của bảng dữ liệu trên màn. */
function bangChuoiGia(
  bars: ReadonlyArray<SeriesRow> | null | undefined,
  lang: NgonNguXuat,
): ExportBlock[] {
  if (bars === undefined || bars === null || bars.length === 0) return [];
  const c = (text: Chu): string => chon(text, lang);
  const gia = (n: number | null): string =>
    n === null || !Number.isFinite(n) ? NO_VALUE : formatNumber(n, { maxDecimals: 2 });
  const kl = (n: number | null): string =>
    n === null || !Number.isFinite(n) ? NO_VALUE : formatNumber(n, { maxDecimals: 0 });
  const so = formatNumber(bars.length);
  return [
    {
      kind: 'heading',
      text:
        lang === 'en' ? `Loaded price series (${so} sessions)` : `Chuỗi giá đã nạp (${so} phiên)`,
    },
    {
      kind: 'table',
      columns: [
        { title: c(CHU.ngay), align: 'left', weight: 3 },
        { title: c(CHU.moCua), align: 'right', weight: 2 },
        { title: c(CHU.caoNhat), align: 'right', weight: 2 },
        { title: c(CHU.thapNhat), align: 'right', weight: 2 },
        { title: c(CHU.dongCua), align: 'right', weight: 2 },
        { title: c(CHU.khoiLuong), align: 'right', weight: 3 },
      ],
      rows: [...bars]
        .reverse()
        .map((r) => [
          r.date.trim().length > 0 ? displaySeriesDate(r.date) : NO_VALUE,
          gia(r.open),
          gia(r.high),
          gia(r.low),
          gia(r.close),
          kl(r.volume),
        ]),
    },
  ];
}

/** Dòng `worked` với mỗi `[…]` thay bằng một ô trống để người đọc tự điền. */
export function dongDeBai(worked: string): string {
  return worked.replace(/\[[^\]]*\]/g, O_TRONG_IN);
}

/** Phần Bài tập (đề) rồi phần Đáp án ở cuối. */
function baiTap(
  items: ReadonlyArray<QuizItem> | null | undefined,
  lang: NgonNguXuat,
): ExportBlock[] {
  if (items === undefined || items === null || items.length === 0) return [];
  const c = (text: QuizText): string => chon(text, lang);
  const de: ExportBlock[] = [{ kind: 'heading', text: c(CHU.baiTap) }];
  const dapAn: ExportBlock[] = [{ kind: 'heading', text: c(CHU.dapAn) }];

  items.forEach((item, i) => {
    const so = i + 1;
    const tenCau = `${c(CHU.cau)} ${so}`;
    de.push({ kind: 'subheading', text: tenCau });
    de.push({ kind: 'paragraph', text: c(item.prompt) });
    if (item.facts !== undefined && item.facts.length > 0) {
      de.push({
        kind: 'table',
        columns: [
          { title: c(CHU.soLieu), align: 'left', weight: 3 },
          { title: c(CHU.giaTri), align: 'right', weight: 2 },
        ],
        rows: item.facts.map((f) => [c(f.label), c(f.value)]),
      });
    }

    dapAn.push({ kind: 'subheading', text: tenCau });

    if (item.format === 'dien-so') {
      const dong = c(item.worked);
      de.push({ kind: 'paragraph', text: dongDeBai(dong), tone: 'strong' });
      const phepTinh = arithmeticOf(dong);
      const nhan = dong.split('=')[0]?.trim() ?? '';
      const ketQua =
        item.giai === undefined
          ? `${formatNumber(item.expected, { maxDecimals: 4 })} ${c(item.unit)}`.trim()
          : c(item.giai.ketQua);
      dapAn.push({
        kind: 'paragraph',
        text: `${nhan} = ${phepTinh ?? ''} = ${ketQua}`.replace(/\s+/g, ' '),
        tone: 'strong',
      });
    } else {
      for (const key of QUIZ_CHOICE_KEYS) {
        de.push({ kind: 'choice', key, text: c(item.choices[key]) });
      }
      const dung = item.format === 'trac-nghiem' ? [item.answer] : [...item.answers];
      for (const key of dung) {
        dapAn.push({ kind: 'paragraph', text: `${key}) ${c(item.choices[key])}`, tone: 'strong' });
      }
    }

    dapAn.push(...loiGiai(item, lang));
  });

  return [...de, ...dapAn];
}

/** Lời giải: dòng có cấu trúc khi câu có `giai`, không thì đoạn giải thích. */
function loiGiai(item: QuizItem, lang: NgonNguXuat): ExportBlock[] {
  const c = (text: QuizText): string => chon(text, lang);
  const giai = item.giai;
  if (giai === undefined) {
    return [{ kind: 'paragraph', text: c(item.explain), tone: 'muted' }];
  }
  const out: ExportBlock[] = [];
  const gan = (giai.gan ?? [])
    .map((g) => {
      const kyHieu = latexThanhChu(g.kyHieu);
      if (g.giaTri !== undefined) return `${kyHieu} = ${c(g.giaTri)}`;
      if (g.moTa !== undefined) return `${kyHieu} ${c(g.moTa)}`;
      return null;
    })
    .filter((d): d is string => d !== null);
  if (gan.length > 0)
    out.push({ kind: 'paragraph', text: `${c(CHU.thaySo)}: ${gan.join('; ')}.`, tone: 'muted' });
  out.push({
    kind: 'paragraph',
    text: `${c(CHU.apDung)}: ${c(giai.thaySo)} = ${c(giai.ketQua)}`,
    tone: 'muted',
  });
  /* Câu trích nguyên văn của nguồn: thứ cho người đọc mở nguồn ra đối chiếu. */
  for (const trich of c(item.explain).match(/“[^”]+”/g) ?? []) {
    out.push({ kind: 'paragraph', text: trich, tone: 'quote' });
  }
  out.push({ kind: 'paragraph', text: `${c(CHU.nguonCau)}: ${item.source.url}`, tone: 'muted' });
  return out;
}

/**
 * Chuỗi mô tả một giá trị đầu vào. Biến kiểu chọn hiện NHÃN chứ không hiện con số: "Kỳ số liệu:
 * Năm" thì người nhận file hiểu, "Kỳ số liệu: 2" thì không (LDR-02).
 */
function describeInput(value: number | undefined, spec: VariableSpec, lang: NgonNguXuat): string {
  const unit = donVi(spec.unit, lang);
  if (value === undefined || !Number.isFinite(value)) {
    return formatCalcOutput({ value: null, unit: spec.unit }, undefined, unit);
  }
  const option = spec.options?.find((item) => item.value === value);
  if (option !== undefined) return chon(option.label, lang);
  return formatCalcOutput({ value, unit: spec.unit }, undefined, unit);
}

/** Tên file gợi ý. Chỉ dùng ký tự an toàn cho mọi hệ điều hành. */
export function exportFileName(formula: Pick<FormulaSpec, 'id'>): string {
  const slug = formula.id.replace(/[^a-z0-9.-]/gi, '-').toLowerCase();
  return `faculator-${slug}.pdf`;
}
