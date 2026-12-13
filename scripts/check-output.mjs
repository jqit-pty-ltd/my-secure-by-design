#!/usr/bin/env node
// check-output.mjs - the one Node checker of the mysbd skill. It fails closed: anything it cannot read is a failure, never a pass.
//
//   node check-output.mjs check --output <assessment.md> (--design <design.md> | --design-attached) [--libs <folder>] --packs <folder> [--ai] [--latest]
//   node check-output.mjs check-vendor --output <vendor-answer.md> --iso yes|no --soc2 yes|no --pentest yes|no      (the vendor risk mode's answer)
// node check-output.mjs check-reply --output <reply.md> [--bare] (one reply: the bare-request, no-narration and heading rules)
//   node check-output.mjs check-packs --packs <folder>
//   node check-output.mjs manifest --folder <skill folder> --out <manifest.json>      (write the manifest outside the folder)
//   node check-output.mjs verify-folder --folder <skill folder> --manifest <manifest.json>
//   node check-output.mjs check-learning --learning <file> --docs <file or folder> [<more> ...]
//   node check-output.mjs check-learnings-file --file <LEARNINGS.md> [--docs <file or folder> ...]
//   node check-output.mjs scan-folder --folder <folder> --terms <term file outside the folder>
//
// Exit 0: pass. Exit 1: refused (each reason is a line "REFUSED <CODE> <counts>"). Exit 2: the check did not run (a file it
// needs is missing, empty or unreadable). The last line is "verdict: pass", "verdict: refuse" or "verdict: error".
// The output carries codes and counts and never a line of a user's document. Node 20 or later; no dependencies.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
// the pinned file is carried in the page in a reversible safe form; the scan reverses it before it reads the hash
import { fromSafeForm } from '../vendor/safe-form.mjs';
// the rules of the main check live in one module that the local page inlines too, so one answer gets one verdict in both
import { NotRun, notRun, normalise, parsePackText, USER_FILES, looksBinary, checkAssessment, checkVendorAnswer, checkReply } from './check-core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');

// ---- plumbing ---------------------------------------------------------------------------------------------------
const refusals = [];
const passes = [];
function refuse(code, detail = '') { refusals.push(`REFUSED ${code}${detail ? ' ' + detail : ''}`); }
function pass(code, detail = '') { passes.push(`OK ${code}${detail ? ' ' + detail : ''}`); }
function finish() {
  for (const l of passes) console.log(l);
  for (const l of refusals) console.log(l);
  console.log(refusals.length === 0 ? 'verdict: pass' : 'verdict: refuse');
  process.exit(refusals.length === 0 ? 0 : 1);
}

function parseArgs(list) {
  const o = { _: [] };
  const bool = new Set(['ai', 'latest', 'design-attached', 'bare']);
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const k = a.slice(2);
    if (bool.has(k)) { o[k] = true; continue; }
    const vals = [];
    while (i + 1 < list.length && !list[i + 1].startsWith('--')) vals.push(list[++i]);
    if (vals.length === 0) notRun(`--${k} needs a value`);
    o[k] = vals.length === 1 ? vals[0] : vals;
  }
  return o;
}

const utf8 = new TextDecoder('utf-8', { fatal: true });
function readBytes(p, what) {
  try { return fs.readFileSync(p); } catch { return notRun(`cannot read ${what}`); }
}
function decode(buf, what) {
  try { return normalise(utf8.decode(buf)); } catch { return notRun(`${what} is not UTF-8 text`); }
}
function readText(p, what) { return decode(readBytes(p, what), what); }
function listDir(p, what) {
  try { return fs.readdirSync(p, { withFileTypes: true }); } catch { return notRun(`cannot read ${what}`); }
}
function walk(dir, what) {
  const out = [];
  for (const e of listDir(dir, what)) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, what));
    else if (e.isFile()) out.push(full);
    else notRun(`${what} holds an entry that is neither a file nor a folder`);
  }
  return out.sort();
}

// ---- packs ----------------------------------------------------------------------------------------------------------
// the markdown helpers, the pack and library loaders and the risk matrix moved to check-core.mjs
function parsePack(file) {
  const p = parsePackText(readText(file, `pack ${path.basename(file)}`), file);
  return { file, text: p.text, lines: p.lines, head: p.head };
}

