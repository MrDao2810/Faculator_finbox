/**
 * Tầng DOMAIN — đọc chuỗi giá dán từ Excel / CSV (gói WBS 2.5.2).
 *
 * FR-11 · SW-03: "Dán từ Excel/CSV qua clipboard, gán cột, kiểm tra hợp lệ trước khi nạp."
 * FR-12: chính cơ chế này giữ được Beta, Sharpe, Sortino, MaxDD và VaR trong bản đầu — những
 * công thức cần chuỗi giá dài mà chưa có nguồn dữ liệu thời gian thực.
 *
 * WF-11 chốt ba thứ giao diện phải hiện, và cả ba đều tính ở đây chứ không ở component:
 *   · số dòng hợp lệ — "✓ 62 dòng hợp lệ, sẵn sàng nạp";
 *   · số dòng bỏ qua KÈM LÝ DO VÀ SỐ DÒNG — "! 2 dòng bỏ qua: thiếu cột giá đóng cửa
 *     (dòng 41, 58)". Số dòng đếm theo đúng vị trí trong chuỗi người dùng dán, để họ mở
 *     Excel ra là tìm thấy ngay;
 *   · gán cột Ngày · Mở · Cao · Thấp · Đóng.
 *
 * ── Đợt 22/09/2026: ba chỗ từng cho ra SỐ SAI mà không báo gì ──────────────────────────
 *
 * Một lượt rà soát có tái hiện bằng mã thật tìm ra bốn lỗi cùng một họ: dữ liệu đọc ra một
 * con số hoàn toàn hợp lý, không dòng nào bị bỏ qua, không cảnh báo nào nổ, và con số ấy sai.
 * Đó đúng là thứ FR-06 tồn tại để chặn, nên ba cơ chế dưới đây sinh ra để chặn nó:
 *
 * 1. **Quy ước số quyết theo CẢ BẢNG, không theo từng ô** (`detectNumberStyle`). Ở Việt Nam
 *    dấu chấm ngăn nghìn còn dấu phẩy là thập phân; Excel tiếng Anh và investing.com thì
 *    ngược lại. Đọc từng ô rời rạc là không thể phân biệt: '25,100' vừa có thể là 25,1 vừa
 *    có thể là 25.100 — lệch nhau đúng 1000 lần, mà cả hai đều là giá có thật của cổ phiếu
 *    Việt Nam nên không ai nhìn ra. Gom cả bảng lại thì gần như luôn có bằng chứng dứt điểm.
 * 2. **Dấu phẩy chỉ được làm ký tự ngăn cột khi nó không phải dấu thập phân**
 *    (`commaSplitsColumns`). '15/07,25,40' từng bị cắt thành bốn ô, ô cuối '40' thành giá
 *    đóng cửa, và bảng báo "✓ 1 dòng hợp lệ".
 * 3. **Chuỗi xếp mới → cũ được lật lại theo thời gian** (`orderOf`). CafeF, Vietstock và
 *    investing.com đều xuất phiên mới nhất trước. `CalcContext.series` khai rõ "phiên CŨ
 *    trước phiên MỚI", và dán ngược làm Sharpe đổi dấu, RSI từ 95,8 xuống 0,0001, MaxDD từ
 *    24,8% lên 37,9% — không cảnh báo nào nổ. Chỉ lật khi ngày đọc được VÀ giảm đều tuyệt
 *    đối: không có bằng chứng thì `order` trả 'unknown' để giao diện nói ra, chứ không đoán.
 *
 * ── Đợt 22/09/2026, lượt hai: hai lối vào, một bộ đọc ─────────────────────────────────
 *
 * Giao diện bỏ ô văn bản tự do và thay bằng lưới ô, nên `parsePaste()` không còn là lối vào
 * duy nhất. File tách làm hai nửa dùng chung phần lõi:
 *   · `splitPasteTable()` — cắt chuỗi dán thành bảng ô thô để đổ vào lưới, chưa đọc số nào;
 *   · `parseCells()` — đọc thẳng từ lưới, kể cả khi người dùng gõ tay từng ô.
 * `parsePaste()` giờ chỉ là hai nửa ấy nối lại. Ba cơ chế chặn số sai ở trên vì thế chạy y hệt
 * cho cả lối gõ tay lẫn lối dán — điều mà hai bộ đọc song song không bao giờ giữ nổi.
 *
 * Toàn bộ file là hàm thuần nên test được bằng Node và không cần thư viện CSV nào.
 */

import { checkRow, displaySeriesDate, parseSeriesDate } from './price-series';
import { normalizeVi } from './registry/search';

/**
 * Vai trò của một cột trong bảng dán vào.
 *
 * `'ignore'` là CỘT THỪA: cột có trong dữ liệu người dùng đưa vào nhưng không phải cột nào trong
 * sáu cột của chuỗi giá. Bộ đọc không lấy gì từ nó. Nó KHÔNG phải một lựa chọn bày ra cho người
 * dùng, và không có nhãn riêng — xem `COLUMN_LABELS` ngay dưới.
 */
export type ColumnKind = 'date' | 'open' | 'high' | 'low' | 'close' | 'volume' | 'ignore';

/** Sáu vai trò thật của một chuỗi giá — mọi `ColumnKind` trừ cột thừa. */
export type SeriesColumnKind = Exclude<ColumnKind, 'ignore'>;

/**
 * Sáu cột của một chuỗi giá, đúng thứ tự lưới WF-11 mở ra và cũng là thứ tự Excel của các sàn
 * Việt Nam. Lưới LUÔN có đủ sáu cột này, mỗi vai trò ở đúng một cột — xem `fitToSeriesColumns()`.
 */
export const SERIES_COLUMNS: ReadonlyArray<SeriesColumnKind> = [
  'date',
  'open',
  'high',
  'low',
  'close',
  'volume',
];

/**
 * Nhãn tiếng Việt của từng cột.
 *
 * WF-11 viết tắt là "Mở · Cao · Thấp · Đóng · KL". Đợt 22/09/2026 viết đủ chữ ra, vì chủ dự án
 * chốt sản phẩm nhắm người dùng thường: "Đóng" chỉ có nghĩa với người đã biết OHLC, còn người
 * mới thì không có cách nào đoán ra nó là giá đóng cửa.
 *
 * Chỉ SÁU nhãn. Nhãn thứ bảy "Không dùng" đã BỎ ngày 13/10/2026: chủ dự án khoanh ô chọn mang
 * chữ ấy và hỏi nó là cái gì — *"tạo đủ dữ liệu của 6 cột là thôi không cần tạo gì nữa… nếu khách
 * nạp thừa thêm 1 cột dữ liệu chưa rõ tên thì cứ tạo thêm 1 cột thừa ra đó"*. Cột thừa mang tên
 * của chính nó trong dữ liệu đã dán (`FittedTable.names`), không mang một nhãn do sản phẩm đặt.
 */
export const COLUMN_LABELS: Readonly<Record<SeriesColumnKind, string>> = {
  date: 'Ngày',
  open: 'Giá mở cửa',
  high: 'Giá cao nhất',
  low: 'Giá thấp nhất',
  close: 'Giá đóng cửa',
  volume: 'Khối lượng',
};

/**
 * Quy ước viết số của cả bảng vừa dán.
 *
 * - `vi` — dấu chấm ngăn nghìn, dấu phẩy thập phân: '25.100' là hai mươi lăm nghìn một trăm,
 *   '25,10' là hai mươi lăm phẩy một.
 * - `en` — ngược lại: '25,100' là hai mươi lăm nghìn một trăm, '25.10' là hai mươi lăm phẩy một.
 * - `plain` — cả bảng không có dấu ngăn nào, đọc kiểu gì cũng ra một số.
 */
export type NumberStyle = 'vi' | 'en' | 'plain';

/** Chiều thời gian của các dòng đúng như người dùng dán. */
export type RowOrder = 'oldest-first' | 'newest-first' | 'unknown';

