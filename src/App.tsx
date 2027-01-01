import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, X, PenLine, Eye } from 'lucide-react';
import {
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_PROGRAMMING_LANGUAGES,
  DEFAULT_QUESTION_LAYOUT,
  DEFAULT_TEMPLATE_SETTINGS,
  LabRecord,
  LayoutSettings,
  OutputImageSettings,
  QuestionItem,
  QuestionLayoutOptions,
  RecordTemplateSettings,
  SavedDraft,
} from './types/labRecord';
import { createEmptyQuestion, createEmptyRecord } from './data/defaultRecord';
import { PaginatedPage, buildPaginatedPrintableHtml } from './utils/documentHtml';
import {
  buildPdfFilename,
  createId,
  generateAimTemplate,
  generateResultTemplate,
} from './utils/formatters';
import {
  buildBackupJson,
  loadActiveRecord,
  loadDrafts,
  loadFormatTemplate,
  loadGeminiApiKey,
  loadLanguages,
  parseBackupJson,
  saveActiveRecord,
  saveDrafts,
  saveFormatTemplate,
  saveGeminiApiKey,
  saveLanguages,
} from './utils/storage';
import { Toolbar } from './components/Toolbar';
import { EditorForm } from './components/EditorForm';
import { LivePreview } from './components/LivePreview';
import { DraftsModal } from './components/DraftsModal';
import { AutoFillModal } from './components/AutoFillModal';
import { FormatSettingsModal } from './components/FormatSettingsModal';

interface ToastState {
  id: number;
  type: 'success' | 'error';
  message: string;
}

