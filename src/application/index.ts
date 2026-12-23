/**
 * Tầng APPLICATION — cửa duy nhất để tầng giao diện chạm vào Domain (CON-03).
 *
 * src/app và src/ui bị ESLint chặn không cho import thẳng @/core hay @/data.
 * Muốn dùng gì ở Domain thì mở cửa ra đây.
 *
 * Đây là barrel CHỌN LỌC, không phải `export *`: thêm từng thứ một, có chủ đích.
 *
 * Phần React (context, hook) KHÔNG nằm ở đây mà có đường dẫn riêng, để trang chạy phía
 * máy chủ như `sitemap.ts` không phải kéo theo React:
 *   @/application/preferences-context · @/application/use-online-status · @/application/use-list-params
 *   @/application/use-list-url-state · @/application/list-url-sync · @/application/use-ticker-list
 *
 * Module 'use client' nào lọt vào đây là nằm trên lượt tải đầu của MỌI trang, vì layout (server)
 * import barrel này và Next gom mọi module 'use client' nó gặp TRƯỚC khi tree-shake. Đo 07/12/2026:
 * `useTickerList` re-export ở đây kéo khách Finbox và kho danh sách mã (~3,3 kB gzip) vào cả trang /
 * lẫn 111 trang chi tiết; tách ra đường riêng thì hết.
 *
 * Khung "cách tính" của 111 công thức cũng có đường riêng, `@/application/how-to`, nhưng vì lý do
 * ngược lại: nó CHỈ được đọc lúc build (`page.tsx`), và xuất qua đây là đẩy toàn bộ chữ của nó vào
 * gói JS của mọi trang. Xem docblock của file ấy.
 */

// ── Kiểu dữ liệu nền ────────────────────────────────────────────────────────
export type {
  Bilingual,
  CalcOutput,
  CalcWarning,
  ControlType,
  Level,
  MarketConstant,
  VariableOption,
  VariableSpec,
  WarningCode,
} from '@/core/types';

// ── CalcOutput & bất biến FR-06 ─────────────────────────────────────────────
export { clampToSpec, fail, inherited, isCalculated, ok, snapToStep } from '@/core/calc-output';

// ── Định dạng số theo quy ước Việt Nam (CON-05) ─────────────────────────────
export type { FormatNumberOptions, UnitScaleId } from '@/core/format';
export {
  INPUT_MAX_DECIMALS,
  NO_VALUE,
  UNIT_SCALES,
  draftViNumber,
  englishNumberToVi,
  findUnitScale,
  formatCalcOutput,
  formatIsoDate,
  formatNumber,
  formatValueWithUnit,
  keepViNumberChars,
  labelInEnglish,
  parseViNumber,
  rawViNumber,
  scaleToDong,
  scaleToUnit,
  unitLabel,
} from '@/core/format';

/*
 * ── Dòng thay số của khối gộp ở khổ PC (01/10/2026, vẽ thành hình từ 05/10/2026) ────────────
 *
 * Mộ chí: `fillSubstitution` — phép thay chữ sinh ra một DÒNG như
 * `800.000.000 × 9,5 ÷ 100 ÷ 12 × (1 + 9,5 ÷ 100 ÷ 12)^(20 × 12) ÷ (…)`. Chủ dự án chụp màn ngày
 * 05/10/2026 và gọi nó là *"hiển thị quá loạn khiến tôi là người code cũng khó hiểu"*. Dòng ấy nay
 * là một HÌNH VẼ: phân số xếp tầng, số mũ nổi lên, đúng hình công thức ở trên nó.
 *
 * Đừng dựng lại. In một công thức thành chữ một dòng là lỗi đã bị chụp màn BA LẦN — dòng "Áp vào
 * công thức" của bài tập (29/09), của khối Ví dụ thực tế (cùng ngày), rồi dòng này.
 *
 * `substitutionShape` dựng cây lúc build và nằm ở `@/application/thay-so` (không qua barrel, vì nó
 * kéo theo bộ phân tích cú pháp); `datSoThaySo` đặt số lúc chạy và đi qua đây vì nó nhẹ.
 */
