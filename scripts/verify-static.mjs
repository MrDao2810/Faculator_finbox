/**
 * Kiểm bản build tĩnh — chạy SAU `npm run build`.
 *
 * Vì sao cần một script riêng thay vì một ca vitest: thứ phải kiểm ở đây là NỘI DUNG CỦA FILE
 * HTML XUẤT RA, mà file đó chỉ tồn tại sau khi build. `npm run check` chạy vitest trước build
 * nên không thấy nó.
 *
 * Vì sao phải kiểm: với `output: 'export'`, chỉ cần một component trong cây gọi
 * `useSearchParams()` là Next dựng ranh giới `<Suspense>` và **bỏ toàn bộ cây đó khỏi HTML
 * tĩnh**, thay bằng một marker bailout. Build VẪN XANH. `/cong-thuc/` từng dính đúng lỗi đó
 * (fallback={null} → 14,6 kB, không một link công thức nào).
 *
 * ── Từ 15/09/2026: trang chủ gộp vào màn Công thức ──────────────────────────────────────────
 *
 * `/cong-thuc/` là màn MỞ ĐẦU, URL priority 1.0 của sitemap, trang Google thật sự cần đọc. Màn này
 * được phép có đúng MỘT ranh giới bailout — của `ListUrlSync`, component rỗng đọc URL — còn kệ
 * "Công thức dùng hằng ngày" và cả danh sách phải nằm NGOÀI nó, trong HTML. Nếu người sau "sửa cho
 * nhất quán" bằng cách cho màn dùng `useListParams()`, cả màn lặng lẽ mất khỏi HTML tĩnh mà không
 * test nào đỏ. Script này là chỗ chặn cứng.
 *
 * `/` chỉ còn chuyển hướng về `/cong-thuc/`: 301 qua `_redirects` ở bản triển khai, meta refresh ở
 * bản tĩnh. Nó phải KHÔNG mang nội dung công thức nào (FR-25: một nội dung, một URL).
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Marker Next chèn vào chỗ cây bị loại khỏi HTML tĩnh. */
const BAILOUT = 'BAILOUT_TO_CLIENT_SIDE_RENDERING';

/**
 * Ngưỡng kích thước màn Công thức. Đặt thấp hơn hẳn số thật (kệ 16 thẻ + danh sách 111 thẻ, cỡ trăm
 * kB) để không phải sửa mỗi lần thêm bớt một công thức, nhưng vẫn cao hơn hẳn một trang chỉ còn vỏ
 * AppShell (~14 kB).
 */
const MIN_LIST_BYTES = 25_000;

const checks = [];

function check(name, pass, detail = '') {
  checks.push({ name, pass, detail });
  console.log(`${pass ? 'OK  ' : 'FAIL'} ${name}${detail === '' ? '' : ` — ${detail}`}`);
}

/* ── /cong-thuc/ — màn mở đầu (trang chủ + danh sách gộp làm một) ─────────── */

let listHtml = '';
try {
  listHtml = readFileSync('out/cong-thuc/index.html', 'utf8');
} catch {
  console.error('Không đọc được out/cong-thuc/index.html — chạy `npm run build` trước.');
  process.exit(1);
}

const listBytes = statSync('out/cong-thuc/index.html').size;
const summaries = readFileSync('src/core/formulas/summaries.generated.ts', 'utf8');

/* Số đọc THẲNG từ chỉ mục đã sinh — thêm bớt một công thức không biến script này thành việc sửa tay. */
const TONG_CONG_THUC = (summaries.match(/categoryId:/g) ?? []).length;
const SO_NANG_CAO = (summaries.match(/level: 'advanced'/g) ?? []).length;

/*
 * Đúng MỘT ranh giới bailout, không phải "không có": `ListUrlSync` cố ý gọi `useSearchParams()` trong
 * `<Suspense>` riêng và không dựng ra gì. Hai ranh giới trở lên nghĩa là có thêm một cây NỮA bị đẩy
 * ra khỏi HTML — gần như chắc là ai đó vừa cho màn đọc URL bằng hook. Các phép kiểm nội dung bên
 * dưới mới là thứ chứng minh không mất gì; phép này chỉ báo sớm.
 */
const soBailout = listHtml.split(BAILOUT).length - 1;
check(
  'màn Công thức có tối đa MỘT ranh giới dựng ở máy khách (của ListUrlSync)',
  soBailout <= 1,
  `${String(soBailout)} marker bailout`,
);

/*
 * Kệ "Công thức dùng hằng ngày" đủ ô, ĐÚNG THỨ TỰ bản vẽ.
 *
 * Tìm id của tiêu đề thôi là chưa đủ: id nằm ở `<h2>` do server dựng nên nó còn nguyên kể cả khi
 * lưới bên dưới rỗng. Từ đợt cá nhân hoá, lưới do một client component dựng — nếu người sau cho nó
 * chờ một cờ `hydrated` rồi mới vẽ, link của kệ biến mất khỏi HTML tĩnh mà phép kiểm id vẫn xanh.
 *
 * Danh sách ô đọc THẲNG từ `daily-shelf.ts` (docblock ở đó dặn giữ dạng mảng chuỗi nháy đơn).
 */
const shelfSource = readFileSync('src/application/daily-shelf.ts', 'utf8');
const shelfIds = [
  ...(/\bDAILY_SHELF_IDS = \[([\s\S]*?)\] as const/
    .exec(shelfSource)?.[1]
    ?.matchAll(/'([a-z0-9-]+)'/g) ?? []),
].map((m) => m[1]);

const shelfBlock =
  /<section[^>]*aria-labelledby="cong-thuc-hang-ngay"[\s\S]*?<\/section>/.exec(listHtml)?.[0] ?? '';
const shelfLinks = [...shelfBlock.matchAll(/href="\/cong-thuc\/([a-z0-9-]+)\/"/g)].map((m) => m[1]);

check(
  `kệ "Công thức dùng hằng ngày" dựng sẵn đủ ${String(shelfIds.length)} ô, đúng thứ tự trong HTML tĩnh`,
  shelfIds.length > 0 && JSON.stringify(shelfLinks) === JSON.stringify(shelfIds),
  shelfBlock === ''
    ? 'không thấy khối có aria-labelledby="cong-thuc-hang-ngay"'
    : `${shelfLinks.join(', ')}`,
);

/*
 * Kệ bày trước `DAILY_SHELF_PREVIEW` ô, phần còn lại nằm SẴN trong HTML nhưng mang `hidden` — bấm
 * "Xem tất cả" chỉ gỡ thuộc tính. Ai đó đổi sang "chỉ dựng phần còn lại sau khi bấm" thì phép đếm
 * link ở trên đã đỏ; phép này bắt chiều ngược lại: quên `hidden` thì kệ bày đủ 16 ô ngay từ đầu.
 *
 * Ngoại lệ là các ô tới `DAILY_SHELF_PREVIEW_3_COLS`: chúng mang `data-chi-ba-cot` thay cho
 * `hidden`, để CSS chỉ bật lên khi lưới đúng ba cột (15/10/2026).
 */
const shelfPreview = Number(/\bDAILY_SHELF_PREVIEW = (\d+)/.exec(shelfSource)?.[1] ?? NaN);
const shelfPreview3 = Number(/\bDAILY_SHELF_PREVIEW_3_COLS = (\d+)/.exec(shelfSource)?.[1] ?? NaN);
const soOAn = (shelfBlock.match(/<li hidden=""/g) ?? []).length;
const soOBaCot = (shelfBlock.match(/<li data-chi-ba-cot=""/g) ?? []).length;
check(
  `kệ bày trước ${String(shelfPreview)} ô (${String(shelfPreview3)} khi lưới ba cột), ${String(shelfIds.length - shelfPreview3)} ô còn lại mang hidden`,
  Number.isInteger(shelfPreview) &&
    Number.isInteger(shelfPreview3) &&
    shelfPreview > 0 &&
    soOAn === shelfIds.length - shelfPreview3 &&
    soOBaCot === shelfPreview3 - shelfPreview,
  `${String(soOAn)} ô ẩn · ${String(soOBaCot)} ô chỉ ba cột`,
);

check(
  'kệ có nút "Xem tất cả" (aria-expanded="false") điều khiển đúng lưới ô',
  /<button[^>]*aria-expanded="false"[^>]*aria-controls="cong-thuc-hang-ngay-luoi"/.test(
    shelfBlock,
  ) && shelfBlock.includes('id="cong-thuc-hang-ngay-luoi"'),
);

/*
 * ĐỦ công thức trong khối danh sách, không phải "có là được".
 *
 * Chế độ Cơ bản lọc bớt danh sách theo cấp độ (FR-09), và mặc định của sản phẩm LÀ chế độ Cơ bản.
 * Việc lọc ấy chỉ được phép xảy ra ở phía máy khách: HTML tĩnh phải luôn có đủ đường vào cho cả
 * thư viện. Ai đó "sửa cho nhất quán" bằng cách lọc luôn lúc dựng tĩnh là lặng lẽ giấu mọi công
 * thức Nâng cao khỏi Google, mà build vẫn xanh.
 *
 * Đếm TRONG khối danh sách chứ không cả trang: kệ phía trên cũng mang link công thức.
 */
const listBlock =
  /<section[^>]*id="danh-sach-cong-thuc"[\s\S]*?<\/section>/.exec(listHtml)?.[0] ?? '';
const listLinks = new Set(
  [...listBlock.matchAll(/href="\/cong-thuc\/([a-z0-9-]+)\/"/g)].map((m) => m[1]),
);

