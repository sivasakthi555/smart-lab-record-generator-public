import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../test-output');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function startServer() {
  const srv = spawn('node', [path.resolve(__dirname, '../server/index.mjs')], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Server timeout')), 5000);
    srv.stdout.on('data', (d) => {
      if (String(d).includes('4173')) {
        clearTimeout(t);
        resolve();
      }
    });
    srv.on('error', reject);
  });
  return srv;
}

async function main() {
  const srv = await startServer();
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 25000 }),
      page.getByRole('button', { name: 'Download PDF' }).click(),
    ]);

    const pdfPath = path.join(OUT_DIR, 'sample-record.pdf');
    await download.saveAs(pdfPath);
    const bytes = fs.readFileSync(pdfPath);
    const doc = await PDFDocument.load(bytes);
    console.log(`Generated ${pdfPath} (${bytes.length} bytes, ${doc.getPageCount()} pages)`);
  } finally {
    if (browser) await browser.close();
    srv.kill('SIGTERM');
    setTimeout(() => process.exit(0), 200);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