export type { DanXuatCay, DongThaySo, LapCay, ThaySoCay } from '@/core/substitution-cay';
export { chuTiLe, datSoThaySo } from '@/core/substitution-cay';
export { giaTriKetQua } from '@/core/substitution';

// ── Trạng thái ô nhập — 5 trạng thái WF-16 (gói 2.3.1) ──────────────────────
export type { InputState, InputStateArgs, InputStateResult } from '@/core/input-state';
export {
  STATE_PRIORITY,
  commitValue,
  isLockedForMode,
  isOutOfRange,
  outOfRangeNote,
  resolveInputState,
} from '@/core/input-state';

// ── Ô nhập móc nối — FR-15 (gói 2.3.4) ──────────────────────────────────────
export type { LinkedArgs, LinkedMode, LinkedResult, LinkedUpstream } from '@/core/linked-input';
export {
  linkedInputs,
  linkedWarning,
  missingLinkedLabels,
  resolveLinked,
  startOverrideValue,
} from '@/core/linked-input';

// ── Cửa sổ hiển thị của danh sách ảo hoá — WF-02 (gói 3.1.2) ────────────────
export type { VirtualWindow, VirtualWindowArgs } from '@/core/virtual-window';
export {
  DEFAULT_OVERSCAN,
  VIRTUALIZE_THRESHOLD,
  shouldVirtualize,
  windowRange,
} from '@/core/virtual-window';

// ── Dải luồng móc nối — WF-04 (gói 2.4.6) ───────────────────────────────────
/*
 * `buildFlowChain()` nay chỉ có nơi gọi ở trong Domain (`runChain`), nên cửa này mở cho TẦNG
 * TRÊN thì không còn ai bước qua — hình vẽ của khối chuỗi đã bỏ 16/09/2026. Giữ nguyên kiểu
 * `FlowChain`/`FlowStep` vì `ChainResult` chép lại trường của chúng.
 */
export type { FlowChain, FlowStep } from '@/core/flow-chain';

// ── Danh mục cá nhân — WF-06 (gói 3.4.1) ────────────────────────────────────
export type {
  Holding,
  HoldingLot,
  HoldingValue,
  PortfolioSummary,
  PriceState,
} from '@/core/portfolio';
export { loCuaMa, summarisePortfolio, tongHopLo, valueHoldings } from '@/core/portfolio';
export type { VaiOHolding } from './holding-inputs';
export { O_NHAN_SO_DANH_MUC, holdingInputs, homNayIso } from './holding-inputs';

// ── Phép tính đã lưu — tab "Công thức" của WF-06 ────────────────────────────
export type { DisplayCalcNameInput, SuggestCalcNameInput } from '@/core/saved-calc-name';
export {
  MAX_SAVED_NAME,
  calcNameKey,
  displayCalcName,
  suggestCalcNames,
} from '@/core/saved-calc-name';

// ── Chuỗi giá OHLCV sửa tay — WF-05 (gói 3.3.1) ─────────────────────────────
export type {
  RowCheck,
  RowIssue,
  RowIssueCode,
  SeriesCheck,
  SeriesDate,
  SeriesRow,
} from '@/core/price-series';
export {
  checkRow,
  checkSeries,
  closesOf,
  displaySeriesDate,
  emptyRow,
  keepSeriesDateChars,
  parseSeriesDate,
  sortRowsByDate,
  toCsv,
  withSeriesDateSlashes,
} from '@/core/price-series';

// ── Một ngày đơn do người dùng gõ: ngày mua, ngày dòng tiền — xem docblock của file ──
export {
  dateTextOf,
  isIsoDay,
  parseDateText,
  settledDateValue,
  typedDateValue,
} from '@/core/date-text';

// ── Dòng tiền có ngày sửa tay — thân riêng của XIRR (gói WBS 3.3.1) ─────────
export type {
  Cashflow,
  CashflowIssueCode,
  CashflowRow,
  CashflowRowCheck,
  CashflowRowIssue,
  CashflowSeriesCheck,
} from '@/core/cashflow-series';
export {
  cashflowsOf,
  checkCashflowRow,
  checkCashflowSeries,
  emptyCashflowRow,
} from '@/core/cashflow-series';

