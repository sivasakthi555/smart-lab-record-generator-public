import {
  BodyFontFamily,
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_TEMPLATE_SETTINGS,
  LabRecord,
  LayoutSettings,
  OutputImageSettings,
  QuestionItem,
  RecordTemplateSettings,
} from '../types/labRecord';
import { formatDateForRecord } from './formatters';

/**
 * Exact invariant geometric constants matching the master reference PDF (PYLAB (7).pdf).
 * When a user applies a custom RecordTemplateSettings, getDocMetrics(template) computes
 * the effective dimensions cleanly without breaking the default template.
 */
export const DOC_METRICS = {
  pageWidthMm: 210,
  pageHeightMm: 297,
  borderInsetMm: 8.5,
  borderStrokePt: 1.85,
  innerWidthMm: 193, // 210 - 8.5 - 8.5
  innerHeightMm: 280, // 297 - 8.5 - 8.5
  bodyPadXMm: 16.5, // 8.5 + 16.5 = 25mm left/right content margin from paper edge
  printableWidthMm: 160, // 193 - 16.5 - 16.5
  page1TopOffsetMm: 8.5, // Header table sits flush against top border
  minResultGapMm: 6, // Minimum breathing room between final question content and bottom Result
};

export function getDocMetrics(template: RecordTemplateSettings = DEFAULT_TEMPLATE_SETTINGS) {
  const borderInsetMm = template.borderInsetMm ?? DOC_METRICS.borderInsetMm;
  const bodyPadXMm = template.bodyPadXMm ?? DOC_METRICS.bodyPadXMm;
  const innerWidthMm = Math.max(120, DOC_METRICS.pageWidthMm - borderInsetMm * 2);
  const innerHeightMm = Math.max(180, DOC_METRICS.pageHeightMm - borderInsetMm * 2);
  const printableWidthMm = Math.max(80, innerWidthMm - bodyPadXMm * 2);

  return {
    ...DOC_METRICS,
    borderInsetMm,
    borderStrokePt: template.borderWidthPt ?? DOC_METRICS.borderStrokePt,
    innerWidthMm,
    innerHeightMm,
    bodyPadXMm,
    printableWidthMm,
    page1TopOffsetMm: borderInsetMm,
  };
}

export function getBodyFontStack(family: BodyFontFamily): string {
  switch (family) {
    case 'georgia':
      return 'Georgia, "Times New Roman", serif';
    case 'arial':
      return 'Arial, Helvetica, "Liberation Sans", sans-serif';
    case 'calibri':
      return 'Calibri, "Segoe UI", Arial, sans-serif';
    case 'times':
    default:
      return '"Tinos", "Times New Roman", Times, Georgia, serif';
  }
}

export function formatPageNumberLabel(
  pageIndex: number,
  totalPages: number,
  template: RecordTemplateSettings,
): string {
  if (template.pageNumberPosition === 'none') return '';
  const num = pageIndex + 1;
  const prefix = template.pageNumberPrefix ?? '';
  if (template.pageNumberShowTotal) {
    return `${prefix}${num} of ${totalPages}`;
  }
  return `${prefix}${num}`;
}

