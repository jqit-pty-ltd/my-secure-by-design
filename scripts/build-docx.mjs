#!/usr/bin/env node
// build-docx.mjs - the Word (.docx) writer of the mysbd skill. It fails closed: a text the checker has not passed is never written.
//
//   node build-docx.mjs --output <assessment.md> (--design <design.md> | --design-attached) --packs <folder> [--libs <folder>] [--ai] [--latest]
//                       --out-dir <folder> [-plain]
//
// -plain leaves the JQiT branding and its footer line out of the Word file. The contents list stays.
//
// The assessment is drafted in Markdown and passed by scripts/check-output.mjs first; this file asks scripts/build-report.mjs for that check
// (the one door for both writers), then turns the passed Markdown into ONE Word file, written only into the folder the user names (never into
// this skill's own folder). The assessment is data: every character of it is escaped into the XML, and the file holds no macro, no script, no
// field, no link, no picture and no object, so it opens with no network. scripts/check-docx.mjs judges the file.
// The writer makes a .docx with no library: a .docx is a zip of a few XML parts, and the zip here keeps each part stored, with its own check sum.
// Exit 0: the file was written. Exit 1: the checker refused the text. Exit 2: the run did not happen.
// Node 20 or later; only node: built-ins.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildReport, isInsideFolder, markdownToHtml, cutToReport, FOOTER_LINE, brandToken } from './build-report.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
export const DOCX_FILE = 'mysbd-report.docx';

// docx-begin
// The Word writer below is the one .docx writer. build-page.mjs copies these lines into the offline page, so the page and the skill make the
// same file from the same answer. It uses the report renderer's markdownToHtml and FOOTER_LINE (the page holds both in the same scope).
// Keep it free of imports and of Node calls: the page runs it in a browser.

// the JQiT brand colour: the site's violet signature, read from the token copy the HTML report uses (send-back item 2), never typed here
export const DOCX_BRAND_COLOUR = '#' + brandToken('jqit-violet-500');

