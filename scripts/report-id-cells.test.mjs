#!/usr/bin/env node
// report-id-cells.test.mjs - the verifier's rows for the HTML report's ID cells and the section 4 caption.
//
//   node report-id-cells.test.mjs [--tmp <folder>] > <log> 2>&1
//
// Everything here is made up. The caption rows read the Markdown renderer; the ID-cell rows open the built page in a headless browser at 390
// and 1280 pixels. The browser needs the playwright package: found as `playwright`, or at the folder named by MYSBD_PLAYWRIGHT. Without it the
// browser rows fail closed (a missing browser is never a pass). The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const { markdownToHtml, htmlPage } = await import(pathToFileURL(path.join(here, 'build-report.mjs')).href);

const tmpArg = process.argv.indexOf('--tmp');
const tmpRoot = fs.mkdtempSync(path.join(tmpArg > 0 ? path.resolve(process.argv[tmpArg + 1]) : os.tmpdir(), 'mysbd-id-cells-'));

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}

const CAPTION = 'This diagram could not be drawn in the report, so its source is shown above as text.';
const captionAfterFence = (html, fenceText) => html.includes(`<pre><code>${fenceText}`) && new RegExp(`</pre>\\s*<p><em>${CAPTION.replace(/[.,]/g, '\\$&')}</em></p>`).test(html);

// ---- the caption shows for any fence directly under the section 4 heading ----------------------------------------------------
{
  const plain = '## 3. Data Classification\n\nSome text.\n\n## 4. Architecture\n\n```\nC-01 calls F-01\n```\n\n## 5. Architecture alignment\n\nDone.\n';
  const html = markdownToHtml(plain);
  ok(captionAfterFence(html, 'C-01 calls F-01'), 'a plain fence (no language) directly under the section 4 heading gets the caption');

  const mermaid = '## 4. Architecture\n\n```mermaid\nflowchart LR\n  A --> B\n```\n';
  ok(captionAfterFence(markdownToHtml(mermaid), 'flowchart LR'), 'a mermaid fence under section 4 still gets the caption');

  const withLang = '## 4. Architecture\n\n```text\nC-01 calls F-01\n```\n';
  ok(captionAfterFence(markdownToHtml(withLang), 'C-01 calls F-01'), 'a fence with another language under section 4 gets the caption');

  const elsewhere = '## 5. Architecture alignment\n\n```\nnot a diagram\n```\n';
  ok(!markdownToHtml(elsewhere).includes(CAPTION), 'a plain fence under a heading other than section 4 gets no caption');

  const textFirst = '## 4. Architecture\n\nA sentence first.\n\n```\nC-01 calls F-01\n```\n';
  // Ruled 2026-12-12: a fence anywhere inside section 4 gets the caption, after an intro line such as "Logical diagram (...)" too
  ok(markdownToHtml(textFirst).includes(CAPTION), 'a fence after an intro line inside section 4 gets the caption (the rule is "anywhere inside section 4")');
}

// ---- every ID cell of the six report tables holds its ID on one line, at 390 and at 1280 pixels --------------------------------
const longText = 'A longer description that has to wrap onto several lines in a narrow column';
function table(header, ids) {
  const cols = header.split('|').map((c) => c.trim());
  const sep = '|' + cols.map(() => ' --- ').join('|') + '|';
  const rows = ids.map((id) => '| ' + [id, ...cols.slice(1).map(() => longText)].join(' | ') + ' |');
  return [`| ${header} |`, sep, ...rows].join('\n');
}
const ids = ['C-01', 'C-02', 'C-03'];
const sixTables = [
  table('ID | Name | Role | Trust zone | Own data classification | Encryption at rest | Data location | Other attributes', ids),
  table('ID | From | To | Flow classification | Protocols | Encryption in transit | Authn and authz | Other attributes', ['F-01', 'F-02', 'F-03']),
  table('ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes', ['T-01', 'T-02', 'T-03']),
  table('ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes', ['AT-01', 'AT-02', 'AT-03']),
  table('ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference', ['D-01', 'D-02', 'D-03']),
  table('ID | Risk | Source | Residual risk (likelihood, impact, rating) | Why rated so | Who accepts', ['RR-01', 'RR-02', 'RR-03']),
];
const madeUp = ['# Secure by Design assessment: Made-up Locker', '', '## 4. Architecture', '', '```', 'C-01 calls F-01', '```', '',
  '### Component table', '', sixTables[0], '', '### Flows table', '', sixTables[1], '', '### Threat table', '', sixTables[2], '',
  '### AI threat table', '', sixTables[3], '', '### Deviation table', '', sixTables[4], '', '### Residual risk table', '', sixTables[5], ''].join('\n');
const pageHtml = htmlPage(madeUp, { branding: false });
const tableCount = (pageHtml.match(/<table>/g) || []).length;
ok(tableCount === 6, 'the made-up report holds the six report tables', String(tableCount));
// 6 header ID cells + 3 rows x 6 tables = 24 ID cells in the first column
const expectedIdCells = 6 + 3 * 6;

// the browser rows: the built page at 390 and 1280 pixels
const req = createRequire(import.meta.url);
let pw = null;
for (const t of [process.env.MYSBD_PLAYWRIGHT, 'playwright'].filter(Boolean)) { try { pw = req(t); break; } catch { /* next */ } }
ok(!!pw, 'playwright is found (set MYSBD_PLAYWRIGHT to its folder), a missing browser is never a pass');
if (pw) {
  const htmlPath = path.join(tmpRoot, 'made-up-report.html');
  fs.writeFileSync(htmlPath, pageHtml, 'utf8');
  const browser = await pw.chromium.launch();
  try {
    const pageAt = async (width) => {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      await page.goto(pathToFileURL(htmlPath).href);
      await page.waitForLoadState('load');
      return { page, close: () => context.close() };
    };
    // the first-column cells of the six tables, each with the number of text lines the browser draws for it
    const idLines = (page) => page.evaluate(() => [...document.querySelectorAll('table')].flatMap((t) => [...t.rows].map((r) => {
      const range = document.createRange();
      range.selectNodeContents(r.cells[0]);
      return { text: r.cells[0].textContent.trim(), lines: range.getClientRects().length };
    })));
    for (const width of [390, 1280]) {
      const { page, close } = await pageAt(width);
      try {
        const cells = await idLines(page);
        ok(cells.length === expectedIdCells, `${width} px, every ID cell of the six tables is counted`, `${cells.length} of ${expectedIdCells}`);
        const broken = cells.filter((c) => c.lines !== 1);
        ok(broken.length === 0, `${width} px, no ID cell breaks across a line`, `${broken.length} of ${cells.length} break: ${broken.slice(0, 5).map((c) => c.text).join(', ')}`);
        if (width === 390) {
          // the table still scrolls sideways when narrow: each wide table is wider than its own scroll wrapper
          const scrolls = await page.evaluate(() => [...document.querySelectorAll('main > div')].filter((d) => d.querySelector('table')).map((d) => d.scrollWidth > d.clientWidth));
          ok(scrolls.length === 6 && scrolls.every(Boolean), 'at 390 px each of the six tables still scrolls sideways inside its wrapper', scrolls.join(','));
        }
      } finally { await close(); }
    }
  } finally { await browser.close(); }
}

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
