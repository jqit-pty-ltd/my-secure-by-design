#!/usr/bin/env node
// deckcore.check.selftest.mjs - the verifier's own cases for the baked deck engine and the one pinned file beside it.
//
//   node deckcore.check.selftest.mjs > <log> 2>&1
//
// The skill carries the jqit:ppt deck engine as a baked copy in vendor/deckcore/, so the published skill has no live link to a sibling skill.
// A baked copy is a copy that drifts, so this file judges it: the engine files equal what scripts/emit-deckcore.mjs of the ppt skill writes, and
// the one pptxgenjs file (4.0.1, the file the engine draws with) is exactly the file taken from the npm tarball, held by its SHA-256.
// Read only: nothing here is written to the skill. No network, no real design, no store. The last line is "N assertions, F failures"; the
// exit code is 1 when F is not 0.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const pptDir = path.resolve(skillDir, '..', 'ppt');
const vendorDir = path.join(here, 'deckcore');

// the SHA-256 of pptxgen.bundle.js, taken from the npm tarball of pptxgenjs 4.0.1 whose integrity matched what npm publishes
// (sha512-TeJISr8wouAuXw4C1F/mC33xbZs/FuEG6nH9FG1Zj+nuPcGMP5YRHl6X+j3HSUnS1f3at6k75ZZXPMZlA5Lj9A==). The value is read from the pin file beside the bundle (a 64-hex string is
// allowed only there and on the notice's hash line, so it is not written again here); the id-shape scan of the folder holds it a second time, as the one registered hash, so a
// change to the bundle AND its pin file still fails the scan row below.
const PINNED_SHA256 = (fs.readFileSync(path.join(vendorDir, 'pptxgen.bundle.js.sha256'), 'utf8').match(/^[0-9a-f]{64}/) || [''])[0];
const PINNED_SIZE = 460889;

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}
const readBytes = (p) => { try { return fs.readFileSync(p); } catch { return null; } };
const read = (p) => { const b = readBytes(p); return b === null ? '' : b.toString('utf8'); };
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ---- 1. (g) the engine files are the ppt skill's own code, comments removed, and nothing else ---------------------------------------------------
// The skill is public, so the baked copy is the engine's code only: bake-deckcore.mjs asks the engine's own emitter for the files, adds the one layout file the
// emitter does not write yet (measured 2026-12-11: the emitted folder does not load without it), and removes every comment from the three modules the deck needs.
const ENGINE = ['deckcore.mjs', 'diagram-layout.mjs', 'diagram-router-ortho.mjs'];
let bake = null;
try { bake = await import(pathToFileURL(path.join(here, 'bake-deckcore.mjs')).href); } catch (e) { ok(false, 'bake-deckcore.mjs loads', String(e.message || e).split('\n')[0]); }
ok(fs.existsSync(vendorDir) && fs.statSync(vendorDir).isDirectory(), 'vendor/deckcore/ exists');
{
  const held = fs.existsSync(vendorDir) ? fs.readdirSync(vendorDir).filter((f) => /\.(mjs|mts)$/.test(f)).sort() : [];
  ok(JSON.stringify(held) === JSON.stringify([...ENGINE].sort()), 'the baked folder holds exactly the three engine modules the deck needs (no type file)', held.join(','));
}
if (bake) {
  let want = null;
  try { want = bake.bakedNow(); } catch (e) { ok(false, 'the bake step runs (the emitter, the layout file, the strip)', String(e.message || e).split('\n')[0]); }
  for (const name of ENGINE) {
    const mine = read(path.join(vendorDir, name));
    ok(want !== null && mine !== '' && mine === want[name], `vendor/deckcore/${name} equals what the ppt skill's engine gives through the strip step now (emit + strip = baked)`, mine === '' ? 'missing' : 'differs');
  }
  const r = spawnSync(process.execPath, [path.join(here, 'bake-deckcore.mjs'), '--check'], { encoding: 'utf8' });
  ok(r.status === 0 && /verdict: current/.test(r.stdout || ''), 'bake-deckcore.mjs --check reports the baked folder current', `exit ${r.status} :: ${String(r.stdout || r.stderr).split('\n').slice(0, 3).join(' | ')}`);
  // the strip step itself: a comment goes, and what only looks like one stays
  const s = bake.stripComments;
  ok(s('a // x\nb') === 'a\nb' && s('// whole line\ncode') === 'code' && s('/* a */ b').trim() === 'b', 'a line comment, a whole-line comment and a block comment are removed');
  ok(s('const u = "http://x.test/a//b"; // c') === 'const u = "http://x.test/a//b";', 'a // inside a string is kept');
  ok(s("const u = 'a /* not */ b'") === "const u = 'a /* not */ b'", 'a /* inside a string is kept');
  ok(s('const t = `a // ${x /* c */} b // d`;') === 'const t = `a // ${x } b // d`;', 'a template keeps its text, and a comment inside its ${ } goes');
  ok(s('const r = /\\/\\/[/]x/.test(y); // c') === 'const r = /\\/\\/[/]x/.test(y);', 'a regular expression with // and a [/] class is kept');
  ok(s('const q = a / b / c; // c') === 'const q = a / b / c;' && s('const q = (a) / 2; /* c */') === 'const q = (a) / 2;', 'a division is not read as a regular expression');
  ok(s('x = a/**/b') === 'x = a b', 'a block comment between two words leaves a space, so they do not join');
  ok(s(['/**', ' * doc', ' */', 'function f() {}', ''].join('\n')) === 'function f() {}\n', 'a block comment over many lines goes with its lines');
  ok(s(s(['a // x', '/* y */', 'b /* z */ c'].join('\n'))) === s(['a // x', '/* y */', 'b /* z */ c'].join('\n')), 'stripping twice gives what stripping once gives');
  // the baked modules still parse, and the engine they make is the engine the ppt skill ships
  for (const name of ENGINE) {
    const c = spawnSync(process.execPath, ['--check', path.join(vendorDir, name)], { encoding: 'utf8' });
    ok(c.status === 0, `vendor/deckcore/${name} still parses (node --check)`, String(c.stderr).split('\n')[0]);
  }
  {
    let mineMod = null; let theirs = null; let PptxGen = null; let pptCheck = null;
    try {
      mineMod = await import(pathToFileURL(path.join(vendorDir, 'deckcore.mjs')).href);
      theirs = await import(pathToFileURL(path.join(pptDir, 'deckcore.mjs')).href);
      PptxGen = new Function(`${fs.readFileSync(path.join(vendorDir, 'pptxgen.bundle.js'), 'utf8')}\nreturn PptxGenJS;`)();
      pptCheck = await import(pathToFileURL(path.join(pptDir, 'scripts', 'verify-pptx.mjs')).href);
    } catch (e) { ok(false, 'the baked engine, the ppt skill\'s engine and its checker load', String(e.message || e).split('\n')[0]); }
    if (mineMod && theirs && PptxGen && pptCheck) {
      const spec = () => ({
        meta: { organisation: 'Made Up Pty Ltd', classification: 'Draft for review', asOf: '2026-12-02', source: 'made up' },
        slides: [
          { archetype: 'cover', footer: '', title: 'Made Up', subtitle: 'Secure by Design assessment', run: '2026-12-02', classification: 'Draft for review', paperType: 'For Noting' },
          { archetype: 'summary', footer: '', title: 'A finding', lines: ['one line', 'two lines'] },
          { archetype: 'comparison', footer: '', title: 'A table', headers: ['A', 'B'], rows: [['1', '2'], ['3', '4']] },
          { archetype: 'decisions', footer: '', title: 'Decisions requested', items: ['For noting only.'] },
        ],
      });
      const slideXml = async (core) => {
        const deck = await core.buildDeck(spec(), { pptxgen: PptxGen });
        const bytes = Buffer.from(await deck.write({ outputType: 'uint8array' }));
        const z = pptCheck.readZip(bytes);
        return [...z.keys()].filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort().map((k) => z.get(k)().toString('utf8')).join('\n');
      };
      const a = await slideXml(mineMod);
      const b = await slideXml(theirs);
      ok(a.length > 1000 && a === b, 'a deck built by the baked engine has the same slide XML as one built by the ppt skill\'s own engine (the strip changed no behaviour)', `${a.length} / ${b.length}`);
    }
  }
  // what is left in the baked code: no comment lines, and the names and ids of ours that the engine still holds in strings (reported to the architect, not renamed here)
  const NAMES = /Guardi|guardi|huashu|ppt-master|\bT-\d+|\bC\d{3}[a-z]?\b|ruling,? 20\d\d/;
  const left = [];
  for (const name of ENGINE) {
    const lines = read(path.join(vendorDir, name)).split('\n');
    ok(lines[0] === bake.PROVENANCE && lines.slice(1).every((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)), `vendor/deckcore/${name} starts with its provenance line and holds no comment line after it`);
    lines.forEach((l) => { if (NAMES.test(l)) left.push(`${name}:${l.trim().slice(0, 70)}`); });
  }
  // the engine's own source was reworded, so nothing is left to allow: the baked code holds none of these words
  ok(left.length === 0, 'the baked code holds no client name, internal name or ticket id (comments are gone, and the strings of the engine are clean)', left.join(' || '));
}

