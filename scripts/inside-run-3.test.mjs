#!/usr/bin/env node
// inside-run-3.test.mjs - the verifier's rows for the defects the second inside run on the 0.3.5 candidate found (the second pass of round 2).
//
//   node inside-run-3.test.mjs > <log> 2>&1
//
// Everything here is made up: it reads the synthetic fixture fixtures/inside-run-round2-assessment.md, which holds no text of any real
// assessment. Each row reads the HTML report (markdownToHtml), the deck's slide list (pptxSpec) or the deck and Word files the engine writes
// (pptxBytes, docxBytes). No browser, no network, no store. The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const checker = await import(pathToFileURL(path.resolve(skillDir, '..', 'ppt', 'scripts', 'verify-pptx.mjs')).href);
const report = await import(pathToFileURL(path.join(here, 'build-report.mjs')).href);
const lib = await import(pathToFileURL(path.join(here, 'build-pptx.mjs')).href);

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}

const fixture = fs.readFileSync(path.join(here, 'fixtures', 'inside-run-round2-assessment.md'), 'utf8');
const CAPTION = 'This diagram could not be drawn in the report';

// the deck's text, slide by slide, read back from the file the engine writes
function slideTexts(bytes) {
  const z = checker.readZip(Buffer.from(bytes));
  const names = [...z.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
  return names.map((n) => [...z.get(n)().toString('utf8').matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' '));
}
// the width of each table column in the file, slide by slide (the grid of the first table on the slide)
function slideGrids(bytes) {
  const z = checker.readZip(Buffer.from(bytes));
  const names = [...z.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
  return names.map((n) => {
    const xml = z.get(n)().toString('utf8');
    const grid = xml.match(/<a:tblGrid>([\s\S]*?)<\/a:tblGrid>/);
    return grid ? [...grid[1].matchAll(/<a:gridCol w="(\d+)"/g)].map((g) => Number(g[1])) : null;
  });
}

// ---- 1. an ID in any column stays on one line -----------------------------------------------------------------------------------
{
  const html = report.markdownToHtml(fixture);
  // every cell whose whole text is an ID carries the no-wrap class, in any column; the ID-like headers too
  const cells = [...html.matchAll(/<(td|th)( class="id")?>([^<]*)<\/\1>/g)].map((m) => ({ tag: m[1], idClass: !!m[2], text: m[3] }));
  const idShaped = cells.filter((c) => /^[A-Za-z][A-Za-z.]*[- ]?[A-Za-z]?\d+$/.test(c.text) && c.tag === 'td');
  const unmarked = idShaped.filter((c) => !c.idClass);
  ok(idShaped.length >= 20, 'the fixture holds at least twenty ID-shaped body cells in its tables (a count of the fixture, not a pass)', String(idShaped.length));
  ok(unmarked.length === 0, 'every ID-shaped body cell of every table carries the no-wrap class, in any column', unmarked.map((c) => c.text).join(', '));
  const headers = cells.filter((c) => c.tag === 'th' && /^(id|control id|decision id|in or out)$/i.test(c.text));
  ok(headers.length >= 1 && headers.every((c) => c.idClass), 'the ID-like headers (ID, Control ID, Decision ID, In or out) do not wrap', headers.filter((c) => !c.idClass).map((c) => c.text).join(', '));
  ok(html.includes('<td class="id">F-03</td><td class="id">C-02</td><td class="id">C-05</td>'), 'the flows table\'s "To" cell holding C-05 is no-wrap (row F-03)');
  ok(html.includes('<td class="id">RR-02</td><td>A made-up risk two</td><td class="id">D-02</td>'), 'the residual risk "Source" cell holding D-02 is no-wrap (row RR-02)');
  ok(html.includes('<td class="id">PR.AA-01</td>'), 'the control ID cell PR.AA-01 is no-wrap');
  // round 3: the ID tokens in the cell each stay on one line (a span), but the cell itself is ordinary (no class: it is not an ID-shaped cell)
  ok(html.includes('<td><span class="id-tok">T2</span>, <span class="id-tok">D-01</span></td>'), 'a Source cell that names two IDs is not an ID-shaped cell: it keeps the ordinary cell, and each ID in it stays on one line (a control of the rule)');
  ok(html.includes('<td>Made-up deviation one</td>'), 'an ordinary text cell keeps the ordinary cell');
  ok(report.markdownToHtml(fixture).includes('<div><table>'), 'every table keeps its own horizontal scroll wrapper, so a wide table still scrolls');
}

// ---- 2. the section 4 caption for any unrendered fence inside section 4 ---------------------------------------------------------
{
  const html = report.markdownToHtml(fixture);
  // section 4 runs from its heading to the next level-2 heading
  const start = html.indexOf('<h2>4. Architecture</h2>');
  const next = html.indexOf('<h2>', start + 1);
  const section4 = html.slice(start, next < 0 ? html.length : next);
  const captions = section4.split(CAPTION).length - 1;
  ok(section4.includes('<pre><code>'), 'the fixture\'s section 4 holds two plain fences', String(section4.split('<pre><code>').length - 1));
  ok(captions === 2, 'the caption shows for BOTH plain fences of section 4: the one after the "Logical diagram" line and the second one later in the section', String(captions));
  const plainOutside = report.markdownToHtml('## 5. Other\n\n```\nplain block\n```\n');
  ok(!plainOutside.includes(CAPTION), 'a plain fence outside section 4 still carries no caption');
  const mermaid = report.markdownToHtml('## 5. Other\n\n```mermaid\ngraph TD; A-->B\n```\n');
  ok(mermaid.includes(CAPTION), 'a mermaid fence outside section 4 keeps its caption');
  const afterLine = report.markdownToHtml('## 4. Architecture\n\nA line before the fence.\n\n```\nplain block\n```\n');
  ok(afterLine.includes(CAPTION), 'a fence after a caption line inside section 4 gets the caption');
}

// ---- 3. the deviation slides: the heading sits with its table; the ID column is a narrow share of the width -----------------------
const DEVIATION_HEADERS = ['ID', 'Summary', 'Departs from', 'New or existing', 'Reason', 'Implications', 'Compensating controls', 'Mitigation plan', 'Actions', 'Owner', 'Exception or risk reference'];
const spec = lib.pptxSpec(fixture, { branding: false });
{
  const dev = spec.slides.filter((s) => (s.headers ?? []).includes('Exception or risk reference'));
  ok(dev.length === 2, 'the fixture makes two deviation slides, one per deviation table', String(dev.length));
  ok(dev.every((s) => JSON.stringify(s.headers) === JSON.stringify(DEVIATION_HEADERS)), 'each deviation slide keeps section 9\'s eleven headings, in order');
  ok(dev.every((s) => typeof s.leadLine === 'string' && s.leadLine.endsWith(':')), 'each deviation slide carries its own lead-in heading on the same slide as its table', dev.map((s) => String(s.leadLine)).join(' | '));
  const withLead = dev.map((s) => s.leadLine).join(' | ');
  ok(withLead.includes('Architecture debt:') && withLead.includes('Security standard deviations:'), 'the lead-ins are the fixture\'s own: "Architecture debt:" and "Security standard deviations:"', withLead);
  const built = await lib.pptxBytes(fixture, { branding: false }, await lib.loadEngine());
  const texts = slideTexts(built);
  const grids = slideGrids(built);
  const devIdx = texts.map((t, i) => (t.includes('Exception or risk reference') ? i : -1)).filter((i) => i >= 0);
  ok(devIdx.length === 2, 'the deck file holds the two deviation table slides', String(devIdx.length));
  for (const i of devIdx) {
    const g = grids[i] ?? [];
    const share = g.length ? g[0] / g.reduce((a, b) => a + b, 0) : 1;
    ok(share < 0.12, `the ID column is a narrow share of the slide width (measured ${(share * 100).toFixed(1)} per cent, limit 12 per cent)`, String(share));
  }
  const leadOnTable = devIdx.every((i) => /Architecture debt:|Security standard deviations:/.test(texts[i]));
  ok(leadOnTable, 'the deviation heading is on the same slide as its table in the deck file');
  // the deviation slide that holds D-03 (the residual slide now names D-03 as a source too, so the table's own heading is the mark)
  const d03 = texts.findIndex((t) => t.includes('D-03') && t.includes('Exception or risk reference'));
  ok(d03 >= 0 && texts[d03].includes('Security standard deviations:'), 'the "Security standard deviations:" heading sits on the slide that holds D-03, not the one before it', String(d03));
}

// ---- 4. no one-line slide: no slide whose only content is one line of text and no table or figure ---------------------------------
{
  const oneLine = spec.slides.filter((s) => (s.archetype === 'summary') && Array.isArray(s.lines) && s.lines.length === 1);
  ok(oneLine.length === 0, 'no summary slide holds one line of text alone (the count of such slides in the fixture is zero)', oneLine.map((s) => s.title).join(' | '));
  ok(spec.slides.length > 10, 'the fixture deck keeps its slides (a count of slides, not a pass)', String(spec.slides.length));
}

// ---- 5. Word: a table of eleven columns sits on a landscape section, so no word is split across lines (read from the XML) --------
{
  const docx = await import(pathToFileURL(path.join(here, 'build-docx.mjs')).href);
  const xml = checker.readZip(Buffer.from(docx.docxBytes(fixture, { branding: false }))).get('word/document.xml')().toString('utf8');
  const tables = [...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)].map((m) => ({ start: m.index, end: m.index + m[0].length, grid: [...m[0].matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((g) => Number(g[1])) }));
  const wide = tables.find((t) => t.grid.length === 11);
  ok(!!wide, 'the Word file holds the eleven-column deviation table', tables.map((t) => t.grid.length).join(','));
  if (wide) {
    // the section that holds the table: its start is the portrait section break just before the table, and its end is the landscape break after it
    const sectEnd = xml.indexOf('</w:sectPr>', wide.end);
    const sectOfTable = xml.slice(wide.end, sectEnd);
    ok(sectOfTable.includes('w:orient="landscape"') && sectOfTable.includes('<w:pgSz w:w="16838" w:h="11906"'), 'the section that holds the eleven-column table is landscape (its section break is after the table)', sectOfTable.slice(0, 120));
    const before = xml.lastIndexOf('<w:sectPr>', wide.start);
    ok(before >= 0 && !xml.slice(before, wide.start).includes('landscape'), 'the section before the table is portrait, so only the wide table turns', String(before));
    const sum = wide.grid.reduce((a, b) => a + b, 0);
    ok(sum === 14570, 'the eleven columns fill the landscape text width exactly (14570 twentieths of a point)', String(sum));
    ok(Math.min(...wide.grid) >= 760, 'no column of the wide table is narrower than about 1.3 centimetres', wide.grid.join(','));
  }
  ok(tables.every((t) => t.grid.reduce((a, b) => a + b, 0) === (t.grid.length >= 8 ? 14570 : 9638)), 'every table fills its text width: 9638 in portrait, 14570 on a landscape section (eight or more columns)', tables.map((t) => t.grid.length).join(','));
}

console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
