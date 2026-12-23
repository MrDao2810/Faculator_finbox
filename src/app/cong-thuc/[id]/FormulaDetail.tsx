'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
/*
 * `useRouter` an toàn với `output: 'export'`; thứ KHÔNG được dùng ở màn này là `useSearchParams`
 * — nó đẩy cả cây con vào `<Suspense>` và Next bỏ phần ấy khỏi HTML tĩnh, làm 111 trang chi tiết
 * mất phần MathML dựng sẵn (xem chú thích chỗ đọc `?ma=` bằng `window.location.search`).
 */
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';

import {
  ACTIVE_TICKER_KEY,
  CASHFLOW_DRAFT_KEY,
  CHAIN_OVERRIDES_KEY,
  FORMULA_ORIGIN_KEY,
  FORMULA_USAGE_KEY,
  FORMULA_VISIT_KEY,
  INPUT_DRAFT_KEY,
  MARKET_CONFIG,
  PORTFOLIO_KEY,
  MAX_SAVED_CALCS,
  PRICE_SERIES_KEY,
  SERIES_BEFORE_KEY,
  SERIES_USE_KEY,
  ROUTES,
  SAMPLE_SHAPE_PRESET,
  SAVED_CALCS_KEY,
  VN_INDEX_BARS,
  WORKING_SERIES_KEY,
  addRepeatGroup,
  addSavedCalc,
  cashflowsOf,
  holdingInputs,
  homNayIso,
  parseHoldings,
  chainFor,
  chainMembersOf,
  constantsUsedBy,
  substitutionConstants,
  SHARE_CASHFLOWS_PARAM,
  SHARE_INPUTS_PARAM,
  decodeShareCashflows,
  decodeShareInputs,
  defaultInputs,
  encodeShareCashflows,
  encodeShareInputs,
  chuTiLe,
  datSoThaySo,
  giaTriKetQua,
  formatNumber,
  displayCalcName,
  draftFor,
  emptyCashflowRow,
  formulaOriginToStore,
  guidePath,
  formatIsoDate,
  formatValueWithUnit,
  isTickerCode,
  needsPriceSeries,
  parseActiveTicker,
  QUIZ_PROGRESS_KEY,
  parseFormulaUsage,
  parseFormulaVisit,
  parseStoredOverrides,
  sameChain,
  serializeStoredOverrides,
  parseQuizProgress,
  parseCashflowDraft,
  parseInputDrafts,
  parseSavedCalcs,
  parseStoredSeries,
  parseWorkingSeries,
  parseSeriesDate,
  presetInputs,
  presetRealKeys,
  putDraft,
  recordFormulaUsage,
  recordQuizResult,
  removeDraft,
  removeRepeatGroup,
  repeatControls,
  requestPersistentStorage,
  resolveRepeat,
  resolveRepeatSpec,
  runChain,
  runFormula,
  dieuKienChuoiThieu,
  savedCalcId,
  savedCalcsPath,
  scheduleOrDefault,
  seriesMatchesVnIndex,
  serializeActiveTicker,
  serializeFormulaUsage,
  serializeQuizProgress,
  serializeCashflowDraft,
  serializeInputDrafts,
  serializeSavedCalcs,
  serializeStoredSeries,
  serializeWorkingSeries,
  variablesForLevel,
  coChuoiThiTruong,
  coChuoiViDu,
  daNapChuoiViDu,
  napChuoiViDu,
} from '@/application';
import type { Nut } from '@/application/quiz-cay';
import { chuCuaCay } from '@/application/quiz-cay';
import { CongThucDien } from '@/ui/quiz/CongThucDien';
import type {
  BaiHuongDan,
  Bilingual,
  CauHoiThuongGap,
  HinhDangXem,
  ThaySoCay,
  MucId,
  QuizItem,
  QuizProgress,
  ViDuGiai,
  CalcContext,
  CalcInputs,
  CalcOutput,
  ExportData,
  CashflowRow,
  ChainInputs,
  ChainOverrides,
  FormulaModule,
  FormulaSpec,
  Preset,
  SavedCalc,
  SeriesRow,
  WorkingSeries,
  WorkingSeriesSource,
} from '@/application';
import { useCompanyName, usePick, usePreferences, useT } from '@/application/preferences-context';
import { useCalcText, useValueText } from '@/ui/i18n/units';
import { LinkedInput, VariableField, isWideControl, loneNarrowFlags } from '@/ui/inputs';
import { Badge, Button } from '@/ui/primitives';
import {
  ConstantsNote,
  ErrorState,
  ExampleBlock,
  ExplanationAccordion,
  FaqBlock,
  ResultBlock,
  SourceBlock,
  SourceMark,
  VariableTable,
} from '@/ui/result';
import { FormulaChart, hasChart } from '@/ui/charts';
import { holdOriginThrough } from '@/ui/layout/OriginTracker';
import { DisclaimerBar, useBackTarget } from '@/ui/navigation';
import { GuideHint, khoiDangXem } from '@/ui/guide';
import { QuizPanel } from '@/ui/quiz';
import { SaveCalcSheet, exportPdf } from '@/ui/sheets';
import {
  ChainPanel,
  DetailBody,
  DetailConfig,
  hasConfigBlock,
  hasCustomBody,
  hasMergedCard,
  ownsResult,
} from '@/ui/screens';

import { FormulaNotationCard } from './FormulaNotationCard';
import type { GuideHintPanelState } from './GuideHintPanel';
import { notationForLocale } from './notation-types';
import type { NotationView } from './notation-types';
import { PasteImportPanel } from './PasteImportPanel';
import { QuizFormulaPicture } from './QuizFormulaPicture';
import { TickerPickerPanel } from './TickerPickerPanel';

import styles from './FormulaDetail.module.css';

/*
 * Bản `memo` của các khối màn này dựng lại thừa ở MỖI phím gõ (28/10/2026).
 *
 * Đo trên bản build (đếm lượt dựng component khi gõ 14 phím vào `pe`): 995 lượt dựng, 376 lượt có
 * props y hệt lượt trước — Giải thích, Bảng biến, Ví dụ (kéo theo LoiGiai và CongThucDien), Nguồn,
 * Bài tập, hai nút "?", ConstantsNote, và mọi ô nhập. Props của chúng đã ổn định (spec của trang,
 * `activeSpec` cùng object cho cùng số đợt, các `useMemo`/`useCallback` ở dưới), nên `memo` bỏ qua
 * cả cây con. Bọc TẠI ĐÂY chứ không ở file của từng component: các màn khác dùng chúng không gõ
 * phím liên tục, và một `memo` ở gốc thì mọi call site phải giữ props ổn định mới được lợi.
 *
 * Giữ cho chúng hiệu lực: KHÔNG truyền closure hay object/mảng viết thẳng trong JSX vào các bản này
 * (dùng `onChangeFor`, `moNhapSo`/`moDocBieuDo`, `KHONG_CAU_HOI`) — một tham chiếu mới mỗi lượt là
 * `memo` thua, lặng lẽ, không test nào đỏ.
 */
const MemoExplanationAccordion = memo(ExplanationAccordion);
const MemoVariableTable = memo(VariableTable);
const MemoExampleBlock = memo(ExampleBlock);
const MemoFaqBlock = memo(FaqBlock);
const MemoSourceBlock = memo(SourceBlock);
const MemoQuizPanel = memo(QuizPanel);
const MemoConstantsNote = memo(ConstantsNote);
const MemoGuideHint = memo(GuideHint);
const MemoVariableField = memo(VariableField);

/** Mảng rỗng DÙNG CHUNG cho công thức chưa có câu hỏi — `?? []` viết tại chỗ là một mảng mới mỗi lượt. */
const KHONG_CAU_HOI: ReadonlyArray<QuizItem> = [];

/**
 * Khung "?" của khối Số liệu và khối Biểu đồ, nạp TRỄ (07/12/2026). Khung chỉ dựng sau khi bấm
 * nút "?" nên không có trong HTML tĩnh; `ssr: false` vì thế không đổi HTML nào, mà lấy được thân
 * khung (`GuideHintPanel`, `GuideBody`, phần điền số `dienCau`) ra khỏi lượt tải đầu của mọi trang
 * chi tiết: ~3,8 kB gzip đo trên bản build. Với `ssr: true` Next vẫn tải sẵn chunk để hydrate.
 */
const GuideHintPanel = dynamic(async () => (await import('./GuideHintPanel')).GuideHintPanel, {
  ssr: false,
});

/**
 * Chuỗi giá đóng cửa VN-Index — tính MỘT LẦN ngoài component.
 *
 * Khác `bars`/`series` vốn phụ thuộc trạng thái người dùng (đã dán chuỗi hay chưa, đang xem mã
 * nào), đây là một chuỗi CỐ ĐỊNH (FR-17) nên luôn có mặt trong `ctx` — công thức Beta không cần
 * người dùng làm gì thêm để có `ctx.marketSeries`.
 */
const VN_INDEX_CLOSES = VN_INDEX_BARS.map((bar) => bar.close).filter(
  (close): close is number => typeof close === 'number' && close > 0,
);

/**
 * Ở lại bao lâu thì tính là một lượt dùng thật, tính bằng mili giây.
 *
 * Tám giây: đủ dài để loại lượt bấm nhầm và lượt vào từ Google rồi thoát ngay, đủ ngắn để người
 * thật sự đọc công thức không bị bỏ sót. Đây là một núm số, đổi được — nhưng đổi thì sửa cả ca
 * kiểm trong `FormulaDetail.test.tsx`.
 */
const USAGE_DWELL_MS = 8000;

/**
 * Gõ ngừng bao lâu thì ghi bản nháp xuống `localStorage`, tính bằng mili giây.
 *
 * 300 ms: dài hơn nhịp gõ của người gõ nhanh (một phím mỗi 60–150 ms) nên cả tràng gõ chỉ tốn MỘT
 * lần ghi, mà vẫn đủ ngắn để một cú rời màn bất ngờ hiếm khi rơi đúng khe chờ — và kể cả rơi đúng
 * thì ba lối xả ở `flushDraft` vẫn ghi nốt. Đổi số này thì sửa luôn ca kiểm dùng `vi.advanceTimersByTime`.
 */
const DRAFT_WRITE_DELAY_MS = 300;

/*
 * Danh sách điều khiển chiếm trọn hàng từng nằm ở đây; nay dùng chung tại
 * `isWideControl()` trong `@/ui/inputs` vì khối chuỗi WF-04 cũng cần đúng luật ấy và đã bỏ sót
 * nó một lần — xem docblock của hàm.
 */

/**
 * Mốc epoch thành ngày ISO 'YYYY-MM-DD' theo giờ **địa phương**, để đưa cho `formatIsoDate()`.
 *
 * Không dùng `toISOString().slice(0, 10)`: hàm đó đổi sang UTC, nên một phép tính lưu lúc 7 giờ
 * sáng ở Việt Nam sẽ hiện ra ngày hôm trước. Chuỗi này chỉ sinh phía máy khách (sau khi đọc
 * localStorage) nên không vướng ràng buộc "HTML lúc build phải khớp lúc chạy".
 */
/**
 * Tải trước bảng 250 phiên của ví dụ khi con trỏ hay Tab tới nút "Sử dụng dữ liệu mẫu", để cú bấm
 * nạp ngay. Hàm ở mức module nên tham chiếu không đổi giữa các lượt dựng. Lỗi tải bị nuốt: cú bấm
 * sẽ thử lại (xem `applyExample`).
 */
function napTruocChuoiViDu(): void {
  if (!daNapChuoiViDu()) void napChuoiViDu().catch(() => undefined);
}