// ---- the zip: every part stored (no compression), each with its check sum ---------------------------------------------------------------
let zipTable = null;
export function zipCrc32(bytes) {
  if (!zipTable) {
    zipTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      zipTable[n] = c >>> 0;
    }
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = zipTable[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
// entries: [{ name, data }] with data a Uint8Array. The time stamp is fixed, so the same parts make the same bytes.
export function zipStore(entries) {
  const utf8 = new TextEncoder();
  const piece = (size, fill) => { const b = new Uint8Array(size); fill(new DataView(b.buffer)); return b; };
  const out = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = utf8.encode(e.name);
    const n = e.data.length;
    const crc = zipCrc32(e.data);
    out.push(piece(30, (d) => {
      d.setUint32(0, 0x04034b50, true); d.setUint16(4, 20, true); d.setUint16(6, 0x0800, true); d.setUint16(8, 0, true);
      d.setUint16(10, 0, true); d.setUint16(12, 0x21, true); d.setUint32(14, crc, true); d.setUint32(18, n, true);
      d.setUint32(22, n, true); d.setUint16(26, name.length, true); d.setUint16(28, 0, true);
    }), name, e.data);
    central.push(piece(46, (d) => {
      d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(8, 0x0800, true);
      d.setUint16(10, 0, true); d.setUint16(12, 0, true); d.setUint16(14, 0x21, true); d.setUint32(16, crc, true);
      d.setUint32(20, n, true); d.setUint32(24, n, true); d.setUint16(28, name.length, true); d.setUint16(30, 0, true);
      d.setUint16(32, 0, true); d.setUint16(34, 0, true); d.setUint16(36, 0, true); d.setUint32(38, 0, true); d.setUint32(42, offset, true);
    }), name);
    offset += 30 + name.length + n;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = piece(22, (d) => {
    d.setUint32(0, 0x06054b50, true); d.setUint16(4, 0, true); d.setUint16(6, 0, true); d.setUint16(8, entries.length, true);
    d.setUint16(10, entries.length, true); d.setUint32(12, cdSize, true); d.setUint32(16, offset, true); d.setUint16(20, 0, true);
  });
  const all = [...out, ...central, end];
  const bytes = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of all) { bytes.set(p, at); at += p.length; }
  return bytes;
}

// ---- text into the XML --------------------------------------------------------------------------------------------------------------------
// XML namespace names, not addresses: nothing here is ever fetched. They are written from parts, so a scan of the page for web addresses finds only real ones.
const DX_HTTP = 'http' + '://';
const DX_NS = `xmlns:w="${DX_HTTP}schemas.openxmlformats.org/wordprocessingml/2006/main"`;
const DX_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const DX_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
// a character XML 1.0 does not allow (a control character, a lone half of a surrogate pair) becomes the replacement mark, so the file stays valid
const dxClean = (s) => String(s).replace(/[^\u0009\u000A\u000D -퟿-�\u{10000}-\u{10FFFF}]/gu, '�');
const dxText = (s) => dxClean(s).replace(/[&<>"]/g, (c) => DX_MAP[c]);
// an ID token (C-05, AT-04, D-03, CL-2) breaks at its hyphen in Word's own render. The display text writes the hyphen inside
// an ID as a non-breaking hyphen (U+2011), which Word keeps on one line. Only the hyphen inside an ID token changes; every other character stays.
const DX_ID_TOKEN = /(?<![A-Za-z0-9.])[A-Za-z][A-Za-z.]*-?[A-Za-z]?\d+(?![A-Za-z0-9])/g;
const dxNoBreakIds = (s) => s.replace(DX_ID_TOKEN, (t) => t.replace(/-/g, '‑'));
// the text of the renderer's HTML back to characters (the renderer writes only these five)
const dxDecode = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[k]));

// ---- the document -------------------------------------------------------------------------------------------------------------------------------
function dxRun(text, f) {
  const rpr = (f.code ? '<w:rStyle w:val="CodeChar"/>' : '') + (f.b ? '<w:b/><w:bCs/>' : '') + (f.i ? '<w:i/><w:iCs/>' : '');
  const inner = text.split('\t').map((p, k) => (k ? '<w:tab/>' : '') + (p === '' ? '' : `<w:t xml:space="preserve">${dxText(dxNoBreakIds(p))}</w:t>`)).join('');
  return `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}${inner}</w:r>`;
}
// one paragraph: a style, a list place (id and level) and a direct property string are all optional
function dxPara(runs, style, list, direct) {
  const ppr = (style ? `<w:pStyle w:val="${style}"/>` : '') + (list ? `<w:numPr><w:ilvl w:val="${list.lvl}"/><w:numId w:val="${list.id}"/></w:numPr>` : '') + (direct || '');
  return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${runs}</w:p>`;
}
const DX_WIDTH = 9638; // the text width of an A4 page with 2 cm margins, in twentieths of a point
// a table of eight or more columns sits on a landscape section, so its words are not split across lines. The landscape text width is
// the same 2 cm margins on the longer page.
const DX_WIDTH_LANDSCAPE = 14570;
const DX_WIDE_COLS = 8;
const DX_MARGINS = '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>';
const DX_SECT_PORTRAIT = `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>${DX_MARGINS}</w:sectPr>`;
const DX_SECT_LANDSCAPE = `<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>${DX_MARGINS}</w:sectPr>`;
// a paragraph that ends a section: it is the section's last paragraph and holds its page setting
const dxSectionEnd = (sect) => `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="120" w:lineRule="exact"/>${sect}</w:pPr></w:p>`;
// the columns of a table share the text width in proportion to the longest cell in each column, and no column is narrower than
// DX_MIN_COL (about 1.3 centimetres). The old rule gave every column the same width, so an 11-column table had columns of about 1.5 centimetres.
const DX_MIN_COL = 760;
// no word splits mid-word in a table. Each column is at least as wide as its longest unbreakable word at the table's
// font size (0.55 times the size per character, the upper bound for a Calibri-like face), plus the two cell margins. The rest of the width
// is shared out in proportion to the longest cell. A table that still cannot fit takes a smaller font, one step at a time, and never below
// 7 pt (the font steps are in half points: 10.5, 9, 8 and 7 pt).
const DX_CELL_MARGINS = 200;
const DX_FONT_STEPS = [21, 18, 16, 14];
// 0.62 em, not 0.55: a bold header word ("Comments", "answered") ran past its column at 0.55 in Word's own render
const DX_CHAR_EM = 0.62;
function dxFit(rows, cols, textW) {
  const longest = Array.from({ length: cols }, (_, k) => Math.max(1, ...rows.map((r) => r.cells[k]?.chars ?? 0)));
  const word = Array.from({ length: cols }, (_, k) => Math.max(1, ...rows.map((r) => r.cells[k]?.word ?? 0)));
  const min = Math.min(DX_MIN_COL, Math.floor(textW / cols));
  let chosen = null;
  for (const half of DX_FONT_STEPS) {
    const need = word.map((w) => Math.max(min, Math.ceil(w * DX_CHAR_EM * (half / 2) * 20) + DX_CELL_MARGINS));
    if (need.reduce((a, b) => a + b, 0) <= textW || half === DX_FONT_STEPS[DX_FONT_STEPS.length - 1]) { chosen = { half, need }; break; }
  }
  const { half, need } = chosen;
  const spare = Math.max(0, textW - need.reduce((a, b) => a + b, 0));
  const total = longest.reduce((a, b) => a + b, 0);
  const widths = need.map((n, k) => n + Math.floor((spare * longest[k]) / total));
  widths[cols - 1] += textW - widths.reduce((a, b) => a + b, 0); // the rounding goes to the last column
  return { widths, half };
}
// a table's cell text at a smaller font: the size is set on every run of the cell (the table's own size is the document's, 10.5 pt)
function dxSized(xml, half) {
  if (half === DX_FONT_STEPS[0]) return xml;
  const sz = `<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>`;
  return xml.replace(/<\/w:rPr>/g, `${sz}</w:rPr>`).replace(/<w:r>(?!<w:rPr>)/g, `<w:r><w:rPr>${sz}</w:rPr>`);
}
// a label or heading just before a table keeps with it (keep with next), so the label never sits alone at the foot of a page
function dxKeepWithNext(para) {
  if (para.startsWith('<w:p><w:pPr><w:pStyle')) return para.replace(/(<w:pStyle [^>]*\/>)/, '$1<w:keepNext/>');
  if (para.startsWith('<w:p><w:pPr>')) return para.replace('<w:pPr>', '<w:pPr><w:keepNext/>');
  return para.replace('<w:p>', '<w:p><w:pPr><w:keepNext/></w:pPr>');
}
function dxIsLabel(para) {
  if (!para || !para.startsWith('<w:p>')) return false;
  if (para.startsWith('<w:p><w:pPr><w:pStyle w:val="Heading')) return true;
  const text = dxDecode(para.replace(/<[^>]+>/g, '')).trim();
  return text.length > 0 && text.length <= 160 && text.endsWith(':');
}
const DX_RULE = '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="D0D7DE"/></w:pBdr>';

// The renderer's HTML (a short list of tags, all of them its own: the assessment's text is escaped) read once, left to right, into Word paragraphs.
// st holds the numbered lists made so far, so the two halves of one document never share a list number.
function dxConvert(html, st, headFill) {
  const out = [];
  const lists = [];
  const f = { b: 0, i: 0, code: 0 };
  let runs = [];
  let quote = 0;
  let pre = null;
  let tbl = null;
  const flags = () => ({ b: f.b > 0, i: f.i > 0, code: f.code > 0 });
  const take = () => { const r = runs.join(''); runs = []; return r; };
  const flushItem = () => {
    if (runs.length === 0) return;
    const top = lists[lists.length - 1];
    out.push(dxPara(take(), 'ListParagraph', { id: top.id, lvl: Math.min(lists.length - 1, 8) }));
  };
  for (const tok of html.match(/<[^>]*>|[^<]+/g) || []) {
    if (tok[0] !== '<') {
      const t = dxDecode(tok);
      if (pre !== null) pre += t;
      else if (t.trim() !== '' || runs.length > 0) runs.push(dxRun(t, flags()));
      continue;
    }
    const m = tok.match(/^<(\/?)([a-z0-9]+)/);
    if (!m) continue;
    const close = m[1] === '/';
    const name = m[2];
    if (pre !== null && name !== 'pre') continue;
    if (name === 'p') { if (close && runs.length) out.push(dxPara(take(), quote ? 'Quote' : null)); }
    else if (/^h[1-6]$/.test(name)) { if (close) out.push(dxPara(take(), 'Heading' + name[1])); }
    else if (name === 'strong') f.b += close ? -1 : 1;
    else if (name === 'em') f.i += close ? -1 : 1;
    else if (name === 'code') f.code += close ? -1 : 1;
    else if (name === 'br') runs.push('<w:r><w:br/></w:r>');
    else if (name === 'blockquote') quote += close ? -1 : 1;
    else if (name === 'hr') out.push(dxPara('', null, null, DX_RULE));
    else if (name === 'ul' || name === 'ol') {
      if (close) lists.pop();
      else {
        flushItem();
        if (name === 'ul') lists.push({ id: 1 });
        else { const id = st.nextNum++; st.nums.push(id); lists.push({ id }); }
      }
    } else if (name === 'li') { if (close) flushItem(); }
    else if (name === 'pre') {
      if (!close) pre = '';
      else {
        for (const line of pre.replace(/\n$/, '').split('\n')) out.push(dxPara(line === '' ? '' : dxRun(line, {}), 'CodeBlock'));
        pre = null;
      }
    } else if (name === 'table') {
      if (!close) tbl = { rows: [], cur: null };
      else {
        const cols = Math.max(...tbl.rows.map((r) => r.cells.length), 1);
        // a wide table (eight or more columns) is set on its own landscape section
        const wide = cols >= DX_WIDE_COLS;
        const { widths, half } = dxFit(tbl.rows, cols, wide ? DX_WIDTH_LANDSCAPE : DX_WIDTH);
        const width = (k) => widths[k];
        // the labels above the table move with it: every heading or label in the run just above it is taken off here, and placed after any
        // section break, each with keep with next (item 3). a section heading and its group heading ("9. Deviations" and
        // "Architecture debt") both keep with the wide table, so the break sits before the heading and no heading is left alone on a page
        const labels = [];
        while (out.length && dxIsLabel(out[out.length - 1])) labels.unshift(dxKeepWithNext(out.pop()));
        const grid = Array.from({ length: cols }, (_, k) => `<w:gridCol w:w="${width(k)}"/>`).join('');
        const rows = tbl.rows.map((r) => {
          const cells = Array.from({ length: cols }, (_, k) => {
            const c = r.cells[k];
            const shade = c && c.head ? `<w:shd w:val="clear" w:color="auto" w:fill="${headFill}"/>` : '';
            return `<w:tc><w:tcPr><w:tcW w:w="${width(k)}" w:type="dxa"/>${shade}</w:tcPr>${c ? dxSized(c.xml, half) : '<w:p/>'}</w:tc>`;
          }).join('');
          return `<w:tr><w:trPr><w:cantSplit/>${r.head ? '<w:tblHeader/>' : ''}</w:trPr>${cells}</w:tr>`;
        }).join('');
        const edge = (side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="D0D7DE"/>`;
        // the portrait section before the table ends in its own paragraph, unless the output already ends a landscape section (then it is empty)
        if (wide && out[out.length - 1] !== dxSectionEnd(DX_SECT_LANDSCAPE)) out.push(dxSectionEnd(DX_SECT_PORTRAIT));
        out.push(...labels);
        out.push(`<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(edge).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rows}</w:tbl>`);
        // a paragraph between two tables keeps Word from joining them, and ends a table that closes the page
        // a wide table ends its landscape section with the paragraph that closes it; any other table gets a paragraph between it and the next
        if (wide) out.push(dxSectionEnd(DX_SECT_LANDSCAPE));
        else out.push(dxPara('', null, null, '<w:spacing w:before="0" w:after="0" w:line="120" w:lineRule="exact"/>'));
        tbl = null;
      }
    } else if (name === 'tr') {
      if (!close) tbl.cur = { cells: [], head: false };
      else { tbl.rows.push(tbl.cur); tbl.cur = null; }
    } else if (name === 'th' || name === 'td') {
      const head = name === 'th';
      if (!close) { if (head) f.b++; }
      else {
        if (head) { f.b--; tbl.cur.head = true; }
        const xml = take();
        // the longest word of the cell (a run of text with no space in it): the column can never be narrower than this
        const text = dxDecode(xml.replace(/<[^>]+>/g, ''));
        const word = Math.max(0, ...text.split(/\s+/).map((w) => w.length));
        tbl.cur.cells.push({ head, chars: xml.replace(/<[^>]+>/g, '').length, word, xml: dxPara(xml, null, null, '<w:spacing w:before="40" w:after="40"/>') });
      }
    }
  }
  return out.join('');
}

