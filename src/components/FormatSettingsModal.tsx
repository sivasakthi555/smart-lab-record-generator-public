import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileUp,
  KeyRound,
  Loader2,
  Palette,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  BodyFontFamily,
  BorderStyleOption,
  DEFAULT_TEMPLATE_SETTINGS,
  HeaderLayoutStyle,
  PageNumberPosition,
  RecordTemplateSettings,
} from '../types/labRecord';
import { buildTemplateJson, parseTemplateJson } from '../utils/storage';

interface FormatSettingsModalProps {
  open: boolean;
  template: RecordTemplateSettings;
  userApiKey: string;
  onSaveUserApiKey: (key: string) => void;
  onChangeTemplate: (next: RecordTemplateSettings) => void;
  onResetTemplate: () => void;
  onClose: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const MAX_REF_PDF_BYTES = 10 * 1024 * 1024;

function readPdfBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read reference PDF.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read reference PDF.'));
    reader.readAsDataURL(file);
  });
}

export function FormatSettingsModal({
  open,
  template,
  userApiKey,
  onSaveUserApiKey,
  onChangeTemplate,
  onResetTemplate,
  onClose,
  onNotify,
}: FormatSettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const importJsonRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'manual' | 'reference'>('manual');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractSummary, setExtractSummary] = useState('');
  const [extractError, setExtractError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const update = <K extends keyof RecordTemplateSettings>(
    field: K,
    value: RecordTemplateSettings[K],
  ) => {
    onChangeTemplate({ ...template, [field]: value });
  };

  const handleReferencePdfSelected = async (file: File) => {
    setExtractError('');
    setExtractSummary('');

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setExtractError('Please select a valid PDF file (.pdf).');
      return;
    }
    if (file.size > MAX_REF_PDF_BYTES) {
      setExtractError('Reference PDF must be under 10 MB.');
      return;
    }

    setIsExtracting(true);
    try {
      const pdfBase64 = await readPdfBase64(file);
      const response = await fetch('/api/extract-format', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pdfBase64,
          fileName: file.name,
          ...(userApiKey.trim() ? { userApiKey: userApiKey.trim() } : {}),
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        template?: RecordTemplateSettings;
        summary?: string;
        error?: string;
      };

      if (!response.ok || !payload.template) {
        throw new Error(
          payload.error || `Format extraction server returned HTTP ${response.status}.`,
        );
      }

      onChangeTemplate(payload.template);
      setExtractSummary(
        payload.summary || `Saved "${payload.template.name}" to your browser.`,
      );
      onNotify(
        'success',
        `Reference format "${payload.template.name}" extracted and saved locally.`,
      );
    } catch (err) {
      setExtractError(
        err instanceof Error ? err.message : 'Failed to extract format from PDF.',
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleExportTemplate = () => {
    const json = buildTemplateJson(template);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const safeName =
      template.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'lab-record-template';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('success', 'Template JSON exported.');
  };

  const handleImportTemplate = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseTemplateJson(text);
      onChangeTemplate(imported);
      onNotify('success', `Imported template "${imported.name}".`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Could not import template JSON.',
      );
    }
  };

  const inputClass =
    'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none';
  const labelClass = 'mb-1 block text-[11px] font-semibold text-slate-700';

  const headerOptions: Array<{
    id: HeaderLayoutStyle;
    label: string;
    desc: string;
  }> = [
    {
      id: 'split-left-meta',
      label: 'Split Left Meta',
      desc: 'Ex.no/Date/Roll on left, Title on right',
    },
    {
      id: 'split-right-meta',
      label: 'Split Right Meta',
      desc: 'Title on left, Ex.no/Date/Roll on right',
    },
    {
      id: 'stacked-center',
      label: 'Stacked Center',
      desc: 'Title row on top, metadata row below',
    },
    {
      id: 'minimal-line',
      label: 'Minimal Line',
      desc: 'Centered title with inline metadata rule',
    },
  ];

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current && !isExtracting) onClose();
      }}
      className="m-auto w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Palette className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Format Settings
            </h2>
            <p className="text-xs text-slate-500">
              Customize your college PDF layout once or extract it from a Reference PDF.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isExtracting}
          onClick={onClose}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
          aria-label="Close format settings dialog"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Mode tabs */}
      <div className="flex border-b border-slate-200 bg-slate-50 px-5">
        <button
          type="button"
          onClick={() => setTab('manual')}
          className={`border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
            tab === 'manual'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Manual Layout Controls
        </button>
        <button
          type="button"
          onClick={() => setTab('reference')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
            tab === 'reference'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Extract from Reference PDF
        </button>
      </div>

      {/* Body */}
      <div className="max-h-[58vh] overflow-y-auto px-5 py-4">
        {tab === 'manual' ? (
          <div className="space-y-4">
            {/* Template name */}
            <div>
              <label htmlFor="tpl-name" className={labelClass}>
                Template Name
              </label>
              <input
                id="tpl-name"
                type="text"
                value={template.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder="e.g., CIT Python Lab Format"
                className={inputClass}
              />
            </div>

            {/* Header Box Layout */}
            <div>
              <span className={labelClass}>Header Box Layout</span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {headerOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => update('headerLayout', opt.id)}
                    className={`rounded-lg border px-3 py-2 text-left transition ${
                      template.headerLayout === opt.id
                        ? 'border-slate-900 bg-slate-900/5 ring-1 ring-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900">{opt.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{opt.desc}</p>
                  </button>
                ))}
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label htmlFor="tpl-meta-w" className={labelClass}>
                    Meta Width (%)
                  </label>
                  <input
                    id="tpl-meta-w"
                    type="number"
                    min={25}
                    max={45}
                    step={0.5}
                    value={template.headerMetaWidthPercent}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('headerMetaWidthPercent', Math.min(45, Math.max(25, v)));
                      }
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpl-title-pt" className={labelClass}>
                    Title Size (pt)
                  </label>
                  <input
                    id="tpl-title-pt"
                    type="number"
                    min={12}
                    max={22}
                    step={0.5}
                    value={template.headerTitleFontSizePt}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('headerTitleFontSizePt', Math.min(22, Math.max(12, v)));
                      }
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpl-meta-pt" className={labelClass}>
                    Meta Size (pt)
                  </label>
                  <input
                    id="tpl-meta-pt"
                    type="number"
                    min={8.5}
                    max={13}
                    step={0.5}
                    value={template.headerMetaFontSizePt}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('headerMetaFontSizePt', Math.min(13, Math.max(8.5, v)));
                      }
                    }}
                    className={inputClass}
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={template.headerTitleUppercase}
                      onChange={(e) => update('headerTitleUppercase', e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                    />
                    Uppercase
                  </label>
                </div>
              </div>
            </div>

            {/* Border Style */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <span className={labelClass}>Page Border</span>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label htmlFor="tpl-border-style" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Style
                  </label>
                  <select
                    id="tpl-border-style"
                    value={template.borderStyle}
                    onChange={(e) =>
                      update('borderStyle', e.target.value as BorderStyleOption)
                    }
                    className={inputClass}
                  >
                    <option value="solid">Solid</option>
                    <option value="double">Double</option>
                    <option value="none">None</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="tpl-border-w" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Thickness (pt)
                  </label>
                  <input
                    id="tpl-border-w"
                    type="number"
                    min={0.5}
                    max={4}
                    step={0.1}
                    disabled={template.borderStyle === 'none'}
                    value={template.borderWidthPt}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('borderWidthPt', Math.min(4, Math.max(0.5, v)));
                      }
                    }}
                    className={`${inputClass} disabled:opacity-50`}
                  />
                </div>
                <div>
                  <label htmlFor="tpl-border-inset" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Inset (mm)
                  </label>
                  <input
                    id="tpl-border-inset"
                    type="number"
                    min={4}
                    max={16}
                    step={0.5}
                    value={template.borderInsetMm}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('borderInsetMm', Math.min(16, Math.max(4, v)));
                      }
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpl-border-color" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Color
                  </label>
                  <input
                    id="tpl-border-color"
                    type="color"
                    disabled={template.borderStyle === 'none'}
                    value={template.borderColor}
                    onChange={(e) => update('borderColor', e.target.value)}
                    className="h-[30px] w-full cursor-pointer rounded-md border border-slate-300 bg-white p-0.5 disabled:opacity-50"
                  />
                </div>
              </div>
            </div>

            {/* Typography & Margins */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <span className={labelClass}>Typography &amp; Margins</span>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label htmlFor="tpl-font" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Font Family
                  </label>
                  <select
                    id="tpl-font"
                    value={template.bodyFontFamily}
                    onChange={(e) =>
                      update('bodyFontFamily', e.target.value as BodyFontFamily)
                    }
                    className={inputClass}
                  >
                    <option value="times">Times New Roman</option>
                    <option value="georgia">Georgia</option>
                    <option value="arial">Arial</option>
                    <option value="calibri">Calibri</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="tpl-body-pt" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Body Size (pt)
                  </label>
                  <input
                    id="tpl-body-pt"
                    type="number"
                    min={9.5}
                    max={13.5}
                    step={0.5}
                    value={template.bodyFontSizePt}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('bodyFontSizePt', Math.min(13.5, Math.max(9.5, v)));
                      }
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpl-head-pt" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Heading Size (pt)
                  </label>
                  <input
                    id="tpl-head-pt"
                    type="number"
                    min={10.5}
                    max={15}
                    step={0.5}
                    value={template.headingFontSizePt}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('headingFontSizePt', Math.min(15, Math.max(10.5, v)));
                      }
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpl-code-pt" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Code Size (pt)
                  </label>
                  <input
                    id="tpl-code-pt"
                    type="number"
                    min={8.5}
                    max={13}
                    step={0.5}
                    value={template.codeFontSizePt}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('codeFontSizePt', Math.min(13, Math.max(8.5, v)));
                      }
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpl-pad-x" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Side Padding (mm)
                  </label>
                  <input
                    id="tpl-pad-x"
                    type="number"
                    min={8}
                    max={25}
                    step={0.5}
                    value={template.bodyPadXMm}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('bodyPadXMm', Math.min(25, Math.max(8, v)));
                      }
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpl-top-m" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Top Margin (mm)
                  </label>
                  <input
                    id="tpl-top-m"
                    type="number"
                    min={12}
                    max={45}
                    step={1}
                    value={template.topPageMarginMm}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('topPageMarginMm', Math.min(45, Math.max(12, v)));
                      }
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpl-bot-m" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Bottom Margin (mm)
                  </label>
                  <input
                    id="tpl-bot-m"
                    type="number"
                    min={12}
                    max={45}
                    step={1}
                    value={template.bottomPageMarginMm}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        update('bottomPageMarginMm', Math.min(45, Math.max(12, v)));
                      }
                    }}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            {/* Page Numbers */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <span className={labelClass}>Page Numbers</span>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="tpl-pn-pos" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Position
                  </label>
                  <select
                    id="tpl-pn-pos"
                    value={template.pageNumberPosition}
                    onChange={(e) =>
                      update('pageNumberPosition', e.target.value as PageNumberPosition)
                    }
                    className={inputClass}
                  >
                    <option value="none">None</option>
                    <option value="bottom-center">Bottom Center</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="top-right">Top Right</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="tpl-pn-prefix" className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Prefix
                  </label>
                  <input
                    id="tpl-pn-prefix"
                    type="text"
                    disabled={template.pageNumberPosition === 'none'}
                    value={template.pageNumberPrefix}
                    onChange={(e) => update('pageNumberPrefix', e.target.value)}
                    placeholder="Page "
                    className={`${inputClass} disabled:opacity-50`}
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      disabled={template.pageNumberPosition === 'none'}
                      checked={template.pageNumberShowTotal}
                      onChange={(e) => update('pageNumberShowTotal', e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                    />
                    Show &ldquo;of N&rdquo;
                  </label>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleReferencePdfSelected(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              disabled={isExtracting}
              onClick={() => pdfInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center transition hover:border-slate-400 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isExtracting ? (
                <Loader2 className="mb-2 h-7 w-7 animate-spin text-slate-700" />
              ) : (
                <FileUp className="mb-2 h-7 w-7 text-slate-600" />
              )}
              <span className="text-sm font-semibold text-slate-900">
                {isExtracting
                  ? 'Analyzing Reference PDF with Gemini...'
                  : 'Upload Reference PDF (One-Time)'}
              </span>
              <span className="mt-1 max-w-md text-[11px] text-slate-500">
                Upload a sample lab record PDF from your college once. We extract its header layout,
                border style, font, margins, and page numbers into a reusable JSON saved in your
                browser so you never need to re-upload it.
              </span>
            </button>

            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                Optional Gemini API Key (saved locally)
              </div>
              <input
                type="password"
                value={userApiKey}
                onChange={(e) => onSaveUserApiKey(e.target.value)}
                placeholder="Leave blank to use shared server key"
                autoComplete="off"
                className={`${inputClass} font-mono`}
              />
            </div>

            {extractSummary && (
              <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">Template extracted &amp; saved!</p>
                  <p className="mt-0.5">{extractSummary}</p>
                </div>
              </div>
            )}

            {extractError && (
              <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{extractError}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Share / Backup / Done Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={importJsonRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportTemplate(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => importJsonRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            title="Import a classmate's college format template JSON"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Template
          </button>
          <button
            type="button"
            onClick={handleExportTemplate}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            title="Export template JSON to share with classmates"
          >
            <Download className="h-3.5 w-3.5" />
            Export Template
          </button>
          {JSON.stringify(template) !== JSON.stringify(DEFAULT_TEMPLATE_SETTINGS) && (
            <button
              type="button"
              onClick={onResetTemplate}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-200 hover:text-slate-900"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Done
        </button>
      </div>
    </dialog>
  );
}
