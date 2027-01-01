import { GoogleGenAI } from '@google/genai';

interface ApiRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  setHeader(name: string, value: string): void;
  json(payload: unknown): void;
  end(chunk?: string): void;
}

interface ExtractFormatBody {
  pdfBase64?: string;
  fileName?: string;
  userApiKey?: string;
}

const DEFAULT_TEMPLATE = {
  name: 'Custom Reference Format',
  headerLayout: 'split-left-meta' as const,
  headerMetaWidthPercent: 33.5,
  headerTitleUppercase: true,
  headerTitleFontSizePt: 15.5,
  headerMetaFontSizePt: 10.5,
  borderStyle: 'solid' as const,
  borderWidthPt: 1.85,
  borderInsetMm: 8.5,
  borderColor: '#000000',
  bodyFontFamily: 'times' as const,
  bodyFontSizePt: 11.5,
  headingFontSizePt: 12,
  codeFontSizePt: 11,
  bodyPadXMm: 16.5,
  topPageMarginMm: 22,
  bottomPageMarginMm: 20,
  pageNumberPosition: 'none' as const,
  pageNumberPrefix: 'Page ',
  pageNumberShowTotal: true,
};

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function clampFloat(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val * 100) / 100));
}

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim().toLowerCase();
  }
  return fallback;
}

function sanitizeTemplate(raw: Record<string, unknown>, fileName?: string) {
  const headerLayout =
    raw.headerLayout === 'split-right-meta' ||
    raw.headerLayout === 'stacked-center' ||
    raw.headerLayout === 'minimal-line'
      ? raw.headerLayout
      : 'split-left-meta';
  const borderStyle =
    raw.borderStyle === 'double' || raw.borderStyle === 'none'
      ? raw.borderStyle
      : 'solid';
  const bodyFontFamily =
    raw.bodyFontFamily === 'georgia' ||
    raw.bodyFontFamily === 'arial' ||
    raw.bodyFontFamily === 'calibri'
      ? raw.bodyFontFamily
      : 'times';
  const pageNumberPosition =
    raw.pageNumberPosition === 'bottom-center' ||
    raw.pageNumberPosition === 'bottom-right' ||
    raw.pageNumberPosition === 'top-right'
      ? raw.pageNumberPosition
      : 'none';

  const fallbackName = fileName
    ? fileName.replace(/\.pdf$/i, '').slice(0, 60)
    : DEFAULT_TEMPLATE.name;

  return {
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 80)
        : fallbackName,
    headerLayout,
    headerMetaWidthPercent: clampFloat(
      raw.headerMetaWidthPercent,
      DEFAULT_TEMPLATE.headerMetaWidthPercent,
      25,
      45,
    ),
    headerTitleUppercase:
      typeof raw.headerTitleUppercase === 'boolean'
        ? raw.headerTitleUppercase
        : DEFAULT_TEMPLATE.headerTitleUppercase,
    headerTitleFontSizePt: clampFloat(
      raw.headerTitleFontSizePt,
      DEFAULT_TEMPLATE.headerTitleFontSizePt,
      12,
      22,
    ),
    headerMetaFontSizePt: clampFloat(
      raw.headerMetaFontSizePt,
      DEFAULT_TEMPLATE.headerMetaFontSizePt,
      8.5,
      13,
    ),
    borderStyle,
    borderWidthPt: clampFloat(raw.borderWidthPt, DEFAULT_TEMPLATE.borderWidthPt, 0.5, 4),
    borderInsetMm: clampFloat(raw.borderInsetMm, DEFAULT_TEMPLATE.borderInsetMm, 4, 16),
    borderColor: sanitizeHexColor(raw.borderColor, DEFAULT_TEMPLATE.borderColor),
    bodyFontFamily,
    bodyFontSizePt: clampFloat(raw.bodyFontSizePt, DEFAULT_TEMPLATE.bodyFontSizePt, 9.5, 13.5),
    headingFontSizePt: clampFloat(
      raw.headingFontSizePt,
      DEFAULT_TEMPLATE.headingFontSizePt,
      10.5,
      15,
    ),
    codeFontSizePt: clampFloat(raw.codeFontSizePt, DEFAULT_TEMPLATE.codeFontSizePt, 8.5, 13),
    bodyPadXMm: clampFloat(raw.bodyPadXMm, DEFAULT_TEMPLATE.bodyPadXMm, 8, 25),
    topPageMarginMm: clampFloat(raw.topPageMarginMm, DEFAULT_TEMPLATE.topPageMarginMm, 12, 45),
    bottomPageMarginMm: clampFloat(
      raw.bottomPageMarginMm,
      DEFAULT_TEMPLATE.bottomPageMarginMm,
      12,
      45,
    ),
    pageNumberPosition,
    pageNumberPrefix:
      typeof raw.pageNumberPrefix === 'string'
        ? raw.pageNumberPrefix.slice(0, 20)
        : DEFAULT_TEMPLATE.pageNumberPrefix,
    pageNumberShowTotal:
      typeof raw.pageNumberShowTotal === 'boolean'
        ? raw.pageNumberShowTotal
        : DEFAULT_TEMPLATE.pageNumberShowTotal,
  };
}