/** Một phiên giá đã đọc được. */
export interface PriceBar {
  /**
   * Ngày dạng thô đúng như người dùng dán — '15/07', '2025-07-15'…
   * KHÔNG tự suy ra năm còn thiếu: tầng Domain không được lấy ngày hệ thống (NFR-REL-03),
   * và đoán sai năm còn tệ hơn là để nguyên.
   */
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  /** Giá đóng cửa — trường bắt buộc, thiếu là dòng bị bỏ qua. */
  close: number;
  volume: number | null;
  /** Vị trí dòng trong chuỗi đã dán, đếm từ 1. */
  line: number;
}

/** Một dòng bị bỏ qua, kèm lý do đọc được và số dòng để người dùng dò lại (WF-11). */
export interface SkippedRow {
  line: number;
  reason: string;
  /**
   * Lý do viết CỰC ngắn, để đứng ngay sau một con số: '3 dòng sai ngày'.
   * `reason` đầy đủ còn kèm cả nội dung ô hỏng nên quá dài cho thanh trạng thái.
   */
  short: string;
  /**
   * Cột gây ra lỗi, khi chỉ ra được đúng một cột.
   *
   * Giao diện tô đỏ CHÍNH ô ấy trong lưới. Nói "dòng 7 hỏng" thì người dùng còn phải dò sáu ô;
   * tô đúng ô thì họ nhìn một cái là thấy, và sửa tại chỗ.
   */
  column?: ColumnKind;
  /**
   * Câu đầy đủ nói ĐÚNG ô hỏng vì sao hỏng, để giao diện nổi ngay dưới ô đó (26/11/2026). `reason` thì
   * viết thường, kèm cả nội dung ô, để đứng trong một danh sách; câu này viết như nói với người mới.
   */
  message?: string;
  /** Nội dung thô của dòng, cắt ngắn để hiện trong danh sách. */
  raw: string;
}

export interface PasteResult {
  /** Cột đã gán, theo đúng thứ tự cột trong dữ liệu dán. */
  columns: ReadonlyArray<ColumnKind>;
  /** Ký tự ngăn cột đã nhận ra. */
  delimiter: string;
  /** Có bỏ qua dòng tiêu đề ở đầu không. */
  hasHeader: boolean;
  /**
   * Các dòng đầu file bị bỏ vì không phải dữ liệu: dòng ghi chú '#' của chính bản xuất CSV
   * sản phẩm này, hay một dòng tiêu đề bảng lạc vào. Đếm để giao diện nói ra.
   */
  preamble: number;
  /** Quy ước viết số đã suy ra cho cả bảng. */
  numberStyle: NumberStyle;
  /**
   * Quy ước số phải đoán vì bằng chứng không dứt điểm — mọi nhóm chữ số sau dấu ngăn đều
   * đúng ba chữ số nên '25,100' vừa đọc được là 25,1 vừa đọc được là 25.100. Giao diện phải
   * hỏi lại người dùng, không được im lặng.
   */
  numberStyleGuessed: boolean;
  /** Chiều thời gian đọc được từ cột ngày. */
  order: RowOrder;
  /** Đã lật thứ tự các dòng để chuỗi chạy cũ → mới. */
  reordered: boolean;
  /**
   * Vài dòng dữ liệu ĐẦU TIÊN ở dạng ô thô, đúng như người dùng dán.
   *
   * Giao diện bày nguyên văn phần này kèm một ô chọn vai trò trên mỗi cột: chỉ khi nhìn thấy
   * số của CHÍNH MÌNH nằm dưới chữ "Giá đóng cửa" thì người dùng mới kiểm được máy có gán
   * đúng cột không. Bảng kết quả đã đọc xong thì không nói được điều đó.
   */
  cells: ReadonlyArray<ReadonlyArray<string>>;
  /** Các phiên, LUÔN theo chiều cũ → mới khi `order` khác 'unknown'. */
  rows: ReadonlyArray<PriceBar>;
  skipped: ReadonlyArray<SkippedRow>;
  /** Số dòng đã cắt bỏ vì vượt trần. 0 là bình thường. */
  truncated: number;
}

/**
 * Trần số dòng xử lý một lần.
 * 5.000 phiên là hơn 19 năm giao dịch — thừa cho mọi công thức trong sản phẩm, mà vẫn chặn
 * được trường hợp dán nhầm cả file trăm nghìn dòng làm treo trình duyệt (NFR-PER-02).
 */
export const MAX_PASTE_LINES = 5_000;

/** Cắt ngắn nội dung dòng để hiện trong danh sách lỗi. */
const RAW_PREVIEW = 40;

/** Số dòng thô trả về cho khung "cột nào là gì". Đủ nhận ra cột lệch, không thành bảng thứ hai. */
const PREVIEW_CELL_ROWS = 4;

/**
 * Từ khoá nhận diện tiêu đề cột, đã bỏ dấu. Cả tiếng Việt lẫn tiếng Anh vì file tải về hay lẫn.
 *
 * Danh sách này PHẢI phủ hết `COLUMN_LABELS` ngay trên — tức chính những cái tên sản phẩm tự in
 * ra. Ngày 22/09/2026 nó không phủ: nhãn hiển thị đổi sang viết đủ chữ ("Giá cao nhất") mà từ
 * vựng ở đây vẫn chỉ có "cao nhat", nên dán lại đúng bảng do sản phẩm xuất ra thì hai cột Cao
 * và Thấp thành cột thừa — im lặng, và mọi công thức cần nến mất dữ liệu.
 */
const HEADER_WORDS: ReadonlyArray<{ kind: ColumnKind; words: ReadonlyArray<string> }> = [
  { kind: 'date', words: ['ngay', 'date', 'thoi gian', 'time', 'phien'] },
  { kind: 'open', words: ['mo', 'mo cua', 'open', 'gia mo cua'] },
  { kind: 'high', words: ['cao', 'cao nhat', 'high', 'gia cao nhat'] },
  { kind: 'low', words: ['thap', 'thap nhat', 'low', 'gia thap nhat'] },
  { kind: 'close', words: ['dong', 'dong cua', 'close', 'gia dong cua', 'gia'] },
  { kind: 'volume', words: ['kl', 'khoi luong', 'volume', 'vol', 'kl khop lenh'] },
];

/*
 * ── Đọc số ─────────────────────────────────────────────────────────────────────────────
 */

/** Dấu trừ kiểu Unicode mà bảng tính hay chèn. */
const MINUS_SIGNS = /[−‒–—﹣－]/g;

/** Ô chỉ còn chữ số và dấu ngăn sau khi đã gột nhiễu. */
const NUMERIC_SHAPE = /^-?\d+([.,]\d+)*$/;

/**
 * Gột một ô về phần số: bỏ tiền tệ, phần trăm, khoảng trắng (kể cả khoảng trắng hẹp của
 * Excel), và đổi ngoặc đơn kiểu kế toán '(1,25)' thành số âm.
 *
 * KHÔNG quyết dấu nào là thập phân ở đây — đó là việc của `detectNumberStyle()`, vốn nhìn
 * cả bảng. Tách hai việc ra là lý do đợt 22/09 không còn đọc '25,100' theo hai nghĩa khác
 * nhau ở hai ô cạnh nhau.
 */
function stripNoise(text: string): { body: string; negative: boolean } {
  let raw = text.replace(MINUS_SIGNS, '-').trim();
  let negative = false;

  const accounting = /^\((.*)\)$/.exec(raw);
  if (accounting !== null) {
    negative = true;
    raw = accounting[1] ?? '';
  }

  raw = raw.replace(/[\s  ]/g, '').replace(/[₫đ%]/gi, '');
  if (raw.startsWith('-')) {
    negative = !negative;
    raw = raw.slice(1);
  }
  if (raw.startsWith('+')) raw = raw.slice(1);

  return { body: raw, negative };
}

/** Ô này có hình dạng một con số không, bất kể quy ước nào. */
function looksNumeric(text: string): boolean {
  const { body } = stripNoise(text);
  return body !== '' && NUMERIC_SHAPE.test(body);
}

