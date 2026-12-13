#!/usr/bin/env node
// inside-run-2.test.mjs - the verifier's rows for the defects the second 0.3.4 inside run found in the PowerPoint deck.
//
//   node inside-run-2.test.mjs > <log> 2>&1
//
// Everything here is made up. Each row reads the deck's slide list (pptxSpec) or the deck file the engine writes (pptxBytes). No browser, no
// network, no store. The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const checker = await import(pathToFileURL(path.resolve(skillDir, '..', 'ppt', 'scripts', 'verify-pptx.mjs')).href);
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
const formatText = fs.readFileSync(path.join(skillDir, 'references', 'mysbd-format.md'), 'utf8');

// the deck's text, slide by slide, read back from the file the engine writes
function slideTexts(bytes) {
  const z = checker.readZip(Buffer.from(bytes));
  const names = [...z.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
  return names.map((n) => [...z.get(n)().toString('utf8').matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' '));
}

// a made-up assessment in the two forms the format sheet gives, and the wording the second inside run's design used for the classification
const madeUp = (classLine) => [
  '# Secure by Design assessment: Made-up Locker', '',
  '## 0. Summary', '',
  '- Proposed outcome: Compliant.', '',
  '## 1. Solution overview', '',
  '- Purpose: a made-up locker notifier.',
  '- Status: draft for review. Date: 2026-12-12.', '',
  '## 3. Data classification', '',
  `- ${classLine}`, '',
].join('\n');
const forms = [
  ['the format sheet form (of its data)', 'Classification of the solution and of its data: Internal (CL-2), as stated in the design header.'],
  ['the form the second inside run used (of the design)', 'Classification of the solution and of the design: Internal (CL-2), as stated in the design header.'],
];

// ---- the classification and the date come from the format's real wording --------------------------------------------------------
{
  // the two forms the format sheet gives are in the sheet itself, so the reader and the sheet cannot drift apart
  ok(/Status: <status>\. Date: <yyyy-mm-dd>\./.test(formatText), 'the format sheet gives the status and date line form (Status: <status>. Date: <yyyy-mm-dd>.)');
  ok(/Classification of the solution and of its data: <level>, as stated in the inputs\./.test(formatText), 'the format sheet gives the classification line form (Classification of the solution and of its data: <level>)');
  const sheetDate = 'Status: draft for review. Date: 2026-12-12.';
  const sheetClass = 'Classification of the solution and of its data: Internal, as stated in the inputs.';
  const sheetSpec = lib.pptxSpec(['# Secure by Design assessment: Made-up Locker', '', '## 1. Solution overview', '', `- ${sheetDate}`, '', '## 3. Data classification', '', `- ${sheetClass}`, ''].join('\n'), { branding: false });
  ok(sheetSpec.slides[0].run === '2026-12-12', 'the cover date is read from the format sheet\'s own status line form', String(sheetSpec.slides[0].run));
  ok(sheetSpec.meta.classification === 'Internal', 'the marking is read from the format sheet\'s own classification line form', sheetSpec.meta.classification);
  for (const [label, line] of forms) {
    const spec = lib.pptxSpec(madeUp(line), { branding: false });
    ok(spec.meta.classification === 'Internal', `the marking is Internal for ${label}`, spec.meta.classification);
    ok(spec.slides.every((s) => s.classification === undefined || s.classification === 'Internal'), `no slide says "not stated" for ${label}`);
    ok(spec.slides[0].run === '2026-12-12', `the cover carries the date 2026-12-12 for ${label}`, JSON.stringify(spec.slides[0].run));
  }
  const engine = await lib.loadEngine();
  const bytes = await lib.pptxBytes(madeUp(forms[0][1]), { branding: false }, engine);
  const texts = slideTexts(bytes);
  ok(texts.length > 2 && texts.every((t) => t.toUpperCase().includes('INTERNAL')), 'the marking Internal is on every slide of the deck', texts.filter((t) => !t.toUpperCase().includes('INTERNAL')).length + ' slides without it');
  ok(!texts.some((t) => /NOT STATED/.test(t.toUpperCase())), 'no slide of the deck reads "classification not stated"');
  ok(texts.some((t) => t.includes('2026-12-12')), 'the cover date is on the cover of the deck');
}

// ---- the deviation slides keep section 9's own headings ----------------------------------------------------------------------
const DEVIATION_HEADERS = ['ID', 'Summary', 'Departs from', 'New or existing', 'Reason', 'Implications', 'Compensating controls', 'Mitigation plan', 'Actions', 'Owner', 'Exception or risk reference'];
const deviationRow = (id) => `| ${id} | A made-up deviation | Pattern P1 | New | A reason | Some effect | Logging | A plan | An action | Owner | RR-01 |`;
{
  const sep = '|' + ' --- |'.repeat(11);
  const md = ['# Secure by Design assessment: Made-up Locker', '', '## 9. Deviations', '', `| ${DEVIATION_HEADERS.join(' | ')} |`, sep, deviationRow('D-01'), deviationRow('D-02'), ''].join('\n');
  const spec = lib.pptxSpec(md, { branding: false });
  const dev = spec.slides.filter((s) => /^Deviations/.test(s.title || ''));
  ok(dev.reduce((n, s) => n + (s.rows ?? []).length, 0) === 2, 'the made-up deviation table keeps its two rows on its slides', String(dev.reduce((n, s) => n + (s.rows ?? []).length, 0)));
  ok(dev.every((s) => s.archetype === 'comparison'), 'each deviation slide is a comparison slide with the table\'s own headings, not the exceptions layout', dev.map((s) => s.archetype).join(','));
  ok(dev.every((s) => JSON.stringify(s.headers) === JSON.stringify(DEVIATION_HEADERS)), 'each deviation slide carries section 9\'s eleven headings, in its order', JSON.stringify(dev[0]?.headers));
  const riskAt = DEVIATION_HEADERS.indexOf('Exception or risk reference');
  ok(dev.every((s) => (s.rows ?? []).every((r) => r[riskAt] === 'RR-01')), 'the risk reference of each deviation sits under "Exception or risk reference"');
  ok(!JSON.stringify(spec.slides).includes('not stated in the table'), '"not stated in the table" appears nowhere, because section 9 states no expiry column to be empty');
}

// ---- no orphan line, no one-line slide -----------------------------------------------------------------------------------------
{
  const code = Array.from({ length: 12 }, (_, i) => `C-${String(i + 1).padStart(2, '0')} calls F-01`);
  const md = ['# Secure by Design assessment: Made-up Locker', '', '## 4. Architecture', '', '```', ...code, '```', '', 'Component table:', '',
    `| ${['ID', 'Name', 'Role', 'Trust zone', 'Own data classification', 'Encryption at rest', 'Data location', 'Other attributes'].join(' | ')} |`,
    '|' + ' --- |'.repeat(8), '| C-01 | Locker API | Serves requests | Zone A | Internal | Yes | Region 1 | none |', ''].join('\n');
  const spec = lib.pptxSpec(md, { branding: false });
  const text = spec.slides.filter((s) => s.archetype === 'summary' && s.appendix);
  const lineCounts = text.map((s) => s.lines.length);
  ok(text.length >= 2 && lineCounts.every((n) => n >= 2), 'no text slide of the diagram holds one line alone', JSON.stringify(lineCounts));
  ok(!spec.slides.some((s) => s.archetype === 'summary' && JSON.stringify(s.lines).includes('Component table:')), 'the "Component table:" lead-in is not a slide of its own');
  const table = spec.slides.find((s) => s.archetype === 'comparison' && s.headers && s.headers[0] === 'ID' && s.headers.includes('Trust zone'));
  ok(!!table && table.leadLine === 'Component table:', 'the lead-in sits on the component table\'s own slide', String(table?.leadLine));
  ok(spec.slides.every((s) => s.archetype === 'cover' || s.archetype === 'divider' || s.archetype === 'decisions' || (s.lines ? s.lines.length > 0 : true)), 'no text slide is empty');
}

// ---- a residual risk that section 10 names by threat ID is shown on the threat slide ------------------------------------------
{
  const threatHead = '| ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes |';
  const threatRow = (id) => `| ${id} | A made-up risk | STRIDE-T Tampering | TS-A1 Individual outsider | C-01 over F-01 | Moderate, High, Moderate | PR.DS Data Security | - | none |`;
  const md = ['# Secure by Design assessment: Made-up Locker', '', '## 6. Threat model - standard', '', threatHead, '|' + ' --- |'.repeat(9), threatRow('T1'), threatRow('T2'), '',
    '## 10. Residual risks', '', '| ID | Risk | Source | Residual risk (likelihood, impact, rating) | Why rated so | Who accepts |', '|' + ' --- |'.repeat(6),
    '| R1 | A made-up residual risk | T1, D1 | Low, High, Moderate | A reason | Owner |', ''].join('\n');
  const spec = lib.pptxSpec(md, { branding: false });
  const model = spec.slides.find((s) => s.archetype === 'threat-model');
  ok(!!model && model.threats.length === 2, 'the made-up threat model makes one threat slide with two threats', String(model?.threats?.length));
  const first = model?.threats?.[0];
  ok(first && first.residual.rating === 'Moderate', 'the threat named "T1, D1" in section 10 shows its residual risk, Moderate', JSON.stringify(first?.residual));
  ok(model?.threats?.[1]?.residual.rating === 'not stated', 'a threat that section 10 does not name keeps "not stated"', JSON.stringify(model?.threats?.[1]?.residual));
}

// ---- items 3, 5 to 8 on the made-up shapes fixture (fixtures/inside-run-shapes-assessment.md: made-up content only, no real name) ------
{
  const shapes = fs.readFileSync(path.join(here, 'fixtures', 'inside-run-shapes-assessment.md'), 'utf8');
  const spec = lib.pptxSpec(shapes, { branding: false });
  ok(spec.slides[0].run === '2026-12-12' && spec.meta.classification === 'Internal', 'the cover carries 2026-12-12 and every slide the marking Internal', `${spec.slides[0].run} ${spec.meta.classification}`);
  const dev = spec.slides.filter((s) => /^Deviations/.test(s.title || ''));
  ok(JSON.stringify(dev.map((s) => s.title)) === JSON.stringify(['Deviations (1 of 3)', 'Deviations (2 of 3)', 'Deviations (3 of 3)']), 'the three deviation slides (one per group table) are numbered (1 of 3) to (3 of 3), in order', dev.map((s) => s.title).join(' | '));
  ok(dev.every((s) => JSON.stringify(s.headers) === JSON.stringify(DEVIATION_HEADERS)), 'each deviation slide carries section 9\'s own eleven headings', JSON.stringify(dev[0]?.headers));
  const riskAt = DEVIATION_HEADERS.indexOf('Exception or risk reference');
  ok(dev.flatMap((s) => (s.rows ?? []).map((r) => r[riskAt])).join(',') === 'RR-01,RR-02,RR-03,RR-04,RR-05', 'the five risk references sit under "Exception or risk reference"');
  const arch = spec.slides.filter((s) => s.appendix && /^Architecture/.test(s.title || ''));
  ok(arch.length >= 2 && arch.every((s, i) => s.title === `Architecture (${i + 1} of ${arch.length})`), 'the architecture slides are numbered in order', arch.map((s) => s.title).join(' | '));
  const textSlides = spec.slides.filter((s) => s.archetype === 'summary' && s.appendix);
  ok(textSlides.every((s) => s.lines.length >= 2), 'no appendix text slide holds one line alone', JSON.stringify(textSlides.map((s) => s.lines.length)));
  const model = spec.slides.find((s) => s.archetype === 'threat-model');
  const rating = Object.fromEntries((model?.threats ?? []).map((t) => [t.threat, t.residual.rating]));
  // the three threats name their residual through the Source cells of section 10: T2 through "T2, D1", T8 through "T8, D3", R-01 through "R-01, D2"
  ok(model && model.threats.length === 3 && model.threats.every((t) => t.residual.rating !== 'not stated'), 'every threat that section 10 names shows its residual risk', JSON.stringify(rating));
  ok(model && model.threats[0].residual.rating === 'Moderate' && model.threats[1].residual.rating === 'Low' && model.threats[2].residual.rating === 'Moderate', 'T2 Moderate, T8 Low, R-01 Moderate, as section 10 states', JSON.stringify(rating));
}

// ---- the Word tables do not have equal columns; an 11-column table gets proportional widths (read from the XML) ---------------
{
  const docx = await import(pathToFileURL(path.join(here, 'build-docx.mjs')).href);
  const shapesText = fs.readFileSync(path.join(here, 'fixtures', 'inside-run-shapes-assessment.md'), 'utf8');
  const z = checker.readZip(Buffer.from(docx.docxBytes(shapesText, { branding: false })));
  const xml = z.get('word/document.xml')().toString('utf8');
  const grids = [...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)].map((m) => [...m[0].matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((g) => Number(g[1])));
  const wide = grids.find((g) => g.length === 11);
  ok(!!wide, 'the Word file holds the eleven-column deviation table', String(grids.map((g) => g.length).join(',')));
  if (wide) {
    ok(new Set(wide).size > 1, 'the eleven columns are not all the same width (no equal 1.5 centimetre columns)', wide.join(','));
    ok(wide[0] < 9638 / 11, 'the short ID column is narrower than an equal share (9638 / 11), so the text columns get the room', wide.join(','));
    ok(Math.min(...wide) >= 600, 'no column is narrower than about 1.1 centimetres', wide.join(','));
  }
  // Ruled 2026-12-12: each table fills the text width of ITS OWN section, 9638 in a portrait section and 14570 in a landscape one. A table of
  // eight or more columns sits on a landscape section, and a narrower table on a portrait one. Each wrong pairing is reported.
  const sectionProblems = (text) => {
    const problems = [];
    for (const m of text.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)) {
      const cols = [...m[0].matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((g) => Number(g[1]));
      const start = text.indexOf('<w:sectPr>', m.index + m[0].length);
      const sect = text.slice(start, text.indexOf('</w:sectPr>', start));
      const page = sect.match(/<w:pgSz w:w="(\d+)" w:h="\d+"( w:orient="landscape")?\/>/);
      const margin = sect.match(/<w:pgMar w:top="\d+" w:right="(\d+)" w:bottom="\d+" w:left="(\d+)"/);
      const landscape = !!(page && page[2]);
      const textW = page && margin ? Number(page[1]) - Number(margin[1]) - Number(margin[2]) : 0;
      const sum = cols.reduce((a, b) => a + b, 0);
      if (sum !== textW) problems.push(`${cols.length} columns total ${sum} in a section of text width ${textW}`);
      if ((cols.length >= 8) !== landscape) problems.push(`${cols.length} columns in a ${landscape ? 'landscape' : 'portrait'} section`);
    }
    return problems;
  };
  const problems = sectionProblems(xml);
  ok(grids.length > 0 && problems.length === 0, 'every table fills the text width of its own section: 9638 in portrait, 14570 in landscape, and eight or more columns sit on landscape', problems.join('; '));
  // the checker must bite: a wide table moved to portrait, and a narrow table moved to landscape, are each reported
  const wideInPortrait = xml.replaceAll(' w:orient="landscape"', '').replaceAll('<w:pgSz w:w="16838" w:h="11906"/>', '<w:pgSz w:w="11906" w:h="16838"/>');
  ok(sectionProblems(wideInPortrait).length > 0, 'a wrong pairing fails: the wide tables in a portrait section are reported', sectionProblems(wideInPortrait).slice(0, 2).join('; '));
  const narrowInLandscape = xml.replaceAll('<w:pgSz w:w="11906" w:h="16838"/>', '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>');
  ok(sectionProblems(narrowInLandscape).length > 0, 'a wrong pairing fails: the narrow tables in a landscape section are reported', sectionProblems(narrowInLandscape).slice(0, 2).join('; '));
}

console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
