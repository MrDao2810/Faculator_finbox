/**
 * Sinh `src/data/preset-bars.generated.ts`: 248 phiên giá THẬT (mở, cao, thấp, đóng, khối lượng
 * khớp lệnh) cho từng mã của bộ mẫu và cho VN-Index, thay đường giá tự dựng (PRNG) của
 * `src/data/samples.ts` (07/12/2026, Đợt 1 của lộ trình, chủ dự án chọn "thay bằng số thật").
 *
 * Chạy TAY, cần mạng: `npm run gen:preset-bars`. KHÔNG nằm trong `npm test`/`npm run check`/CI —
 * cùng lý do với `gen:ticker-names-en`. Chỉ gửi mã cổ phiếu và khoảng ngày, không gì khác.
 *
 * ── Nguồn ────────────────────────────────────────────────────────────────────────────────────
 *
 * Cổ phiếu: VNDirect `api-finfo` `/v4/stock_prices`, giá CHƯA điều chỉnh (cột `open/high/low/close`,
 * nghìn ₫) và khối lượng khớp lệnh `nmVolume`, đúng nguồn của `market-series-2026.ts`. Chưa điều
 * chỉnh vì thị giá của Finbox (`priceVnd`, dùng cho P/E, P/B…) là giá chưa điều chỉnh; trộn hai
 * loại là để P/E nói một mức giá còn biểu đồ nói mức khác.
 * VN-Index: VNDirect `dchart` (`symbol=VNINDEX`), như `market-series-2026.ts`.
 *
 * ── Kiểm trước khi ghi file ──────────────────────────────────────────────────────────────────
 *
 * 1. Phiên cuối của mọi chuỗi phải là `LAST_SESSION` (phiên của `LIVE_FUNDAMENTALS_FETCHED_AT`).
 * 2. Mọi chuỗi có ĐÚNG cùng 248 ngày (Beta hồi quy theo vị trí, lệch một phiên là ghép sai ngày).
 *    Mã thiếu phiên (tạm ngừng giao dịch) thì DỪNG và in tên mã, không tự lấp.
 * 3. Giá đóng cửa phiên cuối × 1000 phải bằng `priceVnd` của Finbox; lệch thì in ra (Finbox đọc giá
 *    giữa phiên nếu sinh file trong giờ giao dịch) và dùng giá của nguồn này, ghi rõ ở file sinh.
 * 4. Mỗi phiên: thấp ≤ mở, đóng ≤ cao, mọi số dương. Nguồn có phiên giá ĐÓNG nằm ngoài [thấp, cao]: trên
 *    HOSE giá đóng cửa khớp ở phiên ATC, còn cao/thấp chỉ tính khớp liên tục. Bảng dữ liệu của sản
 *    phẩm (`checkSeries`) coi phiên đó là lỗi, nên cao/thấp được NỚI cho bao cả mở và đóng (`noiBien`),
 *    đếm số phiên phải nới và ghi vào docblock của file sinh. Giá mở, đóng và khối lượng không đổi.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/data/preset-bars.generated.ts');
/* VN-Index ở file RIÊNG: màn chi tiết cần nó (chuỗi thị trường mặc định của Beta) mà không được kéo
   theo 68 kB giá của 27 mã, thứ chỉ `/du-lieu/` cần và nạp trễ. */
const OUT_INDEX = join(ROOT, 'src/data/vn-index-bars.generated.ts');
const SESSION_COUNT = 248;
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (faculator-finbox gen-preset-bars)' };

/* Đọc mã và mốc sinh file từ file Finbox đã sinh, không chép tay danh sách. */
const live = readFileSync(join(ROOT, 'src/data/live-fundamentals.generated.ts'), 'utf8');
const fetchedAt = /LIVE_FUNDAMENTALS_FETCHED_AT = '([^']+)'/.exec(live)?.[1];
if (fetchedAt === undefined) throw new Error('Không đọc được LIVE_FUNDAMENTALS_FETCHED_AT.');