check(
  'khối danh sách có ĐỦ link công thức trong HTML tĩnh (không lọc theo chế độ lúc dựng)',
  listLinks.size === TONG_CONG_THUC,
  `${String(listLinks.size)} / ${String(TONG_CONG_THUC)} link công thức khác nhau`,
);

/*
 * Thẻ Nâng cao mang lớp `advancedPreHydrate` để CSS giấu trước hydrate — người dùng Cơ bản không
 * thấy danh sách co 111 → 79 lúc tải trang. Đếm đúng bằng số công thức Nâng cao: thiếu là có thẻ
 * lộ ra rồi biến mất, thừa là giấu nhầm thẻ Cơ bản.
 */
const soLopAn = (listBlock.match(/advancedPreHydrate/g) ?? []).length;
check(
  'mọi thẻ Nâng cao (và chỉ thẻ Nâng cao) mang lớp giấu trước hydrate',
  soLopAn === SO_NANG_CAO,
  `${String(soLopAn)} / ${String(SO_NANG_CAO)}`,
);

/*
 * React chèn `<!-- -->` giữa hai text node liền nhau khi dựng ở server. Gỡ marker trước rồi mới đối
 * chiếu: chuỗi cần kiểm là chuỗi NGƯỜI ĐỌC thấy, không phải chuỗi byte.
 *
 * Dòng "Hiển thị · N công thức" phải mang CẢ HAI con số (Cơ bản / cả thư viện) để CSS chọn theo
 * `data-mode` — in cứng một số là hai con số về cùng một thư viện cãi nhau trên cùng màn hình.
 */
const dongDem = /<p[^>]*>(?:(?!<\/p>)[\s\S])*?Hiển thị[\s\S]*?<\/p>/.exec(listBlock)?.[0] ?? '';
check(
  'dòng "Hiển thị · N công thức" đếm theo cả hai chế độ, không in cứng một con số',
  dongDem.includes('countBasic') &&
    dongDem.includes('countAdvanced') &&
    / công thức</.test(dongDem.replaceAll('<!-- -->', '')),
  dongDem === '' ? 'không thấy dòng "Hiển thị"' : 'mang cả hai nhánh',
);

check(
  'hàng chip nhóm dựng sẵn 13 lựa chọn radio',
  (listBlock.match(/name="nhom-cong-thuc"/g) ?? []).length === 13,
  `${String((listBlock.match(/name="nhom-cong-thuc"/g) ?? []).length)} radio`,
);

check(
  'màn Công thức có đúng một <h1> (ở thanh trên)',
  (listHtml.match(/<h1[\s>]/g) ?? []).length === 1,
  `đếm được ${String((listHtml.match(/<h1[\s>]/g) ?? []).length)}`,
);

check(
  `màn Công thức đủ nội dung (> ${String(MIN_LIST_BYTES)} B)`,
  listBytes > MIN_LIST_BYTES,
  `${String(listBytes)} B`,
);

/* ── / — chỉ còn chuyển hướng ────────────────────────────────────────────── */

const rootHtml = existsSync('out/index.html') ? readFileSync('out/index.html', 'utf8') : '';

check(
  '/ tự chuyển về /cong-thuc/ và đặt noindex',
  /<meta[^>]+http-equiv="refresh"[^>]+content="0;url=\/cong-thuc\/"/.test(rootHtml) &&
    /<meta[^>]+name="robots"[^>]+content="[^"]*noindex/.test(rootHtml),
  rootHtml === '' ? 'thiếu out/index.html' : '',
);

check(
  '/ không mang nội dung công thức nào — một nội dung, một URL (FR-25)',
  rootHtml !== '' && !/href="\/cong-thuc\/[a-z0-9-]+\/"/.test(rootHtml),
);

/*
 * `_redirects` là lớp chuyển hướng CHÍNH ở bản triển khai (301 — bộ máy tìm kiếm hiểu là dời hẳn).
 * Máy chạy thử không đọc nó nên không phép kiểm nào khác thấy nó hỏng.
 */
const redirects = existsSync('out/_redirects') ? readFileSync('out/_redirects', 'utf8') : '';
check(
  'out/_redirects chuyển / về /cong-thuc/ bằng 301',
  /^\/\s+\/cong-thuc\/\s+301\s*$/m.test(redirects),
  redirects === '' ? 'thiếu out/_redirects' : '',
);

/* Đọc từng `<url>` của sitemap thành cặp (đường dẫn, priority) — so đường dẫn, không so chuỗi thô. */
const sitemapUrls = [
  ...(existsSync('out/sitemap.xml') ? readFileSync('out/sitemap.xml', 'utf8') : '').matchAll(
    /<url>([\s\S]*?)<\/url>/g,
  ),
].map((m) => ({
  path: (() => {
    const loc = /<loc>\s*([^<\s]+)\s*<\/loc>/.exec(m[1])?.[1] ?? '';
    try {
      return new URL(loc).pathname;
    } catch {
      return loc;
    }
  })(),
  priority: /<priority>\s*([^<\s]+)\s*<\/priority>/.exec(m[1])?.[1] ?? '',
}));

check(
  'sitemap không khai URL gốc "/", và /cong-thuc/ mang priority 1',
  sitemapUrls.length > 0 &&
    !sitemapUrls.some((u) => u.path === '/') &&
    sitemapUrls.some((u) => u.path === '/cong-thuc/' && Number(u.priority) === 1),
  `${String(sitemapUrls.length)} URL`,
);

const manifestGoc = existsSync('out/manifest.webmanifest')
  ? JSON.parse(readFileSync('out/manifest.webmanifest', 'utf8'))
  : {};
/*
 * `id` giữ nguyên "/" dù `start_url` đổi: Chrome lấy `start_url` làm danh tính app khi thiếu `id`,
 * nên đổi `start_url` mà không có `id` là người đã cài PWA thấy nó như một app khác.
 */
check(
  'manifest mở vào /cong-thuc/ mà vẫn giữ danh tính app cũ (id "/")',
  manifestGoc.start_url === '/cong-thuc/' && manifestGoc.id === '/',
  `start_url ${String(manifestGoc.start_url)} · id ${String(manifestGoc.id)}`,
);

/*
 * Khung ngoại tuyến của service worker không được là "/": ở bản triển khai "/" trả 301, và
 * `cache.add()` sẽ cất một phản hồi chuyển hướng làm khung.
 */
check(
  'service worker lấy /cong-thuc/ làm khung ngoại tuyến, không lấy trang chuyển hướng',
  existsSync('out/sw.js') &&
    /const SHELL = '\/cong-thuc\/';/.test(readFileSync('out/sw.js', 'utf8')),
);

/* ── Ký hiệu toán học trong HTML tĩnh — gói 2.4.3 ────────────────────────── */

/*
 * Cả gói 2.4.3 đứng trên MỘT tính chất: `katex` chạy trong server component nên ký hiệu toán được
 * nướng vào HTML lúc build, và phía máy khách tốn 0 byte JS. Tính chất ấy vô hình với mọi phép
 * kiểm khác — unit test dựng bằng jsdom thì `<math>` nào cũng có, kể cả khi nó do JS máy khách
 * sinh ra lúc chạy. Chỉ đọc thẳng file HTML trong `out/` mới phân biệt được hai chuyện đó.
 *
 * Ngày ai đó chuyển `latexToMathml()` vào một client component, mọi test khác vẫn xanh và chỉ
 * phép kiểm này đỏ.
 */
let detailHtml = '';
try {
  detailHtml = readFileSync('out/cong-thuc/pe/index.html', 'utf8');
} catch {
  // Ba check dưới tự trượt vì chuỗi rỗng.
}

check(
  'trang chi tiết có ký hiệu toán DỰNG SẴN trong HTML tĩnh',
  detailHtml.includes('<math'),
  '<math> của KaTeX, dựng lúc build',
);

/*
 * Nhánh MathML không cần một dòng CSS nào của KaTeX. Nếu ai đó đổi sang `output: 'html'` thì HTML
 * sẽ mang `class="katex-html"`, mà không nạp `katex.min.css` thì nó hiện thành một đống ký tự
 * chồng lên nhau — trông vẫn "có công thức" nếu chỉ kiểm `<math`.
 */
check(
  'ký hiệu toán KHÔNG kéo theo nhánh HTML của KaTeX (vốn đòi CSS + font riêng)',
  detailHtml !== '' && !detailHtml.includes('katex-html'),
  'chỉ MathML',
);

check(
  'không nạp katex.min.css hay font của KaTeX',
  detailHtml !== '' && !detailHtml.includes('katex.min.css') && !detailHtml.includes('KaTeX_Main'),
  '0 tài sản kèm theo',
);

/*
 * Bảng ký hiệu "A: là gì" cạnh hình công thức (16/09/2026) dựng cùng cách: từng ký hiệu qua KaTeX
 * lúc build (`latexToInlineMathml`), nên HTML tĩnh phải có sẵn `<dl aria-label="Ký hiệu trong công
 * thức">` với `<math>` bên trong từng `<dt>`. Đếm `<dt>` để chắc không phải một bảng rỗng.
 */
const bangKyHieu = /<dl[^>]*aria-label="Ký hiệu trong công thức"[^>]*>([\s\S]*?)<\/dl>/.exec(
  detailHtml,
);
const soDt = bangKyHieu === null ? 0 : (bangKyHieu[1].match(/<dt/g) ?? []).length;
const dtCoMath =
  bangKyHieu === null ? 0 : (bangKyHieu[1].match(/<dt[^>]*><span class="katex">/g) ?? []).length;
