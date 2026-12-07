/**
 * Cửa NẠP TRỄ của bộ mẫu số thật (07/12/2026).
 *
 * Bộ mẫu chở ~69 kB gzip giá thật của 27 mã (`src/data/preset-bars.generated.ts`). Màn nào cần nó
 * thì `import()` module này lúc người dùng bấm "Nạp mẫu", không import tĩnh: import tĩnh là đặt
 * 69 kB vào lượt tải đầu của màn ấy. Không xuất qua barrel `@/application` ở dạng giá trị mới nào:
 * barrel vẫn xuất `defaultPresetPicks` cho test, và tree-shaking bỏ nó ở màn không gọi.
 */

export { defaultPresetPicks } from '@/data';
