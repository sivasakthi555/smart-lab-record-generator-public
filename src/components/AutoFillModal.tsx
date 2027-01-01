import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCode2,
  FileText,
  FolderUp,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { LabRecord } from '../types/labRecord';
import {
  FilteredFolderFiles,
  extractFolderContents,
  filterFolderFiles,
} from '../utils/folderParser';
import { normalizeRecord } from '../utils/storage';

interface AutoFillModalProps {
  open: boolean;
  currentRollNo: string;
  languages: string[];
  userApiKey: string;
  onSaveUserApiKey: (key: string) => void;
  onClose: () => void;
  onApplyRecord: (record: LabRecord, summary: string) => void;
}

interface ApiQuestionWithMatches {
  matchedImageNames?: string[];
  [key: string]: unknown;
}

export function AutoFillModal({
  open,
  currentRollNo,
  languages,
  userApiKey,
  onSaveUserApiKey,
  onClose,
  onApplyRecord,
}: AutoFillModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [filtered, setFiltered] = useState<FilteredFolderFiles | null>(null);
  const [keepRollNo, setKeepRollNo] = useState(true);
  const [showKeyField, setShowKeyField] = useState(Boolean(userApiKey));
  const [revealKey, setRevealKey] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleFolderSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage('');
    setStatusMessage('');
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const result = filterFolderFiles(files);
    setFiltered(result);
    e.target.value = '';
  };

  const totalAccepted = filtered
    ? filtered.docxFiles.length + filtered.codeFiles.length + filtered.imageFiles.length
    : 0;

  const handleGenerate = async () => {
    if (!filtered || totalAccepted === 0) return;
    setErrorMessage('');
    setIsProcessing(true);

    try {
      const extracted = await extractFolderContents(filtered, (msg) =>
        setStatusMessage(msg),
      );

      setStatusMessage('Organizing questions, code & screenshots with Gemini AI...');

      const response = await fetch('/api/auto-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folderName: extracted.folderName,
          docxFiles: extracted.docxFiles,
          codeFiles: extracted.codeFiles,
          screenshots: extracted.screenshots,
          languages,
          ...(userApiKey.trim() ? { userApiKey: userApiKey.trim() } : {}),
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        record?: Omit<LabRecord, 'questions'> & {
          questions?: Array<Partial<Record<string, unknown>> & ApiQuestionWithMatches>;
        };
        error?: string;
      };

      if (!response.ok || !payload.record) {
        throw new Error(
          payload.error || `Auto-fill server returned HTTP ${response.status}.`,
        );
      }

      setStatusMessage('Attaching full-resolution screenshots...');

      // Replace matchedImageNames returned by the serverless API with full-quality local data URLs
      const hydratedQuestions = (payload.record.questions || []).map((q) => {
        const names = Array.isArray(q.matchedImageNames)
          ? q.matchedImageNames
          : Array.isArray(q.outputImageNames)
            ? q.outputImageNames
            : [];
        const resolvedUrls: string[] = [];
        const resolvedNames: string[] = [];

        for (const name of names) {
          const url = extracted.localImagesByName.get(name);
          if (url) {
            resolvedUrls.push(url);
            resolvedNames.push(name);
          }
        }

        return {
          ...q,
          outputType: resolvedUrls.length > 0 ? 'image' : q.outputType || 'text',
          outputImages: resolvedUrls,
          outputImageNames: resolvedNames,
        };
      });

      const normalized = normalizeRecord({
        ...payload.record,
        rollNo: keepRollNo ? currentRollNo : payload.record.rollNo || '',
        questions: hydratedQuestions,
      });

      const warnSuffix =
        extracted.warnings.length > 0
          ? ` (${extracted.warnings.length} warning${extracted.warnings.length === 1 ? '' : 's'})`
          : '';
      onApplyRecord(
        normalized,
        `Auto-filled ${normalized.questions.length} question${normalized.questions.length === 1 ? '' : 's'} from "${extracted.folderName}"${warnSuffix}.`,
      );
      setFiltered(null);
      setStatusMessage('');
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Auto-fill failed. Please try again.',
      );
      setStatusMessage('');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current && !isProcessing) onClose();
      }}
      className="m-auto w-full max-w-xl rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Auto-Fill from Folder
            </h2>
            <p className="text-xs text-slate-500">
              Upload an experiment folder — unsupported files are safely ignored.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isProcessing}
          onClick={onClose}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
          aria-label="Close auto-fill dialog"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-4">
        {/* Strict filter folder input */}
        <input
          ref={folderInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFolderSelected}
          {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
        />

        <button
          type="button"
          disabled={isProcessing}
          onClick={() => folderInputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-slate-400 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <FolderUp className="mb-2 h-7 w-7 text-slate-600" />
          <span className="text-sm font-semibold text-slate-800">
            {filtered ? `Change Folder (${filtered.folderName})` : 'Choose Experiment Folder'}
          </span>
          <span className="mt-1 text-[11px] text-slate-500">
            Reads <code className="font-mono">.docx</code> questions,{' '}
            <code className="font-mono">.py .c .cpp .java .sql .txt</code> code, and{' '}
            <code className="font-mono">.png .jpg .jpeg .webp</code> screenshots
          </span>
          <span className="mt-0.5 text-[10px] text-slate-400">
            Silently skips .pdf, .zip, .mp4, .gdoc, ~$ temp files, and hidden files
          </span>
        </button>

        {/* Filtered summary */}
        {filtered && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                Folder: {filtered.folderName}
              </span>
              {filtered.ignoredCount > 0 && (
                <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                  {filtered.ignoredCount} unsupported file
                  {filtered.ignoredCount === 1 ? '' : 's'} ignored
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <FileText className="h-3.5 w-3.5 text-blue-600" />
                  Questions
                </div>
                <p className="mt-0.5 text-lg font-bold text-slate-900">
                  {filtered.docxFiles.length}
                </p>
                <p className="truncate text-[10px] text-slate-400">.docx only</p>
              </div>
              <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <FileCode2 className="h-3.5 w-3.5 text-emerald-600" />
                  Programs
                </div>
                <p className="mt-0.5 text-lg font-bold text-slate-900">
                  {filtered.codeFiles.length}
                </p>
                <p className="truncate text-[10px] text-slate-400">.py .c .cpp .java...</p>
              </div>
              <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <ImageIcon className="h-3.5 w-3.5 text-violet-600" />
                  Screenshots
                </div>
                <p className="mt-0.5 text-lg font-bold text-slate-900">
                  {filtered.imageFiles.length}
                </p>
                <p className="truncate text-[10px] text-slate-400">.png .jpg .webp</p>
              </div>
            </div>

            {totalAccepted === 0 && (
              <p className="mt-2.5 text-xs font-medium text-amber-700">
                No supported .docx, code, or screenshot files were found in this folder.
              </p>
            )}
          </div>
        )}

        {/* Keep Roll Number option */}
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={keepRollNo}
            onChange={(e) => setKeepRollNo(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
          />
          Keep my current Roll Number
          {currentRollNo ? (
            <span className="font-mono text-[11px] text-slate-500">({currentRollNo})</span>
          ) : null}
        </label>

        {/* Optional user Gemini API Key */}
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <button
            type="button"
            onClick={() => setShowKeyField((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <KeyRound className="h-3.5 w-3.5 text-slate-500" />
              Use my own Gemini API key
              <span className="font-normal text-slate-400">(optional)</span>
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              {userApiKey.trim() ? 'Saved locally' : showKeyField ? 'Hide' : 'Configure'}
            </span>
          </button>

          {showKeyField && (
            <div className="mt-2.5 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type={revealKey ? 'text' : 'password'}
                  value={userApiKey}
                  onChange={(e) => onSaveUserApiKey(e.target.value)}
                  placeholder="Paste your Gemini API key (AIza...)"
                  aria-label="Personal Gemini API key"
                  autoComplete="off"
                  className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setRevealKey((r) => !r)}
                  className="rounded-md border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:bg-slate-100"
                  aria-label={revealKey ? 'Hide API key' : 'Show API key'}
                >
                  {revealKey ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
                {userApiKey && (
                  <button
                    type="button"
                    onClick={() => onSaveUserApiKey('')}
                    className="rounded-md border border-rose-200 bg-white px-2 py-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                  >
                    Clear
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Stored only in your browser&apos;s <code className="font-mono">localStorage</code>.
                Leave blank to use the shared server key.
              </p>
            </div>
          )}
        </div>

        {/* Status / error */}
        {statusMessage && (
          <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            {isProcessing ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-600" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            )}
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
        <button
          type="button"
          disabled={isProcessing}
          onClick={onClose}
          className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!filtered || totalAccepted === 0 || isProcessing}
          onClick={() => void handleGenerate()}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isProcessing ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              Generate Lab Record
            </>
          )}
        </button>
      </div>
    </dialog>
  );
}
