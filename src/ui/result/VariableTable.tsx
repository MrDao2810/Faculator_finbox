'use client';

import { useId, useState } from 'react';

import { isLaterRepeatSlot, unitLabel, variablesForLevel } from '@/application';
import type { FormulaSpec, Level } from '@/application';
import { useT, usePick } from '@/application/preferences-context';
import { NhanKyHieu, type BangChiSo } from '@/ui/inputs/NhanKyHieu';
import { Table } from '@/ui/primitives';

import { ThuGonNut, SO_HANG_HIEN, soHangAn } from './ThuGonNut';
import styles from './VariableTable.module.css';

export interface VariableTableProps {
  formula: FormulaSpec;
  /** Chế độ Cơ bản chỉ liệt kê biến cơ bản, Nâng cao liệt kê tất (FR-09). */
  mode?: Level;
  /** Bảng chỉ số dưới của công thức, để tên biến vẽ '(rd)' như hình (sheet 197). */
  chiSo?: BangChiSo;
  className?: string;
}

/**
 * Bảng biến ba cột — gói WBS 2.4.5.
 *
 * WF-03 khối 7 chốt đúng ba cột `BIẾN | ĐƠN VỊ | MÔ TẢ`, sinh thẳng từ Registry (FR-02, LDR-01).
 * Lọc theo chế độ hiển thị bằng `variablesForLevel()` sẵn có, không tự viết lại bộ lọc.
 *
 * Dựng trên primitive `Table` nên đã có sẵn vùng cuộn ngang riêng — bảng dài không kéo cả
 * trang cuộn ngang (NFR-USA-02).
 *
 * Cột Biến và Mô tả mang `className="wrap"` (xem `:global(.wrap)` trong `Table.module.css`):
 * đây là câu chữ, xuống dòng không đổi nghĩa, nên khỏi ép `nowrap` mặc định của primitive — một
 * mô tả dài không còn tự kéo rộng cả bảng và bắt cuộn ngang ở khổ điện thoại. Cột Đơn vị vẫn
 * nowrap mặc định vì luôn là nhãn ngắn ("%", "lần"...).
 *
 * Ở khổ PC cột Biến giữ 30% bảng — lớp `.variables` trong `VariableTable.module.css`, lý do ghi ở
 * đó. Lớp ghép TRƯỚC `className` từ ngoài (`deferred` của màn chi tiết) để cả hai cùng lên `<table>`.
 *
 * Không có biến nào để kê thì KHÔNG dựng gì, kể cả hàng tiêu đề (chủ dự án, 15/10/2026: _"bảng này
 * chưa có dữ liệu … tại sao lại xuất hiện trơ trọi"_). Hai trường hợp: `xirr` khai `variables: []`
 * (số liệu của nó là bảng dòng tiền), và bốn công thức mà mọi biến đều ở mức Nâng cao khi màn đang
 * ở Cơ bản. Khối Số liệu rỗng của `xirr` đã được chặn từ 06/10/2026; bảng này thì bị bỏ sót.
 */
export function VariableTable({
  formula,
  mode = 'advanced',
  chiSo: bangChiSo,
  className,
}: VariableTableProps) {
  const t = useT();
  const pick = usePick();
  /*
   * Nhóm lặp chỉ mô tả nhóm 1 (20/10/2026). Chủ dự án bấm "+ Thêm đợt mua" ở `gia-von-trung-binh-dca`
   * và mỗi lần bảng lại mọc thêm hai hàng "Tiền mua đợt N · Giá mua đợt N" mang cùng câu "Nhập 0 nếu
   * không có đợt này." — _"chỉ cần mô tả đợt 1 là được rồi. không cần cứ tạo 1 cái là lại mô tả 1 cái
   * mới"_. Cùng quy tắc bài hướng dẫn đã theo từ 14/10/2026 (`isLaterRepeatSlot`), nên bảng còn biến
   * đếm và các ô của nhóm 1, dù đang có bao nhiêu nhóm. Áp cho MỌI công thức khai nhóm lặp (hôm nay:
   * đợt mua của DCA, kỳ của lợi suất trung bình hình học).
   */
  const variables = variablesForLevel(formula, mode).filter(
    (variable) => !isLaterRepeatSlot(formula, variable.key),
  );
  /*
   * Thu gọn khi có nhiều biến (`gia-tri-noi-tai-fcff` có bảy, mô tả dài; từ 4 biến trở lên): chỉ hiện `SO_HANG_HIEN` hàng
   * đầu, còn lại ẩn bằng CSS sau nút "Xem thêm N biến" — HTML tĩnh vẫn đủ mọi hàng. Mọi cỡ màn hình.
   */
  const [moHet, setMoHet] = useState(false);
  const tableId = useId();
  const soAn = soHangAn(variables.length);
  const classes = [styles.variables, className].filter(Boolean).join(' ');

  if (variables.length === 0) return null;

  return (
    <>
      <div id={tableId} data-thu-gon={soAn > 0 && !moHet ? '' : undefined} className={styles.vung}>
        <Table caption={t('variable.tableCaption')} hideCaption className={classes}>
          <thead>
            <tr>
              <th scope="col">{t('variable.colName')}</th>
              <th scope="col">{t('variable.colUnit')}</th>
              <th scope="col">{t('variable.colDescription')}</th>
            </tr>
          </thead>
          <tbody>
            {variables.map((variable, chiSo) => (
              <tr key={variable.key} data-an={soAn > 0 && chiSo >= SO_HANG_HIEN ? '' : undefined}>
                <th scope="row" className="wrap">
                  <NhanKyHieu
                    nhan={pick(variable.label)}
                    {...(bangChiSo === undefined ? {} : { bang: bangChiSo })}
                  />
                </th>
                <td>{pick(unitLabel(variable.unit))}</td>
                <td className="wrap">
                  {variable.description !== undefined
                    ? pick(variable.description)
                    : t('variable.noDescription')}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      {soAn > 0 && (
        <ThuGonNut
          moHet={moHet}
          soAn={soAn}
          dieuKhien={tableId}
          onToggle={() => {
            setMoHet((x) => !x);
          }}
        />
      )}
    </>
  );
}
