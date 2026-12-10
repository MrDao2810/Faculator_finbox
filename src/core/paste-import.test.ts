import { describe, expect, it } from 'vitest';

import {
  COLUMN_LABELS,
  MAX_PASTE_LINES,
  SERIES_COLUMNS,
  closeSeries,
  detectDelimiter,
  fitToSeriesColumns,
  guessColumns,
  mergeRowsByDate,
  parseCells,
  parsePaste,
  splitPasteTable,
  summarizeSkipped,
  type ColumnKind,
} from './paste-import';
import { checkSeries } from './price-series';

/** Đúng chuỗi mẫu WF-11 vẽ trong vùng dán: dán thẳng từ Excel nên ngăn bằng Tab. */
const WF11 = [
  '15/07/2026\t25.10\t25.60\t24.90\t25.40',
  '16/07/2026\t25.40\t25.80\t25.20\t25.70',
  '17/07/2026\t25.70\t25.90\t25.10\t25.30',
].join('\n');

describe('detectDelimiter()', () => {
  it('nhận ra Tab — dán thẳng từ Excel', () => {
    expect(detectDelimiter(WF11)).toBe('\t');
  });

  it('nhận ra dấu phẩy của file CSV', () => {
    expect(detectDelimiter('15/07,25.1,25.6\n16/07,25.4,25.8')).toBe(',');
  });

  it('nhận ra dấu chấm phẩy — Excel bản tiếng Việt hay xuất kiểu này', () => {
    expect(detectDelimiter('15/07;25,1;25,6\n16/07;25,4;25,8')).toBe(';');
  });

  it('không nhầm dấu chấm ngăn nghìn thành ký tự ngăn cột', () => {
    expect(detectDelimiter('15/07\t1.000\t2.000')).toBe('\t');
  });

  it('chuỗi rỗng thì mặc định Tab, không ném lỗi', () => {
    expect(detectDelimiter('')).toBe('\t');
    expect(detectDelimiter('   \n  ')).toBe('\t');
  });

  it('file CSV do chính sản phẩm xuất, giá nguyên ngắn (72, 74, 71, 73): dòng tiêu đề chứng minh phẩy ngăn cột', () => {
    const csv = [
      'Ngày,Mở,Cao,Thấp,Đóng,Khối lượng',
      '01/09/2026,72,74,71,73,1234500',
      '02/09/2026,73,75,72,74,1100000',
    ].join('\n');
    expect(detectDelimiter(csv)).toBe(',');

    const result = parsePaste(csv);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({ open: 72, high: 74, low: 71, close: 73 });
    expect(result.skipped).toHaveLength(0);
  });

  it('phẩy vẫn là dấu thập phân khi tiêu đề và dòng thân không cùng số ô', () => {
    // "15/07,25,40" cắt theo phẩy ra 3 ô, tiêu đề chỉ có 2: không phải CSV ngăn bằng phẩy.
    expect(detectDelimiter('Ngày,Giá\n15/07,25,40\n16/07,25,70')).toBe('\t');
  });
});

describe('guessColumns()', () => {
  it('đọc tiêu đề tiếng Việt', () => {
    expect(guessColumns(['Ngày', 'Mở', 'Cao', 'Thấp', 'Đóng'], true)).toEqual([
      'date',
      'open',
      'high',
      'low',
      'close',
    ]);
  });

  it('đọc tiêu đề tiếng Anh — file tải về hay lẫn hai thứ tiếng', () => {
    expect(guessColumns(['Date', 'Open', 'High', 'Low', 'Close', 'Volume'], true)).toEqual([
      'date',
      'open',
      'high',
      'low',
      'close',
      'volume',
    ]);
  });

  it('đọc được tiêu đề không dấu', () => {
    expect(guessColumns(['ngay', 'gia dong cua'], true)).toEqual(['date', 'close']);
  });

  it('cột lạ thì bỏ qua chứ không đoán bừa', () => {
    expect(guessColumns(['Ngày', 'Vốn hoá', 'Đóng'], true)).toEqual(['date', 'ignore', 'close']);
  });

  it('không có tiêu đề thì đoán theo vị trí', () => {
    expect(guessColumns(['15/07', '25.1', '25.6', '24.9', '25.4'], false)).toEqual([
      'date',
      'open',
      'high',
      'low',
      'close',
    ]);
  });

  it('cột đầu là số thì coi như không có cột ngày', () => {
    expect(guessColumns(['25.1', '25.6', '24.9', '25.4'], false)).toEqual([
      'open',
      'high',
      'low',
      'close',
    ]);
  });

  it('mỗi cột chỉ gán một vai trò, tiêu đề trùng thì cái sau bị bỏ', () => {
    expect(guessColumns(['Đóng', 'Đóng'], true)).toEqual(['close', 'ignore']);
  });

  /*
   * Sáu vai trò, sáu nhãn. Cột thừa ('ignore') KHÔNG có nhãn: "Không dùng" đã bỏ ngày 13/10/2026,
   * cột thừa hiện dưới tên của chính nó — xem docblock `COLUMN_LABELS`.
   */
  it('có nhãn tiếng Việt cho đúng sáu cột của chuỗi giá, không có nhãn cho cột thừa', () => {
    for (const kind of SERIES_COLUMNS) {
      expect(COLUMN_LABELS[kind].trim()).not.toBe('');
    }
    expect(Object.keys(COLUMN_LABELS)).toEqual([...SERIES_COLUMNS]);
    expect(Object.values(COLUMN_LABELS)).not.toContain('Không dùng');
  });
});

