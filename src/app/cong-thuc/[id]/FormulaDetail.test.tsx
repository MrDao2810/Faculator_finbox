// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  chainGroupsOf,
  DISCLAIMER_VI,
  FORMULAS,
  formatNumber,
  FORMULA_GROUPS,
  FORMULA_USAGE_KEY,
  FORMULA_VISIT_KEY,
  INPUT_DRAFT_KEY,
  NO_VALUE,
  PORTFOLIO_KEY,
  SAMPLE_DATA,
  ACTIVE_TICKER_KEY,
  PRESET_CONTRACT_VERSION,
  PRICE_SERIES_KEY,
  QUIZ_PROGRESS_KEY,
  ROUTES,
  SAVED_CALCS_KEY,
  SERIES_USE_KEY,
  VN_INDEX_BARS,
  WORKING_SERIES_KEY,
  formatIsoDate,
  groupOfFormula,
  parseFormulaUsage,
  parseActiveTicker,
  parseSavedCalcs,
  parseStoredSeries,
  savedCalcsPath,
  serializeStoredSeries,
  t,
} from '@/application';
import type { BaiHuongDan, CauHoiThuongGap, FormulaSpec, QuizItem } from '@/application';
import { DEFAULT_PREFERENCES, PREFERENCES_STORAGE_KEY } from '@/application/preferences';
import { PreferencesProvider } from '@/application/preferences-context';
/*
 * Import sâu, cố ý: `@/ui/charts` (barrel) chỉ export `FormulaChart`/`hasChart` để giữ renderer
 * ngoài chunk chung (xem docblock ở đó) — `CHART_GEOMETRY` không có trong barrel. Test không đóng
 * gói cho trình duyệt và không đi qua luật ESLint chặn `@/core/*` từ `src/app`, nên import sâu ở
 * đây an toàn, chỉ để lấy đúng hằng số hình học đã dùng để giả `getBoundingClientRect()`.
 */
import { CHART_GEOMETRY } from '@/ui/charts/LineChart';

import { FormulaDetail } from './FormulaDetail';
import { baiHuongDanFor } from '@/application/huong-dan';

import { substitutionShape } from '@/application/thay-so';
import { viDuGiaiFor } from '@/application/vi-du';
import { hasMergedCard } from '@/ui/screens';
import { buildNotationView } from './notation-view';
import type { NotationView } from './notation-types';

/**
 * Cổng số liệu thị trường thay bằng bản giả — chỉ đường `?ma=` dùng tới nó.
 *
 * `vi.hoisted` là bắt buộc vì `vi.mock` bị kéo lên đầu file. Thay `@/data` chứ không thay
 * `@/application`: barrel của Application chỉ re-export lại từ đây, và `SAMPLE_DATA` cùng mọi
 * thứ khác vẫn là bản thật nhờ `importOriginal`.
 */
const feed = vi.hoisted(() => ({
  listTickers: vi.fn(),
  snapshots: vi.fn(),
  // Chuỗi mười phiên. Mặc định RỖNG ở `afterEach` — đó là ca 'nguồn không có lịch sử', và mọi
  // ca cũ phải xanh y nguyên trong ca ấy.
  priceHistory: vi.fn(),
}));

vi.mock('@/data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/data')>();
  return { ...actual, MARKET_FEED: feed };
});

/**
 * App router giả — `useRouter()` thật đòi router đã mount, mà màn này được kiểm bằng `render()`
 * trần trong jsdom. Cùng cách `PortfolioScreen.test.tsx` đang làm, và cùng lý do đã ghi ở docblock
 * `RecentSearches`.
 *
 * Màn dùng router đúng MỘT chỗ: nút "Thoát" ở cuối trang (xem `cancelAndLeave()`), nên
 * `router.push` ở đây vừa là bản giả vừa là chỗ soi xem nút ấy đưa người dùng đi đâu.
 */
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

/** Bộ dựng file PDF thật nạp font và chụp canvas — ngoài tầm jsdom; nút Export chỉ cần gọi đúng nó. */
const xuatPdf = vi.hoisted(() => vi.fn((_args: unknown) => Promise.resolve()));
vi.mock('@/ui/sheets/pdf/xuat-pdf', () => ({ xuatPdf }));

/** jsdom chưa cài đặt <dialog>.showModal(); ba bottom sheet cần hai hàm này để mở ra được. */
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
  };
});

/*
 * Mặc định: nguồn KHÔNG có chuỗi phiên.
 *
 * Đặt ở đây chứ không ở `vi.hoisted` vì `mockReset()` trong `afterEach` xoá cả giá trị trả về.
 * Mặc định rỗng nghĩa là mọi ca cũ vẫn chạy đúng hành vi trước đợt nối `tendays` — ca nào cần
 * mười phiên thì tự khai, và chỉ ca ấy.
 */
beforeEach(() => {
  feed.priceHistory.mockResolvedValue([]);
  xuatPdf.mockReset();
  xuatPdf.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  // Ca kiểm chế độ Nâng cao gieo tuỳ chọn vào localStorage — dọn để nó không chảy sang ca sau.
  window.localStorage.clear();
  // Mã dính theo lượt duyệt sống ở sessionStorage; không dọn thì mã của ca trước tự nạp vào ca sau.
  window.sessionStorage.clear();
  // Ca kiểm `?ma=` đổi URL; trả lại đường trơn để ca sau không vô tình nạp một mã.
  window.history.replaceState({}, '', '/');
  feed.listTickers.mockReset();
  feed.snapshots.mockReset();
  feed.priceHistory.mockReset();
  router.push.mockReset();
});

const AS_OF = '2026-08-04';

function specOf(id: string): FormulaSpec {
  const found = FORMULAS.find((f) => f.id === id);
  if (found === undefined) throw new Error(`Registry thiếu công thức '${id}'.`);
  return found;
}

/**
 * Thẻ Công thức dựng một lần cho mỗi spec. Bốn ca quét cả 111 màn gọi `Man` hàng trăm lần; dựng lại
 * KaTeX mỗi lượt là vài giây chết. Khoá theo chính object spec (`WeakMap`), nên ca nào dựng spec tay
 * từ `specOf()` vẫn được dựng riêng, đúng như `page.tsx` sẽ dựng.
 */
const notationCache = new WeakMap<FormulaSpec, NotationView>();

/** Module của nhóm chứa `spec`: đúng thứ `FormulaDetailHost` nạp động ở trang thật (28/10/2026). */
function nhomCua(spec: FormulaSpec) {
  const group = groupOfFormula(spec.id);
  if (group === undefined) throw new Error(`Công thức '${spec.id}' không thuộc nhóm nào.`);
  // Cạnh móc nối có thể bắc qua nhóm file (EPS cơ bản → P/E): nạp thêm nhóm thượng nguồn như Host.
  return chainGroupsOf(spec.id).flatMap((key) => FORMULA_GROUPS[key]);
}

/**
 * Màn chi tiết như `page.tsx` dựng nó.
 *
 * Dựng thẻ Công thức bằng **chính hàm `page.tsx` gọi**, không phải một chuỗi giả: nếu ca kiểm nhận
 * `latexHtml="<math/>"` viết tay thì nó chứng minh được đúng một thứ là component in ra cái nó
 * được đưa — còn việc 111 chuỗi `latex` có dựng nổi hay không thì không ai kiểm. Đi qua hàm thật
 * thì mọi ca dùng `Man` đều là một lượt kiểm KaTeX và khung cách tính kèm theo, miễn phí.
 */
function Man({
  spec,
  bai,
  hoiDap,
}: {
  spec: FormulaSpec;
  bai?: BaiHuongDan;
  hoiDap?: ReadonlyArray<CauHoiThuongGap>;
}) {
  let notation = notationCache.get(spec);
  if (notation === undefined) {
    notation = buildNotationView(spec);
    notationCache.set(spec, notation);
  }
  /*
   * Hai cây dựng SẴN LÚC BUILD ở `page.tsx`, dựng lại ở đây để màn trong jsdom giống màn thật.
   * Thiếu chúng thì dải thay số và công thức của đại lượng dẫn xuất không bao giờ hiện, và mọi ca
   * kiểm về chúng sẽ xanh vì rỗng.
   */
  const thaySoCay = substitutionShape(spec);
  return (
    <FormulaDetail
      spec={spec}
      modules={nhomCua(spec)}
      asOf={AS_OF}
      notation={notation}
      {...(thaySoCay === null ? {} : { thaySoCay })}
      {...(bai === undefined ? {} : { bai })}
      {...(hoiDap === undefined ? {} : { hoiDap })}
    />
  );
}

/**
 * Thanh mã dính theo lượt duyệt — `null` khi màn không dựng nó.
 *
 * Dò qua nút "Đổi mã" rồi ngược lên thẻ cha, KHÔNG dò `getByRole('status')`: màn có nhiều vùng
 * mang vai ấy (dải "không nạp được ô nào", câu nhắc của nút áp dụng giá trị trên biểu đồ…), nên
 * `status` một mình bắt nhầm chỗ. Nút "Đổi mã" thì chỉ thanh này có.
 *
 * Từ 14/09/2026 thanh không còn câu chữ nào, nên dò theo chữ cũng không còn là lối vào được.
 */
function thanhMa(): HTMLElement | null {
  const nut = screen.queryByRole('button', { name: new RegExp(t('detail.tickerChange')) });
  return nut === null ? null : nut.closest('p');
}

/** Như `thanhMa()` nhưng CHỜ thanh hiện ra — dùng sau một lượt nạp không đồng bộ. */
async function thanhMaHienRa(): Promise<HTMLElement> {
  const nut = await screen.findByRole('button', { name: new RegExp(t('detail.tickerChange')) });
  const bar = nut.closest('p');
  if (bar === null) throw new Error('Nút “Đổi mã” không nằm trong thanh mã nào.');
  return bar;
}

/**
 * Ô gõ số trong khối **Số liệu**.
 *
 * Phải khoanh vùng từ khi khối Ví dụ thực tế cũng cho gõ số: hai khối bày CÙNG một giá trị nên ô
 * hai bên mang cùng một tên — đúng nghĩa, vì đó là một con số chứ không phải hai. Thứ phân biệt là
 * TÊN VÙNG, y như cách người dùng phân biệt, nên ca kiểm cũng phân biệt bằng đúng thứ đó.
 *
 * Dò theo vai `textbox` chứ không theo `selector: 'input'`: biến kiểu thanh trượt có hai điều khiển
 * cùng tên, và `input` khớp cả cái `range`.
 */
function oNhap(name: RegExp): HTMLElement {
  const khoi = screen.getByRole('region', { name: t('detail.inputs') });
  return within(khoi).getByRole('textbox', { name });
}

/** Bottom sheet đang mở — chỉ có một tại một thời điểm, hai sheet chồng nhau là bẫy focus. */
function sheetDangMo(): HTMLElement {
  const dialog = document.querySelector('dialog[open]');
  if (dialog === null) throw new Error('Không có bottom sheet nào đang mở.');
  return dialog as HTMLElement;
}

/**
 * Nạp FPT theo đúng đường người dùng đi từ 09/11/2026: "Nạp mẫu" mở THẲNG sheet chọn mã, bấm
 * "Chọn" ở dòng FPT, chờ thanh mã hiện lên.
 *
 * Thay `napDongDau()`, hàm bấm "Nạp" ở dòng đầu sheet bốn mã mẫu (`PresetSheet`, chuỗi 248 phiên
 * tự dựng). Chủ dự án bỏ sheet ấy ở màn chi tiết — xem `openTickerPicker()` ở `FormulaDetail.tsx`.
 * Nguồn giả trả đúng hình dạng Finbox: số liệu cơ bản của `FPT_SNAPSHOT` và chín phiên lịch sử
 * (`CHIN_PHIEN_FPT`), gộp với phiên của thị giá thành MƯỜI phiên.
 */
async function napMa(): Promise<string> {
  feed.listTickers.mockResolvedValue([{ code: 'FPT', name: 'FPT Corp' }]);
  feed.snapshots.mockResolvedValue(new Map([['FPT', FPT_SNAPSHOT]]));
  feed.priceHistory.mockResolvedValue(CHIN_PHIEN_FPT);

  await userEvent.click(screen.getByRole('button', { name: t('detail.loadPreset') }));
  await userEvent.click(await screen.findByRole('button', { name: t('ticker.pick') }));
  await screen.findByRole('button', { name: new RegExp(`${t('detail.tickerChange')} FPT`) });
  return 'FPT';
}

/**
 * Ba nhãn mục còn lại của khối Giải thích, đúng thứ tự wireframe (FR-03).
 *
 * Mục thứ tư, "Công thức này nói lên điều gì" (`explain.meaning`), KHÔNG còn ở khối này từ
 * 30/09/2026: nó in lại đúng câu của khối "Ý nghĩa" đầu màn, nên màn tắt nó (`showMeaning={false}`).
 * Ca "câu Ý nghĩa chỉ in MỘT lần" bên dưới gác chuyện ấy.
 *
 * "Cách đọc kết quả" (`explain.howToRead`) có một ngày (30/09 → 01/10/2026) bị tắt ở đây và chuyển
 * sang in dưới con số ở khối Kết quả — rồi chủ dự án chỉ đúng ảnh chụp cảnh đó và gọi là chữ thừa,
 * nên câu trở lại khối này. Ca "câu Cách đọc kết quả" bên dưới gác chiều ngược: không còn lặp ở
 * khối Kết quả.
 */
const NHAN_GIAI_THICH = [
  'explain.whenToUse',
  'explain.howToRead',
  'explain.commonMistakes',
] as const;

/**
 * Ba mục của khối Giải thích, dưới dạng thẻ `<details>` để đọc được thuộc tính `open`.
 *
 * Lọc theo thẻ chứ không lấy phần tử đầu tiên: vùng in của `ExportSheet` (đã bỏ) từng dựng cùng bốn nhãn ấy
 * thành `<h2>`, nên một truy vấn theo chữ trần khớp hai phần tử ngay khi sheet đã mở. (Từ đợt vá
 * hiệu năng, sheet chỉ được dựng từ lần mở đầu tiên — nhưng chỗ lọc này vẫn phải giữ: nó là thứ
 * nói rằng ta đang dò đúng thẻ `<summary>` của khối gập, không phải một tiêu đề trùng chữ.)
 *
 * Dò `open` chứ không dò chữ: nội dung bốn mục nằm trong DOM cả khi gập, nên một ca kiểm bám vào chữ
 * sẽ xanh ngay cả lúc khối gập kín — đúng kiểu đỗ giả.
 */
function mucGiaiThich(): ReadonlyArray<HTMLDetailsElement> {
  return NHAN_GIAI_THICH.map((key) => {
    const summary = screen.getAllByText(t(key)).find((element) => element.tagName === 'SUMMARY');
    const details = summary?.closest('details');
    if (details === null || details === undefined) throw new Error(`Thiếu mục '${key}' trong DOM.`);
    return details;
  });
}

/*
 * Huy hiệu cấp độ phải BÁM tiêu đề, kể cả khi tên xuống hai dòng.
 *
 * Chủ dự án báo ở khổ hẹp: tên dài xuống hai dòng thì "Nâng cao" rơi hẳn xuống một hàng riêng.
 * Nguyên nhân là hai ô flex cạnh nhau — hết chỗ thì ô sau xuống dòng NGUYÊN KHỐI, nó không chen
 * vào phần trống còn lại ở cuối dòng cuối của ô trước. Cách chữa là cho cả hai vào chung một dòng
 * chảy inline.
 *
 * jsdom không dựng bố cục nên không kiểm được "chúng có thật sự cùng một dòng" — phần ấy đã xem
 * bằng ảnh chụp ở 380px. Ở đây gác ĐIỀU KIỆN CẦN, thứ duy nhất khiến bố cục kia khả thi: huy hiệu
 * và `<h1>` phải là anh em ruột trong cùng một khối. Tách chúng ra hai khối cha là lỗi cũ quay lại
 * ngay, dù CSS có viết gì đi nữa.
 */
describe('WF-03 — huy hiệu cấp độ bám sát tiêu đề', () => {
  it('huy hiệu là anh em ruột của h1, cùng một khối cha', () => {
    render(<Man spec={specOf('capm')} />);

    const heading = screen.getByRole('heading', { level: 1 });
    const badge = screen.getByText(t('level.advanced'));

    expect(badge.parentElement).toBe(heading.parentElement);
  });

  /*
   * Huy hiệu NGOÀI `<h1>`: cấp độ là siêu dữ liệu về công thức, không phải một phần của tên. Nhét
   * vào trong thì tên khả truy cập của tiêu đề thành "CAPM — chi phí vốn chủ sở hữu Nâng cao".
   */
  it('nhưng KHÔNG nằm trong h1 — cấp độ không phải một phần của tên công thức', () => {
    render(<Man spec={specOf('capm')} />);

    const heading = screen.getByRole('heading', { level: 1 });

    expect(heading.textContent).not.toContain(t('level.advanced'));
  });
});