/**
 * Suy quy ước viết số cho CẢ BẢNG.
 *
 * Bằng chứng xếp theo độ chắc chắn:
 *  1. Ô nào có cả chấm lẫn phẩy thì dấu ĐỨNG SAU là dấu thập phân. Đây là luật đúng ở mọi
 *     nơi trên thế giới, không cần biết file từ đâu ra: '1,234.56' và '1.234,56'.
 *  2. Chỉ một loại dấu xuất hiện: nhóm chữ số sau nó có 1 hoặc 2 chữ số thì nó là dấu thập
 *     phân — không ai ngăn nghìn thành nhóm hai chữ số.
 *  3. Mọi nhóm đều đúng ba chữ số: coi là ngăn nghìn, và ĐÁNH DẤU là phỏng đoán. '25,100'
 *     rơi vào đây; giá cổ phiếu Việt Nam niêm yết tới hai chữ số thập phân nên ba chữ số
 *     gần như luôn là nhóm nghìn, nhưng "gần như" thì phải nói ra chứ không nuốt.
 */
export function detectNumberStyle(cells: ReadonlyArray<string>): {
  style: NumberStyle;
  guessed: boolean;
} {
  const bodies = cells
    .map((cell) => stripNoise(cell).body)
    .filter((body) => body !== '' && NUMERIC_SHAPE.test(body));

  for (const body of bodies) {
    const dot = body.lastIndexOf('.');
    const comma = body.lastIndexOf(',');
    if (dot !== -1 && comma !== -1) return { style: dot > comma ? 'en' : 'vi', guessed: false };
  }

  const groupsAfter = (body: string, sep: string): string[] =>
    body
      .split(sep)
      .slice(1)
      .map((part) => part);

  let sawComma = false;
  let sawDot = false;
  let commaDecimal = false;
  let dotDecimal = false;

  for (const body of bodies) {
    for (const group of groupsAfter(body, ',')) {
      sawComma = true;
      if (group.length !== 3) commaDecimal = true;
    }
    for (const group of groupsAfter(body, '.')) {
      sawDot = true;
      if (group.length !== 3) dotDecimal = true;
    }
  }

  if (commaDecimal) return { style: 'vi', guessed: false };
  if (dotDecimal) return { style: 'en', guessed: false };
  if (sawComma) return { style: 'en', guessed: true };
  if (sawDot) return { style: 'vi', guessed: true };
  return { style: 'plain', guessed: false };
}

/**
 * Đọc một ô thành số theo quy ước đã chốt cho cả bảng.
 *
 * TUYỆT ĐỐI không trả NaN (FR-06): ô rỗng, ô chữ, ô '-' hay 'N/A' đều trả null để nơi gọi
 * phải xử lý "chưa có số" thay vì lỡ tay đưa NaN vào công thức.
 */
export function parseCellNumber(text: string, style: NumberStyle): number | null {
  const { body, negative } = stripNoise(text);
  if (body === '' || !NUMERIC_SHAPE.test(body)) return null;

  const normalized =
    style === 'en'
      ? body.replace(/,/g, '')
      : style === 'vi'
        ? body.replace(/\./g, '').replace(',', '.')
        : body.replace(/,/g, '.');

  if (!/^\d*\.?\d*$/.test(normalized) || normalized === '' || normalized === '.') return null;

  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

/*
 * ── Cắt cột ────────────────────────────────────────────────────────────────────────────
 */

/**
 * Nhận ra ký tự ngăn cột.
 *
 * Tab, chấm phẩy và sổ dọc không bao giờ nằm trong một con số nên được xét trước và tin ngay.
 * Dấu phẩy là chỗ duy nhất nguy hiểm: ở Việt Nam nó là dấu thập phân, nên '25,40' mà cắt theo
 * phẩy sẽ ra hai ô và giá 25,40 thành 40. Vì vậy dấu phẩy chỉ được nhận khi
 * `commaSplitsColumns()` tìm được bằng chứng nó đang ngăn cột thật.
 */
export function detectDelimiter(text: string): string {
  const lines = nonEmptyLines(text).slice(0, 20);
  if (lines.length === 0) return '\t';

  for (const candidate of ['\t', ';', '|']) {
    const counts = lines.map((line) => line.text.split(candidate).length - 1);
    if (Math.min(...counts) >= 1) return candidate;
  }

  if (commaSplitsColumns(lines.map((line) => line.text))) return ',';

  // Vài nơi xuất kiểu cột căn lề bằng khoảng trắng liên tiếp.
  if (lines.some((line) => /\S\s{2,}\S/.test(line.text))) return '  ';

  // Một cột duy nhất: trả Tab cho gọn, `split('\t')` sẽ cho đúng một ô.
  return '\t';
}

/**
 * Dấu phẩy ở đây đang ngăn cột hay đang làm dấu thập phân.
 *
 * Bằng chứng nó là dấu THẬP PHÂN: cắt ra có ô chỉ gồm 1–3 chữ số đứng ngay sau một ô kết
 * thúc bằng chữ số. '15/07,25,40' cắt ra ['15/07','25','40'] — ô '40' đứng sau ô '25' đúng
 * hình dạng ấy. Gặp hình dạng này trên đa số dòng thì từ chối dấu phẩy.
 *
 * Bằng chứng nó NGĂN CỘT: có ô không phải số (ngày, tên, tiêu đề) ở nhiều hơn một vị trí,
 * hoặc số ô lớn hơn hẳn số cặp thập phân có thể có.
 */
function commaSplitsColumns(lines: ReadonlyArray<string>): boolean {
  const rows = lines.map((line) => line.split(',').map((cell) => cell.trim()));
  if (rows.every((cells) => cells.length < 2)) return false;

  /*
   * Dòng tiêu đề cắt theo phẩy ra các ô chữ khớp tên cột (đúng file `toCsv()` xuất: "Ngày,Mở,Cao,…")
   * VÀ phần lớn dòng thân cắt ra đúng ngần ấy ô thì phẩy đang ngăn cột (29/10/2026). Không có nhánh
   * này, giá nguyên ngắn (`72,74,71,73`) trông như số thập phân ghép cặp: nạp lại chính file sản phẩm
   * vừa xuất ra thì Mở = 72,74, cột Thấp mất, không dòng nào bị báo.
   */
  const dau = rows[0];
  if (dau !== undefined && looksLikeHeader(dau)) {
    const than = rows.slice(1);
    if (
      than.length > 0 &&
      than.filter((cells) => cells.length === dau.length).length > than.length / 2
    ) {
      return true;
    }
  }

  let decimalShaped = 0;
  for (const cells of rows) {
    const suspicious = cells.some(
      (cell, index) =>
        index > 0 && /^\d{1,3}$/.test(cell) && /\d$/.test(cells[index - 1] ?? '') === true,
    );
    if (suspicious) decimalShaped += 1;
  }

  return decimalShaped <= rows.length / 2;
}

/**
 * Dòng có nội dung, kèm số dòng gốc.
 *
 * KHÔNG trim cả dòng — chỉ bỏ dòng toàn khoảng trắng. Trim cả dòng sẽ xoá mất ô rỗng đứng
 * đầu, và dòng `⇥25.4` (thiếu ngày) sẽ tụt hết cột sang trái thành ra đọc nhầm giá thành
 * ngày. Ô nào thừa khoảng trắng thì `splitLine()` trim riêng từng ô.
 */
function nonEmptyLines(text: string): Array<{ line: number; text: string }> {
  return text
    .replace(/^﻿/, '')
    .split(/\r\n|\r|\n/)
    .map((raw, index) => ({ line: index + 1, text: raw }))
    .filter((row) => row.text.trim() !== '');
}

/** Tách một dòng thành các ô. Ký tự ngăn '  ' nghĩa là cắt theo khoảng trắng liên tiếp. */
function splitLine(text: string, delimiter: string): string[] {
  const cells = delimiter === '  ' ? text.split(/\s{2,}/) : text.split(delimiter);
  return cells.map((cell) => cell.trim().replace(/^"(.*)"$/s, '$1'));
}

/**
 * Cứu lấy dòng mà dấu phẩy vừa ngăn cột vừa làm dấu thập phân: '15/07,25,40'.
 *
 * `detectDelimiter()` đã từ chối dấu phẩy nên cả dòng còn là MỘT ô, tức mất trắng dữ liệu.
 * Ở đây cắt theo phẩy rồi ghép lại: ô toàn chữ số đi liền một ô 1–3 chữ số thì hai ô ấy vốn
 * là một con số bị cắt đôi. '15/07' không toàn chữ số nên không bị dính vào ô sau nó, và
 * đó chính là chỗ giữ cho cột ngày không bị nuốt.
 *
 * Trả về `null` khi không ghép ra được bảng nhiều cột — để nơi gọi giữ nguyên cách cũ.
 */
function splitCommaDecimals(text: string): string[] | null {
  const parts = text.split(',').map((part) => part.trim());
  if (parts.length < 2) return null;

  const cells: string[] = [];
  for (const part of parts) {
    const previous = cells[cells.length - 1];
    if (previous !== undefined && /^-?\d+$/.test(previous) && /^\d{1,3}$/.test(part)) {
      cells[cells.length - 1] = `${previous},${part}`;
      continue;
    }
    cells.push(part);
  }

  return cells.length >= 2 ? cells : null;
}

/**
 * Dòng này có phải tiêu đề không.
 *
 * Đòi HAI điều cùng lúc, và cả hai đều cần thiết:
 *   · không ô nào đọc ra số;
 *   · ít nhất một ô khớp từ khoá tiêu đề đã biết.
 *
 * Chỉ xét "ít ô số" là không đủ: dòng dữ liệu hai cột `15/07⇥25.4` có đúng một ô số (vì
 * '15/07' không phải số) nên sẽ bị nuốt mất như thể là tiêu đề. Đòi thêm từ khoá thì dòng
 * dữ liệu không bao giờ lọt.
 */
function looksLikeHeader(cells: ReadonlyArray<string>): boolean {
  if (cells.length < 2) return false;
  if (cells.some((cell) => looksNumeric(cell))) return false;
  return cells.some((cell) => headerKindOf(cell) !== undefined);
}

/** Vai trò cột suy từ một ô tiêu đề, hoặc undefined nếu không nhận ra. */
function headerKindOf(cell: string): ColumnKind | undefined {
  const gon = (s: string): string =>
    normalizeVi(s)
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const text = gon(cell);
  const exact = HEADER_WORDS.find((entry) => entry.words.includes(text))?.kind;
  if (exact !== undefined) return exact;

  /*
   * Khớp theo TỪ khoá (09/12/2026). File thật hiếm khi viết đúng nguyên văn "Mở cửa": "Giá đóng cửa
   * (nghìn đồng)", "Open Price", "Khối lượng khớp lệnh", "KLGD", "Price" (Investing), "<DTYYYYMMDD>"
   * (MetaStock). Khớp nguyên văn thì cột đó rơi xuống làm cột thừa, hoặc cả dòng tiêu đề bị coi là
   * dữ liệu, và số nằm sai cột. Phần trong ngoặc là đơn vị nên bỏ trước khi xét.
   */
  const tokens = gon(cell.replace(/\([^)]*\)/g, ' ')).split(' ');
  const has = (...words: string[]): boolean => words.some((word) => tokens.includes(word));
  const joined = tokens.join(' ');

  // Cột cùng họ nhưng KHÔNG phải số của phiên: điều chỉnh, thay đổi, giá trị, thoả thuận.
  if (
    has('adj', 'adjusted', 'change', 'chg', 'thay', 'gt', 'value', 'ticker', 'ma') ||
    joined.includes('dieu chinh') ||
    joined.includes('gia tri') ||
    joined.includes('thoa thuan')
  ) {
    return undefined;
  }

  if (has('ngay', 'date', 'time') || tokens.some((word) => word.startsWith('dt'))) return 'date';
  if (has('kl', 'klgd', 'vol', 'volume') || joined.includes('khoi luong')) return 'volume';
  if (has('open', 'mo')) return 'open';
  if (has('high', 'cao')) return 'high';
  if (has('low', 'thap')) return 'low';
  if (has('close', 'dong', 'price', 'gia', 'last')) return 'close';
  return undefined;
}

