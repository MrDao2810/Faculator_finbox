// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MARKET_CONFIG, emptyCashflowRow, fail, scheduleOrDefault } from '@/application';
import type { CalcContext, CalcOutput } from '@/application';

import { FeeScheduleField } from './FeeScheduleField';
import { FeeTaxBody } from './FeeTaxBody';
import { LoanScheduleBody } from './LoanScheduleBody';
import { XirrBody } from './XirrBody';
import { hasConfigBlock, hasCustomBody } from './DetailBody';

afterEach(cleanup);

const CTX: CalcContext = {
  asOf: '2026-08-04',
  schedule: scheduleOrDefault(MARKET_CONFIG),
};

/** Đúng bộ số ví dụ của WF-08. */
const WF08 = { quantity: 1_000, months: 5, buyPrice: 92_000, sellPrice: 97_000 };

/** Đúng bộ số ví dụ của WF-14. */
const WF14 = { amount: 800_000_000, rate: 9.5, years: 20, method: 1 };

describe('hasCustomBody()', () => {
  it('chỉ hai công thức có thân riêng', () => {
    expect(hasCustomBody('loi-nhuan-rong')).toBe(true);
    expect(hasCustomBody('lich-tra-no')).toBe(true);
    expect(hasCustomBody('pe')).toBe(false);
  });
});

describe('hasConfigBlock()', () => {
  it('chỉ WF-08 có khối cấu hình trên ô nhập', () => {
    expect(hasConfigBlock('loi-nhuan-rong')).toBe(true);
    // Lịch trả nợ có thân riêng nhưng KHÔNG có khối cấu hình — hai danh sách phải tách nhau.
    expect(hasConfigBlock('lich-tra-no')).toBe(false);
    expect(hasConfigBlock('pe')).toBe(false);
  });
});

describe('FeeScheduleField — hàng biểu phí của WF-08', () => {
  /*
   * Chủ dự án, 13/10/2026: *"chỉ có 1 lựa chọn thì không nên để select"*. Một ô có khung và mũi tên
   * mà mở ra đúng một dòng là điều khiển chết. Ca này ghim chiều ngược của ca cũ (ca cũ đòi một
   * `<select>`): với cấu hình thật, hàng này là chữ.
   */
  it('một biểu phí thì in tên nó thành chữ, không dựng ô chọn', () => {
    expect(MARKET_CONFIG.schedules).toHaveLength(1);

    render(<FeeScheduleField />);

    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByText('Biểu phí')).not.toBeNull();
    expect(screen.getByText(MARKET_CONFIG.schedules[0]?.name.vi ?? '')).not.toBeNull();
  });

  /*
   * Luật đếm theo danh sách chứ không viết cứng "luôn in chữ": ngày MarketConfig có biểu phí thứ
   * hai thì ô chọn phải tự quay lại. Cấu hình thật chỉ có một, nên ca này tự dựng cái thứ hai.
   */
  it('từ hai biểu phí thì dựng ô chọn đủ lựa chọn, chọn sẵn cái mặc định', () => {
    const goc = MARKET_CONFIG.schedules[0];
    if (goc === undefined) throw new Error('không dựng được biểu phí mặc định');
    const haiBieuPhi = [
      goc,
      { ...goc, id: 'bieu-phi-thu', name: { vi: 'Biểu phí thử', en: 'Test schedule' } },
    ];

    render(<FeeScheduleField schedules={haiBieuPhi} />);
    const select = screen.getByLabelText('Biểu phí') as HTMLSelectElement;

    expect([...select.options].map((o) => o.value)).toEqual(haiBieuPhi.map((s) => s.id));
    expect([...select.options].map((o) => o.textContent)).toEqual(haiBieuPhi.map((s) => s.name.vi));
    expect(select.value).toBe(MARKET_CONFIG.defaultScheduleId);
  });

  it('nhãn và dòng phụ truyền vào thì dùng chữ ấy — màn Cài đặt gọi theo lối này', () => {
    render(<FeeScheduleField label="Biểu phí giao dịch" hint="Dòng phụ của màn khác." />);

    expect(screen.getByText('Biểu phí giao dịch')).not.toBeNull();
    expect(screen.getByText('Dòng phụ của màn khác.')).not.toBeNull();
    expect(screen.queryByText('Biểu phí')).toBeNull();
  });

  it('nói rõ hằng số lấy từ đâu — CON-10', () => {
    const { container } = render(<FeeScheduleField />);
    expect(container.textContent).toContain('Market Config');
  });
});

