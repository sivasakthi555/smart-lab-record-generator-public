import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_PROGRAMMING_LANGUAGES,
  DEFAULT_QUESTION_LAYOUT,
  ImageAlignment,
  LabRecord,
  LayoutSettings,
  OutputImageSettings,
  OutputType,
  QuestionItem,
  QuestionLayoutOptions,
} from '../types/labRecord';
import { formatDateForRecord } from '../utils/formatters';

interface EditorFormProps {
  record: LabRecord;
  languages: string[];
  pendingAimTemplate: string | null;
  pendingResultTemplate: string | null;
  onUpdateField: <K extends keyof LabRecord>(field: K, value: LabRecord[K]) => void;
  onAddLanguage: (name: string) => boolean;
  onRemoveLanguage: (name: string) => void;
  onResetLanguages: () => void;
  onResetAimToTemplate: () => void;
  onResetResultToTemplate: () => void;
  onDismissPendingAim: () => void;
  onDismissPendingResult: () => void;
  onAddQuestion: () => void;
  onRemoveQuestion: (id: string) => void;
  onMoveQuestion: (id: string, direction: 'up' | 'down') => void;
  onUpdateQuestion: (id: string, patch: Partial<QuestionItem>) => void;
  onUpdateQuestionImageSettings: (
    id: string,
    patch: Partial<OutputImageSettings>,
  ) => void;
  onResetQuestionImageSettings: (id: string) => void;
  onUpdateQuestionLayout: (id: string, patch: Partial<QuestionLayoutOptions>) => void;
  onUpdateLayoutSetting: <K extends keyof LayoutSettings>(
    field: K,
    value: LayoutSettings[K],
  ) => void;
  onResetLayoutSettings: () => void;
  onError: (msg: string) => void;
}

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

function handleCodeTabKey(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  value: string,
  onChange: (next: string) => void,
) {
  if (e.key !== 'Tab') return;
  e.preventDefault();
  const el = e.currentTarget;
  const start = el.selectionStart;
  const end = el.selectionEnd;
  const spaces = '    ';
  const next = value.substring(0, start) + spaces + value.substring(end);
  onChange(next);
  requestAnimationFrame(() => {
    el.selectionStart = start + spaces.length;
    el.selectionEnd = start + spaces.length;
  });
}

interface ImageUploaderProps {
  question: QuestionItem;
  qNum: number;
  onUpdate: (patch: Partial<QuestionItem>) => void;
  onUpdateSettings: (patch: Partial<OutputImageSettings>) => void;
  onResetSettings: () => void;
  onError: (msg: string) => void;
}

