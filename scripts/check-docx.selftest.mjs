#!/usr/bin/env node
// check-docx.selftest.mjs - the verifier's own cases for the Word file checker of the mysbd skill.
//
//   node check-docx.selftest.mjs [--tmp <folder>] > <log> 2>&1
//
// A good file, then one broken file for each fault the checker names. Everything is made up and built in memory (the folder is only for the
// command line rows). No network, no real design, no store. The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const checkerPath = path.join(here, 'check-docx.mjs');
const writerPath = path.join(here, 'build-docx.mjs');
const okOutput = path.join(skillDir, 'cases', 'ok-design-only', 'output.md');

const tmpArg = process.argv.indexOf('--tmp');
const tmpRoot = fs.mkdtempSync(path.join(tmpArg > 0 ? path.resolve(process.argv[tmpArg + 1]) : os.tmpdir(), 'mysbd-checkdocx-selftest-'));

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}
const enc = (s) => new TextEncoder().encode(s);
const dec = (b) => new TextDecoder().decode(b);

ok(fs.existsSync(checkerPath), 'check-docx.mjs exists');
let chk = null;
let lib = null;
try { chk = await import(pathToFileURL(checkerPath).href); } catch (e) { ok(false, 'check-docx.mjs loads', String(e.message || e).split('\n')[0]); }
try { lib = await import(pathToFileURL(writerPath).href); } catch (e) { ok(false, 'build-docx.mjs loads', String(e.message || e).split('\n')[0]); }
{
  const src = fs.existsSync(checkerPath) ? fs.readFileSync(checkerPath, 'utf8') : '';
  const specs = [...src.matchAll(/^\s*import\s[^'"\n]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  ok(specs.length > 0 && specs.every((s) => s.startsWith('node:') || s === './build-report.mjs'), 'check-docx.mjs imports only node: built-ins and the report builder, so it adds no package', specs.join(','));
  ok(!/(?<!\w)require\(|(?<!\w)fetch\(|node:https?|node:net|node:dgram|node:dns|XMLHttpRequest|child_process/.test(src), 'check-docx.mjs holds no network call and starts no process');
}

if (chk && lib && typeof chk.checkDocx === 'function' && typeof chk.readZip === 'function' && typeof lib.docxBytes === 'function' && typeof lib.zipStore === 'function') {
  const md = fs.readFileSync(okOutput, 'utf8');
  const good = lib.docxBytes(md, { branding: true });
  const goodPlain = lib.docxBytes(md, { branding: false });
  const entriesOf = (bytes) => { const z = chk.readZip(bytes); return [...z.entries].map(([name, data]) => ({ name, data })); };
  // a package made from the good one with one change: edit(entries) returns the entries to write
  const variant = (edit, base = good) => lib.zipStore(edit(entriesOf(base)));
  const put = (list, name, text) => { const e = list.find((x) => x.name === name); if (e) e.data = enc(text); else list.push({ name, data: enc(text) }); return list; };
  const textOf = (list, name) => dec(list.find((x) => x.name === name).data);
  const problemsOf = (bytes, opts) => chk.checkDocx(bytes, opts).problems || [];
  const refuses = (label, bytes, pattern, opts) => {
    const r = chk.checkDocx(bytes, opts);
    ok(r.ok === false && (r.problems || []).some((p) => pattern.test(p)), label, JSON.stringify(r.problems || []).slice(0, 200));
  };

  // ---- 1. the good files pass --------------------------------------------------------------------------------------------------------
  ok(chk.checkDocx(good, { expect: 'branded' }).ok === true && chk.checkDocx(good).ok === true, 'a good branded file passes, asked as branded or as anything', problemsOf(good, { expect: 'branded' }).join('; '));
  ok(chk.checkDocx(goodPlain, { expect: 'plain' }).ok === true && chk.checkDocx(goodPlain).ok === true, 'a good plain file passes, asked as plain or as anything', problemsOf(goodPlain, { expect: 'plain' }).join('; '));
  // a file a real Word run would save has deflated entries: they are read, never refused for the method alone
  {
    const deflated = (() => {
      const list = entriesOf(good);
      const parts = [];
      const central = [];
      let offset = 0;
      const u16 = (n) => Uint8Array.of(n & 255, (n >> 8) & 255);
      const u32 = (n) => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24);
      const cat = (...a) => Buffer.concat(a.map((x) => Buffer.from(x)));
      for (const e of list) {
        const data = zlib.deflateRawSync(Buffer.from(e.data));
        const name = enc(e.name);
        const crc = zlib.crc32 ? zlib.crc32(Buffer.from(e.data)) : lib.zipCrc32(e.data);
        const local = cat(u32(0x04034b50), u16(20), u16(0x0800), u16(8), u16(0), u16(0x21), u32(crc), u32(data.length), u32(e.data.length), u16(name.length), u16(0), name, data);
        central.push(cat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(8), u16(0), u16(0x21), u32(crc), u32(data.length), u32(e.data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name));
        parts.push(local);
        offset += local.length;
      }
      const cd = Buffer.concat(central);
      return new Uint8Array(cat(...parts, cd, u32(0x06054b50), u16(0), u16(0), u16(list.length), u16(list.length), u32(cd.length), u32(offset), u16(0)));
    })();
    ok(chk.checkDocx(deflated, { expect: 'branded' }).ok === true, 'a package with deflated entries is read and passes', problemsOf(deflated, { expect: 'branded' }).join('; '));
  }

  // ---- 2. the package: one broken file for each fault of the zip ------------------------------------------------------------------------
  refuses('a file that is not a zip is refused', enc('this is plain text, not a Word file'), /not a zip/i);
  refuses('an empty file is refused', new Uint8Array(0), /not a zip/i);
  {
    const bad = Uint8Array.from(good);
    // flip one byte inside the stored document part: its check sum no longer matches
    const at = Buffer.from(good).indexOf(Buffer.from('<w:document'));
    bad[at + 3] ^= 0x01;
    refuses('a part whose bytes do not match its check sum is refused', bad, /check sum|crc/i);
  }
  refuses('a package cut short is refused', good.slice(0, good.length - 30), /not a zip|central|end of/i);
  refuses('a missing content-types part is refused', variant((l) => l.filter((e) => e.name !== '[Content_Types].xml')), /\[Content_Types\]\.xml/);
  refuses('a missing document part is refused', variant((l) => l.filter((e) => e.name !== 'word/document.xml')), /word\/document\.xml/);
  refuses('a part name that climbs out of the package is refused', variant((l) => put(l, '../evil.xml', '<a/>')), /part name|unsafe/i);
  refuses('an absolute part name is refused', variant((l) => put(l, '/word/x.xml', '<a/>')), /part name|unsafe/i);
  refuses('a part name with a back slash is refused', variant((l) => put(l, 'word\\x.xml', '<a/>')), /part name|unsafe/i);
  refuses('two parts with one name are refused', variant((l) => { l.push({ name: 'word/styles.xml', data: enc('<a/>') }); return l; }), /twice|duplicate/i);
  refuses('a package of too many parts is refused', variant((l) => { for (let i = 0; i < 300; i++) l.push({ name: `word/extra${i}.xml`, data: enc('<a/>') }); return l; }), /too many/i);

  // ---- 3. the XML of every part ---------------------------------------------------------------------------------------------------------
  refuses('a part that is not well-formed XML is refused (a tag never closed)', variant((l) => put(l, 'word/document.xml', textOf(l, 'word/document.xml').replace('</w:body>', ''))), /well-formed|not closed|mismatch/i);
  refuses('a part with a mismatched tag is refused', variant((l) => put(l, 'word/styles.xml', textOf(l, 'word/styles.xml').replace('</w:styles>', '</w:style>'))), /well-formed|mismatch/i);
  refuses('a part with an unknown entity is refused', variant((l) => put(l, 'word/document.xml', textOf(l, 'word/document.xml').replace('<w:t', '<w:t>&nbsp;</w:t><w:t'))), /entity/i);
  refuses('a part with a control character is refused', variant((l) => put(l, 'word/document.xml', textOf(l, 'word/document.xml').replace('<w:body>', '<w:body>\u0001'))), /character|control/i);
  refuses('a document type declaration is refused (no entity tricks)', variant((l) => put(l, 'word/document.xml', '<!DOCTYPE x [<!ENTITY a "b">]>' + textOf(l, 'word/document.xml'))), /doctype|entity/i);
  refuses('a part with a duplicate attribute is refused', variant((l) => put(l, 'word/document.xml', textOf(l, 'word/document.xml').replace('<w:body>', '<w:body w:a="1" w:a="2">'))), /attribute/i);
  refuses('a part with two roots is refused', variant((l) => put(l, 'word/settings.xml', textOf(l, 'word/settings.xml') + '<w:extra/>')), /root|well-formed/i);

  // ---- 4. nothing that reaches outside, runs, or hides ---------------------------------------------------------------------------------
  const rels = (inner) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${inner}</Relationships>`;
  const docRels = (l) => textOf(l, 'word/_rels/document.xml.rels');
  refuses('an external relationship is refused', variant((l) => put(l, 'word/_rels/document.xml.rels', docRels(l).replace('</Relationships>', '<Relationship Id="rX" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="http://example.invalid/" TargetMode="External"/></Relationships>'))), /external/i);
  refuses('an external template is refused', variant((l) => put(l, 'word/_rels/document.xml.rels', docRels(l).replace('</Relationships>', '<Relationship Id="rX" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/attachedTemplate" Target="file:///x.dotm" TargetMode="External"/></Relationships>'))), /external/i);
  refuses('a relationship to an address that is not a part is refused', variant((l) => put(l, 'word/_rels/document.xml.rels', docRels(l).replace('</Relationships>', '<Relationship Id="rX" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="https://example.invalid/s.xml"/></Relationships>'))), /target|address|outside/i);
  refuses('a macro part is refused', variant((l) => { l.push({ name: 'word/vbaProject.bin', data: enc('MACRO') }); return l; }), /macro|vba|part type/i);
  refuses('a macro content type is refused', variant((l) => put(l, '[Content_Types].xml', textOf(l, '[Content_Types].xml').replace('wordprocessingml.document.main+xml', 'ms-word.document.macroEnabled.main+xml'))), /macro/i);
  refuses('an embedded object part is refused', variant((l) => { l.push({ name: 'word/embeddings/oleObject1.bin', data: enc('OLE') }); return l; }), /embed|object|part type/i);
  refuses('an object relationship is refused', variant((l) => put(l, 'word/_rels/document.xml.rels', docRels(l).replace('</Relationships>', '<Relationship Id="rX" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/oleObject" Target="embeddings/o.xml"/></Relationships>'))), /relationship of a type|object/i);
  refuses('an image part is refused (the file is text only)', variant((l) => { l.push({ name: 'word/media/image1.png', data: Uint8Array.of(0x89, 0x50, 0x4e, 0x47) }); return l; }), /part type|image|media/i);
  refuses('a script part is refused', variant((l) => { l.push({ name: 'word/script.js', data: enc('alert(1)') }); return l; }), /part type|script/i);
  const docWith = (l, xml) => put(l, 'word/document.xml', textOf(l, 'word/document.xml').replace('<w:sectPr', xml + '<w:sectPr'));
  refuses('a field is refused (a field can fetch or run)', variant((l) => docWith(l, '<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>DDEAUTO c:\\\\windows cmd</w:instrText></w:r></w:p>')), /field/i);
  refuses('a simple field is refused', variant((l) => docWith(l, '<w:p><w:fldSimple w:instr="INCLUDETEXT x"/></w:p>')), /field/i);
  refuses('a Word link is refused', variant((l) => docWith(l, '<w:p><w:hyperlink w:anchor="a"><w:r><w:t>x</w:t></w:r></w:hyperlink></w:p>')), /link|hyperlink/i);
  refuses('a relationship reference inside the document is refused', variant((l) => docWith(l, '<w:p><w:r><w:t r:id="rId9">x</w:t></w:r></w:p>')), /relationship reference|r:id|r:/i);
  refuses('a picture is refused', variant((l) => docWith(l, '<w:p><w:r><w:drawing/></w:r></w:p>')), /picture|drawing|object/i);
  refuses('an embedded object element is refused', variant((l) => docWith(l, '<w:p><w:r><w:object/></w:r></w:p>')), /object/i);
  refuses('an imported chunk is refused', variant((l) => docWith(l, '<w:altChunk/>')), /chunk/i);
  refuses('a script element is refused', variant((l) => docWith(l, '<w:p><script/></w:p>')), /script/i);
  refuses('a control element (ActiveX) is refused', variant((l) => docWith(l, '<w:p><w:r><w:control/></w:r></w:p>')), /control|activex/i);
  // the assessment's own text is allowed to say these words: they are text, not parts
  {
    const risky = lib.docxBytes('# T\n\nThe vendor ships a macro, a <script> tag, TargetMode="External", javascript:alert(1) and w:fldChar in its notes.\n', { branding: false });
    ok(chk.checkDocx(risky, { expect: 'plain' }).ok === true, 'a text that talks about macros, scripts and links is only text, and passes', problemsOf(risky, { expect: 'plain' }).join('; '));
  }

  // ---- 5. the brand marks: branded needs all, plain needs none ------------------------------------------------------------------------------
  refuses('a file asked for as branded that is plain is refused', goodPlain, /brand/i, { expect: 'branded' });
  refuses('a file asked for as plain that is branded is refused', good, /brand/i, { expect: 'plain' });
  refuses('a branded file without its footer line is refused', variant((l) => put(l, 'word/document.xml', textOf(l, 'word/document.xml').replace(/<w:p><w:pPr><w:pStyle w:val="FooterLine"\/>[^]*?<\/w:p>/, ''))), /footer/i, { expect: 'branded' });
  refuses('a branded file without its wordmark is refused', variant((l) => put(l, 'word/document.xml', textOf(l, 'word/document.xml').replace(/<w:p><w:pPr><w:pStyle w:val="BrandMark"\/>[^]*?<\/w:p>/, ''))), /wordmark|brand/i, { expect: 'branded' });
  refuses('a branded file without its colour is refused', variant((l) => put(l, 'word/styles.xml', textOf(l, 'word/styles.xml').split(lib.DOCX_BRAND_COLOUR.slice(1)).join('000000'))), /colour|brand/i, { expect: 'branded' });
  refuses('a plain file with one brand mark left in it is refused', variant((l) => put(l, 'word/document.xml', textOf(l, 'word/document.xml').replace('<w:sectPr', `<w:p><w:pPr><w:pStyle w:val="FooterLine"/></w:pPr><w:r><w:t>x</w:t></w:r></w:p><w:sectPr`)), goodPlain), /brand|footer/i, { expect: 'plain' });
  refuses('a file with half its brand marks is refused even when no side is asked for', variant((l) => put(l, 'word/styles.xml', textOf(l, 'word/styles.xml').split(lib.DOCX_BRAND_COLOUR.slice(1)).join('000000'))), /brand|colour/i);

  // ---- 6. the command line ---------------------------------------------------------------------------------------------------------------------
  {
    const dir = fs.mkdtempSync(path.join(tmpRoot, 'cli-'));
    const f = path.join(dir, 'good.docx');
    const g = path.join(dir, 'bad.docx');
    fs.writeFileSync(f, good);
    fs.writeFileSync(g, enc('not a zip'));
    const run = (args) => { const r = spawnSync(process.execPath, [checkerPath, ...args], { encoding: 'utf8' }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
    const a = run([f, '--branded']);
    ok(a.code === 0 && /verdict: pass/.test(a.out), 'the command line passes a good branded file with exit 0', a.out);
    const b = run([f, '--plain']);
    ok(b.code === 1 && /^REFUSED /m.test(b.out) && /verdict: refuse/.test(b.out), 'the command line refuses a branded file asked for as plain: REFUSED line, exit 1', b.out);
    const c = run([g]);
    ok(c.code === 1 && /not a zip/i.test(c.out), 'the command line refuses a file that is not a zip, exit 1', c.out);
    const d = run([path.join(dir, 'missing.docx')]);
    ok(d.code === 2 && /verdict: error/.test(d.out), 'a file that is not there gives exit 2, never a pass', d.out);
    const e = run([]);
    ok(e.code === 2 && /verdict: error/.test(e.out), 'no file named gives exit 2', e.out);
    const h = run([f, '--branded', '--plain']);
    ok(h.code === 2, 'asking for branded and plain together gives exit 2', h.out);
  }
}

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