/*
 * ── Câu lỗi từng dòng của bảng XIRR phải là CHỮ, không phải hình dạng object ────────────────────
 *
 * Chủ dự án chụp lại đúng dải này trên màn: *"Dòng 1: [object Object] [object Object]"*, kèm câu
 * *"object cái gì đây. người dùng có phải là coder đâu"*.
 *
 * Gốc: `CashflowRowIssue.message` là `Bilingual` (`{vi, en}`), mà chỗ dựng lại nối thẳng nó vào
 * chuỗi. TypeScript im lặng vì `Array.join()` khai trả `string` với mọi kiểu phần tử — dựng object
 * thẳng vào JSX thì nó báo ngay, nhưng `join()` đã kịp nuốt lỗi trước đó.
 *
 * Nên ca này ghim CẢ HAI chiều: câu thật hiện ra, và không mẩu `[object` nào lọt lên màn. Vế thứ
 * hai mới là cửa chặn — nó bắt được mọi kiểu ép object thành chuỗi, kể cả ở chỗ khác trong thân
 * này, chứ không riêng một câu cụ thể.
 */
describe('XirrBody — dải lỗi từng dòng', () => {
  const KHONG_TINH_DUOC: CalcOutput = fail('%', {
    code: 'INCOMPLETE_INPUT',
    message: { vi: 'Chưa đủ dòng tiền.', en: 'Not enough cash flows.' },
  });

  it('nói thành câu, không để lọt hình dạng object lên màn', () => {
    const { container } = render(
      <XirrBody
        output={KHONG_TINH_DUOC}
        rows={[{ date: '2026-01-05', amount: 0 }]}
        onRowsChange={() => undefined}
      />,
    );

    expect(container.textContent).not.toContain('[object');
    expect(screen.getByText(/Số tiền bằng 0 không phải một dòng tiền/)).not.toBeNull();
  });

  /*
   * Ca ĐẢO NGƯỢC, không xoá: chủ dự án bỏ câu gợi ý dưới tiêu đề bảng, hai câu "Thiếu …" của dòng
   * trống (15/10/2026 — "đoạn text dư thừa") và dòng đếm "N / M dòng tiền dùng được" ("không cần chú
   * thích"). Câu nào quay lại là một quyết định, không phải sơ suất.
   */
  it('dòng trống không in câu "Thiếu …"; không còn câu gợi ý âm/dương, không còn dòng đếm', () => {
    const { container } = render(
      <XirrBody
        output={KHONG_TINH_DUOC}
        rows={[emptyCashflowRow(), emptyCashflowRow()]}
        onRowsChange={() => undefined}
      />,
    );

    expect(screen.queryByText(/Thiếu ngày của dòng tiền này/)).toBeNull();
    expect(screen.queryByText(/Thiếu số tiền/)).toBeNull();
    expect(screen.queryByText(/Số âm là tiền chi ra/)).toBeNull();
    expect(container.querySelector('ul')).toBeNull();
    /*
     * Dòng trống vẫn được đánh dấu bằng nền vàng (lớp `badRow`) — mã lỗi còn nguyên, chỉ câu là không
     * in. Còn cờ "!" đầu dòng và cột của nó thì bỏ ngày 27/10/2026 (chủ dự án: _"bỏ icon chấm than
     * khoanh đỏ như trong ảnh đi"_): ca ĐẢO NGƯỢC, cờ quay lại là một quyết định.
     */
    const dong = [...container.querySelectorAll('tbody tr')];
    expect(dong).toHaveLength(2);
    for (const tr of dong) {
      expect(tr.className).not.toBe('');
      expect(tr.querySelectorAll('td')).toHaveLength(3);
    }
    expect(container.querySelector('tbody')?.textContent).not.toContain('!');
    expect(container.querySelectorAll('thead th')).toHaveLength(3);
    expect(screen.queryByText(/dòng tiền dùng được/)).toBeNull();
    expect(container.textContent).not.toMatch(/\d+ \/ \d+/);
  });

  /*
   * Ca thứ hai vì câu "ngày trùng" dựng ở tầng BẢNG (`checkCashflowSeries`) chứ không ở tầng dòng,
   * tức một nhánh `message` khác hẳn — nhánh duy nhất có nội suy số vào câu.
   */
  it('câu "ngày trùng" cũng là chữ, kể cả khi có nội suy số dòng', () => {
    const { container } = render(
      <XirrBody
        output={KHONG_TINH_DUOC}
        rows={[
          { date: '2026-01-05', amount: -100 },
          { date: '2026-01-05', amount: 50 },
        ]}
        onRowsChange={() => undefined}
      />,
    );

    expect(container.textContent).not.toContain('[object');
    expect(screen.getByText(/đã có ở dòng 1/)).not.toBeNull();
    // Và ngày trong câu in theo lối của bảng ngay trên nó, không in khoá ISO (13/10/2026).
    expect(screen.getByText(/Ngày 05\/01\/2026 đã có/)).not.toBeNull();
    expect(container.textContent).not.toContain('2026-01-05');
  });

  /*
   * Ô ngày của bảng từng là `<input type="date">`: trình duyệt vẽ nó theo ngôn ngữ của trình duyệt
   * (Chrome tiếng Anh in tháng/ngày/năm), lệch với mọi chỗ khác của sản phẩm. Chủ dự án báo đúng
   * kiểu lỗi ấy ở màn Danh mục ngày 13/10/2026 và yêu cầu rà cho đồng bộ.
   */
  it('ô ngày là ô chữ in ngày/tháng/năm', () => {
    render(
      <XirrBody
        output={KHONG_TINH_DUOC}
        rows={[{ date: '2026-10-03', amount: -100 }]}
        onRowsChange={() => undefined}
      />,
    );

    const oNgay = screen.getByLabelText('Dòng 1 · Ngày') as HTMLInputElement;
    expect(oNgay.type).toBe('text');
    expect(oNgay.value).toBe('03/10/2026');
  });

  it('ngày gõ dở được nói ra là chưa đọc được, không bị gọi là thiếu ngày', () => {
    render(
      <XirrBody
        output={KHONG_TINH_DUOC}
        rows={[{ date: '03/1', amount: -100 }]}
        onRowsChange={() => undefined}
      />,
    );

    expect(screen.getByText(/Ngày của dòng này chưa đọc được/)).not.toBeNull();
    expect(screen.queryByText(/Thiếu ngày của dòng tiền này/)).toBeNull();
  });
});

