#!/usr/bin/env node
// inside-run-5.test.mjs - the verifier's rows for the round 4 open items: the controls slide carries the standard name and the control
// IDs; no slide holds a heading or a one-line text alone; an ID token in a Word cell or bullet never breaks at its hyphen (a non-breaking hyphen
// in the display text); a section heading keeps with its first table and the landscape break sits before it; an ID token outside a table never
// wraps in the HTML report; and the 7-column controls table keeps every column as wide as its longest word.
//
//   node inside-run-5.test.mjs [--tmp <folder>] > <log> 2>&1
//
// Everything here is made up: the fixture is scripts/fixtures/inside-run-round4-assessment.md, a synthetic assessment. The browser rows open
// the built report at 390 and 1280 pixels; they need the playwright package (found as `playwright`, or at the folder named by
// MYSBD_PLAYWRIGHT), and without it they fail closed. The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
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
const tmpRoot = fs.mkdtempSync(path.join(tmpArg > 0 ? path.resolve(process.argv[tmpArg + 1]) : os.tmpdir(), 'mysbd-inside-run-5-'));

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}

const md = fs.readFileSync(path.join(here, 'fixtures', 'inside-run-round4-assessment.md'), 'utf8');
const plain = { branding: false };
const NB = '‑';
// an ID token as the product writes it: letters, an optional hyphen, digits (CL-2, D-04, PR.DS-01, T2)
// (the hyphen may be the normal one or the non-breaking one, so a token written either way is still counted)
const ID_TOKEN = /(?<![A-Za-z0-9.])[A-Za-z][A-Za-z.]*[-‑]?[A-Za-z]?\d+(?![A-Za-z0-9])/g;

// ---- 1, 2 and 3. the deck: the controls slide, no heading or one-line slide, the group heading with its table -------------------------
const spec = lib.pptxSpec(md, plain);
const slides = spec.slides;
// the controls table: a control-walk slide, or (when a line leads into it, such as the NIST line) the comparison slide with its own columns
const controls = slides.find((s) => s.archetype === 'control-walk' || (s.headers && s.headers[0] === 'Control ID'));
const isWalk = controls?.archetype === 'control-walk';
const ctlRows = isWalk ? controls.items.map((i) => i.item) : (controls?.rows ?? []).map((r) => `${r[0]} ${r[1]}`);
const stdCol = isWalk ? -1 : (controls?.headers ?? []).findIndex((h) => h.startsWith('Standard'));
const stdTexts = isWalk ? controls.items.map((i) => i.met) : (controls?.rows ?? []).map((r) => r[stdCol]);
ok(ctlRows.length === 3, 'the controls table of the made-up fixture is on one slide (a positive control)', String(ctlRows.length));
ok(ctlRows.every((x) => /^[A-Z]{2}\.[A-Z]{2}-\d{2} /.test(x)), '1: each control names its control ID (the DE.AE style) beside its name', ctlRows.join(' | '));
ok(stdTexts.every((t) => /NIST SP 800-53 Rev\. 5/.test(t ?? '')), '1: each control carries its standard name (the "Standard referred to (its name)" column)', stdTexts.join(' | '));
const oneLine = slides.filter((s) => s.archetype === 'summary' && Array.isArray(s.lines) && s.lines.length === 1);
ok(oneLine.length === 0, '2: no text slide holds one line and nothing else (a heading or a one-liner alone)', oneLine.map((s) => s.title).join(' | '));
const headingAlone = slides.find((s) => s.archetype === 'summary' && /^(Architecture debt|Architecture pattern deviations|Security standard deviations)$/.test((s.lines ?? []).map((l) => (typeof l === 'string' ? l : l.text)).join(' ')));
ok(!headingAlone, '2: no slide holds only a group heading with no colon');
const debtSlide = slides.find((s) => JSON.stringify(s).includes('Architecture debt'));
ok(!!debtSlide && JSON.stringify(debtSlide).includes('D-01'), '2: the group heading "Architecture debt" sits on the slide of its own table', debtSlide ? debtSlide.archetype : 'not found');
const nistSlide = slides.find((s) => JSON.stringify(s).includes('NIST SP 800-53 Rev. 5 control families'));
ok(!!nistSlide && (nistSlide.archetype === 'control-walk' || nistSlide.headers?.[0] === 'Control ID'), '2: the NIST SP 800-53 line sits with its controls table, not alone', nistSlide ? nistSlide.archetype : 'not found');
const refSlide = slides.find((s) => /^References/.test(s.title || ''));
ok(!!refSlide && !JSON.stringify(refSlide).includes('Proposed outcome'), '2: the Proposed outcome line is never folded onto the References slide', refSlide ? JSON.stringify(refSlide).slice(0, 120) : 'not found');
const outcomeSlide = slides.find((s) => JSON.stringify(s).includes('Proposed outcome: Partly compliant, with deviations D-01 and D-04.'));
ok(!!outcomeSlide && outcomeSlide.archetype !== 'summary' || (!!outcomeSlide && (outcomeSlide.lines ?? []).length > 1), '2: the Proposed outcome line shares its slide with other words (never alone)', outcomeSlide ? outcomeSlide.archetype : 'not found');

