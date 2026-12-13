#!/usr/bin/env node
// build-docx.selftest.mjs - the verifier's own cases for the Word writer of the mysbd skill.
//
//   node build-docx.selftest.mjs [--tmp <folder>] > <log> 2>&1
//
// Everything here is made up: the made-up assessment and design live under ../cases, the output folders are built in a temp folder
// (--tmp, else the system temp folder). No network, no real design, no store. The last line is "N assertions, F failures"; the exit
// code is 1 when F is not 0.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const writerPath = path.join(here, 'build-docx.mjs');
const checkerPath = path.join(here, 'check-docx.mjs');
const reportPath = path.join(here, 'build-report.mjs');
const casesDir = path.join(skillDir, 'cases');
const packsDir = path.join(skillDir, 'packs');
const okOutput = path.join(casesDir, 'ok-design-only', 'output.md');
const okDesign = path.join(casesDir, 'ok-design-only', 'design.md');

const tmpArg = process.argv.indexOf('--tmp');
const tmpRoot = fs.mkdtempSync(path.join(tmpArg > 0 ? path.resolve(process.argv[tmpArg + 1]) : os.tmpdir(), 'mysbd-docx-selftest-'));

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}
function read(p) { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } }
let tmpN = 0;
function fresh() { const d = path.join(tmpRoot, 'c' + (++tmpN)); fs.mkdirSync(d, { recursive: true }); return d; }
function listing(dir) { try { return fs.readdirSync(dir).sort(); } catch { return null; } }
function cli(args) {
  const r = spawnSync(process.execPath, [writerPath, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}

const base = read(okOutput);
const count = (s, re) => (s.match(re) || []).length;

// ---- 0. the writer exists, imports only node: built-ins and says what it is ------------------------------------------------------
ok(fs.existsSync(writerPath), 'build-docx.mjs exists');
ok(fs.existsSync(checkerPath), 'check-docx.mjs exists (the writer is judged by it)');
let lib = null;
let chk = null;
let report = null;
try { lib = await import(pathToFileURL(writerPath).href); } catch (e) { ok(false, 'build-docx.mjs loads', String(e.message || e).split('\n')[0]); }
try { chk = await import(pathToFileURL(checkerPath).href); } catch (e) { ok(false, 'check-docx.mjs loads', String(e.message || e).split('\n')[0]); }
try { report = await import(pathToFileURL(reportPath).href); } catch (e) { ok(false, 'build-report.mjs loads', String(e.message || e).split('\n')[0]); }
ok(!!lib && typeof lib.docxBytes === 'function', 'build-docx.mjs exports docxBytes');
ok(!!lib && typeof lib.buildDocx === 'function', 'build-docx.mjs exports buildDocx');
{
  const src = read(writerPath);
  const specs = [...src.matchAll(/^\s*import\s[^'"\n]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  ok(specs.length > 0 && specs.every((s) => s.startsWith('node:') || s === './build-report.mjs'), 'build-docx.mjs imports only node: built-ins and the report builder, so it adds no package', specs.join(','));
  ok(!/(?<!\w)require\(|(?<!\w)fetch\(|node:https?|node:net|node:dgram|node:dns|XMLHttpRequest|node:zlib/.test(src), 'build-docx.mjs holds no network call and no compression library (the zip is stored, with its own check sum)');
  const region = src.slice(src.indexOf('// docx-begin'), src.indexOf('// docx-end'));
  ok(region.length > 500 && !/(?<![A-Za-z])(import|process|Buffer)(?![A-Za-z])|node:/.test(region), 'the docx region (the lines the page copies) holds no import, no Node call and no Buffer');
}

const mdDoc = (md, branding = true) => lib.docxBytes(md, { branding });
// the parts of a package, read by the checker's own zip reader
function parts(bytes) {
  const z = chk.readZip(bytes);
  const o = {};
  if (z.entries) for (const [k, v] of z.entries) o[k] = new TextDecoder().decode(v);
  return { z, o };
}

if (lib && chk && report && typeof lib.docxBytes === 'function' && typeof chk.readZip === 'function' && typeof chk.checkDocx === 'function') {
  // ---- 1. a package of the right parts, read back ------------------------------------------------------------------------------------
  const branded = mdDoc(base, true);
  const plain = mdDoc(base, false);
  {
    const { z, o } = parts(branded);
    ok(branded instanceof Uint8Array && branded[0] === 0x50 && branded[1] === 0x4b, 'the Word file is a zip package (it starts with PK)');
    ok(z.ok === true, 'the checker reads the package back (every entry, with its check sum)', (z.problems || []).join('; '));
    const names = Object.keys(o).sort();
    const want = ['[Content_Types].xml', '_rels/.rels', 'docProps/core.xml', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/fontTable.xml', 'word/numbering.xml', 'word/settings.xml', 'word/styles.xml'].sort();
    ok(JSON.stringify(names) === JSON.stringify(want), 'the package holds exactly the nine parts of a text-only Word file', names.join(','));
    ok(names.every((n) => /\.(xml|rels)$/.test(n)), 'every part is XML or a relationship list: no image, no binary, no macro, no object');
  }
  // ---- 2. (c) the file passes the checker ---------------------------------------------------------------------------------------------
  {
    const a = chk.checkDocx(branded, { expect: 'branded' });
    const b = chk.checkDocx(plain, { expect: 'plain' });
    ok(a.ok === true, 'the branded file passes check-docx as a branded file', (a.problems || []).join('; '));
    ok(b.ok === true, 'the plain file passes check-docx as a plain file', (b.problems || []).join('; '));
  }
  // ---- 3. (d) the branded file carries the brand and the footer line, the plain one carries neither ----------------------------------
  {
    const B = parts(branded).o;
    const P = parts(plain).o;
    ok(B['word/document.xml'].includes(report.FOOTER_LINE), 'the branded file carries the footer line the HTML report carries');
    ok(!P['word/document.xml'].includes(report.FOOTER_LINE) && !P['word/document.xml'].includes('BrandMark') && !P['word/document.xml'].includes('FooterLine'), 'the plain file carries no footer line and no brand paragraph');
    ok(B['word/document.xml'].includes('w:val="BrandMark"') && />JQiT</.test(B['word/document.xml']), 'the branded file opens with the JQiT wordmark paragraph');
    const colour = lib.DOCX_BRAND_COLOUR;
    ok(/^#[0-9A-F]{6}$/.test(colour || '') && B['word/styles.xml'].includes(colour.slice(1)) && !P['word/styles.xml'].includes(colour.slice(1)), 'the branded styles carry the brand colour and the plain styles do not', String(colour));
    ok(report.htmlPage(base, { branding: true }).includes(colour), 'the brand colour is the one the HTML report uses (no drift between the two writers)');
    ok(B['word/styles.xml'].includes('Space Grotesk') && !P['word/styles.xml'].includes('Space Grotesk'), 'the branded headings use the brand display font; the plain file does not');
    ok(B['word/fontTable.xml'].includes('w:altName') , 'a font the reader may lack names its stand-in in the font table');
    ok(parts(branded).o['word/document.xml'].indexOf('w:val="BrandMark"') < parts(branded).o['word/document.xml'].indexOf('w:val="Heading1"'), 'the wordmark comes before the title, as in the HTML report');
    ok(B['word/document.xml'].lastIndexOf(report.FOOTER_LINE) > B['word/document.xml'].lastIndexOf('<w:tbl>'), 'the footer line is the last text of the branded file');
  }
  // ---- 4. the content, in the order of the HTML report ---------------------------------------------------------------------------------
  {
    const D = parts(branded).o['word/document.xml'];
    const mdTables = count(base, /^\|[\s|:-]+\|\s*$/gm);
    ok(mdTables > 2 && count(D, /<w:tbl>/g) === mdTables, 'every Markdown table is one Word table', `${mdTables} md, ${count(D, /<w:tbl>/g)} docx`);
    const h1 = base.match(/^#\s+(.*?)\s*$/m)[1];
    ok(D.includes(h1) && count(D, /w:val="Heading1"/g) === 1, 'the title is the one Heading 1');
    const h2s = [...base.matchAll(/^##\s+(.*?)\s*$/gm)].map((m) => m[1]);
    ok(h2s.length > 3 && count(D, /w:val="Heading2"/g) === h2s.length, 'every level 2 heading is a Heading 2', `${h2s.length} md, ${count(D, /w:val="Heading2"/g)} docx`);
    ok(D.includes('>Contents<') && h2s.every((h) => D.includes(h)), 'the contents list names every level 2 heading');
    const ci = D.indexOf('>Contents<');
    ok(ci > D.indexOf('w:val="Heading1"') && ci < D.indexOf('w:val="Heading2"'), 'the contents list is after the title and before the first section');
    ok(D.indexOf(h2s[0], D.indexOf('w:val="Heading2"')) > ci, 'the first section follows the contents list');
    const textOf = (xml) => [...xml.matchAll(/<w:t[ >][^<]*|<w:t>[^<]*/g)].map((m) => m[0].replace(/^<w:t[^>]*>/, '')).join(' ');
    const words = textOf(D);
    const probe = ['Parcel Locker Notifier', 'Contents'];
    ok(probe.every((w) => words.includes(w)), 'the text of the assessment is in the file', probe.filter((w) => !words.includes(w)).join(','));
  }
  // ---- 5. the Markdown forms: lists, code, quote, rule, emphasis, escaping ------------------------------------------------------------
  {
    const md = [
      '# A <b>title</b> & more', '', 'Para with **bold**, *italic*, `code <x>` and a [link](http://example.invalid/x) and line.', '',
      '- one', '  - nested', '- two', '', '1. first', '2. second', '', 'Between the lists.', '', '1. again', '',
      '```', 'line 1', '\ttabbed  two  spaces', '', '```', '', '> quoted text', '', '---', '',
      '| a | b |', '|---|---|', '| 1 | x<br>y |', '| 2 |', '',
      'Last one \u0001 with a control and an astral 😀 and a lone \uD800 mark.', '',
    ].join('\n');
    const bytes = mdDoc(md, false);
    const { z, o } = parts(bytes);
    ok(z.ok === true && chk.checkDocx(bytes, { expect: 'plain' }).ok === true, 'a document with every form still passes the checker', (chk.checkDocx(bytes, { expect: 'plain' }).problems || []).join('; '));
    const D = o['word/document.xml'];
    ok(D.includes('A &lt;b&gt;title&lt;/b&gt; &amp; more') && !/<b>/.test(D), 'text is escaped into the XML: an angle bracket in the assessment is text, never a tag');
    ok(/<w:b\/>[^]*?bold/.test(D) && /<w:i\/>[^]*?italic/.test(D) && D.includes('w:val="CodeChar"'), 'bold, italic and code are runs');
    ok(D.includes('link (http://example.invalid/x)') && !D.includes('<w:hyperlink') && !/r:id|r:link|r:embed/.test(D), 'a link is text with its address in brackets, never a Word link (no external reference)');
    ok(!o['word/_rels/document.xml.rels'].includes('External') && !/TargetMode/.test(o['word/_rels/document.xml.rels']), 'no relationship points outside the package');
    ok(count(D, /<w:numPr>/g) >= 6 && count(o['word/numbering.xml'], /<w:num /g) >= 3, 'lists are real Word lists, and each numbered list has its own numbering so it starts at 1');
    ok(/<w:ilvl w:val="1"\/>/.test(D), 'a nested list item sits one level in');
    ok(count(D, /w:val="CodeBlock"/g) === 3, 'each line of a code block is one paragraph, empty lines kept', String(count(D, /w:val="CodeBlock"/g)));
    ok(D.includes('<w:tab/>') && D.includes('xml:space="preserve"'), 'a tab and the spaces in a code line are kept');
    ok(D.includes('w:val="Quote"') && D.includes('quoted text'), 'a quotation has its own style');
    ok(count(D, /<w:tc>/g) === 6 && /w:tblHeader/.test(D), 'a table row short of cells is padded to the header width, and the header row repeats');
    ok(/<w:br\/>/.test(D), 'a line break in a table cell is a Word line break');
    ok(!/[\u0001\uD800]/.test(D) && D.includes('😀') && D.includes('�'), 'a control character and a lone surrogate become the replacement mark, so the XML stays valid; an astral character stays');
    ok(!/<w:fldChar|<w:fldSimple|<w:instrText|<w:drawing|<w:object|<w:altChunk/.test(D), 'no field, picture, object or chunk is written for any Markdown form');
  }
  // ---- 6. the same Markdown gives the same bytes; the options matter ---------------------------------------------------------------------
  {
    const again = mdDoc(base, true);
    ok(Buffer.compare(Buffer.from(branded), Buffer.from(again)) === 0, 'the same Markdown and options make the same bytes twice');
    ok(Buffer.compare(Buffer.from(branded), Buffer.from(plain)) !== 0, 'plain and branded files differ');
    ok(Buffer.compare(Buffer.from(mdDoc(base, true)), Buffer.from(lib.docxBytes(base))) === 0, 'branding is on when the caller says nothing');
    ok(lib.DOCX_FILE === 'mysbd-report.docx', 'the file is called mysbd-report.docx');
  }
  // ---- 7. (e) the skill: the command line makes the same file from the same answer ---------------------------------------------------------
  {
    const out = fresh();
    const r = cli(['--output', okOutput, '--design', okDesign, '--packs', packsDir, '--out-dir', out]);
    ok(r.code === 0 && /verdict: pass/.test(r.out), 'the command line exits 0 with a pass verdict', r.out + r.err);
    ok(JSON.stringify(listing(out)) === JSON.stringify(['mysbd-report.docx']), 'the named folder holds the one Word file and nothing else', String(listing(out)));
    const file = fs.existsSync(path.join(out, 'mysbd-report.docx')) ? fs.readFileSync(path.join(out, 'mysbd-report.docx')) : Buffer.alloc(0);
    ok(Buffer.compare(file, Buffer.from(branded)) === 0, 'the skill writes the same bytes the function makes from the same answer, branded');
    ok(chk.checkDocx(file, { expect: 'branded' }).ok === true, 'the skill\'s file passes check-docx');
    const out2 = fresh();
    const r2 = cli(['--output', okOutput, '--design', okDesign, '--packs', packsDir, '--out-dir', out2, '-plain']);
    const file2 = fs.existsSync(path.join(out2, 'mysbd-report.docx')) ? fs.readFileSync(path.join(out2, 'mysbd-report.docx')) : Buffer.alloc(0);
    ok(r2.code === 0 && Buffer.compare(file2, Buffer.from(plain)) === 0 && chk.checkDocx(file2, { expect: 'plain' }).ok === true, 'with -plain the skill writes the plain file, and it passes check-docx as plain', r2.out + r2.err);
    // the checker of the assessment still guards the door: a text it refuses is never written
    const bad = path.join(fresh(), 'assessment.md');
    fs.writeFileSync(bad, '# Not an assessment\n\nNothing the checker wants.\n');
    const out3 = fresh();
    const r3 = cli(['--output', bad, '--design', okDesign, '--packs', packsDir, '--out-dir', out3]);
    ok(r3.code === 1 && /verdict: refuse/.test(r3.out) && JSON.stringify(listing(out3)) === '[]', 'a refused assessment gives exit 1 and writes no file', r3.out + r3.err);
    const r4 = cli(['--output', okOutput, '--design', okDesign, '--packs', packsDir]);
    ok(r4.code === 2 && /--out-dir is required/.test(r4.out), 'no folder named gives exit 2 and a plain line', r4.out);
    const r5 = cli(['--output', okOutput, '--design', okDesign, '--packs', packsDir, '--out-dir', path.join(skillDir, 'cases')]);
    ok(r5.code === 2 && /inside this skill's own folder/.test(r5.out), 'a folder inside the skill\'s own folder is refused', r5.out);
    const r6 = cli(['--bogus']);
    ok(r6.code === 2 && /unknown option/.test(r6.out), 'an unknown option gives exit 2', r6.out);
  }
  // ---- 8. an independent reader agrees the package is a zip --------------------------------------------------------------------------------
  {
    const dir = fresh();
    fs.writeFileSync(path.join(dir, 'x.docx'), branded);
    // a zip reader that is not ours: the system's own bsdtar (Windows ships it as System32\tar.exe), else bsdtar or unzip on the path
    const winTar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    const readers = [...(fs.existsSync(winTar) ? [[winTar, ['-tf', 'x.docx']]] : []), ['bsdtar', ['-tf', 'x.docx']], ['unzip', ['-l', 'x.docx']]];
    let t = null;
    for (const [cmd, args] of readers) { const r = spawnSync(cmd, args, { encoding: 'utf8', cwd: dir }); if (!r.error) { t = r; break; } }
    if (!t) console.log('NOT RUN independent zip listing (no bsdtar or unzip on this machine)');
    else ok(t.status === 0 && /word\/document\.xml/.test(t.stdout), 'a zip reader that is not ours lists the package and its document part', (t.stdout + t.stderr).slice(0, 200));
  }
  // ---- 9. guard: nothing in the skill's scripts reaches a converter or the network (the same list the report builder's selftest holds) ----------------
  {
    const banned = ['fetch(', 'node:http', 'node:https', 'pandoc', 'libreoffice', 'soffice', 'pdfkit', 'pdf-lib', "require('docx')", "from 'docx'"];
    const text = read(writerPath) + read(checkerPath);
    const hits = banned.filter((b) => text.includes(b));
    ok(hits.length === 0, 'guard: neither new script names a converter, a library or a network call', hits.join(','));
    ok(!/child_process/.test(read(checkerPath)) && count(read(writerPath), /spawnSync\(|child_process/g) === 0, 'guard: neither new script starts a process (the checker of the text is reached through the report builder)');
  }
}

// ---- the one cut rule reaches the Word file, so a chatty reply gives the same file as the clean one -----------------
{
  const chatReply = 'Assessment in progress.\n\n' + base.trimEnd() + '\n\nNo HTML, Word or PowerPoint file was built, because this chat cannot run the build scripts. The Markdown above is the deliverable.\n\nProposed learning: keep the checker strict on the build note.\n';
  const chatty = parts(mdDoc(chatReply, true)).o['word/document.xml'] || '';
  const clean = parts(mdDoc(base, true)).o['word/document.xml'] || '';
  ok(clean.length > 0 && !/Assessment in progress|No HTML, Word or PowerPoint|Proposed learning/.test(chatty), 'the branded Word file holds none of the three chat-only lines');
  ok(chatty.length > 0 && chatty === clean, 'the Word file from a chatty reply is the same document as from the clean reply (one cut rule)');
}

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