/**
 * Gán cột từ dòng tiêu đề, hoặc đoán theo vị trí nếu không có tiêu đề.
 *
 * Người dùng sửa lại được ở giao diện — đây chỉ là phỏng đoán ban đầu để đỡ phải bấm.
 *
 * @param sample toàn bộ các dòng dữ liệu, để đoán được cột khối lượng (xem `positionalValues`)
 */
export function guessColumns(
  cells: ReadonlyArray<string>,
  isHeader: boolean,
  sample: ReadonlyArray<ReadonlyArray<string>> = [],
): ColumnKind[] {
  if (isHeader) {
    const used = new Set<ColumnKind>();
    return cells.map((cell) => {
      const kind = headerKindOf(cell);
      // Tiêu đề trùng nhau thì chỉ cột đầu được nhận — hai cột 'Đóng' không thể cùng là giá đóng.
      if (kind === undefined || used.has(kind)) return 'ignore';
      used.add(kind);
      return kind;
    });
  }

  // Không có tiêu đề: cột đầu là ngày nếu nó không đọc ra số.
  const firstIsDate = cells.length > 0 && !looksNumeric(cells[0] ?? '');
  const offset = firstIsDate ? 1 : 0;
  const values = positionalValues(cells.length - offset, sample, offset);

  return cells.map((_, index) => {
    if (firstIsDate && index === 0) return 'date';
    return values[index - offset] ?? 'ignore';
  });
}

/**
 * Vai trò của các cột SỐ khi bảng không có tiêu đề.
 *
 * Từ 4 cột trở lên thì theo đúng thứ tự OHLCV quen thuộc. Dưới 4 cột thì cột CUỐI thường là
 * giá đóng cửa — bảng "Ngày · Giá" hai cột là kiểu dán phổ biến nhất, mà nếu máy móc gán cột
 * thứ hai thành 'Mở' thì bảng không có giá đóng cửa và MỌI dòng bị loại.
 *
 * Ngoại lệ đã thấy: bảng ba cột "Ngày · Giá · Khối lượng". Cột cuối ở đó là khối lượng, và
 * gán nó thành giá đóng cửa thì công thức chạy trên hàng triệu đơn vị khối lượng mà vẫn ra
 * số. `looksLikeVolume()` nhận ra nó bằng hình dạng dữ liệu chứ không bằng tên cột.
 */
function positionalValues(
  count: number,
  sample: ReadonlyArray<ReadonlyArray<string>>,
  offset: number,
): ColumnKind[] {
  if (count <= 0) return [];
  if (count >= 4) return [...SERIES_COLUMNS.slice(1)].slice(0, count);

  if (count === 2 && looksLikeVolume(sample, offset + 1, offset)) return ['close', 'volume'];

  const head: ColumnKind[] = ['open', 'high', 'low'];
  return [...head.slice(0, count - 1), 'close'];
}

/**
 * Cột `index` có phải khối lượng khớp lệnh không, đoán bằng hình dạng số.
 *
 * Khối lượng là số nguyên và lớn hơn giá nhiều bậc. Đòi CẢ HAI dấu hiệu, trên đa số dòng:
 * không ô nào có phần lẻ, và trung vị lớn hơn cột giá kề trước ít nhất 1.000 lần. Một cổ
 * phiếu giá 25 nghìn thì khối lượng phiên thường là hàng trăm nghìn tới hàng triệu, nên
 * khoảng cách này rất rộng và không đụng vào bảng giá hai cột bình thường.
 */
function looksLikeVolume(
  sample: ReadonlyArray<ReadonlyArray<string>>,
  index: number,
  priceIndex: number,
): boolean {
  const { style } = detectNumberStyle(sample.flatMap((cells) => [...cells]));

  const volumes: number[] = [];
  const prices: number[] = [];
  for (const cells of sample) {
    const volume = parseCellNumber(cells[index] ?? '', style);
    const price = parseCellNumber(cells[priceIndex] ?? '', style);
    if (volume === null || price === null || price <= 0) continue;
    if (!Number.isInteger(volume)) return false;
    volumes.push(volume);
    prices.push(price);
  }

  if (volumes.length === 0) return false;
  return median(volumes) >= median(prices) * 1_000;
}

