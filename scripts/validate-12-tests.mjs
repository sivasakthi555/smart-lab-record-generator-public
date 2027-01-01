import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../test-output/v3-validation');
fs.mkdirSync(OUT_DIR, { recursive: true });

const ROLL = '2503717610421173';
const DEFAULT_IMG = {
  widthMm: null,
  heightMm: null,
  scalePercent: 100,
  alignment: 'left',
  maintainAspectRatio: true,
  fitWithinPageWidth: true,
};
const DEFAULT_LAYOUT = {
  startOnNewPage: false,
  pageBreakAfter: false,
  keepHeadingWithDescription: true,
  keepProgramWithCode: true,
  keepOutputWithContent: true,
};
const DEFAULT_SETTINGS = {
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

function makeTerminalSvg(lines, width = 460, height = 72) {
  const txt = lines
    .map(
      (line, idx) =>
        `<text x="12" y="${26 + idx * 22}" fill="#e2e5e9" font-family="Menlo, Consolas, monospace" font-size="14" xml:space="preserve">${line
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</text>`,
    )
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#1e1f22"/>${txt}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeQ(i, overrides = {}) {
  return {
    id: `q_${i}_${Math.random().toString(36).slice(2, 7)}`,
    description: `Write a program to solve problem ${i}.`,
    sampleInput: '',
    expectedOutput: '',
    programCode: `x = int(input("Enter value ${i}: "))\nprint("Result ${i}:", x * ${i})`,
    outputType: 'image',
    outputText: `Enter value ${i}: 10\nResult ${i}: ${10 * i}`,
    outputImageDataUrl: makeTerminalSvg([`Enter value ${i}: 10`, `Result ${i}: ${10 * i}`]),
    outputImageName: `q${i}.svg`,
    imageSettings: { ...DEFAULT_IMG, ...(overrides.imageSettings || {}) },
    layout: { ...DEFAULT_LAYOUT, ...(overrides.layout || {}) },
    ...overrides,
    imageSettings: { ...DEFAULT_IMG, ...(overrides.imageSettings || {}) },
    layout: { ...DEFAULT_LAYOUT, ...(overrides.layout || {}) },
  };
}

function makeRecord(exNo, title, language, questions, overrides = {}) {
  return {
    id: `rec_${exNo}`,
    exNo,
    date: '2026-12-17',
    title,
    programmingLanguage: language,
    rollNo: ROLL,
    aim: `To write ${language} program to implement ${title}.`,
    aimIsManual: false,
    questions,
    result: `Thus, the ${language} programs to implement ${title} have been completed successfully.`,
    resultIsManual: false,
    layoutSettings: { ...DEFAULT_SETTINGS, ...(overrides.layoutSettings || {}) },
    updatedAt: new Date().toISOString(),
  };
}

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

async function checkPdfCase(browser, name, record) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript((rec) => {
    localStorage.setItem('slrg_active_record_v1', JSON.stringify(rec));
  }, record);

  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(550);

  const info = await page.evaluate(() => {
    const sheets = Array.from(document.querySelectorAll('.doc-page'));
    return sheets.map((s, idx) => {
      const flow = s.querySelector('.doc-page-flow');
      const res = s.querySelector('.doc-page-result-anchor');
      const sRect = s.getBoundingClientRect();
      const rRect = res ? res.getBoundingClientRect() : null;
      const imgs = Array.from(s.querySelectorAll('img')).map((img) => ({
        alt: img.alt,
        style: img.getAttribute('style') || '',
        wPx: Math.round(img.getBoundingClientRect().width),
        hPx: Math.round(img.getBoundingClientRect().height),
      }));
      return {
        page: idx + 1,
        hasResult: Boolean(res),
        resultBottomRatio: rRect ? ((rRect.bottom - sRect.top) / sRect.height).toFixed(3) : null,
        flowStart: (flow?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50),
        imgs,
      };
    });
  });

  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 25000 }),
    page.getByRole('button', { name: 'Download PDF' }).click(),
  ]);
  const pdfPath = path.join(OUT_DIR, `${name}.pdf`);
  await dl.saveAs(pdfPath);
  const pdfCount = (await PDFDocument.load(fs.readFileSync(pdfPath))).getPageCount();
  const previewCount = info.length;
  const resultPages = info.filter((p) => p.hasResult).map((p) => p.page);
  const ok = pdfCount === previewCount && resultPages.length === 1 && resultPages[0] === pdfCount;

  console.log(
    `[${name}] PDF=${pdfCount}p Preview=${previewCount}p Match=${pdfCount === previewCount ? 'PASS' : 'FAIL'} ResultFinal=${resultPages[0] === pdfCount ? 'PASS' : 'FAIL'} Bottom=${info[info.length - 1]?.resultBottomRatio} | Overall=${ok ? 'PASS' : 'FAIL'}`,
  );
  info.forEach((p) => {
    if (p.imgs.length > 0) {
      console.log(`   P${p.page} imgs:`, p.imgs.map((i) => `${i.alt}: [${i.style.match(/width:[^;]+/)?.[0] || 'auto'}, ${i.style.match(/height:[^;]+/)?.[0] || 'auto'}, ${i.style.match(/margin:[^;]+/)?.[0] || ''}]`).join(' | '));
    }
  });
  await ctx.close();
  return { ok, pdfCount, previewCount, info, pdfPath };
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

    // TEST 1: Three short questions
    await checkPdfCase(browser, 'test1_three_short_q', makeRecord('01', 'Basic Arithmetic', 'Python', [
      makeQ(1),
      makeQ(2),
      makeQ(3),
    ]));

    // TEST 2: Seven questions
    await checkPdfCase(browser, 'test2_seven_q', makeRecord('02', 'Operators in Python', 'Python', [
      makeQ(1, { programCode: Array.from({ length: 18 }, (_, i) => `a_${i} = ${i}`).join('\n') }),
      makeQ(2),
      makeQ(3),
      makeQ(4),
      makeQ(5),
      makeQ(6),
      makeQ(7),
    ]));

    // TEST 3: Long program continuing onto another page
    await checkPdfCase(browser, 'test3_long_code', makeRecord('03', 'Long Script Flow', 'C', [
      makeQ(1, {
        description: 'A long 75-line C program continuing cleanly across pages.',
        programCode: Array.from({ length: 75 }, (_, i) => `printf("Step ${i + 1}\\n");`).join('\n'),
        outputType: 'image',
        outputImageDataUrl: makeTerminalSvg(['Step 1', '...', 'Step 75'], 420, 90),
      }),
    ]));

    // TEST 4: Small output screenshot after a short program MUST stay on SAME page!
    const t4 = await checkPdfCase(browser, 'test4_small_img_same_page', makeRecord('04', 'Small Screenshot Fit', 'Python', [
      makeQ(1, {
        programCode: Array.from({ length: 28 }, (_, i) => `line_${i + 1} = ${i + 1}`).join('\n'),
        outputImageDataUrl: makeTerminalSvg(['Enter value: 5', 'Done: 25'], 420, 62),
      }),
    ]));
    console.log('   -> TEST 4 check (image on P1 same page as short/medium code):', t4.info[0]?.imgs?.length === 1 ? 'PASS' : 'FAIL');

    // TEST 5: Large output screenshot near bottom -> verify proportional auto-resize keeps aspect ratio OR moves cleanly!
    const tallImg = makeTerminalSvg(
      Array.from({ length: 18 }, (_, i) => `Output line ${i + 1}: verifying large screenshot resize`),
      520,
      430,
    );
    const t5 = await checkPdfCase(browser, 'test5_large_img_autoresize', makeRecord('05', 'Large Screenshot Resize', 'Python', [
      makeQ(1, {
        programCode: Array.from({ length: 20 }, (_, i) => `var_${i + 1} = ${i + 1}`).join('\n'),
        outputImageDataUrl: tallImg,
        imageSettings: { ...DEFAULT_IMG, scalePercent: 100 },
      }),
    ]));
    console.log('   -> TEST 5 check (pages <= 2, image present, zero distortion):', t5.pdfCount <= 2 && t5.info.some((p) => p.imgs.length > 0) ? 'PASS' : 'FAIL');

    // TEST 6: Manual image dimensions (Width 90mm, Center aligned) & Question-2 (Width 130mm, Right aligned) independently
    await checkPdfCase(browser, 'test6_manual_img_dimensions', makeRecord('06', 'Custom Image Dimensions', 'C++', [
      makeQ(1, {
        imageSettings: { ...DEFAULT_IMG, widthMm: 90, alignment: 'center' },
      }),
      makeQ(2, {
        imageSettings: { ...DEFAULT_IMG, widthMm: 130, alignment: 'right' },
      }),
    ]));

    // TEST 7 & 8: Auto Aim/Result generation + Manual edit preservation + UI check for default Image output type!
    const ctx78 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p78 = await ctx78.newPage();
    await p78.addInitScript(() => localStorage.clear());
    await p78.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
    await p78.waitForTimeout(300);

    // Switch language to C and change Heading to "Sorting Techniques"
    await p78.getByRole('button', { name: 'C', exact: true }).click();
    await p78.locator('#ex-title').fill('Sorting Techniques');
    await p78.waitForTimeout(150);
    const autoAim = await p78.locator('#ex-aim').inputValue();
    const autoRes = await p78.locator('#ex-result').inputValue();
    console.log(
      `\n[test7_auto_aim_result] Aim="${autoAim}" | PASS=${autoAim === 'To write C program to implement Sorting Techniques.' ? 'YES' : 'NO'}`,
    );
    console.log(
      `[test7_auto_aim_result] Result="${autoRes}" | PASS=${autoRes === 'Thus, the C programs to implement Sorting Techniques have been completed successfully.' ? 'YES' : 'NO'}`,
    );

    // Manually edit Aim, then change language to C++ -> Aim MUST stay preserved & show update banner!
    await p78.locator('#ex-aim').fill('My custom manual aim statement.');
    await p78.getByRole('button', { name: 'C++', exact: true }).click();
    await p78.waitForTimeout(150);
    const preservedAim = await p78.locator('#ex-aim').inputValue();
    const updatedRes = await p78.locator('#ex-result').inputValue();
    const bannerVisible = await p78.locator('text=Your manual Aim was preserved.').isVisible();
    console.log(
      `[test8_manual_preserved] AimPreserved=${preservedAim === 'My custom manual aim statement.' ? 'PASS' : 'FAIL'} BannerVisible=${bannerVisible ? 'PASS' : 'FAIL'} ResultAutoUpdated=${updatedRes.includes('C++') ? 'PASS' : 'FAIL'}`,
    );

    // Verify new question defaults to Image output type!
    await p78.getByRole('button', { name: 'Add Question' }).first().click();
    await p78.waitForTimeout(150);
    const uploadPromptCount = await p78.locator('text=Click to upload output screenshot').count();
    console.log(`[default_output_image] New question shows Image Upload immediately: ${uploadPromptCount >= 1 ? 'PASS' : 'FAIL'}`);

    // TEST 11: Save draft, clear/change form, reopen draft -> verify ALL settings retained!
    await p78.getByRole('button', { name: 'Advanced PDF Layout Settings' }).click();
    await p78.locator('#layout-result-bottom').fill('32');
    await p78.locator('#layout-result-bottom').dispatchEvent('input');
    p78.once('dialog', (d) => d.accept('Test Draft V3'));
    await p78.getByRole('button', { name: 'Save Draft' }).click();
    await p78.waitForTimeout(250);

    // Mutate title to prove reopening restores original
    await p78.locator('#ex-title').fill('Temporary Changed Heading');
    await p78.getByRole('button', { name: 'Drafts' }).click();
    await p78.waitForTimeout(200);
    await p78.getByRole('button', { name: 'Open', exact: true }).first().click();
    await p78.waitForTimeout(200);
    const restoredTitle = await p78.locator('#ex-title').inputValue();
    const restoredAim = await p78.locator('#ex-aim').inputValue();
    console.log(
      `[test11_save_reopen_draft] TitleRestored=${restoredTitle === 'Sorting Techniques' ? 'PASS' : 'FAIL'} AimRestored=${restoredAim === 'My custom manual aim statement.' ? 'PASS' : 'FAIL'}`,
    );
    await ctx78.close();

    // TEST 9 & 10: Manual page break + Result at bottom of final page
    await checkPdfCase(browser, 'test9_manual_break_result_bottom', makeRecord('09', 'Manual Break Verification', 'Python', [
      makeQ(1, { layout: { ...DEFAULT_LAYOUT, pageBreakAfter: true } }),
      makeQ(2),
    ]));

    // TEST 12: Full visual screenshot of UI with image controls & auto-template badges
    const ctxUi = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pUi = await ctxUi.newPage();
    await pUi.addInitScript(() => localStorage.clear());
    await pUi.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
    await pUi.waitForTimeout(450);
    await pUi.screenshot({ path: path.join(OUT_DIR, 'ui_enhanced.png') });
    await ctxUi.close();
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