export interface PaginatedPage {
  index: number; // 0-based
  flowHtml: string; // Top-to-bottom flowing body blocks
  resultHtml: string | null; // Anchored at the bottom of the final page only
  pageTopMm: number;
  pageBottomMm: number;
  resultBottomMm: number;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Parses question description text into individual atomic HTML line items
 * supporting lettered sub-items (a., b.) and bullet items (•, -, *).
 */
export function buildDescriptionLines(raw: string): string[] {
  const trimmed = raw.replace(/\r\n/g, '\n');
  if (!trimmed.trim()) {
    return ['<p class="doc-p doc-placeholder-text">[Question description]</p>'];
  }

  const lines = trimmed.split('\n');
  const htmlParts: string[] = [];

  for (const line of lines) {
    const lineTrimmed = line.trim();
    if (!lineTrimmed) {
      htmlParts.push('<div class="doc-blank-line"></div>');
      continue;
    }

    const bulletMatch = /^([•\-*])\s+(.*)$/.exec(lineTrimmed);
    if (bulletMatch) {
      htmlParts.push(
        `<p class="doc-list-item doc-bullet-item"><span class="doc-bullet-marker">&bull;</span><span class="doc-list-body">${escapeHtml(
          bulletMatch[2],
        )}</span></p>`,
      );
      continue;
    }

    const alphaMatch = /^([a-zA-Z][.)])\s+(.*)$/.exec(lineTrimmed);
    if (alphaMatch) {
      htmlParts.push(
        `<p class="doc-list-item doc-alpha-item"><span class="doc-alpha-marker">${escapeHtml(
          alphaMatch[1],
        )}</span><span class="doc-list-body">${escapeHtml(alphaMatch[2])}</span></p>`,
      );
      continue;
    }

    htmlParts.push(`<p class="doc-p">${escapeHtml(lineTrimmed)}</p>`);
  }

  return htmlParts;
}

export function renderDescriptionHtml(raw: string): string {
  return buildDescriptionLines(raw).join('');
}

export function renderMetaLineHtml(label: string, value: string): string {
  if (!value.trim()) return '';
  return `<p class="doc-meta-line"><strong class="doc-meta-label">${escapeHtml(
    label,
  )}</strong> ${escapeHtml(value.trim())}</p>`;
}