// ── Dán dữ liệu từ Excel / CSV — WF-11 (gói 2.5.2) ──────────────────────────
export type {
  ColumnKind,
  FittedTable,
  NumberStyle,
  PasteResult,
  PasteTable,
  PriceBar,
  RowOrder,
  SeriesColumnKind,
  SkippedRow,
} from '@/core/paste-import';
export {
  COLUMN_LABELS,
  MAX_PASTE_LINES,
  SERIES_COLUMNS,
  closeSeries,
  detectDelimiter,
  detectNumberStyle,
  fitToSeriesColumns,
  guessColumns,
  mergeRowsByDate,
  orderOf,
  parseCellNumber,
  parseCells,
  parsePaste,
  splitPasteTable,
  summarizeSkipped,
} from '@/core/paste-import';

// ── Nội dung file xuất — WF-12 (gói 2.5.3) ──────────────────────────────────
// Chỉ KIỂU qua barrel: bộ dựng nội dung kéo theo hai file nhóm công thức, nên chỉ chunk PDF nạp trễ
// được lấy nó, qua `@/application/export-document` (17/11/2026).
export type {
  ExportBlock,
  ExportColumn,
  ExportData,
  ExportDocument,
  ExportOptions,
} from '@/core/export-content';
export { DISCLAIMER_VI } from '@/core/disclaimer';

// ── Bộ số liệu mẫu qua DataProvider — WF-10 (gói 2.5.1, FR-17) ──────────────
export type { DailyBar, DataProvider, Fundamentals, Preset, PresetPick } from '@/data';
export {
  PICK_COUNT,
  PRESET_CONTRACT_VERSION,
  SAMPLE_DATA,
  SAMPLE_SHAPE_PRESET,
  VN_INDEX_BARS,
  WF10_CODES,
  createStaticProvider,
  defaultPresetPicks,
  hasDraftData,
  hasDraftMarketSeries,
  pickPresetsFor,
  presetFillableKeys,
  presetInputs,
  presetRealKeys,
  seriesMatchesVnIndex,
} from '@/data';

// ── Số liệu thị trường lúc chạy — gói "Danh mục dùng số liệu thật" ──────────
// Cổng THỨ HAI, tách khỏi `DataProvider` đồng bộ ở trên; xem `src/data/finbox/types.ts`.
export type {
  FeedFailureKind,
  LivePresetFormula,
  MarketFeed,
  TickerRef,
  TickerSnapshot,
} from '@/data';
export {
  LIVE_PRESET_FORMULAS,
  MARKET_FEED,
  MarketFeedError,
  createStubFeed,
  isAbortError,
  presetFromSnapshot,
} from '@/data';

export type { TickerListStatus, UseTickerListResult } from './use-ticker-list';

export type { CachedTickerList } from './ticker-list-store';
export {
  TICKER_LIST_KEY,
  TICKER_LIST_TTL_MS,
  isTickerListFresh,
  parseCachedTickers,
  serializeCachedTickers,
} from './ticker-list-store';

export type { CachedPrices, CachedQuote } from './price-cache-store';
export {
  PRICE_CACHE_KEY,
  PRICE_CACHE_TTL_MS,
  isPriceCacheFresh,
  oldestAsOf,
  parseCachedPrices,
  serializeCachedPrices,
} from './price-cache-store';

// ── Bộ máy tính toán — chạy một công thức (nền cho nhánh 3 và 5) ────────────
export type { CalcContext, CalcFn, CalcInputs, CalcValues, FormulaModule } from '@/core/calc';
export { missingInputLabels, needsPriceSeries, resolveRepeat, runFormula } from '@/core/calc';
export { dieuKienChuoiThieu } from '@/core/calc';

/*
 * ── Nhóm ô lặp — công thức có số ô nhập do người dùng thêm bớt (13/10/2026) ──
 * Đi THẲNG tới file lá `registry/repeat`, không vòng qua `@/core/registry`: khung "?" của bài hướng
 * dẫn (`ui/guide`) cần `fillRepeat` và `repeatIndexIn`, mà cửa gom kia kéo theo cả thư viện công
 * thức.
 */
