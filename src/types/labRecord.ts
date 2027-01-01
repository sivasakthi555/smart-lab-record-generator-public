export type OutputType = 'text' | 'image';

export type ProgrammingLanguage = string;

export const DEFAULT_PROGRAMMING_LANGUAGES: string[] = ['C', 'C++', 'Python'];

export const PROGRAMMING_LANGUAGES: string[] = DEFAULT_PROGRAMMING_LANGUAGES;

export type ImageAlignment = 'left' | 'center' | 'right';

export interface OutputImageSettings {
  widthMm: number | null; // null = auto width from natural size / scale
  heightMm: number | null; // null = auto height from natural size / scale
  scalePercent: number; // 20 - 150, default 100
  alignment: ImageAlignment; // left | center | right
  maintainAspectRatio: boolean; // default true
  fitWithinPageWidth: boolean; // default true
}

export const DEFAULT_IMAGE_SETTINGS: OutputImageSettings = {
  widthMm: null,
  heightMm: null,
  scalePercent: 100,
  alignment: 'left',
  maintainAspectRatio: true,
  fitWithinPageWidth: true,
};

export interface QuestionLayoutOptions {
  startOnNewPage: boolean;
  pageBreakAfter: boolean;
  keepHeadingWithDescription: boolean;
  keepProgramWithCode: boolean;
  keepOutputWithContent: boolean;
}

export interface LayoutSettings {
  topPageMarginMm: number; // Pages 2+ top margin from paper edge
  bottomPageMarginMm: number; // Safe bottom content margin from paper edge
  spaceBetweenQuestionsMm: number; // Gap before Question-2, Question-3, ...
  spaceBeforeProgramMm: number; // Gap before "Program :"
  spaceBeforeOutputMm: number; // Gap before "Output :"
  spaceBetweenSectionsMm: number; // Gap after header→Aim and Aim→Question-1
  resultBottomSpacingMm: number; // Bottom offset of Result from paper bottom edge
  autoResizeImages: boolean; // Auto-shrink images proportionally to fit remaining page space
  minImageHeightMm: number; // Minimum readable height before moving image to next page
}

export const DEFAULT_QUESTION_LAYOUT: QuestionLayoutOptions = {
  startOnNewPage: false,
  pageBreakAfter: false,
  keepHeadingWithDescription: true,
  keepProgramWithCode: true,
  keepOutputWithContent: true,
};

export const DEFAULT_LAYOUT_SETTINGS: LayoutSettings = {
  topPageMarginMm: 22,
  bottomPageMarginMm: 20,
  spaceBetweenQuestionsMm: 7,
  spaceBeforeProgramMm: 6,
  spaceBeforeOutputMm: 5.5,
  spaceBetweenSectionsMm: 5.5,
  resultBottomSpacingMm: 24,
  autoResizeImages: true,
  minImageHeightMm: 28,
};

export interface QuestionItem {
  id: string;
  description: string;
  sampleInput: string;
  expectedOutput: string;
  programCode: string;
  removeEmptyLines: boolean;
  outputType: OutputType;
  outputText: string;
  outputImages: string[];
  outputImageNames?: string[];
  imageSettings: OutputImageSettings;
  layout: QuestionLayoutOptions;
}

export interface LabRecord {
  id: string;
  exNo: string;
  date: string; // ISO YYYY-MM-DD from date input
  title: string;
  programmingLanguage: ProgrammingLanguage;
  rollNo: string;
  aim: string;
  aimIsManual: boolean;
  questions: QuestionItem[];
  result: string;
  resultIsManual: boolean;
  layoutSettings: LayoutSettings;
  updatedAt: string; // ISO timestamp
}

export interface SavedDraft {
  id: string;
  name: string;
  savedAt: string;
  record: LabRecord;
}

export type HeaderLayoutStyle =
  | 'split-left-meta'
  | 'split-right-meta'
  | 'stacked-center'
  | 'minimal-line';

export type BorderStyleOption = 'solid' | 'double' | 'none';

export type BodyFontFamily = 'times' | 'georgia' | 'arial' | 'calibri';

export type PageNumberPosition =
  | 'none'
  | 'bottom-center'
  | 'bottom-right'
  | 'top-right';

export interface RecordTemplateSettings {
  name: string;
  headerLayout: HeaderLayoutStyle;
  headerMetaWidthPercent: number; // 25 - 45, default 33.5
  headerTitleUppercase: boolean;
  headerTitleFontSizePt: number; // 12 - 22, default 15.5
  headerMetaFontSizePt: number; // 8.5 - 13, default 10.5
  borderStyle: BorderStyleOption; // default 'solid'
  borderWidthPt: number; // 0.5 - 4, default 1.85
  borderInsetMm: number; // 4 - 16, default 8.5
  borderColor: string; // hex color, default '#000000'
  bodyFontFamily: BodyFontFamily; // default 'times'
  bodyFontSizePt: number; // 9.5 - 13.5, default 11.5
  headingFontSizePt: number; // 10.5 - 15, default 12
  codeFontSizePt: number; // 8.5 - 13, default 11
  bodyPadXMm: number; // 8 - 25, default 16.5
  topPageMarginMm: number; // 12 - 45, default 22
  bottomPageMarginMm: number; // 12 - 45, default 20
  pageNumberPosition: PageNumberPosition; // default 'none'
  pageNumberPrefix: string; // e.g., 'Page '
  pageNumberShowTotal: boolean; // e.g., 'Page 1 of 3'
}

export const DEFAULT_TEMPLATE_SETTINGS: RecordTemplateSettings = {
  name: 'Default A4 Lab Record',
  headerLayout: 'split-left-meta',
  headerMetaWidthPercent: 33.5,
  headerTitleUppercase: true,
  headerTitleFontSizePt: 15.5,
  headerMetaFontSizePt: 10.5,
  borderStyle: 'solid',
  borderWidthPt: 1.85,
  borderInsetMm: 8.5,
  borderColor: '#000000',
  bodyFontFamily: 'times',
  bodyFontSizePt: 11.5,
  headingFontSizePt: 12,
  codeFontSizePt: 11,
  bodyPadXMm: 16.5,
  topPageMarginMm: 22,
  bottomPageMarginMm: 20,
  pageNumberPosition: 'none',
  pageNumberPrefix: 'Page ',
  pageNumberShowTotal: true,
};

export interface TemplateBackupPayload {
  app: 'smart-lab-record-generator-template';
  version: 1;
  exportedAt: string;
  template: RecordTemplateSettings;
}

export interface BackupPayload {
  app: 'smart-lab-record-generator';
  version: 3 | 4;
  exportedAt: string;
  activeRecord: LabRecord;
  drafts: SavedDraft[];
  languages?: string[];
  template?: RecordTemplateSettings;
}