describe('parsePaste() — ca của WF-11', () => {
  it('đọc đủ ba phiên trong chuỗi mẫu', () => {
    const result = parsePaste(WF11);

    expect(result.rows).toHaveLength(3);
    expect(result.skipped).toEqual([]);
    expect(result.hasHeader).toBe(false);
  });

  it('đọc đúng giá và giữ nguyên chuỗi ngày người dùng dán', () => {
    const [first] = parsePaste(WF11).rows;

    expect(first?.date).toBe('15/07/2026');
    expect(first?.open).toBe(25.1);
    expect(first?.high).toBe(25.6);
    expect(first?.low).toBe(24.9);
    expect(first?.close).toBe(25.4);
  });

  it('KHÔNG tự suy ra năm còn thiếu: ngày chỉ có ngày/tháng bị báo ngay tại ô Ngày (NFR-REL-03)', () => {
    const result = parsePaste('15/07\t25.40\n16/07/2026\t25.70');
    expect(result.rows.map((r) => r.date)).toEqual(['16/07/2026']);
    expect(result.skipped[0]).toMatchObject({ line: 1, column: 'date', short: 'thiếu năm' });
  });

  it('ghi số dòng theo đúng vị trí trong chuỗi đã dán, để người dùng dò lại trong Excel', () => {
    expect(parsePaste(WF11).rows.map((r) => r.line)).toEqual([1, 2, 3]);
  });
});

describe('parsePaste() — dòng tiêu đề', () => {
  it('nhận ra và bỏ dòng tiêu đề, không tính là dòng hỏng', () => {
    const result = parsePaste(['Ngày\tĐóng', '15/07/2026\t25.4', '16/07/2026\t25.7'].join('\n'));

    expect(result.hasHeader).toBe(true);
    expect(result.rows).toHaveLength(2);
    expect(result.skipped).toEqual([]);
  });

  it('số dòng vẫn tính cả dòng tiêu đề, đúng như người dùng nhìn thấy', () => {
    const result = parsePaste(['Ngày\tĐóng', '15/07/2026\t25.4'].join('\n'));
    expect(result.rows[0]?.line).toBe(2);
  });

  it('không có tiêu đề thì không nuốt mất dòng dữ liệu đầu tiên', () => {
    expect(parsePaste('15/07/2026\t25.4\n16/07/2026\t25.7').rows).toHaveLength(2);
  });
});

describe('parsePaste() — dòng bỏ qua kèm lý do và số dòng', () => {
  it('thiếu giá đóng cửa thì bỏ qua, ghi đúng số dòng', () => {
    const result = parsePaste(['15/07/2026\t25.4', '16/07/2026\t', '17/07/2026\t25.3'].join('\n'));

    expect(result.rows).toHaveLength(2);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0]?.line).toBe(2);
    expect(result.skipped[0]?.reason).toContain('thiếu cột giá đóng cửa');
  });

  it('giá không đọc được thì nêu rõ nội dung sai', () => {
    const result = parsePaste('15/07/2026\tn/a');

    expect(result.skipped[0]?.reason).toContain('n/a');
  });

  it('giá âm hoặc bằng 0 bị loại — không có phiên nào giá 0', () => {
    const result = parsePaste(['15/07/2026\t0', '16/07/2026\t-5', '17/07/2026\t25.3'].join('\n'));

    expect(result.rows).toHaveLength(1);
    expect(result.skipped).toHaveLength(2);
  });

  it('thiếu ngày thì bỏ qua khi bảng có cột ngày', () => {
    const result = parsePaste(['Ngày\tĐóng', '\t25.4'].join('\n'));
    expect(result.skipped[0]?.reason).toBe('thiếu ngày');
  });

  it('bảng không có cột ngày thì không đòi ngày', () => {
    const result = parsePaste('25.1\t25.6\t24.9\t25.4');
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.date).toBe('');
  });

  it('dòng trống bị bỏ im lặng, không tính là hỏng', () => {
    const result = parsePaste('15/07/2026\t25.4\n\n\n16/07/2026\t25.7');

    expect(result.rows).toHaveLength(2);
    expect(result.skipped).toEqual([]);
  });

  it('giữ nội dung thô của dòng hỏng để người dùng nhận ra', () => {
    expect(parsePaste('15/07/2026\txxx').skipped[0]?.raw).toContain('xxx');
  });

  it('dòng quá dài thì cắt bớt phần xem trước', () => {
    const long = `15/07/2026\t${'x'.repeat(200)}`;
    const raw = parsePaste(long).skipped[0]?.raw ?? '';

    expect(raw.length).toBeLessThan(60);
    expect(raw.endsWith('…')).toBe(true);
  });
});

describe('parsePaste() — số kiểu Việt Nam', () => {
  it('đọc được dấu phẩy thập phân', () => {
    expect(parsePaste('15/07/2026;25,40').rows[0]?.close).toBe(25.4);
  });

  it('đọc được dấu chấm ngăn nghìn', () => {
    expect(parsePaste('15/07/2026\t92.000').rows[0]?.close).toBe(92_000);
  });

  it('cột khối lượng để trống thì là null chứ không phải 0', () => {
    const result = parsePaste(['Ngày\tĐóng\tKL', '15/07/2026\t25.4\t'].join('\n'));
    expect(result.rows[0]?.volume).toBeNull();
  });
});

describe('parsePaste() — chặn đầu vào quá lớn', () => {
  it('cắt ở trần và NÓI RÕ đã cắt bao nhiêu, không cắt im lặng', () => {
    /*
     * Mỗi dòng một ngày khác nhau. Bản cũ dán 5.025 lần cùng '15/07/2026'; từ 28/10/2026 bộ đọc bỏ
     * ngày trùng như bảng WF-05, nên khối ấy chỉ còn một phiên và ca này sẽ đo luật trùng ngày
     * chứ không đo cái trần.
     */
    const ngay = (i: number): string =>
      new Date(Date.UTC(2000, 0, 1 + i)).toISOString().slice(0, 10);
    const huge = Array.from(
      { length: MAX_PASTE_LINES + 25 },
      (_, i) => `${ngay(i)}\t${i + 1}`,
    ).join('\n');
    const result = parsePaste(huge);

    expect(result.truncated).toBe(25);
    expect(result.rows).toHaveLength(MAX_PASTE_LINES);
  });

  it('dưới trần thì không báo cắt', () => {
    expect(parsePaste(WF11).truncated).toBe(0);
  });

  it('chuỗi rỗng trả kết quả rỗng, không ném lỗi', () => {
    const result = parsePaste('');

    expect(result.rows).toEqual([]);
    expect(result.skipped).toEqual([]);
    expect(result.columns).toEqual([]);
  });
});

