import {
  BackupPayload,
  BodyFontFamily,
  BorderStyleOption,
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_PROGRAMMING_LANGUAGES,
  DEFAULT_QUESTION_LAYOUT,
  DEFAULT_TEMPLATE_SETTINGS,
  HeaderLayoutStyle,
  ImageAlignment,
  LabRecord,
  LayoutSettings,
  OutputImageSettings,
  PageNumberPosition,
  ProgrammingLanguage,
  QuestionItem,
  QuestionLayoutOptions,
  RecordTemplateSettings,
  SavedDraft,
  TemplateBackupPayload,
} from '../types/labRecord';
import { createEmptyRecord, createSampleRecord } from '../data/defaultRecord';
import { createId, getTodayIsoDate } from './formatters';

const ACTIVE_KEY = 'slrg_active_record_v1';
const DRAFTS_KEY = 'slrg_drafts_v1';
const LANGUAGES_KEY = 'slrg_languages_v1';
const TEMPLATE_KEY = 'slrg_format_template_v1';
const GEMINI_KEY_STORAGE = 'slrg_user_gemini_api_key_v1';

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value * 2) / 2));
}

function clampNullableMm(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.min(max, Math.max(min, Math.round(value * 2) / 2));
}

export function normalizeLayoutSettings(raw: unknown): LayoutSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<LayoutSettings>;
  return {
    topPageMarginMm: clampNumber(
      s.topPageMarginMm,
      DEFAULT_LAYOUT_SETTINGS.topPageMarginMm,
      12,
      45,
    ),
    bottomPageMarginMm: clampNumber(
      s.bottomPageMarginMm,
      DEFAULT_LAYOUT_SETTINGS.bottomPageMarginMm,
      12,
      45,
    ),
    spaceBetweenQuestionsMm: clampNumber(
      s.spaceBetweenQuestionsMm,
      DEFAULT_LAYOUT_SETTINGS.spaceBetweenQuestionsMm,
      2,
      20,
    ),
    spaceBeforeProgramMm: clampNumber(
      s.spaceBeforeProgramMm,
      DEFAULT_LAYOUT_SETTINGS.spaceBeforeProgramMm,
      2,
      18,
    ),
    spaceBeforeOutputMm: clampNumber(
      s.spaceBeforeOutputMm,
      DEFAULT_LAYOUT_SETTINGS.spaceBeforeOutputMm,
      2,
      18,
    ),
    spaceBetweenSectionsMm: clampNumber(
      s.spaceBetweenSectionsMm,
      DEFAULT_LAYOUT_SETTINGS.spaceBetweenSectionsMm,
      2,
      18,
    ),
    resultBottomSpacingMm: clampNumber(
      s.resultBottomSpacingMm,
      DEFAULT_LAYOUT_SETTINGS.resultBottomSpacingMm,
      12,
      80,
    ),
    autoResizeImages:
      typeof s.autoResizeImages === 'boolean'
        ? s.autoResizeImages
        : DEFAULT_LAYOUT_SETTINGS.autoResizeImages,
    minImageHeightMm: clampNumber(
      s.minImageHeightMm,
      DEFAULT_LAYOUT_SETTINGS.minImageHeightMm,
      15,
      90,
    ),
  };
}

export function normalizeImageSettings(raw: unknown): OutputImageSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<OutputImageSettings>;
  const alignment: ImageAlignment =
    s.alignment === 'center' || s.alignment === 'right' ? s.alignment : 'left';
  const scale =
    typeof s.scalePercent === 'number' && Number.isFinite(s.scalePercent)
      ? Math.min(200, Math.max(20, Math.round(s.scalePercent)))
      : DEFAULT_IMAGE_SETTINGS.scalePercent;

  return {
    widthMm: clampNullableMm(s.widthMm, 15, 190),
    heightMm: clampNullableMm(s.heightMm, 10, 250),
    scalePercent: scale,
    alignment,
    maintainAspectRatio:
      typeof s.maintainAspectRatio === 'boolean'
        ? s.maintainAspectRatio
        : DEFAULT_IMAGE_SETTINGS.maintainAspectRatio,
    fitWithinPageWidth:
      typeof s.fitWithinPageWidth === 'boolean'
        ? s.fitWithinPageWidth
        : DEFAULT_IMAGE_SETTINGS.fitWithinPageWidth,
  };
}