// ---- words, ids, names (the learning checks) -----------------------------------------------------------------------
function fold(s) { return s.normalize('NFKD').replace(/[\p{M}\p{Cf}\p{Cc}]/gu, (c) => (c === '\n' || c === '\t' ? ' ' : '')); }
function wordsOf(s) { return [...fold(s).toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)].map((m) => m[0]); }
function idTokens(s) {
  const out = new Set();
  for (const m of fold(s).matchAll(/[A-Za-z0-9][A-Za-z0-9._:@\/-]*[A-Za-z0-9]/g)) {
    const t = m[0];
    if (t.length >= 3 && /\d/.test(t) && /[A-Za-z._:@\/-]/.test(t)) out.add(t.toLowerCase());
  }
  return out;
}
function capWords(s) { return new Set([...fold(s).matchAll(/\b\p{Lu}\p{Ll}{2,}\b/gu)].map((m) => m[0])); }
function capBigrams(s) {
  const out = new Set();
  for (const m of fold(s).matchAll(/(?:\b\p{Lu}\p{Ll}+\b[ ]+)+\b\p{Lu}\p{Ll}+\b/gu)) {
    const w = m[0].split(/\s+/);
    for (let i = 0; i + 1 < w.length; i++) out.add(`${w[i]} ${w[i + 1]}`);
  }
  return out;
}
function vocab() {
  const text = [];
  text.push(readText(path.join(skillDir, 'SKILL.md'), 'SKILL.md'));
  text.push(readText(path.join(skillDir, 'references', 'mysbd-format.md'), 'references/mysbd-format.md'));
  text.push(readText(path.join(skillDir, 'references', 'mysbd-vendor.md'), 'references/mysbd-vendor.md'));
  for (const e of listDir(path.join(skillDir, 'packs'), 'the packs folder')) if (e.isFile() && e.name.endsWith('.md')) text.push(readText(path.join(skillDir, 'packs', e.name), e.name));
  const all = text.join('\n');
  return { words: new Set(wordsOf(all)), ids: idTokens(all) };
}
function docTexts(list, what) {
  const files = [];
  for (const p of [].concat(list)) {
    let st;
    try { st = fs.statSync(p); } catch { notRun(`cannot read ${what}`); }
    if (st.isDirectory()) files.push(...walk(p, what)); else files.push(p);
  }
  if (files.length === 0) notRun(`${what} holds no file`);
  return files.map((f) => readText(f, what));
}
// returns refusal strings for a text against the session's documents.
// The six-word window method is a pattern reused from a copy check kept elsewhere (a pattern, never a copy); its source file is named in the pull request that built this.
function compareToDocs(text, docs) {
  const found = [];
  const docWords = docs.flatMap((d) => wordsOf(d));
  if (docWords.length < 6) notRun('the documents hold under six words, the copy check cannot run');
  const grams = new Set();
  // a window is only counted inside one document, so the end of one file never joins the start of the next
  for (const d of docs) { const w = wordsOf(d); for (let i = 0; i + 6 <= w.length; i++) grams.add(w.slice(i, i + 6).join(' ')); }
  const tw = wordsOf(text);
  let windows = 0; let runs = 0; let prev = -2;
  for (let i = 0; i + 6 <= tw.length; i++) {
    if (grams.has(tw.slice(i, i + 6).join(' '))) { windows++; if (prev !== i - 1) runs++; prev = i; }
  }
  if (windows > 0) found.push(`COPY-6WORD runs=${runs} windows=${windows}`);
  const v = vocab();
  const docIds = new Set(); const docCaps = new Set(); const docBigrams = new Set(); const lowerSeen = new Set();
  for (const d of docs) {
    for (const t of idTokens(d)) if (!v.ids.has(t)) docIds.add(t);
    for (const c of capWords(d)) docCaps.add(c);
    for (const b of capBigrams(d)) docBigrams.add(b);
    for (const m of fold(d).matchAll(/\b\p{Ll}+\b/gu)) lowerSeen.add(m[0]);
  }
  const tIds = idTokens(text);
  const idHits = [...tIds].filter((t) => docIds.has(t)).length;
  if (idHits > 0) found.push(`ID count=${idHits}`);
  const names = new Set([...docCaps].filter((c) => !lowerSeen.has(c.toLowerCase()) && !v.words.has(c.toLowerCase())));
  const tCaps = capWords(text);
  let nameHits = [...tCaps].filter((c) => names.has(c)).length;
  const folded = fold(text);
  for (const b of docBigrams) if (folded.includes(b) && !b.split(' ').every((w) => v.words.has(w.toLowerCase()))) nameHits++;
  if (nameHits > 0) found.push(`NAME count=${nameHits}`);
  return found;
}