describe('FeeTaxBody — WF-08', () => {
  it('hiện đủ bốn dòng bóc tách kèm công thức trong dòng', () => {
    render(<FeeTaxBody inputs={WF08} ctx={CTX} />);

    expect(screen.getByText('Phí giao dịch mua')).not.toBeNull();
    expect(screen.getByText('Phí giao dịch bán')).not.toBeNull();
    expect(screen.getByText('Thuế CNCK (khi bán)')).not.toBeNull();
    expect(screen.getByText('Phí lưu ký')).not.toBeNull();

    // Công thức phải hiện ngay trong dòng, không giấu đi — WF-08 nêu đích danh.
    expect(screen.getByText('0,15% × 92.000.000 ₫')).not.toBeNull();
    expect(screen.getByText('0,10% × 97.000.000 ₫')).not.toBeNull();
  });

  it('bốn con số chi phí đúng như wireframe dựng sẵn', () => {
    render(<FeeTaxBody inputs={WF08} ctx={CTX} />);

    expect(screen.getByText('138.000 ₫')).not.toBeNull();
    expect(screen.getByText('145.500 ₫')).not.toBeNull();
    expect(screen.getByText('97.000 ₫')).not.toBeNull();
    expect(screen.getByText('1.350 ₫')).not.toBeNull();
    expect(screen.getByText('381.850 ₫')).not.toBeNull();
  });

  it('giá hoà vốn, lãi ròng và ROI ròng khớp wireframe, có dấu + cho số dương', () => {
    render(<FeeTaxBody inputs={WF08} ctx={CTX} />);

    expect(screen.getByText('92.370 ₫')).not.toBeNull();
    expect(screen.getByText('+4.618.150 ₫')).not.toBeNull();
    expect(screen.getByText('+5,01 %')).not.toBeNull();
  });

  /*
   * Ca kiểm ĐẢO: dòng phụ "bán dưới giá này là lỗ" KHÔNG được quay lại.
   *
   * Chủ dự án bỏ nó ngày 01/10/2026 — hai chữ "hoà vốn" ngay trên đã nói đúng điều ấy. Giữ ca
   * kiểm ở dạng đảo thay vì xoá, cùng nếp `quiz.localOnly`: câu ấy xuất hiện lại là một quyết
   * định có người ký, không phải một dòng lọt vào lúc nào không hay. Con số giá hoà vốn thì vẫn
   * phải còn — ca ngay trên gác nó.
   */
  it('KHÔNG nhắc lại "bán dưới giá này là lỗ" — chữ hoà vốn đã nói rồi', () => {
    render(<FeeTaxBody inputs={WF08} ctx={CTX} />);
    expect(screen.queryByText('bán dưới giá này là lỗ')).toBeNull();
    expect(screen.getByText('Giá hoà vốn thực')).not.toBeNull();
  });

  it('thiếu giá bán thì báo đúng ô còn thiếu, TUYỆT ĐỐI không hiện 0 (FR-06)', () => {
    const { container } = render(
      <FeeTaxBody inputs={{ quantity: 1_000, months: 5, buyPrice: 92_000 }} ctx={CTX} />,
    );

    // Dòng phí mua và phí lưu ký vẫn tính được.
    expect(screen.getByText('138.000 ₫')).not.toBeNull();
    expect(screen.getByText('1.350 ₫')).not.toBeNull();

    // Dòng cần giá bán thì hiện “_ _” kèm tên ô còn thiếu.
    expect(screen.getAllByText(/_ _/).length).toBeGreaterThan(0);
    expect(container.textContent).toContain('Giá bán');
    expect(container.textContent).not.toContain('NaN');
  });

  it('bán lỗ thì lãi ròng mang dấu trừ, không mất dấu', () => {
    render(
      <FeeTaxBody
        inputs={{ quantity: 1_000, months: 5, buyPrice: 92_000, sellPrice: 85_000 }}
        ctx={CTX}
      />,
    );

    expect(screen.getByText(/^-7\./)).not.toBeNull();
  });

  it('huy hiệu ROI đổi sắc theo lãi/lỗ, và trung tính khi chưa tính được', () => {
    const roiClassOf = (inputs: Record<string, number>): string => {
      const { container, unmount } = render(<FeeTaxBody inputs={inputs} ctx={CTX} />);
      const badge = container.querySelector('[class*="roi"]');
      const className = badge?.className ?? '';
      unmount();
      return className;
    };

    const base = { quantity: 1_000, months: 5, buyPrice: 92_000 };

    expect(roiClassOf({ ...base, sellPrice: 97_000 })).toMatch(/roiGain/);
    expect(roiClassOf({ ...base, sellPrice: 85_000 })).toMatch(/roiLoss/);

    // Chưa nhập giá bán KHÔNG phải là lỗ — không được tô đỏ một ô còn trống (FR-06).
    const pending = roiClassOf(base);
    expect(pending).toMatch(/roiUnknown/);
    expect(pending).not.toMatch(/roiLoss/);
  });
});

