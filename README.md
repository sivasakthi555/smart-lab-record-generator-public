# Smart Lab Record Generator

A distraction-free web application for generating weekly A4 college laboratory records matching the exact formatting of the master reference PDF (`PYLAB (7).pdf`).

## Key Features

- **Fixed Roll Number**: `2503717610421173` is permanently stored, locked in the form, enforced on imports/drafts, and placed automatically in the header of every experiment.
- **Exact Master PDF Layout**:
  - A4 portrait (`210mm × 297mm`) with uniform solid black rectangular outer border (`8.5mm` inset, `1.85pt` vector stroke) on every page.
  - Page 1 header table: 3 stacked rows (`Ex.no :`, `Date :`, `Roll.no :`) on the left (`33.5%`) and bold, uppercase, centered Experiment Title spanning all 3 rows on the right (`66.5%`).
  - Times New Roman academic body styling: bold underlined headings (`Aim :`, `Question-N :`, `Program :`, `Output :`, `Result :`), indented `Aim`, bold `Sample Input:` / `Expected Output:` labels, preserved code indentation and line breaks, left-aligned `Result`, natural pagination without splitting headings or images.
  - Supports both **Text Output** (rendered in dark terminal style matching the reference screenshots) and **Image / Screenshot Upload** (click, drag & drop, or paste from clipboard `Ctrl/Cmd+V`) with aspect ratio preserved.
- **Live A4 Paginated Preview**: Uses the exact same HTML/CSS template as the PDF renderer, showing page boundaries, page numbers (`Page X of Y`), and zoom/Fit controls.
- **Real Vector PDF Generation**: Uses Playwright + local Google Chrome/Chromium (`preferCSSPageSize: true`) with `pdf-lib` vector outer borders stamped on every page — genuine selectable text, embedded screenshots, zero screenshot-stitching.
- **Local Persistence**: Auto-saves active experiment to browser `localStorage`, supports saving/reopening/deleting drafts, and full JSON backup export/restore.

## Running Locally

```bash
cd smart-lab-record-generator
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Both the frontend and the `/api/generate-pdf` endpoint run automatically in dev mode.

For production mode:

```bash
npm run build
npm start
```

Open `http://127.0.0.1:4173`.

## Verification Script

```bash
npm run test:pdf
```

Generates a 4-page sample PDF into `test-output/sample-record.pdf` using the exact document template.
