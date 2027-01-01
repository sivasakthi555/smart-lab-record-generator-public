import mammoth from 'mammoth';

export const ALLOWED_CODE_EXTENSIONS = ['.py', '.c', '.cpp', '.java', '.sql', '.txt'] as const;
export const ALLOWED_IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'] as const;

export interface FilteredFolderFiles {
  folderName: string;
  docxFiles: File[];
  codeFiles: File[];
  imageFiles: File[];
  ignoredCount: number;
}

export interface ExtractedFolderPayload {
  folderName: string;
  docxFiles: Array<{ name: string; text: string }>;
  codeFiles: Array<{ name: string; content: string }>;
  /** Full-quality local data URLs mapped by screenshot filename (never sent in full to API) */
  localImagesByName: Map<string, string>;
  /** Compact thumbnail previews sent to /api/auto-generate for accurate visual matching */
  screenshots: Array<{ name: string; mimeType: string; dataBase64?: string }>;
  warnings: string[];
}

function getBaseName(file: File): string {
  const name = file.name || '';
  return name.trim();
}

function isHiddenOrTempFile(file: File): boolean {
  const name = getBaseName(file);
  if (!name) return true;
  if (name.startsWith('.') || name.startsWith('~$')) return true;
  const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
  if (relPath) {
    const segments = relPath.split('/');
    for (const seg of segments) {
      if (seg === '__MACOSX' || seg.startsWith('.') || seg.startsWith('~$')) {
        return true;
      }
    }
  }
  return false;
}

function getImageMimeType(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}

/**
 * Strictly classifies a selected folder's FileList in the browser:
 * - Questions: strictly ends in `.docx` (case-insensitive, ignores `~$` and `.docx.pdf`)
 * - Programs: `.py`, `.c`, `.cpp`, `.java`, `.sql`, `.txt`
 * - Output screenshots: `.png`, `.jpg`, `.jpeg`, `.webp`
 * - Everything else: silently ignored with zero errors.
 */
export function filterFolderFiles(fileList: FileList | File[]): FilteredFolderFiles {
  const files = Array.from(fileList);
  const docxFiles: File[] = [];
  const codeFiles: File[] = [];
  const imageFiles: File[] = [];
  let ignoredCount = 0;

  let folderName = '';

  for (const file of files) {
    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    if (!folderName && relPath.includes('/')) {
      folderName = relPath.split('/')[0] || '';
    }

    if (isHiddenOrTempFile(file)) {
      ignoredCount += 1;
      continue;
    }

    const lower = getBaseName(file).toLowerCase();

    // Strictly `.docx` (so `.docx.pdf` is automatically rejected!)
    if (lower.endsWith('.docx')) {
      docxFiles.push(file);
      continue;
    }

    if (ALLOWED_CODE_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      codeFiles.push(file);
      continue;
    }

    if (ALLOWED_IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      imageFiles.push(file);
      continue;
    }

    // Silently ignore PDFs, zips, videos, gdocs, etc.
    ignoredCount += 1;
  }

  const byName = (a: File, b: File) => a.name.localeCompare(b.name, undefined, { numeric: true });
  docxFiles.sort(byName);
  codeFiles.sort(byName);
  imageFiles.sort(byName);

  return {
    folderName: folderName || 'Uploaded Lab Folder',
    docxFiles,
    codeFiles,
    imageFiles,
    ignoredCount,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error(`Could not read "${file.name}".`));
      }
    };
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image for resizing.'));
    img.src = dataUrl;
  });
}

/**
 * Resizes an image data URL on a canvas to keep serverless API payloads lightweight
 * while preserving readable text for Gemini matching (returns pure base64 without prefix).
 */
async function createCompactImageBase64(
  dataUrl: string,
  maxWidth = 640,
  quality = 0.72,
): Promise<{ mimeType: string; dataBase64: string }> {
  const img = await loadHtmlImage(dataUrl);
  const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const commaIdx = dataUrl.indexOf(',');
    return {
      mimeType: 'image/png',
      dataBase64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '',
    };
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const jpegUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = jpegUrl.indexOf(',');
  return {
    mimeType: 'image/jpeg',
    dataBase64: commaIdx >= 0 ? jpegUrl.slice(commaIdx + 1) : '',
  };
}

/**
 * Creates a crisp A4-friendly local data URL (only downscales ultra-huge photos > 1800px)
 * so localStorage backups remain reasonable while terminal text stays razor-sharp.
 */
async function optimizeLocalImageDataUrl(file: File, maxWidth = 1800): Promise<string> {
  const originalUrl = await readFileAsDataUrl(file);
  try {
    const img = await loadHtmlImage(originalUrl);
    if (img.naturalWidth <= maxWidth) {
      return originalUrl;
    }
    const scale = maxWidth / img.naturalWidth;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return originalUrl;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const preferredMime = getImageMimeType(file.name);
    return canvas.toDataURL(preferredMime === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92);
  } catch {
    return originalUrl;
  }
}

export async function extractFolderContents(
  filtered: FilteredFolderFiles,
  onProgress?: (msg: string) => void,
): Promise<ExtractedFolderPayload> {
  const warnings: string[] = [];
  const docxFiles: Array<{ name: string; text: string }> = [];
  const codeFiles: Array<{ name: string; content: string }> = [];
  const localImagesByName = new Map<string, string>();
  const screenshots: Array<{ name: string; mimeType: string; dataBase64?: string }> = [];

  if (filtered.docxFiles.length > 0) {
    onProgress?.(`Extracting text from ${filtered.docxFiles.length} .docx file(s)...`);
  }
  for (const file of filtered.docxFiles) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      if (result.value.trim()) {
        docxFiles.push({ name: file.name, text: result.value });
      } else {
        warnings.push(`"${file.name}" contained no readable text.`);
      }
    } catch {
      warnings.push(`Could not extract text from "${file.name}".`);
    }
  }

  if (filtered.codeFiles.length > 0) {
    onProgress?.(`Reading ${filtered.codeFiles.length} code file(s)...`);
  }
  for (const file of filtered.codeFiles) {
    try {
      const content = await file.text();
      codeFiles.push({ name: file.name, content });
    } catch {
      warnings.push(`Could not read code file "${file.name}".`);
    }
  }

  if (filtered.imageFiles.length > 0) {
    onProgress?.(`Preparing ${filtered.imageFiles.length} screenshot(s)...`);
  }
  // Keep total thumbnail payload safely under Vercel's ~4.5 MB request body limit
  const maxInlineScreenshots = 12;
  for (let i = 0; i < filtered.imageFiles.length; i += 1) {
    const file = filtered.imageFiles[i];
    try {
      const localUrl = await optimizeLocalImageDataUrl(file);
      localImagesByName.set(file.name, localUrl);

      if (i < maxInlineScreenshots) {
        const compact = await createCompactImageBase64(localUrl, 640, 0.7);
        screenshots.push({
          name: file.name,
          mimeType: compact.mimeType,
          dataBase64: compact.dataBase64,
        });
      } else {
        screenshots.push({
          name: file.name,
          mimeType: getImageMimeType(file.name),
        });
      }
    } catch {
      warnings.push(`Could not read screenshot "${file.name}".`);
    }
  }

  return {
    folderName: filtered.folderName,
    docxFiles,
    codeFiles,
    localImagesByName,
    screenshots,
    warnings,
  };
}