describe('parsePaste() — người dùng tự gán lại cột', () => {
  it('tôn trọng cách gán do người dùng chọn thay vì đoán', () => {
    // Cùng dữ liệu nhưng bảo cột 2 là giá đóng cửa chứ không phải giá mở cửa.
    const result = parsePaste('15/07/2026\t25.10\t25.60', ['date', 'close', 'ignore']);

    expect(result.rows[0]?.close).toBe(25.1);
    expect(result.rows[0]?.open).toBeNull();
  });

  it('gán thiếu cột đóng cửa thì mọi dòng đều bị bỏ qua kèm lý do', () => {
    const result = parsePaste(WF11, ['date', 'open', 'high', 'low', 'ignore']);

    expect(result.rows).toEqual([]);
    expect(result.skipped).toHaveLength(3);
  });
});

describe('summarizeSkipped()', () => {
  it('dựng đúng câu của WF-11', () => {
    const lines = summarizeSkipped([
      { line: 41, reason: 'thiếu cột giá đóng cửa', short: 'thiếu giá đóng cửa', raw: '' },
      { line: 58, reason: 'thiếu cột giá đóng cửa', short: 'thiếu giá đóng cửa', raw: '' },
    ]);

    expect(lines).toEqual(['thiếu cột giá đóng cửa (dòng 41, 58)']);
  });

  it('gộp theo lý do, mỗi lý do một dòng', () => {
    const lines = summarizeSkipped([
      { line: 3, reason: 'thiếu ngày', short: 'thiếu ngày', raw: '' },
      { line: 41, reason: 'thiếu cột giá đóng cửa', short: 'thiếu giá đóng cửa', raw: '' },
    ]);

    expect(lines).toHaveLength(2);
  });

  it('nhiều dòng quá thì nói rõ còn bao nhiêu nữa, không cắt im lặng', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      line: i + 1,
      reason: 'thiếu ngày',
      short: 'thiếu ngày',
      raw: '',
    }));

    expect(summarizeSkipped(many, 3)[0]).toContain('… và 7 dòng nữa');
  });

  it('không có dòng hỏng thì không có câu nào', () => {
    expect(summarizeSkipped([])).toEqual([]);
  });
});

describe('closeSeries()', () => {
  it('lấy đúng chuỗi giá đóng cửa cho Beta, Sharpe, MaxDD (FR-12)', () => {
    expect(closeSeries(parsePaste(WF11))).toEqual([25.4, 25.7, 25.3]);
  });
});

/*
 * ── Đợt 22/09/2026: chặn bốn lỗi "ra số sai mà không báo" ───────────────────────────────
 *
 * Cả bốn đều đã tái hiện được bằng mã thật trước khi sửa: không dòng nào bị bỏ qua, không
 * cảnh báo nào nổ, và con số đưa vào công thức thì sai. Mỗi ca dưới đây ghim đúng một lỗi.
 */
describe('parsePaste() — quy ước số Việt Nam và quốc tế', () => {
  it('một cột giá kiểu Việt không bị cắt đôi ở dấu phẩy thập phân', () => {
    // Trước khi sửa: detectDelimiter chọn ',', giá 25,40 thành hai ô và cột cuối '40' làm giá.
    expect(detectDelimiter('25,40\n25,70')).toBe('\t');
    expect(closeSeries(parsePaste('25,40\n25,70\n24,90'))).toEqual([25.4, 25.7, 24.9]);
  });

  it('CSV dấu phẩy mà số cũng dùng phẩy thập phân: ghép lại chứ không đọc 25,40 thành 40', () => {
    const result = parsePaste('15/07/2026,25,40\n16/07/2026,25,70');

    expect(result.columns).toEqual(['date', 'close']);
    expect(closeSeries(result)).toEqual([25.4, 25.7]);
    expect(result.skipped).toEqual([]);
  });

  it('phẩy ngăn nghìn kiểu Anh: 25,100 là hai mươi lăm nghìn một trăm, và nói rõ là phỏng đoán', () => {
    const result = parsePaste('Date\tClose\n15/07/2025\t25,100\n16/07/2025\t25,400');

    expect(result.numberStyle).toBe('en');
    expect(result.numberStyleGuessed).toBe(true);
    expect(closeSeries(result)).toEqual([25100, 25400]);
  });

  it('người dùng chốt lại cách đọc thì bộ đọc theo, không đoán nữa', () => {
    const result = parsePaste(
      'Date\tClose\n15/07/2025\t25,100\n16/07/2025\t25,400',
      undefined,
      'vi',
    );

    expect(result.numberStyleGuessed).toBe(false);
    expect(closeSeries(result)).toEqual([25.1, 25.4]);
  });

  it('chấm ngăn nghìn kiểu Việt: 25.100 cũng là hai mươi lăm nghìn một trăm', () => {
    expect(closeSeries(parsePaste('Ngày\tĐóng\n15/07/2025\t25.100'))).toEqual([25100]);
  });

  it('ô có cả chấm lẫn phẩy thì dấu đứng SAU là thập phân, không phải đoán', () => {
    const anh = parsePaste('Ngày\tĐóng\n15/07/2025\t1,234.56');
    expect(anh.numberStyleGuessed).toBe(false);
    expect(closeSeries(anh)).toEqual([1234.56]);

    const viet = parsePaste('Ngày\tĐóng\n15/07/2025\t1.234,56');
    expect(closeSeries(viet)).toEqual([1234.56]);
  });

  it('bỏ được đơn vị tiền và đọc ngoặc kế toán thành số âm', () => {
    const result = parsePaste('Ngày\tĐóng\n15/07/2025\t25,40 ₫\n16/07/2025\t(25,70)');

    expect(closeSeries(result)).toEqual([25.4]);
    expect(result.skipped[0]?.reason).toContain('lớn hơn 0');
  });
});

