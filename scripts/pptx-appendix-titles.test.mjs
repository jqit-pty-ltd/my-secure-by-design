#!/usr/bin/env node
// pptx-appendix-titles.test.mjs - the verifier's rows for the appendix of the PowerPoint deck.
//
//   node pptx-appendix-titles.test.mjs > <log> 2>&1
//
// Everything here is made up: a small assessment with five deviation tables and three architecture slides in its appendix. The rows read the
// deck's slide list (pptxSpec) and the deck file the engine writes (pptxBytes) and need no browser. The last line is "N assertions, F failures";
// the exit code is 1 when F is not 0.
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

const COMPONENT = '| ID | Name | Role | Trust zone | Own data classification | Encryption at rest | Data location | Other attributes |';
const FLOW = '| ID | From | To | Flow classification | Protocols | Encryption in transit | Authn and authz | Other attributes |';
const DEVIATION = '| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |';
const sep = (n) => '|' + ' --- |'.repeat(n);
const deviationTable = (id) => [DEVIATION, sep(11), `| ${id} | A made-up deviation | Pattern P1 | New | A reason | Some effect | Logging | A plan | An action | Owner | RR-01 |`].join('\n');
const madeUp = [
  '# Secure by Design assessment: Made-up Locker', '',
  '## 4. Architecture', '',
  COMPONENT, sep(8), '| C-01 | Locker API | Serves requests | Zone A | Internal | Yes | Region 1 | none |', '',
  FLOW, sep(8), '| F-01 | C-01 | C-02 | Internal | HTTPS | Yes | Token | none |', '',
  '```', 'C-01 calls F-01', '```', '',
  '## 9. Deviations', '',
  deviationTable('D-01'), '', deviationTable('D-02'), '', deviationTable('D-03'), '', deviationTable('D-04'), '', deviationTable('D-05'), '',
].join('\n');

const spec = lib.pptxSpec(madeUp, { branding: false });
const titles = (archetype) => spec.slides.filter((s) => s.archetype === archetype).map((s) => s.title);
const exceptionTitles = spec.slides.filter((s) => /^Deviations/.test(s.title || '')).map((s) => s.title);
const archTitles = spec.slides.filter((s) => s.appendix && /^Architecture/.test(s.title || '')).map((s) => s.title);
ok(exceptionTitles.length === 5, 'the made-up deck has five deviation slides', String(exceptionTitles.length));
ok(archTitles.length === 3, 'the made-up deck has three architecture slides', String(archTitles.length));

// ---- a repeated appendix title is numbered, in order -------------------------------------------------------------------------
const want = (base, n) => Array.from({ length: n }, (_, k) => `${base} (${k + 1} of ${n})`);
ok(JSON.stringify(exceptionTitles) === JSON.stringify(want('Deviations', 5)), 'the five deviation slides read "Deviations (1 of 5)" to "Deviations (5 of 5)"', exceptionTitles.join(' | '));
ok(JSON.stringify(archTitles) === JSON.stringify(want('Architecture', 3)), 'the three architecture slides read "Architecture (1 of 3)" to "Architecture (3 of 3)"', archTitles.join(' | '));
const allAppendix = spec.slides.filter((s) => s.appendix).map((s) => s.title || '');
ok(!allAppendix.some((t) => t === 'Deviations' || t === 'Architecture'), 'no appendix slide keeps a bare repeated title', allAppendix.join(' | '));
{
  // the pair order: for each title, the page numbers come up in order, so (1 of n) is always before (2 of n)
  const bases = new Map();
  for (const t of allAppendix) {
    const m = t.match(/^(.*) \((\d+) of (\d+)\)$/);
    if (!m) continue;
    const list = bases.get(m[1]) ?? [];
    list.push(Number(m[2]));
    bases.set(m[1], list);
  }
  const inOrder = [...bases.values()].every((list) => list.every((k, i) => k === i + 1));
  ok(bases.size >= 2 && inOrder, 'for each repeated title, the page numbers run 1, 2, 3 in slide order', JSON.stringify([...bases.entries()]));
}

// ---- the closing slide (architect's ruling): it is the last slide of the deck, after the appendix ------------------------------------
{
  const engine = await lib.loadEngine();
  const bytes = await lib.pptxBytes(madeUp, { branding: false }, engine);
  const z = checker.readZip(Buffer.from(bytes));
  const names = [...z.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
  const texts = names.map((n) => [...z.get(n)().toString('utf8').matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' '));
  const closing = texts.findIndex((t) => /Thank you/.test(t));
  const appendixAt = texts.findIndex((t) => /Appendix/.test(t));
  ok(texts.length === spec.slides.length + 1, 'the deck holds the spec\'s slides and one closing slide', `${texts.length} slides, spec ${spec.slides.length}`);
  ok(closing === texts.length - 1, 'the closing slide is the last slide of the deck', `closing at ${closing} of ${texts.length}`);
  ok(appendixAt > 0 && appendixAt < closing, 'the appendix divider comes before the closing slide', `appendix ${appendixAt}, closing ${closing}`);
}

console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