const metaBlock = live.slice(live.indexOf('LIVE_TICKER_META'));
const priceOf = new Map(
  [...metaBlock.matchAll(/^ {2}([A-Z0-9]{2,5}): \{[^}]*?priceVnd: (\d+)/gms)].map((m) => [
    m[1],
    Number(m[2]),
  ]),
);
if (priceOf.size === 0) throw new Error('Không đọc được mã nào trong LIVE_TICKER_META.');

/** Cùng luật `ngayPhienCuaMoc()` của `samples.ts`: trước 9 giờ (giờ VN) là phiên hôm trước. */
function ngayPhienCuaMoc(iso) {
  const vn = new Date(Date.parse(iso) + 7 * 3_600_000);
  if (vn.getUTCHours() < 9) vn.setUTCDate(vn.getUTCDate() - 1);
  return vn.toISOString().slice(0, 10);
}
const LAST_SESSION = ngayPhienCuaMoc(fetchedAt);
const FROM = new Date(Date.parse(LAST_SESSION) - 500 * 86_400_000).toISOString().slice(0, 10);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(url) {
  for (let lan = 1; lan <= 3; lan += 1) {
    try {
      const response = await fetch(url, { headers: HEADERS });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (lan === 3) throw new Error(`${url}: ${error.message}`);
      await sleep(1000 * lan);
    }
  }
  return undefined;
}