export function App() {
  const [record, setRecord] = useState<LabRecord>(() => loadActiveRecord());
  const [drafts, setDrafts] = useState<SavedDraft[]>(() => loadDrafts());
  const [languages, setLanguages] = useState<string[]>(() => loadLanguages());
  const [template, setTemplate] = useState<RecordTemplateSettings>(() =>
    loadFormatTemplate(),
  );
  const [userApiKey, setUserApiKey] = useState<string>(() => loadGeminiApiKey());
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [autoFillOpen, setAutoFillOpen] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [mobileView, setMobileView] = useState<'editor' | 'preview'>('editor');
  const [lastSavedText, setLastSavedText] = useState('Auto-saved');
  const [toast, setToast] = useState<ToastState | null>(null);

  // Non-destructive prompts when user manually edited Aim/Result and changed heading/language
  const [pendingAimTemplate, setPendingAimTemplate] = useState<string | null>(null);
  const [pendingResultTemplate, setPendingResultTemplate] = useState<string | null>(null);

  // Exact paginated A4 sheets computed by LivePreview — shared verbatim with PDF export
  const latestPagesRef = useRef<PaginatedPage[]>([]);

  const handlePagesChange = useCallback((pages: PaginatedPage[]) => {
    latestPagesRef.current = pages;
  }, []);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now();
    setToast({ id, type, message });
    window.setTimeout(() => {
      setToast((cur) => (cur && cur.id === id ? null : cur));
    }, 4200);
  }, []);

  // Auto-save active experiment to browser LocalStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveActiveRecord(record);
      const now = new Date();
      setLastSavedText(
        `Saved ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      );
    }, 300);
    return () => window.clearTimeout(timer);
  }, [record]);

  const updateField = useCallback(
    <K extends keyof LabRecord>(field: K, value: LabRecord[K]) => {
      setRecord((prev) => {
        const next: LabRecord = {
          ...prev,
          [field]: value,
          updatedAt: new Date().toISOString(),
        };

        // Direct edits mark Aim / Result as manually customized (or auto again if emptied)
        if (field === 'aim') {
          const aimStr = String(value);
          const autoAim = generateAimTemplate(next.programmingLanguage, next.title);
          next.aimIsManual = aimStr.trim().length > 0 && aimStr !== autoAim;
          setPendingAimTemplate(null);
          return next;
        }
        if (field === 'result') {
          const resStr = String(value);
          const autoRes = generateResultTemplate(next.programmingLanguage, next.title);
          next.resultIsManual = resStr.trim().length > 0 && resStr !== autoRes;
          setPendingResultTemplate(null);
          return next;
        }

        // Changing Heading or Programming Language triggers smart auto-generation
        if (field === 'title' || field === 'programmingLanguage') {
          const autoAim = generateAimTemplate(next.programmingLanguage, next.title);
          const autoRes = generateResultTemplate(next.programmingLanguage, next.title);

          if (!prev.aimIsManual || !prev.aim.trim()) {
            next.aim = autoAim;
            next.aimIsManual = false;
            setPendingAimTemplate(null);
          } else if (autoAim && autoAim !== prev.aim) {
            setPendingAimTemplate(autoAim);
          } else {
            setPendingAimTemplate(null);
          }

          if (!prev.resultIsManual || !prev.result.trim()) {
            next.result = autoRes;
            next.resultIsManual = false;
            setPendingResultTemplate(null);
          } else if (autoRes && autoRes !== prev.result) {
            setPendingResultTemplate(autoRes);
          } else {
            setPendingResultTemplate(null);
          }
        }

        return next;
      });
    },
    [],
  );

  const handleAddLanguage = useCallback(
    (rawName: string): boolean => {
      const trimmed = rawName.trim();
      if (!trimmed) return false;
      const exists = languages.some((l) => l.toLowerCase() === trimmed.toLowerCase());
      if (exists) {
        showToast('error', `"${trimmed}" is already in your language/subject list.`);
        return false;
      }
      const next = [...languages, trimmed];
      setLanguages(next);
      saveLanguages(next);
      updateField('programmingLanguage', trimmed);
      showToast('success', `Added "${trimmed}" and selected it.`);
      return true;
    },
    [languages, showToast, updateField],
  );

  const handleRemoveLanguage = useCallback(
    (name: string) => {
      const next = languages.filter((l) => l !== name);
      setLanguages(next);
      saveLanguages(next);
      if (record.programmingLanguage === name && next.length > 0) {
        updateField('programmingLanguage', next[0]);
      }
      showToast('success', `Removed "${name}".`);
    },
    [languages, record.programmingLanguage, showToast, updateField],
  );

  const handleChangeTemplate = useCallback(
    (next: RecordTemplateSettings) => {
      const marginsChanged =
        next.topPageMarginMm !== template.topPageMarginMm ||
        next.bottomPageMarginMm !== template.bottomPageMarginMm;
      setTemplate(next);
      saveFormatTemplate(next);
      if (marginsChanged) {
        setRecord((prev) => ({
          ...prev,
          layoutSettings: {
            ...DEFAULT_LAYOUT_SETTINGS,
            ...(prev.layoutSettings || {}),
            topPageMarginMm: next.topPageMarginMm,
            bottomPageMarginMm: next.bottomPageMarginMm,
          },
          updatedAt: new Date().toISOString(),
        }));
      }
    },
    [template.bottomPageMarginMm, template.topPageMarginMm],
  );

  const handleResetTemplate = useCallback(() => {
    const defaults = { ...DEFAULT_TEMPLATE_SETTINGS };
    setTemplate(defaults);
    saveFormatTemplate(defaults);
    setRecord((prev) => ({
      ...prev,
      layoutSettings: {
        ...DEFAULT_LAYOUT_SETTINGS,
        ...(prev.layoutSettings || {}),
        topPageMarginMm: defaults.topPageMarginMm,
        bottomPageMarginMm: defaults.bottomPageMarginMm,
      },
      updatedAt: new Date().toISOString(),
    }));
    showToast('success', 'Format template reset to default A4 Lab Record style.');
  }, [showToast]);

  const handleSaveUserApiKey = useCallback((key: string) => {
    setUserApiKey(key);
    saveGeminiApiKey(key);
  }, []);

  const handleApplyAutoFillRecord = useCallback(
    (newRecord: LabRecord, summary: string) => {
      setRecord(newRecord);
      setPendingAimTemplate(null);
      setPendingResultTemplate(null);

      // Automatically add inferred language/subject chip if it's new
      const inferredLang = newRecord.programmingLanguage?.trim();
      if (
        inferredLang &&
        !languages.some((l) => l.toLowerCase() === inferredLang.toLowerCase())
      ) {
        const nextLangs = [...languages, inferredLang];
        setLanguages(nextLangs);
        saveLanguages(nextLangs);
      }

      showToast('success', summary);
    },
    [languages, showToast],
  );

  const handleResetLanguages = useCallback(() => {
    const defaults = [...DEFAULT_PROGRAMMING_LANGUAGES];
    setLanguages(defaults);
    saveLanguages(defaults);
    if (!defaults.includes(record.programmingLanguage)) {
      updateField('programmingLanguage', 'Python');
    }
    showToast('success', 'Restored default languages (C, C++, Python).');
  }, [record.programmingLanguage, showToast, updateField]);

  const resetAimToTemplate = useCallback(() => {
    setRecord((prev) => ({
      ...prev,
      aim: generateAimTemplate(prev.programmingLanguage, prev.title),
      aimIsManual: false,
      updatedAt: new Date().toISOString(),
    }));
    setPendingAimTemplate(null);
    showToast('success', 'Aim updated from template.');
  }, [showToast]);

  const resetResultToTemplate = useCallback(() => {
    setRecord((prev) => ({
      ...prev,
      result: generateResultTemplate(prev.programmingLanguage, prev.title),
      resultIsManual: false,
      updatedAt: new Date().toISOString(),
    }));
    setPendingResultTemplate(null);
    showToast('success', 'Result updated from template.');
  }, [showToast]);

  const addQuestion = useCallback(() => {
    setRecord((prev) => ({
      ...prev,
      questions: [...prev.questions, createEmptyQuestion()],
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const removeQuestion = useCallback((id: string) => {
    setRecord((prev) => {
      if (prev.questions.length <= 1) {
        return {
          ...prev,
          questions: [createEmptyQuestion()],
          updatedAt: new Date().toISOString(),
        };
      }
      return {
        ...prev,
        questions: prev.questions.filter((q) => q.id !== id),
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const moveQuestion = useCallback((id: string, direction: 'up' | 'down') => {
    setRecord((prev) => {
      const idx = prev.questions.findIndex((q) => q.id === id);
      if (idx === -1) return prev;
      const target = direction === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.questions.length) return prev;
      const next = [...prev.questions];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return {
        ...prev,
        questions: next,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const updateQuestion = useCallback((id: string, patch: Partial<QuestionItem>) => {
    setRecord((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const updateQuestionImageSettings = useCallback(
    (id: string, patch: Partial<OutputImageSettings>) => {
      setRecord((prev) => ({
        ...prev,
        questions: prev.questions.map((q) => {
          if (q.id !== id) return q;
          const merged: OutputImageSettings = {
            ...DEFAULT_IMAGE_SETTINGS,
            ...(q.imageSettings || {}),
            ...patch,
          };
          // If user switches on maintainAspectRatio while both W & H were explicitly set,
          // keep widthMm authoritative so the image snaps back cleanly without distortion.
          if (
            patch.maintainAspectRatio === true &&
            merged.widthMm !== null &&
            merged.heightMm !== null
          ) {
            merged.heightMm = null;
          }
          return { ...q, imageSettings: merged };
        }),
        updatedAt: new Date().toISOString(),
      }));
    },
    [],
  );

  const resetQuestionImageSettings = useCallback((id: string) => {
    setRecord((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === id ? { ...q, imageSettings: { ...DEFAULT_IMAGE_SETTINGS } } : q,
      ),
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const updateQuestionLayout = useCallback(
    (id: string, patch: Partial<QuestionLayoutOptions>) => {
      setRecord((prev) => ({
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === id
            ? {
                ...q,
                layout: {
                  ...DEFAULT_QUESTION_LAYOUT,
                  ...(q.layout || {}),
                  ...patch,
                },
              }
            : q,
        ),
        updatedAt: new Date().toISOString(),
      }));
    },
    [],
  );

  const updateLayoutSetting = useCallback(
    <K extends keyof LayoutSettings>(field: K, value: LayoutSettings[K]) => {
      setRecord((prev) => ({
        ...prev,
        layoutSettings: {
          ...DEFAULT_LAYOUT_SETTINGS,
          ...(prev.layoutSettings || {}),
          [field]: value,
        },
        updatedAt: new Date().toISOString(),
      }));
    },
    [],
  );

  const resetLayoutSettings = useCallback(() => {
    setRecord((prev) => ({
      ...prev,
      layoutSettings: { ...DEFAULT_LAYOUT_SETTINGS },
      updatedAt: new Date().toISOString(),
    }));
    showToast('success', 'PDF layout settings reset to original reference defaults.');
  }, [showToast]);

  const handleNewExperiment = useCallback(() => {
    const confirmed = window.confirm(
      'Start a new blank experiment? Unsaved edits to the current experiment will be replaced (you can click Save Draft first).',
    );
    if (!confirmed) return;
    setRecord((prev) => createEmptyRecord(prev.rollNo));
    setPendingAimTemplate(null);
    setPendingResultTemplate(null);
    setMobileView('editor');
    showToast('success', 'New blank experiment created.');
  }, [showToast]);

  const handleClearForm = useCallback(() => {
    const confirmed = window.confirm('Clear all fields in this experiment?');
    if (!confirmed) return;
    setRecord((prev) => ({
      ...createEmptyRecord(''),
      id: prev.id,
    }));
    setPendingAimTemplate(null);
    setPendingResultTemplate(null);
    showToast('success', 'Form cleared.');
  }, [showToast]);

  const handleSaveDraft = useCallback(() => {
    const defaultName =
      [record.exNo ? `Ex ${record.exNo}` : '', record.title.trim()]
        .filter(Boolean)
        .join(' - ') || 'Untitled Experiment';
    const name = window.prompt('Enter a name for this draft:', defaultName);
    if (name === null) return;
    const trimmed = name.trim() || defaultName;

    const existingIdx = drafts.findIndex((d) => d.record.id === record.id && d.name === trimmed);
    const snapshot: SavedDraft = {
      id: existingIdx >= 0 ? drafts[existingIdx].id : createId('draft'),
      name: trimmed,
      savedAt: new Date().toISOString(),
      record: { ...record },
    };

    const nextDrafts =
      existingIdx >= 0
        ? drafts.map((d, i) => (i === existingIdx ? snapshot : d))
        : [snapshot, ...drafts];

    if (saveDrafts(nextDrafts)) {
      setDrafts(nextDrafts);
      showToast('success', `Draft "${trimmed}" saved locally.`);
    } else {
      showToast(
        'error',
        'Browser storage is full (likely due to large screenshots). Export JSON backup or remove older drafts.',
      );
    }
  }, [drafts, record, showToast]);

  const handleLoadDraft = useCallback(
    (draft: SavedDraft) => {
      setRecord({ ...draft.record });
      setPendingAimTemplate(null);
      setPendingResultTemplate(null);
      setDraftsOpen(false);
      showToast('success', `Opened draft "${draft.name}".`);
    },
    [showToast],
  );

  const handleDeleteDraft = useCallback(
    (id: string) => {
      const next = drafts.filter((d) => d.id !== id);
      saveDrafts(next);
      setDrafts(next);
      showToast('success', 'Draft deleted.');
    },
    [drafts, showToast],
  );

  const handleExportJson = useCallback(() => {
    const json = buildBackupJson(record, drafts, languages);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smart-lab-record-backup-${record.date || 'export'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('success', 'JSON backup exported.');
  }, [drafts, languages, record, showToast]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const result = parseBackupJson(text);
        if (result.activeRecord) {
          setRecord({ ...result.activeRecord });
        }
        if (result.drafts) {
          saveDrafts(result.drafts);
          setDrafts(result.drafts);
        }
        if (result.languages && result.languages.length > 0) {
          setLanguages(result.languages);
          saveLanguages(result.languages);
        }
        setPendingAimTemplate(null);
        setPendingResultTemplate(null);
        showToast('success', 'Backup restored successfully.');
        setDraftsOpen(false);
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'Failed to import JSON backup.',
        );
      }
    },
    [showToast],
  );

  const handleDownloadPdf = useCallback(async () => {
    setIsGenerating(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 60));
      const pages = latestPagesRef.current;
      if (!pages || pages.length === 0) {
        throw new Error('Preview is still measuring pages. Please try again.');
      }

      const html = buildPaginatedPrintableHtml(pages, record, template);
      const filename = buildPdfFilename(record.exNo, record.title);

      const response = await fetch('/api/generate-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          html,
          filename,
          borderOptions: {
            style: template.borderStyle,
            widthPt: template.borderWidthPt,
            insetMm: template.borderInsetMm,
            color: template.borderColor,
          },
        }),
      });

      if (!response.ok) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(errPayload.error || `PDF server returned HTTP ${response.status}`);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(
        'success',
        `Downloaded ${filename} (${pages.length} page${pages.length === 1 ? '' : 's'})`,
      );
    } catch (err) {
      console.error('PDF download error:', err);
      showToast(
        'error',
        err instanceof Error
          ? `Could not generate PDF: ${err.message}`
          : 'Could not generate PDF.',
      );
    } finally {
      setIsGenerating(false);
    }
  }, [record, showToast, template]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-100">
      <Toolbar
        draftCount={drafts.length}
        isGenerating={isGenerating}
        mobileView={mobileView}
        lastSavedText={lastSavedText}
        onNewExperiment={handleNewExperiment}
        onSaveDraft={handleSaveDraft}
        onOpenDrafts={() => setDraftsOpen(true)}
        onOpenAutoFill={() => setAutoFillOpen(true)}
        onOpenFormatSettings={() => setFormatOpen(true)}
        onPreview={() => setMobileView('preview')}
        onClearForm={handleClearForm}
        onDownloadPdf={handleDownloadPdf}
      />

      {/* Mobile view switcher (< lg) */}
      <div className="flex border-b border-slate-200 bg-white lg:hidden">
        <button
          type="button"
          onClick={() => setMobileView('editor')}
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition ${
            mobileView === 'editor'
              ? 'border-b-2 border-slate-900 text-slate-900'
              : 'text-slate-500'
          }`}
        >
          <PenLine className="h-3.5 w-3.5" />
          Edit Form
        </button>
        <button
          type="button"
          onClick={() => setMobileView('preview')}
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition ${
            mobileView === 'preview'
              ? 'border-b-2 border-slate-900 text-slate-900'
              : 'text-slate-500'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          Live A4 Preview
        </button>
      </div>

      {/* Main split workspace */}
      <main className="mx-auto flex w-full max-w-[1920px] flex-1 min-h-0 flex-col lg:flex-row">
        {/* LEFT SIDE: Experiment Input Form */}
        <div
          className={`h-full overflow-y-auto px-4 pt-4 sm:px-5 lg:w-[46%] lg:border-r lg:border-slate-200 xl:w-[44%] ${
            mobileView === 'editor' ? 'block' : 'hidden lg:block'
          }`}
        >
          <EditorForm
            record={record}
            languages={languages}
            pendingAimTemplate={pendingAimTemplate}
            pendingResultTemplate={pendingResultTemplate}
            onUpdateField={updateField}
            onAddLanguage={handleAddLanguage}
            onRemoveLanguage={handleRemoveLanguage}
            onResetLanguages={handleResetLanguages}
            onResetAimToTemplate={resetAimToTemplate}
            onResetResultToTemplate={resetResultToTemplate}
            onDismissPendingAim={() => setPendingAimTemplate(null)}
            onDismissPendingResult={() => setPendingResultTemplate(null)}
            onAddQuestion={addQuestion}
            onRemoveQuestion={removeQuestion}
            onMoveQuestion={moveQuestion}
            onUpdateQuestion={updateQuestion}
            onUpdateQuestionImageSettings={updateQuestionImageSettings}
            onResetQuestionImageSettings={resetQuestionImageSettings}
            onUpdateQuestionLayout={updateQuestionLayout}
            onUpdateLayoutSetting={updateLayoutSetting}
            onResetLayoutSettings={resetLayoutSettings}
            onError={(msg) => showToast('error', msg)}
          />
        </div>

        {/* RIGHT SIDE: Live A4 Paginated Preview */}
        <div
          className={`h-full min-h-0 flex-1 lg:w-[54%] xl:w-[56%] ${
            mobileView === 'preview' ? 'block' : 'hidden lg:block'
          }`}
        >
          <LivePreview
            record={record}
            template={template}
            onPagesChange={handlePagesChange}
          />
        </div>
      </main>

      <DraftsModal
        open={draftsOpen}
        drafts={drafts}
        onClose={() => setDraftsOpen(false)}
        onLoadDraft={handleLoadDraft}
        onDeleteDraft={handleDeleteDraft}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
      />

      <AutoFillModal
        open={autoFillOpen}
        currentRollNo={record.rollNo}
        languages={languages}
        userApiKey={userApiKey}
        onSaveUserApiKey={handleSaveUserApiKey}
        onClose={() => setAutoFillOpen(false)}
        onApplyRecord={handleApplyAutoFillRecord}
      />

      <FormatSettingsModal
        open={formatOpen}
        template={template}
        userApiKey={userApiKey}
        onSaveUserApiKey={handleSaveUserApiKey}
        onChangeTemplate={handleChangeTemplate}
        onResetTemplate={handleResetTemplate}
        onClose={() => setFormatOpen(false)}
        onNotify={showToast}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-lg border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-white text-emerald-800'
              : 'border-rose-200 bg-white text-rose-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-700"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
