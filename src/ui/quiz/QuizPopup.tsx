'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { QuizChoiceKey, QuizItem, QuizText } from '@/application';
import { usePreferences, useT } from '@/application/preferences-context';
import { BottomSheet, Button } from '@/ui/primitives';

import { laDungCua, traLoiDuoc as traLoiDuocCua } from './cham';
import type { QuizBodyProps } from './QuizBody';
import styles from './QuizBody.module.css';
import { QuizQuestion } from './QuizQuestion';

/**
 * Popup bài làm của khối Bài tập: toàn bộ trạng thái làm bài, câu hỏi, chấm điểm và màn tổng kết.
 *
 * Tách khỏi thẻ trên trang (`QuizCard`) ngày 07/12/2026 để nạp TRỄ: thẻ có trong HTML tĩnh nên
 * code của nó phải tải sẵn để hydrate, còn popup chỉ xuất hiện sau khi bấm "Bắt đầu kiểm tra".
 * `QuizTre` nạp file này bằng `next/dynamic` với `ssr: false`. Đo trước khi tách: phần này (cùng
 * `QuizQuestion`, `cham`, `worked-line`) nằm trên lượt tải đầu của MỌI trang chi tiết, ~6 kB gzip.
 * Các quyết định về hành vi ghi ở docblock `QuizBody.tsx`.
 *
 * `lanBatDau` là số lần người dùng đã bấm bắt đầu trên thẻ. Mỗi lần nó tăng, popup bắt đầu lại cả
 * bài. Gắn lần đầu với `lanBatDau > 0` là bắt đầu ngay.
 */
export interface QuizPopupProps extends QuizBodyProps {
  lanBatDau: number;
}

type Phase = 'idle' | 'asking' | 'summary';

/**
 * Khung cuộn gần nhất của `el` bên trong popup — thân của `BottomSheet`. Tìm theo `overflow` chứ
 * không theo tên lớp: lớp ấy thuộc module CSS của primitive, và tên của nó bị băm lúc build.
 * Không tìm ra (jsdom không áp CSS) thì trả `null` và không cuộn gì.
 */
function khungCuon(el: HTMLElement | null): HTMLElement | null {
  for (let cha = el?.parentElement ?? null; cha !== null; cha = cha.parentElement) {
    if (cha.tagName === 'DIALOG') return null;
    const { overflowY } = getComputedStyle(cha);
    if (overflowY === 'auto' || overflowY === 'scroll') return cha;
  }
  return null;
}

/** Một câu đã trả lời xong, giữ lại đủ để dựng lại y hệt lúc người dùng vừa làm. */
interface DaLam {
  item: QuizItem;
  picked: ReadonlyArray<QuizChoiceKey>;
  typed: ReadonlyArray<string>;
  laDung: boolean;
  boQua: boolean;
}

