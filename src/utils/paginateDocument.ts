import {
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_QUESTION_LAYOUT,
  DEFAULT_TEMPLATE_SETTINGS,
  LabRecord,
  LayoutSettings,
  OutputImageSettings,
  QuestionItem,
  RecordTemplateSettings,
} from '../types/labRecord';
import {
  PaginatedPage,
  buildDescriptionLines,
  escapeHtml,
  getDocMetrics,
  renderAimHtml,
  renderHeaderTableHtml,
  renderMetaLineHtml,
  renderOutputBodyHtml,
  renderOutputImageHtml,
  renderResultHtml,
} from './documentHtml';

export const MM_TO_PX = 96 / 25.4;
const MULTI_IMAGE_GAP_MM = 3.5;

export interface OutputImageMeta {
  qNum: number;
  src: string;
  settings: OutputImageSettings;
  keepOutputWithContent: boolean;
  /** Question ID used to equalize widths across multiple screenshots of the same question */
  groupId: string;
  groupSize: number;
  imageIndex: number;
  isContinuation: boolean;
}

export interface FlowUnit {
  key: string;
  html: string;
  padded: boolean;
  forceBreakBefore?: boolean;
  splittableKind?: 'desc-lines' | 'code-lines';
  lineItems?: string[];
  /** Space-aware output image unit with independent dimensions & auto-resize */
  outputImageMeta?: OutputImageMeta;
  /** True when this unit is a standalone output image body (when keepOutputWithContent=false) */
  isStandaloneImageBody?: boolean;
  isResult?: boolean;
  metaLabel?: string;
}

/**
 * Computes the user's desired image dimensions in mm given the image's natural
 * pixel size and its independent OutputImageSettings. Never distorts when
 * maintainAspectRatio is true.
 */
export function computeDesiredImageSizeMm(
  natWpx: number,
  natHpx: number,
  settings: OutputImageSettings,
  evenWidthOverrideMm?: number | null,
  printableWidthMm?: number,
): { widthMm: number; heightMm: number; aspect: number } {
  const maxWidthMm = printableWidthMm ?? getDocMetrics().printableWidthMm;
  const safeW = natWpx > 0 ? natWpx : 460;
  const safeH = natHpx > 0 ? natHpx : 120;
  const aspect = safeW / safeH;

  let widthMm = safeW / MM_TO_PX;
  let heightMm = safeH / MM_TO_PX;

  const hasW = settings.widthMm !== null && settings.widthMm > 0;
  const hasH = settings.heightMm !== null && settings.heightMm > 0;

  if (hasW && hasH && !settings.maintainAspectRatio) {
    widthMm = settings.widthMm!;
    heightMm = settings.heightMm!;
  } else if (hasW) {
    widthMm = settings.widthMm!;
    heightMm = widthMm / aspect;
  } else if (hasH) {
    heightMm = settings.heightMm!;
    widthMm = heightMm * aspect;
  } else if (evenWidthOverrideMm && evenWidthOverrideMm > 0) {
    // Multi-screenshot even sizing: normalize all screenshots in the same question
    // to a consistent width while preserving each image's exact aspect ratio.
    widthMm = evenWidthOverrideMm;
    heightMm = widthMm / aspect;
  }

  // Apply user's scale percentage uniformly
  const scale = Math.max(0.2, Math.min(2, settings.scalePercent / 100));
  widthMm *= scale;
  heightMm *= scale;

  // Respect "Fit within page width"
  if (settings.fitWithinPageWidth && widthMm > maxWidthMm) {
    const shrink = maxWidthMm / widthMm;
    widthMm = maxWidthMm;
    if (settings.maintainAspectRatio) {
      heightMm *= shrink;
    }
  }

  return {
    widthMm: Math.max(10, Math.round(widthMm * 10) / 10),
    heightMm: Math.max(6, Math.round(heightMm * 10) / 10),
    aspect,
  };
}