describe('WF-03 — chín khối đúng thứ tự wireframe', () => {
  it('dựng đủ các khối bắt buộc của FR-02, FR-03 và FR-04', () => {
    render(<Man spec={specOf('pe')} />);

    expect(screen.getByRole('heading', { level: 1 })).not.toBeNull();
    expect(screen.getByText('Ý nghĩa')).not.toBeNull();
    expect(screen.getByText('Công thức')).not.toBeNull();
    expect(screen.getByText('Số liệu')).not.toBeNull();
    expect(screen.getByText('Giải thích cho người mới')).not.toBeNull();
    expect(screen.getByText('Nguồn tham khảo')).not.toBeNull();
  });

  /*
   * Lối vào bài hướng dẫn (WF-21, 02/10/2026) — từ đợt 5 là nút "?" ở hàng tiêu đề khối Công thức.
   *
   * Đây là thứ DUY NHẤT của cả gói hướng dẫn mà người dùng chạm tới: 111 trang dựng sẵn mà không
   * có lối vào thì chỉ là 111 URL không ai biết. Yêu cầu gốc nói "ai muốn xem lúc nào thì bấm vào
   * là xem được", nên lối vào là một phần của tính năng, không phải chi tiết trang trí.
   *
   * Nó là `<a href>` thật kèm NEO của mục — nên nó vẫn sang được bài khi JavaScript chưa tải xong,
   * và `verify-static.mjs` vẫn đọc được lối vào trong HTML tĩnh.
   */
  it('có lối vào bài hướng dẫn của chính công thức này', () => {
    render(<Man spec={specOf('pe')} />);

    const link = screen.getByRole('link', { name: /Hướng dẫn: lấy số liệu ở đâu/ });
    expect(link.getAttribute('href')).toMatch(/^\/huong-dan\/cong-thuc\/pe\/?#nhap-so$/);
  });

  /*
   * Đợt 2 (02/10/2026): lối vào ấy VẪN là một link thật, chỉ chặn cú bấm thường để mở panel.
   *
   * Ca thứ ba là ca dễ mất nhất khi ai đó "dọn" nó thành một nút: không có prop bai — tức khi
   * JavaScript chưa tải xong, hoặc id lạ — thì nó phải quay về đúng vai trò link, không nuốt cú
   * bấm rồi chẳng làm gì.
   */
  it('bấm lối vào thì MỞ PANEL, không rời trang', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('pe')} bai={baiHuongDanFor('pe', AS_OF)} />);

    await user.click(screen.getByRole('link', { name: /Hướng dẫn: lấy số liệu ở đâu/ }));

    const khung = await screen.findByRole('dialog');
    /* Khung bật tại nút mang ĐÚNG MỘT mục — mục của chỗ vừa bấm, không phải cả bài. */
    expect(khung.textContent).toContain('Lấy số liệu ở đâu');
    expect(khung.textContent).toContain('Báo cáo tài chính, mục lãi cơ bản trên cổ phiếu.');
    /* Mục "Đọc kết quả" sống ở trang đầy đủ, không khung nào mang nó. */
    expect(khung.textContent).not.toContain('Cao là thị trường kỳ vọng tăng trưởng');
  });

  /*
   * Mục bật ra phải nói VIỆC, không in lại thông tin khối người dùng vừa bấm — đợt 5, chủ dự án:
   * *"đây là hướng dẫn sử dụng nên khi bấm vào đó thì nó là hướng dẫn sử dụng như nào chứ không
   * phải viết lại thông tin của phần đó"*.
   *
   * Không máy nào đọc được "câu này có phải chữ thao tác không". Đọc được điều kề bên và đủ: ba câu
   * `explanation.*` KHÔNG có trong khung, dù khung mở ở bất cứ mục nào. Câu `whenToUse` của `pe` là
   * mẫu tốt nhất — đợt 2–4 nó CHÍNH LÀ nội dung của mục mở ra từ khối Giải thích.
   */
  it('khung không bao giờ in lại ba câu của khối Giải thích', async () => {
    const user = userEvent.setup();
    const spec = specOf('pe');
    render(<Man spec={spec} bai={baiHuongDanFor('pe', AS_OF)} />);

    for (const nhan of [/Hướng dẫn: lấy số liệu ở đâu/, /Hướng dẫn: đọc biểu đồ/]) {
      await user.click(screen.getByRole('link', { name: nhan }));
      const khung = await screen.findByRole('dialog');
      for (const cau of [
        spec.explanation.whenToUse.vi,
        spec.explanation.howToRead.vi,
        spec.explanation.commonMistakes.vi,
      ]) {
        expect(khung.textContent, String(nhan)).not.toContain(cau);
      }
      await user.keyboard('{Escape}');
    }
  });

  it('Ctrl-bấm thì KHÔNG mở panel — trình duyệt lo việc mở tab mới', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('pe')} bai={baiHuongDanFor('pe', AS_OF)} />);

    await user.keyboard('{Control>}');
    await user.click(screen.getByRole('link', { name: /Hướng dẫn: lấy số liệu ở đâu/ }));
    await user.keyboard('{/Control}');

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  /*
   * Ca chủ dự án chụp (14/10/2026): bấm "Xem ví dụ minh hoạ" thì thanh trượt "Số phiên trong kỳ"
   * sang 55, mà khung "?" vẫn ghi "60 phiên là khoảng ba tháng" — câu viết quanh số mặc định. Khung
   * phải đọc số đang có trong ô. Đi đúng luồng đã chụp, không gõ tay một con số dựng sẵn.
   */
  it('câu minh hoạ trong khung đi theo số đang có trong ô, không theo số mặc định', async () => {
    const user = userEvent.setup();
    const id = 'bien-do-dao-dong-lon-nhat';
    render(<Man spec={specOf(id)} bai={baiHuongDanFor(id, AS_OF)} />);

    await user.click(screen.getByRole('link', { name: /Hướng dẫn: lấy số liệu ở đâu/ }));
    expect((await screen.findByRole('dialog')).textContent).toContain(
      '60 phiên là khoảng 3 tháng.',
    );
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    await user.click(screen.getByRole('link', { name: /Hướng dẫn: lấy số liệu ở đâu/ }));

    const khung = await screen.findByRole('dialog');
    expect(khung.textContent).toContain('55 phiên là khoảng 2,5 tháng.');
    expect(khung.textContent).not.toContain('60 phiên');
  });

  it('không có bài thì link về đúng vai trò link, không nuốt cú bấm', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('pe')} />);

    await user.click(screen.getByRole('link', { name: /Hướng dẫn: lấy số liệu ở đâu/ }));

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  /*
   * Esc đóng khung. Từ 03/10/2026 khung là một hộp nổi bật ra tại nút, không phải `<dialog>`
   * trượt từ mép phải — nên đóng là tháo hẳn, và ca kiểm đổi chiều theo (trước đây nó gác điều
   * ngược lại: thẻ phải Ở LẠI để `close()` kịp trả tiêu điểm).
   */
  it('bấm nút Đóng thì khung biến mất', async () => {
    const user = userEvent.setup();
    const { container } = render(<Man spec={specOf('pe')} bai={baiHuongDanFor('pe', AS_OF)} />);

    await user.click(screen.getByRole('link', { name: /Hướng dẫn: lấy số liệu ở đâu/ }));
    await screen.findByRole('dialog');

    await user.keyboard('{Escape}');

    /* Khung bật tại nút không phải `<dialog>`: đóng là tháo hẳn, không có trạng thái gì tiếc. */
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  /*
   * ĐÚNG BA nút "?" trên màn, và danh sách này là chỗ trả lời câu "vì sao chỗ kia không có".
   *
   * Chủ dự án chốt 02/10/2026: *"cần làm rõ là những chỗ khó hiểu và quan trọng thì mới cần ?"*,
   * rồi 03/10/2026 bổ sung: *"thêm ? ở những nơi mà công thức đang khó hiểu"*. Luật rút ra, và nó
   * chặt hơn luật đợt 3: một "?" chỉ xuất hiện ở chỗ màn TỰ NÓ không trả lời được câu hỏi nó vừa
   * gây ra, VÀ ở đó có một việc phải làm. Khối chỉ để đọc thì không cần "?".
   *
   * ĐƯỢC PHÉP, mỗi chỗ một khoảng trống ĐO ĐƯỢC trên màn:
   *   1. Hàng tiêu đề khối Số liệu → "Lấy số liệu ở đâu". Màn in nhãn và đơn vị cạnh mỗi ô, nhưng
   *      không chỗ nào nói LẤY con số ấy ở đâu — báo cáo nào, dòng nào. 269 ô, 269 câu, và
   *      `guide-111.json` là nguồn duy nhất có chúng.
   *   2. Hàng tiêu đề khối Biểu đồ → "Đọc biểu đồ". Dự án đã TỰ GHI khoảng trống này: hai câu
   *      `chart.applyHintReady` / `chart.applyHintTimeAxis` bị bỏ ngày 14/09/2026, và chú thích
   *      tại chỗ ghi *"Không còn câu nào nói ra điều ấy, nên cú bấm đầu tiên trên những màn đó
   *      trông như tính năng không hoạt động."* Bài nay nói thứ khác — một đoạn cho đúng LOẠI hình
   *      đang vẽ — nhưng khoảng trống thì vẫn là khoảng trống ấy.
   *
   * BỊ LOẠI, mỗi chỗ một lý do đo được — đừng thêm lại mà không đọc:
   *   · Hàng tiêu đề khối Công thức. CÓ ở đợt 5–7 và BỎ ở đợt 8, và lý do KHÁC HẲN mọi mục khác ở
   *     danh sách này: nút ấy được lập luận chắc nhất trong ba nút (khung "Cách tính" đã có sẵn,
   *     112 khung trên 61 công thức, mà dấu hiệu mời duy nhất là con trỏ bàn tay — thứ ngón tay
   *     không bao giờ thấy). Nó đi vì MỤC NÓ MỞ hết nội dung: chủ dự án chốt bài chỉ mang chữ
   *     trong `guide-111.json`, và file ấy không có chữ nào cho việc đọc hình. Có chữ cho mục ấy
   *     thì dựng lại — đó là việc duy nhất còn thiếu.
   *   · Hàng tiêu đề khối Giải thích. CÓ ở đợt 3–4 và BỎ ở đợt 5: mục nó mở in
   *     `explanation.whenToUse`, đúng câu khối ấy đang in ở ngay dưới nút. Khối Giải thích là chữ
   *     để đọc, không có thao tác nào. Thêm lại thì phải mang theo một mục nói VIỆC.
   *   · Khối Kết quả. Không có hàng tiêu đề nào để bấu: `<h2 id="khoi-ket-qua">` mang lớp
   *     `visually-hidden`, nên một nút thêm vào sẽ thành một hàng riêng trên hoặc dưới thẻ, không
   *     cạnh chữ nào — và ở khuôn thẻ gộp nó lọt vào ô lưới cạnh hàng ô nhập. Mục "Có kết quả rồi
   *     thì làm gì" đọc được từ trang đầy đủ.
   *   · Thẻ cảnh báo khi không tính được. Màn đã in NGUYÊN NHÂN và CÁCH SỬA do chính `calc` viết,
   *     kèm cả hai lối ra dưới dạng nút. Khung chỉ thêm được các ca hỏng KHÁC của cùng công thức —
   *     không phải câu người dùng đang hỏi. Thêm nữa: `INCOMPLETE_INPUT` không có mục nào trong
   *     bài, và 11 công thức không có mục "Khi kết quả hiện _ _" nào cả.
   *   · Hàng "Dán chuỗi giá". Khối Kết quả đã nói số phiên cụ thể của chính công thức đó ("Cần ít
   *     nhất 20 phiên giá, hiện mới có 0.") và cả hai lối ra nằm ngay trên màn. Câu số phiên của
   *     bài cũng đã nằm trong mục "Lấy số liệu ở đâu" mà nút thứ hai mở.
   *   · Ô nhận số từ công thức khác (`LinkedInput`) và khối "Số liệu lấy từ công thức khác". 5 công
   *     thức, chỉ ở Nâng cao, đã tự nói ở ba tầng. Thêm "?" là dựng lại đúng cái sơ đồ đã bỏ ngày
   *     16/09/2026.
   *   · `ConstantsNote` — nó mang sẵn câu trả lời và lối ra trong chính câu chữ của nó. (Khối thứ
   *     hai từng kê ở đây, `DerivedNote`, đã bỏ ngày 06/10/2026.)
   *
   * Cảnh báo của một phép tính hiện ở BỐN chỗ (khối Kết quả, ô móc nối, khối chuỗi, biểu đồ).
   * Rải "?" theo từng chỗ cảnh báo hiện ra là một màn hỏng mọc 3–4 nút cùng trỏ về một mục.
   */
  it('đúng HAI nút "?" trên màn, không hơn', () => {
    render(<Man spec={specOf('pe')} bai={baiHuongDanFor('pe', AS_OF)} />);

    const nut = screen.getAllByRole('link', { name: /^Hướng dẫn:/ });
    expect(nut).toHaveLength(2);

    const dich = nut.map((a) => a.getAttribute('href') ?? '');
    for (const neo of ['#nhap-so', '#doc-bieu-do']) {
      expect(
        dich.some((h) => h.endsWith(neo)),
        neo,
      ).toBe(true);
    }
    /* Cả ba trỏ về bài của CHÍNH công thức này, không phải một trang hướng dẫn chung. */
    for (const h of dich) expect(h).toMatch(/^\/huong-dan\/cong-thuc\/pe\/?#/);
  });

  /*
   * 9 công thức `chartType: 'none'` không dựng khối biểu đồ, nên nút thứ ba không có — và bài của
   * chúng cũng không có mục "Đọc biểu đồ". Hai điều ấy phải đi cùng nhau: một nút trỏ vào mục
   * không tồn tại là một cú bấm rơi xuống đầu trang.
   */
  it('công thức không có biểu đồ thì không có nút "?" của biểu đồ', () => {
    render(
      <Man spec={specOf('phi-giao-dich-mua')} bai={baiHuongDanFor('phi-giao-dich-mua', AS_OF)} />,
    );

    const nut = screen.getAllByRole('link', { name: /^Hướng dẫn:/ });
    expect(nut).toHaveLength(1);
    expect(screen.queryByRole('link', { name: /Hướng dẫn: đọc biểu đồ/ })).toBeNull();
  });

  /* Công thức ở khuôn thẻ gộp cũng phải có đủ ba nút: luật `.merged .blockTitle` chỉ ẩn CHỮ
     tiêu đề, không ẩn hàng chứa nó — nên nút sống sót. `pe` nằm trong `MERGED_CARDS`. */
  it('nút ở khối Số liệu mở panel ĐÚNG MỤC của nó', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('pe')} bai={baiHuongDanFor('pe', AS_OF)} />);

    await user.click(screen.getByRole('link', { name: /Hướng dẫn: lấy số liệu ở đâu/ }));

    const khung = await screen.findByRole('dialog');
    expect(khung.querySelector('#goi-y-nhap-so')).not.toBeNull();
  });

  /*
   * Phần ký hiệu trong tên ô ở khung "Lấy số liệu ở đâu" mở khung CHÚ THÍCH của thẻ Công thức ngay
   * trong khung "?" (28/10/2026). Chủ dự án khoanh '(TSNH)' và '(N)' trên `ncav-tren-co-phieu`: _"khi
   * hover vào thì cần chuyển con trỏ chuột thành bàn tay và hiện thêm popup mới chú thích chứ không
   * phải sáng phần trước"_ — bản đầu cùng ngày tô ký hiệu của ô ở thẻ Công thức khi rê vào cả hàng.
   */
  describe('khung "Lấy số liệu ở đâu": ký hiệu trong tên ô mở khung chú thích', () => {
    /** Rê chuột — jsdom không có `PointerEvent` đầy đủ, nên dựng sự kiện mang `pointerType` bằng tay. */
    function reChuot(
      type: 'pointerover' | 'pointerout',
      target: Element,
      relatedTarget: Element | null = null,
    ) {
      const event = new MouseEvent(type, { bubbles: true, relatedTarget });
      Object.defineProperty(event, 'pointerType', { value: 'mouse' });
      act(() => {
        target.dispatchEvent(event);
      });
    }

    async function moKhung(id: string) {
      const user = userEvent.setup();
      const spec = specOf(id);
      const { container } = render(<Man spec={spec} bai={baiHuongDanFor(id, AS_OF)} />);
      await user.click(screen.getByRole('link', { name: /Hướng dẫn: lấy số liệu ở đâu/ }));
      const khung = await screen.findByRole('dialog');
      const the = container.querySelector('[class*="formulaCard"]') as HTMLElement;
      return { user, spec, khung, the };
    }

    /*
     * Sheet 177 (23/12/2026): QA chụp "Số tiền vay (P)" bật "P: số tiền vay ban đầu, ₫" — khung chỉ
     * nhắc lại tên ô và che dòng hướng dẫn. Chủ dự án chọn: ký hiệu không có bước tính hay liên kết
     * thì in thường trong khung này (đảo quyết định 04/11/2026 và phần '(TSNH)', '(N)' của 28/10).
     */
    it.each([
      ['tra-gop-goc-deu', 'Số tiền vay (P)'],
      ['ncav-tren-co-phieu', 'Tài sản ngắn hạn (TSNH)'],
      ['ncav-tren-co-phieu', 'Số cổ phiếu lưu hành (N)'],
      ['cagr', 'Giá trị cuối kỳ (Vcuoi)'],
    ])('%s: "%s" không có bước tính nên in thường, không nút, không khung', async (id, ten) => {
      const { khung } = await moKhung(id);
      const dt = [...khung.querySelectorAll('dt')].find((d) => d.textContent === ten);
      expect(dt).toBeDefined();
      expect(dt?.querySelector('button')).toBeNull();
      expect(within(khung).queryByRole('group')).toBeNull();
    });

    it('rê chuột vào "(V)" thì mở khung cách tính của dòng ấy, rời ra thì tắt; thẻ Công thức không sáng', async () => {
      const { khung, the, spec } = await moKhung('bien-an-toan');
      const nut = within(khung).getByRole('button', { name: '(V)' });
      // Nút là đúng phần ký hiệu; phần còn lại của tên ô là chữ trơn.
      expect(nut.closest('dt')?.textContent).toBe('Giá trị nội tại ước tính (V)');
      // Ký hiệu không có bước tính (P) ở cùng khung thì không có nút.
      const giaThi = [...khung.querySelectorAll('dt')].find((dt) =>
        dt.textContent?.endsWith('(P)'),
      );
      expect(giaThi?.querySelector('button')).toBeNull();

      reChuot('pointerover', nut);
      const chuThich = await within(khung).findByRole('group');
      const v = spec.symbols?.find((s) => s.latex === 'V');
      expect(chuThich.textContent).toContain(v?.meaning.vi ?? '∅');
      expect(chuThich.hasAttribute('data-title-only')).toBe(false);
      expect(nut.getAttribute('aria-expanded')).toBe('true');
      expect(nut.getAttribute('aria-controls')).toBe(chuThich.id);
      // Không còn tô ở thẻ Công thức — "chứ không phải sáng phần trước".
      expect(the.hasAttribute('data-active')).toBe(false);

      reChuot('pointerout', nut, khung);
      await waitFor(() => {
        expect(within(khung).queryByRole('group')).toBeNull();
      });
      expect(nut.getAttribute('aria-expanded')).toBe('false');
    });

    it('chạm "(V)" thì khung chú thích được ghim; Esc đóng nó trước, lần Esc sau mới đóng khung "?"', async () => {
      const { user, khung } = await moKhung('bien-an-toan');
      const nut = within(khung).getByRole('button', { name: '(V)' });

      await user.click(nut);
      expect(within(khung).getByRole('group')).not.toBeNull();

      await user.keyboard('{Escape}');
      expect(within(khung).queryByRole('group')).toBeNull();
      expect(screen.getByRole('dialog')).toBe(khung);
      expect(document.activeElement).toBe(nut);

      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('ký hiệu nhận số từ công thức khác mở đủ bước tính và liên kết, như ở thẻ Công thức', async () => {
      const { user, khung } = await moKhung('bien-an-toan');

      await user.click(within(khung).getByRole('button', { name: '(V)' }));
      const chuThich = within(khung).getByRole('group');
      expect(chuThich.hasAttribute('data-title-only')).toBe(false);
      expect(chuThich.querySelectorAll('li').length).toBeGreaterThan(0);
      expect(chuThich.querySelector('a')?.getAttribute('href')?.replace(/\/$/, '')).toBe(
        '/cong-thuc/mo-hinh-gordon',
      );

      // Bấm trong khung chú thích là bấm TRONG khung "?": không lớp nào đóng.
      fireEvent.pointerDown(chuThich);
      expect(screen.getByRole('dialog')).toBe(khung);
      expect(within(khung).getByRole('group')).toBe(chuThich);
    });
  });

  /*
   * Ký hiệu trong câu của mục "Đọc biểu đồ" — tên hình và đoạn chữ — mở khung chú thích, cùng nếp
   * tên ô ở mục "Lấy số liệu ở đâu" ngay trên (04/11/2026). Chủ dự án khoanh '(β)' ở tiêu đề hình
   * CAPM trong chính khung này: _"còn rất nhiều phần mà không có chú thích cho ký hiệu khi bấm vào
   * nằm trong phần hướng dẫn sử dụng … tại sao vẫn còn lỗi này"_. Bản đầu quên bọc một `<span>` quanh
   * các khúc chữ tách ra quanh nút — `.fieldWhere` (đoạn chữ) là hàng flex DỌC, nên mỗi khúc rơi
   * xuống một dòng riêng, và chủ dự án chụp lại ngay: _"nó đang nằm trong 1 câu mà, để yên đi"_. Ca
   * dưới pin đúng cả hai: nút mở khung ĐÚNG, và câu không bị tách dòng quanh nó.
   */
  describe('khung "Đọc biểu đồ": ký hiệu trong tên hình và đoạn chữ mở khung chú thích', () => {
    function reChuot(
      type: 'pointerover' | 'pointerout',
      target: Element,
      relatedTarget: Element | null = null,
    ) {
      const event = new MouseEvent(type, { bubbles: true, relatedTarget });
      Object.defineProperty(event, 'pointerType', { value: 'mouse' });
      act(() => {
        target.dispatchEvent(event);
      });
    }

    async function moKhungBieuDo(id: string) {
      const user = userEvent.setup();
      const spec = specOf(id);
      render(<Man spec={spec} bai={baiHuongDanFor(id, AS_OF)} />);
      await screen.findByRole('figure');
      await user.click(screen.getByRole('link', { name: /Hướng dẫn: đọc biểu đồ/ }));
      const khung = await screen.findByRole('dialog');
      return { user, spec, khung };
    }

    it('tên hình "Biên an toàn theo Giá trị nội tại ước tính (V)": ký hiệu (V) vẫn nằm TRONG câu, mở đúng khung chú thích của V', async () => {
      const { khung, spec } = await moKhungBieuDo('bien-an-toan');
      const tieuDe = within(khung).getByRole('heading', { level: 3 });
      // Câu vẫn một khối — không tách thành nhiều con rời ở gốc, đúng lỗi vừa bắt (xem docblock).
      expect(tieuDe.children).toHaveLength(1);
      expect(tieuDe.textContent).toBe('Biên an toàn theo Giá trị nội tại ước tính (V)');
      const nut = within(tieuDe).getByRole('button', { name: '(V)' });

      reChuot('pointerover', nut);
      const chuThich = await within(khung).findByRole('group');
      const v = spec.symbols?.find((s) => s.latex === 'V');
      expect(chuThich.textContent).toContain(v?.meaning.vi ?? '∅');
      // V nhận số từ Gordon: khung có bước tính, không chỉ "ký hiệu: nghĩa".
      expect(chuThich.hasAttribute('data-title-only')).toBe(false);
      expect(nut.getAttribute('aria-expanded')).toBe('true');

      reChuot('pointerout', nut, khung);
      await waitFor(() => {
        expect(within(khung).queryByRole('group')).toBeNull();
      });
    });

    it('ký hiệu (V) giữa đoạn chữ cũng mở được, câu không tách dòng; mỗi lần xuất hiện một điểm chạm riêng', async () => {
      const { user, khung } = await moKhungBieuDo('bien-an-toan');
      const tieuDe = within(khung).getByRole('heading', { level: 3 });
      const nutTieuDe = within(tieuDe).getByRole('button', { name: '(V)' });
      const nut = within(khung)
        .getAllByRole('button', { name: '(V)' })
        .find((n) => !tieuDe.contains(n));
      if (nut === undefined) throw new Error('đoạn chữ không nhắc (V)');
      // Câu vẫn một khối: chỉ một `<span>` bọc các khúc quanh nút.
      expect(nut.parentElement?.parentElement?.children).toHaveLength(1);

      await user.click(nut);
      expect(within(khung).getByRole('group')).not.toBeNull();
      expect(nutTieuDe.getAttribute('data-sym')).not.toBe(nut.getAttribute('data-sym'));
    });

    /* Sheet 177: P của P/E là ô nhập thẳng, khung của nó chỉ nhắc lại tên ô — in thường. */
    it('tên hình "P/E theo Giá thị trường (P)": (P) không có bước tính nên in thường, không nút', async () => {
      const { khung } = await moKhungBieuDo('pe');
      const tieuDe = within(khung).getByRole('heading', { level: 3 });
      expect(tieuDe.textContent).toBe('P/E theo Giá thị trường (P)');
      expect(within(khung).queryByRole('button', { name: '(P)' })).toBeNull();
    });
  });

  it('nút ở khối Biểu đồ mở mục của biểu đồ, không mở mục của ô nhập', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('pe')} bai={baiHuongDanFor('pe', AS_OF)} />);

    await user.click(screen.getByRole('link', { name: /Hướng dẫn: đọc biểu đồ/ }));

    const khung = await screen.findByRole('dialog');
    expect(khung.querySelector('#goi-y-doc-bieu-do')).not.toBeNull();
    expect(khung.querySelector('#goi-y-nhap-so')).toBeNull();
  });

  /*
   * Khung "?" của khối Biểu đồ chỉ nói về hình ĐANG HIỆN, ở dạng đang chọn (13/10/2026).
   *
   * Bản đầu in mọi hình của công thức cùng lúc, mỗi hình hai dạng, rồi hai câu chỉ tới hai dòng điều
   * khiển. Chủ dự án: *"ô hướng dẫn sử dụng đang rất dài, sửa logic như sau: sau khi lựa chọn một
   * select mới từ đường thì mới hiển thị xem biểu đồ dạng đường, tương tự khi click vào xem biểu đồ
   * dạng cột. hoặc khi đổi dạng Xem theo thời gian, Khối lượng, thời gian nắm giữ,... với tất cả các
   * loại biểu đồ của tất cả công thức"*.
   *
   * Ca này đi đúng ba bước ấy trên màn thật: mở ra (dạng Đường) → bấm Cột → đổi mục ở ô chọn. Mỗi
   * bước khung phải đổi theo, và không bước nào còn sót chữ của hình khác.
   */
  it('khung "?" của biểu đồ chỉ in hình đang hiện, và đổi theo ô Loại biểu đồ lẫn ô chọn trục', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('pe')} bai={baiHuongDanFor('pe', AS_OF)} />);
    await screen.findByRole('figure');

    const moKhung = async () => {
      await user.click(screen.getByRole('link', { name: /Hướng dẫn: đọc biểu đồ/ }));
      return screen.findByRole('dialog');
    };

    let khung = await moKhung();
    expect(
      within(khung).getByRole('heading', { name: 'P/E theo Giá thị trường (P)' }),
    ).not.toBeNull();
    expect(within(khung).getAllByRole('heading', { level: 3 })).toHaveLength(1);
    expect(within(khung).getByText('Dạng Đường')).not.toBeNull();
    expect(within(khung).queryByText('Dạng Cột')).toBeNull();
    expect(khung.textContent).toContain('Đường chạy từ trái sang phải theo ô Giá thị trường');
    // Không còn hai câu chỉ đường, và không sót chữ của hình nào khác.
    expect(khung.textContent).not.toContain('Xem theo');
    expect(khung.textContent).not.toContain('Loại biểu đồ');
    expect(khung.textContent).not.toContain('P/E theo EPS');
    expect(khung.textContent).not.toContain('P/E theo thời gian');
    // Hình đang vẽ ngay trên màn thì không có dòng "Chỉ vẽ sau khi…".
    expect(khung.textContent).not.toContain('Chỉ vẽ sau khi');

    // Chọn Cột ở ô "Loại biểu đồ": cú chạm ra ngoài đóng khung, mở lại là chữ của dạng Cột.
    await user.selectOptions(screen.getByLabelText('Loại biểu đồ'), 'Cột');
    expect(screen.queryByRole('dialog')).toBeNull();
    khung = await moKhung();
    expect(
      within(khung).getByRole('heading', { name: 'P/E theo Giá thị trường (P)' }),
    ).not.toBeNull();
    expect(within(khung).getByText('Dạng Cột')).not.toBeNull();
    expect(within(khung).queryByText('Dạng Đường')).toBeNull();
    expect(khung.textContent).toContain('Mỗi cột là P/E ở một mức giá');

    // Đổi mục ở ô chọn: khung sang hình của ô EPS, vẫn ở dạng Cột vì ô Loại biểu đồ còn để Cột.
    await user.selectOptions(screen.getByLabelText('Xem theo'), 'eps');
    khung = await moKhung();
    expect(within(khung).getByRole('heading', { name: 'P/E theo EPS' })).not.toBeNull();
    expect(within(khung).getAllByRole('heading', { level: 3 })).toHaveLength(1);
    expect(khung.textContent).toContain('Mỗi cột là P/E ở một mức EPS');
    expect(khung.textContent).not.toContain('P/E theo Giá thị trường (P)');
  });

  /*
   * Lỗi chủ dự án báo ngày 03/11/2026: đổi "Loại biểu đồ" sang Điểm, Bậc thang, Lãi/lỗ, Nến mà khung
   * "?" vẫn in "Dạng Đường" — _"khi chuyển dạng thì phần hướng dẫn sau đang chưa chuyển dạng hướng
   * dẫn tương tự"_. Nay mỗi dạng một đoạn, và dạng nào chưa có chữ thì nút "?" ẩn hẳn.
   */
  it('đổi sang Điểm thì khung "?" in "Dạng Điểm" và đoạn chấm, không còn "Dạng Đường"', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('pe')} bai={baiHuongDanFor('pe', AS_OF)} />);
    await screen.findByRole('figure');

    await user.selectOptions(screen.getByLabelText('Loại biểu đồ'), 'Điểm');
    await user.click(screen.getByRole('link', { name: /Hướng dẫn: đọc biểu đồ/ }));
    const khung = await screen.findByRole('dialog');

    expect(within(khung).getByText('Dạng Điểm')).not.toBeNull();
    expect(within(khung).queryByText('Dạng Đường')).toBeNull();
    expect(khung.textContent).toContain('Mỗi chấm là P/E tính ở một mức của ô Giá thị trường');
    expect(khung.textContent).not.toContain('Đường chạy từ trái sang phải');
  });

  it('dạng đang vẽ chưa có đoạn chữ thì nút "?" của biểu đồ ẩn, không in đoạn dạng khác', async () => {
    const user = userEvent.setup();
    const bai = baiHuongDanFor('pe', AS_OF);
    if (bai?.bieuDo === undefined) throw new Error('pe phải có mục Đọc biểu đồ');
    // Bỏ đoạn Điểm của trục Giá thị trường, như khi phép dò sót một dạng.
    const thieuDiem = {
      ...bai,
      bieuDo: {
        ...bai.bieuDo,
        khoi: bai.bieuDo.khoi.map((khoi) =>
          khoi.khoa === 'price' ? { ...khoi, diem: undefined } : khoi,
        ),
      },
    };
    render(<Man spec={specOf('pe')} bai={thieuDiem} />);
    await screen.findByRole('figure');
    expect(screen.getByRole('link', { name: /Hướng dẫn: đọc biểu đồ/ })).not.toBeNull();

    await user.selectOptions(screen.getByLabelText('Loại biểu đồ'), 'Điểm');
    expect(screen.queryByRole('link', { name: /Hướng dẫn: đọc biểu đồ/ })).toBeNull();
  });

  /*
   * Hai cảnh còn lại của khối Biểu đồ, mỗi cảnh một chỗ khung dễ nói sai:
   *
   *   · `ev` mở ra hình bóc tách — chỉ có thanh, nên khung không được in nhãn Đường/Cột; chọn một ô
   *     nhập ở ô chọn thì khung sang đường của ô ấy.
   *   · `sma-n-phien` chưa nạp chuỗi giá thì khối không vẽ gì. Khung nói về hình sẽ hiện ra khi nạp
   *     xong (hình theo thời gian) và phải nói rõ là hình ấy CHƯA có trên màn.
   */
  it('khung "?" theo đúng hình bóc tách của ev, rồi theo ô nhập vừa chọn', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('ev')} bai={baiHuongDanFor('ev', AS_OF)} />);
    await screen.findByRole('figure');

    await user.click(screen.getByRole('link', { name: /Hướng dẫn: đọc biểu đồ/ }));
    let khung = await screen.findByRole('dialog');
    expect(within(khung).getByRole('heading', { name: 'EV - bóc tách' })).not.toBeNull();
    expect(khung.textContent).toContain('các thanh nằm ngang');
    expect(within(khung).queryByText('Dạng Đường')).toBeNull();
    expect(within(khung).queryByText('Dạng Cột')).toBeNull();

    await user.selectOptions(screen.getByLabelText('Xem theo'), 'totalDebt');
    await user.click(screen.getByRole('link', { name: /Hướng dẫn: đọc biểu đồ/ }));
    khung = await screen.findByRole('dialog');
    expect(within(khung).getByRole('heading', { name: 'EV theo Nợ vay' })).not.toBeNull();
    expect(within(khung).getByText('Dạng Đường')).not.toBeNull();
    expect(khung.textContent).not.toContain('bóc tách');
  });

  it('khung "?" của công thức đang chờ chuỗi giá nói về hình sẽ hiện ra, kèm điều kiện vẽ', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('sma-n-phien')} bai={baiHuongDanFor('sma-n-phien', AS_OF)} />);

    await user.click(screen.getByRole('link', { name: /Hướng dẫn: đọc biểu đồ/ }));
    const khung = await screen.findByRole('dialog');

    expect(
      within(khung).getByRole('heading', { name: 'Trung bình động đơn giản (SMA) theo thời gian' }),
    ).not.toBeNull();
    expect(
      within(khung).getByText('Chỉ vẽ sau khi đã nạp mã cổ phiếu hoặc chuỗi giá.'),
    ).not.toBeNull();
    expect(within(khung).getAllByRole('heading', { level: 3 })).toHaveLength(1);
  });

  /*
   * MỌI mục giải thích phải mở sẵn ngay khi vào màn, ở cả hai chế độ.
   *
   * Đã qua hai bản trung gian: gập hết ở chế độ Nâng cao (FR-09), rồi chỉ mở mục đầu. Cả hai đều bắt
   * người đọc phải bấm mới thấy phần giải thích, mà FR-03 bắt buộc bốn mục ấy có mặt chính là để đọc.
   * Khối nay có ba mục — mục ý nghĩa nằm ở khối "Ý nghĩa" đầu màn (xem `NHAN_GIAI_THICH`).
   */
  it('cả ba mục của phần Giải thích mở sẵn khi vào màn', () => {
    render(<Man spec={specOf('pe')} />);

    const items = mucGiaiThich();
    expect(items).toHaveLength(3);
    for (const [index, item] of items.entries()) {
      expect(item.open, `mục thứ ${String(index + 1)}`).toBe(true);
    }
  });

  it('chế độ Nâng cao cũng mở sẵn — không còn gập theo chế độ', async () => {
    window.localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_PREFERENCES, mode: 'advanced' }),
    );

    // `lai-kep` có biến `perYear` khai `level: 'advanced'`, nên sự có mặt của ô đó là dấu hiệu
    // KIỂM CHỨNG ĐƯỢC rằng chế độ Nâng cao đã thật sự vào — không phải một ca đỗ giả vì Provider
    // chưa kịp đọc localStorage. Ô ấy là ô CHỌN ở khối Số liệu; ca này từng tìm một ô GÕ cùng tên,
    // thứ chỉ có ở khối Ví dụ — khối ấy thôi cho gõ ngày 29/09/2026.
    render(
      <PreferencesProvider>
        <Man spec={specOf('lai-kep')} />
      </PreferencesProvider>,
    );

    expect(await screen.findByRole('combobox', { name: /Số lần nhập lãi/ })).not.toBeNull();

    expect(mucGiaiThich().every((item) => item.open)).toBe(true);
  });

  /*
   * Câu ý nghĩa chỉ in MỘT lần, ở khối "Ý nghĩa" đầu màn — chủ dự án chốt 30/09/2026.
   *
   * Khối ấy và mục đầu của khối Giải thích cùng đọc `explanation.meaning`, nên cả 111 trang từng lặp
   * nguyên một đoạn hai lần, cách nhau chừng nửa màn ở PC. Chủ dự án chọn giữ bản ở đầu màn: trên điện
   * thoại khối Giải thích nằm dưới cả Kết quả lẫn Biểu đồ.
   *
   * Viết thẳng nhãn ra chứ không đọc qua `t()` ở vế "không còn": nhãn `explain.meaning` vẫn còn trong
   * từ điển (bản xuất PDF và mặc định của `ExplanationAccordion` dùng), chỉ màn này thôi in.
   */
  it('câu Ý nghĩa chỉ in MỘT lần — khối Giải thích không lặp lại nó', () => {
    for (const id of ['pe', 'capm', 'fcfe']) {
      const spec = specOf(id);
      const { unmount } = render(<Man spec={spec} />);

      expect(screen.getAllByText(spec.explanation.meaning.vi), id).toHaveLength(1);
      expect(
        screen
          .queryAllByText('Công thức này nói lên điều gì')
          .filter((el) => el.tagName === 'SUMMARY'),
        id,
      ).toHaveLength(0);

      unmount();
    }
  });

  /*
   * Câu "Cách đọc kết quả" chỉ in MỘT lần, trong khối Giải thích — không còn lặp lại dưới con số ở
   * khối Kết quả.
   *
   * Đảo lại một quyết định một ngày tuổi: câu này bị tắt ở khối Giải thích hôm 30/09/2026 rồi
   * chuyển sang in dưới con số (`ResultBlock.interpretation`) hôm 01/10/2026, với lý do đứng cạnh
   * con số nó giải thích. Chủ dự án chỉ đúng ảnh chụp cảnh ấy — thẻ gộp với số lớn, các ô nhập, và
   * nguyên đoạn văn ngay dưới — và gọi là chữ thừa, nên câu trở lại khối Giải thích như cũ.
   */
  it('câu Cách đọc kết quả in trong khối Giải thích, không lặp ở khối Kết quả', () => {
    for (const id of ['pe', 'capm', 'fcfe']) {
      const spec = specOf(id);
      const { unmount } = render(<Man spec={spec} />);

      expect(screen.getAllByText(spec.explanation.howToRead.vi), id).toHaveLength(1);
      expect(
        screen.queryAllByText(t('explain.howToRead')).filter((el) => el.tagName === 'SUMMARY'),
        id,
      ).toHaveLength(1);

      unmount();
    }
  });

  /*
   * Trạng thái chờ CUỐI CÙNG của màn này đã đóng: khối Công thức từng in câu "bản ký hiệu toán học
   * đang hoàn thiện" trong khi gói 2.4.3 hoãn. Nay nó dựng MathML thật.
   *
   * Ca kiểm bám vào `<math>` chứ không bám vào chuỗi ký hiệu: nội dung bên trong là chuyện của
   * KaTeX, thứ dự án cam kết là khối Công thức có ký hiệu toán chứ không chỉ có một dòng chữ.
   */
  it('khối Công thức dựng ký hiệu toán thật, không còn câu chờ', () => {
    const { container } = render(<Man spec={specOf('pe')} />);

    expect(container.querySelector('math')).not.toBeNull();
    expect(screen.queryByText(/đang hoàn thiện|tạm hiện công thức dạng chữ/)).toBeNull();
  });

  /*
   * Bản dạng chữ phải CÒN bên cạnh ký hiệu, không bị nó thay thế: nó nói cùng công thức bằng tên
   * đầy đủ tiếng Việt, thứ mà ký hiệu viết tắt không nói — và là lối đọc còn lại nếu trình duyệt
   * quá cũ không dựng được MathML.
   */
  it('giữ cả bản dạng chữ bên cạnh ký hiệu toán', () => {
    const { container } = render(<Man spec={specOf('roe')} />);

    const expr = specOf('roe').expression;
    expect(expr).toBeDefined();
    // So `textContent` chứ không `getByText`: cụm chữ nào là điểm chạm của khung cách tính thì bọc
    // trong `<span>`, nên dòng chữ có thể bị chia thành nhiều nút chữ mà vẫn là cùng một dòng.
    const the = container.querySelector('[class*="formulaCard"]');
    expect(the?.firstElementChild?.querySelector('p')?.textContent).toBe(expr?.vi);
  });

  /*
   * Thẻ Công thức có hai nửa: trái là hình + dòng chữ, phải là BẢNG KÝ HIỆU "A: là gì" — mỗi chữ
   * trong hình một dòng, ký hiệu dựng bằng MathML như hình chính (bố cục chủ dự án chốt 16/09/2026).
   * Không phải đoạn văn: hai bản đoạn văn/chú giải trước đó đã bị bỏ ("quê mùa"). Dùng spec dựng
   * tay để ca này không phụ thuộc nội dung bảng của công thức thật.
   */
  it('thẻ Công thức: hình + dòng chữ bên trái, bảng ký hiệu MathML bên phải, mỗi ký hiệu một dòng', () => {
    /*
     * Bảng dựng tay vẫn phải chứa mọi dòng mà dữ liệu cách tính của `pe` nhắc tới — từ 28/10/2026 cả
     * dòng kết quả `P/E` cũng có cụm ở dòng chữ (`skippedPhrases`), thiếu dòng ấy là thẻ ném lỗi.
     */
    const spec: FormulaSpec = {
      ...specOf('pe'),
      symbols: [
        { latex: 'P/E', meaning: { vi: 'hệ số giá trên lợi nhuận', en: 'price to earnings' } },
        {
          latex: 'P',
          meaning: { vi: 'giá thị trường một cổ phiếu', en: 'market price per share' },
        },
        { latex: 'EPS', meaning: { vi: 'lợi nhuận trên mỗi cổ phiếu', en: 'earnings per share' } },
      ],
    };
    const { container } = render(<Man spec={spec} />);

    const the = container.querySelector('[class*="formulaCard"]');
    expect(the).not.toBeNull();
    expect(the?.children).toHaveLength(2);
    expect(the?.firstElementChild?.querySelector('math')).not.toBeNull();
    expect(the?.firstElementChild?.textContent).toContain(spec.expression?.vi ?? '');

    // Nửa phải là khối bọc bảng ký hiệu cùng nút ẩn/hiện của khổ điện thoại (17/09/2026).
    const bang = the?.lastElementChild?.querySelector(':scope > dl');
    expect(bang?.tagName).toBe('DL');
    expect(bang?.getAttribute('aria-label')).toBe(t('detail.symbols'));
    const dts = [...(bang?.querySelectorAll('dt') ?? [])];
    const dds = [...(bang?.querySelectorAll('dd') ?? [])].map((dd) => dd.textContent);
    expect(dts).toHaveLength(3);
    expect(dts.every((dt) => dt.querySelector('math') !== null)).toBe(true);
    expect(dds).toEqual([
      'hệ số giá trên lợi nhuận',
      'giá thị trường một cổ phiếu',
      'lợi nhuận trên mỗi cổ phiếu',
    ]);
  });

  /*
   * Khung chờ "sẽ có ở bản sau" của khối biểu đồ đã bỏ hẳn: nay 97 công thức vẽ thật, 10 công thức
   * `chartType: 'none'` không dựng khối đó chút nào. WACC từng là đại diện của trạng thái chờ vì nó
   * thuộc nhóm Nâng cao — ca này giữ cho câu ấy không quay lại ở bất kỳ công thức nào.
   */
  it('không còn khung chờ ở khối biểu đồ — nhóm nâng cao cũng vẽ thật', async () => {
    render(<Man spec={specOf('wacc')} />);

    expect(await screen.findByRole('figure')).not.toBeNull();
    expect(screen.queryByText(/sẽ có ở bản sau/)).toBeNull();
  });

  it('không lọt sổ sách nội bộ (WBS, nhánh, gói) ra màn người dùng', () => {
    const { container } = render(<Man spec={specOf('pe')} />);

    // Chữ "WBS" từng nằm ngay trên màn chi tiết VÀ trong file PDF xuất ra (đợt 14 mới gỡ).
    // Ca kiểm này giữ cho nó không quay lại — người dùng không cần biết mã kế hoạch nội bộ.
    expect(container.textContent).not.toMatch(/WBS|nhánh \d|gói \d/);
  });

  it('ô nhập sinh từ VariableSpec, không viết cứng cho công thức nào (FR-05)', () => {
    render(<Man spec={specOf('pe')} />);

    expect(oNhap(/Giá thị trường/)).not.toBeNull();
    expect(oNhap(/EPS/)).not.toBeNull();
  });

  /*
   * Chủ dự án chốt 15/09/2026: *"nội dung cảnh báo cho xuống cuối trang"*. Trước đó ca này ghim
   * chiều ngược lại — ô đứng trên tên công thức, theo UI-04 (mức M).
   */
  it('miễn trừ nằm CUỐI MÀN, sau hai nút kết thúc, và chỉ một lần (FR-24)', () => {
    render(<Man spec={specOf('pe')} />);

    const notes = screen.getAllByText(t('disclaimer.text'));
    expect(notes).toHaveLength(1);
    const notice = notes[0]?.closest('[role="note"]');
    if (notice == null) throw new Error('Màn chi tiết thiếu dải miễn trừ.');
    expect(notice.textContent).toContain('không phải khuyến nghị đầu tư');

    const heading = screen.getByRole('heading', { level: 1 });
    const saveButton = screen.getByRole('button', { name: t('detail.saveToPortfolio') });
    for (const truoc of [heading, saveButton]) {
      expect(notice.compareDocumentPosition(truoc) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    }
  });
});

describe('WF-03 — lưới ô nhập', () => {
  it('ô số xếp hai cột, chỉ nhóm nút chiếm trọn hàng', () => {
    // P/E toàn ô số. Lịch trả nợ: ba ô số (thanh trượt cũ, thành ô số ngày 16/11/2026) và một nhóm
    // nút "Phương thức trả" — chỉ nhóm nút chiếm trọn hàng.
    const narrow = render(<Man spec={specOf('pe')} />);
    const narrowFields = [...narrow.container.querySelectorAll('[class*="fields"] > div')];

    expect(narrowFields.length).toBeGreaterThan(0);
    expect(narrowFields.every((el) => !el.className.includes('fieldWide'))).toBe(true);
    cleanup();

    const loan = render(<Man spec={specOf('lich-tra-no')} />);
    const loanFields = [...loan.container.querySelectorAll('[class*="fields"] > div')];

    expect(loan.container.querySelectorAll('input[type="range"]')).toHaveLength(0);
    expect(loanFields.filter((el) => el.className.includes('fieldWide'))).toHaveLength(1);
    expect(loanFields.filter((el) => !el.className.includes('fieldWide'))).toHaveLength(3);
  });

  it('ô hẹp đứng lẻ trên hàng mang lớp chiếm trọn hàng; ô ghép đủ cặp thì không', () => {
    // CAPM: ba ô số (Rf, beta, ERP) từ 16/11/2026 — dải lẻ nên ô CUỐI đứng một mình. Trước đó Rf và
    // ERP là thanh trượt và ô beta đứng lẻ (chủ dự án, 15/10/2026).
    const capm = render(<Man spec={specOf('capm')} />);
    const le = [...capm.container.querySelectorAll('[class*="fields"] > div')].filter((el) =>
      el.className.includes('fieldLone'),
    );

    expect(le.map((el) => el.querySelector('label')?.textContent)).toEqual([
      'Phần bù rủi ro thị trường (ERP)',
    ]);
    // Vẫn là ô hẹp: lớp mới cộng THÊM vào `field`, không thay nó.
    expect(le.every((el) => /\bfield\b|_field_/.test(el.className))).toBe(true);
    cleanup();

    // P/E: hai ô số ghép đủ một hàng — không ô nào lẻ.
    const pe = render(<Man spec={specOf('pe')} />);
    expect(pe.container.querySelector('[class*="fieldLone"]')).toBeNull();
  });
});

describe('WF-08 — hàng biểu phí đặt trên ô nhập', () => {
  /*
   * Dò theo CHỮ chứ không theo nhãn của một ô nhập: từ 13/10/2026 hàng này in tên biểu phí thành
   * chữ khi MarketConfig chỉ có một biểu phí (xem `FeeScheduleField`), nên không còn điều khiển
   * nào mang nhãn "Biểu phí".
   */
  it('công thức lãi ròng có hàng biểu phí; công thức khác thì không', () => {
    render(<Man spec={specOf('loi-nhuan-rong')} />);
    expect(screen.getByText('Biểu phí')).not.toBeNull();
    cleanup();

    render(<Man spec={specOf('pe')} />);
    expect(screen.queryByText('Biểu phí')).toBeNull();
  });
});

describe('WF-03 — không hiện cùng một con số hai lần', () => {
  it('lãi ròng chỉ hiện ở thẻ riêng, không kèm khối kết quả chung', () => {
    render(<Man spec={specOf('loi-nhuan-rong')} />);

    expect(screen.queryByText('KẾT QUẢ')).toBeNull();
    // Con số vẫn phải còn — bỏ khối chung chứ không bỏ kết quả.
    expect(screen.getByText('+4.618.150 ₫')).not.toBeNull();
  });

  it('lịch trả nợ GIỮ khối chung vì tổng lãi khác khoản trả hằng tháng', () => {
    render(<Man spec={specOf('lich-tra-no')} />);

    expect(screen.getByText('KẾT QUẢ')).not.toBeNull();
    expect(screen.getByText('989.691.880,64')).not.toBeNull();
    expect(screen.getByText('7.457.050 ₫')).not.toBeNull();
  });

  it('công thức thường vẫn có khối kết quả chung', () => {
    /*
     * `ev` chứ không `pe`: `pe` đã vào khuôn gộp. `ev` nằm NGOÀI khuôn ấy vì biểu đồ mặc định của
     * nó là biểu đồ bóc tách (xem `hasMergedCard()`), mà vẫn là công thức ba ô số bình thường —
     * tức đúng ca mà câu hỏi của ca kiểm này muốn hỏi.
     */
    render(<Man spec={specOf('ev')} />);
    expect(screen.getByText('KẾT QUẢ')).not.toBeNull();
  });

  /*
   * Thẻ gộp "Số liệu + Kết quả" ở khổ PC (01/10/2026) đổi dòng nhãn nhỏ trên con số: thay chữ
   * "KẾT QUẢ" chung bằng TÊN công thức, đúng bản thiết kế chủ dự án đưa và đúng nếp "cạnh một con
   * số là tên CỦA con số ấy".
   *
   * Ca này gác cả hai vế, vì bỏ sót vế nào cũng thành lỗi im lặng: công thức dùng khuôn mới phải
   * THÔI in "KẾT QUẢ" (nếu không, màn có hai cái tên cho một con số), và công thức ngoài danh sách
   * phải GIỮ nguyên — khuôn mới áp cho 65 trong 111 công thức, xem `hasMergedCard()`.
   */
  it('thẻ gộp mang SẴN cả hai dòng nhãn, để CSS chọn theo khổ màn', () => {
    render(<Man spec={specOf('ps')} />);

    // Tìm TRONG khối Kết quả: tên công thức còn đứng ở `<h1>` đầu màn nữa, nên tìm cả trang sẽ
    // thấy hai chỗ và không nói được chỗ nào là dòng nhãn của con số.
    const khoiKetQua = screen.getByRole('region', { name: 'Kết quả' });

    expect(within(khoiKetQua).getByText('KẾT QUẢ')).not.toBeNull();
    expect(within(khoiKetQua).getByText('P/S - hệ số giá trên doanh thu')).not.toBeNull();
  });

  /*
   * Công thức NGOÀI khuôn gộp không được dựng dòng nhãn thứ hai: nó chỉ có nghĩa trong thẻ gộp,
   * và một dòng chữ thừa trong DOM là một dòng trình đọc màn hình có thể đọc ra nếu CSS lỡ tay.
   */
  it('công thức ngoài khuôn gộp chỉ có một dòng nhãn', () => {
    const spec = specOf('ev');
    render(<Man spec={spec} />);

    // Đọc tên từ chính spec, không chép chuỗi: đổi tên công thức thì ca kiểm đi theo.
    const khoiKetQua = screen.getByRole('region', { name: 'Kết quả' });
    expect(within(khoiKetQua).getByText('KẾT QUẢ')).not.toBeNull();
    expect(within(khoiKetQua).queryByText(spec.name.vi)).toBeNull();
  });

  /*
   * Ca ĐẢO, không phải ca xoá — cùng nếp đã dùng cho `quiz.localOnly` và `quiz.notTranslated`:
   * câu chữ quay lại thì phải là một quyết định, không phải một lần lỡ tay.
   *
   * Nhãn "✎ Tự nhập" ở góc mỗi ô nhỏ BỎ 02/10/2026 theo chủ dự án. Nó in trên gần như mọi ô, mà
   * "tự nhập" đúng là trạng thái mặc định của một ô nhập, nên nó không phân biệt được gì; thứ
   * đáng đánh dấu là ngoại lệ (ô mang số của một mã, hay của công thức khác). Xem docblock
   * `SourceMark` và mộ chí ở khoá `tile.manual` trong `vi.ts`.
   *
   * Dò ở tầng DOM chứ không tầng CSS, và đó là điều kiện để ca này có nghĩa: nhãn bị bỏ ở REACT
   * (không truyền `sourceMark` nữa) chứ không bị CSS giấu đi, nên jsdom thấy được. Nếu ai đó dựng
   * lại nó rồi ẩn bằng `display: none` thì ca này vẫn đỏ — đúng ý: trình đọc màn hình không nên
   * đọc một nhãn vô nghĩa trên từng ô.
   */
  it('ô nhỏ của thẻ gộp KHÔNG in nhãn "Tự nhập" — đã bỏ 02/10/2026', () => {
    render(<Man spec={specOf('pe')} />);
    expect(screen.queryByText(/Tự nhập/)).toBeNull();
  });

  /*
   * Đường lỗi của WF-08 sau khi bỏ khối kết quả chung được kiểm ở screens.test.tsx — chỗ đó
   * truyền thẳng bộ đầu vào thiếu `sellPrice` vào FeeTaxBody, tức đúng component giờ đang gánh
   * toàn bộ trách nhiệm hiện lỗi. Ở tầng màn thì không dựng lại được ca ấy: xoá ô nhập không
   * đưa giá trị về rỗng mà giữ số hợp lệ cuối cùng.
   */
});

describe('WF-03 — lưới ô nhập: điều kiện cần để hàng thẳng được', () => {
  /*
   * Hai ô cùng hàng thẳng nhau nhờ `subgrid`, mà `subgrid` chỉ với tới con TRỰC TIẾP của lưới —
   * nên nhãn / khung nhập / dòng phụ phải là con của chính ô lưới, không được nằm sau một lớp
   * <div> bọc. Trước đợt này màn chi tiết có lớp bọc ấy và hai khung nhập của `pe` lệch nhau 20px
   * ở khổ 360px khi nhãn một bên xuống hai dòng.
   *
   * jsdom không dựng bố cục nên không đo được độ lệch — ca đó nằm ở `npm run check:chrome`. Ở đây
   * chỉ giữ ĐIỀU KIỆN CẦN, và nó là thứ dễ vô tình phá nhất khi ai đó bọc thêm một div.
   */
  it('ô lưới chính là điều khiển, không có lớp div bọc ở giữa', () => {
    render(<Man spec={specOf('pe')} />);

    const khoi = screen.getByRole('region', { name: t('detail.inputs') });
    const luoi = khoi.querySelector('[class*="fields"]');
    expect(luoi).not.toBeNull();

    const oLuoi = [...(luoi?.children ?? [])];
    expect(oLuoi.length).toBe(2);

    for (const o of oLuoi) {
      // Nhãn và ô nhập phải là CON TRỰC TIẾP của ô lưới.
      const conTrucTiep = [...o.children];
      expect(
        conTrucTiep.some((c) => c.tagName === 'LABEL'),
        `ô "${o.querySelector('label')?.textContent ?? '?'}" không có <label> làm con trực tiếp`,
      ).toBe(true);
    }
  });

  it('mọi ô hẹp đều span đủ số hàng — nếu không hàng dưới sẽ chèn vào giữa', () => {
    // Cùng lý do: một ô quên `grid-row: span` sẽ phá thế thẳng hàng của cả lưới. Giữ bằng cách
    // khoá tên class, vì giá trị span nằm ở CSS mà jsdom không đọc.
    render(<Man spec={specOf('pe')} />);

    const khoi = screen.getByRole('region', { name: t('detail.inputs') });
    const luoi = khoi.querySelector('[class*="fields"]');

    for (const o of [...(luoi?.children ?? [])]) {
      expect(String(o.className)).toMatch(/field/);
    }
  });
});

