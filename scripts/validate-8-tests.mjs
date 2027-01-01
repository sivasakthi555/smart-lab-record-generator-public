import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../test-output/validation');
fs.mkdirSync(OUT_DIR, { recursive: true });

const ROLL = '2503717610421173';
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
};

function makeTerminalSvg(lines, height = 68, width = 460) {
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
    description: `Write a Python program to solve problem ${i}.`,
    sampleInput: '',
    expectedOutput: '',
    programCode: `x = int(input("Enter value ${i}: "))\nprint("Result ${i}:", x * ${i})`,
    outputType: 'text',
    outputText: `Enter value ${i}: 10\nResult ${i}: ${10 * i}`,
    outputImageDataUrl: null,
    outputImageName: null,
    layout: { ...DEFAULT_LAYOUT, ...(overrides.layout || {}) },
    ...overrides,
    layout: { ...DEFAULT_LAYOUT, ...(overrides.layout || {}) },
  };
}

function makeRecord(title, exNo, questions, overrides = {}) {
  return {
    id: `test_${exNo}`,
    exNo,
    date: '2026-12-17',
    title,
    rollNo: ROLL,
    aim: 'To write Python programs and verify smart pagination and bottom-anchored Result layout.',
    questions,
    result: `Thus, the Python programs for ${title} have been completed successfully.`,
    layoutSettings: { ...DEFAULT_SETTINGS, ...(overrides.layoutSettings || {}) },
    updatedAt: new Date().toISOString(),
  };
}