export type { RepeatControls, RepeatLimits } from '@/core/registry/repeat';
export {
  addRepeatGroup,
  fillRepeat,
  isLaterRepeatSlot,
  removeRepeatGroup,
  repeatControls,
  repeatIndexIn,
  resolveRepeatSpec,
} from '@/core/registry/repeat';

/*
 * ── Ô nhập → dòng bảng ký hiệu (28/10/2026) ──
 * Phần ký hiệu trong tên ô ở khung "Lấy số liệu ở đâu" là điểm chạm mở khung chú thích của dòng ấy.
 * File lá, không kéo theo thư viện công thức.
 */
export type { ChiSoKyHieu, KhucNhan, NhanChiSo, NhanCoKyHieu } from '@/core/o-ky-hieu';
export { bangChiSo, chiSoCuaPhang, nhanCoKyHieu, tachNhanChiSo } from '@/core/o-ky-hieu';

// ── Chạy cả một chuỗi công thức nối nhau — FR-15 (gói 5.2.3) ────────────────
export type { ChainField, ChainInputs, ChainOverrides, ChainResult, ChainStep } from '@/core/calc';
export { chainFor, runChain } from '@/core/calc';

// ── Biểu đồ — FR-07, FR-08 (nhánh 4) ────────────────────────────────────────
/*
 * Chỉ mở ra những gì `src/ui/charts` thật sự gọi. `sweepPoints`, `rankSweepVariables`,
 * `sweepDomain`, `niceAxis` cố ý KHÔNG có ở đây: chúng là nội bộ của `buildChartModel()`, và
 * barrel càng hẹp thì rung cây càng sạch (xem `sideEffects` trong package.json).
 */
export type {
  BreakdownBar,
  CandleBar,
  CandleModel,
  CandleRange,
  ChartArgs,
  ChartAxis,
  ChartKind,
  ChartModel,
  ChartPoint,
  ChartTable,
  ChartTick,
  ChartSeries,
  ColumnChart,
  ColumnGroup,
  ColumnLine,
  ColumnPath,
  DangVe,
  DrawableChart,
  GaugeChart,
  GaugeZone,
  HistogramChart,
  LineChart,
  NiceAxis,
  PhanVanhKhuyen,
  ReferenceLine,
  ScatterChart,
  SeriesTone,
  SweepOption,
  ViewBoxRect,
  WaterfallChart,
} from '@/core/chart';
export {
  CANDLE_RANGE_SESSIONS,
  CHART_TABLE_ROWS,
  CLOSE_PRICE_KEY,
  COLUMNS_KEY,
  COMPOSITION_KEY,
  GAUGE_KEY,
  PRIMARY_SERIES_KEY,
  areaPath,
  buildCandleModel,
  buildChartModel,
  dangVeCuaHinh,
  dangVeHieuLuc,
  fixed,
  gapsOf,
  laHinhChuoiGia,
  linePath,
  lonePoints,
  linearScale,
  lyDoKhongVeDang,
  nearestPointByX,
  pointerToViewBox,
  seriesOf,
  stepPath,
  sweepCandidates,
  vanhKhuyen,
} from '@/core/chart';

// ── Thư viện công thức — đủ 111 / 111 ───────────────────────────────────────
export { FORMULA_MODULES, findFormulaModule } from '@/core/formulas';
/*
 * Bảng nhóm (28/10/2026): `page.tsx` hỏi nhóm lúc build, `FormulaDetailHost` nạp động đúng nhóm ấy.
 * Không component client nào được nhập `FORMULA_GROUPS` (nó kéo cả 17 nhóm, đúng thứ cần tránh);
 * kiểu `FormulaGroupKey` thì được, vì bị xoá lúc biên dịch.
 */
export type { FormulaGroupKey } from '@/core/formulas';
export { FORMULA_GROUPS, chainGroupsOf, groupOfFormula } from '@/core/formulas';

