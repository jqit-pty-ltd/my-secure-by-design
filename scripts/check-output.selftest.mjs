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
    ok(JSON.stringify(keys) === JSON.stringify(['name', 'description', 'scope', 'version']), 'the front matter holds only name, description, scope and version (the version line is T-3451\'s, decision -018)', keys.join(','));
    ok(/^name: mysbd$/m.test(m[1]), 'the skill name is mysbd');
    ok(/^scope: internal$/m.test(m[1]), 'the scope is internal (an inner-ring skill, as sbd-github declared it before it became the -github mode)');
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
    const nonTake = skill.split('\n').filter((l) => !l.includes('take-library.ps1')).join('\n');
    ok(!/powershell|pwsh|\.ps1/i.test(nonTake), 'SKILL.md names no PowerShell (a portable skill), except the one take line that calls the data-flywheel reader (T-3410)');
    ok(skill.split('\n').filter((l) => l.includes('take-library.ps1')).length === 1, 'SKILL.md carries the one take line, and no other line names a script');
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
    if (name === 'modes') continue; // the made-up cases of the two modes (T-3276): their own rows run in section 18 and in the page selftest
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
mutate('an invented actor', '| TS-A1 Individual outsider | Internet', '| TS-A9 Alien | Internet', 'ACTOR-UNKNOWN');
mutate('an invented control in the threat table', '| PR.AA Identity Management, Authentication, and Access Control |', '| PR.XX Magic shield |', 'CONTROL-UNKNOWN');
mutate('a control in the threat table that the controls table lacks', '| DE.CM Continuous Monitoring |', '| ID.AM Asset Management |', 'CONTROL-NOT-IN-TABLE');
mutate('an invented control in the controls table', '| DE.CM | Continuous Monitoring |', '| DE.ZZ | Continuous Monitoring |', 'CONTROL-UNKNOWN');

// ---- 7. the layout and the columns -----------------------------------------------------------------------------
mutate('a wrong title', '# Secure by Design assessment: Parcel Locker Notifier', '# Assessment of Parcel Locker Notifier', 'TITLE');
mutate('a section missing', '## Evidence\n- design.md sections 2, 3, 4 and 5.\n', '', 'SECTION-MISSING');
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
  const claim = base.replace('## Evidence\n', '## Evidence\n- Checked the latest edition online: NIST CSF 2.1 is published.\n');
  expectRefuse('a browse claimed without -latest', check(claim), 'BROWSE-WITHOUT-LATEST');
  const newer = base.replace('## Evidence\n', '## Evidence\n- A newer edition of NIST CSF is available.\n');
  expectRefuse('a newer edition cited without -latest', check(newer), 'BROWSE-WITHOUT-LATEST');
  expectRefuse('a newer edition cited with -latest but no source and date', check(newer, { latest: true }), 'LATEST-NO-SOURCE');
  const good = base.replace('## Evidence\n', '## Evidence\n- A newer edition of NIST CSF is available (source: https://www.nist.gov/cyberframework, 2026-11-01).\n');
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
  ok(r.code === 0 && /^verdict: pass$/m.test(r.out), 'the shipped LEARNINGS.md rows have all four parts', r.out.trim().split('\n').slice(-2).join(' | '));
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

// ---- 16. the docs the folder must carry (items 9, 12, 13, 16) -----------------------------------------------------------
{
  for (const f of ['README.md', 'CONTRIBUTING.md', 'LEARNINGS.md', 'CHANGELOG.md', 'packs/NOTICE.md']) ok(fs.existsSync(path.join(skillDir, f)), `${f} is in the folder`);
  // one fragment for each change that has not been baked yet (T-3230 moved this from exactly one: a second change adds its own)
  const fragments = (fs.existsSync(path.join(skillDir, 'changelog.d')) ? fs.readdirSync(path.join(skillDir, 'changelog.d')) : []).filter((f) => f.endsWith('.md'));
  ok(fragments.length >= 1 && fragments.every((f) => /^kind: (patch|minor|major)$/m.test(read(path.join(skillDir, 'changelog.d', f)))), 'every changelog fragment carries its kind line, and there is at least one');
  const readme = read(path.join(skillDir, 'README.md'));
  ok(readme.includes('## What this skill stores'), 'the README carries the heading What this skill stores');
  const decl = readme.slice(readme.indexOf('## What this skill stores'), readme.indexOf('## What the skill cannot control'));
  ok(decl.includes("Nothing. The skill reads the documents you give it and writes one assessment to the place you choose. It keeps no copy, no log and no memory of your documents, and it never writes into its own folder. The only thing it ever learns is how to assess better, in general words with made-up examples, and only when you approve it. Every test case in this repository is made up."), 'the README declaration keeps the sentences whose control is built, word for word');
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

// ---- 18. the two modes (T-3276): the design answer when the design is attached in the chat, and the vendor answer ----------------
{
  const modesDir = path.join(casesDir, 'modes');
  const skill = read(path.join(skillDir, 'SKILL.md'));
  // the skill text of the vendor mode: its own marked block after the Run end section, the fixed block untouched
  const vm = skill.match(/<!-- vendor-text-begin -->\n([\s\S]*?)<!-- vendor-text-end -->/);
  ok(!!vm, 'SKILL.md carries the vendor mode text between its own markers');
  const vt = vm ? vm[1] : '';
  ok(skill.indexOf('<!-- vendor-text-begin -->') > skill.indexOf('## Run end'), 'the vendor mode text sits after the Run end section, so the fixed block is untouched');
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
  ok(Buffer.byteLength(skill) < 13000, 'SKILL.md stays under the 13,000-byte line', String(Buffer.byteLength(skill)));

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

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