function parseBody(raw: unknown): ExtractFormatBody {
  if (typeof raw === 'string') return JSON.parse(raw) as ExtractFormatBody;
  if (raw && typeof raw === 'object') return raw as ExtractFormatBody;
  return {};
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  let body: ExtractFormatBody;
  try {
    body = parseBody(req.body);
  } catch {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  const userKey =
    typeof body.userApiKey === 'string' && body.userApiKey.trim().length > 0
      ? body.userApiKey.trim()
      : '';
  const serverKey = process.env.GEMINI_API_KEY?.trim() || '';
  const apiKey = userKey || serverKey;

  if (!apiKey) {
    res.status(503).json({
      error:
        'Gemini API key is not configured on this server. Add your own Gemini API key in Format Settings or set GEMINI_API_KEY in Vercel environment variables.',
    });
    return;
  }

  const rawBase64 = typeof body.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
  const cleanBase64 = rawBase64.replace(/^data:application\/pdf;base64,/i, '');
  if (!cleanBase64) {
    res.status(400).json({ error: 'Missing reference PDF data.' });
    return;
  }

  const prompt = `
Analyze this reference college lab record PDF carefully and extract its visual page layout and formatting rules into a reusable template JSON.

Return ONLY valid JSON matching this exact structure (no markdown fences):
{
  "name": "Short descriptive template name (e.g., CIT Python Lab Format)",
  "headerLayout": "split-left-meta | split-right-meta | stacked-center | minimal-line",
  "headerMetaWidthPercent": 33.5,
  "headerTitleUppercase": true,
  "headerTitleFontSizePt": 15.5,
  "headerMetaFontSizePt": 10.5,
  "borderStyle": "solid | double | none",
  "borderWidthPt": 1.85,
  "borderInsetMm": 8.5,
  "borderColor": "#000000",
  "bodyFontFamily": "times | georgia | arial | calibri",
  "bodyFontSizePt": 11.5,
  "headingFontSizePt": 12,
  "codeFontSizePt": 11,
  "bodyPadXMm": 16.5,
  "topPageMarginMm": 22,
  "bottomPageMarginMm": 20,
  "pageNumberPosition": "none | bottom-center | bottom-right | top-right",
  "pageNumberPrefix": "Page ",
  "pageNumberShowTotal": true,
  "summary": "1-2 sentence summary of the extracted formatting rules."
}

Guidelines:
- "split-left-meta": Ex.no / Date / Roll.no stacked on the left column, bold Title on the right.
- "split-right-meta": Title on the left, Ex.no / Date / Roll.no stacked on the right.
- "stacked-center": Title row on top, Ex.no | Date | Roll.no row underneath.
- "minimal-line": Title with compact horizontal rule below, no full header grid box.
- Measure approximate page border inset (mm), stroke thickness (pt), font family, and font sizes visually.
- If page numbers appear at the bottom or top right, capture their position and prefix; otherwise use "none".
`.trim();

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: 'application/pdf',
                data: cleanBase64,
              },
            },
          ],
        },
      ],
      config: { responseMimeType: 'application/json' },
    });

    const rawText = response.text || '';
    if (!rawText.trim()) {
      throw new Error('Gemini returned an empty response.');
    }

    const parsed = JSON.parse(stripJsonFences(rawText)) as Record<string, unknown>;
    const template = sanitizeTemplate(parsed, body.fileName);
    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : `Extracted ${template.headerLayout} header, ${template.borderStyle} border, and ${template.bodyFontFamily} typography.`;

    res.status(200).json({ template, summary });
  } catch (err) {
    console.error('[extract-format error]', err instanceof Error ? err.message : 'unknown');
    const message =
      err instanceof Error ? err.message : 'Failed to extract formatting rules from PDF.';
    res.status(500).json({ error: message });
  }
}