// Hằng số thị trường một công thức tra — khối minh bạch nguồn số của màn chi tiết
export { constantsUsedBy } from '@/core/formulas';
// …và giá trị số học của chính các hằng số ấy, để dải thay số đặt vào hình (13/10/2026)
export { substitutionConstants } from '@/core/formulas';

// Bóc tách phí & thuế — khối chính của WF-08 (gói 3.2.3)
export type { FeeBreakdown, FeeBreakdownRow } from '@/core/formulas';
export { buildFeeBreakdown } from '@/core/formulas';

// Lịch trả nợ — khối chính của WF-14 (gói 3.2.4)
export type { AmortisationRow, LoanMethod, ScheduleCell } from '@/core/formulas';
export {
  SCHEDULE_GAP,
  amortisationFor,
  condenseSchedule,
  condenseWithGaps,
  methodOf,
} from '@/core/formulas';

// Chuỗi giá của ví dụ nạp trễ (14/12/2026): màn chi tiết hỏi "có ví dụ chuỗi không" mà không đọc
// mảng, và nạp bảng 250 phiên chỉ khi bấm nút ví dụ. Lấy từ file lá, không qua barrel nhóm.
export {
  coChuoiThiTruong,
  coChuoiViDu,
  daNapChuoiViDu,
  napChuoiViDu,
} from '@/core/formulas/chuoi-vi-du';

// ── Catalog cảnh báo tiếng Việt (WF-15) ─────────────────────────────────────
export {
  WARNING_CODES,
  WARNING_LABELS,
  divideByZero,
  incompleteInput,
  inheritedFrom,
  meaningless,
  missingSeries,
  modelViolation,
} from '@/core/warnings';

// ── Formula Registry ────────────────────────────────────────────────────────
export type {
  Category,
  ChartType,
  Explanation,
  ExampleDataset,
  FormulaDependency,
  FormulaExample,
  FormulaSource,
  FormulaSpec,
  FormulaSummary,
  FormulaTestCase,
  HighlightPart,
  Registry,
  RegistryIssue,
  SearchLang,
  SearchMatch,
  Segment,
} from '@/core/registry';

export {
  CATEGORIES,
  /**
   * ĐẦY ĐỦ metadata — nặng, kéo theo diễn giải và hàm tính của mọi công thức.
   * Chỉ dùng ở màn chi tiết và sitemap. Màn duyệt/tìm dùng `FORMULA_SUMMARIES`.
   */
  FORMULAS,
  /** Chỉ mục nhẹ cho màn duyệt và tìm — xem `formulas/summaries.generated.ts`. */
  FORMULA_SUMMARIES,
  categoriesOf,
  countByCategory,
  countByCategoryFor,
  countBySegmentFor,
  countHiddenByLevel,
  createRegistry,
  defaultInputs,
  expectedCountOf,
  featuredFormulas,
  findCategory,
  descriptionHitParts,
  formulasForLevel,
  hasSearchTerms,
  highlightParts,
  // Xếp MỘT công thức vào tầng khớp, cho nơi cần LỌC một danh sách đã có thứ tự riêng thay vì sắp
  // lại theo độ liên quan (xem `FormulaForTickerSheet`).
  matchFormula,
  normalizeVi,
  searchFormulas,
  selectFormulas,
  tokenize,
  variablesForLevel,
} from '@/core/registry';

// ── MarketConfig — thuế & phí (CON-10) ──────────────────────────────────────
export type {
  FeeSchedule,
  MarketConfig,
  MarketConstantKey,
  TypedMarketConstant,
} from '@/core/market';

export {
  MARKET_CONFIG,
  constantsAsOf,
  findSchedule,
  resolveConstant,
  resolveRate,
  resolveValue,
  scheduleOrDefault,
} from '@/core/market';

// ── Khung ứng dụng (gói 1.4.1) ──────────────────────────────────────────────
export type { Locale, MessageKey } from './i18n';
export { LOCALES, isLocale, missingKeys, pick, t } from './i18n';

export {
  CASHFLOW_DRAFT_KEY,
  parseCashflowDraft,
  serializeCashflowDraft,
} from './cashflow-draft-store';