function normalizeQuestionLayout(raw: unknown): QuestionLayoutOptions {
  const l = (raw && typeof raw === 'object' ? raw : {}) as Partial<QuestionLayoutOptions>;
  return {
    startOnNewPage: Boolean(l.startOnNewPage),
    pageBreakAfter: Boolean(l.pageBreakAfter),
    keepHeadingWithDescription:
      typeof l.keepHeadingWithDescription === 'boolean'
        ? l.keepHeadingWithDescription
        : DEFAULT_QUESTION_LAYOUT.keepHeadingWithDescription,
    keepProgramWithCode:
      typeof l.keepProgramWithCode === 'boolean'
        ? l.keepProgramWithCode
        : DEFAULT_QUESTION_LAYOUT.keepProgramWithCode,
    keepOutputWithContent:
      typeof l.keepOutputWithContent === 'boolean'
        ? l.keepOutputWithContent
        : DEFAULT_QUESTION_LAYOUT.keepOutputWithContent,
  };
}

interface LegacyQuestionItem extends Partial<QuestionItem> {
  outputImageDataUrl?: string | null;
  outputImageName?: string | null;
}

function sanitizeQuestion(raw: unknown): QuestionItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const q = raw as LegacyQuestionItem;

  // Migrate legacy single-image fields (`outputImageDataUrl` / `outputImageName`)
  // into `outputImages: string[]` / `outputImageNames: string[]` automatically.
  let outputImages: string[] = [];
  let outputImageNames: string[] = [];

  if (Array.isArray(q.outputImages)) {
    const rawNames = Array.isArray(q.outputImageNames) ? q.outputImageNames : [];
    q.outputImages.forEach((url, idx) => {
      if (typeof url === 'string' && url.startsWith('data:image/')) {
        outputImages.push(url);
        const name = rawNames[idx];
        outputImageNames.push(
          typeof name === 'string' && name.trim()
            ? name
            : `Screenshot ${outputImages.length}`,
        );
      }
    });
  } else if (
    typeof q.outputImageDataUrl === 'string' &&
    q.outputImageDataUrl.startsWith('data:image/')
  ) {
    outputImages = [q.outputImageDataUrl];
    outputImageNames = [
      typeof q.outputImageName === 'string' && q.outputImageName.trim()
        ? q.outputImageName
        : 'Output screenshot',
    ];
  }

  // Preserve saved outputType explicitly; default new/missing entries to 'image'
  const outputType = q.outputType === 'text' ? 'text' : 'image';

  return {
    id: typeof q.id === 'string' && q.id.trim() ? q.id : createId('q'),
    description: typeof q.description === 'string' ? q.description : '',
    sampleInput: typeof q.sampleInput === 'string' ? q.sampleInput : '',
    expectedOutput: typeof q.expectedOutput === 'string' ? q.expectedOutput : '',
    programCode: typeof q.programCode === 'string' ? q.programCode : '',
    removeEmptyLines:
      typeof q.removeEmptyLines === 'boolean' ? q.removeEmptyLines : true,
    outputType,
    outputText: typeof q.outputText === 'string' ? q.outputText : '',
    outputImages,
    outputImageNames,
    imageSettings: normalizeImageSettings(q.imageSettings),
    layout: normalizeQuestionLayout(q.layout),
  };
}

function normalizeLanguage(raw: unknown): ProgrammingLanguage {
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return 'Python';
}

