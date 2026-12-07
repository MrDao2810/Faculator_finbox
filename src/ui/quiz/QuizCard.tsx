'use client';

import type { ComponentType, ReactNode } from 'react';
import { useCallback, useState } from 'react';

import { useT } from '@/application/preferences-context';
import { Button } from '@/ui/primitives';

import type { QuizBodyProps } from './QuizBody';
import styles from './QuizBody.module.css';
import type { QuizPopupProps } from './QuizPopup';

/**
 * Thẻ "BÀI TẬP … Bắt đầu kiểm tra »" trên trang: phần của khối Bài tập có trong HTML tĩnh.
 *
 * Tách khỏi popup ngày 07/12/2026 (xem `QuizPopup.tsx`): thẻ nhẹ, tải sẵn; popup nạp khi bấm.
 * `children` là chỗ đặt popup, vẫn nằm TRONG `<section>` như trước khi tách.
 */
export function QuizCard({
  formulaId,
  items,
  onStart,
  className,
  children,
}: {
  formulaId: string;
  items: QuizBodyProps['items'];
  onStart: () => void;
  className?: string;
  children?: ReactNode;
}) {
  const t = useT();
  /** Gốc id dựng từ `formulaId`, KHÔNG phải `useId()` — xem docblock `QuizPopup`/`QuizBody`. */
  const groupId = `quiz-${formulaId}`;

  // ── Công thức chưa có câu nào — WF-19B · S9 ──────────────────────────────────────────────
  if (items.length === 0) {
    return (
      <section className={`${styles.block} ${styles.empty} ${className ?? ''}`.trim()}>
        <h2 className={styles.label}>{t('quiz.title')}</h2>
        <p className={styles.emptyTitle}>{t('quiz.empty.title')}</p>
        <p className={styles.lead}>{t('quiz.empty.body')}</p>
      </section>
    );
  }

  return (
    <section
      className={`${styles.block} ${className ?? ''}`.trim()}
      aria-labelledby={`${groupId}-title`}
    >
      {/*
        Thẻ trên trang là ĐÚNG MỘT HÀNG ở mọi trạng thái — chủ dự án 24/09/2026, có ảnh chụp kèm:

          BÀI TẬP                                      Bắt đầu kiểm tra »

        Từ 26/10/2026 bài làm mở trong popup riêng, nên hàng này không còn đổi hình khi đang làm bài
        (vị trí "Câu 2 / 5", thanh tiến độ và nút Thoát trước đây thay chỗ nút vào bài ngay tại đây).

        Số câu cạnh nhãn ("BÀI TẬP · 4 câu") bỏ ngày 29/09/2026: chủ dự án chụp hàng nghỉ và bảo
        "không cần hiển thị số câu ở ngoài". Số câu vẫn hiện, nhưng chỉ khi đã vào bài ("Câu 2 / 5"
        trên hàng tiêu đề của popup), đúng lúc nó nói người học còn bao xa.

        Câu mời "Không chấm điểm, chỉ để bạn tự soát lại." bị bỏ, cho dựng lại, rồi bỏ hẳn ngay sau
        khi nhìn thấy nó đứng dưới hàng tiêu đề. Lối vào là nút CHỮ (`ghost`), không phải nút đặc: một
        khối màu cạnh một nhãn nhỏ viết hoa sẽ nặng hơn chính nội dung nó dẫn vào.

        Hàng này KHÔNG dùng `space-between`; nút bên phải tự đẩy mình ra mép bằng `.headAction`.
      */}
      <div className={styles.head}>
        <h2 className={styles.label} id={`${groupId}-title`}>
          {t('quiz.title')}
        </h2>
        <Button variant="ghost" size="sm" className={styles.headAction} onClick={onStart}>
          {t('quiz.start')}
          {/*
            Mũi tên dựng ở ĐÂY chứ không nhét vào chuỗi i18n: nó là trang trí, không phải chữ
            của nhãn. Cùng khuôn `GroupCard.tsx`. `aria-hidden` vì bộ đọc màn hình đọc "»" ra
            thành tên ký tự, không thêm nghĩa gì cho nhãn nút.
          */}
          <span className={styles.startIcon} aria-hidden="true">
            »
          </span>
        </Button>
      </div>

      {/*
        Câu "Công thức này mới có ít câu, vì tư liệu thật chỉ có thế…" (`quiz.few.body`) đã BỎ
        ngày 29/09/2026 — chủ dự án gọi nó là chữ thừa.

        Câu "These questions are not translated yet…" (`quiz.notTranslated`) BỎ cùng lý do,
        30/09/2026: chủ dự án gọi nó là "câu giải thích vô nghĩa", muốn tiết kiệm không gian.
        Bản tiếng Việt vẫn hiện y như cũ khi câu chưa có `en` (`chu()` ở trên tự rơi về `.vi`) —
        chỉ bỏ CÂU THÔNG BÁO việc đó, không đổi hành vi rơi về tiếng Việt.

        Dòng điểm lần trước ("Lần gần nhất: 3/5", `quiz.lastTime`) BỎ 19/10/2026, ở mọi khổ màn —
        chủ dự án chụp thẻ nghỉ: _"không cần phải chú thích như ảnh. bỏ đi cả ở mobile lẫn web"_.
        Đó là thứ cuối cùng hàng này còn in, nên thẻ nghỉ nay chỉ còn đúng hàng tiêu đề. Bỏ câu chữ,
        giữ hành vi: điểm vẫn ghi vào máy khi làm xong (`onFinish`), chỉ không còn chỗ nào đọc ra.
      */}

      {children}
    </section>
  );
}

/**
 * Ghép thẻ với một popup: đếm số lần bấm bắt đầu và chỉ gắn popup từ lần bấm đầu tiên.
 * `Popup` là `QuizPopup` thật (`QuizBody`, cho test) hoặc bản nạp trễ (`QuizTre`).
 */
export function QuizKhung({
  Popup,
  ...props
}: QuizBodyProps & { Popup: ComponentType<QuizPopupProps> }) {
  const [lanBatDau, setLanBatDau] = useState(0);
  const batDau = useCallback(() => setLanBatDau((n) => n + 1), []);
  return (
    <QuizCard
      formulaId={props.formulaId}
      items={props.items}
      className={props.className}
      onStart={batDau}
    >
      {lanBatDau > 0 && <Popup {...props} lanBatDau={lanBatDau} />}
    </QuizCard>
  );
}