describe('WF-03 — hằng số thuế & phí phải hiện ra, không được ẩn sau kết quả', () => {
  /*
   * Lỗ hổng gói này vá: trước đây `phi-giao-dich-mua` cho ra 138.000 ₫ từ 1.000 CP × 92.000 ₫ mà
   * mức 0,15% KHÔNG xuất hiện ở bất kỳ đâu trên trang — không ở bảng biến (nó không phải ô nhập),
   * không ở khối Nguồn (chỗ đó dành cho `spec.source`), và `example.note` của công thức này thì
   * trống. Người dùng thấy con số phí mà không có cách nào biết nó tính theo tỷ lệ nào, trong khi
   * đó lại đúng là thứ khác nhau giữa các công ty chứng khoán.
   */
  /*
   * Khoanh vùng CHÍNH bảng hằng số, không dò cả trang: khối Nguồn cũng trích đúng thông tư ấy, nên
   * một truy vấn trần khớp hai chỗ.
   *
   * Trước 06/10/2026 chỗ khoanh là vùng Số liệu (`aria-labelledby="khoi-so-lieu"`). Từ lượt ấy
   * bảng hằng số rời khỏi `<section>` đó ở khuôn gộp để trải hết bề ngang thẻ — mà cả 13 công thức
   * tra hằng số đều dùng khuôn gộp, nên không ca nào ở đây còn tìm thấy nó trong vùng cũ. Lời
   * khẳng định của khối ca kiểm thì không đổi, và ca "đứng trước Kết quả" ngay dưới gác đúng nó.
   */
  function bangHangSo(): HTMLElement {
    const heading = screen.getByRole('heading', { name: t('detail.constantsInUse') });
    const section = heading.closest('section');
    if (section === null) throw new Error('Không tìm thấy bảng hằng số — kịch bản test đã đổi.');
    return section;
  }

  it('phí giao dịch mua nói rõ đang tính theo 0,15%, kèm ngày hiệu lực và căn cứ', () => {
    render(<Man spec={specOf('phi-giao-dich-mua')} />);

    const khoi = bangHangSo();

    expect(within(khoi).getByText('0,15 %')).not.toBeNull();
    expect(within(khoi).getByText(/01\/01\/2022/)).not.toBeNull();
    expect(within(khoi).getByText(/Thông tư 102\/2021\/TT-BTC/)).not.toBeNull();
    // Con số kết quả vẫn nguyên — khối mới thêm thông tin chứ không thay chỗ của gì cả.
    // getAllByText vì con số này hiện ở hai chỗ: khối Kết quả và khối Ví dụ. (Trước đợt vá hiệu
    // năng còn chỗ thứ ba là vùng in của ExportSheet, hồi nó luôn nằm sẵn trong DOM.)
    expect(screen.getAllByText('138.000 ₫').length).toBeGreaterThan(0);
  });

  /*
   * Lời khẳng định của cả khối ca kiểm — "không được ẩn sau kết quả" — nay có ca riêng, vì chỗ
   * đứng của bảng đã đổi và không còn suy ra được từ việc nó nằm trong vùng Số liệu.
   */
  it('bảng hằng số vẫn đọc được TRƯỚC khối Kết quả', () => {
    render(<Man spec={specOf('phi-giao-dich-mua')} />);

    const ketQua = screen.getByRole('heading', { name: t('result.heading') }).closest('section');
    expect(
      bangHangSo().compareDocumentPosition(ketQua as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('công thức tra nhiều mức thì bày đủ — giá hoà vốn ăn cả bốn', () => {
    render(<Man spec={specOf('gia-hoa-von')} />);

    // Đúng 4, không phải "ít nhất 4": bảng biến cũng dựng dt nhưng nằm ở khối khác, nên một con
    // số dôi ra ở đây nghĩa là khối bị dựng hai lần hoặc lọt hằng số của công thức khác.
    expect(within(bangHangSo()).getAllByRole('term')).toHaveLength(4);
  });

  it('công thức không tra hằng số nào thì không mọc thêm khối — P/E phải sạch', () => {
    render(<Man spec={specOf('pe')} />);
    expect(screen.queryByText(t('detail.constantsInUse'))).toBeNull();
  });

  /*
   * Đổi luật ngày 07/12/2026. Trước đó chuỗi VN-Index mặc định là PRNG và câu cảnh báo luôn bật trên
   * Beta. Nay VN-Index mặc định là số thật (VNDirect, 09/09/2025 → 08/09/2026), nên điều còn sai được
   * chỉ là GHÉP LỆCH NGÀY: Beta ghép hai chuỗi theo vị trí, một chuỗi giá kết thúc ở ngày khác cho ra
   * một Beta trông như thật. Câu cảnh báo bật đúng ca ấy, và chỉ ca ấy.
   */
  function napChuoiBeta(rows: ReadonlyArray<{ date: string; close: number }>): void {
    window.localStorage.setItem(
      PRICE_SERIES_KEY,
      serializeStoredSeries({
        code: '',
        rows: rows.map((row) => ({ ...row, open: null, high: null, low: null, volume: null })),
      }),
    );
    window.sessionStorage.setItem(SERIES_USE_KEY, 'beta');
  }

  it('chuỗi giá lệch ngày với VN-Index thì Beta có câu cảnh báo số liệu chỉ để minh hoạ (FR-06)', () => {
    napChuoiBeta([
      { date: '2026-11-02', close: 70_000 },
      { date: '2026-11-03', close: 71_000 },
      { date: '2026-11-04', close: 72_000 },
    ]);
    render(<Man spec={specOf('beta')} />);

    const khoi = screen.getByRole('region', { name: t('detail.inputs') });
    expect(within(khoi).getByText(t('detail.draftMarketSeries'))).not.toBeNull();
  });

  it('chuỗi giá cùng ngày với VN-Index (kể cả gõ dd/mm/yyyy) thì không cảnh báo', () => {
    const duoi = VN_INDEX_BARS.slice(-3);
    napChuoiBeta(
      duoi.map((bar, i) => ({
        date: i === 0 ? bar.date.split('-').reverse().join('/') : bar.date,
        close: 70_000 + i * 1000,
      })),
    );
    render(<Man spec={specOf('beta')} />);
    expect(screen.queryByText(t('detail.draftMarketSeries'))).toBeNull();
  });

  it('Beta chưa có chuỗi giá thì không cảnh báo — chưa có gì để ghép lệch', () => {
    render(<Man spec={specOf('beta')} />);
    expect(screen.queryByText(t('detail.draftMarketSeries'))).toBeNull();
  });

  it('công thức không đụng chuỗi chỉ số thì không mang dòng ấy — P/E phải sạch', () => {
    render(<Man spec={specOf('pe')} />);
    expect(screen.queryByText(t('detail.draftMarketSeries'))).toBeNull();
  });

  /*
   * Ca chủ dự án chụp màn lại ngày 22/09/2026: đang xem ví dụ minh hoạ của Beta mà màn vẫn kêu
   * "chuỗi VN-Index là số tự dựng". Sai — ví dụ ấy nạp kèm `marketSeries` của riêng nó
   * (`VNINDEX_PHIEN`, số liệu THẬT, đã đối chiếu với CafeF), tức con số đang bày không dính
   * gì tới chuỗi PRNG mà câu kia nói về. Câu cảnh báo bật sai chỗ thì lần sau nó bật đúng chỗ
   * cũng không ai đọc.
   */
  it('đang chạy trên chuỗi chỉ số THẬT của ví dụ thì không còn cảnh báo số tự dựng', async () => {
    napChuoiBeta([
      { date: '2026-11-02', close: 70_000 },
      { date: '2026-11-03', close: 71_000 },
    ]);
    render(<Man spec={specOf('beta')} />);
    expect(screen.getByText(t('detail.draftMarketSeries'))).not.toBeNull();

    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));

    expect(screen.queryByText(t('detail.draftMarketSeries'))).toBeNull();
  });

  it('hệ số nhân VN30F hiện bằng trị số thật, không phải chữ "hệ số nhân" suông', () => {
    render(<Man spec={specOf('lai-lo-vi-the-long')} />);
    expect(screen.getByText('100.000 ₫/điểm')).not.toBeNull();
  });
});

describe('WF-03 — kết quả cập nhật tức thì', () => {
  it('P/E hiện đúng 15,21 lần với ví dụ của wireframe', () => {
    render(<Man spec={specOf('pe')} />);
    expect(screen.getByTestId('result-text').textContent).toBe('15,21 lần');
  });

  it('đổi ô nhập thì kết quả đổi theo', async () => {
    render(<Man spec={specOf('pe')} />);

    const price = oNhap(/Giá thị trường/);
    await userEvent.clear(price);
    await userEvent.type(price, '120000');
    await userEvent.tab();

    expect(screen.getByTestId('result-text').textContent).toBe('19,83 lần');
  });

  /*
   * Kết quả đổi NGAY TRONG LÚC GÕ, không đợi rời ô.
   *
   * Ca ngay trên có `userEvent.tab()` ở cuối nên nó không phân biệt được hai chuyện: cập nhật theo
   * từng phím, hay chỉ cập nhật một lần lúc chốt. Bản đầu là vế thứ hai, và người dùng báo đúng
   * triệu chứng đó — gõ xong mà khối Kết quả vẫn đứng im, trông như màn bị treo.
   *
   * Ca này KHÔNG rời ô, và đó là toàn bộ điểm của nó.
   */
  it('kết quả đổi theo từng phím gõ, chưa cần rời ô', async () => {
    render(<Man spec={specOf('pe')} />);

    const price = oNhap(/Giá thị trường/);
    await userEvent.clear(price);
    await userEvent.type(price, '120000');

    // Con trỏ vẫn nằm trong ô.
    expect(price).toBe(document.activeElement);
    expect(screen.getByTestId('result-text').textContent).toBe('19,83 lần');
  });

  it('EPS bằng 0 thì ra “_ _” kèm lý do, TUYỆT ĐỐI không ra 0 (FR-06)', async () => {
    const { container } = render(<Man spec={specOf('pe')} />);

    const eps = oNhap(/EPS/);
    await userEvent.clear(eps);
    await userEvent.type(eps, '0');
    await userEvent.tab();

    expect(screen.getByTestId('result-text').textContent).toContain('_ _');
    expect(container.textContent).toContain('EPS bằng 0');
    expect(container.textContent).not.toContain('NaN');
    expect(container.textContent).not.toContain('Infinity');
  });

  it('EPS âm thì báo không có ý nghĩa và gợi ý chuyển sang P/B (WF-15)', async () => {
    const { container } = render(<Man spec={specOf('pe')} />);

    const eps = oNhap(/EPS/);
    await userEvent.clear(eps);
    await userEvent.type(eps, '-1200');
    await userEvent.tab();

    expect(screen.getByTestId('result-text').textContent).toContain('_ _');
    expect(container.textContent).toContain('P/B');
  });

  /*
   * Lỗi chủ dự án chụp 16/11/2026: gõ "-10000000" vào "Số tiền gốc (P)" của Lãi kép thì dưới ô ghi
   * "! min 0" và khối Kết quả in -22.196.402,35 ₫. Ô min 0 nay chặn hẳn dấu trừ.
   */
  it('Lãi kép: gõ "-10000000" vào Số tiền gốc thì không con số âm nào lên Kết quả', async () => {
    const { container } = render(<Man spec={specOf('lai-kep')} />);

    const goc = oNhap(/Số tiền gốc/);
    await userEvent.clear(goc);
    await userEvent.type(goc, '-10000000');

    expect(screen.getByTestId('result-text').textContent).not.toContain('-');
    expect(container.textContent).not.toContain('-22.196.402,35');
    expect(container.textContent).not.toContain('! min');
    expect((goc as HTMLInputElement).value).toBe('10000000');
  });
});

describe('WF-03 — nối ba bottom sheet của gói 2.5', () => {
  /*
   * 09/11/2026, chủ dự án: _"đang thừa popup đầu tiên quá … khi bấm vào Nạp Mẫu thì bật popup 'Chọn
   * mã cổ phiếu' lên luôn"_. Trước đó nút mở sheet bốn mã mẫu (`PresetSheet`), và sheet chọn mã chỉ
   * là lối rẽ ở cuối sheet ấy. Ca này từng ghim bốn dòng mẫu khác nhau; nay ghim điều ngược lại:
   * sheet mở ra là sheet chọn mã, và không còn sheet mẫu nào trên màn.
   */
  it('bấm Nạp mẫu thì mở THẲNG sheet chọn mã, không qua sheet bốn mã mẫu', async () => {
    feed.listTickers.mockResolvedValue([{ code: 'SHB', name: 'Ngân hàng Sài Gòn - Hà Nội' }]);
    render(<Man spec={specOf('pe')} />);

    await userEvent.click(screen.getByRole('button', { name: 'Nạp mẫu' }));

    expect(await screen.findByText('SHB')).not.toBeNull();
    expect(sheetDangMo().textContent).toContain(t('ticker.title'));
    expect(screen.queryByText(t('preset.title'))).toBeNull();
    expect(screen.queryByRole('button', { name: 'Nạp' })).toBeNull();
  });

  /*
   * ── `?ma=` — lối đi từ tab Danh mục sang màn này ────────────────────────────────────────────
   *
   * Bốn ca dưới đây khoá đúng bốn điều đáng hỏng: nạp được, không nạp bừa, hỏng thì nói, và
   * KHÔNG gọi mạng ở 111 trang mở theo đường thường.
   */
  it('mở kèm ?ma=FPT thì tự nạp số liệu thật của mã vào ô nhập', async () => {
    feed.snapshots.mockResolvedValue(
      new Map([
        [
          'FPT',
          {
            code: 'FPT',
            name: 'FPT Corp',
            priceVnd: 71_400,
            floor: 'HOSE',
            industry: 'Phần mềm & DV máy tính',
            fundamentals: {
              eps: 5867,
              bookValuePerShare: 23246,
              sharesOutstanding: 1714326422,
              dividendPerShare: 2000,
              netIncome: 9999.4,
              equity: 39851.2,
              period: 'BCTC Q2/2026',
            },
          },
        ],
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=FPT');

    render(<Man spec={specOf('pe')} />);

    // Nút đổi nhãn y như khi bấm "Nạp mẫu" — cùng một đường `applyPreset()`.
    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    // Chờ xong rồi mới soi lời gọi: phần gọi mạng nằm sau `await import()` nên nó KHÔNG xảy ra
    // ngay trong lượt render đầu.
    expect(feed.snapshots.mock.calls[0]?.[0]).toEqual(['FPT']);
    /*
     * Và thanh mã phải hiện, dù FPT-của-API không đi qua bộ mẫu WF-10 — đây chính là ca mà phép
     * tra `SAMPLE_DATA.byCode()` cũ làm hỏng, vì mã lấy lúc chạy không nằm trong bộ mẫu.
     *
     * Trước 14/09/2026 ca này dò mốc ngày ('số liệu Finbox_v2 tới …'). Câu chữ ấy đã bỏ, nên nay
     * dò thứ còn lại và cũng là thứ thật sự phải có: huy hiệu mã trong thanh mã.
     */
    expect((await thanhMaHienRa()).textContent).toContain('FPT');
  });

  it('không gọi mạng khi mở trang theo đường thường', () => {
    render(<Man spec={specOf('pe')} />);

    expect(feed.snapshots).not.toHaveBeenCalled();
  });

  it('tham số ?ma= gõ bậy thì bỏ qua, không đem đi gọi mạng', () => {
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=<script>');

    render(<Man spec={specOf('pe')} />);

    expect(feed.snapshots).not.toHaveBeenCalled();
  });

  it('lấy số liệu hỏng thì nói rõ và chỉ đường khác, không im lặng', async () => {
    feed.snapshots.mockRejectedValue(new Error('mất mạng'));
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=FPT');

    render(<Man spec={specOf('pe')} />);

    await screen.findByText(/không lấy được dữ liệu của mã/);
    // Vẫn còn lối đi khác: bộ mẫu WF-10 không cần mạng.
    expect(screen.getByRole('button', { name: 'Nạp mẫu' })).not.toBeNull();
  });

  /*
   * ── "Mã không có số liệu" KHÁC "mất mạng" ──────────────────────────────────────────────────
   *
   * Trước đợt này hai ca dùng chung một câu. Người dùng chọn nhầm một chứng chỉ quỹ trong bảng
   * 1.649 mã nhận đúng câu mà họ nhận khi rớt wifi, nên họ bấm thử lại — mãi mãi, vì khoảng 100
   * trên 1.005 mã sẽ KHÔNG BAO GIỜ nạp được (`toFundamentals()` từ chối bộ số không tự khớp).
   *
   * Phân biệt được vì máy chủ CÓ trả lời, chỉ `fundamentals` là `null`.
   */
  it('mã có trong phản hồi nhưng thiếu số liệu cơ bản: nói đúng nguyên nhân, khác câu lỗi mạng', async () => {
    feed.snapshots.mockResolvedValue(
      new Map([
        [
          'FPT',
          {
            code: 'FPT',
            name: 'FPT Corp',
            priceVnd: 71_400,
            floor: 'HOSE',
            industry: 'Phần mềm & DV máy tính',
            // Máy chủ trả lời đầy đủ, chỉ số liệu cơ bản là không qua được đối chiếu.
            fundamentals: null,
          },
        ],
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=FPT');

    render(<Man spec={specOf('pe')} />);

    await screen.findByText(/chưa có đủ dữ liệu cơ bản để nạp/);
    // Và tuyệt đối KHÔNG được nói câu của lỗi mạng — lời khuyên của hai ca ngược nhau.
    expect(screen.queryByText(/không lấy được dữ liệu của mã/)).toBeNull();
  });

  it('nạp preset thì giá trị chảy về ô nhập và kết quả tính lại (FR-10)', async () => {
    render(<Man spec={specOf('pe')} />);

    const before = screen.getByTestId('result-text').textContent;

    const maVuaNap = await napMa();

    expect(screen.getByTestId('result-text').textContent).not.toBe(before);
    // Nút đổi nhãn để người dùng biết đang xem số liệu của mã nào.
    expect(screen.getByRole('button', { name: new RegExp(`Đổi mã ${maVuaNap}`) })).not.toBeNull();
  });

  /*
   * Chủ dự án hỏi "ví dụ thực tế lấy từ API Finbox đúng không, cho biết bắt đầu từ đâu, như thế
   * nào" — hoá ra câu hỏi đó chỉ đúng với "Nạp mẫu" (Ví dụ thực tế/"Xem ví dụ minh hoạ" đều là số
   * tĩnh viết tay, không đụng API). Ca này chốt đúng chỗ CÓ số thật: sau khi nạp mẫu, màn phải gọi
   * tên được mã đang cấp số — không được để người dùng tự đoán.
   *
   * Bản trước 14/09/2026 dò tên nguồn ('Finbox_v2') và ngày đối chiếu trong thanh mã. Chủ dự án
   * chốt bỏ cả câu chữ ấy, nên nay ca dò thứ CÒN LẠI và cũng là vế còn phải giữ: thanh mã chỉ xuất
   * hiện sau khi thật sự nạp được, và nó mang đúng mã vừa nạp.
   */
  it('nạp mẫu thì thanh mã hiện lên, mang đúng mã vừa nạp', async () => {
    render(<Man spec={specOf('pe')} />);

    // Chưa nạp gì thì chưa có gì để nói về mã — đừng bày trước khi có sự thật để bày.
    expect(thanhMa()).toBeNull();

    const maVuaNap = await napMa();

    const bar = await thanhMaHienRa();
    expect(bar.textContent).toContain(maVuaNap);
    // Và lối thoát thứ hai phải đi cùng mã, không thì người dùng kẹt với số của một mã họ không chọn.
    expect(
      within(bar).getByRole('button', { name: new RegExp(t('detail.tickerClear')) }),
    ).not.toBeNull();
  });

  /*
   * Nút Export xuất PDF NGAY, không mở sheet nào (17/11/2026, chủ dự án: _"phần tải về bây giờ ko cần
   * cái này nữa. bấm tải về thì tự động trả về pdf luôn"_, nhãn "Tải về" thành "Export"). Không còn
   * công tắc nào, kể cả cho miễn trừ (FR-24): khối miễn trừ cuối file do `export-content.test.ts` gác.
   */
  it('bấm Export thì xuất PDF ngay, không mở hộp thoại hay công tắc nào', async () => {
    render(<Man spec={specOf('pe')} />);

    const nut = screen.getByRole('button', { name: 'Export' });
    await userEvent.click(nut);

    await waitFor(() => {
      expect(xuatPdf).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryAllByRole('switch', { hidden: true })).toHaveLength(0);
    expect(document.querySelector('dialog[open]')).toBeNull();
    const args = xuatPdf.mock.calls[0]?.[0] as {
      formula: { id: string };
      options: { includeDetails: boolean };
      formulaMathml: string;
    };
    expect(args.formula.id).toBe('pe');
    expect(args.options.includeDetails).toBe(true);
    expect(args.formulaMathml).toContain('<math');
  });

  /*
   * Báo lỗi của người kiểm thử trên Basis (16/11/2026): công thức không có biểu đồ mà file vẫn hứa
   * kèm biểu đồ. Không còn công tắc, nên luật ấy sống trong lời gọi: chỉ kèm biểu đồ khi khối Biểu đồ
   * đang VẼ một hình.
   */
  it('chỉ kèm biểu đồ khi màn đang vẽ hình', async () => {
    const kemBieuDo = () =>
      (xuatPdf.mock.calls.at(-1)?.[0] as { options: { includeChart: boolean } }).options
        .includeChart;

    render(<Man spec={specOf('basis-vn30f')} />);
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    await waitFor(() => {
      expect(xuatPdf).toHaveBeenCalledTimes(1);
    });
    expect(kemBieuDo()).toBe(false);
    cleanup();

    // Công thức CÓ khai biểu đồ nhưng chưa nạp chuỗi giá: màn chưa vẽ gì, nên không kèm.
    render(<Man spec={specOf('sma-n-phien')} />);
    expect((await screen.findByRole('status')).textContent).toContain('chuỗi giá');
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    await waitFor(() => {
      expect(xuatPdf).toHaveBeenCalledTimes(2);
    });
    expect(kemBieuDo()).toBe(false);
    cleanup();

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('figure');
    await waitFor(async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Export' }));
      expect(kemBieuDo()).toBe(true);
    });
  });

  it('xuất hỏng thì báo bằng dải thông báo role="alert", nút bấm lại được', async () => {
    xuatPdf.mockRejectedValueOnce(new Error('font'));
    render(<Man spec={specOf('pe')} />);

    await userEvent.click(screen.getByRole('button', { name: 'Export' }));

    expect((await screen.findByRole('alert')).textContent).toBe(t('export.failed'));
    // Vòng xoay đứng nốt cho đủ mốc tối thiểu rồi nút mới mở lại.
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Export' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });
  });

  /*
   * Chủ dự án (18/11/2026): _"khi click vào chức năng export, sẽ hiển thị loading xoay tròn trong quá
   * trình export dữ liệu"_. Vòng xoay thay chỗ icon tải về, tên nút giữ nguyên; xong thì icon về.
   */
  it('đang xuất thì nút Export hiện vòng xoay thay icon, khoá lại, tên nút giữ nguyên', async () => {
    let xong: () => void = () => undefined;
    xuatPdf.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          xong = resolve;
        }),
    );
    render(<Man spec={specOf('pe')} />);
    const nut = () => screen.getByRole('button', { name: 'Export' }) as HTMLButtonElement;
    const vongXoay = () => nut().querySelector('[class*="vongXoayXuat"]');

    expect(vongXoay()).toBeNull();
    expect(nut().querySelector('svg')).not.toBeNull();

    await userEvent.click(nut());
    await waitFor(() => {
      expect(xuatPdf).toHaveBeenCalledTimes(1);
    });
    expect(vongXoay()).not.toBeNull();
    expect(nut().querySelector('svg')).toBeNull();
    expect(nut().disabled).toBe(true);
    expect(nut().getAttribute('aria-busy')).toBe('true');

    xong();
    await waitFor(() => {
      expect(vongXoay()).toBeNull();
    });
    expect(nut().querySelector('svg')).not.toBeNull();
    expect(nut().disabled).toBe(false);
  });
});

/*
 * Câu đỏ dưới ô khi số nhập vào vi phạm điều kiện của công thức (18/11/2026). Chủ dự án chụp điểm hoà
 * vốn với giá bán 1.222 ₫ dưới biến phí 30.000 ₫: _"cần thông báo đỏ ở bên dưới ô nhập là 'Giá bán
 * phải lớn hơn Biến phí một sản phẩm'"_. Chốt: thẻ lỗi bên trái giữ nguyên, câu chỉ dưới MỘT ô (Giá
 * bán), hiện ngay theo từng phím. Câu do `calc` gắn (`atField`); `field-condition.test.ts` gác cả thư viện.
 */
describe('câu điều kiện công thức dưới ô nhập (18/11/2026)', () => {
  it('điểm hoà vốn: giá bán dưới biến phí thì dưới ô Giá bán có câu đỏ, sửa lại thì câu tắt', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('diem-hoa-von')} />);
    const giaBan = () => oNhap(/Giá bán một sản phẩm/);
    const cau = 'Giá bán phải lớn hơn Biến phí một sản phẩm.';
    const cauDuoiO = (o: HTMLElement) =>
      (o.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ');

    expect(giaBan().getAttribute('aria-invalid')).toBeNull();

    await user.clear(giaBan());
    await user.type(giaBan(), '1222');

    expect(giaBan().getAttribute('aria-invalid')).toBe('true');
    expect(cauDuoiO(giaBan())).toContain(cau);
    // Chỉ MỘT ô mang câu: ô Biến phí không đỏ.
    expect(oNhap(/Biến phí một sản phẩm/).getAttribute('aria-invalid')).toBeNull();
    // Thẻ lỗi bên trái vẫn giữ câu nguyên nhân của nó (câu ấy còn hiện ở khung báo của biểu đồ).
    expect(document.querySelector('[data-ma-loi]')?.textContent).toContain(
      'Giá bán thấp hơn biến phí đơn vị',
    );

    await user.clear(giaBan());
    await user.type(giaBan(), '50000');

    expect(giaBan().getAttribute('aria-invalid')).toBeNull();
    expect(cauDuoiO(giaBan())).not.toContain(cau);
  });
});

/*
 * Ba bottom sheet từng luôn nằm trong DOM, chỉ đóng bằng thuộc tính `open` của `<dialog>`. Cái giá
 * đo được: mỗi lượt vào màn chi tiết dựng thừa ~150 nút. Sheet Xuất đã bỏ hẳn (17/11/2026); hai sheet
 * còn lại vẫn chỉ dựng khi mở.
 */
describe('WF-03 — bottom sheet chỉ dựng khi người dùng mở', () => {
  it('chưa bấm nút nào thì không sheet nào có mặt', () => {
    render(<Man spec={specOf('pe')} />);

    expect(screen.queryByRole('button', { name: 'Nạp' })).toBeNull();
    expect(document.querySelector('dialog')).toBeNull();
  });
});

/*
 * jsdom không dựng bố cục nên không kiểm được `content-visibility` có tác dụng thật hay không —
 * phần đó nằm ở `scripts/chrome-check.mjs`. Ở đây chỉ giữ điều kiện CẦN: lớp phải còn nguyên trên
 * đúng những khối được phép hoãn, và tuyệt đối KHÔNG lan sang khối Số liệu (chỗ người dùng thao
 * tác) hay ra ngoài các khối có phần tử cần thoát khỏi hộp cha.
 */
describe('WF-03 — khối dưới nếp gấp mang lớp hoãn dựng hình', () => {
  it('năm khối cuối màn có lớp; khối Số liệu, khối Ví dụ và khối Bài tập thì không', () => {
    const motCau: ReadonlyArray<CauHoiThuongGap> = [
      {
        hoi: { vi: 'P/E âm có ý nghĩa gì không?', en: 'Does a negative P/E mean anything?' },
        nguyenVan: 'P/E âm có nghĩa là gì?',
        nguon: {
          url: 'https://example.com/questions/pe-am',
          ten: 'Nguồn thử',
          noi: 'hoi-dap',
          vietnam: true,
        },
      },
    ];
    const { container } = render(<Man spec={specOf('pe')} hoiDap={motCau} />);

    const hoan = [...container.querySelectorAll('[class*="deferred"]')];
    // Giải thích · Bảng biến · Câu hỏi thường gặp · Nguồn tham khảo · Biểu đồ.
    // Khối Bài tập vào danh sách 23/09/2026 rồi ra lại 25/09/2026: hình công thức trong lời giải
    // của nó bật khung "cách tính" lấn ra ngoài hộp, và `contain: paint` của lớp này cắt cụt khung.
    // Khối Ví dụ thực tế ra theo đúng lý do ấy ngày 29/09/2026, khi nó in cùng hình lời giải.
    expect(hoan).toHaveLength(5);

    const soLieu = screen.getByRole('region', { name: t('detail.inputs') });
    expect(String(soLieu.className)).not.toMatch(/deferred/);

    const baiTap = container.querySelector('#quiz-pe-title')?.closest('section');
    expect(baiTap).not.toBeNull();
    expect(String(baiTap?.className)).not.toMatch(/deferred/);

    const viDu = container.querySelector('#khoi-vi-du')?.closest('section');
    expect(viDu).not.toBeNull();
    expect(String(viDu?.className)).not.toMatch(/deferred/);

    const hoiDap = screen.getByRole('heading', { name: t('faq.title') }).closest('section');
    expect(hoiDap).not.toBeNull();
    expect(String(hoiDap?.className)).toMatch(/deferred/);
  });
});

/*
 * Dòng "Lần gần nhất: 3/5" dưới hàng tiêu đề Bài tập BỎ 19/10/2026, ở mọi khổ màn — chủ dự án:
 * _"không cần phải chú thích như ảnh. bỏ đi cả ở mobile lẫn web"_. Điểm vẫn GHI vào kho khi làm
 * xong, chỉ không còn chỗ nào đọc ra; ca này nạp sẵn một điểm cũ để chắc màn không in lại nó. Chữ
 * viết tay chứ không đọc qua `t()`, vì khoá `quiz.lastTime` đã xoá. Dòng ấy quay lại thì phải là
 * một quyết định, không phải một lần sửa lỡ tay.
 */
describe('WF-19 — thẻ Bài tập ở trạng thái nghỉ', () => {
  it('có điểm lần trước trong máy cũng không in dòng "Lần gần nhất"', async () => {
    window.localStorage.setItem(
      QUIZ_PROGRESS_KEY,
      JSON.stringify([{ id: 'pe', right: 3, total: 5, wrong: [], at: Date.now() }]),
    );
    // `Man` không truyền câu hỏi (ngân hàng chỉ đọc lúc build ở `page.tsx`), nên khối sẽ ở trạng
    // thái rỗng — nơi dòng điểm vốn không in. Truyền một câu để khối ở đúng trạng thái nghỉ.
    const cauHoi: QuizItem = {
      id: 'Q001',
      formulaId: 'pe',
      format: 'trac-nghiem',
      kind: 'doc-ket-qua',
      evidence: 'ngo-nhan',
      prompt: { vi: 'Đề bài' },
      choices: { a: { vi: 'A' }, b: { vi: 'B' }, c: { vi: 'C' }, d: { vi: 'D' } },
      answer: 'b',
      explain: { vi: 'Nguồn ghi “trích dẫn”.' },
      source: { url: 'https://vi.dụ/q001', kind: 'chuyen-gia', vietnam: true },
    };
    const spec = specOf('pe');
    render(
      <FormulaDetail
        spec={spec}
        modules={nhomCua(spec)}
        asOf={AS_OF}
        notation={buildNotationView(spec)}
        quiz={{ items: [cauHoi] }}
      />,
    );

    // Khối Bài tập nằm sau ranh giới nạp trễ (`QuizPanel`), nên chờ tiêu đề của nó hiện ra.
    const tieuDe = await screen.findByRole('heading', { name: t('quiz.title') });
    const baiTap = tieuDe.closest('section');
    expect(baiTap).toBeInstanceOf(HTMLElement);
    expect(baiTap?.textContent).toContain(t('quiz.start'));
    expect(baiTap?.textContent).not.toContain('Lần gần nhất');
    expect(baiTap?.textContent).not.toContain('3/5');
  });
});

/*
 * Chủ dự án chụp Bảng biến của `xirr` chỉ còn hàng "BIẾN · ĐƠN VỊ · MÔ TẢ" (15/10/2026): "bảng này
 * chưa có dữ liệu … tại sao lại xuất hiện trơ trọi". Không có biến nào để kê thì không dựng bảng.
 */
describe('WF-03 — Bảng biến rỗng thì không dựng', () => {
  const bangBien = () => screen.queryByRole('table', { name: t('variable.tableCaption') });

  // Nửa "file xuất không có bảng số liệu rỗng" chuyển sang `export-content.test.ts` (17/11/2026):
  // file PDF không còn là vùng in trong DOM.
  it('xirr không khai ô nhập: không Bảng biến', () => {
    render(<Man spec={specOf('xirr')} />);
    expect(bangBien()).toBeNull();
  });

  it('công thức chỉ có ô Nâng cao: ở Cơ bản không có bảng, sang Nâng cao thì bảng hiện đủ hàng', async () => {
    const { unmount } = render(<Man spec={specOf('he-so-bien-thien')} />);
    expect(bangBien()).toBeNull();
    unmount();

    manNangCao(specOf('he-so-bien-thien'));
    const bang = await screen.findByRole('table', { name: t('variable.tableCaption') });
    expect(within(bang).getAllByRole('rowheader').length).toBeGreaterThan(0);
  });

  it('công thức có ô nhập thì vẫn có Bảng biến', () => {
    render(<Man spec={specOf('pe')} />);
    expect(bangBien()).not.toBeNull();
  });
});

describe('WF-03 — lối nạp chuỗi giá cho công thức ăn chuỗi (FR-12)', () => {
  it('đúng 35 công thức có nút dán chuỗi — bằng số công thức CẦN chuỗi, không phải 11 công thức nến', () => {
    const coNut: string[] = [];

    for (const spec of FORMULAS) {
      const { unmount } = render(<Man spec={spec} />);
      if (screen.queryByRole('button', { name: t('detail.loadExample') }) !== null) {
        coNut.push(spec.id);
      }
      unmount();
    }

    /*
     * Bug chủ dự án chưa báo nhưng có thật: chỗ này từng đọc `chartType === 'candlestick'`, tức
     * lấy loại BIỂU ĐỒ làm cờ dữ liệu. Nến chỉ là 11 trong 35 — 24 công thức còn lại (phân phối
     * lợi suất, sụt giảm từ đỉnh, hồi quy) gặp lỗi "chưa đủ phiên giá" mà trên màn không có lối
     * nào để nạp. Ngõ cụt thật sự, chỉ là không ai bấm tới.
     */
    expect(coNut).toHaveLength(35);
    expect(coNut.filter((id) => specOf(id).chartType === 'candlestick')).toHaveLength(11);

    /*
     * Hạn 15 giây thay cho mặc định 5 giây.
     *
     * Ca này dựng TRỌN 111 màn chi tiết — chạy riêng mất khoảng 3,3 giây, nhưng khi vitest chạy
     * song song nhiều file thì các worker giành CPU và nó lên hơn 5 giây, tức đỏ vì máy đang bận
     * chứ không vì sản phẩm sai. Nới hạn cho ĐÚNG ca này, không nới toàn cục: mọi ca khác vẫn nên
     * hỏng nếu chậm bất thường.
     */
  }, 15_000);

  it('công thức vô hướng không có nút nào — đừng bày thứ họ không dùng', () => {
    render(<Man spec={specOf('pe')} />);

    expect(screen.queryByRole('button', { name: t('detail.loadExample') })).toBeNull();
    expect(screen.queryByRole('link', { name: t('detail.openDataTable') })).toBeNull();
  });

  /*
   * ĐẢO ngày 09/11/2026. Ca cũ tên "nạp bộ mẫu thì công thức chuỗi ra số NGAY": đúng khi "Nạp mẫu"
   * bày bốn mã mẫu với 248 phiên tự dựng. Nay nút mở thẳng kho mã thật và Finbox chỉ cấp mười phiên,
   * nên Sharpe nạp mã xong VẪN chưa tính được, và màn phải để `_ _` chứ không bịa số (FR-06). Chuỗi
   * đủ dài còn lại trên màn là ví dụ minh hoạ. Đây là cái giá chủ dự án đã chấp nhận khi bỏ bốn mã mẫu.
   */
  it('nạp mã (mười phiên Finbox) cho công thức cần chuỗi dài: chưa ra số, ví dụ minh hoạ thì ra', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);

    // Mở màn ra là chờ dữ liệu — đúng FR-06, không bịa số.
    expect(screen.getByTestId('result-text').textContent).toContain(NO_VALUE);

    await napMa();
    expect(screen.getByText(/Đã nạp số phiên giá/)).not.toBeNull();
    expect(screen.getByTestId('result-text').textContent).toContain(NO_VALUE);

    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    expect(screen.getByTestId('result-text').textContent).not.toContain(NO_VALUE);
  });

  /*
   * Lối thứ ba cho người chưa hiểu bộ mẫu 4 công ty (PRNG bịa) VÀ không có chuỗi giá thật nào
   * của riêng mình để dán — xem docblock `loadIllustrativeExample()`. Khác "Nạp mẫu": không đòi
   * người dùng biết bộ mẫu là gì, chỉ cần bấm một nút là công thức chạy ra đúng con số minh hoạ.
   */
  it('nút "Nạp ví dụ minh hoạ" nạp thẳng chuỗi có sẵn trong spec.example, ra số NGAY', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);

    expect(screen.getByTestId('result-text').textContent).toContain(NO_VALUE);
    expect(screen.queryByRole('button', { name: t('detail.exampleLoaded') })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));

    expect(screen.getByTestId('result-text').textContent).not.toContain(NO_VALUE);
    // Nhãn nút đổi để người dùng biết mình vừa nạp gì. Ghi chú "đây không phải số thật" đã GỠ
    // ngày 22/09/2026 — chuỗi ví dụ là số liệu thật, xem `FormulaDetail.tsx`.
    expect(screen.getByRole('button', { name: t('detail.exampleLoaded') })).not.toBeNull();
    // Đây không phải một bộ mẫu công ty — nút "Nạp mẫu" ở đầu trang vẫn phải đứng nguyên nhãn cũ.
    expect(screen.getByRole('button', { name: t('detail.loadPreset') })).not.toBeNull();
    /*
     * Và KHÔNG được dựng thanh mã — chuỗi minh hoạ không đụng API nào, không có mã nào cấp số cả.
     * Bản trước 14/09/2026 dò câu 'số liệu Finbox_v2 tới …'; câu ấy đã bỏ nên dò chính thanh mã,
     * thứ mang cùng lời hứa và vẫn còn trên màn.
     */
    expect(thanhMa()).toBeNull();
  });

  /*
   * Ca hồi quy riêng cho Beta: công thức này đọc CẢ HAI chuỗi (cổ phiếu VÀ VN-Index) cùng lúc,
   * còn 34 công thức chuỗi khác chỉ đọc một. Nếu `loadIllustrativeExample()` chỉ nạp vế cổ phiếu
   * (`example.series`) mà bỏ quên `example.marketSeries`, hồi quy vẫn chạy nhưng lấy vế thị
   * trường từ `VN_INDEX_CLOSES` (PRNG bịa cố định của màn) — beta ra một số KHÁC con số của ví
   * dụ, sai âm thầm mà ca kiểm coi "không còn NO_VALUE" ở test bên trên không bắt được. Ca này bắt
   * đúng lỗi đó. Con số đọc từ `example.expected` (0,8126 — beta FPT theo VN-Index từ 14/10/2026;
   * trước đó ví dụ hồi quy VN-Index theo chính nó nên ra 1), so tới hai chữ số lẻ như màn in.
   */
  it('với Beta, nút minh hoạ đổi CẢ chuỗi cổ phiếu lẫn chuỗi VN-Index — ra đúng con số của ví dụ', async () => {
    render(<Man spec={specOf('beta')} />);

    expect(screen.getByTestId('result-text').textContent).toContain(NO_VALUE);

    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));

    const shown = screen.getByTestId('result-text').textContent ?? '';
    expect(shown).not.toContain(NO_VALUE);
    const parsed = Number(shown.replace(' lần', '').replace(',', '.'));
    expect(parsed).toBeCloseTo(specOf('beta').example.expected, 2);
  });
});