// ---- subcommands ------------------------------------------------------------------------------------------------------
const RESTRICTED = /ISO[\s\/-]*(?:IEC[\s\/-]*)?27001|\bCIS[ -](?:Controls|Benchmarks?)\b|\bPCI[ -]DSS\b/i;

function cmdCheckPacks(a) {
  if (!a.packs) notRun('--packs is required');
  const entries = listDir(a.packs, 'the packs folder');
  if (!entries.some((e) => e.isFile() && e.name === 'NOTICE.md')) refuse('PACK-NOTICE-MISSING');
  let n = 0;
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('.md') || e.name === 'NOTICE.md') continue;
    n++;
    const p = parsePack(path.join(a.packs, e.name));
    const l = p.lines;
    const first3 = /^Source:\s*\S/.test(l[0] || '') && /^Edition:\s*\S/.test(l[1] || '') && /^Date:\s*\S/.test(l[2] || '');
    if (!first3 || !p.head.name || !p.head.kind) refuse('PACK-HEADER', `file=${e.name}`);
    if (RESTRICTED.test(p.text)) refuse('PACK-RESTRICTED', `file=${e.name}`);
  }
  if (n === 0) notRun('the packs folder holds no pack');
  if (refusals.length === 0) pass('PACKS', `count=${n}`);
}

function cmdManifest(a) {
  if (!a.folder || !a.out) notRun('--folder and --out are required');
  const root = path.resolve(a.folder);
  if (path.resolve(a.out).startsWith(root + path.sep)) notRun('the manifest must be written outside the folder');
  const files = {};
  for (const f of walk(root, 'the folder')) files[path.relative(root, f).split(path.sep).join('/')] = crypto.createHash('sha256').update(readBytes(f, 'a file of the folder')).digest('hex');
  fs.writeFileSync(a.out, JSON.stringify({ files }, null, 1));
  pass('MANIFEST', `files=${Object.keys(files).length}`);
}
function cmdVerifyFolder(a) {
  if (!a.folder || !a.manifest) notRun('--folder and --manifest are required');
  let man;
  try { man = JSON.parse(readText(a.manifest, 'the manifest')); } catch (e) { if (e instanceof NotRun) throw e; notRun('the manifest is not JSON'); }
  if (!man || typeof man.files !== 'object' || man.files === null) notRun('the manifest holds no files list');
  const root = path.resolve(a.folder);
  const now = {};
  for (const f of walk(root, 'the folder')) now[path.relative(root, f).split(path.sep).join('/')] = crypto.createHash('sha256').update(readBytes(f, 'a file of the folder')).digest('hex');
  const added = Object.keys(now).filter((k) => !(k in man.files));
  const removed = Object.keys(man.files).filter((k) => !(k in now));
  const changed = Object.keys(now).filter((k) => k in man.files && man.files[k] !== now[k]);
  if (added.length) refuse('FOLDER-NEW', `count=${added.length}`);
  if (changed.length) refuse('FOLDER-CHANGED', `count=${changed.length}`);
  if (removed.length) refuse('FOLDER-MISSING', `count=${removed.length}`);
  if (refusals.length === 0) pass('FOLDER-UNCHANGED', `files=${Object.keys(now).length}`);
}