// ---- 3. Word: every ID token in a cell or a bullet is written with a non-breaking hyphen; the copied text reads a normal hyphen -----------
const bytes = docx.docxBytes(md, plain);
const zip = docxCheck.readZip(new Uint8Array(bytes));
ok(zip.ok && zip.entries, 'the made-up Word file is a readable zip', zip.problems.join('; '));
const xml = Buffer.from(zip.entries.get('word/document.xml')).toString('utf8');
const runs = [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));
const idTokens = runs.flatMap((t) => [...t.matchAll(ID_TOKEN)].map((m) => m[0]));
const plainHyphenIds = idTokens.filter((t) => t.includes('-'));
ok(idTokens.length >= 20, '3: the made-up Word file holds enough ID tokens to measure (a positive control)', String(idTokens.length));
ok(runs.join('\n').includes(`C${NB}01`) || runs.join('\n').includes(`D${NB}04`), '3: an ID token is written with a non-breaking hyphen in the display text (a positive control)');
ok(plainHyphenIds.length === 0, '3: no ID token in a cell or a bullet keeps a plain hyphen (it would break in Word)', `${plainHyphenIds.length} plain: ${[...new Set(plainHyphenIds)].slice(0, 6).join(', ')}`);
const copied = runs.join('').split(NB).join('-');
ok(copied.includes('Internal (CL-2)') && copied.includes('D-04') && copied.includes('UC-03'), '3: the copied text maps the non-breaking hyphen back to a normal one ("Internal (CL-2)", "D-04", "UC-03")');
const checked = docxCheck.checkDocx(new Uint8Array(bytes), { expect: 'plain' });
ok(checked.ok, '3: the Word checker still passes the made-up file', checked.problems.join('; '));

// ---- 4. Word: a section heading keeps with its first table and the landscape break sits before the heading -------------------------
// the last match is the section heading itself (the contents list above it holds the same words as a list item)
const dev = xml.lastIndexOf('>9. Deviations<');
ok(dev > 0, '4: the made-up Word file carries the "9. Deviations" heading (a positive control)');
if (dev > 0) {
  const headStart = xml.lastIndexOf('<w:p>', dev) >= 0 ? xml.lastIndexOf('<w:p>', dev) : xml.lastIndexOf('<w:p ', dev);
  const headXml = xml.slice(headStart, xml.indexOf('</w:p>', dev) + 6);
  ok(headXml.includes('<w:keepNext/>'), '4: the "9. Deviations" heading keeps with its table (keep with next)');
  const archTitle = xml.indexOf('>Architecture debt<', dev);
  const debtStart = xml.lastIndexOf('<w:p>', archTitle);
  ok(xml.slice(debtStart, archTitle).includes('<w:keepNext/>'), '4: the "Architecture debt" heading keeps with its table (keep with next)');
  const portraitEnd = xml.lastIndexOf('<w:pgSz w:w="11906"', dev);
  const between = xml.slice(portraitEnd, headStart);
  ok(portraitEnd > 0 && !/<w:t[ >]/.test(between), '4: the landscape section break sits before the "9. Deviations" heading (no text between the break and the heading)', `text between: ${between.match(/<w:t[^>]*>[^<]*/g)?.join(' | ') ?? 'none'}`);
}

