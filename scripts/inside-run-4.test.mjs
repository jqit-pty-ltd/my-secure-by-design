#!/usr/bin/env node
// inside-run-4.test.mjs - the verifier's rows for the defects the third 0.3.5 inside run found: an ID inside any cell breaks at its
// hyphen, a slide holds one line alone, a column headed ID is wide, the deck loses the assessment's own words, a Word heading parts from its
// table, and a Word column splits a word.
//
//   node inside-run-4.test.mjs [--tmp <folder>] > <log> 2>&1
//
// Everything here is made up: the fixture is scripts/fixtures/inside-run-round3-assessment.md, a synthetic assessment. The browser rows open the
// built report at 390 and 1280 pixels; they need the playwright package (found as `playwright`, or at the folder named by MYSBD_PLAYWRIGHT),
// and without it they fail closed. The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const { htmlPage } = await import(pathToFileURL(path.join(here, 'build-report.mjs')).href);
const lib = await import(pathToFileURL(path.join(here, 'build-pptx.mjs')).href);
const docx = await import(pathToFileURL(path.join(here, 'build-docx.mjs')).href);
const docxCheck = await import(pathToFileURL(path.join(here, 'check-docx.mjs')).href);

const tmpArg = process.argv.indexOf('--tmp');
const tmpRoot = fs.mkdtempSync(path.join(tmpArg > 0 ? path.resolve(process.argv[tmpArg + 1]) : os.tmpdir(), 'mysbd-inside-run-4-'));

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}

const md = fs.readFileSync(path.join(here, 'fixtures', 'inside-run-round3-assessment.md'), 'utf8');
const plain = { branding: false };

// ---- 1. an ID token inside any cell never breaks at its hyphen (HTML report, 390 and 1280 pixels) ----------------------------------
const req = createRequire(import.meta.url);
let pw = null;
for (const t of [process.env.MYSBD_PLAYWRIGHT, 'playwright'].filter(Boolean)) { try { pw = req(t); break; } catch { /* next */ } }
ok(!!pw, 'playwright is found (set MYSBD_PLAYWRIGHT to its folder), a missing browser is never a pass');
if (pw) {
  const htmlPath = path.join(tmpRoot, 'round3-report.html');
  fs.writeFileSync(htmlPath, htmlPage(md, plain), 'utf8');
  const browser = await pw.chromium.launch();
  try {
    for (const width of [390, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      await page.goto(pathToFileURL(htmlPath).href);
      await page.waitForLoadState('load');
      // every ID-like token in a table cell, and whether the browser draws it on more than one line
      const measured = await page.evaluate(() => {
        const token = /[A-Za-z][A-Za-z.]*-?[A-Za-z]?\d+/g;
        const out = [];
        for (const cell of document.querySelectorAll('td, th')) {
          const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            for (const m of node.textContent.matchAll(token)) {
              const range = document.createRange();
              range.setStart(node, m.index);
              range.setEnd(node, m.index + m[0].length);
              out.push({ text: m[0], lines: range.getClientRects().length });
            }
          }
        }
        const cellText = [...document.querySelectorAll('td')].map((c) => c.textContent);
        return { out, copied: cellText.some((t) => t.includes('Internal (CL-2)')) };
      });
      const broken = measured.out.filter((t) => t.lines > 1);
      ok(measured.out.length >= 25, `${width} px, the made-up tables hold enough ID tokens to measure (a positive control)`, String(measured.out.length));
      ok(broken.length === 0, `${width} px, no ID token inside any cell breaks at its hyphen`, `${broken.length} of ${measured.out.length} break: ${[...new Set(broken.map((b) => b.text))].slice(0, 8).join(', ')}`);
      ok(measured.copied, `${width} px, the copy-as-text still gives the normal hyphen ("Internal (CL-2)")`);
      await context.close();
    }
  } finally { await browser.close(); }
}

// ---- 2. the deck: no one-line slide, the 800-53 line sits with its table, a column headed ID is narrow ---------------------------
const spec = lib.pptxSpec(md, plain);
const slides = spec.slides;
const oneLine = slides.filter((s) => (s.archetype === 'summary' && Array.isArray(s.lines) && s.lines.length === 1) || (s.archetype === 'decisions' && s.items.length === 1));
ok(oneLine.length === 0, 'no slide holds one line and nothing else', oneLine.map((s) => s.title).join(' | '));
const nistSlide = slides.find((s) => JSON.stringify(s).includes('NIST SP 800-53'));
ok(!!nistSlide && nistSlide.archetype !== 'summary', 'the NIST SP 800-53 line sits on the slide of its table, not alone', nistSlide ? nistSlide.archetype : 'not found');
ok(!slides.some((s) => s.archetype === 'decisions' && s.items.length === 1 && s.items[0].includes('Proposed outcome')), 'the Proposed outcome line is not a slide of its own');
const decisionSlide = slides.find((s) => s.archetype === 'decisions');
ok(!!decisionSlide && JSON.stringify(decisionSlide.items).includes('Proposed outcome'), 'the Proposed outcome line has its own place, or goes with the decisions', JSON.stringify(decisionSlide?.items));
const refSlide = slides.find((s) => /reference/i.test(s.title || ''));
ok(!refSlide || !JSON.stringify(refSlide).includes('Proposed outcome'), 'the Proposed outcome line is not folded onto the References slide');
const idColumns = slides.filter((s) => (s.archetype === 'comparison' || s.archetype === 'control-walk') && s.headers && s.headers.some((h) => /id$/i.test(h)));
for (const s of idColumns) {
  const k = s.headers.findIndex((h) => /id$/i.test(h));
  const width = s.table?.wrapWidthByColumn?.[k];
  ok(width !== undefined && width <= 1.2, `the column "${s.headers[k]}" is narrowed like a column headed ID`, String(width));
}
ok(idColumns.length >= 2, 'the made-up deck holds the columns headed ID (a positive control)', String(idColumns.length));

