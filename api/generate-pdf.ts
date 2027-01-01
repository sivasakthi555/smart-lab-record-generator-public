import chromium from '@sparticuz/chromium';
import { chromium as playwrightChromium } from 'playwright-core';
import { PDFDocument, rgb } from 'pdf-lib';

const MM_TO_PT = 72 / 25.4;
const BORDER_INSET_MM = 8.5;
const BORDER_STROKE_PT = 1.85;

const FONT_INJECTION = `
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Courier+Prime:wght@400;700&family=Tinos:wght@400;700&display=swap" rel="stylesheet" />
<style>
  body, p, div, span, td, th, li, h1, h2, h3, h4, h5, h6 {
    font-family: "Times New Roman", "Tinos", serif !important;
  }
  pre, code, pre *, code * {
    font-family: "Courier New", "Courier Prime", monospace !important;
    white-space: pre-wrap !important;
    word-break: break-word !important;
  }
</style>
`;

function injectFonts(html: string): string {
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${FONT_INJECTION}</head>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8" />${FONT_INJECTION}</head><body>${html}</body></html>`;
}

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

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { html, border
