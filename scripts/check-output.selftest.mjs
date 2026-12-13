#!/usr/bin/env node
// check-output.selftest.mjs - the verifier's own cases for the mysbd skill.
//
//   node check-output.selftest.mjs [--tmp <folder>] > <log> 2>&1
//
// Everything here is made up: the designs, the libraries and the outputs live under ../cases, and the mutated
// outputs are built in a temp folder (--tmp, else the system temp folder). No network, no real design, no store.
// The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { riskMatrix, SECTIONS } from './check-core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const checker = path.join(here, 'check-output.mjs');
const casesDir = path.join(skillDir, 'cases');
const packsDir = path.join(skillDir, 'packs');

const tmpArg = process.argv.indexOf('--tmp');
const tmpRoot = fs.mkdtempSync(path.join(tmpArg > 0 ? path.resolve(process.argv[tmpArg + 1]) : os.tmpdir(), 'mysbd-selftest-'));

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}

function run(args) {
  const r = spawnSync(process.execPath, [checker, ...args], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  return { code: r.status, out, codes: [...out.matchAll(/^REFUSED (\S+)/gm)].map((m) => m[1]) };
}
function read(p) { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } }
let tmpN = 0;
function fresh() { const d = path.join(tmpRoot, 'c' + (++tmpN)); fs.mkdirSync(d, { recursive: true }); return d; }

const base = read(path.join(casesDir, 'ok-design-only', 'output.md'));
const baseDesign = path.join(casesDir, 'ok-design-only', 'design.md');

// check one output text; opts: ai, latest, design (path or null), libs (dir), file (output file name)
function check(text, opts = {}) {
  const d = fresh();
  const outFile = path.join(d, opts.file || 'output.md');
  if (typeof text === 'string') fs.writeFileSync(outFile, text); else fs.writeFileSync(outFile, text);
  const args = ['check', '--output', outFile, '--packs', opts.packs || packsDir];
  if (opts.design !== null) args.push('--design', opts.design || baseDesign);
  if (opts.libs) args.push('--libs', opts.libs);
  if (opts.ai) args.push('--ai');
  if (opts.latest) args.push('--latest');
  return run(args);
}
function expectPass(label, res) {
  ok(res.code === 0 && /^verdict: pass$/m.test(res.out) && res.codes.length === 0, `${label}: passes`, `exit ${res.code} ${res.out.trim().split('\n').slice(-3).join(' | ')}`);
}
function expectRefuse(label, res, ...codes) {
  ok(res.code === 1 && /^verdict: refuse$/m.test(res.out), `${label}: refused with exit 1`, `exit ${res.code} ${res.out.trim().split('\n').slice(-3).join(' | ')}`);
  for (const c of codes) ok(res.codes.includes(c), `${label}: names ${c}`, `got ${res.codes.join(',') || 'none'}`);
}
function expectError(label, res) {
  ok(res.code === 2 && /^verdict: error$/m.test(res.out), `${label}: exit 2, the check did not run`, `exit ${res.code} ${res.out.trim().split('\n').slice(-3).join(' | ')}`);
}
function mutate(label, from, to, ...codes) {
  ok(base.includes(from), `${label}: the base text holds the part to change`);
  expectRefuse(label, check(base.replace(from, to)), ...codes);
}

// ---- 0. the checker exists and says what it is ---------------------------------------------------------------
ok(fs.existsSync(checker), 'check-output.mjs exists');

// ---- 1. the skill file: front matter, body, rules (item 1, 13) -----------------------------------------------
{
  const skill = read(path.join(skillDir, 'SKILL.md'));
  const supplied = read(path.join(casesDir, 'skill-text.supplied.md'));
  const m = skill.match(/^---\n([\s\S]*?)\n---\n\n([\s\S]*)$/);
  const bm = m && m[2].match(/^<!-- fixed-text-begin -->\n([\s\S]*)<!-- fixed-text-end -->\n\n(## Run end\n[\s\S]*)$/);
  ok(!!bm, 'the body is the marked fixed block followed by the Run end section');
  ok(!!m, 'SKILL.md has front matter then a blank line then the body');
  if (m) {
    const keys = m[1].split('\n').filter((l) => /^[A-Za-z-]+:/.test(l)).map((l) => l.split(':')[0]);
    ok(JSON.stringify(keys) === JSON.stringify(['name', 'description', 'scope', 'version']), 'the front matter holds only name, description, scope and version ', keys.join(','));
    ok(/^name: mysbd$/m.test(m[1]), 'the skill name is mysbd');
    ok(/^scope: internal$/m.test(m[1]), 'the scope is internal (an inner-ring skill, as it was declared before its second mode moved in)');
    ok(path.basename(skillDir) === 'mysbd', 'the folder name equals the skill name');
    ok(!!bm && bm[1] === supplied, 'the fixed block between its markers equals the supplied text byte for byte');
    ok(!!bm && /closing line/.test(bm[2]) && /no learning: <reason>/.test(bm[2]) && /Do not write it anywhere yourself/.test(bm[2]), 'the Run end section says the learning is proposed in chat as the closing line and never written by the run');
    ok(m[1].split('\n').find((l) => l.startsWith('description:')).length <= 1100, 'the description is a single short line');
    const body = bm ? bm[1] : '';
    const rules = body.slice(body.indexOf('RULES\n'), body.indexOf('\nFORMAT'));
    const ruleLines = rules.split('\n').filter((l) => l.startsWith('- '));
    ok(ruleLines[1] === "- Store nothing. Do not save, remember or reuse anything from the supplied documents after this run. Write only the assessment, to the place the user names. Never write into this skill's own folder.", 'the second rule is the store-nothing rule, word for word (decision 610)');
    ok(ruleLines[ruleLines.length - 1] === "- Do not browse the internet by default. Only when the mode is invoked with -latest, and browsing is available, check for a newer edition of an industry standard or a current public threat report, and cite its source and date. Never put any content of the user's documents into a search.", 'the last rule is the browse rule, word for word (decision 590)');
    ok(!/sddraft|secure-by-design/.test(body), 'the body carries no retired skill name');
    ok(!/[–—]/.test(skill), 'SKILL.md carries no en or em dash');
  }
}

// ---- 2. packs: source, edition and date as the file's own first lines; no restricted standard (items 3, 6) -----
{
  const files = fs.readdirSync(packsDir).filter((f) => f !== 'NOTICE.md');
  const want = ['threats-stride.md', 'threats-llm-top10-2025.md', 'actors-nist-800-30.md', 'controls-nist-csf-2.md', 'standards-nist-800-53-families.md', 'risk-scales-and-matrix.md', 'classification-levels.md'];
  for (const w of want) ok(files.includes(w), `pack present: ${w}`);
  for (const f of files) {
    const lines = read(path.join(packsDir, f)).split('\n');
    ok(/^Source: .+/.test(lines[0]) && /^Edition: .+/.test(lines[1]) && /^Date: .+/.test(lines[2]), `${f}: source, edition and date are the first three lines`);
  }
  ok(fs.existsSync(path.join(packsDir, 'NOTICE.md')), 'the licence notice file is in the packs');
  const r = run(['check-packs', '--packs', packsDir]);
  ok(r.code === 0 && /^verdict: pass$/m.test(r.out), 'check-packs passes the shipped packs', r.out.trim().split('\n').slice(-2).join(' | '));
  // a pack without all three is refused
  const d = fresh();
  fs.cpSync(packsDir, d, { recursive: true });
  const p = path.join(d, 'actors-nist-800-30.md');
  fs.writeFileSync(p, read(p).replace(/^Edition: .*\n/m, ''));
  expectRefuse('a pack with no edition line', run(['check-packs', '--packs', d]), 'PACK-HEADER');
  const d2 = fresh();
  fs.cpSync(packsDir, d2, { recursive: true });
  const p2 = path.join(d2, 'controls-nist-csf-2.md');
  fs.writeFileSync(p2, read(p2) + '\n| ISO-27001-A5 | ISO 27001 Annex A control text | Govern |\n');
  expectRefuse('a pack that ships a restricted standard', run(['check-packs', '--packs', d2]), 'PACK-RESTRICTED');
  expectError('check-packs on a folder that is not there', run(['check-packs', '--packs', path.join(tmpRoot, 'nope')]));
}

// ---- 3. the inputs: a design is required (item 2) ---------------------------------------------------------------
expectPass('only a design (the base case)', check(base));
expectRefuse('no design given', check(base, { design: null }), 'NO-DESIGN');
expectRefuse('a design path that is not there', check(base, { design: path.join(tmpRoot, 'missing-design.md') }), 'NO-DESIGN');
{
  const d = fresh();
  const empty = path.join(d, 'design.md');
  fs.writeFileSync(empty, '   \n');
  expectRefuse('an empty design', check(base, { design: empty }), 'NO-DESIGN');
}

// ---- 4. the cases folder: each case on disk meets its own expectation ------------------------------------------
{
  for (const name of fs.readdirSync(casesDir)) {
    const dir = path.join(casesDir, name);
    if (!fs.statSync(dir).isDirectory()) continue;
    if (name === 'modes') continue; // the made-up cases of the two modes: their own rows run in section 18 and in the page selftest
    const exp = JSON.parse(read(path.join(dir, 'expect.json')));
    const res = check(read(path.join(dir, 'output.md')), {
      design: path.join(dir, 'design.md'),
      libs: fs.existsSync(path.join(dir, 'libs')) ? path.join(dir, 'libs') : undefined,
      ai: exp.flags.includes('-AI'),
      latest: exp.flags.includes('-latest'),
    });
    if (exp.verdict === 'pass') expectPass(`case ${name}`, res); else expectRefuse(`case ${name}`, res, ...exp.codes);
  }
}

// ---- 5. the honesty rules (item 4) -----------------------------------------------------------------------------
mutate('references line missing for a library', '- Threat actors: NIST SP 800-30 Rev. 1, Rev. 1, 2012-09\n', '', 'REF-LINE-MISSING');
mutate('a fallback library not named', 'NIST SP 800-30 Rev. 1, Rev. 1, 2012-09', 'an industry standard', 'REF-NOT-NAMED');
mutate('a fallback named without its edition', 'NIST Cybersecurity Framework 2.0, 2024-02-26', 'NIST Cybersecurity Framework, 2024-02-26', 'REF-NOT-NAMED');
mutate('a fallback with no date', 'NIST Cybersecurity Framework 2.0, 2024-02-26', 'NIST Cybersecurity Framework 2.0', 'REF-DATE-MISSING');
mutate('a fallback control with no standard name', '| NIST SP 800-53 Rev. 5 AU |', '| AU |', 'STANDARD-NOT-NAMED');
mutate('the residual-risk assumption is not stated', ' Assumption: a residual risk of Low or below is acceptable.', '', 'RISK-ASSUMPTION-MISSING');
mutate('a special mark on a fallback control', '| DE.CM | Continuous Monitoring |', '| DE.CM | Continuous Monitoring [FALLBACK] |', 'MARK');
expectPass('no special title and no mark (the plain base)', check(base));

// ---- 6. nothing invented (item 7) ------------------------------------------------------------------------------
mutate('an invented threat', '| STRIDE-S Spoofing |', '| STRIDE-Z Mind reading |', 'THREAT-UNKNOWN');
mutate('an invented actor', '| TS-A1 Individual outsider | C-04 to C-01 over F-01 | High', '| TS-A9 Alien | C-04 to C-01 over F-01 | High', 'ACTOR-UNKNOWN');
mutate('an invented control in the threat table', '| PR.AA Identity Management, Authentication, and Access Control |', '| PR.XX Magic shield |', 'CONTROL-UNKNOWN');
mutate('a control in the threat table that the controls table lacks', '| DE.CM Continuous Monitoring |', '| ID.AM Asset Management |', 'CONTROL-NOT-IN-TABLE');
mutate('an invented control in the controls table', '| DE.CM | Continuous Monitoring |', '| DE.ZZ | Continuous Monitoring |', 'CONTROL-UNKNOWN');

// ---- 6b. threat-row IDs: a letter prefix, an optional hyphen and digits; no ID repeats in a table ------------------------
mutate('a threat ID that reads undefined', '| R-01 | A caller pretends', '| undefined | A caller pretends', 'THREAT-ID-SHAPE');
mutate('a threat ID repeated in the same table', '| R-02 | A delivery event', '| R-01 | A delivery event', 'THREAT-ID-REPEAT');

// ---- 7. the layout and the columns -----------------------------------------------------------------------------
mutate('a wrong title', '# Secure by Design assessment: Parcel Locker Notifier', '# Assessment of Parcel Locker Notifier', 'TITLE');
mutate('a section missing', '\n## 11. Assurance\n', '\n', 'SECTION-MISSING');
mutate('a threat table column renamed', '| Notes |', '| Remarks |', 'THREAT-COLUMNS');
mutate('a controls table column renamed', '| Comments |', '| Remarks |', 'CONTROL-COLUMNS');
mutate('the risk rating does not follow the matrix', '| High, High, High |', '| High, High, Low |', 'RISK-RATING-WRONG');
mutate('a likelihood that is not a level', '| High, High, High |', '| Often, High, High |', 'RISK-RATING-WRONG');
{
  // swap the first and last threat rows: not ordered by inherent risk
  const lines = base.split('\n');
  const rows = lines.map((l, i) => [l, i]).filter(([l]) => /^\| R-0\d /.test(l)).map(([, i]) => i);
  const sw = lines.slice();
  [sw[rows[0]], sw[rows[3]]] = [sw[rows[3]], sw[rows[0]]];
  expectRefuse('the threat table not ordered by inherent risk', check(sw.join('\n')), 'ORDER-INHERENT');
  const crow = lines.map((l, i) => [l, i]).filter(([l]) => /^\| (DE|PR)\.[A-Z]{2} \|/.test(l)).map(([, i]) => i);
  const sc = lines.slice();
  [sc[crow[0]], sc[crow[2]]] = [sc[crow[2]], sc[crow[0]]];
  expectRefuse('the controls table not sorted by control ID', check(sc.join('\n')), 'CONTROLS-UNSORTED');
}
mutate('a field a person owns is filled', '| NIST SP 800-53 Rev. 5 AU | | |', '| NIST SP 800-53 Rev. 5 AU | Implemented | |', 'OWNED-FIELD-FILLED');
mutate('an em dash in the text', '- Date: 2026-12-02', '- Date: 2026-12-02 — draft', 'DASH');
mutate('an en dash in the text', '- Date: 2026-12-02', '- Date: 2026-12-02 – draft', 'DASH');

// ---- 8. output is Markdown only (item 8) -----------------------------------------------------------------------
expectRefuse('a Word file as the output', check(Buffer.concat([Buffer.from('PK\u0003\u0004'), Buffer.from(base)]), { file: 'output.docx' }), 'NOT-MARKDOWN');
expectRefuse('a PDF as the output', check(Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from(base)]), { file: 'output.pdf' }), 'NOT-MARKDOWN');
expectRefuse('binary content in a .md file', check(Buffer.concat([Buffer.from(base), Buffer.from([0, 1, 2, 0])])), 'NOT-MARKDOWN');
expectRefuse('an empty output', check(''), 'EMPTY-OUTPUT');
expectError('an output path that is not there', run(['check', '--output', path.join(tmpRoot, 'nope.md'), '--design', baseDesign, '--packs', packsDir]));