function sanitizeLanguagesList(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
  }
  return cleaned;
}

export function loadLanguages(): string[] {
  try {
    const raw = localStorage.getItem(LANGUAGES_KEY);
    if (!raw) return [...DEFAULT_PROGRAMMING_LANGUAGES];
    const parsed = sanitizeLanguagesList(JSON.parse(raw));
    if (parsed === null) return [...DEFAULT_PROGRAMMING_LANGUAGES];
    return parsed;
  } catch {
    return [...DEFAULT_PROGRAMMING_LANGUAGES];
  }
}

export function saveLanguages(languages: string[]): void {
  try {
    const cleaned = sanitizeLanguagesList(languages) ?? [...DEFAULT_PROGRAMMING_LANGUAGES];
    localStorage.setItem(LANGUAGES_KEY, JSON.stringify(cleaned));
  } catch (err) {
    console.warn('Could not save languages to localStorage:', err);
  }
}

function clampFloat(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value * 100) / 100));
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim().toLowerCase();
  }
  return fallback;
}

export function normalizeFormatTemplate(raw: unknown): RecordTemplateSettings {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Partial<RecordTemplateSettings>;
  const headerLayout: HeaderLayoutStyle =
    t.headerLayout === 'split-right-meta' ||
    t.headerLayout === 'stacked-center' ||
    t.headerLayout === 'minimal-line'
      ? t.headerLayout
      : 'split-left-meta';
  const borderStyle: BorderStyleOption =
    t.borderStyle === 'double' || t.borderStyle === 'none' ? t.borderStyle : 'solid';
  const bodyFontFamily: BodyFontFamily =
    t.bodyFontFamily === 'georgia' ||
    t.bodyFontFamily === 'arial' ||
    t.bodyFontFamily === 'calibri'
      ? t.bodyFontFamily
      : 'times';
  const pageNumberPosition: PageNumberPosition =
    t.pageNumberPosition === 'bottom-center' ||
    t.pageNumberPosition === 'bottom-right' ||
    t.pageNumberPosition === 'top-right'
      ? t.pageNumberPosition
      : 'none';

  return {
    name:
      typeof t.name === 'string' && t.name.trim()
        ? t.name.trim().slice(0, 80)
        : DEFAULT_TEMPLATE_SETTINGS.name,
    headerLayout,
    headerMetaWidthPercent: clampFloat(
      t.headerMetaWidthPercent,
      DEFAULT_TEMPLATE_SETTINGS.headerMetaWidthPercent,
      25,
      45,
    ),
    headerTitleUppercase:
      typeof t.headerTitleUppercase === 'boolean'
        ? t.headerTitleUppercase
        : DEFAULT_TEMPLATE_SETTINGS.headerTitleUppercase,
    headerTitleFontSizePt: clampFloat(
      t.headerTitleFontSizePt,
      DEFAULT_TEMPLATE_SETTINGS.headerTitleFontSizePt,
      12,
      22,
    ),
    headerMetaFontSizePt: clampFloat(
      t.headerMetaFontSizePt,
      DEFAULT_TEMPLATE_SETTINGS.headerMetaFontSizePt,
      8.5,
      13,
    ),
    borderStyle,
    borderWidthPt: clampFloat(
      t.borderWidthPt,
      DEFAULT_TEMPLATE_SETTINGS.borderWidthPt,
      0.5,
      4,
    ),
    borderInsetMm: clampFloat(
      t.borderInsetMm,
      DEFAULT_TEMPLATE_SETTINGS.borderInsetMm,
      4,
      16,
    ),
    borderColor: sanitizeHexColor(t.borderColor, DEFAULT_TEMPLATE_SETTINGS.borderColor),
    bodyFontFamily,
    bodyFontSizePt: clampFloat(
      t.bodyFontSizePt,
      DEFAULT_TEMPLATE_SETTINGS.bodyFontSizePt,
      9.5,
      13.5,
    ),
    headingFontSizePt: clampFloat(
      t.headingFontSizePt,
      DEFAULT_TEMPLATE_SETTINGS.headingFontSizePt,
      10.5,
      15,
    ),
    codeFontSizePt: clampFloat(
      t.codeFontSizePt,
      DEFAULT_TEMPLATE_SETTINGS.codeFontSizePt,
      8.5,
      13,
    ),
    bodyPadXMm: clampFloat(
      t.bodyPadXMm,
      DEFAULT_TEMPLATE_SETTINGS.bodyPadXMm,
      8,
      25,
    ),
    topPageMarginMm: clampFloat(
      t.topPageMarginMm,
      DEFAULT_TEMPLATE_SETTINGS.topPageMarginMm,
      12,
      45,
    ),
    bottomPageMarginMm: clampFloat(
      t.bottomPageMarginMm,
      DEFAULT_TEMPLATE_SETTINGS.bottomPageMarginMm,
      12,
      45,
    ),
    pageNumberPosition,
    pageNumberPrefix:
      typeof t.pageNumberPrefix === 'string'
        ? t.pageNumberPrefix.slice(0, 20)
        : DEFAULT_TEMPLATE_SETTINGS.pageNumberPrefix,
    pageNumberShowTotal:
      typeof t.pageNumberShowTotal === 'boolean'
        ? t.pageNumberShowTotal
        : DEFAULT_TEMPLATE_SETTINGS.pageNumberShowTotal,
  };
}