function median(values: ReadonlyArray<number>): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? 0;
  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/*
 * ── Chiều thời gian ────────────────────────────────────────────────────────────────────
 */

/** Khoá so sánh của một ngày; null khi ngày không đọc được hoặc thiếu năm giữa các năm. */
function dateKey(raw: string): number | null {
  const date = parseSeriesDate(raw);
  if (date === null) return null;
  return (date.year ?? 0) * 10_000 + date.month * 100 + date.day;
}

/**
 * Chiều thời gian của các dòng.
 *
 * Chỉ kết luận khi MỌI dòng đọc được ngày và dãy khoá đơn điệu NGHIÊM NGẶT. Bất kỳ chỗ nào
 * bằng nhau hay đổi chiều đều trả 'unknown' — giao diện sẽ nói "không đọc được thứ tự" chứ
 * không được tự sắp. Ngày thiếu năm ('15/07') vắt qua giao thừa cũng rơi vào đây, và đó là
 * kết cục đúng: thà nói không biết còn hơn sắp sai.
 */
export function orderOf(rows: ReadonlyArray<{ date: string }>): RowOrder {
  if (rows.length < 2) return 'oldest-first';

  const keys = rows.map((row) => dateKey(row.date));
  if (keys.some((key) => key === null)) return 'unknown';

  let up = true;
  let down = true;
  for (let i = 1; i < keys.length; i += 1) {
    const previous = keys[i - 1] as number;
    const current = keys[i] as number;
    if (current <= previous) up = false;
    if (current >= previous) down = false;
  }

  if (up) return 'oldest-first';
  if (down) return 'newest-first';
  return 'unknown';
}

/*
 * ── Đọc cả bảng ────────────────────────────────────────────────────────────────────────
 */

/**
 * Bỏ phần đầu file không phải dữ liệu.
 *
 * Hai thứ đã thấy thật: dòng ghi chú '#' do chính `toCsv()` của sản phẩm chèn vào bản xuất
 * — nạp lại file mình vừa xuất mà lệch hết cột là lỗi khó tha — và một dòng tiêu đề bảng
 * lạc vào trước dòng tiêu đề cột. Cả hai đều có số ô khác hẳn phần thân, nên lấy số ô phổ
 * biến nhất làm chuẩn rồi cắt phần đầu lệch chuẩn.
 */
function dropPreamble<T extends { cells: string[] }>(table: ReadonlyArray<T>): T[] {
  const body = table.filter((row) => !(row.cells[0] ?? '').startsWith('#'));
  if (body.length === 0) return [];

  const counts = new Map<number, number>();
  for (const row of body.slice(0, 20)) {
    counts.set(row.cells.length, (counts.get(row.cells.length) ?? 0) + 1);
  }
  let modal = body[0]?.cells.length ?? 0;
  let best = -1;
  for (const [size, times] of counts) {
    if (times > best || (times === best && size > modal)) {
      best = times;
      modal = size;
    }
  }

  let start = 0;
  while (start < body.length && body[start]?.cells.length !== modal) start += 1;
  return body.slice(start);
}

/** Một dòng thô kèm số dòng mà người dùng nhìn thấy — dòng thứ mấy trong chuỗi dán, hoặc trong lưới. */
interface TableRow {
  line: number;
  /** Nội dung thô, chỉ dùng để hiện lại trong danh sách dòng bỏ qua. */
  text: string;
  cells: ReadonlyArray<string>;
}

/**
 * Bảng ô thô đã cắt xong từ chuỗi dán: bỏ phần đầu không phải dữ liệu, bỏ dòng tiêu đề, và
 * phỏng đoán vai trò từng cột. CHƯA đọc ra số nào.
 *
 * Tách riêng khỏi `parsePaste()` vì lưới nhập của WF-11 cần đúng nửa này: nó đổ các ô vào lưới
 * rồi từ đó LƯỚI là nguồn sự thật, không giữ lại chuỗi văn bản nào nữa. Nửa còn lại —
 * `parseCells()` — đọc thẳng từ lưới, nên hai lối vào (gõ tay và dán) dùng chung một bộ đọc
 * số, một bộ suy quy ước số và một bộ xét chiều thời gian.
 */
export interface PasteTable {
  /** Các dòng thân, mỗi dòng là một mảng ô đúng như người dùng dán. */
  cells: string[][];
  columns: ColumnKind[];
  hasHeader: boolean;
  /**
   * Các ô của dòng tiêu đề, đúng như người dùng dán; mảng rỗng khi bảng không có tiêu đề.
   * Lưới lấy tên CỘT THỪA từ đây: cột không khớp vai trò nào thì hiện dưới tên của chính nó.
   */
  header: string[];
  delimiter: string;
  preamble: number;
  truncated: number;
}

/** Cắt chuỗi dán thành bảng ô + phỏng đoán cột. Dùng chung cho `parsePaste` và lưới nhập. */
function cutTable(text: string): {
  rows: TableRow[];
  columns: ColumnKind[];
  hasHeader: boolean;
  header: string[];
  delimiter: string;
  preamble: number;
  truncated: number;
} {
  const delimiter = detectDelimiter(text);
  const all = nonEmptyLines(text);

  const truncated = Math.max(0, all.length - MAX_PASTE_LINES);
  const lines = all.slice(0, MAX_PASTE_LINES);
  const nothing = {
    rows: [],
    columns: [],
    hasHeader: false,
    header: [],
    delimiter,
    preamble: 0,
    truncated,
  };
  if (lines.length === 0) return nothing;

  /*
   * Dấu phẩy bị từ chối làm ký tự ngăn cột mà cả bảng lại không có ký tự ngăn nào khác:
   * đây đúng là bảng CSV kiểu Việt Nam, phẩy vừa ngăn cột vừa là dấu thập phân.
   */
  const commaDecimals =
    delimiter === '\t' && !text.includes('\t') && lines.some((row) => row.text.includes(','));

  const raw = lines.map((row) => ({
    ...row,
    cells: (commaDecimals ? splitCommaDecimals(row.text) : null) ?? splitLine(row.text, delimiter),
  }));
  const table = dropPreamble(raw);
  const preamble = raw.length - table.length;
  if (table.length === 0) return { ...nothing, preamble };

  const first = table[0];
  const hasHeader = first !== undefined && looksLikeHeader(first.cells);
  const body = hasHeader ? table.slice(1) : table;

  const columns = guessColumns(
    first?.cells ?? [],
    hasHeader && first !== undefined,
    body.slice(0, 20).map((row) => row.cells),
  );

  const header = hasHeader && first !== undefined ? [...first.cells] : [];

  return { rows: body, columns, hasHeader, header, delimiter, preamble, truncated };
}

/**
 * Cắt chuỗi dán thành bảng ô thô để đổ vào lưới nhập.
 *
 * Không đọc số, không bỏ dòng nào vì lý do nội dung: mọi dòng thân đều ra lưới, kể cả dòng
 * hỏng, vì người dùng phải nhìn thấy nó mới sửa được. Việc đọc số là của `parseCells()`.
 */
export function splitPasteTable(text: string): PasteTable {
  const cut = cutTable(text);
  return {
    cells: cut.rows.map((row) => [...row.cells]),
    columns: cut.columns,
    hasHeader: cut.hasHeader,
    header: cut.header,
    delimiter: cut.delimiter,
    preamble: cut.preamble,
    truncated: cut.truncated,
  };
}

/** Một bảng dán đã xếp vào khuôn sáu cột của lưới — kết quả của `fitToSeriesColumns()`. */
export interface FittedTable {
  /** Vai trò từng cột của lưới: sáu cột của chuỗi giá, rồi tới các cột thừa (`'ignore'`). */
  columns: ColumnKind[];
  /**
   * Tên của CỘT THỪA đúng như dòng tiêu đề đã dán, cùng độ dài với `columns`. Chuỗi rỗng ở sáu
   * cột của chuỗi giá (chúng mang nhãn của sản phẩm) và ở cột thừa không có tiêu đề.
   */
  names: string[];
  cells: string[][];
}