describe('WF-03 — khối biểu đồ (FR-07, FR-08)', () => {
  it('công thức cơ bản vẽ biểu đồ thật, nạp trễ qua next/dynamic', async () => {
    render(<Man spec={specOf('pe')} />);

    // Thân biểu đồ nằm sau ranh giới nạp trễ nên tới sau một nhịp.
    expect(await screen.findByRole('figure')).not.toBeNull();
    expect(screen.getByText('P/E theo Giá thị trường (P)')).not.toBeNull();
  });

  it('đổi ô nhập thì biểu đồ và bảng số đổi theo, khớp con số ở khối Kết quả', async () => {
    render(<Man spec={specOf('pe')} />);
    const figure = await screen.findByRole('figure');

    const price = oNhap(/Giá thị trường/);
    await userEvent.clear(price);
    await userEvent.type(price, '120000');
    await userEvent.tab();

    expect(screen.getByTestId('result-text').textContent).toBe('19,83 lần');
    /*
     * Cùng con số ấy phải có mặt trong bảng số của biểu đồ — hai chỗ trên cùng một màn không được
     * nói hai số về một phép tính. Khoanh trong `<figure>` vì khối 8 của wireframe cũng là bảng.
     */
    expect(within(figure).getByRole('table').textContent).toContain('19,83');
  });

  it('công thức không có biểu đồ thì không dựng khối nào cả', () => {
    // `chartType: 'none'` — mười công thức như vậy sau đợt rà nhãn.
    const none = FORMULAS.find((f) => f.chartType === 'none');
    if (none === undefined) throw new Error('Registry không còn công thức nào chartType none.');

    render(<Man spec={none} />);

    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.queryByText('Biểu đồ')).toBeNull();
  });

  /*
   * Luồng thật của công thức chuỗi giá, từ đầu tới cuối trên một màn.
   *
   * SMA thuộc nhóm 34 công thức ăn chuỗi. Mở màn ra nó chưa có gì để vẽ, và chỗ đó phải nói rõ thiếu
   * gì kèm câu chỉ đường chứ không bày khung rỗng; hai cú bấm "Nạp mẫu" sau thì phải ra đường thật
   * theo từng phiên. Trước đợt này nó chỉ có duy nhất câu "sẽ có ở bản sau", bấm gì cũng không đổi.
   */
  /*
   * Vế "nạp mẫu xong thì vẽ" đổi 09/11/2026: "Nạp mẫu" nay nạp mã thật với mười phiên Finbox, chưa
   * đủ cho SMA 20 phiên, nên hình vẫn chờ và vẫn nói thiếu phiên giá. Đường theo từng phiên vẽ ra từ
   * ví dụ minh hoạ (250 phiên thật). Xem ca Sharpe ngay trên.
   */
  it('công thức ăn chuỗi giá: nói rõ thiếu gì, nạp ví dụ minh hoạ xong thì vẽ theo từng phiên', async () => {
    render(<Man spec={specOf('sma-n-phien')} />);

    expect(screen.queryByRole('figure')).toBeNull();
    const waiting = await screen.findByRole('status');
    expect(waiting.textContent).toContain('chuỗi giá');

    await napMa();
    expect(screen.queryByRole('figure')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    const figure = await screen.findByRole('figure');
    expect(figure.textContent).toContain('theo thời gian');
    // Trục X là ngày thật.
    expect(within(figure).getByRole('columnheader', { name: 'Ngày' })).not.toBeNull();
  });
});

// Tắt cùng đợt tắt lối gõ thẳng vào con số — xem GO_SO_TRUC_TIEP ở SliderInput.tsx.
describe.skip('WF-03 — người dùng gõ được số cụ thể của mã họ đang xem', () => {
  /*
   * Rào đo được trước đợt này: 97 biến kiểu `slider` trên toàn Registry chỉ nhập được bằng cách
   * kéo, và kéo thì bám lưới `step`. 39 trên 78 công thức nhóm Cơ bản có ít nhất một ô như vậy,
   * nên người dùng lấy số thật của một mã đưa vào thì không đưa được: lãi suất 12,37% không kéo
   * tới được khi bước là 0,1%.
   */
  it('gõ được giá trị lệch lưới bước vào ô của thanh trượt, và kết quả tính theo đúng số đó', async () => {
    render(<Man spec={specOf('lai-kep')} />);

    const rate = oNhap(/Lãi suất/);
    await userEvent.clear(rate);
    await userEvent.type(rate, '12,37{Enter}');

    // Ô giữ đúng con số đã gõ, không bị làm tròn về 12,4.
    expect((rate as HTMLInputElement).value).toBe('12,37');
    // Và phép tính chạy theo con số ấy — khác hẳn kết quả của 12,4.
    const at1237 = screen.getByTestId('result-text').textContent;

    await userEvent.clear(rate);
    await userEvent.type(rate, '12,4{Enter}');

    expect(screen.getByTestId('result-text').textContent).not.toBe(at1237);
  });

  it('khoản vay gõ được từng đồng, dù bước thanh trượt là 10 triệu', async () => {
    render(<Man spec={specOf('tra-gop-nien-kim')} />);

    const amount = oNhap(/Số tiền vay/);
    await userEvent.clear(amount);
    await userEvent.type(amount, '1234000000{Enter}');

    expect((amount as HTMLInputElement).value).toBe('1.234.000.000');
  });

  it('miền vẫn là luật — gõ ra ngoài min/max thì kẹp lại', async () => {
    render(<Man spec={specOf('lai-kep')} />);

    const rate = oNhap(/Lãi suất/);
    await userEvent.clear(rate);
    await userEvent.type(rate, '999{Enter}');

    // max của lãi suất lãi kép là 20%.
    expect((rate as HTMLInputElement).value).toBe('20');
  });
});

describe('WF-03 — khối Ví dụ thực tế là lời giải mẫu, không còn gõ được (29/09/2026)', () => {
  /*
   * Từ 10/09/2026 dòng số của ví dụ là ô nhập nối thẳng vào state của màn; chủ dự án bỏ khi khối
   * chuyển sang hình lời giải của bài tập: "không cho gõ được vào ví dụ thực tế nữa". Bốn ca cũ
   * (ô gõ được, gõ dưới thì trên đổi, hai chiều, biểu đồ vẽ lại) kiểm đúng thứ đã bỏ nên đã xoá; ca
   * này ghim chiều ngược lại — và gõ ở khối Số liệu thì con số của ví dụ vẫn đứng yên.
   */
  it('khối Ví dụ không có ô nhập nào, và gõ ở khối Số liệu không đổi số của ví dụ', async () => {
    render(<Man spec={specOf('pe')} />);
    const khoi = screen.getByRole('region', { name: t('example.title') });
    expect(khoi.querySelector('input')).toBeNull();
    const truoc = khoi.textContent;

    const tren = oNhap(/EPS/);
    await userEvent.clear(tren);
    await userEvent.type(tren, '7000{Enter}');

    expect(khoi.textContent).toBe(truoc);
  });

  /*
   * `pe` neo ví dụ vào số THẬT của FPT (72.700 ₫ / EPS 5.867 ₫ — xem `multiples.ts`), khác hẳn
   * số mặc định 92.000 ₫ / 6.050 ₫ của chính ô nhập (số mặc định đó là fixture dùng chung cho rất
   * nhiều ca kiểm khác trong file này nên KHÔNG đổi theo ví dụ — xem docblock ở `spec.example`).
   *
   * Nút "Về số của ví dụ" đã BỎ — 29/09/2026 (chủ dự án bỏ phần đó để khối gọn hơn).
   * Ca ghim: mở màn không có câu "Ví dụ gốc cho" và không có nút quay về, dù ô lệch khỏi ví dụ.
   */
  it('mở màn dù ô lệch khỏi ví dụ FPT vẫn không có nút quay về và không có câu "Ví dụ gốc"', () => {
    render(<Man spec={specOf('pe')} />);

    expect(screen.queryByText(/Ví dụ gốc cho:/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Về số của ví dụ' })).toBeNull();
  });

  /*
   * Nút cuộn xuống khối này (hàng tiêu đề khối Công thức, cạnh "Nạp mẫu") phải có mặt trên CẢ 111
   * công thức, không riêng nhóm chuỗi giá — chủ dự án chốt điều này sau khi hỏi vì sao chỉ 35 công
   * thức chuỗi có lối "Xem ví dụ minh hoạ": người "chưa hiểu, chưa có số liệu" là một nhóm người
   * dùng, không phải một nhóm công thức. jsdom không cài `Element.scrollIntoView`, nên ca này còn
   * kiểm luôn nhánh an toàn trong `scrollToExample()` không ném lỗi khi hàm đó vắng mặt.
   */
  it('nút "Xem ví dụ thực tế ↓" có trên mọi công thức, kể cả công thức chuỗi giá', async () => {
    for (const id of ['pe', 'beta']) {
      const { unmount } = render(<Man spec={specOf(id)} />);

      const jump = screen.getByRole('button', { name: t('detail.jumpToExample') });
      await userEvent.click(jump);
      expect(document.getElementById('khoi-vi-du')).not.toBeNull();

      unmount();
    }
  });

  /*
   * CHỖ ĐỨNG của hàng nút, không phải sự tồn tại của nó.
   *
   * Chủ dự án chuyển hai nút xuống ngang hàng tiêu đề khối Công thức vì ở 38 công thức mà "Nạp
   * mẫu" bị ẩn, hàng cũ chỉ còn đúng một nút và chiếm trọn một hàng ngang ngay dưới tên công thức
   * — *"bơ vơ ở vị trí đó"*.
   *
   * jsdom không dàn trang nên "hai nút có thật sự nằm cùng một dòng với tiêu đề" thì không kiểm
   * được ở đây (phần ấy soi bằng ảnh chụp). Ca này gác ĐIỀU KIỆN khiến hàng đó thành hình, thứ
   * duy nhất một lần `<div>` đặt sai chỗ sẽ phá: tiêu đề và hàng nút chung một thẻ cha.
   */
  it('hai nút "Nạp mẫu" / "Xem ví dụ thực tế" nằm ở hàng tiêu đề khối Công thức', () => {
    render(<Man spec={specOf('pe')} />);

    const jump = screen.getByRole('button', { name: t('detail.jumpToExample') });
    const preset = screen.getByRole('button', { name: t('detail.loadPreset') });

    const khoi = jump.closest('section');
    expect(khoi).not.toBeNull();

    const tieuDe = within(khoi as HTMLElement).getByRole('heading', { level: 2 });
    expect(tieuDe.textContent).toBe(t('detail.formula'));

    // `.blockHead` ← `.actions` ← nút. Tiêu đề là con trực tiếp của chính `.blockHead` ấy.
    expect(jump.parentElement?.parentElement).toBe(tieuDe.parentElement);
    expect(preset.parentElement?.parentElement).toBe(tieuDe.parentElement);
  });

  /*
   * ── Con chip mã, 22/09/2026 ───────────────────────────────────────────────────────────
   *
   * Nạp xong một mã, màn từng mọc thêm hai thứ: nhãn nút dài ra thành "Đã nạp GVR", VÀ một thanh
   * riêng dưới khối công thức mang huy hiệu mã cộng hai nút. Chủ dự án vẽ lại thành một con chip
   * hai nửa đứng đúng chỗ nút "Nạp mẫu" từng đứng.
   *
   * Ca này gác ba điều cùng lúc, vì bỏ sót điều nào thì cái cũ lặng lẽ quay lại: chip Ở ĐÚNG hàng
   * tiêu đề, nút "Nạp mẫu" KHÔNG còn đứng song song với nó, và cả màn chỉ có MỘT chỗ mang mã.
   */
  it('nạp mã xong thì nút Nạp mẫu thành con chip, đứng đúng chỗ cũ và chỉ một chỗ', async () => {
    seedActiveTicker('pe');
    render(<Man spec={specOf('pe')} />);

    const doiMa = await screen.findByRole('button', { name: /Đổi mã FPT/ });
    const jump = screen.getByRole('button', { name: t('detail.jumpToExample') });
    const tieuDe = within(jump.closest('section') as HTMLElement).getByRole('heading', {
      level: 2,
    });

    // `.blockHead` ← `.actions` ← chip ← nút. Sâu hơn hai nút kia đúng một bậc: chính con chip.
    expect(doiMa.parentElement?.parentElement?.parentElement).toBe(tieuDe.parentElement);
    expect(screen.queryByRole('button', { name: t('detail.loadPreset') })).toBeNull();
    expect(screen.getAllByRole('button', { name: /Đổi mã/ })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Bỏ mã/ })).toHaveLength(1);
  });

  /* Nửa phải là dấu × — bấm vào là bỏ mã, không phải mở gì ra. */
  it('bấm dấu × trên chip thì bỏ mã, chip trở lại thành nút Nạp mẫu', async () => {
    seedActiveTicker('pe');
    render(<Man spec={specOf('pe')} />);

    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    await userEvent.click(screen.getByRole('button', { name: /Bỏ mã FPT/ }));

    expect(screen.queryByRole('button', { name: /Đổi mã/ })).toBeNull();
    expect(screen.getByRole('button', { name: t('detail.loadPreset') })).not.toBeNull();
  });

  /*
   * Dòng mô tả một câu dưới tên công thức đã bỏ hẳn: nó trả lời đúng câu hỏi mà khối "Ý nghĩa"
   * ngay dưới đang trả lời kỹ hơn, và bản thân `description` là chữ viết cho THẺ công thức ở màn
   * danh sách — vào được màn này tức vừa bấm đúng cái thẻ ấy.
   *
   * TRƯỜNG `spec.description` không bị đụng tới: thẻ, tìm kiếm, `<meta description>` và phụ đề bản
   * xuất vẫn đọc nó. Ca này chỉ gác chỗ hiển thị đã gỡ, để không ai dựng lại vì thấy màn "thiếu
   * một câu giới thiệu".
   */
  it('màn chi tiết KHÔNG in lại dòng mô tả của thẻ công thức', () => {
    for (const id of ['capm', 'pe']) {
      const spec = specOf(id);
      const { unmount } = render(<Man spec={spec} />);

      expect(screen.queryByText(spec.description.vi)).toBeNull();
      /*
        Khối trả lời cùng câu hỏi ấy vẫn còn — bỏ mô tả không làm màn mất phần giới thiệu.

        `getByText`: câu này nay chỉ hiện MỘT chỗ, khối "Ý nghĩa" (mục 2). Nó từng hiện hai chỗ,
        cả ở mục `meaning` của khối "Giải thích cho người mới", cho tới 30/09/2026.
      */
      expect(screen.getByText(spec.explanation.meaning.vi)).not.toBeNull();

      unmount();
    }
  });
});

describe('WF-03 — nạp mã rồi thì biểu đồ vẽ theo số liệu của mã', () => {
  /*
   * Luồng người dùng thật, đầu tới cuối: mở P/E, bấm Nạp mẫu, chọn FPT. Trước đợt này biểu đồ vẫn
   * là đường giả định ±50% quanh giá vừa nạp; giờ nó chuyển sang các phiên thật của FPT, tức thứ
   * người vừa bấm "nạp FPT" đang chờ được thấy. Mười phiên từ 09/11/2026 (248 phiên tự dựng khi nút
   * còn bày bốn mã mẫu).
   */
  it('bấm Nạp mẫu thì trục X tự chuyển sang thời gian, câu mô tả nói rõ mã', async () => {
    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('figure');

    expect(screen.getByText('P/E theo Giá thị trường (P)')).not.toBeNull();

    const maVuaNap = await napMa();

    const figure = await screen.findByRole('figure');
    expect(screen.getByText('P/E theo thời gian')).not.toBeNull();
    expect(figure.textContent).toContain(`P/E của ${maVuaNap} qua 10 phiên`);
    expect(within(figure).getByRole('columnheader', { name: 'Ngày' })).not.toBeNull();
  });

  it('nạp mã xong vẫn đổi lại về đường giả định được (FR-10 — không khoá gì cả)', async () => {
    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('figure');

    await napMa();
    await userEvent.selectOptions(screen.getByLabelText('Xem theo'), 'eps');

    expect(screen.getByText('P/E theo EPS')).not.toBeNull();
  });

  /*
   * Ca hồi quy của lỗi vốn hoá: `presetInputs()` phải điền cả số cổ phiếu, theo đúng đơn vị triệu
   * CP. Bảng ánh xạ cũ bỏ sót khoá `shares`, nên nạp FPT ra "giá FPT × 118 triệu CP mặc định" —
   * sai hơn 12 lần mà trên màn không có gì nói là đã sai. Đọc qua ô nhập chứ không qua kết quả:
   * đây là kiểm việc NẠP, không kiểm phép tính.
   */
  it('nạp mã điền cả số cổ phiếu, không để nguyên giá trị mặc định', async () => {
    render(<Man spec={specOf('von-hoa-thi-truong')} />);

    const shares = oNhap(/Số cổ phiếu lưu hành/);
    expect((shares as HTMLInputElement).value).toBe('118');

    await napMa();

    // So bằng số sau khi đổi định dạng vi-VN ('.' phân nghìn, ',' thập phân) ngược lại thành number.
    const expectedShares = FPT_SNAPSHOT.fundamentals.sharesOutstanding / 1_000_000;

    const shown = (oNhap(/Số cổ phiếu lưu hành/) as HTMLInputElement).value;
    expect(shown).not.toBe('118');
    const parsed = Number(shown.replaceAll('.', '').replace(',', '.'));
    expect(parsed).toBeCloseTo(expectedShares, 2);
  });
});

/*
 * ── Mã THẬT cũng phải được vẽ theo thời gian, không riêng bộ mẫu ───────────────────────────────
 *
 * Trước đợt này chỉ bộ mẫu WF-10 mới có đường thời gian, và chuỗi 248 phiên của nó là PRNG BỊA
 * (xem `makeBars()`). Mã thật lấy từ API chỉ có một phiên nên rơi về đường quét giả định ±50% —
 * tức hình vẽ giàu hơn cho số bịa, nghèo hơn cho số thật. Nay `MarketFeed.priceHistory()` lấy
 * mười phiên thật (`tendays`), và ba ca dưới đây khoá cả ba trạng thái của nó.
 */
describe('WF-03 — mã thật từ API vẽ theo mười phiên thật', () => {
  /**
   * Chín phiên HPG, số thật lấy ngày 08/09/2026 — cùng bộ số fixture của `map.test.ts`, trừ phiên
   * cuối 08/09.
   *
   * Bỏ phiên cuối là CỐ Ý: ảnh chụp dưới đây mang `asOfDate: '2026-09-08'`, nên chuỗi vào màn phải
   * là 9 + 1 = **10** phiên. Nếu `buildBars()` bỏ qua phiên mới hơn thay vì gộp nó vào thì ca này
   * đỏ — mà đó chính là ca thật, vì hai con số đến từ hai endpoint có thể lệch nhau một phiên.
   */
  const CHIN_PHIEN = [
    ['2026-08-21', 21_700],
    ['2026-08-24', 22_250],
    ['2026-08-25', 21_800],
    ['2026-08-26', 22_050],
    ['2026-08-27', 22_200],
    ['2026-08-28', 22_100],
    ['2026-09-03', 21_600],
    ['2026-09-04', 21_700],
    ['2026-09-07', 21_550],
  ].map(([date, close]) => ({
    date: date as string,
    open: null,
    high: null,
    low: null,
    close: close as number,
    volume: null,
  }));

  const HPG_SNAPSHOT = {
    ...FPT_SNAPSHOT,
    code: 'HPG',
    name: 'Tập đoàn Hoà Phát',
    priceVnd: 21_850,
    asOfDate: '2026-09-08',
  };

  function napHpg(history: ReadonlyArray<(typeof CHIN_PHIEN)[number]>): void {
    feed.snapshots.mockResolvedValue(new Map([['HPG', HPG_SNAPSHOT]]));
    feed.priceHistory.mockResolvedValue(history);
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=HPG');
  }

  it('mở ?ma=HPG thì trục X chuyển sang thời gian, vẽ đúng mười phiên', async () => {
    napHpg(CHIN_PHIEN);

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('button', { name: /Đổi mã HPG/ });

    const figure = await screen.findByRole('figure');
    expect(screen.getByText('P/E theo thời gian')).not.toBeNull();
    // Chín phiên lịch sử cộng phiên 08/09 mà thị giá thuộc về.
    expect(figure.textContent).toContain('P/E của HPG qua 10 phiên');
    expect(within(figure).getByRole('columnheader', { name: 'Ngày' })).not.toBeNull();
  });

  /*
   * Bất biến của cả gói: chuỗi phiên là phần THÊM. Nguồn không có nó thì màn quay về đúng hành vi
   * trước đợt này — đường quét giả định — chứ tuyệt đối không được mất luôn số liệu cơ bản, thứ
   * người dùng thật sự đến vì nó.
   */
  it('nguồn không có chuỗi phiên thì vẫn nạp được số, chỉ mất đường thời gian', async () => {
    napHpg([]);

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('button', { name: /Đổi mã HPG/ });

    await screen.findByRole('figure');
    expect(screen.getByText('P/E theo Giá thị trường (P)')).not.toBeNull();
    expect((oNhap(/EPS/) as HTMLInputElement).value).toBe('5.867');
  });

  it('chuỗi phiên hỏng cũng vậy — lỗi của lời gọi phụ không được lan ra', async () => {
    feed.snapshots.mockResolvedValue(new Map([['HPG', HPG_SNAPSHOT]]));
    feed.priceHistory.mockRejectedValue(new Error('mất mạng'));
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=HPG');

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('button', { name: /Đổi mã HPG/ });

    expect(screen.getByText('P/E theo Giá thị trường (P)')).not.toBeNull();
  });
});

/*
 * ── Đường ra ĐÃ RỜI khỏi thân màn ────────────────────────────────────────────────────────────
 *
 * Ở đây từng có hai ca: "mọi công thức đều có link quay về danh sách" (quét cả 111) và "đường ra
 * là link thật, không phải nút". Chúng ra đời từ một lỗ hổng chủ dự án báo — vào một công thức rồi
 * thì không có lối quay về để chọn cái khác — nên lời hứa ấy KHÔNG được mất; nó chỉ đổi chỗ.
 *
 * Nay `<BackLink>` nằm ở thanh trên (`HeaderIdentity`), tức ngoài component này. Hai ca cũ dựng
 * `FormulaDetail` một mình nên chúng sẽ đỏ mãi mà không nói lên điều gì thật.
 *
 * Chỗ mới của từng vế, cả hai đều gác chặt hơn bản cũ:
 *
 *   · "màn chi tiết có đường ra, là link thật" → `AppHeader.test.tsx`, ca "trang chi tiết bày
 *     đường ra". Nó dựng đúng cái thanh thật, thứ hai ca cũ không chạm tới.
 *   · "MỌI công thức đều có" → `routes.test.ts`, ca quét `backLinkFor()` trên đường dẫn của cả
 *     111 công thức. Mạnh hơn vòng lặp 111 lần render ở đây: luật nay thuần hàm, chạy trong vài
 *     mili giây, và nó gác cả những đường dẫn công thức chưa tồn tại.
 */

describe('WF-03 — không công thức nào lọt giá trị vô nghĩa ra màn', () => {
  it('mọi công thức đều dựng được và không hiện NaN hay Infinity', () => {
    for (const spec of FORMULAS) {
      const { container, unmount } = render(<Man spec={spec} />);

      expect(container.textContent, spec.id).not.toContain('NaN');
      expect(container.textContent, spec.id).not.toContain('Infinity');
      expect(container.textContent, spec.id).not.toContain('undefined');
      unmount();
    }
  });

  /*
   * Bất biến thật, viết lại khi Registry đủ 108 công thức.
   *
   * Bản trước đòi MỌI công thức ra được một con số với giá trị mặc định. Điều đó đúng khi cả 73
   * công thức đầu chỉ ăn biến vô hướng, nhưng 34 công thức chuỗi giá thì KHÔNG thể ra số khi
   * người dùng chưa nạp chuỗi — và ép chúng ra số nghĩa là bịa, đúng thứ FR-06 cấm.
   *
   * Nên bất biến đúng không phải "luôn ra số" mà là "không bao giờ là ngõ cụt": hoặc ra số,
   * hoặc nói rõ thiếu gì kèm một câu chỉ đường (NFR-USA-04).
   */
  it('không công thức nào là ngõ cụt: hoặc ra số, hoặc nói rõ thiếu gì và chỉ cách khắc phục', () => {
    for (const spec of FORMULAS) {
      const { unmount } = render(<Man spec={spec} />);
      const shown = screen.getByTestId('result-text').textContent ?? '';

      if (!shown.includes(NO_VALUE)) {
        unmount();
        continue;
      }

      const alert = screen.getByRole('alert');
      const text = alert.textContent ?? '';

      /*
       * Lý do HỢP LỆ để không ra số với giá trị mặc định là chưa có chuỗi giá (MISSING_SERIES).
       * Mọi mã khác — chia cho 0, không có ý nghĩa… — nghĩa là chính bộ giá trị mặc định của
       * công thức tự mâu thuẫn, và đó là lỗi thật chứ không phải trạng thái chờ người dùng.
       *
       * `xirr` là ngoại lệ DUY NHẤT, và có lý do riêng: nó không đọc `ctx.series`/`ctx.bars`
       * nên không được mang mã MISSING_SERIES — mang mã đó sẽ khiến `needsPriceSeries()` xếp
       * nhầm nó vào nhóm cần nút "Dán chuỗi giá" (xem docblock ở `calc` của `xirr`). Đầu vào
       * của nó là một BẢNG dòng tiền, nên mã đúng là INCOMPLETE_INPUT — cùng bản chất "chờ
       * dữ liệu có cấu trúc từ người dùng", chỉ khác cấu trúc đó là bảng chứ không phải chuỗi.
       */
      // Mã đọc ở `data-ma-loi`: thẻ lỗi thôi in nhãn mã từ 20/10/2026 (xem `ErrorState.tsx`).
      const expectedCode = spec.id === 'xirr' ? 'INCOMPLETE_INPUT' : 'MISSING_SERIES';
      expect(alert.getAttribute('data-ma-loi'), `${spec.id}: mã cảnh báo`).toBe(expectedCode);
      /*
       * Phải chỉ đường, không được báo lỗi rồi bỏ mặc. `INCOMPLETE_INPUT` chỉ đường bằng chính câu
       * "Còn thiếu: …" — dòng ↳ chung "Nhập nốt các ô còn trống…" đã bỏ ngày 15/10/2026 theo yêu cầu
       * của chủ dự án (xem `incompleteInput()`), nên ở mã ấy câu phải NÊU TÊN thứ còn thiếu.
       */
      if (spec.id === 'xirr') {
        /*
         * Câu riêng của XIRR, không theo khuôn "Còn thiếu: …" (26/10/2026): "ít nhất 2 dòng tiền"
         * không phải nhãn ô nào, và chủ dự án muốn đúng câu này.
         */
        expect(text, `${spec.id}: không nói thiếu gì`).toContain('Cần tối thiểu 2 dòng tiền');
        expect(text).not.toContain('Còn thiếu');
      } else {
        /*
         * `MISSING_SERIES` chỉ đường bằng chính câu "Cần ít nhất N phiên giá." — dòng ↳ "Thêm phiên
         * giá (nút Nạp mẫu…)" và vế "hiện mới có N" bỏ ngày 05/11/2026 theo yêu cầu của chủ dự án
         * (xem `missingSeries()`); nút Nạp mẫu vẫn ở khối Số liệu.
         */
        expect(text, `${spec.id}: không nói cần bao nhiêu phiên`).toMatch(/Cần ít nhất \d+ /);
        expect(text, `${spec.id}: dòng ↳ đã bỏ`).not.toContain(t('result.fixPrefix'));
      }

      unmount();
    }
  });

  it('đúng những công thức ăn chuỗi giá mới phải chờ dữ liệu, số còn lại ra số ngay', () => {
    const chờDữLiệu: string[] = [];

    for (const spec of FORMULAS) {
      const { unmount } = render(<Man spec={spec} />);
      if ((screen.getByTestId('result-text').textContent ?? '').includes(NO_VALUE)) {
        chờDữLiệu.push(spec.id);
      }
      unmount();
    }

    // Hai nhóm chuỗi giá là `risk` và `technical`; `risk` còn một công thức vô hướng (cỡ lệnh).
    // `xirr` chờ một BẢNG dòng tiền chứ không chuỗi giá, nên đứng riêng ở nhóm `returns`.
    for (const id of chờDữLiệu) {
      const spec = specOf(id);
      const allowed = id === 'xirr' ? ['returns'] : ['risk', 'technical'];
      expect(allowed, `${id} phải ra số ngay mà lại chờ dữ liệu`).toContain(spec.categoryId);
    }

    // Và phải có ĐÚNG 36 công thức như vậy — thêm bớt là có người vừa đổi hợp đồng dữ liệu.
    expect(chờDữLiệu.length).toBe(36);
  });
});

/*
 * ── Chuỗi công thức trên màn nâng cao — WF-04, FR-15 (gói 5.2.3) ────────────────────────────
 *
 * Đây là lần đầu FR-15 chạy thật trên một màn: `dependsOn` sinh ra dải luồng, kết quả bước trước
 * chảy vào ô bước sau, và thượng nguồn gãy thì bước sau kế thừa cảnh báo. Ca kiểm ở đây soi phần
 * NỐI DÂY; phần toán của chuỗi đã có `run-chain.test.ts` lo.
 */

/** Màn chi tiết ở chế độ Nâng cao — gieo tuỳ chọn trước khi Provider đọc localStorage. */
function manNangCao(spec: FormulaSpec) {
  window.localStorage.setItem(
    PREFERENCES_STORAGE_KEY,
    JSON.stringify({ ...DEFAULT_PREFERENCES, mode: 'advanced' }),
  );
  return render(
    <PreferencesProvider>
      <Man spec={spec} />
    </PreferencesProvider>,
  );
}

/** Khối chuỗi — một vùng có tên riêng, tách hẳn khỏi vùng "Số liệu". */
function khoiChuoi(): HTMLElement {
  return screen.getByRole('region', { name: t('chain.title') });
}

describe('WF-04 — chuỗi công thức ở chế độ Nâng cao', () => {
  /*
   * Dòng 181 sheet Issue Faculator (11/12/2026): cùng một trang cho hai kết quả theo chế độ, và chế độ
   * Cơ bản không báo gì. Cơ bản vẫn tính bằng số người dùng gõ, nhưng nói ra ô nào ở Nâng cao lấy số
   * từ công thức khác.
   */
  it('chế độ Cơ bản nói ra ô nào ở Nâng cao lấy số từ công thức khác', () => {
    const { container } = render(<Man spec={specOf('mo-hinh-gordon')} />);
    const dong = container.querySelectorAll('[data-ghi-chu-chuoi]');
    expect(dong).toHaveLength(1);
    expect(dong[0]?.textContent).toContain('CAPM');
    expect(dong[0]?.textContent).toContain('Nâng cao');
  });

  it('công thức không nhận số từ đâu thì Cơ bản không có dòng ấy', () => {
    const { container } = render(<Man spec={specOf('roe')} />);
    expect(container.querySelector('[data-ghi-chu-chuoi]')).toBeNull();
  });

  it('Nâng cao không có dòng ấy: khối chuỗi đã nói thay', async () => {
    const { container } = manNangCao(specOf('mo-hinh-gordon'));
    expect(await screen.findByRole('region', { name: t('chain.title') })).not.toBeNull();
    expect(container.querySelector('[data-ghi-chu-chuoi]')).toBeNull();
  });

  it('chế độ Cơ bản không dựng khối chuỗi, kể cả với công thức nằm trong chuỗi', () => {
    render(<Man spec={specOf('mo-hinh-gordon')} />);

    expect(screen.queryByRole('region', { name: t('chain.title') })).toBeNull();
    // Và ô r vẫn là thanh trượt nhập tay như trước đợt này — không có bộ máy ghi đè nào cả.
    expect(screen.queryByRole('button', { name: t('input.revert') })).toBeNull();
  });

  it('công thức không dính cạnh nào thì Nâng cao cũng không có khối chuỗi', async () => {
    // `roe`, không phải `pe`: P/E nhận EPS từ EPS cơ bản từ 25/11/2026, nên nó NẰM trong chuỗi.
    manNangCao(specOf('roe'));

    // Chờ Provider đọc xong localStorage rồi mới kết luận là KHÔNG có — nếu không thì ca này
    // đỗ giả ngay ở lượt dựng đầu, lúc chế độ còn là Cơ bản.
    expect(await screen.findByTestId('result-text')).not.toBeNull();
    expect(screen.queryByRole('region', { name: t('chain.title') })).toBeNull();
  });

  it('ô "Suất sinh lợi yêu cầu" nhận tự động từ CAPM, có ghi tên nguồn (FR-15)', async () => {
    manNangCao(specOf('mo-hinh-gordon'));

    // '↳ CAPM — chi phí vốn chủ sở hữu' do LinkedInput dựng; sự có mặt của nó chứng minh cạnh
    // dependsOn đã chảy tới tận ô nhập, không dừng ở metadata.
    expect(await screen.findByText(/↳ CAPM/)).not.toBeNull();

    // 3,5 + 1,2 × 8 = 13,1% — con số của CAPM, không phải 12% mặc định của chính ô này.
    const o = oNhap(/Suất sinh lợi yêu cầu/) as HTMLInputElement;
    expect(o.value).toBe('13,1');

    // 2.000 × 1,05 ÷ 0,081 = 25.925,93 ₫
    expect(screen.getByTestId('result-text').textContent).toContain('25.925');
  });

  it('khối chuỗi bày thẻ của bước cấp số liệu', async () => {
    manNangCao(specOf('mo-hinh-gordon'));
    const khoi = await screen.findByRole('region', { name: t('chain.title') });

    // Hình vẽ chuỗi đã bỏ 16/09/2026; thứ còn lại — và thứ mang trọn chức năng — là các thẻ bước.
    expect(khoi.textContent).toContain('CAPM');
    expect(khoi.querySelector('#chain-step-capm')).not.toBeNull();
    expect(within(khoi).getByRole('link', { name: t('chain.openStep') })).not.toBeNull();
  });

  it('sửa số ở bước TRƯỚC thì kết quả của công thức đang xem đổi theo', async () => {
    manNangCao(specOf('mo-hinh-gordon'));
    const khoi = await screen.findByRole('region', { name: t('chain.title') });

    // Thẻ CAPM mở sẵn vì nó cấp số liệu trực tiếp cho công thức đang xem.
    const beta = within(khoi).getByRole('textbox', { name: /Hệ số beta/ });
    await userEvent.clear(beta);
    await userEvent.type(beta, '2');

    // 3,5 + 2 × 8 = 19,5% → 2.000 × 1,05 ÷ 0,145 = 14.482,76 ₫
    expect((oNhap(/Suất sinh lợi yêu cầu/) as HTMLInputElement).value).toBe('19,5');
    expect(screen.getByTestId('result-text').textContent).toContain('14.482');
  });

  it('thượng nguồn lỗi thì kết quả là CẢNH BÁO KẾ THỪA, không phải "còn thiếu"', async () => {
    manNangCao(specOf('mo-hinh-gordon'));
    const khoi = await screen.findByRole('region', { name: t('chain.title') });

    // beta −2 kéo chi phí vốn chủ xuống 3,5 − 16 = −12,5% → CAPM không tính được.
    const beta = within(khoi).getByRole('textbox', { name: /Hệ số beta/ });
    await userEvent.clear(beta);
    await userEvent.type(beta, '-2');

    expect(screen.getByTestId('result-text').textContent).toContain(NO_VALUE);
    // Thẻ Kết quả mang mã kế thừa — đọc ở `data-ma-loi`, thẻ lỗi thôi in nhãn mã từ 20/10/2026.
    expect(
      screen.getAllByRole('alert').some((o) => o.getAttribute('data-ma-loi') === 'INHERITED'),
    ).toBe(true);
    // Ô r người dùng KHÔNG hề bỏ trống, nên tuyệt đối không được báo "Còn thiếu".
    expect(screen.queryByText(/Còn thiếu/)).toBeNull();
  });

  it('gõ thẳng vào ô nhận tự động thì ô thành của người dùng và chuỗi chạy tiếp', async () => {
    manNangCao(specOf('mo-hinh-gordon'));
    await screen.findByText(/↳ CAPM/);

    // Không có nút "Ghi đè" riêng — gõ lại đúng số đang hiện (13,1) cũng đủ để ô tự chuyển
    // thành ghi đè, vì ô móc nối luôn gõ được ngay, không bắt bấm nút trước.
    const khoiSoLieu = screen.getByRole('region', { name: t('detail.inputs') });
    const o = within(khoiSoLieu).getByRole('textbox', { name: /Suất sinh lợi yêu cầu/ });
    await userEvent.clear(o);
    await userEvent.type(o, '13,1');
    await userEvent.tab();

    expect(within(khoiSoLieu).getByText(t('input.overridden'))).not.toBeNull();
    expect(within(khoiSoLieu).getByRole('button', { name: t('input.revert') })).not.toBeNull();
    // Ghi đè bằng chính giá trị đang hiện nên kết quả không nhảy lung tung.
    expect(screen.getByTestId('result-text').textContent).toContain('25.925');
  });

  /*
   * Nửa "Bước sau" — thẻ của những công thức DÙNG kết quả của công thức đang xem — đã bỏ khỏi
   * sản phẩm ngày 16/09/2026 (chủ dự án: khối chỉ nên giữ phần sửa được). Ca này đổi sang ghim
   * đúng điều đó, vì bày lại chúng là mở lại lớp câu hỏi "khối này để làm gì".
   */
  it('KHÔNG bày công thức dùng kết quả của công thức đang xem', async () => {
    manNangCao(specOf('mo-hinh-gordon'));
    const khoi = await screen.findByRole('region', { name: t('chain.title') });

    // CAPM cấp số cho Gordon nên có thẻ; Biên an toàn nhận từ Gordon nên không.
    expect(khoi.querySelector('#chain-step-capm')).not.toBeNull();
    expect(khoi.querySelector('#chain-step-bien-an-toan')).toBeNull();
    expect(khoi.textContent).not.toContain('Biên an toàn');
  });
});

