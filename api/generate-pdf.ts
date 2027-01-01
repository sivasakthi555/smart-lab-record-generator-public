import type { VercelRequest, VercelResponse } from '@vercel/node';
import chromium from '@sparticuz/chromium';
import { chromium as playwrightChromium } from 'playwright-core';
import { PDFDocument, rgb } from 'pdf-lib';

const MM_TO_PT = 72 / 25.4;
const BORDER_INSET_MM = 8.5;
const BORDER_STROKE_PT = 1.85;

function parseHexColor(hex?: string) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return rgb(0, 0, 0);
  }
  const clean = hex.trim().slice(1);
  return rgb(
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  );
}

function sanitizeFilename(name?: string) {
  const base = typeof name === 'string' && name.trim() ? name.trim() : 'lab-record.pdf';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '_');
  return cleaned.endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

async function stampPageBorders(pdfBytes: Uint8Array, borderOptions: any) {
  const style = borderOptions?.style || 'solid';
  if (style === 'none') return Buffer.from(pdfBytes);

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
      });
      page.drawRectangle({
        x: insetPt + gap,
        y: insetPt + gap,
        width: width - (insetPt + gap) * 2,
        height: height - (insetPt + gap) * 2,
        borderColor: color,
        borderWidth: outerStroke,
      });
    } else {
      page.drawRectangle({
        x: insetPt,
        y: insetPt,
        width: width - insetPt * 2,
        height: height - insetPt * 2,
        borderColor: color,
        borderWidth: strokePt,
      });
    }
  }

  return Buffer.from(await pdfDoc.save());
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { html, borderOptions, filename } = req.body || {};
  if (typeof html !== 'string' || !html.trim()) {
    return res.status(400).json({ error: 'Missing document HTML payload.' });
  }

  const executablePath = await chromium.executablePath();
  const browser = await playwrightChromium.launch({
    headless: true,
    executablePath,
    args: chromium.args,
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 794, height: 1123 },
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

    const pdfBuffer = await stampPageBorders(rawPdf, borderOptions);
    const safeName = sanitizeFilename(filename);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(pdfBuffer);
  } catch (err: any) {
    console.error('[PDF Generation Error]', err);
    return res.status(500).json({ error: err?.message || 'PDF generation failed.' });
  } finally {
    await browser.close();
  }
}