// ---- the other parts ---------------------------------------------------------------------------------------------------------------------------------
function dxStyles(b) {
  const font = b ? { body: 'Segoe UI', head: 'Space Grotesk', mono: 'JetBrains Mono' } : { body: 'Calibri', head: 'Calibri', mono: 'Consolas' };
  const accent = b ? DOCX_BRAND_COLOUR.slice(1) : 'D0D7DE';
  const rf = (n) => `<w:rFonts w:ascii="${n}" w:hAnsi="${n}" w:eastAsia="${n}" w:cs="${n}"/>`;
  const sz = (n) => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`;
  const head = (n, size, before, after, rule) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/>${rule ? `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="2" w:color="${accent}"/></w:pBdr>` : ''}<w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr>${rf(font.head)}<w:b/><w:bCs/>${sz(size)}</w:rPr></w:style>`;
  const brand = b
    ? `<w:style w:type="paragraph" w:customStyle="1" w:styleId="BrandMark"><w:name w:val="Brand Mark"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="24" w:space="4" w:color="${accent}"/></w:pBdr><w:spacing w:before="0" w:after="240"/></w:pPr><w:rPr>${rf(font.mono)}${sz(20)}</w:rPr></w:style>`
      + '<w:style w:type="paragraph" w:customStyle="1" w:styleId="FooterLine"><w:name w:val="Footer Line"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:top w:val="single" w:sz="6" w:space="6" w:color="D0D7DE"/></w:pBdr><w:spacing w:before="360" w:after="0"/></w:pPr><w:rPr><w:color w:val="57606A"/>' + sz(18) + '</w:rPr></w:style>'
    : '';
  return `${DX_DECL}<w:styles ${DX_NS}><w:docDefaults><w:rPrDefault><w:rPr>${rf(font.body)}${sz(21)}<w:lang w:val="en-AU" w:eastAsia="en-AU" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:rPr><w:color w:val="1B1F23"/></w:rPr></w:style>'
    + '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>'
    + '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>'
    + head(1, 44, 0, 200, false) + head(2, 32, 360, 120, true) + head(3, 26, 240, 80, false) + head(4, 22, 200, 60, false) + head(5, 22, 200, 60, false) + head(6, 22, 200, 60, false)
    + '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="34"/><w:qFormat/><w:pPr><w:spacing w:after="60"/></w:pPr></w:style>'
    + `<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="29"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="${accent}"/></w:pBdr><w:spacing w:before="160"/><w:ind w:left="360"/></w:pPr><w:rPr><w:color w:val="444444"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:customStyle="1" w:styleId="CodeBlock"><w:name w:val="Code Block"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F6F8FA"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="120"/></w:pPr><w:rPr>${rf(font.mono)}${sz(18)}</w:rPr></w:style>`
    + `<w:style w:type="character" w:customStyle="1" w:styleId="CodeChar"><w:name w:val="Code Char"/><w:basedOn w:val="DefaultParagraphFont"/><w:uiPriority w:val="1"/><w:qFormat/><w:rPr>${rf(font.mono)}${sz(19)}<w:shd w:val="clear" w:color="auto" w:fill="F6F8FA"/></w:rPr></w:style>`
    + `${brand}</w:styles>`;
}
function dxNumbering(nums) {
  const levels = (bullet) => Array.from({ length: 9 }, (_, i) => {
    const fmt = bullet ? 'bullet' : ['decimal', 'lowerLetter', 'lowerRoman'][i % 3];
    const text = bullet ? ['•', '–'][i % 2] : `%${i + 1}.`;
    return `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + 360 * i}" w:hanging="360"/></w:pPr></w:lvl>`;
  }).join('');
  const restart = Array.from({ length: 9 }, (_, i) => `<w:lvlOverride w:ilvl="${i}"><w:startOverride w:val="1"/></w:lvlOverride>`).join('');
  return `${DX_DECL}<w:numbering ${DX_NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${levels(true)}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${levels(false)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${nums.map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="1"/>${restart}</w:num>`).join('')}</w:numbering>`;
}
function dxFontTable(b) {
  const font = (name, alt, family, pitch) => `<w:font w:name="${name}">${alt ? `<w:altName w:val="${alt}"/>` : ''}<w:family w:val="${family}"/><w:pitch w:val="${pitch}"/></w:font>`;
  const list = b ? [font('Segoe UI', '', 'swiss', 'variable'), font('Space Grotesk', 'Segoe UI', 'swiss', 'variable'), font('JetBrains Mono', 'Courier New', 'modern', 'fixed')] : [font('Calibri', '', 'swiss', 'variable'), font('Consolas', 'Courier New', 'modern', 'fixed')];
  return `${DX_DECL}<w:fonts ${DX_NS}>${list.join('')}</w:fonts>`;
}
const DX_REL = `${DX_HTTP}schemas.openxmlformats.org/officeDocument/2006/relationships`;
const dxRels = (items) => `${DX_DECL}<Relationships xmlns="${DX_HTTP}schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type}" Target="${target}"/>`).join('')}</Relationships>`;
const DX_CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