// ---- 9. the AI flag (item 2 of the text) -----------------------------------------------------------------------
{
  const ai = read(path.join(casesDir, 'ok-ai', 'output.md'));
  const aiDesign = path.join(casesDir, 'ok-ai', 'design.md');
  expectPass('the AI case with -AI', check(ai, { design: aiDesign, ai: true }));
  expectRefuse('-AI given and the output has no AI threat', check(base, { ai: true }), 'AI-MISSING');
  expectRefuse('-AI given and the AI references line is missing', check(ai.replace(/^- AI threat model:.*\n/m, ''), { design: aiDesign, ai: true }), 'REF-LINE-MISSING');
  expectRefuse('-AI given and the AI threat is not from the AI library', check(ai.replace('LLM01 Prompt Injection', 'LLM77 Telepathy'), { design: aiDesign, ai: true }), 'THREAT-UNKNOWN');
}

// ---- 10. -latest and the browse rule (item 5) -------------------------------------------------------------------
{
  const claim = base.replace('- Related documents: none.\n', '- Checked the latest edition online: NIST CSF 2.1 is published.\n- Related documents: none.\n');
  expectRefuse('a browse claimed without -latest', check(claim), 'BROWSE-WITHOUT-LATEST');
  const newer = base.replace('- Related documents: none.\n', '- A newer edition of NIST CSF is available.\n- Related documents: none.\n');
  expectRefuse('a newer edition cited without -latest', check(newer), 'BROWSE-WITHOUT-LATEST');
  expectRefuse('a newer edition cited with -latest but no source and date', check(newer, { latest: true }), 'LATEST-NO-SOURCE');
  const good = base.replace('- Related documents: none.\n', '- A newer edition of NIST CSF is available (source: https://www.nist.gov/cyberframework, 2026-11-01).\n- Related documents: none.\n');
  expectPass('a newer edition cited with -latest, a source and a date', check(good, { latest: true }));
  expectPass('-latest given and nothing newer to say', check(base, { latest: true }));
}

// ---- 11. user libraries: unreadable is a failure (item 7) ---------------------------------------------------------
{
  const dir = path.join(casesDir, 'ok-user-libs');
  const out = read(path.join(dir, 'output.md'));
  expectPass('user libraries with fallbacks for the rest', check(out, { design: path.join(dir, 'design.md'), libs: path.join(dir, 'libs') }));
  expectRefuse('a user library cited under a fallback reference line', check(out.replace("the user's own document controls.md", 'NIST Cybersecurity Framework 2.0, 2024-02-26'), { design: path.join(dir, 'design.md'), libs: path.join(dir, 'libs') }), 'REF-NOT-NAMED');
  expectRefuse('a threat that is in the fallback but the user has their own library', check(out.replace('FW-T01 Forged courier event', 'STRIDE-S Spoofing'), { design: path.join(dir, 'design.md'), libs: path.join(dir, 'libs') }), 'THREAT-UNKNOWN');
  const d = fresh();
  fs.cpSync(path.join(dir, 'libs'), d, { recursive: true });
  fs.writeFileSync(path.join(d, 'threats.md'), '');
  expectError('an empty user library', check(out, { design: path.join(dir, 'design.md'), libs: d }));
  expectError('a libs folder that is not there', check(out, { design: path.join(dir, 'design.md'), libs: path.join(tmpRoot, 'no-libs') }));
  expectError('packs that are not there', check(base, { packs: path.join(tmpRoot, 'no-packs') }));
}

// ---- 12. the skill's folder is never written by a run (item 15) ------------------------------------------------
{
  const copy = fresh();
  fs.cpSync(skillDir, copy, { recursive: true });
  const man = path.join(fresh(), 'manifest.json');
  const m = run(['manifest', '--folder', copy, '--out', man]);
  ok(m.code === 0 && fs.existsSync(man), 'a manifest is written for a copy of the skill folder', m.out);
  expectPass('a run that leaves no change', run(['verify-folder', '--folder', copy, '--manifest', man]));
  fs.writeFileSync(path.join(copy, 'run-left-this.txt'), 'x');
  expectRefuse('a run that leaves one new file', run(['verify-folder', '--folder', copy, '--manifest', man]), 'FOLDER-NEW');
  fs.rmSync(path.join(copy, 'run-left-this.txt'));
  fs.appendFileSync(path.join(copy, 'SKILL.md'), '\nremembered\n');
  expectRefuse('a run that changes one file', run(['verify-folder', '--folder', copy, '--manifest', man]), 'FOLDER-CHANGED');
  fs.cpSync(path.join(skillDir, 'SKILL.md'), path.join(copy, 'SKILL.md'));
  fs.rmSync(path.join(copy, 'README.md'), { force: true });
  fs.writeFileSync(path.join(copy, 'README.md'), 'x'); fs.rmSync(path.join(copy, 'README.md'));
  expectRefuse('a run that removes one file', run(['verify-folder', '--folder', copy, '--manifest', man]), 'FOLDER-MISSING');
  expectError('a folder that cannot be read', run(['verify-folder', '--folder', path.join(tmpRoot, 'not-a-folder'), '--manifest', man]));
  expectError('a manifest that cannot be read', run(['verify-folder', '--folder', copy, '--manifest', path.join(tmpRoot, 'no-manifest.json')]));
}

// ---- 13. a learning is a rule about method, never a fact about a design (item 14) --------------------------------
{
  const d = fresh();
  const doc = path.join(d, 'design.md');
  fs.copyFileSync(baseDesign, doc);
  const doc2 = path.join(d, 'extra.md');
  fs.writeFileSync(doc2, 'Internal ticket FWX-4471 and host 10.20.30.40 belong to Maple Orchard Co and its sponsor Marguerite.\n');
  const learn = (text) => { const f = path.join(fresh(), 'learning.md'); fs.writeFileSync(f, text); return run(['check-learning', '--learning', f, '--docs', doc, doc2]); };
  expectPass('a general-words learning with a made-up example', learn('When a design lists an interface to an external party, ask whether that party signs its events. Example (made up): a bakery app that receives orders from an ordering partner.\n'));
  expectRefuse('a learning that shares six words in a row', learn('Note for next time: the Notifier web service receives a delivery event from the courier system and creates codes.\n'), 'COPY-6WORD');
  expectRefuse('a learning that holds a name found in a document', learn('Ask early whether the sponsor Marguerite has approved the interface list.\n'), 'NAME');
  expectRefuse('a learning that holds a made-up company name', learn('Maple systems often skip event signing, so ask.\n'), 'NAME');
  expectRefuse('a learning that holds an id found in a document', learn('Check ticket FWX-4471 before reading the interface list.\n'), 'ID');
  expectRefuse('a learning that holds an address found in a document', learn('The host 10.20.30.40 should be asked about first.\n'), 'ID');
  expectError('a learning file that is not there', run(['check-learning', '--learning', path.join(tmpRoot, 'none.md'), '--docs', doc]));
  expectError('no document to compare with', run(['check-learning', '--learning', path.join(d, 'design.md')]));
}

// ---- 14. LEARNINGS.md: the Standard's row shape (item 12) ------------------------------------------------------------
{
  const lf = path.join(skillDir, 'LEARNINGS.md');
  ok(fs.existsSync(lf), 'LEARNINGS.md is in the skill folder');
  const r = run(['check-learnings-file', '--file', lf]);
  // the declassification scan refuses any text in LEARNINGS.md, so the shipped file is empty. An empty file has no row to read, and the checker refuses it as ROW-NONE, the honest answer
  ok(fs.statSync(lf).size === 0 && r.code !== 0 && /ROW-NONE/.test(r.out), 'the shipped LEARNINGS.md is empty (the scan refuses any text in it), so the row check finds no row and refuses ROW-NONE', r.out.trim().split('\n').slice(-2).join(' | '));
  const row = '## L1 - 2026-12-02 - a made-up learning\n**Symptom:** s\n**Root cause:** r\n**Smallest fix:** f\n**Eval case:** e\n';
  const lfile = (t) => { const f = path.join(fresh(), 'LEARNINGS.md'); fs.writeFileSync(f, t); return run(['check-learnings-file', '--file', f]); };
  expectPass('a row with the four parts', lfile('# l\n\n' + row));
  expectRefuse('a row missing its eval case', lfile('# l\n\n' + row.replace('**Eval case:** e\n', '')), 'ROW-PART-MISSING');
  expectRefuse('a row missing its root cause', lfile('# l\n\n' + row.replace('**Root cause:** r\n', '')), 'ROW-PART-MISSING');
  const d = fresh();
  const doc = path.join(d, 'design.md');
  fs.copyFileSync(baseDesign, doc);
  const f = path.join(fresh(), 'LEARNINGS.md');
  fs.writeFileSync(f, '# l\n\n' + row.replace('**Symptom:** s', '**Symptom:** The Notifier web service receives a delivery event from the courier system and creates a one-time code'));
  expectRefuse('a row that carries a line of a made-up user document', run(['check-learnings-file', '--file', f, '--docs', doc]), 'COPY-6WORD');
  expectError('a learnings file that is not there', run(['check-learnings-file', '--file', path.join(tmpRoot, 'none.md')]));
}

// ---- 15. every case is made up, and the folder is scanned (item 16) ----------------------------------------------------
{
  const terms = path.join(fresh(), 'terms.txt');
  fs.writeFileSync(terms, '# made-up terms for the selftest\nHalvorsen Fabrication\n');
  const scan = (files) => {
    const d = fresh();
    for (const [n, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, n)), { recursive: true }); fs.writeFileSync(path.join(d, n), t); }
    return run(['scan-folder', '--folder', d, '--terms', terms]);
  };
  expectPass('a clean made-up case folder', scan({ 'a/design.md': 'The Parcel Locker Notifier sends a text. Contact: pat@example.test, host 192.0.2.7 is reserved for documentation.\n' }));
  expectRefuse('a planted made-up name', scan({ 'a/design.md': 'The design belongs to Halvorsen Fabrication.\n' }), 'SCAN-NAME');
  expectRefuse('a planted made-up name broken over a line', scan({ 'a/design.md': 'The design belongs to Halvorsen\nFabrication.\n' }), 'SCAN-NAME');
  expectRefuse('a planted id shape (a GUID)', scan({ 'a/design.md': 'Tenant 4f9c2a1e-8b7d-4c3a-9e5f-1a2b3c4d5e6f owns it.\n' }), 'SCAN-ID');
  expectRefuse('a planted id shape (an address)', scan({ 'a/design.md': 'The gateway is 10.20.30.40.\n' }), 'SCAN-ID');
  expectRefuse('a planted id shape (an email)', scan({ 'a/design.md': 'Ask jordan@acmecorp.com.\n' }), 'SCAN-ID');
  expectRefuse('a planted id shape (a cloud resource name)', scan({ 'a/design.md': 'See arn:aws:iam::123456789012:role/x.\n' }), 'SCAN-ID');
  expectError('no term file', run(['scan-folder', '--folder', skillDir]));
  expectError('an empty term file', (() => { const e = path.join(fresh(), 'e.txt'); fs.writeFileSync(e, '# nothing\n'); return run(['scan-folder', '--folder', skillDir, '--terms', e]); })());
  expectError('a folder that is not there', run(['scan-folder', '--folder', path.join(tmpRoot, 'nope'), '--terms', terms]));
  // the shipped skill folder carries no id shape (the name list lives outside the repository)
  const shipped = run(['scan-folder', '--folder', casesDir, '--terms', terms]);
  ok(shipped.code === 0, 'the shipped cases folder is clean of id shapes', shipped.out.trim().split('\n').slice(-3).join(' | '));
}