describe('parsePaste() — chiều thời gian', () => {
  const CU_TRUOC = '15/07/2026\t25,40\n16/07/2026\t25,70\n17/07/2026\t25,30';
  const MOI_TRUOC = '17/07/2026\t25,30\n16/07/2026\t25,70\n15/07/2026\t25,40';

  it('chuỗi xếp cũ trước thì giữ nguyên', () => {
    const result = parsePaste(CU_TRUOC);

    expect(result.order).toBe('oldest-first');
    expect(result.reordered).toBe(false);
    expect(closeSeries(result)).toEqual([25.4, 25.7, 25.3]);
  });

  it('chuỗi xếp mới trước — kiểu CafeF, Vietstock, investing.com — được đảo lại', () => {
    const result = parsePaste(MOI_TRUOC);

    expect(result.order).toBe('newest-first');
    expect(result.reordered).toBe(true);
    // `CalcContext.series` đòi phiên CŨ trước phiên MỚI. Đảo sai làm Sharpe đổi dấu.
    expect(closeSeries(result)).toEqual([25.4, 25.7, 25.3]);
  });

  it('không đọc được ngày thì KHÔNG tự sắp, và nói là không biết thứ tự', () => {
    const result = parsePaste('25,40\n25,70\n25,30');

    expect(result.order).toBe('unknown');
    expect(result.reordered).toBe(false);
    expect(closeSeries(result)).toEqual([25.4, 25.7, 25.3]);
  });

  it('ngày lộn xộn cũng là không biết thứ tự, thà nói không biết còn hơn sắp sai', () => {
    expect(parsePaste('16/07/2026\t25,70\n15/07/2026\t25,40\n17/07/2026\t25,30').order).toBe(
      'unknown',
    );
  });
});

describe('parsePaste() — phần đầu file không phải dữ liệu', () => {
  it('bỏ dòng ghi chú # của chính bản xuất CSV, cột không bị lệch', () => {
    const result = parsePaste('# Faculator Finbox\nNgày,Đóng\n15/07/2026,25.4\n16/07/2026,25.7');

    expect(result.preamble).toBe(1);
    expect(result.columns).toEqual(['date', 'close']);
    expect(closeSeries(result)).toEqual([25.4, 25.7]);
  });

  it('bỏ dấu BOM ở đầu file', () => {
    expect(closeSeries(parsePaste('﻿15/07/2026\t25,40'))).toEqual([25.4]);
  });
});

describe('guessColumns() — cột khối lượng', () => {
  it('bảng Ngày · Giá · Khối lượng không gán khối lượng thành giá đóng cửa', () => {
    const result = parsePaste('15/07/2026\t25,40\t1250000\n16/07/2026\t25,70\t980000');

    expect(result.columns).toEqual(['date', 'close', 'volume']);
    expect(closeSeries(result)).toEqual([25.4, 25.7]);
    expect(result.rows[0]?.volume).toBe(1250000);
  });

  it('bảng Ngày · Giá hai cột vẫn lấy cột cuối làm giá đóng cửa', () => {
    expect(parsePaste('15/07/2026\t25,40\n16/07/2026\t25,70').columns).toEqual(['date', 'close']);
  });
});

/*
 * ── Lối vào thứ hai: lưới nhập ──────────────────────────────────────────────────────────
 *
 * Từ 22/09/2026 giao diện WF-11 không còn ô văn bản tự do, nên `parsePaste()` không còn là lối
 * vào duy nhất. `splitPasteTable()` lo nửa cắt ô để đổ vào lưới, `parseCells()` lo nửa đọc số
 * từ chính lưới ấy. Điều phải giữ: hai lối vào cho ra CÙNG kết quả trên cùng dữ liệu — nếu
 * lệch thì bốn cơ chế chặn số sai chỉ còn chạy ở một nửa sản phẩm.
 */
describe('splitPasteTable()', () => {
  it('cắt ô và đoán cột, chưa đọc số nào', () => {
    const table = splitPasteTable(WF11);

    expect(table.cells).toHaveLength(3);
    expect(table.cells[0]).toEqual(['15/07/2026', '25.10', '25.60', '24.90', '25.40']);
    expect(table.columns).toEqual(['date', 'open', 'high', 'low', 'close']);
  });

  it('bỏ dòng tiêu đề khỏi phần thân nhưng vẫn dùng nó để đặt tên cột', () => {
    const table = splitPasteTable('Ngày,Đóng\n15/07/2026,25.4\n16/07/2026,25.7');

    expect(table.hasHeader).toBe(true);
    expect(table.columns).toEqual(['date', 'close']);
    expect(table.cells).toEqual([
      ['15/07/2026', '25.4'],
      ['16/07/2026', '25.7'],
    ]);
  });

  it('giữ nguyên dòng hỏng — lưới phải bày nó ra thì người dùng mới sửa được', () => {
    expect(splitPasteTable('15/07\t25,40\n16/07\tn/a').cells).toHaveLength(2);
  });

  it('bỏ dòng ghi chú # của chính bản xuất CSV và đếm lại', () => {
    const table = splitPasteTable('# Faculator Finbox\nNgày,Đóng\n15/07/2026,25.4');

    expect(table.preamble).toBe(1);
    expect(table.cells).toEqual([['15/07/2026', '25.4']]);
  });
});