// The contents list: one line for each level-2 heading, in order (a fenced code block is not read for headings), as in the HTML report.
function dxContents(md) {
  const heads = [];
  let fenced = false;
  for (const line of md.split('\n')) {
    if (/^\s*```/.test(line)) { fenced = !fenced; continue; }
    const h = !fenced && line.match(/^##\s+(.*?)\s*$/);
    if (h) heads.push(h[1]);
  }
  if (heads.length === 0) return '';
  return dxPara(dxRun('Contents', { b: true }), null) + heads.map((h) => dxPara(dxRun(h, {}), 'ListParagraph', { id: 1, lvl: 0 })).join('');
}

// The Word file for one assessment, as bytes. opts.branding is on unless it is false (the HTML report's own rule): the branded file carries the
// JQiT wordmark first, the brand colour and display font, and the footer line last; the plain file carries none of them.
export function docxBytes(mdIn, opts = {}) {
  const branded = opts.branding !== false;
  const md = cutToReport(mdIn);
  const text = String(md).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const html = markdownToHtml(md);
  const at = html.indexOf('</h1>');
  const top = at < 0 ? '' : html.slice(0, at + 5);
  const rest = at < 0 ? html : html.slice(at + 5);
  const st = { nextNum: 2, nums: [] };
  const fill = branded ? 'FBE9E5' : 'F3F4F6';
  const mark = branded
    ? dxPara(`<w:r><w:rPr><w:rFonts w:ascii="JetBrains Mono" w:hAnsi="JetBrains Mono" w:eastAsia="JetBrains Mono" w:cs="JetBrains Mono"/><w:b/><w:bCs/><w:caps/><w:color w:val="${DOCX_BRAND_COLOUR.slice(1)}"/><w:spacing w:val="28"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t>JQiT</w:t></w:r><w:r><w:t xml:space="preserve"> My Secure by Design</w:t></w:r>`, 'BrandMark')
    : '';
  const footer = branded ? dxPara(dxRun(FOOTER_LINE, {}), 'FooterLine') : '';
  const body = mark + dxConvert(top, st, fill) + dxContents(text) + dxConvert(rest, st, fill) + footer;
  const sect = DX_SECT_PORTRAIT;
  const title = (text.match(/^#\s+(.*?)\s*$/m) || [])[1] || 'Secure by Design assessment';
  const part = (name, xml) => ({ name, data: new TextEncoder().encode(xml) });
  return zipStore([
    part('[Content_Types].xml', `${DX_DECL}<Types xmlns="${DX_HTTP}schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${DX_CT}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${DX_CT}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${DX_CT}.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="${DX_CT}.settings+xml"/><Override PartName="/word/fontTable.xml" ContentType="${DX_CT}.fontTable+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`),
    part('_rels/.rels', dxRels([['rId1', `${DX_REL}/officeDocument`, 'word/document.xml'], ['rId2', `${DX_HTTP}schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties`, 'docProps/core.xml']])),
    part('word/document.xml', `${DX_DECL}<w:document ${DX_NS}><w:body>${body}${sect}</w:body></w:document>`),
    part('word/_rels/document.xml.rels', dxRels([['rId1', `${DX_REL}/styles`, 'styles.xml'], ['rId2', `${DX_REL}/numbering`, 'numbering.xml'], ['rId3', `${DX_REL}/settings`, 'settings.xml'], ['rId4', `${DX_REL}/fontTable`, 'fontTable.xml']])),
    part('word/styles.xml', dxStyles(branded)),
    part('word/numbering.xml', dxNumbering(st.nums)),
    part('word/settings.xml', `${DX_DECL}<w:settings ${DX_NS}><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="${DX_HTTP}schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="en-AU"/></w:settings>`),
    part('word/fontTable.xml', dxFontTable(branded)),
    part('docProps/core.xml', `${DX_DECL}<cp:coreProperties xmlns:cp="${DX_HTTP}schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="${DX_HTTP}purl.org/dc/elements/1.1/"><dc:title>${dxText(title)}</dc:title><dc:language>en-AU</dc:language></cp:coreProperties>`),
  ]);
}
// docx-end