// ---- 15b. the one vendored file the id-shape classes do not read ----------------------------------------
// vendor/deckcore/pptxgen.bundle.js (pptxgenjs 4.0.1, third-party, MIT) holds 23 GUIDs and 2 twelve-digit constants that belong to the Office file format. The scan skips ONLY the
// guid, 12-digit and 32+ hex classes for that one file, named, and only while its SHA-256 is the one registered in check-output.mjs; every other class, every name of the term list
// and every other file read every byte as before. A 64-hex string is allowed only in the pin file (<hex>  <file>) and on the notice's SHA-256 line, and only when it equals the SHA-256
// of the file that line names. The fixtures are the real vendored files copied into made-up folders.
{
  const vendorDir = path.join(skillDir, 'vendor', 'deckcore');
  const realBundle = fs.readFileSync(path.join(vendorDir, 'pptxgen.bundle.js'));
  const realPin = fs.readFileSync(path.join(vendorDir, 'pptxgen.bundle.js.sha256'), 'utf8');
  const realNotice = fs.readFileSync(path.join(vendorDir, 'NOTICE.md'), 'utf8');
  const realPage = fs.readFileSync(path.join(skillDir, 'page', 'mysbd.html'));
  const terms2 = path.join(fresh(), 'terms.txt');
  fs.writeFileSync(terms2, '# made-up terms for the selftest\nHalvorsen Fabrication\n');
  const termsInBundle = path.join(fresh(), 'terms.txt');
  fs.writeFileSync(termsInBundle, '# a term that the bundle itself holds\ngitbrent.github.io\n');
  const vendorFolder = (over = {}) => {
    const d = fresh();
    const files = { 'pptxgen.bundle.js': realBundle, 'pptxgen.bundle.js.sha256': realPin, 'NOTICE.md': realNotice, ...over };
    for (const [n, t] of Object.entries(files)) { if (t === null) continue; fs.mkdirSync(path.dirname(path.join(d, n)), { recursive: true }); fs.writeFileSync(path.join(d, n), t); }
    return d;
  };
  const scanDir = (d, termFile = terms2) => run(['scan-folder', '--folder', d, '--terms', termFile]);
  const oneByte = (buf, at) => { const b = Buffer.from(buf); b[at] = b[at] === 0x61 ? 0x62 : 0x61; return b; };
  expectPass('the vendored bundle, its pin file and its notice, as shipped', scanDir(vendorFolder()));
  expectRefuse('the same bundle with ONE byte changed (the hash no longer matches)', scanDir(vendorFolder({ 'pptxgen.bundle.js': oneByte(realBundle, 200000) })), 'SCAN-ID');
  expectRefuse('the same bundle bytes under another file name (the exemption names the file)', scanDir(vendorFolder({ 'pptxgen.bundle.js': null, 'other-name.js': realBundle, 'NOTICE.md': null, 'pptxgen.bundle.js.sha256': null })), 'SCAN-ID');
  expectRefuse('the bundle with a made-up name term in it (names read every byte of an exempt file)', scanDir(vendorFolder(), termsInBundle), 'SCAN-NAME');
  expectRefuse('a GUID in another file beside the intact bundle', scanDir(vendorFolder({ 'note.md': 'Tenant 4f9c2a1e-8b7d-4c3a-9e5f-1a2b3c4d5e6f owns it.\n' })), 'SCAN-ID');
  expectRefuse('a twelve-digit number in another file beside the intact bundle', scanDir(vendorFolder({ 'note.md': 'Account 123456789012 owns it.\n' })), 'SCAN-ID');
  expectRefuse('an address in the bundle class that is still read (10.20.30.40 in another file)', scanDir(vendorFolder({ 'note.md': 'The gateway is 10.20.30.40.\n' })), 'SCAN-ID');
  const hex = (realPin.match(/^[0-9a-f]{64}/) || [''])[0];
  expectRefuse('the right 64-hex string in a file that is not the pin file or the notice', scanDir(vendorFolder({ 'note.md': `The hash is ${hex}.\n` })), 'SCAN-ID');
  expectRefuse('a pin file holding a 64-hex string that is not the hash of the file it names', scanDir(vendorFolder({ 'pptxgen.bundle.js.sha256': `${'a'.repeat(64)}  pptxgen.bundle.js\n` })), 'SCAN-ID');
  expectRefuse('a pin file naming a file that is not there', scanDir(vendorFolder({ 'pptxgen.bundle.js.sha256': `${hex}  missing.js\n` })), 'SCAN-ID');
  expectRefuse('a notice whose SHA-256 line holds another hash', scanDir(vendorFolder({ 'NOTICE.md': realNotice.replace(hex, 'b'.repeat(64)) })), 'SCAN-ID');
  expectRefuse('a notice whose SHA-256 line names another file than the one the hash belongs to', scanDir(vendorFolder({ 'NOTICE.md': realNotice.replace(/SHA-256 of `pptxgen\.bundle\.js`/, 'SHA-256 of `NOTICE.md`') })), 'SCAN-ID');
  expectRefuse('the SHA-256 written a second time in the notice, off its own line', scanDir(vendorFolder({ 'NOTICE.md': `${realNotice}\nAgain: ${hex}\n` })), 'SCAN-ID');
  // the page carries the same bundle between its two marker lines: exempt while the block is exactly the registered file, and not otherwise
  const pageText = realPage.toString('utf8');
  const open = pageText.indexOf('/* vendor-begin pptxgenjs 4.0.1 */');
  ok(open > 0, 'the offline page holds the vendored bundle block the scan reads');
  expectPass('the offline page with its vendored bundle block, as built', scanDir(vendorFolder({ 'pptxgen.bundle.js': null, 'pptxgen.bundle.js.sha256': null, 'NOTICE.md': null, 'mysbd.html': realPage })));
  const inside = oneByte(realPage, open + 400000);
  expectRefuse('the offline page with ONE byte changed inside its vendored bundle block', scanDir(vendorFolder({ 'pptxgen.bundle.js': null, 'pptxgen.bundle.js.sha256': null, 'NOTICE.md': null, 'mysbd.html': inside })), 'SCAN-ID');
  expectRefuse('the offline page with a GUID outside its vendored bundle block', scanDir(vendorFolder({ 'pptxgen.bundle.js': null, 'pptxgen.bundle.js.sha256': null, 'NOTICE.md': null, 'mysbd.html': Buffer.from(pageText.replace('<body>', '<body><!-- 4f9c2a1e-8b7d-4c3a-9e5f-1a2b3c4d5e6f -->')) })), 'SCAN-ID');
  expectRefuse('the offline page with a name term outside its vendored bundle block', scanDir(vendorFolder({ 'pptxgen.bundle.js': null, 'pptxgen.bundle.js.sha256': null, 'NOTICE.md': null, 'mysbd.html': Buffer.from(pageText.replace('<body>', '<body>Halvorsen Fabrication')) })), 'SCAN-NAME');
  // the real skill folder reads clean at the level of the whole skill and at the level of its page folder
  // (the skill folder as a whole holds made-up GUIDs and addresses in its own selftests, on main as well, so it is not a row: the two folders that carry the vendored file are)
  expectPass('the real page folder, with its vendored block as built', scanDir(path.join(skillDir, 'page')));
  expectPass('the real vendor folder', scanDir(path.join(skillDir, 'vendor')));
}

// ---- 16. the docs the folder must carry (items 9, 12, 13, 16) -----------------------------------------------------------
{
  for (const f of ['README.md', 'CONTRIBUTING.md', 'LEARNINGS.md', 'CHANGELOG.md', 'packs/NOTICE.md']) ok(fs.existsSync(path.join(skillDir, f)), `${f} is in the folder`);
  const readme = read(path.join(skillDir, 'README.md'));
  ok(readme.includes('## What this skill stores'), 'the README carries the heading What this skill stores');
  const decl = readme.slice(readme.indexOf('## What this skill stores'), readme.indexOf('## What the skill cannot control'));
  ok(decl.includes("Nothing, as the skill is built to do it. The skill reads the documents you give it and writes one assessment to the place you choose. It is told to keep no copy, no log and no memory of your documents, and never to write into its own folder.") && decl.includes("The only thing it ever learns is how to assess better, in general words with made-up examples, and only when you approve it. Every test case in this repository is made up."), 'the README declaration keeps the sentences whose control is built, word for word');
  ok(decl.includes('as the skill is built to do it') && !decl.includes('in private trial'), 'the README declaration says it is what the skill is built to do, and no longer says in private trial');
  ok(!/scanned for secrets, names and identifiers before it can merge/.test(readme), 'the README does not print the names-and-identifiers scan as a control that runs on every change');
  ok(/not yet run on every change/.test(decl), 'the README says the names-and-identifiers scan is not yet run on every change');
  ok(/assistant product[^.]*may keep its own (history|memory)/i.test(readme), 'the README says what the skill cannot control');
  ok(/made-up examples only/i.test(read(path.join(skillDir, 'CONTRIBUTING.md'))), 'CONTRIBUTING.md says made-up examples only');
  ok(!/(?<!\w)secure-by-design-skill\b/.test(readme), 'the README does not use the retired repository name');
}

// ---- 17. the risk matrix follows the product rule (LEARNINGS L1) -----------------------------------------------------------
{
  const levels = ['Very Low', 'Low', 'Moderate', 'High', 'Very High'];
  const rate = (p) => (p <= 2 ? 'Very Low' : p <= 6 ? 'Low' : p <= 12 ? 'Moderate' : p <= 16 ? 'High' : 'Very High');
  const lines = read(path.join(packsDir, 'risk-scales-and-matrix.md')).split('\n').filter((l) => /^\| (Very Low|Low|Moderate|High|Very High) \|/.test(l));
  ok(lines.length === 5, 'the risk matrix has five rows');
  lines.forEach((l, li) => {
    const cells = l.split('|').map((c) => c.trim()).filter(Boolean);
    levels.forEach((_, ii) => ok(cells[ii + 1] === rate((li + 1) * (ii + 1)), `the risk matrix follows the product rule at likelihood ${levels[li]} and impact ${levels[ii]}`, cells[ii + 1]));
  });
}