/*
 * Bấm/nhả trên biểu đồ ghi giá trị vào ô Số liệu — luồng ĐẦU-CUỐI thật (khác `charts.test.tsx`,
 * nơi kiểm `ChartBody`/`LineChart` cô lập). Ở đây phải đi trọn đường: `LineChart` → `ChartBody` →
 * `FormulaChart` (qua `next/dynamic`, qua `memo`) → `onChartApplyPoint`/`setValue` ở
 * `FormulaDetail.tsx` → ô nhập thật đổi số, kết quả tính lại. KHÔNG cuộn trang — cố ý, xem docblock
 * cạnh `onChartApplyPoint`.
 */
describe('WF-03 — bấm/nhả trên biểu đồ ghi giá trị vào ô Số liệu', () => {
  function gioKhungKhopViewBox() {
    vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: CHART_GEOMETRY.W,
      height: CHART_GEOMETRY.H,
      right: CHART_GEOMETRY.W,
      bottom: CHART_GEOMETRY.H,
      x: 0,
      y: 0,
      toJSON() {
        return this;
      },
    } as DOMRect);
  }

  it('bấm/nhả tại một điểm khác điểm hiện tại: ô "Giá thị trường" đổi số, kết quả tính lại', async () => {
    gioKhungKhopViewBox();

    render(<Man spec={specOf('pe')} />);
    const figure = await screen.findByRole('figure');

    const capture = within(figure).getByTestId('chart-pe-hover-capture');
    const markerX = Number(
      within(figure).getByTestId('chart-marker').querySelector('line')?.getAttribute('x1'),
    );
    if (Number.isNaN(markerX)) {
      throw new Error('Không đọc được dấu "giá trị hiện tại" — kịch bản test đã đổi.');
    }
    // Lệch hẳn khỏi điểm hiện tại để chắc chắn thấy ô đổi số, không phải áp đúng số cũ.
    const target = Math.max(CHART_GEOMETRY.PLOT.x0 + 4, markerX - 60);
    const y = (CHART_GEOMETRY.PLOT.y0 + CHART_GEOMETRY.PLOT.y1) / 2;

    fireEvent.pointerMove(capture, { pointerType: 'mouse', clientX: target, clientY: y });
    fireEvent.pointerUp(capture, { pointerType: 'mouse' });

    const price = oNhap(/Giá thị trường/) as HTMLInputElement;
    expect(price.value).not.toBe('92.000');
    // Kết quả (P/E) phải tính lại theo đúng số vừa ghi — không phải khối Kết quả đứng im.
    expect(screen.getByTestId('result-text').textContent).not.toBe('15,21 lần');
  });

  it('chỉ rê chuột suông rồi rời đi (chưa nhả tay tại điểm nào): ô Số liệu KHÔNG đổi', async () => {
    gioKhungKhopViewBox();
    render(<Man spec={specOf('pe')} />);
    const figure = await screen.findByRole('figure');

    const capture = within(figure).getByTestId('chart-pe-hover-capture');
    const y = (CHART_GEOMETRY.PLOT.y0 + CHART_GEOMETRY.PLOT.y1) / 2;
    fireEvent.pointerMove(capture, {
      pointerType: 'mouse',
      clientX: CHART_GEOMETRY.PLOT.x0 + 20,
      clientY: y,
    });
    fireEvent.pointerLeave(capture, { pointerType: 'mouse' });

    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('92.000');
  });
});

/*
 * ── Lưu phép tính vào tab "Công thức" của màn Danh mục ──────────────────────────────────────
 *
 * Chiều đi thứ hai giữa hai màn. Trước gói này quan hệ chỉ có một chiều: tab Danh mục mở
 * `/cong-thuc/<id>/?ma=<MÃ>`, còn số liệu người dùng vừa nhập ở đây thì đóng trang là mất.
 */
