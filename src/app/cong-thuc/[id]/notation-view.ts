import { FORMULAS, bangChiSo } from '@/application';
import type { Bilingual, FormulaSpec } from '@/application';
import { howToFor, latexEn } from '@/application/how-to';
import type { FormulaHowTo } from '@/application/how-to';

import { segmentExpressionLines } from './expression-segments';
import type { ExpressionPhrase } from './expression-segments';
import { latexToInlineMathml, latexToMathml } from './latex-html';
import { markSymbols } from './mathml-marks';
import type { NotationEnView, NotationHowToView, NotationView } from './notation-types';

/**
 * Dựng mọi thứ thẻ Công thức cần, LÚC BUILD — gói WBS 2.4.3 cộng khung "cách tính" (17/09/2026).
 *
 * ⚠ Bất biến giống `latex-html.ts`: chỉ `page.tsx` (server component) và ca kiểm được import file
 * này. Nó kéo theo `katex` (~280 kB) và chữ cách tính của cả 111 công thức; lọt vào một client
 * component là cả hai đi vào gói JS của mọi trang. `build-only-imports.test.ts` gác điều đó.
 *
 * Mọi chỗ dữ liệu sai đều NÉM LỖI thay vì dựng tiếp một thẻ hỏng: khung trỏ vào ký hiệu không có
 * trong bảng, ký hiệu không tìm được chỗ trong hình, cụm chữ không có trong dòng chữ, liên kết tới
 * công thức không tồn tại. `next build` đỏ ngay — cùng nếp `throwOnError` của KaTeX.
 */