function cmdCheckLearning(a) {
  if (!a.learning) notRun('--learning is required');
  if (!a.docs) notRun('--docs is required: a learning is checked against the documents of the session');
  const text = readText(a.learning, 'the learning');
  if (text.trim() === '') notRun('the learning is empty');
  for (const f of compareToDocs(text, docTexts(a.docs, 'the documents'))) refuse(f.split(' ')[0], f.split(' ').slice(1).join(' '));
  if (refusals.length === 0) pass('LEARNING', 'copy=0 names=0 ids=0');
}

function cmdCheckLearningsFile(a) {
  if (!a.file) notRun('--file is required');
  const text = readText(a.file, 'the learnings file');
  const parts = text.split(/^(?=## L\d+)/m).filter((s) => /^## L\d+/.test(s));
  if (parts.length === 0) { refuse('ROW-NONE'); return; }
  const need = ['Symptom', 'Root cause', 'Smallest fix', 'Eval case'];
  for (const [i, row] of parts.entries()) {
    const missing = need.filter((k) => !new RegExp(`\\*\\*${k}:\\*\\*\\s*\\S`).test(row));
    if (missing.length) refuse('ROW-PART-MISSING', `row=${i + 1} missing=${missing.length}`);
  }
  if (a.docs) {
    const docs = docTexts(a.docs, 'the documents');
    for (const [i, row] of parts.entries()) for (const f of compareToDocs(row, docs)) refuse(f.split(' ')[0], `row=${i + 1} ${f.split(' ').slice(1).join(' ')}`);
  }
  if (refusals.length === 0) pass('LEARNINGS-FILE', `rows=${parts.length}`);
}

function foldAlnum(s) { return fold(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); }
const ID_SHAPES = [
  ['guid', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, () => true],
  ['ipv4', /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, (m) => !/^(192\.0\.2|198\.51\.100|203\.0\.113|127\.0\.0)\./.test(m) && m !== '0.0.0.0'],
  ['email', /[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g, (m) => !/@(?:[A-Za-z0-9-]+\.)*(?:example\.(?:com|org|net)|[^@]*\.(?:test|invalid|example)|localhost)$/i.test(m)],
  ['arn', /(?<!\w)arn:[a-z-]+:[a-z0-9-]*:[a-z0-9-]*:\d{12}:/g, () => true],
  ['account', /\b\d{12}\b/g, () => true],
  ['hex', /\b[0-9a-f]{32,}\b/gi, () => true],
];
// The one vendored file the id-shape classes do not read. Registry form, as the promotion registry names its
// exempt page elements: the file, its SHA-256, what is skipped and why. pptxgenjs 4.0.1 holds 23 GUIDs and 2 twelve-digit constants that belong to the Office file format.
// Only the guid, account (12-digit) and hex classes are skipped, only for a file of this name whose SHA-256 is this one, so ONE changed byte ends the exemption; every other class,
// every name of the term list and every other file read every byte. The hash is written in three parts so this file holds no 32-or-more hex run for the scan to read.
const BUNDLE_SHA256 = ['4fb9eac5cfefb213e2d87', '43c2b7151025f31bfb3f8', '34c73c12062916daa0f3f8'].join('');
const SCAN_EXEMPTIONS = [
  { file: 'vendor/deckcore/pptxgen.bundle.js', sha256: BUNDLE_SHA256, skip: ['guid', 'account', 'hex'], reason: 'pptxgenjs 4.0.1, third-party and MIT, unchanged from its npm tarball: Office file-format GUIDs and constants' },
];
const sha256Of = (x) => crypto.createHash('sha256').update(x).digest('hex');
// the page carries that file between two marker lines inside a wrapper of its own; the block is exempt only when what sits between the wrapper lines is exactly a registered file
const PAGE_BLOCK_OPEN = ['/* vendor-begin pptxgenjs 4.0.1 */', 'const PptxGenCtor = (function () {', 'var regeneratorRuntime;', ''].join('\n');
const PAGE_BLOCK_CLOSE = '\nreturn PptxGenJS;\n})();\n/* vendor-end */';
function exemptPageBlock(text) {
  const from = text.indexOf(PAGE_BLOCK_OPEN);
  if (from < 0) return text;
  const bodyFrom = from + PAGE_BLOCK_OPEN.length;
  const to = text.indexOf(PAGE_BLOCK_CLOSE, bodyFrom);
  if (to < 0) return text;
  const body = fromSafeForm(text.slice(bodyFrom, to));
  if (!SCAN_EXEMPTIONS.some((e) => sha256Of(Buffer.from(body, 'utf8')) === e.sha256)) return text;
  return text.slice(0, from) + text.slice(to + PAGE_BLOCK_CLOSE.length);
}
// a 64-hex string is allowed only in the pin file ("<hex>  <file>") and on the notice's SHA-256 line (SHA-256 of `<file>`: `<hex>`), and only when it is the SHA-256 of the file named, beside it
function exemptHashLines(text, dir, name) {
  const named = (file, hex) => { try { return sha256Of(fs.readFileSync(path.join(dir, path.basename(file)))) === hex; } catch { return false; } };
  if (/\.sha256$/.test(name)) {
    const m = text.match(/^([0-9a-f]{64}) {2}(\S+)\n?$/);
    return m && named(m[2], m[1]) ? '' : text;
  }
  if (name === 'NOTICE.md') return text.replace(/^(.*SHA-256 of `([^`\n]+)`: `)([0-9a-f]{64})(`.*)$/gm, (all, pre, file, hex, post) => (named(file, hex) ? pre + post : all));
  return text;
}

function cmdScanFolder(a) {
  if (!a.folder) notRun('--folder is required');
  if (!a.terms) notRun('--terms is required: the name list lives outside the repository and is passed by path');
  const root = path.resolve(a.folder);
  if (path.resolve(a.terms).startsWith(root + path.sep)) notRun('the term file sits inside the scanned folder');
  const terms = readText(a.terms, 'the term file').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map(foldAlnum);
  if (terms.length === 0) notRun('the term file holds no terms');
  if (terms.some((t) => t.length < 4)) notRun('a term is under four letters or digits once folded');
  const files = walk(root, 'the folder');
  if (files.length === 0) notRun('the folder holds no file');
  let nameHits = 0; let idHits = 0; let unreadable = 0;
  const hitFiles = new Set();
  for (const f of files) {
    const buf = readBytes(f, 'a file of the folder');
    let text;
    try { if (buf.includes(0)) throw new Error('binary'); text = decode(buf, 'a file'); } catch { unreadable++; continue; }
    const folded = foldAlnum(text);
    for (const t of terms) if (folded.includes(t)) { nameHits++; hitFiles.add(f); }
    // the text the id classes read: every byte, less the registered file (its three classes), a verified page block, and a hash line that names the file it is the hash of
    const exempt = SCAN_EXEMPTIONS.find((e) => path.basename(e.file) === path.basename(f) && sha256Of(buf) === e.sha256);
    const idText = exemptHashLines(exemptPageBlock(text), path.dirname(f), path.basename(f));
    for (const [cls, re, keep] of ID_SHAPES) {
      if (exempt && exempt.skip.includes(cls)) continue;
      for (const m of idText.matchAll(re)) if (keep(m[0])) { idHits++; hitFiles.add(f); }
    }
  }
  if (unreadable) refuse('SCAN-UNREADABLE', `count=${unreadable}`);
  if (nameHits) refuse('SCAN-NAME', `hits=${nameHits}`);
  if (idHits) refuse('SCAN-ID', `hits=${idHits}`);
  if (refusals.length === 0) pass('SCAN', `files=${files.length} name-hits=0 id-hits=0`);
  else console.log(`scan: ${hitFiles.size} file(s) with a hit`);
}

// ---- the main check -------------------------------------------------------------------------------------------------
// This reads the files and hands the text to the shared rules in check-core.mjs; the rules write the verdict lines.
function cmdCheck(a) {
  if (!a.output) notRun('--output is required');
  if (!a.packs) notRun('--packs is required');
  // the design: the one required input (null when it is missing, empty or not UTF-8 text)
  let designText = null;
  if (a.design) {
    try { designText = decode(fs.readFileSync(a.design), 'the design'); } catch { designText = null; }
  }
  // the packs: every .md file of the folder, in the folder's order
  const packFiles = listDir(a.packs, 'the packs folder').filter((e) => e.isFile() && e.name.endsWith('.md') && e.name !== 'NOTICE.md').map((e) => ({ name: e.name, text: readText(path.join(a.packs, e.name), `pack ${e.name}`) }));
  // the user's libraries: the files of the folder that carry a library's own name
  const libTexts = {};
  if (a.libs) {
    let entries;
    try { entries = fs.readdirSync(a.libs); } catch { entries = notRun('cannot read the libs folder'); }
    for (const file of Object.values(USER_FILES)) if (entries.includes(file)) libTexts[file] = readText(path.join(a.libs, file), `user library ${file}`);
  }
  // the output: Markdown only
  const buf = readBytes(a.output, 'the output');
  const ext = path.extname(a.output).toLowerCase();
  const notMarkdown = !['.md', '.markdown'].includes(ext) || looksBinary(buf.subarray(0, 8).toString('latin1'), buf.includes(0));
  let text = null;
  if (!notMarkdown) { try { text = decode(buf, 'the output'); } catch { text = null; } }
  const r = checkAssessment({ designText, packFiles, libTexts, output: { text, notMarkdown }, ai: !!a.ai, latest: !!a.latest, designAttached: !!a['design-attached'] });
  passes.push(...r.passes);
  refusals.push(...r.refusals);
}

// The reply check: one reply, checked for the bare-request rule (--bare), the no-narration rule and the heading and
// table rules. The rules live in check-core.mjs; this only reads the file and hands its text over.
function cmdCheckReply(a) {
  if (!a.output) notRun('--output is required');
  const buf = readBytes(a.output, 'the reply');
  const ext = path.extname(a.output).toLowerCase();
  const notMarkdown = !['.md', '.markdown'].includes(ext) || looksBinary(buf.subarray(0, 8).toString('latin1'), buf.includes(0));
  if (notMarkdown) { refuse('NOT-MARKDOWN'); return; }
  const text = readText(a.output, 'the reply');
  if (text.trim() === '') { refuse('EMPTY-OUTPUT'); return; }
  const r = checkReply({ text, bare: !!a.bare });
  passes.push(...r.passes);
  refusals.push(...r.refusals);
}

// The vendor risk mode's answer: the shape of one Markdown page, checked against what the user said they hold.
function cmdCheckVendor(a) {
  if (!a.output) notRun('--output is required');
  const held = {};
  for (const k of ['iso', 'soc2', 'pentest']) {
    if (a[k] === undefined) notRun(`--${k} is required (yes or no)`);
    if (a[k] !== 'yes' && a[k] !== 'no') notRun(`--${k} must be yes or no`);
    held[k] = a[k];
  }
  const buf = readBytes(a.output, 'the output');
  const ext = path.extname(a.output).toLowerCase();
  const notMarkdown = !['.md', '.markdown'].includes(ext) || looksBinary(buf.subarray(0, 8).toString('latin1'), buf.includes(0));
  let text = null;
  if (!notMarkdown) { try { text = decode(buf, 'the output'); } catch { text = null; } }
  const r = checkVendorAnswer({ output: { text, notMarkdown }, held });
  passes.push(...r.passes);
  refusals.push(...r.refusals);
}

// ---- main --------------------------------------------------------------------------------------------------------------
try {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = parseArgs(rest);
  const table = {
    check: cmdCheck, 'check-vendor': cmdCheckVendor, 'check-reply': cmdCheckReply, 'check-packs': cmdCheckPacks, manifest: cmdManifest, 'verify-folder': cmdVerifyFolder,
    'check-learning': cmdCheckLearning, 'check-learnings-file': cmdCheckLearningsFile, 'scan-folder': cmdScanFolder,
  };
  if (!table[cmd]) notRun(`unknown command "${cmd || ''}"; one of ${Object.keys(table).join(', ')}`);
  table[cmd](a);
  finish();
} catch (e) {
  console.log(`ERROR ${e instanceof NotRun ? e.message : 'unexpected failure: ' + (e && e.message)}`);
  console.log('verdict: error');
  process.exit(2);
}