async function stockBars(code) {
  const q = `code:${code}~date:gte:${FROM}~date:lte:${LAST_SESSION}`;
  const json = await getJson(
    `https://api-finfo.vndirect.com.vn/v4/stock_prices?sort=date&q=${q}&size=600`,
  );
  return json.data
    .map((row) => ({
      date: row.date,
      open: Math.round(row.open * 1000),
      high: Math.round(row.high * 1000),
      low: Math.round(row.low * 1000),
      close: Math.round(row.close * 1000),
      volume: Math.round(row.nmVolume),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-SESSION_COUNT);
}

async function indexBars() {
  const from = Math.floor(Date.parse(FROM) / 1000);
  const to = Math.floor(Date.parse(`${LAST_SESSION}T23:59:59Z`) / 1000);
  const j = await getJson(
    `https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=VNINDEX&from=${from}&to=${to}`,
  );
  if (j.s !== 'ok') throw new Error('dchart VNINDEX không trả ok.');
  const round2 = (x) => Math.round(x * 100) / 100;
  return j.t
    .map((t, i) => ({
      date: new Date((t + 7 * 3600) * 1000).toISOString().slice(0, 10),
      open: round2(j.o[i]),
      high: round2(j.h[i]),
      low: round2(j.l[i]),
      close: round2(j.c[i]),
      volume: Math.round(j.v[i]),
    }))
    .filter((bar) => bar.date <= LAST_SESSION)
    .slice(-SESSION_COUNT);
}

let soPhienNoi = 0;
function noiBien(bars) {
  return bars.map((b) => {
    const high = Math.max(b.high, b.open, b.close);
    const low = Math.min(b.low, b.open, b.close);
    if (high !== b.high || low !== b.low) soPhienNoi += 1;
    return { ...b, high, low };
  });
}

function kiemPhien(code, bars) {
  for (const b of bars) {
    const ok =
      [b.open, b.high, b.low, b.close].every((x) => Number.isFinite(x) && x > 0) &&
      b.low <= Math.min(b.open, b.close) &&
      b.high >= Math.max(b.open, b.close) &&
      Number.isFinite(b.volume) &&
      b.volume >= 0;
    if (!ok) throw new Error(`${code}: phiên ${b.date} không hợp lệ ${JSON.stringify(b)}.`);
  }
}

const codes = [...priceOf.keys()];
const series = new Map();
for (const code of codes) {
  series.set(code, noiBien(await stockBars(code)));
  await sleep(250);
}
const vnIndex = noiBien(await indexBars());

const dates = vnIndex.map((b) => b.date);
if (dates.length !== SESSION_COUNT) throw new Error(`VN-Index chỉ có ${dates.length} phiên.`);
if (dates.at(-1) !== LAST_SESSION) {
  throw new Error(`VN-Index kết thúc ${dates.at(-1)}, không phải ${LAST_SESSION}.`);
}
kiemPhien('VNINDEX', vnIndex);

const lech = [];
for (const [code, bars] of series) {
  const ngay = bars.map((b) => b.date).join();
  if (ngay !== dates.join()) {
    const thieu = dates.filter((d) => !bars.some((b) => b.date === d));
    throw new Error(`${code}: ngày không khớp VN-Index (thiếu ${thieu.slice(0, 5).join(', ')}).`);
  }
  kiemPhien(code, bars);
  const cuoi = bars.at(-1).close;
  if (cuoi !== priceOf.get(code)) lech.push(`${code}: nguồn ${cuoi}, Finbox ${priceOf.get(code)}`);
}

const cot = (bars, key) => `[${bars.map((b) => b[key]).join(',')}]`;
const khoi = (bars) =>
  `{ o: ${cot(bars, 'open')}, h: ${cot(bars, 'high')}, l: ${cot(bars, 'low')}, c: ${cot(bars, 'close')}, v: ${cot(bars, 'volume')} }`;

const out = `/**
 * FILE SINH — đừng sửa tay. Chạy lại: \`npm run gen:preset-bars\` (cần mạng). Nguồn và các phép
 * kiểm: docblock \`scripts/gen-preset-bars.mjs\`.
 *
 * ${SESSION_COUNT} phiên thật, ${dates[0]} → ${LAST_SESSION}, cùng dãy ngày \`PRESET_BAR_DATES\` với VN-Index.
 * Giá CHƯA điều chỉnh, ₫; khối lượng khớp lệnh (VNDirect api-finfo).
 * Phiên có giá mở/đóng nằm ngoài [thấp, cao] của nguồn (giá ATC), đã nới cao/thấp: ${soPhienNoi}.
 * Giá đóng cửa phiên cuối lệch thị giá Finbox: ${lech.length === 0 ? 'không mã nào' : lech.join('; ')}.
 */

/** Cột của một chuỗi: mở, cao, thấp, đóng, khối lượng, theo thứ tự \`PRESET_BAR_DATES\`. */
export interface PresetBarColumns {
  readonly o: ReadonlyArray<number>;
  readonly h: ReadonlyArray<number>;
  readonly l: ReadonlyArray<number>;
  readonly c: ReadonlyArray<number>;
  readonly v: ReadonlyArray<number>;
}

export const PRESET_BARS_SOURCE = 'VNDirect (api-finfo)';

export const PRESET_BARS: Readonly<Record<string, PresetBarColumns>> = {
${[...series].map(([code, bars]) => `  ${code}: ${khoi(bars)},`).join('\n')}
};
`;

const outIndex = `/**
 * FILE SINH — đừng sửa tay. Chạy lại: \`npm run gen:preset-bars\` (cần mạng); sinh cùng lúc với
 * \`preset-bars.generated.ts\`.
 *
 * VN-Index ${SESSION_COUNT} phiên thật, ${dates[0]} → ${LAST_SESSION}: chỉ ngày và giá đóng cửa (điểm, VNDirect
 * dchart). Màn chi tiết chỉ cần hai thứ ấy, và file này nằm trong JS của mọi trang chi tiết.
 */

/** Ngày của mọi chuỗi trong bộ mẫu, cũ tới mới. */
export const PRESET_BAR_DATES: ReadonlyArray<string> = ${JSON.stringify(dates)};

/** Giá đóng cửa VN-Index (điểm), theo thứ tự \`PRESET_BAR_DATES\`. */
export const VN_INDEX_CLOSES: ReadonlyArray<number> = ${cot(vnIndex, 'close')};
`;

writeFileSync(OUT, out);
writeFileSync(OUT_INDEX, outIndex);
console.log(`Đã ghi ${OUT}: ${series.size} mã + VN-Index, ${dates[0]} → ${LAST_SESSION}.`);
if (lech.length > 0) console.log(`Lệch thị giá Finbox ở phiên cuối:\n  ${lech.join('\n  ')}`);