// ── Link chia sẻ mang theo bộ số liệu đang nhập ────────────────────────────
export {
  SHARE_CASHFLOWS_PARAM,
  SHARE_INPUTS_PARAM,
  decodeShareCashflows,
  decodeShareInputs,
  encodeShareCashflows,
  encodeShareInputs,
} from './share-inputs';

/*
 * Bài hướng dẫn từng công thức (WF-21) — barrel chỉ xuất KIỂU, và đi thẳng tới module LÁ
 * `@/core/huong-dan/types`. `export type` bị xoá lúc biên dịch nên không sinh import runtime nào;
 * phần chạy được nằm sau cửa chỉ-lúc-build `@/application/huong-dan`, vì dựng một bài phải chạy
 * `calc` hàng trăm lượt. Cùng nếp kiểu câu hỏi đi qua `@/core/quiz/types`.
 */
export type {
  BaiHuongDan,
  BaiRiengDaChuan,
  /* Các kiểu của mục "Đọc biểu đồ" (13/10/2026) — module lá xuất lại, barrel không với sâu hơn. */
  DangDoc,
  HinhDangXem,
  KhoiBieuDoBai,
  KhoiLapBai,
  MucBieuDoBai,
  MucId,
  ONhapHuongDan,
  ThongSoO,
} from '@/core/huong-dan/types';
/*
 * Hàm duy nhất của bài hướng dẫn chạy ở máy khách: điền số đang có trong ô vào câu (14/10/2026).
 * Đi đúng lối module lá như các kiểu trên — xem docblock của nó ở `@/core/huong-dan/types`.
 */
export { dienCau } from '@/core/huong-dan/types';

export type { HeaderBackLink, NavItem, NavKey, RouteKey } from './routes';
export {
  FORMULA_LIST_ANCHOR,
  NAV_ITEMS,
  ROUTES,
  SAVED_CALCS_ANCHOR,
  savedCalcsPath,
  activeRouteKey,
  backLinkFor,
  formulaListPath,
  formulaPath,
  guideFormulaId,
  guidePath,
  headerHasScreenActions,
  headerTitleKey,
  isSettingsPath,
  SETTINGS_ENABLED,
  showsFooterDisclaimer,
} from './routes';

// Mười sáu ô (bày trước tám, chín khi lưới ba cột) của khối "Công thức dùng hằng ngày" (FR-20)
export {
  DAILY_SHELF_IDS,
  DAILY_SHELF_OPEN_KEY,
  DAILY_SHELF_PREVIEW,
  DAILY_SHELF_PREVIEW_3_COLS,
  dailyShelfFormulas,
} from './daily-shelf';

export type { Preferences, Theme } from './preferences';
export { DEFAULT_PREFERENCES, PREFERENCES_STORAGE_KEY } from './preferences';

// Chip “Tìm gần đây” — một kho chung cho hai ô tìm, kèm kho cũ của trang chủ chờ gộp
// (xem docblock `recent-searches.ts`)
export {
  LEGACY_HOME_RECENT_SEARCHES_KEY,
  MAX_RECENT_SEARCHES,
  RECENT_SEARCHES_KEY,
  addRecentSearch,
  localizeRecentSearches,
  mergeRecentSearches,
  parseRecentSearches,
  recentSearchChips,
  removeRecentSearch,
  serializeRecentSearches,
} from './recent-searches';
export type { RecentSearchChip } from './recent-searches';

// Bản nháp ô nhập — giữ số người dùng đã gõ qua cú điều hướng rời màn chi tiết
export type { InputDraft } from './input-draft-store';
export {
  INPUT_DRAFT_KEY,
  INPUT_DRAFT_TTL_MS,
  MAX_DRAFTS,
  draftFor,
  parseInputDrafts,
  putDraft,
  removeDraft,
  serializeInputDrafts,
} from './input-draft-store';