/**
 * Xếp một bảng vừa dán vào khuôn của lưới: ĐỦ sáu cột của chuỗi giá theo đúng thứ tự
 * `SERIES_COLUMNS`, rồi mới tới những cột mà dữ liệu có thừa ra.
 *
 * Trước 13/10/2026 lưới nhận nguyên hình dạng bảng dán vào: dán hai cột thì lưới còn hai cột, và
 * cột nào không đoán ra vai trò thì đội nhãn "Không dùng" kèm một ô chọn để đặt lại. Chủ dự án
 * bỏ cả nhãn lẫn lựa chọn ấy: *"tạo đủ dữ liệu của 6 cột là thôi không cần tạo gì nữa và cũng
 * không thể tạo được thêm nữa. nếu khách nạp thừa thêm 1 cột dữ liệu chưa rõ tên thì cứ tạo thêm
 * 1 cột thừa ra đó"*. Ba hệ quả, cả ba đều nằm ở hàm này:
 *
 *   · Vai trò nào bảng dán không có thì cột của nó vẫn đứng đó, trống — sáu cột không bao giờ hụt.
 *     Nhờ vậy cũng không còn ca "dán mỗi cột ngày thì lưới mất cột giá đóng cửa".
 *   · Cột không khớp vai trò nào đi về CUỐI lưới, dưới tên của chính nó trong dòng tiêu đề.
 *   · Cột thừa trống trơn thì không dựng: Excel hay kéo theo một Tab cuối dòng, và một cột rỗng
 *     không tên chỉ làm lưới rộng ra.
 *
 * Ô vẫn là ô THÔ của người dùng, chỉ đổi chỗ đứng; đọc số vẫn là việc của `parseCells()`.
 */
export function fitToSeriesColumns(table: PasteTable): FittedTable {
  const width = table.cells.reduce((most, row) => Math.max(most, row.length), table.columns.length);
  const sources = SERIES_COLUMNS.map((kind) => table.columns.indexOf(kind));

  const extras: number[] = [];
  for (let index = 0; index < width; index += 1) {
    if (sources.includes(index)) continue;
    if (table.cells.some((row) => (row[index] ?? '').trim() !== '')) extras.push(index);
  }

  const order = [...sources, ...extras];
  return {
    columns: [...SERIES_COLUMNS, ...extras.map((): ColumnKind => 'ignore')],
    names: [
      ...SERIES_COLUMNS.map(() => ''),
      ...extras.map((source) => (table.header[source] ?? '').trim()),
    ],
    cells: table.cells.map((row) =>
      order.map((source) => (source === -1 ? '' : (row[source] ?? ''))),
    ),
  };
}

/** Dòng lưới trống hoàn toàn — chỗ chừa sẵn để gõ tiếp, không phải dữ liệu. */
function dongTrong(row: ReadonlyArray<string>): boolean {
  return row.every((cell) => cell.trim() === '');
}

/**
 * Chèn các dòng MỚI vào lưới theo NGÀY của chúng, không sửa và không dời dòng nào đã có (28/10/2026).
 *
 * Lối vào của luật "dòng dán có ngày là một phiên MỚI" ở tấm Bảng dữ liệu. Trước ngày này mẩu dán
 * không tiêu đề đè lên các ô dưới con trỏ theo VỊ TRÍ, như bảng tính, nên ngày nằm dưới con trỏ bị
 * thay mà không ai hỏi. Đo trên Chrome với bảng 08–15/09/2026: dán một dòng 15/09 vào dòng 1 là số
 * của 15/09 đổi im lặng; dán một dòng 16/09 vào dòng 1 là phiên 15/09 biến mất, bảng vẫn báo "Không
 * dòng nào đang lỗi". Nay dòng mới đứng ở đúng ngày của nó, và bộ đọc tự báo nếu ngày ấy đã có.
 *
 * Luật đặt chỗ:
 *   · Chiều của lưới đọc từ những dòng có ngày đọc được: không tăng ở đâu và giảm ít nhất một chỗ thì
 *     là giảm dần (bảng dán kiểu CafeF, mới trước); còn lại là tăng dần — chiều của mọi chuỗi màn
 *     ngoài đổ vào.
 *   · Dòng mới đứng NGAY SAU dòng cuối cùng cũ hơn hoặc bằng nó (lưới giảm dần: mới hơn hoặc bằng).
 *     Cùng ngày thì đứng sau dòng đã có, nên `parseCells()` gặp dòng cũ trước và báo dòng MỚI là
 *     trùng ngày — như dòng "Thêm dòng" vừa thêm ở bảng WF-05.
 *   · Không dòng nào ở phía trước nó: đứng trước dòng có ngày đầu tiên.
 *   · Ngày không đọc được: đứng sau dòng có dữ liệu cuối cùng; bộ đọc sẽ chỉ đúng ô ấy là sai ngày.
 *   · Nhiều dòng mới chung một chỗ thì xếp theo ngày (theo chiều của lưới), bằng nhau giữ thứ tự dán.
 *
 * Giữ lưới đúng chiều thời gian không chỉ cho đẹp: `orderOf()` đọc ra 'unknown' khi ngày lộn xộn, và
 * khi ấy màn chi tiết nạp chuỗi theo đúng thứ tự trong lưới.
 *
 * @param dateAt cột Ngày của lưới; `-1` (lưới không có cột ngày) thì dòng mới nối sau dòng có dữ liệu cuối
 */
export function mergeRowsByDate(
  grid: ReadonlyArray<ReadonlyArray<string>>,
  added: ReadonlyArray<ReadonlyArray<string>>,
  dateAt: number,
): string[][] {
  let tail = grid.length;
  while (tail > 0 && dongTrong(grid[tail - 1] ?? [])) tail -= 1;

  const keys = grid.map((row, index) =>
    index < tail && dateAt >= 0 ? dateKey(row[dateAt] ?? '') : null,
  );
  const known = keys.filter((key): key is number => key !== null);
  const giam =
    known.length >= 2 &&
    known.every((key, index) => index === 0 || key <= (known[index - 1] ?? key)) &&
    known.some((key, index) => index > 0 && key < (known[index - 1] ?? key));
  const dauCoNgay = keys.findIndex((key) => key !== null);

  const cho = added.map((row, thuTu) => {
    const key = dateAt >= 0 ? dateKey(row[dateAt] ?? '') : null;
    if (key === null) return { at: tail, key, thuTu };
    let sau = -1;
    keys.forEach((co, index) => {
      if (co !== null && (giam ? co >= key : co <= key)) sau = index;
    });
    const at = sau !== -1 ? sau + 1 : dauCoNgay !== -1 ? dauCoNgay : tail;
    return { at, key, thuTu };
  });
  cho.sort((a, b) => {
    if (a.at !== b.at) return a.at - b.at;
    if (a.key === null || b.key === null) {
      if (a.key === b.key) return a.thuTu - b.thuTu;
      return a.key === null ? 1 : -1;
    }
    if (a.key !== b.key) return giam ? b.key - a.key : a.key - b.key;
    return a.thuTu - b.thuTu;
  });

  const out: string[][] = [];
  let next = 0;
  for (let index = 0; index <= grid.length; index += 1) {
    while (next < cho.length && cho[next]?.at === index) {
      out.push([...(added[cho[next]?.thuTu ?? 0] ?? [])]);
      next += 1;
    }
    const row = grid[index];
    if (row !== undefined) out.push([...row]);
  }
  return out;
}

/** Mã lỗi của `checkRow()` mà bộ dán cũng báo, ở ô giá và ô khối lượng. Ngày và giá đóng cửa đã có luật riêng ở trên. */
const CHI_O_GIA: ReadonlySet<string> = new Set([
  'NON_POSITIVE_PRICE',
  'NEGATIVE_VOLUME',
  'HIGH_BELOW_LOW',
  'HIGH_NOT_HIGHEST',
  'LOW_NOT_LOWEST',
]);