export function QuizPopup({
  formulaId,
  items,
  hinhCongThuc,
  kyHieu,
  onFinish,
  lanBatDau,
}: QuizPopupProps) {
  const t = useT();
  const { locale } = usePreferences();

  /**
   * Gốc id dựng từ `formulaId`, KHÔNG phải `useId()`.
   *
   * Khối này nằm sau ranh giới `next/dynamic` của `QuizPanel`, chỗ mà chuỗi `useId()` sinh ra
   * lúc dựng HTML tĩnh khác chuỗi sinh ra lúc React gắn lại trên trình duyệt — cùng lớp lỗi đã
   * đo được ở cây biểu đồ (5 cảnh báo hydration mỗi trang; xem bất biến "không `useId()`" của
   * `src/ui/charts/`). Và id ấy đi thẳng vào HTML của mọi trang có câu hỏi, vì `<h2>` dưới đây
   * dựng ngay cả khi người dùng chưa bấm bắt đầu.
   */
  const groupId = `quiz-${formulaId}`;

  const [phase, setPhase] = useState<Phase>('idle');
  /** Chỉ số câu đang hỏi trong `queue`. */
  const [index, setIndex] = useState(0);
  /**
   * Ô đang chọn. MẢNG chứ không phải một khoá, để `trac-nghiem` và `chon-nhieu` dùng chung một
   * đường: dạng một đáp án thì mảng luôn có 0 hoặc 1 phần tử.
   */
  const [picked, setPicked] = useState<ReadonlyArray<QuizChoiceKey>>([]);
  /**
   * Chữ người dùng gõ vào TỪNG ô trống của công thức ở câu `dien-so`, theo thứ tự trái sang phải.
   *
   * Giữ nguyên dạng CHỮ, chỉ đọc thành số lúc chấm — người đang gõ dở '1,' chưa có số nào, mà đổi
   * chuỗi dưới tay họ là điều `NumberInput` cấm. Mảng thưa cũng được: ô chưa đụng tới thì phần tử
   * là `undefined`, và `traLoiDuoc` coi đó là chưa trả lời xong.
   */
  const [typed, setTyped] = useState<ReadonlyArray<string>>([]);
  const [answered, setAnswered] = useState(false);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  /**
   * Mã những câu người dùng BỎ QUA — tập con của `wrongIds`.
   *
   * Bỏ qua vẫn đi vào `wrongIds`, vì nó cũng là câu cần ôn lại và vì kho chỉ có một danh sách
   * (`QuizProgress.wrong`). Nhưng màn tổng kết phải phân biệt được: đánh dấu ✕ cho câu người ta
   * chưa hề trả lời là báo sai — họ không chọn nhầm, họ không chọn.
   */
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [rightCount, setRightCount] = useState(0);
  /**
   * Bộ câu của lượt hiện tại. "Ôn lại câu sai" chạy lại đúng những câu đã sai chứ không chạy
   * lại cả bài — người vừa trả lời đúng bốn câu không cần làm lại bốn câu ấy.
   */
  const [queue, setQueue] = useState<ReadonlyArray<QuizItem>>(items);
  /** Dải câu đã làm của lượt này, cũ nhất trước — xem quyết định 5 ở docblock đầu file. */
  const [daLam, setDaLam] = useState<ReadonlyArray<DaLam>>([]);
  /** Mã câu trong dải lịch sử đang được mở ra xem lại; `null` là tất cả đang co lại. */
  const [dangMo, setDangMo] = useState<string | null>(null);
  /** Popup đã từng mở chưa — xem đoạn "Bài làm trong POPUP riêng" ở docblock đầu file. */
  const [daGanPopup, setDaGanPopup] = useState(false);
  /** Thẻ câu đang hỏi, để kéo nó vào tầm nhìn của thân popup khi sang câu sau. */
  const cardRef = useRef<HTMLDivElement>(null);
  /** Phần nội dung trong thân popup — mốc để tìm khung cuộn của thân. */
  const noiDungRef = useRef<HTMLDivElement>(null);

  const chu = useCallback(
    (value: QuizText) => (locale === 'en' && value.en !== undefined ? value.en : value.vi),
    [locale],
  );

  const item = queue[index];
  const total = queue.length;

  const traLoiDuoc = traLoiDuocCua(item, picked, typed);
  const laDung = laDungCua(item, picked, typed);

  const batDauLai = useCallback((list: ReadonlyArray<QuizItem>) => {
    setQueue(list);
    setIndex(0);
    setPicked([]);
    setTyped([]);
    setAnswered(false);
    setWrongIds([]);
    setSkippedIds([]);
    setRightCount(0);
    setDaLam([]);
    setDangMo(null);
  }, []);

  const start = useCallback(
    (list: ReadonlyArray<QuizItem>) => {
      batDauLai(list);
      setPhase('asking');
      setDaGanPopup(true);
    },
    [batDauLai],
  );

  /** Lần bấm bắt đầu gần nhất đã xử lý — để mỗi lần bấm chỉ bắt đầu đúng một lần. */
  const daXuLy = useRef(0);
  useEffect(() => {
    if (lanBatDau <= daXuLy.current) return;
    daXuLy.current = lanBatDau;
    start(items);
  }, [items, lanBatDau, start]);

  /**
   * Thoát giữa bài — WF-19 · S2. Từ 26/10/2026 đây là việc của nút X (và Esc, và bấm ra ngoài) của
   * popup, cũng là lối đóng popup ở màn tổng kết.
   *
   * Về hẳn trạng thái nghỉ và xoá tiến trình dở, kể cả những câu đã trả lời đúng. KHÔNG ghi gì
   * xuống kho: một bài làm nửa chừng không nói lên người ta nắm tới đâu, và `recordQuizResult`
   * ghi đè theo id nên ghi nó xuống là xoá mất kết quả đầy đủ của lần trước.
   *
   * Trả `queue` về cả bộ câu, vì có thể vừa thoát khỏi một lượt "Ôn lại câu sai" — lần bấm Bắt
   * đầu sau đó phải là cả bài chứ không phải tập con còn sót lại.
   */
  const exit = useCallback(() => {
    batDauLai(items);
    setPhase('idle');
  }, [batDauLai, items]);

  const check = useCallback(() => {
    if (item === undefined || !traLoiDuoc) return;
    setAnswered(true);
    if (laDung) setRightCount((n) => n + 1);
    else setWrongIds((list) => [...list, item.id]);
  }, [item, laDung, traLoiDuoc]);

  /**
   * Đóng lượt làm bài.
   *
   * Nhận `wrong` và `right` TƯỜNG MINH thay vì đọc state, vì `skip()` vừa ghi thêm một mã sai vừa
   * đóng lượt trong CÙNG một lượt bấm — `wrongIds` trong closure lúc ấy còn là bản cũ, nên bỏ qua
   * đúng câu cuối sẽ rơi mất khỏi kết quả ghi xuống kho.
   *
   * CHỈ ghi khi lượt vừa rồi chạy hết bộ câu. "Ôn lại câu sai" chạy lại một TẬP CON, nên ghi nó
   * xuống là `recordQuizResult` ghi đè bản cũ theo id: làm 3/5 rồi ôn đúng cả 2 câu sai thành 2/2
   * trong kho — điểm đẹp lên một cách sai lệch. Lượt ôn là để học, không phải để chấm.
   */
  const finish = useCallback(
    (wrong: string[], right: number) => {
      setPhase('summary');
      if (total === items.length) onFinish?.({ right, total, wrong });
    },
    [items.length, onFinish, total],
  );

  /** Cất câu vừa xong vào dải lịch sử rồi dọn ô cho câu sau. */
  const sangCauSau = useCallback((xong: DaLam) => {
    setDaLam((list) => [...list, xong]);
    setDangMo(null);
    setIndex((i) => i + 1);
    setPicked([]);
    setTyped([]);
    setAnswered(false);
  }, []);

  const next = useCallback(() => {
    if (item === undefined) return;
    const xong: DaLam = { item, picked, typed, laDung, boQua: false };
    if (index + 1 < total) {
      sangCauSau(xong);
      return;
    }
    setDaLam((list) => [...list, xong]);
    finish(wrongIds, rightCount);
  }, [finish, index, item, laDung, picked, rightCount, sangCauSau, total, typed, wrongIds]);

  /**
   * Bỏ qua câu này — WF-19 · S2.
   *
   * Tính là CHƯA NẮM: mã câu vào `wrongIds` để nút "Ôn lại câu sai" hỏi lại được, và không cộng
   * vào `rightCount`. Nhưng nó cũng vào `skippedIds`, để màn tổng kết đánh dấu khác câu trả lời
   * sai — xem docblock của state ấy.
   */
  const skip = useCallback(() => {
    if (item === undefined) return;
    const wrong = [...wrongIds, item.id];
    setWrongIds(wrong);
    setSkippedIds((list) => [...list, item.id]);
    const xong: DaLam = { item, picked: [], typed: [], laDung: false, boQua: true };
    if (index + 1 < total) {
      sangCauSau(xong);
      return;
    }
    setDaLam((list) => [...list, xong]);
    finish(wrong, rightCount);
  }, [finish, index, item, rightCount, sangCauSau, total, wrongIds]);

  const wrongItems = useMemo(
    () => queue.filter((entry) => wrongIds.includes(entry.id)),
    [queue, wrongIds],
  );

  /*
   * Giữ chỗ đọc trong thân popup. Thân là một khung cuộn riêng, nên trang không còn tự giữ chỗ cho
   * mình như hồi bài làm nằm trên trang:
   *
   * - Sang câu sau: câu vừa xong co thành một dòng, nội dung ngắn lại, và nếu người đọc đã cuộn
   *   xuống đọc lời giải thì đầu câu mới nằm khuất phía trên. Lúc ấy (và chỉ lúc ấy) kéo đầu câu mới
   *   về mép trên. Đầu câu còn nhìn thấy thì để yên — kéo nữa là giấu dải câu đã làm ngay trên nó.
   * - Bắt đầu một lượt và màn tổng kết: về đầu thân.
   *
   * `useLayoutEffect` để việc cuộn xong trước khi trình duyệt vẽ — không có khung hình nào lọt ra ở
   * chỗ cũ.
   */
  useLayoutEffect(() => {
    const khung = khungCuon(noiDungRef.current);
    if (khung === null) return;
    const the = cardRef.current;
    if (phase === 'asking' && index > 0 && the !== null) {
      const lech = the.getBoundingClientRect().top - khung.getBoundingClientRect().top;
      if (lech < 0) khung.scrollTop += lech;
      return;
    }
    khung.scrollTop = 0;
  }, [phase, index, queue]);

  // Công thức chưa có câu nào: thẻ in trạng thái rỗng, popup không có gì để dựng.
  if (items.length === 0 || !daGanPopup) return null;

  /*
   * Phần đứng cùng hàng với tiêu đề "Bài tập" của POPUP (26/10/2026). Trước đó nó nằm trên hàng
   * "BÀI TẬP" của thẻ trên trang, cùng nút Thoát.
   *
   * Cụm tiến độ dựng ở hàng tiêu đề chứ không ở đầu thẻ câu hỏi: một dòng riêng chỉ để đếm câu là
   * dòng thứ hai nói cùng chuyện với nhãn nằm ngay trên nó. Dựng ở MỌI bài, kể cả bài hai câu
   * (29/09/2026) — bản cũ giấu nó dưới ba câu, và chủ dự án chụp thanh tiến độ chỉ ra những bài đang
   * thiếu nó. Nhãn và cụm tiến độ đứng sát nhau bên trái, không dạt hai mép: chúng thuộc về nhau.
   *
   * Màn tổng kết: nhãn "Kết quả kiểm tra" và điểm đứng cùng hàng ấy, dạt phải (`.scoreLine`) — quyết
   * định 20/10/2026, chủ dự án khoanh hai dòng ấy ở điện thoại, vẽ mũi tên sang phải: _"giảm size text
   * xuống và chuyển đến vị trí tôi chỉ"_, rồi _"bản web cũng nên điều chỉnh lại như này cho gọn"_.
   * Trước đó chúng là hai dòng riêng đầu thẻ tổng kết, điểm 32px.
   */
  const canhTieuDe: ReactNode =
    phase === 'asking' ? (
      <>
        <span className={styles.step}>
          {t('quiz.step')
            .replace('{n}', String(index + 1))
            .replace('{total}', String(total))}
        </span>
        <span className={styles.bars} aria-hidden="true">
          {queue.map((entry, i) => (
            <span
              key={entry.id}
              className={[
                styles.bar,
                i < index ? styles.barDone : '',
                i === index ? styles.barNow : '',
              ]
                .filter(Boolean)
                .join(' ')}
            />
          ))}
        </span>
      </>
    ) : phase === 'summary' ? (
      <div className={styles.scoreLine}>
        <p className={styles.label}>{t('quiz.result')}</p>
        <p className={styles.score}>
          {rightCount} / {total}
        </p>
      </div>
    ) : null;

  return (
    <BottomSheet
      open={phase !== 'idle'}
      onClose={exit}
      title={t('quiz.title')}
      titleAside={canhTieuDe}
      placement="center"
      className={styles.dialog}
    >
      <div ref={noiDungRef} className={styles.dialogBody}>
        {phase === 'asking' && item !== undefined && (
          <>
            {/*
            Dải câu đã làm — quyết định 5 ở docblock đầu file.
            Mỗi câu co thành MỘT dòng bấm được: dấu kết quả, số thứ tự, đề bài cắt ngắn. Bấm thì
            câu cũ mở ra nguyên vẹn ngay tại chỗ, không nhảy trang và không mất câu đang làm.
            Chỉ mở MỘT câu tại một thời điểm — mở nhiều câu cùng lúc thì câu đang hỏi bị đẩy khỏi
            màn, đúng thứ dải này sinh ra để tránh.

            Câu BỎ QUA mở ra thì chỉ khoá lại, KHÔNG chấm (29/09/2026): không dấu đúng/sai, không lộ
            đáp án, không lời giải. Bản cũ dựng nó với `answered` như câu đã làm, nên bấm "Bỏ qua"
            rồi mở lại là thấy ngay đáp án và giải thích — chủ dự án: "chỉ khi người dùng chọn đáp án
            và click vào button Kiểm tra thì mới có giải thích tại sao và có hiển thị câu đúng sai".
          */}
            {daLam.length > 0 && (
              <ul className={styles.history}>
                {daLam.map((xong, i) => {
                  const mo = dangMo === xong.item.id;
                  return (
                    <li key={xong.item.id} className={styles.historyRow}>
                      <button
                        type="button"
                        className={styles.historyHead}
                        aria-expanded={mo}
                        onClick={() => setDangMo(mo ? null : xong.item.id)}
                      >
                        <span
                          className={
                            xong.boQua
                              ? styles.markSkipped
                              : xong.laDung
                                ? styles.markRight
                                : styles.markWrong
                          }
                          aria-hidden="true"
                        >
                          {xong.boQua ? '?' : xong.laDung ? '✓' : '✕'}
                        </span>
                        <span className={styles.historyStep}>{i + 1}</span>
                        <span className={styles.historyPrompt}>{chu(xong.item.prompt)}</span>
                        <span className={styles.historyChevron} aria-hidden="true">
                          {mo ? '▴' : '▾'}
                        </span>
                      </button>
                      {mo && (
                        <div className={styles.historyBody}>
                          <QuizQuestion
                            item={xong.item}
                            hinhCongThuc={hinhCongThuc}
                            kyHieu={kyHieu}
                            namePrefix={`${groupId}-ls`}
                            picked={xong.picked}
                            typed={xong.typed}
                            answered={!xong.boQua}
                            readOnly
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <div ref={cardRef} className={styles.card}>
              <QuizQuestion
                item={item}
                hinhCongThuc={hinhCongThuc}
                kyHieu={kyHieu}
                namePrefix={groupId}
                picked={picked}
                typed={typed}
                answered={answered}
                onPick={(key) =>
                  setPicked((list) =>
                    item.format === 'trac-nghiem'
                      ? [key]
                      : list.includes(key)
                        ? list.filter((k) => k !== key)
                        : [...list, key],
                  )
                }
                onType={(thuTu, value) =>
                  setTyped((list) => {
                    /* Mảng CÓ THỂ thưa: ô số 3 gõ trước ô số 1 thì hai ô đầu vẫn chưa tồn tại. */
                    const moi = [...list];
                    while (moi.length <= thuTu) moi.push('');
                    moi[thuTu] = value;
                    return moi;
                  })
                }
              />

              {/*
              Hai nút đứng CẠNH NHAU, không đẩy nút phụ sang mép phải — chủ dự án 24/09/2026:
              "sửa lại 2 button Kiểm tra và Bỏ qua câu này cho gần nhau thay vì cách nhau quá xa
              như kia". Đảo lại quyết định sáng cùng ngày (đẩy "Bỏ qua" sang phải cho thẳng mép
              với nút "Thoát" ở dòng đầu): thẳng mép thì đẹp trên bản vẽ, nhưng trên màn rộng
              1440px hai nút cách nhau gần cả bề ngang thẻ và không còn đọc ra là một cặp.

              Dòng gợi ý "Chọn một đáp án để mở nút Kiểm tra" đã BỎ HẲN cùng lần ấy — nút xám và
              không bấm được đã nói đúng điều đó rồi, thêm một câu nữa là thừa.

              "Bỏ qua" CÙNG CỠ với "Kiểm tra" (15/10/2026). Nó từng là `size="sm"` — cao 36px cạnh
              nút 44px — nên lúc trỏ chuột vào, nền xám hiện ra thấp hơn nút bên cạnh. Chủ dự án
              chụp đúng chỗ ấy: _"bo tròn xung quanh bị nhỏ hơn button bên cạnh"_. Vai phụ của nó do
              `ghost` lo (không nền, chữ dịu), không cần thêm cỡ nhỏ.
            */}
              <div className={styles.actions}>
                {!answered ? (
                  <>
                    <Button onClick={check} disabled={!traLoiDuoc}>
                      {t('quiz.check')}
                    </Button>
                    <Button variant="ghost" onClick={skip}>
                      {t('quiz.skip')}
                    </Button>
                  </>
                ) : (
                  <Button onClick={next}>
                    {index + 1 < total ? t('quiz.next') : t('quiz.seeResult')}
                  </Button>
                )}
              </div>
            </div>
          </>
        )}

        {phase === 'summary' && (
          <div className={styles.card}>
            <ul className={styles.review}>
              {queue.map((entry) => {
                const boQua = skippedIds.includes(entry.id);
                const sai = wrongIds.includes(entry.id);
                return (
                  <li className={styles.reviewRow} key={entry.id}>
                    <span
                      className={
                        boQua ? styles.markSkipped : sai ? styles.markWrong : styles.markRight
                      }
                    >
                      {boQua ? '?' : sai ? '✕' : '✓'}
                    </span>
                    <span>{chu(entry.prompt)}</span>
                  </li>
                );
              })}
            </ul>
            {/*
            KHÔNG còn dòng giải nghĩa dấu `?` ("Dấu ? là câu bạn bỏ qua — chưa trả lời, nên tính là
            chưa nắm.") — chủ dự án bỏ ngày 29/09/2026 vì thừa. Dấu `?` vẫn đứng riêng, khác `✕`.
          */}
            <div className={styles.actions}>
              {wrongItems.length > 0 && (
                <Button
                  onClick={() => {
                    start(wrongItems);
                  }}
                >
                  {t('quiz.reviewWrong')}
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => {
                  start(items);
                }}
              >
                {t('quiz.retry')}
              </Button>
            </div>
            {/*
            KHÔNG còn dòng "Kết quả lưu trên máy bạn, không gửi đi đâu…" — chủ dự án bỏ ngày
            24/09/2026. Đây là câu thứ ba cùng loại bị gỡ khỏi sản phẩm, sau `portfolio.localOnly`
            (dải "CỤC BỘ") và `settings.data.note` ngày 09/09/2026: cùng một quyết định, bỏ LỜI
            chứ không bỏ VIỆC.

            Việc thì không đổi một dòng nào: `recordQuizResult` vẫn chỉ ghi vào `localStorage`,
            `public/_headers` vẫn khoá `connect-src` ở một origin, và không có backend nào để gửi
            đi (SRS mục 3). Nên LDR-04 · NFR-SEC-01 nay tựa vào HÀNH VI và `_headers`, không tựa
            vào câu nào người dùng đọc được — y như COM-03 ở màn Danh mục. Đừng dựng lại câu này
            mà không hỏi: nó đã bị gỡ có chủ đích, không phải xoá nhầm.
          */}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