describe('parseCells()', () => {
  const OHLC: ReadonlyArray<ColumnKind> = ['date', 'open', 'high', 'low', 'close'];

  it('cho cùng kết quả với parsePaste trên cùng dữ liệu', () => {
    const viaText = parsePaste(WF11);
    const viaGrid = parseCells(splitPasteTable(WF11).cells, OHLC);

    expect(viaGrid.rows).toEqual(viaText.rows);
    expect(viaGrid.numberStyle).toBe(viaText.numberStyle);
    expect(viaGrid.order).toBe(viaText.order);
  });

  /*
   * Lưới luôn chừa dòng trống ở cuối để gõ tiếp. Tính nó là dòng hỏng thì mọi lần dán xong đều
   * kèm một cảnh báo rỗng, và cảnh báo rỗng dạy người dùng bỏ qua cảnh báo thật.
   */
  it('dòng trống hoàn toàn không phải dòng bỏ qua', () => {
    const result = parseCells(
      [
        ['15/07/2026', '25,4'],
        ['', ''],
        ['   ', ''],
      ],
      ['date', 'close'],
    );

    expect(result.rows).toHaveLength(1);
    expect(result.skipped).toEqual([]);
  });

  it('số dòng trong lời báo lỗi đếm theo đúng dòng trên lưới', () => {
    const result = parseCells(
      [
        ['15/07/2026', '25,4'],
        ['16/07/2026', 'n/a'],
        ['17/07/2026', '25,3'],
      ],
      ['date', 'close'],
    );

    expect(result.skipped.map((row) => row.line)).toEqual([2]);
  });

  it('vẫn lật chuỗi xếp phiên mới trước — cơ chế chặn số sai chạy cho cả lối gõ tay', () => {
    const result = parseCells(
      [
        ['17/07/2026', '25,3'],
        ['16/07/2026', '25,7'],
        ['15/07/2026', '25,4'],
      ],
      ['date', 'close'],
    );

    expect(result.reordered).toBe(true);
    expect(closeSeries(result)).toEqual([25.4, 25.7, 25.3]);
  });

  it('vẫn quyết quy ước số theo CẢ lưới, và nói ra khi phải đoán', () => {
    const cells = [
      ['15/07/2026', '25,100'],
      ['16/07/2026', '25,400'],
    ];

    const guessed = parseCells(cells, ['date', 'close']);
    expect(guessed.numberStyle).toBe('en');
    expect(guessed.numberStyleGuessed).toBe(true);
    expect(closeSeries(guessed)).toEqual([25100, 25400]);

    // Người dùng chốt lại thì đọc theo họ, và không hỏi nữa.
    const chosen = parseCells(cells, ['date', 'close'], 'vi');
    expect(chosen.numberStyleGuessed).toBe(false);
    expect(closeSeries(chosen)).toEqual([25.1, 25.4]);
  });

  it('không có cột ngày thì nói thẳng là không biết thứ tự', () => {
    expect(parseCells([['25,4'], ['25,7']], ['close']).order).toBe('unknown');
  });

  it('lưới rỗng cho kết quả rỗng, không ném lỗi', () => {
    const result = parseCells([['', '']], ['date', 'close']);

    expect(result.rows).toEqual([]);
    expect(result.skipped).toEqual([]);
  });

  /*
   * Lưới luôn có cột Ngày từ 13/10/2026, kể cả khi người dùng chỉ dán một cột giá đóng cửa —
   * thứ FR-12 cần cho Beta, Sharpe và VaR. Cột Ngày trống ở MỌI dòng thì đọc như bảng không có
   * cột ngày: phiên vẫn ra, và thứ tự là 'unknown' để giao diện nói thẳng.
   */
  it('cột Ngày trống ở mọi dòng thì không đòi ngày, và nói là không biết thứ tự', () => {
    const result = parseCells(
      [
        ['', '', '', '', '25,4', ''],
        ['', '', '', '', '25,7', ''],
      ],
      SERIES_COLUMNS,
    );

    expect(closeSeries(result)).toEqual([25.4, 25.7]);
    expect(result.skipped).toEqual([]);
    expect(result.order).toBe('unknown');
    // Trả đúng các cột của lưới, không phải bản đã gạt cột ngày ra để đọc.
    expect(result.columns).toEqual([...SERIES_COLUMNS]);
  });

  it('chỉ cần một dòng có ngày là dòng thiếu ngày lại bị chỉ đúng ô', () => {
    const result = parseCells(
      [
        ['15/07/2026', '', '', '', '25,4', ''],
        ['', '', '', '', '25,7', ''],
      ],
      SERIES_COLUMNS,
    );

    expect(result.rows).toHaveLength(1);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0]?.line).toBe(2);
    expect(result.skipped[0]?.column).toBe('date');
  });
});

/*
 * ── Ngày trùng: cùng luật với bảng WF-05 (28/10/2026) ───────────────────────────────────
 *
 * Tester báo, chủ dự án giao sửa: "Dán dữ liệu chuỗi OHLC không check ngày đã tồn tại (không đồng
 * nhất với thao tác Thêm dòng)". Bảng WF-05 báo ngày trùng qua `checkSeries()`; bộ đọc của tấm dán
 * thì không có luật ấy, nên phiên lặp đi thẳng vào bảng và chỉ bị chỉ ra sau khi đã Nạp. Các ca dưới
 * ghim rằng hai nơi dùng CHUNG một khoá ngày và cùng báo lần gặp sau.
 */