// Lịch sử mở công thức — cá nhân hoá khối "Công thức dùng hằng ngày" ở đầu màn Công thức (FR-20)
// và hai cách sắp xếp "Vừa xem gần đây" / "Hay dùng nhất" của danh sách (`usageOrderMap`).
export type { FormulaUsage, RankFeaturedInput } from './formula-usage';
export {
  FORMULA_USAGE_KEY,
  MAX_USAGE_COUNT,
  MAX_USAGE_ENTRIES,
  PERSONAL_SLOTS,
  USAGE_HALF_LIFE_MS,
  USAGE_MIN_SCORE,
  parseFormulaUsage,
  rankFeaturedIds,
  recordFormulaUsage,
  sameOrder,
  serializeFormulaUsage,
  usageOrderMap,
  usageScore,
} from './formula-usage';

// KIỂU của câu hỏi kiểm tra hiểu bài đi qua đây được, vì `export type` bị xoá hẳn lúc biên dịch
// nên không sinh dòng import runtime nào — giao diện cần kiểu để nhận prop. DỮ LIỆU thì không:
// `QUIZ_ITEMS` và `quizFor` chỉ có ở `@/application/quiz`, đọc lúc build. Xem docblock file ấy.
export type {
  QuizChoiceKey,
  QuizChonNhieu,
  QuizDienSo,
  QuizEvidence,
  QuizFormat,
  QuizItem,
  QuizKind,
  QuizSource,
  QuizSourceKind,
  QuizText,
  QuizTolerance,
  QuizTracNghiem,
} from '@/core/quiz';

// Hai HÀM này đi qua barrel được, khác với `quizFor`/`QUIZ_ITEMS`: chúng nằm ở `@/core/quiz/types`,
// một module LÁ không import gì cả. Lấy qua đường sâu ấy thay vì qua `@/core/quiz` là cố ý — chỉ
// mục kéo theo cả 229 câu, còn đây chỉ là hai phép tính thuần vài dòng. Giao diện cần chúng để
// chấm câu `chon-nhieu` mà không phải chép lại luật chấm.
//
// `isAccepted` KHÔNG còn dùng để chấm câu `dien-so`: từ 24/09/2026 dạng ấy chấm VỊ TRÍ của từng số
// liệu chứ không chấm kết quả, và phép so từng ô là `blankAccepts` ở `@/application/quiz-math`.
// Nó ở lại vì cửa gác trong `quiz.test.ts` vẫn dùng để đối chiếu dòng công thức tính lại với
// `expected`.
export { hasChoices, isAccepted } from '@/core/quiz/types';

// KIỂU lời giải của khối Ví dụ thực tế (29/09/2026) — cùng lý do với kiểu câu hỏi ở trên: giao diện
// cần kiểu để nhận prop, còn DỮ LIỆU chỉ có ở `@/application/vi-du`, đọc lúc build. Lấy từ module lá
// `@/core/vi-du/types`, không từ chỉ mục (chỉ mục kéo theo chữ của cả 111 ví dụ).
export type { ViDuGiai, ViDuNguon } from '@/core/vi-du/types';

// KIỂU câu hỏi thường gặp (10/11/2026) — cùng lẽ: dữ liệu chỉ có ở `@/application/hoi-dap`, đọc lúc
// build; giao diện chỉ cần kiểu để nhận prop.
export type { CauHoiThuongGap, NguonTraLoi, NoiHoiNguon } from '@/core/hoi-dap/types';

export type { QuizProgress } from './quiz-progress';
export {
  MAX_QUIZ_ENTRIES,
  QUIZ_PROGRESS_KEY,
  parseQuizProgress,
  progressFor,
  recordQuizResult,
  serializeQuizProgress,
} from './quiz-progress';

export {
  MAX_HOLDINGS,
  MAX_LOTS,
  PORTFOLIO_KEY,
  addHolding,
  parseHoldings,
  removeHolding,
  removeLot,
  serializeHoldings,
  updateHolding,
} from './portfolio-store';

// Kho MÃ CHỜ SỐ LIỆU — mã lấy từ watchlist Finbox về, chưa có số lượng và giá vốn (13/10/2026).
export type { ImportResult } from './portfolio-pending-store';
export {
  PENDING_KEY,
  importCodes,
  parsePendingCodes,
  reconcilePending,
  removePendingCode,
  serializePendingCodes,
  splitCodeList,
} from './portfolio-pending-store';