export function loadFormatTemplate(): RecordTemplateSettings {
  try {
    const raw = localStorage.getItem(TEMPLATE_KEY);
    if (!raw) return { ...DEFAULT_TEMPLATE_SETTINGS };
    return normalizeFormatTemplate(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_TEMPLATE_SETTINGS };
  }
}

export function saveFormatTemplate(template: RecordTemplateSettings): void {
  try {
    localStorage.setItem(
      TEMPLATE_KEY,
      JSON.stringify(normalizeFormatTemplate(template)),
    );
  } catch (err) {
    console.warn('Could not save format template to localStorage:', err);
  }
}

export function buildTemplateJson(template: RecordTemplateSettings): string {
  const payload: TemplateBackupPayload = {
    app: 'smart-lab-record-generator-template',
    version: 1,
    exportedAt: new Date().toISOString(),
    template: normalizeFormatTemplate(template),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseTemplateJson(jsonText: string): RecordTemplateSettings {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid template JSON file.');
  }
  if (parsed.app === 'smart-lab-record-generator-template' && parsed.template) {
    return normalizeFormatTemplate(parsed.template);
  }
  if ('headerLayout' in parsed || 'borderStyle' in parsed || 'bodyFontFamily' in parsed) {
    return normalizeFormatTemplate(parsed);
  }
  throw new Error('This JSON file does not contain valid lab record template settings.');
}

export function loadGeminiApiKey(): string {
  try {
    return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (trimmed) {
      localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
    }
  } catch (err) {
    console.warn('Could not save Gemini API key to localStorage:', err);
  }
}

export function normalizeRecord(raw: unknown): LabRecord {
  if (!raw || typeof raw !== 'object') {
    return createEmptyRecord();
  }
  const r = raw as Partial<LabRecord>;
  const questions = Array.isArray(r.questions)
    ? r.questions.map(sanitizeQuestion).filter((x): x is QuestionItem => x !== null)
    : [];

  // Existing drafts saved before `aimIsManual`/`resultIsManual` existed keep their
  // existing text safely treated as manual if non-empty so nothing gets overwritten!
  const aim = typeof r.aim === 'string' ? r.aim : '';
  const result = typeof r.result === 'string' ? r.result : '';
  const aimIsManual =
    typeof r.aimIsManual === 'boolean' ? r.aimIsManual : aim.trim().length > 0;
  const resultIsManual =
    typeof r.resultIsManual === 'boolean' ? r.resultIsManual : result.trim().length > 0;

  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id : createId('exp'),
    exNo: typeof r.exNo === 'string' ? r.exNo : '',
    date: typeof r.date === 'string' && r.date.trim() ? r.date : getTodayIsoDate(),
    title: typeof r.title === 'string' ? r.title : '',
    programmingLanguage: normalizeLanguage(r.programmingLanguage),
    rollNo: typeof r.rollNo === 'string' ? r.rollNo : '',
    aim,
    aimIsManual,
    questions: questions.length > 0 ? questions : createEmptyRecord().questions,
    result,
    resultIsManual,
    layoutSettings: normalizeLayoutSettings(r.layoutSettings),
    updatedAt:
      typeof r.updatedAt === 'string' && r.updatedAt.trim()
        ? r.updatedAt
        : new Date().toISOString(),
  };
}