describe('WF-03 — lưu phép tính vào danh mục', () => {
  it('nút có mặt ở mọi công thức, không riêng nhóm gắn với một mã', () => {
    for (const id of ['pe', 'lich-tra-no', 'phi-giao-dich-mua']) {
      cleanup();
      render(<Man spec={specOf(id)} />);
      expect(screen.getByRole('button', { name: t('detail.saveToPortfolio') })).not.toBeNull();
    }
  });

  /*
   * Nút Lưu đã CHUYỂN xuống cuối màn chứ không nhân bản thêm một cái ở hàng nút đầu — hai nút
   * cùng tên khả truy cập là thứ trình đọc màn hình đọc ra hai lần, và cũng làm mọi truy vấn
   * `getByRole` số ít ở file này đỏ vì "found multiple elements".
   */
  it('cả màn chỉ có ĐÚNG MỘT nút Lưu', () => {
    render(<Man spec={specOf('pe')} />);

    expect(screen.getAllByRole('button', { name: t('detail.saveToPortfolio') })).toHaveLength(1);
  });

  /*
   * ── Nút "Thoát" đứng cạnh nút Lưu ─────────────────────────────────────────────────────────
   *
   * Một cú bấm làm HAI việc, và cả hai đều phải xảy ra: bỏ bộ số đang có (kể cả bản nháp trên
   * đĩa, không thì số cũ quay về ở lần mở sau) rồi rời màn. Làm nửa vời là màn hình cãi lại thao
   * tác người dùng vừa làm.
   */
  it('bấm Thoát thì ô nhập về số mặc định VÀ bản nháp bị xoá', async () => {
    render(<Man spec={specOf('pe')} />);

    await userEvent.clear(oNhap(/Giá thị trường/));
    await userEvent.type(oNhap(/Giá thị trường/), '55555');
    fireEvent.blur(oNhap(/Giá thị trường/));
    // Có gõ thì mới có bản nháp để mà xoá — nếu không ca này không chứng minh được gì.
    expect(window.localStorage.getItem(INPUT_DRAFT_KEY)).not.toBeNull();

    await userEvent.click(screen.getByRole('button', { name: t('detail.cancel') }));

    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('92.000');
    expect(window.localStorage.getItem(INPUT_DRAFT_KEY) ?? '').not.toContain('55555');
  });

  /*
   * ── Nạp mẫu cho công thức mà mã không cấp được số nào ──────────────────────────────────────
   *
   * Chủ dự án báo ở "Trả góp gốc đều": bấm Nạp xong không ô nào đổi, mà nút vẫn đổi thành "Đã nạp
   * FPT" và dòng nguồn Finbox vẫn hiện. Đo trên toàn Registry lúc sửa: 34 công thức được điền ô,
   * 35 công thức được nạp chuỗi 248 phiên, 41 công thức còn lại không nhận được gì.
   */
  /*
   * Nút "Nạp mẫu" ẩn hẳn ở 38 công thức mà nạp mã không đổi được gì — mời người dùng bấm vào một
   * thứ không làm gì rồi từ chối họ sau đó là bắt họ trả một cú bấm để nhận một lời "không".
   */
  it('công thức nạp mã không đổi gì thì KHÔNG có nút "Nạp mẫu"', () => {
    render(<Man spec={specOf('tra-gop-goc-deu')} />);

    expect(screen.queryByRole('button', { name: t('detail.loadPreset') })).toBeNull();
    // Lối vào khác vẫn còn, màn không hụt chỗ để bắt đầu.
    expect(screen.getByRole('button', { name: t('detail.jumpToExample') })).not.toBeNull();
  });

  it('công thức ĂN CHUỖI GIÁ thì vẫn có nút — nạp mẫu là cách duy nhất để nó ra số', () => {
    render(<Man spec={specOf('rsi-wilder')} />);

    expect(screen.getByRole('button', { name: t('detail.loadPreset') })).not.toBeNull();
  });

  /*
   * ── Màn không nạp mã được thì KHÔNG nói một chữ nào về mã ──────────────────────────────────
   *
   * Chủ dự án báo hai lần cho cùng một gốc. Lần đầu ở "Cỡ vị thế phái sinh theo % rủi ro": màn
   * không có nút "Nạp mẫu" nhưng thanh mã ngay dưới lại mời "Đổi mã". Bản vá đầu chỉ gỡ nút "Đổi
   * mã" và giữ thanh mã làm lối gỡ cho dải vàng — chủ dự án bác luôn, và bác đúng: một màn không
   * dùng được mã thì không có lý do gì để NÓI về mã, nên chính dải vàng mới là thứ đáng bỏ chứ
   * không phải thứ đáng dựng thêm giao diện để phục vụ.
   *
   * Ca này thay ca cũ ("mã dính sang công thức không dùng số liệu mã: nói thẳng"), vốn ghim đúng
   * hành vi vừa bị bác.
   */
  it('mã dính sang màn không nạp mã được: không dải, không thanh mã, không nút nào', async () => {
    // Dấu lượt xem là của chính màn này: mã phải thật sự được nạp lại thì ca mới có gì để gác.
    seedActiveTicker('tra-gop-goc-deu');

    render(<Man spec={specOf('tra-gop-goc-deu')} />);
    // Chờ đúng thứ effect nạp lại mã chạy xong mới soi — ô nhập giữ nguyên số mặc định của ví dụ.
    await screen.findByRole('region', { name: t('detail.inputs') });
    // Mã còn nguyên trong kho, tức màn im lặng là vì nó KHÔNG dựng, chứ không phải vì mã đã bị xoá.
    expect(window.sessionStorage.getItem(ACTIVE_TICKER_KEY)).not.toBeNull();

    expect(screen.queryByText(new RegExp(t('detail.presetNoData')))).toBeNull();
    expect(thanhMa()).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(t('detail.tickerChange')) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(t('detail.tickerClear')) })).toBeNull();
    // Và vẫn không được khoe "đã nạp" — không một giá trị nào đổi.
    expect(screen.queryByRole('button', { name: /Đổi mã/ })).toBeNull();
  });

  /*
   * ĐẢO ngày 13/10/2026. Ca cũ ở đây tên là "mã không mất: mở tiếp màn có nạp mã được thì vẫn tự
   * nạp, thanh mã đủ hai nút", và nó ghim đúng hành vi chủ dự án vừa báo là lỗi nghiêm trọng: mã ở
   * lại trong kho phiên rồi tự hiện lên ở công thức mở sau, kể cả khi màn trước đó không hề nói
   * gì về mã. Một mã vô hình đi theo người dùng là dạng tệ nhất của lỗi ấy — họ không thấy nó ở
   * đâu để mà bỏ.
   *
   * Giữ ca này ở đúng chỗ cũ, với khẳng định ngược lại, để ai định nối lại đường "mã theo sang
   * công thức khác" thì gặp nó trước. Luật mới nằm ở `formula-visit.ts`.
   */
  it('mã ẩn ở màn không nạp mã được KHÔNG theo sang công thức mở sau', async () => {
    seedActiveTicker('tra-gop-goc-deu');

    render(<Man spec={specOf('tra-gop-goc-deu')} />);
    await screen.findByRole('region', { name: t('detail.inputs') });
    cleanup();

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('region', { name: t('detail.inputs') });

    expect(screen.getByRole('button', { name: t('detail.loadPreset') })).not.toBeNull();
    expect(screen.queryByRole('button', { name: /Đổi mã/ })).toBeNull();
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('92.000');
    expect(window.sessionStorage.getItem(ACTIVE_TICKER_KEY)).toBeNull();
  });

  /*
   * Đối chứng, và là lý do cửa `presetHelps` KHÔNG được thay bằng "luôn ẩn dải vàng".
   *
   * Ca thật: công thức nạp mã được (nên có nút, có thanh mã), nhưng CHÍNH mã đang chọn không cấp
   * được ô nào. `finbox/map.ts` đối chiếu thị giá và số liệu cơ bản độc lập nhau, nên một mã có
   * thể qua phần báo cáo mà vẫn thiếu giá — khi đó 8 công thức tụt hẳn về 0 ô (xem `priceFields`
   * ở `live-preset.ts`). `phi-giao-dich-ban` là một trong 8: ô duy nhất mã điền được là "Giá bán".
   */
  it('công thức nạp mã ĐƯỢC nhưng mã thiếu giá: dải vàng vẫn phải nói ra', async () => {
    feed.snapshots.mockResolvedValue(new Map([['FPT', { ...FPT_SNAPSHOT, priceVnd: null }]]));
    window.history.replaceState({}, '', '/cong-thuc/phi-giao-dich-ban/?ma=FPT');

    render(<Man spec={specOf('phi-giao-dich-ban')} />);

    expect(await screen.findByText(new RegExp(t('detail.presetNoData')))).not.toBeNull();
    expect(
      screen.getByRole('button', { name: new RegExp(t('detail.tickerClear')) }),
    ).not.toBeNull();
  });

  /*
   * Sheet 196 (15/12/2026, chủ dự án chọn hướng 23/12/2026): mở công thức từ Danh mục (`?ma=`) cho một
   * mã đang nắm giữ thì Khối lượng và Giá mua là số của dòng ấy, không phải số mặc định của ví dụ, và
   * hai ô ấy không bị khoá "dữ liệu mẫu".
   */
  it('mở từ Danh mục một mã đang giữ: Khối lượng và Giá mua là số của Danh mục', async () => {
    window.localStorage.setItem(
      PORTFOLIO_KEY,
      JSON.stringify([{ code: 'FPT', quantity: 2_500, costPrice: 81_000, buyDate: '2026-01-02' }]),
    );
    feed.snapshots.mockResolvedValue(new Map([['FPT', FPT_SNAPSHOT]]));
    window.history.replaceState({}, '', '/cong-thuc/loi-nhuan-rong/?ma=FPT');

    render(<Man spec={specOf('loi-nhuan-rong')} />);

    await waitFor(() => {
      expect((oNhap(/Khối lượng/) as HTMLInputElement).value).toBe('2.500');
    });
    expect((oNhap(/Giá mua/) as HTMLInputElement).value).toBe('81.000');
    expect((oNhap(/Khối lượng/) as HTMLInputElement).disabled).toBe(false);
    expect((oNhap(/Giá mua/) as HTMLInputElement).disabled).toBe(false);
    expect((oNhap(/Thời gian nắm giữ/) as HTMLInputElement).disabled).toBe(false);
  });

  /*
   * Sheet 197 (16/12/2026; chủ dự án chọn phạm vi 23/12/2026): hình vẽ `r_d`, nhãn ô từng ghi "(rd)".
   * Nay ô nhập và Bảng biến vẽ d thành chỉ số dưới; tên truy cập vẫn đọc "(rd)".
   */
  it('nhãn ô và Bảng biến vẽ chỉ số dưới của ký hiệu như hình', () => {
    render(<Man spec={specOf('wacc')} />);

    const o = oNhap(/Chi phí nợ vay \(rd\)/);
    const nhan = document.querySelector(`label[for="${o.id}"]`);
    expect(nhan?.querySelector('sub')?.textContent).toBe('d');
    expect(nhan?.textContent).toBe('Chi phí nợ vay (rd)');

    const hang = screen.getByRole('rowheader', { name: 'Chi phí nợ vay (rd)' });
    expect(hang.querySelector('sub')?.textContent).toBe('d');
  });

  it('mẫu điền TRỌN thì vẫn nạp như cũ, không có câu báo nào', async () => {
    render(<Man spec={specOf('pe')} />);

    await napMa();

    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).not.toBe('92.000');
    expect(screen.queryByText(new RegExp(t('detail.presetNoData')))).toBeNull();
    /*
     * `pe` điền cả hai ô nên KHÔNG ô nào bị khoá.
     *
     * Soi TRONG khối Số liệu chứ không cả màn: 'dữ liệu mẫu' là một cụm chữ đời thường, và màn
     * này còn cả sheet Nạp mẫu lẫn khối Ví dụ minh hoạ nói quanh chủ đề ấy. Giới hạn phạm vi cho
     * đúng thứ ca này khẳng định — dòng phụ dưới các ô nhập.
     */
    const khoiSo = screen.getByRole('region', { name: t('detail.inputs') });
    expect(within(khoiSo).queryByText(new RegExp(t('input.sampleData')))).toBeNull();
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).readOnly).toBe(false);
  });

  /*
   * ── Nạp mẫu điền được MỘT PHẦN ─────────────────────────────────────────────────────────────
   *
   * Khe hở mà gói này bịt, và nó nguy hiểm hơn ca "không cấp được gì" ở trên vì màn KHÔNG im lặng
   * mà còn bày ra một con số: ô nhập khởi tạo bằng `defaultInputs(spec)` rồi `applyPreset()` trộn
   * preset đè lên, nên ô mã không cấp được vẫn giữ số mặc định của ví dụ. Kết quả là lợi nhuận
   * thật của mã chia một mẫu số bịa — trông hoàn toàn hợp lệ.
   *
   * `gia-muc-tieu` là ca thật: bộ mẫu điền được `eps` từ báo cáo, nhưng `targetPe` là một LỰA CHỌN
   * của người dùng — không báo cáo tài chính nào có sẵn P/E mục tiêu.
   */
  it('mẫu điền MỘT PHẦN: ô mã cấp được thì mở, ô mã không cấp được thì khoá', async () => {
    render(<Man spec={specOf('gia-muc-tieu')} />);

    await napMa();

    /*
     * Ô mã KHÔNG cấp được số thì KHOÁ, và khoá bằng `disabled` chứ KHÔNG phải `readOnly`.
     *
     * Chủ dự án báo đúng triệu chứng của bản trước: *"bên trên không thể nhập liệu thì … không cho
     * bấm vào được ô đó mà hiện tại vẫn đang cho bấm vào được"*. `readOnly` vẫn nhận con trỏ nháy —
     * mời gõ rồi nuốt mọi phím. Ô khoá theo CHẾ ĐỘ (FR-09) thì vẫn `readOnly`, và đó là khác biệt
     * có lý do: ở đó người dùng mở được ngay tại chỗ, nên ô phải còn tới được bằng bàn phím để đọc
     * lời chỉ đường.
     */
    expect((oNhap(/P\/E mục tiêu/) as HTMLInputElement).disabled).toBe(true);
    expect((oNhap(/P\/E mục tiêu/) as HTMLInputElement).readOnly).toBe(false);
    // Soi TRONG khối Số liệu — 'dữ liệu mẫu' là cụm chữ đời thường, mà màn còn sheet Nạp mẫu và
    // khối Ví dụ minh hoạ nói quanh chủ đề ấy.
    const khoiSoLieu = screen.getByRole('region', { name: t('detail.inputs') });
    expect(within(khoiSoLieu).getAllByText(new RegExp(t('input.sampleData')))).toHaveLength(1);

    // Ô mã CÓ cấp số thì MỞ — đúng nửa còn lại của luật: "ô nào điền được thì cho phép điền".
    expect((oNhap(/EPS/) as HTMLInputElement).disabled).toBe(false);

    // Và KHÔNG phải câu "không dùng số liệu của mã" — mã có cấp được số, chỉ là chưa đủ.
    expect(screen.queryByText(new RegExp(t('detail.presetNoData')))).toBeNull();
  });

  /*
   * Sheet 195 (14/12/2026, chủ dự án chọn hướng 23/12/2026): công thức chuỗi giá. Mã chỉ cấp chuỗi;
   * "Số phiên gộp" là tham số người dùng chọn. Trước đây hạ nó xuống 5 rồi chọn mã thì ô quay về 20,
   * bị khoá "dữ liệu mẫu", và màn báo không đủ phiên (mã Finbox chỉ có mười phiên).
   */
  it('công thức chuỗi giá: nạp mã giữ nguyên ô tham số và không khoá', async () => {
    render(<Man spec={specOf('vwap')} />);
    const o = oNhap(/Số phiên gộp/) as HTMLInputElement;
    await userEvent.clear(o);
    await userEvent.type(o, '5');
    await userEvent.tab();

    await napMa();

    const sau = oNhap(/Số phiên gộp/) as HTMLInputElement;
    expect(sau.value).toBe('5');
    expect(sau.disabled).toBe(false);
    const khoiSoLieu = screen.getByRole('region', { name: t('detail.inputs') });
    // Đúng nguyên chữ của dòng phụ, không bắt nhầm nút "Sử dụng dữ liệu mẫu" cùng khối.
    expect(within(khoiSoLieu).queryByText(t('input.sampleData'))).toBeNull();
  });

  /*
   * Đối chứng của ca trên, và là lý do `presetGaps` lọc theo `shown` chứ không theo `spec.variables`.
   *
   * `eps-co-ban` có ba biến, bộ mẫu điền hai; ô thứ ba (`preferredDividend`) khai `level: 'advanced'`
   * nên chế độ Cơ bản ẩn hẳn nó (FR-09). Kể tên một ô người dùng không nhìn thấy thì câu báo thành
   * lời trách vô cớ về thứ họ không sửa được — mà tệ hơn, nó bảo họ "sửa lại trước khi tin kết quả"
   * trong khi trên màn chẳng có gì để sửa.
   */
  it('chế độ Cơ bản: không kể tên ô đang bị ẩn', async () => {
    render(<Man spec={specOf('eps-co-ban')} />);

    await napMa();

    const dai = screen
      .getAllByRole('status')
      .map((el) => el.textContent ?? '')
      .join(' | ');

    expect(dai).not.toContain(t('input.sampleData'));
    expect(dai).not.toContain('Cổ tức ưu đãi');
  });

  /*
   * Dòng phụ của màn nạp mã là CHỮ, không phải ký hiệu — và ô khoá gọi tên CON SỐ, không nói về mã.
   *
   * Chủ dự án nhìn `↳ VHM` rồi hỏi *'ký hiệu này nghĩa là gì? ký hiệu có thể nhập liệu hả?'*.
   * Mũi tên đọc được ở chuỗi công thức FR-15 (khối chuỗi ngay trên đã vẽ ra ai cấp cho ai),
   * còn ở đây thì không có gì giải thích nó.
   *
   * Câu của ô khoá rồi đổi thêm hai lần nữa — 'không phải số của FPT' → **'dữ liệu mẫu'** — và
   * lần thứ hai kéo theo cả vế bên kia: chủ dự án đọc 'số của FPT' đứng cạnh 'dữ liệu mẫu' rồi
   * hỏi *"nếu là dữ liệu của mã thì phải ghi là 'dữ liệu của …' chứ? cứ ghi là 'số của …' nghĩa
   * là gì. ko hiểu"*. Nên ca này ghim BA điều:
   *
   *   · cả hai câu có mặt, đúng một ô mỗi loại;
   *   · **chung một danh từ** — đây là cửa chặn thật sự, vì hai vế nằm ở hai chỗ khác nhau trong
   *     mã nguồn nên rất dễ đổi một vế mà quên vế kia (đã sập đúng một lần);
   *   · tên mã **không** được ghép vào câu của ô khoá — đó là bản bị chê ở đời thứ hai.
   *
   * Ca này cũng là cửa chặn cho `↳` quay lại: `resolveInputState()` vẫn dựng `↳ <nguồn>` làm
   * MẶC ĐỊNH cho chuỗi FR-15, nên quên truyền `derivedNote` là mũi tên hiện lại ở đây.
   */
  it('dòng phụ nói thành chữ: ô mở là "dữ liệu của <mã>", ô khoá là "dữ liệu mẫu"', async () => {
    render(<Man spec={specOf('gia-muc-tieu')} />);

    const ma = await napMa();

    const khoi = screen.getByRole('region', { name: t('detail.inputs') });
    // Đúng một ô mỗi loại: `eps` điền được, `targetPe` thì không.
    expect(within(khoi).getAllByText(`${t('input.fromTicker')} ${ma}`)).toHaveLength(1);
    expect(within(khoi).getAllByText(t('input.sampleData'))).toHaveLength(1);

    /*
     * Hai câu phải mở đầu bằng CÙNG MỘT DANH TỪ, khác nhau đúng ở vế sau ('của <mã>' ↔ 'mẫu').
     *
     * Đây là cửa chặn thật sự của ca này. Hai vế nằm ở hai khoá i18n khác nhau, nên đổi một vế mà
     * quên vế kia là chuyện ĐÃ xảy ra một lần; mà triệu chứng — 'số của FPT' đứng cạnh 'dữ liệu
     * mẫu' — thì chỉ người đọc mới thấy, không ca nào khác bắt được.
     */
    const DANH_TU = 'dữ liệu';
    expect(t('input.fromTicker').startsWith(DANH_TU)).toBe(true);
    expect(t('input.sampleData').startsWith(DANH_TU)).toBe(true);

    // Câu của ô khoá đứng MỘT MÌNH — không tên mã, không phủ định.
    expect(within(khoi).queryByText(new RegExp(`${t('input.sampleData')}.*${ma}`))).toBeNull();
    // Và KHÔNG còn ký hiệu nào phải đoán.
    expect(within(khoi).queryAllByText(/^↳ /)).toHaveLength(0);
  });

  /*
   * ── Ô "Giá mua" mang GIÁ DỰNG thì không được đeo nhãn của mã ───────────────────────────────
   *
   * Chủ dự án bắt được ca này trên màn `loi-nhuan-rong`: nạp VIC thì ô "Giá mua" hiện 318.750 ₫ kèm
   * dấu "↳ VIC", trong khi thị giá thật của VIC là 243.500 ₫. `makeBars()` neo chuỗi ở phiên CUỐI
   * nên `bars[0].close` là phiên PRNG — màn đang khẳng định một mức giá VIC chưa từng có.
   *
   * Ô vẫn giữ số (bộ mẫu bày ra tình huống "mua đầu kỳ, bán phiên gần nhất"), chỉ mất nhãn và bị
   * dải cảnh báo gọi tên cùng những ô mặc định.
   */
  /*
   * Đổi 09/11/2026. Ca cũ tên "chân giá vào của bộ mẫu: giữ số nhưng KHÔNG đeo nhãn của mã", nạp
   * một mã mẫu mà `bars[0]` là phiên PRNG (`synthetic`, xem `presetRealKeys()`). "Nạp mẫu" không còn
   * bày bộ mẫu, nên màn này chỉ còn nhận mã thật: chân giá vào là phiên cũ nhất trong mười phiên
   * thật của Finbox (KHÔNG `synthetic`, xem docblock `presetFromSnapshot()`), và nó được đeo nhãn
   * của mã như ô "Giá bán". Luật bỏ nhãn cho giá dựng vẫn ở tầng Data, kiểm ở `preset-inputs`.
   */
  /*
   * 08/12/2026, chủ dự án: gõ số vào một ô rồi nạp mã, ô mã không cấp được vẫn giữ số đã gõ mà
   * đeo dòng phụ "dữ liệu mẫu" — _"vô lý"_. Ô khoá phải về số mặc định, đúng như dòng phụ nói.
   */
  it('nạp mã: ô mã không cấp được về số mặc định, không giữ số tự gõ', async () => {
    const spec = specOf('gia-muc-tieu');
    const bien = spec.variables.find((v) => v.key !== 'eps');
    if (bien === undefined) throw new Error('thiếu ô thứ hai');
    render(<Man spec={spec} />);

    const ten = new RegExp(bien.label.vi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    fireEvent.change(oNhap(ten), { target: { value: '99' } });
    fireEvent.blur(oNhap(ten));
    expect((oNhap(ten) as HTMLInputElement).value).toBe('99');

    await napMa();

    expect((oNhap(ten) as HTMLInputElement).value).toBe(formatNumber(bien.defaultValue));
  });

  it('nạp mã trên lợi nhuận ròng: Khối lượng và Thời gian nắm giữ tự gõ về lại số mặc định', async () => {
    const spec = specOf('loi-nhuan-rong');
    render(<Man spec={spec} />);
    for (const ten of [/Khối lượng/, /Thời gian nắm giữ/]) {
      fireEvent.change(oNhap(ten), { target: { value: '77' } });
      fireEvent.blur(oNhap(ten));
      expect((oNhap(ten) as HTMLInputElement).value).toBe('77');
    }

    await napMa();

    for (const [ten, khoa] of [
      [/Khối lượng/, 'quantity'],
      [/Thời gian nắm giữ/, 'months'],
    ] as const) {
      const bien = spec.variables.find((v) => v.key === khoa);
      if (bien === undefined) throw new Error(`thiếu ô ${khoa}`);
      expect((oNhap(ten) as HTMLInputElement).value).toBe(formatNumber(bien.defaultValue));
    }
  });

  it('chân giá vào của mã thật: phiên cũ nhất là số thật nên đeo nhãn của mã', async () => {
    render(<Man spec={specOf('loi-nhuan-rong')} />);

    await napMa();

    // Hai ô mang nhãn "dữ liệu của <mã>": "Giá mua" (phiên cũ nhất) và "Giá bán" (thị giá).
    const khoiSo = screen.getByRole('region', { name: t('detail.inputs') });
    expect(within(khoiSo).getAllByText(new RegExp(`^${t('input.fromTicker')} `))).toHaveLength(2);

    expect((oNhap(/Giá mua/) as HTMLInputElement).disabled).toBe(false);
    expect((oNhap(/Giá bán/) as HTMLInputElement).disabled).toBe(false);
    // Ô mã không cấp được số thì vẫn khoá.
    expect((oNhap(/Khối lượng/) as HTMLInputElement).disabled).toBe(true);
  });

  /*
   * ── Dải văn "điền được N/M ô" đã BỎ HẲN, và ca này là cửa chặn để nó không quay lại ─────────
   *
   * Chủ dự án bỏ nó vì tốn không gian mà đặt thông tin sai chỗ: kể tên vài ô rồi để người dùng tự
   * dò xuống dưới xem ô nào là ô nào. Lời giải thích nay nằm trên chính cái ô nó nói tới, và ô ấy
   * khoá lại luôn — ca ngay trên đã kiểm phần đó.
   *
   * Ở đây kiểm phần NGƯỢC LẠI: khối Số liệu không được mọc thêm một dải chữ nào. `loi-nhuan-rong`
   * là ca nặng nhất (3 trên 4 ô bị khoá), nên nếu chỗ nào còn sót một câu tổng kết thì nó lộ ở đây.
   */
  it('khối Số liệu KHÔNG còn dải văn nào — lời giải thích nằm trên chính ô bị khoá', async () => {
    render(<Man spec={specOf('loi-nhuan-rong')} />);

    await napMa();

    const khoi = screen.getByRole('region', { name: t('detail.inputs') });
    expect(within(khoi).queryAllByRole('status')).toHaveLength(0);

    // Nhưng ô bị khoá thì vẫn nói được lý do, ngay tại chỗ.
    expect(within(khoi).getAllByText(new RegExp(t('input.sampleData'))).length).toBeGreaterThan(0);
  });

  it('gõ đè lên ô đang mang số của mã thì ô đó thôi là số của mã', async () => {
    render(<Man spec={specOf('pe')} />);

    await napMa();
    const khoiGo = screen.getByRole('region', { name: t('detail.inputs') });
    expect(within(khoiGo).getAllByText(new RegExp(`^${t('input.fromTicker')} `))).toHaveLength(2);

    const o = oNhap(/Giá thị trường/) as HTMLInputElement;
    await userEvent.clear(o);
    await userEvent.type(o, '50000');

    // Ô vừa gõ mất dấu nguồn; ô kia giữ nguyên. Không gỡ thì màn nói dối về gốc con số ấy.
    expect(within(khoiGo).getAllByText(new RegExp(`^${t('input.fromTicker')} `))).toHaveLength(1);
  });

  it('bấm Huỷ thì rời màn, về đúng chỗ nút "Quay lại" đầu màn trỏ tới', async () => {
    render(<Man spec={specOf('pe')} />);

    await userEvent.click(screen.getByRole('button', { name: t('detail.cancel') }));

    // Chưa nhớ màn gốc nào thì cả hai cùng rơi về đường dự phòng của `useBackTarget()`.
    expect(router.push).toHaveBeenCalledWith(ROUTES.formulas);
  });

  it('lưu xong thì phép tính nằm trong localStorage kèm bộ số đang nhập', async () => {
    render(<Man spec={specOf('pe')} />);

    await userEvent.click(screen.getByRole('button', { name: t('detail.saveToPortfolio') }));
    await userEvent.click(screen.getByRole('button', { name: t('save.submit') }));

    const saved = parseSavedCalcs(window.localStorage.getItem(SAVED_CALCS_KEY));
    expect(saved).toHaveLength(1);
    expect(saved[0]?.formulaId).toBe('pe');
    expect(saved[0]?.name.trim()).not.toBe('');
    // Bộ số mặc định của P/E: giá 92.000 ₫, và kết quả cất đi phải khớp con số đang hiện.
    expect(saved[0]?.inputs.price).toBe(92_000);
    expect(saved[0]?.resultValue).toBeCloseTo(15.2066, 3);
    expect(screen.getByTestId('result-text').textContent).toBe('15,21 lần');
  });

  /*
   * Lỗi chủ dự án báo 15/09/2026: *"vừa tạo một công thức và lưu lại thì không thấy chuyển sang
   * phần Danh mục"*. Sheet cũ chỉ đổi sang câu "Đã lưu" và đứng yên, còn link của nó trỏ vào một
   * tab đã bỏ. Ca này ghim cả hai vế: có chuyển trang, và chuyển tới ĐÚNG khối — neo lấy từ
   * `savedCalcsPath()` chứ không gõ lại chuỗi, để hai màn không lệch nhau một chữ.
   */
  it('lưu xong thì chuyển thẳng sang khối Phép tính đã lưu của màn Danh mục', async () => {
    render(<Man spec={specOf('pe')} />);

    await userEvent.click(screen.getByRole('button', { name: t('detail.saveToPortfolio') }));
    await userEvent.click(screen.getByRole('button', { name: t('save.submit') }));

    expect(router.push).toHaveBeenCalledWith(savedCalcsPath());
    expect(savedCalcsPath()).toBe(`${ROUTES.portfolio}#phep-tinh-da-luu`);
  });

  /*
   * Chiều ngược lại cũng quan trọng ngang: ghi hỏng mà vẫn đi là đưa người dùng sang Danh mục tìm
   * một mục không tồn tại, và họ không bao giờ đọc được câu lỗi của sheet.
   */
  it('trình duyệt chặn bộ nhớ thì KHÔNG chuyển trang, sheet ở lại báo lỗi', async () => {
    render(<Man spec={specOf('pe')} />);

    await userEvent.click(screen.getByRole('button', { name: t('detail.saveToPortfolio') }));

    const chan = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });
    try {
      await userEvent.click(screen.getByRole('button', { name: t('save.submit') }));
    } finally {
      chan.mockRestore();
    }

    expect(router.push).not.toHaveBeenCalledWith(savedCalcsPath());
    expect(screen.getByRole('alert').textContent).toBe(t('save.failed'));
  });

  it('`?luu=` nạp lại đúng bộ số đã lưu và nói rõ ngày lưu', async () => {
    const savedAt = new Date(2026, 7, 25, 10, 0, 0).getTime();
    window.localStorage.setItem(
      SAVED_CALCS_KEY,
      JSON.stringify([
        {
          id: 'pe-1',
          formulaId: 'pe',
          name: 'Phép tính của tôi',
          inputs: { price: 50_000, eps: 5_000 },
          resultValue: 10,
          resultUnit: 'lần',
          savedAt,
          needsSeries: false,
        },
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?luu=pe-1');

    render(<Man spec={specOf('pe')} />);

    expect(await screen.findByText(/Phép tính của tôi/)).not.toBeNull();
    expect(screen.getByText(/25\/08\/2026/)).not.toBeNull();
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('50.000');
    expect(screen.getByTestId('result-text').textContent).toBe('10 lần');
  });

  /*
   * Lỗi báo 08/12/2026: nút Chia sẻ của XIRR cho link `/cong-thuc/xirr/` trơ trọi, người nhận thấy
   * bảng trống. Bảng dòng tiền là toàn bộ đầu vào của XIRR nên phải đi theo link (`?dt=`).
   */
  it('Chia sẻ XIRR mang bảng dòng tiền, và mở link đó dựng lại đúng bảng', async () => {
    window.history.replaceState(
      {},
      '',
      '/cong-thuc/xirr/?dt=2025-01-01_-10000000~2026-01-01_11000000',
    );
    const { unmount } = render(<Man spec={specOf('xirr')} />);
    expect(await screen.findByDisplayValue('01/01/2025')).not.toBeNull();
    expect(screen.getByTestId('result-text').textContent).toBe('10 %/năm');

    await userEvent.click(screen.getByRole('button', { name: t('detail.shareLink') }));
    const link = await navigator.clipboard.readText();
    expect(new URL(link).searchParams.get('dt')).toBe('2025-01-01_-10000000~2026-01-01_11000000');
    unmount();
  });

  /*
   * Lỗi báo 09/12/2026: dòng tiền XIRR không được lưu khi tải lại trang. XIRR không có ô nhập nên
   * bản nháp `ffb.draft.v1` rỗng; bảng có kho riêng (`ffb.cashflows.v1`).
   */
  it('XIRR giữ bảng dòng tiền qua F5, và vào lại từ màn khác thì về bảng trống', async () => {
    window.history.replaceState(
      {},
      '',
      '/cong-thuc/xirr/?dt=2025-01-01_-10000000~2026-01-01_11000000',
    );
    const lan1 = render(<Man spec={specOf('xirr')} />);
    expect(await screen.findByDisplayValue('01/01/2025')).not.toBeNull();
    lan1.unmount();

    // F5: URL không còn ?dt=, dấu lượt xem còn nguyên.
    window.history.replaceState({}, '', '/cong-thuc/xirr/');
    const lan2 = render(<Man spec={specOf('xirr')} />);
    expect(await screen.findByDisplayValue('01/01/2025')).not.toBeNull();
    expect(screen.getByTestId('result-text').textContent).toBe('10 %/năm');
    lan2.unmount();

    // Ghé màn khác rồi vào lại: một lượt mới, bảng về hai dòng trống.
    sangManKhac();
    render(<Man spec={specOf('xirr')} />);
    expect(screen.queryByDisplayValue('01/01/2025')).toBeNull();
  });

  it('Chia sẻ XIRR khi bảng còn trống thì link không mang ?dt=', async () => {
    window.history.replaceState({}, '', '/cong-thuc/xirr/');
    render(<Man spec={specOf('xirr')} />);
    await userEvent.click(screen.getByRole('button', { name: t('detail.shareLink') }));
    const link = await navigator.clipboard.readText();
    expect(new URL(link).searchParams.has('dt')).toBe(false);
  });

  /*
   * Lỗi báo 25/11/2026: lưu XIRR với hai dòng tiền, Danh mục vẫn in kết quả, mà mở lại thì bảng dòng
   * tiền trống và màn báo "Cần tối thiểu 2 dòng tiền". XIRR khai `variables: []`, số của nó nằm cả
   * trong bảng, và kho chỉ cất `inputs`. Ca này đi cả hai chiều: mở lại dựng đúng bảng và đúng kết
   * quả, rồi lưu lần nữa thì bảng nằm trong kho.
   */
  it('`?luu=` của XIRR dựng lại bảng dòng tiền, và lưu lại thì bảng vẫn đi theo', async () => {
    const savedAt = new Date(2026, 10, 25, 10, 0, 0).getTime();
    const dongTien = [
      { date: '2025-01-01', amount: -10_000_000 },
      { date: '2026-01-01', amount: 11_000_000 },
    ];
    window.localStorage.setItem(
      SAVED_CALCS_KEY,
      JSON.stringify([
        {
          id: 'xirr-1',
          formulaId: 'xirr',
          name: 'XIRR của tôi',
          inputs: {},
          resultValue: 0.1,
          resultUnit: '%',
          savedAt,
          needsSeries: false,
          cashflows: dongTien,
        },
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/xirr/?luu=xirr-1');

    render(<Man spec={specOf('xirr')} />);

    expect(await screen.findByText(/XIRR của tôi/)).not.toBeNull();
    expect(await screen.findByDisplayValue('01/01/2025')).not.toBeNull();
    expect(screen.getByDisplayValue('01/01/2026')).not.toBeNull();
    expect(screen.getByTestId('result-text').textContent).toBe('10 %/năm');

    await userEvent.click(screen.getByRole('button', { name: t('detail.saveToPortfolio') }));
    await userEvent.click(screen.getByRole('button', { name: t('save.submit') }));

    const saved = parseSavedCalcs(window.localStorage.getItem(SAVED_CALCS_KEY));
    const moiNhat = saved.find((item) => item.id !== 'xirr-1');
    expect(moiNhat?.formulaId).toBe('xirr');
    expect(moiNhat?.cashflows).toEqual(dongTien);
  });

  /*
   * 25/11/2026, chủ dự án: đã nạp mã ("Nạp mẫu") hoặc dùng dữ liệu mẫu là đủ điều kiện lưu, kể cả khi
   * đã sửa bảng đến mức kết quả lỗi; và lưu đúng bảng đã sửa. Không nạp gì thì kết quả lỗi vẫn khoá Lưu.
   */
  describe('lưu khi kết quả lỗi sau khi đã nạp mã', () => {
    function seedXirr(code: string | undefined): void {
      window.localStorage.setItem(
        SAVED_CALCS_KEY,
        JSON.stringify([
          {
            id: 'xirr-1',
            formulaId: 'xirr',
            name: 'XIRR dở',
            ...(code === undefined ? {} : { code }),
            inputs: {},
            resultValue: null,
            resultUnit: '%',
            savedAt: new Date(2026, 10, 25, 10, 0, 0).getTime(),
            needsSeries: false,
            cashflows: [
              { date: '2026-11-11', amount: -100_000_000 },
              { date: '2026-11-25', amount: null },
            ],
          },
        ]),
      );
      window.history.replaceState({}, '', '/cong-thuc/xirr/?luu=xirr-1');
    }

    it('có mã: lưu được, bản lưu mang đúng bảng dở và kết quả null', async () => {
      seedXirr('ABT');
      render(<Man spec={specOf('xirr')} />);
      expect(await screen.findByDisplayValue('11/11/2026')).not.toBeNull();
      expect(screen.getByDisplayValue('25/11/2026')).not.toBeNull();

      await userEvent.click(screen.getByRole('button', { name: t('detail.saveToPortfolio') }));
      const nut = screen.getByRole('button', { name: t('save.submit') }) as HTMLButtonElement;
      expect(nut.disabled).toBe(false);
      await userEvent.click(nut);

      const moiNhat = parseSavedCalcs(window.localStorage.getItem(SAVED_CALCS_KEY)).find(
        (item) => item.id !== 'xirr-1',
      );
      expect(moiNhat?.resultValue).toBeNull();
      expect(moiNhat?.code).toBe('ABT');
      expect(moiNhat?.cashflows).toEqual([
        { date: '2026-11-11', amount: -100_000_000 },
        { date: '2026-11-25', amount: null },
      ]);
    });

    /*
     * 07/12/2026: XIRR không có ô nhập nào, số liệu là bảng dòng tiền. Bảng người dùng đã điền dở thì
     * lưu được (bản lưu cất kết quả null, bảng nguyên vẹn); bảng còn TRỐNG thì kết quả lỗi vẫn khoá Lưu.
     */
    it('không nạp mã nhưng đã điền dở bảng dòng tiền: vẫn lưu được', async () => {
      seedXirr(undefined);
      render(<Man spec={specOf('xirr')} />);
      expect(await screen.findByDisplayValue('11/11/2026')).not.toBeNull();

      await userEvent.click(screen.getByRole('button', { name: t('detail.saveToPortfolio') }));
      const nut = screen.getByRole('button', { name: t('save.submit') }) as HTMLButtonElement;
      expect(nut.disabled).toBe(false);
      await userEvent.click(nut);

      const moiNhat = parseSavedCalcs(window.localStorage.getItem(SAVED_CALCS_KEY)).find(
        (item) => item.id !== 'xirr-1',
      );
      expect(moiNhat?.resultValue).toBeNull();
      expect(moiNhat?.cashflows).toEqual([
        { date: '2026-11-11', amount: -100_000_000 },
        { date: '2026-11-25', amount: null },
      ]);
    });

    /*
     * Lỗi tester 10/12/2026 (dòng 179 sheet Issue Faculator): nút ngoài từng vẫn bấm được rồi tấm Lưu mở
     * ra với nút khoá. Giờ một luật cho cả hai: nút ngoài khoá luôn, không có tấm nào mở ra.
     */
    it('bảng dòng tiền còn trống, không nạp mã: kết quả lỗi khoá luôn nút Lưu vào danh mục', () => {
      window.history.replaceState({}, '', '/cong-thuc/xirr/');
      render(<Man spec={specOf('xirr')} />);

      const nut = screen.getByRole('button', { name: t('detail.saveToPortfolio') });
      expect((nut as HTMLButtonElement).disabled).toBe(true);
      expect(screen.queryByRole('button', { name: t('save.submit') })).toBeNull();
    });
  });

  /*
   * Cùng lỗi, phía công thức chuỗi (25/11/2026): lưu SMA trên dữ liệu mẫu ra 71.560 ₫, mở lại thì `_ _` và
   * câu "chuỗi không khớp lúc lưu", vì kho không cất chuỗi mà `ffb.series.v1` thì trống. Kho chuỗi để trống
   * ở đây là cố ý: số phải về từ chính bản lưu.
   */
  it('`?luu=` của công thức chuỗi dựng lại chuỗi đã lưu, và lưu lại thì chuỗi vẫn đi theo', async () => {
    const savedAt = new Date(2026, 10, 25, 10, 0, 0).getTime();
    const rows = Array.from({ length: 25 }, (_, i) => ({
      date: `2026-08-${String(i + 1).padStart(2, '0')}`,
      open: 100 + i,
      high: 100 + i,
      low: 100 + i,
      close: 100 + i,
      volume: 1000,
    }));
    window.localStorage.setItem(
      SAVED_CALCS_KEY,
      JSON.stringify([
        {
          id: 'sma-1',
          formulaId: 'sma-n-phien',
          name: 'SMA của tôi',
          inputs: { period: 20 },
          resultValue: 114.5,
          resultUnit: '₫',
          savedAt,
          needsSeries: true,
          seriesCount: 25,
          series: { rows, marketSeries: null, source: 'paste' },
        },
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/sma-n-phien/?luu=sma-1');

    render(<Man spec={specOf('sma-n-phien')} />);

    expect(await screen.findByText(/SMA của tôi/)).not.toBeNull();
    // Trung bình 20 phiên cuối (105 … 124).
    expect(screen.getByTestId('result-text').textContent).toBe('114,5 ₫');
    expect(screen.queryByText(/không khớp lúc lưu/)).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: t('detail.saveToPortfolio') }));
    await userEvent.click(screen.getByRole('button', { name: t('save.submit') }));

    const moiNhat = parseSavedCalcs(window.localStorage.getItem(SAVED_CALCS_KEY)).find(
      (item) => item.id !== 'sma-1',
    );
    expect(moiNhat?.series?.rows).toEqual(rows);
    expect(moiNhat?.series?.source).toBe('paste');
  });

  /*
   * Hai màn phải nói CÙNG MỘT cái tên cho cùng một bản lưu.
   *
   * Chủ dự án báo: chuyển sang tiếng Anh thì bên công thức đã dịch, mà tên bản lưu lại nói kiểu
   * khác. Nguyên nhân: `SavedCalc.name` là chuỗi đã ghép ở ngôn ngữ lúc bấm Lưu, và cả hai màn
   * đều bày thẳng chuỗi ấy. Nay cả hai cùng đi qua `displayCalcName()`.
   *
   * Ca này chốt chiều MÀN CÔNG THỨC; tab Danh mục có ca riêng ở `check:chrome`. Dùng `pe` vì tên
   * hai ngôn ngữ khác hẳn nhau ('P/E' giữ nguyên thì ca kiểm không chứng minh được gì) — kiểm lại
   * bằng chính Registry ngay trong ca, không viết cứng bản dịch.
   */
  it('mở lại bản lưu ở chế độ EN: dải chữ nói tên ĐÃ DỊCH, không phải tên tiếng Việt lúc lưu', async () => {
    const spec = specOf('bien-an-toan');
    const savedAt = new Date(2026, 7, 25, 10, 0, 0).getTime();
    const tenViLucLuu = `${spec.name.vi} · 25/08/2026`;

    window.localStorage.setItem('ffb.prefs.v1', JSON.stringify({ locale: 'en' }));
    window.localStorage.setItem(
      SAVED_CALCS_KEY,
      JSON.stringify([
        {
          id: 'bien-an-toan-1',
          formulaId: 'bien-an-toan',
          name: tenViLucLuu,
          inputs: {},
          resultValue: -15.71,
          resultUnit: '%',
          savedAt,
          needsSeries: false,
        },
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/bien-an-toan/?luu=bien-an-toan-1');

    render(
      <PreferencesProvider>
        <Man spec={spec} />
      </PreferencesProvider>,
    );

    expect(await screen.findByText(new RegExp(`${spec.name.en} · 25/08/2026`))).not.toBeNull();
    expect(screen.queryByText(new RegExp(tenViLucLuu))).toBeNull();
  });

  /* Nửa còn lại của cùng một luật: tên NGƯỜI DÙNG TỰ GÕ là dữ liệu của họ, không được viết lại. */
  it('mở lại bản lưu ở chế độ EN: tên tự gõ giữ nguyên từng chữ', async () => {
    const savedAt = new Date(2026, 7, 25, 10, 0, 0).getTime();

    window.localStorage.setItem('ffb.prefs.v1', JSON.stringify({ locale: 'en' }));
    window.localStorage.setItem(
      SAVED_CALCS_KEY,
      JSON.stringify([
        {
          id: 'pe-2',
          formulaId: 'pe',
          name: 'Mua đợt 2 nếu về vùng này',
          inputs: { price: 50_000, eps: 5_000 },
          resultValue: 10,
          resultUnit: 'lần',
          savedAt,
          needsSeries: false,
        },
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?luu=pe-2');

    render(
      <PreferencesProvider>
        <Man spec={specOf('pe')} />
      </PreferencesProvider>,
    );

    expect(await screen.findByText(/Mua đợt 2 nếu về vùng này/)).not.toBeNull();
  });

  it('id lạ thì nói ra, không lặng lẽ bày bộ số mặc định', async () => {
    window.history.replaceState({}, '', '/cong-thuc/pe/?luu=khong-co-that');
    render(<Man spec={specOf('pe')} />);

    expect(await screen.findByText(t('detail.restoredMissing'))).not.toBeNull();
  });

  /*
   * Hai tham số cùng ghi vào ô nhập. Phép tính đã lưu là bộ số người dùng tự chốt, nên nạp đè
   * số liệu thị trường lên nó là làm hỏng đúng thứ họ vừa mở ra xem.
   */
  it('`?luu=` thắng `?ma=` — không gọi mạng khi đang mở lại một phép tính đã lưu', async () => {
    window.localStorage.setItem(
      SAVED_CALCS_KEY,
      JSON.stringify([
        {
          id: 'pe-1',
          formulaId: 'pe',
          name: 'Bộ số của tôi',
          inputs: { price: 50_000, eps: 5_000 },
          resultValue: 10,
          resultUnit: 'lần',
          savedAt: Date.now(),
          needsSeries: false,
        },
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?luu=pe-1&ma=FPT');

    render(<Man spec={specOf('pe')} />);

    await screen.findByText(/Bộ số của tôi/);
    expect(feed.snapshots).not.toHaveBeenCalled();
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('50.000');
  });

  /*
   * Chủ dự án báo (16/10/2026): nạp mã, chỉnh số, lưu — rồi mở lại từ Danh mục thì _"không thấy mã đó
   * trong công thức đâu"_. Bản lưu CÓ mã, và `?luu=` có đọc nó ra, nhưng chỉ đặt `loadedPreset`, trong
   * khi con chip mã ở hàng nút đọc `stickyTicker`. Nên màn bày nút "Nạp mẫu" như chưa từng có mã nào.
   */
  it('`?luu=` của một bản lưu có mã: chip mã hiện lại, không gọi mạng, không đè bộ số đã lưu', async () => {
    window.localStorage.setItem(
      SAVED_CALCS_KEY,
      JSON.stringify([
        {
          id: 'pe-ma',
          formulaId: 'pe',
          name: 'FPT · P/E',
          code: 'FPT',
          inputs: { price: 81_234, eps: 6_100 },
          resultValue: 13.32,
          resultUnit: 'lần',
          savedAt: Date.now(),
          needsSeries: false,
        },
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?luu=pe-ma');

    render(<Man spec={specOf('pe')} />);

    expect(
      await screen.findByRole('button', { name: `${t('detail.tickerChange')} FPT` }),
    ).not.toBeNull();
    expect(screen.queryByRole('button', { name: t('detail.loadPreset') })).toBeNull();
    expect(feed.snapshots).not.toHaveBeenCalled();
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('81.234');
  });

  it('công thức chuỗi giá: mở lại mà chuỗi đã khác thì nói ra, không im lặng đổi số', async () => {
    window.localStorage.setItem(
      SAVED_CALCS_KEY,
      JSON.stringify([
        {
          id: 'rsi-1',
          formulaId: 'rsi-wilder',
          name: 'RSI đã lưu',
          inputs: {},
          resultValue: 55,
          resultUnit: 'điểm',
          savedAt: Date.now(),
          needsSeries: true,
          seriesCount: 248,
        },
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/rsi-wilder/?luu=rsi-1');

    render(<Man spec={specOf('rsi-wilder')} />);

    // Máy này chưa có chuỗi nào trong bảng WF-05, nên 0 phiên ≠ 248 phiên lúc lưu.
    expect(await screen.findByText(t('detail.restoredNeedsSeries'))).not.toBeNull();
  });
});

/**
 * Ghi nhận lượt dùng — nguyên liệu cho khối "Công thức dùng hằng ngày" của trang chủ (FR-20).
 *
 * Đồng hồ giả CỤC BỘ trong describe này: bốn vòng quét 111 màn ở trên chạy với đồng hồ thật và
 * không được đụng tới. Ngưỡng ở lại 8 giây cũng là lý do các ca kiểm khác không vô tình ghi lượt
 * dùng — không ca nào chạy lâu đến thế.
 */
describe('ghi nhận lượt dùng', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Lịch sử đang nằm trong localStorage, đã lọc sạch. */
  function lichSu(): ReadonlyArray<{ id: string; count: number; at: number }> {
    return parseFormulaUsage(window.localStorage.getItem(FORMULA_USAGE_KEY));
  }

  function choiDenNguong(ms = 8000): void {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  }

  it('rời trang trước ngưỡng thì không ghi gì — bấm nhầm không xáo trang chủ', () => {
    render(<Man spec={specOf('pe')} />);
    choiDenNguong(7000);
    cleanup();

    expect(lichSu()).toEqual([]);
  });

  it('ở lại qua ngưỡng thì ghi đúng một lượt', () => {
    render(<Man spec={specOf('pe')} />);
    choiDenNguong();

    expect(lichSu()).toEqual([{ id: 'pe', count: 1, at: expect.any(Number) }]);
  });

  it('ở lại thêm nữa cũng chỉ một lượt cho mỗi lần mở trang', () => {
    render(<Man spec={specOf('pe')} />);
    choiDenNguong();
    choiDenNguong(60_000);

    expect(lichSu()[0]?.count).toBe(1);
  });

  it('mở lại lần hai thì cộng thành hai lượt', () => {
    render(<Man spec={specOf('pe')} />);
    choiDenNguong();
    cleanup();

    render(<Man spec={specOf('pe')} />);
    choiDenNguong();

    expect(lichSu()).toEqual([{ id: 'pe', count: 2, at: expect.any(Number) }]);
  });

  it('chạm vào số liệu thì ghi ngay, và timer sau đó không ghi thêm lần nữa', () => {
    render(<Man spec={specOf('pe')} />);

    fireEvent.change(oNhap(/Giá thị trường/), { target: { value: '100000' } });
    expect(lichSu()[0]?.count).toBe(1);

    choiDenNguong();
    expect(lichSu()[0]?.count).toBe(1);
  });

  it('tab đang ẩn lúc hết ngưỡng thì không ghi — tab mở nền không phải người đang đọc', () => {
    const goc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });

    render(<Man spec={specOf('pe')} />);
    choiDenNguong();

    expect(lichSu()).toEqual([]);

    if (goc === undefined) {
      // @ts-expect-error — trả document về nguyên trạng, jsdom không có API nào khác.
      delete document.visibilityState;
    } else {
      Object.defineProperty(document, 'visibilityState', goc);
    }
  });

  it('localStorage bị chặn thì không ném lỗi ra ngoài, màn vẫn dựng', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('chế độ riêng tư');
    });

    render(<Man spec={specOf('pe')} />);
    expect(() => {
      choiDenNguong();
    }).not.toThrow();

    expect(screen.getByRole('region', { name: t('detail.inputs') })).not.toBeNull();
    vi.restoreAllMocks();
  });
});

/*
 * ── Mã dính theo lượt duyệt ─────────────────────────────────────────────────────────────────
 *
 * Người dùng thật xem MỘT mã qua NHIỀU chỉ số, không phải một chỉ số của nhiều mã. Trước đợt
 * này mã chỉ sống trong state của một màn, nên xem HPG qua 5 công thức là 5 lần nạp mẫu.
 */
const FPT_SNAPSHOT = {
  code: 'FPT',
  name: 'FPT Corp',
  priceVnd: 71_400,
  asOfDate: '2026-08-21',
  floor: 'HOSE',
  industry: 'Phần mềm & DV máy tính',
  fundamentals: {
    eps: 5867,
    bookValuePerShare: 23246,
    sharesOutstanding: 1714326422,
    dividendPerShare: 2000,
    netIncome: 9999.4,
    equity: 39851.2,
    period: 'BCTC Q2/2026',
  },
};

/**
 * Chín phiên FPT liền trước phiên của `FPT_SNAPSHOT` (21/08/2026) — số giả cho ca kiểm, chỉ cần đúng
 * HÌNH DẠNG `tendays`: chín phiên lịch sử, gộp với phiên của thị giá thành mười phiên. Giá cũ nhất
 * (70.100) khác thị giá (71.400) để ô "Giá mua" và ô "Giá bán" không trùng số.
 */
const CHIN_PHIEN_FPT = (
  [
    ['2026-08-10', 70_100],
    ['2026-08-11', 70_800],
    ['2026-08-12', 71_000],
    ['2026-08-13', 70_500],
    ['2026-08-14', 70_900],
    ['2026-08-17', 71_200],
    ['2026-08-18', 70_700],
    ['2026-08-19', 71_000],
    ['2026-08-20', 71_300],
  ] as const
).map(([date, close]) => ({ date, open: null, high: null, low: null, close, volume: null }));

/**
 * Giả cú SANG MÀN KHÁC: xoá dấu lượt xem, đúng việc lá `FormulaVisitTracker` làm ở `AppShell` khi
 * đường dẫn ra khỏi công thức đang xem.
 *
 * jsdom không chạy router và `Man` không dựng `AppShell`, nên ở đây "rời màn" (`cleanup()`) và "đã
 * ghé một màn khác" là hai bước riêng. Chỉ `cleanup()` rồi `render()` lại là giả F5 / quay lại từ
 * bảng dữ liệu — dấu còn nguyên, và mọi thứ phải được giữ. Thêm hàm này vào giữa mới là "vào lại
 * từ danh sách", ca mà chủ dự án báo lỗi.
 */
function sangManKhac(): void {
  window.sessionStorage.removeItem(FORMULA_VISIT_KEY);
}

/**
 * Gieo sẵn một mã vào kho phiên, đúng hình dạng `applyPreset()` ghi ra — KÈM dấu lượt xem của công
 * thức `dangXem`.
 *
 * Từ 13/10/2026 một mã trong kho phiên chỉ có nghĩa BÊN TRONG một lượt xem: màn nào gắn lên mà dấu
 * không phải id của nó thì xoá kho trước khi đọc (cửa gác lượt xem của `FormulaDetail`). Nên gieo
 * mã mà không gieo dấu là gieo một thứ sẽ bị xoá ngay, và ca kiểm đỗ mà không chứng minh gì.
 * Truyền đúng id của màn sắp dựng để giả "F5 giữa lúc đang xem mã này"; truyền id KHÁC để giả "vừa
 * xem mã này ở công thức kia rồi mở thẳng sang đây".
 */
function seedActiveTicker(dangXem: string): void {
  window.sessionStorage.setItem(FORMULA_VISIT_KEY, dangXem);
  window.sessionStorage.setItem(
    ACTIVE_TICKER_KEY,
    JSON.stringify({
      code: 'FPT',
      preset: {
        // Bản cất phải khai phiên bản hợp đồng, nếu không `parseActiveTicker()` bỏ nó — đó chính
        // là điều nó sinh ra để làm với bản ghi do một BẢN CŨ của trang để lại (SW-05 · LDR-05).
        version: PRESET_CONTRACT_VERSION,
        code: 'FPT',
        name: 'FPT Corp',
        meta: 'BCTC Q2/2026 · thị giá phiên gần nhất',
        fundamentals: FPT_SNAPSHOT.fundamentals,
        bars: [
          { date: '2026-08-21', open: null, high: null, low: null, close: 71_400, volume: null },
        ],
        isDraft: false,
        fundamentalsAsOf: '2026-08-21',
      },
    }),
  );
}

/*
 * Khối này từng tên là "mã dính theo lượt duyệt" và ca đầu của nó từng là "mở công thức khác thì mã
 * tự theo sang". Chủ dự án báo đúng hành vi ấy là lỗi nghiêm trọng ngày 13/10/2026, nên mã nay chỉ
 * sống TRONG một lượt xem công thức (F5, đi bảng dữ liệu rồi quay lại). Các ca dưới gieo dấu lượt
 * xem của đúng màn chúng dựng — xem `seedActiveTicker()`.
 */
describe('WF-03 — mã của lượt xem một công thức', () => {
  /* ĐẢO của ca "mở công thức khác thì mã tự theo sang, KHÔNG gọi mạng lần nữa". */
  it('mở công thức khác thì mã KHÔNG theo sang — màn mới về mặc định', async () => {
    // Vừa xem FPT ở `pe`, rồi đi thẳng sang `pb` (link trong khối chuỗi, khung "cách tính"…).
    seedActiveTicker('pe');

    render(<Man spec={specOf('pb')} />);
    await screen.findByRole('region', { name: t('detail.inputs') });

    expect(screen.getByRole('button', { name: t('detail.loadPreset') })).not.toBeNull();
    expect(screen.queryByRole('button', { name: /Đổi mã/ })).toBeNull();
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('92.000');
    // Kho bị xoá hẳn chứ không chỉ bị bỏ qua: bỏ qua thì quay lại `pe` là mã cũ hiện lên.
    expect(window.sessionStorage.getItem(ACTIVE_TICKER_KEY)).toBeNull();
    // Và lượt xem nay thuộc về màn vừa mở.
    expect(window.sessionStorage.getItem(FORMULA_VISIT_KEY)).toBe('pb');
    expect(feed.snapshots).not.toHaveBeenCalled();
  });

  /* Vế phải GIỮ của cùng luật ấy: gắn lại GIỮA lượt xem thì mã trở lại mà không tốn request nào. */
  it('F5 giữa lượt xem thì mã trở lại, KHÔNG gọi mạng lần nữa', async () => {
    seedActiveTicker('pb');

    render(<Man spec={specOf('pb')} />);

    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    expect(feed.snapshots).not.toHaveBeenCalled();
  });

  it('nói rõ đang dùng mã nào — không tự điền ô trong im lặng', async () => {
    seedActiveTicker('pe');

    render(<Man spec={specOf('pe')} />);

    /*
     * Câu chữ trong thanh bỏ ngày 14/09/2026, nên lời hứa này nay do huy hiệu mã và hai lối thoát
     * gánh: người dùng thấy được mã nào đang cấp số, và đổi hoặc bỏ được nó ngay tại chỗ.
     */
    const bar = await thanhMaHienRa();
    expect(bar.textContent).toContain('FPT');
    expect(
      within(bar).getByRole('button', { name: new RegExp(t('detail.tickerClear')) }),
    ).not.toBeNull();
  });

  it('nạp mẫu ở một công thức thì ghi mã vào kho phiên cho công thức sau', async () => {
    render(<Man spec={specOf('pe')} />);

    await napMa();

    const stored = parseActiveTicker(window.sessionStorage.getItem(ACTIVE_TICKER_KEY));
    expect(stored).not.toBeNull();
    expect(stored?.code).toBe(stored?.preset.code);
  });

  it('bỏ mã thì xoá kho VÀ trả ô nhập về mặc định', async () => {
    seedActiveTicker('pe');
    render(<Man spec={specOf('pe')} />);

    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    const filled = (oNhap(/Giá thị trường/) as HTMLInputElement).value;
    expect(filled).toBe('71.400');

    await userEvent.click(
      screen.getByRole('button', { name: new RegExp(t('detail.tickerClear')) }),
    );

    expect(window.sessionStorage.getItem(ACTIVE_TICKER_KEY)).toBeNull();
    // Chỉ xoá kho mà để nguyên số trên màn là bày một bộ số người dùng vừa nói là không muốn nữa.
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('92.000');
    expect(screen.queryByRole('button', { name: new RegExp(t('detail.tickerClear')) })).toBeNull();
  });

  /* `?ma=` là ý định vừa nói ra, còn kho phiên là ý định của lượt trước — cái mới thắng. */
  it('`?ma=` trên URL thắng mã đang có trong kho phiên', async () => {
    seedActiveTicker('pe');
    feed.snapshots.mockResolvedValue(
      new Map([['HPG', { ...FPT_SNAPSHOT, code: 'HPG', name: 'Tập đoàn Hoà Phát' }]]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=HPG');

    render(<Man spec={specOf('pe')} />);

    await screen.findByRole('button', { name: /Đổi mã HPG/ });
    expect(feed.snapshots.mock.calls[0]?.[0]).toEqual(['HPG']);
  });

  it('`?luu=` thắng cả kho phiên — bộ số đã lưu là thứ người dùng tự chốt', async () => {
    seedActiveTicker('pe');
    window.localStorage.setItem(
      SAVED_CALCS_KEY,
      JSON.stringify([
        {
          id: 'pe-1',
          formulaId: 'pe',
          name: 'Bộ số của tôi',
          inputs: { price: 50_000, eps: 5_000 },
          resultValue: 10,
          resultUnit: 'lần',
          savedAt: Date.now(),
          needsSeries: false,
        },
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?luu=pe-1');

    render(<Man spec={specOf('pe')} />);

    await screen.findByText(/Bộ số của tôi/);
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('50.000');
  });

  it('kho phiên hỏng thì màn chạy như trước đợt này, không sập', async () => {
    window.sessionStorage.setItem(ACTIVE_TICKER_KEY, '{"code":"FPT","preset":null}');

    render(<Man spec={specOf('pe')} />);

    await screen.findByRole('button', { name: t('detail.loadPreset') });
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('92.000');
  });
});

/**
 * Hai kho mã của sản phẩm — bộ mẫu 4 mã (`DataProvider`) và toàn thị trường (`MarketFeed`) —
 * gặp nhau trên cùng một màn. Chủ dự án báo đúng chỗ chúng nói ngược nhau: sheet "Nạp mẫu" chỉ
 * có bốn mã và tìm gì cũng không ra, nhưng nạp xong thì thanh mã lại mời "Đổi mã" và mở ra cả
 * 1.649 mã. Ba ca dưới chốt bản vá: lối rẽ nằm sẵn trong sheet mẫu, và mã của kho lớn phải tự
 * nói ra giới hạn chuỗi giá của nó.
 */
describe('WF-03 — hai kho mã phải nói cùng một câu chuyện', () => {
  /**
   * `<dialog>` chứa một đoạn chữ, để hỏi nó ĐANG MỞ hay không.
   *
   * Sheet đã dựng một lần thì ở lại DOM (`mountedSheets`, `pickerMounted` — cố ý, để không mất
   * danh sách 1.649 mã vừa tải), nên "tìm thấy chữ" không chứng minh được sheet đang hiện. Thứ
   * phân biệt là thuộc tính `open` của thẻ — cũng đúng thứ trình duyệt dùng để vẽ.
   */
  function sheetChua(text: string): HTMLDialogElement {
    const found = screen.getByText(text).closest('dialog');
    if (found === null) throw new Error(`Đoạn chữ '${text}' không nằm trong <dialog> nào.`);
    return found;
  }

  /*
   * ── Hai ca của lối rẽ "Tìm mã khác trong toàn thị trường →" đã BỎ (09/11/2026) ──────────────
   *
   * "từ sheet Nạp mẫu rẽ thẳng sang sheet chọn mã" và "thoát sheet chọn mã (vào từ sheet mẫu) thì
   * LÙI về sheet Nạp mẫu" ghim đường đi qua `PresetSheet`. Chủ dự án gộp hai sheet: "Nạp mẫu" mở
   * THẲNG sheet chọn mã, nên không còn lối rẽ và không còn sheet nào để lùi về. Ca dưới đây ghim
   * điều thay thế: đóng sheet chọn mã mở từ "Nạp mẫu" là thoát hẳn.
   */
  it('đóng sheet chọn mã mở từ "Nạp mẫu" là thoát hẳn, không bật sheet nào khác', async () => {
    feed.listTickers.mockResolvedValue([{ code: 'SHB', name: 'Ngân hàng Sài Gòn - Hà Nội' }]);

    render(<Man spec={specOf('pe')} />);

    await userEvent.click(screen.getByRole('button', { name: t('detail.loadPreset') }));
    expect(await screen.findByText('SHB')).not.toBeNull();

    await userEvent.click(
      within(sheetChua(t('ticker.title'))).getByRole('button', { name: 'Đóng' }),
    );

    expect(sheetChua(t('ticker.title')).open).toBe(false);
    expect(document.querySelector('dialog[open]')).toBeNull();
  });

  it('vào từ nút "Đổi mã" thì nút thoát cũng là Đóng — ở đó đóng là thoát hẳn', async () => {
    feed.listTickers.mockResolvedValue([{ code: 'SHB', name: 'Ngân hàng Sài Gòn - Hà Nội' }]);
    seedActiveTicker('pe');

    render(<Man spec={specOf('pe')} />);

    await userEvent.click(
      await screen.findByRole('button', { name: new RegExp(t('detail.tickerChange')) }),
    );

    const sheet = within(sheetChua(t('ticker.title')));
    expect(sheet.queryByRole('button', { name: 'Quay lại' })).toBeNull();
    expect(sheet.getByRole('button', { name: 'Đóng' })).not.toBeNull();
  });

  it('chọn được mã thì sheet chọn mã đóng và mã lên thanh mã', async () => {
    feed.listTickers.mockResolvedValue([{ code: 'SHB', name: 'Ngân hàng Sài Gòn - Hà Nội' }]);
    feed.snapshots.mockResolvedValue(
      new Map([['SHB', { ...FPT_SNAPSHOT, code: 'SHB', name: 'Ngân hàng Sài Gòn - Hà Nội' }]]),
    );

    render(<Man spec={specOf('pe')} />);

    await userEvent.click(screen.getByRole('button', { name: t('detail.loadPreset') }));
    await userEvent.click(await screen.findByRole('button', { name: t('ticker.pick') }));

    await screen.findByRole('button', { name: /Đổi mã SHB/ });
    expect(sheetChua(t('ticker.title')).open).toBe(false);
    expect(document.querySelector('dialog[open]')).toBeNull();
  });

  it('mã lấy từ kho lớn chỉ có một phiên giá thì nói rõ lý do và lối đi tiếp', async () => {
    // `seedActiveTicker()` gieo đúng hình dạng preset của kho lớn: một bar duy nhất.
    seedActiveTicker('ty-so-sharpe');

    render(<Man spec={specOf('ty-so-sharpe')} />);

    expect(await screen.findByText(t('detail.liveSeriesShort'))).not.toBeNull();
    // Và công thức thật sự chưa tính ra gì — câu cảnh báo đang giải thích một màn hình trống.
    expect(screen.getByTestId('result-text').textContent).toContain(NO_VALUE);
  });

  /*
   * Ca này từng nạp một mã mẫu 248 phiên (`PresetSheet`, bỏ ở màn này 09/11/2026). Nay nó ghim đúng
   * ngưỡng của câu cảnh báo: câu ấy nói "chỉ có MỘT phiên giá", nên mã có mười phiên thật thì không
   * được nhận nó, dù công thức vẫn chưa đủ phiên để tính.
   */
  it('mã có mười phiên thì không có cảnh báo "một phiên giá"', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);

    await napMa();

    expect(screen.getByText(/Đã nạp số phiên giá/)).not.toBeNull();
    expect(screen.queryByText(t('detail.liveSeriesShort'))).toBeNull();
  });
});

/**
 * Số người dùng đã gõ phải sống sót qua cú rời màn — hai lỗi được báo, một gốc.
 *
 * Nút "Mở bảng dữ liệu →" là một `<Link>` thật, nên React tháo cả component: `inputs` là
 * `useState` thuần nên nó bốc hơi, trong khi mã đang chọn nằm ở `sessionStorage` nên nó SỐNG.
 * Người dùng quay lại và gặp một bộ số thứ ba — không phải mặc định, không phải thứ họ để lại.
 *
 * Ở đây không điều hướng thật được (jsdom không chạy router), nên mỗi ca dựng lại component từ
 * đầu bằng `cleanup()` + `render()` — đúng thứ điều hướng gây ra, và cũng đúng thứ ca kiểm cần
 * chứng minh: `localStorage` là chỗ duy nhất nối hai lượt dựng ấy với nhau.
 *
 * ⚠ Từ 13/10/2026 khối này chỉ còn là đường TRONG một lượt xem: F5, hoặc đi bảng dữ liệu / bài
 * hướng dẫn rồi quay lại. `cleanup()` + `render()` giả đúng cú ấy vì dấu lượt xem còn nguyên trong
 * `sessionStorage` giữa hai lượt dựng. Ghé một màn KHÁC rồi vào lại thì mọi thứ về mặc định — đó là
 * khối "vào lại công thức thì về mặc định" ngay dưới, và hai khối chỉ khác nhau một dòng.
 */
describe('WF-03 — giữ số đã gõ khi rời màn rồi quay lại', () => {
  /** Gõ một con số vào ô Giá thị trường của `pe`, rồi tháo màn như một cú điều hướng. */
  async function goRoiRoiMan(gia: string): Promise<void> {
    await userEvent.clear(oNhap(/Giá thị trường/));
    await userEvent.type(oNhap(/Giá thị trường/), gia);
    // Rời ô để chốt giá trị — `commitValue()` chỉ chạy lúc blur.
    fireEvent.blur(oNhap(/Giá thị trường/));
    cleanup();
  }

  it('mở lại thì thấy đúng số đã gõ, không phải số mặc định', async () => {
    render(<Man spec={specOf('pe')} />);
    await goRoiRoiMan('77777');

    render(<Man spec={specOf('pe')} />);
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('77.777');
  });

  /*
   * Đợt tối ưu hiệu năng 21/09/2026: lần ghi được GOM lại, không còn mỗi phím một lần.
   *
   * Thân hàm ghi là đọc `localStorage` → `JSON.parse` → dựng lại mảng tối đa 40 bản nháp →
   * `JSON.stringify` → ghi, tất cả đồng bộ. Bám `inputs` nghĩa là nó nằm thẳng trên đường gõ và
   * trên cả đường KÉO THANH TRƯỢT, nơi sự kiện về theo từng khung hình.
   *
   * Ca này gác đúng hai vế của lời hứa: giữa tràng gõ thì kho im lặng, mà ngừng tay thì số có mặt.
   * Ba lối xả còn lại (rời ô, rời trang, gỡ component) do các ca khác trong khối này gác.
   */
  it('gõ liên tiếp chỉ ghi MỘT lần, sau khi ngừng tay', () => {
    vi.useFakeTimers();
    try {
      render(<Man spec={specOf('pe')} />);
      const o = oNhap(/Giá thị trường/);
      for (const v of ['9', '91', '912']) fireEvent.change(o, { target: { value: v } });

      expect(window.localStorage.getItem(INPUT_DRAFT_KEY)).toBeNull();

      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(window.localStorage.getItem(INPUT_DRAFT_KEY) ?? '').toContain('912');
    } finally {
      vi.useRealTimers();
    }
  });

  it('CHỈ ghi khi người dùng thật sự chạm vào số liệu', async () => {
    // Mở rồi thoát mà không gõ gì — đây là lượt vào từ Google rồi đi ngay.
    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('region', { name: t('detail.inputs') });
    cleanup();

    expect(window.localStorage.getItem(INPUT_DRAFT_KEY)).toBeNull();
  });

  it('mỗi công thức một bản nháp riêng — không rò số sang công thức khác', async () => {
    render(<Man spec={specOf('pe')} />);
    await goRoiRoiMan('77777');

    render(<Man spec={specOf('pb')} />);
    // `pb` cũng có ô 'Giá thị trường' nhưng chưa ai gõ gì vào nó ở công thức này.
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('92.000');
  });

  /*
   * Ca đắt nhất của khối: `?ma=` nạp BẤT ĐỒNG BỘ nên nó về sau bản nháp và đè lên. Không có
   * nhánh so mã thì lỗi được báo vẫn còn nguyên trên đúng đường mà tab Danh mục dùng để sang đây.
   */
  it('cùng mã thì số đã sửa thắng, dù `?ma=` nạp lại sau', async () => {
    feed.snapshots.mockResolvedValue(new Map([['FPT', FPT_SNAPSHOT]]));
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=FPT');

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    // Mã vừa nạp điền 71.400; người dùng sửa tay thành 77.777 rồi rời màn.
    await goRoiRoiMan('77777');

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('77.777');
  });

  it('khác mã thì mã mới thắng — bấm ƒ trên mã khác là đòi số của mã đó', async () => {
    feed.snapshots.mockResolvedValue(new Map([['FPT', FPT_SNAPSHOT]]));
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=FPT');

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    await goRoiRoiMan('77777');

    feed.snapshots.mockResolvedValue(
      new Map([['HPG', { ...FPT_SNAPSHOT, code: 'HPG', name: 'Hoà Phát', priceVnd: 28_500 }]]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=HPG');

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('button', { name: /Đổi mã HPG/ });
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('28.500');
  });

  it('`?luu=` vẫn thắng bản nháp — bộ số đã lưu là thứ người dùng tự chốt', async () => {
    render(<Man spec={specOf('pe')} />);
    await goRoiRoiMan('77777');

    window.localStorage.setItem(
      SAVED_CALCS_KEY,
      JSON.stringify([
        {
          id: 'pe-1',
          formulaId: 'pe',
          name: 'Bộ số của tôi',
          inputs: { price: 50_000, eps: 5_000 },
          resultValue: 10,
          resultUnit: 'lần',
          savedAt: Date.now(),
          needsSeries: false,
        },
      ]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?luu=pe-1');

    render(<Man spec={specOf('pe')} />);
    await screen.findByText(/Bộ số của tôi/);
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('50.000');
  });

  /*
   * "Bỏ mã" đưa mọi ô về mặc định vì người dùng vừa nói rõ họ không muốn bộ số ấy nữa. Để bản
   * nháp lại thì đúng bộ số vừa bị bỏ quay về ngay lần mở kế — màn hình cãi lại thao tác vừa làm.
   */
  it('bỏ mã thì xoá luôn bản nháp, số không quay về ở lần mở sau', async () => {
    seedActiveTicker('pe');
    render(<Man spec={specOf('pe')} />);

    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    await userEvent.clear(oNhap(/Giá thị trường/));
    await userEvent.type(oNhap(/Giá thị trường/), '77777');
    fireEvent.blur(oNhap(/Giá thị trường/));

    await userEvent.click(
      screen.getByRole('button', { name: new RegExp(t('detail.tickerClear')) }),
    );
    cleanup();
    window.sessionStorage.clear();

    render(<Man spec={specOf('pe')} />);
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('92.000');
  });

  it('bản nháp hỏng trong máy thì màn chạy như trước đợt này, không sập', async () => {
    window.localStorage.setItem(INPUT_DRAFT_KEY, '{{{ không phải JSON');

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('region', { name: t('detail.inputs') });
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('92.000');
  });

  /*
   * Nút "Về số của ví dụ" đã BỎ — 29/09/2026. Bản nháp vẫn lưu đúng, ca này kiểm nhánh còn lại:
   * gõ số khác rồi rời màn → quay lại → ô hiện đúng số đã gõ (không mặc định lại từ đầu).
   */
  it('số đã gõ được giữ sau khi rời màn rồi quay lại — không mặc định lại', async () => {
    render(<Man spec={specOf('pe')} />);
    await userEvent.clear(oNhap(/Giá thị trường/));
    await userEvent.type(oNhap(/Giá thị trường/), '12345');
    fireEvent.blur(oNhap(/Giá thị trường/));
    cleanup();

    render(<Man spec={specOf('pe')} />);
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('12.345');
  });
});

/**
 * VÀO LẠI công thức thì về mặc định — lỗi nghiêm trọng chủ dự án báo ngày 13/10/2026.
 *
 * *"sau khi thêm mã vào danh mục hoặc thêm công thức có mã vào danh mục, vừa thêm mã nhưng chưa lưu
 * gì cả,... thì vào lại hoặc search lại công thức đó thì lại đang lưu lại mã cũ trong công thức đó.
 * sửa lỗi này, phải reset lại công thức về mặc định"*
 *
 * Ba kịch bản trong câu ấy là ba ca đầu, đi đúng thao tác thật. Gốc chung: màn cất mã, số đã gõ và
 * chuỗi đã thay vào ba kho rồi nạp lại ở MỌI lần gắn. Cửa gác lượt xem của `FormulaDetail` nay hỏi
 * trước "đây là quay lại hay vào lại", và vào lại thì xoá cả ba (`formula-visit.ts`).
 *
 * Khối ngay trên là VẾ PHẢI GIỮ của cùng luật ấy, và hai khối chỉ khác nhau đúng một dòng:
 * `sangManKhac()`. Có dòng ấy là người dùng đã ghé danh sách, màn tìm kiếm hay Danh mục; không có
 * là F5 hoặc quay lại từ bảng dữ liệu. Gỡ dòng ấy khỏi một ca ở đây thì ca phải ĐỎ — nếu nó vẫn
 * xanh là cửa gác đang xoá cả những thứ đáng giữ.
 */
describe('WF-03 — vào lại công thức thì về mặc định', () => {
  /** Màn `pe` vừa gắn xong và đang ở đúng trạng thái của một người chưa từng mở nó. */
  async function mongManSach(): Promise<void> {
    await screen.findByRole('region', { name: t('detail.inputs') });

    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('92.000');
    expect(screen.queryByRole('button', { name: /Đổi mã/ })).toBeNull();
    expect(screen.getByRole('button', { name: t('detail.loadPreset') })).not.toBeNull();
    // Kho bị XOÁ chứ không chỉ bị bỏ qua: bỏ qua thì lần gắn kế tiếp trong lượt này nạp lại mã cũ.
    expect(window.sessionStorage.getItem(ACTIVE_TICKER_KEY)).toBeNull();
  }

  /** Rời màn, ghé một màn khác, rồi mở lại `pe` bằng đường trơn — đúng cú "tìm lại công thức". */
  function roiRoiVaoLai(): void {
    cleanup();
    sangManKhac();
    window.history.replaceState({}, '', '/cong-thuc/pe/');
    render(<Man spec={specOf('pe')} />);
  }

  it('thêm mã ở Danh mục rồi mở công thức (`?ma=`), sau đó tìm lại: không còn mã cũ', async () => {
    feed.snapshots.mockResolvedValue(new Map([['FPT', FPT_SNAPSHOT]]));
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=FPT');

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('71.400');

    roiRoiVaoLai();

    await mongManSach();
    // Và không lặng lẽ tra lại mã ấy: lần gọi duy nhất là của lượt `?ma=` ban đầu.
    expect(feed.snapshots).toHaveBeenCalledTimes(1);
  });

  it('lưu một công thức có mã vào Danh mục, rồi mở lại công thức ấy từ danh sách', async () => {
    feed.snapshots.mockResolvedValue(new Map([['FPT', FPT_SNAPSHOT]]));
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=FPT');

    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    await userEvent.click(screen.getByRole('button', { name: t('detail.saveToPortfolio') }));
    await userEvent.click(screen.getByRole('button', { name: t('save.submit') }));
    // Lưu xong màn tự chuyển sang Danh mục — chính cú chuyển ấy kết thúc lượt xem.
    expect(router.push).toHaveBeenCalledWith(savedCalcsPath());

    roiRoiVaoLai();

    await mongManSach();
  });

  it('nạp mã từ sheet mà chưa lưu gì, rời màn rồi vào lại', async () => {
    render(<Man spec={specOf('pe')} />);
    await napMa();
    // Có nạp thật thì ca mới chứng minh được gì: mã đã nằm trong kho phiên.
    expect(window.sessionStorage.getItem(ACTIVE_TICKER_KEY)).not.toBeNull();

    roiRoiVaoLai();

    await mongManSach();
  });

  /*
   * Chủ dự án chốt "về mặc định HẾT", cả số tự gõ lúc không nạp mã. Việc này đảo lời hứa cũ của
   * `input-draft-store.ts` (số gõ dở sống 7 ngày qua cả lần đóng tab), nên ca này gác luôn vế thứ
   * hai: bản nháp bị XOÁ khỏi máy, không chỉ bị bỏ qua lúc dựng.
   */
  it('số tự gõ cũng về mặc định, và bản nháp bị xoá khỏi máy', async () => {
    render(<Man spec={specOf('pe')} />);
    await userEvent.clear(oNhap(/Giá thị trường/));
    await userEvent.type(oNhap(/Giá thị trường/), '77777');
    fireEvent.blur(oNhap(/Giá thị trường/));
    cleanup();
    // Có bản nháp thật thì mới có gì để xoá.
    expect(window.localStorage.getItem(INPUT_DRAFT_KEY) ?? '').toContain('77777');

    sangManKhac();
    render(<Man spec={specOf('pe')} />);

    await mongManSach();
    expect(window.localStorage.getItem(INPUT_DRAFT_KEY) ?? '').not.toContain('77777');
  });

  it('chuỗi minh hoạ đã nạp cũng không quay về', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    expect(screen.getByTestId('result-text').textContent).not.toContain(NO_VALUE);
    cleanup();
    expect(window.sessionStorage.getItem(WORKING_SERIES_KEY)).not.toBeNull();

    sangManKhac();
    render(<Man spec={specOf('ty-so-sharpe')} />);

    expect(screen.getByTestId('result-text').textContent).toContain(NO_VALUE);
    expect(screen.queryByRole('button', { name: t('detail.exampleLoaded') })).toBeNull();
    expect(window.sessionStorage.getItem(WORKING_SERIES_KEY)).toBeNull();
  });

  /*
   * Đóng tab rồi mở lại: tab mới không mang `sessionStorage` nên không có dấu, trong khi bản nháp
   * nằm ở `localStorage` vẫn còn. Đây là ca mà "dọn lúc rời màn" không bao giờ với tới được, và là
   * lý do cửa gác kiểm ở lúc VÀO.
   */
  it('mở ở một tab mới thì bản nháp của tab cũ không quay về', async () => {
    render(<Man spec={specOf('pe')} />);
    await userEvent.clear(oNhap(/Giá thị trường/));
    await userEvent.type(oNhap(/Giá thị trường/), '77777');
    fireEvent.blur(oNhap(/Giá thị trường/));
    cleanup();

    window.sessionStorage.clear();
    render(<Man spec={specOf('pe')} />);

    await mongManSach();
  });

  /*
   * Về mặc định không có nghĩa là bỏ qua URL: bấm ƒ trên HPG ở Danh mục là đòi số của HPG, và nó
   * phải lên một màn đã sạch — không trộn với mã FPT của lượt trước.
   */
  it('ý định trên URL vẫn được tôn trọng ở lượt mới: `?ma=` nạp đúng mã vừa đòi', async () => {
    feed.snapshots.mockResolvedValue(new Map([['FPT', FPT_SNAPSHOT]]));
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=FPT');
    render(<Man spec={specOf('pe')} />);
    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    cleanup();
    sangManKhac();

    feed.snapshots.mockResolvedValue(
      new Map([['HPG', { ...FPT_SNAPSHOT, code: 'HPG', name: 'Hoà Phát', priceVnd: 28_500 }]]),
    );
    window.history.replaceState({}, '', '/cong-thuc/pe/?ma=HPG');
    render(<Man spec={specOf('pe')} />);

    await screen.findByRole('button', { name: /Đổi mã HPG/ });
    expect((oNhap(/Giá thị trường/) as HTMLInputElement).value).toBe('28.500');
  });
});

/**
 * Vế CHUỖI của đúng lỗi ấy — xem `WORKING_SERIES_KEY` ở `price-series-store.ts`.
 *
 * Ba nguồn chuỗi, ba số phận khác nhau khi rời màn: bảng WF-05 sống ở `localStorage`, chuỗi của
 * mã sống nhờ preset trong kho phiên, còn chuỗi dán tại chỗ và chuỗi minh hoạ thì mất trắng. Mà
 * lối vào bảng dữ liệu chỉ có ở công thức ăn chuỗi, nên đây đúng là nhóm công thức mà người dùng
 * bấm "Mở bảng dữ liệu →" rồi Back — và trở lại đúng câu "chưa đủ phiên giá" họ vừa thoát ra.
 */
describe('WF-03 — giữ chuỗi đã thay tại chỗ khi rời màn rồi quay lại', () => {
  it('chuỗi minh hoạ còn nguyên sau cú rời màn, không trở lại "chưa đủ phiên giá"', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    const truocKhiRoi = screen.getByTestId('result-text').textContent;
    expect(truocKhiRoi).not.toContain(NO_VALUE);
    cleanup();

    render(<Man spec={specOf('ty-so-sharpe')} />);
    expect(screen.getByTestId('result-text').textContent).toBe(truocKhiRoi);
    // Trạng thái "đang dùng ví dụ minh hoạ" phải theo đúng dữ liệu được khôi phục — đọc ở nhãn
    // nút, vì ghi chú cũ đã gỡ (chuỗi ví dụ là số liệu thật).
    expect(screen.getByRole('button', { name: t('detail.exampleLoaded') })).not.toBeNull();
  });

  /*
   * Beta đọc CẢ HAI chuỗi. Cất mỗi vế cổ phiếu thì mở lại nó lặng lẽ lấy vế thị trường từ hằng số
   * PRNG của màn và ra một con số khác — sai âm thầm mà ca "không còn NO_VALUE" không bắt được.
   */
  it('Beta giữ cả chuỗi VN-Index — mở lại vẫn ra đúng con số của ví dụ', async () => {
    render(<Man spec={specOf('beta')} />);
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    cleanup();

    render(<Man spec={specOf('beta')} />);
    const shown = screen.getByTestId('result-text').textContent ?? '';
    expect(Number(shown.replace(' lần', '').replace(',', '.'))).toBeCloseTo(
      specOf('beta').example.expected,
      2,
    );
  });

  /*
   * 17/11/2026, chủ dự án: nạp mẫu hoặc dùng dữ liệu mẫu bên `/du-lieu/` rồi quay lại thì "không có
   * chuyện gì xảy ra". Chuỗi ví dụ cất ở kho phiên được đặt lại SAU khi bảng đã nạp, nên đè mất bảng.
   * Giờ bảng khác chuỗi cất thì bảng thắng.
   */
  it('bảng dữ liệu bị đổi bên /du-lieu/ và đã bấm "Sử dụng" thì chuỗi trên màn là chuỗi của bảng', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    expect(screen.getByRole('button', { name: t('detail.exampleLoaded') })).not.toBeNull();
    cleanup();

    // Bên /du-lieu/: người dùng nạp một chuỗi ngắn khác vào bảng.
    window.localStorage.setItem(
      PRICE_SERIES_KEY,
      serializeStoredSeries({
        code: '',
        rows: [
          { date: '2026-01-02', open: 1, high: 2, low: 1, close: 70_000, volume: 10 },
          { date: '2026-01-03', open: 1, high: 2, low: 1, close: 71_000, volume: 10 },
          { date: '2026-01-04', open: 1, high: 2, low: 1, close: 72_000, volume: 10 },
        ],
      }),
    );

    // Nút "Sử dụng" của /du-lieu/ đặt dấu này trước khi quay về (26/11/2026).
    window.sessionStorage.setItem(SERIES_USE_KEY, 'ty-so-sharpe');

    render(<Man spec={specOf('ty-so-sharpe')} />);
    // Bảng thắng: không còn "đã dùng dữ liệu mẫu", và số phiên là 3 của bảng, không phải 250.
    expect(screen.queryByRole('button', { name: t('detail.exampleLoaded') })).toBeNull();
    expect(screen.getByText(`${t('detail.seriesLoaded')} 3`)).not.toBeNull();
    expect(window.sessionStorage.getItem(WORKING_SERIES_KEY)).toBeNull();
  });

  /*
   * Sheet 202 (17/12/2026): chưa từng bấm "Sử dụng dữ liệu mẫu", chọn mã ở Bảng dữ liệu rồi "Sử dụng"
   * thì chuỗi lên biểu đồ mà dòng "Đã nạp số phiên giá: …" không hiện. Không có bản ghi chuỗi ví dụ
   * nào trong kho phiên, nên chỉ có lối đọc thẳng bảng chạy, và lối ấy quên đặt số phiên.
   */
  it('lần đầu dùng bảng dữ liệu (chưa nạp ví dụ) vẫn hiện "Đã nạp số phiên giá"', () => {
    window.localStorage.setItem(
      PRICE_SERIES_KEY,
      serializeStoredSeries({
        code: 'FPT',
        rows: [
          { date: '2026-01-02', open: 1, high: 2, low: 1, close: 70_000, volume: 10 },
          { date: '2026-01-03', open: 1, high: 2, low: 1, close: 71_000, volume: 10 },
          { date: '2026-01-04', open: 1, high: 2, low: 1, close: 72_000, volume: 10 },
        ],
      }),
    );
    window.sessionStorage.setItem(SERIES_USE_KEY, 'sma-n-phien');

    render(<Man spec={specOf('sma-n-phien')} />);
    expect(screen.getByText(`${t('detail.seriesLoaded')} 3`)).not.toBeNull();
  });

  /*
   * 26/11/2026, chủ dự án: nạp mã ở màn chuỗi OHLC nhưng không bấm "Sử dụng" mà quay lại công thức, dữ
   * liệu vừa nạp vẫn bị áp vào công thức. Không có dấu "Sử dụng" thì bảng bị từ chối.
   */
  it('bảng bị đổi bên /du-lieu/ nhưng KHÔNG bấm "Sử dụng" thì công thức giữ chuỗi của nó', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    cleanup();

    window.localStorage.setItem(
      PRICE_SERIES_KEY,
      serializeStoredSeries({
        code: 'HPG',
        rows: [
          { date: '2026-01-02', open: 1, high: 2, low: 1, close: 70_000, volume: 10 },
          { date: '2026-01-03', open: 1, high: 2, low: 1, close: 71_000, volume: 10 },
        ],
      }),
    );

    render(<Man spec={specOf('ty-so-sharpe')} />);
    expect(screen.getByRole('button', { name: t('detail.exampleLoaded') })).not.toBeNull();
    expect(screen.queryByText(`${t('detail.seriesLoaded')} 2`)).toBeNull();
  });

  it('chuỗi vốn là chính bảng: sang bảng, đổi bảng, quay về không bấm "Sử dụng" thì giữ chuỗi cũ', async () => {
    const bangCu = Array.from({ length: 260 }, (_, i) => ({
      date: `2025-01-` + String(i),
      open: 1,
      high: 2,
      low: 1,
      close: 60_000 + (i % 7) * 500 + i * 10,
      volume: 10,
    }));
    window.localStorage.setItem(
      PRICE_SERIES_KEY,
      serializeStoredSeries({ code: '', rows: bangCu }),
    );

    render(<Man spec={specOf('ty-so-sharpe')} />);
    const truocKhiSang = screen.getByTestId('result-text').textContent;
    expect(truocKhiSang).not.toContain(NO_VALUE);
    await userEvent.click(screen.getByRole('link', { name: t('detail.openDataTable') }));
    cleanup();

    // Bên /du-lieu/: người dùng nạp một chuỗi quá ngắn vào bảng rồi quay về, không bấm "Sử dụng".
    window.localStorage.setItem(
      PRICE_SERIES_KEY,
      serializeStoredSeries({ code: 'HPG', rows: bangCu.slice(0, 2) }),
    );

    render(<Man spec={specOf('ty-so-sharpe')} />);
    expect(screen.getByTestId('result-text').textContent).toBe(truocKhiSang);
  });

  it('bảng dữ liệu y nguyên chuỗi đã bàn giao thì chuỗi cất vẫn được khôi phục đủ nhãn', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    // Cú bàn giao ghi đúng chuỗi đang xem sang bảng.
    await userEvent.click(screen.getByRole('link', { name: t('detail.openDataTable') }));
    cleanup();

    render(<Man spec={specOf('ty-so-sharpe')} />);
    expect(screen.getByRole('button', { name: t('detail.exampleLoaded') })).not.toBeNull();
  });

  it('chuỗi của công thức này không chảy sang công thức khác', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    cleanup();

    render(<Man spec={specOf('sma-n-phien')} />);
    // Chưa ai nạp chuỗi nào cho SMA, nên nó phải vẫn đang chờ dữ liệu.
    expect(screen.getByTestId('result-text').textContent).toContain(NO_VALUE);
  });

  /*
   * Chuỗi của "Nạp mẫu" CỐ Ý không đi qua kho này: preset trong `ffb.activeTicker.v1` đã mang
   * theo đủ các phiên của mã và tự nạp lại ở lần mở sau. Cất thêm một bản nữa là chép chuỗi ra hai
   * chỗ trong cùng một kho phiên, và hai bản ấy bắt đầu lệch nhau ngay khi có một bên được sửa.
   *
   * Từ 09/11/2026 "Nạp mẫu" nạp mã thật (mười phiên), chưa đủ cho Sharpe, nên vế "sống sót" dò số
   * phiên đã nạp thay cho kết quả.
   */
  it('nạp mẫu KHÔNG cất thêm bản sao chuỗi — preset trong kho phiên đã lo', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);

    await napMa();

    expect(window.sessionStorage.getItem(WORKING_SERIES_KEY)).toBeNull();
    cleanup();

    // Và chuỗi vẫn phải sống sót — bằng đường preset, như trước đợt này.
    render(<Man spec={specOf('ty-so-sharpe')} />);
    expect((await screen.findByText(/Đã nạp số phiên giá/)).textContent).toContain('10');
  });

  /*
   * Ca đắt nhất của khối, song sinh với ca `?ma=` của bản nháp ô nhập: đường ấy nạp BẤT ĐỒNG BỘ
   * nên nó về sau và `applyPreset()` đè chuỗi của mã lên. Mã FPT chỉ có MỘT phiên giá, nên thiếu
   * nhánh so mã thì màn quay lại đúng câu "chưa đủ phiên giá" — tức lỗi còn nguyên trên chính
   * đường mà tab Danh mục dùng để sang đây.
   */
  it('cùng mã thì chuỗi đã thay thắng, dù `?ma=` nạp lại sau', async () => {
    feed.snapshots.mockResolvedValue(new Map([['FPT', FPT_SNAPSHOT]]));
    window.history.replaceState({}, '', '/cong-thuc/ty-so-sharpe/?ma=FPT');

    render(<Man spec={specOf('ty-so-sharpe')} />);
    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    const truocKhiRoi = screen.getByTestId('result-text').textContent;
    expect(truocKhiRoi).not.toContain(NO_VALUE);
    cleanup();

    render(<Man spec={specOf('ty-so-sharpe')} />);
    await screen.findByRole('button', { name: t('detail.exampleLoaded') });
    expect(screen.getByTestId('result-text').textContent).toBe(truocKhiRoi);
  });

  /*
   * Chip mã nói "chuỗi trên màn là của mã này" (16/10/2026). Chủ dự án báo ở bảng dữ liệu: nạp mẫu
   * FPT rồi dán bộ số khác, đầu biểu đồ vẫn ghi FPT. Ở màn này chip mắc đúng lỗi ấy — dán chuỗi hay
   * xem ví dụ minh hoạ thì chip "FPT" vẫn đứng đầu khối Số liệu. Mã của lượt xem vẫn được giữ (ca
   * `?ma=` ngay trên cần nó), chỉ chip thôi hiện.
   */
  it('xem ví dụ minh hoạ khi đang có mã thì chip mã tắt, nút "Nạp mẫu" trở lại — kể cả sau F5', async () => {
    seedActiveTicker('ty-so-sharpe');
    render(<Man spec={specOf('ty-so-sharpe')} />);
    await screen.findByRole('button', { name: /Đổi mã FPT/ });

    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));

    expect(screen.queryByRole('button', { name: /Đổi mã/ })).toBeNull();
    expect(screen.getByRole('button', { name: t('detail.loadPreset') })).not.toBeNull();
    cleanup();

    render(<Man spec={specOf('ty-so-sharpe')} />);
    await screen.findByRole('button', { name: t('detail.exampleLoaded') });
    expect(screen.queryByRole('button', { name: /Đổi mã/ })).toBeNull();
  });

  it('cùng mã trên `?ma=` thì chuỗi đã thay thắng VÀ chip vẫn tắt sau khi mã nạp xong', async () => {
    feed.snapshots.mockResolvedValue(new Map([['FPT', FPT_SNAPSHOT]]));
    window.history.replaceState({}, '', '/cong-thuc/ty-so-sharpe/?ma=FPT');

    render(<Man spec={specOf('ty-so-sharpe')} />);
    await screen.findByRole('button', { name: /Đổi mã FPT/ });
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    cleanup();
    feed.snapshots.mockClear();

    render(<Man spec={specOf('ty-so-sharpe')} />);
    // Nhánh `?ma=` chạy bất đồng bộ: chờ nó nạp mã xong rồi mới được kết luận về chip.
    await waitFor(() => {
      expect(feed.snapshots).toHaveBeenCalled();
    });
    await screen.findByRole('button', { name: t('detail.exampleLoaded') });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Đổi mã/ })).toBeNull();
    });
  });

  it('bấm Huỷ thì chuỗi cũng bị xoá, không quay về ở lần mở sau', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    // Có chuỗi đã cất thì mới có cái để xoá — nếu không ca này không chứng minh được gì.
    expect(window.sessionStorage.getItem(WORKING_SERIES_KEY)).not.toBeNull();

    await userEvent.click(screen.getByRole('button', { name: t('detail.cancel') }));
    cleanup();

    render(<Man spec={specOf('ty-so-sharpe')} />);
    expect(screen.getByTestId('result-text').textContent).toContain(NO_VALUE);
  });
});

/**
 * Bàn giao sang bảng WF-05 khi bấm "Mở bảng dữ liệu →".
 *
 * Chủ dự án bỏ nút "Áp dụng vào bảng dữ liệu" và chốt việc ấy chạy tự động: *"mặc định nếu click
 * vào Mở bảng dữ liệu thì khi chuyển sang sẽ lấy mã ticker đã thêm từ bên công thức"*.
 *
 * Điều đáng gác KHÔNG phải "có ghi hay không" — mà là hai ràng buộc giữ cho cú ghi đè này không
 * hoá thành mất mát âm thầm, vì bảng WF-05 là dữ liệu người dùng chủ động quản:
 *
 *   1. Không có chuỗi trên màn thì KHÔNG đụng tới bảng.
 *   2. Mã và chuỗi luôn đi cùng nhau — dán nhãn mã này lên chuỗi của mã khác đúng là loại "số sai
 *      mà trông có lý" mà FR-06 tồn tại để chặn.
 */
describe('WF-03 — mở bảng dữ liệu thì mang theo chuỗi và mã đang xem', () => {
  /** Link "Mở bảng dữ liệu →" — `<a>` thật, nên tìm theo vai link chứ không phải nút. */
  function moBang(): HTMLElement {
    return screen.getByRole('link', { name: t('detail.openDataTable') });
  }

  /** Một bảng WF-05 người dùng đã có sẵn. `SeriesRow` đòi đủ sáu trường, thiếu là bị lọc mất. */
  function bangCuaToi(code: string): void {
    window.localStorage.setItem(
      PRICE_SERIES_KEY,
      serializeStoredSeries({
        code,
        rows: [
          { date: '2026-01-02', open: null, high: null, low: null, close: 70_000, volume: null },
        ],
      }),
    );
  }

  it('nút "Áp dụng vào bảng dữ liệu" không còn — chỉ còn một lối', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);
    await napMa();

    expect(screen.queryByRole('button', { name: /Áp dụng vào bảng/ })).toBeNull();
    expect(moBang()).not.toBeNull();
  });

  it('nạp mẫu rồi bấm sang bảng thì bảng nhận đúng mã và đủ số phiên', async () => {
    render(<Man spec={specOf('ty-so-sharpe')} />);
    await napMa();

    await userEvent.click(moBang());

    const stored = parseStoredSeries(window.localStorage.getItem(PRICE_SERIES_KEY));
    expect(stored.code).toBe('FPT');
    // Mười phiên Finbox (chín phiên lịch sử + phiên của thị giá), từ 09/11/2026.
    expect(stored.rows).toHaveLength(10);
  });

  /*
   * Ràng buộc (1), và đây là rủi ro thật của đợt này: người dùng có sẵn một bảng gõ tay, mở một
   * công thức ăn chuỗi, KHÔNG nạp gì cả, rồi bấm thẳng sang bảng để xem lại nó. Thiếu nhánh
   * `bars !== null` thì đúng cú bấm ấy xoá trắng bảng của họ.
   *
   * Không dùng được `pe` cho ca này: công thức vô hướng vốn không có link "Mở bảng dữ liệu" nào
   * (đã có ca riêng ghim điều đó ở trên).
   */
  it('chưa nạp chuỗi nào thì KHÔNG đụng tới bảng đang có', async () => {
    bangCuaToi('VNM');

    render(<Man spec={specOf('ty-so-sharpe')} />);
    await userEvent.click(moBang());

    const stored = parseStoredSeries(window.localStorage.getItem(PRICE_SERIES_KEY));
    expect(stored.code).toBe('VNM');
    expect(stored.rows).toHaveLength(1);
  });

  /*
   * Ràng buộc (2). Chuỗi minh hoạ không phải của mã nào, nên nó phải sang bảng mà KHÔNG mang theo
   * một cái mã — kể cả khi bảng cũ đang gắn mã khác. Đây là chỗ dễ hỏng nhất: giữ lại `code` cũ
   * của bảng là dán nhãn "VNM" lên một chuỗi dựng sẵn để minh hoạ.
   */
  it('chuỗi minh hoạ sang bảng thì mã phải trống, không mượn mã cũ của bảng', async () => {
    bangCuaToi('VNM');

    render(<Man spec={specOf('ty-so-sharpe')} />);
    await userEvent.click(screen.getByRole('button', { name: t('detail.loadExample') }));
    await userEvent.click(moBang());

    const stored = parseStoredSeries(window.localStorage.getItem(PRICE_SERIES_KEY));
    expect(stored.code).toBe('');
    expect(stored.rows.length).toBeGreaterThan(1);
  });
});

/*
 * ── Bảng hằng số ra khỏi cột Số liệu, thành hàng riêng của thẻ gộp (06/10/2026) ──────────────
 *
 * Chủ dự án chụp màn `gia-hoa-von`: *"tại sao vẫn còn những phần mà để thừa không gian như
 * này"*. Bảng 4 hằng số đứng trong cột phải kéo thẻ cao thêm ~300px, còn khối Kết quả bên trái
 * chỉ cao ~100px, nên nửa trái của dải ấy trống hẳn.
 *
 * Luật hình nằm trong `@media (min-width: 1280px)`, thứ jsdom không chạy, nên ca kiểm gác ĐIỀU
 * KIỆN của luật ấy: bảng phải là cháu của cùng bọc chứa khối Kết quả thì `grid-column: 1 / -1`
 * mới với tới nó, và phải mang lớp `compact` thì nó mới chia hai cột.
 */
describe('WF-03 — bảng hằng số trải hết bề ngang thẻ gộp', () => {
  function khoiSoLieu(): HTMLElement {
    const heading = screen.getByRole('heading', { name: t('detail.inputs') });
    const section = heading.closest('section');
    if (section === null) throw new Error('Không tìm thấy khối Số liệu — kịch bản test đã đổi.');
    return section;
  }

  function bangHangSo(): HTMLElement {
    const heading = screen.getByRole('heading', { name: t('detail.constantsInUse') });
    const section = heading.closest('section');
    if (section === null) throw new Error('Không tìm thấy bảng hằng số — kịch bản test đã đổi.');
    return section;
  }

  it('bảng đứng ngoài <section> Số liệu, cùng cấp với khối Kết quả', () => {
    render(<Man spec={specOf('gia-hoa-von')} />);

    const khoi = bangHangSo();
    expect(khoiSoLieu().contains(khoi)).toBe(false);

    /* Cùng một bọc với khối Kết quả — tức cùng một lưới, nên trải được cả hai cột. */
    const ketQua = screen.getByRole('heading', { name: t('result.heading') }).closest('section');
    expect(khoi.parentElement?.parentElement).toBe(ketQua?.parentElement);

    /* Và vẫn đọc TRƯỚC Kết quả: mức đang áp là thứ dẫn tới con số, không phải chú thích sau nó. */
    expect(khoi.compareDocumentPosition(ketQua as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );

    expect(String(khoi.className)).toMatch(/compact/);
  });

  /*
   * Chiều NGƯỢC lại — bảng vẫn là phần đuôi của khối Số liệu ở khuôn một cột.
   *
   * Đúng một công thức trong 14 công thức tra hằng số đi nhánh ấy: `loi-nhuan-rong`, vì nó có thân
   * riêng (`hasCustomBody`) nên nằm ngoài khuôn gộp. 13 công thức còn lại đi nhánh trên. Ca này
   * ghim cả hai con số, nên một id rời khỏi `hasMergedCard()` — danh sách viết tay — là đỏ ở đây.
   */
  it('khuôn một cột: bảng vẫn nằm trong <section> Số liệu', () => {
    const tra = FORMULAS.filter((spec) => (spec.usesConstants ?? []).length > 0);
    expect(tra).toHaveLength(14);
    expect(tra.filter((spec) => !hasMergedCard(spec.id)).map((spec) => spec.id)).toEqual([
      'loi-nhuan-rong',
    ]);

    render(<Man spec={specOf('loi-nhuan-rong')} />);

    const khoi = bangHangSo();
    expect(khoiSoLieu().contains(khoi)).toBe(true);
    expect(String(khoi.className)).not.toMatch(/compact/);
  });
});

/*
 * ── Dòng thay số và công thức của đại lượng dẫn xuất đều là HÌNH VẼ (05/10/2026) ─────────────
 *
 * Chủ dự án chụp màn `tra-gop-nien-kim` và nêu hai lỗi trong một tin:
 *
 *   · dòng thay số *"đang hiển thị quá loạn khiến tôi là người code cũng khó hiểu"*, kèm luật —
 *     *"bên trên công thức đang biểu thị như nào thì ở chỗ này cũng cần hiển thị như vậy và chỉ là
 *     thay số liệu vào thôi"*;
 *   · khối "Từ các ô trên, công thức tính ra" bày hai con số có tên mà không nói chúng tính ra sao
 *     — *"nếu được tính ra thì công thức để tính đâu? tại sao chưa cho vào"*.
 *
 * Hai ca dưới đây gác chiều NGƯỢC của cả hai: chữ trơn không được quay lại. Không cửa gác nào khác
 * thấy được chuyện ấy — `formulas.test.ts` gác con số ĐÚNG, còn hình dạng thì chỉ ở đây.
 */
describe('WF-03 — dòng thay số vẽ thành hình, không in chữ trơn', () => {
  it('dải thay số là hình có phân số, không phải một dòng chữ', () => {
    render(<Man spec={specOf('tra-gop-nien-kim')} />);

    const dai = document.querySelector('[class*="substitution"]');
    expect(dai, 'không dựng dải thay số').not.toBeNull();

    /* Có cây vẽ, và cây ấy có ít nhất một phân số xếp tầng — đúng hình công thức ở đầu màn. */
    expect(dai?.querySelector('[data-cong-thuc]')).not.toBeNull();
    expect(dai?.querySelector('[class*="ctPhanSo"]')).not.toBeNull();

    /*
     * Chuỗi `÷ 100 ÷ 12` là dấu vết của mẫu CŨ: nó khai triển ký hiệu `i` ra ba phép tính ngay
     * giữa hình. Chủ dự án chốt thay ở mức ký hiệu, nên nó không được có mặt.
     */
    expect(dai?.textContent).not.toContain('÷ 100 ÷ 12');

    /* Trình đọc màn hình vẫn nghe được cả phép tính, kèm ngoặc của mẫu số. */
    const hinh = dai?.querySelector('[role="math"]');
    expect(hinh?.getAttribute('aria-label')).toContain('÷ ((1 + ');
  });

  /*
   * Sheet 201 (23/12/2026): hình viết `r = (…)^{1/t} − 1`, một TỶ LỆ, nên dải ra tỷ lệ rồi mới tới
   * con số %, không còn "× 100" mà hình không vẽ.
   */
  it('công thức trả %: dải ra số thập phân như hình rồi mới tới %', () => {
    render(<Man spec={specOf('cagr')} />);
    const ra = document.querySelector('[class*="substitutionRa"]')?.textContent ?? '';
    expect(ra).toMatch(/^= 0,\d+ = \d+(,\d+)? %$/);
    const dai = document.querySelector('[class*="substitution"]');
    expect(dai?.textContent).not.toContain('× 100');
    expect(dai?.textContent).not.toContain('÷ 100');
  });
});

/*
 * ── Dải thay số của công thức tra HẰNG SỐ THỊ TRƯỜNG (13/10/2026) ────────────────────────────
 *
 * Chủ dự án mở `roi-rong`, thấy `cagr` có dải `(200.000.000 ÷ 100.000.000)^(1 ÷ 5) − 1) × 100 = 14,87`
 * còn màn này thì không: *"công thức 'ROI ròng sau phí & thuế' đang không có áp dụng dữ liệu vào công
 * thức để tính toán như ảnh"*. Lý do là một cửa gác cấm hẳn 14 công thức tra hằng số có mẫu (xem
 * `formulas.test.ts`); nay mẫu nhắc tới hằng số bằng khoá và màn tra giá trị theo biểu phí đang chọn.
 *
 * `formulas.test.ts` gác con số ĐÚNG và việc dải đi theo biểu phí. Ba ca ở đây gác thứ chỉ tầng màn
 * thấy: dây nối từ `ctx` tới dải có thật, và dải hiện ra ở đủ 13 màn.
 */
describe('WF-03 — dải thay số của công thức tra hằng số thị trường', () => {
  function nhanCuaDai(): string | null {
    return (
      document.querySelector('[class*="substitution"] [role="math"]')?.getAttribute('aria-label') ??
      null
    );
  }

  /*
   * Ba con số 4.618.150 · 138.000 · 1.350 không nằm ở ô nhập nào: chúng là `L_rong`, `F_mua` và
   * `F_lk` của hình, tính từ bốn ô nhập và bốn mức của biểu phí mặc định. Ghim nguyên chuỗi để một
   * mức phí không tới được dải (ra `_ _` hay ra số của biểu phí khác) là đỏ ngay.
   */
  it('roi-rong: đúng hình của công thức, số lấy từ ô nhập và biểu phí', () => {
    render(<Man spec={specOf('roi-rong')} />);

    expect(nhanCuaDai()).toBe('4.618.150 ÷ (1.000 × 92.000 + 138.000 + 1.350) × 100 = 5,01');
  });

  /*
   * Mức phí vào hình ở dạng TỶ SỐ (0,0015), không phải "0,15%": hình viết `r_mua` như một tỷ lệ, và
   * 21 mẫu có sẵn đã đặt mọi tỷ lệ người dùng gõ theo đúng kiểu ấy. Khối "Đang tính theo các mức
   * sau" ngay phía trên dải vẫn in 0,15 %.
   */
  it('phi-giao-dich-mua: mức phí vào hình ở dạng tỷ số', () => {
    render(<Man spec={specOf('phi-giao-dich-mua')} />);

    expect(nhanCuaDai()).toBe('1.000 × 92.000 × 0,0015 = 138.000');
  });

  it('cả 13 công thức tra hằng số dùng thẻ gộp đều dựng dải', () => {
    const can = FORMULAS.filter(
      (spec) => (spec.usesConstants ?? []).length > 0 && hasMergedCard(spec.id),
    );
    expect(can).toHaveLength(13);

    for (const spec of can) {
      render(<Man spec={spec} />);
      expect(nhanCuaDai(), `${spec.id} — không dựng dải thay số`).not.toBeNull();
      cleanup();
    }
  });
});

/*
 * ── Nhóm ô lặp: thêm bớt đợt mua, thêm bớt kỳ (13/10/2026) ───────────────────────────────────────
 *
 * Chủ dự án chỉ vào khối Số liệu của `gia-von-trung-binh-dca`, lúc ấy khai cứng ba đợt: *"người
 * dùng muốn test mà muốn nhập thêm 4 5 6 ,.... đợt nữa thì sao ? … cần thêm một button nữa dùng để
 * tạo thêm ô nhập … tương tự với các công thức tương tự"*, rồi dặn thêm: *"vì giao diện có thay
 * đổi nên bạn cần thêm chức năng để giao diện thay đổi tương ứng"*.
 *
 * Phép tính của nhóm lặp đã có ca riêng ở `registry/repeat.test.ts`. Các ca dưới gác phần MÀN: ô
 * mới hiện đúng chỗ với đúng nhãn, mọi khối đọc danh sách ô (link chia sẻ, bản nháp) thấy cùng một
 * danh sách — trừ Bảng biến, chỉ mô tả nhóm 1 từ 20/10/2026 — và hai luật cũ không bị thủng: không ô nào thành số 0 lặng lẽ (FR-06),
 * và vào lại công thức thì về mặc định (ba đợt).
 */
describe('WF-03 — thêm bớt đợt mua và kỳ', () => {
  const DCA = 'gia-von-trung-binh-dca';
  const HINH_HOC = 'loi-suat-trung-binh-hinh-hoc';

  const khoiSoLieu = (): HTMLElement => screen.getByRole('region', { name: t('detail.inputs') });
  const nut = (name: RegExp): HTMLElement => within(khoiSoLieu()).getByRole('button', { name });
  const nutNeuCo = (name: RegExp): HTMLElement | null =>
    within(khoiSoLieu()).queryByRole('button', { name });
  const oSo = (): HTMLElement[] => within(khoiSoLieu()).getAllByRole('textbox');
  const ketQua = (): string => screen.getByTestId('result-text').textContent ?? '';
  const giaTri = (name: RegExp): string => (oNhap(name) as HTMLInputElement).value;

  async function go(name: RegExp, so: string): Promise<void> {
    await userEvent.clear(oNhap(name));
    await userEvent.type(oNhap(name), so);
    fireEvent.blur(oNhap(name));
  }

  it('mở ra vẫn ba đợt như cũ, biến đếm không có ô, và có hai nút Thêm / Bỏ', () => {
    render(<Man spec={specOf(DCA)} />);

    expect(oSo()).toHaveLength(6);
    expect(within(khoiSoLieu()).queryByRole('textbox', { name: /Số đợt mua/ })).toBeNull();
    expect(nut(/^Thêm đợt mua$/)).not.toBeNull();
    expect(nut(/^Bỏ đợt 3$/)).not.toBeNull();
    expect(ketQua()).toContain('35.294,12');
  });

  it('công thức không có nhóm lặp thì không có nút nào trong hai nút ấy', () => {
    render(<Man spec={specOf('pe')} />);

    expect(nutNeuCo(/^Thêm /)).toBeNull();
    expect(nutNeuCo(/^Bỏ /)).toBeNull();
  });

  it('Thêm đợt mua: hai ô của đợt 4 hiện ra mang số 0, ngay sau đợt 3, và kết quả chưa đổi', async () => {
    render(<Man spec={specOf(DCA)} />);
    await userEvent.click(nut(/^Thêm đợt mua$/));

    expect(giaTri(/^Tiền mua đợt 4/)).toBe('0');
    expect(giaTri(/^Giá mua đợt 4/)).toBe('0');
    expect(oSo()).toHaveLength(8);
    // Ô mới đứng cuối, tiền trước giá — đúng thứ tự của ba đợt khai sẵn.
    expect(oSo().slice(-4)).toEqual([
      oNhap(/^Tiền mua đợt 3/),
      oNhap(/^Giá mua đợt 3/),
      oNhap(/^Tiền mua đợt 4/),
      oNhap(/^Giá mua đợt 4/),
    ]);
    // 0 ở cả hai ô nghĩa là "chưa có đợt này": con số trên màn đứng yên cho tới khi gõ.
    expect(ketQua()).toContain('35.294,12');
    // Nút Bỏ nay gọi tên đợt vừa thêm.
    expect(nut(/^Bỏ đợt 4$/)).not.toBeNull();
    expect(nutNeuCo(/^Bỏ đợt 3$/)).toBeNull();
  });

  /*
   * FR-06 ở đúng chỗ dễ thủng nhất của gói này: đợt mới có tiền mà chưa có giá. Màn phải nói thẳng
   * ô nào còn thiếu, không được coi giá 0 là một mức giá rồi chia ra vô cực hay lặng lẽ bỏ đợt ấy.
   */
  it('đợt mới có tiền mà chưa có giá thì không ra số, và cảnh báo gọi đúng tên ô giá của đợt ấy', async () => {
    render(<Man spec={specOf(DCA)} />);
    await userEvent.click(nut(/^Thêm đợt mua$/));
    await go(/^Tiền mua đợt 4/, '10000000');

    expect(ketQua()).toContain(NO_VALUE);
    /*
     * Hai `role="alert"` từ 18/11/2026: thẻ lỗi (`data-ma-loi`) và câu đỏ dưới chính ô giá của đợt ấy
     * (`atField`). Cả hai đều phải gọi đúng đợt 4.
     */
    expect(document.querySelector('[data-ma-loi]')?.textContent).toContain('Giá mua đợt 4');
    expect(oNhap(/^Giá mua đợt 4/).getAttribute('aria-invalid')).toBe('true');

    await go(/^Giá mua đợt 4/, '20000');
    // 40.000.000 ÷ (200 + 250 + 400 + 500) cổ phiếu.
    expect(ketQua()).toContain('29.629,63');
  });

  /*
   * ĐẢO CHIỀU ngày 20/10/2026. Ca cũ ("Bảng biến kê cả ô của đợt vừa thêm") ghim đúng thứ chủ dự án
   * gọi là lỗi: mỗi lần bấm Thêm đợt mua, bảng mọc thêm hai hàng mang cùng câu "Nhập 0 nếu không có
   * đợt này." — _"chỉ cần mô tả đợt 1 là được rồi"_. Bảng nay chỉ có biến đếm và nhóm 1, như bài
   * hướng dẫn (`isLaterRepeatSlot`). Hàng chữ viết tay để thấy ngay nhãn nào đang bị cấm.
   */
  it('Bảng biến chỉ mô tả biến đếm và đợt 1, thêm đợt cũng không mọc hàng mới', async () => {
    render(<Man spec={specOf(DCA)} />);
    const bang = (): HTMLElement => screen.getByRole('table', { name: t('variable.tableCaption') });
    const hang = (): string[] =>
      within(bang())
        .getAllByRole('rowheader')
        .map((o) => o.textContent ?? '');
    const truoc = ['Số đợt mua', 'Tiền mua đợt 1 (C1)', 'Giá mua đợt 1 (P1)'];

    expect(hang()).toEqual(truoc);

    await userEvent.click(nut(/^Thêm đợt mua$/));
    expect(oSo()).toHaveLength(8);
    expect(hang()).toEqual(truoc);
  });

  it('lợi suất trung bình hình học: Bảng biến chỉ mô tả biến đếm và kỳ 1', () => {
    render(<Man spec={specOf(HINH_HOC)} />);
    const bang = screen.getByRole('table', { name: t('variable.tableCaption') });
    const hang = within(bang)
      .getAllByRole('rowheader')
      .map((o) => o.textContent ?? '');

    expect(hang).toHaveLength(2);
    expect(hang.join(' ')).not.toMatch(/kỳ 2|kỳ 3/);
  });

  it('Bỏ đợt: ô của đợt cuối rời màn, bỏ tới còn một đợt thì nút Bỏ cũng rời', async () => {
    render(<Man spec={specOf(DCA)} />);

    await userEvent.click(nut(/^Bỏ đợt 3$/));
    expect(within(khoiSoLieu()).queryByRole('textbox', { name: /Giá mua đợt 3/ })).toBeNull();
    // Hai đợt 10 triệu ở 50.000 và 40.000: 20.000.000 ÷ 450 cổ phiếu.
    expect(ketQua()).toContain('44.444,44');

    await userEvent.click(nut(/^Bỏ đợt 2$/));
    expect(oSo()).toHaveLength(2);
    expect(ketQua()).toContain('50.000');
    expect(nutNeuCo(/^Bỏ /)).toBeNull();
    expect(nut(/^Thêm đợt mua$/)).not.toBeNull();
  });

  it('bỏ một đợt rồi thêm lại: đợt ấy mở ra ở số 0, không mang lại số cũ', async () => {
    render(<Man spec={specOf(DCA)} />);
    await userEvent.click(nut(/^Bỏ đợt 3$/));
    await userEvent.click(nut(/^Thêm đợt mua$/));

    expect(giaTri(/^Tiền mua đợt 3/)).toBe('0');
    expect(giaTri(/^Giá mua đợt 3/)).toBe('0');
  });

  it('chạm trần 12 đợt thì nút Thêm khoá lại chứ không biến mất', async () => {
    render(<Man spec={specOf(DCA)} />);
    for (let i = 0; i < 9; i += 1) await userEvent.click(nut(/^Thêm đợt mua$/));

    expect(oSo()).toHaveLength(24);
    expect((nut(/^Thêm đợt mua$/) as HTMLButtonElement).disabled).toBe(true);
    expect(nut(/^Bỏ đợt 12$/)).not.toBeNull();
  });

  /*
   * Lưới ô của nhóm hai ô (tiền, giá) xếp mỗi đợt một hàng — lớp `.fieldsRepeat` cộng biến
   * `--o-moi-nhom`. jsdom không dàn trang, nên ca này chỉ giữ thứ CSS cần để làm việc ấy; bề ngang
   * thật thì `check:chrome` đo.
   */
  it('lưới ô mang số ô của một nhóm để mỗi đợt nằm trọn một hàng; nhóm một ô thì không', () => {
    render(<Man spec={specOf(DCA)} />);
    const luoi = oNhap(/^Tiền mua đợt 1/).closest<HTMLElement>('[style*="--o-moi-nhom"]');
    expect(luoi?.style.getPropertyValue('--o-moi-nhom')).toBe('2');
    cleanup();

    render(<Man spec={specOf(HINH_HOC)} />);
    expect(oNhap(/^Lợi suất kỳ 1/).closest('[style*="--o-moi-nhom"]')).toBeNull();
  });

  describe('lợi suất trung bình hình học', () => {
    it('không còn nhóm nút "2 kỳ / 3 kỳ"; số kỳ đổi bằng Thêm kỳ và Bỏ kỳ', async () => {
      render(<Man spec={specOf(HINH_HOC)} />);

      expect(nutNeuCo(/^[23] kỳ$/)).toBeNull();
      expect(oSo()).toHaveLength(3);
      expect(ketQua()).toContain('7,84');

      await userEvent.click(nut(/^Thêm kỳ$/));
      expect(giaTri(/^Lợi suất kỳ 4/)).toBe('0');
      // 0 % là một kỳ THẬT, nên kết quả đổi ngay: (1,10 × 0,95 × 1,20)^(1/4) − 1.
      expect(ketQua()).toContain('5,82');

      await go(/^Lợi suất kỳ 4/, '5');
      expect(ketQua()).toContain('7,12');
    });

    it('bỏ tới hai kỳ là mức thấp nhất', async () => {
      render(<Man spec={specOf(HINH_HOC)} />);
      await userEvent.click(nut(/^Bỏ kỳ 3$/));

      expect(oSo()).toHaveLength(2);
      expect(ketQua()).toContain('2,23');
      expect(nutNeuCo(/^Bỏ /)).toBeNull();
    });

    /*
     * Link chia sẻ và phép tính đã lưu TRƯỚC 13/10/2026 mang `periods` là 2 hoặc 3, do nhóm nút cũ
     * ghi ra, và luôn mang cả `r3`. Biến giữ nguyên khoá và nghĩa chính là để những link ấy mở ra
     * đúng con số người gửi đã thấy.
     */
    it('link cũ mang periods_2 mở ra đúng hai kỳ và bỏ qua số của kỳ ba', async () => {
      const url = ['/cong-thuc/', HINH_HOC, '/?so=periods_2~r1_10~r2_-5~r3_99'].join('');
      window.history.replaceState({}, '', url);
      render(<Man spec={specOf(HINH_HOC)} />);

      await screen.findByRole('button', { name: /^Thêm kỳ$/ });
      expect(oSo()).toHaveLength(2);
      expect(ketQua()).toContain('2,23');
    });
  });

  describe('đợt đã thêm đi cùng bộ số liệu', () => {
    const BON_DOT =
      'lots_4~amount1_10000000~price1_50000~amount2_10000000~price2_40000' +
      '~amount3_10000000~price3_25000~amount4_10000000~price4_20000';

    it('link ?so= mang bốn đợt mở ra đủ bốn đợt với đúng số', async () => {
      window.history.replaceState({}, '', ['/cong-thuc/', DCA, '/?so=', BON_DOT].join(''));
      render(<Man spec={specOf(DCA)} />);

      await within(khoiSoLieu()).findByRole('textbox', { name: /^Giá mua đợt 4/ });
      expect(giaTri(/^Giá mua đợt 4/)).toBe('20.000');
      expect(ketQua()).toContain('29.629,63');
    });

    it('link nói bốn đợt mà thiếu số của đợt bốn thì báo thiếu đúng ô, không tính thành 0', async () => {
      window.history.replaceState({}, '', ['/cong-thuc/', DCA, '/?so=lots_4'].join(''));
      render(<Man spec={specOf(DCA)} />);

      await within(khoiSoLieu()).findByRole('textbox', { name: /^Giá mua đợt 4/ });
      expect(ketQua()).toContain(NO_VALUE);
      expect(screen.getByRole('alert').textContent).toContain('Tiền mua đợt 4');
    });

    it('bấm Chia sẻ thì link mang cả biến đếm lẫn hai ô của đợt vừa thêm', async () => {
      const user = userEvent.setup();
      render(<Man spec={specOf(DCA)} />);
      await user.click(nut(/^Thêm đợt mua$/));
      await go(/^Tiền mua đợt 4/, '5000000');
      await go(/^Giá mua đợt 4/, '30000');

      await user.click(screen.getByRole('button', { name: t('detail.shareLink') }));
      const link = await navigator.clipboard.readText();

      expect(link).toContain('lots_4');
      expect(link).toContain('amount4_5000000');
      expect(link).toContain('price4_30000');
    });

    /*
     * Hai nửa của luật lượt xem (13/10/2026), trên chính thứ gói này thêm vào. `cleanup()` rồi
     * `render()` là F5: đợt đã thêm phải còn. Thêm `sangManKhac()` là đã ghé màn khác: về ba đợt.
     */
    it('F5 trong lượt xem giữ đợt đã thêm; sang màn khác rồi vào lại thì về ba đợt', async () => {
      render(<Man spec={specOf(DCA)} />);
      await userEvent.click(nut(/^Thêm đợt mua$/));
      await go(/^Tiền mua đợt 4/, '5000000');
      await go(/^Giá mua đợt 4/, '30000');
      cleanup();

      render(<Man spec={specOf(DCA)} />);
      await within(khoiSoLieu()).findByRole('textbox', { name: /^Giá mua đợt 4/ });
      expect(giaTri(/^Tiền mua đợt 4/)).toBe('5.000.000');
      cleanup();

      sangManKhac();
      render(<Man spec={specOf(DCA)} />);
      await screen.findByRole('region', { name: t('detail.inputs') });
      expect(oSo()).toHaveLength(6);
      expect(nut(/^Bỏ đợt 3$/)).not.toBeNull();
      expect(ketQua()).toContain('35.294,12');
    });
  });
});

/*
 * Nút Chia sẻ mở bảng chia sẻ CỦA ĐIỆN THOẠI dưới 1024px (19/10/2026). jsdom không có
 * `navigator.share` lẫn `matchMedia`, nên mỗi ca tự gắn hai thứ ấy SAU khi dựng màn — màn đọc chúng
 * lúc bấm — và `afterEach` gỡ đi, để không ca nào khác thấy một chiếc điện thoại.
 */
describe('Chia sẻ — dưới 1024px mở bảng chia sẻ của điện thoại', () => {
  const PE = 'pe';

  function datKho(rong: number): void {
    window.matchMedia = vi.fn((q: string) => ({
      matches: /min-width:\s*1024px/.test(q) ? rong >= 1024 : false,
      media: q,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }

  function datShare(impl: (data: ShareData) => Promise<void>) {
    const share = vi.fn(impl);
    Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: share });
    return share;
  }

  const nutChiaSe = (): HTMLElement => screen.getByRole('button', { name: t('detail.shareLink') });

  afterEach(() => {
    Reflect.deleteProperty(window, 'matchMedia');
    Reflect.deleteProperty(navigator, 'share');
  });

  it('gọi navigator.share với tên công thức và link mang bộ số; không sao chép, nút giữ chữ', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf(PE)} />);
    const ghi = vi.spyOn(navigator.clipboard, 'writeText');
    datKho(390);
    const share = datShare(() => Promise.resolve());

    await user.click(nutChiaSe());

    await waitFor(() => {
      expect(share).toHaveBeenCalledTimes(1);
    });
    const duLieu = share.mock.calls[0]?.[0];
    expect(duLieu?.title).toBe(specOf(PE).name.vi);
    expect(duLieu?.url).toContain('so=');
    expect(ghi).not.toHaveBeenCalled();
    expect(screen.queryByText(t('detail.shareCopied'))).toBeNull();
    expect(nutChiaSe()).not.toBeNull();
  });

  it('người dùng đóng bảng (AbortError) thì dừng, không sao chép thay', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf(PE)} />);
    const ghi = vi.spyOn(navigator.clipboard, 'writeText');
    datKho(390);
    const share = datShare(() => Promise.reject(new DOMException('Đã huỷ', 'AbortError')));

    await user.click(nutChiaSe());

    await waitFor(() => {
      expect(share).toHaveBeenCalledTimes(1);
    });
    expect(ghi).not.toHaveBeenCalled();
    expect(nutChiaSe()).not.toBeNull();
  });

  it('bảng hỏng vì lý do khác thì rơi sang sao chép', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf(PE)} />);
    datKho(390);
    datShare(() => Promise.reject(new DOMException('Chặn', 'NotAllowedError')));

    await user.click(nutChiaSe());

    await screen.findByText(t('detail.shareCopied'));
    expect(nutChiaSe()).not.toBeNull();
    expect(await navigator.clipboard.readText()).toContain('so=');
  });

  it('điện thoại không có navigator.share thì sao chép như cũ', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf(PE)} />);
    datKho(390);

    await user.click(nutChiaSe());

    await screen.findByText(t('detail.shareCopied'));
  });

  it('từ 1024px vẫn sao chép, kể cả khi trình duyệt có navigator.share', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf(PE)} />);
    datKho(1440);
    const share = datShare(() => Promise.resolve());

    await user.click(nutChiaSe());

    await screen.findByText(t('detail.shareCopied'));
    expect(share).not.toHaveBeenCalled();
  });

  /*
   * Chủ dự án (23/10/2026): bấm Chia sẻ thì lời báo là một dải nhỏ ở đáy màn hình tầm 5 giây, KHÔNG
   * đổi nút. Ba điều cần giữ: nút giữ nguyên tên "Chia sẻ" suốt thời gian đó; dải là `role="status"` để
   * trình đọc màn hình đọc to; và nó tự tắt đúng sau 5 giây, không sớm hơn.
   */
  it('sao chép xong: nút giữ nguyên, có dải thông báo, dải tự tắt sau 5 giây', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<Man spec={specOf(PE)} />);
      datKho(1440);

      await user.click(nutChiaSe());

      const thongBao = await screen.findByText(t('detail.shareCopied'));
      expect(thongBao.getAttribute('role')).toBe('status');
      expect(nutChiaSe().textContent).toBe(t('detail.shareLink'));
      expect(screen.queryByRole('button', { name: t('detail.shareCopied') })).toBeNull();

      act(() => {
        vi.advanceTimersByTime(4500);
      });
      expect(screen.queryByText(t('detail.shareCopied'))).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.queryByText(t('detail.shareCopied'))).toBeNull();
      expect(nutChiaSe()).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('gửi xong qua bảng thì công thức chuỗi giá vẫn nói chuỗi giá không đi theo link', async () => {
    const user = userEvent.setup();
    render(<Man spec={specOf('sma-n-phien')} />);
    datKho(390);
    datShare(() => Promise.resolve());

    await user.click(nutChiaSe());

    expect(await screen.findByText(t('detail.shareNoSeries'))).not.toBeNull();
  });
});

