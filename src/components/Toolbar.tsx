import {
  Download,
  Eye,
  FilePlus2,
  FolderOpen,
  FolderUp,
  Loader2,
  Palette,
  RotateCcw,
  Save,
  FileText,
} from 'lucide-react';

interface ToolbarProps {
  draftCount: number;
  isGenerating: boolean;
  mobileView: 'editor' | 'preview';
  lastSavedText: string;
  onNewExperiment: () => void;
  onSaveDraft: () => void;
  onOpenDrafts: () => void;
  onOpenAutoFill: () => void;
  onOpenFormatSettings: () => void;
  onPreview: () => void;
  onClearForm: () => void;
  onDownloadPdf: () => void;
}

export function Toolbar({
  draftCount,
  isGenerating,
  mobileView,
  lastSavedText,
  onNewExperiment,
  onSaveDraft,
  onOpenDrafts,
  onOpenAutoFill,
  onOpenFormatSettings,
  onPreview,
  onClearForm,
  onDownloadPdf,
}: ToolbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
        {/* Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900 sm:text-base">
              Smart Lab Record Generator
            </h1>
            <p className="truncate text-[11px] text-slate-500">
              Master Template: A4 Lab Record &middot; {lastSavedText}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenAutoFill}
            className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
            title="Upload an experiment folder to auto-fill questions, code, and screenshots"
          >
            <FolderUp className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Auto-Fill from Folder</span>
            <span className="sm:hidden">Auto-Fill</span>
          </button>

          <button
            type="button"
            onClick={onOpenFormatSettings}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            title="Customize header layout, borders, fonts, margins, or upload a Reference PDF once"
          >
            <Palette className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Format Settings</span>
          </button>

          <button
            type="button"
            onClick={onNewExperiment}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            title="Start a new experiment"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New Experiment</span>
            <span className="sm:hidden">New</span>
          </button>

          <button
            type="button"
            onClick={onSaveDraft}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            title="Save current experiment as a draft"
          >
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Save Draft</span>
            <span className="sm:hidden">Save</span>
          </button>

          <button
            type="button"
            onClick={onOpenDrafts}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            title="Open saved drafts and JSON backup/restore"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Drafts</span>
            {draftCount > 0 && (
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                {draftCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onPreview}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              mobileView === 'preview'
                ? 'border-slate-900 bg-slate-100 text-slate-900 lg:border-slate-200 lg:bg-white lg:text-slate-700 lg:hover:bg-slate-50'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
            }`}
            title="Jump to live A4 document preview"
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Preview</span>
          </button>

          <button
            type="button"
            onClick={onClearForm}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:border-rose-200 hover:bg-rose-50"
            title="Clear all fields in this experiment"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Clear Form</span>
          </button>

          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={isGenerating}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>Download PDF</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
