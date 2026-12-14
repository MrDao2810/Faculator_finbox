import type { SeriesRow } from '../price-series';
import type { ExampleDataset } from '../registry/types';

/**
 * Tầng DOMAIN — cửa nạp trễ của ba chuỗi giá ví dụ (FPT, VN-Index, STB, 250 phiên mỗi chuỗi).
 *
 * Vì sao có file này (14/12/2026, giai đoạn C mục 2 của `docs/ROADMAP.md`): bảng 250 phiên nằm ở
 * `market-series-2026.ts`, khoảng 13 kB gzip. Năm file nhóm công thức chuỗi từng import thẳng các
 * mảng ấy vào `spec.example`, nên chunk nhóm (tải sẵn trên mọi trang của nhóm) chở cả bảng, dù chỉ
 * nút "Xem ví dụ minh hoạ" cần đến nó. Nay `spec.example.series` / `bars` / `marketSeries` và
 * `dataset.rows` là GETTER đọc kho ở đây; kho chỉ đầy khi module dữ liệu đã chạy, và lối duy nhất
 * phía trình duyệt là `napChuoiViDu()` (một `import()` trần, cùng khuôn `loadLocale`).
 *
 * Ba luật:
 *
 * · **Đọc getter khi kho còn trống thì NÉM lỗi**, không trả `undefined`. `undefined` sẽ làm màn lặng
 *   lẽ ẩn nút ví dụ hay tính sai không chuỗi; ném thì một lối đọc sót lộ ra ngay ở test. Muốn hỏi
 *   "công thức này có ví dụ chuỗi không" thì đọc `example.dataset` (siêu dữ liệu nhẹ, luôn có) hoặc
 *   `coChuoiViDu()` / `coChuoiThiTruong()` dưới đây, không đọc mảng.
 * · **Module dữ liệu tự đăng ký khi được import**, nên mọi chỗ import tĩnh nó (test, phần chỉ chạy
 *   lúc build như `huong-dan/bieu-do/ke-hoach.ts`) có sẵn dữ liệu mà không phải gọi gì. Chỉ client
 *   phải `await napChuoiViDu()`.
 * · File này KHÔNG import tĩnh `market-series-2026.ts`; ngược lại thì được (nó import `dangKyChuoiViDu`).
 */

export interface KhoChuoiViDu {
  FPT_BARS: ReadonlyArray<SeriesRow>;
  FPT_PHIEN: ReadonlyArray<number>;
  VNINDEX_BARS: ReadonlyArray<SeriesRow>;
  VNINDEX_PHIEN: ReadonlyArray<number>;
  STB_BARS: ReadonlyArray<SeriesRow>;
  STB_PHIEN: ReadonlyArray<number>;
}

export type MaChuoiViDu = 'FPT' | 'VNINDEX' | 'STB';

let kho: KhoChuoiViDu | null = null;

/** Gọi đúng một chỗ: cuối `market-series-2026.ts`. */
export function dangKyChuoiViDu(duLieu: KhoChuoiViDu): void {
  kho = duLieu;
}

export function daNapChuoiViDu(): boolean {
  return kho !== null;
}

/** Nạp bảng 250 phiên nếu chưa có. Lần sau trả ngay (module đã nằm trong bộ nhớ). */
export async function napChuoiViDu(): Promise<void> {
  if (kho !== null) return;
  await import('./market-series-2026');
}

function layKho(): KhoChuoiViDu {
  if (kho === null) {
    throw new Error(
      'Chuỗi giá ví dụ chưa nạp: gọi napChuoiViDu() trước khi đọc example.series/bars/marketSeries.',
    );
  }
  return kho;
}

/** Giá đóng cửa 250 phiên của một chuỗi, phiên cũ trước. */
export function phienViDu(ma: MaChuoiViDu): ReadonlyArray<number> {
  const k = layKho();
  return ma === 'FPT' ? k.FPT_PHIEN : ma === 'VNINDEX' ? k.VNINDEX_PHIEN : k.STB_PHIEN;
}

/** Nến OHLCV 250 phiên của một chuỗi, ngày ISO, phiên cũ trước. */
export function nenViDu(ma: MaChuoiViDu): ReadonlyArray<SeriesRow> {
  const k = layKho();
  return ma === 'FPT' ? k.FPT_BARS : ma === 'VNINDEX' ? k.VNINDEX_BARS : k.STB_BARS;
}

/** Bộ dữ liệu FPT cho nút và chip ví dụ. `rows` đọc kho. */
export const FPT_2026: ExampleDataset = {
  name: 'FPT',
  label: { vi: 'số liệu FPT', en: 'FPT data' },
  ticker: 'FPT',
  get rows() {
    return nenViDu('FPT');
  },
};

/** Bộ dữ liệu VN-Index cho nút và chip ví dụ. */
export const VNINDEX_2026: ExampleDataset = {
  name: 'VN-Index',
  label: { vi: 'số liệu VN-Index', en: 'VN-Index data' },
  ticker: undefined,
  get rows() {
    return nenViDu('VNINDEX');
  },
};

/** Bộ dữ liệu STB, riêng cho ví dụ Hệ số biến thiên (lý do ở docblock `market-series-2026.ts`). */
export const STB_2026: ExampleDataset = {
  name: 'STB',
  label: { vi: 'số liệu STB', en: 'STB data' },
  ticker: 'STB',
  get rows() {
    return nenViDu('STB');
  },
};

/**
 * Ví dụ này có khai chuỗi giá không (`series` hoặc `bars`), hỏi mà KHÔNG đọc getter. Dùng `in`
 * chứ không so `!== undefined`: so là gọi getter, mà getter ném khi kho còn trống.
 */
export function coChuoiViDu(example: object): boolean {
  return 'series' in example || 'bars' in example;
}

/** Ví dụ này có khai chuỗi VN-Index riêng (`marketSeries`) không — hiện chỉ `beta`. */
export function coChuoiThiTruong(example: object): boolean {
  return 'marketSeries' in example;
}