describe('parseCells() — ngày trùng, cùng luật với bảng WF-05', () => {
  it('lần gặp sau của một ngày bị bỏ qua và chỉ đúng ô Ngày; lần gặp đầu vẫn được nạp', () => {
    const result = parseCells(
      [
        ['14/09/2026', '109'],
        ['15/09/2026', '111'],
        ['15/09/2026', '205'],
      ],
      ['date', 'close'],
    );

    expect(closeSeries(result)).toEqual([109, 111]);
    expect(result.skipped).toEqual([
      {
        line: 3,
        reason: 'trùng ngày với một dòng khác',
        short: 'trùng ngày',
        column: 'date',
        message: 'Ngày này đã có ở một dòng khác.',
        raw: '15/09/2026 205',
      },
    ]);
    expect(summarizeSkipped(result.skipped)).toEqual(['trùng ngày với một dòng khác (dòng 3)']);
  });

  it('cùng một ngày viết hai lối vẫn là trùng — đúng khoá của checkSeries()', () => {
    const cells = [
      ['2026-09-15', '111'],
      ['15/09/2026', '205'],
    ];
    const result = parseCells(cells, ['date', 'close']);
    const bang = checkSeries(
      cells.map(([date = '', close = '']) => ({
        date,
        open: null,
        high: null,
        low: null,
        close: Number(close),
        volume: null,
      })),
    );

    expect(result.skipped.map((row) => row.line)).toEqual([2]);
    // Bảng WF-05 cũng báo đúng dòng thứ hai, cùng một lý do.
    expect(bang.rows.map((row) => [row.index + 1, row.issues.map((issue) => issue.code)])).toEqual([
      [2, ['DUPLICATE_DATE']],
    ]);
  });

  it('hai ngày bằng nhau không còn làm cả bảng thành "không đọc được thứ tự"', () => {
    const result = parseCells(
      [
        ['14/09/2026', '109'],
        ['15/09/2026', '111'],
        ['15/09/2026', '205'],
      ],
      ['date', 'close'],
    );

    expect(result.order).toBe('oldest-first');
  });

  it('dòng hỏng không phải "phiên đã ghi": phiên cùng ngày phía sau vẫn được nạp', () => {
    const result = parseCells(
      [
        ['15/09/2026', ''],
        ['15/09/2026', '111'],
      ],
      ['date', 'close'],
    );

    expect(closeSeries(result)).toEqual([111]);
    expect(result.skipped.map((row) => [row.line, row.short])).toEqual([[1, 'thiếu giá đóng cửa']]);
  });

  it('chuỗi chỉ có giá đóng cửa (cột Ngày trống mọi dòng) không bị dò trùng', () => {
    const result = parseCells(
      [
        ['', '', '', '', '25,4', ''],
        ['', '', '', '', '25,4', ''],
      ],
      SERIES_COLUMNS,
    );

    expect(closeSeries(result)).toEqual([25.4, 25.4]);
    expect(result.skipped).toEqual([]);
  });

  it('lối dán chữ cũng thế: dán hai lần cùng một đoạn thì phiên lặp không vào chuỗi', () => {
    const result = parsePaste('15/09/2026\t111\n15/09/2026\t111');

    expect(closeSeries(result)).toEqual([111]);
    expect(result.skipped.map((row) => row.short)).toEqual(['trùng ngày']);
  });
});

/*
 * ── Chèn dòng mới theo ngày (28/10/2026) ─────────────────────────────────────────────────
 *
 * Nửa còn lại của cùng lỗi: mẩu dán không tiêu đề từng ĐÈ lên các ô dưới con trỏ theo vị trí, nên
 * dán một phiên vào dòng 1 là thay mất phiên đang nằm ở đó — im lặng. Dòng dán có ngày nay là một
 * phiên MỚI và đứng ở đúng ngày của nó.
 */
describe('mergeRowsByDate()', () => {
  const LUOI: ReadonlyArray<ReadonlyArray<string>> = [
    ['10/09/2026', '107'],
    ['11/09/2026', '105'],
    ['15/09/2026', '111'],
    ['', ''],
  ];
  const ngay = (grid: ReadonlyArray<ReadonlyArray<string>>): string[] =>
    grid.map((row) => row[0] ?? '');

  it('dòng mới đứng đúng ngày của nó, dòng đã có không đổi, dòng trống vẫn ở cuối', () => {
    expect(mergeRowsByDate(LUOI, [['14/09/2026', '109']], 0)).toEqual([
      ['10/09/2026', '107'],
      ['11/09/2026', '105'],
      ['14/09/2026', '109'],
      ['15/09/2026', '111'],
      ['', ''],
    ]);
  });

  it('cùng ngày thì đứng SAU dòng đã có — bộ đọc báo dòng mới là trùng, như "Thêm dòng"', () => {
    const grid = mergeRowsByDate(LUOI, [['15/09/2026', '205']], 0);

    expect(grid.slice(2, 4)).toEqual([
      ['15/09/2026', '111'],
      ['15/09/2026', '205'],
    ]);
    const result = parseCells(grid, ['date', 'close']);
    expect(result.skipped.map((row) => row.line)).toEqual([4]);
    expect(closeSeries(result)).toEqual([107, 105, 111]);
  });

  it('mới hơn mọi dòng thì về cuối phần dữ liệu, cũ hơn mọi dòng thì lên đầu', () => {
    const grid = mergeRowsByDate(
      LUOI,
      [
        ['16/09/2026', '120'],
        ['09/09/2026', '100'],
      ],
      0,
    );

    expect(ngay(grid)).toEqual([
      '09/09/2026',
      '10/09/2026',
      '11/09/2026',
      '15/09/2026',
      '16/09/2026',
      '',
    ]);
    expect(parseCells(grid, ['date', 'close']).order).toBe('oldest-first');
  });

  it('lưới xếp mới trước thì chèn theo chiều ấy, và dòng mới vẫn đứng sau dòng cùng ngày', () => {
    const giam = [
      ['15/09/2026', '111'],
      ['11/09/2026', '105'],
      ['10/09/2026', '107'],
    ];
    const grid = mergeRowsByDate(
      giam,
      [
        ['14/09/2026', '109'],
        ['11/09/2026', '200'],
      ],
      0,
    );

    expect(grid).toEqual([
      ['15/09/2026', '111'],
      ['14/09/2026', '109'],
      ['11/09/2026', '105'],
      ['11/09/2026', '200'],
      ['10/09/2026', '107'],
    ]);
  });

  it('nhiều dòng mới chung một chỗ xếp theo ngày; bằng ngày thì giữ thứ tự dán', () => {
    const grid = mergeRowsByDate(
      LUOI,
      [
        ['14/09/2026', 'b'],
        ['12/09/2026', 'a'],
        ['14/09/2026', 'c'],
      ],
      0,
    );

    expect(grid.slice(2, 5)).toEqual([
      ['12/09/2026', 'a'],
      ['14/09/2026', 'b'],
      ['14/09/2026', 'c'],
    ]);
  });

  it('ngày không đọc được đứng sau dòng có dữ liệu cuối, trước dòng trống', () => {
    expect(ngay(mergeRowsByDate(LUOI, [['31/13/2026', '1']], 0))).toEqual([
      '10/09/2026',
      '11/09/2026',
      '15/09/2026',
      '31/13/2026',
      '',
    ]);
  });

  it('dòng mới đứng ngay sau dòng cũ hơn nó; dòng chưa có ngày không bị dời khỏi thứ tự cũ', () => {
    const grid = mergeRowsByDate(
      [
        ['10/09/2026', '107'],
        ['', '99'],
        ['15/09/2026', '111'],
      ],
      [['14/09/2026', '109']],
      0,
    );

    expect(grid).toEqual([
      ['10/09/2026', '107'],
      ['14/09/2026', '109'],
      ['', '99'],
      ['15/09/2026', '111'],
    ]);
  });

  it('không có dòng mới thì trả bản sao y nguyên', () => {
    const grid = mergeRowsByDate(LUOI, [], 0);

    expect(grid).toEqual(LUOI);
    expect(grid).not.toBe(LUOI);
  });
});