function isoDayOf(ms: number): string {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';

  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(date.getFullYear())}-${month}-${day}`;
}

/**
 * Bảng WF-05 (`/du-lieu/`) có đang giữ MỘT chuỗi KHÁC `rows` không, VÀ người dùng đã bấm "Sử dụng" —
 * trả chuỗi của bảng nếu có, `null` nếu bảng trống, trùng hoặc chưa bấm. Dùng lúc quay lại từ bảng dữ liệu (17/11/2026): chuỗi cất ở
 * kho phiên (mã đã nạp, ví dụ, chuỗi dán) là chuỗi của TRƯỚC khi sang bảng, còn bảng là nơi người
 * dùng vừa nạp mẫu hoặc sửa số. Hai bên khác nhau thì bảng thắng, vì cú bàn giao
 * `handOverToDataTable()` đã ghi chuỗi cũ sang bảng nên mọi khác biệt đều do người dùng làm bên đó.
 *
 * So số, không so ngày: ngày được chuẩn hoá khi đọc kho nên so chuỗi ngày dễ báo khác oan, và cú
 * báo oan làm rơi nhãn mã hay chuỗi VN-Index của Beta. Số thì ra khác khi và chỉ khi có ô bị sửa.
 */
function bangDaDoi(
  formulaId: string,
  rows: ReadonlyArray<{
    open: number | null;
    high: number | null;
    low: number | null;
    close: number | null;
    volume: number | null;
  }>,
): ReadonlyArray<SeriesRow> | null {
  try {
    /*
     * Bảng chỉ được áp khi người dùng BẤM "Sử dụng" (26/11/2026, `SERIES_USE_KEY`). Bảng tự lưu sau mỗi lần
     * sửa nên "bảng khác chuỗi đang giữ" không còn đủ để biết họ muốn áp: nạp một mã vào bảng rồi quay
     * lại công thức bằng đường khác thì công thức phải giữ chuỗi của nó.
     */
    if (window.sessionStorage.getItem(SERIES_USE_KEY) !== formulaId) return null;
    const bang = parseStoredSeries(window.localStorage.getItem(PRICE_SERIES_KEY)).rows;
    if (bang.length === 0) return null;
    const giong =
      bang.length === rows.length &&
      bang.every((row, i) => {
        const kia = rows[i];
        return (
          kia !== undefined &&
          (row.open ?? null) === (kia.open ?? null) &&
          (row.high ?? null) === (kia.high ?? null) &&
          (row.low ?? null) === (kia.low ?? null) &&
          (row.close ?? null) === (kia.close ?? null) &&
          (row.volume ?? null) === (kia.volume ?? null)
        );
      });
    return giong ? null : bang;
  } catch {
    return null;
  }
}

/**
 * Xoá ba kho mà màn này cất trạng thái của MỘT lượt xem: mã đang theo dõi, chuỗi đã thay tại chỗ,
 * và bản nháp ô nhập của đúng công thức `formulaId`.
 *
 * Hai nơi gọi, cùng một ý "bộ số ấy không còn được muốn nữa": cửa gác lượt xem lúc gắn màn (người
 * dùng VÀO LẠI công thức — xem `formula-visit.ts`), và `resetAll()` (họ bấm "Bỏ mã" hoặc "Thoát").
 * Gom về một hàm để hai nơi không bao giờ xoá lệch nhau một kho: sót kho nào thì đúng thứ vừa bị bỏ
 * quay về ở lần mở sau.
 *
 * Hai khối `try` RIÊNG, và đó là phần có chủ ý: `sessionStorage` bị chặn mà `localStorage` còn chạy
 * thì bản nháp vẫn phải được xoá. Gộp một khối là lần ném đầu tiên bỏ qua luôn vế sau.
 *
 * Chỉ chạm kho, không chạm state hay ref của component — nơi gọi tự lo phần ấy.
 */
function clearVisitStores(formulaId: string): void {
  try {
    window.sessionStorage.removeItem(ACTIVE_TICKER_KEY);
    window.sessionStorage.removeItem(WORKING_SERIES_KEY);
    window.sessionStorage.removeItem(SERIES_BEFORE_KEY);
    window.sessionStorage.removeItem(SERIES_USE_KEY);
    window.sessionStorage.removeItem(CHAIN_OVERRIDES_KEY);
    window.sessionStorage.removeItem(CASHFLOW_DRAFT_KEY);
  } catch {
    // sessionStorage bị chặn — không có gì để xoá, phần dưới vẫn phải chạy.
  }

  try {
    const now = Date.now();
    const stored = parseInputDrafts(window.localStorage.getItem(INPUT_DRAFT_KEY), now);
    /*
     * Công thức trong chuỗi móc nối thì xoá bản nháp của CẢ CHUỖI (25/11/2026): các bước khác giữ số
     * qua màn này, nên vào chuỗi từ ngoài mà chỉ xoá bản nháp của một bước là bước kia mang số cũ sang.
     */
    const ids = sameChain(formulaId, formulaId) ? chainMembersOf(formulaId) : [formulaId];
    const toRemove = ids.filter((id) => draftFor(stored, id) !== null);
    // Không có bản nháp nào thì đừng ghi: mở 111 trang không được thành 111 lần ghi.
    if (toRemove.length === 0) return;

    window.localStorage.setItem(
      INPUT_DRAFT_KEY,
      serializeInputDrafts(toRemove.reduce((acc, id) => removeDraft(acc, id), stored)),
    );
  } catch {
    // localStorage bị chặn — không có bản nháp nào để xoá.
  }
}

export interface FormulaDetailProps {
  spec: FormulaSpec;
  /**
   * Module của NHÓM chứa công thức này (28/10/2026): `FormulaDetailHost` nạp động đúng một file
   * nhóm rồi truyền xuống, thay cho `FORMULA_MODULES` (cả 111 công thức, ~198 kB gzip mỗi trang).
   * Đủ cho chuỗi FR-15 vì mọi tổ tiên của một công thức nằm cùng nhóm với nó —
   * `formula-groups.test.ts` gác điều đó, vì `chainFor()` ở dưới chỉ nhìn thấy nhóm này.
   */
  modules: ReadonlyArray<FormulaModule>;
  /**
   * Ngày tra hằng số thuế & phí, cố định lúc build.
   * Tầng Domain không tự lấy ngày hệ thống (NFR-REL-03), và nếu lấy `new Date()` ở đây thì
   * HTML sinh lúc build khác HTML sinh lúc chạy — lệch hydration.
   */
  asOf: string;
  /**
   * Thẻ Công thức đã dựng sẵn lúc build: hình MathML có gắn dấu ký hiệu, từng ký hiệu của bảng,
   * dòng chữ tách đoạn, và khung "cách tính" — xem `notation-view.ts`.
   *
   * Nhận qua prop chứ không tự dựng ở đây: component này có `'use client'`, nên gọi `katex` hay đọc
   * dữ liệu cách tính trong nó là kéo ~280 kB thư viện cùng chữ của cả 111 công thức vào gói của
   * trình duyệt. Dựng ở `page.tsx` thì HTML vào thẳng file tĩnh của đúng trang ấy.
   */
  notation: NotationView;
  /**
   * Bộ câu hỏi kiểm tra hiểu bài của ĐÚNG công thức này, cắt sẵn lúc build — thường 1–3 câu,
   * nhiều nhất 5, và rỗng với `tiet-kiem-muc-tieu`.
   *
   * Cùng lý do với `notation`: cả ngân hàng là 206 câu (~150 kB chữ), mà mỗi trang chỉ cần phần
   * của mình. Xem `quiz-view.ts`.
   *
   * Hình công thức mà khối lời giải cần KHÔNG đi qua prop này: màn dựng nó từ `notation` rồi
   * chuyền thẳng xuống `QuizPanel`.
   *
   * Kiểu viết TẠI CHỖ chứ không nhập kiểu `QuizView` từ module cắt câu hỏi: cửa gác
   * `build-only-imports.test.ts` chỉ cho `page.tsx` nhập module ấy, vì nó kéo theo cả ngân hàng câu
   * hỏi. Nhập kiểu tuy bị xoá lúc biên dịch, nhưng cửa gác đọc mã nguồn, và nới nó cho một dòng
   * kiểu là mở đường cho dòng nhập thật tiếp theo. Module ấy trả về đúng hình này.
   */
  quiz?: {
    items: ReadonlyArray<QuizItem>;
  };
  /**
   * Lời giải có cấu trúc của khối Ví dụ thực tế (29/09/2026) — đọc lúc build ở `page.tsx` qua
   * `@/application/vi-du`, cùng lý do với `quiz`: chữ của cả 111 ví dụ, mỗi trang chỉ cần phần của
   * mình. Vắng thì khối Ví dụ lùi về hình chỉ-để-đọc.
   */
  viDu?: ViDuGiai;
  /**
   * Cây vẽ được của dòng "Áp vào công thức" của ví dụ, dựng sẵn lúc build ở `page.tsx` — xem
   * `ExampleBlockProps.thaySoCay`.
   */
  viDuCay?: { vi: Nut | null; en: Nut | null };
  /**
   * Cây vẽ được của DÒNG THAY SỐ dưới đáy thẻ gộp, dựng sẵn lúc build ở `page.tsx` (05/10/2026).
   *
   * Khác `viDuCay` ở đúng một điểm, và điểm ấy quyết định cả thiết kế: dòng của ví dụ có số CỐ
   * ĐỊNH nên cây dựng lúc build là xong, còn dòng này đổi theo TỪNG PHÍM GÕ. Hình dạng cây thì
   * không đổi — gõ lại một ô không biến phép nhân thành phép chia — nên mẫu vẫn phân tích một lần
   * lúc build, và trình duyệt chỉ đặt số vào lá bằng `datSoThaySo`. Nhờ vậy bộ phân tích cú pháp
   * (24 kB) không phải có mặt trong gói của 111 trang.
   *
   * Vắng với 50 công thức chưa có `spec.substitution` — thẻ gộp bỏ hẳn dòng, không in một vế cụt.
   * (63 cho tới 13/10/2026, khi 13 công thức tra hằng số thị trường có mẫu.)
   */
  thaySoCay?: ThaySoCay;
  /**
   * Bài "Hướng dẫn sử dụng" của chính công thức này (WF-21 đợt 2), dựng sẵn lúc build ở
   * `page.tsx` qua `@/application/huong-dan`.
   *
   * Cùng lý do với `quiz` và `viDu`, nhưng gắt hơn: dựng một bài phải CHẠY `calc` hàng trăm lượt
   * (dò số phiên tối thiểu, lấy lại câu cảnh báo thật), nên cửa gác `build-only-imports.test.ts`
   * chỉ cho `page.tsx` nhập module ấy. Kiểu thì nhập được qua barrel vì `export type` bị xoá lúc
   * biên dịch.
   *
   * Tuỳ chọn: thiếu nó thì nút "Cách dùng công thức này" vẫn là một link thật sang trang đầy đủ,
   * chỉ không mở được panel. Đó cũng đúng là hành vi khi JavaScript chưa tải xong.
   */
  bai?: BaiHuongDan;
  /**
   * Câu hỏi thường gặp của công thức này (10/11/2026), đã sắp Việt Nam trước — đọc lúc build ở
   * `page.tsx` qua `@/application/hoi-dap`, cùng lý do với `viDu`. Vắng (công thức chưa có câu
   * nào) thì khối không dựng. Xem docblock `src/core/hoi-dap/types.ts`.
   */
  hoiDap?: ReadonlyArray<CauHoiThuongGap>;
}

/* `'preset'` rời danh sách 09/11/2026: "Nạp mẫu" mở thẳng sheet chọn mã — xem `openTickerPicker()`. */
// 'export' rời danh sách ngày 17/11/2026: nút Export xuất PDF ngay, không mở sheet (`xuatPdfNgay`).
type SheetKind = 'paste' | 'save';

/** Thứ màn cần nhớ về một phép tính vừa mở lại từ `?luu=`. */
interface RestoredCalc {
  /**
   * Tên NHƯ ĐANG NẰM TRONG KHO. Không phải tên đem hiện thẳng.
   *
   * Tên đó là chuỗi đã ghép ở ngôn ngữ lúc bấm Lưu, nên mở lại ở chế độ EN thì dải "đang mở bản
   * lưu" bày tiếng Việt trong khi cả màn quanh nó đã dịch — chủ dự án báo đúng chỗ lệch này.
   * `displayCalcName()` dựng lại lúc RENDER (không phải lúc mount), nên đổi ngôn ngữ giữa chừng
   * thì dải chữ đổi theo ngay. Vì vậy ba trường dưới đây phải giữ lại: chúng là nguyên liệu.
   */
  name: string;
  /** Mã gắn kèm — vế đầu của gợi ý tên 'AAA · …'. */
  code?: string;
  /** Kết quả lúc lưu, số thô — vế sau của gợi ý tên 'Tên · 92.370,28 ₫'. */
  resultValue: number | null;
  resultUnit: string;
  savedAt: number;
  needsSeries: boolean;
  /** Số phiên của chuỗi giá lúc lưu — `null` khi bản lưu không ghi. */
  seriesCount: number | null;
}

/*
 * Hai icon của cặp nút Export / Chia sẻ — vẽ tay, không thêm thư viện (NFR-PER-04), cùng nếp
 * `TabIcon` và `CategoryIcon`.
 *
 * `aria-hidden` cả hai: chữ ngay cạnh đã là tên của nút, nên icon lọt vào cây trợ năng chỉ khiến
 * trình đọc màn hình đọc thừa. Dưới 1024px chữ ấy bị ẩn bằng CSS (`.iconLabel`) nhưng vẫn ở trong
 * DOM, nên nó vẫn là tên của nút.
 */
function DownloadIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v12M7 11l5 5 5-5M4 20h16" />
    </svg>
  );
}

/** Mắt xích nghiêng — dấu hiệu quen thuộc của "đường dẫn", không phải mũi tên chia sẻ của iOS. */
function LinkIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10 13.5a4 4 0 0 0 5.7.4l3-3a4 4 0 0 0-5.7-5.7l-1.7 1.7" />
      <path d="M14 10.5a4 4 0 0 0-5.7-.4l-3 3a4 4 0 0 0 5.7 5.7l1.7-1.7" />
    </svg>
  );
}

/**
 * Nút Chia sẻ có mở bảng chia sẻ CỦA ĐIỆN THOẠI không (19/10/2026).
 *
 * Chủ dự án: chỉ đổi icon sang dấu tích thì _"khá khó phát hiện"_, và muốn bấm Chia sẻ là ra bảng
 * chọn Zalo, Messenger… như các app. Web Share API (`navigator.share`) mở đúng bảng của iOS/Android,
 * liệt kê các app đã cài trên máy — không phải bảng riêng của một app nào, web không gọi được thứ ấy.
 *
 * Chỉ dưới 1024px, đúng mốc mọi `@media` của màn: Chrome trên Windows cũng có `navigator.share`,
 * nhưng PC giữ lối sao chép như cũ. Đọc `matchMedia` lúc BẤM, không lúc dựng — HTML tĩnh không biết
 * bề ngang màn (cùng lý do `laKhoPC()` ở màn Danh mục). Không có `matchMedia` (jsdom) thì coi là PC,
 * nên mọi ca kiểm cũ vẫn đi lối sao chép.
 *
 * Không thêm lệnh gọi mạng nào: bảng chỉ nhận một chuỗi URL, CSP `connect-src` không dính tới.
 */
function dungBangChiaSeCuaMay(): boolean {
  return (
    'share' in navigator &&
    typeof window.matchMedia === 'function' &&
    !window.matchMedia('(min-width: 1024px)').matches
  );
}

/** Thông báo ở đáy màn hình ("Đã sao chép link") và câu ghi chú chuỗi giá tự tắt sau chừng này mili giây. */
const THONG_BAO_MS = 5000;

/**
 * Vòng xoay trên nút Export đứng ít nhất chừng này sau khi bấm — CỐ Ý, không phải thời gian dựng file cần
 * (18/11/2026, chủ dự án: _"khi click vào chức năng export, sẽ hiển thị loading xoay tròn trong quá trình
 * export dữ liệu"_). Từ lần xuất thứ hai font đã có sẵn, file dựng xong nhanh và vòng xoay chỉ chớp một
 * khung hình — người dùng không thấy việc mình vừa bấm đang chạy. Cùng mốc và cùng lý do với
 * `MIN_REFRESH_MS` của nút Làm mới ở `PortfolioScreen.tsx`.
 *
 * Mốc này KHÔNG làm chậm file: file vẫn tải xuống ngay khi dựng xong, chỉ vòng xoay đứng thêm phần còn
 * lại. Dựng lâu hơn mốc (lần đầu tải font) thì mốc không thêm gì.
 */
const XUAT_TOI_THIEU_MS = 600;

/**
 * Màn WF-03 Chi tiết công thức — gói WBS 3.2.1.
 *
 * Chín khối đúng thứ tự wireframe. Đây là màn dùng nhiều nhất và là khuôn cho cả 111 công
 * thức, nên **không có gì viết cứng cho một công thức cụ thể**: ô nhập sinh từ `VariableSpec`
 * (FR-05), kết quả đi qua `runFormula()`, diễn giải và nguồn đọc từ Registry.
 *
 * Hai công thức có khối kết quả riêng (WF-08 phí & thuế, WF-14 lịch trả nợ) được nạp qua
 * `DetailBody`, tải trễ theo id — đúng chữ "tải trễ khối nặng" của gói 3.2.1.
 */
export function FormulaDetail({
  spec,
  modules,
  asOf,
  notation: notationGoc,
  quiz,
  viDu,
  viDuCay,
  thaySoCay,
  bai,
  hoiDap,
}: FormulaDetailProps) {
  const { mode, feeScheduleId, locale } = usePreferences();
  const tenCongTy = useCompanyName();
  const t = useT();
  const pick = usePick();
  /*
   * Thẻ Công thức theo ngôn ngữ đang hiện (05/11/2026): ở tiếng Anh, hình công thức, bảng ký hiệu, khung
   * cách tính, hình trong lời giải Bài tập/Ví dụ và ký hiệu ở dòng Thay số đều in bản tiếng Anh — trước
   * đó chúng giữ `	ext{Tổng nợ phải trả}`, `P_{mục tiêu}` dưới dòng chữ đã sang tiếng Anh. Đổi ở ĐÂY,
   * một chỗ, nên mọi khối bên dưới nhận cùng một bản.
   */
  const notation = useMemo(() => notationForLocale(notationGoc, locale), [notationGoc, locale]);
  /**
   * Ký hiệu có chỉ số dưới của công thức, theo ngôn ngữ đang hiện (sheet 197): nhãn ô, Bảng biến và
   * khung "Lấy số liệu ở đâu" vẽ '(rd)' thành r với d nhỏ như hình. Đọc thẳng từ prop dựng lúc build,
   * nên giữ nguyên danh tính giữa các lượt render — quan trọng vì nó đi qua `memo` của ô nhập.
   */
  const chiSoNhan = notationGoc.chiSo?.[locale];
  const calcText = useCalcText();
  const valueText = useValueText();
  const router = useRouter();
  /* Cùng đích với nút "‹ Quay lại" đầu màn — xem `cancelAndLeave()`. */
  const back = useBackTarget();

  const [inputs, setInputs] = useState<Record<string, number>>(() => defaultInputs(spec));

  /*
   * ── Nhóm ô lặp: danh sách ô do CHÍNH bộ số quyết (13/10/2026) ────────────────────────────────
   *
   * Hai công thức cho người dùng thêm bớt ô nhập (`spec.repeat`): đợt mua của
   * `gia-von-trung-binh-dca`, kỳ của `loi-suat-trung-binh-hinh-hoc`. Số nhóm đang dùng nằm trong
   * `inputs` (biến đếm), nên `activeSpec` và `formula` dưới đây luôn khớp với bộ số — không có
   * trạng thái thứ hai nào để lệch. 109 công thức còn lại nhận lại đúng `spec` của mình.
   *
   * LUẬT CHỌN `spec` HAY `activeSpec`:
   *
   *   · `activeSpec` cho mọi thứ nói về Ô ĐANG CÓ TRÊN MÀN: khối Số liệu, Bảng biến, link chia sẻ,
   *     file xuất, tập ô khoá của biểu đồ. `formula` (bản đã giải) đi vào biểu đồ, để ô chọn trục
   *     có mục của đợt vừa thêm.
   *   · `spec` cho mọi thứ TĨNH của công thức (tên, hình, diễn giải, ví dụ) và cho "bộ mặc định":
   *     `defaultInputs(spec)` phải ra ba đợt, vì vào lại công thức là về mặc định.
   *
   * Cả hai phép giải đều trả cùng một object cho cùng một số nhóm (xem `registry/repeat.ts`), nên
   * dùng thẳng trong lượt dựng mà không cần `useMemo`, và vẫn an toàn khi làm phụ thuộc của hook.
   */
  const baseFormula = modules.find((m) => m.spec.id === spec.id);
  const formula = baseFormula === undefined ? undefined : resolveRepeat(baseFormula, inputs);
  const activeSpec = resolveRepeatSpec(spec, inputs);

  const [sheet, setSheet] = useState<SheetKind | null>(null);
  /**
   * Ba bottom sheet chỉ được DỰNG khi người dùng mở lần đầu, rồi giữ lại.
   *
   * Trước đợt này cả ba luôn nằm trong DOM (chỉ đóng bằng thuộc tính `open` của `<dialog>`), nên
   * mỗi lần vào màn chi tiết là dựng thừa ~150 nút — riêng sheet Xuất (bỏ 17/11/2026) từng dựng lại nội dung
   * file ở MỖI lượt dựng, tức mỗi phím gõ, cho một tài liệu không ai xem.
   *
   * Giữ lại sau khi đã mở chứ không tháo lúc đóng: bên trong sheet có lựa chọn của người dùng
   * (định dạng xuất, các ô tick) mà tháo đi là mất.
   */
  const [mountedSheets, setMountedSheets] = useState<ReadonlySet<SheetKind>>(() => new Set());

  function openSheet(kind: SheetKind): void {
    setMountedSheets((current) => (current.has(kind) ? current : new Set(current).add(kind)));
    setSheet(kind);
  }

  /**
   * Vừa chia sẻ xong theo lối nào — để bật thông báo nhỏ ở đáy màn hình và câu ghi chú.
   *
   * `'copied'`: link đã vào bộ nhớ tạm, một thông báo "Đã sao chép link" hiện ở đáy màn hình
   * (`THONG_BAO_MS`). NÚT KHÔNG ĐỔI: nó từng đổi chữ thành "Đã sao chép link" (dưới 1024px: đổi icon
   * thành dấu tích), và chủ dự án (23/10/2026) bác lối ấy — nút giữ nguyên "Chia sẻ", lời báo là
   * thông báo riêng.
   * `'shared'`: bảng chia sẻ của điện thoại đã gửi xong. Không có thông báo — chính bảng ấy đã là dấu
   * hiệu, và chữ "Đã sao chép link" thì sai — chỉ câu ghi chú về chuỗi giá bật lên.
   *
   * Tự tắt sau vài giây chứ không để mãi. Hẹn giờ dọn trong effect ngay dưới.
   */
  /** Đang dựng file PDF (khoá nút Export) và lần xuất vừa rồi hỏng (bật dải báo lỗi) — `xuatPdfNgay`. */
  const [dangXuat, setDangXuat] = useState(false);
  const [xuatLoi, setXuatLoi] = useState(false);
  useEffect(() => {
    if (!xuatLoi) return;
    const timer = window.setTimeout(() => {
      setXuatLoi(false);
    }, THONG_BAO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [xuatLoi]);

  const [shareDone, setShareDone] = useState<'copied' | 'shared' | null>(null);
  const copied = shareDone === 'copied';
  useEffect(() => {
    if (shareDone === null) return;
    const timer = window.setTimeout(() => {
      setShareDone(null);
    }, THONG_BAO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [shareDone]);

  /*
   * Bảng dòng tiền có ngày — riêng cho XIRR (`ctx.cashflows`). Sống ở ĐÂY, không trong thân
   * riêng `XirrBody`, vì cùng một lý do `bars` sống ở đây: `output` và chuỗi chữ ẩn dưới khối
   * Kết quả (dùng cho bộ kiểm) đều tính từ `ctx` của component này — để state ở con thì hai
   * nơi tính ra hai số khác nhau cho cùng một công thức, đúng loại lỗi "hai chỗ nói hai chuyện"
   * dự án đã né ở `historyPoints`/`ResultBlock`. Mặc định hai dòng trống — đúng số ít nhất
   * XIRR cần, để người dùng thấy ngay khuôn bảng thay vì một danh sách rỗng.
   *
   * Khai báo SỚM (trước `shareLink`, 08/12/2026) vì link chia sẻ của XIRR đọc nó.
   */
  const [cashflowRows, setCashflowRows] = useState<ReadonlyArray<CashflowRow>>(() => [
    emptyCashflowRow(),
    emptyCashflowRow(),
  ]);

  /**
   * Chia sẻ đường dẫn màn này KÈM bộ số đang nằm trong ô.
   *
   * Dựng từ `window.location.href` chứ không ghép tay từ `spec.id`: người dùng có thể đang ở một
   * tên miền xem thử, và một link chia sẻ trỏ sang tên miền khác thì vô dụng.
   *
   * Gỡ `?luu=` và `?ma=` trước khi gắn `?so=`. Cả ba đều ghi vào cùng một bộ ô, nên để lẫn là
   * người nhận mở ra thấy con số khác người gửi: `?luu=` trỏ vào một phép tính đã lưu **trên máy
   * người gửi** (người nhận không có), còn `?ma=` sẽ gọi mạng nạp đè số liệu mới lên đúng bộ số
   * vừa gửi đi. `?so=` mang sẵn con số thật rồi, không cần hai cái kia.
   *
   * Bốn nấc:
   *
   * 1. Dưới 1024px, có `navigator.share` → bảng chia sẻ CỦA ĐIỆN THOẠI (Zalo, Messenger, Tin nhắn…),
   *    xem `dungBangChiaSeCuaMay()` (19/10/2026). Người dùng đóng bảng (`AbortError`) thì dừng ở
   *    đó: họ đã chọn không chia sẻ, sao chép thay họ là làm một việc họ vừa bỏ.
   * 2. Không có, hoặc bảng hỏng vì lý do khác (WebView chặn) → sao chép vào bộ nhớ tạm.
   * 3. `navigator.clipboard` cũng vắng (trang không chạy HTTPS, WebView cũ, người dùng từ chối
   *    quyền) → `prompt()`: xấu, nhưng nó vẫn để người dùng tự bôi đen mà chép, còn hơn một nút
   *    bấm vào không có gì xảy ra.
   *
   * `navigator.share()` phải được GỌI ngay trong cú bấm (iOS đòi cử chỉ người dùng còn hiệu lực):
   * hàm async bên dưới chạy đồng bộ tới `await` đầu tiên, và `await` đầu tiên chính là lời gọi ấy.
   * Đừng chèn một `await` nào lên trước nó.
   */
  const shareLink = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('luu');
    url.searchParams.delete('ma');

    // `activeSpec`: đợt mua thứ tư phải đi theo link, không thì người nhận thấy con số khác.
    const packed = encodeShareInputs(activeSpec.variables, inputs);
    if (packed === '') url.searchParams.delete(SHARE_INPUTS_PARAM);
    else url.searchParams.set(SHARE_INPUTS_PARAM, packed);

    /*
     * XIRR không có ô số nào, bảng dòng tiền là toàn bộ đầu vào: thiếu nó thì link chỉ là
     * `/cong-thuc/xirr/` và người nhận mở ra thấy bảng trống. Công thức khác không mang `?dt=`.
     */
    url.searchParams.delete(SHARE_CASHFLOWS_PARAM);
    if (spec.id === 'xirr') {
      const flows = encodeShareCashflows(cashflowRows);
      if (flows !== '') url.searchParams.set(SHARE_CASHFLOWS_PARAM, flows);
    }

    const link = url.toString();

    void (async () => {
      if (dungBangChiaSeCuaMay()) {
        try {
          await navigator.share({ title: pick(spec.name), url: link });
          setShareDone('shared');
          return;
        } catch (loi) {
          // Đọc `name` chứ không `instanceof`: `DOMException` không chắc là `Error` ở mọi WebView.
          if (
            typeof loi === 'object' &&
            loi !== null &&
            'name' in loi &&
            loi.name === 'AbortError'
          ) {
            return;
          }
          // Rơi xuống nấc sao chép.
        }
      }
      try {
        await navigator.clipboard.writeText(link);
        setShareDone('copied');
        return;
      } catch {
        // Rơi xuống nấc dưới.
      }
      window.prompt(t('detail.shareLink'), link);
    })();
  }, [inputs, activeSpec.variables, cashflowRows, t, pick, spec.id, spec.name]);
  const [loadedPreset, setLoadedPreset] = useState<string | null>(null);
  /**
   * Tên, ngày phiên giá cuối và ngày đối chiếu số liệu của mã nạp gần nhất, cho file PDF ghi rõ đang
   * tính cho mã nào (10/12/2026, dòng 190 sheet Issue Faculator). Chỉ dùng khi `code` trùng mã đang hiện.
   */
  const thongTinMaRef = useRef<{
    code: string;
    name: string;
    priceDate?: string;
    fundamentalsAsOf?: string;
  } | null>(null);
  /**
   * Mã vừa nạp có phải bộ mẫu BẢN THẢO không (`Preset.isDraft`) — để file xuất chỉ dán nhãn "số
   * liệu mẫu" khi đúng là thế.
   *
   * Trước 09/11/2026 file xuất hỏi `hasDraftData()`, tức "kho mẫu CÓ bản thảo không", luôn đúng.
   * Khi nút "Nạp mẫu" còn mở bốn mã mẫu thì câu ấy phần lớn trúng; nay nút mở thẳng kho mã thật
   * của Finbox (`isDraft: false`), và hỏi kho là dán nhãn bản thảo lên số liệu thật.
   */
  const [loadedDraft, setLoadedDraft] = useState(false);
  /**
   * Lượt nạp mẫu gần nhất: mã nào, và mã đó điền được ĐÚNG những ô nào.
   *
   * Giữ mã chứ không giữ cờ đúng/sai: câu báo phải gọi đúng tên mã người dùng vừa chọn, không thì
   * nó đọc ra như một lỗi chung chung của màn.
   *
   * Giữ cả tập khoá điền được, chứ không chỉ một cờ "có nạp được gì không", vì hai ca dưới đây là
   * MỘT ca ở hai độ lớn khác nhau và trước đợt này màn chỉ nhìn thấy ca đầu:
   *
   *   · `filled.size === 0` — mã không cấp được ô nào (vay, tiết kiệm, phái sinh). Màn đã nói.
   *   · `0 < filled.size < số biến` — mã cấp được MỘT PHẦN. Màn im lặng, và đó là chỗ hỏng: ô nhập
   *     khởi tạo bằng `defaultInputs(spec)` rồi `applyPreset()` trộn preset ĐÈ LÊN, nên những ô mã
   *     không cấp được vẫn mang số mặc định của ví dụ. Nạp HPG vào `roa` trước khi có `totalAssets`
   *     cho ra lợi nhuận thật của HPG chia tổng tài sản bịa — một con số trông hoàn toàn hợp lệ.
   *     Đúng loại sai mà FR-06 sinh ra để chặn.
   *
   * Một state cho cả hai ca nghĩa là khe hở ấy đóng lại theo CẤU TRÚC, không nhờ ai nhớ.
   */
  const [presetFill, setPresetFill] = useState<{
    code: string;
    /** Ô mang số THẬT của mã — `presetRealKeys()`, KHÔNG phải mọi ô preset vừa chạm vào. */
    filled: ReadonlySet<string>;
    /**
     * Ô người dùng đã tự gõ đè lên KỂ TỪ lượt nạp này.
     *
     * Tách hẳn khỏi `filled`, và đó là điều bắt buộc kể từ khi ô mã không cấp được bị KHOÁ. Bản
     * trước gỡ khoá đã sửa ra khỏi `filled` cho dấu `↳ AAA` thôi nói dối về nguồn con số — nhưng
     * nay `filled` còn quyết định ô nào khoá, nên gỡ như thế là ô vừa gõ xong TỰ KHOÁ lại ngay
     * dưới tay người dùng.
     *
     * Hai tập, hai việc: `filled` trả lời "mã có cấp số cho ô này không" (không đổi suốt lượt
     * nạp, quyết định KHOÁ), `edited` trả lời "con số đang hiện có còn là của mã không" (quyết
     * định NHÃN `↳`).
     */
    edited: ReadonlySet<string>;
    /**
     * Lượt nạp này có đổi được gì trên màn không (`napDuocGi`).
     *
     * Tách khỏi `filled.size > 0` vì hai thứ đã hết trùng nhau từ lúc chân giá vào bị coi là số
     * dựng: `phi-giao-dich-mua` nạp VIC thì ô "Giá mua" ĐỔI số nhưng `filled` rỗng. Dùng
     * `filled.size` làm điều kiện thì màn báo "công thức này không dùng số liệu của mã" ngay bên
     * trên một ô vừa đổi giá trị — tự mâu thuẫn ngay trong một khung hình.
     */
    touched: boolean;
  } | null>(null);
  const [seriesCount, setSeriesCount] = useState<number | null>(null);
  const [bars, setBars] = useState<ReadonlyArray<SeriesRow> | null>(null);
  /**
   * Ghi đè `ctx.marketSeries` (VN-Index) — CHỈ khi người dùng vừa bấm "Xem ví dụ minh hoạ" trên
   * một công thức có khai `example.marketSeries` (hiện chỉ `beta`). `null` là trạng thái bình
   * thường của 107 công thức còn lại, dùng luôn `VN_INDEX_CLOSES` cố định như trước đợt này.
   *
   * Vì sao Beta cần thêm biến này mà 34 công thức chuỗi khác thì không: Beta đọc CẢ HAI chuỗi
   * (`ctx.series` của cổ phiếu và `ctx.marketSeries` của VN-Index) trong cùng một phép hồi quy.
   * Nạp đúng `example.series` (vế cổ phiếu) mà vẫn giữ `VN_INDEX_CLOSES` PRNG bịa (vế thị trường)
   * thì hồi quy KHÔNG ra được `example.expected` — hai vế phải cùng là số dựng tay mới khớp nhau.
   */
  const [marketSeriesOverride, setMarketSeriesOverride] = useState<ReadonlyArray<number> | null>(
    null,
  );
  /** Đang bày chuỗi minh hoạ (không phải bộ mẫu công ty thật, không phải chuỗi người dùng dán). */
  const [exampleLoaded, setExampleLoaded] = useState(false);
  /*
   * `appliedToTable` đã BỎ cùng nút "Áp dụng vào bảng dữ liệu". Nó tồn tại chỉ để đổi nhãn nút ấy
   * thành "Đã áp dụng ✓", và cả năm chỗ đặt lại nó về `false` cũng theo nó mà đi. Việc bàn giao
   * nay chạy trong `handOverToDataTable()` — xem docblock ở đó.
   */

  /**
   * Mã đến từ `?ma=` trên URL — lối đi từ tab Danh mục sang màn này.
   *
   * `null` là trạng thái bình thường: người dùng mở trang bằng đường thẳng, không qua danh mục.
   * Nạp xong thì cũng về `null`, vì lúc đó `loadedPreset` đã là nguồn sự thật cho "đang nạp mã
   * nào" — giữ thêm một bản sao là mở đường cho hai chỗ lệch nhau.
   */
  const [liveTicker, setLiveTicker] = useState<{
    code: string;
    /**
     * `'no-data'` tách khỏi `'failed'` vì hai ca đòi hai lời khuyên NGƯỢC nhau: mất mạng thì "thử
     * lại", còn mã không có số liệu cơ bản thì thử lại bao nhiêu lần cũng vậy — phải chọn mã khác.
     * Xem `live-preset-loader.ts`.
     */
    status: 'loading' | 'failed' | 'no-data';
  } | null>(null);

  /*
   * ── Lưu phép tính vào tab "Công thức" của màn Danh mục ──────────────────────────────────────
   *
   * `savedCalcs` chỉ được đọc lúc MỞ sheet, không lúc gắn màn: 111 trang chi tiết không việc gì
   * phải chạm localStorage cho một kho mà hầu hết lượt mở trang không dùng tới. Sheet cần nó để
   * né tên trùng và để biết kho đã đầy chưa.
   *
   * `saveStamp` là mốc thời gian của LƯỢT MỞ SHEET, dùng cho cả gợi ý tên lẫn `id` của mục sắp
   * lưu. Một mốc cho cả hai việc, nên cái tên gợi ý ra và cái mục cất đi luôn nói cùng một ngày.
   */
  /**
   * Mã đang dùng cho CẢ LƯỢT XEM công thức này — sống qua F5 và cú đi bảng dữ liệu rồi quay lại.
   *
   * Từng là "mã cho cả lượt duyệt, nạp một lần xem được mọi công thức". Chủ dự án đảo điều ấy ngày
   * 13/10/2026: vào lại công thức, hay mở một công thức khác, là về mặc định — xem cửa gác lượt xem
   * phía dưới và `formula-visit.ts`.
   *
   * Tách khỏi `loadedPreset` dù hai thứ gần như luôn bằng nhau: `loadedPreset` về `null` mỗi khi
   * người dùng nạp chuỗi minh hoạ (`loadIllustrativeExample`), mà việc ấy KHÔNG có nghĩa là họ
   * thôi theo dõi mã — thanh trạng thái và nút "Bỏ mã" phải sống sót qua nó.
   */
  const [stickyTicker, setStickyTicker] = useState<string | null>(null);
  /*
   * Sheet chọn mã. Hai cờ chứ không một, cùng khuôn `mountedSheets` ở trên: `pickerMounted` để
   * chunk chỉ tải khi người dùng thật sự bấm "Đổi mã", `pickerOpen` để đóng/mở mà không tháo
   * component (mất luôn từ khoá họ vừa gõ và danh sách 1.649 mã vừa tải).
   */
  /*
   * Khung hướng dẫn bật ra tại nút "?" — một ô trạng thái mang cả ba thứ khung cần: mục nào, bám
   * nút nào, và điểm chạm nào. `null` là đang đóng.
   *
   * Không gộp vào `SheetKind`: bốn sheet kia loại trừ nhau vì chúng là các bước của cùng một
   * việc, còn khung này bật lên TRÊN bất cứ việc nào đang dở.
   */
  const [goiY, setGoiY] = useState<GuideHintPanelState | null>(null);
  /*
   * Mộ chí (28/10/2026): ở đây từng có `oDangTro` — ô đang được rê vào trong khung "Lấy số liệu ở
   * đâu" — để thẻ Công thức tô ký hiệu của ô ấy (prop `soi`). Chủ dự án bác cùng ngày: _"hiện thêm
   * popup mới chú thích chứ không phải sáng phần trước"_. Phần ký hiệu trong tên ô nay tự mở khung
   * chú thích ngay trong khung "?", xem `GuideHintPanel`; màn này không còn giữ trạng thái nào cho nó.
   */

  /* Ổn định qua các lượt dựng: `GuideHintPanel` gắn/gỡ bộ nghe theo nó. */
  const dongGoiY = useCallback(() => {
    setGoiY(null);
  }, []);

  /*
   * `useCallback([])` vì hai lối mở dưới đây đi qua `MemoGuideHint`: thân chỉ gọi setter của React
   * (tham chiếu vĩnh viễn ổn định), nên không có gì để cũ đi.
   */
  const moGoiY = useCallback((muc: MucId, event: ReactMouseEvent<HTMLAnchorElement>): void => {
    setGoiY({ muc, anchor: event.currentTarget, point: { x: event.clientX, y: event.clientY } });
  }, []);
  const moNhapSo = useCallback(
    (event: ReactMouseEvent<HTMLAnchorElement>) => {
      moGoiY('nhap-so', event);
    },
    [moGoiY],
  );
  const moDocBieuDo = useCallback(
    (event: ReactMouseEvent<HTMLAnchorElement>) => {
      moGoiY('doc-bieu-do', event);
    },
    [moGoiY],
  );

  /*
   * Hình ĐANG HIỆN ở khối Biểu đồ — mục nào của dòng "Xem kết quả đổi theo", dạng Đường hay Cột.
   *
   * Khối Biểu đồ tự báo lên (`FormulaChart.onViewChange`) vì trạng thái ấy sống sau ranh giới nạp
   * trễ của nó; màn chỉ giữ lại để đưa cho khung "?" của mục "Đọc biểu đồ", khung nhờ thế chỉ in
   * chữ của đúng hình đang hiện (13/10/2026). `null` cho tới lời báo đầu tiên.
   *
   * Đưa thẳng `setHinhBieuDo` xuống làm `onViewChange`: prop ấy đi qua `memo(FormulaChart)` nên cần
   * tham chiếu ổn định, và hàm đặt state của `useState` vốn đã thế. Không tốn lượt dựng theo phím
   * gõ — khối Biểu đồ chỉ báo khi hình thật sự đổi.
   */
  const [hinhBieuDo, setHinhBieuDo] = useState<HinhDangXem | null>(null);

  const [pickerMounted, setPickerMounted] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  /*
   * `pickerFromPreset` đã BỎ (09/11/2026): cờ ấy nhớ sheet chọn mã được mở từ sheet "Nạp mẫu" để
   * đóng thì lùi về đó. Nút "Nạp mẫu" nay mở thẳng sheet chọn mã và màn này không còn sheet mẫu,
   * nên không còn chỗ nào để lùi về — xem `openTickerPicker()`.
   */
  /**
   * Số thứ tự lượt chọn mã, và bộ huỷ của lượt đang chạy — chống đua trong `pickTicker()`.
   *
   * `useRef` chứ không `useState`: cả hai chỉ được đọc bên trong một hàm async, không có gì trên
   * màn phụ thuộc vào chúng, nên một lần dựng lại màn cho mỗi lượt bấm là phí không đổi lấy gì.
   */
  const pickRunId = useRef(0);
  const pickAbort = useRef<AbortController | null>(null);
  const [savedCalcs, setSavedCalcs] = useState<ReadonlyArray<SavedCalc>>([]);
  const [saveStamp, setSaveStamp] = useState(0);
  /**
   * Phép tính đang được mở lại từ `?luu=`.
   *
   * `'missing'` là ca thật, không phải ca hiếm: người dùng bấm "Mở lại" ở tab Danh mục trên một
   * máy khác, hoặc vừa xoá kho ở màn Cài đặt. Im lặng bày ra bộ số mặc định thì họ tưởng phép
   * tính đã lưu của mình vừa đổi số.
   */
  const [restored, setRestored] = useState<RestoredCalc | 'missing' | null>(null);
  /** Cầu nối tới `applyPreset()` bên dưới — nó dựng lại mỗi lượt render nên không đưa vào deps được. */
  const applyPresetRef = useRef<(preset: Preset, fromSession?: boolean) => void>(() => undefined);

  /*
   * ── Trạng thái của chuỗi công thức — WF-04, FR-15 (gói 5.2.3) ───────────────────────────────
   *
   * Hai kho tách nhau, và tách có lý do:
   *   · `chainInputs` giữ ô nhập của các bước KHÁC (beta của CAPM, thị giá của Biên an toàn…).
   *     Ô của công thức đang xem vẫn nằm ở `inputs` phía trên — một con số một chỗ giữ.
   *   · `overrides` giữ riêng những ô móc nối mà người dùng bấm Ghi đè. Không trộn vào ô nhập
   *     thường: `resolveLinked()` phân biệt "chưa ghi đè" với "ghi đè đúng bằng giá trị tự động",
   *     và trộn hai kho lại là mất đúng sự phân biệt ấy — nút Hoàn tác sẽ không còn gì để hoàn.
   */
  const [chainInputs, setChainInputs] = useState<ChainInputs>({});
  const [overrides, setOverrides] = useState<ChainOverrides>({});
  /** Bản mới nhất của hai kho trên, để ghi xuống kho lưu mà không đọc state của lượt render đã đóng gói. */
  const chainInputsRef = useRef<ChainInputs>({});
  const overridesRef = useRef<ChainOverrides>({});

  /*
   * Chuỗi giá cho công thức nhóm Kỹ thuật / Rủi ro (FR-12) đọc từ bảng WF-05 trong
   * localStorage — trong effect chứ không lúc khởi tạo state, vì HTML build sẵn không có
   * localStorage và lần render đầu ở máy khách phải giống hệt lúc build (bài học đợt 2).
   */
  useEffect(() => {
    try {
      const stored = parseStoredSeries(window.localStorage.getItem(PRICE_SERIES_KEY));
      /*
       * Đặt cả số phiên, không chỉ chuỗi (sheet 202, 17/12/2026): chọn mã ở Bảng dữ liệu rồi bấm
       * "Sử dụng" thì chuỗi đến qua đúng kho này, mà dòng "Đã nạp số phiên giá: …" đọc
       * `seriesCount` — nên chuỗi đã lên biểu đồ mà dòng ấy không hiện, cho tới khi một lối nạp
       * khác ("Sử dụng dữ liệu mẫu") tình cờ đặt số phiên.
       */
      if (stored.rows.length > 0) {
        setBars(stored.rows);
        setSeriesCount(stored.rows.length);
      }
    } catch {
      // Trình duyệt chặn localStorage thì coi như chưa có chuỗi — công thức chuỗi sẽ tự
      // báo MISSING_SERIES, đúng đường FR-06.
    }
  }, []);

  /*
   * ── Ghi nhận một lượt dùng thật, cho khối "Công thức dùng hằng ngày" của trang chủ ──────────
   *
   * Ghi thẳng ở đây chứ không dựng một hook dùng chung: đây là màn DUY NHẤT bày ra một công thức
   * (nút ƒ ở tab Danh mục cũng chỉ điều hướng sang chính URL này kèm `?ma=`), nên hook sẽ chỉ có
   * đúng một nơi gọi — mà mỗi module thêm là một mục nữa trong gói của 111 trang đang vượt cửa
   * kiểm dung lượng. Có nơi gọi thứ hai thì hãy tách.
   *
   * "Lượt dùng thật" là ở lại đủ lâu HOẶC thật sự chạm vào số liệu, ghi đúng một lần mỗi lượt mở
   * trang — cùng tinh thần "chỉ ghi khi thật sự ra kết quả" của lịch sử tìm kiếm ở WF-09. Mở
   * trang là ghi ngay thì lịch sử đầy những lượt bấm nhầm và lượt vào từ Google rồi thoát, và
   * trang chủ sẽ bị xáo bởi thứ người dùng không hề dùng.
   *
   * KHÔNG lấy "ô nhập khác giá trị mặc định" làm tín hiệu: đường `?ma=` ngay dưới đây tự nạp số
   * liệu vào ô khi mở trang, nên điều kiện đó đúng mà không có hành động nào của người dùng.
   * `<Link>` của Next có prefetch nhưng prefetch không chạy component, nên không sinh lượt giả.
   */
  const recordedRef = useRef(false);

  const markUsed = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    try {
      const list = parseFormulaUsage(window.localStorage.getItem(FORMULA_USAGE_KEY));
      window.localStorage.setItem(
        FORMULA_USAGE_KEY,
        serializeFormulaUsage(recordFormulaUsage(list, spec.id, Date.now())),
      );
    } catch {
      // Trình duyệt chặn localStorage — không có lịch sử thì trang chủ chỉ trở về đúng 18 ghim.
    }
  }, [spec.id]);

  /*
   * ── Kết quả bài kiểm tra hiểu bài (WF-19) ────────────────────────────────────────────────
   *
   * Ghi một lần khi làm xong. Không lưu từng câu: người bỏ dở giữa chừng thì lần sau làm lại từ
   * đầu — bài dài nhất cũng chỉ 5 câu, khôi phục nửa chừng phức tạp hơn giá trị nó mang lại.
   *
   * KHÔNG còn đọc ra lúc vào màn (19/10/2026). Thứ duy nhất đọc nó là dòng "Lần gần nhất: 3/5" dưới
   * hàng tiêu đề Bài tập, và chủ dự án bỏ dòng ấy (_"không cần phải chú thích như ảnh"_). Việc ghi
   * vẫn giữ — bỏ câu chữ, giữ hành vi, như các dòng `localOnly` trước đây — nên kho `ffb.quiz.v1`
   * vẫn đủ dữ liệu nếu sau này có màn muốn hiện lại.
   *
   * Bọc try/catch như mọi chỗ chạm localStorage khác của màn này: trình duyệt chặn kho thì khối
   * vẫn làm bài được, chỉ là không nhớ kết quả.
   */

  /*
   * Hình công thức cho dòng "Công thức" của khối lời giải trong Bài tập — rê vào ký hiệu mở khung
   * "cách tính" y như thẻ Công thức. Dựng ở ĐÂY vì cả cơ chế khung sống cạnh thẻ, trong thư mục
   * này, còn `src/ui/quiz` không với tới được; khối Bài tập chỉ nhận nút đã dựng và đặt vào ô.
   *
   * Dựng nút luôn, không chờ cờ nào (26/10/2026): hình là chính `notation.latexHtml` của thẻ — gắn
   * dấu ký hiệu có khung cách tính (04/11/2026) — và dựng một phần tử React chưa mount thì không tốn
   * gì — chỉ lời giải nào cần hình mới đặt nó vào ô. `useMemo` giữ nguyên nút qua mỗi lần gõ ở khối
   * Số liệu.
   */
  /*
   * Bảng ký hiệu cho dòng "Thay số" của lời giải: ký hiệu đúng bản MathML thẻ Công thức in
   * (`notation.symbolsHtml`), nghĩa từ `spec.symbols`. Cả hai đã có sẵn trên màn, nên không tốn
   * thêm byte nào trong HTML. `useMemo` giữ danh tính mảng qua mỗi lần gõ ở khối Số liệu.
   */
  const quizKyHieu = useMemo(
    () =>
      (spec.symbols ?? []).map((symbol, index) => ({
        latex: symbol.latex,
        html: notation.symbolsHtml[index] ?? '',
        nghia: symbol.meaning,
      })),
    [spec.symbols, notation.symbolsHtml],
  );

  const quizPicture = useMemo(
    () => <QuizFormulaPicture spec={spec} notation={notation} />,
    [spec, notation],
  );
  /*
   * Cùng hình ấy cho dòng "Công thức áp dụng" của khối Ví dụ thực tế (29/09/2026) — một NÚT riêng,
   * không dùng lại `quizPicture`: mỗi hình giữ khung "cách tính" của riêng nó, và `idPrefix` khác
   * nhau để hai khung mở cùng lúc không mang trùng `id`.
   */
  const viDuPicture = useMemo(
    () => <QuizFormulaPicture spec={spec} notation={notation} idPrefix="vi-du" />,
    [spec, notation],
  );

  const saveQuizResult = useCallback(
    (result: { right: number; total: number; wrong: string[] }) => {
      const entry: QuizProgress = { id: spec.id, ...result, at: Date.now() };
      try {
        const list = parseQuizProgress(window.localStorage.getItem(QUIZ_PROGRESS_KEY));
        window.localStorage.setItem(
          QUIZ_PROGRESS_KEY,
          serializeQuizProgress(recordQuizResult(list, entry)),
        );
      } catch {
        // Ghi hỏng thì thôi — điểm này chỉ để người dùng tự soát, không có gì phụ thuộc vào nó.
      }
    },
    [spec.id],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      // Tab mở nền (và bản dựng trước của trình duyệt) không phải là người đang đọc.
      if (document.visibilityState === 'visible') markUsed();
    }, USAGE_DWELL_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [markUsed]);

  /*
   * ── `?ma=FPT`: nạp số liệu thật của một mã ngay khi mở trang ────────────────────────────────
   *
   * Lối đi từ tab Danh mục sang đây (gói "Danh mục dùng số liệu thật"): ở đó bấm nút ƒ trên một
   * dòng mã là mở `/cong-thuc/<id>/?ma=<MÃ>`, và trang này tự nạp số liệu của mã vào ô nhập —
   * đúng thứ nút "Nạp mẫu" làm, chỉ khác là mã đến từ URL và từ API thay vì từ 4 preset tĩnh.
   *
   * ⚠ Đọc bằng `window.location.search` TRONG một effect, TUYỆT ĐỐI không dùng
   * `useSearchParams()`. Với `output: 'export'`, hook đó buộc cả cây phải nằm trong `<Suspense>`
   * và Next bỏ hẳn phần đó khỏi HTML tĩnh — 111 trang chi tiết mất ký hiệu toán MathML dựng sẵn
   * lúc build, và `npm run verify:static` đỏ ngay ở khẳng định `<math` trong
   * `out/cong-thuc/pe/index.html`. Tham số này chỉ đổi trạng thái SAU khi hydrate, nên đọc phía
   * máy khách không mất gì cả.
   *
   * Gọi `applyPresetRef.current` chứ không gọi thẳng `applyPreset`: hàm đó dựng lại mỗi lượt
   * render. Effect gán ref nằm dưới nó trong file nên chạy SAU effect này, nhưng lúc `await` xong
   * thì mọi effect của lượt gắn đầu tiên đã chạy hết — ref chắc chắn đã có hàm thật.
   *
   * ⚠ `await import()` chứ không import tĩnh: phần gọi mạng nằm sau một ranh giới nạp trễ, cùng
   * cách `ChainPanel`/`FormulaChart`/`DetailBody` làm. Bản đầu import tĩnh và đo được +4 kB trên
   * CẢ 111 trang chi tiết — nhóm trang đang vượt cửa kiểm dung lượng xa nhất — để phục vụ một
   * tham số mà hầu hết lượt mở trang không có.
   */
  /*
   * ── `?luu=<id>`: mở lại một phép tính đã lưu ────────────────────────────────────────────────
   *
   * Lối về từ tab "Công thức" của màn Danh mục. Tab đó cố ý KHÔNG tính lại (nó không được phép
   * kéo cả Registry vào gói của `/danh-muc/`), nên "Mở lại" là chỗ duy nhất con số được tính lại
   * — ở đây, bằng chính bộ máy đã sinh ra nó.
   *
   * ⚠ Vẫn `window.location.search` trong một effect, TUYỆT ĐỐI không `useSearchParams()` — cùng
   * lý do đã ghi ở effect `?ma=` ngay dưới: hook đó làm 111 trang mất MathML dựng lúc build.
   *
   * Đọc localStorage đồng bộ chứ không qua `import()`: kho này nằm sẵn trong gói (nút Lưu ở màn
   * này cũng dùng), nên không có byte nào tiết kiệm được bằng cách nạp trễ.
   */
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('luu');
    if (id === null || id.trim() === '') return;

    let saved: SavedCalc | undefined;
    try {
      saved = parseSavedCalcs(window.localStorage.getItem(SAVED_CALCS_KEY)).find(
        (item) => item.id === id.trim(),
      );
    } catch {
      // localStorage bị chặn — cùng ca với "không tìm thấy": nói ra chứ không lặng lẽ bày số mặc định.
    }

    if (saved === undefined || saved.formulaId !== spec.id) {
      setRestored('missing');
      return;
    }

    // Trộn CHỒNG lên bộ mặc định chứ không thay hẳn: bản lưu cũ có thể thiếu ô mà công thức nay
    // mới thêm, và một ô trống sẽ thành "thiếu đầu vào" thay vì giữ giá trị mặc định của nó.
    setInputs((current) => ({ ...current, ...defaultInputs(spec), ...saved.inputs }));
    /*
     * Bảng dòng tiền của XIRR (25/11/2026): lỗi báo về là Danh mục vẫn in kết quả mà mở lại thì bảng
     * trống, "Cần tối thiểu 2 dòng tiền". Bản lưu trước ngày này không có trường ấy, nên bảng vẫn
     * trống và màn nói thiếu dòng, đúng như thật, không bịa dòng nào.
     */
    if (saved.cashflows !== undefined) {
      // Bảng đã cất nguyên dạng (cả dòng gõ dở, cả bảng rỗng — 25/11/2026), nên mở lại đúng như lúc lưu.
      setCashflowRows(saved.cashflows.map((flow) => ({ date: flow.date, amount: flow.amount })));
    }
    /*
     * Chuỗi giá đã cất kèm (25/11/2026), cùng lỗi: lưu SMA trên dữ liệu mẫu ra 71.560 ₫, mở lại thì `_ _`.
     * Đặt sau effect đọc `ffb.series.v1` (khai phía trên) nên chuỗi đã lưu thắng bảng dữ liệu. Chuỗi mẫu
     * hay chuỗi dán thì bật lại cờ nguồn, để nó đi theo khi người dùng sang bảng dữ liệu rồi quay lại
     * như mọi chuỗi cùng nguồn, và ghi chú "dữ liệu minh hoạ" hiện đúng. Bản lưu cũ không có `series`
     * thì giữ đường cũ: đối chiếu số phiên và nói rõ khi lệch.
     */
    if (saved.series !== undefined) {
      workingSourceRef.current = saved.series.source;
      setNguonChuoi(saved.series.source);
      setBars(saved.series.rows);
      setSeriesCount(saved.series.rows.length);
      setMarketSeriesOverride(saved.series.marketSeries);
      setExampleLoaded(saved.series.source === 'example');
    }
    /*
     * Mã đi vào CẢ HAI ô trạng thái, không riêng `loadedPreset` (16/10/2026). Con chip mã ở hàng nút
     * đọc `stickyTicker`; chỉ đặt `loadedPreset` thì màn bày nút "Nạp mẫu" như chưa từng có mã nào —
     * chủ dự án lưu một phép tính kèm mã rồi mở lại từ Danh mục và _"không thấy mã đó trong công thức
     * đâu"_. Không gọi mạng và không nạp lại số của mã: bộ số đã lưu là thứ người dùng tự chốt, kể
     * cả những ô họ đã sửa sau khi nạp mã.
     */
    if (saved.code !== undefined) {
      setLoadedPreset(saved.code);
      setStickyTicker(saved.code);
    }
    setRestored({
      name: saved.name,
      ...(saved.code === undefined ? {} : { code: saved.code }),
      resultValue: saved.resultValue,
      resultUnit: saved.resultUnit,
      savedAt: saved.savedAt,
      needsSeries: saved.needsSeries,
      seriesCount: saved.seriesCount ?? null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- spec đổi thì spec.id đổi; chỉ chạy lúc mở màn.
  }, [spec.id]);

  /*
   * ── Cửa gác lượt xem: VÀO LẠI công thức thì về mặc định (13/10/2026) ────────────────────────
   *
   * Chủ dự án báo lỗi nghiêm trọng: thêm mã vào Danh mục rồi mở công thức, lưu một công thức có
   * mã, hay chỉ nạp mã mà chưa lưu gì — rồi *"vào lại hoặc search lại công thức đó thì lại đang lưu
   * lại mã cũ trong công thức đó … phải reset lại công thức về mặc định"*.
   *
   * Ba effect khôi phục phía dưới (bản nháp, mã, chuỗi đã thay) nạp lại ở MỌI lần gắn, vì không cái
   * nào phân biệt được "quay lại từ bảng dữ liệu" với "vào lại từ danh sách". Effect này trả lời
   * đúng câu ấy, một lần, cho cả ba: dấu trong kho phiên khác id của màn thì đây là một lượt MỚI và
   * ba kho bị xoá TRƯỚC khi có ai kịp đọc. Luật đầy đủ, và hai quyết định cũ bị đảo, nằm ở
   * `formula-visit.ts`.
   *
   * ⚠ PHẢI khai TRÊN cả ba effect khôi phục. React chạy effect của một component theo thứ tự khai
   * báo, và cả ba đều đọc kho đồng bộ ngay lúc gắn — đặt cửa gác ở dưới là nó xoá kho sau khi số cũ
   * đã lên màn, tức lỗi còn nguyên mà kho thì sạch, không ai lần ra vì sao.
   *
   * Ba effect ấy KHÔNG sửa dòng nào: lượt mới thì chúng đọc kho rỗng, lượt đang tiếp diễn (F5, đi
   * bảng dữ liệu hay bài hướng dẫn rồi quay lại) thì chạy y như trước. `?ma=`, `?luu=`, `?so=` cũng
   * không cần biết tới cửa này — chúng nạp thứ URL vừa nói ra, lên trên một màn đã sạch.
   *
   * Không đọc được dấu thì coi là lượt MỚI, không phải "cứ khôi phục cho chắc": phía an toàn của
   * lỗi này là bộ số mặc định, thứ người dùng đọc ra ngay là "chưa nhập gì". Cái giá là trình duyệt
   * chặn `sessionStorage` thì số không sống qua cú đi bảng dữ liệu nữa.
   *
   * Chạy hai lần dưới Strict Mode vẫn đúng: lần đầu dọn và ghi dấu, lần hai thấy dấu trùng.
   */
  useEffect(() => {
    let visiting: string | null = null;
    try {
      visiting = parseFormulaVisit(window.sessionStorage.getItem(FORMULA_VISIT_KEY));
    } catch {
      // sessionStorage bị chặn — không biết đang ở lượt nào, xử như lượt mới (xem chú thích trên).
    }

    // Cùng chuỗi móc nối thì đây là bước tiếp theo của MỘT lượt xem, không phải lượt mới (25/11/2026).
    if (visiting !== spec.id && !(visiting !== null && sameChain(visiting, spec.id))) {
      clearVisitStores(spec.id);
    }

    try {
      window.sessionStorage.setItem(FORMULA_VISIT_KEY, spec.id);
    } catch {
      // Không ghi được dấu thì lần gắn sau lại là một lượt mới — vẫn là phía an toàn.
    }
  }, [spec.id]);

  /*
   * ── Khôi phục chuỗi móc nối: số của các bước KHÁC và các ô Ghi đè (25/11/2026) ───────────────
   *
   * Cửa gác ngay trên đã để nguyên kho khi sang từ một công thức cùng chuỗi. Ở đây chỉ việc đọc lại:
   * ô nhập của mỗi bước khác nằm trong bản nháp của chính bước ấy (màn riêng của nó ghi ở đó, và
   * `setChainValue()` cũng ghi ở đó), còn Ghi đè nằm ở `CHAIN_OVERRIDES_KEY`. Lượt xem mới thì kho đã
   * bị xoá nên effect này không tìm thấy gì và màn chạy bằng bộ mặc định như cũ.
   */
  useEffect(() => {
    if (!sameChain(spec.id, spec.id)) return;
    if ((new URLSearchParams(window.location.search).get('luu') ?? '').trim() !== '') return;

    try {
      const stored = parseInputDrafts(window.localStorage.getItem(INPUT_DRAFT_KEY), Date.now());
      const restored: Record<string, Readonly<Record<string, number>>> = {};
      for (const id of chainMembersOf(spec.id)) {
        if (id === spec.id) continue;
        const stepSpec = modules.find((m) => m.spec.id === id)?.spec;
        const draft = draftFor(stored, id);
        if (stepSpec === undefined || draft === null) continue;
        restored[id] = { ...defaultInputs(stepSpec), ...draft.inputs };
      }
      if (Object.keys(restored).length > 0) {
        chainInputsRef.current = { ...chainInputsRef.current, ...restored };
        setChainInputs(chainInputsRef.current);
      }
    } catch {
      // localStorage bị chặn — các bước khác chạy bằng số mặc định, như trước.
    }

    try {
      const stored = parseStoredOverrides(window.sessionStorage.getItem(CHAIN_OVERRIDES_KEY));
      if (Object.keys(stored).length > 0) {
        overridesRef.current = stored;
        setOverrides(stored);
      }
    } catch {
      // sessionStorage bị chặn — không có ô Ghi đè nào để khôi phục.
    }
  }, [spec.id, modules]);

  /*
   * ── Bản nháp ô nhập: giữ số người dùng đã gõ qua cú rời màn ─────────────────────────────────
   *
   * Nút "Mở bảng dữ liệu →" là một `<Link>` — điều hướng thật, component tháo, `inputs` (một
   * `useState` thuần) mất sạch. Bấm Back về thì mọi ô trở lại mặc định. Xem `input-draft-store.ts`
   * để biết vì sao nó mất KHÔNG ĐỀU và vì sao đó là gốc chung của hai lỗi được báo.
   *
   * Chỉ còn tác dụng TRONG một lượt xem: vào lại công thức từ màn khác thì cửa gác ngay trên đã
   * xoá bản nháp trước khi effect này đọc.
   *
   * Thứ tự ưu tiên khi mở trang, và cả ba đều có lý do:
   *
   *   1. `?luu=` — người dùng bấm vào ĐÚNG một phép tính đã lưu. Không gì được đè lên nó, nên
   *      effect này nhường luôn, cùng cách effect `?ma=` ngay dưới đang nhường.
   *   2. Bản nháp — thứ họ để lại lần trước.
   *   3. `?ma=` — nạp bất đồng bộ nên tự nhiên về SAU và đè lên bản nháp. Đúng khi là mã khác;
   *      sai khi cùng mã, và chỗ chữa nằm ở nhánh `applyPresetRef` bên dưới, không ở đây.
   *
   * Ref giữ bản nháp cho nhánh ấy đọc: `TickerPickerSheet`/`loadLivePreset` đều bất đồng bộ, mà
   * một biến state đọc trong callback bất đồng bộ sẽ mang giá trị của lượt render đã đóng gói.
   */
  const draftRef = useRef<{ inputs: Readonly<Record<string, number>>; code: string | null } | null>(
    null,
  );

  useEffect(() => {
    if ((new URLSearchParams(window.location.search).get('luu') ?? '').trim() !== '') return;

    let draft: ReturnType<typeof draftFor> = null;
    try {
      draft = draftFor(
        parseInputDrafts(window.localStorage.getItem(INPUT_DRAFT_KEY), Date.now()),
        spec.id,
      );
    } catch {
      // Trình duyệt chặn localStorage — màn chạy bằng bộ số mặc định, đúng như trước.
      return;
    }

    if (draft === null) return;

    draftRef.current = { inputs: draft.inputs, code: draft.code };
    // Trộn CHỒNG lên bộ mặc định, cùng lẽ với nhánh `?luu=`: bản nháp cũ có thể thiếu ô mà công
    // thức nay mới thêm, và ô trống sẽ thành "thiếu đầu vào" thay vì giữ giá trị mặc định.
    setInputs((current) => ({ ...current, ...draft.inputs }));
  }, [spec.id]);

  /**
   * Người dùng đã thật sự chạm vào ô nhập ở lượt mở trang này hay chưa.
   *
   * Đây là tín hiệu DUY NHẤT cho phép ghi bản nháp, và nó phải là `useRef` chứ không `useState`:
   * `setValue()` bật cờ rồi gọi `setInputs()` ngay trong cùng một lượt sự kiện, mà một biến state
   * thì tới lượt render sau mới mang giá trị mới — effect ghi bên dưới sẽ bỏ lỡ đúng lần sửa đầu.
   *
   * KHÔNG lấy "ô khác giá trị mặc định" làm tín hiệu, cùng lý do đã ghi ở `recordedRef` phía
   * trên: đường `?ma=` tự nạp số vào ô khi mở trang, nên điều kiện đó đúng mà không có hành động
   * nào của người dùng — và hệ quả ở đây nặng hơn: mở 40 trang từ Google là kho đầy 40 bản nháp
   * mà chẳng ai từng gõ một chữ số.
   */
  const editedRef = useRef(false);

  /*
   * Ghi bản nháp sau mỗi lần bộ số đổi — nhưng chỉ khi cờ trên đã bật.
   *
   * Bám `inputs` chứ không ghi thẳng trong `setValue()`: `setInputs` nhận hàm cập nhật, nên bộ số
   * MỚI chỉ tồn tại bên trong hàm ấy. Đọc `inputs` trong `setValue` là đọc bộ số của lượt render
   * trước, tức bản nháp luôn chậm đúng một lần gõ — loại sai chỉ lộ ra khi người dùng sửa một ô
   * rồi rời màn ngay, mà đó lại chính là kịch bản được báo lỗi.
   *
   * Sau lần sửa đầu thì MỌI thay đổi đều được ghi, kể cả thay đổi do nạp mẫu: lúc ấy người dùng
   * đã tỏ ý muốn giữ màn này, và bộ số cuối cùng mới là thứ họ để lại.
   */
  /** Bộ số đang chờ ghi xuống kho. `null` nghĩa là không còn gì nợ. */
  const pendingDraftRef = useRef<{
    id: string;
    inputs: Record<string, number>;
    code: string | null;
  } | null>(null);

  /**
   * Ghi nốt bản nháp đang nợ, NGAY LẬP TỨC.
   *
   * Tách khỏi effect để ba nơi cùng gọi được: hết hẹn giờ, rời trang, và gỡ component. `useCallback`
   * rỗng deps vì thân hàm chỉ đọc `pendingDraftRef` — kể cả `spec.id` cũng lấy từ bản ghi đang nợ
   * chứ không lấy từ props: điều hướng sang công thức khác mà còn một lần ghi treo thì bản nháp ấy
   * phải thuộc về công thức CŨ.
   */
  const flushDraft = useCallback(() => {
    const pending = pendingDraftRef.current;
    if (pending === null) return;
    pendingDraftRef.current = null;

    try {
      const now = Date.now();
      const stored = parseInputDrafts(window.localStorage.getItem(INPUT_DRAFT_KEY), now);
      window.localStorage.setItem(
        INPUT_DRAFT_KEY,
        serializeInputDrafts(putDraft(stored, pending.id, pending.inputs, pending.code, now)),
      );
    } catch {
      // Trình duyệt chặn localStorage hoặc kho đầy — mất bản nháp thì màn chỉ trở về bộ số mặc
      // định ở lần mở sau. Không có gì để báo, và tuyệt đối không được làm hỏng lượt tính này.
    }
  }, []);

  /*
   * Hẹn giờ thay vì ghi thẳng (21/09/2026, đợt tối ưu hiệu năng).
   *
   * Thân hàm ghi là bốn việc ĐỒNG BỘ nối nhau: đọc `localStorage`, `JSON.parse`, dựng lại mảng tối
   * đa 40 bản nháp, `JSON.stringify`, rồi ghi lại. Effect này bám `inputs`, mà `inputs` đổi danh
   * tính mỗi phím gõ VÀ mỗi khung hình khi kéo thanh trượt — nên cả bốn việc ấy nằm thẳng trên
   * đường người dùng đang gõ. Đo được: 14 phím tốn 655 ms luồng chính ở `gia-von-trung-binh-dca`,
   * trang không có biểu đồ, tức chỗ tốn không thể đổ cho biểu đồ.
   *
   * Gom lại thì kho chỉ bị ghi một lần cho cả tràng gõ. Bản nháp vẫn không mất, vì ba lối ra đều
   * xả nốt: hết hẹn giờ, rời trang (`pagehide`, `visibilitychange`), và gỡ component ở effect dưới.
   */
  useEffect(() => {
    if (!editedRef.current) return undefined;

    pendingDraftRef.current = { id: spec.id, inputs, code: stickyTicker };
    const timer = setTimeout(flushDraft, DRAFT_WRITE_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [inputs, spec.id, stickyTicker, flushDraft]);

  /*
   * Ba lối ra của một lần gõ dở: đóng tab, chuyển sang tab khác, và điều hướng trong ứng dụng.
   *
   * `pagehide` bắt hai cái đầu (và đúng cả trên iOS, nơi `beforeunload` không chạy);
   * `visibilitychange` bắt lúc người dùng gạt sang ứng dụng khác rồi hệ điều hành thu hồi tab. Cú
   * dọn của effect bắt cái thứ ba — nó chạy SAU cú dọn của effect trên (React dọn theo thứ tự khai
   * báo), nên hẹn giờ đã bị huỷ mà bản nháp vẫn còn trong `pendingDraftRef` để ghi nốt.
   */
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flushDraft();
    };
    window.addEventListener('pagehide', flushDraft);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flushDraft);
      document.removeEventListener('visibilitychange', onHidden);
      flushDraft();
    };
  }, [flushDraft]);

  /**
   * Chuỗi giá trên màn đến từ đâu ở lượt xem này — `null` nghĩa là "không phải thứ cần cất".
   *
   * Cùng vai với `editedRef` ngay trên, cho vế CHUỖI: nó là tín hiệu duy nhất cho phép ghi, và
   * chỉ bật ở hai lối nạp mà cú điều hướng làm mất trắng — dán tại chỗ và ví dụ minh hoạ. Chuỗi
   * của "Nạp mẫu" cố ý KHÔNG bật cờ này: nó đã sống sót sẵn nhờ preset trong `sessionStorage`,
   * nên cất thêm một bản nữa chỉ là chép 248 phiên ra hai chỗ.
   *
   * `useRef` chứ không `useState`, cùng lý do đã ghi ở `editedRef`: cờ bật rồi `setBars()` ngay
   * trong một lượt sự kiện, mà state thì tới lượt render sau mới mang giá trị mới — effect ghi
   * bên dưới sẽ bỏ lỡ đúng chuỗi vừa nạp.
   */
  const workingSourceRef = useRef<WorkingSeriesSource | null>(null);

  /**
   * Bản STATE của `workingSourceRef`, cho phần vẽ: chip mã chỉ hiện khi chuỗi trên màn đúng là của
   * mã (16/10/2026). Mọi chỗ gán ref đều gán cả cái này, cùng giá trị.
   *
   * Chủ dự án báo ở bảng dữ liệu: nạp mẫu FPT rồi dán bộ số khác, đầu biểu đồ vẫn ghi "FPT". Màn
   * này mắc đúng lỗi ấy ở con chip: dán chuỗi giá, hay bấm "Xem ví dụ minh hoạ" (chuỗi ví dụ có thể
   * là STB hay VN-Index), thì `loadedPreset` và nhãn "↳ FPT" của ô đã tắt nhưng chip "FPT" vẫn
   * đứng đầu khối Số liệu.
   *
   * KHÔNG xoá `stickyTicker` để chữa: nó còn là mã của LƯỢT XEM, thứ `WorkingSeries.code` và bản
   * nháp dùng để đối chiếu với `?ma=` khi quay lại từ bảng dữ liệu (dán chuỗi của mình khi đang xem
   * FPT rồi đi bảng và Back thì chuỗi ấy phải thắng 248 phiên của FPT). Xoá nó là mất đúng chuỗi
   * vừa dán ở cú quay lại ấy. Nên mã vẫn sống, chỉ chip thôi nói thay cho chuỗi không phải của mã.
   */
  const [nguonChuoi, setNguonChuoi] = useState<WorkingSeriesSource | null>(null);

  /**
   * Bản ghi đọc lên lúc mở màn, giữ lại cho nhánh `?ma=` bất đồng bộ đọc — cùng vai `draftRef`.
   */
  const workingSeriesRef = useRef<WorkingSeries | null>(null);

  /**
   * Đặt chuỗi đã cất trở lại lên màn.
   *
   * `useCallback` rỗng deps: thân hàm chỉ gọi setter (React bảo đảm ổn định), nên nó giữ được một
   * tham chiếu duy nhất cho cả hai nơi gọi — effect khôi phục lúc mở màn và nhánh `?ma=`.
   */
  const applyWorkingSeries = useCallback((record: WorkingSeries) => {
    workingSourceRef.current = record.source;
    setNguonChuoi(record.source);
    setBars(record.rows);
    setSeriesCount(record.rows.length);
    setMarketSeriesOverride(record.marketSeries);
    // Xoá fill mã để ô không bị khoá khi màn có mã dính cộng với chuỗi ví dụ.
    setLoadedPreset(null);
    setPresetFill(null);
    // Ghi chú "đây là chuỗi minh hoạ, không phải số thật" phải theo đúng dữ liệu vừa khôi phục.
    setExampleLoaded(record.source === 'example');
  }, []);

  /*
   * Ghi chuỗi đang dùng sau mỗi lần nó đổi — nhưng chỉ khi cờ trên đã bật.
   *
   * Bám `bars` chứ không ghi thẳng trong `onImport`/`loadIllustrativeExample`, cùng lẽ với effect
   * ghi bản nháp ngay trên: sau lần nạp đầu, mọi thay đổi tiếp theo của chuỗi (áp một điểm từ
   * biểu đồ, nạp lại ví dụ khác) đều được ghi mà không phải nhớ thêm một nơi gọi nào.
   */
  useEffect(() => {
    if (workingSourceRef.current === null || bars === null || bars.length === 0) return;

    try {
      window.sessionStorage.setItem(
        WORKING_SERIES_KEY,
        serializeWorkingSeries({
          id: spec.id,
          rows: bars,
          marketSeries: marketSeriesOverride,
          source: workingSourceRef.current,
          code: stickyTicker,
        }),
      );
    } catch {
      // sessionStorage bị chặn hoặc đầy — mất chuỗi khi rời màn, đúng hành vi trước đợt này.
      // Tuyệt đối không được làm hỏng lượt tính đang chạy.
    }
  }, [bars, marketSeriesOverride, spec.id, stickyTicker]);

  /*
   * `?so=` — bộ số liệu đi kèm một link chia sẻ.
   *
   * Đọc `window.location.search` chứ KHÔNG `useSearchParams()`, cùng lý do đã ghi ở đầu file: hook
   * ấy đẩy cây con vào `<Suspense>` và Next bỏ nó khỏi HTML tĩnh, làm 111 trang mất phần MathML.
   *
   * Trộn ĐÈ LÊN bộ số hiện có chứ không thay hẳn: link cũ có thể thiếu một biến mới thêm vào công
   * thức, và ô ấy phải giữ giá trị mặc định thay vì thành trống. `decodeShareInputs()` đã lọc khoá
   * lạ và kẹp giá trị về miền của biến, nên tới đây không còn gì phải tin.
   *
   * Chạy MỘT lần lúc mở màn: sau đó người dùng gõ gì là việc của họ, đọc lại URL là giật số về.
   */
  useEffect(() => {
    const packed = new URLSearchParams(window.location.search).get(SHARE_INPUTS_PARAM);
    /*
     * Hai lượt cho công thức có nhóm ô lặp. `decodeShareInputs()` chỉ nhận khoá có trong danh sách
     * ô đưa vào, mà danh sách ấy lại tuỳ biến đếm nằm TRONG chính link: lượt đầu đọc bằng các ô
     * khai sẵn để lấy số nhóm, lượt hai đọc bằng đúng những ô số nhóm ấy đòi. Đọc một lượt thì
     * link mang bốn đợt mua mở ra báo thiếu hai ô của đợt bốn. Công thức thường thì hai danh sách
     * là một, và lượt hai không chạy.
     */
    const luotDau = decodeShareInputs(spec.variables, packed);
    const oCuaLink = resolveRepeatSpec(spec, { ...defaultInputs(spec), ...luotDau }).variables;
    const shared = oCuaLink === spec.variables ? luotDau : decodeShareInputs(oCuaLink, packed);
    if (Object.keys(shared).length === 0) return;
    setInputs((current) => ({ ...current, ...defaultInputs(spec), ...shared }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy lúc mở màn, xem chú thích.
  }, [spec.id]);

  /*
   * `?dt=` — bảng dòng tiền đi kèm link chia sẻ của XIRR (08/12/2026). Thay HẲN bảng hiện có (khác
   * `?so=` trộn đè): bảng là một danh sách, trộn hai danh sách là ghép dòng của người gửi vào dòng
   * của người nhận. Chạy một lần lúc mở màn, cùng lý do với `?so=`.
   */
  useEffect(() => {
    if (spec.id !== 'xirr') return;
    const flows = decodeShareCashflows(
      new URLSearchParams(window.location.search).get(SHARE_CASHFLOWS_PARAM),
    );
    if (flows.length > 0) setCashflowRows(flows);
  }, [spec.id]);

  /*
   * Bảng dòng tiền sống qua F5 trong một lượt xem (09/12/2026). XIRR không có ô nhập nên bản nháp
   * `ffb.draft.v1` không cất được gì; bảng có kho riêng trong `sessionStorage`
   * (`cashflow-draft-store.ts`), xoá cùng các kho khác của lượt xem ở `clearVisitStores()`.
   * `?luu=` và `?dt=` thắng: người dùng vừa bấm vào đúng một bảng cụ thể.
   */
  const bangDongTienBanDau = useRef(cashflowRows);
  useEffect(() => {
    if (spec.id !== 'xirr') return;
    const params = new URLSearchParams(window.location.search);
    if ((params.get('luu') ?? '').trim() !== '' || params.has(SHARE_CASHFLOWS_PARAM)) return;
    try {
      const rows = parseCashflowDraft(window.sessionStorage.getItem(CASHFLOW_DRAFT_KEY));
      if (rows.length > 0) setCashflowRows(rows);
    } catch {
      // sessionStorage bị chặn — bảng về hai dòng trống như trước.
    }
  }, [spec.id]);

  useEffect(() => {
    // Chưa ai đụng tới bảng thì không ghi: nếu ghi lúc mở trang, lượt đọc ở effect trên (và lượt
    // chạy lại của Strict Mode) sẽ thấy kho đã bị xoá.
    if (spec.id !== 'xirr' || cashflowRows === bangDongTienBanDau.current) return;
    try {
      const raw = serializeCashflowDraft(cashflowRows);
      if (raw === null) window.sessionStorage.removeItem(CASHFLOW_DRAFT_KEY);
      else window.sessionStorage.setItem(CASHFLOW_DRAFT_KEY, raw);
    } catch {
      // sessionStorage bị chặn hoặc đầy — mất bảng khi tải lại, đúng hành vi trước đợt này.
    }
  }, [cashflowRows, spec.id]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    /*
     * `?luu=` và `?so=` đều thắng `?ma=`: cả ba đều ghi vào `inputs`. Một phép tính đã lưu là bộ
     * số người dùng tự chốt, còn `?so=` là bộ số người GỬI đã chốt — nạp đè số liệu thị trường lên
     * cả hai là làm hỏng đúng thứ vừa mở ra xem.
     */
    if ((params.get('luu') ?? '').trim() !== '') return;
    if ((params.get(SHARE_INPUTS_PARAM) ?? '').trim() !== '') return;

    const raw = params.get('ma');
    const code = raw === null ? '' : raw.trim().toUpperCase();

    // Chặn tham số gõ bậy TRƯỚC khi đem nó đi gọi mạng. Mã dài nhất đang có là 8 ký tự (E1VFVN30).
    if (!isTickerCode(code)) return;

    const controller = new AbortController();
    setLiveTicker({ code, status: 'loading' });

    void (async () => {
      const { loadLivePreset } = await import('@/application/live-preset-loader');
      const result = await loadLivePreset(code, asOf, controller.signal);

      if (result.status === 'cancelled' || controller.signal.aborted) return;
      if (result.status !== 'ok') {
        setLiveTicker({ code, status: result.status });
        return;
      }

      /*
       * Chốt bản ghi chuỗi TRƯỚC khi nạp: `applyPreset()` xoá nó đi (mã mới nạp thì chuỗi trên
       * màn là chuỗi của mã), nên đọc sau là đọc phải `null`.
       */
      const working = workingSeriesRef.current;

      applyPresetRef.current(result.preset);

      /*
       * Chuỗi đã thay tại chỗ cũng thắng lại, cùng luật và cùng lý do với bản nháp ngay dưới:
       * dán chuỗi của riêng mình khi đang xem mã này rồi rời màn, quay lại mà bị 248 phiên của
       * mã đè lên thì đúng thứ vừa dán biến mất. Khác mã thì mã thắng — họ vừa đòi mã khác.
       */
      if (working !== null && working.code === code) applyWorkingSeries(working);

      /*
       * Mã đang nắm giữ trong Danh mục: các ô Khối lượng, Giá mua, Thời gian nắm giữ nhận số của
       * dòng ấy (sheet 196; chủ dự án chọn 23/12/2026 — xem `holding-inputs.ts`). Chỉ Danh mục dựng
       * `?ma=`, nên đây đúng là lượt mở từ Danh mục. Các ô ấy vào tập `filled`, để luật khoá "chỉ ô
       * mã cấp được mới mở" không khoá chính số của người dùng. Bản nháp cùng mã ngay dưới vẫn thắng.
       */
      let tuDanhMuc: Record<string, number> = {};
      try {
        const dong = parseHoldings(window.localStorage.getItem(PORTFOLIO_KEY)).find(
          (holding) => holding.code === code,
        );
        if (dong !== undefined) tuDanhMuc = holdingInputs(spec.id, dong, homNayIso());
      } catch {
        // localStorage bị chặn — không đọc được Danh mục, giữ số của bộ mẫu.
      }
      const khoaDanhMuc = Object.keys(tuDanhMuc);
      if (khoaDanhMuc.length > 0) {
        setInputs((current) => ({ ...current, ...tuDanhMuc }));
        setPresetFill((current) => ({
          code,
          filled: new Set([...(current?.filled ?? []), ...khoaDanhMuc]),
          edited: new Set(),
          touched: true,
        }));
      }

      /*
       * Bản nháp thắng LẠI, nhưng chỉ khi nó được ghi lúc đang xem CHÍNH mã này.
       *
       * `applyPreset()` vừa ghi số thô của mã đè lên bộ số đã khôi phục ở effect trên. Với mã
       * khác thì đúng — người dùng vừa đòi mã ấy. Với cùng một mã thì sai: họ đã sửa vài ô rồi
       * rời màn, và đè lên là xoá đúng phần sửa ấy, tức lỗi ban đầu vẫn còn nguyên trên chính
       * đường `?ma=` — đường mà tab Danh mục dùng để sang đây.
       *
       * Chỉ ghi đè phần ô nhập. Mọi thứ khác `applyPreset()` vừa đặt — chuỗi phiên, ngày số liệu,
       * thanh mã — vẫn giữ, vì chúng đến từ nguồn chứ không phải từ tay người dùng.
       *
       * Nút "Đổi mã" ở thanh mã đi qua một nhánh KHÁC (`pickTicker` phía dưới) và cố ý không có
       * đoạn này: ở đó người dùng vừa tự chọn một mã, nên số của mã phải thắng.
       */
      const draft = draftRef.current;
      if (draft !== null && draft.code === code) {
        setInputs((current) => ({ ...current, ...draft.inputs }));
      }

      setLiveTicker(null);
    })();

    return () => {
      controller.abort();
    };
  }, [asOf, applyWorkingSeries, spec.id]);

  /*
   * Chuỗi giá đang dùng có cùng NGÀY với VN-Index mặc định không (07/12/2026). Beta ghép hai chuỗi
   * theo vị trí, nên lệch ngày là một Beta trông như thật mà sai — câu `detail.draftMarketSeries` bật
   * đúng ca ấy. Trước ngày đó câu ấy bật vì VN-Index mặc định là PRNG; nay nó là số thật, nên điều
   * còn phải nói chỉ là "không cùng ngày". Chỉ xét các phiên có giá đóng cửa, đúng tập `ctx.series`.
   */
  const chuoiKhopVnIndex = useMemo(() => {
    if (bars === null) return false;
    const ngay: string[] = [];
    for (const bar of bars) {
      if (typeof bar.close !== 'number' || bar.close <= 0) continue;
      const d = parseSeriesDate(bar.date);
      if (d === null || d.year === null) return false;
      ngay.push(
        `${String(d.year)}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`,
      );
    }
    return seriesMatchesVnIndex(ngay);
  }, [bars]);

  const ctx = useMemo<CalcContext>(
    () => ({
      asOf,
      schedule: scheduleOrDefault(MARKET_CONFIG, feeScheduleId),
      marketSeries: marketSeriesOverride ?? VN_INDEX_CLOSES,
      cashflows: cashflowsOf(cashflowRows),
      ...(bars === null
        ? {}
        : {
            bars,
            series: bars
              .map((bar) => bar.close)
              .filter((close): close is number => typeof close === 'number' && close > 0),
          }),
    }),
    [asOf, feeScheduleId, bars, cashflowRows, marketSeriesOverride],
  );

  // `formula` khai ở đầu component, cạnh `inputs` — xem "Nhóm ô lặp" ở đó.
  const soloOutput: CalcOutput = useMemo(
    () =>
      formula === undefined
        ? { value: null, unit: spec.resultUnit, warning: MISSING_CALCULATOR }
        : runFormula(formula, inputs, ctx),
    [formula, inputs, ctx, spec.resultUnit],
  );

  /*
   * Điều kiện chuỗi giá mà mã thị trường (10 phiên, chỉ giá đóng cửa) chưa đạt với số ĐANG NHẬP —
   * sheet chọn mã ghi nó dưới từng mã (25/11/2026, xem `dieuKienChuoiThieu()`). Chỉ tính khi sheet
   * mở: một lượt `runFormula` mỗi lần mở, không chạy theo từng phím.
   */
  const dieuKienChuoi = useMemo(
    () => (pickerOpen && formula !== undefined ? dieuKienChuoiThieu(formula, inputs, ctx) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ cần tính lại lúc mở sheet.
    [pickerOpen, formula],
  );

  /*
   * ── Chuỗi công thức: chỉ dựng ở chế độ Nâng cao, và chỉ với công thức có dính cạnh ──────────
   *
   * `chainFor()` trả mảng rỗng cho 104 trên 111 công thức, nên `inChain` tắt và toàn bộ phần dưới
   * là số không: không tính chuỗi, không dựng khối, không tải chunk nạp trễ. Ở chế độ Cơ bản thì
   * mọi công thức đều đi đường cũ y hệt trước đợt này — đó cũng là lý do 4 ca kiểm quét cả 111
   * màn không phải sửa một dòng nào.
   */
  const chainSpecs = useMemo(
    () =>
      chainFor(
        modules.map((m) => m.spec),
        spec.id,
      ),
    [modules, spec.id],
  );
  const inChain = mode === 'advanced' && chainSpecs.length > 0;

  /*
   * Chế độ Cơ bản không chạy chuỗi, nên cùng một trang cho hai kết quả khác nhau theo chế độ (dòng 181
   * sheet Issue Faculator, 11/12/2026: Gordon r = 12% ra 30.000 ₫ ở Cơ bản, 21.875 ₫ ở Nâng cao vì r lấy
   * 14,6% từ CAPM, và "chế độ Cơ bản không báo gì"). Giữ hành vi (Cơ bản là số người dùng gõ) và nói ra:
   * một dòng dưới khối Số liệu kê ô nào ở Nâng cao lấy từ kết quả của công thức nào. Chỉ ô đang hiện ở
   * Cơ bản; công thức không có cạnh nào trong nhóm thì không có dòng.
   */
  const ghiChuChuoiCoBan = useMemo(() => {
    if (mode !== 'basic' || chainSpecs.length === 0) return null;
    const canh = (spec.dependsOn ?? []).flatMap((d) => {
      const nguon = chainSpecs.find((s) => s.id === d.formulaId);
      const o = spec.variables.find((v) => v.key === d.variableKey && v.level === 'basic');
      return nguon === undefined || o === undefined
        ? []
        : [{ o: pick(o.label), nguon: pick(nguon.name) }];
    });
    if (canh.length === 0) return null;
    return canh.map((c) =>
      t('detail.chainBasicNote').replace('{o}', c.o).replace('{nguon}', c.nguon),
    );
  }, [mode, chainSpecs, spec.dependsOn, spec.variables, pick, t]);

  const chainModules = useMemo(
    () =>
      chainSpecs
        .map((step) => modules.find((m) => m.spec.id === step.id))
        .filter((found): found is FormulaModule => found !== undefined),
    [chainSpecs, modules],
  );

  /** Ô nhập của cả chuỗi: bước đang xem lấy từ `inputs`, các bước khác lấy từ `chainInputs`. */
  const allChainInputs = useMemo<ChainInputs>(() => {
    const map: Record<string, CalcInputs> = {};
    for (const step of chainModules) {
      const id = step.spec.id;
      map[id] = id === spec.id ? inputs : (chainInputs[id] ?? defaultInputs(step.spec));
    }
    return map;
  }, [chainModules, chainInputs, inputs, spec.id]);

  const chain = useMemo(
    () =>
      inChain
        ? runChain({ modules: chainModules, inputs: allChainInputs, overrides, ctx })
        : undefined,
    [inChain, chainModules, allChainInputs, overrides, ctx],
  );

  const chainStep = chain?.byId.get(spec.id);

  /**
   * Kết quả bày ra màn.
   *
   * Trong chuỗi thì lấy kết quả CỦA CHUỖI, không phải kết quả chạy riêng: đó là chỗ duy nhất
   * biết thượng nguồn có lỗi hay không, và cũng là chỗ duy nhất trả về cảnh báo `INHERITED`
   * thay vì "Còn thiếu: …" cho một ô người dùng không hề bỏ trống (FR-15).
   */
  const output: CalcOutput = chainStep?.output ?? soloOutput;

  /**
   * Ô đang vi phạm điều kiện của công thức, và câu in đỏ dưới ô ấy (18/11/2026, xem `atField()`).
   *
   * Đọc từ chính kết quả đang bày ra màn, nên câu dưới ô và thẻ kết quả không thể nói hai điều khác
   * nhau. Chỉ ô có khoá trùng mới nhận một chuỗi; mọi ô khác nhận `undefined` — prop nguyên thuỷ, nên
   * `MemoVariableField` vẫn bỏ qua những ô không đổi.
   */
  const dieuKienO = output.warning?.field;
  const cauDieuKien = dieuKienO === undefined ? undefined : pick(dieuKienO.message);
  const cauDieuKienCua = (key: string): string | undefined =>
    dieuKienO?.key === key ? cauDieuKien : undefined;

  /** Giá trị mà các ô móc nối của công thức đang xem đang thật sự mang. */
  const linkedValues = useMemo<Record<string, number>>(() => {
    const values: Record<string, number> = {};
    for (const field of chainStep?.fields ?? []) {
      if (field.linked.value !== null) values[field.spec.key] = field.linked.value;
    }
    return values;
  }, [chainStep]);

  /** Bộ số thật sự đang dùng cho công thức đang xem — ô thường cộng ô móc nối đã giải xong. */
  const effectiveInputs = useMemo(() => ({ ...inputs, ...linkedValues }), [inputs, linkedValues]);

  /*
   * ── Biểu đồ chạy sau một nhịp, để lượt gõ không bị nghẽn ────────────────────────────────────
   *
   * Từ khi ô số đẩy giá trị lên theo TỪNG PHÍM (xem `NumberInput`), mỗi phím gõ là một lượt dựng
   * lại cả màn. Khối Kết quả rẻ tới mức không đáng bàn — `runFormula()` đo được 0,001–0,016 ms.
   * Biểu đồ thì không: `buildChartModel()` phải chạy công thức vài chục tới vài trăm lần để quét
   * đường độ nhạy, đo trên chính Registry này ra **7,5 ms (P/E) · 11,3 ms (lịch trả nợ) ·
   * 15,6 ms (WACC)**. Một khung hình 60 Hz chỉ có 16,7 ms, nên riêng nó đã đủ làm rớt khung —
   * cộng thêm phần React dựng lại SVG thì gõ nhanh là thấy khựng.
   *
   * `useDeferredValue` tách hai việc ấy ra hai mức ưu tiên: React dựng khối Kết quả bằng giá trị
   * mới ngay lập tức, còn biểu đồ vẫn giữ giá trị cũ ở lượt đó rồi bắt kịp ở lượt sau, và lượt sau
   * ấy bị NGẮT nếu người dùng gõ tiếp. Gõ liền tay thì biểu đồ chỉ vẽ lại một lần lúc ngừng, thay
   * vì vẽ lại sau mỗi phím.
   *
   * Vì sao KHÔNG debounce bằng `setTimeout`: debounce làm chậm mọi thứ đi một khoảng cố định do
   * mình đoán, kể cả khi máy thừa sức vẽ kịp. `useDeferredValue` để React tự đo — máy khoẻ thì
   * biểu đồ theo kịp gần như tức thì, máy yếu thì tự giãn ra. Không có con số ma nào phải chỉnh.
   *
   * `chartOutput` phải tính lại theo `chartInputs`, không dùng chung `output` ở trên: đưa kết quả
   * MỚI kèm số liệu CŨ vào cùng một lượt dựng là biểu đồ vẽ một đằng còn câu mô tả nói một nẻo.
   *
   * Từ 28/10/2026 cặp `useDeferredValue` + `chartOutput` sống trong `BieuDoHoan` (cuối file), không
   * ở màn này nữa. Đặt ở cấp màn thì giá trị hoãn tới là React chạy lại CẢ màn chi tiết lần thứ hai
   * cho mỗi phím — đo trên bản build: 28 lượt commit cho 14 phím, mọi khối không memo dựng lại hai
   * lần. Trong vỏ memo thì lượt hoãn chỉ dựng lại vỏ ấy và biểu đồ.
   */
  /*
   * Biểu đồ quét trên `effectiveInputs` chứ không phải `inputs`: ô móc nối đang nhận 13,1% từ
   * CAPM mà biểu đồ vẫn vẽ theo 12% mặc định thì hình và số nói hai chuyện khác nhau. Thượng
   * nguồn lỗi thì ô móc nối không có số nào để góp, `effectiveInputs` rơi về đúng con số mà ô
   * nhập đang hiển thị — hình khớp với thứ người dùng thấy trong ô, còn câu "chưa tính được"
   * thì khối Kết quả nói, đó mới là chỗ FR-06 canh.
   */

  /*
   * Công thức này có ăn chuỗi giá hay không — quyết định có hiện nút "Dán chuỗi giá" và lối vào
   * bảng WF-05. Trước đợt này chỗ này đọc `spec.chartType === 'candlestick'`, tức lấy loại BIỂU ĐỒ
   * làm cờ dữ liệu: 11 công thức có nút trong khi 34 công thức cần chuỗi. Nay hỏi thẳng Domain.
   *
   * Là thuộc tính TĨNH của công thức, không phải "hiện đang thiếu chuỗi": nút vẫn phải còn sau khi
   * người dùng nạp xong, để họ nạp lại chuỗi khác được.
   */
  const wantsSeries = useMemo(
    () => (formula === undefined ? false : needsPriceSeries(formula, asOf)),
    [formula, asOf],
  );

  /**
   * Nút Export: dựng và tải file PDF NGAY, không qua sheet nào (17/11/2026, chủ dự án: _"phần tải về
   * bây giờ ko cần cái này nữa. bấm tải về thì tự động trả về pdf luôn"_). Không còn công tắc nên file
   * luôn mang đủ: biểu đồ khi khối Biểu đồ đang VẼ một hình (`hinhBieuDo.daVe`, chặn thêm bằng
   * `chartType` để trạng thái cũ của công thức trước không lọt sang), bảng biến và giải thích luôn có.
   * File theo ngôn ngữ đang hiện (11/12/2026, dòng 189 sheet Issue Faculator): chữ qua `locale`, hình
   * công thức qua `notation` (đã chọn bản tiếng Anh khi màn ở EN).
   */
  /** Mã đang nạp, kèm tên và ngày nếu lượt nạp ấy còn giữ, cho dòng "Mã cổ phiếu" của file PDF. */
  function maTrongFile(): ExportData['ticker'] {
    const code = loadedPreset ?? stickyTicker;
    if (code === null || code === '') return null;
    const info = thongTinMaRef.current;
    if (info === null || info.code !== code) return { code };
    // Tên in theo ngôn ngữ đang hiện: ở EN là tên tiếng Anh của mã, không bao giờ tên có dấu.
    return info.name === undefined ? info : { ...info, name: tenCongTy(code, info.name) };
  }

  async function xuatPdfNgay(): Promise<void> {
    if (dangXuat) return;
    setXuatLoi(false);
    setDangXuat(true);
    const batDau = Date.now();
    try {
      await exportPdf({
        // `activeSpec`: file kê đủ mọi đợt mua đang có trên màn.
        formula: activeSpec,
        output,
        // Con số thật sự đã dùng để tính, kể cả số chảy từ bước trước sang.
        inputs: effectiveInputs,
        options: {
          includeChart: activeSpec.chartType !== 'none' && hinhBieuDo?.daVe === true,
          includeDetails: true,
          mode,
          // Mã đang nạp là bộ mẫu bản thảo thì file phải tự nói điều đó — xem `loadedDraft`.
          fromDraftData: loadedPreset !== null && loadedDraft,
          locale,
        },
        data: {
          bars: wantsSeries ? bars : null,
          cashflows: cashflowRows,
          ctx,
          quiz: quiz?.items ?? null,
          ticker: maTrongFile(),
        },
        formulaMathml: notation.latexHtml,
      });
    } catch {
      setXuatLoi(true);
    } finally {
      // File đã tải xuống (hoặc đã hỏng) — chỉ vòng xoay đứng nốt cho đủ `XUAT_TOI_THIEU_MS`.
      const conLai = XUAT_TOI_THIEU_MS - (Date.now() - batDau);
      if (conLai > 0) await new Promise((xong) => setTimeout(xong, conLai));
      setDangXuat(false);
    }
  }

  /**
   * Nạp một mã có đổi được gì trên màn này không — thuộc tính TĨNH của công thức.
   *
   * Đo trên toàn Registry: 37 công thức điền được ô từ số liệu mã, 36 công thức nữa không điền ô
   * nhưng **ăn chuỗi giá** (nạp mẫu là cách duy nhất để RSI/SMA ra số), và **38 công thức còn lại
   * thì nạp mã không đổi một thứ gì** — vay, tiết kiệm, lãi kép, phái sinh, trả góp. Đầu vào của
   * chúng là tiền và giả định của chính người dùng.
   *
   * ── LUẬT: 38 màn ấy KHÔNG nói một chữ nào về mã ────────────────────────────────────────────
   *
   * Cờ này gác **toàn bộ** phần giao diện nói về mã, không riêng nút "Nạp mẫu":
   *
   *   1. nút "Nạp mẫu";
   *   2. dải "Công thức này không dùng số liệu của mã X";
   *   3. thanh mã dính theo lượt duyệt (cả "Đổi mã" lẫn "Bỏ mã").
   *
   * Cả ba đọc chung MỘT cờ, cố ý. Bản đầu chỉ ẩn (1), nên chủ dự án gặp màn "Cỡ vị thế phái sinh
   * theo % rủi ro" vừa nói *"không dùng số liệu của mã VIC"* vừa mời **Đổi mã**. Bản vá sau đó gỡ
   * riêng nút "Đổi mã" mà giữ thanh mã lại làm "lối gỡ cho dải vàng" — vẫn sai, và sai ở chỗ sâu
   * hơn: một màn không dùng được mã thì không có lý do gì để nói về mã, nên **dải vàng ấy mới là
   * thứ đáng bỏ, không phải thứ đáng phục vụ**. Giữ nó lại rồi dựng thêm giao diện để tắt nó là tự
   * tạo ra việc cho mình.
   *
   * Người dùng ở đây không hỏi gì về mã: họ không bấm nút nào (nút đã ẩn), không ô nào đổi, và đầu
   * vào của công thức là tiền của chính họ. Trả lời một câu chưa ai hỏi là thêm nhiễu, không thêm
   * thông tin.
   *
   * Mã vẫn SỐNG trong `sessionStorage` và trong `stickyTicker` — chỉ là không dựng ra hình. Mở
   * tiếp một công thức có ăn số của mã thì mã vẫn tự nạp và thanh mã vẫn hiện đủ ở đó, tức "Bỏ mã"
   * không mất đi đâu cả, nó chỉ nằm ở nơi có nghĩa.
   *
   * Cái giá đã biết và chấp nhận: không đặt được "mã dính theo lượt duyệt" từ 38 màn này — vẫn đặt
   * được từ 73 màn kia.
   *
   * Dùng chính `presetInputs()` chứ không dựng danh sách id: thêm một khoá vào bảng ánh xạ ở tầng
   * Data là cả ba thứ trên tự hiện lại ở đúng những màn vừa dùng được, không cần ai nhớ cập nhật.
   */
  const presetHelps = useMemo(() => {
    if (formula === undefined) return false;
    if (wantsSeries || spec.id === 'xirr') return true;

    // Khuôn FPT nhẹ (`SAMPLE_SHAPE_PRESET`), không phải `SAMPLE_DATA`: bộ mẫu số thật nặng ~69 kB
    // và chỉ `/du-lieu/` được nạp nó (07/12/2026, xem `src/data/sample-light.ts`).
    return Object.keys(presetInputs(SAMPLE_SHAPE_PRESET, spec)).length > 0;
  }, [formula, wantsSeries, spec]);

  /*
   * `presetPicks` (bốn mã mẫu xếp hạng cho công thức này qua `pickPresetsFor()`) đã BỎ ở màn này
   * ngày 09/11/2026 cùng `PresetSheet` — xem `openTickerPicker()`.
   */

  /**
   * Công thức có hồi quy với chuỗi thị trường hay không.
   *
   * Đọc `example.marketSeries` chứ không so id: trường ấy tồn tại ĐÚNG cho nhóm công thức đọc
   * `ctx.marketSeries` (xem `SpecExample.marketSeries` — "riêng cho Beta"), nên nó là siêu dữ liệu
   * sẵn có chứ không phải một danh sách id chép tay sẽ mục theo thời gian. Không dò bằng cách chạy
   * thử như `needsPriceSeries()`: chuỗi VN-Index luôn nằm trong `ctx` nên không có ca "thiếu" nào
   * để dò ra.
   */
  const usesMarketSeries = coChuoiThiTruong(spec.example);

  /**
   * Chuỗi giá hiện có KHÔNG khớp chuỗi lúc lưu, ở một phép tính vừa mở lại.
   *
   * Kho lưu cố ý không cất `bars` (xem docblock `saved-calc-store.ts`), nên con số tính ra bây
   * giờ có thể khác con số nằm dưới cái tên người dùng đã đặt. Nói thẳng ra chứ không để họ đọc
   * một kết quả mới dưới một cái nhãn cũ (FR-06).
   *
   * So theo SỐ PHIÊN chứ không so từng giá: đủ để bắt ca thường gặp (chưa nạp chuỗi, hoặc đã nạp
   * chuỗi khác), mà không phải cất cả chuỗi chỉ để đối chiếu.
   */
  const seriesMismatch =
    restored !== null &&
    restored !== 'missing' &&
    restored.needsSeries &&
    (bars?.length ?? 0) !== (restored.seriesCount ?? 0);

  /**
   * Tên bản lưu như NGƯỜI DÙNG PHẢI THẤY — dịch lại nếu nó vốn là gợi ý, giữ nguyên nếu tự gõ.
   *
   * Tính ở đây chứ không lúc mount: `restored.name` là chuỗi đã ghép ở ngôn ngữ lúc bấm Lưu, nên
   * đóng băng nó vào state là dải chữ này đứng im khi người dùng bấm nút EN. Cùng hàm mà tab Danh
   * mục đang dùng, nên hai màn không thể nói hai cái tên cho cùng một bản lưu.
   */
  const restoredName =
    restored === null || restored === 'missing'
      ? ''
      : displayCalcName({
          stored: restored.name,
          viName: spec.name.vi,
          localName: pick(spec.name),
          ...(restored.code === undefined ? {} : { code: restored.code }),
          ...(restored.resultValue === null
            ? {}
            : {
                viResult: formatValueWithUnit(restored.resultValue, restored.resultUnit),
                localResult: valueText(restored.resultValue, restored.resultUnit),
              }),
          savedAt: restored.savedAt,
        });

  /** Công thức này đã có biểu đồ thật, hay còn đứng ở khung chờ. */
  const showChart = hasChart(spec);

  /**
   * Tên nguồn chuỗi để câu mô tả biểu đồ nói rõ "của FPT" hay "của VN-Index" — ưu tiên mã
   * mẫu thật (loadedPreset), rồi tên dataset của ví dụ minh hoạ (vd "FPT" / "VN-Index").
   */
  const chartSeriesLabel =
    loadedPreset ?? (exampleLoaded ? (spec.example.dataset?.name ?? undefined) : undefined);

  const shown = variablesForLevel(activeSpec, mode);
  const hiddenCount = activeSpec.variables.length - shown.length;

  /*
   * Hai nút Thêm / Bỏ của nhóm ô lặp, và biến đếm mà chúng điều khiển — `null` với 109 công thức
   * không có nhóm lặp.
   *
   * Biến đếm KHÔNG có ô trong lưới: hai nút là điều khiển của nó, và một ô số "Số đợt mua" đứng
   * cạnh chúng là hai cách đổi cùng một thứ, trong đó một cách (gõ 7) đòi sáu ô chưa hề tồn tại.
   * Nó vẫn có hàng của mình trong Bảng biến và trong file xuất, vì đó là một con số của phép tính.
   */
  const repeat = repeatControls(spec, inputs);
  const repeatCountKey = spec.repeat?.countKey;
  const fieldsShown =
    repeatCountKey === undefined ? shown : shown.filter((v) => v.key !== repeatCountKey);
  /** Số ô của MỘT nhóm — lưới xếp mỗi nhóm một hàng khi nhóm có từ hai ô (xem `.fieldsRepeat`). */
  const repeatWidth = spec.repeat?.fields.length ?? 0;

  /**
   * Dòng phụ khoá của một ô, hoặc `undefined` nếu ô ấy mở.
   *
   * ── Luật: đang nạp mã thì CHỈ những ô mã cấp được số mới gõ vào được ────────────────────────
   *
   * Chủ dự án chốt, thay cho dải văn "AAA điền được 2 trong 4 ô…" đã bỏ: *"với những mã nào điền
   * được ô nào thì ô đó cho phép điền thôi, còn ô nào không điền được thì không cho điền"*.
   * Thông tin cũ nằm trong một đoạn văn nay nằm ngay trên chính cái ô nó nói tới — người dùng
   * không phải đọc một danh sách tên rồi tự dò xuống dưới xem ô nào là ô nào.
   *
   * Khoá **theo `filled`, không theo `edited`**: `filled` là "mã có cấp số cho ô này không", một
   * sự thật của lượt nạp và không đổi trong suốt lượt ấy. Bám vào `edited` thì ô vừa gõ xong sẽ
   * tự khoá lại dưới tay người dùng.
   *
   * ⚠ Khoá chỉ sống khi đang nạp mã. Không nạp mã nào (`presetFill === null`) hay lượt nạp không
   * đổi được gì (`touched === false`) thì mọi ô mở như trước — và **"Bỏ mã" là lối mở khoá**: nó
   * xoá `presetFill`, nên màn về đúng trạng thái tự do gõ mọi ô.
   *
   * ⚠ Đây là chỗ FR-10 bị THU HẸP. Điều khoản ấy hứa "nạp xong vẫn sửa được từng ô", và sheet
   * "Nạp mẫu" in lời hứa ấy ra màn. Câu trên sheet đã sửa theo. Cái mất đi, đã đo và đã báo: ở
   * `wacc` và `ddm-hai-giai-doan` mã chỉ cấp 1 trên 5 ô, nên bốn ô còn lại khoá hết — muốn thử
   * giả định khác thì phải bỏ mã trước.
   */
  function lockedNoteFor(key: string): string | undefined {
    if (presetFill === null || !presetFill.touched) return undefined;
    // Công thức chuỗi giá: mã chỉ cấp CHUỖI, các ô còn lại là tham số — xem `thamSoChuoiGia`.
    if (wantsSeries) return undefined;
    if (presetFill.filled.has(key)) return undefined;
    return t('input.sampleData');
  }

  /**
   * Cùng tập ô ấy, ở dạng biểu đồ đọc được — để nó thôi mời "bấm để áp dụng" lên một trục khoá.
   *
   * `useMemo` là BẮT BUỘC, không phải tối ưu: prop này đi qua `memo(FormulaChart)`, và một `Set`
   * dựng lại mỗi lượt render sẽ vô hiệu hoá đúng cơ chế giữ cho gõ phím không dựng lại cả cây SVG
   * (xem docblock `memo` ở `FormulaChart.tsx`).
   */
  const chartLockedKeys = useMemo(
    () =>
      presetFill === null || !presetFill.touched || wantsSeries
        ? undefined
        : new Set(
            activeSpec.variables.map((v) => v.key).filter((key) => !presetFill.filled.has(key)),
          ),
    [presetFill, activeSpec.variables, wantsSeries],
  );

  /** Ô nào của công thức đang xem đang nhận giá trị từ bước trước. */
  const linkedFields = new Map(chainStep?.fields.map((field) => [field.spec.key, field]) ?? []);

  /**
   * Ô hẹp nào đứng một mình trên hàng ở khổ điện thoại — chiếm trọn hàng, xem `loneNarrowFlags()`.
   *
   * Lưới `.fieldsRepeat` (DCA) bỏ qua: số cột của nó là số ô của một nhóm, không phải trần hai cột
   * mà hàm dựa vào, và mỗi nhóm đã tự lấp kín hàng của mình.
   */
  const loneFields =
    repeatWidth > 1
      ? []
      : loneNarrowFlags(fieldsShown.map((v) => linkedFields.has(v.key) || isWideControl(v.type)));

  /**
   * Đặt giá trị cho một ô của công thức đang xem.
   *
   * Ô móc nối đi đường KHÁC: gõ vào nó là **ghi đè**, không phải sửa ô nhập thường. Nếu ghi thẳng
   * vào `inputs` thì lượt dựng sau `linkedValues` lại đè lên bằng giá trị của bước trước — ô nhìn
   * như nuốt mất con số vừa gõ. Gom cả hai đường vào một hàm để khối Ví dụ thực tế (cũng gọi hàm
   * này) không phải biết ô nào là ô móc nối.
   */
  function setValue(key: string, value: number): void {
    /*
     * Ô đang khoá thì KHÔNG đường nào ghi vào được.
     *
     * Cửa đặt ở đây chứ không ở `VariableField`, vì hai lối ghi khác KHÔNG đi qua component ấy nên
     * không thấy prop `lockedNote`: lối bấm/nhả trên biểu đồ (`onChartApplyPoint`) và khối "Ví dụ
     * thực tế" ở cuối màn. Một cửa cho cả ba lối, thay vì ba nơi phải nhớ cùng một luật.
     */
    if (lockedNoteFor(key) !== undefined) return;

    // Chạm vào số liệu là dùng thật, không cần đợi hết ngưỡng ở lại (xem effect ghi lượt dùng).
    markUsed();
    // …và cũng là tín hiệu duy nhất cho phép ghi bản nháp — xem effect ghi bên dưới.
    editedRef.current = true;

    /*
     * Gõ đè lên một ô đang mang số của mã thì ô đó THÔI là số của mã.
     *
     * Không ghi nhận thì viền đứt `↳ HPG` vẫn đứng trên một con số người dùng vừa tự nhập — màn
     * nói dối về nguồn gốc con số ấy. Cùng luật mà ô móc nối FR-15 đã đặt cho thao tác ghi đè.
     *
     * ⚠ Ghi vào `edited`, KHÔNG gỡ khỏi `filled` như bản trước. Từ khi ô mã không cấp được bị
     * khoá, `filled` là thứ quyết định ô nào mở — gỡ khoá vừa sửa ra khỏi nó là ô ấy tự khoá lại
     * ngay sau phím đầu tiên, và người dùng mất quyền sửa đúng lúc họ vừa bắt đầu sửa.
     */
    setPresetFill((current) => {
      if (current === null || !current.filled.has(key) || current.edited.has(key)) return current;
      const edited = new Set(current.edited);
      edited.add(key);
      return { ...current, edited };
    });

    if (linkedFields.has(key)) {
      setOverride(spec.id, key, value);
      return;
    }
    setInputs((current) => ({ ...current, [key]: value }));
  }

  /**
   * Thêm một nhóm ô (một đợt mua, một kỳ) hoặc bỏ nhóm cuối.
   *
   * Cùng hai tín hiệu với `setValue()`: bấm nút là đã dùng công thức, và là thay đổi phải vào bản
   * nháp — không thì thêm hai đợt, sang bảng dữ liệu rồi quay lại là mất cả hai. Đi qua hàm cập
   * nhật của `setInputs` chứ không đọc `inputs` của lượt dựng: bấm nhanh hai lần phải ra hai nhóm.
   *
   * Cùng cửa khoá với `setValue()`: đang nạp một mã mà biến đếm không thuộc phần mã cấp số thì
   * mọi ô đều khoá, và thêm một nhóm lúc ấy là mở ra hai ô không gõ được.
   */
  function changeRepeat(buoc: 'them' | 'bo'): void {
    if (repeatCountKey === undefined || lockedNoteFor(repeatCountKey) !== undefined) return;

    markUsed();
    editedRef.current = true;
    setInputs(
      (current) =>
        (buoc === 'them' ? addRepeatGroup(spec, current) : removeRepeatGroup(spec, current)) ??
        current,
    );
  }

  /** Ghi đè một ô móc nối, hoặc `undefined` để hoàn tác về giá trị tự động. */
  function setOverride(formulaId: string, key: string, value: number | undefined): void {
    const forFormula = { ...overridesRef.current[formulaId] };
    if (value === undefined) delete forFormula[key];
    else forFormula[key] = value;
    overridesRef.current = { ...overridesRef.current, [formulaId]: forFormula };
    setOverrides(overridesRef.current);

    // Cất cho cả chuỗi: sang công thức cùng chuỗi rồi quay lại vẫn còn ô Ghi đè.
    try {
      window.sessionStorage.setItem(
        CHAIN_OVERRIDES_KEY,
        serializeStoredOverrides(overridesRef.current as Record<string, Record<string, number>>),
      );
    } catch {
      // sessionStorage bị chặn — ô Ghi đè chỉ sống trong màn này, như trước.
    }
  }

  /*
   * Nhả tay tại một điểm trên biểu đồ — ghi giá trị đó vào đúng ô Số liệu (qua `setValue()`, cùng
   * hàm `VariableField`/`ExampleBlock` đang dùng, nên ô móc nối vẫn tự chuyển thành Ghi đè đúng
   * cách). KHÔNG cuộn trang — biểu đồ tự vẽ lại quanh điểm mới ngay tại chỗ đang xem là đủ để thấy
   * đã đổi, cuộn lên khối Số liệu chỉ giật trang một cách không cần thiết.
   *
   * `onApplyPoint` xuyên qua `memo(FormulaChart)` — PHẢI giữ tham chiếu ổn định giữa các lượt
   * render (xem docblock `FormulaChartProps.onApplyPoint`), nhưng `setValue` đóng lấy
   * `linkedFields`/`spec.id` mới mỗi lượt nên bản thân nó KHÔNG ổn định. Ref giữ bản mới nhất,
   * `useCallback([])` dựng một vỏ bọc vĩnh viễn không đổi tham chiếu — component tự phòng thân,
   * không bắt `FormulaChart` phải tự lo (cùng tinh thần `closeRef` ở `ChartFullscreen.tsx`).
   */
  /*
   * `onChange` ổn định theo KHOÁ ô (28/10/2026), để `MemoVariableField` bỏ qua mọi ô không đổi số.
   *
   * Trước đó mỗi ô nhận `onChange={(value) => { setValue(variable.key, value); }}` viết thẳng trong
   * JSX, tức một hàm mới mỗi lượt — nên gõ một phím vào một ô là dựng lại TẤT CẢ ô (đo trong jsdom:
   * 6 ô ở pe, 12 ở DCA, 25 ở DCA 12 đợt), mỗi ô kéo theo `NumberInput`/`SliderInput`/`InlineNumber`.
   * Cùng khuôn với `onChartApplyPoint` ngay dưới: ref giữ `setValue` mới nhất, mỗi khoá một vỏ bọc
   * vĩnh viễn. Ref cập nhật trong `useLayoutEffect` chứ không `useEffect`: một sự kiện gõ có thể tới
   * giữa lượt commit và lượt chạy effect thụ động, và khi ấy nó phải gọi `setValue` của lượt vừa
   * commit chứ không phải lượt trước.
   */
  const setValueRef = useRef(setValue);
  useLayoutEffect(() => {
    setValueRef.current = setValue;
  });
  const onChangeTheoKhoa = useRef(new Map<string, (value: number) => void>());
  function onChangeFor(key: string): (value: number) => void {
    let handler = onChangeTheoKhoa.current.get(key);
    if (handler === undefined) {
      handler = (value: number) => {
        setValueRef.current(key, value);
      };
      onChangeTheoKhoa.current.set(key, handler);
    }
    return handler;
  }

  const applyChartPointRef = useRef(setValue);
  useEffect(() => {
    applyChartPointRef.current = setValue;
  });
  const onChartApplyPoint = useCallback((key: string, value: number) => {
    applyChartPointRef.current(key, value);
  }, []);

  /** Đặt giá trị cho ô nhập của MỘT BƯỚC KHÁC trong chuỗi. */
  function setChainValue(formulaId: string, key: string, value: number): void {
    const stepSpec = chainSpecs.find((candidate) => candidate.id === formulaId);
    if (stepSpec === undefined) return;

    const next = {
      ...(chainInputsRef.current[formulaId] ?? defaultInputs(stepSpec)),
      [key]: value,
    };
    chainInputsRef.current = { ...chainInputsRef.current, [formulaId]: next };
    setChainInputs(chainInputsRef.current);

    /*
     * Ghi vào bản nháp của CHÍNH bước ấy (25/11/2026): mở màn riêng của bước đó thì nó khôi phục
     * đúng số vừa sửa ở đây, và ngược lại số sửa ở màn ấy chảy về đây ở effect khôi phục chuỗi.
     */
    try {
      const now = Date.now();
      const stored = parseInputDrafts(window.localStorage.getItem(INPUT_DRAFT_KEY), now);
      window.localStorage.setItem(
        INPUT_DRAFT_KEY,
        serializeInputDrafts(
          putDraft(stored, formulaId, next, draftFor(stored, formulaId)?.code ?? null, now),
        ),
      );
    } catch {
      // localStorage bị chặn hoặc đầy — số chỉ sống trong màn này, như trước.
    }
  }

  /**
   * Nạp bộ số liệu mẫu vào các ô KHỚP TÊN. FR-10 hứa "nạp xong vẫn sửa được từng ô", nên
   * đây chỉ là đặt giá trị chứ không khoá gì cả.
   *
   * Bảng ánh xạ đã chuyển xuống `presetInputs()` ở tầng Data. Nó từng nằm ngay đây, và cái giá của
   * việc để tầng giao diện quyết định đơn vị đo lường thì đo được: bảng cũ bỏ sót số cổ phiếu, nên
   * nạp FPT cho công thức vốn hoá ra giá FPT nhân số cổ phiếu mặc định. Ở tầng Data thì một ca test
   * Node soi được cả 111 công thức, và đơn vị của từng khoá bị khoá lại bằng test.
   */
  function applyPreset(preset: Preset, fromSession = false): void {
    const fromPreset = presetInputs(preset, spec);

    /*
     * ── Nạp mẫu mà không nạp đủ thì phải nói ra, ở CẢ HAI độ lớn ───────────────────────────
     *
     * Đo trên toàn Registry (bộ mẫu 248 phiên): điền được ô cho 37 công thức, trong đó **15 công
     * thức điền TRỌN**; nạp được chuỗi giá cho 35 công thức nữa; và **không cấp được gì** cho phần
     * còn lại — vay, tiết kiệm, phái sinh, ROI/CAGR/lãi kép. Đầu vào của chúng là tiền và giả định
     * của chính người dùng, không mã nào cấp thay được; `presetInputs()` trả object rỗng, và
     * docblock ở tầng Data nói rõ đó là câu trả lời ĐÚNG chứ không phải thiếu sót.
     *
     * Cái sai từng nằm ở đây, tại màn, và có hai tầng:
     *
     * 1. Trước gói trước, nó `setLoadedPreset(preset.code)` bất kể có điền được ô nào không, nên
     *    nút đổi thành "Đã nạp FPT" và dòng "Số liệu cơ bản … lấy thật từ Finbox_v2" hiện lên
     *    trong khi KHÔNG một con số nào đổi. Chủ dự án báo đúng chỗ này ở "Trả góp gốc đều".
     * 2. Ca ĐIỀN MỘT PHẦN thì màn vẫn im. Ô nhập khởi tạo bằng `defaultInputs(spec)` và dòng dưới
     *    trộn preset ĐÈ LÊN, nên ô nào mã không cấp được vẫn giữ số mặc định của ví dụ — kết quả
     *    là một con số nửa thật nửa bịa, trông hoàn toàn hợp lệ. `presetFill` giữ tập khoá điền
     *    được để khối Số liệu gọi tên đúng phần chưa phải của mã.
     *
     * `xirr` KHÔNG thuộc nhóm "không cấp được gì" dù `presetInputs()` cũng trả rỗng: nó có nhánh
     * riêng phía dưới dựng hai dòng tiền từ chính chuỗi giá của mã. Quên nó ở đây là báo "không có
     * số liệu" ngay trên màn vừa nạp số liệu xong.
     */
    const napDuocGi = Object.keys(fromPreset).length > 0 || wantsSeries || spec.id === 'xirr';

    /*
     * `presetRealKeys()` chứ KHÔNG phải `Object.keys(fromPreset)`.
     *
     * Hai tập lệch nhau đúng ở chân giá VÀO của bộ mẫu bản thảo: ô "Giá mua" nhận `bars[0].close`,
     * mà 247 phiên trước phiên cuối là PRNG tự dựng (`makeBars()` chỉ neo phiên CUỐI vào thị giá
     * thật). Nạp VIC cho ra 318.750 ₫ trong khi thị giá thật là 243.500 — gắn nhãn "↳ VIC" lên số
     * ấy là khẳng định một mức giá VIC chưa từng có. Bảy công thức đi qua chân giá vào.
     *
     * Số vẫn được điền vào ô (dòng dưới) để bộ mẫu bày ra tình huống "mua đầu kỳ, bán phiên gần
     * nhất"; nó chỉ không được tính là số của mã, nên dải cảnh báo gọi tên nó cùng với các ô mặc
     * định — đúng một câu: mấy ô này chưa phải số thật của mã, sửa đi trước khi tin kết quả.
     */
    setPresetFill({
      code: preset.code,
      filled: presetRealKeys(preset, spec),
      // Lượt nạp mới thì chưa ai sửa gì — kể cả khi lượt trước đã sửa vài ô.
      edited: new Set(),
      touched: napDuocGi,
    });

    if (napDuocGi) {
      /*
       * Ô mã KHÔNG cấp được số về lại số mặc định (08/12/2026). Trước đó chúng giữ số người dùng tự
       * gõ, rồi bị khoá với dòng phụ "dữ liệu mẫu" — chủ dự án: _"nó lại giữ yên dữ liệu cũ mà tôi
       * tự thêm xong bên dưới ghi dữ liệu mẫu ? vô lý"_. Dòng phụ nói ô đang giữ số mẫu, nên ô
       * phải giữ đúng số mẫu.
       */
      /*
       * Ngoại lệ, sheet 195 (14/12/2026, chủ dự án chọn 23/12/2026): công thức chuỗi giá. Mã chỉ cấp
       * CHUỖI; các ô còn lại (số phiên, chu kỳ, độ tin cậy, lãi suất phi rủi ro…) là tham số người dùng
       * chọn, không phải số liệu của công ty, nên giữ nguyên số đang có và không khoá
       * (`lockedNoteFor`). Trước đó VWAP: hạ "Số phiên" xuống 5 để mã mười phiên đủ dùng, chọn mã thì
       * ô quay về 20, bị khoá, và màn báo "không đủ phiên".
       */
      setInputs((current) =>
        wantsSeries
          ? { ...current, ...fromPreset }
          : { ...current, ...defaultInputs(spec), ...fromPreset },
      );
      /*
       * Ô đang nhận số từ công thức khác (chuỗi FR-15, chế độ Nâng cao) KHÔNG đọc `inputs`: lượt dựng
       * sau `linkedValues` đè lên. Nên số thật của mã phải đi qua đường Ghi đè, y như người dùng gõ
       * vào ô ấy — nếu không thì nạp FPT vào P/E điền Giá FPT mà EPS vẫn là EPS mặc định của nguồn.
       */
      for (const [key, value] of Object.entries(fromPreset)) {
        if (linkedFields.has(key)) setOverride(spec.id, key, value);
      }
      const phienCuoi = preset.bars[preset.bars.length - 1]?.date;
      thongTinMaRef.current = {
        code: preset.code,
        name: preset.name,
        ...(phienCuoi === undefined ? {} : { priceDate: phienCuoi }),
        ...(preset.fundamentalsAsOf === undefined
          ? {}
          : { fundamentalsAsOf: preset.fundamentalsAsOf }),
      };
      setLoadedPreset(preset.code);
      setLoadedDraft(preset.isDraft);
    }
    /*
     * Ca không nạp được gì: không đụng ô nhập, không dựng dải "đã nạp" — nhưng VẪN ghi mã vào kho
     * phiên như một lượt nạp bình thường (phần dưới), để F5 hay cú đi bảng dữ liệu rồi quay lại
     * dựng lại đúng trạng thái này. Lý do cũ ("mở tiếp một công thức ăn số của mã thì nó vẫn tự
     * nạp") hết đúng từ 13/10/2026: mã không còn theo sang công thức khác — xem `formula-visit.ts`.
     */

    setStickyTicker(preset.code);

    /*
     * Ghi mã vào kho phiên để LƯỢT GẮN SAU của chính màn này (F5, quay lại từ bảng dữ liệu) nạp
     * lại mà không gọi mạng — xem docblock `active-ticker.ts`.
     *
     * Bỏ qua khi chính preset này vừa đọc RA từ kho: ghi lại y nguyên thứ vừa đọc chỉ tốn một
     * lượt tuần tự hoá cho mỗi trang mở, không thêm được gì.
     */
    if (!fromSession) {
      try {
        window.sessionStorage.setItem(
          ACTIVE_TICKER_KEY,
          serializeActiveTicker({ code: preset.code, preset }),
        );
      } catch {
        // sessionStorage bị chặn (chế độ riêng tư) — mã không sống qua F5, chỉ vậy thôi.
      }

      /*
       * Chuỗi đã thay tại chỗ thôi được cất: từ giây này chuỗi trên màn là 248 phiên của mã, nên
       * giữ bản ghi cũ lại là nó quay về đè lên ngay ở lần mở sau.
       *
       * CHỈ ở nhánh `!fromSession`. Lượt nạp lại từ kho phiên (lúc mở màn) không phải một hành
       * động của người dùng — xoá ở đó là xoá đúng thứ effect khôi phục ngay dưới sắp đọc lên.
       */
      workingSourceRef.current = null;
      setNguonChuoi(null);
      workingSeriesRef.current = null;
      try {
        window.sessionStorage.removeItem(WORKING_SERIES_KEY);
      } catch {
        // sessionStorage bị chặn — không có gì để xoá.
      }
    }
    // Nạp mẫu công ty thật thì thôi ở trạng thái "ví dụ minh hoạ" — xem loadIllustrativeExample().
    setMarketSeriesOverride(null);
    setExampleLoaded(false);

    /*
     * Chuỗi phiên của bộ mẫu đi thẳng vào ctx.
     *
     * Trước đợt này hàm này chỉ đặt các ô VÔ HƯỚNG, nên nạp FPT cho một công thức chuỗi (Sharpe,
     * RSI, sụt giảm từ đỉnh…) vẫn ra "chưa đủ phiên giá" — nút "Nạp mẫu" nhìn như không làm gì,
     * đúng 34 công thức. Bộ mẫu có sẵn 248 phiên OHLCV, chỉ là chưa ai chuyển sang.
     *
     * `DailyBar` có `close: number`, hẹp hơn `SeriesRow` (`close: number | null`), nên gán vào
     * được mà không mất mát. Không TỰ ghi đè bảng WF-05 đã lưu ở localStorage: nạp mẫu là thao
     * tác thử nhanh, bảng là dữ liệu người dùng chủ động quản ở /du-lieu/ — cùng lối với sheet
     * dán. Muốn đưa đúng chuỗi này vào bảng thì bấm nút "Áp dụng vào bảng dữ liệu" riêng
     * (`applyToDataTable()`) — một hành động rõ ràng, không phải tác dụng phụ của "Nạp mẫu".
     */
    setBars(
      preset.bars.map(({ date, open, high, low, close, volume }) => ({
        date,
        open,
        high,
        low,
        close,
        volume,
      })),
    );
    setSeriesCount(preset.bars.length);

    /*
     * XIRR đọc `ctx.cashflows`, không `ctx.series` — đúng cái bẫy "Nạp mẫu nhìn như không làm
     * gì" đã gặp ở 34 công thức chuỗi trước đây (xem chú thích trên), lặp lại lần nữa vì bộ mẫu
     * không có khái niệm "dòng tiền đầu tư có ngày" để khớp tên. Dựng một kịch bản 2 dòng, có
     * ý nghĩa thật chứ không phải số bịa: đầu tư 100 triệu ₫ ở phiên ĐẦU bộ mẫu, giá trị hiện
     * tại ở phiên CUỐI tính đúng theo tỉ lệ giá tăng/giảm thật của mã đó — XIRR ra suất sinh lợi
     * nếu mua giữ nguyên suốt giai đoạn 248 phiên. Chỉ set cho đúng công thức XIRR, không đụng
     * `cashflowRows` của công thức khác (biến đó công thức khác không đọc tới, nhưng gọn hơn).
     */
    if (spec.id === 'xirr') {
      const first = preset.bars[0];
      const last = preset.bars[preset.bars.length - 1];
      if (first !== undefined && last !== undefined && first.close > 0) {
        const investment = 100_000_000;
        const currentValue = Math.round((investment * (last.close / first.close)) / 1_000) * 1_000;
        setCashflowRows([
          { date: first.date, amount: -investment },
          { date: last.date, amount: currentValue },
        ]);
      }
    }
  }

  // Cập nhật sau MỖI lượt render, không có mảng phụ thuộc: `applyPreset` đọc `spec` và nhiều
  // setter, nên bản mới nhất luôn là bản đúng.
  useEffect(() => {
    applyPresetRef.current = applyPreset;
  });

  /*
   * ── Mã của lượt xem: nạp lại mã đang xem khi màn gắn lại GIỮA một lượt xem ──────────────────
   *
   * Từng là "mã dính theo lượt duyệt": nạp HPG ở P/E rồi mở P/B là HPG tự theo sang. Chủ dự án đảo
   * điều ấy ngày 13/10/2026 — *"vào lại hoặc search lại công thức đó thì lại đang lưu lại mã cũ"* —
   * nên effect này nay chỉ còn chạy thật ở hai ca: F5, và quay lại từ bảng dữ liệu hay bài hướng
   * dẫn. Vào lại từ màn khác, hoặc mở một công thức khác, thì cửa gác lượt xem (khai phía trên, xem
   * `formula-visit.ts`) đã xoá kho trước khi effect này đọc, và nó thấy `null`.
   *
   * KHÔNG gọi mạng: preset đã dựng sẵn và cất trong `sessionStorage` từ lượt tra đầu tiên, nên cả
   * lượt xem chỉ tốn đúng một lời gọi tới `dcs.finbox.vn` cho mỗi mã.
   *
   * Không im lặng: `stickyTicker` bật lên thì thanh dưới tiêu đề gọi tên mã ra kèm nút bỏ — cùng
   * ràng buộc mà mọi chỗ dùng số liệu đã cất trong sản phẩm này phải giữ (`price-cache-store.ts`).
   *
   * ⚠ Effect này phải đứng **DƯỚI** effect gán `applyPresetRef` ngay trên. Nó chạy đồng bộ (không
   * `await` như đường `?ma=`), nên đặt ở trên là gọi vào hàm rỗng lúc khởi tạo ref và mã lặng lẽ
   * không được nạp — đúng ba ca kiểm đã bắt được khi bản đầu gộp nó vào effect `?ma=`.
   *
   * Nhường đường cho cả hai tham số URL: `?ma=` là ý định người dùng vừa nói ra, `?luu=` là bộ số
   * họ đã tự chốt. Mã của lượt trước không được đè lên thứ nào trong hai thứ đó.
   */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if ((params.get('ma') ?? '').trim() !== '') return;
    if ((params.get('luu') ?? '').trim() !== '') return;

    try {
      const active = parseActiveTicker(window.sessionStorage.getItem(ACTIVE_TICKER_KEY));
      if (active !== null) {
        // Bảng dữ liệu vừa được nạp mẫu hoặc sửa bên `/du-lieu/` thì bảng thắng: mã cũ không còn
        // là nguồn của chuỗi trên màn, và đè nó lên là đúng lỗi "nạp rồi quay lại không có gì".
        const bang = bangDaDoi(spec.id, active.preset.bars);
        if (bang !== null) {
          window.sessionStorage.removeItem(ACTIVE_TICKER_KEY);
          setSeriesCount(bang.length);
        } else {
          applyPresetRef.current(active.preset, true);
        }
      }
    } catch {
      // sessionStorage bị chặn — màn chạy như trước đợt này, với bộ số mặc định.
    }
  }, [spec.id]);

  /*
   * ── Chuỗi đã thay tại chỗ: đưa lại lên màn sau cú rời màn ───────────────────────────────────
   *
   * Vế CHUỖI của lỗi đã vá cho ô nhập, xem `WORKING_SERIES_KEY`. Ba nguồn chuỗi, ba số phận khác
   * nhau trước đợt này: bảng WF-05 sống ở `localStorage` (effect đầu màn đọc lên), chuỗi của mã
   * sống nhờ preset trong kho phiên, còn chuỗi dán tại chỗ và chuỗi minh hoạ thì mất trắng —
   * người dùng bấm "Mở bảng dữ liệu →" rồi Back là công thức trở lại câu "chưa đủ phiên giá".
   *
   * ⚠ Effect này phải đứng **DƯỚI** effect nạp lại mã ngay trên, và thứ tự ấy là toàn bộ phần
   * khó: cả hai chạy đồng bộ lúc gắn, mà `applyPreset()` đặt `bars` bằng 248 phiên của mã. Đặt ở
   * trên thì chuỗi khôi phục xong bị mã đè lên ngay trong cùng một nhịp, và lỗi còn nguyên.
   *
   * Chỉ nhận bản ghi của ĐÚNG công thức này. Chuỗi minh hoạ của Beta đi kèm một chuỗi VN-Index
   * riêng để ra đúng 1,5 lần; đem nó sang màn RSI là bày số của công thức khác.
   */
  useEffect(() => {
    let record: WorkingSeries | null = null;
    try {
      record = parseWorkingSeries(window.sessionStorage.getItem(WORKING_SERIES_KEY));
    } catch {
      // sessionStorage bị chặn — không có gì để khôi phục, màn chạy như trước đợt này.
      return;
    }

    if (record === null || record.id !== spec.id) return;

    // Bảng dữ liệu đã khác chuỗi cất (nạp mẫu hoặc sửa số bên `/du-lieu/`) thì bảng thắng — xem
    // `bangDaDoi()`. Bản ghi cũ bỏ đi, nếu không nó đè lại bảng ở mọi lần mở sau.
    const bang = bangDaDoi(spec.id, record.rows);
    if (bang !== null) {
      try {
        window.sessionStorage.removeItem(WORKING_SERIES_KEY);
      } catch {
        // sessionStorage bị chặn — không có gì để xoá.
      }
      setSeriesCount(bang.length);
      return;
    }

    // Giữ cho nhánh `?ma=` bất đồng bộ đọc lại, vì `applyPreset()` sẽ xoá bản ghi trong kho.
    workingSeriesRef.current = record;
    applyWorkingSeries(record);
  }, [spec.id, applyWorkingSeries]);

  /*
   * ── Quay về từ bảng dữ liệu mà KHÔNG bấm "Sử dụng" (26/11/2026) ───────────────────────────────
   *
   * Chủ dự án: nạp mã ở màn chuỗi OHLC rồi quay lại công thức mà không bấm "Sử dụng", dữ liệu vẫn bị áp
   * vào công thức. Chuỗi của mã, của ô dán và của ví dụ đã có kho riêng nên `bangDaDoi()` chỉ cần từ chối
   * bảng; còn chuỗi vốn là chính bảng thì được cất ở `SERIES_BEFORE_KEY` lúc sang bảng, và đặt lại ở đây.
   * Bấm "Sử dụng" thì bảng thắng như cũ và bản cất bỏ đi.
   *
   * Hai dấu xoá SAU một nhịp (`setTimeout`) chứ không xoá ngay: chế độ dev chạy mọi effect hai lần liền
   * và lượt thứ hai phải còn thấy cả hai dấu, nếu không nó áp bảng, đúng thứ vừa tránh.
   */
  useEffect(() => {
    try {
      const dungBang = window.sessionStorage.getItem(SERIES_USE_KEY) === spec.id;
      const raw = window.sessionStorage.getItem(SERIES_BEFORE_KEY);
      if (raw !== null && !dungBang) {
        const cat = JSON.parse(raw) as { id?: unknown; series?: unknown };
        if (cat.id === spec.id && typeof cat.series === 'string') {
          const rows = parseStoredSeries(cat.series).rows;
          setBars(rows.length > 0 ? rows : null);
        }
      }
    } catch {
      // sessionStorage bị chặn hoặc bản cất hỏng — công thức giữ nguyên như lúc mở.
    }
    const timer = window.setTimeout(() => {
      try {
        window.sessionStorage.removeItem(SERIES_USE_KEY);
        window.sessionStorage.removeItem(SERIES_BEFORE_KEY);
      } catch {
        // Không có gì để xoá.
      }
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [spec.id]);

  /**
   * Tính thử trên dữ liệu thật của ví dụ — nạp cả chuỗi giá lẫn ô nhập đúng một lần.
   *
   * Hàm này thay `loadIllustrativeExample` (trước đây chỉ nạp chuỗi, bỏ qua `example.inputs`).
   * Hậu quả của việc bỏ qua: 7 công thức vẫn báo MISSING_SERIES (sessions mặc định 60 > FPT 57
   * phiên), 4 công thức ra số khác ví dụ thực tế vì ô lãi suất / beta / lợi suất chuẩn lệch.
   *
   * Rows lấy từ `example.dataset.rows` (ngày ISO, OHLCV đầy đủ) thay vì `example.bars`/`series`
   * bịa index, nhờ vậy trục thời gian biểu đồ hiện ngày thật. Fallback về `example.bars` / phiên
   * index khi công thức chưa khai `dataset` (ví dụ không có chuỗi giá thì không có nút này).
   *
   * `setInputs` gọi TRỰC TIẾP, không qua `setValue`, nên không dính cửa khoá `lockedNoteFor`.
   * `setPresetFill(null)` phải được gọi TRƯỚC để xoá cờ khoá trước khi ô nhập bị đặt giá trị.
   */
  function applyExample(): void {
    /*
     * Bảng 250 phiên của ví dụ nạp trễ từ 14/12/2026 (`chuoi-vi-du.ts`): đã có trong bộ nhớ thì nạp
     * ngay như trước; chưa có thì tải chunk rồi mới nạp. Thường đã có, vì rê chuột hay Tab tới nút là
     * `napTruocChuoiViDu` đã gọi trước. Tải lỗi (ngoại tuyến, chunk chưa từng tải) thì nút không làm
     * gì, thay vì nạp một chuỗi rỗng.
     */
    if (coChuoiViDu(spec.example) && !daNapChuoiViDu()) {
      void napChuoiViDu().then(apDungViDu, () => undefined);
      return;
    }
    apDungViDu();
  }

  function apDungViDu(): void {
    const { example } = spec;
    const rows: ReadonlyArray<SeriesRow> | undefined =
      (example.dataset?.rows as ReadonlyArray<SeriesRow> | undefined) ??
      example.bars ??
      example.series?.map((close, index) => ({
        date: String(index + 1),
        open: null,
        high: null,
        low: null,
        close,
        volume: null,
      }));
    if (rows === undefined || rows.length === 0) return;

    // Xoá khoá ô nhập trước khi đặt số của ví dụ — phải chạy trước setInputs.
    setLoadedPreset(null);
    setPresetFill(null);
    // Đặt ô nhập theo example.inputs (không qua setValue, không dính khoá).
    setInputs((current) => ({ ...current, ...defaultInputs(spec), ...example.inputs }));
    markUsed();
    editedRef.current = true;

    // Nạp chuỗi — cờ bật trước, effect ghi bám `bars` lo phần còn lại.
    workingSourceRef.current = 'example';
    setNguonChuoi('example');
    setBars(rows);
    setSeriesCount(rows.length);
    setMarketSeriesOverride(example.marketSeries ?? null);
    setExampleLoaded(true);
  }

  /**
   * Bàn giao cho bảng WF-05 khi người dùng bấm "Mở bảng dữ liệu →" — TÊN công thức cho nút quay
   * lại, cộng CHUỖI GIÁ và MÃ đang xem.
   *
   * ## Vì sao tự động thay vì một nút riêng
   *
   * Trước đợt này có nút "Áp dụng vào bảng dữ liệu" đứng cạnh, và bấm nó là điều kiện để bảng
   * thấy được thứ đang xem. Chủ dự án bỏ nút ấy: *"mặc định nếu click vào Mở bảng dữ liệu thì khi
   * chuyển sang sẽ lấy mã ticker đã thêm từ bên công thức"*. Đúng — hai nút cạnh nhau cho một
   * việc thì người dùng phải đoán cái nào đã chạy, mà lối duy nhất sang bảng chính là cái link
   * này, nên cú bấm ấy đã nói đủ ý định rồi.
   *
   * ## Đánh đổi, ghi ra vì nó có thật
   *
   * Bảng WF-05 là dữ liệu người dùng chủ động quản, và cú bàn giao này GHI ĐÈ nó. Ai đang có một
   * bảng gõ tay, mở một công thức, nạp mẫu, rồi bấm sang bảng thì bảng cũ mất. Trước đây cái nút
   * riêng chính là chỗ họ đồng ý; nay sự đồng ý nằm ở chính cú bấm "Mở bảng dữ liệu".
   *
   * Hai điều giữ cho nó không hoá thành mất mát âm thầm:
   *
   *   1. CHỈ ghi khi chuỗi trên màn đến TỪ MÀN NÀY. `bars !== null` KHÔNG đủ, và chỗ này đã trả
   *      giá một lần: effect lúc mở màn tự nạp `bars` từ chính bảng WF-05 (xem nó, ngay dưới
   *      `cashflowRows`). Nên mở một công thức ăn chuỗi rồi bấm thẳng sang bảng — không nạp gì cả
   *      — vẫn thoả `bars !== null`, và cú ghi sẽ đè bảng của người dùng bằng chính nó nhưng MẤT
   *      cái mã. Điều kiện đúng là "có nguồn từ màn này": mẫu đã nạp, mã đang dính, hoặc chuỗi
   *      dán/minh hoạ đang hiển thị.
   *   2. Mã và chuỗi đi CÙNG NHAU, không bao giờ tách. Ghi mỗi mã lên bộ dòng cũ là dán nhãn "HPG"
   *      lên chuỗi của mã khác — đúng loại "số sai mà trông có lý" mà FR-06 tồn tại để chặn.
   *
   * Mã lấy `stickyTicker` TRƯỚC `loadedPreset`: mã dính theo cả lượt xem, còn `loadedPreset` về
   * `null` mỗi khi người dùng xem chuỗi minh hoạ — mà việc ấy không có nghĩa họ thôi theo dõi mã.
   * Không có mã nào thì để trống, đúng quy ước `StoredSeries.code` rỗng = "bảng tự nhập".
   */
  function handOverToDataTable(): void {
    const record = formulaOriginToStore(spec.id, pick(spec.name));
    const tuManNay =
      loadedPreset !== null || stickyTicker !== null || workingSourceRef.current !== null;

    try {
      if (record !== null) {
        window.sessionStorage.setItem(FORMULA_ORIGIN_KEY, JSON.stringify(record));
      }

      if (bars !== null && tuManNay) {
        /*
         * Chuỗi người dùng TỰ DÁN không thuộc về mã nào. Lấy `stickyTicker` cho nó là dán
         * nhãn "HPG" lên số của người khác — đúng cái điều 2 ngay trên vừa cấm.
         */
        const code =
          workingSourceRef.current === 'paste'
            ? ''
            : workingSourceRef.current === 'example'
              ? (spec.example.dataset?.ticker ?? '')
              : (stickyTicker ?? loadedPreset ?? '');
        window.localStorage.setItem(PRICE_SERIES_KEY, serializeStoredSeries({ code, rows: bars }));
      } else if (!tuManNay) {
        /*
         * Chuỗi trên màn là chính bảng (nạp lúc mở màn), nên không có kho nào khác giữ nó. Cất lại để
         * quay về mà không bấm "Sử dụng" thì công thức giữ đúng chuỗi này, không lấy bảng vừa đổi.
         */
        window.sessionStorage.setItem(
          SERIES_BEFORE_KEY,
          JSON.stringify({
            id: spec.id,
            series: serializeStoredSeries({ code: '', rows: bars ?? [] }),
          }),
        );
      }
    } catch {
      // Kho bị chặn (chế độ riêng tư) — mất phần bàn giao, không mất đường đi.
    }
  }

  /**
   * Mở sheet "Lưu vào danh mục".
   *
   * Đọc kho ngay tại đây — không phải lúc gắn màn — vì sheet cần danh sách tên đang có để né
   * trùng, mà 111 trang chi tiết thì không việc gì phải chạm localStorage cho một kho mà hầu hết
   * lượt mở trang không dùng tới.
   */
  /**
   * Đã nạp mã ('Nạp mẫu') hoặc đã dùng dữ liệu mẫu chưa (25/11/2026). Chủ dự án: *'chỉ cần sử dụng 1
   * trong 2 tính năng này là đủ điều kiện để lưu (nếu người dùng thay đổi số liệu bên trong thì vẫn cho
   * lưu và lưu cả chỗ thay đổi dữ liệu đó)'*. Nên khi cờ này bật, kết quả đang lỗi (`_ _`) KHÔNG khoá nút
   * Lưu: bản lưu cất `resultValue: null`, Danh mục in `_ _`, mở lại là đúng bộ số để sửa tiếp. Chuỗi tự
   * dán (`paste`) không tính: đó không phải một trong hai tính năng ấy.
   */
  /*
   * XIRR (07/12/2026): công thức này không có ô nhập nào, số liệu là bảng dòng tiền, và bảng mới mở ra
   * chỉ có hai dòng trống nên kết quả luôn là `_ _` cho tới khi đủ dòng hợp lệ, nút Lưu khoá mà không
   * một lời (câu `save.errNoResult` đã bỏ 21/10). Một bảng người dùng đã tự điền dở dang là "số liệu
   * bên trong do người dùng thay đổi" của chính câu chủ dự án trích trên, nên cũng cho lưu để sửa tiếp.
   */
  const daNhapBangDongTien =
    spec.id === 'xirr' && cashflowRows.some((row) => row.date !== '' || row.amount !== null);
  const daDungMau =
    loadedPreset !== null ||
    stickyTicker !== null ||
    exampleLoaded ||
    nguonChuoi === 'example' ||
    daNhapBangDongTien;
  /*
   * Một luật lưu cho cả nút ngoài màn lẫn nút trong tấm Lưu (10/12/2026, lỗi tester dòng 179 sheet Issue
   * Faculator: XIRR bảng trống, nút "Lưu vào danh mục" vẫn bấm được rồi tấm mở ra với nút Lưu khoá). Có
   * kết quả, hoặc đã nạp mã / dùng dữ liệu mẫu / tự điền bảng dòng tiền (`daDungMau`), thì lưu được; còn
   * lại nút ngoài khoá luôn, lý do đã nằm ở thẻ Kết quả. Kho đầy KHÔNG khoá ở đây: tấm Lưu báo câu đó.
   */
  const luuDuoc = output.value !== null || daDungMau;

  function openSaveSheet(): void {
    try {
      setSavedCalcs(parseSavedCalcs(window.localStorage.getItem(SAVED_CALCS_KEY)));
    } catch {
      // localStorage bị chặn — coi như kho rỗng. Lúc bấm Lưu, `saveCalc()` sẽ báo không ghi được.
      setSavedCalcs([]);
    }
    setSaveStamp(Date.now());
    openSheet('save');
  }

  /**
   * Ghi một phép tính vào kho. Trả `false` khi trình duyệt chặn localStorage hoặc đã hết chỗ —
   * sheet nói ra, không nuốt lỗi rồi đóng lại như đã lưu xong.
   *
   * Đọc lại kho ngay trước khi ghi thay vì tin vào `savedCalcs` trong state: giữa lúc mở sheet
   * và lúc bấm Lưu, người dùng có thể đã xoá một mục ở tab Danh mục đang mở trong thẻ khác.
   *
   * ── Ghi xong thì chuyển thẳng sang Danh mục ─────────────────────────────────────────────────
   *
   * Chủ dự án báo (15/09/2026): *"vừa tạo một công thức và lưu lại thì không thấy chuyển sang phần
   * Danh mục"*. Trước đó sheet chỉ đổi sang câu "Đã lưu" kèm một link — và link ấy trỏ vào tab
   * "Công thức" đã bỏ từ 14/09, nên bấm vào cũng không thấy phép tính vừa lưu ở đâu.
   *
   * Điều hướng CHỈ SAU KHI `setItem` đã chạy xong mà không ném: đi trước là màn Danh mục đọc kho
   * lúc mục mới chưa nằm trên đĩa. Trả `true` về cho sheet vẫn cần — sheet kịp đổi sang câu "Đã
   * lưu" trong nhịp chuyển trang, thay vì đứng yên như chưa bấm gì.
   *
   * Không đi khi ghi hỏng: người dùng phải ở lại thấy câu lỗi của sheet, không thì họ sang Danh mục
   * tìm một mục không tồn tại.
   */
  function saveCalc(name: string): boolean {
    try {
      const current = parseSavedCalcs(window.localStorage.getItem(SAVED_CALCS_KEY));
      const next = addSavedCalc(current, {
        id: savedCalcId(spec.id, saveStamp),
        formulaId: spec.id,
        name,
        ...(loadedPreset === null ? {} : { code: loadedPreset }),
        inputs: effectiveInputs,
        resultValue: output.value,
        resultUnit: output.unit,
        savedAt: saveStamp,
        needsSeries: wantsSeries,
        ...(bars === null ? {} : { seriesCount: bars.length }),
        // XIRR giữ số trong bảng dòng tiền, không trong `inputs`. Cất NGUYÊN bảng người dùng đang thấy,
        // kể cả dòng gõ dở, bỏ mỗi dòng trống hẳn — xem `SavedCalc.cashflows`.
        ...(spec.id === 'xirr'
          ? {
              cashflows: cashflowRows.filter(
                (row) => row.date.trim() !== '' || row.amount !== null,
              ),
            }
          : {}),
        // Công thức chuỗi: cất đúng chuỗi đã sinh ra kết quả — xem `SavedCalc.series`.
        ...(wantsSeries && bars !== null && bars.length > 0
          ? { series: { rows: bars, marketSeries: marketSeriesOverride, source: nguonChuoi } }
          : {}),
      });

      window.localStorage.setItem(SAVED_CALCS_KEY, serializeSavedCalcs(next));
      setSavedCalcs(next);
    } catch {
      return false;
    }

    // Đã nằm trên đĩa; giờ xin trình duyệt đừng dọn kho — xem `persistent-storage.ts`.
    requestPersistentStorage();
    /*
     * Danh mục mở ra vì NÚT LƯU đưa tới, không vì người dùng chọn rời công thức: nó không được thành màn
     * gốc chỉ vì đã mở. Bấm Back về lại công thức thì nút "‹" vẫn là "Danh sách công thức" và về đúng thẻ
     * đã bấm (21/10/2026, docblock `ORIGIN_HOLD_KEY`). Chạm vào Danh mục là nó thành màn gốc như thường.
     */
    holdOriginThrough(savedCalcsPath());
    router.push(savedCalcsPath());
    return true;
  }

  /**
   * Đưa cả màn về trạng thái sạch: xoá mã đang theo dõi, trả mọi ô nhập về bộ mặc định của công
   * thức, và xoá bản nháp.
   *
   * HAI nơi gọi, cùng một ý "bộ số đang có trên màn không còn được muốn nữa":
   * nút "Bỏ mã" ở thanh mã, và nút "Thoát" ở cuối màn.
   *
   * Phải làm ĐỦ ba việc. Chỉ xoá kho phiên thì màn vẫn còn nguyên số của mã vừa bỏ, và người dùng
   * đang nhìn một bộ số họ vừa nói là không muốn nữa; chỉ xoá ô thì mã quay lại ngay ở công thức
   * kế; còn để bản nháp lại thì đúng bộ số vừa bị bỏ sẽ quay về ở lần mở sau.
   */
  function resetAll(): void {
    workingSourceRef.current = null;
    setNguonChuoi(null);
    workingSeriesRef.current = null;

    /*
     * Ba kho (mã, chuỗi đã thay tại chỗ, bản nháp) xoá ở `clearVisitStores()` cuối khối này, dùng
     * chung với cửa gác lượt xem. Chuỗi phải đi cùng mã: một chuỗi quay lại ở lần mở sau thì màn
     * hình cãi lại đúng thao tác người dùng vừa làm.
     *
     * Xoá luôn bản nháp, và đây là phần BẮT BUỘC chứ không phải dọn dẹp cho gọn.
     *
     * Hàm này đưa mọi ô về mặc định vì người dùng vừa nói rõ họ không muốn bộ số ấy nữa. Để bản
     * nháp lại thì đúng bộ số vừa bị bỏ sẽ quay về ngay lần mở kế tiếp — màn hình cãi lại thao
     * tác người dùng vừa làm, đúng cùng loại lỗi mà cả gói này sinh ra để chữa.
     *
     * Cũng phải hạ `editedRef`: không hạ thì effect ghi chạy ngay sau `setInputs(defaultInputs)`
     * và cất lại một bản nháp mới toanh chứa đúng bộ mặc định — vô hại về con số, nhưng nó chiếm
     * một suất trong `MAX_DRAFTS` cho một thứ không mang tin gì.
     */
    editedRef.current = false;
    draftRef.current = null;
    /*
     * Và xoá cả khoản ĐANG NỢ. Từ 21/09/2026 lần ghi được gom lại sau 300 ms, nên nếu không xoá ở
     * đây thì lần ghi treo ấy dựng lại đúng bản nháp vừa xoá — bộ số bị bỏ quay về ở lần mở sau,
     * đúng cái lỗi mà đoạn này sinh ra để chữa.
     */
    pendingDraftRef.current = null;
    clearVisitStores(spec.id);

    setStickyTicker(null);
    setLoadedPreset(null);
    setPresetFill(null);
    setInputs(defaultInputs(spec));
    setBars(null);
    setSeriesCount(null);
    setMarketSeriesOverride(null);
    setExampleLoaded(false);
  }

  /**
   * Nút "Thoát" ở cuối màn: bỏ mọi thay đổi trên màn rồi quay về màn trước đó.
   *
   * Tên hàm giữ nguyên là `cancelAndLeave` dù nhãn nút rút còn một chữ (24/09/2026): nó nói
   * hàm LÀM gì, còn nhãn nói người dùng ĐỌC gì. Việc nó làm không đổi — vẫn huỷ rồi mới rời.
   *
   * Đi qua ĐÚNG đường mà nút "‹ Quay lại" đầu màn đi (`useBackTarget()`), kể cả cờ cuộn-về-chỗ-cũ
   * — không thì cùng một hành động "rời màn này" lại đưa người dùng tới hai chỗ khác nhau tuỳ họ
   * bấm nút nào.
   *
   * Là `<button>` chứ không phải link thật, khác hẳn `BackLink` — có lý do. `BackLink` phải là
   * `<a>` vì nó là đường ra DUY NHẤT và phải chạy được cả khi JavaScript chưa tải xong (trang chi
   * tiết được Google lập chỉ mục, vào thẳng từ ngoài là đường vào thường xuyên). Nút này thì việc
   * chính của nó — xoá bộ số và bản nháp — vốn đã cần JavaScript mới làm được, nên một `<a>` ở
   * đây chỉ là cái vỏ hứa suông: không có JS thì bấm vào là rời màn mà KHÔNG huỷ gì cả.
   *
   * Thứ tự bắt buộc: dọn sạch TRƯỚC, điều hướng SAU. `resetAll()` ghi thẳng vào localStorage
   * trong cùng nhịp sự kiện nên xong hẳn trước khi rời màn; đảo lại thì component tháo đi giữa
   * chừng và bản nháp còn nguyên.
   */
  function cancelAndLeave(): void {
    resetAll();
    back.markReturning();
    router.push(back.href);
  }

  /**
   * Mở sheet chọn mã toàn thị trường.
   *
   * Mọi lối vào cùng gọi hàm này — nút "Nạp mẫu", chip mã, nút "Đổi mã" của dải `no-data` — nên
   * chúng không thể lệch nhau ở phần dựng sheet (`pickerMounted` là ranh giới `next/dynamic`,
   * quên bật là sheet không bao giờ hiện).
   *
   * Nút "Nạp mẫu" mở THẲNG sheet này từ 09/11/2026. Trước đó nó mở `PresetSheet` (bốn mã mẫu
   * FPT/HPG/VNM/MWG của `samples.ts`, chuỗi 248 phiên tự dựng), và sheet chọn mã chỉ là lối rẽ
   * "Tìm mã khác trong toàn thị trường →" ở cuối sheet ấy. Chủ dự án: _"đang thừa popup đầu tiên
   * quá … khi bấm vào Nạp Mẫu thì bật popup 'Chọn mã cổ phiếu' lên luôn"_, và chọn BỎ HẲN bốn mã
   * mẫu ở màn này khi được hỏi. Cái giá, đã nói trước với chủ dự án: Finbox chỉ có 10 phiên giá
   * (`tendays`), nên 35 công thức chuỗi giá nạp mã sẽ báo thiếu phiên (biểu đồ đủ dài thì dùng
   * "Xem ví dụ minh hoạ"), XIRR nạp mã chỉ tính trên khoảng hai tuần, và mất mạng thì không nạp
   * được. Màn `/du-lieu/` vẫn giữ `PresetSheet`: ở đó không có sheet thứ hai để gộp.
   */
  function openTickerPicker(): void {
    setPickerMounted(true);
    setPickerOpen(true);
  }

  /** Thoát sheet chọn mã mà KHÔNG chọn mã nào: không còn sheet mẫu nào để lùi về. */
  function closeTickerPicker(): void {
    setPickerOpen(false);
  }

  /**
   * Đổi sang mã khác từ sheet chọn mã.
   *
   * Đi qua đúng đường của `?ma=` — `loadLivePreset` nằm sau ranh giới `await import()`, nên phần
   * gọi mạng vẫn không nằm trong gói của 111 trang chi tiết.
   *
   * ── Chống đua: lượt cũ không được đè lên lượt mới ────────────────────────────────────────
   *
   * Sheet đóng ngay khi bấm, nên người dùng chọn A rồi mở lại chọn B trong vài giây là chuyện
   * thường. Hai lượt gọi mạng chạy song song và **không có gì bảo đảm A về trước B**: nếu A về sau,
   * nó `applyPreset(A)` đè lên số của B, hoặc `setLiveTicker(null)` xoá mất dải "đang tải" của B.
   * Người dùng thấy màn hình đổi sang mã mình vừa bỏ chọn.
   *
   * `pickRunId` là số thứ tự lượt: mỗi lần bấm tăng một, và lượt nào về mà số của nó không còn là
   * số hiện tại thì im lặng bỏ kết quả. Cùng khuôn `runId` mà `use-ticker-list.ts` đang dùng.
   * `AbortController` thì huỷ hẳn phần mạng của lượt cũ để khỏi tốn băng thông.
   */
  function pickTicker(code: string): void {
    const wanted = code.trim().toUpperCase();
    if (!isTickerCode(wanted)) return;

    setPickerOpen(false);
    setLiveTicker({ code: wanted, status: 'loading' });

    pickAbort.current?.abort();
    const controller = new AbortController();
    pickAbort.current = controller;
    const runId = ++pickRunId.current;

    void (async () => {
      const { loadLivePreset } = await import('@/application/live-preset-loader');
      const result = await loadLivePreset(wanted, asOf, controller.signal);

      if (runId !== pickRunId.current || result.status === 'cancelled') return;

      if (result.status !== 'ok') {
        setLiveTicker({ code: wanted, status: result.status });
        return;
      }

      applyPresetRef.current(result.preset);
      setLiveTicker(null);
    })();
  }

  /**
   * Cuộn xuống khối "Ví dụ thực tế" ở cuối trang (mọi công thức đều có, không riêng nhóm chuỗi
   * giá) — lối cho người vừa vào màn, chưa hiểu công thức và cũng chưa có số liệu riêng, khỏi
   * phải tự đoán cuộn xuống đâu. Khối đó đã bày sẵn một bộ số minh hoạ đầy đủ, gõ được, kèm nút
   * quay về số gốc — không có gì mới để dựng, chỉ là đưa lối vào nó lên gần tầm mắt hơn.
   *
   * Cùng kỹ thuật cuộn với nút "Về số của ví dụ" trong `ExampleBlock` (kiểm `matchMedia` trước khi
   * gọi vì jsdom không cài đặt nó — xem docblock ở đó), chỉ đổi chiều: từ đầu trang xuống cuối.
   */
  function scrollToExample(): void {
    const target = document.getElementById('khoi-vi-du');
    if (target === null || typeof target.scrollIntoView !== 'function') return;
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  /*
   * ── Khối gộp "Số liệu + Kết quả" ở khổ PC (01/10/2026) ──────────────────────────────────────
   *
   * Chủ dự án đưa bốn ảnh thiết kế: con số kết quả và hàng ô nhập về chung MỘT thẻ ở đầu trang,
   * Giải thích đẩy lên ngay dưới. **Chỉ màn web** — khổ điện thoại giữ nguyên từng pixel, nên mọi
   * luật hình nằm trong `@media (min-width: 1280px)` chứ không ở React. Thứ React quyết chỉ là
   * CÂY DOM: khối Kết quả nằm trong thẻ gộp hay nằm ở cột phải như cũ.
   *
   * Một cây DOM cho cả hai khổ, không dựng hai cây — trình đọc màn hình sẽ đọc mọi con số hai lần
   * và `getByText` báo "multiple elements" (cùng luật đã ghi cho bảng Danh mục ở CLAUDE.md).
   *
   * Danh sách công thức dùng khuôn mới là `hasMergedCard()` ở `@/ui/screens` — viết tay, đợt đầu ba
   * công thức mẫu. Công thức ngoài danh sách đi nhánh dưới, không đổi một nút DOM nào.
   */
  const merged = hasMergedCard(spec.id);

  /*
   * Khối "SỐ LIỆU" rỗng hoàn toàn thì KHÔNG dựng — một cái hộp chỉ có tiêu đề trông như chỗ hỏng
   * (06/10/2026).
   *
   * Đúng một công thức rơi vào đây: `xirr`. Nó khai `variables: []` vì số liệu vào bằng bảng dòng
   * tiền ở thân riêng, không qua bảng biến. Trước 06/10/2026 nó có một ô nhập giả — thanh trượt
   * "Suất sinh lợi khởi điểm" — nên khối không bao giờ rỗng; bỏ ô ấy đi (nó không đổi được kết
   * quả, xem `src/core/formulas/returns.ts`) là lộ ra cái hộp trống.
   *
   * Điều kiện liệt kê ĐỦ mọi thứ khối ấy có thể chứa, chứ không chỉ hỏi số ô nhập: thiếu một vế là
   * giấu mất nút "Dán chuỗi giá", bảng hằng số hay khối Kết quả của khuôn gộp. `spec.variables`
   * chứ không phải `shown`: công thức chỉ có ô Nâng cao thì ở chế độ Cơ bản `shown` rỗng nhưng
   * khối vẫn phải hiện dòng "N ô ẩn ở chế độ Cơ bản".
   */
  /*
   * Bảng hằng số — phụ lục duy nhất còn lại ở cuối khối Số liệu. Tra một lần rồi dùng ở ba chỗ:
   * điều kiện "khối Số liệu rỗng" ngay dưới, chỗ dựng khối, và chính khối ấy. Trước 06/10/2026 nó
   * được gọi hai lần với cùng bộ tham số — thứ chỉ không sai vì đó là hàm thuần.
   */
  const hangSoDung = useMemo(() => constantsUsedBy(spec, ctx), [spec, ctx]);

  const khoiSoLieuTrong =
    spec.variables.length === 0 &&
    !merged &&
    !wantsSeries &&
    !hasConfigBlock(spec.id) &&
    hangSoDung.length === 0;

  /*
   * Dòng `92.000 ÷ 6.050 = 15,21` dưới đáy thẻ gộp — VẼ THÀNH HÌNH từ 05/10/2026.
   *
   * Trước đó nó in ra chữ một dòng, và trên `tra-gop-nien-kim` chữ ấy đọc ra thế này:
   *
   *   800.000.000 × 9,5 ÷ 100 ÷ 12 × (1 + 9,5 ÷ 100 ÷ 12)^(20 × 12) ÷ ((1 + 9,5 ÷ 100 ÷ 12)^(20 × 12) − 1)
   *
   * Chủ dự án chụp màn: *"đang hiển thị quá loạn khiến tôi là người code cũng khó hiểu"*, rồi chốt
   * luật — *"bên trên công thức đang biểu thị như nào thì ở chỗ này cũng cần hiển thị như vậy và
   * chỉ là thay số liệu vào thôi"*. Đây là lần THỨ BA cùng một lỗi bị chụp màn: dòng "Áp vào công
   * thức" của bài tập và của khối Ví dụ đã đổi sang vẽ ngày 29/09/2026, bằng chính `CongThucDien`
   * dùng lại ở đây.
   *
   * Hai nửa, và chúng cố ý đi hai đường khác nhau:
   *
   *   · VẾ TRÁI là cây dựng sẵn lúc build (`thaySoCay`) rồi đặt số đang gõ vào lá. Không tính gì.
   *   · VẾ PHẢI lấy THẲNG từ `output` — không tự nhân chia lại, nếu không màn có hai chỗ cùng tính
   *     một con số và chúng sẽ lệch nhau ở lần sửa thứ hai.
   *
   * Thiếu mẫu, thiếu số hay kết quả đang lỗi thì bỏ hẳn dòng, không in một vế cụt.
   */
  /*
   * Số đặt vào hình gồm HAI nguồn (13/10/2026): ô người dùng gõ, và hằng số thị trường của biểu phí
   * đang chọn. Nguồn thứ hai là thứ cho 13 công thức phí, thuế và phái sinh có dải này — trước đó
   * chúng bị cấm khai mẫu, vì mẫu chỉ với tới được ô nhập và cách duy nhất để có mức phí là chép
   * thẳng con số vào mẫu (lỗi thật ngày 01/10/2026, xem docblock `FormulaSpec.substitution`).
   *
   * `substitutionConstants` tra qua đúng `ctx` mà `calc` nhận, nên đổi biểu phí ở Cài đặt là dải và
   * con số kết quả đổi cùng một lượt dựng. Khoá hằng số có dấu chấm còn khoá ô nhập thì không, nên
   * hai bảng trộn vào nhau không đè được lên nhau.
   *
   * Nguồn THỨ BA (16/10/2026): `extras` của chính kết quả đang in, dưới khoá `{@ten}` — lợi suất bình
   * quân một phiên của chuỗi giá, nghiệm IRR dò ra. Chủ dự án đòi MỌI công thức có dải này, mà 35
   * công thức ăn chuỗi giá có ký hiệu tính từ hàng trăm giá đóng cửa chứ không từ ô nào.
   *
   * Và dải có mặt ở MỌI khuôn màn, không chỉ thẻ gộp: ngoài thẻ gộp nó đứng ngay dưới thẻ Kết quả.
   *
   * `output.value` đi vào để ĐỐI CHIẾU: `datSoThaySo` tăng chữ số lẻ tới khi bấm lại các số in ra
   * đúng bằng con số sau dấu "=", không được thì trả `null` và màn không in dòng nào — một dòng thay
   * số sai là một lời hứa sai với người đang cầm máy tính bấm lại.
   */
  const dongThaySo = useMemo(
    () =>
      thaySoCay !== undefined && output.value !== null
        ? datSoThaySo(
            thaySoCay,
            {
              ...effectiveInputs,
              ...substitutionConstants(spec, ctx),
              ...giaTriKetQua(output.extras),
            },
            output.value,
          )
        : null,
    [thaySoCay, effectiveInputs, spec, ctx, output],
  );
  /*
   * `formatNumber` KHÔNG tham số, đúng như `ResultBlock` gọi nó — tức cùng số chữ số lẻ. Để mặc
   * định khác nhau thì dải đáy ghi `= 15,2066` ngay dưới con số lớn ghi `15,21`, và người đọc có
   * hai con số cho cùng một phép tính.
   */
  const vePhaiThaySo =
    dongThaySo === null
      ? null
      : dongThaySo.tiLe === true
        ? /*
           * Dải ra TỶ LỆ như hình (sheet 201): "= 0,1487 = 14,87 %". Tỷ lệ dời dấu phẩy từ chính chuỗi
           * Kết quả, nên hai số không bao giờ lệch nhau một chữ số.
           */
          `= ${chuTiLe(formatNumber(dongThaySo.vePhai))} = ${formatNumber(dongThaySo.vePhai)} %`
        : `${dongThaySo.dau} ${formatNumber(dongThaySo.vePhai)}`;
  /*
   * `role="math"` + `aria-label`: cây vẽ bằng `<span>` xếp tầng, nên trình đọc màn hình đọc nó thành
   * một dãy số rời — mất phép chia, mất dấu căn. Nhãn là chính dòng chữ cũ, tức thứ người dùng bàn
   * phím vẫn nghe được y như trước. Cùng khuôn `LoiGiai` đã dựng.
   *
   * Dòng thay số KHÔNG hiện ở khổ hẹp. Việc ẩn do CSS lo (`display: none` dưới 1280), không do
   * React: một điều kiện ở React sẽ cần biết bề ngang màn, mà lượt dựng đầu tiên phải khớp HTML
   * dựng sẵn lúc build.
   */
  const khoiThaySo =
    dongThaySo !== null && vePhaiThaySo !== null ? (
      <p className={styles.substitution}>
        <span
          className={styles.substitutionHinh}
          role="math"
          aria-label={`${chuCuaCay(dongThaySo.cay)} ${vePhaiThaySo}`}
        >
          <CongThucDien cay={dongThaySo.cay} oNhap={() => null} />
        </span>
        <span className={styles.substitutionRa}>{vePhaiThaySo}</span>
      </p>
    ) : null;

  /*
   * ── Bảng hằng số, và ở khuôn gộp nó RỜI khỏi cột phải (06/10/2026) ──────────────────────────
   *
   * Dựng MỘT lần cho hai chỗ đặt, cùng lý do như khối Kết quả ngay dưới.
   *
   * Chủ dự án chụp màn `rut-truoc-han` rồi `gia-hoa-von`, hai lượt cách nhau một giờ, cùng một
   * câu: *"không gian bên trái đang thừa thãi rất nhiều"*, *"tại sao vẫn còn những phần mà để thừa
   * không gian như này"*. Khối Kết quả bên trái chỉ cao ~100px, còn phụ lục đứng trong cột phải và
   * đẩy thẻ cao thêm 260–300px, nên nửa trái của dải ấy trống trơn.
   *
   * Nên nó trải hết bề ngang thẻ, thành một hàng lưới riêng dưới cả hai nửa — đúng chỗ dòng thay
   * số đã đứng, và đúng mạch: các ô ở trên → mức đang áp → phép thay số → con số bên trái.
   * `compact` là vế thứ hai, và cần cả hai: nó chia bề ngang mới thành hai cột. Chỉ trải rộng mà
   * không chia thì chỗ trống đổi chỗ chứ không mất — đó đúng là bản đầu tiên bị trả lại.
   *
   * Đo trên cả 65 công thức dùng khuôn gộp: 13 công thức có bảng hằng số, và KHÔNG công thức nào
   * cần chuỗi giá hay có khối cấu hình. Nghĩa là cột phải của thẻ gộp chỉ còn đúng tiêu đề và hàng
   * ô nhập — không còn thứ gì khác có thể kéo nó dài ra.
   *
   * `null` khi công thức không tra hằng số nào, nên 98 trong 111 trang không thêm một nút DOM nào,
   * kể cả bọc `.cuoiSoLieu`.
   */
  const hangSoBlock =
    hangSoDung.length === 0 ? null : <MemoConstantsNote constants={hangSoDung} compact={merged} />;

  /*
   * Khối Kết quả dựng một lần rồi đặt vào một trong hai chỗ — xem `merged` ngay trên. Dựng tại chỗ
   * ở cả hai nhánh thì hai bản sẽ trôi khỏi nhau ngay lần sửa sau.
   */
  const ketQuaBlock = (
    <section className={styles.result} aria-labelledby="khoi-ket-qua">
      <h2 className="visually-hidden" id="khoi-ket-qua">
        {t('result.heading')}
      </h2>

      {/* Thân riêng nào đã bày ra chính con số này thì bỏ khối chung, không hiện hai lần. */}
      {!ownsResult(spec.id) && (
        <ResultBlock
          output={output}
          /*
            Không còn truyền `interpretation` từ 01/10/2026 — chủ dự án chỉ ảnh chụp đúng khối
            này ở thẻ gộp (số lớn, cạnh các ô nhập, kèm nguyên đoạn "Cách đọc kết quả" ngay dưới)
            và gọi đó là chữ thừa. Câu `explanation.howToRead` trở lại khối Giải thích — xem
            `showHowToRead` ở `ExplanationAccordion` phía dưới, nay không còn bị tắt.
          */
          /*
            Trong thẻ gộp, dòng nhãn nhỏ trên con số gọi TÊN CÔNG THỨC thay vì chữ "KẾT QUẢ" chung
            — đúng bản thiết kế, và cũng là thứ `con-so-tren-man-phai-co-ten` đã chốt: cạnh một con
            số là tên CỦA con số ấy. Ngoài thẻ gộp thì giữ nguyên "KẾT QUẢ".
          */
          {...(merged ? { eyebrow: pick(spec.name), variant: 'flat' as const } : {})}
        />
      )}

      {/*
        Dòng thay số ngoài thẻ gộp (16/10/2026): ngay dưới con số mà nó tính ra. Thẻ gộp đặt dòng
        này ở đáy thẻ (xem chỗ dựng thẻ gộp); thân riêng tự in kết quả thì tự đặt dòng sau con số
        của nó, qua prop `thaySo` của `DetailBody`.
      */}
      {!merged && !ownsResult(spec.id) && khoiThaySo}

      {/*
        Dòng đếm ô dưới con số ("2 ô · 2 ô lấy theo mã") đã BỎ 01/10/2026 — cùng ảnh chụp và cùng
        yêu cầu đã bỏ câu "Cách đọc kết quả" ở đúng chỗ này. Tombstone `tile.count`/
        `tile.countTicker` ở `vi.ts`.
      */}

      {/* Khối kết quả riêng của WF-08 và WF-14, nạp trễ theo id công thức. */}
      {hasCustomBody(spec.id) && (
        <DetailBody
          id={spec.id}
          inputs={inputs}
          ctx={ctx}
          output={output}
          cashflowRows={cashflowRows}
          onCashflowRowsChange={setCashflowRows}
          {...(ownsResult(spec.id) && khoiThaySo !== null ? { thaySo: khoiThaySo } : {})}
        />
      )}
    </section>
  );

  return (
    <div className={styles.detail}>
      {/* ── 1. Đầu màn: tên, nhóm, ba nút hành động ───────────────────────── */}
      <header className={styles.head}>
        {/*
          KHÔNG còn `<BackLink>` ở đây — đường ra chuyển hẳn lên thanh trên (`HeaderIdentity`),
          chủ dự án chốt: *"bên dưới thì bỏ … đi và đẩy tiêu đề công thức lên cho dễ nhận biết"*.

          Được hai thứ cùng lúc. Tên công thức lên thẳng dòng đầu của thân màn, tức thứ trả lời
          "đây là công thức gì" không còn bị một hàng điều hướng đẩy xuống. Và đường ra chuyển vào
          hàng DÍNH trên, nên cuộn xuống giữa màn vẫn với tới được — trước đây nó cuộn đi mất.
        */}
        <div className={styles.titleRow}>
          {/*
            Tiêu đề và huy hiệu cấp độ nằm trong CÙNG một dòng chảy inline, không phải hai ô flex.

            Chủ dự án báo: ở khổ hẹp, tên công thức dài xuống hai dòng thì huy hiệu "Nâng cao" rơi
            hẳn xuống một hàng riêng bên dưới. Đó là hệ quả tất yếu của flex — hai ô cạnh nhau, hết
            chỗ thì ô sau xuống dòng NGUYÊN KHỐI, nó không biết chen vào chỗ trống còn lại ở cuối
            dòng cuối của ô trước.

            Bọc chúng vào một khối thường rồi cho `<h1>` thành `display: inline` thì huy hiệu chảy
            tiếp ngay sau chữ cuối, đúng như một từ nữa của câu — có chỗ thì nằm cùng dòng, không
            thì tự xuống, nhưng luôn bám sát tiêu đề.

            Huy hiệu vẫn NGOÀI `<h1>`: nó là siêu dữ liệu về công thức, không phải một phần của
            tên. Nhét vào trong thì tên khả truy cập của tiêu đề thành "CAPM — chi phí vốn chủ sở
            hữu Nâng cao", và trình đọc màn hình đọc cấp độ như thể nó là chữ cuối của cái tên.

            `{' '}` là khoảng trắng THẬT, không phải `gap`: nó vừa tạo khe, vừa là chỗ trình duyệt
            được phép ngắt dòng. Thay bằng `margin-left` thì huy hiệu dính liền chữ khi cùng dòng.

            Huy hiệu nay là primitive `Badge`, không còn là `<span>` tự tạo kiểu. Đợt đổ nền
            xanh/cam (09/09/2026) buộc phải chọn: bản riêng của màn này vốn xám cho CẢ HAI cấp độ,
            nên giữ nó lại là cùng một chữ "Cơ bản" đọc ra hai thứ khác hẳn khi đi từ danh sách
            sang đây. `.level` teo lại còn đúng phần ĐẶT CHỖ trong dòng chữ — thứ riêng của màn này
            và không thuộc về primitive.
          */}
          <div className={styles.titleGroup}>
            <h1 className={styles.title}>{pick(spec.name)}</h1>{' '}
            <Badge tone={spec.level === 'basic' ? 'basic' : 'advanced'} className={styles.level}>
              {t(spec.level === 'basic' ? 'level.basic' : 'level.advanced')}
            </Badge>
          </div>

          {/*
            Hai nút icon, dạt PHẢI trên chính hàng tiêu đề — chủ dự án chốt chỗ đứng: *"đặt ở chỗ
            có thể dễ nhận biết trong phần chi tiết công thức"*.

            Hàng tiêu đề chứ không phải hàng nút bên dưới, vì hai việc này nói về CẢ MÀN (mang màn
            này đi chỗ khác), còn hàng dưới toàn là lối vào của riêng khối Số liệu ("Nạp mẫu", "Xem
            ví dụ thực tế"). Đặt cạnh tên công thức thì mắt bắt được ngay ở nhịp đầu, và chúng
            không trôi mất giữa ba nút cùng dáng.
          */}
          <span className={styles.shareRow}>
            <Button
              variant="secondary"
              size="sm"
              className={styles.iconButton}
              onClick={() => {
                void xuatPdfNgay();
              }}
              disabled={dangXuat}
              aria-busy={dangXuat}
            >
              {/*
                Đang dựng file thì vòng xoay ĐỨNG ĐÚNG CHỖ icon tải về, cùng 16px, nhãn giữ nguyên: nút
                không đổi bề ngang, và dưới 1024px (nút chỉ còn icon) vòng xoay là thứ duy nhất nhìn thấy.
              */}
              {dangXuat ? (
                <span className={styles.vongXoayXuat} aria-hidden="true" />
              ) : (
                <DownloadIcon />
              )}
              <span className={styles.iconLabel}>{t('detail.download')}</span>
            </Button>

            <Button variant="secondary" size="sm" className={styles.iconButton} onClick={shareLink}>
              <LinkIcon />
              <span className={styles.iconLabel}>{t('detail.shareLink')}</span>
            </Button>
          </span>
        </div>

        {/*
          Chỉ nói với 35 công thức ăn chuỗi giá, và chỉ SAU khi vừa sao chép hoặc vừa gửi qua bảng
          chia sẻ của điện thoại — trước đó nó là một câu trả lời cho việc người dùng chưa làm. Xem
          `share-inputs.ts` về vì sao chuỗi giá không đi vào URL được.
        */}
        {shareDone !== null && wantsSeries && (
          <p className={styles.shareNote} role="status">
            {t('detail.shareNoSeries')}
          </p>
        )}
        {/*
          Thông báo "Đã sao chép link" — một dải nhỏ ở đáy màn hình, tự tắt sau `THONG_BAO_MS`
          (23/10/2026). Chủ dự án: *"thay đổi logic sau khi bấm vào button này thì có đoạn thông báo
          nhỏ ở dưới footer của màn hình thông báo xuất hiện tầm 5 giây … thay vì thay đổi button …
          button cần giữ nguyên"*.

          Đưa ra `document.body` bằng portal: `position: fixed` chỉ neo theo màn khi không có tổ tiên
          nào mang `transform` / `contain` (các khối `deferred` của màn này có). Nó chỉ dựng SAU một cú
          bấm nên không bao giờ có mặt trong HTML tĩnh — portal an toàn với hydrate. `role="status"`
          để trình đọc màn hình đọc to; không bắt được con trỏ (`pointer-events: none`) nên không che
          nút nào bên dưới.
        */}
        {copied &&
          createPortal(
            <div className={styles.thongBao} role="status">
              {t('detail.shareCopied')}
            </div>,
            document.body,
          )}
        {/* Xuất PDF hỏng (không tải được font, trình duyệt chặn tải xuống…): cùng dải thông báo, vì
            không còn sheet nào để đặt câu báo lỗi (17/11/2026). */}
        {xuatLoi &&
          createPortal(
            <div className={styles.thongBao} role="alert">
              {t('export.failed')}
            </div>,
            document.body,
          )}
        {/*
          ── Dòng mô tả một câu đã BỎ HẲN ────────────────────────────────────────────────────────

          Trước đây ở đây là `<p>{pick(spec.description)}</p>`. Chủ dự án hỏi lại nó có cần không,
          và câu trả lời là không — ba lần nói cùng một điều trong một màn hình đầu:

          1. Việc của `description` được ghi ngay ở khai báo (`registry/types.ts`): *"Mô tả ngắn
             hiện trên THẺ CÔNG THỨC"*. Vào được màn này tức vừa bấm đúng cái thẻ ấy.
          2. Ngay dưới một hàng là khối "Ý nghĩa" (`explanation.meaning`, FR-03 bắt buộc có) —
             cùng câu hỏi "công thức này là gì", trả lời dài hơn và đúng ngôn ngữ người mới hơn.
          3. Phần duy nhất nó nói thêm — kể tên các biến đầu vào — được lặp nguyên văn ở vế dạng
             chữ của khối Công thức ("Chi phí vốn chủ = Lãi suất phi rủi ro + Beta × ERP").

          `spec.description` KHÔNG bị đụng tới: thẻ công thức, kết quả tìm kiếm, `<meta
          description>` của trang (`page.tsx`) và phụ đề của bản xuất (`export-content.ts`) vẫn
          đọc nó. Đây chỉ là gỡ một chỗ HIỂN THỊ thừa, không phải bỏ một trường dữ liệu.

          Hàng nút "Nạp mẫu" / "Xem ví dụ thực tế" cũng đã rời khỏi đây — xem khối Công thức.
        */}

        {/*
          Trạng thái của mã đến từ `?ma=` trên URL. Nạp xong thì `liveTicker` về null và dòng
          nguồn số liệu ngay trên đã nói thay — không cần một dòng "đã xong" nữa.
        */}
        {liveTicker !== null && (
          <p
            className={styles.pendingNote}
            role={liveTicker.status === 'loading' ? 'status' : 'alert'}
          >
            {liveTicker.code} ·{' '}
            {liveTicker.status === 'loading'
              ? t('detail.tickerLoading')
              : liveTicker.status === 'no-data'
                ? t('detail.tickerNoData')
                : t('detail.tickerFailed')}
            {/*
              Ca `no-data` là ca duy nhất có nút, và có là vì lời khuyên của nó khác hẳn: mã này
              sẽ KHÔNG BAO GIỜ nạp được, nên việc tiếp theo là chọn mã khác chứ không phải thử lại.
              Bắt người dùng tự tìm lại đường tới bảng chọn mã sau khi màn vừa bảo họ đổi mã là
              đưa ra một lời khuyên rồi giấu mất công cụ để làm theo.
            */}
            {liveTicker.status === 'no-data' && (
              <>
                {' '}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    openTickerPicker();
                  }}
                >
                  {t('detail.tickerChange')}
                </Button>
              </>
            )}
          </p>
        )}

        {/*
          Phép tính mở lại từ `?luu=`. Ngày lưu phải có mặt: nó là mốc để người dùng đối chiếu
          con số đang hiện với con số họ nhớ — cùng ràng buộc mà tab Danh mục và kho thị giá
          đã lưu đang chịu.
        */}
        {restored === 'missing' && (
          <p className={styles.pendingNote} role="alert">
            {t('detail.restoredMissing')}
          </p>
        )}
        {restored !== null && restored !== 'missing' && (
          <p className={styles.pendingNote} role="status">
            ☆ {restoredName} · {t('detail.restoredNote')}{' '}
            {formatIsoDate(isoDayOf(restored.savedAt))}
          </p>
        )}
        {seriesMismatch && (
          <p className={styles.pendingNote} role="alert">
            {t('detail.restoredNeedsSeries')}
          </p>
        )}

        {/*
          Thanh mã đã RỜI khỏi đây — nay nằm ngay dưới hàng nút của khối Công thức.

          Chủ dự án: *"khi vừa nạp mã thông qua button nạp mẫu thì đang hiển thị vị trí của thông
          báo nạp sai chỗ"*. Đúng: nút "Nạp mẫu" đã xuống khối Công thức từ đợt trước, còn thanh
          báo kết quả của nó thì vẫn ở cuối `<header>` — cách chỗ vừa bấm hai khối, tức trên điện
          thoại là ngoài tầm mắt.
        */}
      </header>

      {/* ── 2. Ý nghĩa ───────────────────────────────────────────────────── */}
      {/*
        Chỗ DUY NHẤT màn in `explanation.meaning` — mục đầu của khối Giải thích (mục 7) đã tắt từ
        30/09/2026 vì in lại đúng câu này. Bỏ khối này là màn mất hẳn phần ý nghĩa của FR-03.
      */}
      <section className={styles.block}>
        <h2 className={styles.blockTitle}>{t('detail.meaning')}</h2>
        <p className={styles.prose}>{pick(spec.explanation.meaning)}</p>
      </section>

      {/* ── 3. Công thức — ký hiệu toán học (gói 2.4.3) rồi tới bản dạng chữ ─ */}
      {/* `styles.blockFormula` đã gỡ ở đợt 5: lớp ấy không được khai ở đâu trong CSS, nên thẻ này
          suốt thời gian qua mang `class="block undefined"`. Cùng lượt với `styles.blockChart`. */}
      <section className={styles.block}>
        {/*
          Hàng nút "Nạp mẫu" / "Xem ví dụ thực tế ↓" nay đi CHUNG hàng với tiêu đề khối, không còn
          đứng thành một hàng riêng ngay dưới tên công thức.

          Chủ dự án: *"button kia cần điều chỉnh để không bị bơ vơ ở vị trí đó … để 2 button đó lần
          lượt ngang hàng với text công thức bên dưới"*. Gốc của chữ "bơ vơ": với 38 công thức mà
          `presetHelps` sai, hàng ấy chỉ còn ĐÚNG MỘT nút, nên nó chiếm trọn một hàng ngang mà
          không có gì cân lại — đúng cảnh trong ảnh chụp `capm`. Ghép vào hàng tiêu đề thì hàng ấy
          luôn có hai vế dù còn một nút hay hai.

          Chỗ này cũng hợp nghĩa: khối Công thức bày phép tính ở dạng TRỪU TƯỢNG, còn hai nút là
          hai lối đưa số cụ thể vào nó — "Nạp mẫu" nạp số thật của một mã, "Xem ví dụ thực tế"
          cuộn xuống bộ số minh hoạ. Cùng một câu hỏi "cái này với số thật thì ra sao".

          `.blockHead` là hàng có sẵn của khối Số liệu (tiêu đề + ghi chú dạt phải), dùng lại chứ
          không dựng hàng mới; `.blockHeadActions` chỉ thêm căn giữa theo trục dọc và cho xuống
          hàng ở khổ hẹp — 360px không đủ chỗ cho tiêu đề và hai nút trên một dòng.
        */}
        <div className={`${styles.blockHead} ${styles.blockHeadActions}`}>
          <h2 className={styles.blockTitle}>{t('detail.formula')}</h2>

          {/*
            ── Mộ chí: nút "?" cạnh tiêu đề khối Công thức ──────────────────────────────────

            Bỏ ngày 05/10/2026, và lý do KHÔNG phải là nó thừa — ngược hẳn lại. Đây là nút được
            lập luận chắc nhất trong ba nút: hình công thức là chỗ khó hiểu nhất của màn, khung
            "Cách tính" đã có sẵn (61/111 công thức, 112 khung cả thư viện) mà dấu hiệu duy nhất
            mời người ta rê vào là CON TRỎ BÀN TAY — thứ ngón tay trên điện thoại không bao giờ
            thấy. Cái thiếu khi ấy không phải cơ chế, mà là lời mời.

            Nó đi vì mục nó mở đã HẾT NỘI DUNG. Chủ dự án chốt bài hướng dẫn chỉ được mang chữ
            trong `guide-111.json`, và file ấy không có chữ nào cho việc đọc hình công thức — nên
            mục `hieu-cong-thuc` không còn gì để in, và một nút mở ra mục rỗng còn tệ hơn không có
            nút. `guide.hint.formula` bỏ theo.

            Dựng lại cần đúng một thứ: chữ cho mục ấy. Có chữ rồi thì thêm `'hieu-cong-thuc'` vào
            `MucId`, một nhánh ở `GuideMuc`, và chép lại khối `<GuideHint>` này từ `git log` —
            nhớ cả `margin-right: auto` của `.blockHead .hintCanhTieuDe`, vì `.blockHead` dùng
            `justify-content: space-between` và sẽ ném nút ra giữa hàng nếu thiếu.
          */}
          <div className={styles.actions}>
            {/*
              Ẩn hẳn với 38 công thức mà nạp mã không đổi được gì — xem `presetHelps`. Ẩn chứ không
              vô hiệu hoá: một nút mờ vẫn chiếm chỗ và vẫn mời người ta thử bấm, mà câu trả lời thì
              luôn là "không". Nút "Xem ví dụ thực tế" ngay cạnh vẫn còn, nên màn không hụt lối vào.
            */}
            {/*
              ── Nút "Nạp mẫu" và thanh mã gộp làm một con chip (22/09/2026) ─────────────────

              Trước đợt này, nạp xong một mã là màn mọc thêm hai thứ: nhãn nút dài ra thành "Đã
              nạp GVR", VÀ một thanh riêng dưới khối công thức mang huy hiệu mã cộng hai nút
              "Đổi mã" / "Bỏ mã". Ba chỗ nói cùng một việc, chiếm hai hàng.

              Chủ dự án vẽ lại thành một con chip: mã + mũi tên xuống ở nửa trái, dấu × ở nửa
              phải. Nửa trái mở lại đúng sheet vừa dùng để đổi mã, nửa phải bỏ mã. Chip đứng
              đúng chỗ nút "Nạp mẫu" từng đứng, nên không có gì phải đi tìm.

              Vẫn là `<p role="status">` như thanh cũ: mã có thể tự bám theo lượt duyệt mà người
              dùng không bấm gì ở màn này (xem `stickyTicker`), và lúc ấy trình đọc màn hình phải
              được báo. Chữ "Đổi mã" nằm ẩn TRƯỚC mã để tên đọc được ra "Đổi mã GVR" — người
              nhìn thấy "GVR", người nghe biết bấm vào thì việc gì xảy ra.

              Điều kiện là `stickyTicker` chứ không phải `loadedPreset`: hai thứ lệch nhau khi mã
              không điền được ô nào (xem `applyPreset`), và đúng lúc ấy người dùng CÀNG cần lối
              bỏ mã. Thanh cũ đã dùng `stickyTicker`, chip giữ nguyên điều kiện ấy — cộng một vế
              từ 16/10/2026: chuỗi trên màn là chuỗi dán hay chuỗi ví dụ (`nguonChuoi`) thì không
              có chip, nút "Nạp mẫu" đứng lại chỗ ấy. Lý do ở docblock của `nguonChuoi`.
            */}
            {presetHelps &&
              (stickyTicker === null || nguonChuoi !== null ? (
                <Button
                  variant="secondary"
                  size="sm"
                  /* Mở thẳng sheet chọn mã từ 09/11/2026 — xem `openTickerPicker()`. */
                  onClick={() => {
                    openTickerPicker();
                  }}
                >
                  {t('detail.loadPreset')}
                </Button>
              ) : (
                <p className={styles.tickerChip} role="status">
                  {/*
                    Tên đọc được đặt bằng `aria-label`, KHÔNG bằng một `<span>` ẩn đứng trước mã.
                    Đã thử cách ấy và nó hỏng: bộ tính tên đọc được cắt khoảng trắng hai đầu từng
                    nút con rồi nối lại, mà hai `<span>` đều là inline nên không có dấu cách nào
                    được chèn — tên ra "Đổi mãFPT". Chữ nhìn thấy ("FPT") vẫn nằm trong tên, nên
                    vẫn đúng luật "nhãn phải chứa chữ nhìn thấy" (WCAG 2.5.3).
                  */}
                  <button
                    type="button"
                    className={styles.tickerPick}
                    aria-label={`${t('detail.tickerChange')} ${stickyTicker}`}
                    /*
                      Mở thẳng kho mã toàn thị trường, đúng như nút "Đổi mã" của thanh cũ. Từ
                      09/11/2026 nút "Nạp mẫu" cũng mở đúng sheet này, nên hai nửa của chỗ này đi
                      cùng một đường.
                    */
                    onClick={() => {
                      openTickerPicker();
                    }}
                  >
                    <span className={styles.tickerCode}>{stickyTicker}</span>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    className={styles.tickerDrop}
                    onClick={resetAll}
                    aria-label={`${t('detail.tickerClear')} ${stickyTicker}`}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                </p>
              ))}

            {/*
              Lối tắt cho người vừa vào màn, chưa hiểu công thức và chưa có số liệu riêng — chung
              cho CẢ 111 công thức, không riêng nhóm chuỗi giá (xem docblock `scrollToExample()`).
              Chỉ CUỘN, không nạp gì cả — khác hẳn nút "Xem ví dụ minh hoạ" ở khối Số liệu của 35
              công thức chuỗi giá, vốn NẠP số liệu minh hoạ vào phép tính.
            */}
            <Button variant="secondary" size="sm" onClick={scrollToExample}>
              {t('detail.jumpToExample')}
            </Button>

            {/*
              Cả hai nút đều `secondary` và đều là lối phụ. Thêm nút mới vào hàng này thì cứ giữ
              nguyên nếp ấy: việc đáng làm sau khi tính xong ("Lưu vào danh mục") đã có bệ dính đáy
              khung nhìn riêng, còn "Xuất" đã thành cặp icon trên hàng tiêu đề màn.
            */}
          </div>
        </div>

        {/*
          ── MỘT thanh trạng thái cho mã, đặt ngay dưới nút đã gây ra nó ──────────────────────────

          Trước đợt này việc "đang dùng mã HPG" được nói ở BA chỗ cùng lúc: nhãn nút ("Đã nạp HPG"),
          thanh mã ở cuối `<header>` cách đó hai khối, và một dòng văn dài kể tên EPS / giá trị sổ
          sách / số CP kèm ngày đối chiếu. Chủ dự án chốt: *"thông báo này đang thừa và cần thay đổi
          sao phù hợp với thiết kế mới"*.

          Nay còn đúng ba thứ: huy hiệu mã, và hai nút thao tác được với nó.

          `presetHelps && stickyTicker !== null` giữ nguyên như khi thanh này còn ở header: nó phải
          hiện cả khi mã tự bám theo lượt duyệt chứ người dùng không bấm gì ở màn này — đó là điều
          kiện để việc tự nạp không thành một bất ngờ.

          Câu chữ trong thanh bỏ hẳn 14/09/2026 theo yêu cầu chủ dự án: cả vế phạm vi ("đang dùng
          cho mọi công thức trong lượt xem này") lẫn vế mốc ngày ("số liệu Finbox_v2 tới …"). Huy
          hiệu mã ở lại, nên vế "màn phải nói ra đang dùng mã nào" của `active-ticker.ts` vẫn còn;
          vế mốc ngày thì không còn chỗ nào trên màn nói — xem docblock ở file ấy.
        */}
        {/*
          Thanh mã đã GỘP vào con chip trên hàng tiêu đề khối (22/09/2026) — xem chú thích ở đó.
          Huy hiệu mã, "Đổi mã" và "Bỏ mã" nay là ba phần của cùng một điều khiển, đứng đúng chỗ
          nút "Nạp mẫu" từng đứng. Đừng dựng lại thanh này: nó nói lại đúng thứ chip đã nói, và
          nói ở cách đó một khối.
        */}

        {/*
          Mẫu vừa chọn không cấp được số nào cho công thức này — xem `applyPreset()`.

          `role="status"` chứ không `alert`: không có gì hỏng cả, đây là câu trả lời cho một thao
          tác vừa xảy ra. Nói luôn công thức này chạy bằng gì, không thì người dùng chỉ biết "không
          được" mà không biết phải làm gì tiếp.

          Dải này không xuống khối Số liệu như dải "điền được N/M ô": nó nói về cả công thức chứ
          không về ô nào, và không có ô nào để đứng cạnh — không một giá trị nào đổi.

          ⚠ `presetHelps` là cửa đầu tiên, và nó là ĐIỀU KIỆN chứ không phải tối ưu — xem khối
          "toàn bộ phần nói về mã" ở header. Còn lại là ca THẬT của dải này: công thức nạp mã được
          (nên có nút), nhưng CHÍNH mã đang chọn thì không cấp được ô nào. Đo được 8 công thức rơi
          vào đó khi mã không tra được thị giá — `finbox/map.ts` đối chiếu giá và số liệu cơ bản
          độc lập nhau, nên một mã có thể qua phần báo cáo mà vẫn thiếu giá (xem `priceFields` ở
          `live-preset.ts`).
        */}
        {presetHelps && presetFill !== null && !presetFill.touched && (
          <p className={styles.presetMismatch} role="status">
            {t('detail.presetNoData')} <strong>{presetFill.code}</strong>.{' '}
            {t('detail.presetNoDataFix')}
          </p>
        )}

        {/*
          Hai vế nằm trong MỘT thẻ, ngăn nhau bằng một đường kẻ — bản thiết kế đợt 12. Thẻ nay là
          component riêng: nó giữ nguyên các nút MathML qua mọi lượt render của màn này và tự lo
          khung "cách tính" (17/09/2026) — xem docblock `FormulaNotationCard.tsx`.
        */}
        <FormulaNotationCard spec={spec} notation={notation} />
      </section>

      {/* ── 4. Số liệu — ô nhập sinh từ VariableSpec (FR-05) ──────────────── */}
      {/*
        `aria-labelledby` biến khối này thành một VÙNG có tên.
        Cần từ khi khối Ví dụ thực tế cũng cho gõ số: hai chỗ bày CÙNG một giá trị nên chúng mang
        cùng một tên ô — đúng nghĩa, vì đó là một con số chứ không phải hai. Cái người dùng cần để
        không lẫn là biết mình đang ở vùng nào, và tên vùng làm đúng việc ấy: trình đọc màn hình
        đọc "Số liệu" hay "Ví dụ thực tế" khi bước vào, rồi mới tới tên ô.
      */}
      {/*
        ── Hai bọc cột `.ask` / `.answer` — hai CHỒNG độc lập ở khổ PC ─────────────────────────

        Cột trái là chỗ HỎI: Số liệu rồi Giải thích ngay dưới. Cột phải là chỗ ĐÁP: Kết quả, Biểu
        đồ, rồi Bảng biến + Ví dụ. Mỗi bọc là MỘT ô của lưới `.detail`, nên cột này cao thấp ra sao
        không đẩy cột kia — chủ dự án chỉ ra khoảng trống dưới Số liệu khi hai cột còn chia hàng
        chung của lưới và bảo "kéo phần Giải thích cho người mới lên và để bên dưới phần số liệu".

        Cái giá của nó là THỨ TỰ DOM: Giải thích phải đứng ngay sau Số liệu (cùng bọc), tức TRƯỚC
        Kết quả và Biểu đồ. Ở khổ hẹp hai bọc là `display: contents` và `order` kéo Giải thích,
        Bảng biến, Ví dụ, Nguồn, hai nút cuối xuống sau Biểu đồ — mắt thấy đúng thứ tự cũ, không đổi
        một pixel. Trình đọc màn hình và phím Tab thì đi theo DOM: Số liệu → Giải thích → Kết quả.
        Đánh đổi có chủ ý, lý do đầy đủ ở docblock `.ask` trong `FormulaDetail.module.css`.

        Chuỗi định giá (4b) đứng GIỮA hai bọc: nó cần trọn bề ngang cho bốn thẻ bước, nên không vào
        cột trái được; `dense` của lưới đưa nó xuống hàng trống đầu tiên dưới cả hai cột.
      */}
      <div className={merged ? `${styles.ask} ${styles.askMerged}` : styles.ask}>
        {/*
          Thẻ gộp: Số liệu và Kết quả về chung một khung ở khổ PC — xem `merged` chỗ dựng
          `ketQuaBlock`.

          Lớp bọc luôn có mặt, chỉ đổi lớp CSS, và đó là chủ ý: `.passthrough` là
          `display: contents` ở MỌI khổ, tức nó không sinh hộp nào: 46 công thức ngoài danh sách
          `hasMergedCard()` vẫn xếp y hệt trước — `.blockInputs` vẫn là con flex trực tiếp của
          `.ask`. Dựng lớp bọc có điều kiện thì phải tách cả khối Số liệu (~280 dòng) ra biến, tức
          sửa nhiều gấp bội cho cùng một kết quả.

          `.merged` cũng là `display: contents` ở khổ hẹp, nên màn điện thoại không đổi một pixel.
        */}
        <div className={merged ? styles.merged : styles.passthrough}>
          {/*
          Rời một ô nhập là ghi nốt bản nháp ngay, không đợi hết 300 ms hẹn giờ (21/09/2026).

          `onBlur` của React là `focusout`, nên nó nổi lên từ mọi ô con — một lần ghi cho mỗi lần
          rời ô, không phải mỗi phím. Có nó thì lời hứa "gõ xong là số đã được cất" vẫn đúng ngay
          cả khi cú rời màn tới sớm hơn hẹn giờ, và ca kiểm đang gác lời hứa ấy không phải nới ra.
        */}
          {!khoiSoLieuTrong && (
            <section
              className={`${styles.block} ${styles.blockInputs}`}
              aria-labelledby="khoi-so-lieu"
              onBlur={flushDraft}
            >
              <div className={styles.blockHead}>
                <h2 className={styles.blockTitle} id="khoi-so-lieu">
                  {t('detail.inputs')}
                </h2>
                {hiddenCount > 0 && (
                  <span className={styles.hiddenNote}>
                    {hiddenCount} {t('detail.hiddenInBasic')}
                  </span>
                )}
                {/*
                Nút "?" thứ hai — xem danh sách ba chỗ được phép và lý do loại những chỗ khác ở
                `FormulaDetail.test.tsx`. Nó KHÔNG nằm trong `<h2>`: ở khuôn thẻ gộp (65 công thức,
                từ 1280px) luật `.merged .blockTitle` đẩy tiêu đề thành ẩn-khỏi-mắt, và một nút nằm
                trong đó sẽ ẩn theo ở đúng khổ màn web.
              */}
                <MemoGuideHint
                  className={styles.hintSoLieu}
                  href={`${guidePath(spec.id)}#nhap-so`}
                  nhan={t('guide.hint.input')}
                  {...(bai === undefined ? {} : { onMo: moNhapSo })}
                />
              </div>

              {/*
          ── Dải "AAA điền được 2 trong 4 ô…" đã BỎ HẲN ────────────────────────────────────────

          Chủ dự án: *"không cần phải giải thích … cho tốn không gian. bỏ đi. thay vào đó các ô kia
          ô nào nhập được thì cho phép nhập. những ô không nhập được thì không cho click được vào
          để thay đổi"*.

          Cùng một thông tin, đổi chỗ đứng: thay vì một đoạn văn kể tên các ô rồi để người dùng tự
          dò xuống dưới xem ô nào là ô nào, nay chính cái ô ấy khoá lại và mang dòng phụ "AAA không
          có" — xem `lockedNoteFor()`. Đọc tại chỗ cần đọc, và không tốn dòng nào.

          ĐỪNG dựng lại dải này. Nếu thấy thiếu lời giải thích thì sửa dòng phụ trên ô, không thêm
          một đoạn văn thứ hai nói cùng một điều ở xa hơn.
        */}

              {/*
                Khối cấu hình riêng của công thức, ví dụ ô chọn biểu phí của WF-08. Lớp bọc
                `.config` chỉ để khổ điện thoại thu nhỏ chữ của khối này mà không đụng màn Cài
                đặt, nơi cùng component đứng giữa các hàng khác — xem `.config` trong CSS.
              */}
              {hasConfigBlock(spec.id) && (
                <div className={styles.config}>
                  <DetailConfig id={spec.id} />
                </div>
              )}

              {/*
            Hai lớp trên CÙNG một thẻ, không phải lớp này thay lớp kia: `.fields` giữ nguyên lưới
            và luật `subgrid` của khổ hẹp, `.tileGrid` chỉ đè số cột từ 1280px. Giữ `.fields` là
            điều kiện — luật `.fields > .field` chỉ với tới CON TRỰC TIẾP, nên đổi tên lớp là mất
            canh thẳng hàng giữa hai ô cùng hàng ở khổ điện thoại.
          */}
              <div
                className={[
                  styles.fields,
                  merged ? styles.tileGrid : undefined,
                  // Nhóm từ hai ô trở lên: mỗi nhóm một hàng — xem `.fieldsRepeat`.
                  repeatWidth > 1 ? styles.fieldsRepeat : undefined,
                ]
                  .filter(Boolean)
                  .join(' ')}
                {...(repeatWidth > 1
                  ? { style: { '--o-moi-nhom': repeatWidth } as CSSProperties }
                  : {})}
              >
                {fieldsShown.map((variable, index) => {
                  const linked = linkedFields.get(variable.key);
                  // Ô móc nối mang thêm hàng nút Ghi đè / Hoàn tác nên luôn chiếm trọn hàng.
                  const wide = linked !== undefined || isWideControl(variable.type);

                  /*
              Điều khiển LÀ ô lưới, không bọc thêm một <div> quanh nó.
              Bọc thì nhãn / khung nhập / dòng phụ nằm sâu thêm một tầng, và `subgrid` — thứ giữ
              cho hai ô cùng hàng thẳng nhau khi một nhãn dài hơn — chỉ với tới con TRỰC TIẾP.
              Khối chuỗi WF-04 vốn đã dựng theo lối này, nên bỏ lớp bọc cũng là đưa hai màn về
              cùng một hình dạng DOM.
            */
                  const className = wide
                    ? styles.fieldWide
                    : loneFields[index] === true
                      ? `${styles.field} ${styles.fieldLone}`
                      : styles.field;

                  /*
                  Mã đang cấp số cho ô này, hoặc `undefined` nếu không.

                  MỘT phép xét cho hai chỗ dùng (viền `derived` + dòng phụ bên dưới ô, và con dấu
                  nguồn ở góc ô trong thẻ gộp): cả hai nói về cùng một sự thật — "con số này còn
                  là của mã không" — nên hai bản sao của cùng biểu thức sẽ là hai chỗ có thể lệch
                  nhau. Đọc `edited` chứ không gỡ khoá khỏi `filled`: gõ đè lên thì dấu nguồn phải
                  tắt (nếu không màn nói dối về nguồn con số), nhưng ô vẫn phải MỞ — mà `filled`
                  nay là thứ quyết định khoá. Xem docblock của `presetFill`.
                */
                  const maCapSo =
                    presetFill !== null &&
                    presetFill.filled.has(variable.key) &&
                    !presetFill.edited.has(variable.key)
                      ? presetFill.code
                      : undefined;

                  return linked === undefined ? (
                    <MemoVariableField
                      key={variable.key}
                      spec={variable}
                      value={inputs[variable.key] ?? variable.defaultValue}
                      onChange={onChangeFor(variable.key)}
                      mode={mode}
                      sourceNote={
                        variable.type === 'toggle' ? t('detail.constantSource') : undefined
                      }
                      /* Ô mang số của mã vừa nạp → trạng thái `derived` của WF-16 — xem `maCapSo`. */
                      derivedFrom={maCapSo}
                      /*
                  Dòng phụ viết thành chữ, KHÔNG để mặc định `↳ VHM`.

                  Chủ dự án nhìn `↳ VHM` và hỏi *"ký hiệu này nghĩa là gì? ký hiệu có thể nhập liệu
                  hả?"* — một ký hiệu phải đoán là một ký hiệu hỏng. Mũi tên đọc được ở chuỗi công
                  thức FR-15 vì khối chuỗi ngay trên đã vẽ ra ai cấp cho ai; ở đây thì không có gì
                  giải thích nó. Nay ô mở nói 'dữ liệu của VHM', ô khoá nói 'dữ liệu mẫu' — chung
                  một danh từ, khác đúng một vế, nên liếc một cái là phân được.
                */
                      derivedNote={
                        presetFill === null
                          ? undefined
                          : `${t('input.fromTicker')} ${presetFill.code}`
                      }
                      // Ô mã không cấp được số thì khoá — xem `lockedNoteFor()`.
                      lockedNote={lockedNoteFor(variable.key)}
                      /*
                  Ô nhỏ của thẻ gộp — chỉ đổi hình từ 1280px, xem `InputProps.compact`.

                  Con dấu nguồn CHỈ gắn khi ô thật sự mang số của một mã. Ô người dùng tự gõ không
                  mang dấu nào: nhãn "Tự nhập" bỏ 02/10/2026 theo chủ dự án, vì nó in trên gần như
                  mọi ô nên không phân biệt được gì — xem docblock `SourceMark`. Không truyền prop
                  thay vì truyền một con dấu rỗng, để `Input` khỏi dựng thẻ `<span>` không nội
                  dung mà luật `:has(.sourceMark)` của nhãn vẫn đếm là có dấu.
                */
                      compact={merged}
                      {...(merged && maCapSo !== undefined
                        ? { sourceMark: <SourceMark source={{ kind: 'ticker', code: maCapSo }} /> }
                        : {})}
                      conditionError={cauDieuKienCua(variable.key)}
                      {...(chiSoNhan === undefined ? {} : { chiSo: chiSoNhan })}
                      className={className}
                    />
                  ) : (
                    /*
                Ô nhận giá trị từ bước trước (FR-15). Dựng TẠI CHỖ trong lưới chứ không gom
                xuống khối chuỗi bên dưới: nó vẫn là một biến của công thức này, đứng đúng
                thứ tự của nó trong bảng biến. Gom xuống dưới là người dùng phải ghép hai
                danh sách ô nhập trong đầu mới biết công thức cần những gì.
              */
                    <LinkedInput
                      key={variable.key}
                      spec={variable}
                      upstream={linked.upstream}
                      {...(linked.override === undefined ? {} : { override: linked.override })}
                      onOverrideChange={(value) => {
                        setOverride(spec.id, variable.key, value);
                      }}
                      mode={mode}
                      conditionError={cauDieuKienCua(variable.key)}
                      {...(chiSoNhan === undefined ? {} : { chiSo: chiSoNhan })}
                      className={className}
                    />
                  );
                })}
              </div>

              {/*
            ── Thêm / bỏ một nhóm ô — đợt mua, kỳ (13/10/2026) ────────────────────────────────

            Chủ dự án chỉ vào ba đợt mua khai cứng: *"người dùng muốn test mà muốn nhập thêm 4 5 6
            ,.... đợt nữa thì sao ? … cần thêm một button nữa dùng để tạo thêm ô nhập"*.

            Đứng NGAY SAU lưới ô, ngoài lưới: nút đi theo ô cuối cùng nên luôn ở đúng chỗ ô mới sẽ
            hiện ra, và không phải là một con của lưới để khỏi chen vào bộ hàng `subgrid` của các ô.

            Nút Bỏ gọi đúng tên nhóm sẽ bỏ ("Bỏ đợt 4") và CHỈ có khi còn bỏ được; nút Thêm thì luôn
            có và khoá lại khi chạm trần, vì một nút biến mất đúng lúc người dùng định bấm nó thì
            trông như hỏng. Cả hai khoá khi đang nạp mã mà ô không thuộc phần mã cấp số, cùng luật
            với mọi ô nhập (`lockedNoteFor`).

            Hàng nút căn PHẢI, mọi khổ (chủ dự án, 14/10/2026: "chuyển chỗ khoanh đỏ sang bên phải để
            gọn hơn … màn web lẫn mobile"), và vì thế Bỏ đứng TRƯỚC, Thêm ở mép phải. Giữ thứ tự cũ
            (Thêm rồi Bỏ) mà căn phải thì nút Thêm trôi: từ mức tối thiểu bấm Thêm là nút Bỏ hiện ra ở
            mép phải, đẩy Thêm sang trái, và Bỏ nằm đúng dưới con trỏ — bấm lần nữa là xoá mất đợt
            vừa thêm. "Bỏ đợt 9" thành "Bỏ đợt 10" cũng xô Thêm đi một chữ số. Thêm ở mép phải thì
            đứng yên; thứ tự DOM vẫn bằng thứ tự trên màn.
          */}
              {repeat !== null && repeatCountKey !== undefined && (
                <div className={styles.repeatActions}>
                  {repeat.canRemove && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={lockedNoteFor(repeatCountKey) !== undefined}
                      onClick={() => {
                        changeRepeat('bo');
                      }}
                    >
                      {pick(repeat.removeLabel)}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!repeat.canAdd || lockedNoteFor(repeatCountKey) !== undefined}
                    onClick={() => {
                      changeRepeat('them');
                    }}
                  >
                    <span aria-hidden="true">+ </span>
                    {pick(repeat.addLabel)}
                  </Button>
                </div>
              )}

              {wantsSeries && (
                <div className={`${styles.actions} ${styles.dataActions}`}>
                  {/*
              "Sử dụng dữ liệu mẫu" (17/11/2026, chủ dự án: "đã là nạp mẫu thì phải là dạng dữ liệu
              thực tế có tác dụng"): bấm là nạp ngay chuỗi thật của ví dụ (xem docblock
              `applyExample()`), kết quả và biểu đồ đổi tức thì. Nút "Dán chuỗi giá" cũ (mở bảng dán,
              điền sẵn chính chuỗi đang dùng nên Nạp không đổi gì) và nút "Nạp ví dụ minh hoạ" trùng
              việc đã gộp làm một; muốn dán số riêng thì sang "Mở bảng dữ liệu". Ẩn hẳn với công thức
              không khai `example.series`/`example.bars` thay vì hiện một nút bấm không ra gì.
            */}
                  {coChuoiViDu(spec.example) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={applyExample}
                      onPointerEnter={napTruocChuoiViDu}
                      onFocus={napTruocChuoiViDu}
                    >
                      {exampleLoaded ? t('detail.exampleLoaded') : t('detail.loadExample')}
                    </Button>
                  )}

                  {/*
              Nút "Áp dụng vào bảng dữ liệu" đã BỎ — việc của nó nay chạy tự động trong `onClick`
              của link này. Đừng dựng lại: hai lối làm cùng một việc thì người dùng phải đoán cái
              nào đã chạy.
            */}

                  {/*
              Từ 22/10/2026 link này đứng CUỐI hàng nút, vẽ như một nút `secondary` cỡ nhỏ (chủ dự án:
              "giảm size text của cả 2 button … để đưa button text bên dưới lên cùng hàng … chuyển
              thành button thay vì button text"). Vẫn là `<Link>` chứ không phải `<button>`: nó ĐI
              SANG màn khác bằng điều hướng thật (mở trong tab mới được, trình đọc màn hình đọc là
              link), và các ca kiểm tìm nó theo vai link. Trước đó nó ở hàng chân `.seriesFoot`
              cạnh dòng số phiên (29/09/2026) — nay hàng chân chỉ còn dòng số phiên.

              Lối vào bảng WF-05. Dán tại chỗ chỉ đọc được chuỗi vào công thức đang mở; muốn
              sửa từng phiên, xem dòng nào sai, hay giữ chuỗi lại thì phải sang bảng. Trước đợt
              này màn đó không có link nào trỏ tới từ bất kỳ đâu trong giao diện.

              Mang theo `?from=<id>` để nút quay lại ở /du-lieu/ biết đường về ĐÚNG công thức
              này thay vì về danh sách chung — chủ dự án báo mất dấu công thức đang thao tác.

              `onClick` ghi thêm TÊN công thức vào sessionStorage, để nút quay lại bên kia gọi
              đúng tên nó ("‹ P/E — hệ số giá trên lợi nhuận") thay vì nói trống không "Quay lại
              công thức". Chỉ là NHÃN: đích vẫn hoàn toàn do `?from=` quyết định, nên chặn kho
              hay xoá kho thì nhãn lùi về câu chung mà đường đi không xê dịch. Vì sao phải đi
              vòng thế này thay vì tra Registry ở thanh trên — xem `formula-origin.ts`.

              `onClick` cũng ĐƯA CHUỖI VÀ MÃ sang bảng — việc trước đây do nút "Áp dụng vào bảng
              dữ liệu" riêng làm. Chủ dự án chốt: mở bảng thì phải thấy đúng thứ đang xem, không
              phải bấm thêm một nút nữa. Chi tiết và phần đánh đổi ở `handOverToDataTable()`.

              Ghi trong `onClick` chứ không trong effect: chỉ CÚ BẤM này mới là "đang mở bảng từ
              công thức này", còn việc trang có mặt trên màn thì không nói lên điều gì — cùng lập
              luận với `markReturning` của `BackLink`.
            */}
                  <Link
                    className={styles.dataLink}
                    href={`${ROUTES.data}?from=${spec.id}`}
                    onClick={handOverToDataTable}
                  >
                    {t('detail.openDataTable')}
                  </Link>
                </div>
              )}

              {ghiChuChuoiCoBan?.map((cau) => (
                <p key={cau} className={styles.pendingNote} data-ghi-chu-chuoi="">
                  {cau}
                </p>
              ))}

              {/* Chỉ công thức ăn chuỗi mới cần biết đã nạp bao nhiêu phiên; P/E thì đó là nhiễu. */}
              {wantsSeries && seriesCount !== null && (
                <div className={styles.seriesFoot}>
                  <p className={styles.pendingNote}>
                    {t('detail.seriesLoaded')} {seriesCount}
                  </p>
                </div>
              )}

              {/*
          Mã lấy từ kho toàn thị trường chỉ có ĐÚNG một phiên giá (`presetFromSnapshot()`), nên
          ở một công thức cần chuỗi thì "nạp mã xong" và "tính được" là hai chuyện khác nhau.
          Không nói ra thì người dùng đọc màn hình này ra là sản phẩm hỏng — cùng lý do FR-06
          cấm trả 0 thay cho lỗi. Ngưỡng < 2 chứ không phải === 1: mã không tra được giá cho
          `bars: []`, và ca đó cũng cần đúng câu này.
        */}
              {wantsSeries && loadedPreset !== null && seriesCount !== null && seriesCount < 2 && (
                <p className={styles.seriesShortNote} role="note">
                  {t('detail.liveSeriesShort')}
                </p>
              )}

              {/*
          ── Hai câu chú thích đã GỠ ngày 22/09/2026 ────────────────────────────────────────

          `detail.exampleSeriesNote` — "Đây là chuỗi số dựng sẵn để minh hoạ…, không phải giá cổ
          phiếu thật của công ty nào". Câu ấy nói SAI về chính dữ liệu nó đứng cạnh: từ đợt
          16/09/2026 chuỗi ví dụ là số liệu THẬT (`market-series-2026.ts` — lúc ấy FPT 57 phiên
          và VN-Index 71 phiên, nguồn investing.com; từ 14/10/2026 là 250 phiên của FPT,
          VN-Index và STB tải từ VNDirect). Ngày 22/09/2026 đã đối chiếu độc lập với CafeF: 6/6
          phiên FPT và 20/20 phiên VN-Index khớp từng chữ số. Một câu dán nhãn "số
          bịa" lên số thật còn tệ hơn không có câu nào — nó dạy người dùng bỏ qua đúng những
          con số đáng tin nhất trên màn.

          `detail.draftMarketSeries` — câu cảnh báo chuỗi VN-Index là số dựng. Nó vẫn ĐÚNG cho
          chuỗi mặc định trong `samples.ts` (vẫn PRNG), nhưng ở đây nó bật cả khi công thức
          đang chạy trên `marketSeriesOverride` — tức chuỗi VN-Index THẬT mà chính ví dụ minh
          hoạ vừa nạp vào (`risk-ratios.ts` truyền `VNINDEX_PHIEN`). Đó là ca chủ dự án
          chụp màn lại. Điều kiện bật nay xét thêm override, và câu chữ nói đúng nửa còn lại:
          chuỗi giá của bộ mẫu mới là phần chưa thật.
        */}
              {usesMarketSeries &&
                marketSeriesOverride === null &&
                bars !== null &&
                !chuoiKhopVnIndex && (
                  <p className={styles.seriesShortNote} role="note">
                    {t('detail.draftMarketSeries')}
                  </p>
                )}

              {/*
          Mức thuế & phí đang áp — thuộc về đầu vào: cùng là thứ quyết định con số ở khối Kết quả,
          chỉ khác chỗ người dùng không gõ được, nên phải đọc được TRƯỚC khi tới Kết quả. Tách
          thành khối riêng đứng sau Kết quả thì người dùng đọc xong con số rồi mới biết nó tính
          theo mức nào — muộn.

          CHỈ ở khuôn một cột. Khuôn gộp đặt nó thành hàng lưới riêng ngay dưới đây, vì ở đó cột
          phải chỉ rộng 780px và nửa trái của dải bỏ trống — xem docblock `hangSoBlock`.
        */}
              {!merged && hangSoBlock}
            </section>
          )}

          {/*
            Khuôn gộp: bảng hằng số trải hết bề ngang thẻ.

            Bọc một `<div>` chứ không gắn thẳng lớp lên khối: lớp này nói về CHỖ ĐỨNG trong thẻ gộp
            (ô lưới nào, khe trên bao nhiêu), còn hình dạng bên trong khối là việc của chính nó —
            hai mô-đun CSS khác nhau, và FormulaDetail không với tới được tên lớp đã băm của
            `ConstantsNote.module.css`.
          */}
          {merged && hangSoBlock !== null && <div className={styles.cuoiSoLieu}>{hangSoBlock}</div>}

          {/*
            Hai phần cuối của thẻ gộp, chỉ dựng cho công thức dùng khuôn mới: khối Kết quả (đã rời
            khỏi cột phải) và dòng thay số dưới đáy thẻ.

            Dòng thay số KHÔNG hiện ở khổ hẹp — nó là chữ mới, mà màn điện thoại phải giữ nguyên.
            Việc ẩn do CSS lo (`display: none` dưới 1280), không do React: một điều kiện ở React sẽ
            cần biết bề ngang màn, mà lượt dựng đầu tiên phải khớp HTML dựng sẵn lúc build.
          */}
          {merged && ketQuaBlock}
          {/* Dòng thay số dựng một lần ở `khoiThaySo`; ngoài thẻ gộp nó đứng trong `ketQuaBlock`. */}
          {merged && khoiThaySo}
        </div>

        {/* ── 7. Giải thích cho người mới — FR-03 ──────────────────────────── */}
        {/*
        Đứng NGAY SAU Số liệu trong DOM, trước Kết quả — là điều kiện của bọc `.ask` (xem chú thích
        trên bọc ấy), không phải mạch đọc. Ở khổ hẹp `order` đưa nó xuống sau Biểu đồ như cũ.

        LUÔN mở sẵn mọi mục, không phụ thuộc chế độ — chủ dự án chốt.

        Bản đầu gập hết ở chế độ Nâng cao cho gọn màn (FR-09), bản sau chỉ mở mục đầu. Cả hai đều bắt
        người đọc phải bấm mới thấy phần giải thích, mà FR-03 bắt buộc bốn mục ấy có mặt chính là để
        đọc. Không truyền `defaultOpen` ở đây: mặc định của component ĐÃ là mở hết, nên chỗ này không
        có điều kiện nào để về sau lệch với nó.

        Chỉ BA mục ở đây (`showMeaning={false}`), từ 30/09/2026. Mục "Công thức này nói lên điều gì"
        in đúng câu của khối "Ý nghĩa" (mục 2), nên cả 111 trang lặp nguyên đoạn đó hai lần. Chủ dự
        án chọn giữ bản ở đầu màn. FR-03 vẫn đủ bốn mục TRÊN MÀN: phần ý nghĩa nằm ở khối "Ý nghĩa",
        ba phần còn lại ở đây. Bản xuất PDF vẫn in đủ bốn mục, vì nó không có khối "Ý nghĩa" riêng
        (`export-content.ts`).

        "Cách đọc kết quả" từng bị tắt ở đây thêm một hôm (01/10/2026), chuyển sang in dưới con số ở
        khối Kết quả (`ResultBlock.interpretation`) — rồi bị chính chủ dự án chỉ ảnh chụp khối đó và
        gọi là chữ thừa, nên câu trở lại đây. Xem docblock `showHowToRead` ở `ExplanationAccordion.tsx`.
      */}
        {/*
        Năm khối cuối màn (theo mắt nhìn) mang lớp `deferred` — xem chú thích trong
        `FormulaDetail.module.css`. Chúng luôn nằm dưới nếp gấp ở khổ điện thoại, nên bỏ qua phần
        dựng hình của chúng cho tới lúc cuộn tới là cắt được phần lớn lượt layout đầu tiên của màn.
      */}
        {/*
          ── Nút "?" ở hàng tiêu đề khối Giải thích đã BỎ (đợt 5, 03/10/2026) ──────────────────

          Nó mở mục "Dùng để làm gì", và mục ấy in `explanation.whenToUse` — ĐÚNG câu mà chính khối
          Giải thích ngay dưới nút đang in, cách nó một hàng. Tức cú bấm trả về thứ người đọc vừa
          đọc. Chủ dự án chốt: *"đây là hướng dẫn sử dụng nên khi bấm vào đó thì nó là hướng dẫn sử
          dụng như nào chứ không phải viết lại thông tin của phần đó"* — và chỗ này là bản mẫu của
          đúng lỗi ấy, nên mục bị bỏ thì nút bỏ theo.

          Khối Giải thích là chữ để ĐỌC, không có thao tác nào ở đó. Ba nút "?" còn lại đứng ở ba
          khối có việc phải làm: hình công thức · ô nhập · biểu đồ. Prop `action` của
          `ExplanationAccordion` cũng trả về bản gốc cùng lượt — không call site nào còn dùng nó.

          ĐỪNG thêm lại "?" ở đây mà không mang theo một mục nói VIỆC.
        */}
        <MemoExplanationAccordion
          explanation={spec.explanation}
          showMeaning={false}
          className={`${styles.deferred} ${styles.blockExplain}`}
        />
      </div>

      {/* ── 4b. Chuỗi công thức — WF-04, FR-15 (gói 5.2.3) ────────────────── */}
      {/*
        Đặt NGAY SAU khối Số liệu và TRƯỚC khối Kết quả, đúng mạch đọc: người dùng vừa thấy một ô
        ghi "↳ nhận tự động từ CAPM" ở trên, câu hỏi kế tiếp là "CAPM đó là gì, sửa ở đâu" — khối
        này trả lời ngay tại đó, trước khi họ kịp cuộn đi tìm.

        Chỉ có mặt ở chế độ Nâng cao và chỉ với công thức nằm trong chuỗi. Đây cũng là payload
        nặng nhất của nút Cơ bản / Nâng cao mà đợt trước đã lắp trước màn mà nó mở.
      */}
      {chain !== undefined && (
        <ChainPanel
          formulas={chainSpecs}
          chain={chain}
          currentId={spec.id}
          inputs={allChainInputs}
          overrides={overrides}
          onInput={setChainValue}
          onOverride={setOverride}
          mode={mode}
        />
      )}

      {/*
        Bọc cột phải `.answer`: Kết quả, Biểu đồ, rồi Bảng biến + Ví dụ — xem chú thích trên `.ask`.
        Ở khổ PC nó là MỘT ô lưới, thẻ Kết quả nằm trên, biểu đồ ngay dưới, theo ảnh mẫu chủ dự án
        đưa. Không bọc thì mỗi khối một hàng lưới, và hàng nào cũng cao bằng khối cao nhất trong
        hàng — chính là lỗi cột trái trống rỗng ở `lich-tra-no` từng gặp (bảng lịch trong khối Kết
        quả kéo cả hàng cao lên, đẩy Số liệu xuống tận dưới bảng).
      */}
      <div className={styles.answer}>
        {/* ── 5. Kết quả ───────────────────────────────────────────────────── */}
        {/*
        Khối Kết quả có tiêu đề riêng kể từ đợt rà soát phân cấp — trước đó nó là khối DUY NHẤT
        trong chín khối không có tiêu đề nào trong nhịp heading của trang, nên đi bằng phím hay
        bằng trình đọc màn hình thì cả trang chỉ có một chỗ hụt, đúng ngay chỗ quan trọng nhất.

        Tiêu đề ẩn khỏi mắt chứ không hiện ra: bản thân thẻ đã mang dòng "KẾT QUẢ" ở góc trên
        (`ResultBlock.eyebrow`), nên một `<h2>` nhìn thấy được sẽ lặp đúng chữ ấy hai lần.

        Đặt NGOÀI thẻ chứ không đổi `.eyebrow` thành `<h2>`: khi phép tính hỏng, `ResultBlock`
        nhường chỗ cho `ErrorState` vốn không có dòng eyebrow nào — làm cách kia thì cấu trúc
        tiêu đề của trang tự đổi theo việc con số có tính được hay không.

        `.result` nới thêm khoảng trên: chín khối trước đây cách đều nhau `--space-5`, nên khối
        Kết quả không tách khỏi phần nhập liệu ngay trên nó. Bản rà soát báo đúng thế —
        "khoảng cách giữa các khối chưa rõ ràng".

        `ResultBlock` có sẵn một đường ống `interpretation` để in `explanation.howToRead` ngay dưới
        con số (TASK.md), nhưng không nơi gọi nào ở đây bơm vào: chủ dự án chỉ ảnh chụp đúng cảnh ấy
        — số lớn cộng nguyên đoạn văn ngay dưới, nằm cạnh các ô nhập ở thẻ gộp — và gọi là chữ thừa
        (01/10/2026). Câu ấy đọc ở khối Giải thích, như trước gói "Cách đọc kết quả" tách đi.

        Công thức dùng KHỐI GỘP thì khối này đã nằm trong thẻ gộp ở trên, không dựng lại ở đây —
        xem `merged` chỗ dựng `ketQuaBlock`.
      */}
        {!merged && ketQuaBlock}

        {/* ── 6. Biểu đồ — FR-07, FR-08 ─────────────────────────────────────── */}
        {/*
        Khung nét đứt "sẽ có ở bản sau" đã bỏ hẳn: `hasChart()` nay phủ 102 trên 111 công thức, và 9
        công thức còn lại khai `chartType: 'none'` nên chúng KHÔNG dựng khối này chút nào — không có
        trạng thái thứ ba nào để bày.

        Công thức ăn chuỗi giá mà chưa nạp dữ liệu thì `ChartBody` hiện đúng câu cảnh báo khối Kết
        quả đang nói, kèm câu chỉ đường; nút "Nạp mẫu" và "Dán chuỗi giá" đã nằm ở khối Số liệu ngay
        trên đó, nên không bày lối vào lần hai.
      */}
        {showChart && formula !== undefined && (
          <section className={`${styles.block} ${styles.deferred}`}>
            {/*
              Nút "?" thứ ba. Khối này trước đây là `<h2>` trần trong một flex column, nên nút
              thêm vào sẽ thành một hàng riêng dưới tiêu đề — phải bọc lại bằng `.blockHead`, luật
              đã có sẵn trong file này.

              Lý do có "?" ở đây, và nó là lý do do CHÍNH dự án ghi lại: hai câu gợi ý dưới hình
              (`chart.applyHintReady`, `chart.applyHintTimeAxis`) bị bỏ ngày 14/09/2026 theo yêu cầu
              chủ dự án, và chú thích tại chỗ ở `vi.ts` ghi cái giá phải trả — *"Không còn câu nào
              nói ra điều ấy, nên cú bấm đầu tiên trên những màn đó trông như tính năng không hoạt
              động."* Thêm một điều chưa từng được nói ở đâu: dải quét là ±50% quanh con số đang
              nhập, nên hình có đường cong dù người dùng chỉ nhập một bộ số. Câu mô tả của hình chỉ
              kể SỐ ĐO ("Quét … từ … tới … qua 41 mức"), không nói nghĩa — và từ 14/10/2026 nó
              không còn hiện trên màn (chỉ còn cho trình đọc màn hình, xem `ChartFrame`), nên nút
              này là chỗ duy nhất trên màn giải thích hình.

              Lớp `styles.blockChart` cũ đã gỡ ở đợt 5: nó KHÔNG được khai ở đâu trong CSS, nên thẻ
              này suốt thời gian qua mang `class="block deferred undefined"`. Cùng lượt với
              `styles.blockFormula` ở khối Công thức.
            */}
            <div className={styles.blockHead}>
              <h2 className={styles.blockTitle}>{t('detail.chart')}</h2>
              {/*
                Nút "?" ẩn khi hình đang hiện là một mục theo chuỗi giá ("Phân phối lợi suất",
                "Đường sụt giảm", 21/10/2026): hai mục ấy chưa có chữ, và một khung mở ra trống
                không nói gì tệ hơn không có nút.

                Từ 03/11/2026 nút còn ẩn khi DẠNG đang vẽ không có đoạn chữ (`khoiDangXem` trả
                `undefined`): mỗi dạng một đoạn, và khung không bao giờ in đoạn của dạng khác.
              */}
              {bai?.bieuDo !== undefined &&
              khoiDangXem(bai.bieuDo.khoi, hinhBieuDo, bai.bieuDo.khoiLap) === undefined ? null : (
                <MemoGuideHint
                  className={styles.hintCanhTieuDe}
                  href={`${guidePath(spec.id)}#doc-bieu-do`}
                  nhan={t('guide.hint.chart')}
                  {...(bai === undefined ? {} : { onMo: moDocBieuDo })}
                />
              )}
            </div>
            <BieuDoHoan
              formula={formula}
              inputs={effectiveInputs}
              ctx={ctx}
              level={mode}
              seriesLabel={chartSeriesLabel}
              // KHÔNG thay bằng closure viết trực tiếp ở đây — xem docblock `onApplyPoint` ở trên.
              onApplyPoint={onChartApplyPoint}
              lockedKeys={chartLockedKeys}
              // Cũng không bọc closure: `setHinhBieuDo` giữ nguyên tham chiếu, closure thì không.
              onViewChange={setHinhBieuDo}
            />
          </section>
        )}
        {/* ── 8. Bảng biến ─────────────────────────────────────────────────── */}
        {/*
        Bảng biến và Ví dụ thực tế đi chung MỘT bọc `.aside`, và cái bọc ấy là điều kiện chứ không
        phải cho gọn: nó là phần tử mang `order` ở khổ hẹp (xem chú thích trên `.ask`), mà `Table`
        dựng thêm một `<div>` vùng cuộn bao ngoài nên `className` của `VariableTable` rơi vào chính
        thẻ `<table>` — tức bản thân bảng KHÔNG có chỗ bấu ở tầng con trực tiếp.

        Ở khổ PC cả bọc này nằm cuối cột phải, dưới biểu đồ; ở khổ hẹp nó là một cột dọc cùng nhịp
        `--space-5` với `.detail`, nên điện thoại không đổi một pixel nào.
      */}
        <div className={styles.aside}>
          {/*
            `activeSpec` vẫn là spec của các ô đang có, nhưng bảng chỉ mô tả biến đếm và nhóm 1 của
            nhóm lặp (20/10/2026) — đợt mua vừa thêm KHÔNG thêm hàng nào. Xem `VariableTable.tsx`.
          */}
          <MemoVariableTable
            formula={activeSpec}
            mode={mode}
            {...(chiSoNhan === undefined ? {} : { chiSo: chiSoNhan })}
            className={styles.deferred}
          />

          {/* ── 9. Ví dụ và nguồn — FR-02, FR-04 ─────────────────────────────── */}
          {/*
        Khối Ví dụ in LỜI GIẢI có cấu trúc, cùng thành phần với lời giải bài tập (29/09/2026) — chủ
        dự án: "điều chỉnh lại cách giải thích cho phần Ví dụ thực tế cho giống với cách giải thích
        trong phần bài tập", và "không cho gõ được vào ví dụ thực tế nữa". Nên khối không còn nhận
        `inputs`/`output`/`setValue` của màn: một lời giải mẫu đứng yên, dòng "Áp vào công thức"
        in đúng các con số của ví dụ. Thử số khác thì gõ ở khối Số liệu.

        KHÔNG mang lớp `deferred` — cùng lý do khối Bài tập bỏ nó ngày 25/09/2026: `content-visibility:
        auto` kéo theo `contain: paint`, nên khung "cách tính" bật ra từ hình công thức bị cắt ở
        mép khối.
      */}
          <MemoExampleBlock
            formula={spec}
            {...(viDu === undefined ? {} : { giai: viDu })}
            hinhCongThuc={viDuPicture}
            kyHieu={quizKyHieu}
            {...(viDuCay === undefined ? {} : { thaySoCay: viDuCay })}
          />

          {/*
            ── 9b. Câu hỏi thường gặp (10/11/2026) ─────────────────────────────────
            Sau Ví dụ, trước Nguồn — chủ dự án chọn: đọc xong công thức và ví dụ rồi mới tới thắc mắc.
            `hoiDap` đến từ server nên giữ nguyên tham chiếu giữa các lượt dựng; `memo` bỏ qua khối
            này ở mỗi phím gõ. Công thức chưa có câu nào thì không dựng gì.
          */}
          {hoiDap !== undefined && hoiDap.length > 0 && (
            <MemoFaqBlock items={hoiDap} formulaId={spec.id} className={styles.deferred} />
          )}
        </div>
      </div>

      <MemoSourceBlock sources={spec.source} className={styles.deferred} />

      {/*
        ── Kiểm tra hiểu bài — WF-19 ──────────────────────────────────────────────────────
        Đứng SAU khối Nguồn và trước hai nút kết thúc: người đọc xong công thức, xem ví dụ, biết
        số liệu lấy từ đâu, rồi mới tự soát. Đặt cao hơn là chen ngang việc chính của màn (tính).

        `quiz` cắt sẵn lúc build ở `page.tsx`, nên trang này chỉ mang 1–5 câu của chính nó. Công
        thức chưa có câu nào thì khối tự dựng trạng thái rỗng và nói thẳng lý do — xem `QuizBody`.

        KHÔNG mang lớp `deferred` (bỏ ngày 25/09/2026). `content-visibility: auto` kéo theo
        `contain: paint` kể cả khi khối đang hiện, tức CẮT mọi thứ tràn ra ngoài hộp — và khung
        "cách tính" bật ra từ hình công thức trong lời giải canh theo mép MÀN, nên ở khổ hẹp nó lấn
        ra ngoài mép trái khối và bị cắt mất nửa ký hiệu (chủ dự án chụp khung của `MOS` còn trơ
        chữ "S"). Hoãn dựng hình ở đây cũng chẳng được gì: khối trên trang chỉ là một hàng tiêu đề.

        Từ 26/10/2026 bài làm mở trong POPUP riêng (chủ dự án: _"điều chỉnh phần bài tập của công
        thức thành dạng popup riêng"_): trên trang chỉ còn hàng "BÀI TẬP … Bắt đầu kiểm tra »", câu
        hỏi, tiến độ và tổng kết nằm trong một hộp thoại nổi giữa màn — xem docblock `QuizBody`.
      */}
      {/*
        Khung hướng dẫn bật ra NGAY TẠI nút "?" vừa bấm (03/10/2026).

        Thay cho ngăn kéo trượt từ mép phải của đợt 2 — chủ dự án: *"bấm vào '?' thì có một popup
        xổ ra ở chỗ trỏ chuột ấy chứ không phải là ở slide"*. Lý do đọc được ngay trên màn: một
        tấm dán mép phải không nói được nó trả lời cho CHỖ NÀO, và người bấm dấu hỏi cạnh khối Số
        liệu phải đưa mắt sang đầu kia màn hình để tìm câu trả lời.

        Dựng CÓ ĐIỀU KIỆN chứ không giữ lại như sheet: khung này không phải `<dialog>` nên không
        có `close()` nào để trả tiêu điểm, và nó không giữ trạng thái gì đáng tiếc khi tháo.
      */}
      {bai !== undefined && goiY !== null && (
        <GuideHintPanel
          id={`goi-y-${spec.id}`}
          bai={bai}
          state={goiY}
          onClose={dongGoiY}
          hinh={hinhBieuDo}
          // Số ĐANG HIỆN trong các ô, gồm cả số nạp từ mã và số chảy từ công thức khác — đúng thứ
          // người dùng so với câu "… phiên là khoảng …" trong khung (14/10/2026).
          giaTri={effectiveInputs}
          // Phần ký hiệu trong tên ô mở khung chú thích của thẻ Công thức (28/10/2026): cùng bảng ký
          // hiệu, cùng hình và bước tính dựng sẵn lúc build.
          spec={spec}
          notation={notation}
        />
      )}

      <MemoQuizPanel
        formulaId={spec.id}
        items={quiz?.items ?? KHONG_CAU_HOI}
        hinhCongThuc={quizPicture}
        kyHieu={quizKyHieu}
        onFinish={saveQuizResult}
        className={styles.quizBlock}
      />

      {/*
        Hai lối ra của màn, đứng cạnh nhau ở cuối trang: việc chính ("Lưu vào danh mục") BÊN
        TRÁI, lối rời màn ("Thoát") bên phải — chủ dự án đổi chỗ 24/09/2026.

        Thứ tự này ngược khuôn một form (huỷ trái, việc chính phải) mà chính hàng nút này từng
        theo, và ngược cả `footer` của `BottomSheet`. Ghi ra đây để lần sau không ai "sửa lại
        cho đúng khuôn": đây là quyết định, không phải sót.

        "Lưu vào danh mục" là lối sang tab "Công thức" của màn Danh mục, hiện ở CẢ 111 công thức
        chứ không riêng nhóm có mã: người tính một khoản vay hay một mức phí cũng muốn giữ lại
        kết quả y như người đang định giá một mã.

        Nút Lưu CHUYỂN xuống đây chứ không nhân bản thêm một cái, và đó là điều kiện chứ không
        phải sở thích: `FormulaDetail` có nhiều ca kiểm gọi
        `getByRole('button', { name: t('detail.saveToPortfolio') })` — truy vấn SỐ ÍT. Dựng nút
        thứ hai cùng tên khả truy cập là chúng đỏ hàng loạt vì "found multiple elements", và nặng
        hơn thế: hai nút cùng tên cho cùng một việc là thứ trình đọc màn hình đọc ra hai lần.

        Cỡ mặc định chứ không `sm` như hồi ở hàng nút đầu màn: hai nút này là điểm dừng của cả
        trang, và vùng chạm lấy trọn `--tap-min` thay vì dựa vào `::after` nới ra.
      */}
      <div className={styles.endActions}>
        <Button onClick={openSaveSheet} disabled={!luuDuoc}>
          {t('detail.saveToPortfolio')}
        </Button>
        <Button variant="secondary" onClick={cancelAndLeave}>
          {t('detail.cancel')}
        </Button>
      </div>

      {/*
        Miễn trừ (FR-24) đứng CUỐI MÀN, sau hai nút kết thúc — chủ dự án chốt 15/09/2026: *"nội
        dung cảnh báo cho xuống cuối trang"*. Trước đó nó là dòng đầu thân màn, trên tên công thức,
        theo UI-04 (mức M: miễn trừ trong tầm nhìn đầu tiên của trang có kết quả). Đổi chỗ là
        quyết định sản phẩm, cùng lượt với màn Danh mục.

        Đây vẫn là câu miễn trừ duy nhất của trang: `showsFooterDisclaimer()` trừ trang chi tiết ra,
        nên dải xám chân trang không dựng thêm một lần nữa ngay bên dưới ô này.
      */}
      <DisclaimerBar variant="notice" />

      {/* ── Ba bottom sheet của gói 2.5 — chỉ dựng từ lần mở đầu tiên ────── */}
      {mountedSheets.has('paste') && (
        <PasteImportPanel
          open={sheet === 'paste'}
          // Mở ra là thấy ngay chuỗi màn đang tính — sheet cũng là chỗ SOI lại chuỗi ấy, không
          // riêng cửa nhập. Xem `initialRows` ở PasteImportSheet.
          initialRows={bars ?? undefined}
          onClose={() => {
            setSheet(null);
          }}
          onImport={(result) => {
            // Chuỗi dán tại chỗ cũng chỉ sống trong state của màn — cất lại để nó qua được cú
            // rời màn, cùng đường với ví dụ minh hoạ. Xem `WORKING_SERIES_KEY`.
            workingSourceRef.current = 'paste';
            setNguonChuoi('paste');
            setSeriesCount(result.rows.length);
            // Dán chuỗi thật của riêng mình thì thôi ở trạng thái "ví dụ minh hoạ" — người dùng
            // vừa đưa vào đúng thứ khối minh hoạ tồn tại để thay thế.
            setMarketSeriesOverride(null);
            setExampleLoaded(false);
            // Chuỗi vừa dán là số của CHÍNH người dùng, không phải của mã nào — nhãn mã và
            // viền `↳ HPG` phải tắt cùng lúc, y như lúc nạp ví dụ minh hoạ ở trên. Để sót thì
            // chuỗi tự dán bị dán nhãn mã đang xem và đi vào bảng WF-05 dưới tên mã đó.
            setLoadedPreset(null);
            setPresetFill(null);
            // Chuỗi vừa dán đi thẳng vào ctx để công thức chuỗi tính NGAY — không ghi đè bảng
            // WF-05 đã lưu: dán ở màn chi tiết là thao tác thử nhanh, bảng là dữ liệu người
            // dùng chủ động quản ở /du-lieu/.
            setBars(
              result.rows.map(({ date, open, high, low, close, volume }) => ({
                date,
                open,
                high,
                low,
                close,
                volume,
              })),
            );
          }}
        />
      )}

      {mountedSheets.has('save') && (
        <SaveCalcSheet
          open={sheet === 'save'}
          onClose={() => {
            setSheet(null);
          }}
          formulaName={pick(spec.name)}
          resultText={calcText(output)}
          {...(loadedPreset === null ? {} : { code: loadedPreset })}
          existingNames={savedCalcs.map((item) => item.name)}
          full={savedCalcs.length >= MAX_SAVED_CALCS}
          // Kết quả đang lỗi thì không cho lưu, TRỪ khi đã nạp mã hoặc dùng dữ liệu mẫu — xem `daDungMau`.
          hasResult={output.value !== null}
          allowWithoutResult={daDungMau}
          savedAt={saveStamp}
          onSave={saveCalc}
        />
      )}

      {/*
        Sheet chọn mã — chỉ dựng từ lần bấm "Đổi mã" đầu tiên, và nằm sau ranh giới `next/dynamic`
        để phần gọi danh sách 1.649 mã không rơi vào gói của cả 111 trang (xem TickerPickerPanel).
      */}
      {pickerMounted && (
        <TickerPickerPanel
          open={pickerOpen}
          onClose={closeTickerPicker}
          /*
            Nổi giữa màn ở mọi khổ và đầu tấm gọn dưới 1024px (21/10/2026) — chủ dự án: _"chuyển sang
            màn mới là màn chọn mã thì cũng là dialog giữa"_. Lý do ở docblock hai prop trong
            `TickerPickerSheet`. Tấm Nạp mẫu cùng dáng từng đứng trước nó đã bỏ 09/11/2026.
          */
          placement="center"
          compact
          /*
            Bật đánh dấu "chưa có dữ liệu" — chỉ ở màn này, KHÔNG ở tab Danh mục.
            Ở đây người dùng chọn mã để NẠP SỐ LIỆU vào công thức, nên mã thiếu báo cáo là vô dụng
            và phải nói trước khi họ bấm. Ở Danh mục thì họ chỉ cần THỊ GIÁ — thêm một mã không có
            báo cáo vào danh mục là hoàn toàn hợp lệ, dán nhãn ở đó là nói sai.
          */
          markUnusableAsOf={asOf}
          {...(dieuKienChuoi === null ? {} : { dieuKienChuoi: pick(dieuKienChuoi) })}
          onPick={(ticker) => {
            pickTicker(ticker.code);
          }}
        />
      )}

      {/* Chuỗi kết quả dạng chữ, để bộ kiểm tự động soi được mà không phải đọc DOM lồng nhau. */}
      <span className="visually-hidden" data-testid="result-text">
        {calcText(output)}
      </span>
    </div>
  );
}