export function loadActiveRecord(): LabRecord {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    if (!raw) {
      return createSampleRecord();
    }
    return normalizeRecord(JSON.parse(raw));
  } catch {
    return createSampleRecord();
  }
}

export function saveActiveRecord(record: LabRecord): void {
  try {
    const toSave: LabRecord = {
      ...record,
      layoutSettings: normalizeLayoutSettings(record.layoutSettings),
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(ACTIVE_KEY, JSON.stringify(toSave));
  } catch (err) {
    console.warn('Could not save active record to localStorage:', err);
  }
}

export function loadDrafts(): SavedDraft[] {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object' && item.record)
      .map((item) => ({
        id: typeof item.id === 'string' && item.id ? item.id : createId('draft'),
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim()
            : 'Untitled Draft',
        savedAt:
          typeof item.savedAt === 'string' && item.savedAt
            ? item.savedAt
            : new Date().toISOString(),
        record: normalizeRecord(item.record),
      }));
  } catch {
    return [];
  }
}

export function saveDrafts(drafts: SavedDraft[]): boolean {
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
    return true;
  } catch (err) {
    console.warn('Could not save drafts to localStorage:', err);
    return false;
  }
}

export function buildBackupJson(
  activeRecord: LabRecord,
  drafts: SavedDraft[],
  languages?: string[],
): string {
  const payload: BackupPayload = {
    app: 'smart-lab-record-generator',
    version: 4,
    exportedAt: new Date().toISOString(),
    activeRecord: normalizeRecord(activeRecord),
    drafts: drafts.map((d) => ({ ...d, record: normalizeRecord(d.record) })),
    ...(languages ? { languages } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(jsonText: string): {
  activeRecord?: LabRecord;
  drafts?: SavedDraft[];
  languages?: string[];
} {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON backup format.');
  }

  if (parsed.app === 'smart-lab-record-generator' || 'activeRecord' in parsed || 'drafts' in parsed) {
    const activeRecord = parsed.activeRecord
      ? normalizeRecord(parsed.activeRecord)
      : undefined;
    const drafts = Array.isArray(parsed.drafts)
      ? parsed.drafts
          .filter((item: unknown) => item && typeof item === 'object' && (item as SavedDraft).record)
          .map((item: SavedDraft) => ({
            id: typeof item.id === 'string' && item.id ? item.id : createId('draft'),
            name:
              typeof item.name === 'string' && item.name.trim()
                ? item.name.trim()
                : 'Imported Draft',
            savedAt:
              typeof item.savedAt === 'string' && item.savedAt
                ? item.savedAt
                : new Date().toISOString(),
            record: normalizeRecord(item.record),
          }))
      : undefined;
    const languages = sanitizeLanguagesList(parsed.languages) ?? undefined;
    return { activeRecord, drafts, languages };
  }

  if ('questions' in parsed || 'title' in parsed || 'aim' in parsed) {
    return { activeRecord: normalizeRecord(parsed) };
  }

  throw new Error('Backup file does not contain valid lab record data.');
}
