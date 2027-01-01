import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { PDFDocument, rgb } from 'pdf-lib';

const MM_TO_PT = 72 / 25.4;

// Exact PYLAB (7).pdf outer page border measurements
const BORDER_INSET_MM = 8.5;
const BORDER_STROKE_PT = 1.85;

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);

  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        return p;
      }
    } catch {
      // keep checking
    }
  }
  return undefined;
}

function parseHexColor(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return rgb(0, 0, 0);
  }
  const clean = hex.trim().slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

/**
 * Stamps a crisp rectangular border as a vector path onto every single page
 * of the generated A4 PDF. Supports solid, double, and none styles as well as
 * custom width, inset, and color from Format Settings.
 */
async function stampPageBorders(pdfBytes, borderOptions) {
  const style = borderOptions?.style || 'solid';
  if (style === 'none') {
    return Buffer.from(pdfBytes);
  }

  const insetMm =
    typeof borderOptions?.insetMm === 'number' && Number.isFinite(borderOptions.insetMm)
      ? Math.min(16, Math.max(4, borderOptions.insetMm))
      : BORDER_INSET_MM;
  const strokePt =
    typeof borderOptions?.widthPt === 'number' && Number.isFinite(borderOptions.widthPt)
      ? Math.min(4, Math.max(0.5, borderOptions.widthPt))
      : BORDER_STROKE_PT;
  const color = parseHexColor(borderOptions?.color);

  const pdfDoc = await PDFDocument.load(pdfBytes);
  const pages = pdfDoc.getPages();
  const insetPt = insetMm * MM_TO_PT;

  for (const page of pages) {
    const { width, height } = page.getSize();
    if (style === 'double') {
      const outerStroke = Math.max(0.6, strokePt * 0.65);
      const gap = Math.max(2.2, strokePt * 1.3);
      page.drawRectangle({
        x: insetPt,
        y: insetPt,
        width: width - insetPt * 2,
        height: height - insetPt * 2,
        borderColor: color,
        borderWidth: outerStroke,
        color: undefined,
      });
      page.drawRectangle({
        x: insetPt + gap,
        y: insetPt + gap,
        width: width - (insetPt + gap) * 2,
        height: height - (insetPt + gap) * 2,
        borderColor: color,
        borderWidth: outerStroke,
        color: undefined,
      });
    } else {
      page.drawRectangle({
        x: insetPt,
        y: insetPt,
        width: width - insetPt * 2,
        height: height - insetPt * 2,
        borderColor: color,
        borderWidth: strokePt,
        color: undefined,
      });
    }
  }

  return Buffer.from(await pdfDoc.save());
}

/**
 * Renders the standalone academic HTML document into a real, selectable-text
 * multi-page A4 PDF using Playwright + system Google Chrome / Chromium.
 */
export async function generateLabRecordPdf(html, borderOptions) {
  if (typeof html !== 'string' || !html.trim()) {
    throw new Error('Missing document HTML payload.');
  }

  const executablePath = findChromeExecutable();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--font-render-hinting=none',
    ],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 794, height: 1123 }, // A4 at 96dpi
    });
    const page = await context.newPage();

    await page.setContent(html, { waitUntil: 'load', timeout: 30000 });
    await page.evaluate(async () => {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      const images = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        images.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((resolve) => {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
          });
        }),
      );
    });

    const rawPdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
    });

    const borderedPdf = await stampPageBorders(rawPdf, borderOptions);
    return borderedPdf;
  } finally {
    await browser.close();
  }
}