// ---- 3. deck fidelity: the assessment's own word, the residual risk text and source, the threat IDs and standard, no "-." ----------
const deckText = JSON.stringify(slides);
const alignSlide = slides.find((s) => JSON.stringify(s).includes('Zero trust access'));
ok(JSON.stringify(alignSlide ?? {}).includes('Partly'), 'the alignment slide carries the assessment\'s word "Partly" (never turned into "No")', alignSlide?.archetype);
ok(alignSlide?.archetype !== 'alignment-table', 'the alignment slide is not the yes-or-no table, which would print "No" for "Partly"');
const residual = slides.find((s) => s.archetype === 'status-grid');
ok(!!residual && JSON.stringify(residual).includes('A made-up residual spoofing risk') && JSON.stringify(residual).includes('T2'), 'the residual slide carries the risk text and the source from section 10');
const controls = slides.find((s) => s.archetype === 'control-walk' || (s.headers && s.headers.includes('Control ID')));
const controlsText = JSON.stringify(controls ?? {});
ok(controlsText.includes('T6') && controlsText.includes('AT-01'), 'the controls slide carries the threat IDs answered');
ok(controlsText.includes('NIST CSF 2.0'), 'the controls slide carries the standard name');
const metCells = (controls?.items ?? []).map((i) => String(i.met).trim());
ok(!deckText.includes('-.') && !metCells.some((m) => /^-\.?$/.test(m)), 'no slide shows a "-" or "-." for a blank owned field', metCells.join(' | '));
ok(deckText.includes('Not stated') || deckText.includes('not stated'), 'a blank owned field shows nothing or "Not stated"');

// ---- 4 and 5. Word: a label keeps with its wide table; no word splits; the 8-column landscape rule holds -----------------------
const bytes = docx.docxBytes(md, plain);
const zip = docxCheck.readZip(new Uint8Array(bytes));
ok(zip.ok && zip.entries, 'the made-up Word file is a readable zip', zip.problems.join('; '));
const xml = Buffer.from(zip.entries.get('word/document.xml')).toString('utf8');
const flowsLabel = xml.indexOf('Flows table:');
ok(flowsLabel > 0, 'the made-up Word file carries the "Flows table:" label (a positive control)');
if (flowsLabel > 0) {
  const start = xml.lastIndexOf('<w:p>', flowsLabel) >= 0 ? xml.lastIndexOf('<w:p>', flowsLabel) : xml.lastIndexOf('<w:p ', flowsLabel);
  const labelXml = xml.slice(start, xml.indexOf('</w:p>', flowsLabel) + 6);
  ok(labelXml.includes('<w:keepNext/>'), 'the "Flows table:" label keeps with its table (keep with next)');
  const tableAt = xml.indexOf('<w:tbl>', flowsLabel);
  const sectBetween = xml.slice(flowsLabel, tableAt).lastIndexOf('<w:pgSz w:w="11906"');
  ok(sectBetween < 0, 'no portrait section break sits between the "Flows table:" label and its wide table', String(sectBetween));
}
// every table's column widths against the longest word in each column at the table's font size (0.55 times the size per character)
const tables = [...xml.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>/g)].map((m) => m[1]);
let splitColumns = 0;
const splitDetail = [];
for (const t of tables) {
  const grid = [...t.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));
  const halfPts = Number((t.match(/<w:sz w:val="(\d+)"\/>/) || [, 21])[1]);
  const rows = [...t.matchAll(/<w:tr>([\s\S]*?)<\/w:tr>/g)].map((m) => [...m[1].matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map((c) => c[1]));
  grid.forEach((w, k) => {
    const words = rows.flatMap((r) => (r[k] ? [...r[k].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((x) => x[1]) : []))
      .join(' ').split(/\s+/).filter(Boolean);
    const longest = Math.max(0, ...words.map((x) => x.length));
    const need = longest * 0.55 * (halfPts / 2) * 20;
    if (w < need) { splitColumns++; splitDetail.push(`${longest} chars at ${halfPts / 2} pt in ${w} twips`); }
  });
}
ok(splitColumns === 0, 'every column of every Word table is at least as wide as its longest word at the font size', `${splitColumns} narrow: ${splitDetail.slice(0, 4).join('; ')}`);
const widths = tables.map((t) => [...t.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].reduce((a, m) => a + Number(m[1]), 0));
ok(widths.every((w) => w <= 14570), 'every Word table fits its text width (14,570 twips on a landscape page at most)', widths.join(','));
const smallest = Math.min(...tables.map((t) => Number((t.match(/<w:sz w:val="(\d+)"\/>/) || [, 21])[1]) / 2));
ok(smallest >= 7, 'no Word table goes below 7 pt', String(smallest));

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
