'use client';

import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

import styles from './Input.module.css';

/**
 * Sắc thái của ô nhập.
 * `derived` = đang nhận giá trị tự động từ công thức khác, `locked` = bị khoá ở chế độ Cơ bản.
 * Bộ năm trạng thái đầy đủ của WF-16 do gói 2.3.1 dựng trên nền primitive này.
 */
export type InputTone = 'default' | 'invalid' | 'derived' | 'locked';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string;
  /**
   * Nội dung VẼ của nhãn, khi nó cần hơn một chuỗi (chỉ số dưới của ký hiệu, sheet 197). Chữ đọc ra
   * phải bằng `label`; vắng thì in `label`.
   */
  labelContent?: ReactNode;
  /** Đơn vị hiện bên phải ô, ví dụ '₫', '%', 'lần'. */
  unit?: string;
  /** Dòng gợi ý dưới ô, ví dụ 'Tối thiểu 0 ₫'. */
  hint?: string;
  /** Câu lỗi. Có câu này thì ô tự chuyển sắc thái invalid và báo cho trình đọc màn hình. */
  error?: string;
  tone?: InputTone;
  /** Ẩn nhãn khỏi mắt nhưng vẫn để trình đọc màn hình đọc được. */
  hideLabel?: boolean;
  /**
   * Bản "ô nhỏ" của khối gộp — CHỈ có hiệu lực từ 1280px trở lên.
   *
   * Luật nằm trong một `@media` ở `Input.module.css`, không nằm ở React, và đó là điều kiện chứ
   * không phải sở thích: khối gộp là thiết kế riêng cho màn web, còn khổ điện thoại phải giữ
   * nguyên từng pixel. Một cờ React sẽ đổi hình ở MỌI khổ màn.
   */
  compact?: boolean;
  /**
   * Con dấu nguồn của giá trị ('Tự nhập', mã cổ phiếu, tên công thức cấp số) — chỉ hiện ở ô nhỏ.
   *
   * Đứng CUỐI trong DOM và `display: none` ở khổ hẹp, nên nó không bao giờ chen vào bộ bốn hàng
   * `subgrid` mà lưới ô nhập của màn chi tiết dựng cho mỗi ô (nhãn · khung · dòng phụ · dòng lỗi).
   */
  sourceMark?: ReactNode;
  /**
   * Một điều khiển đứng TRONG khung, sau ô gõ và đơn vị — nút mở lịch của ô ngày (`DateField`).
   *
   * Nằm trong `.control` chứ không cạnh nó, để vòng focus và viền lỗi của khung ôm cả hai: nút lịch
   * là một cách khác để điền CHÍNH ô này, không phải một điều khiển thứ hai.
   */
  trailing?: ReactNode;
}

/**
 * Primitive ô nhập — gói WBS 1.2.1.
 *
 * Nhãn luôn tồn tại và luôn gắn với ô bằng htmlFor/id — không dùng placeholder thay nhãn.
 * Trạng thái phân biệt bằng viền và chữ, không chỉ bằng màu (NFR-USA-06).
 */
export function Input({
  label,
  labelContent,
  unit,
  hint,
  error,
  tone = 'default',
  hideLabel = false,
  compact = false,
  sourceMark,
  trailing,
  className,
  id,
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;

  const effectiveTone: InputTone = error !== undefined ? 'invalid' : tone;

  const describedBy = [
    hint !== undefined ? hintId : undefined,
    error !== undefined ? errorId : undefined,
  ]
    .filter(Boolean)
    .join(' ');

  const wrapperClasses = [
    styles.field,
    styles[`tone-${effectiveTone}`],
    compact ? styles.compact : undefined,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={wrapperClasses}>
      <label className={hideLabel ? 'visually-hidden' : styles.label} htmlFor={inputId}>
        {labelContent ?? label}
      </label>

      <div className={styles.control}>
        <input
          id={inputId}
          className={styles.input}
          aria-invalid={error !== undefined || undefined}
          aria-describedby={describedBy === '' ? undefined : describedBy}
          {...rest}
        />
        {unit !== undefined && (
          <span className={styles.unit} aria-hidden="true">
            {unit}
          </span>
        )}
        {trailing}
      </div>

      {hint !== undefined && (
        <span id={hintId} className={styles.hint}>
          {hint}
        </span>
      )}
      {error !== undefined && (
        <span id={errorId} className={styles.error} role="alert">
          {error}
        </span>
      )}

      {sourceMark !== undefined && <span className={styles.sourceMark}>{sourceMark}</span>}
    </div>
  );
}