/**
 * Generates the exact ordered list of measurable flow units from a LabRecord.
 * Every pagination rule and per-question override is encoded cleanly here.
 */
export function buildFlowUnits(
  record: LabRecord,
  template: RecordTemplateSettings = DEFAULT_TEMPLATE_SETTINGS,
): FlowUnit[] {
  const units: FlowUnit[] = [];

  // 1. Page 1 Header table (always flush at top of page 1)
  units.push({
    key: 'header',
    padded: false,
    html: renderHeaderTableHtml(record, template),
    metaLabel: 'header',
  });

  // 2. Aim section (kept together with description, appears once)
  units.push({
    key: 'aim',
    padded: true,
    html: renderAimHtml(record),
    metaLabel: 'aim',
  });

  // 3. Questions
  record.questions.forEach((q: QuestionItem, idx: number) => {
    const qNum = idx + 1;
    const layout = q.layout || DEFAULT_QUESTION_LAYOUT;
    const prevLayout = idx > 0 ? record.questions[idx - 1].layout || DEFAULT_QUESTION_LAYOUT : null;
    const forceBreakBefore =
      Boolean(layout.startOnNewPage) || Boolean(prevLayout?.pageBreakAfter);
    const firstCls = idx === 0 ? 'doc-question-first' : '';

    // 3a. Question heading + description (+ optional Sample Input / Expected Output)
    const descLines = buildDescriptionLines(q.description);
    const metaInput = renderMetaLineHtml('Sample Input:', q.sampleInput);
    const metaOutput = renderMetaLineHtml('Expected Output:', q.expectedOutput);
    const allDescLines = [
      ...descLines,
      ...(metaInput ? [metaInput] : []),
      ...(metaOutput ? [metaOutput] : []),
    ];

    if (layout.keepHeadingWithDescription && allDescLines.length <= 12) {
      units.push({
        key: `q-${q.id}-desc`,
        padded: true,
        forceBreakBefore,
        html: `
          <div class="doc-keep-with-next ${firstCls}">
            <h3 class="doc-heading doc-question-header">Question-${qNum} :</h3>
            <div class="doc-question-desc">${allDescLines.join('')}</div>
          </div>
        `,
        metaLabel: `Q${qNum}-desc`,
      });
    } else if (layout.keepHeadingWithDescription) {
      const headCount = Math.min(2, allDescLines.length);
      units.push({
        key: `q-${q.id}-desc-head`,
        padded: true,
        forceBreakBefore,
        html: `
          <div class="doc-keep-with-next ${firstCls}">
            <h3 class="doc-heading doc-question-header">Question-${qNum} :</h3>
            <div class="doc-question-desc">${allDescLines.slice(0, headCount).join('')}</div>
          </div>
        `,
        metaLabel: `Q${qNum}-desc-head`,
      });
      const tailLines = allDescLines.slice(headCount);
      if (tailLines.length > 0) {
        units.push({
          key: `q-${q.id}-desc-tail`,
          padded: true,
          splittableKind: 'desc-lines',
          lineItems: tailLines,
          html: `<div class="doc-question-desc">${tailLines.join('')}</div>`,
          metaLabel: `Q${qNum}-desc-tail`,
        });
      }
    } else {
      units.push({
        key: `q-${q.id}-heading`,
        padded: true,
        forceBreakBefore,
        html: `<div class="${firstCls}"><h3 class="doc-heading doc-question-header">Question-${qNum} :</h3></div>`,
        metaLabel: `Q${qNum}-heading`,
      });
      units.push({
        key: `q-${q.id}-desc-split`,
        padded: true,
        splittableKind: 'desc-lines',
        lineItems: allDescLines,
        html: `<div class="doc-question-desc">${allDescLines.join('')}</div>`,
        metaLabel: `Q${qNum}-desc-split`,
      });
    }

    // 3b. Program heading + code (space-aware line splitting for long programs!)
    const rawCodeText = q.programCode.replace(/\r\n/g, '\n');
    const shouldStripEmptyLines = q.removeEmptyLines !== false;
    const rawCodeLines = rawCodeText.length > 0 ? rawCodeText.split('\n') : [];
    const codeLines = shouldStripEmptyLines
      ? rawCodeLines.filter((line) => line.trim().length > 0)
      : rawCodeLines;
    const codeLineHtmls = codeLines.map(
      (line) => `<div class="doc-code-line">${line.length ? escapeHtml(line) : '&nbsp;'}</div>`,
    );

    if (codeLineHtmls.length === 0) {
      units.push({
        key: `q-${q.id}-code`,
        padded: true,
        html: `
          <div class="doc-code-keep">
            <h3 class="doc-heading doc-program-heading">Program :</h3>
            <div class="doc-code-block doc-placeholder-text">[Program code]</div>
          </div>
        `,
        metaLabel: `Q${qNum}-code`,
      });
    } else if (layout.keepProgramWithCode && codeLineHtmls.length <= 24) {
      // Short/medium program: keep heading + code together cleanly
      units.push({
        key: `q-${q.id}-code`,
        padded: true,
        html: `
          <div class="doc-code-keep">
            <h3 class="doc-heading doc-program-heading">Program :</h3>
            <div class="doc-code-block">${codeLineHtmls.join('')}</div>
          </div>
        `,
        metaLabel: `Q${qNum}-code`,
      });
    } else {
      // Long program (or user disabled keepProgramWithCode):
      // Keep heading with first 3 lines so heading is never orphaned, let remainder flow line-by-line!
      const headCount = layout.keepProgramWithCode ? Math.min(3, codeLineHtmls.length) : 0;
      if (headCount > 0) {
        units.push({
          key: `q-${q.id}-code-head`,
          padded: true,
          html: `
            <div class="doc-keep-with-next">
              <h3 class="doc-heading doc-program-heading">Program :</h3>
              <div class="doc-code-block">${codeLineHtmls.slice(0, headCount).join('')}</div>
            </div>
          `,
          metaLabel: `Q${qNum}-code-head`,
        });
      } else {
        units.push({
          key: `q-${q.id}-code-heading`,
          padded: true,
          html: `<h3 class="doc-heading doc-program-heading">Program :</h3>`,
          metaLabel: `Q${qNum}-code-heading`,
        });
      }
      const tailLines = codeLineHtmls.slice(headCount);
      if (tailLines.length > 0) {
        units.push({
          key: `q-${q.id}-code-tail`,
          padded: true,
          splittableKind: 'code-lines',
          lineItems: tailLines,
          html: `<div class="doc-code-block">${tailLines.join('')}</div>`,
          metaLabel: `Q${qNum}-code-tail`,
        });
      }
    }

    // 3c. Output heading + content (supports multiple evenly-sized screenshots!)
    const imgSettings = q.imageSettings || DEFAULT_IMAGE_SETTINGS;
    const outputImages = Array.isArray(q.outputImages) ? q.outputImages : [];
    const hasUploadedImages = q.outputType === 'image' && outputImages.length > 0;

    if (hasUploadedImages) {
      if (!layout.keepOutputWithContent) {
        units.push({
          key: `q-${q.id}-output-head`,
          padded: true,
          html: `<div class="doc-output-group"><h3 class="doc-heading doc-output-heading">Output :</h3></div>`,
          metaLabel: `Q${qNum}-output-head`,
        });
      }

      outputImages.forEach((src, imgIdx) => {
        const pairWithHeading = layout.keepOutputWithContent && imgIdx === 0;
        const isContinuation = imgIdx > 0;
        const meta: OutputImageMeta = {
          qNum,
          src,
          settings: imgSettings,
          keepOutputWithContent: pairWithHeading,
          groupId: q.id,
          groupSize: outputImages.length,
          imageIndex: imgIdx,
          isContinuation,
        };
        const imgHtml = renderOutputImageHtml(
          src,
          qNum,
          imgSettings,
          undefined,
          undefined,
          { isContinuation, imageIndex: imgIdx },
        );

        if (pairWithHeading) {
          units.push({
            key: `q-${q.id}-output-img-${imgIdx}`,
            padded: true,
            outputImageMeta: meta,
            html: `
              <div class="doc-output-group">
                <h3 class="doc-heading doc-output-heading">Output :</h3>
                ${imgHtml}
              </div>
            `,
            metaLabel: `Q${qNum}-output-img-${imgIdx + 1}`,
          });
        } else {
          units.push({
            key: `q-${q.id}-output-body-img-${imgIdx}`,
            padded: true,
            isStandaloneImageBody: true,
            outputImageMeta: meta,
            html: imgHtml,
            metaLabel: `Q${qNum}-output-body-img-${imgIdx + 1}`,
          });
        }
      });
    } else if (layout.keepOutputWithContent) {
      units.push({
        key: `q-${q.id}-output`,
        padded: true,
        html: `
          <div class="doc-output-group">
            <h3 class="doc-heading doc-output-heading">Output :</h3>
            ${renderOutputBodyHtml(q, qNum)}
          </div>
        `,
        metaLabel: `Q${qNum}-output`,
      });
    } else {
      units.push({
        key: `q-${q.id}-output-head`,
        padded: true,
        html: `<div class="doc-output-group"><h3 class="doc-heading doc-output-heading">Output :</h3></div>`,
        metaLabel: `Q${qNum}-output-head`,
      });
      units.push({
        key: `q-${q.id}-output-body`,
        padded: true,
        html: renderOutputBodyHtml(q, qNum),
        metaLabel: `Q${qNum}-output-body`,
      });
    }
  });

  // 4. Final Result (always once, always kept together, anchored at bottom of final page)
  units.push({
    key: 'result',
    padded: true,
    isResult: true,
    html: renderResultHtml(record),
    metaLabel: 'result',
  });

  return units;
}

