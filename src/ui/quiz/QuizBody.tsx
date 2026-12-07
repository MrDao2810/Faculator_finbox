'use client';

import type { ReactNode } from 'react';

import type { QuizItem } from '@/application';

import { QuizKhung } from './QuizCard';
import { QuizPopup } from './QuizPopup';
import type { QuizKyHieu } from './QuizQuestion';

/**
 * Khối "Kiểm tra hiểu bài" — WF-19, WF-19B và WF-19D, gói 23/09/2026.
 *
 * Đặt cuối màn chi tiết, sau khối Ví dụ thực tế và khối Nguồn. Người dùng đọc xong công thức
 * rồi mới tự soát, nên khối này là điểm dừng chứ không phải thứ chen ngang.
 *
 * ── Năm quyết định đã chốt, đừng dựng lại ────────────────────────────────────────────────────
 *
 * 1. **Không có khuôn "5 câu mỗi công thức".** Số câu đi theo tư liệu. Nhưng khối KHÔNG còn đổi
 *    hình theo số câu (29/09/2026): bài hai câu cũng có nút "Bắt đầu kiểm tra" và thanh tiến độ
 *    như bài năm câu. Bản cũ dưới ba câu thì đổi nút thành "Làm thử", giấu thanh tiến độ và in
 *    câu "Công thức này mới có ít câu…"; chủ dự án bảo đồng bộ nút, bỏ câu ấy, và chụp thanh tiến
 *    độ chỉ ra rằng những bài ít câu đang thiếu nó. Trạng thái rỗng vẫn phải giữ, dù hiện không
 *    công thức nào còn trống: mất nó thì lần sau thêm một công thức mới là màn hỏng.
 * 2. **Khối nguồn là bắt buộc, không phải trang trí.** Mỗi câu hiện đường dẫn tới chỗ đọc được
 *    điều nó kiểm tra. Đây là thứ giữ cho đội nội dung không soạn câu theo cảm tính.
 * 3. **Trả lời xong thì khoá lựa chọn.** Không cho đổi đáp án. Đổi đáp án sau khi đã thấy lời
 *    giải là tự chấm điểm cho mình.
 * 4. **Ba dạng câu, KHÔNG có Đúng/Sai.** `trac-nghiem` · `chon-nhieu` · `dien-so` — xem docblock
 *    `QuizFormat` ở Domain, gồm cả lý do dạng Đúng/Sai của WF-19C · S13 bị bỏ.
 * 5. **Câu đã làm KHÔNG biến mất.** Từ 24/09/2026 mỗi câu vừa trả lời co lại thành một dòng gọn
 *    nằm ngay trên câu mới, bấm vào thì mở lại nguyên câu cũ kèm lời giải. Trước đó người dùng
 *    bấm "Câu tiếp" là mất hẳn câu vừa đọc, muốn xem lại phải đi hết bài rồi mới thấy ở tổng kết.
 *
 * ── Bài làm trong POPUP riêng (26/10/2026) ────────────────────────────────────────────────────
 *
 * Chủ dự án: _"điều chỉnh phần bài tập của công thức thành dạng popup riêng"_, rồi chọn ba điều khi
 * được hỏi: hộp thoại nổi giữa màn ở MỌI khổ (như tấm Lưu và tấm Nạp mẫu); đóng popup giữa chừng
 * (nút X, Esc, bấm ra ngoài) là THOÁT, đúng hành vi nút "Thoát" cũ — xoá tiến trình dở, không ghi gì
 * xuống máy; và giữ thẻ "BÀI TẬP … Bắt đầu kiểm tra »" ở chỗ cũ trên trang làm lối vào.
 *
 * Nên thẻ trên trang nay chỉ còn đúng hàng ấy, ở mọi trạng thái. Câu hỏi, dải câu đã làm và màn
 * tổng kết sống trong popup; vị trí "Câu 2 / 5", thanh tiến độ và điểm lên hàng tiêu đề của popup,
 * cạnh chữ "Bài tập". Nút "Thoát" bỏ: nút X của popup làm đúng việc ấy, hai lối ra cho cùng một việc
 * là thừa (`quiz.exit` xoá, mộ chí ở `vi.ts`).
 *
 * Popup chỉ GẮN sau lần bấm bắt đầu đầu tiên, rồi giữ lại (chỉ đóng/mở): `BottomSheet` gọi `useId()`,
 * mà khối này nằm sau ranh giới `next/dynamic` — dựng nó vào HTML tĩnh là lệch id lúc hydrate (bất
 * biến "không `useId()`" ở dưới). Giữ lại sau lần đầu chứ không tháo khi đóng, vì `dialog.close()`
 * mới là thứ trả tiêu điểm về nút "Bắt đầu kiểm tra"; tháo hẳn thì tiêu điểm rơi về `<body>`.
 *
 * Bàn phím: lựa chọn là radio hoặc checkbox THẬT trong một `<fieldset>`, nên mũi tên lên/xuống và
 * phím cách chạy sẵn theo hành vi trình duyệt. Ô điền số mở bàn phím số trên điện thoại. Kết quả
 * đúng/sai đọc qua vùng `aria-live`.
 */

export interface QuizBodyProps {
  /** Id công thức đang mở — đi vào kết quả lưu trên máy. */
  formulaId: string;
  /** Câu hỏi của đúng công thức ấy, do `page.tsx` cắt sẵn lúc build. */
  items: ReadonlyArray<QuizItem>;
  /**
   * Hình công thức của chính trang này, dựng sẵn ở `FormulaDetail` (rê vào ký hiệu thì mở khung
   * "cách tính" như thẻ Công thức) — dòng "Công thức" của khối lời giải có cấu trúc. Không câu hỏi
   * nào chép lại công thức, nên nó không lệch được khỏi thẻ ấy.
   */
  hinhCongThuc?: ReactNode;
  /** Bảng ký hiệu của trang, cho dòng "Thay số" của lời giải — xem `QuizKyHieu`. */
  kyHieu?: ReadonlyArray<QuizKyHieu>;
  /*
   * Không còn `saved` (19/10/2026). Nó là kết quả lần gần nhất đọc từ máy, chỉ để in dòng "Lần gần
   * nhất: 3/5" dưới hàng tiêu đề; chủ dự án bỏ dòng ấy — xem chú thích ở chỗ nó từng đứng.
   */
  /** Gọi khi làm xong, để màn chi tiết ghi vào localStorage. */
  onFinish?: (result: { right: number; total: number; wrong: string[] }) => void;
  /*
   * Không còn `minForProgress` (29/09/2026). Nó từng là ngưỡng BA câu của trạng thái "công thức mới
   * có ít câu" (WF-19D · S18): dưới ngưỡng thì nút đổi thành "Làm thử", thanh tiến độ bị giấu và
   * một câu giải thích hiện dưới hàng tiêu đề. Chủ dự án bỏ cả ba — xem quyết định 1 ở đầu file.
   */
  className?: string;
}

/**
 * Khối Bài tập ghép TĨNH: thẻ trên trang + popup bài làm trong cùng một module. Test dùng bản này
 * (không phải chờ chunk nạp trễ). Trang chi tiết đi qua `QuizPanel` → `QuizTre`, nơi popup nạp trễ.
 */
export function QuizBody(props: QuizBodyProps) {
  return <QuizKhung {...props} Popup={QuizPopup} />;
}