/*
 * Chế độ EN: hình công thức không còn chữ Việt (05/11/2026). Chủ dự án chuyển sang tiếng Anh, chụp dòng
 * "Values" của khối Ví dụ ("Tổng nợ phải trả is FPT's total liabilities…") rồi hình Giá mục tiêu với
 * `P_{mục tiêu}`. Đếm trên MỌI `<math>` của màn: thẻ Công thức, bảng ký hiệu, dòng Thay số của Ví dụ.
 * `textContent` của một `<math>` gồm cả `<annotation>` chứa nguyên chuỗi LaTeX, nên chữ Việt KaTeX bẻ
 * thành dấu chồng (`<mover>`) vẫn bị bắt ở đó.
 */
describe('chế độ EN: hình công thức và ký hiệu sang tiếng Anh', () => {
  const DAU_VIET = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

  it.each([
    ['no-tren-von-chu', 'Total liabilities'],
    ['gia-muc-tieu', 'target'],
    ['gia-hoa-von', 'buy'],
  ])('%s: mọi <math> trên màn không còn chữ Việt, có "%s"', async (id, chuAnh) => {
    window.localStorage.setItem('ffb.prefs.v1', JSON.stringify({ locale: 'en' }));
    const spec = specOf(id);
    const viDu = viDuGiaiFor(id);
    render(
      <PreferencesProvider>
        <FormulaDetail
          spec={spec}
          modules={nhomCua(spec)}
          asOf={AS_OF}
          notation={buildNotationView(spec)}
          {...(viDu === undefined ? {} : { viDu })}
        />
      </PreferencesProvider>,
    );

    await waitFor(() => {
      const toan = [...document.querySelectorAll('math')].map((m) => m.textContent ?? '');
      expect(toan.join(' ')).toContain(chuAnh);
    });
    const toan = [...document.querySelectorAll('math')].map((m) => m.textContent ?? '');
    for (const chu of toan) expect(DAU_VIET.test(chu), chu).toBe(false);
  });

  it('chế độ VI vẫn in hình tiếng Việt', () => {
    const spec = specOf('no-tren-von-chu');
    render(
      <PreferencesProvider>
        <FormulaDetail
          spec={spec}
          modules={nhomCua(spec)}
          asOf={AS_OF}
          notation={buildNotationView(spec)}
        />
      </PreferencesProvider>,
    );
    const toan = [...document.querySelectorAll('math')].map((m) => m.textContent ?? '').join(' ');
    expect(toan).toContain('Tổng nợ phải trả');
    expect(toan).not.toContain('Total liabilities');
  });
});