export function buildNotationView(
  spec: FormulaSpec,
  howTo: FormulaHowTo | undefined = howToFor(spec.id),
): NotationView {
  const symbols = spec.symbols ?? [];
  const entries = howTo?.entries ?? [];

  const indexOf = (latex: string): number => {
    const index = symbols.findIndex((symbol) => symbol.latex === latex);
    if (index === -1) {
      throw new Error(
        `notation-view: ${spec.id} có khung hay cụm chữ cho "${latex}" mà bảng ký hiệu không có`,
      );
    }
    return index;
  };

  const targets = new Set(entries.map((entry) => indexOf(entry.symbol)));

  const legend = symbols.map((symbol, index) => ({
    index,
    renderings: [latexToMathml(symbol.latex), latexToInlineMathml(symbol.latex)],
  }));
  /*
   * Gắn dấu đúng dòng có bước tính (`targets`) — ĐẢO lại ngày 04/11/2026. Từ 26/10 tới 03/11/2026
   * hàm này gắn dấu MỌI dòng bảng, kể cả dòng không có bước tính, để "ký hiệu nào cũng giải thích
   * được"; chủ dự án xem thẻ CAPM, bấm vào `r_e` (chính kết quả công thức) và thấy khung chỉ lặp
   * lại đúng dòng "re: …" đã in sẵn cạnh đó — _"đang có những ký hiệu đơn giản có chú thích ở dưới
   * rồi nên không cần bấm vào để hiện chú thích nữa, việc hiện chú thích chỉ dành cho những ký hiệu
   * khó hiểu và có công thức liên quan thôi"_. `markSymbols()` vẫn nhận TRỌN bảng ở tham số `legend`
   * (luật 4/5 cần biết cụm nào là một ký hiệu riêng để không khớp lạc vào giữa tên dài hơn), chỉ
   * `targets` mới quyết dòng nào THỰC SỰ được gắn `data-sym`.
   *
   * Dòng không tìm được chỗ (`D` chỉ nằm trong tên `D/E`…) thì lặng lẽ không có điểm chạm — dòng CÓ
   * bước tính mà không tìm được chỗ thì vẫn là lỗi dữ liệu và phải ném, ngay dưới đây.
   */
  const marked = markSymbols(latexToMathml(spec.latex), legend, targets);

  for (const index of targets) {
    if ((marked.hits.get(index) ?? 0) === 0) {
      throw new Error(
        `notation-view: ${spec.id} không tìm được chỗ của "${symbols[index]?.latex ?? ''}" trong hình công thức`,
      );
    }
  }

  /*
   * Bản TIẾNG ANH của mọi hình (05/11/2026) — chữ Việt trong `	ext{}`, chỉ số dưới tiếng Việt
   * (`P_{mua}`) dịch qua `latexEn()`. Đánh dấu điểm chạm bằng chính bảng ký hiệu đã dịch, nên cùng
   * ký hiệu nào sáng ở bản Việt thì sáng ở bản Anh; thiếu một chỗ là lỗi dữ liệu, ném như trên.
   */
  const en = (latex: string, id: string = spec.id) => latexEn(latex, id);
  const legendEn = symbols.map((symbol, index) => ({
    index,
    renderings: [latexToMathml(en(symbol.latex)), latexToInlineMathml(en(symbol.latex))],
  }));
  const markedEn = markSymbols(latexToMathml(en(spec.latex)), legendEn, targets);
  for (const index of targets) {
    if ((markedEn.hits.get(index) ?? 0) !== (marked.hits.get(index) ?? 0)) {
      throw new Error(
        `notation-view: ${spec.id} hình tiếng Anh không tìm được chỗ của "${symbols[index]?.latex ?? ''}" như hình tiếng Việt`,
      );
    }
  }

  /*
   * Chỉ cụm của dòng CÓ khung (`entries`) là điểm chạm ở dòng chữ — ĐẢO lại 04/11/2026, xem chú
   * thích ở `markSymbols()` trên. Dòng không có khung không còn `skippedPhrases` để khai nữa.
   */
  const phrasesOf = (locale: 'vi' | 'en'): ExpressionPhrase[] =>
    entries.flatMap((entry) =>
      (entry.phrases?.[locale] ?? []).map((phrase) => ({ sym: indexOf(entry.symbol), phrase })),
    );

  /* Mỗi vế của hình là một DÒNG chữ (luật 6) — cắt dòng trước, tìm cụm trong từng dòng. */
  const expressionOf = (locale: 'vi' | 'en') => {
    const text = spec.expression?.[locale] ?? '';
    return segmentExpressionLines(text, phrasesOf(locale));
  };

  const howToViews: NotationHowToView[] = entries.map((entry) => {
    const sym = indexOf(entry.symbol);

    if (entry.kind === 'linked') {
      const target = formulaById(spec.id, entry.formulaId);
      return {
        sym,
        kind: entry.kind,
        steps: [
          {
            html: latexToMathml(target.latex),
            expression: target.expression ?? { vi: target.latex, en: target.latex },
          },
        ],
        formula: { id: target.id, name: shortName(target.name) },
      };
    }

    const formulaId = entry.kind === 'derived' ? entry.formulaId : undefined;
    const target = formulaId === undefined ? undefined : formulaById(spec.id, formulaId);

    return {
      sym,
      kind: entry.kind,
      steps: entry.steps.map((step) => ({
        html: latexToMathml(step.latex),
        expression: step.expression,
      })),
      ...(target === undefined ? {} : { formula: { id: target.id, name: shortName(target.name) } }),
    };
  });

  /* HTML từng bước, cùng thứ tự `howToViews` — bước liên kết dịch theo công thức ĐÍCH. */
  const stepsLatex: string[][] = entries.map((entry) =>
    entry.kind === 'linked'
      ? [en(formulaById(spec.id, entry.formulaId).latex, entry.formulaId)]
      : entry.steps.map((step) => en(step.latex)),
  );
  const stepsLatexVi: string[][] = entries.map((entry) =>
    entry.kind === 'linked'
      ? [formulaById(spec.id, entry.formulaId).latex]
      : entry.steps.map((step) => step.latex),
  );
  const khacTiengViet =
    en(spec.latex) !== spec.latex ||
    symbols.some((symbol) => en(symbol.latex) !== symbol.latex) ||
    stepsLatex.some((steps, i) => steps.some((latex, j) => latex !== stepsLatexVi[i]?.[j]));
  /*
   * Chỉ công thức có chữ Việt trong hình mới mang thêm bản tiếng Anh (59 / 111) — 52 công thức kia
   * giống hệt, không gửi trùng một lần MathML nữa xuống trang.
   */
  const enView: NotationEnView | undefined = khacTiengViet
    ? {
        latexHtml: markedEn.html,
        symbolsHtml: symbols.map((symbol) => latexToInlineMathml(en(symbol.latex))),
        stepsHtml: stepsLatex.map((steps) => steps.map((latex) => latexToMathml(latex))),
      }
    : undefined;

  return {
    latexHtml: marked.html,
    symbolsHtml: symbols.map((symbol) => latexToInlineMathml(symbol.latex)),
    expression: { vi: expressionOf('vi'), en: expressionOf('en') },
    howTo: howToViews,
    ...(enView === undefined ? {} : { en: enView }),
    // Ký hiệu có chỉ số dưới, để nhãn ô vẽ '(rd)' thành r với d nhỏ như hình — xem `tachNhanChiSo()`.
    chiSo: {
      vi: bangChiSo(symbols.map((symbol) => symbol.latex)),
      en: bangChiSo(symbols.map((symbol) => en(symbol.latex))),
    },
  };
}

function formulaById(fromId: string, id: string): FormulaSpec {
  const target = FORMULAS.find((formula) => formula.id === id);
  if (target === undefined) {
    throw new Error(`notation-view: ${fromId} liên kết tới công thức "${id}" không tồn tại`);
  }
  return target;
}

/**
 * Tên công thức cắt ở " - ": "CAPM - chi phí vốn chủ sở hữu" thành "CAPM" (gạch dài " — " cho tới
 * 02/11/2026). `notation.test.ts` giữ phép cắt trên mọi khung có liên kết.
 *
 * Tên đứng ngay dưới các bước tính, cạnh dấu trừ `−` của hình — gạch ngang ở đó bị đọc thành
 * phép trừ, lỗi chủ dự án đã bắt hai lần (dòng công thức 16/09, bảng ký hiệu 17/09/2026).
 */
function shortName(name: Bilingual): Bilingual {
  const cut = (text: string) => text.split(' - ')[0] ?? text;
  return { vi: cut(name.vi), en: cut(name.en) };
}
