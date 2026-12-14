/*
 * Chạy trước MỌI file test (`setupFiles` của vitest.config.ts). Từ 28/10/2026 từ điển tiếng Anh
 * nạp động ở trình duyệt; nạp sẵn ở đây để các ca dựng màn ở chế độ EN chạy đồng bộ như trước.
 */
import { vi } from 'vitest';

import { loadLocale } from '@/application/i18n';

/*
 * Từ 14/12/2026 bảy renderer biểu đồ nạp trễ qua `next/dynamic` (`src/ui/charts/renderers.tsx`), mỗi
 * loại hình một chunk. Ở trình duyệt việc nạp trễ chỉ để bớt JS tải sẵn; test cần đọc SVG ngay sau
 * `render()` như trước (hàng trăm `getBy` trong `charts.test.tsx`), nên ở đây dùng bản import tĩnh.
 * Nạp trễ thật trên bản build do `verify:static` giữ.
 */
vi.mock('@/ui/charts/renderers', async () => {
  const [line, column, donut, waterfall, gauge, histogram, scatter] = await Promise.all([
    import('@/ui/charts/LineChart'),
    import('@/ui/charts/ColumnChart'),
    import('@/ui/charts/DonutChart'),
    import('@/ui/charts/WaterfallChart'),
    import('@/ui/charts/GaugeChart'),
    import('@/ui/charts/HistogramChart'),
    import('@/ui/charts/ScatterChart'),
  ]);
  return {
    LineChart: line.LineChart,
    ColumnChart: column.ColumnChart,
    DonutChart: donut.DonutChart,
    WaterfallChart: waterfall.WaterfallChart,
    GaugeChart: gauge.GaugeChart,
    HistogramChart: histogram.HistogramChart,
    ScatterChart: scatter.ScatterChart,
  };
});

await loadLocale('en');

/*
 * Từ 14/12/2026 chuỗi giá 250 phiên của ví dụ nạp trễ (`src/core/formulas/chuoi-vi-du.ts`), và đọc
 * `spec.example.series` khi kho còn trống thì NÉM. Test đọc chúng đồng bộ ở hàng chục chỗ, nên nạp sẵn
 * ở đây. Cửa nạp trễ được thử riêng ở `chuoi-vi-du.test.ts` (module mới tinh, kho trống).
 */
await import('@/core/formulas/market-series-2026');