/*
 * Khối "Câu hỏi thường gặp" (10/11/2026): chủ dự án chọn đặt SAU "Ví dụ thực tế", TRƯỚC "Nguồn tham
 * khảo", và công thức chưa có câu nào thì không có khối. Dữ liệu thật đọc lúc build ở `page.tsx`; ca
 * này dựng màn với bộ câu giả để chốt chỗ đứng.
 */
describe('khối Câu hỏi thường gặp trên màn chi tiết', () => {
  const HAI_CAU: ReadonlyArray<CauHoiThuongGap> = [
    {
      hoi: { vi: 'P/E âm có ý nghĩa gì không?', en: 'Does a negative P/E mean anything?' },
      nguyenVan: 'cho em hỏi P/E âm',
      nguon: { url: 'https://example.com/threads/1', ten: 'F319', noi: 'dien-dan', vietnam: true },
    },
    {
      hoi: { vi: 'Nên dùng EPS quá khứ hay dự phóng?', en: 'Trailing or forward EPS?' },
      nguyenVan: 'trailing or forward EPS for P/E',
      nguon: {
        url: 'https://example.com/q/2',
        ten: 'Money StackExchange',
        noi: 'hoi-dap',
        vietnam: false,
      },
      traLoi: { vi: 'Tuỳ mục đích so sánh.', en: 'It depends on the comparison.' },
    },
  ];

  it('đứng sau Ví dụ thực tế và trước Nguồn tham khảo', () => {
    const spec = specOf('pe');
    render(
      <FormulaDetail
        spec={spec}
        modules={nhomCua(spec)}
        asOf={AS_OF}
        notation={buildNotationView(spec)}
        hoiDap={HAI_CAU}
      />,
    );
    const tieuDe = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent ?? '');
    const viTri = (chu: string) => tieuDe.findIndex((x) => x === chu);
    expect(viTri(t('faq.title'))).toBeGreaterThan(viTri(t('example.title')));
    expect(viTri(t('faq.title'))).toBeLessThan(viTri(t('source.title')));
    expect(screen.getByText('P/E âm có ý nghĩa gì không?')).not.toBeNull();
    expect(screen.getByText(t('faq.noAnswer'))).not.toBeNull();
  });

  it('không có câu nào thì không có khối', () => {
    const spec = specOf('pe');
    render(
      <FormulaDetail
        spec={spec}
        modules={nhomCua(spec)}
        asOf={AS_OF}
        notation={buildNotationView(spec)}
      />,
    );
    expect(screen.queryByRole('heading', { name: t('faq.title') })).toBeNull();
  });
});

/*
 * ── Giữ số trong MỘT chuỗi móc nối (25/11/2026) ───────────────────────────────────────────────
 *
 * Bấm "Mở màn riêng của bước này" sang công thức nguồn là một lượt xem mới theo luật 13/10, nên số
 * sửa ở nguồn mất và công thức nhận cũng về mặc định. Chủ dự án chọn giữ số trong cùng chuỗi; ra khỏi
 * chuỗi vẫn về mặc định. `cleanup()` + `render()` là đi sang màn kế (dấu lượt xem còn nguyên, vì
 * tracker của AppShell không chạy ở đây), `sangManKhac()` là ghé danh sách.
 */
describe('chuỗi móc nối — số được giữ khi đi qua lại giữa các công thức cùng chuỗi', () => {
  it('sửa beta ở màn CAPM rồi sang Mô hình Gordon: ô nhận số mới', async () => {
    manNangCao(specOf('capm'));
    await screen.findByRole('region', { name: t('detail.inputs') });
    const beta = oNhap(/Hệ số beta/);
    await userEvent.clear(beta);
    await userEvent.type(beta, '2');

    cleanup();
    manNangCao(specOf('mo-hinh-gordon'));

    // 3,5 + 2 × 8 = 19,5% — không phải 13,1% của bộ mặc định.
    expect(((await screen.findByText(/↳ CAPM/)) as HTMLElement).isConnected).toBe(true);
    expect((oNhap(/Suất sinh lợi yêu cầu/) as HTMLInputElement).value).toBe('19,5');
  });

  it('sửa beta trong thẻ bước của Gordon rồi mở màn CAPM: màn ấy mang đúng số đó', async () => {
    manNangCao(specOf('mo-hinh-gordon'));
    const khoi = await screen.findByRole('region', { name: t('chain.title') });
    const beta = within(khoi).getByRole('textbox', { name: /Hệ số beta/ });
    await userEvent.clear(beta);
    await userEvent.type(beta, '2');

    cleanup();
    manNangCao(specOf('capm'));

    await screen.findByRole('region', { name: t('detail.inputs') });
    expect((oNhap(/Hệ số beta/) as HTMLInputElement).value).toBe('2');
  });

  it('quay lại Gordon sau khi sửa ở CAPM: số sửa ở nguồn vẫn còn', async () => {
    manNangCao(specOf('mo-hinh-gordon'));
    const khoi = await screen.findByRole('region', { name: t('chain.title') });
    const beta = within(khoi).getByRole('textbox', { name: /Hệ số beta/ });
    await userEvent.clear(beta);
    await userEvent.type(beta, '2');

    cleanup();
    manNangCao(specOf('capm'));
    await screen.findByRole('region', { name: t('detail.inputs') });
    cleanup();
    manNangCao(specOf('mo-hinh-gordon'));

    await screen.findByText(/↳ CAPM/);
    expect((oNhap(/Suất sinh lợi yêu cầu/) as HTMLInputElement).value).toBe('19,5');
  });

  it('ra khỏi chuỗi (ghé danh sách) rồi vào lại thì về mặc định', async () => {
    manNangCao(specOf('capm'));
    await screen.findByRole('region', { name: t('detail.inputs') });
    const beta = oNhap(/Hệ số beta/);
    await userEvent.clear(beta);
    await userEvent.type(beta, '2');

    cleanup();
    sangManKhac();
    manNangCao(specOf('mo-hinh-gordon'));

    await screen.findByText(/↳ CAPM/);
    expect((oNhap(/Suất sinh lợi yêu cầu/) as HTMLInputElement).value).toBe('13,1');
  });
});

describe('chuỗi EPS cơ bản → P/E (nối thật, 25/11/2026)', () => {
  it('Nâng cao: ô EPS của P/E nhận số từ EPS cơ bản và ghi tên nguồn', async () => {
    manNangCao(specOf('pe'));

    expect(await screen.findByText(/↳ EPS cơ bản/)).not.toBeNull();
    const khoi = screen.getByRole('region', { name: t('chain.title') });
    expect(khoi.querySelector('#chain-step-eps-co-ban')).not.toBeNull();
  });

  it('Cơ bản: P/E vẫn là ô EPS gõ thẳng, không có khối chuỗi', () => {
    render(<Man spec={specOf('pe')} />);

    expect(screen.queryByRole('region', { name: t('chain.title') })).toBeNull();
    expect((oNhap(/EPS/) as HTMLInputElement).value).toBe('6.050');
  });

  it('sửa lợi nhuận ở thẻ EPS cơ bản thì EPS của P/E đổi theo', async () => {
    manNangCao(specOf('pe'));
    const khoi = await screen.findByRole('region', { name: t('chain.title') });
    const truoc = (oNhap(/EPS/) as HTMLInputElement).value;

    const loiNhuan = within(khoi).getByRole('textbox', { name: /Lợi nhuận sau thuế/ });
    await userEvent.clear(loiNhuan);
    await userEvent.type(loiNhuan, '1000');

    expect((oNhap(/EPS/) as HTMLInputElement).value).not.toBe(truoc);
  });
});

/*
 * Mọi công thức nhận số từ công thức khác ở chế độ Nâng cao: khối chuỗi có mặt và kết quả mặc định
 * tính được — nguồn nào hỏng ở số mặc định thì công thức nhận sẽ mở ra bằng `_ _` kế thừa lỗi (FR-06).
 */
describe('mọi công thức nhận số (FR-15) mở ra ở Nâng cao với kết quả mặc định tính được', () => {
  const NHAN = Object.values(FORMULA_GROUPS)
    .flat()
    .map((m) => m.spec)
    .filter((s) => (s.dependsOn ?? []).length > 0);

  it('có 17 công thức nhận số', () => {
    expect(NHAN).toHaveLength(17);
  });

  for (const spec of NHAN) {
    it(`${spec.id}: có khối chuỗi và kết quả mặc định là một con số`, async () => {
      manNangCao(spec);

      expect(await screen.findByRole('region', { name: t('chain.title') })).not.toBeNull();
      const ketQua = screen.getByTestId('result-text').textContent ?? '';
      expect(ketQua, spec.id).not.toMatch(/_ _|NaN|Infinity/);
      expect(ketQua, spec.id).toMatch(/\d/);
    });
  }
});