check(
  'bảng ký hiệu cạnh hình công thức có sẵn trong HTML tĩnh, mỗi ký hiệu là MathML dựng lúc build',
  soDt >= 2 && dtCoMath === soDt,
  `${String(soDt)} ký hiệu · ${String(dtCoMath)} dựng bằng KaTeX`,
);

/* ── Khung "cách tính" trên thẻ Công thức (17/09/2026) ───────────────────── */

/*
 * Điểm chạm dựng SẴN trong HTML tĩnh ở cả ba chỗ: dấu `data-sym` trong `<math>` (gắn lúc build bởi
 * `mathml-marks.ts`), đoạn chữ ở dòng chữ, và nút ở bảng ký hiệu. Tỷ số Sharpe là công thức chủ dự án
 * chỉ vào, và chắc chắn có khung.
 */
let sharpeHtml = '';
try {
  sharpeHtml = readFileSync('out/cong-thuc/ty-so-sharpe/index.html', 'utf8');
} catch {
  // Các check dưới tự trượt vì chuỗi rỗng.
}
const sharpeMath = /<math[\s\S]*?<\/math>/.exec(sharpeHtml)?.[0] ?? '';
check(
  'khung cách tính: điểm chạm có sẵn trong HTML tĩnh ở hình, dòng chữ và bảng ký hiệu',
  /data-sym="\d+"/.test(sharpeMath) &&
    /<span[^>]*data-sym="\d+"/.test(sharpeHtml) &&
    /<button[^>]*data-sym="\d+"/.test(sharpeHtml),
  'out/cong-thuc/ty-so-sharpe/index.html',
);

/*
 * Hình nhiều vế thì dòng chữ tách sẵn thành từng khối NGAY TRONG HTML TĨNH (luật 6, 18/09/2026),
 * không phải do JS máy khách cắt ra lúc chạy. `ty-so-sortino` là công thức chủ dự án chỉ vào.
 * Bám vào `data-lines` / `data-eq` chứ không vào tên lớp, vì tên lớp CSS Module bị băm lúc build.
 */
let sortinoHtml = '';
try {
  sortinoHtml = readFileSync('out/cong-thuc/ty-so-sortino/index.html', 'utf8');
} catch {
  // check dưới tự trượt vì chuỗi rỗng.
}
const veChu = /<p[^>]*data-lines="2"[^>]*>([\s\S]*?)<\/p>/.exec(sortinoHtml)?.[1] ?? '';
check(
  'hình hai vế: dòng chữ tách sẵn hai khối trong HTML tĩnh, mỗi khối một công thức',
  (veChu.match(/data-eq="\d+"/g) ?? []).length === 2 &&
    veChu.replace(/<[^>]*>/g, '').includes('Tỷ số Sortino =') &&
    veChu.replace(/<[^>]*>/g, '').includes('Độ lệch chuẩn phần giảm ='),
  'out/cong-thuc/ty-so-sortino/index.html',
);

/*
 * Chữ của khung cách tính CHỈ được nằm trong HTML của đúng trang mình, không được lọt vào file JS
 * nào — nó sống ở `src/core/how-to/` chính vì lẽ ấy (xem `types.ts` ở đó). Lọt vào là cả 111 trang
 * cùng tải chữ cách tính của 111 công thức, và `npm run size` vốn đang đỏ sẵn nên không ai thấy.
 *
 * Lấy mẫu là dòng chữ các bước viết thẳng trong mã nguồn (`expression: { vi: '…' }`) — không lấy
 * cụm chữ `phrases`, vì cụm chép nguyên văn từ `spec.expression` vốn nằm hợp lệ trong gói JS. File
 * JS có thể viết chữ có dấu dạng `\uXXXX`, nên giải mã trước khi tìm.
 */
const DIR_HOW_TO = 'src/core/how-to';
const dongBuoc = readdirSync(DIR_HOW_TO)
  .filter((ten) => ten.endsWith('.ts') && !ten.endsWith('.test.ts') && ten !== 'types.ts')
  .flatMap((ten) => [
    ...readFileSync(`${DIR_HOW_TO}/${ten}`, 'utf8').matchAll(
      /expression: \{\s*vi: '([^'$]{30,})'/g,
    ),
  ])
  .map((m) => m[1]);

function tatCaFile(dir, duoi) {
  return readdirSync(dir).flatMap((ten) => {
    const duong = `${dir}/${ten}`;
    return statSync(duong).isDirectory()
      ? tatCaFile(duong, duoi)
      : ten.endsWith(duoi)
        ? [duong]
        : [];
  });
}
const giaiMa = (text) =>
  text.replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
const roVaoJs = existsSync('out/_next/static')
  ? tatCaFile('out/_next/static', '.js').filter((file) => {
      const noiDung = giaiMa(readFileSync(file, 'utf8'));
      return dongBuoc.some((dong) => noiDung.includes(dong));
    })
  : ['không thấy out/_next/static'];
check(
  'chữ các bước cách tính không lọt vào file JS nào — chỉ nằm trong HTML của trang mình',
  dongBuoc.length > 0 && roVaoJs.length === 0,
  roVaoJs.length === 0 ? `${String(dongBuoc.length)} dòng mẫu, 0 file JS` : roVaoJs.join(', '),
);
check(
  'và chữ ấy CÓ mặt trong HTML trang chi tiết — phép chặn rò ở trên không soi vào khoảng trống',
  dongBuoc.some((dong) =>
    tatCaFile('out/cong-thuc', '.html').some((f) => readFileSync(f, 'utf8').includes(dong)),
  ),
);

/*
 * ── Khối Kiểm tra hiểu bài (WF-19) ────────────────────────────────────────
 *
 * Cùng bất biến và cùng cách đo với khung cách tính ở trên: ngân hàng 206 câu là khoảng 150 kB
 * chữ, mà mỗi trang chỉ cần 1–5 câu của chính nó. `page.tsx` cắt phần ấy lúc build rồi truyền
 * xuống bằng prop — xem `src/app/cong-thuc/[id]/quiz-view.ts`.
 *
 * `build-only-imports.test.ts` đã gác ở tầng IMPORT (ai được `import '@/application/quiz'`). Phép
 * kiểm này gác ở tầng KẾT QUẢ DỰNG, vì một đường rò không đi qua câu import nào — ví dụ ai đó
 * chép chữ câu hỏi sang một module khác — thì cửa gác kia không thấy.
 */
const DIR_QUIZ = 'src/core/quiz/items';
const deBai = readdirSync(DIR_QUIZ)
  .filter((ten) => ten.endsWith('.ts') && !ten.endsWith('.test.ts'))
  .flatMap((ten) => [
    ...readFileSync(`${DIR_QUIZ}/${ten}`, 'utf8').matchAll(/prompt: \{\s*vi:\s*'([^'$]{30,})'/g),
  ])
  .map((m) => m[1]);

const quizRoVaoJs = existsSync('out/_next/static')
  ? tatCaFile('out/_next/static', '.js').filter((file) => {
      const noiDung = giaiMa(readFileSync(file, 'utf8'));
      return deBai.some((dong) => noiDung.includes(dong));
    })
  : ['không thấy out/_next/static'];
check(
  'chữ câu hỏi kiểm tra hiểu bài không lọt vào file JS nào',
  deBai.length > 0 && quizRoVaoJs.length === 0,
  quizRoVaoJs.length === 0 ? `${String(deBai.length)} câu mẫu, 0 file JS` : quizRoVaoJs.join(', '),
);

/*
 * Phép kiểm dương, cùng lý do với cặp ở trên: một trang chỉ được mang câu CỦA MÌNH. Q001 là câu
 * đầu của `pe`, nên nó phải có trong HTML trang `pe` và KHÔNG có trong trang công thức khác.
 */
const deBaiQ001 = deBai.find((dong) => dong.startsWith('P/E của một doanh nghiệp thép'));
let roeHtml = '';
try {
  roeHtml = readFileSync('out/cong-thuc/roe/index.html', 'utf8');
} catch {
  // check dưới tự trượt vì `detailHtml` rỗng thì vế đầu đã sai.
}
check(
  'câu hỏi của một công thức chỉ nằm trong HTML trang của chính nó',
  deBaiQ001 !== undefined &&
    detailHtml.includes(deBaiQ001) &&
    roeHtml !== '' &&
    !roeHtml.includes(deBaiQ001),
  'out/cong-thuc/pe/index.html · out/cong-thuc/roe/index.html',
);

/*
 * ── Lời giải khối Ví dụ thực tế (29/09/2026) ─────────────────────────────
 *
 * Cùng bất biến với câu hỏi ở trên: lời giải của 111 ví dụ là chữ mà mỗi trang chỉ cần phần của chính
 * nó, nên `page.tsx` đọc lúc build qua `@/application/vi-du` rồi truyền xuống bằng prop — xem docblock
 * `src/core/vi-du/types.ts`. `build-only-imports.test.ts` gác tầng import; phép kiểm này gác tầng
 * kết quả dựng. Mẫu là các câu mô tả của dòng Thay số (`moTa.vi`), đủ dài để không trùng chữ khác.
 */