/*
 * ── Khuôn sáu cột của lưới ───────────────────────────────────────────────────────────────
 *
 * Chủ dự án, 13/10/2026: *"tạo đủ dữ liệu của 6 cột là thôi không cần tạo gì nữa và cũng không
 * thể tạo được thêm nữa. nếu khách nạp thừa thêm 1 cột dữ liệu chưa rõ tên thì cứ tạo thêm 1 cột
 * thừa ra đó"*. `fitToSeriesColumns()` là chỗ giữ đúng câu ấy: sáu cột luôn đủ và luôn đứng đầu,
 * cột dữ liệu có thừa thì về cuối dưới tên của chính nó.
 */
describe('fitToSeriesColumns()', () => {
  it('bảng hai cột vẫn ra đủ sáu cột, số nằm đúng cột của nó', () => {
    const fitted = fitToSeriesColumns(splitPasteTable('15/07/2026\t25,40\n16/07/2026\t25,70'));

    expect(fitted.columns).toEqual([...SERIES_COLUMNS]);
    expect(fitted.cells).toEqual([
      ['15/07/2026', '', '', '', '25,40', ''],
      ['16/07/2026', '', '', '', '25,70', ''],
    ]);
  });

  it('cột xếp lộn thứ tự trong file thì về đúng thứ tự của lưới', () => {
    const fitted = fitToSeriesColumns(
      splitPasteTable('Đóng\tKL\tNgày\tMở\n25,4\t1000\t15/07/2026\t25,1'),
    );

    expect(fitted.columns).toEqual([...SERIES_COLUMNS]);
    expect(fitted.cells).toEqual([['15/07/2026', '25,1', '', '', '25,4', '1000']]);
  });

  it('cột không rõ tên thành cột thừa ở cuối lưới, mang tên của chính nó', () => {
    const fitted = fitToSeriesColumns(
      splitPasteTable(
        [
          'Ngày\tGiá điều chỉnh\tGiá đóng cửa\tKhối lượng\tGT khớp lệnh',
          '15/07/2026\t25,2\t25,4\t1000\t25,4',
        ].join('\n'),
      ),
    );

    expect(fitted.columns).toEqual([...SERIES_COLUMNS, 'ignore', 'ignore']);
    expect(fitted.names).toEqual(['', '', '', '', '', '', 'Giá điều chỉnh', 'GT khớp lệnh']);
    expect(fitted.cells).toEqual([['15/07/2026', '', '', '', '25,4', '1000', '25,2', '25,4']]);
  });

  it('bảng không có tiêu đề mà thừa cột thì cột thừa không có tên', () => {
    const fitted = fitToSeriesColumns(splitPasteTable('15/07/2026\t1\t2\t0,5\t1,5\t1000\t77\t88'));

    expect(fitted.columns).toEqual([...SERIES_COLUMNS, 'ignore', 'ignore']);
    expect(fitted.names).toEqual(['', '', '', '', '', '', '', '']);
    expect(fitted.cells[0]?.slice(6)).toEqual(['77', '88']);
  });

  // Excel hay kéo theo một Tab cuối dòng: một cột rỗng không tên chỉ làm lưới rộng ra.
  it('cột thừa trống trơn thì không dựng', () => {
    const fitted = fitToSeriesColumns(splitPasteTable('15/07/2026\t25,4\t\n16/07/2026\t25,7\t'));

    expect(fitted.columns).toEqual([...SERIES_COLUMNS]);
  });

  it('không ô nào của người dùng bị mất: mọi ô có chữ đều còn trong lưới', () => {
    const table = splitPasteTable(
      'Ngày\tSàn\tĐóng\tGhi chú\n15/07/2026\tHOSE\t25,4\tphiên đầu\n16/07/2026\tHOSE\t25,7\t',
    );
    const fitted = fitToSeriesColumns(table);

    const before = table.cells.flat().filter((cell) => cell.trim() !== '');
    const after = fitted.cells.flat().filter((cell) => cell.trim() !== '');
    expect([...after].sort()).toEqual([...before].sort());
  });
});

/*
 * Bộ đoán tiêu đề phải nhận ra CHÍNH nhãn cột sản phẩm in ra.
 *
 * Ngày 22/09/2026 nó không nhận: nhãn đổi sang viết đủ chữ ("Giá cao nhất") mà từ vựng vẫn chỉ
 * có "cao nhat", nên nạp lại đúng bảng mình vừa xuất thì hai cột Cao và Thấp không được nhận vai
 * trò nào mà không báo gì. Ca kiểm này quét cả sáu nhãn, nên nhãn nào đổi sau này cũng bị bắt.
 */