function readFileAsDataUrl(file: File): Promise<{ url: string; name: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve({ url: reader.result, name: file.name || 'output-screenshot.png' });
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function ImageUploader({
  question,
  qNum,
  onUpdate,
  onUpdateSettings,
  onResetSettings,
  onError,
}: ImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgSettings = question.imageSettings || DEFAULT_IMAGE_SETTINGS;
  const images = Array.isArray(question.outputImages) ? question.outputImages : [];
  const names = Array.isArray(question.outputImageNames) ? question.outputImageNames : [];

  const getLabel = (idx: number) => names[idx] || `Screenshot ${idx + 1}`;

  const processFiles = async (fileList: FileList | File[]) => {
    const rawFiles = Array.from(fileList);
    if (rawFiles.length === 0) return;

    const validFiles: File[] = [];
    for (const file of rawFiles) {
      if (!file.type.startsWith('image/')) {
        onError(`"${file.name || 'File'}" is not a valid image (PNG, JPG, WebP, or GIF).`);
        continue;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        onError(`"${file.name}" is larger than 10 MB. Please use a smaller screenshot.`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    try {
      const results = await Promise.all(validFiles.map(readFileAsDataUrl));
      const existingNames = images.map((_, i) => getLabel(i));
      onUpdate({
        outputType: 'image',
        outputImages: [...images, ...results.map((r) => r.url)],
        outputImageNames: [...existingNames, ...results.map((r) => r.name)],
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to read selected image(s).');
    }
  };

  const moveImage = (idx: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= images.length) return;
    const nextImages = [...images];
    const nextNames = images.map((_, i) => getLabel(i));
    const [movedImg] = nextImages.splice(idx, 1);
    const [movedName] = nextNames.splice(idx, 1);
    nextImages.splice(target, 0, movedImg);
    nextNames.splice(target, 0, movedName);
    onUpdate({ outputImages: nextImages, outputImageNames: nextNames });
  };

  const removeImage = (idx: number) => {
    const nextImages = images.filter((_, i) => i !== idx);
    const nextNames = images
      .map((_, i) => getLabel(i))
      .filter((_, i) => i !== idx);
    onUpdate({ outputImages: nextImages, outputImageNames: nextNames });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void processFiles(e.dataTransfer.files);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) pastedFiles.push(file);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      void processFiles(pastedFiles);
    }
  };

  const hasCustomImageSettings =
    imgSettings.widthMm !== null ||
    imgSettings.heightMm !== null ||
    imgSettings.scalePercent !== 100 ||
    imgSettings.alignment !== 'left' ||
    !imgSettings.maintainAspectRatio ||
    !imgSettings.fitWithinPageWidth;

  return (
    <div onPaste={handlePaste} onDragOver={(e) => e.preventDefault()} onDrop={handleDrop}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void processFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {images.length > 0 ? (
        <div className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              {images.length} Screenshot{images.length === 1 ? '' : 's'} Uploaded
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <Plus className="h-3 w-3" />
              Add More
            </button>
          </div>

          {/* Ordered screenshot list */}
          <div className="space-y-2">
            {images.map((src, idx) => (
              <div
                key={`${question.id}-img-${idx}`}
                className="rounded border border-slate-200 bg-white p-2"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded bg-slate-900 px-1 text-[10px] font-semibold text-white">
                      {idx + 1}
                    </span>
                    <span className="truncate text-xs font-medium text-slate-600">
                      {getLabel(idx)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {images.length > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveImage(idx, 'up')}
                          className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35"
                          title="Move screenshot up"
                          aria-label={`Move screenshot ${idx + 1} up`}
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === images.length - 1}
                          onClick={() => moveImage(idx, 'down')}
                          className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35"
                          title="Move screenshot down"
                          aria-label={`Move screenshot ${idx + 1} down`}
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                      title="Remove screenshot"
                      aria-label={`Remove screenshot ${idx + 1}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="overflow-hidden rounded border border-slate-100 bg-slate-50/60 p-1.5">
                  <img
                    src={src}
                    alt={`Output preview ${idx + 1} for Question-${qNum}`}
                    style={{
                      display: 'block',
                      maxHeight: '140px',
                      maxWidth: '100%',
                      margin:
                        imgSettings.alignment === 'center'
                          ? '0 auto'
                          : imgSettings.alignment === 'right'
                            ? '0 0 0 auto'
                            : '0 auto 0 0',
                      objectFit: imgSettings.maintainAspectRatio ? 'contain' : 'fill',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Drop hint for adding extra screenshots */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-1.5 rounded border border-dashed border-slate-300 bg-white px-3 py-2 text-[11px] font-medium text-slate-600 transition hover:border-slate-400 hover:bg-slate-100 hover:text-slate-900"
          >
            <Upload className="h-3.5 w-3.5" />
            Drop, paste (Ctrl/Cmd+V), or click to add more screenshots
          </button>

          {/* Independent Per-Question Size & Alignment Controls */}
          <div className="rounded border border-slate-200 bg-white p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Image Size &amp; Alignment (Q{qNum})
                {images.length > 1 && (
                  <span className="ml-1.5 font-normal normal-case tracking-normal text-slate-400">
                    &middot; even width across all {images.length}
                  </span>
                )}
              </span>
              {hasCustomImageSettings && (
                <button
                  type="button"
                  onClick={onResetSettings}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset dimensions
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div>
                <label
                  htmlFor={`img-w-${question.id}`}
                  className="mb-0.5 block text-[10px] font-semibold text-slate-600"
                >
                  Width (mm)
                </label>
                <input
                  id={`img-w-${question.id}`}
                  type="number"
                  min={15}
                  max={190}
                  step={1}
                  value={imgSettings.widthMm ?? ''}
                  placeholder="Auto"
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    onUpdateSettings({
                      widthMm: v === '' ? null : Math.min(190, Math.max(15, parseFloat(v))),
                    });
                  }}
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={`img-h-${question.id}`}
                  className="mb-0.5 block text-[10px] font-semibold text-slate-600"
                >
                  Height (mm)
                </label>
                <input
                  id={`img-h-${question.id}`}
                  type="number"
                  min={10}
                  max={250}
                  step={1}
                  value={imgSettings.heightMm ?? ''}
                  placeholder="Auto"
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    onUpdateSettings({
                      heightMm: v === '' ? null : Math.min(250, Math.max(10, parseFloat(v))),
                    });
                  }}
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={`img-scale-${question.id}`}
                  className="mb-0.5 block text-[10px] font-semibold text-slate-600"
                >
                  Scale (%)
                </label>
                <input
                  id={`img-scale-${question.id}`}
                  type="number"
                  min={20}
                  max={200}
                  step={5}
                  value={imgSettings.scalePercent}
                  onChange={(e) => {
                    const num = parseInt(e.target.value, 10);
                    if (Number.isFinite(num)) {
                      onUpdateSettings({
                        scalePercent: Math.min(200, Math.max(20, num)),
                      });
                    }
                  }}
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <span className="mb-0.5 block text-[10px] font-semibold text-slate-600">
                  Alignment
                </span>
                <div
                  className="flex rounded border border-slate-200 bg-slate-100 p-0.5"
                  role="group"
                  aria-label={`Image alignment for Question-${qNum}`}
                >
                  {(
                    [
                      { id: 'left', icon: AlignLeft, label: 'Left' },
                      { id: 'center', icon: AlignCenter, label: 'Center' },
                      { id: 'right', icon: AlignRight, label: 'Right' },
                    ] as { id: ImageAlignment; icon: typeof AlignLeft; label: string }[]
                  ).map(({ id, icon: Icon, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onUpdateSettings({ alignment: id })}
                      title={`Align ${label}`}
                      aria-label={`Align ${label}`}
                      className={`flex flex-1 items-center justify-center rounded py-1 transition ${
                        imgSettings.alignment === id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-2">
              <input
                type="range"
                min={20}
                max={200}
                step={5}
                value={imgSettings.scalePercent}
                aria-label={`Image scale slider for Question-${qNum}`}
                onChange={(e) =>
                  onUpdateSettings({ scalePercent: parseInt(e.target.value, 10) })
                }
                className="h-1.5 w-full cursor-pointer accent-slate-900"
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-700">
                <input
                  type="checkbox"
                  checked={imgSettings.maintainAspectRatio}
                  onChange={(e) =>
                    onUpdateSettings({ maintainAspectRatio: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                />
                Maintain aspect ratio
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-700">
                <input
                  type="checkbox"
                  checked={imgSettings.fitWithinPageWidth}
                  onChange={(e) =>
                    onUpdateSettings({ fitWithinPageWidth: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                />
                Fit within page width
              </label>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center rounded-md border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-slate-400 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
        >
          <Upload className="mb-2 h-6 w-6 text-slate-500" />
          <span className="text-xs font-medium text-slate-700">
            Click to upload one or more output screenshots, drag &amp; drop, or paste (Ctrl/Cmd+V)
          </span>
          <span className="mt-1 text-[11px] text-slate-500">
            PNG, JPG, WebP, or GIF &middot; Select multiple files &middot; Even sizing in PDF
          </span>
        </button>
      )}
    </div>
  );
}

interface SpacingControlProps {
  id: string;
  label: string;
  hint: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}

function SpacingControl({
  id,
  label,
  hint,
  value,
  defaultValue,
  min,
  max,
  step = 0.5,
  onChange,
}: SpacingControlProps) {
  const isModified = Math.abs(value - defaultValue) > 0.01;
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50/60 px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold text-slate-700">
          {label}
          {isModified && (
            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
              Custom
            </span>
          )}
        </label>
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => {
              const num = parseFloat(e.target.value);
              if (Number.isFinite(num)) {
                onChange(Math.min(max, Math.max(min, num)));
              }
            }}
            aria-label={`${label} in millimeters`}
            className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
          />
          <span className="text-[11px] text-slate-500">mm</span>
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1.5 w-full cursor-pointer accent-slate-900"
      />
      <p className="mt-1 text-[11px] text-slate-500">
        {hint} (default: {defaultValue}mm)
      </p>
    </div>
  );
}

export function EditorForm({
  record,
  languages,
  pendingAimTemplate,
  pendingResultTemplate,
  onUpdateField,
  onAddLanguage,
  onRemoveLanguage,
  onResetLanguages,
  onResetAimToTemplate,
  onResetResultToTemplate,
  onDismissPendingAim,
  onDismissPendingResult,
  onAddQuestion,
  onRemoveQuestion,
  onMoveQuestion,
  onUpdateQuestion,
  onUpdateQuestionImageSettings,
  onResetQuestionImageSettings,
  onUpdateQuestionLayout,
  onUpdateLayoutSetting,
  onResetLayoutSettings,
  onError,
}: EditorFormProps) {
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [addingLanguage, setAddingLanguage] = useState(false);
  const [newLanguageName, setNewLanguageName] = useState('');
  const addLangInputRef = useRef<HTMLInputElement>(null);

  const commitNewLanguage = () => {
    const trimmed = newLanguageName.trim();
    if (!trimmed) {
      setAddingLanguage(false);
      return;
    }
    if (onAddLanguage(trimmed)) {
      setNewLanguageName('');
      setAddingLanguage(false);
    }
  };

  const isDefaultLanguages =
    languages.length === DEFAULT_PROGRAMMING_LANGUAGES.length &&
    languages.every((lang, i) => lang === DEFAULT_PROGRAMMING_LANGUAGES[i]);

  const inputClass =
    'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900';
  const labelClass = 'mb-1 block text-xs font-semibold text-slate-700';

  const settings = record.layoutSettings || DEFAULT_LAYOUT_SETTINGS;
  const hasCustomLayout =
    Math.abs(settings.topPageMarginMm - DEFAULT_LAYOUT_SETTINGS.topPageMarginMm) > 0.01 ||
    Math.abs(settings.bottomPageMarginMm - DEFAULT_LAYOUT_SETTINGS.bottomPageMarginMm) > 0.01 ||
    Math.abs(settings.spaceBetweenQuestionsMm - DEFAULT_LAYOUT_SETTINGS.spaceBetweenQuestionsMm) > 0.01 ||
    Math.abs(settings.spaceBeforeProgramMm - DEFAULT_LAYOUT_SETTINGS.spaceBeforeProgramMm) > 0.01 ||
    Math.abs(settings.spaceBeforeOutputMm - DEFAULT_LAYOUT_SETTINGS.spaceBeforeOutputMm) > 0.01 ||
    Math.abs(settings.spaceBetweenSectionsMm - DEFAULT_LAYOUT_SETTINGS.spaceBetweenSectionsMm) > 0.01 ||
    Math.abs(settings.resultBottomSpacingMm - DEFAULT_LAYOUT_SETTINGS.resultBottomSpacingMm) > 0.01 ||
    settings.autoResizeImages !== DEFAULT_LAYOUT_SETTINGS.autoResizeImages ||
    Math.abs(settings.minImageHeightMm - DEFAULT_LAYOUT_SETTINGS.minImageHeightMm) > 0.01;

  return (
    <div className="space-y-5 pb-12">
      {/* A. Experiment Details */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">A. Experiment Details</h2>
            <p className="text-xs text-slate-500">
              Heading &amp; Language automatically generate your Aim and Result sentences.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            Page 1 Header
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="ex-no" className={labelClass}>
              Experiment No. (Ex.no)
            </label>
            <input
              id="ex-no"
              type="text"
              value={record.exNo}
              onChange={(e) => onUpdateField('exNo', e.target.value)}
              placeholder="e.g., 02"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="ex-date" className={labelClass}>
              Date{' '}
              {record.date && (
                <span className="font-normal text-slate-500">
                  ({formatDateForRecord(record.date)})
                </span>
              )}
            </label>
            <input
              id="ex-date"
              type="date"
              value={record.date}
              onChange={(e) => onUpdateField('date', e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="ex-roll" className={labelClass}>
              Roll Number
            </label>
            <input
              id="ex-roll"
              type="text"
              value={record.rollNo}
              onChange={(e) => onUpdateField('rollNo', e.target.value)}
              placeholder="e.g., 24CS001"
              className={`${inputClass} font-mono`}
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="ex-title" className={labelClass}>
              Experiment Heading / Title{' '}
              <span className="font-normal text-slate-500">
                (header prints bold uppercase; Aim &amp; Result use this heading)
              </span>
            </label>
            <input
              id="ex-title"
              type="text"
              value={record.title}
              onChange={(e) => onUpdateField('title', e.target.value)}
              placeholder="e.g., Sorting Techniques"
              className={inputClass}
            />
          </div>

          <div className="sm:col-span-3">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Language / Subject
              </span>
              {!isDefaultLanguages && (
                <button
                  type="button"
                  onClick={onResetLanguages}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  title="Restore default languages (C, C++, Python)"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Restore defaults
                </button>
              )}
            </div>
            <div
              className="flex flex-wrap items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50/80 p-1.5"
              role="group"
              aria-label="Language or subject"
            >
              {languages.map((lang) => {
                const isSelected = record.programmingLanguage === lang;
                return (
                  <div
                    key={lang}
                    className={`inline-flex items-center rounded-md border transition ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateField('programmingLanguage', lang)}
                      className="px-2.5 py-1 text-xs font-semibold focus:outline-none"
                    >
                      {lang}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveLanguage(lang)}
                      aria-label={`Remove ${lang}`}
                      title={`Remove ${lang}`}
                      className={`mr-1 rounded p-0.5 transition focus:outline-none ${
                        isSelected
                          ? 'text-slate-300 hover:bg-white/15 hover:text-white'
                          : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                      }`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}

              {addingLanguage ? (
                <div className="inline-flex items-center gap-1">
                  <input
                    ref={addLangInputRef}
                    type="text"
                    value={newLanguageName}
                    onChange={(e) => setNewLanguageName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitNewLanguage();
                      } else if (e.key === 'Escape') {
                        setNewLanguageName('');
                        setAddingLanguage(false);
                      }
                    }}
                    placeholder="e.g., Java, SQL"
                    aria-label="New language or subject name"
                    className="w-32 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={commitNewLanguage}
                    className="rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewLanguageName('');
                      setAddingLanguage(false);
                    }}
                    aria-label="Cancel adding language"
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAddingLanguage(true);
                    requestAnimationFrame(() => addLangInputRef.current?.focus());
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-slate-400 hover:bg-slate-100 hover:text-slate-900"
                >
                  <Plus className="h-3 w-3" />
                  Add
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-3">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="ex-aim" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                Aim
                {record.aimIsManual ? (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                    Manually edited
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                    <Sparkles className="h-2.5 w-2.5" />
                    Auto-generated
                  </span>
                )}
              </label>
              <button
                type="button"
                onClick={onResetAimToTemplate}
                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                title='Reset Aim to "To write [LANGUAGE] program to implement [HEADING]."'
              >
                <RefreshCw className="h-3 w-3" />
                Reset to Template
              </button>
            </div>
            <textarea
              id="ex-aim"
              rows={2}
              value={record.aim}
              onChange={(e) => onUpdateField('aim', e.target.value)}
              placeholder={`To write ${record.programmingLanguage} program to implement [Heading].`}
              className={inputClass}
            />
            {pendingAimTemplate && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <span className="min-w-0 flex-1">
                  Heading or language changed. Your manual Aim was preserved.
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onResetAimToTemplate}
                    className="rounded bg-amber-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-800"
                  >
                    Update to Template
                  </button>
                  <button
                    type="button"
                    onClick={onDismissPendingAim}
                    className="rounded border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                  >
                    Keep Mine
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* B. Questions Editor */}
      <section className="space-y-2">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              B. Questions Editor ({record.questions.length})
            </h2>
            <p className="text-xs text-slate-500">
              New questions default to Image Output. Question numbers update automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddQuestion}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Question
          </button>
        </div>

        {record.questions.map((q, index) => {
          const isFirst = index === 0;
          const isLast = index === record.questions.length - 1;
          const qNum = index + 1;
          const qLayout = q.layout || DEFAULT_QUESTION_LAYOUT;

          return (
            <React.Fragment key={q.id}>
              <article className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
                {/* Question card header */}
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 items-center rounded bg-slate-900 px-2 text-xs font-semibold text-white">
                      Question-{qNum}
                    </span>
                    <span className="text-[11px] text-slate-400">Auto-numbered</span>
                    {qLayout.startOnNewPage && (
                      <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                        <Scissors className="h-2.5 w-2.5" />
                        New Page
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isFirst}
                      onClick={() => onMoveQuestion(q.id, 'up')}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                      title="Move Question Up"
                    >
                      <ArrowUp className="h-3 w-3" />
                      <span className="hidden sm:inline">Up</span>
                    </button>
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={() => onMoveQuestion(q.id, 'down')}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                      title="Move Question Down"
                    >
                      <ArrowDown className="h-3 w-3" />
                      <span className="hidden sm:inline">Down</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveQuestion(q.id)}
                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-600 transition hover:bg-rose-50"
                      title="Remove Question"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3.5">
                  {/* Description */}
                  <div>
                    <label htmlFor={`q-desc-${q.id}`} className={labelClass}>
                      Question Description
                      <span className="ml-1 font-normal text-slate-400">
                        (start lines with a. / b. or &bull; for formatted lists)
                      </span>
                    </label>
                    <textarea
                      id={`q-desc-${q.id}`}
                      rows={4}
                      value={q.description}
                      onChange={(e) =>
                        onUpdateQuestion(q.id, { description: e.target.value })
                      }
                      placeholder="Write the problem statement here..."
                      className={inputClass}
                    />
                  </div>

                  {/* Optional Sample Input / Expected Output */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`q-si-${q.id}`} className={labelClass}>
                        Sample Input <span className="font-normal text-slate-400">(optional)</span>
                      </label>
                      <input
                        id={`q-si-${q.id}`}
                        type="text"
                        value={q.sampleInput}
                        onChange={(e) =>
                          onUpdateQuestion(q.id, { sampleInput: e.target.value })
                        }
                        placeholder="e.g., 3800"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor={`q-eo-${q.id}`} className={labelClass}>
                        Expected Output{' '}
                        <span className="font-normal text-slate-400">(optional)</span>
                      </label>
                      <input
                        id={`q-eo-${q.id}`}
                        type="text"
                        value={q.expectedOutput}
                        onChange={(e) =>
                          onUpdateQuestion(q.id, { expectedOutput: e.target.value })
                        }
                        placeholder="e.g., 2000 notes: 1, 500 notes: 3..."
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Program Code */}
                  {(() => {
                    const removeEmpty = q.removeEmptyLines !== false;
                    const blankLineCount = q.programCode
                      ? q.programCode
                          .replace(/\r\n/g, '\n')
                          .split('\n')
                          .filter((line) => line.trim().length === 0).length
                      : 0;
                    return (
                      <div>
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`q-code-${q.id}`}
                            className="text-xs font-semibold text-slate-700"
                          >
                            Program Code{' '}
                            <span className="font-normal text-slate-400">
                              (Tab inserts 4 spaces)
                            </span>
                          </label>
                          <div className="flex items-center gap-2">
                            {removeEmpty && blankLineCount > 0 && (
                              <span className="text-[11px] text-slate-400">
                                {blankLineCount} blank line{blankLineCount === 1 ? '' : 's'} hidden in PDF
                              </span>
                            )}
                            <button
                              type="button"
                              role="switch"
                              aria-checked={removeEmpty}
                              aria-label={`Remove empty lines for Question-${qNum}`}
                              onClick={() =>
                                onUpdateQuestion(q.id, {
                                  removeEmptyLines: !removeEmpty,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
                            >
                              <span
                                className={`relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors ${
                                  removeEmpty ? 'bg-slate-900' : 'bg-slate-300'
                                }`}
                              >
                                <span
                                  className={`inline-block h-2.5 w-2.5 rounded-full bg-white shadow-xs transition-transform ${
                                    removeEmpty ? 'translate-x-3' : 'translate-x-0.5'
                                  }`}
                                />
                              </span>
                              Remove Empty Lines
                            </button>
                          </div>
                        </div>
                        <textarea
                          id={`q-code-${q.id}`}
                          rows={8}
                          spellCheck={false}
                          value={q.programCode}
                          onChange={(e) =>
                            onUpdateQuestion(q.id, { programCode: e.target.value })
                          }
                          onKeyDown={(e) =>
                            handleCodeTabKey(e, q.programCode, (next) =>
                              onUpdateQuestion(q.id, { programCode: next }),
                            )
                          }
                          placeholder="# Paste your program code here"
                          className={`${inputClass} font-mono text-[13px] leading-relaxed`}
                        />
                      </div>
                    );
                  })()}

                  {/* Output Type Selector (Image is Default; switching preserves both values) */}
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">Output</span>
                      <div
                        className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5"
                        role="group"
                        aria-label={`Output type for Question-${qNum}`}
                      >
                        {(['image', 'text'] as OutputType[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => onUpdateQuestion(q.id, { outputType: mode })}
                            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition ${
                              q.outputType === mode
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {mode === 'image' ? (
                              <>
                                <ImageIcon className="h-3 w-3" />
                                Image / Screenshot
                              </>
                            ) : (
                              <>
                                <Terminal className="h-3 w-3" />
                                Text
                              </>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                    {q.outputType === 'image' ? (
                      <ImageUploader
                        question={q}
                        qNum={qNum}
                        onUpdate={(patch) => onUpdateQuestion(q.id, patch)}
                        onUpdateSettings={(patch) =>
                          onUpdateQuestionImageSettings(q.id, patch)
                        }
                        onResetSettings={() => onResetQuestionImageSettings(q.id)}
                        onError={onError}
                      />
                    ) : (
                      <textarea
                        id={`q-out-${q.id}`}
                        rows={5}
                        spellCheck={false}
                        value={q.outputText}
                        onChange={(e) =>
                          onUpdateQuestion(q.id, { outputText: e.target.value })
                        }
                        placeholder="Paste program output here (rendered in dark terminal box like reference PDF)"
                        className="w-full rounded-md border border-slate-700 bg-[#1e1f22] px-3 py-2 font-mono text-[13px] leading-relaxed text-slate-100 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                      />
                    )}
                  </div>

                  {/* Manual Page Layout Controls for this Question */}
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Page Layout Controls (Question-{qNum})
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={qLayout.startOnNewPage}
                          onChange={(e) =>
                            onUpdateQuestionLayout(q.id, {
                              startOnNewPage: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                        />
                        Start this question on a new page
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={qLayout.keepHeadingWithDescription}
                          onChange={(e) =>
                            onUpdateQuestionLayout(q.id, {
                              keepHeadingWithDescription: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                        />
                        Keep heading with description
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={qLayout.keepProgramWithCode}
                          onChange={(e) =>
                            onUpdateQuestionLayout(q.id, {
                              keepProgramWithCode: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                        />
                        Keep Program heading with code
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={qLayout.keepOutputWithContent}
                          onChange={(e) =>
                            onUpdateQuestionLayout(q.id, {
                              keepOutputWithContent: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                        />
                        Keep Output heading with output
                      </label>
                    </div>
                  </div>
                </div>
              </article>

              {/* Manual Page Break Divider between consecutive questions */}
              {!isLast && (
                <div className="flex items-center gap-2 py-1">
                  <div
                    className={`h-px flex-1 ${
                      qLayout.pageBreakAfter ? 'bg-slate-900' : 'bg-slate-200'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateQuestionLayout(q.id, {
                        pageBreakAfter: !qLayout.pageBreakAfter,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                      qLayout.pageBreakAfter
                        ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
                        : 'border-dashed border-slate-300 bg-white text-slate-500 hover:border-slate-400 hover:text-slate-800'
                    }`}
                    title={
                      qLayout.pageBreakAfter
                        ? 'Remove manual page break between questions'
                        : 'Insert a manual page break before the next question'
                    }
                  >
                    <Scissors className="h-3 w-3" />
                    {qLayout.pageBreakAfter
                      ? `Page Break before Question-${qNum + 1} (Remove)`
                      : `Insert Page Break before Question-${qNum + 1}`}
                  </button>
                  <div
                    className={`h-px flex-1 ${
                      qLayout.pageBreakAfter ? 'bg-slate-900' : 'bg-slate-200'
                    }`}
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}

        <div className="pt-2">
          <button
            type="button"
            onClick={onAddQuestion}
            className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900"
          >
            <Plus className="h-4 w-4" />
            Add Question
          </button>
        </div>
      </section>

      {/* C. Result */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">C. Result</h2>
            <p className="text-xs text-slate-500">
              Appears once, automatically positioned near the bottom of the final A4 page.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            Final Page Bottom
          </span>
        </div>

        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="ex-result"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
          >
            Final Experiment Result
            {record.resultIsManual ? (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                Manually edited
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                <Sparkles className="h-2.5 w-2.5" />
                Auto-generated
              </span>
            )}
          </label>
          <button
            type="button"
            onClick={onResetResultToTemplate}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            title='Reset Result to "Thus, the [LANGUAGE] programs to implement [HEADING] have been completed successfully."'
          >
            <RefreshCw className="h-3 w-3" />
            Reset to Template
          </button>
        </div>

        <textarea
          id="ex-result"
          rows={3}
          value={record.result}
          onChange={(e) => onUpdateField('result', e.target.value)}
          placeholder={`Thus, the ${record.programmingLanguage} programs to implement [Heading] have been completed successfully.`}
          className={inputClass}
        />

        {pendingResultTemplate && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <span className="min-w-0 flex-1">
              Heading or language changed. Your manual Result was preserved.
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onResetResultToTemplate}
                className="rounded bg-amber-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-800"
              >
                Update to Template
              </button>
              <button
                type="button"
                onClick={onDismissPendingResult}
                className="rounded border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
              >
                Keep Mine
              </button>
            </div>
          </div>
        )}
      </section>

      {/* D. Collapsible Advanced PDF Layout Settings */}
      <section className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <button
          type="button"
          onClick={() => setLayoutOpen((o) => !o)}
          aria-expanded={layoutOpen}
          className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left transition hover:bg-slate-50 sm:px-5"
        >
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-slate-700" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Advanced PDF Layout Settings
              </h2>
              <p className="text-xs text-slate-500">
                Fine-tune margins, section spacing, Result position, and auto image fitting.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasCustomLayout && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                Customized
              </span>
            )}
            {layoutOpen ? (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronRight className="h-4 w-4 text-slate-500" />
            )}
          </div>
        </button>

        {layoutOpen && (
          <div className="space-y-3 border-t border-slate-100 p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SpacingControl
                id="layout-top-margin"
                label="Top page margin (Pages 2+)"
                hint="Distance from paper top edge"
                value={settings.topPageMarginMm}
                defaultValue={DEFAULT_LAYOUT_SETTINGS.topPageMarginMm}
                min={12}
                max={45}
                onChange={(v) => onUpdateLayoutSetting('topPageMarginMm', v)}
              />
              <SpacingControl
                id="layout-bottom-margin"
                label="Bottom page margin"
                hint="Minimum bottom clearance for body flow"
                value={settings.bottomPageMarginMm}
                defaultValue={DEFAULT_LAYOUT_SETTINGS.bottomPageMarginMm}
                min={12}
                max={45}
                onChange={(v) => onUpdateLayoutSetting('bottomPageMarginMm', v)}
              />
              <SpacingControl
                id="layout-space-questions"
                label="Space between questions"
                hint="Gap before Question-2, 3, etc."
                value={settings.spaceBetweenQuestionsMm}
                defaultValue={DEFAULT_LAYOUT_SETTINGS.spaceBetweenQuestionsMm}
                min={2}
                max={20}
                onChange={(v) => onUpdateLayoutSetting('spaceBetweenQuestionsMm', v)}
              />
              <SpacingControl
                id="layout-space-program"
                label="Space before Program"
                hint="Gap before Program heading"
                value={settings.spaceBeforeProgramMm}
                defaultValue={DEFAULT_LAYOUT_SETTINGS.spaceBeforeProgramMm}
                min={2}
                max={18}
                onChange={(v) => onUpdateLayoutSetting('spaceBeforeProgramMm', v)}
              />
              <SpacingControl
                id="layout-space-output"
                label="Space before Output"
                hint="Gap before Output heading"
                value={settings.spaceBeforeOutputMm}
                defaultValue={DEFAULT_LAYOUT_SETTINGS.spaceBeforeOutputMm}
                min={2}
                max={18}
                onChange={(v) => onUpdateLayoutSetting('spaceBeforeOutputMm', v)}
              />
              <SpacingControl
                id="layout-space-sections"
                label="Space between sections"
                hint="Header→Aim and Aim→Question-1 gap"
                value={settings.spaceBetweenSectionsMm}
                defaultValue={DEFAULT_LAYOUT_SETTINGS.spaceBetweenSectionsMm}
                min={2}
                max={18}
                onChange={(v) => onUpdateLayoutSetting('spaceBetweenSectionsMm', v)}
              />
              <div className="sm:col-span-2">
                <SpacingControl
                  id="layout-result-bottom"
                  label="Result bottom positioning"
                  hint="Distance from bottom paper edge to bottom of Result section on final page"
                  value={settings.resultBottomSpacingMm}
                  defaultValue={DEFAULT_LAYOUT_SETTINGS.resultBottomSpacingMm}
                  min={12}
                  max={80}
                  onChange={(v) => onUpdateLayoutSetting('resultBottomSpacingMm', v)}
                />
              </div>

              {/* Automatic Image Resizing Settings */}
              <div className="sm:col-span-2 rounded-md border border-slate-200 bg-slate-50/60 px-3 py-2.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    id="layout-auto-resize-images"
                    type="checkbox"
                    checked={settings.autoResizeImages}
                    onChange={(e) =>
                      onUpdateLayoutSetting('autoResizeImages', e.target.checked)
                    }
                    className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                  />
                  Automatically resize images to fit available page space
                </label>
                <p className="mt-1 pl-6 text-[11px] text-slate-500">
                  When enabled, screenshots that barely exceed remaining page height shrink proportionally instead of leaving large blank areas.
                </p>
              </div>

              <div className="sm:col-span-2">
                <SpacingControl
                  id="layout-min-image-height"
                  label="Minimum image height (readability floor)"
                  hint="If remaining space is smaller than this height, the Output section moves intact to the next page"
                  value={settings.minImageHeightMm}
                  defaultValue={DEFAULT_LAYOUT_SETTINGS.minImageHeightMm}
                  min={15}
                  max={90}
                  step={1}
                  onChange={(v) => onUpdateLayoutSetting('minImageHeightMm', v)}
                />
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <p className="text-[11px] text-slate-500">
                Typography, font sizes, header table proportions, and outer page borders remain locked to the master PDF.
              </p>
              <button
                type="button"
                onClick={onResetLayoutSettings}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to Original Defaults
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
