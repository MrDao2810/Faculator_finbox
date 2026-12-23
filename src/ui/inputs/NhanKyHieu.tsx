import type { ReactNode } from 'react';

import { chiSoCuaPhang, tachNhanChiSo, type ChiSoKyHieu } from '@/application';

import styles from './NhanKyHieu.module.css';

/** Bảng "ký hiệu viết liền → gốc + chỉ số dưới" của công thức đang xem (`NotationView.chiSo`). */
export type BangChiSo = Readonly<Record<string, ChiSoKyHieu>>;

/**
 * Tên ô có ký hiệu ở ngoặc cuối, vẽ chỉ số dưới như hình công thức (sheet 197, 23/12/2026): 'Chi phí nợ
 * vay (rd)' thành "Chi phí nợ vay (r" + d nhỏ + ")". Chữ đọc ra không đổi ("rd"), nên tên truy cập của ô
 * và mọi chỗ tìm ô theo tên vẫn đúng. Không có bảng, hay ngoặc cuối không phải ký hiệu có chỉ số dưới,
 * thì trả nguyên chuỗi.
 */
export function NhanKyHieu({ nhan, bang }: { nhan: string; bang?: BangChiSo }): ReactNode {
  if (bang === undefined) return nhan;
  const tach = tachNhanChiSo(nhan, bang);
  if (tach === null) return nhan;
  return (
    <>
      {tach.truoc}({tach.goc}
      <sub className={styles.duoi}>{tach.duoi}</sub>)
    </>
  );
}

/**
 * Một ký hiệu viết liền đứng riêng, có thể kèm ngoặc ('(rd)' hay 'rd') — cho điểm chạm của khung "Lấy
 * số liệu ở đâu", nơi tên ô đã cắt sẵn quanh phần ký hiệu.
 */
export function KyHieuPhang({ chu, bang }: { chu: string; bang?: BangChiSo }): ReactNode {
  if (bang === undefined) return chu;
  const m = /^(\(?)([^()]+)(\)?)$/.exec(chu);
  const chiSo = m === null ? null : chiSoCuaPhang(m[2] ?? '', bang);
  if (m === null || chiSo === null) return chu;
  return (
    <>
      {m[1]}
      {chiSo.goc}
      <sub className={styles.duoi}>{chiSo.duoi}</sub>
      {m[3]}
    </>
  );
}
