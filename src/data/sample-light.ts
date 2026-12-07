/**
 * Phần NHẸ của bộ mẫu — thứ màn chi tiết công thức cần mà không được kéo theo ~69 kB giá của 27 mã
 * (`preset-bars.generated.ts`, chỉ `samples.ts` đọc, và `samples.ts` chỉ nạp ở sheet "Nạp mẫu" của
 * `/du-lieu/`). Tách ngày 07/12/2026, khi bộ mẫu chuyển từ PRNG sang số thật: trước đó cả bộ được
 * DỰNG bằng vài dòng code nên nằm trên mọi trang chi tiết cũng chỉ tốn ~5 kB.
 *
 * Ba thứ ở đây:
 *  - `VN_INDEX_BARS`: VN-Index thật (chỉ giá đóng cửa), chuỗi thị trường mặc định của Beta (FR-17).
 *  - `SAMPLE_SHAPE_PRESET`: một "khuôn" mã để biết công thức có ô nào một mã điền được hay không.
 *  - `seriesMatchesVnIndex()`: chuỗi giá đang dùng có cùng ngày với VN-Index mặc định hay không.
 */

import { LIVE_FUNDAMENTALS, LIVE_TICKER_META } from './live-fundamentals.generated';
import { PRESET_CONTRACT_VERSION } from './types';
import type { DailyBar, Preset } from './types';
import { PRESET_BAR_DATES, VN_INDEX_CLOSES } from './vn-index-bars.generated';

/**
 * Chuỗi phiên VN-Index — CỐ ĐỊNH, không phải một mã để tìm hay chọn qua PresetSheet.
 *
 * Dùng riêng cho công thức Beta (`ctx.marketSeries`, xem docblock ở `calc/types.ts`). Số thật từ
 * VNDirect (`npm run gen:preset-bars`), cùng dãy ngày với 27 mã của bộ mẫu, nên Beta của một mã mẫu
 * ghép đúng từng phiên. Chỉ có giá đóng cửa: Beta chỉ đọc nó, và file này nằm trên mọi trang chi tiết.
 */
export const VN_INDEX_BARS: ReadonlyArray<DailyBar> = PRESET_BAR_DATES.map((date, i) => ({
  date,
  open: null,
  high: null,
  low: null,
  close: VN_INDEX_CLOSES[i] ?? 0,
  volume: null,
}));

/**
 * Khuôn một mã, CHỈ để hỏi "công thức này có ô nào một mã điền được không" (`presetInputs()` trên
 * màn chi tiết). Không bao giờ hiện ra màn và không nạp vào ô nào.
 *
 * Số liệu cơ bản là của FPT thật; chuỗi giá là HAI phiên cùng giá đóng cửa Finbox, đủ để
 * `presetInputs()` thấy cả chân giá vào (`bars[0]`) lẫn chân giá hiện tại (`bars[last]`), vì tập ô
 * điền được chỉ phụ thuộc việc mỗi trường CÓ số hay không, không phụ thuộc con số. Trước 07/12/2026
 * màn đọc `SAMPLE_DATA.list()[0]` (cũng là FPT) cho đúng việc này.
 */
function khuonMa(): Preset {
  const fundamentals = LIVE_FUNDAMENTALS.FPT;
  const meta = LIVE_TICKER_META.FPT;
  if (fundamentals === undefined || meta === undefined) {
    throw new Error('Thiếu số liệu thật của FPT trong live-fundamentals.generated.ts.');
  }
  const bar = (date: string): DailyBar => ({
    date,
    open: meta.priceVnd,
    high: meta.priceVnd,
    low: meta.priceVnd,
    close: meta.priceVnd,
    volume: 1,
  });
  return {
    version: PRESET_CONTRACT_VERSION,
    code: 'FPT',
    name: meta.name,
    meta: fundamentals.period,
    fundamentals,
    bars: [bar('2000-01-03'), bar('2000-01-04')],
    isDraft: false,
  };
}

export const SAMPLE_SHAPE_PRESET: Preset = khuonMa();

/**
 * Chuỗi giá có cùng NGÀY với VN-Index mặc định ở những phiên Beta sẽ ghép hay không.
 *
 * Beta ghép lợi suất cổ phiếu với lợi suất thị trường THEO VỊ TRÍ, tính từ cuối (`ctx.marketSeries`
 * chỉ là dãy số). VN-Index mặc định chạy `PRESET_BAR_DATES`; một chuỗi kết thúc ở ngày khác (dán
 * tay, mã Finbox 10 phiên gần nhất) sẽ bị ghép sai ngày và ra một Beta trông như thật. Hàm so từng
 * ngày của `dates` (cũ tới mới) với đuôi cùng độ dài của VN-Index. Chuỗi rỗng, ngày không đọc được
 * hoặc dài hơn VN-Index đều là "không khớp".
 *
 * `dates` phải là ISO `YYYY-MM-DD`; nơi gọi chuẩn hoá trước (bảng dữ liệu cho phép gõ dd/mm/yyyy).
 */
export function seriesMatchesVnIndex(dates: ReadonlyArray<string>): boolean {
  if (dates.length === 0 || dates.length > PRESET_BAR_DATES.length) return false;
  const lech = PRESET_BAR_DATES.length - dates.length;
  return dates.every((date, i) => date === PRESET_BAR_DATES[lech + i]);
}