/**
 * Chỉ xảy ra nếu ai đó thêm `FormulaSpec` vào Registry mà quên hàm tính. Cấu trúc
 * `FormulaModule` khiến chuyện này gần như không thể, nhưng vẫn phải có lối ra không ném lỗi.
 */
const MISSING_CALCULATOR = {
  code: 'INCOMPLETE_INPUT',
  message: {
    vi: 'Công thức này chưa có phần tính toán.',
    en: 'This formula has no calculator yet.',
  },
  fix: {
    vi: 'Đây là lỗi của chúng tôi, không phải của bạn. Vui lòng thử công thức khác.',
    en: 'This is our mistake, not yours. Please try another formula.',
  },
} as const;

/**
 * Biểu đồ chạy sau một nhịp (28/10/2026) — giữ `useDeferredValue` RIÊNG cho biểu đồ.
 *
 * Màn đưa `effectiveInputs` mới vào ở mọi lượt; vỏ này giữ bản hoãn của nó, tính `chartOutput`
 * theo đúng bản hoãn (kết quả MỚI kèm số liệu CŨ là hình một đằng, câu mô tả một nẻo — xem docblock
 * ở chỗ dùng), rồi mới đưa xuống `FormulaChart`. Bọc `memo` là điều kiện chứ không phải trang trí:
 * khi giá trị hoãn tới, React chỉ dựng lại vỏ này và biểu đồ, không chạy lại cả màn chi tiết lần
 * thứ hai. Mọi prop phải giữ tham chiếu ổn định giữa các lượt (`onChartApplyPoint`,
 * `chartLockedKeys`, `setHinhBieuDo`, `ctx`), y như luật đã có của `memo(FormulaChart)`.
 */
const BieuDoHoan = memo(function BieuDoHoan({
  formula,
  inputs,
  ctx,
  level,
  seriesLabel,
  onApplyPoint,
  lockedKeys,
  onViewChange,
}: {
  formula: FormulaModule;
  inputs: CalcInputs;
  ctx: CalcContext;
  level: FormulaSpec['level'];
  seriesLabel: string | undefined;
  onApplyPoint: (key: string, value: number) => void;
  lockedKeys: ReadonlySet<string> | undefined;
  onViewChange: (hinh: HinhDangXem) => void;
}) {
  const chartInputs = useDeferredValue(inputs);
  const chartOutput = useMemo<CalcOutput>(
    () => runFormula(formula, chartInputs, ctx),
    [formula, chartInputs, ctx],
  );
  return (
    <FormulaChart
      formula={formula}
      inputs={chartInputs}
      ctx={ctx}
      output={chartOutput}
      level={level}
      {...(seriesLabel === undefined ? {} : { seriesLabel })}
      onApplyPoint={onApplyPoint}
      {...(lockedKeys === undefined ? {} : { lockedKeys })}
      onViewChange={onViewChange}
    />
  );
});