describe('LoanScheduleBody — WF-14', () => {
  it('ba số kết quả khớp ví dụ wireframe', () => {
    render(<LoanScheduleBody inputs={WF14} />);

    expect(screen.getByText('7.457.050 ₫')).not.toBeNull();
    expect(screen.getByText('989,7 triệu ₫')).not.toBeNull();
    expect(screen.getByText('1.789,7 triệu ₫')).not.toBeNull();
  });

  it('mở đầu thu gọn: 3 kỳ đầu, hàng "…", kỳ cuối; "Xem cả bảng" mở bảng rút gọn cũ', () => {
    // Phản hồi 08/12/2026: bảng 20 năm trải ~50 hàng cạnh khối Số liệu 4 ô.
    const { container } = render(<LoanScheduleBody inputs={WF14} />);
    expect(container.querySelectorAll('tbody tr')).toHaveLength(5);

    fireEvent.click(screen.getByRole('button', { name: 'Xem cả bảng' }));
    const rows = container.querySelectorAll('tbody tr');
    expect(rows.length).toBeLessThan(60);
    expect(rows.length).toBeGreaterThan(20);
    expect(screen.getByRole('button', { name: 'Thu gọn' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });

  it('NÓI RÕ đã rút gọn bao nhiêu kỳ, không cắt im lặng', () => {
    render(<LoanScheduleBody inputs={WF14} />);

    // Chính dòng ghi chú phải nêu cả số kỳ đang hiện lẫn tổng số kỳ thật.
    const note = screen.getByText(/Bảng đã rút gọn/).closest('p');
    expect(note?.textContent).toMatch(/\d+\/240/);
  });

  it('có đủ kỳ đầu và kỳ cuối', () => {
    const { container } = render(<LoanScheduleBody inputs={WF14} />);
    const periods = [...container.querySelectorAll('tbody tr th')].map((th) => th.textContent);

    expect(periods[0]).toBe('1');
    expect(periods[periods.length - 1]).toBe('240');
  });

  it('gốc đều thì khoản trả kỳ đầu nặng hơn niên kim', () => {
    render(<LoanScheduleBody inputs={{ ...WF14, method: 2 }} />);
    expect(screen.getByText('9.666.667 ₫')).not.toBeNull();
  });

  it('kỳ hạn 0 thì không dựng bảng, và không ném lỗi', () => {
    const { container } = render(<LoanScheduleBody inputs={{ ...WF14, years: 0 }} />);
    expect(container.querySelector('table')).toBeNull();
  });

  it('không lọt NaN ra màn ở mọi bộ số', () => {
    for (const inputs of [WF14, { ...WF14, rate: 0 }, { ...WF14, method: 2 }]) {
      const { container, unmount } = render(<LoanScheduleBody inputs={inputs} />);
      expect(container.textContent).not.toContain('NaN');
      unmount();
    }
  });

  it('hàng "…" đánh dấu chỗ đã bỏ bớt kỳ, và không đội lốt một kỳ thật', () => {
    const { container } = render(<LoanScheduleBody inputs={WF14} />);
    const gaps = container.querySelectorAll('tbody tr td[colspan]');

    expect(gaps.length).toBeGreaterThan(0);
    // Hàng dấu không có ô <th> số kỳ — nếu có thì nó sẽ lọt vào phép đếm kỳ ở test bên trên.
    for (const gap of gaps) {
      expect(gap.closest('tr')?.querySelector('th')).toBeNull();
    }
    // Trình đọc màn hình phải nghe được câu giải thích, không phải ba dấu chấm.
    expect(screen.getAllByText('đã bỏ bớt các kỳ ở giữa').length).toBe(gaps.length);
  });

  it('bảng ngắn không bị rút gọn thì không có hàng "…" nào', () => {
    const { container } = render(<LoanScheduleBody inputs={{ ...WF14, years: 1 }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem cả bảng' }));
    expect(container.querySelectorAll('tbody tr td[colspan]')).toHaveLength(0);
  });
});