// Sắp xếp bảng Mã theo tiêu đề cột, và kho nhớ cách sắp trên máy (14/10/2026).
export type { HoldingSort, HoldingSortKey, SortDirection } from './portfolio-sort';
export {
  HOLDING_SORT_KEYS,
  PORTFOLIO_SORT_KEY,
  effectiveHoldingSort,
  nextHoldingSort,
  parseHoldingSort,
  serializeHoldingSort,
  sortHoldingRows,
  sortPendingCodes,
} from './portfolio-sort';

// Sắp xếp bảng Công thức (phép tính đã lưu) theo tiêu đề cột, và kho nhớ cách sắp (14/10/2026).
export type { SavedSort, SavedSortFields, SavedSortKey } from './saved-calc-sort';
export {
  DEFAULT_SAVED_SORT,
  SAVED_SORT_KEY,
  SAVED_SORT_KEYS,
  isDefaultSavedSort,
  nextSavedSort,
  parseSavedSort,
  serializeSavedSort,
  sortSavedRows,
} from './saved-calc-sort';

export type { SavedCalc } from './saved-calc-store';
export {
  MAX_SAVED_CALCS,
  SAVED_CALCS_KEY,
  addSavedCalc,
  parseSavedCalcs,
  removeSavedCalc,
  renameSavedCalc,
  savedCalcId,
  serializeSavedCalcs,
} from './saved-calc-store';

/* Xin trình duyệt giữ kho lâu dài — gọi ngay sau một cú Lưu, xem docblock. */
export { requestPersistentStorage } from './persistent-storage';

export type { BackContext, Origin, OriginAnchor } from './origin-screen';
export {
  ORIGIN_HOLD_KEY,
  ORIGIN_KEY,
  ORIGIN_PREV_KEY,
  ORIGIN_RESTORE_KEY,
  anchoredScrollY,
  backTarget,
  matchOrigin,
  originPath,
  originToStore,
  parseOrigin,
} from './origin-screen';

/* Bà con gần với `origin-screen` nhưng KHÔNG cùng vai — xem docblock đầu file ấy. */
export type { FormulaOrigin } from './formula-origin';
export { FORMULA_ORIGIN_KEY, formulaOriginToStore, parseFormulaOrigin } from './formula-origin';

/* Ranh giới của một lượt xem công thức — vào lại thì về mặc định, xem docblock đầu file ấy. */
export { FORMULA_VISIT_KEY, parseFormulaVisit, visitContinuesAt } from './formula-visit';

/* Chuỗi móc nối giữ số qua các màn của cùng chuỗi — xem docblock đầu file ấy. */
export type { StoredOverrides } from './chain-visit';
export {
  CHAIN_ANCESTORS,
  CHAIN_FORMULA_IDS,
  CHAIN_OVERRIDES_KEY,
  chainMembersOf,
  isChainFormula,
  parseStoredOverrides,
  sameChain,
  serializeStoredOverrides,
} from './chain-visit';

export type { ActiveTicker } from './active-ticker';
export {
  ACTIVE_TICKER_KEY,
  isTickerCode,
  parseActiveTicker,
  serializeActiveTicker,
} from './active-ticker';

export type { StoredSeries, WorkingSeries, WorkingSeriesSource } from './price-series-store';
export {
  MAX_SERIES_ROWS,
  PRICE_SERIES_KEY,
  SERIES_BEFORE_KEY,
  SERIES_USE_KEY,
  WORKING_SERIES_KEY,
  appendRow,
  parseStoredSeries,
  parseWorkingSeries,
  removeRow,
  serializeStoredSeries,
  serializeWorkingSeries,
  updateRow,
} from './price-series-store';

export type { ListParams, ListSort, SegmentFilter } from './url-state';
export {
  CLEARED_SELECT_FILTERS,
  DEFAULT_LIST_PARAMS,
  hasSelectFilters,
  isDefaultListParams,
  listParamsFromSearch,
  listParamsToQuery,
  parseListParams,
  sameListParams,
  serializeListParams,
} from './url-state';