export function renderHeaderTableHtml(
  record: LabRecord,
  template: RecordTemplateSettings = DEFAULT_TEMPLATE_SETTINGS,
): string {
  const formattedDate = formatDateForRecord(record.date);
  const rawTitle = record.title.trim() ? record.title.trim() : 'Experiment Title';
  const titleText = template.headerTitleUppercase ? rawTitle.toUpperCase() : rawTitle;
  const exNoText = record.exNo.trim() || '—';
  const dateText = formattedDate || '—';
  const rollNoText = record.rollNo.trim() || '—';

  if (template.headerLayout === 'stacked-center') {
    return `
      <table class="doc-header-table doc-header-stacked" role="presentation">
        <tbody>
          <tr>
            <td class="doc-header-title-cell doc-header-title-full" colspan="3">${escapeHtml(titleText)}</td>
          </tr>
          <tr>
            <td class="doc-header-meta-cell doc-header-meta-row-cell">Ex.no : ${escapeHtml(exNoText)}</td>
            <td class="doc-header-meta-cell doc-header-meta-row-cell" style="text-align: center;">Date : ${escapeHtml(dateText)}</td>
            <td class="doc-header-meta-cell doc-header-meta-row-cell doc-header-meta-row-last" style="text-align: right;">Roll.no : ${escapeHtml(rollNoText)}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  if (template.headerLayout === 'minimal-line') {
    return `
      <div class="doc-header-minimal">
        <div class="doc-header-minimal-title">${escapeHtml(titleText)}</div>
        <div class="doc-header-minimal-meta">
          <span>Ex.no : ${escapeHtml(exNoText)}</span>
          <span class="doc-header-minimal-sep">|</span>
          <span>Date : ${escapeHtml(dateText)}</span>
          <span class="doc-header-minimal-sep">|</span>
          <span>Roll.no : ${escapeHtml(rollNoText)}</span>
        </div>
      </div>
    `;
  }

  if (template.headerLayout === 'split-right-meta') {
    return `
      <table class="doc-header-table doc-header-split-right" role="presentation">
        <tbody>
          <tr>
            <td class="doc-header-title-cell doc-header-title-left-border" rowspan="3">${escapeHtml(titleText)}</td>
            <td class="doc-header-meta-cell doc-header-meta-right">Ex.no : ${escapeHtml(exNoText)}</td>
          </tr>
          <tr>
            <td class="doc-header-meta-cell doc-header-meta-right">Date : ${escapeHtml(dateText)}</td>
          </tr>
          <tr>
            <td class="doc-header-meta-cell doc-header-meta-right doc-header-meta-cell-last">Roll.no : ${escapeHtml(rollNoText)}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  return `
    <table class="doc-header-table" role="presentation">
      <tbody>
        <tr>
          <td class="doc-header-meta-cell">Ex.no : ${escapeHtml(exNoText)}</td>
          <td class="doc-header-title-cell" rowspan="3">${escapeHtml(titleText)}</td>
        </tr>
        <tr>
          <td class="doc-header-meta-cell">Date : ${escapeHtml(dateText)}</td>
        </tr>
        <tr>
          <td class="doc-header-meta-cell doc-header-meta-cell-last">Roll.no : ${escapeHtml(rollNoText)}</td>
        </tr>
      </tbody>
    </table>
  `;
}

export function renderAimHtml(record: LabRecord): string {
  return `
    <div class="doc-aim-section">
      <h2 class="doc-heading doc-aim-heading">Aim :</h2>
      <p class="doc-aim-text ${record.aim.trim() ? '' : 'doc-placeholder-text'}">${
        record.aim.trim() ? escapeHtml(record.aim.trim()) : '[Enter experiment aim]'
      }</p>
    </div>
  `;
}

export function getImageAlignmentMargin(alignment: OutputImageSettings['alignment']): string {
  if (alignment === 'center') return '0 auto';
  if (alignment === 'right') return '0 0 0 auto';
  return '0 auto 0 0';
}

export function renderOutputImageHtml(
  src: string,
  qNum: number,
  settings: OutputImageSettings,
  resolvedWidthMm?: number,
  resolvedHeightMm?: number,
  options?: { isContinuation?: boolean; imageIndex?: number },
): string {
  const alignMargin = getImageAlignmentMargin(settings.alignment);
  const sizeStyle =
    resolvedWidthMm !== undefined && resolvedHeightMm !== undefined
      ? `width: ${resolvedWidthMm}mm; height: ${resolvedHeightMm}mm; max-width: none; max-height: none;`
      : '';
  const objectFit = settings.maintainAspectRatio ? 'contain' : 'fill';
  const spacedCls = options?.isContinuation ? ' doc-output-image-spaced' : '';
  const altSuffix =
    typeof options?.imageIndex === 'number' && options.imageIndex > 0
      ? ` (${options.imageIndex + 1})`
      : '';

  return `<div class="doc-output-image-wrap${spacedCls}"><img class="doc-output-image" src="${escapeHtml(
    src,
  )}" alt="Output screenshot for Question-${qNum}${altSuffix}" style="display: block; margin: ${alignMargin}; object-fit: ${objectFit}; ${sizeStyle}" /></div>`;
}

export function renderOutputBodyHtml(q: QuestionItem, qNum: number): string {
  if (q.outputType === 'image') {
    const images = Array.isArray(q.outputImages) ? q.outputImages : [];
    if (images.length > 0) {
      const settings = q.imageSettings || DEFAULT_IMAGE_SETTINGS;
      return images
        .map((src, idx) =>
          renderOutputImageHtml(src, qNum, settings, undefined, undefined, {
            isContinuation: idx > 0,
            imageIndex: idx,
          }),
        )
        .join('');
    }
    return `<p class="doc-p doc-placeholder-text">[Upload output screenshot]</p>`;
  }
  if (q.outputText.trim().length > 0) {
    return `<div class="doc-output-terminal">${escapeHtml(
      q.outputText.replace(/\r\n/g, '\n'),
    )}</div>`;
  }
  return `<p class="doc-p doc-placeholder-text">[Paste output text]</p>`;
}

export function renderResultHtml(record: LabRecord): string {
  return `
    <div class="doc-result-section">
      <h2 class="doc-heading doc-result-heading">Result :</h2>
      <p class="doc-result-text ${record.result.trim() ? '' : 'doc-placeholder-text'}">${
        record.result.trim() ? escapeHtml(record.result.trim()) : '[Enter final experiment result]'
      }</p>
    </div>
  `;
}

/**
 * Pure semantic academic CSS shared verbatim by BOTH the Live A4 Preview AND
 * the Playwright print-to-PDF renderer. Only adjustable spacing variables
 * respond to LayoutSettings — fonts, sizes, bold, underlines, header table
 * dimensions, and page borders remain locked to PYLAB (7).pdf.
 */
export function getLabDocumentCss(
  settings: LayoutSettings = DEFAULT_LAYOUT_SETTINGS,
  template: RecordTemplateSettings = DEFAULT_TEMPLATE_SETTINGS,
): string {
  const metrics = getDocMetrics(template);
  const bodyFont = getBodyFontStack(template.bodyFontFamily);
  const bodySize = template.bodyFontSizePt;
  const headingSize = template.headingFontSizePt;
  const codeSize = template.codeFontSizePt;
  const metaWidth = template.headerMetaWidthPercent;
  const titleWidth = Math.max(40, 100 - metaWidth);
  const titleTransform = template.headerTitleUppercase ? 'uppercase' : 'none';
  const borderCss =
    template.borderStyle === 'none'
      ? 'border: none;'
      : template.borderStyle === 'double'
        ? `border: ${Math.max(2.6, template.borderWidthPt * 1.9)}pt double ${template.borderColor};`
        : `border: ${template.borderWidthPt}pt solid ${template.borderColor};`;
  const pageNumBottomMm = Math.max(2, Math.min(metrics.borderInsetMm - 1, metrics.borderInsetMm * 0.52));

  return `
  /* === Master Academic Styling (with Custom Format Template support) === */
  .doc-root {
    --doc-space-sections: ${settings.spaceBetweenSectionsMm}mm;
    --doc-space-questions: ${settings.spaceBetweenQuestionsMm}mm;
    --doc-space-program: ${settings.spaceBeforeProgramMm}mm;
    --doc-space-output: ${settings.spaceBeforeOutputMm}mm;

    font-family: ${bodyFont};
    font-size: ${bodySize}pt;
    line-height: 1.25;
    color: #000000;
    background: #ffffff;
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .doc-root *,
  .doc-root *::before,
  .doc-root *::after {
    box-sizing: border-box;
  }

  /* Invariant A4 Page Sheet */
  .doc-page {
    position: relative;
    width: ${metrics.pageWidthMm}mm;
    height: ${metrics.pageHeightMm}mm;
    background: #ffffff;
    overflow: hidden;
  }

  .doc-page-border {
    position: absolute;
    top: ${metrics.borderInsetMm}mm;
    right: ${metrics.borderInsetMm}mm;
    bottom: ${metrics.borderInsetMm}mm;
    left: ${metrics.borderInsetMm}mm;
    ${borderCss}
    pointer-events: none;
    z-index: 10;
  }

  .doc-page-number {
    position: absolute;
    z-index: 12;
    font-family: ${bodyFont};
    font-size: 9pt;
    color: #1f2937;
    pointer-events: none;
  }

  .doc-page-number-bottom-center {
    bottom: ${Math.max(1.5, pageNumBottomMm - 1.5)}mm;
    left: 0;
    right: 0;
    text-align: center;
  }

  .doc-page-number-bottom-right {
    bottom: ${Math.max(1.5, pageNumBottomMm - 1.5)}mm;
    right: ${metrics.borderInsetMm + 1}mm;
    text-align: right;
  }

  .doc-page-number-top-right {
    top: ${Math.max(1.5, pageNumBottomMm - 1.5)}mm;
    right: ${metrics.borderInsetMm + 1}mm;
    text-align: right;
  }

  .doc-page-flow {
    position: absolute;
    left: ${metrics.borderInsetMm}mm;
    right: ${metrics.borderInsetMm}mm;
    overflow: visible;
  }

  .doc-page-result-anchor {
    position: absolute;
    left: ${metrics.borderInsetMm}mm;
    right: ${metrics.borderInsetMm}mm;
    padding-left: ${metrics.bodyPadXMm}mm;
    padding-right: ${metrics.bodyPadXMm}mm;
  }

  /* Explicit pagination wrapper (never overrides .doc-body-pad horizontal padding!) */
  .doc-unit {
    margin: 0;
  }

  /* Inner document body container */
  .doc-body-pad {
    padding-left: ${metrics.bodyPadXMm}mm;
    padding-right: ${metrics.bodyPadXMm}mm;
  }

  /* Reset top spacing for whichever block lands at the very top of a page */
  .doc-at-page-top .doc-aim-section,
  .doc-at-page-top .doc-question-header,
  .doc-at-page-top .doc-question-first .doc-question-header,
  .doc-at-page-top .doc-program-heading,
  .doc-at-page-top .doc-output-group,
  .doc-at-page-top .doc-output-image-spaced,
  .doc-at-page-top .doc-result-section {
    padding-top: 0 !important;
    margin-top: 0 !important;
  }

  /* Page 1 Header Table */
  .doc-header-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    margin: 0;
    border-bottom: 1.1pt solid #000000;
    font-family: "Arimo", Arial, Helvetica, "Liberation Sans", sans-serif;
    background: #ffffff;
  }

  .doc-header-table td {
    padding: 0;
    vertical-align: middle;
    color: #000000;
  }

  .doc-header-meta-cell {
    width: ${metaWidth}%;
    height: 9.2mm;
    padding: 1.2mm 2.5mm 1.2mm 2.8mm !important;
    border-right: 1pt solid #000000;
    border-bottom: 1pt solid #000000;
    font-family: "Arimo", Arial, Helvetica, "Liberation Sans", sans-serif;
    font-size: ${template.headerMetaFontSizePt}pt;
    font-weight: 400;
    line-height: 1.15;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .doc-header-meta-right {
    border-right: none;
    border-left: 1pt solid #000000;
  }

  .doc-header-meta-row-cell {
    width: 33.333%;
    height: 8.5mm;
    border-bottom: none;
  }

  .doc-header-meta-row-last {
    border-right: none;
  }

  .doc-header-meta-cell-last {
    border-bottom: none;
  }

  .doc-header-title-cell {
    width: ${titleWidth}%;
    padding: 2mm 4.5mm !important;
    font-family: "Arimo", Arial, Helvetica, "Liberation Sans", sans-serif;
    font-size: ${template.headerTitleFontSizePt}pt;
    font-weight: 700;
    line-height: 1.2;
    text-align: center;
    text-transform: ${titleTransform};
    vertical-align: middle;
    word-break: break-word;
    letter-spacing: 0.01em;
  }

  .doc-header-title-full {
    width: 100%;
    padding: 3.5mm 4.5mm !important;
    border-bottom: 1pt solid #000000;
  }

  .doc-header-minimal {
    padding: 5mm ${metrics.bodyPadXMm}mm 3mm ${metrics.bodyPadXMm}mm;
    border-bottom: 1.2pt solid #000000;
    text-align: center;
    font-family: ${bodyFont};
  }

  .doc-header-minimal-title {
    font-size: ${template.headerTitleFontSizePt}pt;
    font-weight: 700;
    text-transform: ${titleTransform};
    line-height: 1.2;
    margin-bottom: 1.6mm;
  }

  .doc-header-minimal-meta {
    font-size: ${template.headerMetaFontSizePt}pt;
    color: #111827;
  }

  .doc-header-minimal-sep {
    display: inline-block;
    margin: 0 3mm;
    color: #6b7280;
  }

  /* Headings: Aim :, Question-N :, Program :, Output :, Result : */
  .doc-heading {
    margin: 0;
    font-family: ${bodyFont};
    font-size: ${headingSize}pt;
    font-weight: 700;
    line-height: 1.2;
    color: #000000;
    text-decoration: underline;
    text-underline-offset: 2pt;
    text-decoration-thickness: 0.9pt;
    break-after: avoid;
    page-break-after: avoid;
  }

  /* Aim Section (appears once on Page 1) */
  .doc-aim-section {
    padding-top: var(--doc-space-sections);
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .doc-aim-heading {
    margin-bottom: 1.2mm;
  }

  .doc-aim-text {
    margin: 0;
    padding-left: 12.7mm;
    font-family: ${bodyFont};
    font-size: ${bodySize}pt;
    line-height: 1.28;
    color: #000000;
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  /* Question Section */
  .doc-question-header {
    padding-top: var(--doc-space-questions);
    margin-bottom: 2.5mm;
    break-after: avoid;
    page-break-after: avoid;
  }

  .doc-question-first .doc-question-header {
    padding-top: var(--doc-space-sections);
  }

  .doc-question-desc {
    margin: 0;
  }

  .doc-p {
    margin: 0 0 0.8mm 0;
    font-family: ${bodyFont};
    font-size: ${bodySize}pt;
    line-height: 1.26;
    color: #000000;
    text-align: left;
    overflow-wrap: break-word;
  }

  .doc-blank-line {
    height: 3mm;
  }

  .doc-list-item {
    display: flex;
    align-items: flex-start;
    margin: 0 0 0.6mm 0;
    font-family: ${bodyFont};
    font-size: ${bodySize}pt;
    line-height: 1.25;
    color: #000000;
  }

  .doc-alpha-item {
    padding-left: 6.5mm;
  }

  .doc-alpha-marker {
    flex: 0 0 5.5mm;
    width: 5.5mm;
    display: inline-block;
  }

  .doc-bullet-item {
    padding-left: 8mm;
  }

  .doc-bullet-marker {
    flex: 0 0 4.5mm;
    width: 4.5mm;
    display: inline-block;
  }

  .doc-list-body {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: break-word;
  }

  .doc-meta-line {
    margin: 0.5mm 0 0 0;
    font-family: ${bodyFont};
    font-size: ${bodySize}pt;
    line-height: 1.26;
    color: #000000;
    overflow-wrap: break-word;
  }

  .doc-meta-label {
    font-weight: 700;
  }

  /* Program Section */
  .doc-program-heading {
    padding-top: var(--doc-space-program);
    margin-bottom: 2.2mm;
    break-after: avoid;
    page-break-after: avoid;
  }

  .doc-code-block {
    margin: 0;
    padding: 0;
    font-family: ${bodyFont};
    font-size: ${codeSize}pt;
    font-weight: 400;
    line-height: 1.25;
    color: #000000;
    background: transparent;
    border: none;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    tab-size: 4;
    -moz-tab-size: 4;
  }

  .doc-code-keep {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .doc-code-line {
    margin: 0;
    padding: 0;
    min-height: 1.25em;
    font-family: ${bodyFont};
    font-size: ${codeSize}pt;
    font-weight: 400;
    line-height: 1.25;
    color: #000000;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    tab-size: 4;
  }

  /* Output Section */
  .doc-output-group {
    padding-top: var(--doc-space-output);
  }

  .doc-output-heading {
    margin-bottom: 2.5mm;
    break-after: avoid;
    page-break-after: avoid;
  }

  .doc-output-image-wrap {
    margin: 0;
    width: 100%;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .doc-output-image-spaced {
    margin-top: 3.5mm;
  }

  .doc-output-image {
    display: block;
    max-width: 100%;
    width: auto;
    height: auto;
    object-fit: contain;
    margin: 0;
  }

  .doc-output-terminal {
    display: inline-block;
    min-width: 52%;
    max-width: 100%;
    padding: 2.4mm 3.2mm;
    background: #1e1f22;
    color: #e4e6eb;
    font-family: Consolas, Menlo, "DejaVu Sans Mono", "Courier New", monospace;
    font-size: 8.5pt;
    line-height: 1.32;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    tab-size: 4;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  /* Result Section (anchored near bottom of final page) */
  .doc-result-section {
    margin: 0;
    padding: 0;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .doc-result-heading {
    margin-bottom: 1.5mm;
  }

  .doc-result-text {
    margin: 0;
    font-family: ${bodyFont};
    font-size: ${bodySize}pt;
    line-height: 1.28;
    color: #000000;
    text-align: left;
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  .doc-placeholder-text {
    color: #6b7280;
    font-style: italic;
  }

  .doc-keep-with-next {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  `;
}

/**
 * Generates the final standalone HTML document for Playwright PDF rendering from
 * pre-paginated A4 sheets. Because every .doc-page is an exact 210mm x 297mm sheet
 * matching LivePreview 1-to-1, the downloaded PDF is guaranteed IDENTICAL to the
 * live preview, including image dimensions, alignments, bottom Result, and breaks.
 */
export function buildPaginatedPrintableHtml(
  pages: PaginatedPage[],
  record: LabRecord,
  template: RecordTemplateSettings = DEFAULT_TEMPLATE_SETTINGS,
): string {
  const safeTitle = escapeHtml(
    `Ex ${record.exNo || ''} - ${record.title || 'Lab Record'}`.trim(),
  );
  const settings = record.layoutSettings || DEFAULT_LAYOUT_SETTINGS;
  const totalPages = pages.length;

  const pagesMarkup = pages
    .map((page) => {
      const resultMarkup = page.resultHtml
        ? `<div class="doc-page-result-anchor" style="bottom: ${page.resultBottomMm}mm;">${page.resultHtml}</div>`
        : '';
      const pageNumLabel = formatPageNumberLabel(page.index, totalPages, template);
      const pageNumMarkup =
        pageNumLabel && template.pageNumberPosition !== 'none'
          ? `<div class="doc-page-number doc-page-number-${template.pageNumberPosition}">${escapeHtml(pageNumLabel)}</div>`
          : '';

      return `
        <section class="doc-page" data-page="${page.index + 1}">
          <div class="doc-page-flow" style="top: ${page.pageTopMm}mm; bottom: ${page.pageBottomMm}mm;">
            ${page.flowHtml}
          </div>
          ${resultMarkup}
          ${pageNumMarkup}
        </section>
      `;
    })
    .join('\n');

  // Outer rectangular border is stamped as a razor-sharp vector path
  // on every page by pdf-lib in server/pdfEngine.mjs using borderOptions.
  const printCss = `
    @page {
      size: A4 portrait;
      margin: 0;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      width: 210mm;
    }
    .doc-root {
      margin: 0;
      padding: 0;
      width: 210mm;
    }
    .doc-page {
      margin: 0;
      padding: 0;
      width: 210mm;
      height: 297mm;
      position: relative;
      overflow: hidden;
      background: #ffffff;
      break-after: page;
      page-break-after: always;
    }
    .doc-page:last-child {
      break-after: auto;
      page-break-after: auto;
    }
    .doc-page-flow {
      overflow: visible;
    }
    /* Hide placeholder italic gray hints in actual exported PDF */
    .doc-placeholder-text {
      display: none !important;
    }
  `;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Arimo:wght@400;700&family=Tinos:ital,wght@0,400;0,700;1,400;1,700&display=swap" rel="stylesheet" />
  <style>
    ${getLabDocumentCss(settings, template)}
    ${printCss}
  </style>
</head>
<body>
  <div class="doc-root">
    ${pagesMarkup}
  </div>
</body>
</html>`;
}