// ---- 18. the two modes: the design answer when the design is attached in the chat, and the vendor answer ----------------
{
  const modesDir = path.join(casesDir, 'modes');
  const skill = read(path.join(skillDir, 'SKILL.md'));
  // the skill text of the vendor mode: its own marked block after the Run end section, the fixed block untouched
  // the vendor mode text lives in its own reference file; SKILL.md keeps one pointer line to it
  const vendorRef = read(path.join(skillDir, 'references', 'mysbd-vendor.md'));
  ok(vendorRef.includes('<!-- vendor-text-begin -->\n') && vendorRef.trimEnd().endsWith('<!-- vendor-text-end -->'), 'references/mysbd-vendor.md carries the vendor mode text between its own markers');
  const vt = vendorRef;
  const pointer = '(references/mysbd-vendor.md)';
  ok(!skill.includes('<!-- vendor-text-begin -->') && skill.split(pointer).length === 2 && skill.indexOf('## Run end') < skill.indexOf(pointer) && skill.indexOf('## The -Vendor Mode') < skill.indexOf(pointer) && skill.indexOf(pointer) < skill.indexOf('## The -Html Mode'), 'the pointer sits under the -Vendor Mode heading, after the Run end section: SKILL.md carries one link to references/mysbd-vendor.md and no vendor marker');
  for (const [label, re] of [
    ['the ISO 27001 certificate\'s validity dates', /validity dates/i], ['whether the certificate\'s scope covers the service supplied', /scope covers the (?:service|supplied)/i],
    ['the SOC 2 Type II period covered', /period (?:it )?covers?|period covered/i], ['the SOC 2 exceptions', /exceptions/i], ['the SOC 2 user-entity controls', /user-entity controls/i],
    ['the penetration test date', /penetration test[^\n]*\bdate\b|\bdate\b[^\n]*penetration/i], ['its scope', /(?:^|\s)scope\b/i], ['every open finding of high or critical severity', /every open finding of high or critical severity/i],
    ['a report the user lacks is listed as a gap and never guessed', /gap/i], ['the verdict Pass, Conditional pass or Fail', /Pass[^\n]*Conditional pass[^\n]*Fail/], ['a next review date', /next review date/i],
    ['the attachment sentence', /if you cannot see an attachment, list it as a gap; never assume its content/i],
  ]) ok(re.test(vt), `the vendor mode text asks for ${label}`);
  ok(/-vendor/.test(skill.match(/^description:.*$/m)[0]), 'the skill description names the -vendor mode');
  ok(skill.match(/^description:.*$/m)[0].length <= 1100, 'the skill description stays one short line');
  ok(!/[–—]/.test(skill), 'SKILL.md still carries no en or em dash');
  ok(Buffer.byteLength(skill) < 13000, 'SKILL.md stays under the 13,000-byte R3 line (the Skills Standard cap)', String(Buffer.byteLength(skill)));
  // the learning check's known words come from the vendor reference too: "Negotiate" is found only there,
  // so a capital copy of it in a document is a known word, not a name. Fails on clean main, where the words are not read.
  {
    const dv = fresh();
    const docV = path.join(dv, 'design.md');
    fs.writeFileSync(docV, 'The made up firm will Negotiate the terms.\n');
    const lv = path.join(dv, 'learning.md');
    fs.writeFileSync(lv, 'Ask early whether the firm can Negotiate the terms.\n');
    expectPass('vocab: a word found only in references/mysbd-vendor.md is a known word for the learning check', run(['check-learning', '--learning', lv, '--docs', docV]));
  }

  // design mode, the design attached in the chat: no design text, so the check says so and does not refuse for want of one
  expectPass('the design attached in the chat (no design file, --design-attached)', run(['check', '--output', (() => { const f = path.join(fresh(), 'output.md'); fs.writeFileSync(f, base); return f; })(), '--packs', packsDir, '--design-attached']));
  expectRefuse('no design and nothing said about an attachment is still refused', check(base, { design: null }), 'NO-DESIGN');

  // vendor mode
  const vc = JSON.parse(read(path.join(modesDir, 'vendor', 'cases.json')) || '{}');
  const vendorAnswer = (name) => read(path.join(modesDir, 'vendor', vc.answers[name]));
  const vcheck = (text, held, file = 'answer.md') => {
    const f = path.join(fresh(), file);
    fs.writeFileSync(f, text);
    return run(['check-vendor', '--output', f, '--iso', held.iso, '--soc2', held.soc2, '--pentest', held.pentest]);
  };
  ok(Array.isArray(vc.good) && vc.good.length >= 3 && Array.isArray(vc.refused) && vc.refused.length >= 15, 'the vendor cases file holds the good and the refused cases');
  for (const c of vc.good || []) {
    const r = vcheck(vendorAnswer(c.answer), c.held);
    expectPass(`vendor case ${c.name}`, r);
  }
  for (const c of vc.refused || []) {
    let text = c.text !== undefined ? c.text : vendorAnswer(c.from);
    if (c.replace) { ok(c.replace[0] === '' || text.includes(c.replace[0]), `vendor case ${c.name}: the answer holds the part to change`); text = text.replace(c.replace[0], c.replace[1]); }
    if (c.prefix) text = c.prefix + text;
    const r = vcheck(text, c.held);
    expectRefuse(`vendor case ${c.name}`, r, ...c.codes);
    ok(!/^verdict: pass$/m.test(r.out) && !/Made-Up Vendor/.test(r.out), `vendor case ${c.name}: no pass line, and no line of the answer is echoed`);
  }
  expectRefuse('a vendor answer saved as a Word file', vcheck('PK\u0003\u0004' + vendorAnswer('pass'), vc.base || { iso: 'yes', soc2: 'yes', pentest: 'yes' }, 'answer.docx'), 'NOT-MARKDOWN');
  expectError('a vendor answer file that is not there', run(['check-vendor', '--output', path.join(tmpRoot, 'none.md'), '--iso', 'yes', '--soc2', 'yes', '--pentest', 'yes']));
  expectError('a vendor check with the ISO answer missing', run(['check-vendor', '--output', path.join(modesDir, 'vendor', 'pass.md'), '--soc2', 'yes', '--pentest', 'yes']));
  expectError('a vendor check with an answer that is neither yes nor no', run(['check-vendor', '--output', path.join(modesDir, 'vendor', 'pass.md'), '--iso', 'maybe', '--soc2', 'yes', '--pentest', 'yes']));
  // the made-up cases of the two modes never carry a real name or an id shape (the made-up vendor is plainly made up)
  ok(/\(made up\)/.test(vc.base ? vc.base.name : ''), 'the made-up vendor says in its name that it is made up');
}

// ---- 15. the text, the checker and the last step agree -----------
// The rows are named in evals/text-checker-evals.json. Built red first: on main the skill text names no rating words
// and the Run end section names no checker.
{
  const evals = JSON.parse(read(path.join(skillDir, 'evals', 'text-checker-evals.json')) || '{}');
  const names = (evals.evals || []).map((e) => e.name);
  ok(JSON.stringify(names) === JSON.stringify(['rating-words-agree', 'run-end-names-the-checker', 'structure-agrees-with-draft', 'bare-request-one-bold-line', 'no-narration-before-assessment', 'real-headings-narrow-tables', 'checker-command-agrees', 'md-and-file-route-agree', 'summary-and-outcome-written', 'check-command-runs-as-printed']), 'the eval file holds the ten rows: rating-words-agree, run-end-names-the-checker, structure-agrees-with-draft, the three reply rows of, three inside-run rows of (the version line moves at the 0.3 release, not by hand, C189), and check-command-runs-as-printed', names.join(','));

  const skill = read(path.join(skillDir, 'SKILL.md'));
  const fixedEnd = skill.indexOf('<!-- fixed-text-end -->');
  const runEnd = skill.slice(skill.indexOf('## Run end'), skill.indexOf('## Rating words'));

  // rating-words-agree: the words the skill text states for the table are the words the checker reads. The line sits
  // outside the fixed block, which is the owner's verbatim prompt and is not changed here.
  const wordsLine = skill.split('\n').find((l) => /Likelihood, impact and rating are each one of:/.test(l)) || '';
  const words = wordsLine.replace(/^.*each one of:\s*/, '').replace(/\.\s*$/, '').split(/,\s*|\s+or\s+/).filter(Boolean);
  ok(wordsLine !== '' && skill.indexOf(wordsLine) > fixedEnd, 'rating-words-agree: the skill text lists the rating words on one line, outside the fixed block');
  const riskPack = read(path.join(packsDir, 'risk-scales-and-matrix.md'));
  const matrixLevels = riskMatrix({ lines: riskPack.split('\n') }).levels;
  ok(words.length === 5 && JSON.stringify(words.map((w) => w.toLowerCase())) === JSON.stringify(matrixLevels), 'rating-words-agree: the listed words are the five levels the checker reads, in order', `text ${words.join('/')} checker ${matrixLevels.join('/')}`);
  const packLevels = ((riskPack.match(/^Levels, for likelihood and for impact: (.+)\.$/m) || [])[1] || '').split(/,\s*/);
  ok(packLevels.length === 5 && JSON.stringify(words) === JSON.stringify(packLevels), 'rating-words-agree: the listed words equal the risk pack\'s own Levels line, capitals included', `text ${words.join('/')} pack ${packLevels.join('/')}`);
  ok(!/\b(VL|VH)\b/.test(skill), 'rating-words-agree: no short form stands in for a word in the skill text');

  // run-end-names-the-checker: the real file, the real command, and the checker reads that command name
  ok(runEnd.includes('scripts/check-output.mjs') && runEnd.includes('check-learning'), 'run-end-names-the-checker: the Run end section names scripts/check-output.mjs and check-learning');
  ok(fs.existsSync(path.join(skillDir, 'scripts', 'check-output.mjs')), 'run-end-names-the-checker: the named file exists in the skill folder');
  ok(/'check-learning':\s*cmdCheckLearning/.test(read(checker)), 'run-end-names-the-checker: the checker\'s own command table holds check-learning');
  const noArgs = run(['check-learning']);
  ok(noArgs.code === 2 && /--learning is required/.test(noArgs.out), 'run-end-names-the-checker: check-learning with no arguments is read by the checker (exit 2, --learning is required)', `exit ${noArgs.code} ${noArgs.out.trim().split('\n').slice(-2).join(' | ')}`);
  ok(/closing line/.test(runEnd) && /no learning: <reason>/.test(runEnd) && /Do not write it anywhere yourself/.test(runEnd), 'run-end-names-the-checker: the pinned Run end phrases are unchanged');
}

// ---- 19. one reference line form (live proof, 7 December 2026) ---------------------------------
// The skill text, the packs and the checker agree on one form for a fallback library's line: the pack's Name, Edition and
// Date, in that order, separated by commas. Built red first: on main the skill text gives no date and no form, and a
// refusal does not say what the line must carry. The checker's rules are not loosened: each rows below still refuses.
{
  const skill = read(path.join(skillDir, 'SKILL.md'));
  const packOf = { actors: 'actors-nist-800-30.md', controls: 'controls-nist-csf-2.md', risk: 'risk-scales-and-matrix.md', standards: 'standards-nist-800-53-families.md' };
  const head = {};
  for (const [k, f] of Object.entries(packOf)) {
    const t = read(path.join(packsDir, f));
    head[k] = Object.fromEntries(['Name', 'Edition', 'Date'].map((w) => [w, ((t.match(new RegExp(`^${w}: (.+)$`, 'm')) || [])[1] || '').trim()]));
    ok(head[k].Name !== '' && head[k].Edition !== '' && head[k].Date !== '', `reference-line-form: the ${k} pack states its Name, Edition and Date`);
  }
  const labelOf = { actors: 'Threat actors', controls: 'Controls library', risk: 'Risk framework', standards: 'Security standards' };
  // the answer: the base, with each of the four fallback lines swapped for the given text. The risk line keeps its assumption sentence.
  const withLines = (lines) => {
    let t = base;
    for (const k of Object.keys(packOf)) {
      const re = new RegExp(`^- ${labelOf[k]}: .*?(\\. Assumption:.*)?$`, 'm');
      t = t.replace(re, (_, tail) => `- ${labelOf[k]}: ${lines[k]}${tail || ''}`);
    }
    return t;
  };
  const form = (k) => `${head[k].Name}, ${head[k].Edition}, ${head[k].Date}`;
  const refusedFor = (res, code) => res.out.split('\n').filter((l) => l.startsWith(`REFUSED ${code} `)).map((l) => l.replace(/^REFUSED \S+ library=(\S+).*$/, '$1')).sort().join(',');

  // 1. the old reading of the skill text (name and edition, no date; the risk line by its Name line alone): refused as the architect saw it
  const oldForm = { actors: head.actors.Name, controls: `${head.controls.Name} ${head.controls.Edition}`, risk: head.risk.Name, standards: head.standards.Name };
  const oldRes = check(withLines(oldForm));
  expectRefuse('reference-line-form: the answer written from the old skill text (no date, the risk line by its Name line alone)', oldRes, 'REF-DATE-MISSING', 'REF-NOT-NAMED');
  ok(refusedFor(oldRes, 'REF-DATE-MISSING') === 'actors,controls,risk,standards', 'reference-line-form: the old answer is refused for a missing date on actors, controls, risk and standards', refusedFor(oldRes, 'REF-DATE-MISSING'));
  ok(refusedFor(oldRes, 'REF-NOT-NAMED') === 'risk', 'reference-line-form: the old answer is refused as not named on the risk line only', refusedFor(oldRes, 'REF-NOT-NAMED'));

  // 2. the answer that follows the new form word for word passes
  expectPass('reference-line-form: the answer whose four fallback lines are each Name, Edition, Date from the pack', check(withLines({ actors: form('actors'), controls: form('controls'), risk: form('risk'), standards: form('standards') })));

  // 3. a line missing its date, or its edition, is still refused, and says which library
  const full = { actors: form('actors'), controls: form('controls'), risk: form('risk'), standards: form('standards') };
  const noDate = check(withLines({ ...full, controls: `${head.controls.Name}, ${head.controls.Edition}` }));
  expectRefuse('reference-line-form: the controls line with its date taken off', noDate, 'REF-DATE-MISSING');
  ok(refusedFor(noDate, 'REF-DATE-MISSING') === 'controls', 'reference-line-form: only the controls library is named as missing its date', refusedFor(noDate, 'REF-DATE-MISSING'));
  const noEdition = check(withLines({ ...full, risk: `${head.risk.Name}, ${head.risk.Date}` }));
  expectRefuse('reference-line-form: the risk line with its edition taken off', noEdition, 'REF-NOT-NAMED');
  ok(refusedFor(noEdition, 'REF-NOT-NAMED') === 'risk', 'reference-line-form: only the risk library is named as not named', refusedFor(noEdition, 'REF-NOT-NAMED'));

  // 4. a refusal says what the line must carry: the pack's own Name, Edition and Date
  ok(oldRes.out.includes(`library=risk must carry: ${form('risk')}`), 'reference-line-form: a refusal for the risk line says what the line must carry (its Name, Edition and Date)', oldRes.out.split('\n').filter((l) => /library=risk/.test(l)).join(' | '));
  ok(noDate.out.includes(`library=controls must carry: ${form('controls')}`), 'reference-line-form: a date refusal says what the controls line must carry', noDate.out.split('\n').filter((l) => /library=controls/.test(l)).join(' | '));

  // 5. the skill text names the form, outside the fixed block, before the vendor mode text
  const at = skill.indexOf('## Reference lines');
  ok(at > skill.indexOf('<!-- fixed-text-end -->') && at < skill.indexOf('## The -Vendor Mode'), 'reference-line-form: the skill text has a Reference lines section after the fixed block and before the vendor mode');
  const sec = at < 0 ? '' : skill.slice(at, skill.indexOf('\n## ', at + 3));
  ok(/name, edition and date/i.test(sec) && /in that order/i.test(sec) && /separated by commas/i.test(sec), 'reference-line-form: the section says the line carries the name, edition and date, in that order, separated by commas');
  ok(/Name:/.test(sec) && /Edition:/.test(sec) && /Date:/.test(sec) && /pack/i.test(sec), 'reference-line-form: the section says where to read them, the pack\'s own Name, Edition and Date lines');
  ok(/user's (?:own )?(?:document|file)/i.test(sec), 'reference-line-form: the section keeps a user\'s own document named by its file');
  ok(!/[–—]/.test(sec), 'reference-line-form: the section carries no en or em dash');

  // 6. the label (live proof of 7 December 2026): two live runs wrote each line in the pack's form but without the
  //    library's name in front, and the checker refused them with REF-LINE-MISSING. The checker is not loosened; the skill text
  //    now asks for the label. Built red first: on main the unlabelled answer is refused (the checker row) and the text never asks.
  const unlabelled = (lines) => {
    let t = base;
    for (const k of Object.keys(packOf)) {
      const re = new RegExp(`^- ${labelOf[k]}: .*?(\\. Assumption:.*)?$`, 'm');
      t = t.replace(re, (_, tail) => `- ${lines[k]}${tail || ''}`);
    }
    return t;
  };
  const noLabel = check(unlabelled(full));
  expectRefuse('reference-line-form: the four lines in the pack\'s form but with no library name in front', noLabel, 'REF-LINE-MISSING');
  ok(refusedFor(noLabel, 'REF-LINE-MISSING').split(',').includes('actors'), 'reference-line-form: the unlabelled threat actors line is named as missing its line', refusedFor(noLabel, 'REF-LINE-MISSING'));
  ok(/library's name/i.test(sec) && /colon/i.test(sec) && /context list/i.test(sec), 'reference-line-form: the section asks for the library\'s name from the context list, then a colon, in front of each line');
  ok(/Threat actors:/.test(sec), 'reference-line-form: the section shows the label with one example, Threat actors:');
}