// ---- 2. the one pinned file: pptxgenjs 4.0.1 -----------------------------------------------------------------------------------------------
const bundlePath = path.join(vendorDir, 'pptxgen.bundle.js');
const bundle = readBytes(bundlePath);
ok(bundle !== null, 'vendor/deckcore/pptxgen.bundle.js exists');
ok(bundle !== null && bundle.length === PINNED_SIZE, `the bundle is ${PINNED_SIZE} bytes`, bundle ? String(bundle.length) : 'missing');
ok(bundle !== null && PINNED_SHA256.length === 64 && sha256(bundle) === PINNED_SHA256, 'the bundle SHA-256 is the one in the pin file (a change to the file fails here)', bundle ? sha256(bundle) : 'missing');
{
  // the registered hash lives in check-output.mjs: the id-shape scan reads this folder clean only while the bundle is that exact file
  const termFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mysbd-scan-')), 'terms.txt');
  fs.writeFileSync(termFile, '# a made-up term that no file of the folder holds\nqzxwvkjhgfdsa\n');
  const scan = spawnSync(process.execPath, [path.join(skillDir, 'scripts', 'check-output.mjs'), 'scan-folder', '--folder', vendorDir, '--terms', termFile], { encoding: 'utf8' });
  ok(scan.status === 0 && /verdict: pass/.test(scan.stdout || ''), 'the id-shape scan reads the vendored folder clean (the bundle is exempt by name and registered SHA-256 only)', String(scan.stdout).trim().split('\n').slice(-2).join(' | '));
  fs.rmSync(path.dirname(termFile), { recursive: true, force: true });
}
{
  const pin = read(path.join(vendorDir, 'pptxgen.bundle.js.sha256')).trim();
  ok(pin === `${PINNED_SHA256}  pptxgen.bundle.js`, 'the pin file beside the bundle holds the same SHA-256 and the file name', pin);
  ok(bundle !== null && read(bundlePath).startsWith('/* PptxGenJS 4.0.1 @'), 'the bundle is version 4.0.1 of pptxgenjs (its own banner)');
}
{
  // the page build and the skill both refuse a bundle that is not the pinned file
  const text = read(path.join(skillDir, 'page', 'build-page.mjs'));
  ok(/pptxgen\.bundle\.js\.sha256/.test(text) && /PINNED|pinned|sha256/.test(text), 'build-page.mjs reads the pin file before it takes the bundle into the page');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mysbd-pin-'));
  try {
    if (fs.existsSync(vendorDir)) fs.cpSync(vendorDir, tmp, { recursive: true });
    const altered = Buffer.concat([bundle || Buffer.alloc(0), Buffer.from('\n// changed\n')]);
    fs.writeFileSync(path.join(tmp, 'pptxgen.bundle.js'), altered);
    let build = null;
    try { build = await import(pathToFileURL(path.join(skillDir, 'page', 'build-page.mjs')).href); } catch { /* the row below fails on its own */ }
    let refused = false;
    let message = '';
    if (build && typeof build.buildPage === 'function') {
      try { build.buildPage({ variant: 'offline', vendorDir: tmp }); } catch (e) { refused = true; message = String(e.message || e); }
    }
    ok(refused && /pptxgen|bundle|pin|SHA/i.test(message), 'a changed bundle fails the offline page build, naming the file', message.slice(0, 160));
    let onlineRefused = false;
    if (build && typeof build.buildPage === 'function') { try { build.buildPage({ variant: 'online', vendorDir: tmp }); } catch { onlineRefused = true; } }
    ok(!onlineRefused, 'the online page build does not read the bundle (the online page does not carry it)');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ---- 2b. the safe form in which the page carries that file (architect decision and the seat's ruling) -------------------------------------
// The page cannot decode at run time (its policy allows no eval), so it carries the file in a reversible form that holds no run of slashes the one-road check reads as a network name.
{
  let safe = null;
  try { safe = await import(pathToFileURL(path.join(here, 'safe-form.mjs')).href); } catch (e) { ok(false, 'safe-form.mjs loads', String(e.message || e).split('\n')[0]); }
  if (safe && bundle !== null) {
    const plain = bundle.toString('utf8');
    const form = safe.toSafeForm(plain);
    ok(safe.fromSafeForm(form) === plain && sha256(Buffer.from(safe.fromSafeForm(form), 'utf8')) === PINNED_SHA256, 'reversing the safe form gives the pinned file byte for byte (same SHA-256 as the pin file)');
    let compiled = true;
    try { new Function(form); } catch { compiled = false; }
    ok(compiled && form.length > plain.length && form.length < plain.length + 400, 'the safe form compiles and is only a few characters longer than the file', `${form.length - plain.length} longer`);
    // the one-road check's own expression for a short network name (generic form): the file reads as such a name, its safe form does not
    const road = /(?:(?<![A-Za-z0-9:/\\])|(?<=\b(?:file|smb|cifs|nfs|afp|ftp|sftp):)|(?<=::))[\\/]{2,4}([A-Za-z0-9_-]+)(?![A-Za-z0-9._-])/i;
    const roads = (t) => t.split('\n').filter((l) => road.test(l)).length;
    ok(roads(plain) > 0 && roads(form) === 0, 'the pinned file holds lines the one-road check reads as a network name, and its safe form holds none', `${roads(plain)} -> ${roads(form)}`);
    // what each break means
    // (the test text is built from parts, so that this file holds no run of slashes before letters for the one-road check to read)
    const bs = String.fromCharCode(92);
    const sl = String.fromCharCode(47);
    const run = sl + sl;
    const inString = `x = "+${run}8ab";`;
    const brokenString = `x = "+${run}${bs}\n8ab";`;
    ok(safe.toSafeForm(inString) === brokenString && safe.fromSafeForm(brokenString) === inString && safe.toSafeForm(`x = "ab${run}8cd";`) === `x = "ab${run}8cd";`, 'a run in a string gets a line continuation after it, the reverse takes it out, and a run after a letter is left as it is');
    const reOpen = `s.replace(/${bs}s+/g, "")`;
    const reSafe = `s.replace(/(?:)${bs}s+/g, "")`;
    ok(safe.toSafeForm(reOpen) === reSafe && safe.fromSafeForm(reSafe) === reOpen, 'the opening of a regular expression gets an empty group, and the reverse takes it out');
    ok(safe.toSafeForm('http://schemas.example.test/a') === 'http://schemas.example.test/a', 'a web address (a colon before the slashes) is left as it is');
    let refused = false;
    try { safe.toSafeForm(`a ${bs}\nb`); } catch { refused = true; }
    ok(refused, 'a text that already holds a backslash and a line feed is refused (the reverse would be ambiguous)');
    // the deck the safe form makes is the deck the file makes
    try {
      const core = await import(pathToFileURL(path.join(vendorDir, 'deckcore.mjs')).href);
      const pptCheck = await import(pathToFileURL(path.join(pptDir, 'scripts', 'verify-pptx.mjs')).href);
      const specOf = () => ({
        meta: { organisation: 'Made Up Pty Ltd', classification: 'Draft for review', asOf: '2026-12-02', source: 'made up' },
        slides: [
          { archetype: 'cover', footer: '', title: 'Made Up', subtitle: 'Secure by Design assessment', run: '2026-12-02', classification: 'Draft for review', paperType: 'For Noting' },
          { archetype: 'summary', footer: '', title: 'A finding', lines: ['one line', 'two lines'] },
          { archetype: 'comparison', footer: '', title: 'A table', headers: ['A', 'B'], rows: [['1', '2'], ['3', '4']] },
          { archetype: 'decisions', footer: '', title: 'Decisions requested', items: ['For noting only.'] },
        ],
      });
      const slidesFrom = async (bundleText) => {
        const Ctor = new Function(`${bundleText}\nreturn PptxGenJS;`)();
        const deck = await core.buildDeck(specOf(), { pptxgen: Ctor });
        const z = pptCheck.readZip(Buffer.from(await deck.write({ outputType: 'uint8array' })));
        return [...z.keys()].filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort().map((k) => z.get(k)().toString('utf8')).join('\n');
      };
      const a = await slidesFrom(form);
      const b = await slidesFrom(plain);
      ok(a.length > 1000 && a === b, 'a deck built with the safe form has the same slide XML as one built with the file itself', `${a.length} / ${b.length}`);
    } catch (e) { ok(false, 'the safe-form deck equivalence row runs', String(e.message || e).split('\n')[0]); }
  }
}

// ---- 3. the notice names what the folder carries --------------------------------------------------------------------------------------------
{
  const notice = read(path.join(vendorDir, 'NOTICE.md'));
  ok(/pptxgenjs/i.test(notice) && /(?<![A-Za-z])MIT(?![A-Za-z])/.test(notice) && /4\.0\.1/.test(notice), 'NOTICE.md names pptxgenjs 4.0.1 and its MIT licence');
  ok(/jszip/i.test(notice) && /dual licen[cs]e/i.test(notice) && /(?<![A-Za-z])MIT(?![A-Za-z])/.test(notice), 'NOTICE.md names jszip inside the bundle, says it is dual-licensed and that the MIT terms are the ones taken');
  ok(notice.includes(PINNED_SHA256) && notice.includes('sha512-TeJISr8wouAuXw4C1F/mC33xbZs/FuEG6nH9FG1Zj+nuPcGMP5YRHl6X+j3HSUnS1f3at6k75ZZXPMZlA5Lj9A=='), 'NOTICE.md records the tarball integrity and the file SHA-256');
  ok(/Permission is hereby granted, free of charge/.test(notice), 'NOTICE.md carries the MIT permission text (the licence asks for it to travel with the file)');
}

console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
