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

interface DocxInput {
  name: string;
  text: string;
}

interface CodeInput {
  name: string;
  content: string;
}

interface ScreenshotInput {
  name: string;
  mimeType: string;
  dataBase64?: string;
}

interface AutoGenerateBody {
  folderName?: string;
  docxFiles?: DocxInput[];
  codeFiles?: CodeInput[];
  screenshots?: ScreenshotInput[];
  languages?: string[];
  userApiKey?: string;
}

interface GeminiQuestionOutput {
  description?: unknown;
  sampleInput?: unknown;
  expectedOutput?: unknown;
  programCode?: unknown;
  matchedImageNames?: unknown;
  matchedImageName?: unknown;
}

interface GeminiLabRecordOutput {
  exNo?: unknown;
  title?: unknown;
  programmingLanguage?: unknown;
  aim?: unknown;
  result?: unknown;
  questions?: unknown;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function parseRequestBody(raw: unknown): AutoGenerateBody {
  if (typeof raw === 'string') {
    return JSON.parse(raw) as AutoGenerateBody;
  }
  if (raw && typeof raw === 'object') {
    return raw as AutoGenerateBody;
  }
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

  let body: AutoGenerateBody;
  try {
    body = parseRequestBody(req.body);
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
        'Gemini API key is not configured on this server. Add your own Gemini API key in the Auto-Fill modal or set GEMINI_API_KEY in Vercel environment variables.',
    });
    return;
  }

  const folderName =
    typeof body.folderName === 'string' && body.folderName.trim()
      ? body.folderName.trim()
      : 'Uploaded Lab Folder';

  const docxFiles = Array.isArray(body.docxFiles)
    ? body.docxFiles.filter(
        (d): d is DocxInput =>
          Boolean(d) && typeof d.name === 'string' && typeof d.text === 'string',
      )
    : [];

  const codeFiles = Array.isArray(body.codeFiles)
    ? body.codeFiles.filter(
        (c): c is CodeInput =>
          Boolean(c) && typeof c.name === 'string' && typeof c.content === 'string',
      )
    : [];

  const screenshots = Array.isArray(body.screenshots)
    ? body.screenshots.filter(
        (s): s is ScreenshotInput =>
          Boolean(s) && typeof s.name === 'string' && typeof s.mimeType === 'string',
      )
    : [];

  if (docxFiles.length === 0 && codeFiles.length === 0 && screenshots.length === 0) {
    res.status(400).json({
      error:
        'No supported files were provided. Include at least one .docx, code file, or screenshot.',
    });
    return;
  }

  const availableImageNames = screenshots.map((s) => s.name);
  const allowedLanguages =
    Array.isArray(body.languages) && body.languages.length > 0
      ? body.languages.filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
      : ['C', 'C++', 'Python'];

  const textParts: string[] = [];
  for (const d of docxFiles) {
    textParts.push(`--- QUESTION DOC (.docx): ${d.name} ---\n${d.text.slice(0, 60000)}`);
  }
  for (const c of codeFiles) {
    textParts.push(`--- PROGRAM CODE FILE: ${c.name} ---\n${c.content.slice(0, 40000)}`);
  }

  const promptText = `
You are organizing college lab record files uploaded from folder "${folderName}".
Carefully read the question document(s), program code file(s), and attached output screenshot(s).

Task:
1. Extract the exercise number ("exNo", e.g., "04"), experiment heading ("title"), and programming language/subject ("programmingLanguage", prefer one of ${JSON.stringify(allowedLanguages)} if applicable, otherwise infer cleanly such as Java, SQL, DBMS, DAA).
2. Write a concise academic "aim" ("To write [LANGUAGE] program to implement [TITLE].") and "result" ("Thus, the [LANGUAGE] programs to implement [TITLE] have been completed successfully.") unless the .docx already specifies exact Aim/Result text (prefer exact text from .docx if present).
3. Organize each question in order with:
   - "description": full problem statement (preserve sub-parts like a., b., or bullet points on separate lines)
   - "sampleInput": optional sample input text ("" if none)
   - "expectedOutput": optional expected output text ("" if none)
   - "programCode": EXACT verbatim source code from the matching code file (never summarize, never omit lines)
   - "matchedImageNames": array of ALL exact filenames from ${JSON.stringify(availableImageNames)} that belong to this question (supports multiple screenshots per question! Use [] if none match). Look at both filenames AND visible screenshot text to match accurately.

Return ONLY valid JSON matching this schema (no markdown fences, no commentary):
{
  "exNo": "04",
  "title": "Experiment Heading",
  "programmingLanguage": "Python",
  "aim": "To write Python program to implement Experiment Heading.",
  "result": "Thus, the Python programs to implement Experiment Heading have been completed successfully.",
  "questions": [
    {
      "description": "Problem statement",
      "sampleInput": "",
      "expectedOutput": "",
      "programCode": "exact source code here",
      "matchedImageNames": ["op1.png", "op2.png"]
    }
  ]
}

Uploaded files content:
${textParts.join('\n\n') || '(No text/code files extracted — infer structure from screenshot filenames and visuals.)'}
`.trim();

  type ContentPart =
    | { text: string }
    | { inlineData: { mimeType: string; data: string } };

  const contentParts: ContentPart[] = [{ text: promptText }];

  // Attach compact screenshot previews so Gemini can match generic filenames visually
  for (const shot of screenshots.slice(0, 12)) {
    if (typeof shot.dataBase64 === 'string' && shot.dataBase64.length > 0) {
      contentParts.push({ text: `Screenshot filename: "${shot.name}"` });
      contentParts.push({
        inlineData: {
          mimeType: shot.mimeType || 'image/jpeg',
          data: shot.dataBase64,
        },
      });
    }
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [{ role: 'user', parts: contentParts }],
      config: { responseMimeType: 'application/json' },
    });

    const rawText = response.text || '';
    if (!rawText.trim()) {
      throw new Error('Gemini returned an empty response.');
    }

    const parsed = JSON.parse(stripJsonFences(rawText)) as GeminiLabRecordOutput;
    const validImageNameSet = new Set(availableImageNames);
    const now = new Date().toISOString();
    const today = now.slice(0, 10);

    const rawQuestions = Array.isArray(parsed.questions)
      ? (parsed.questions as GeminiQuestionOutput[])
      : [];

    const questions = rawQuestions.map((q, idx) => {
      let matchedNames: string[] = [];
      if (Array.isArray(q.matchedImageNames)) {
        matchedNames = q.matchedImageNames.filter(
          (name): name is string =>
            typeof name === 'string' && validImageNameSet.has(name),
        );
      } else if (
        typeof q.matchedImageName === 'string' &&
        validImageNameSet.has(q.matchedImageName)
      ) {
        matchedNames = [q.matchedImageName];
      }

      // Deduplicate while preserving order
      const uniqueNames = Array.from(new Set(matchedNames));
      const expectedOutput = typeof q.expectedOutput === 'string' ? q.expectedOutput : '';

      return {
        id: `q_${Date.now()}_${idx}`,
        description: typeof q.description === 'string' ? q.description : '',
        sampleInput: typeof q.sampleInput === 'string' ? q.sampleInput : '',
        expectedOutput,
        programCode: typeof q.programCode === 'string' ? q.programCode : '',
        removeEmptyLines: true,
        outputType: uniqueNames.length > 0 ? 'image' : 'text',
        outputText: uniqueNames.length > 0 ? '' : expectedOutput,
        outputImages: [] as string[],
        outputImageNames: uniqueNames,
        matchedImageNames: uniqueNames,
        imageSettings: {
          widthMm: null,
          heightMm: null,
          scalePercent: 100,
          alignment: 'left' as const,
          maintainAspectRatio: true,
          fitWithinPageWidth: true,
        },
        layout: {
          startOnNewPage: false,
          pageBreakAfter: false,
          keepHeadingWithDescription: true,
          keepProgramWithCode: true,
          keepOutputWithContent: true,
        },
      };
    });

    const exNoFallback = folderName.replace(/\D/g, '').padStart(2, '0');
    const record = {
      id: `exp_${Date.now()}`,
      exNo:
        typeof parsed.exNo === 'string' && parsed.exNo.trim()
          ? parsed.exNo.trim()
          : exNoFallback !== '00'
            ? exNoFallback
            : '',
      date: today,
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim()
          : folderName,
      programmingLanguage:
        typeof parsed.programmingLanguage === 'string' && parsed.programmingLanguage.trim()
          ? parsed.programmingLanguage.trim()
          : allowedLanguages[0] || 'Python',
      rollNo: '',
      aim: typeof parsed.aim === 'string' ? parsed.aim : '',
      aimIsManual: true,
      questions,
      result: typeof parsed.result === 'string' ? parsed.result : '',
      resultIsManual: true,
      layoutSettings: {
        topPageMarginMm: 22,
        bottomPageMarginMm: 20,
        spaceBetweenQuestionsMm: 7,
        spaceBeforeProgramMm: 6,
        spaceBeforeOutputMm: 5.5,
        spaceBetweenSectionsMm: 5.5,
        resultBottomSpacingMm: 24,
        autoResizeImages: true,
        minImageHeightMm: 28,
      },
      updatedAt: now,
    };

    res.status(200).json({ record });
  } catch (err) {
    console.error('[auto-generate error]', err instanceof Error ? err.message : 'unknown');
    const message =
      err instanceof Error ? err.message : 'Failed to organize lab record files.';
    res.status(500).json({ error: message });
  }
}