/** Tên cột cho câu lý do. */
function tenCot(kind: ColumnKind): string {
  return kind === 'ignore' ? 'Cột thừa' : COLUMN_LABELS[kind];
}

/** Đọc từng dòng thô thành phiên giá. Dòng nào hỏng thì rơi vào `skipped`, không ném lỗi. */
function readRows(
  body: ReadonlyArray<TableRow>,
  columns: ReadonlyArray<ColumnKind>,
  numberStyle: NumberStyle,
): { rows: PriceBar[]; skipped: SkippedRow[] } {
  const rows: PriceBar[] = [];
  const skipped: SkippedRow[] = [];
  /** Ngày của các phiên ĐÃ NHẬN, viết theo khoá của `checkSeries()` — xem ca ngày trùng ở cuối vòng. */
  const daCo = new Set<string>();

  for (const row of body) {
    const shown = row.text.trim();
    const preview = shown.length > RAW_PREVIEW ? `${shown.slice(0, RAW_PREVIEW)}…` : shown;
    const pick = (kind: ColumnKind): string | undefined => {
      const index = columns.indexOf(kind);
      return index === -1 ? undefined : row.cells[index];
    };

    const closeText = (pick('close') ?? '').trim();
    if (closeText === '') {
      skipped.push({
        line: row.line,
        reason: 'thiếu cột giá đóng cửa',
        short: 'thiếu giá đóng cửa',
        column: 'close',
        message: 'Thiếu giá đóng cửa của phiên này.',
        raw: preview,
      });
      continue;
    }

    const close = parseCellNumber(closeText, numberStyle);
    if (close === null) {
      skipped.push({
        line: row.line,
        reason: `giá đóng cửa không đọc được: '${closeText}'`,
        short: 'sai giá đóng cửa',
        column: 'close',
        message: `Không đọc được số "${closeText}".`,
        raw: preview,
      });
      continue;
    }
    if (close <= 0) {
      skipped.push({
        line: row.line,
        reason: 'giá đóng cửa phải lớn hơn 0',
        short: 'giá không lớn hơn 0',
        column: 'close',
        message: 'Giá phải là số lớn hơn 0.',
        raw: preview,
      });
      continue;
    }

    const date = (pick('date') ?? '').trim();
    if (columns.includes('date') && date === '') {
      skipped.push({
        line: row.line,
        reason: 'thiếu ngày',
        short: 'thiếu ngày',
        column: 'date',
        message: 'Thiếu ngày của phiên này.',
        raw: preview,
      });
      continue;
    }

    /*
     * Ngày có chữ nhưng không đọc ra ngày thật — '28/13/2026', '31/02', 'n/a'.
     *
     * Trước 22/09/2026 dòng này vẫn lọt: `date` được giữ nguyên dạng thô nên nó chỉ làm
     * `orderOf()` trả 'unknown', và người dùng chỉ thấy một câu chung chung "không đọc được thứ
     * tự phiên" cho cả bảng. Một ô gõ nhầm tháng 13 không được phép hạ cả chuỗi xuống mức
     * "không biết thứ tự" — nó phải bị chỉ đúng tên và đúng ô.
     */
    if (date !== '' && parseSeriesDate(date) === null) {
      skipped.push({
        line: row.line,
        reason: `ngày không đọc được: '${date}'`,
        short: 'sai ngày',
        column: 'date',
        message: `Không đọc được ngày "${date}".`,
        raw: preview,
      });
      continue;
    }

    /*
     * Ngày thiếu năm ('15/07', 10/12/2026, lỗi tester: lưới không báo, chỉ sau khi Nạp màn Chuỗi giá mới
     * báo "Ngày cần ghi đủ năm"). `checkRow()` của WF-05 chặn dạng này (MISSING_YEAR), nên để nó lọt ở
     * đây là cho Nạp một dòng chắc chắn bị báo lỗi ở màn sau. Báo ngay dưới ô, cùng câu với WF-05.
     */
    if (date !== '' && parseSeriesDate(date)?.year === null) {
      skipped.push({
        line: row.line,
        reason: `ngày thiếu năm: '${date}'`,
        short: 'thiếu năm',
        column: 'date',
        message: 'Ngày cần ghi đủ năm (dd/mm/yyyy), ngày/tháng thôi thì không biết thuộc năm nào.',
        raw: preview,
      });
      continue;
    }

    /*
     * Ô giá mở, cao, thấp và khối lượng (26/11/2026, chủ dự án: một ô nhập thiếu hoặc sai thì phải báo
     * ngay dưới chính ô đó, không đợi nhập xong cả bảng). Trước đây ô không đọc được ('12a3') rơi về
     * `null` như ô để trống, nên một số sai im lặng biến thành "không có số". Ô để TRỐNG vẫn cho qua:
     * chuỗi chỉ có giá đóng cửa là thứ Beta, Sharpe và VaR cần.
     */
    const phu: ReadonlyArray<ColumnKind> = ['open', 'high', 'low', 'volume'];
    let hong: SkippedRow | null = null;
    for (const kind of phu) {
      const text = (pick(kind) ?? '').trim();
      if (text === '' || parseCellNumber(text, numberStyle) !== null) continue;
      hong = {
        line: row.line,
        reason: `${tenCot(kind)} không đọc được: '${text}'`,
        short: `sai ${tenCot(kind).toLowerCase()}`,
        column: kind,
        message: `Không đọc được số "${text}".`,
        raw: preview,
      };
      break;
    }
    if (hong !== null) {
      skipped.push(hong);
      continue;
    }

    /*
     * Mâu thuẫn giữa các ô của MỘT phiên — cùng luật với `checkRow()` của bảng WF-05, để hai nơi không
     * nói hai điều. Ô bị chỉ là ô mà câu cảnh báo nhắc tới: giá cao hơn giá mở hoặc đóng thì ô giá cao.
     */
    const bar = {
      date,
      open: optionalNumber(pick('open'), numberStyle),
      high: optionalNumber(pick('high'), numberStyle),
      low: optionalNumber(pick('low'), numberStyle),
      close,
      volume: optionalNumber(pick('volume'), numberStyle),
    };
    const loi = checkRow(bar).find((issue) => CHI_O_GIA.has(issue.code));
    if (loi !== undefined) {
      const kind: ColumnKind =
        loi.code === 'NEGATIVE_VOLUME'
          ? 'volume'
          : loi.code === 'LOW_NOT_LOWEST'
            ? 'low'
            : loi.code === 'NON_POSITIVE_PRICE'
              ? ((['open', 'high', 'low'] as const).find((k) => {
                  const value = bar[k];
                  return value !== null && value <= 0;
                }) ?? 'high')
              : 'high';
      skipped.push({
        line: row.line,
        reason: loi.message,
        short:
          loi.code === 'NON_POSITIVE_PRICE'
            ? 'giá không lớn hơn 0'
            : loi.code === 'NEGATIVE_VOLUME'
              ? 'khối lượng âm'
              : 'giá cao thấp mâu thuẫn',
        column: kind,
        message: loi.message,
        raw: preview,
      });
      continue;
    }

    /*
     * Ngày trùng — cùng luật, cùng khoá với cột "Kiểm tra dữ liệu" của bảng WF-05 (28/10/2026).
     *
     * Lỗi do tester báo, chủ dự án giao sửa: "Dán dữ liệu chuỗi OHLC không check ngày đã tồn tại
     * (không đồng nhất với thao tác Thêm dòng)". Ở bảng WF-05, "Thêm dòng" rồi gõ một ngày đã có thì
     * `checkSeries()` báo ngay "Ngày … xuất hiện ở hơn một dòng". Còn ở tấm này bộ đọc không có luật
     * ấy: đo trên Chrome, dán một phiên đã có thì tấm không nói gì (hoặc chỉ nói "không đọc được thứ
     * tự phiên", sai nguyên nhân), và phiên lặp chỉ lộ ra sau khi đã bấm Nạp.
     *
     * Chỉ tính các phiên ĐÃ NHẬN: dòng hỏng phía trên không được nạp, nên nó không phải "phiên đã
     * ghi" mà dòng này trùng với. Lần gặp ĐẦU trong lưới thắng, như `checkSeries()`; dòng vừa dán
     * được `mergeRowsByDate()` đặt sau dòng đã có cùng ngày, nên dòng bị báo là dòng MỚI — đúng như
     * dòng mà "Thêm dòng" vừa thêm. Bỏ nó TRƯỚC `orderOf()` còn giữ cho chiều thời gian đọc được:
     * hai ngày bằng nhau từng làm cả bảng thành "không đọc được thứ tự".
     */
    const khoa = displaySeriesDate(date);
    if (khoa !== '' && daCo.has(khoa)) {
      skipped.push({
        line: row.line,
        reason: 'trùng ngày với một dòng khác',
        short: 'trùng ngày',
        column: 'date',
        message: 'Ngày này đã có ở một dòng khác.',
        raw: preview,
      });
      continue;
    }
    if (khoa !== '') daCo.add(khoa);

    rows.push({
      date,
      open: optionalNumber(pick('open'), numberStyle),
      high: optionalNumber(pick('high'), numberStyle),
      low: optionalNumber(pick('low'), numberStyle),
      close,
      volume: optionalNumber(pick('volume'), numberStyle),
      line: row.line,
    });
  }

  return { rows, skipped };
}

