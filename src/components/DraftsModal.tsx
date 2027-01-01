import { useEffect, useRef } from 'react';
import { Download, FolderOpen, Trash2, Upload, X, FileText } from 'lucide-react';
import { SavedDraft } from '../types/labRecord';
import { formatDateForRecord } from '../utils/formatters';

interface DraftsModalProps {
  open: boolean;
  drafts: SavedDraft[];
  onClose: () => void;
  onLoadDraft: (draft: SavedDraft) => void;
  onDeleteDraft: (id: string) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

export function DraftsModal({
  open,
  drafts,
  onClose,
  onLoadDraft,
  onDeleteDraft,
  onExportJson,
  onImportJson,
}: DraftsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Saved Drafts &amp; Backup
          </h2>
          <p className="text-xs text-slate-500">
            Stored locally in your browser. Export JSON anytime to back up or move devices.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          aria-label="Close drafts dialog"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Backup controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3">
        <span className="text-xs font-medium text-slate-600">JSON Backup &amp; Restore</span>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJson(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON Backup
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Restore JSON
          </button>
        </div>
      </div>

      {/* Draft list */}
      <div className="max-h-[55vh] overflow-y-auto px-5 py-4">
        {drafts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 py-10 text-center">
            <FileText className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm font-medium text-slate-600">No saved drafts yet</p>
            <p className="mt-1 text-xs text-slate-400">
              Click &ldquo;Save Draft&rdquo; in the top bar to store an experiment here.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {drafts.map((draft) => {
              const r = draft.record;
              return (
                <li
                  key={draft.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 transition hover:border-slate-300"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {draft.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Ex.no: {r.exNo || '—'} &middot; Date:{' '}
                      {formatDateForRecord(r.date) || '—'} &middot; {r.questions.length}{' '}
                      question{r.questions.length === 1 ? '' : 's'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Saved {new Date(draft.savedAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLoadDraft(draft)}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDraft(draft.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      title="Delete draft"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex justify-end border-t border-slate-100 px-5 py-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Close
        </button>
      </div>
    </dialog>
  );
}
