'use client';

import dynamic from 'next/dynamic';

import type { QuizBodyProps } from './QuizBody';
import { QuizKhung } from './QuizCard';

/**
 * Khối Bài tập cho trang chi tiết: thẻ tải sẵn, popup bài làm nạp TRỄ (07/12/2026).
 *
 * `ssr: false` là điểm mấu chốt. Với `ssr: true` (mặc định), Next dựng khối vào HTML tĩnh rồi phải
 * tải sẵn chunk của nó để hydrate, nên `next/dynamic` không bớt được byte nào của lượt tải đầu: đo
 * trên bản build, chunk `QuizBody` + `QuizQuestion` (~5 kB gzip) cùng `worked-line` (~1,2 kB) có mặt
 * trên MỌI trang chi tiết dù đã nằm sau `QuizPanel`. Popup không có trong HTML tĩnh (chỉ gắn sau lần
 * bấm đầu), nên tắt SSR cho riêng nó không đổi HTML nào.
 *
 * Hằng ở cấp module để `Popup` giữ nguyên danh tính giữa các lần dựng.
 */
const QuizPopupTre = dynamic(async () => (await import('./QuizPopup')).QuizPopup, {
  ssr: false,
});

export function QuizTre(props: QuizBodyProps) {
  return <QuizKhung {...props} Popup={QuizPopupTre} />;
}