/** Ghép nốt phần chung của hai lối vào: quy ước số, chiều thời gian, rồi đóng gói kết quả. */
function finish(
  body: ReadonlyArray<TableRow>,
  columns: ReadonlyArray<ColumnKind>,
  style: NumberStyle | undefined,
  rest: Pick<PasteResult, 'delimiter' | 'hasHeader' | 'preamble' | 'truncated'>,
): PasteResult {
  const detected = detectNumberStyle(body.flatMap((row) => [...row.cells]));
  const numberStyle = style ?? detected.style;

  const { rows, skipped } = readRows(body, columns, numberStyle);
  const order = columns.includes('date') ? orderOf(rows) : 'unknown';
  const reordered = order === 'newest-first';

  return {
    ...rest,
    columns,
    numberStyle,
    numberStyleGuessed: style === undefined && detected.guessed,
    order,
    reordered,
    cells: body.slice(0, PREVIEW_CELL_ROWS).map((row) => [...row.cells]),
    rows: reordered ? [...rows].reverse() : rows,
    skipped,
  };
}

/**
 * Đọc chuỗi người dùng dán thành danh sách phiên giá.
 *
 * Không ném lỗi bao giờ: dòng nào đọc không được thì rơi vào `skipped` kèm lý do và số dòng,
 * phần còn lại vẫn nạp được. Người dán 500 dòng mà hỏng 2 dòng thì không có lý gì bắt họ
 * sửa file rồi dán lại từ đầu.
 *
 * @param columns gán cột do người dùng chỉnh; bỏ trống thì tự đoán
 * @param style quy ước số do người dùng chốt khi máy phải đoán; bỏ trống thì tự suy
 */
export function parsePaste(
  text: string,
  columns?: ReadonlyArray<ColumnKind>,
  style?: NumberStyle,
): PasteResult {
  const cut = cutTable(text);
  const rest = {
    delimiter: cut.delimiter,
    hasHeader: cut.hasHeader,
    preamble: cut.preamble,
    truncated: cut.truncated,
  };

  if (cut.rows.length === 0) {
    return {
      ...rest,
      columns: [],
      numberStyle: 'plain',
      numberStyleGuessed: false,
      order: 'oldest-first',
      reordered: false,
      cells: [],
      rows: [],
      skipped: [],
    };
  }

  return finish(cut.rows, columns ?? cut.columns, style, rest);
}

/**
 * Đọc thẳng một lưới ô do người dùng gõ hoặc dán vào, không đi qua chuỗi văn bản nào.
 *
 * Đây là lối vào của WF-11 từ 22/09/2026: giao diện không còn ô văn bản tự do, nên không còn
 * chuyện người dùng phải tự gõ dấu ngăn cột cho đúng. Ô trống hoàn toàn của lưới KHÔNG tính là
 * dòng hỏng — lưới luôn chừa sẵn dòng trống ở cuối để gõ tiếp, báo nó là lỗi thì sai.
 *
 * Số dòng trong `skipped` đếm theo đúng dòng thứ mấy trên lưới, để người dùng nhìn xuống là
 * thấy ô cần sửa.
 */
export function parseCells(
  cells: ReadonlyArray<ReadonlyArray<string>>,
  columns: ReadonlyArray<ColumnKind>,
  style?: NumberStyle,
): PasteResult {
  const body: TableRow[] = [];
  cells.forEach((row, index) => {
    if (row.every((cell) => cell.trim() === '')) return;
    body.push({ line: index + 1, text: row.join(' ').trim(), cells: row });
  });

  /*
   * Cột Ngày trống ở MỌI dòng thì đọc như bảng không có cột ngày.
   *
   * Từ 13/10/2026 lưới luôn mang đủ sáu cột (`fitToSeriesColumns()`), nên cột Ngày có mặt cả khi
   * người dùng chỉ dán một cột giá đóng cửa — thứ FR-12 cần cho Beta, Sharpe và VaR. Đòi ngày ở
   * đó là loại sạch mọi dòng của một chuỗi vẫn dùng được. Không có ngày nào thì `order` ra
   * 'unknown' và giao diện nói thẳng là không đọc được thứ tự phiên, đúng như trước khi lưới cố
   * định sáu cột. Chỉ cần MỘT dòng có ngày là luật cũ trở lại: dòng thiếu ngày bị chỉ đúng ô.
   */
  const dateAt = columns.indexOf('date');
  const undated =
    dateAt !== -1 &&
    body.length > 0 &&
    body.every((row) => (row.cells[dateAt] ?? '').trim() === '');
  const reading = undated
    ? columns.map((kind, index): ColumnKind => (index === dateAt ? 'ignore' : kind))
    : columns;

  return {
    ...finish(body, reading, style, {
      // Lưới không có ký tự ngăn cột và không có dòng tiêu đề: các cột đã là cột thật.
      delimiter: '',
      hasHeader: false,
      preamble: 0,
      truncated: 0,
    }),
    // Trả đúng các cột của lưới, không phải bản đã gạt cột ngày trống ra để đọc.
    columns,
  };
}

function optionalNumber(text: string | undefined, style: NumberStyle): number | null {
  if (text === undefined || text.trim() === '') return null;
  return parseCellNumber(text, style);
}

/**
 * Câu tóm tắt hiện dưới vùng dán, đúng khuôn WF-11:
 * '2 dòng bỏ qua: thiếu cột giá đóng cửa (dòng 41, 58)'.
 *
 * Gộp các dòng cùng lý do lại để không đổ ra một danh sách dài dằng dặc; quá `maxLines` số
 * dòng thì ghi '… và N dòng nữa' chứ không cắt im lặng.
 */
export function summarizeSkipped(
  skipped: ReadonlyArray<SkippedRow>,
  maxLines = 6,
): ReadonlyArray<string> {
  const byReason = new Map<string, number[]>();
  for (const row of skipped) {
    const bucket = byReason.get(row.reason);
    if (bucket === undefined) byReason.set(row.reason, [row.line]);
    else bucket.push(row.line);
  }

  return [...byReason].map(([reason, lines]) => {
    const shown = lines.slice(0, maxLines).join(', ');
    const rest = lines.length - maxLines;
    const tail = rest > 0 ? `, … và ${rest} dòng nữa` : '';
    return `${reason} (dòng ${shown}${tail})`;
  });
}

/** Chuỗi giá đóng cửa để đưa vào công thức cần chuỗi dài — Beta, Sharpe, MaxDD… (FR-12). */
export function closeSeries(result: PasteResult): number[] {
  return result.rows.map((row) => row.close);
}