// ---- 6. Word: the 7-column controls table keeps every column as wide as its longest word, at a bold 0.62 em per character -------------
const tables = [...xml.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>/g)].map((m) => m[1]);
const controlsTable = tables.find((t) => t.includes('Threat IDs answered'));
ok(!!controlsTable, '6: the made-up Word file holds the 7-column controls table (a positive control)');
if (controlsTable) {
  const grid = [...controlsTable.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));
  ok(grid.length === 7, '6: the controls table has seven columns (a positive control)', String(grid.length));
  const halfPts = Number((controlsTable.match(/<w:sz w:val="(\d+)"\/>/) || [, 21])[1]);
  const rows = [...controlsTable.matchAll(/<w:tr>([\s\S]*?)<\/w:tr>/g)].map((m) => [...m[1].matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map((c) => c[1]));
  const narrow = [];
  grid.forEach((w, k) => {
    const cellWords = rows.flatMap((r) => (r[k] ? [...r[k].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((x) => x[1]) : [])).join(' ').split(/\s+/).filter(Boolean);
    const longest = Math.max(0, ...cellWords.map((x) => x.length));
    // a bold header word at 0.62 em per character (Word's own bold render), plus the two cell margins of 100 twips each
    const need = longest * 0.62 * (halfPts / 2) * 20 + 200;
    if (w < need) narrow.push(`${cellWords.find((x) => x.length === longest)} ${w} < ${Math.round(need)}`);
  });
  ok(narrow.length === 0, '6: every column of the 7-column controls table is as wide as its longest word (or the table is landscape)', narrow.join('; '));
}

// ---- 5. HTML: an ID token in a bullet or prose outside a table never wraps at 390 or 1280 pixels ----------------------------------------
const pageHtml = htmlPage(md, { branding: false });
const req = createRequire(import.meta.url);
let pw = null;
for (const t of [process.env.MYSBD_PLAYWRIGHT, 'playwright'].filter(Boolean)) { try { pw = req(t); break; } catch { /* next */ } }
ok(!!pw, 'playwright is found (set MYSBD_PLAYWRIGHT to its folder), a missing browser is never a pass');
// the bullets: the text of each list item, with its inner tags left in (an ID is wrapped in its span)
const outsideTable = /<li>(?:[^<]|<[^>]+>)*?D-04/.test(pageHtml) && /<li>(?:[^<]|<[^>]+>)*?UC-03/.test(pageHtml);
ok(outsideTable, '5: the made-up report holds ID tokens in bullets and prose (a positive control)');
ok(pageHtml.includes('<span class="id-tok">D-04</span>') && pageHtml.includes('<span class="id-tok">UC-03</span>'),'5: an ID token in a bullet is wrapped in the no-break span, the same as a cell (structural check)');
if (pw) {
  const htmlPath = path.join(tmpRoot, 'round4-report.html');
  fs.writeFileSync(htmlPath, pageHtml, 'utf8');
  const browser = await pw.chromium.launch();
  try {
    for (const width of [390, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      await page.goto(pathToFileURL(htmlPath).href);
      await page.waitForLoadState('load');
      const measured = await page.evaluate(() => {
        const out = [];
        const walker = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.parentElement.closest('table')) continue;
          for (const m of node.textContent.matchAll(/(?<![A-Za-z0-9.])[A-Za-z][A-Za-z.]*-?[A-Za-z]?\d+(?![A-Za-z0-9])/g)) {
            const range = document.createRange();
            range.setStart(node, m.index);
            range.setEnd(node, m.index + m[0].length);
            out.push({ text: m[0], lines: range.getClientRects().length });
          }
        }
        return { out, copied: document.body.textContent.includes('D-04') && document.body.textContent.includes('UC-03') };
      });
      const broken = measured.out.filter((t) => t.lines > 1);
      ok(measured.out.length >= 3, `5: ${width} px, the bullets and prose hold enough ID tokens to measure (a positive control)`, String(measured.out.length));
      ok(broken.length === 0, `5: ${width} px, no ID token in a bullet or prose breaks at its hyphen`, `${broken.length} of ${measured.out.length} break: ${[...new Set(broken.map((b) => b.text))].join(', ')}`);
      ok(measured.copied, `5: ${width} px, the copy-as-text keeps the normal hyphen ("D-04", "UC-03")`);
      await context.close();
    }
  } finally { await browser.close(); }
}

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