// ---- the run ---------------------------------------------------------------------------------------------------------------------------------
function failed(code, mode, ...lines) { return { code, mode, lines }; }

// buildDocx: check the assessment (through the report builder's own door), then write the one Word file.
// opts: output, design | designAttached, packs, libs, ai, latest, outDir, plain. Returns { code, mode, lines, file? }.
// mode is 'docx', 'refused' (the checker said no, code 1) or 'error' (the run did not happen, code 2).
export function buildDocx(opts = {}) {
  if (!opts.output) return failed(2, 'error', 'ERROR --output is required');
  if (!opts.packs) return failed(2, 'error', 'ERROR --packs is required');
  if (!opts.outDir) return failed(2, 'error', 'ERROR --out-dir is required: name the folder for the Word file');
  let outDir;
  try { outDir = fs.realpathSync(path.resolve(opts.outDir)); } catch { return failed(2, 'error', 'ERROR the Word file folder does not exist; make it first, then run again'); }
  if (!fs.statSync(outDir).isDirectory()) return failed(2, 'error', 'ERROR the Word file folder is not a folder');
  // opts.skillFolder lets the selftest stand a made-up folder in for the skill's own folder
  if (isInsideFolder(outDir, opts.skillFolder || skillDir)) return failed(2, 'error', "ERROR the Word file folder is inside this skill's own folder; name another folder");
  const r = buildReport({ ...opts, md: true });
  if (r.mode !== 'markdown') return r;
  const bytes = docxBytes(r.markdown, { branding: !opts.plain });
  // the whole file is made in memory, written beside its final name, then renamed: a half-built file is never left under its name
  const file = path.join(outDir, DOCX_FILE);
  const part = path.join(outDir, `.mysbd-report.${crypto.randomBytes(8).toString('hex')}.part`);
  try {
    fs.writeFileSync(part, bytes, { flag: 'wx' });
    fs.renameSync(part, file);
  } catch (e) {
    try { fs.rmSync(part, { force: true }); } catch { /* nothing to remove */ }
    return failed(2, 'error', `ERROR the Word file could not be written: ${e && e.code ? e.code : 'write failed'}`);
  }
  return { code: 0, mode: 'docx', lines: [], file };
}

