'use client';

import dynamic from 'next/dynamic';

/**
 * Bảy renderer của biểu đồ, mỗi loại hình một chunk riêng (giai đoạn C của `docs/ROADMAP.md`,
 * 14/12/2026).
 *
 * Vì sao tách: `ChartBody` từng import tĩnh cả bảy, nên trang nào có biểu đồ cũng tải sẵn mã của
 * vành khuyên, cột theo kỳ, thang đo, phân phối, phân tán và thanh bóc tách, dù lúc mở nó chỉ vẽ
 * MỘT loại (đường quét ở 63 công thức, thanh bóc tách ở 5, không gì cả ở 35 công thức chờ chuỗi).
 * Đo riêng từng file (esbuild, gzip): Line 4,3 kB, Column 3,4, Donut 3,7, Waterfall 1,6, Gauge 1,7,
 * Histogram 1,8, Scatter 2,3.
 *
 * Vì sao `next/dynamic` với `ssr: true` (mặc định) lại bớt được ở đây, trái với ghi chú 07/12/2026
 * trong CLAUDE.md: Next chỉ tải sẵn chunk của component nạp trễ THỰC SỰ được dựng lúc build. Trang
 * `pe` dựng `LineChart` nên chỉ tải sẵn chunk ấy; sáu chunk kia chỉ tải khi người dùng chọn một mục
 * "Xem theo" hay "Loại biểu đồ" cần đến chúng. Không thêm `loading`: lúc chờ chunk, chỗ hình để trống
 * một nhịp trong khung đã có tiêu đề và ô chọn, như `FormulaChart` khi nạp `ChartBody`.
 *
 * **Bất biến: `ChartBody` và `ChartFullscreen` chỉ lấy renderer từ file này, không import tĩnh
 * `./LineChart` hay `./DonutChart`…** Một dòng import tĩnh là chunk ấy quay về mọi trang biểu đồ,
 * và không test vitest nào thấy (`src/test-setup.ts` thay file này bằng bản tĩnh để test đọc DOM
 * đồng bộ). `verify:static` giữ việc này trên bản build thật: trang `pe` không được tải chunk vành
 * khuyên.
 */

export const LineChart = dynamic(async () => (await import('./LineChart')).LineChart);
export const ColumnChart = dynamic(async () => (await import('./ColumnChart')).ColumnChart);
export const DonutChart = dynamic(async () => (await import('./DonutChart')).DonutChart);
export const WaterfallChart = dynamic(
  async () => (await import('./WaterfallChart')).WaterfallChart,
);
export const GaugeChart = dynamic(async () => (await import('./GaugeChart')).GaugeChart);
export const HistogramChart = dynamic(
  async () => (await import('./HistogramChart')).HistogramChart,
);
export const ScatterChart = dynamic(async () => (await import('./ScatterChart')).ScatterChart);