const FILE_VI_DU = 'src/core/vi-du/items.ts';
const nguonViDu = existsSync(FILE_VI_DU) ? readFileSync(FILE_VI_DU, 'utf8') : '';
const moTaViDu = [...nguonViDu.matchAll(/moTa: \{\s*vi:\s*'([^'$]{30,})'/g)].map((m) => m[1]);
const viDuRoVaoJs = existsSync('out/_next/static')
  ? tatCaFile('out/_next/static', '.js').filter((file) => {
      const noiDung = giaiMa(readFileSync(file, 'utf8'));
      return moTaViDu.some((dong) => noiDung.includes(dong));
    })
  : ['không thấy out/_next/static'];
check(
  'chữ lời giải khối Ví dụ thực tế không lọt vào file JS nào',
  moTaViDu.length > 0 && viDuRoVaoJs.length === 0,
  viDuRoVaoJs.length === 0
    ? `${String(moTaViDu.length)} câu mẫu, 0 file JS`
    : viDuRoVaoJs.join(', '),
);

/* Phép kiểm dương: lời giải ví dụ của `pe` có trong HTML trang `pe`, không có trong trang `roe`. */
const dauPe = nguonViDu.indexOf('\n  pe: {');
const khoiPe = dauPe < 0 ? '' : nguonViDu.slice(dauPe, nguonViDu.indexOf('\n  },\n', dauPe));
const moTaPe = [...khoiPe.matchAll(/moTa: \{\s*vi:\s*'([^'$]{20,})'/g)].map((m) => m[1]);
check(
  'lời giải ví dụ của một công thức chỉ nằm trong HTML trang của chính nó',
  moTaPe.length > 0 &&
    moTaPe.every((dong) => detailHtml.includes(dong)) &&
    roeHtml !== '' &&
    !moTaPe.some((dong) => roeHtml.includes(dong)),
  'out/cong-thuc/pe/index.html · out/cong-thuc/roe/index.html',
);

/*
 * ── Câu hỏi thường gặp (10/11/2026) ──────────────────────────────────────
 *
 * Cùng bất biến với hai khối ngay trên: câu hỏi của cả thư viện chỉ đọc lúc build qua
 * `@/application/hoi-dap`, mỗi trang mang phần của mình — xem docblock `src/core/hoi-dap/types.ts`.
 * Mẫu là các câu hiển thị (`hoi.vi`) trong `src/core/hoi-dap/items/`.
 */
const DIR_HOI_DAP = 'src/core/hoi-dap/items';
const fileHoiDap = existsSync(DIR_HOI_DAP)
  ? readdirSync(DIR_HOI_DAP).filter((ten) => ten.endsWith('.ts') && ten !== 'index.ts')
  : [];
/** `id → câu hỏi (vi)` đọc từ mã nguồn: khối của mỗi id mở bằng `'id': [` hoặc `id: [`. */
const hoiTheoId = new Map();
/** Như trên nhưng chỉ câu ĐÃ có `traLoi`: câu chưa trả lời không ra màn nên không có trong HTML. */
const hoiDaTraLoiTheoId = new Map();
for (const ten of fileHoiDap) {
  const nguon = readFileSync(join(DIR_HOI_DAP, ten), 'utf8');
  const khoi = [...nguon.matchAll(/\n {2}'?([a-z0-9-]+)'?: \[/g)];
  khoi.forEach((m, i) => {
    const het = khoi[i + 1]?.index ?? nguon.length;
    const doan = nguon.slice(m.index, het);
    const cau = [...doan.matchAll(/hoi: \{\s*vi:\s*'((?:[^'\\]|\\.){15,}?)'/g)].map((x) =>
      x[1].replace(/\\'/g, "'"),
    );
    if (cau.length > 0) hoiTheoId.set(m[1], cau);
    const daTraLoi = doan
      .split(/(?=\n {4}\{\n {6}hoi: )/)
      .filter((muc) => muc.includes('traLoi:'))
      .flatMap((muc) =>
        [...muc.matchAll(/hoi: \{\s*vi:\s*'((?:[^'\\]|\\.){15,}?)'/g)].map((x) =>
          x[1].replace(/\\'/g, "'"),
        ),
      );
    if (daTraLoi.length > 0) hoiDaTraLoiTheoId.set(m[1], daTraLoi);
  });
}
const tatCaHoi = [...hoiTheoId.values()].flat();
const hoiRoVaoJs = existsSync('out/_next/static')
  ? tatCaFile('out/_next/static', '.js').filter((file) => {
      const noiDung = giaiMa(readFileSync(file, 'utf8'));
      return tatCaHoi.some((cau) => noiDung.includes(cau));
    })
  : ['không thấy out/_next/static'];
check(
  'chữ câu hỏi thường gặp không lọt vào file JS nào',
  tatCaHoi.length > 0 && hoiRoVaoJs.length === 0,
  hoiRoVaoJs.length === 0 ? `${String(tatCaHoi.length)} câu, 0 file JS` : hoiRoVaoJs.join(', '),
);

/** React thoát `& < > " '` trong chữ của HTML. */
const thoatHtml = (s) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
const hoiPe = hoiDaTraLoiTheoId.get('pe') ?? [];
const hoiRoe = new Set(hoiDaTraLoiTheoId.get('roe') ?? []);
check(
  'câu hỏi thường gặp của một công thức chỉ nằm trong HTML trang của chính nó',
  hoiPe.length > 0 &&
    hoiPe.every((cau) => detailHtml.includes(thoatHtml(cau))) &&
    roeHtml !== '' &&
    !hoiPe.some((cau) => !hoiRoe.has(cau) && roeHtml.includes(thoatHtml(cau))),
  `out/cong-thuc/pe/index.html (${String(hoiPe.length)} câu) · out/cong-thuc/roe/index.html`,
);

/*
 * ── Bài "Hướng dẫn sử dụng" từng công thức (WF-21, 02/10/2026) ───────────
 *
 * Khác ba khối ngay trên, phép kiểm ở đây KHÔNG đi tìm chữ rò vào gói JS — và đó là một điểm đáng
 * ghi chứ không phải chỗ bị bỏ sót. Nội dung bài là dữ liệu Registry (`explanation`, `variables`)
 * vốn đã nằm sẵn trong gói của màn chi tiết, cộng chuỗi i18n dùng chung; không có khối chữ nào
 * MỚI để rò. Ranh giới chỉ-lúc-build của `@/application/huong-dan` vẫn cần, nhưng vì lý do khác —
 * một client component gọi nó sẽ chạy hàng trăm lượt `calc` ngay trên máy người dùng — và
 * `build-only-imports.test.ts` gác đúng việc ấy ở tầng import.
 *
 * Thứ cần gác ở đây là lời hứa của chính bản thiết kế: bài phải DỰNG SẴN (đọc được khi mất mạng,
 * in được, Google đọc được), phải có đủ cho cả 111 công thức, và phải BẤM TỚI ĐƯỢC từ màn công
 * thức — "bấm vào là xem được" mà không có lối vào thì chỉ là một URL không ai biết.
 */
const DIR_HUONG_DAN = 'out/huong-dan/cong-thuc';
let guideHtml = '';
try {
  guideHtml = readFileSync(`${DIR_HUONG_DAN}/pe/index.html`, 'utf8');
} catch {
  // check dưới tự trượt vì chuỗi rỗng.
}

/*
 * Mục "Khi kết quả hiện _ _" in câu của `guide-111.json` theo MÃ, nhưng mã nào có mặt thì vẫn do
 * CHẠY `calc` lúc build quyết định. Hai assert dưới đây đo đúng điều ấy trên bản dựng thật:
 *
 *   · `pe` chia cho 0 được → câu của mã `DIVIDE_BY_ZERO` phải có mặt;
 *   · `pe` KHÔNG bao giờ thiếu chuỗi giá → câu của mã `MISSING_SERIES` phải VẮNG.
 *
 * Một bảng mã khai tay sẽ trượt vế thứ hai. Và câu của `calc` ("Chưa tính được P/E vì EPS bằng
 * 0.") phải VẮNG hẳn khỏi bài từ 05/10/2026 — nó vẫn sống trên màn tính, chỉ không vào bài nữa.
 */
check(
  'bài hướng dẫn dựng sẵn trong HTML tĩnh, mã cảnh báo lấy bằng cách chạy calc',
  guideHtml !== '' &&
    !guideHtml.includes(BAILOUT) &&
    guideHtml.includes('Một ô ở mẫu số đang bằng 0.') &&
    !guideHtml.includes('Chưa đủ số phiên giá.') &&
    !guideHtml.includes('Chưa tính được P/E vì EPS bằng 0.') &&
    /* Chữ "lấy số ở đâu" viết riêng cho ô `eps` của P/E: nó chỉ sinh ra khi thân bài dựng THẬT,
       nên nó là vế "bài dựng ĐỦ" bên cạnh vế "bài có dựng" ở trên. Chuỗi này cũng chứng minh kho
       chữ riêng (766 câu, `guide-111.json` 05/10/2026) đã vào được tới HTML tĩnh. */
    guideHtml.includes('Báo cáo tài chính, mục lãi cơ bản trên cổ phiếu.') &&
    /* Và nó phải đứng cạnh TÊN Ô lấy từ Registry, trong một `<dl>` — đó là thứ phân biệt bản
       `oNhap` có khoá với bản trước (một `<ul>` các cụm tách từ chuỗi " · ", nơi tên ô chỉ là mấy
       chữ đầu câu). Thiếu `<dt>` thì chữ vẫn in ra nhưng không gắn vào ô nào. */
    guideHtml.includes('<dt') &&
    guideHtml.includes('EPS - lợi nhuận trên mỗi cổ phiếu'),
  'out/huong-dan/cong-thuc/pe/index.html',
);

/*
 * Bài KHÔNG được in lại ba câu của khối "Giải thích cho người mới" — cửa gác của lời phê đợt 5
 * (03/10/2026): *"đây là hướng dẫn sử dụng nên khi bấm vào đó thì nó là hướng dẫn sử dụng như nào
 * chứ không phải viết lại thông tin của phần đó"*.
 *
 * Đo trên bản DỰNG THẬT chứ chỉ ở tầng kiểu: `huong-dan.test.ts` đã gác bằng cách bỏ hẳn bốn
 * trường diễn giải khỏi `BaiHuongDan`, nhưng một câu vẫn có thể quay lại bằng đường khác (ai đó
 * thêm `<Pick value={...}>` vào `GuideBody`, hoặc dựng lại bảng ô nhập). Chuỗi dưới đây là câu
 * `whenToUse` của P/E — chính là nội dung của mục "Dùng để làm gì" ở đợt 1–4.
 */
check(
  'bài hướng dẫn không in lại ba câu của khối Giải thích',
  guideHtml !== '' &&
    !guideHtml.includes('Dùng khi bạn đang xem một cổ phiếu') &&
    !guideHtml.includes('Lấy con số này ở đâu'),
  'out/huong-dan/cong-thuc/pe/index.html',
);

/*
 * 766 câu chữ riêng (03/10/2026 và `guide-111.json` 05/10/2026) KHÔNG được rò vào gói JS — đây là
 * lý do kho ấy nằm ở `src/core/huong-dan/` chứ không ở từ điển i18n. Từ điển `vi.ts` đi vào gói
 * của MỌI trang, nên 766 câu ở đó là vài chục kB nằm trên cả những màn không ai mở hướng dẫn.
 *
 * `build-only-imports.test.ts` đã gác ở tầng import, nhưng cửa ấy không thấy chữ được CHÉP sang
 * một module khác — đúng lý do ba khối how-to / quiz / ví dụ đều có thêm một phép kiểm trên bản
 * dựng. Chuỗi dò lấy từ câu `luuY` của ô `eps`, thứ chỉ có trong kho chữ và không câu nào khác
 * trong sản phẩm mang.
 */
const CHU_RIENG = 'Lấy một quý rồi đọc như cả năm là lỗi thường gặp nhất';
const chuRiengRoVaoJs = existsSync('out/_next/static')
  ? tatCaFile('out/_next/static', '.js').filter((file) =>
      readFileSync(file, 'utf8').includes(CHU_RIENG),
    )
  : ['không thấy out/_next/static'];
check(
  'chữ riêng của bài hướng dẫn không rò vào gói JS — nó chỉ được đọc lúc build',
  chuRiengRoVaoJs.length === 0,
  chuRiengRoVaoJs.length === 0 ? '0 tệp' : chuRiengRoVaoJs.join(', '),
);

/*
 * Mục "Đọc biểu đồ" viết RIÊNG cho từng công thức (13/10/2026) — sáu trăm đoạn × 2 thứ tiếng ở
 * `src/core/huong-dan/bieu-do/noi-dung/`.
 *
 * Năm vế, đo trên bản dựng thật của `pe`:
 *
 *   · bài gọi hình bằng đúng TÊN màn tính in dưới hình ("P/E theo Giá thị trường"), và có đoạn chữ
 *     của riêng công thức ấy — chứng minh kho chữ mới đã vào tới HTML tĩnh;
 *   · MỌI mục của ô chọn "Xem kết quả đổi theo" đều có hình của nó trong bài, không riêng mục mặc
 *     định: `pe` phải có cả "P/E theo EPS". Khung "?" trên màn tính tra chữ theo đúng mục đang chọn,
 *     nên thiếu một hình là có một lựa chọn bấm "?" ra chữ của hình khác;
 *   · cái tên cũ không còn: chủ dự án đọc "Biểu đồ quét độ nhạy" trên màn và hỏi nó nghĩa là gì;
 *   · hai câu chỉ tới dòng "Xem kết quả đổi theo" và "Loại biểu đồ" không còn — chủ dự án bảo gỡ;
 *   · đoạn chữ ấy KHÔNG nằm trong tệp JS nào. Bài đi sang màn tính bằng prop `bai` (khung "?" cạnh
 *     biểu đồ), tức nằm trong HTML của đúng trang đó; rò vào gói JS thì 103 trang cùng trả tiền cho
 *     chữ của nhau. Cùng lý do và cùng cách dò với `CHU_RIENG` ngay trên.
 */
const CHU_BIEU_DO = 'Đây là phép thử nếu giá đổi thì P/E ra bao nhiêu';
const chuBieuDoRoVaoJs = existsSync('out/_next/static')
  ? tatCaFile('out/_next/static', '.js').filter((file) =>
      readFileSync(file, 'utf8').includes(CHU_BIEU_DO),
    )
  : ['không thấy out/_next/static'];
check(
  'mục "Đọc biểu đồ" gọi đúng tên hình của màn tính, và chữ riêng của nó không rò vào gói JS',
  guideHtml.includes('P/E theo Giá thị trường') &&
    guideHtml.includes('P/E theo EPS') &&
    guideHtml.includes(CHU_BIEU_DO) &&
    !guideHtml.includes('quét độ nhạy') &&
    !guideHtml.includes('Lựa chọn ở dòng') &&
    chuBieuDoRoVaoJs.length === 0,
  chuBieuDoRoVaoJs.length === 0
    ? 'out/huong-dan/cong-thuc/pe/index.html · 0 tệp JS'
    : chuBieuDoRoVaoJs.join(', '),
);

check(
  'bài hướng dẫn có đúng một <h1> — thân màn tự mang tiêu đề, thanh trên bày nút quay lại',
  (guideHtml.match(/<h1[\s>]/g) ?? []).length === 1,
  `${String((guideHtml.match(/<h1[\s>]/g) ?? []).length)} thẻ h1`,
);

const soBaiHuongDan = existsSync(DIR_HUONG_DAN)
  ? readdirSync(DIR_HUONG_DAN).filter((ten) => existsSync(`${DIR_HUONG_DAN}/${ten}/index.html`))
      .length
  : 0;
check(
  'đủ bài hướng dẫn cho cả thư viện — không công thức nào bị bỏ lại',
  soBaiHuongDan === TONG_CONG_THUC,
  `${String(soBaiHuongDan)} / ${String(TONG_CONG_THUC)} bài`,
);

/*
 * Lối vào: màn công thức phải có link sang bài của CHÍNH nó. Đây là vế "ai muốn xem lúc nào thì
 * bấm vào là xem được" của yêu cầu gốc, và là thứ duy nhất trong cả gói mà người dùng chạm tới.
 */
/*
 * Lối vào là HAI nút "?" (ô nhập · biểu đồ), mỗi nút mang neo của mục nó mở — nên không còn href
 * trần `/huong-dan/cong-thuc/pe/` nào. Kiểm cả hai neo chứ một: mỗi nút đi với một khối, và mất
 * một nút là mất lối vào của đúng khối ấy, thứ không nút nào khác bù được.
 *
 * BA nút ở đợt 5; nút cạnh khối Công thức đi ngày 05/10/2026 cùng mục `hieu-cong-thuc`, vì
 * `guide-111.json` không có chữ nào cho việc đọc hình công thức. Vế thứ hai của phép kiểm gác điều
 * ấy: neo cũ không được còn sót lại ở đâu, vì một nút trỏ vào mục không tồn tại là một cú bấm rơi
 * xuống đầu trang.
 *
 * Vẫn là `<a href>` thật, nên phép kiểm này đo đúng lời hứa "bấm vào là xem được" cả khi
 * JavaScript chưa tải xong.
 */
check(
  'màn công thức có hai nút "?" trỏ vào hai mục của bài hướng dẫn của chính nó',
  ['nhap-so', 'doc-bieu-do'].every((muc) =>
    detailHtml.includes(`href="/huong-dan/cong-thuc/pe/#${muc}"`),
  ) && !detailHtml.includes('#hieu-cong-thuc'),
  'out/cong-thuc/pe/index.html',
);

/*
 * Khung hướng dẫn mở tại nút — ranh giới "dựng khi có người bấm".
 *
 * Hai vế, và chúng cố ý NGƯỢC nhau:
 *
 *   1. DỮ LIỆU của bài CÓ trong trang, vì `page.tsx` dựng nó lúc build rồi truyền prop. Chữ "lấy
 *      số ở đâu" của ô `eps` là mẫu tốt: nó nằm trong kho chỉ-đọc-lúc-build, nên nó không thể lọt
 *      vào HTML bằng đường nào khác.
 *   2. MARKUP của khung thì KHÔNG, vì `goiY === null` lúc dựng — khung chỉ mount sau một cú bấm.
 *      Neo `id="goi-y-nhap-so"` chỉ sinh ra lúc thân bài dựng thật.
 *
 * Vế 2 từng dò chuỗi "Lấy số ở đâu" — nhãn `<h3>` của khối ô nhập. Nhãn ấy BỎ ngày 05/10/2026
 * (trùng với `<h2>` của mục; lý do ở `vi.ts`), nên phép dò đổi sang neo `id`. Neo chắc hơn hẳn
 * một câu chữ: nó là cấu trúc, không ai sửa nó khi biên tập văn phong.
 *
 * Mất vế 1 nghĩa là khung phải tự đi lấy dữ liệu lúc chạy; mất vế 2 nghĩa là cả 111 trang gánh
 * thêm một khối chữ mà phần lớn lượt xem không mở ra.
 *
 * Chú thích cũ ở đây nói khung "nằm sau `next/dynamic`" — SAI từ đợt 4, và sai một cách đáng sửa
 * chứ không phải lỗi chính tả: `FormulaDetail` import `GuideHintPanel` TĨNH, nên cả module
 * `GuideBody` nằm trong gói của 111 trang chi tiết dù người dùng có bấm "?" hay không. Phép kiểm
 * vẫn đúng (markup không có trong HTML tĩnh), chỉ LÝ DO là khác. Con số "+3,0 kB so với +20,5 kB"
 * cũng đo cho kiến trúc đợt 2 và chưa đo lại cho bản tĩnh này — `npm run size` là chỗ biết.
 */
check(
  'dữ liệu bài hướng dẫn dựng sẵn trong trang chi tiết, nhưng khung thì chưa dựng hình',
  detailHtml.includes('Báo cáo tài chính, mục lãi cơ bản trên cổ phiếu.') &&
    !detailHtml.includes('id="goi-y-nhap-so"'),
  'out/cong-thuc/pe/index.html',
);

/* ── Màn "Về chúng tôi" ──────────────────────────────────────────────────── */

let aboutHtml = '';
try {
  aboutHtml = readFileSync('out/ve-chung-toi/index.html', 'utf8');
} catch {
  // check dưới tự trượt.
}

/*
 * Màn này là SERVER component có chủ đích: toàn bộ prose phải nằm sẵn trong HTML tĩnh, vì đó là
 * thứ bộ máy tìm kiếm đọc và cũng là thứ hiện ra khi JavaScript chưa tải. Kiểm hai đoạn chữ ở hai
 * đầu trang chứ không chỉ một, để "trang có dựng" và "trang dựng ĐỦ" là hai điều khác nhau.
 */
check(
  'màn Về chúng tôi dựng sẵn prose trong HTML tĩnh, không phải đảo client',
  aboutHtml !== '' &&
    !aboutHtml.includes(BAILOUT) &&
    aboutHtml.includes('đồ thị phụ thuộc') &&
    aboutHtml.includes('Faculator không phải là gì'),
);

/*
 * Đúng MỘT `<h1>`. Màn này cố ý đứng ngoài `HEADER_TITLES` để dải mở đầu tự mang tiêu đề — thêm
 * nó vào bảng mà quên gỡ hero là trang có hai tiêu đề cấp một. Xem `routes.ts`.
 */
check(
  'màn Về chúng tôi có đúng một <h1> — hero tự mang tiêu đề',
  (aboutHtml.match(/<h1[\s>]/g) ?? []).length === 1,
  `${String((aboutHtml.match(/<h1[\s>]/g) ?? []).length)} thẻ h1`,
);

/*
 * Bản vẽ có hai nút; chủ dự án bỏ nút "Cài lên thiết bị" vì làm thật thì phải bắt
 * `beforeinstallprompt`, thứ Safari iOS không có. Cửa này chặn nút ấy quay lại khi ai đó mở lại
 * bản vẽ, và chặn luôn chiều ngược lại — nút CTA biến mất thì trang mất đường ra duy nhất.
 */
check(
  'dải kêu gọi có đúng một nút, trỏ về /cong-thuc/',
  (aboutHtml.match(/class="[^"]*ctaAction/g) ?? []).length === 1,
);

/*
 * Ảnh minh hoạ là tài sản do người dựng chép tay vào `public/`, không phải thứ build sinh ra —
 * nên quên chép thì mọi thứ vẫn xanh và chỉ có một ô vỡ giữa trang. Kiểm cả kích thước khai trong
 * thẻ: đó là thứ chừa sẵn khung cho ảnh, thiếu là trang giật khi ảnh về.
 */
check(
  'ảnh minh hoạ có trong out/ và thẻ khai sẵn kích thước',
  existsSync('out/about-hero.png') && /<img[^>]+width="1040"[^>]+height="716"/.test(aboutHtml),
  existsSync('out/about-hero.png') ? '' : 'thiếu public/about-hero.png',
);

/* ── Trang 404 (đợt 14) ──────────────────────────────────────────────────── */

let notFoundHtml = '';
try {
  notFoundHtml = readFileSync('out/404.html', 'utf8');
} catch {
  // check dưới tự trượt.
}

check(
  'trang 404 là bản tiếng Việt, nằm trong AppShell',
  notFoundHtml.includes('Không tìm thấy trang này') && notFoundHtml.includes('href="/tim-kiem/"'),
  'trước đợt 14 là bản mặc định tiếng Anh của Next, không thanh điều hướng',
);

/* ── PWA (gói 3.6.2) ─────────────────────────────────────────────────────── */

check(
  'manifest được khai trong HTML và có mặt trong out/',
  listHtml.includes('rel="manifest"') && existsSync('out/manifest.webmanifest'),
);

check(
  'service worker có mặt ở gốc out/ — phải ở gốc thì phạm vi mới phủ cả site',
  existsSync('out/sw.js'),
);

/*
 * PNG là thứ QUYẾT ĐỊNH việc cài được hay không: Chrome từ chối biểu tượng SVG trong manifest
 * và iOS không đọc SVG cho apple-touch-icon. Trước đợt 15 manifest chỉ khai SVG nên PWA không
 * cài được ở nền tảng nào — build vẫn xanh. Cửa kiểm này chặn việc đó tái diễn.
 */
check(
  'biểu tượng PNG có đủ: 192, 512, maskable 512 và apple-touch 180',
  ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'].every((name) =>
    existsSync(`out/${name}`),
  ),
);

const manifest = existsSync('out/manifest.webmanifest')
  ? readFileSync('out/manifest.webmanifest', 'utf8')
  : '';

check(
  'manifest khai biểu tượng PNG chứ không chỉ SVG',
  manifest.includes('image/png') && manifest.includes('maskable'),
);

check('biểu tượng SVG vẫn còn cho tab trình duyệt', existsSync('out/icon.svg'));

/*
 * SVG phải là XML HỢP LỆ, không chỉ là "file có tồn tại".
 *
 * Lỗi thật đã gặp: comment trong `icon.svg` viết tên biến CSS đầy đủ (hai dấu gạch ở đầu).
 * Đặc tả XML cấm chuỗi hai gạch ngang bên trong comment, nên trình duyệt TỪ CHỐI dựng cả
 * file — favicon và mục SVG của manifest hỏng im lặng, không lỗi nào hiện ra ở đâu, và
 * `existsSync` vẫn xanh vì file vẫn nằm đó. Bắt được bằng cách nạp thử vào <img> trong
 * Chrome; ở đây gác lại bằng chính điều kiện gây lỗi.
 */
const svgFiles = ['out/icon.svg', 'out/icon-maskable.svg'].filter((f) => existsSync(f));
const badSvg = svgFiles.filter((file) =>
  [...readFileSync(file, 'utf8').matchAll(/<!--([\s\S]*?)-->/g)].some((m) => m[1].includes('--')),
);

check(
  'SVG là XML hợp lệ — không có "--" trong comment',
  svgFiles.length > 0 && badSvg.length === 0,
  badSvg.length > 0
    ? `${badSvg.join(', ')} — trình duyệt sẽ từ chối dựng, favicon hỏng im lặng`
    : `${String(svgFiles.length)} file`,
);

/*
 * Đường ra khỏi trang chi tiết.
 *
 * Chủ dự án báo: vào một công thức rồi thì không có lối quay về danh sách để chọn cái khác.
 * Kiểm trên HTML TĨNH chứ không chỉ ở test jsdom — nút này phải là thẻ `<a>` thật, có mặt từ
 * lượt tải đầu, chạy được cả khi JavaScript chưa tải xong. Dựng bằng `<button>` + router là
 * lọt test mà hỏng đúng lúc mạng chậm.
 */
/*
 * Hai chuỗi phải nằm trong CÙNG MỘT thẻ <a>, không phải hai lần `includes` rời nhau.
 *
 * Bản trước kiểm rời và vì thế không gác được gì: vế `href="/cong-thuc/"` luôn đúng trên mọi
 * trang nhờ thanh điều hướng dưới (BottomTabBar render sẵn link ấy vào HTML tĩnh), nên thay
 * BackLink bằng `<button onClick={router.push}>Danh sách công thức</button>` thì chữ vẫn được
 * dựng vào HTML, href vẫn có từ thanh dưới — hai vế đều đạt, cửa xanh, mà nút quay về chết
 * đúng lúc mạng chậm. Chính là regression mà comment phía trên nói phép kiểm này tồn tại để chặn.
 *
 * Lookahead phủ định chặn không cho vắt qua `</a>`, nên chữ phải thật sự nằm trong thẻ neo đó.
 */
const BACK_LINK = /<a[^>]*href="\/cong-thuc\/"[^>]*>(?:(?!<\/a>)[\s\S])*?Danh sách công thức/;
const detailPages = ['out/cong-thuc/pe/index.html', 'out/cong-thuc/rsi-wilder/index.html'];
const withBackLink = detailPages.filter((page) => {
  if (!existsSync(page)) return false;
  return BACK_LINK.test(readFileSync(page, 'utf8'));
});

check(
  'trang chi tiết có link quay về danh sách NGAY trong HTML tĩnh',
  withBackLink.length === detailPages.length,
  `${String(withBackLink.length)}/${String(detailPages.length)} trang`,
);

/*
 * Icon Cài đặt (28/10/2026) — chủ dự án bỏ mục "Cài đặt" khỏi thanh nav (PC lẫn thanh tab dưới) và đặt
 * một icon bánh răng ngay bên trái nút Sáng/Tối.
 *
 * Kiểm trên HTML TĨNH hai lời hứa mà jsdom không thấy được ở bản build thật:
 *
 * 1. Mỗi trang có đúng MỘT link tới /cai-dat/ — icon ấy — và nó là thẻ `<a>` thật đứng NGAY TRƯỚC nút
 *    Sáng/Tối. Hai link nghĩa là một thanh nav vẫn còn mục Cài đặt; không link nào nghĩa là icon chỉ
 *    dựng sau hydrate. Màn Danh mục cũng phải có nó trong HTML: CSS chỉ giấu nó dưới 1024px.
 * 2. Trang /cai-dat/ dựng SẴN `aria-current="page"` trên icon, và đó là thuộc tính `aria-current` DUY
 *    NHẤT của trang — không mục nav nào được sáng ở màn này (xem `activeRouteKey()`).
 *
 * Bản build đọc nhãn tiếng Việt (lượt dựng tĩnh luôn là `vi`), nên nhận nút Sáng/Tối qua nhãn của nó.
 */
const ICON_CAI_DAT =
  /<a[^>]*href="\/cai-dat\/"[^>]*>(?:(?!<\/a>)[\s\S])*<\/a><button[^>]*aria-label="Chuyển sang giao diện tối"/;
const trangCoIcon = [
  'out/cong-thuc/index.html',
  'out/cong-thuc/pe/index.html',
  'out/danh-muc/index.html',
  'out/cai-dat/index.html',
  'out/ve-chung-toi/index.html',
];
/*
 * Ẩn tạm Cài đặt (16/11/2026, `SETTINGS_ENABLED` trong `routes.ts`, đọc bằng regex để không sửa hai
 * nơi): tắt thì mọi trang phải có KHÔNG link nào tới /cai-dat/, và /cai-dat/ chỉ còn chuyển hướng.
 */
const SETTINGS_ENABLED = /SETTINGS_ENABLED: boolean = true/.test(
  readFileSync('src/application/routes.ts', 'utf8'),
);
const loiIcon = trangCoIcon.flatMap((page) => {
  if (!existsSync(page)) return [`${page}: không có`];
  const html = readFileSync(page, 'utf8');
  const soLink = (html.match(/href="\/cai-dat\/"/g) ?? []).length;
  if (!SETTINGS_ENABLED) {
    return soLink === 0 ? [] : [`${page}: còn ${String(soLink)} link tới /cai-dat/`];
  }
  if (soLink !== 1) return [`${page}: ${String(soLink)} link tới /cai-dat/`];
  if (!ICON_CAI_DAT.test(html)) return [`${page}: link không đứng ngay trước nút Sáng/Tối`];
  return [];
});

check(
  SETTINGS_ENABLED
    ? 'mỗi trang đúng MỘT link Cài đặt — icon ngay trước nút Sáng/Tối, không còn mục nav'
    : 'Cài đặt đang ẩn tạm — không trang nào còn link tới /cai-dat/',
  loiIcon.length === 0,
  loiIcon.length === 0 ? `${String(trangCoIcon.length)} trang` : loiIcon.join(' · '),
);

const htmlCaiDat = existsSync('out/cai-dat/index.html')
  ? readFileSync('out/cai-dat/index.html', 'utf8')
  : '';
const soDangMo = (htmlCaiDat.match(/aria-current="page"/g) ?? []).length;
/* Hai lookahead vì thứ tự thuộc tính là việc của `next/link` (nó đặt `href` sau các prop khác). */
const iconDangMo = /<a(?=[^>]*href="\/cai-dat\/")(?=[^>]*aria-current="page")[^>]*>/.test(
  htmlCaiDat,
);

check(
  SETTINGS_ENABLED
    ? 'trang Cài đặt dựng sẵn aria-current trên icon, không mục nav nào sáng'
    : 'trang Cài đặt đang ẩn tạm chỉ chuyển về /cong-thuc/',
  SETTINGS_ENABLED
    ? iconDangMo && soDangMo === 1
    : /http-equiv="refresh"[^>]*url=\/cong-thuc\//.test(htmlCaiDat),
  `icon ${iconDangMo ? 'có' : 'KHÔNG có'} aria-current · ${String(soDangMo)} thuộc tính trong trang`,
);

/*
 * ── Gói JS của trang chi tiết (đợt tối ưu 28/10/2026) ──────────────────────────────────────────
 *
 * Ba lỗi đã đo được và đã sửa, mỗi lỗi một phép kiểm để nó không quay lại lặng lẽ:
 *
 * 1. Trang chi tiết từng tải chunk của route DANH SÁCH (39,6 kB gzip): Next trộn client manifest
 *    theo đoạn đường dẫn và lấy bản sau đè bản trước, mà module `T` vừa nằm trong cây server của
 *    layout vừa nằm trong cây server của `app/cong-thuc/page`. Xem docblock `BrowseT.tsx`.
 * 2. Trang chi tiết từng chở cả 111 công thức. Nay `FormulaDetailHost` nạp đúng nhóm của mình; trang
 *    `pe` (nhóm `multiples`) không được mang mã của `rsi-wilder` hay `ty-so-sharpe`.
 * 3. Từ điển tiếng Anh từng nằm trong chunk chung của mọi trang. Nay nạp động (`loadLocale`), nên
 *    không HTML nào được tham chiếu chunk chứa nó.
 */
const chunkCuaTrang = (page) => {
  if (!existsSync(page)) return [];
  const html = readFileSync(page, 'utf8');
  return [...new Set(html.match(/\/_next\/static\/chunks\/[^"]+?\.js/g) ?? [])].map((src) =>
    join('out', decodeURIComponent(src)),
  );
};
const trangChiTiet = ['out/cong-thuc/pe/index.html', 'out/cong-thuc/rsi-wilder/index.html'];
const nhamChunkDanhSach = trangChiTiet.filter((page) =>
  existsSync(page) ? readFileSync(page, 'utf8').includes('app/cong-thuc/page-') : true,
);
check(
  'trang chi tiết không tải chunk của route danh sách (lỗi trộn manifest của module `T`)',
  nhamChunkDanhSach.length === 0,
  nhamChunkDanhSach.length === 0
    ? `${String(trangChiTiet.length)} trang`
    : nhamChunkDanhSach.join(' · '),
);

const maCuaPe = chunkCuaTrang('out/cong-thuc/pe/index.html')
  .filter((file) => existsSync(file))
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');
const nhomKhac = ['rsi-wilder', 'ty-so-sharpe'].filter((id) => maCuaPe.includes(`"${id}"`));
check(
  'trang pe chỉ chở nhóm công thức của nó — không mang mã của nhóm khác',
  maCuaPe !== '' && nhomKhac.length === 0,
  maCuaPe === ''
    ? 'không đọc được chunk của pe'
    : nhomKhac.length === 0
      ? 'đúng nhóm'
      : nhomKhac.join(', '),
);

// Từ 14/12/2026 mỗi loại hình biểu đồ là một chunk riêng (`src/ui/charts/renderers.tsx`). Trang `pe`
// mở bằng đường quét, nên không được tải sẵn mã vành khuyên hay thang đo; hai mốc là thuộc tính chỉ
// `DonutChart` và `GaugeChart` ghi ra. Đỏ ở đây nghĩa là có chỗ import tĩnh một renderer.
const rendererLaTrenPe = [
  ['DonutChart', 'data-donut-popup'],
  ['GaugeChart', 'data-kim'],
]
  .filter(([, moc]) => maCuaPe.includes(moc))
  .map(([ten]) => ten);
check(
  'trang pe không tải sẵn renderer biểu đồ nó không vẽ lúc mở',
  maCuaPe !== '' && rendererLaTrenPe.length === 0,
  maCuaPe === ''
    ? 'không đọc được chunk của pe'
    : rendererLaTrenPe.length === 0
      ? 'chỉ chunk đường'
      : rendererLaTrenPe.join(', '),
);

// Mốc phải là chuỗi CHỈ `en.ts` có. Câu miễn trừ EN từng là mốc, nhưng từ 11/12/2026 nó nằm ở
// `core/disclaimer.ts` (file xuất PDF dùng chung), module mà `vi.ts` kéo vào chunk dùng chung của mọi
// trang, nên cổng báo đỏ nhầm trong khi từ điển thật vẫn ở chunk riêng (đo 14/12/2026).
const DAU_TU_DIEN_EN = 'Load a sample dataset';
const chunkTuDienEn = readdirSync('out/_next/static/chunks')
  .filter((f) => f.endsWith('.js'))
  .filter((f) => readFileSync(join('out/_next/static/chunks', f), 'utf8').includes(DAU_TU_DIEN_EN));
const trangNapSanEn = [
  'out/cong-thuc/index.html',
  'out/cong-thuc/pe/index.html',
  'out/danh-muc/index.html',
]
  .filter((page) => existsSync(page))
  .filter((page) => chunkTuDienEn.some((f) => readFileSync(page, 'utf8').includes(f)));
check(
  'từ điển tiếng Anh nằm ở chunk riêng, không trang nào nạp sẵn nó',
  chunkTuDienEn.length === 1 && trangNapSanEn.length === 0,
  `${String(chunkTuDienEn.length)} chunk chứa từ điển · ${trangNapSanEn.length === 0 ? 'không trang nào tham chiếu' : trangNapSanEn.join(' · ')}`,
);

/*
 * Giá thật của bộ mẫu (~69 kB gzip, `src/data/preset-bars.generated.ts`, 07/12/2026) chỉ được nạp TRỄ,
 * lúc bấm "Nạp mẫu" ở `/du-lieu/`. Dấu nhận: `v:[` cùng HAI khối lượng đầu tiên của file sinh, viết
 * y nguyên trong JS đã nén. Chỉ hai số vì Terser viết lại số tròn (7447000 thành 7447e3) và số lớn
 * (sang hex), nên một dãy dài hơn không còn nguyên văn. Có đúng một chunk mang nó, và không HTML nào
 * tham chiếu chunk ấy.
 */
/*
 * Chuỗi 250 phiên của ví dụ (`src/core/formulas/market-series-2026.ts`, ~13 kB gzip) nạp trễ từ
 * 14/12/2026, lúc bấm "Sử dụng dữ liệu mẫu" (`chuoi-vi-du.ts`). Dấu nhận: giá cao của phiên VN-Index
 * đầu tiên, một số lẻ Terser giữ nguyên văn và chỉ file ấy có. Trang chuỗi (`ema-n-phien`, `beta`,
 * `he-so-bien-thien`) từng chở nó trong chunk nhóm; nay không trang nào tham chiếu chunk mang nó.
 */
const DAU_CHUOI_VI_DU = '1675.38';
const chunkChuoiViDu = readdirSync('out/_next/static/chunks', { recursive: true })
  .filter((f) => String(f).endsWith('.js'))
  .filter((f) =>
    readFileSync(join('out/_next/static/chunks', String(f)), 'utf8').includes(DAU_CHUOI_VI_DU),
  )
  .map((f) => String(f).replaceAll('\\', '/'));
const trangNapSanChuoiViDu = [
  'out/cong-thuc/ema-n-phien/index.html',
  'out/cong-thuc/beta/index.html',
  'out/cong-thuc/he-so-bien-thien/index.html',
  'out/cong-thuc/ty-so-sharpe/index.html',
]
  .filter((page) => existsSync(page))
  .filter((page) => chunkChuoiViDu.some((f) => readFileSync(page, 'utf8').includes(f)));
check(
  'chuỗi 250 phiên của ví dụ nằm ở chunk nạp trễ, trang chuỗi không nạp sẵn nó',
  chunkChuoiViDu.length === 1 && trangNapSanChuoiViDu.length === 0,
  `${String(chunkChuoiViDu.length)} chunk chứa chuỗi · ${
    trangNapSanChuoiViDu.length === 0
      ? 'không trang nào tham chiếu'
      : trangNapSanChuoiViDu.join(', ')
  }`,
);

const giaMau = readFileSync('src/data/preset-bars.generated.ts', 'utf8');
const haiSoDau = /v: \[\s*([\d,\s]+?)\]/
  .exec(giaMau)?.[1]
  ?.split(',')
  .slice(0, 2)
  .map((so) => so.trim())
  .join(',');
const DAU_GIA_MAU = haiSoDau === undefined ? undefined : `v:[${haiSoDau},`;
const chunkGiaMau =
  DAU_GIA_MAU === undefined
    ? []
    : readdirSync('out/_next/static/chunks', { recursive: true })
        .filter((f) => String(f).endsWith('.js'))
        .filter((f) =>
          readFileSync(join('out/_next/static/chunks', String(f)), 'utf8').includes(DAU_GIA_MAU),
        )
        .map((f) => String(f).replaceAll('\\', '/'));
const trangNapSanGiaMau = ['out/du-lieu/index.html', 'out/cong-thuc/beta/index.html']
  .concat(['out/cong-thuc/pe/index.html', 'out/cong-thuc/index.html'])
  .filter((page) => existsSync(page))
  .filter((page) => chunkGiaMau.some((f) => readFileSync(page, 'utf8').includes(f)));
check(
  'giá thật của bộ mẫu nằm ở chunk nạp trễ, không trang nào nạp sẵn nó',
  chunkGiaMau.length === 1 && trangNapSanGiaMau.length === 0,
  `${String(chunkGiaMau.length)} chunk chứa giá mẫu · ${trangNapSanGiaMau.length === 0 ? 'không trang nào tham chiếu' : trangNapSanGiaMau.join(' · ')}`,
);

/*
 * Khối chuỗi công thức (WF-04, gói 5.2.3) — hai tính chất chỉ nhìn thấy được trên bản build.
 *
 * 1. Khối KHÔNG được có trong HTML tĩnh. Nó chỉ hiện ở chế độ Nâng cao, mà chế độ đọc từ
 *    localStorage sau hydrate; HTML build sẵn luôn là chế độ Cơ bản mặc định. Nếu id
 *    `khoi-chuoi` xuất hiện trong HTML tĩnh nghĩa là ai đó đã đổi mặc định sang Nâng cao —
 *    một thay đổi sản phẩm phải là quyết định, không phải tai nạn — hoặc điều kiện dựng khối
 *    bị nới. Cả hai đều đáng chặn ở đây vì không ca vitest nào nhìn thấy HTML xuất ra.
 *
 * 2. Thân khối (`ChainBody`) phải nằm trong một chunk NẠP TRỄ: có mặt trên đĩa nhưng không
 *    một file HTML nào tham chiếu bằng thẻ <script>. Đây đúng lời hứa của `ChainPanel` —
 *    111 trang chi tiết không trả tiền cho một khối chỉ 7 công thức dùng. Dò bằng tên class
 *    CSS module (`stepFailed`) chứ không bằng chữ tiếng Việt: chuỗi tiếng Việt trong bundle
 *    bị escape unicode tuỳ chỗ, so sánh thô sẽ âm tính giả.
 */
const waccPath = 'out/cong-thuc/wacc/index.html';
const waccHtml = existsSync(waccPath) ? readFileSync(waccPath, 'utf8') : '';

check(
  'khối chuỗi WF-04 không rò vào HTML tĩnh (mặc định vẫn là chế độ Cơ bản)',
  waccHtml !== '' && !waccHtml.includes('id="khoi-chuoi"'),
  waccHtml === '' ? `thiếu ${waccPath}` : 'HTML tĩnh của trang trong chuỗi không mang khối',
);

const chunkDir = 'out/_next/static/chunks';
const chainChunks = readdirSync(chunkDir)
  .filter((name) => name.endsWith('.js'))
  .filter((name) => readFileSync(`${chunkDir}/${name}`, 'utf8').includes('stepFailed'));

/** Mọi file HTML trong out/ — một trang bất kỳ tham chiếu chunk là ranh giới đã thủng. */
function htmlFilesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === '_next' ? [] : htmlFilesUnder(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}

const chainChunkReferenced =
  chainChunks.length > 0 &&
  htmlFilesUnder('out').some((page) => {
    const pageHtml = readFileSync(page, 'utf8');
    return chainChunks.some((name) => pageHtml.includes(name));
  });

check(
  'thân khối chuỗi nằm trong chunk nạp trễ — không trang nào tải sẵn',
  chainChunks.length > 0 && !chainChunkReferenced,
  chainChunks.length === 0
    ? 'không tìm thấy chunk nào mang ChainBody — khối biến mất khỏi bản build?'
    : chainChunkReferenced
      ? `chunk ${chainChunks.join(', ')} bị tham chiếu tĩnh — ranh giới next/dynamic thủng`
      : `${chainChunks.join(', ')} chỉ nạp khi cần`,
);

/*
 * robots.txt và sitemap.xml phải nói CÙNG một tên miền.
 *
 * Hai file này từng có hai nguồn: `sitemap.ts` đọc `NEXT_PUBLIC_SITE_URL`, còn
 * `public/robots.txt` ghi cứng `pages.dev` kèm một dòng chú thích dặn nhớ sửa cùng lúc. Quên
 * sửa thì bot đọc robots.txt rồi đi tìm sitemap ở tên miền cũ — 404, và không phép kiểm nào đỏ
 * vì bản thân mỗi file đều hợp lệ. Nay cả hai sinh từ `src/app/site-url.ts`; cửa kiểm này gác
 * chuyện ai đó tách chúng ra lần nữa.
 *
 * Kiểm trên bản BUILD chứ không trên mã nguồn: biến môi trường chỉ có giá trị thật lúc build,
 * nên đây là chỗ duy nhất thấy được tên miền mà người dùng sẽ nhận.
 */
const robotsPath = 'out/robots.txt';
const sitemapPath = 'out/sitemap.xml';

if (existsSync(robotsPath) && existsSync(sitemapPath)) {
  const robotsTxt = readFileSync(robotsPath, 'utf8');
  const sitemapXml = readFileSync(sitemapPath, 'utf8');

  const robotsHost = /Sitemap:\s*(https?:\/\/[^/\s]+)/i.exec(robotsTxt)?.[1];
  const sitemapHost = /<loc>\s*(https?:\/\/[^/\s]+)/i.exec(sitemapXml)?.[1];

  check(
    'robots.txt và sitemap.xml trỏ cùng một tên miền',
    robotsHost !== undefined && robotsHost === sitemapHost,
    robotsHost === sitemapHost
      ? robotsHost
      : `robots.txt: ${robotsHost ?? 'không thấy dòng Sitemap:'} · sitemap.xml: ${sitemapHost ?? 'không thấy <loc>'}`,
  );
} else {
  check(
    'robots.txt và sitemap.xml trỏ cùng một tên miền',
    false,
    `thiếu file: ${[robotsPath, sitemapPath].filter((f) => !existsSync(f)).join(', ')}`,
  );
}

const failed = checks.filter((c) => !c.pass);
console.log(`\n=== ${String(checks.length - failed.length)}/${String(checks.length)} đạt ===`);

if (failed.length > 0) {
  console.error(
    '\nBản build tĩnh không đạt. Màn Công thức là màn mở đầu, URL priority 1.0 của sitemap.',
  );
  process.exit(1);
}