// ---- 19. a leading section number on a level-2 heading -----------------------------------------------------------
// The skill text asks for each section as a level-2 heading "with its number and name", and the checker matched the
// controls section with /^controls/i, so "## 7. Controls Table" was refused with SECTION-MISSING while "## Controls Table" passed.
// The checker now removes a leading number (digits, optional spaces, a full stop or a closing bracket, optional spaces) from a
// level-2 heading before it matches the name. Nothing else is loosened. Built red first: on main the numbered rows below are refused.
{
  // the answer is in the thirteen-section structure and its headings carry their numbers, so these rows read the plain form
  // (the same answer with the numbers taken off) and put the numbers back in each shape. Section 7 (the AI threat model) is only there with -AI.
  const plain = base.replace(/^## \d+\. /gm, '## ');
  const headingNames = ['Summary', 'Solution Overview', 'Scope', 'Data Classification', 'Architecture', 'Architecture Alignment', 'Threat Model - Standard', 'Security Controls', 'Deviations', 'Residual Risks', 'Assurance', 'References'];
  const sectionKeys = ['summary', 'solution overview', 'scope', 'data classification', 'architecture', 'architecture alignment', 'threat model - standard', 'security controls', 'deviations', 'residual risks', 'assurance', 'references'];
  const numberOf = [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
  ok(headingNames.every((h) => plain.includes(`\n## ${h}\n`)), 'section-number: the base answer holds the twelve level-2 headings the rows number');
  // number every heading, with the given mark between the number and the name (a function of the section's own number, 0 to 12)
  const numbered = (mark, only) => {
    let t = plain;
    headingNames.forEach((h, i) => { if (!only || only.includes(h)) t = t.replace(`\n## ${h}\n`, `\n## ${mark(numberOf[i])}${h}\n`); });
    return t;
  };
  // 1. every section numbered, in each shape the strip reads
  expectPass('section-number: all twelve headings as "N. name"', check(numbered((n) => `${n}. `)));
  expectPass('section-number: all twelve headings as "N) name"', check(numbered((n) => `${n}) `)));
  expectPass('section-number: all twelve headings as "N . name" (a space before the full stop)', check(numbered((n) => `${n} . `)));
  expectPass('section-number: a two-digit number with no space after the full stop', check(numbered((n) => `${n + 9}.`)));
  expectPass('section-number: the plain form, no number', check(plain));
  // 2. each name on its own, with a number (passes) and missing (refused for that section, in the same words as today)
  headingNames.forEach((h, i) => {
    expectPass(`section-number: only "${h}" numbered`, check(numbered((n) => `${n}. `, [h])));
    const gone = check(numbered((n) => `${n}. `).replace(`\n## ${numberOf[i]}. ${h}\n`, '\n'));
    expectRefuse(`section-number: "${h}" missing from the numbered answer`, gone, 'SECTION-MISSING');
    ok(/^REFUSED SECTION-MISSING section=/m.test(gone.out) && gone.out.includes(`section=${sectionKeys[i]}`), `section-number: "${h}" missing names section=${sectionKeys[i]}`, gone.out.trim().split('\n').slice(-3).join(' | '));
  });
  // 3. nothing is loosened
  expectRefuse('section-number: a numbered heading with a wrong name in the controls place', check(plain.replace('\n## Security Controls\n', '\n## 8. Governance\n')), 'SECTION-MISSING');
  ok(check(plain.replace('\n## Security Controls\n', '\n## 8. Governance\n')).out.includes('section=security controls'), 'section-number: the wrong-name heading is refused as the controls section');
  expectRefuse('section-number: "8 Security controls" (a number with no full stop or bracket) is not stripped', check(plain.replace('\n## Security Controls\n', '\n## 8 Security Controls\n')), 'SECTION-MISSING');
  expectPass('section-number: "Security controls 8." (a number at the end) is not stripped and gives the answer it gives today', check(plain.replace('\n## Security Controls\n', '\n## Security Controls 8.\n')));
  expectRefuse('section-number: a numbered level-3 heading is not stripped', check(plain.replace('\n## Security Controls\n', '\n### 8. Security Controls\n')), 'SECTION-MISSING');
  expectRefuse('section-number: a numbered level-1 title is still refused as the title', check(base.replace(/^# Secure by Design assessment:/m, '# 1. Secure by Design assessment:')), 'TITLE');
  // the vendor reader has the same anchored words (/^vendor$/, /^verdict/): the numbered form was refused on main, so it takes the same strip
  const vendorPass = read(path.join(casesDir, 'modes', 'vendor', 'pass.md'));
  const vendorNumbered = (mark) => ['Vendor', 'ISO 27001', 'SOC 2 Type II', 'Penetration Test', 'Verdict'].reduce((t, h, i) => t.replace(`\n## ${h}\n`, `\n## ${mark(i + 1)}${h}\n`), vendorPass);
  const vcheck2 = (text) => { const f = path.join(fresh(), 'answer.md'); fs.writeFileSync(f, text); return run(['check-vendor', '--output', f, '--iso', 'yes', '--soc2', 'yes', '--pentest', 'yes']); };
  expectPass('section-number: the plain vendor answer', vcheck2(vendorPass));
  expectPass('section-number: the vendor answer with "N." numbers on every heading', vcheck2(vendorNumbered((n) => `${n}. `)));
  expectPass('section-number: the vendor answer with "N)" numbers on every heading', vcheck2(vendorNumbered((n) => `${n}) `)));
  expectRefuse('section-number: a numbered vendor heading with a wrong name', vcheck2(vendorPass.replace('\n## Verdict\n', '\n## 5. Outcome\n')), 'SECTION-MISSING');
  expectRefuse('section-number: "5 Verdict" in the vendor answer is not stripped', vcheck2(vendorPass.replace('\n## Verdict\n', '\n## 5 Verdict\n')), 'SECTION-MISSING');
}

// ---- 20. the text says each section is a heading ------------------------------
// Live proof of 7 December 2026: a model that read "Markdown, in this order" wrote the nine sections as bold lines and the checker
// refused all nine. The checker is not loosened (it needs a heading); the skill text now says each section is one. Built red first:
// the bold-line answer is refused today, and on main the fixed text never asks for headings.
{
  const sentence = 'Each section is a level-2 Markdown heading with its number and name, as listed.';
  // the answer holds twelve level-2 sections (the AI threat model, section 7, is only there with -AI), numbered 0 to 12 with 7 left out
  const names = ['summary', 'solution overview', 'scope', 'data classification', 'architecture', 'architecture alignment', 'threat model - standard', 'security controls', 'deviations', 'residual risks', 'assurance', 'references'];
  let n = 0;
  const asBold = base.replace(/^## \d+\. (.*)$/gm, (_, name) => `**${++n}. ${name}**`);
  ok(n === 12, 'section-headings: the base answer holds the twelve sections as level-2 headings', String(n));
  ok(/^# Secure by Design assessment: /m.test(asBold) && !/^## /m.test(asBold), 'section-headings: the bold-line answer keeps the one level-1 title and has no level-2 heading');
  const boldRes = check(asBold);
  expectRefuse('section-headings: the twelve sections written as bold lines', boldRes, 'SECTION-MISSING');
  ok(boldRes.codes.filter((c) => c === 'SECTION-MISSING').length === 12, 'section-headings: the bold-line answer is refused with SECTION-MISSING twelve times', String(boldRes.codes.filter((c) => c === 'SECTION-MISSING').length));
  for (const name of names) ok(boldRes.out.includes(`REFUSED SECTION-MISSING section=${name}`), `section-headings: the bold-line answer is refused for the ${name} section`);
  const asHeadings = asBold.replace(/^\*\*\d+\. (.*)\*\*$/gm, '## $1');
  ok(asHeadings === base.replace(/^## \d+\. /gm, '## '), 'section-headings: the same answer with the twelve sections as level-2 headings is the base answer without its numbers');
  const headRes = check(asHeadings);
  expectPass('section-headings: the twelve sections as level-2 headings', headRes);
  ok(!headRes.codes.includes('SECTION-MISSING'), 'section-headings: the heading answer has no SECTION-MISSING');

  // the sentence says "with its number and name", so the answer a model writes from it carries the number: with the strip
  // (decision: option A, the checker removes a leading number) the numbered level-2 headings pass, whatever number they carry.
  const numbered = asBold.replace(/^\*\*(\d+)\. (.*)\*\*$/gm, '## $1. $2');
  const numRes = check(numbered);
  expectPass('section-headings: the twelve sections as numbered level-2 headings, as the sentence asks', numRes);
  ok(!numRes.codes.includes('SECTION-MISSING'), 'section-headings: the numbered heading answer has no SECTION-MISSING, the controls section included', numRes.codes.join(','));

  // the text asks for headings: once, in the FORMAT reference file, on the line after "Markdown, in this order:"
  const skill = read(path.join(skillDir, 'SKILL.md'));
  const formatText = read(path.join(skillDir, 'references', 'mysbd-format.md'));
  ok(formatText.split(sentence).length === 2, 'section-headings: the FORMAT reference file carries the heading sentence once', String(formatText.split(sentence).length - 1));
  const fl = formatText.split('\n');
  const at = fl.indexOf('Markdown, in this order:');
  ok(at > 0 && fl[at + 1] === sentence && /^The title comes first/.test(fl[at + 2] || '') && /^0\. Summary: /.test(fl[at + 3] || ''), 'section-headings: the sentence is the line after "Markdown, in this order:" and before the list');
  ok(read(path.join(casesDir, 'skill-text.supplied.md')).includes('`references/mysbd-format.md`'), 'section-headings: the supplied text names the FORMAT reference file, which carries the sentence, as a code span with no relative link (a copy in cases/ cannot resolve one)');
  ok(skill.split(sentence).length === 1, 'section-headings: the sentence is in no part of SKILL.md, and the vendor mode text, whose list has three sections under one number, does not carry it');
}

// ---- 20b. the owner's own sentences of structure v0.7 carried word for word ----
// Built red first: on the PR head section 3 said "of the solution and its data", which dropped the owner's "High level only".
// Each sentence is the structure file's owner text with its provenance tag taken off. It must sit once in SKILL.md and once in the supplied text.
{
  // the owner's full sentences sit in the FORMAT reference file; SKILL.md keeps the short section 3 rule, "High level only"
  const skillText = read(path.join(skillDir, 'SKILL.md'));
  const suppliedText = read(path.join(casesDir, 'skill-text.supplied.md'));
  const formatText = read(path.join(skillDir, 'references', 'mysbd-format.md'));
  ok(skillText.split('High level only: ').length === 2, 'owner words: SKILL.md keeps the section 3 rule "High level only:" once', String(skillText.split('High level only: ').length - 1));
  const ownerSentences = [
    'High level only: the information classification of the solution and of the data it handles, and the categories of data it holds (for example personal or payment data), each with its source.',
    'the flow\'s classification (where it has one)',
    'Pattern deviations and architecture debt go to section 9.',
    'id, decision, alternatives, rationale, owner',
    'A deviation counts as accepted only with both a risk reference and an approved exception.',
    'For a design not yet in production, its limits (test data only, no customer traffic, pilot use) may be stated as a compensating control.',
    'what triggers an earlier review (a design change, a new environment, a new supplier)',
  ];
  for (const s of ownerSentences) {
    ok(formatText.split(s).length === 2, `owner words: the FORMAT reference file carries "${s.slice(0, 48)}" once`, String(formatText.split(s).length - 1));
    ok(skillText.split(s).length === 1 && suppliedText.split(s).length === 1, `owner words: the full sentence is not repeated in SKILL.md or the supplied text ("${s.slice(0, 48)}")`);
  }
}

// ---- 21. the thirteen-section structure of release 0.2 ------------
// The checker's section list is structure v0.7: 0 Summary, 1 Solution overview, 2 Scope, 3 Data classification, 4 Architecture,
// 5 Architecture alignment, 6 Threat model - standard, 7 Threat model - AI (with -AI), 8 Security controls, 9 Deviations, 10 Residual
// risks, 11 Assurance, 12 References, with one id chain through them. Built red first: on main the old nine-section answer passes
// and the new one is refused. Every row of the old structure stays above, re-pointed to the new text, none weakened.
{
  const oldOut = read(path.join(casesDir, 'old-numbering', 'output.md'));
  const oldRes = check(oldOut, { design: path.join(casesDir, 'old-numbering', 'design.md') });
  expectRefuse('structure: an answer in the old nine-section numbering', oldRes, 'SECTION-MISSING');
  for (const name of ['summary', 'scope', 'data classification', 'architecture', 'architecture alignment', 'threat model - standard', 'security controls', 'residual risks', 'assurance', 'references']) {
    ok(oldRes.out.includes(`REFUSED SECTION-MISSING section=${name}`), `structure: the old-numbering answer is refused for lacking the ${name} section`);
  }
  console.log(`  witness (the old-numbering answer, refusal): ${oldRes.out.split('\n').filter((l) => l.startsWith('REFUSED SECTION-MISSING')).slice(0, 2).join(' | ')}`);
  expectPass('structure: the answer in the new structure', check(base));
  const aiText = read(path.join(casesDir, 'ok-ai', 'output.md'));
  const aiDesign = path.join(casesDir, 'ok-ai', 'design.md');
  // the order is the order of the structure
  const swapped = base.replace(/(## 2\. Scope\n[\s\S]*?\n)(## 3\. Data Classification\n[\s\S]*?\n)(## 4\. Architecture\n)/, '$2$1$3');
  ok(swapped !== base, 'structure: the sections-out-of-order row holds the part to change');
  expectRefuse('structure: Scope and Data classification swapped', check(swapped), 'SECTION-MISSING');
  // section 7 is the AI threat model: required with -AI, optional without
  expectRefuse('structure: -AI given and the AI threat model section is gone', check(aiText.replace(/## 7\. Threat Model - AI\n[\s\S]*?\n(?=## 8\.)/, ''), { design: aiDesign, ai: true }), 'SECTION-MISSING');
  ok(check(aiText.replace(/## 7\. Threat Model - AI\n[\s\S]*?\n(?=## 8\.)/, ''), { design: aiDesign, ai: true }).out.includes('section=threat model - ai'), 'structure: the missing AI section is named threat model - ai');
  expectPass('structure: an answer with the AI section and no -AI flag', check(aiText, { design: aiDesign }));
  expectPass('structure: a plain answer with no AI section and no -AI flag', check(base));
  // section 3 may carry either name (architect decision, item 4): "Data classification" or "High level only"
  const highLevel = base.replace('## 3. Data Classification\n', '## 3. High level only\n');
  ok(highLevel !== base, 'structure: the high-level-only row holds the heading to change');
  expectPass('structure: section 3 named High level only', check(highLevel));
  // the summary: three to five lines, one outcome that agrees with section 9
  mutate('structure: a summary of two lines', '- Top residual risks: RR-01 (Moderate), then RR-02 (Low).\n', '', 'SUMMARY-LENGTH');
  mutate('structure: a summary of six lines', '- Decision asked:', '- Extra one.\n- Extra two.\n- Extra three.\n- Decision asked:', 'SUMMARY-LENGTH');
  mutate('structure: a summary whose outcome is not the one of section 9', '- Proposed outcome: Non-compliant, with 1 deviation (D-01).', '- Proposed outcome: Compliant.', 'SUMMARY-OUTCOME-MISMATCH');
  mutate('structure: a summary with no outcome', '- Proposed outcome: Non-compliant, with 1 deviation (D-01).', '- Proposed outcome: to be settled.', 'SUMMARY-OUTCOME-MISSING');
  // every section holds something
  expectRefuse('structure: a section with nothing under its heading', check(base.replace(/## 2\. Scope\n[\s\S]*?\n(?=## 3\.)/, '## 2. Scope\n\n')), 'SECTION-EMPTY');
  // section 4: the diagram, the component table and the flows table
  ok(base.includes('```\n'), 'structure: the base answer draws its logical diagram in a code block');
  expectRefuse('structure: no logical diagram', check(base.replace(/```\n[\s\S]*?```\n/, '')), 'DIAGRAM-MISSING');
  mutate('structure: a component the diagram leaves out', 'C-03 Resident phone --F-03--> C-02 Locker controller --F-04--> C-01', 'C-03 Resident phone --F-03--> C-01', 'DIAGRAM-ID-MISSING');
  // a line inside a fenced diagram is a picture, never a table row, even when it starts with a pipe; a real table beside it still is one
  const pipeDiagram = base.replace(/```\n[\s\S]*?```\n/, '```\n| C-04 Courier system --F-01--> C-01 Notifier web service --F-02--> C-03 Resident phone |\n| C-03 Resident phone --F-03--> C-02 Locker controller --F-04--> C-01 Notifier web service |\n```\n');
  ok(pipeDiagram !== base, 'structure: the base diagram was replaced by a fenced diagram whose lines start with a pipe');
  expectPass('structure: a fenced diagram with pipe lines is not read as a table', check(pipeDiagram));
  expectRefuse('structure: a fenced pipe diagram beside a component table with a renamed column', check(pipeDiagram.replace('| Trust zone |', '| Zone |')), 'COMPONENT-COLUMNS');
  expectRefuse('structure: a fenced pipe diagram beside a flows table with a renamed column', check(pipeDiagram.replace('| Encryption in transit |', '| Crypto |')), 'FLOW-COLUMNS');
  mutate('structure: a component table column renamed', '| Trust zone |', '| Zone |', 'COMPONENT-COLUMNS');
  mutate('structure: a flows table column renamed', '| Encryption in transit |', '| Crypto |', 'FLOW-COLUMNS');
  mutate('structure: a flow from a component that is not in the table', '| F-01 | C-04 | C-01 |', '| F-01 | C-09 | C-01 |', 'CHAIN-COMPONENT-UNKNOWN');
  mutate('structure: an architecture alignment table column renamed', '| Pattern | Aligned | Comment |', '| Pattern | Fit | Comment |', 'ALIGNMENT-COLUMNS');
  // the threat table: nine columns, the residual risk moved to section 10; the AI table adds two
  mutate('structure: the old threat table with its residual risk column back', '| Agreed controls | Notes |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |', '| Agreed controls | Residual risk (likelihood, impact, rating) | Notes |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |', 'THREAT-COLUMNS');
  expectRefuse('structure: the AI table without its human oversight column', check(aiText.replace(' | Human oversight |', ' |').replace(' | not stated in the inputs. Owner of the answer: Platform lead. |\n', ' |\n'), { design: aiDesign, ai: true }), 'THREAT-COLUMNS');
  mutate('structure: an attack path that names no component or flow of section 4', 'C-04 to C-01 over F-01 | High, High, High', 'the internet to the service | High, High, High', 'CHAIN-PATH-UNKNOWN');
  // the controls table names the threats it answers
  mutate('structure: a controls table without its threat ids column', '| Threat IDs answered |', '| Notes on threats |', 'CONTROL-COLUMNS');
  mutate('structure: a control that answers a threat that is not in the threat model', '| Authenticate the courier system on every event | R-01 |', '| Authenticate the courier system on every event | R-77 |', 'CHAIN-THREAT-UNKNOWN');
  mutate('structure: a control that answers no threat', '| Authenticate the courier system on every event | R-01 |', '| Authenticate the courier system on every event | |', 'CHAIN-THREAT-MISSING');
  // section 9: three groups, the columns, the outcome, and what each deviation departs from
  mutate('structure: the deviations lack the architecture debt group', '- Architecture debt: none found.\n', '', 'DEVIATION-GROUP-MISSING');
  mutate('structure: the deviations lack the proposed outcome', '- Proposed outcome: Non-compliant, with the deviation above.\n', '', 'OUTCOME-MISSING');
  mutate('structure: a deviations table column renamed', '| Mitigation plan |', '| Plan |', 'DEVIATION-COLUMNS');
  mutate('structure: a deviation that names nothing it departs from', '| D-01 | No authentication of the courier system stated | PR.AA |', '| D-01 | No authentication of the courier system stated | |', 'DEVIATION-FROM-MISSING');
  // section 10: its columns, the rating from the matrix, and where each risk comes from
  mutate('structure: a residual risks table column renamed', '| Why rated so |', '| Because |', 'RESIDUAL-COLUMNS');
  mutate('structure: a residual rating that does not follow the matrix', '| Low, High, Moderate |', '| Low, High, Very Low |', 'RISK-RATING-WRONG');
  mutate('structure: a residual risk that comes from a deviation that is not there', '| A forged courier event creates a code | D-01 |', '| A forged courier event creates a code | D-09 |', 'CHAIN-SOURCE-UNKNOWN');
  mutate('structure: a residual risk that names no source', '| A forged courier event creates a code | D-01 |', '| A forged courier event creates a code | |', 'CHAIN-SOURCE-MISSING');
  expectPass('structure: a residual risk with no deviation behind it, labelled inherent', check(base.replace('| A door opening cannot be traced | R-04 |', '| A door opening cannot be traced | inherent, R-04 |')));
  // section 12: the plain line that this is a draft and no certification
  mutate('structure: the references lack the draft line', '- This is a draft for a person to review and not a certification.\n', '', 'DRAFT-LINE-MISSING');
  // a person's fields stay empty in the new tables too
  mutate('structure: an agreed control is filled in', '| PR.AA Identity Management, Authentication, and Access Control | | design.md section 3 |', '| PR.AA Identity Management, Authentication, and Access Control | Agreed | design.md section 3 |', 'OWNED-FIELD-FILLED');

  // the skill text follows the draft: the FORMAT holds the thirteen sections 0 to 12, by number and name, in the draft's order.
  // The full layout is in the reference file SKILL.md links to; the numbered list in SKILL.md must name the same sections in the same order.
  const skillText = read(path.join(skillDir, 'SKILL.md'));
  const formatText = read(path.join(skillDir, 'references', 'mysbd-format.md'));
  const namesOf = (lines) => lines.filter((l) => /^\d+\. /.test(l)).map((l) => l.replace(/^\d+\. /, '').split(':')[0].split(',')[0].trim().toLowerCase());
  const fmt = formatText.slice(formatText.indexOf('\nFORMAT\n')).split('\n');
  const skillFmt = skillText.slice(skillText.indexOf('\nFORMAT\n'), skillText.indexOf('<!-- fixed-text-end -->')).split('\n');
  ok(skillText.includes('(references/mysbd-format.md)'), 'skill-text: SKILL.md links the FORMAT reference file');
  ok(JSON.stringify(namesOf(skillFmt)) === JSON.stringify(namesOf(fmt)), 'skill-text: SKILL.md lists the same sections, in the same order, as the FORMAT reference file', namesOf(skillFmt).join(' / '));
  const draft = ['Summary', 'Solution overview', 'Scope', 'Data classification', 'Architecture', 'Architecture alignment', 'Threat model - standard', 'Threat model - AI', 'Security controls', 'Deviations', 'Residual risks', 'Assurance', 'References'];
  draft.forEach((name, i) => {
    const item = fmt.filter((l) => l.startsWith(`${i}. `));
    ok(item.length === 1 && item[0].startsWith(`${i}. ${name}`), `skill-text: FORMAT section ${i} is "${name}", once`);
  });
  ok(fmt.filter((l) => /^\d+\. /.test(l)).length === 13, 'skill-text: the FORMAT list holds exactly thirteen numbered sections', String(fmt.filter((l) => /^\d+\. /.test(l)).length));
  // the eval row structure-agrees-with-draft: the names in the FORMAT list equal the checker's own section list, in order
  const fmtNames = namesOf(fmt);
  ok(JSON.stringify(fmtNames) === JSON.stringify(SECTIONS.map(([name]) => name)), 'skill-text: the section names in the FORMAT list equal the checker\'s SECTIONS, in order', fmtNames.join(' / '));
  ok(SECTIONS.map(([, , num]) => num).join(',') === '0,1,2,3,4,5,6,7,8,9,10,11,12', 'skill-text: the checker numbers its sections 0 to 12');
  // the column lists in the skill are the ones the checker reads
  for (const cols of ['ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes', 'Control ID | Control name | How it applies to this solution | Threat IDs answered | Standard referred to (its name) | Implementation status | Comments', 'ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference', 'ID | Risk | Source | Residual risk (likelihood, impact, rating) | Why rated so | Who accepts']) {
    ok(formatText.includes(cols), `skill-text: the FORMAT reference file carries the column list "${cols.slice(0, 40)}..."`);
  }
  // the old numbering is not cited, the gaps are raised inline, and the method choice is in CONTEXT
  ok(!/Title: "Secure by Design|Open questions for stakeholders|Risk justification:|Deviations and risks to raise|^10\. Evidence/m.test(skillText + formatText), 'skill-text: no line of the old ten-item FORMAT is left');
  ok(/^8\. Raise each gap inline/m.test(skillText) && !/List the open questions/.test(skillText), 'skill-text: TASK step 8 raises gaps inline, with no open-questions list');
  ok(/threat model method is chosen once/i.test(skillText) && /STRIDE is the default/.test(skillText), 'skill-text: CONTEXT states the method choice, STRIDE the default');
}

// ---- 24. the -html option -----------------
// The option opens the page installed beside SKILL.md in the default browser and does nothing else. The file is read, never a model. The judge below reads the
// option's description sentence and its mode section; the rows run it on the real SKILL.md and on made-up ones that each break one rule.
// The three open commands, word for word (the independent read found a trailing argument, a chained command, a variable, another file name and a file: address all passing a judge that
// only looked for words). Each runs under any shell on its system: the Windows one is explorer.exe, which takes no switch that a Unix-style shell could turn into a path.
const HTML_COMMAND_LINES = [
  '- Windows: `explorer.exe "<skill folder>\u005cpage\u005cmysbd.html"`',
  '- macOS: `open "<skill folder>/page/mysbd.html"`',
  '- Linux: `xdg-open "<skill folder>/page/mysbd.html"`',
];
function htmlOptionProblems(skillText) {
  const found = [];
  const desc = (skillText.match(/^description:.*$/m) || [''])[0];
  const at = skillText.search(/^## The -Html Mode\s*$/m);
  if (!/-html\b/.test(desc) || at < 0) found.push('HTML-OPTION-MISSING');
  if (at < 0) return found;
  const rest = skillText.slice(at).split('\n').slice(1);
  const end = rest.findIndex((l) => /^## /.test(l));
  const body = (end < 0 ? rest : rest.slice(0, end)).join('\n');
  if (!/does one thing/i.test(body) || !/opens? the (?:local )?page/i.test(body) || !/page\/mysbd\.html/.test(body)) found.push('HTML-NOT-THE-INSTALLED-PAGE');
  if (!/does not draft an assessment/i.test(body) || !/makes no network call/i.test(body) || !/does not write a file/i.test(body)) found.push('HTML-NOT-NOTHING-ELSE');
  // an order to do more than open the page: draft or assess, reach the network, write or copy a file, or put the user's own words into the open command
  const orders = body.split('\n').filter((l) => !/\b(?:does not|do not|never|makes no|add nothing)\b/i.test(l));
  if (orders.some((l) => /\b(?:draft|write|fill in|complete)\b[^.\n]*\b(?:assessment|threat model)\b|\bthen (?:run|start|draft|assess)\b/i.test(l))) found.push('HTML-DOES-MORE-ASSESS');
  if (orders.some((l) => /\b(?:fetch|download|request|call|visit)\b[^.\n]*\b(?:network|online|address|url|server|site)\b|\bcurl\b|\bwget\b|\bInvoke-WebRequest\b/i.test(l))) found.push('HTML-DOES-MORE-NETWORK');
  if (orders.some((l) => /\b(?:save|copy|create|write|store)\b[^.\n]*\b(?:file|folder|copy|log)\b/i.test(l))) found.push('HTML-DOES-MORE-WRITE');
  if (orders.some((l) => /\b(?:add|append|pass|put|insert|include)\b[^.\n]*\b(?:user's|users|user)\b[^.\n]*\b(?:words|text|input|path|name|argument)\b[^.\n]*\b(?:command|open)\b|<user[^>\n]*>/i.test(l))) found.push('HTML-DOES-MORE-USER-TEXT');
  if (/https?:\/\/|\bgithub\.io\b|\bwww\./i.test(body)) found.push('HTML-NAMES-AN-ADDRESS');
  if (!/works? with no network/i.test(body)) found.push('HTML-NEEDS-NETWORK');
  // the commands: exactly the three bullet lines above and no other bullet, no other code span that carries a command or the page path
  const bullets = body.split('\n').filter((l) => /^\s*[-*] /.test(l)).map((l) => l.replace(/\s+$/, ''));
  const spans = body.match(/`[^`]*`/g) || [];
  const sameLines = bullets.length === HTML_COMMAND_LINES.length && HTML_COMMAND_LINES.every((l, i) => bullets[i] === l);
  const pathSpans = spans.filter((s) => /<skill folder>/.test(s));
  if (!sameLines || pathSpans.length !== HTML_COMMAND_LINES.length || spans.some((s) => !pathSpans.includes(s) && s !== '`-html`' && s !== '`page/mysbd.html`')) found.push('HTML-COMMAND-CHANGED');
  return found;
}
{
  const realSkill = read(path.join(skillDir, 'SKILL.md'));
  // the made-up skill: the real one with its -html parts taken out, so it holds the other options and no -html line
  const stripHtml = (t) => t.replace(/ Add -html[^.]*\./, '').replace(/^## The -Html Mode[\s\S]*?(?=^## )/m, '');
  const noHtml = stripHtml(realSkill);
  ok(/-vendor/.test(noHtml.match(/^description:.*$/m)[0]) && !/-html\b/.test(noHtml.match(/^description:.*$/m)[0]) && !/^## The -Html Mode/m.test(noHtml), 'html-option: the made-up skill keeps the other options and has no -html line');
  // done when 1: a skill with no -html line is caught; the real one passes. On clean main the real file has no -html line, so this row is red there.
  const noneFound = htmlOptionProblems(noHtml);
  ok(noneFound.includes('HTML-OPTION-MISSING'), 'html-option: a skill with the other options and no -html line is refused', noneFound.join(','));
  const realDesc = (realSkill.match(/^description:.*$/m) || [''])[0];
  const optionLine = (realDesc.match(/Add -html[^.]*\./) || ['no -html sentence in the description'])[0];
  const realFound = htmlOptionProblems(realSkill);
  ok(realFound.length === 0, `html-option: the real SKILL.md carries the -html line and its section, and passes (${optionLine})`, realFound.join(','));
  console.log(`  witness (the -html option line): ${optionLine}`);
  // done when 2: the section says it does nothing else; each extra action, put into a made-up section, is refused
  const realSection = (realSkill.match(/^## The -Html Mode[\s\S]*?(?=^## |$(?![\s\S]))/m) || [''])[0];
  ok(realSection.length > 0 && /does one thing/i.test(realSection) && /does not draft an assessment/i.test(realSection) && /makes no network call/i.test(realSection) && /does not write a file/i.test(realSection), 'html-option: the real section says it does one thing, drafts no assessment, makes no network call and writes no file');
  const withExtra = (line) => realSkill.replace(realSection, realSection.trimEnd() + '\n\n' + line + '\n\n');
  for (const [what, line, code] of [
    ['draft an assessment', 'After the page opens, draft the assessment for the design the user attached.', 'HTML-DOES-MORE-ASSESS'],
    ['call the network', 'Then fetch the newest page from the online address and open that one.', 'HTML-DOES-MORE-NETWORK'],
    ['write a file', 'Save a copy of the page to the user\'s folder and open the copy.', 'HTML-DOES-MORE-WRITE'],
    ['take the user\'s text into the open command', 'Add the user\'s own words to the end of the open command.', 'HTML-DOES-MORE-USER-TEXT'],
  ]) {
    const res = htmlOptionProblems(withExtra(line));
    ok(res.includes(code), `html-option: a section that also tells the assistant to ${what} is refused (${code})`, res.join(','));
    console.log(`  witness (html-option refusal, ${what}): ${res.join(',') || 'none'}`);
  }
  // done when 10: the installed offline page, never an address, and it works with no network
  ok(/`page\/mysbd\.html`/.test(realSection) && !/https?:\/\/|github\.io|www\./i.test(realSection) && /works with no network/i.test(realSection), 'html-option: the real section names the installed file page/mysbd.html, no web address, and says the page works with no network');
  for (const [what, line] of [['the hosted Pages address', 'Open https://jqit-pty-ltd.github.io/my-secure-by-design/ in the browser.'], ['a www address', 'Open www.example.com in the browser.']]) {
    const res = htmlOptionProblems(withExtra(line));
    ok(res.includes('HTML-NAMES-AN-ADDRESS'), `html-option: a section that names ${what} is refused`, res.join(','));
  }
  const noNet = htmlOptionProblems(realSkill.replace(realSection, realSection.replace(/works with no network/gi, 'works well')));
  ok(noNet.includes('HTML-NEEDS-NETWORK'), 'html-option: a section that does not say the page works with no network is refused');
  // the three commands are pinned word for word: the real section carries them exactly, and each mutation of each command is refused (trailing argument, chained command, variable, another file, a file address)
  ok(HTML_COMMAND_LINES.every((l) => realSection.includes(l + '\n')), 'html-option: the real section carries the three open commands word for word');
  const mutations = [
    ['a trailing %1', (c) => c.replace(/"`$/, ' %1"`')],
    ['a chained command', (c) => c.replace(/"`$/, '"; echo hi`')],
    ['an $ARGUMENTS variable', (c) => c.replace(/"`$/, ' $ARGUMENTS"`')],
    ['a different file name', (c) => c.replace('mysbd.html', 'other.html')],
    ['a file:/// address', (c) => c.replace(/"<skill folder>[^"]*"/, '"file:///<skill folder>/page/mysbd.html"')],
    ['an extra switch before the path', (c) => c.replace(/^(- [A-Za-z]+: `)(\S+) /, '$1$2 /c ')],
  ];
  for (const [what, fn] of mutations) {
    const res = HTML_COMMAND_LINES.map((l) => htmlOptionProblems(realSkill.replace(l, fn(l))));
    ok(res.every((r) => r.includes('HTML-COMMAND-CHANGED')), `html-option: a real section whose open command has ${what} is refused for each of the three systems (HTML-COMMAND-CHANGED)`, res.map((r) => r.join('+') || 'none').join(' | '));
  }
  const fourth = htmlOptionProblems(withExtra('- BSD: `open "<skill folder>/page/mysbd.html"`'));
  ok(fourth.includes('HTML-COMMAND-CHANGED'), 'html-option: a fourth command line is refused');
  console.log(`  witness (html-option command pin): ${mutations.length * 3 + 1} mutations of the three commands each read HTML-COMMAND-CHANGED`);
  // the other rules of the file still hold with the new section in it
  ok(!/[–—]/.test(realSkill) && Buffer.byteLength(realSkill) < 13000, 'html-option: SKILL.md still has no en or em dash and stays under the 13,000-byte R3 line', String(Buffer.byteLength(realSkill)));
  ok(realSkill.indexOf('## The -Html Mode') > realSkill.indexOf('<!-- fixed-text-end -->'), 'html-option: the new section sits after the fixed block, so the fixed text is untouched');
  const noHtmlFixed = (t) => t.slice(t.indexOf('<!-- fixed-text-begin -->'), t.indexOf('<!-- fixed-text-end -->'));
  ok(noHtmlFixed(realSkill) === noHtmlFixed(noHtml) && noHtmlFixed(realSkill).length > 1000, 'html-option: the fixed block is byte for byte the same with and without the -html parts');
  // done when 3: the eval case file
  const evalFile = path.join(skillDir, 'evals', 'html-evals.json');
  let cases = null;
  try { cases = JSON.parse(read(evalFile)); } catch { cases = null; }
  // the file holds the -html case first, then the -plain switch's case (the same file, as the task file names it)
  // item 3 added the default-output case third (the -html case, the -plain case, then the branded default), so there are three
  const c0 = cases && Array.isArray(cases.evals) && cases.evals.length === 3 ? cases.evals[0] : null;
  ok(!!c0 && c0.prompt === '/jqit:mysbd -html', 'html-option: evals/html-evals.json holds the -html case first and its prompt is /jqit:mysbd -html');
  const plainCase = cases && Array.isArray(cases.evals) && cases.evals[1] ? cases.evals[1] : null;
  ok(!!plainCase && /-plain/.test(plainCase.prompt) && plainCase.assertions.some((a) => /-plain/.test(a.text) && /footer/.test(a.text)), 'evals/html-evals.json holds the -plain switch case second, and it asserts the footer line is left out');
  const asserts = c0 ? c0.assertions.map((a) => a.text.toLowerCase()).join(' | ') : '';
  for (const [label, re] of [['the page file in the skill folder is opened', /page\/mysbd\.html[^|]*opened|opens[^|]*page\/mysbd\.html/], ['no assessment is started', /no assessment/], ['no question is asked', /no question/], ['no network call is made', /no network call/],
    ['no file is written', /no file is written/], ['an absent page is said in one sentence with the release\'s download named', /absent[^|]*one sentence[^|]*download|one sentence[^|]*download/]]) ok(re.test(asserts), `html-option: the eval case asserts ${label}`);
}

// ---- 22. the reply rules ----------------------------------------
// Points 2 to 4: a bare request gets one bold ask line; the reply opens at the title with at most one in-progress line;
// the headings are real and the tables are narrow. Each rule is stated once in the fixed block of SKILL.md and word for
// word in cases/skill-text.supplied.md. The reply check is the checker's check-reply command, run on made-up replies.
{
  const RULE_BARE = '- A request with no document and no description gets one reply: one polite bold line that asks for the document or a description. Nothing else.';
  const RULE_OPEN = '- Open the reply at the title heading. Before it, the most you may write is one line that says the assessment is in progress. Write no other narration.';
  const RULE_HEAD = '- Use real Markdown headings, one level-2 heading (##) for each section, and narrow tables. No table cell breaks an ID across a line, and no section is set as bold text in place of a heading.';
  const skillNow = read(path.join(skillDir, 'SKILL.md'));
  const suppliedNow = read(path.join(casesDir, 'skill-text.supplied.md'));
  const fixedNow = skillNow.slice(skillNow.indexOf('<!-- fixed-text-begin -->'), skillNow.indexOf('<!-- fixed-text-end -->'));
  for (const [label, rule] of [['bare-request', RULE_BARE], ['no-narration', RULE_OPEN], ['real-headings', RULE_HEAD]]) {
    ok(skillNow.split(rule).length === 2 && suppliedNow.split(rule).length === 2 && fixedNow.includes(rule), `${label}: the rule sits once in the fixed block of SKILL.md and once in the supplied text, word for word`);
  }

  const rd = fresh();
  const put = (name, text) => { const f = path.join(rd, name); fs.writeFileSync(f, text); return f; };
  const reply = (file, ...extra) => run(['check-reply', '--output', file, ...extra]);
  const ASK = '**Could you send the solution design document, or a short description of what the solution does?**';
  expectPass('bare-request: one polite bold ask line', reply(put('bare-ok.md', ASK + '\n'), '--bare'));
  expectRefuse('bare-request: a heading above the bold line', reply(put('bare-head.md', '## Summary\n\n' + ASK + '\n'), '--bare'), 'REPLY-NOT-ONE-LINE');
  expectRefuse('bare-request: a second paragraph beside the bold line', reply(put('bare-para.md', ASK + '\n\nPlease reply when you can.\n'), '--bare'), 'REPLY-NOT-ONE-LINE');

  const TITLE = '# Secure by Design assessment: Example Solution (made up)\n\n## 0. Summary\n\nThree lines of made-up summary.\n';
  expectRefuse('no-narration: a sentence of narration before the title', reply(put('narr.md', 'Let me read the design first.\n\n' + TITLE)), 'NARRATION-BEFORE-TITLE');
  expectPass('no-narration: only the in-progress line before the title', reply(put('prog.md', '_The assessment is in progress._\n\n' + TITLE)));
  expectRefuse('no-narration: two lines before the title', reply(put('two.md', 'The assessment is in progress.\nOne more line.\n\n' + TITLE)), 'NARRATION-BEFORE-TITLE');

  expectRefuse('real-headings: a section set as a bold numbered line', reply(put('bold.md', TITLE + '\n**2. Scope**\n\nMade-up text.\n')), 'HEADING-NOT-REAL');
  expectPass('narrow-tables: a clean table with whole IDs', reply(put('clean.md', TITLE + '\n| id | name |\n|---|---|\n| C-12 | Example control |\n')));
  expectRefuse('narrow-tables: an ID broken by a line break tag', reply(put('br.md', TITLE + '\n| id | name |\n|---|---|\n| C-<br>12 | Example control |\n')), 'ID-SPLIT');
  expectRefuse('narrow-tables: an ID stem left dangling at the end of a cell', reply(put('dangle.md', TITLE + '\n| id | name |\n|---|---|\n| C- | Example control |\n')), 'ID-SPLIT');

  // a positive control: the made-up assessment of the ok case has a title first, so it passes the reply check as it passes the checker
  expectPass('positive control: the ok-design-only assessment passes the reply check', reply(path.join(casesDir, 'ok-design-only', 'output.md')));
}

// ---- 20. the Output section ----------------------------------------------
// The HTML report is the default and -md keeps the Markdown. The section sits after Run end and before Rating words, so the fixed
// block is still followed directly by Run end (section 1), and the fixed block is not changed by a byte.
{
  const skillNow = read(path.join(skillDir, 'SKILL.md'));
  const at = skillNow.indexOf('\n## Output\n');
  const after = at < 0 ? '' : skillNow.slice(at + 1);
  const section = at < 0 ? '' : after.slice(0, after.indexOf('\n## ', 4) < 0 ? after.length : after.indexOf('\n## ', 4));
  ok(at >= 0, 'SKILL.md has an Output section (the HTML report is the default)');
  ok(at > skillNow.indexOf('\n## Run end\n') && at < skillNow.indexOf('\n## Rating words\n'), 'the Output section sits after Run end and before Rating words');
  ok(/HTML report/.test(section) && /default/i.test(section), 'the Output section names the HTML report as the default');
  ok(/`-md`/.test(section) && /Markdown/.test(section), 'the Output section names -md as the flag that keeps the Markdown');
  ok(/scripts\/build-report\.mjs/.test(section), 'the Output section names the builder, scripts/build-report.mjs');
  ok(/ -md\b/.test(skillNow.match(/^description:.*$/m)[0]), 'the skill description names -md');
  ok(!new RegExp(['fly' + 'wheel', 'take' + '[ -]step'].join('|'), 'i').test(section), 'the Output section carries none of the words the public wiring markers refuse');
  const fixedNow = skillNow.slice(skillNow.indexOf('<!-- fixed-text-begin -->'), skillNow.indexOf('<!-- fixed-text-end -->'));
  const fixedHash = crypto.createHash('sha256').update(skillNow.split('\n').slice(7, 73).join('\n') + '\n').digest('hex');
  ok(fixedNow.length > 0 && fixedHash === '29016dbbe1f9dbefacad705d6726962eebf37ad5404c7f271b3aace6012259ca', 'lines 8 to 73 of SKILL.md (the owner\'s fixed block) keep the SHA-256 they had before the change', fixedHash);
}

// ---- 21. the four inside-run findings of 0.2.2 -----------------------
// The skill text and the README agree on four points the inside run found: the checker command, -md against the file route, the
// Summary and outcome rules, and the version line. Built red first: on main SKILL.md gives no checker command, the README says the
// output is Markdown only, the Summary rules are not written down, and the version line reads 0.1.0 while the product is 0.2.2.
{
  const sectionOf = (t, title) => {
    const a = t.indexOf(`\n## ${title}\n`);
    if (a < 0) return '';
    const b = t.indexOf('\n## ', a + 1);
    return t.slice(a + 1, b < 0 ? t.length : b);
  };
  const skill = read(path.join(skillDir, 'SKILL.md'));
  const readme = read(path.join(skillDir, 'README.md'));
  const fixedEnd = skill.indexOf('<!-- fixed-text-end -->');

  // checker-command-agrees: one command in code, the same in SKILL.md (outside the fixed block) and the README
  const checkCmd = (t) => (t.match(/`(node scripts\/check-output\.mjs check --output [^`]*)`/) || [])[1] || '';
  const cmdSkill = checkCmd(skill);
  const cmdReadme = checkCmd(readme);
  ok(cmdSkill !== '' && cmdSkill === cmdReadme, 'checker-command-agrees: SKILL.md gives the checker command the README gives, word for word', `skill "${cmdSkill}" readme "${cmdReadme}"`);
  ok(cmdSkill !== '' && skill.indexOf(cmdSkill) > fixedEnd, 'checker-command-agrees: the SKILL.md checker command sits outside the fixed block');
  ok(/'check': cmdCheck|check: cmdCheck/.test(read(checker)) && /--design-attached/.test(read(checker)), 'checker-command-agrees: the checker holds the check command and the --design-attached form the line names');

  // md-and-file-route-agree: the HTML report is the default, -md gives Markdown only, and the README says so too
  const outSec = sectionOf(skill, 'Output');
  ok(/HTML report/.test(outSec) && /default/i.test(outSec) && /`-md`/.test(outSec) && /Markdown only/.test(outSec), 'md-and-file-route-agree: the Output section says the HTML report is the default and -md gives the Markdown only');
  ok(!/output is Markdown only/i.test(readme), 'md-and-file-route-agree: the README does not say the output is Markdown only');
  ok(/HTML report/.test(readme) && /`-md`/.test(readme), 'md-and-file-route-agree: the README names the HTML report as the default and -md as the Markdown route');
  ok(fs.existsSync(path.join(skillDir, 'scripts', 'build-report.mjs')), 'md-and-file-route-agree: the builder named in the Output section exists in the skill folder');

  // summary-and-outcome-written: the rules are in SKILL.md outside the fixed block, and the checker applies them
  const sumSec = sectionOf(skill, 'Summary and Outcome');
  ok(sumSec !== '' && skill.indexOf(sumSec) > fixedEnd, 'summary-and-outcome-written: SKILL.md has a Summary and outcome section, outside the fixed block');
  ok(/three to five lines/.test(sumSec) && /Deviations/.test(sumSec) && /proposed outcome/i.test(sumSec), 'summary-and-outcome-written: the section states three to five lines, and that the proposed outcome is the one the Deviations section states');
  ok(/SUMMARY-LENGTH/.test(sumSec) && /SUMMARY-OUTCOME-MISMATCH/.test(sumSec), 'summary-and-outcome-written: the section names the two refusals the checker gives');
  const core = read(path.join(skillDir, 'scripts', 'check-core.mjs'));
  ok(/SUMMARY-LENGTH/.test(core) && /SUMMARY-OUTCOME-MISMATCH/.test(core), 'summary-and-outcome-written: the checker holds both refusals');
  const mismatch = base.replace('- Proposed outcome: Non-compliant, with 1 deviation', '- Proposed outcome: Compliant, with 1 deviation');
  expectRefuse('summary-and-outcome-written: a Summary that names Compliant against a Deviations section that states Non-compliant', check(mismatch), 'SUMMARY-OUTCOME-MISMATCH');

  // the version line is not checked here: it moves at the 0.3 release step, never by hand (C189)
}

// ---- 22. the check command runs as SKILL.md prints it (architect order 2026-12-10 21:25) ----------------------------------
// SKILL.md prints the checker command with every required argument. The row fills its placeholders with fixture paths, drops the
// optional [brackets], takes the first of each (a | b) pair, and runs the result. Built red first: on the 0.2.2 text the command has
// no --packs, so the checker refuses it with '--packs is required'.
{
  const skill = read(path.join(skillDir, 'SKILL.md'));
  const printed = (skill.match(/`(node scripts\/check-output\.mjs check --output [^`]*)`/) || [])[1] || '';
  ok(printed !== '', 'check-command-runs-as-printed: SKILL.md prints the check command');
  ok(/--packs <folder>/.test(printed.replace(/\[[^\]]*\]/g, '')), 'check-command-runs-as-printed: --packs is a required argument of the printed command (not in the optional brackets)', printed);
  const d = fresh();
  const assessment = path.join(d, 'assessment.md');
  const design = path.join(d, 'design.md');
  fs.copyFileSync(path.join(casesDir, 'ok-design-only', 'output.md'), assessment);
  fs.copyFileSync(baseDesign, design);
  const fills = { '<assessment.md>': assessment, '<design.md>': design, '<folder>': packsDir };
  const words = printed.replace(/\[[^\]]*\]/g, '').replace(/\(([^|()]*)\|[^()]*\)/g, '$1').split(/\s+/).filter(Boolean);
  const args = words.slice(2).map((w) => fills[w] || w);
  const r = run(args);
  ok(r.code === 0 && !/--packs is required/.test(r.out), 'check-command-runs-as-printed: the printed command, with its placeholders filled, exits 0 on a clean fixture', `exit ${r.code} ${r.out.trim().split('\n').slice(-1)[0]}`);
}

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
