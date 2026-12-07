/**
 * Tầng DATA — bộ số liệu mẫu (gói WBS 2.5.1).
 *
 * TOÀN BỘ LÀ SỐ THẬT từ 07/12/2026. Số liệu cơ bản (EPS, giá trị sổ sách, số CP, lợi nhuận ròng, cổ
 * tức) đọc từ `LIVE_FUNDAMENTALS` (Finbox_v2, `npm run gen:live-fundamentals`); 248 phiên giá (mở,
 * cao, thấp, đóng chưa điều chỉnh, khối lượng khớp lệnh) đọc từ `PRESET_BARS`, và chuỗi VN-Index
 * từ `VN_INDEX_CLOSES` (VNDirect, `npm run gen:preset-bars`), chung một dãy ngày `PRESET_BAR_DATES`
 * kết thúc ở phiên của lần sinh số liệu Finbox. Vì vậy `isDraft: false`.
 *
 * Trước ngày ấy 247 phiên trước phiên cuối là bước ngẫu nhiên có hạt giống (PRNG), neo phiên cuối
 * vào thị giá Finbox, và chuỗi VN-Index cũng PRNG; bộ mẫu mang `isDraft: true`. Chủ dự án chọn thay
 * bằng số thật (Đợt 1 của lộ trình 07/12/2026).
 *
 * Giá phiên cuối là GIÁ ĐÓNG CỬA của VNDirect, không phải `priceVnd` của Finbox: Finbox đọc giá lúc
 * sinh file (11:36 sáng 08/09/2026, giữa phiên), nên 22/27 mã lệch vài trăm ₫ so với giá đóng cửa
 * (danh sách trong docblock của `preset-bars.generated.ts`). Mọi công thức ăn `price` đọc
 * `bars[last].close` (`preset-inputs.ts`), nên giá đóng cửa là con số thống nhất với cả chuỗi giá
 * lẫn biểu đồ.
 *
 * ⚠ FILE NẶNG: `preset-bars.generated.ts` là ~69 kB gzip. Module này chỉ được nạp ở nơi thật sự cần
 * bộ mẫu (sheet "Nạp mẫu" của `/du-lieu/`, qua `import()`). Màn chi tiết công thức KHÔNG import nó:
 * VN-Index và phần nhận diện ô lấy từ `sample-light.ts`.
 *
 * `equity` (vốn chủ sở hữu) vẫn SUY RA bằng `bookValuePerShare × sharesOutstanding` — Finbox_v2
 * không có field vốn chủ sở hữu tuyệt đối, xem docblock `scripts/gen-live-fundamentals.mjs`.
 */

import {
  LIVE_FUNDAMENTALS,
  LIVE_FUNDAMENTALS_FETCHED_AT,
  LIVE_TICKER_META,
} from './live-fundamentals.generated';
import { PRESET_BARS } from './preset-bars.generated';
import { VN_INDEX_BARS } from './sample-light';
import { PRESET_CONTRACT_VERSION } from './types';
import type { DailyBar, Fundamentals, Preset } from './types';
import { PRESET_BAR_DATES } from './vn-index-bars.generated';

export { VN_INDEX_BARS };

/** Số phiên của mọi chuỗi trong bộ mẫu — đúng con số ghi trên dòng mô tả. */
const SESSION_COUNT = PRESET_BAR_DATES.length;

/** Các phiên thật của một mã, cũ tới mới. Thiếu mã trong file sinh là lỗi của lần sinh: dừng hẳn. */
function realBars(code: string): DailyBar[] {
  const cols = PRESET_BARS[code];
  if (cols === undefined) {
    throw new Error(
      `Thiếu chuỗi giá thật cho mã ${code} trong preset-bars.generated.ts - chạy lại ` +
        '`npm run gen:preset-bars`.',
    );
  }
  return PRESET_BAR_DATES.map((date, i) => ({
    date,
    open: cols.o[i] ?? null,
    high: cols.h[i] ?? null,
    low: cols.l[i] ?? null,
    close: cols.c[i] ?? 0,
    volume: cols.v[i] ?? null,
  }));
}

/** Tra một mã trong file sinh, báo lỗi rõ ràng thay vì âm thầm để `undefined` lọt vào Preset. */
function liveEntry(code: string): {
  fundamentals: Fundamentals;
  name: string;
  industry: string;
} {
  const fundamentals = LIVE_FUNDAMENTALS[code];
  const meta = LIVE_TICKER_META[code];
  if (fundamentals === undefined || meta === undefined) {
    throw new Error(
      `Thiếu số liệu thật cho mã ${code} trong live-fundamentals.generated.ts - chạy lại ` +
        '`npm run gen:live-fundamentals`.',
    );
  }
  return { fundamentals, name: meta.name, industry: meta.industry };
}

function preset(code: string): Preset {
  const { fundamentals, name, industry } = liveEntry(code);

  return {
    version: PRESET_CONTRACT_VERSION,
    code,
    name,
    industry: industry === '' ? undefined : industry,
    meta: `${fundamentals.period} · ${SESSION_COUNT} phiên giá`,
    fundamentals,
    bars: realBars(code),
    isDraft: false,
    fundamentalsAsOf: LIVE_FUNDAMENTALS_FETCHED_AT,
  };
}

/**
 * Bốn mã WF-10 — bộ mặc định khi công thức không ăn số liệu của mã nào, nên phép chọn theo công
 * thức không có gì để xếp hạng. Cũng là bộ bị ghim trong `provider.test.ts` và `charts.test.tsx`,
 * và là bộ mà `gen-live-fundamentals.mjs` bắt buộc phải lấy được.
 */
export const WF10_CODES: ReadonlyArray<string> = ['FPT', 'HPG', 'VNM', 'MWG'];

/**
 * Kho mã mẫu — bốn mã WF-10 đứng trước, phần còn lại theo thứ tự file sinh (đã xếp theo ngành).
 *
 * Danh sách mã do `scripts/gen-live-fundamentals.mjs` quyết định, không viết tay ở đây: một mã bị
 * bỏ vì thiếu dữ liệu (xem docblock script) thì file này tự hụt theo, không để lại một dòng gọi
 * `preset('XYZ')` nổ lúc dựng module.
 */
export const SAMPLE_PRESETS: ReadonlyArray<Preset> = [
  ...WF10_CODES,
  ...Object.keys(LIVE_TICKER_META).filter((code) => !WF10_CODES.includes(code)),
].map(preset);
