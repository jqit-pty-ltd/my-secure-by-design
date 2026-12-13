#!/usr/bin/env node
// check-docx.mjs - the structure check of a Word (.docx) file made by the mysbd skill or its page. Zero dependencies: it opens the zip itself.
//
//   node check-docx.mjs <file.docx> [--branded | --plain]
//
// It refuses a package that is not a sound zip (every part is read back against its check sum), a part that is not well-formed XML, any relationship
// that points outside the package, any macro, embedded object, picture, field, link or script, and any part type a text-only Word file never holds.
// With --branded it also refuses a file that lacks the JQiT brand marks (the wordmark, the footer line and the brand colour); with --plain it refuses a
// file that carries any of them. With neither, a file that carries only some of the marks is refused.
// Exit 0: the file passed. Exit 1: it was refused (one REFUSED line for each fault). Exit 2: the check did not run.
// Node 20 or later; only node: built-ins.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { FOOTER_LINE, brandToken } from './build-report.mjs';

// the brand colour of a branded Word file: the site violet, read from the same token copy the report and the writer use (send-back item 2)
const BRAND_COLOUR = brandToken('jqit-violet-500');
const MAX_PARTS = 200;
const MAX_PART_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_BYTES = 100 * 1024 * 1024;

// the check sum of the zip: the platform's own function where it has one (so the writer and this check never share a mistake), else a table
let table = null;
function crc32(bytes) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(bytes) >>> 0;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); table[n] = c >>> 0; }
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// ---- the zip --------------------------------------------------------------------------------------------------------------------------------------
// readZip: { ok, entries: Map<name, Uint8Array> | null, problems }. Stored and deflated parts are read; a part that does not match its check sum is a fault.
export function readZip(bytes) {
  const problems = [];
  const stop = (m) => ({ ok: false, entries: null, problems: [m, ...problems] });
  if (!(bytes instanceof Uint8Array) || bytes.length < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return stop('not a zip file: it does not start with PK');
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) if (d.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return stop('not a zip file: it has no end-of-archive record');
  const count = d.getUint16(eocd + 10, true);
  const cdSize = d.getUint32(eocd + 12, true);
  const cdOffset = d.getUint32(eocd + 16, true);
  if (count === 0xFFFF || cdSize === 0xFFFFFFFF || cdOffset === 0xFFFFFFFF) return stop('a zip64 package is not read by this check');
  if (count > MAX_PARTS) return stop(`too many parts (${count}, at most ${MAX_PARTS})`);
  if (cdOffset + cdSize > eocd) return stop('not a zip file: the central directory is out of bounds');
  const entries = new Map();
  const seen = new Set();
  let total = 0;
  let at = cdOffset;
  for (let k = 0; k < count; k++) {
    if (at + 46 > bytes.length || d.getUint32(at, true) !== 0x02014b50) return stop('not a zip file: the central directory is damaged');
    const flags = d.getUint16(at + 8, true);
    const method = d.getUint16(at + 10, true);
    const crc = d.getUint32(at + 16, true);
    const csize = d.getUint32(at + 20, true);
    const usize = d.getUint32(at + 24, true);
    const nlen = d.getUint16(at + 28, true);
    const xlen = d.getUint16(at + 30, true);
    const clen = d.getUint16(at + 32, true);
    const local = d.getUint32(at + 42, true);
    const name = new TextDecoder('utf-8').decode(bytes.subarray(at + 46, at + 46 + nlen));
    at += 46 + nlen + xlen + clen;
    if (name.endsWith('/')) continue; // a folder entry holds no part
    if (name === '' || /[\u0000-\u001f\\]/.test(name) || name.startsWith('/') || name.split('/').some((s) => s === '..' || s === '.' || s === '') || /^[A-Za-z]:/.test(name)) { problems.push(`unsafe part name: "${name.replace(/[\u0000-\u001f]/g, '?')}"`); continue; }
    const key = name.toLowerCase();
    if (seen.has(key)) { problems.push(`the part ${name} is in the package twice`); continue; }
    seen.add(key);
    if (flags & 1) { problems.push(`the part ${name} is encrypted`); continue; }
    if (csize === 0xFFFFFFFF || usize === 0xFFFFFFFF) { problems.push(`the part ${name} needs zip64, which this check does not read`); continue; }
    if (usize > MAX_PART_BYTES || (total += usize) > MAX_TOTAL_BYTES) return stop(`the package is too large to read (the part ${name})`);
    if (local + 30 > bytes.length || d.getUint32(local, true) !== 0x04034b50) { problems.push(`the part ${name} has a damaged header`); continue; }
    const start = local + 30 + d.getUint16(local + 26, true) + d.getUint16(local + 28, true);
    if (start + csize > bytes.length) { problems.push(`the part ${name} runs past the end of the file`); continue; }
    const raw = bytes.subarray(start, start + csize);
    let data;
    if (method === 0) data = raw;
    else if (method === 8) { try { data = new Uint8Array(zlib.inflateRawSync(raw, { maxOutputLength: usize + 1 })); } catch { problems.push(`the part ${name} cannot be unpacked`); continue; } }
    else { problems.push(`the part ${name} uses a compression method this check does not read (${method})`); continue; }
    if (data.length !== usize) { problems.push(`the part ${name} is not the size the package says`); continue; }
    if (crc32(data) !== crc) { problems.push(`the check sum of ${name} does not match its bytes (crc)`); continue; }
    entries.set(name, data);
  }
  return { ok: problems.length === 0, entries, problems };
}

// ---- the XML ---------------------------------------------------------------------------------------------------------------------------------------
// A small well-formedness reader, enough for the parts a Word file holds: tags in order, quoted attributes given once, the five named entities and
// number references, no document type, no processing instruction past the declaration. It returns what it saw, so the rules below can judge it.
const BAD_CHAR = /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;
const NAME = /[A-Za-z_][A-Za-z0-9_.:-]*/y;
function readXml(text) {
  const problems = [];
  const tags = []; // { name, attrs: { name: value } }
  const bad = (m) => { problems.push(`not well-formed XML: ${m}`); return { problems, tags }; };
  if (BAD_CHAR.test(text)) { problems.push('a character XML does not allow (a control character) is in the text'); return { problems, tags }; }
  const entityBad = (s) => {
    for (const m of s.matchAll(/&([^;\s&<]*)(;?)/g)) {
      const ok = m[2] === ';' && (/^(amp|lt|gt|quot|apos)$/.test(m[1]) || (/^#[0-9]+$/.test(m[1]) && !BAD_CHAR.test(String.fromCodePoint(Math.min(Number(m[1].slice(1)), 0x10FFFF)))) || (/^#x[0-9A-Fa-f]+$/.test(m[1]) && !BAD_CHAR.test(String.fromCodePoint(Math.min(parseInt(m[1].slice(2), 16), 0x10FFFF)))));
      if (!ok) return m[0];
    }
    return null;
  };
  let i = 0;
  const n = text.length;
  if (text.startsWith('\uFEFF')) i = 1;
  if (text.startsWith('<?xml', i)) { const e = text.indexOf('?>', i); if (e < 0) return bad('the XML declaration is never closed'); i = e + 2; }
  const stack = [];
  let roots = 0;
  while (i < n) {
    const lt = text.indexOf('<', i);
    const chunk = text.slice(i, lt < 0 ? n : lt);
    if (chunk !== '') {
      if (stack.length === 0 && chunk.trim() !== '') return bad('text outside the root element');
      const e = entityBad(chunk);
      if (e) return bad(`an entity this file does not define (${e})`);
    }
    if (lt < 0) break;
    i = lt;
    if (text.startsWith('<!--', i)) { const e = text.indexOf('-->', i + 4); if (e < 0) return bad('a comment is never closed'); i = e + 3; continue; }
    if (text.startsWith('<![CDATA[', i)) { const e = text.indexOf(']]>', i); if (e < 0) return bad('a CDATA section is never closed'); i = e + 3; continue; }
    if (text.startsWith('<!', i)) return bad('a document type declaration or entity declaration (DOCTYPE) is not allowed');
    if (text.startsWith('<?', i)) return bad('a processing instruction is not allowed');
    if (text[i + 1] === '/') {
      NAME.lastIndex = i + 2;
      const m = NAME.exec(text);
      if (!m) return bad('a closing tag has no name');
      let j = i + 2 + m[0].length;
      while (/\s/.test(text[j] || '')) j++;
      if (text[j] !== '>') return bad(`the closing tag of ${m[0]} is not closed`);
      const open = stack.pop();
      if (open !== m[0]) return bad(`</${m[0]}> closes ${open ? open : 'nothing'} (a tag mismatch)`);
      i = j + 1;
      continue;
    }
    NAME.lastIndex = i + 1;
    const nm = NAME.exec(text);
    if (!nm) return bad('a tag has no name');
    let j = i + 1 + nm[0].length;
    const attrs = {};
    let selfClose = false;
    for (;;) {
      const before = j;
      while (/\s/.test(text[j] || '')) j++;
      if (text[j] === '>') { j++; break; }
      if (text[j] === '/' && text[j + 1] === '>') { selfClose = true; j += 2; break; }
      if (j === before) return bad(`the tag ${nm[0]} is malformed`);
      NAME.lastIndex = j;
      const am = NAME.exec(text);
      if (!am) return bad(`the tag ${nm[0]} has an attribute with no name`);
      j += am[0].length;
      while (/\s/.test(text[j] || '')) j++;
      if (text[j] !== '=') return bad(`the attribute ${am[0]} has no value`);
      j++;
      while (/\s/.test(text[j] || '')) j++;
      const q = text[j];
      if (q !== '"' && q !== "'") return bad(`the attribute ${am[0]} is not quoted`);
      const e = text.indexOf(q, j + 1);
      if (e < 0) return bad(`the attribute ${am[0]} is never closed`);
      const value = text.slice(j + 1, e);
      if (value.includes('<')) return bad(`the attribute ${am[0]} holds a less-than sign`);
      const eb = entityBad(value);
      if (eb) return bad(`an entity this file does not define (${eb})`);
      if (Object.prototype.hasOwnProperty.call(attrs, am[0])) return bad(`an attribute given twice (${am[0]})`);
      attrs[am[0]] = value;
      j = e + 1;
    }
    if (stack.length === 0) { roots++; if (roots > 1) return bad('more than one root element'); }
    tags.push({ name: nm[0], attrs });
    if (!selfClose) stack.push(nm[0]);
    i = j;
  }
  if (stack.length) return bad(`${stack[stack.length - 1]} is never closed`);
  if (roots === 0) return bad('no root element');
  return { problems, tags };
}

// ---- the package rules --------------------------------------------------------------------------------------------------------------------------------
const RELATION_OK = new Set(['officeDocument', 'styles', 'numbering', 'settings', 'fontTable', 'core-properties', 'extended-properties', 'theme', 'webSettings']);
// elements a text-only Word file never holds, by local name, with the words for the refusal
const ELEMENT_BAD = {
  fldChar: 'a field (w:fldChar): a field can fetch or run', fldSimple: 'a field (w:fldSimple): a field can fetch or run', instrText: 'a field (w:instrText): a field can fetch or run',
  hyperlink: 'a link (w:hyperlink): the file holds no Word link', altChunk: 'an imported chunk (w:altChunk)', object: 'an embedded object (w:object)',
  control: 'a control (w:control, ActiveX)', drawing: 'a picture or drawing (w:drawing)', pict: 'a picture (w:pict)', script: 'a script element',
  applet: 'an applet', iframe: 'a frame', OLEObject: 'an embedded object (OLEObject)', subDoc: 'a sub-document (w:subDoc)',
};
const localName = (n) => n.slice(n.lastIndexOf(':') + 1);
const dirOf = (p) => p.slice(0, p.lastIndexOf('/') + 1);

function partTypeProblem(name) {
  if (/vbaProject|vbaData/i.test(name)) return `a macro part (${name}): a part type this writer never makes`;
  if (/(^|\/)(embeddings|activeX|ole)[^/]*\//i.test(name) || /oleObject|\.ole$/i.test(name)) return `an embedded object (${name}): a part type this writer never makes`;
  if (/\.(png|jpe?g|gif|bmp|tiff?|emf|wmf|svg)$/i.test(name) || /(^|\/)media\//i.test(name)) return `a picture (${name}): a part type this writer never makes; the file is text only`;
  if (/\.(js|vbs|ps1|bat|cmd|exe|dll|htm|html|hta)$/i.test(name)) return `a script or program (${name}): a part type this writer never makes`;
  if (!/\.(xml|rels)$/i.test(name)) return `a part type this writer never makes (${name})`;
  return null;
}

// checkDocx(bytes, { expect }) -> { ok, problems }. expect is 'branded', 'plain', or nothing (consistency only).
export function checkDocx(bytes, opts = {}) {
  const z = readZip(bytes);
  if (!z.ok) return { ok: false, problems: z.problems };
  const problems = [];
  const parts = z.entries;
  for (const need of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml']) if (!parts.has(need)) problems.push(`the package has no ${need}`);
  const texts = new Map();
  const xml = new Map();
  for (const [name, data] of parts) {
    const pt = partTypeProblem(name);
    if (pt) { problems.push(pt); continue; }
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { problems.push(`the part ${name} is not UTF-8 text`); continue; }
    texts.set(name, text);
    const r = readXml(text);
    for (const p of r.problems) problems.push(`${name}: ${p}`);
    if (r.problems.length === 0) xml.set(name, r.tags);
  }
  // the content types: no macro, no object, and the document part is a plain Word document
  const ct = xml.get('[Content_Types].xml');
  if (ct) {
    for (const t of ct) {
      const type = t.attrs.ContentType || '';
      if (/macro|vbaProject/i.test(type)) problems.push(`a macro content type (${type})`);
      else if (/oleObject|activeX|embedded/i.test(type)) problems.push(`an embedded object content type (${type})`);
      if (t.name === 'Override' && t.attrs.PartName === '/word/document.xml' && !/wordprocessingml\.document\.main\+xml$/.test(type)) problems.push(`the document part is not a plain Word document (${type})`);
    }
  }
  // every relationship list: inside the package, a kind a text-only file holds, and pointing at a part that is there
  for (const [name, tags] of xml) {
    if (!name.endsWith('.rels')) continue;
    const base = name.includes('_rels/') ? name.slice(0, name.indexOf('_rels/')) : dirOf(name);
    for (const t of tags) {
      if (t.name !== 'Relationship') continue;
      const target = t.attrs.Target || '';
      const type = (t.attrs.Type || '').slice((t.attrs.Type || '').lastIndexOf('/') + 1);
      if (/^external$/i.test(t.attrs.TargetMode || '')) { problems.push(`${name}: an external relationship (${type || 'unknown'}) points outside the package`); continue; }
      if (!RELATION_OK.has(type)) problems.push(`${name}: a relationship of a type this writer never makes (${type || 'none'})`);
      if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(target) || target.includes('\\') || target.split('/').includes('..')) { problems.push(`${name}: a relationship target that points outside the package (${target.slice(0, 60)})`); continue; }
      const resolved = target.startsWith('/') ? target.slice(1) : base + target;
      if (!parts.has(resolved)) problems.push(`${name}: a relationship to a part that is not in the package (${resolved})`);
    }
  }
  // no part holds an element or an attribute a text-only file never holds
  for (const [name, tags] of xml) {
    if (name.endsWith('.rels') || name === '[Content_Types].xml') continue;
    const said = new Set();
    for (const t of tags) {
      const bad = ELEMENT_BAD[localName(t.name)];
      if (bad && !said.has(bad)) { said.add(bad); problems.push(`${name}: ${bad}`); }
      for (const a of Object.keys(t.attrs)) {
        if (/^r:/.test(a) && !said.has('r:')) { said.add('r:'); problems.push(`${name}: a relationship reference (${a}): the file holds no link, picture or object`); }
        if (a === 'w:instr' && !said.has('instr')) { said.add('instr'); problems.push(`${name}: a field instruction (w:instr)`); }
      }
    }
  }
  // the brand marks
  const doc = texts.get('word/document.xml');
  const styles = texts.get('word/styles.xml');
  if (doc !== undefined && styles !== undefined) {
    const wordmark = doc.includes('<w:pStyle w:val="BrandMark"/>');
    const footerPara = (doc.match(/<w:p><w:pPr><w:pStyle w:val="FooterLine"\/><\/w:pPr>[^]*?<\/w:p>/) || [''])[0];
    const footer = footerPara !== '';
    const colour = styles.toUpperCase().includes(BRAND_COLOUR);
    const marks = { 'wordmark': wordmark, 'footer line': footer, 'brand colour': colour };
    const have = Object.keys(marks).filter((k) => marks[k]);
    const lack = Object.keys(marks).filter((k) => !marks[k]);
    if (footer && !footerPara.includes(`>${FOOTER_LINE}<`)) problems.push('the footer paragraph is not the JQiT footer line');
    if (have.length > 0 && lack.length > 0 && opts.expect !== 'plain') problems.push(`a file with only some of the brand marks (has: ${have.join(', ')}; lacks: ${lack.join(', ')})`);
    if (opts.expect === 'branded' && lack.length > 0 && have.length === 0) problems.push(`the file is not branded: it lacks the ${lack.join(', ')}`);
    if (opts.expect === 'plain' && have.length > 0) problems.push(`the file is meant to be plain but carries a brand mark (${have.join(', ')})`);
  }
  return { ok: problems.length === 0, problems };
}

// ---- the command line -------------------------------------------------------------------------------------------------------------------------------------
function main(argv) {
  let file = null;
  let expect;
  for (const a of argv) {
    if (a === '--branded' || a === '--plain') {
      const e = a.slice(2);
      if (expect && expect !== e) { console.log('ERROR --branded and --plain cannot be given together'); console.log('verdict: error'); return 2; }
      expect = e;
    } else if (a.startsWith('--')) { console.log(`ERROR unknown option "${a}"`); console.log('verdict: error'); return 2; }
    else if (file === null) file = a;
    else { console.log('ERROR give one file only'); console.log('verdict: error'); return 2; }
  }
  if (file === null) { console.log('ERROR name the .docx file to check'); console.log('verdict: error'); return 2; }
  let bytes;
  try { bytes = new Uint8Array(fs.readFileSync(file)); } catch { console.log('ERROR the file could not be read'); console.log('verdict: error'); return 2; }
  const r = checkDocx(bytes, { expect });
  if (r.ok) { console.log(`docx: ${bytes.length} bytes, checked${expect ? ` as ${expect}` : ''}`); console.log('verdict: pass'); return 0; }
  for (const p of r.problems) console.log(`REFUSED ${p}`);
  console.log('verdict: refuse');
  return 1;
}

// The entry-point test compares real paths, so a run through a junction or a symlink path runs main. A script run as the
// entry point that still does not match says so on stderr and exits 2; a script imported by another module stays quiet.
const realPath = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
const selfFile = fileURLToPath(import.meta.url);
if (process.argv[1] && realPath(process.argv[1]) === realPath(selfFile)) process.exit(main(process.argv.slice(2)));
if (process.argv[1] && path.basename(process.argv[1]) === path.basename(selfFile)) {
  process.stderr.write(`check-docx.mjs did not run main: entry ${realPath(process.argv[1])} is not ${realPath(selfFile)}\n`);
  process.exit(2);
}