function measureOuterHeightPx(el: HTMLElement): number {
  const rect = el.getBoundingClientRect();
  const styles = window.getComputedStyle(el);
  const mt = parseFloat(styles.marginTop) || 0;
  const mb = parseFloat(styles.marginBottom) || 0;
  return rect.height + mt + mb;
}

function getInnerTopPaddingPx(el: HTMLElement): number {
  const innerFirst = el.querySelector(
    '.doc-aim-section, .doc-question-header, .doc-program-heading, .doc-output-group',
  ) as HTMLElement | null;
  if (!innerFirst) return 0;
  return parseFloat(window.getComputedStyle(innerFirst).paddingTop) || 0;
}

/**
 * Deterministic, space-aware A4 pagination engine executed against a real
 * measured DOM container at width `193mm` (inside the outer border).
 *
 * Used verbatim by BOTH LivePreview and Playwright PDF export — zero drift!
 */
export function paginateFromMeasureContainer(
  measureContainer: HTMLElement,
  units: FlowUnit[],
  settings: LayoutSettings = DEFAULT_LAYOUT_SETTINGS,
  template: RecordTemplateSettings = DEFAULT_TEMPLATE_SETTINGS,
): PaginatedPage[] {
  const metrics = getDocMetrics(template);
  const topPage1Mm = metrics.page1TopOffsetMm;
  const topPageNMm = Math.max(metrics.borderInsetMm + 3.5, settings.topPageMarginMm);
  const bottomMarginMm = Math.max(metrics.borderInsetMm + 3.5, settings.bottomPageMarginMm);
  // 4mm safety buffer during measurement prevents last-line clipping from sub-pixel font rounding.
  const effectiveBottomMarginMm = bottomMarginMm + 4;
  const resultBottomMm = Math.max(metrics.borderInsetMm + 4, settings.resultBottomSpacingMm);

  const page1CapacityPx = (metrics.pageHeightMm - topPage1Mm - effectiveBottomMarginMm) * MM_TO_PX;
  const pageNCapacityPx = (metrics.pageHeightMm - topPageNMm - effectiveBottomMarginMm) * MM_TO_PX;
  const minResultGapPx = metrics.minResultGapMm * MM_TO_PX;

  const getPageTopMm = (pIdx: number) => (pIdx === 0 ? topPage1Mm : topPageNMm);
  const getPageCapacityPx = (pIdx: number) => (pIdx === 0 ? page1CapacityPx : pageNCapacityPx);

  interface PageAccum {
    chunks: string[];
    usedPx: number;
    resultHtml: string | null;
  }

  const pages: PageAccum[] = [{ chunks: [], usedPx: 0, resultHtml: null }];
  let pageIdx = 0;

  const startNewPage = () => {
    pages.push({ chunks: [], usedPx: 0, resultHtml: null });
    pageIdx += 1;
  };

  const wrapChunk = (unit: FlowUnit, innerHtml: string, atTopOfLaterPage: boolean) => {
    const cls = [
      'doc-unit',
      unit.padded ? 'doc-body-pad' : '',
      atTopOfLaterPage ? 'doc-at-page-top' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return `<div class="${cls}">${innerHtml}</div>`;
  };

  const children = Array.from(measureContainer.children) as HTMLElement[];

  // Pre-compute balanced shared widths for questions that have multiple screenshots
  // in Auto size mode so every screenshot in the same question renders cleanly & evenly.
  const groupMaxNaturalWidthMm = new Map<string, number>();
  children.forEach((child, idx) => {
    const unit = units[idx];
    const meta = unit?.outputImageMeta;
    if (!meta || meta.groupSize <= 1) return;
    if (meta.settings.widthMm !== null || meta.settings.heightMm !== null) return;
    const imgEl = child.querySelector('img') as HTMLImageElement | null;
    const natW = imgEl?.naturalWidth || 460;
    const natWMm = Math.min(metrics.printableWidthMm, natW / MM_TO_PX);
    const prev = groupMaxNaturalWidthMm.get(meta.groupId) ?? 0;
    if (natWMm > prev) {
      groupMaxNaturalWidthMm.set(meta.groupId, natWMm);
    }
  });

  let resultUnit: FlowUnit | null = null;
  let resultHeightPx = 0;

  children.forEach((child, idx) => {
    const unit = units[idx];
    if (!unit) return;

    if (unit.isResult) {
      resultUnit = unit;
      resultHeightPx = Math.max(0, measureOuterHeightPx(child));
      return;
    }

    // Honor manual page break (never creates a blank duplicate page)
    if (unit.forceBreakBefore && pages[pageIdx].usedPx > 0) {
      startNewPage();
    }

    // === SPACE-AWARE OUTPUT IMAGE PLACEMENT & PROPORTIONAL RESIZING ===
    if (unit.outputImageMeta) {
      const meta = unit.outputImageMeta;
      const imgEl = child.querySelector('img') as HTMLImageElement | null;
      const natW = imgEl?.naturalWidth || 0;
      const natH = imgEl?.naturalHeight || 0;

      const evenWidthMm =
        meta.groupSize > 1 ? groupMaxNaturalWidthMm.get(meta.groupId) ?? null : null;
      const desired = computeDesiredImageSizeMm(
        natW,
        natH,
        meta.settings,
        evenWidthMm,
        metrics.printableWidthMm,
      );
      const desiredHPx = desired.heightMm * MM_TO_PX;

      // Measure heading + padding overhead separately from the image
      let overheadPx = 0;
      if (meta.keepOutputWithContent) {
        const headingEl = child.querySelector('.doc-output-heading') as HTMLElement | null;
        const headingH = headingEl ? measureOuterHeightPx(headingEl) : 24;
        overheadPx = getInnerTopPaddingPx(child) + headingH;
      } else if (meta.isContinuation) {
        overheadPx = MULTI_IMAGE_GAP_MM * MM_TO_PX;
      }

      const cap = getPageCapacityPx(pageIdx);
      const currentUsed = pages[pageIdx].usedPx;
      const atTopLater = pageIdx > 0 && currentUsed === 0;
      const effectiveOverheadPx = atTopLater
        ? meta.keepOutputWithContent
          ? Math.max(0, overheadPx - getInnerTopPaddingPx(child))
          : 0
        : overheadPx;
      const remainingForImgPx = cap - currentUsed - effectiveOverheadPx;

      // Minimum readable height floor (mm -> px)
      const minReadablePx = Math.min(
        desiredHPx,
        Math.max(15, settings.minImageHeightMm) * MM_TO_PX,
      );

      let placedAtTopLater = atTopLater;
      let resolvedW = desired.widthMm;
      let resolvedH = desired.heightMm;

      // Helper to shrink image proportionally to fit a target height (and respect printable width)
      const shrinkToHeightPx = (maxHPx: number) => {
        const maxHMm = Math.max(10, Math.floor((maxHPx / MM_TO_PX) * 10) / 10);
        if (desired.heightMm <= maxHMm) return;
        if (meta.settings.maintainAspectRatio) {
          const factor = maxHMm / desired.heightMm;
          resolvedH = Math.floor(desired.heightMm * factor * 10) / 10;
          resolvedW = Math.floor(desired.widthMm * factor * 10) / 10;
        } else {
          resolvedH = maxHMm;
        }
      };

      // Case 1: Image fits comfortably at its desired size in remaining page space (+1px rounding tolerance)
      if (desiredHPx <= remainingForImgPx + 1) {
        // Use exact desired size on current page!
      }
      // Case 2: Doesn't fit at desired size, try proportional auto-resize if enabled
      else if (
        currentUsed > 0 &&
        settings.autoResizeImages &&
        remainingForImgPx >= minReadablePx
      ) {
        shrinkToHeightPx(remainingForImgPx - 1);
      }
      // Case 3: Too small/tight on current page -> move entire Output section / image to next page!
      else if (currentUsed > 0) {
        startNewPage();
        placedAtTopLater = true;
        const freshCap = getPageCapacityPx(pageIdx);
        const freshOverhead = meta.keepOutputWithContent
          ? Math.max(0, overheadPx - getInnerTopPaddingPx(child))
          : 0;
        const maxFreshImgPx = freshCap - Math.max(0, freshOverhead);
        if (desiredHPx > maxFreshImgPx) {
          shrinkToHeightPx(maxFreshImgPx - 1);
        }
      }
      // Case 4: Already at top of page and taller than the whole page -> scale proportionally to fit
      else if (desiredHPx > remainingForImgPx) {
        shrinkToHeightPx(remainingForImgPx - 1);
      }

      const finalOverheadPx = placedAtTopLater
        ? meta.keepOutputWithContent
          ? Math.max(0, overheadPx - getInnerTopPaddingPx(child))
          : 0
        : overheadPx;
      const finalImgHtml = renderOutputImageHtml(
        meta.src,
        meta.qNum,
        meta.settings,
        resolvedW,
        resolvedH,
        {
          isContinuation: meta.isContinuation && !placedAtTopLater,
          imageIndex: meta.imageIndex,
        },
      );
      const finalBlockHtml = meta.keepOutputWithContent
        ? `
          <div class="doc-output-group">
            <h3 class="doc-heading doc-output-heading">Output :</h3>
            ${finalImgHtml}
          </div>
        `
        : finalImgHtml;

      pages[pageIdx].chunks.push(wrapChunk(unit, finalBlockHtml, placedAtTopLater));
      pages[pageIdx].usedPx += finalOverheadPx + resolvedH * MM_TO_PX;
      return;
    }

    // === STANDARD ATOMIC & SPLITTABLE UNITS ===
    const totalH = measureOuterHeightPx(child);
    const cap = getPageCapacityPx(pageIdx);
    const currentUsed = pages[pageIdx].usedPx;
    const topPadPx = pageIdx > 0 && currentUsed === 0 ? getInnerTopPaddingPx(child) : 0;
    const effectiveH = Math.max(0, totalH - topPadPx);

    // Fits cleanly on current page (+1px tolerance avoids spurious bumps for tight fits)
    if (currentUsed + effectiveH <= cap + 1) {
      pages[pageIdx].chunks.push(wrapChunk(unit, unit.html, pageIdx > 0 && currentUsed === 0));
      pages[pageIdx].usedPx += effectiveH;
      return;
    }

    // Splittable line blocks (long code or long description)
    if (unit.splittableKind && unit.lineItems && unit.lineItems.length > 0) {
      const innerContainer = child.querySelector(
        unit.splittableKind === 'code-lines' ? '.doc-code-block' : '.doc-question-desc',
      ) as HTMLElement | null;
      const lineEls = innerContainer
        ? (Array.from(innerContainer.children) as HTMLElement[])
        : [];

      if (lineEls.length === unit.lineItems.length) {
        const wrapperClass =
          unit.splittableKind === 'code-lines' ? 'doc-code-block' : 'doc-question-desc';
        let batch: string[] = [];
        let batchH = 0;

        const flushBatch = () => {
          if (batch.length === 0) return;
          const html = `<div class="${wrapperClass}">${batch.join('')}</div>`;
          pages[pageIdx].chunks.push(wrapChunk(unit, html, false));
          pages[pageIdx].usedPx += batchH;
          batch = [];
          batchH = 0;
        };

        for (let i = 0; i < lineEls.length; i += 1) {
          const lh = measureOuterHeightPx(lineEls[i]) || 17;
          const pCap = getPageCapacityPx(pageIdx);
          if (
            pages[pageIdx].usedPx + batchH + lh > pCap + 0.5 &&
            (pages[pageIdx].usedPx > 0 || batchH > 0)
          ) {
            flushBatch();
            startNewPage();
          }
          batch.push(unit.lineItems[i]);
          batchH += lh;
        }
        flushBatch();
        return;
      }
    }

    // Non-splittable atomic unit didn't fit on current page: move cleanly to next page
    if (currentUsed > 0) {
      startNewPage();
      const newTopPadPx = getInnerTopPaddingPx(child);
      pages[pageIdx].chunks.push(wrapChunk(unit, unit.html, true));
      pages[pageIdx].usedPx += Math.max(0, totalH - newTopPadPx);
    } else {
      pages[pageIdx].chunks.push(wrapChunk(unit, unit.html, pageIdx > 0));
      pages[pageIdx].usedPx += effectiveH;
    }
  });

  // === Anchor Final Result Near the Bottom of the Final Page ===
  if (resultUnit) {
    const finalPageTopMm = getPageTopMm(pageIdx);
    const currentBottomYPx = finalPageTopMm * MM_TO_PX + pages[pageIdx].usedPx;
    const resultTopYPx =
      (metrics.pageHeightMm - resultBottomMm) * MM_TO_PX - resultHeightPx;

    const hasSpaceOnCurrentPage =
      pages[pageIdx].usedPx === 0 || currentBottomYPx + minResultGapPx <= resultTopYPx;

    if (!hasSpaceOnCurrentPage) {
      startNewPage();
    }

    pages[pageIdx].resultHtml = (resultUnit as FlowUnit).html;
  }

  return pages.map((p, idx) => ({
    index: idx,
    flowHtml: p.chunks.join(''),
    resultHtml: p.resultHtml,
    pageTopMm: getPageTopMm(idx),
    pageBottomMm: bottomMarginMm,
    resultBottomMm,
  }));
}