describe('guessColumns() — nhãn cột của chính sản phẩm', () => {
  it('mọi nhãn trong COLUMN_LABELS đều được nhận lại đúng vai trò', () => {
    const header = SERIES_COLUMNS.map((kind) => COLUMN_LABELS[kind]).join('\t');

    expect(splitPasteTable(`${header}\n15/07/2026\t1\t2\t0,5\t1,5\t1000`).columns).toEqual([
      ...SERIES_COLUMNS,
    ]);
  });
});

describe('parseCells() — báo ngay ô sai (26/11/2026)', () => {
  const COT: ColumnKind[] = ['date', 'open', 'high', 'low', 'close', 'volume'];

  it('đúng hàng của ảnh chủ dự án: giá đóng cao hơn giá cao nhất thì chỉ ô Giá cao nhất, kèm câu giải thích', () => {
    const result = parseCells([['12/04/2026', '123456', '123457', '111111', '212345', '']], COT);

    expect(result.rows).toHaveLength(0);
    expect(result.skipped).toHaveLength(1);
    const [loi] = result.skipped;
    expect(loi?.line).toBe(1);
    expect(loi?.column).toBe('high');
    expect(loi?.message).toContain('Giá cao nhất');
  });

  it('khối lượng để trống vẫn cho qua: chuỗi thiếu cột phụ là chuyện bình thường', () => {
    const result = parseCells([['12/04/2026', '100', '110', '95', '105', '']], COT);

    expect(result.skipped).toEqual([]);
    expect(result.rows).toHaveLength(1);
  });

  it('ô giá mở cửa không đọc được thì báo đúng ô ấy, không rơi về "để trống"', () => {
    const result = parseCells([['12/04/2026', '12a3', '110', '95', '105', '1000']], COT);

    expect(result.skipped[0]?.column).toBe('open');
    expect(result.skipped[0]?.message).toBe('Không đọc được số "12a3".');
  });

  it('giá cao nhất nhỏ hơn giá thấp nhất, và khối lượng âm, đều bị chỉ đúng ô', () => {
    const caoThap = parseCells([['12/04/2026', '', '90', '100', '95', '']], COT);
    expect(caoThap.skipped[0]?.column).toBe('high');

    const khoiLuongAm = parseCells([['12/04/2026', '100', '110', '95', '105', '-5']], COT);
    expect(khoiLuongAm.skipped[0]?.column).toBe('volume');
  });

  it('mọi dòng bị bỏ qua đều có câu giải thích cho ô hỏng', () => {
    const result = parseCells(
      [
        ['', '', '', '', '105', ''],
        ['12/04/2026', '', '', '', '', ''],
        ['13/04/2026', '', '', '', 'abc', ''],
      ],
      COT,
    );

    expect(result.skipped).toHaveLength(3);
    for (const loi of result.skipped) expect(loi.message).toBeTruthy();
  });
});

/*
 * Lỗi báo 09/12/2026: nạp file CSV, đúng các trường mà không vào đúng cột. Tiêu đề thật của file tải
 * về hiếm khi trùng nguyên văn tên cột của sản phẩm, nên bộ nhận tiêu đề phải khớp theo từ khoá.
 */
describe('tiêu đề CSV thật vào đúng cột của lưới', () => {
  const vao = (text: string) => fitToSeriesColumns(splitPasteTable(text)).cells[0];

  it('Investing: "Price" là giá đóng cửa, cột "Change %" là cột thừa', () => {
    const text =
      '"Date","Price","Open","High","Low","Vol.","Change %"\n"01/02/2026","25.8","25.4","26","25","1.00M","1%"';
    expect(vao(text)?.slice(0, 5)).toEqual(['01/02/2026', '25.4', '26', '25', '25.8']);
  });

  it('"Khối lượng khớp lệnh" và "KLGD" là khối lượng', () => {
    const a =
      'Ngày,Mở cửa,Cao nhất,Thấp nhất,Đóng cửa,Khối lượng khớp lệnh\n02/01/2026,25400,26000,25000,25800,1000000';
    const b = 'Ngay,Open,High,Low,Close,KLGD\n2026-01-02,25.4,26,25,25.8,1000000';
    expect(vao(a)?.[5]).toBe('1000000');
    expect(vao(b)?.[5]).toBe('1000000');
  });

  it('tiêu đề có đơn vị hoặc từ thừa vẫn được nhận là tiêu đề, không thành dòng dữ liệu', () => {
    const text =
      'Ngày giao dịch,Giá mở cửa (nghìn đồng),Giá cao nhất (nghìn đồng),Giá thấp nhất (nghìn đồng),Giá đóng cửa (nghìn đồng),Khối lượng (cp)\n02/01/2026,25.4,26,25,25.8,1000000';
    expect(splitPasteTable(text).hasHeader).toBe(true);
    expect(vao(text)).toEqual(['02/01/2026', '25.4', '26', '25', '25.8', '1000000']);
  });

  it('cột điều chỉnh, thay đổi, giá trị, thoả thuận không bị nhận nhầm là cột của phiên', () => {
    const text =
      'Ngày;Giá điều chỉnh;Giá đóng cửa;Thay đổi;KL khớp lệnh;GT khớp lệnh;KL thỏa thuận;Giá mở cửa;Giá cao nhất;Giá thấp nhất\n02/01/2026;25,7;25,8;0;1000000;9;5;25,4;26;25';
    expect(vao(text)?.slice(0, 6)).toEqual(['02/01/2026', '25,4', '26', '25', '25,8', '1000000']);
  });

  it('MetaStock: <DTYYYYMMDD> là cột ngày, <Ticker> là cột thừa', () => {
    const text =
      '<Ticker>,<DTYYYYMMDD>,<Open>,<High>,<Low>,<Close>,<Vol>\nFPT,20260102,25.4,26,25,25.8,1000000';
    expect(vao(text)?.slice(0, 6)).toEqual(['20260102', '25.4', '26', '25', '25.8', '1000000']);
  });
});