// Build all 8 required test cases
function buildTests() {
  // TEST 1: Short experiment with 2 questions (1 page, Result anchored at bottom!)
  const test1 = makeRecord('SHORT TWO QUESTION TEST', '01', [
    makeQ(1),
    makeQ(2, {
      outputType: 'image',
      outputText: '',
      outputImageDataUrl: makeTerminalSvg(['Enter value 2: 10', 'Result 2: 20']),
      outputImageName: 'q2.svg',
    }),
  ]);

  // TEST 2: Full 7-question experiment matching PYLAB (7).pdf
  const test2 = makeRecord('OPERATORS IN PYTHON', '02', [
    makeQ(1, {
      description: `A bank wants to develop a simple ATM program that accepts two integer values from the user: the account balance and the withdrawal amount. Design a Python program that performs the following operations:
a. Calculate the sum, difference, product, division, modulus, floor division, and exponentiation of the two values.
b. Compare the account balance and withdrawal amount using operators such as >, <, ==, !=, >=, and <=.
c. Check whether the withdrawal amount is positive AND less than or equal to the account balance. Also check whether it is a multiple of 100 OR equal to the available balance.
d. Perform bitwise AND (&), OR (|), XOR (^), NOT (~), left shift (<<), and right shift (>>) on the two integer values.
Display the results of all operations with suitable messages.`,
      programCode: [
        'bal=int(input("Enter Balance amount:"))',
        'withdraw=int(input("Enter Withdrawal amount:"))',
        'print("\\nArithmetic operations:-")',
        'print("Sum:",bal+withdraw)',
        'print("Difference:",bal-withdraw)',
        'print("Product:",bal*withdraw)',
        'print("Division:",bal/withdraw)',
        'print("Modulus:",bal%withdraw)',
        'print("Floor Division:",bal//withdraw)',
        'print("Exponention:",bal**withdraw)',
        'print("\\nComparison operations:-")',
        'print(bal," > ",withdraw,":",bal>withdraw)',
        'print(bal," < ",withdraw,":",bal<withdraw)',
        'print(bal," == ",withdraw,":",bal==withdraw)',
        'print(bal," != ",withdraw,":",bal!=withdraw)',
        'print(bal," >= ",withdraw,":",bal>=withdraw)',
        'print(bal," <= ",withdraw,":",bal<=withdraw)',
        '',
        'print("\\n")',
        'if withdraw>=0 and withdraw<=bal :',
        '    print("withdrawal amount is positive AND less than or equal to the account balance.")',
        'else:',
        '    print("withdrawal amount is not positive OR not less than or equal to the account balance.")',
        '',
        'if withdraw%100==0 or withdraw==bal :',
        '    print("\\nwithdrawal amount is a multiple of 100 OR equal to the available balance.")',
        'else:',
        '    print("\\nwithdrawal amount is not a multiple of 100 AND not equal to the available balance.")',
        'print("\\nBitwise operations:-")',
        'print(bal," & ",withdraw,":",bal&withdraw)',
        'print(bal," | ",withdraw,":",bal|withdraw)',
        'print(bal," ^ ",withdraw,":",bal^withdraw)',
        'print("~",bal,":",~bal," ~",withdraw,":",~withdraw)',
        'print(bal,"<< 1:",bal<<1," ",withdraw,"<< 1:",withdraw<<1)',
        'print(bal,">> 1:",bal>>1," ",withdraw,">> 1:",withdraw>>1)',
      ].join('\n'),
      outputType: 'image',
      outputText: '',
      outputImageDataUrl: makeTerminalSvg([
        'Enter Balance amount:5',
        'Enter Withdrawal amount:2',
        'Sum: 7  Difference: 3  Product: 10  Division: 2.5',
        '5 > 2: True   5 == 2: False   5 & 2: 0   5 | 2: 7',
        '5 << 1: 10  2 << 1: 4   5 >> 1: 2  2 >> 1: 1',
      ], 140, 560),
      outputImageName: 'q1_terminal.svg',
    }),
    makeQ(2, {
      description: 'Write a program to calculate the number of 250 ml bottles required to fill a given capacity.',
      sampleInput: 'Capacity of bottle to fill: 1250',
      expectedOutput: 'Number of 250ml bottle required: 5',
      programCode: 'capacity=int(input("Enter Capacity of bottle to fill:"))\nprint(" Number of 250ml bottle required:",capacity//250)',
      outputType: 'image',
      outputImageDataUrl: makeTerminalSvg(['Enter Capacity of bottle to fill:1250', ' Number of 250ml bottle required: 5']),
    }),
    makeQ(3, {
      description: `Write a program to read the age of a person, calculate the ticket price and display the ticket category based on the following rules:
• Age is below 12, ticket price = 50%, print "Child Ticket"
• Age is from 12 to 59, ticket price = 100%, print "Adult Ticket"
• Age is 60 and above, ticket price = 40%, print "Senior Citizen Ticket"`,
      programCode: `age=int(input("Enter Age:"))\nprice=int(input("Enter Ticket price:Rs."))\n\nif age<12:\n    price=price-(price*0.5)\n    print(" Ticket price = Rs.",price,"Category:Child Ticket")\nelif age>=12 and age<=59:\n    print(" Ticket price = Rs.",price,"Category:Adult Ticket")\nelif age>=60:\n    price=price-(price*0.4)\n    print("Ticket price = Rs.",price,"Category:Senior Citizen Ticket")\nelse:\n    print("Invalid input")`,
      outputType: 'image',
      outputImageDataUrl: makeTerminalSvg(['Enter Age:25', 'Enter Ticket price:Rs.300', ' Ticket price = Rs. 300 Category:Adult Ticket'], 90),
    }),
    makeQ(4, {
      description: 'A bank ATM dispenses cash only in ₹2000, ₹500, and ₹100 notes. Calculate minimum number of each note.',
      sampleInput: '3800',
      expectedOutput: '2000 notes: 1, 500 notes: 3, 100 notes: 3',
      programCode: `amt=int(input("Enter amount:"))\nc1=amt//2000\nc2=(amt%2000)//500\nc3=((amt%2000)%500)//100\nprint("2000 notes:",c1,"500 notes:",c2,"100 notes:",c3)`,
      outputText: 'Enter amount:3800\n2000 notes: 1 500 notes: 3 100 notes: 3',
    }),
    makeQ(5, {
      description: 'A smart home system stores device permissions in a single integer using bit flags: Lights=1, AC=2, Security Lock=4.',
      programCode: `code=int(input("Enter code:"))\nprint("Light Access:",(1&code)==1)\nprint("AC Access:",(2&code)==2)\nprint("Security Lock Access:",(4&code)==4)`,
      outputText: 'Enter code: 5\nLight Access: True\nAC Access: False\nSecurity Lock Access: True',
    }),
    makeQ(6, {
      description: 'Swap two integer readings A and B without using a third variable using XOR, then multiply A by 8 and divide B by 4.',
      sampleInput: 'A = 12, B = 20',
      expectedOutput: 'After Swap -> A: 20, B: 12 | After Shift -> A: 160, B: 3',
      programCode: `A=int(input("Enter A:"))\nB=int(input("Enter B:"))\nA=A^B; B=A^B; A=A^B\nprint("After swap: A=",A,"B=",B)\nprint("After shift: A=",A<<3,"B=",B>>2)`,
      outputText: 'Enter A:12\nEnter B:20\nAfter swap: A= 20 B= 12\nAfter shift: A= 160 B= 3',
    }),
    makeQ(7, {
      description: 'An electricity board charges ₹4/unit for first 100 units, ₹6/unit for next 100, and ₹8/unit above 200 with 10% surcharge above ₹1000.',
      sampleInput: '250',
      expectedOutput: 'Final Bill: ₹1540.0',
      programCode: `units=int(input("Enter Units:"))\nif units<=100:\n    total=units*4\nelif units<=200:\n    total=400+((units-100)*6)\nelse:\n    total=1000+((units-200)*8)\nif total>1000:\n    total+=total*0.1\nprint("Total Bill:",total)`,
      outputText: 'Enter Units:250\nTotal Bill: 1540.0',
    }),
  ]);

  // TEST 3: Very long program spanning multiple pages (90+ lines)
  const longLines = Array.from({ length: 92 }, (_, idx) =>
    `print("Line ${String(idx + 1).padStart(2, '0')}: Executing multi-page flow verification step ${idx + 1}")`,
  );
  const test3 = makeRecord('LONG MULTI PAGE CODE TEST', '03', [
    makeQ(1, {
      description: 'Design a long Python script with 92 lines to verify smooth multi-page code pagination with zero clipping and no orphaned Program heading.',
      programCode: longLines.join('\n'),
      outputText: 'Line 01 ... Line 92 executed successfully.',
    }),
  ]);

  // TEST 4: Question heading occurring right near the bottom of page 1
  const fillerCode = Array.from({ length: 35 }, (_, i) => `val_${i + 1} = ${i + 1} * 2`).join('\n');
  const test4 = makeRecord('HEADING NEAR PAGE BOTTOM TEST', '04', [
    makeQ(1, {
      description: 'Filler question designed to push Question-2 close to the bottom edge of Page 1.',
      programCode: fillerCode,
      outputText: 'Done filler',
    }),
    makeQ(2, {
      description: 'This Question-2 heading must NEVER strand orphaned at the bottom of Page 1 without its description.',
      programCode: 'print("Moved cleanly together!")',
      outputText: 'Moved cleanly together!',
    }),
  ]);

  // TEST 5: Output image occurring near the bottom of page 1
  const filler2 = Array.from({ length: 24 }, (_, i) => `step_${i + 1} = "${i + 1}"`).join('\n');
  const test5 = makeRecord('IMAGE NEAR PAGE BOTTOM TEST', '05', [
    makeQ(1, {
      description: 'Question whose large output screenshot lands right near the bottom of Page 1 so Output heading + image must move cleanly together to Page 2.',
      programCode: filler2,
      outputType: 'image',
      outputText: '',
      outputImageDataUrl: makeTerminalSvg(
        Array.from({ length: 14 }, (_, i) => `Output line ${i + 1}: verified image kept intact`),
        340,
        520,
      ),
      outputImageName: 'tall_output.svg',
    }),
  ]);

  // TEST 6: Final question almost fills last page (Result MUST still fit on that page, NO extra blank page!)
  const almostFillCode = Array.from({ length: 28 }, (_, i) => `row_${i + 1} = "fit check ${i + 1}"`).join('\n');
  const test6 = makeRecord('ALMOST FULL FINAL PAGE TEST', '06', [
    makeQ(1, {
      description: 'Final question fills ~80% of Page 1, leaving just enough room for Result to anchor cleanly at the bottom of Page 1 without adding Page 2.',
      programCode: almostFillCode,
      outputText: 'Almost filled page 1',
    }),
  ]);

  // TEST 7: Final question fills nearly 100% of page 1 (Result MUST move to Page 2 and sit at bottom of Page 2!)
  const fullFillCode = Array.from({ length: 38 }, (_, i) => `full_${i + 1} = "overflow check ${i + 1}"`).join('\n');
  const test7 = makeRecord('RESULT OVERFLOW TO FINAL PAGE', '07', [
    makeQ(1, {
      description: 'Final question fills nearly the entire Page 1 so insufficient room remains for Result. Result must move cleanly to Page 2 bottom.',
      programCode: fullFillCode,
      outputText: 'Line 1\nLine 2\nLine 3\nLine 4',
    }),
  ]);

  // TEST 8: Manual page breaks (startOnNewPage + pageBreakAfter divider)
  const test8 = makeRecord('MANUAL PAGE BREAKS TEST', '08', [
    makeQ(1, {
      description: 'First question stays on Page 1. A manual page break divider sits after Question-1.',
      layout: { pageBreakAfter: true },
    }),
    makeQ(2, {
      description: 'Second question MUST start at the top of Page 2 due to manual page break divider.',
    }),
    makeQ(3, {
      description: 'Third question MUST start at the top of Page 3 due to startOnNewPage toggle.',
      layout: { startOnNewPage: true },
    }),
  ]);

  return [
    { name: 'test1_short_2q', record: test1 },
    { name: 'test2_full_7q', record: test2 },
    { name: 'test3_long_code', record: test3 },
    { name: 'test4_heading_bottom', record: test4 },
    { name: 'test5_image_bottom', record: test5 },
    { name: 'test6_almost_full_page', record: test6 },
    { name: 'test7_result_new_final_page', record: test7 },
    { name: 'test8_manual_page_breaks', record: test8 },
  ];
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

async function main() {
  const srv = await startServer();
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    });

    const tests = buildTests();
    for (const tc of tests) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();

      // Seed localStorage directly so React boots with the exact test case
      await page.addInitScript((rec) => {
        localStorage.setItem('slrg_active_record_v1', JSON.stringify(rec));
      }, tc.record);

      await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
      await page.waitForTimeout(450);

      // Inspect preview pagination
      const previewInfo = await page.evaluate(() => {
        const sheets = Array.from(document.querySelectorAll('.doc-page'));
        return sheets.map((sheet, idx) => {
          const flow = sheet.querySelector('.doc-page-flow');
          const res = sheet.querySelector('.doc-page-result-anchor');
          const sheetRect = sheet.getBoundingClientRect();
          const resRect = res ? res.getBoundingClientRect() : null;
          const flowText = (flow?.textContent || '').replace(/\s+/g, ' ').trim();
          const hasResult = Boolean(res);
          const resultBottomRatio = resRect && sheetRect.height
            ? ((resRect.bottom - sheetRect.top) / sheetRect.height).toFixed(3)
            : null;
          const startsWith = flowText.slice(0, 65);
          const endsWith = flowText.slice(-55);
          return {
            page: idx + 1,
            hasResult,
            resultBottomRatio,
            flowLen: flowText.length,
            startsWith,
            endsWith,
          };
        });
      });

      // Download REAL PDF through the exact button flow
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 25000 }),
        page.getByRole('button', { name: 'Download PDF' }).click(),
      ]);
      const pdfPath = path.join(OUT_DIR, `${tc.name}.pdf`);
      await download.saveAs(pdfPath);
      const pdfDoc = await PDFDocument.load(fs.readFileSync(pdfPath));
      const pdfPageCount = pdfDoc.getPageCount();

      const previewPageCount = previewInfo.length;
      const resultPages = previewInfo.filter((p) => p.hasResult).map((p) => p.page);
      const match = pdfPageCount === previewPageCount;
      const resultOnlyOnLast =
        resultPages.length === 1 && resultPages[0] === pdfPageCount;
      const lastInfo = previewInfo[previewInfo.length - 1];

      console.log(
        `\n[${tc.name}] PDF=${pdfPageCount}p Preview=${previewPageCount}p Match=${match ? 'PASS' : 'FAIL'} ResultOnLastOnly=${resultOnlyOnLast ? 'PASS' : 'FAIL'} ResultBottom=${lastInfo?.resultBottomRatio ?? 'N/A'}`,
      );
      previewInfo.forEach((p) => {
        console.log(
          `  P${p.page}: len=${p.flowLen} hasResult=${p.hasResult} | "${p.startsWith}" ... "${p.endsWith}"`,
        );
      });

      await ctx.close();
    }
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
