import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import {
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_TEMPLATE_SETTINGS,
  LabRecord,
  RecordTemplateSettings,
} from '../types/labRecord';
import {
  PaginatedPage,
  formatPageNumberLabel,
  getDocMetrics,
  getLabDocumentCss,
} from '../utils/documentHtml';
import {
  MM_TO_PX,
  buildFlowUnits,
  paginateFromMeasureContainer,
} from '../utils/paginateDocument';

interface LivePreviewProps {
  record: LabRecord;
  template?: RecordTemplateSettings;
  onPagesChange?: (pages: PaginatedPage[]) => void;
}

export function LivePreview({
  record,
  template = DEFAULT_TEMPLATE_SETTINGS,
  onPagesChange,
}: LivePreviewProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const lastMeasureSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const [pages, setPages] = useState<PaginatedPage[]>([]);
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [containerWidth, setContainerWidth] = useState(640);
  const [measureTick, setMeasureTick] = useState(0);

  const metrics = useMemo(() => getDocMetrics(template), [template]);
  const a4WidthPx = metrics.pageWidthMm * MM_TO_PX;
  const a4HeightPx = metrics.pageHeightMm * MM_TO_PX;

  const settings = record.layoutSettings || DEFAULT_LAYOUT_SETTINGS;
  const units = useMemo(() => buildFlowUnits(record, template), [record, template]);
  const docCss = useMemo(
    () => getLabDocumentCss(settings, template),
    [settings, template],
  );

  // Track container width for "Fit" zoom mode
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    setContainerWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // Re-measure smoothly on changes (fast debounce keeps typing responsive)
  const [debouncedState, setDebouncedState] = useState({ units, settings, template });
  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedState({ units, settings, template }),
      45,
    );
    return () => window.clearTimeout(timer);
  }, [units, settings, template]);

  // Re-measure when web fonts finish loading (prevents stale line-height metrics)
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts?.ready) return;
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (!cancelled) setMeasureTick((t) => t + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [template.bodyFontFamily]);

  // Re-measure whenever the offscreen sandbox changes size (e.g. CSS load,
  // image decode, font swap, or visibility change from display:none).
  useEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.round(entry.contentRect.width);
        const h = Math.round(entry.contentRect.height);
        const prev = lastMeasureSizeRef.current;
        if (Math.abs(w - prev.w) > 1 || Math.abs(h - prev.h) > 1) {
          lastMeasureSizeRef.current = { w, h };
          if (w > 0 && h > 0) {
            setMeasureTick((t) => t + 1);
          }
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Execute exact shared pagination engine against real DOM heights
  const runPagination = useCallback(() => {
    const container = measureRef.current;
    if (!container) return;

    // Never overwrite pagination with 0px measurements while layout is hidden
    const rect = container.getBoundingClientRect();
    if (debouncedState.units.length > 0 && (rect.width <= 0 || rect.height <= 0)) {
      return;
    }

    lastMeasureSizeRef.current = {
      w: Math.round(rect.width),
      h: Math.round(rect.height),
    };

    const imgs = Array.from(container.querySelectorAll('img'));
    const pendingImgs = imgs.filter((img) => !img.complete || img.naturalWidth === 0);
    if (pendingImgs.length > 0) {
      Promise.all(
        pendingImgs.map(
          (img) =>
            new Promise<void>((resolve) => {
              if (img.complete && img.naturalWidth > 0) return resolve();
              const timer = window.setTimeout(resolve, 1200);
              const done = () => {
                window.clearTimeout(timer);
                resolve();
              };
              img.addEventListener('load', done, { once: true });
              img.addEventListener('error', done, { once: true });
            }),
        ),
      ).then(() => setMeasureTick((t) => t + 1));
    }

    const nextPages = paginateFromMeasureContainer(
      container,
      debouncedState.units,
      debouncedState.settings,
      debouncedState.template,
    );
    setPages(nextPages);
    onPagesChange?.(nextPages);
  }, [debouncedState, onPagesChange]);

  useLayoutEffect(() => {
    runPagination();
  }, [runPagination, measureTick]);

  const effectiveZoom = useMemo(() => {
    if (typeof zoomMode === 'number') return zoomMode;
    const usable = Math.max(280, containerWidth - 40);
    return Math.min(1, Math.max(0.32, usable / a4WidthPx));
  }, [zoomMode, containerWidth, a4WidthPx]);

  const totalPages = Math.max(1, pages.length);

  return (
    <div className="flex h-full flex-col bg-slate-200/80">
      {/* Exact single-source-of-truth academic CSS shared verbatim with PDF output */}
      <style>{`${docCss}
        .doc-preview-sheet-shadow {
          box-shadow: 0 6px 24px rgba(15, 23, 42, 0.14), 0 1px 4px rgba(15, 23, 42, 0.08);
        }
      `}</style>

      {/* Preview toolbar */}
      <div className="flex items-center justify-between border-b border-slate-300 bg-white/90 px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-800">
            Live A4 Preview
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
            {totalPages} page{totalPages === 1 ? '' : 's'} &middot; Matches PDF 1:1
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              setZoomMode((z) => {
                const cur = typeof z === 'number' ? z : effectiveZoom;
                return Math.max(0.4, Math.round((cur - 0.1) * 100) / 100);
              })
            }
            className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center text-[11px] font-medium text-slate-600">
            {Math.round(effectiveZoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() =>
              setZoomMode((z) => {
                const cur = typeof z === 'number' ? z : effectiveZoom;
                return Math.min(1.4, Math.round((cur + 0.1) * 100) / 100);
              })
            }
            className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoomMode('fit')}
            className={`ml-1 inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
              zoomMode === 'fit'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Fit page width"
          >
            <Maximize2 className="h-3 w-3" />
            Fit
          </button>
        </div>
      </div>

      {/* Offscreen exact-width measurement sandbox portaled to document.body so it
          always measures real heights even when the preview pane is hidden (< lg) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-hidden="true"
            className="doc-root pointer-events-none fixed -left-[10000px] top-0 opacity-0"
            style={{ width: `${metrics.innerWidthMm}mm` }}
            ref={measureRef}
          >
            {debouncedState.units.map((unit) => (
              <div
                key={unit.key}
                className={unit.padded ? 'doc-body-pad' : ''}
                dangerouslySetInnerHTML={{ __html: unit.html }}
              />
            ))}
          </div>,
          document.body,
        )}

      {/* Paginated A4 pages viewport */}
      <div ref={scrollContainerRef} className="flex-1 overflow-auto px-4 py-6">
        <div className="flex flex-col items-center gap-7">
          {pages.map((page) => (
            <div key={page.index} className="flex flex-col items-center">
              <div
                style={{
                  width: `${Math.round(a4WidthPx * effectiveZoom)}px`,
                  height: `${Math.round(a4HeightPx * effectiveZoom)}px`,
                }}
              >
                <div
                  className="doc-page doc-root doc-preview-sheet-shadow origin-top-left"
                  style={{ transform: `scale(${effectiveZoom})` }}
                >
                  <div
                    className="doc-page-flow"
                    style={{
                      top: `${page.pageTopMm}mm`,
                      bottom: `${page.pageBottomMm}mm`,
                    }}
                    dangerouslySetInnerHTML={{ __html: page.flowHtml }}
                  />

                  {page.resultHtml && (
                    <div
                      className="doc-page-result-anchor"
                      style={{ bottom: `${page.resultBottomMm}mm` }}
                      dangerouslySetInnerHTML={{ __html: page.resultHtml }}
                    />
                  )}

                  {(() => {
                    const label = formatPageNumberLabel(page.index, totalPages, template);
                    if (!label || template.pageNumberPosition === 'none') return null;
                    return (
                      <div
                        className={`doc-page-number doc-page-number-${template.pageNumberPosition}`}
                      >
                        {label}
                      </div>
                    );
                  })()}

                  <div className="doc-page-border" />
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="rounded-full bg-slate-800/80 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  Page {page.index + 1} of {totalPages}
                </span>
                {page.resultHtml && (
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 shadow-xs">
                    Final Page &middot; Result Anchored
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