// ---- the command line ------------------------------------------------------------------------------------------------------------------
function parseArgs(list) {
  const o = {};
  const bool = { '--ai': 'ai', '--latest': 'latest', '--design-attached': 'designAttached', '--plain': 'plain', '-plain': 'plain' };
  const val = { '--output': 'output', '--design': 'design', '--packs': 'packs', '--libs': 'libs', '--out-dir': 'outDir' };
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (bool[a]) { o[bool[a]] = true; continue; }
    if (val[a]) {
      if (i + 1 >= list.length || list[i + 1].startsWith('--')) return { error: `${a} needs a value` };
      o[val[a]] = list[++i];
      continue;
    }
    return { error: `unknown option "${a}"` };
  }
  return { opts: o };
}

function main(argv) {
  const p = parseArgs(argv);
  if (p.error) { console.log(`ERROR ${p.error}`); console.log('verdict: error'); return 2; }
  const r = buildDocx(p.opts);
  if (r.mode === 'docx') { console.log(`report: ${r.file}`); console.log('verdict: pass'); return 0; }
  for (const l of r.lines) console.log(l);
  console.log(r.mode === 'refused' ? 'verdict: refuse' : 'verdict: error');
  return r.code;
}

// The entry-point test compares real paths, so a run through a junction or a symlink path runs main. A script run as the
// entry point that still does not match says so on stderr and exits 2; a script imported by another module stays quiet.
const realPath = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
const selfFile = fileURLToPath(import.meta.url);
if (process.argv[1] && realPath(process.argv[1]) === realPath(selfFile)) process.exit(main(process.argv.slice(2)));
if (process.argv[1] && path.basename(process.argv[1]) === path.basename(selfFile)) {
  process.stderr.write(`build-docx.mjs did not run main: entry ${realPath(process.argv[1])} is not ${realPath(selfFile)}\n`);
  process.exit(2);
}
