#!/usr/bin/env node
// build-pptx.mjs - the PowerPoint (.pptx) writer of the mysbd skill. It fails closed: a text the checker has not passed is never written.
//
//   node build-pptx.mjs --output <assessment.md> (--design <design.md> | --design-attached) --packs <folder> [--libs <folder>] [--ai] [--latest]
//                       --out-dir <folder> [-plain]
//
// -plain leaves the JQiT branding and its footer line out of the deck. The structure stays.
//
// The assessment is drafted in Markdown and passed by scripts/check-output.mjs first; this file asks scripts/build-report.mjs for that check
// (the one door for every writer), then turns the passed Markdown into a deck spec by the jqit:ppt standard (cover, executive summary, one section
// per area, decisions requested, appendix) and gives the spec to the jqit:ppt deck engine, the baked copy in vendor/deckcore/. The engine is the
// only deck writer: this file writes no slide itself. The assessment is data: its words are passed to the engine as plain text, and the deck holds no
// macro, no script, no link and no object, so it opens with no network. Its one picture is the jqit.com.au master logo, on the cover and the closing
// slide (send-back item 8); no other picture is drawn. The engine draws with pptxgenjs, the one pinned file in
// vendor/deckcore/, which is read here only after its SHA-256 matches the pin. The deck is written only into the folder the user names (never into this
// skill's own folder). The jqit:ppt checker (its scripts/verify-pptx.mjs) judges the file, with a manifest that names the logo and no --no-images.
// Exit 0: the file was written. Exit 1: the checker refused the text. Exit 2: the run did not happen.
// Node 20 or later; only node: built-ins.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildReport, isInsideFolder, cutToReport, FOOTER_LINE, brandToken, brandLogo } from './build-report.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
export const PPTX_FILE = 'mysbd-report.pptx';

// pptx-begin
// The deck spec below is the one mapping from an assessment to a deck. build-page.mjs copies these lines into the offline page, so the page and the
// skill make the same deck from the same answer. It uses the report renderer's FOOTER_LINE (the page holds it in the same scope).
// Keep it free of imports and of Node calls: the page runs it in a browser.

// the JQiT brand of the HTML report, in the form the engine takes: no hash mark, fonts every reader has (the checker refuses a brand font the
// reader's machine may lack). The colours are the site's violet tokens, read from the same copy the report uses (send-back item 2).
export const PPTX_BRAND = {
  primary: brandToken('jqit-violet-500'),
  deep: brandToken('jqit-violet-700'),
  onPrimary: 'FFFFFF',
  heading: 'Segoe UI',
  body: 'Segoe UI',
  justification: 'The JQiT brand violet of the HTML report, so the deck and the report carry one brand.',
};

// ---- the assessment, read into blocks --------------------------------------------------------------------------------------------------------------
// inline Markdown to plain text: the words stay, the marks go, and a link keeps its address as text (a deck holds no link)
function pxPlain(s) {
  return String(s)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1 ($2)')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?![*\w])/g, '$1$2')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function pxCells(line) {
  const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return inner.split(/(?<!\\)\|/).map((c) => pxPlain(c.replace(/\\\|/g, '|')));
}
const PX_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
// the blocks of one run of lines: { kind: 'bullets' | 'para' | 'table' | 'code', ... }
function pxBlocks(lines) {
  const blocks = [];
  let i = 0;
  const flushPara = (buf) => { if (buf.length) blocks.push({ kind: 'para', text: pxPlain(buf.join(' ')) }); buf.length = 0; };
  let para = [];
  let bullets = null;
  const flushBullets = () => { if (bullets) blocks.push({ kind: 'bullets', items: bullets.map((b) => pxPlain(b)).filter((b) => b !== '') }); bullets = null; };
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      flushPara(para); flushBullets();
      const code = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) { code.push(lines[i].replace(/\s+$/, '')); i++; }
      i++;
      blocks.push({ kind: 'code', lines: code.filter((l) => l.trim() !== '') });
      continue;
    }
    if (/^\s*\|/.test(line) && i + 1 < lines.length && PX_SEP.test(lines[i + 1])) {
      flushPara(para); flushBullets();
      const headers = pxCells(line);
      const rows = [];
      i += 2;
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        const c = pxCells(lines[i]);
        while (c.length < headers.length) c.push('');
        rows.push(c.slice(0, headers.length));
        i++;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }
    const item = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (item) { flushPara(para); if (!bullets) bullets = []; bullets.push(item[1]); i++; continue; }
    if (line.trim() === '') { flushPara(para); flushBullets(); i++; continue; }
    if (bullets && /^\s+\S/.test(line)) { bullets[bullets.length - 1] += ' ' + line.trim(); i++; continue; }
    const head = line.match(/^#{3,6}\s+(.*)$/);
    if (head) { flushPara(para); flushBullets(); blocks.push({ kind: 'para', text: pxPlain(head[1]) }); i++; continue; }
    flushBullets();
    para.push(line.trim());
    i++;
  }
  flushPara(para); flushBullets();
  return blocks;
}
// the assessment: its title, and its sections (a level-2 heading each; a fenced block is never read for headings)
function pxRead(md) {
  const text = String(md).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n').filter((l) => !/^\s*<!--.*-->\s*$/.test(l));
  let title = '';
  const sections = [];
  let cur = null;
  let fenced = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const h1 = !fenced && !cur && !title && line.match(/^#\s+(.*?)\s*$/);
    const h2 = !fenced && line.match(/^##\s+(.*?)\s*$/);
    if (h1) { title = pxPlain(h1[1]); continue; }
    if (h2) { const full = pxPlain(h2[1]); cur = { name: full.replace(/^\d+[.)]?\s+/, ''), num: (full.match(/^(\d+)[.)]?\s/) || [])[1] || '', lines: [] }; sections.push(cur); continue; }
    if (cur) cur.lines.push(line);
  }
  return { title, sections: sections.map((s) => ({ name: s.name, num: s.num, blocks: pxBlocks(s.lines) })) };
}

// ---- how much one slide holds ----------------------------------------------------------------------------------------------------------------------
// A budget, not a promise: the engine draws a table at the size named here and the text of a summary at its own size. The limits are kept low, so a
// slide is never crowded. Characters to a line of a summary: about 100 at the engine's body size across the content width.
const PX_TEXT_CHARS = 100;
const PX_TEXT_LINES = 11;
const PX_TABLE_HEIGHT_IN = 4.4;
const PX_TABLE_WIDTH_IN = 12.3;
// the width of an ID column (a first column headed ID), in inches: an ID such as PR.AA-01 at table size fits, with room to spare
const PX_ID_COL_IN = 0.9;
function pxFont(cols) { return cols >= 7 ? 9 : cols >= 5 ? 10 : 11; }
function pxRowIn(row, cols, font) {
  const perLine = Math.max(4, Math.floor((PX_TABLE_WIDTH_IN / cols - 0.2) / ((font * 0.55) / 72)));
  const lines = Math.max(1, ...row.map((c) => String(c).split('\n').reduce((n, p) => n + Math.max(1, Math.ceil(p.length / perLine)), 0)));
  return lines * ((font * 1.25) / 72) + 0.14;
}
function pxPages(rows, cols, font) {
  const pages = [];
  let page = [];
  let used = 0.45;
  for (const r of rows) {
    const h = pxRowIn(r, cols, font);
    if (page.length && used + h > PX_TABLE_HEIGHT_IN) { pages.push(page); page = []; used = 0.45; }
    page.push(r);
    used += h;
  }
  if (page.length) pages.push(page);
  return pages.length ? pages : [[]];
}
// text that needs more than one slide is shared out evenly, so a run never leaves one line alone on its last slide
function pxBalancedPages(lines) {
  const pages = pxTextPages(lines);
  if (pages.length < 2) return pages;
  const flat = pages.flat();
  const weight = (l) => Math.max(1, Math.ceil((typeof l === 'string' ? l : l.text).length / PX_TEXT_CHARS));
  const total = flat.reduce((sum, l) => sum + weight(l), 0);
  const cap = Math.ceil(total / pages.length);
  const out = [];
  let page = [];
  let used = 0;
  for (const l of flat) {
    const h = weight(l);
    if (page.length && used + h > cap) { out.push(page); page = []; used = 0; }
    page.push(l);
    used += h;
  }
  if (page.length) out.push(page);
  return out;
}
function pxTextPages(lines) {
  const pages = [];
  let page = [];
  let used = 0;
  for (const l of lines) {
    const t = typeof l === 'string' ? l : l.text;
    const h = Math.max(1, Math.ceil(t.length / PX_TEXT_CHARS));
    if (page.length && used + h > PX_TEXT_LINES) { pages.push(page); page = []; used = 0; }
    page.push(l);
    used += h;
  }
  if (page.length) pages.push(page);
  return pages;
}

// ---- the deck spec ------------------------------------------------------------------------------------------------------------------------------------
const PX_NOT_STATED = /not stated|^none\b|^n\/a\b/i;
// a blank owned field of a table: a dash, a dash and full stop, none, or n/a: such a field reads "Not stated", never "-.")
const PX_BLANK_OWNED = /^(-|-\.|none|n\/a)\.?$/i;
// send-back item 8: the skill's rating scale (packs/risk-scales-and-matrix.md): five levels, the product bands of the threat-model scale, and the
// three bands the status-grid key prints. A level is coloured by its band; a cell the table does not state reads "not stated".
const PX_LEVELS = ['Very Low', 'Low', 'Moderate', 'High', 'Very High'];
const PX_TONE = { 'Very Low': 'green', Low: 'green', Moderate: 'amber', High: 'red', 'Very High': 'red' };
const PX_BAND = { 'Very Low': 'Low', Low: 'Low', Moderate: 'Moderate', High: 'High', 'Very High': 'High' };
const PX_SCALE = [
  { label: 'Very Low', meaning: '(product 1 to 2)' },
  { label: 'Low', meaning: '(product 3 to 6)' },
  { label: 'Moderate', meaning: '(product 8 to 12)' },
  { label: 'High', meaning: '(product 15 to 16)' },
  { label: 'Very High', meaning: '(product 20 to 25)' },
];
export const PPTX_BANDS = [
  { label: 'Low', range: 'Very Low and Low, products 1 to 6' },
  { label: 'Moderate', range: 'products 8 to 12' },
  { label: 'High', range: 'High and Very High, products 15 to 25' },
];
// the three levels of a "likelihood, impact, rating" cell, or null when the cell does not state exactly three known levels
function pxLevels(text) {
  const parts = String(text ?? '').replace(/[()]/g, '').split(',').map((p) => p.trim());
  if (parts.length !== 3) return null;
  const found = parts.map((p) => PX_LEVELS.find((l) => l.toLowerCase() === p.toLowerCase()));
  return found.every(Boolean) ? { likelihood: found[0], impact: found[1], rating: found[2] } : null;
}
// a risk rating for the threat model: the rating and its colour, or "not stated" with no colour a reader could take for a verdict
function pxRating(text) {
  const lv = pxLevels(text);
  return lv ? { rating: lv.rating, status: PX_TONE[lv.rating], label: '' } : { rating: 'not stated', status: 'black', label: '' };
}
// the STRIDE category of a threat library ID (its prefix), or null when the prefix is not one of the six
const PX_STRIDE = { S: 'Spoofing', T: 'Tampering', R: 'Repudiation', I: 'Information disclosure', D: 'Denial of service', E: 'Elevation of privilege' };
function pxStride(text) {
  const words = String(text ?? '').toUpperCase().split(/[^A-Z0-9]+/);
  const at = words.indexOf('STRIDE');
  return at >= 0 && PX_STRIDE[words[at + 1]] ? PX_STRIDE[words[at + 1]] : null;
}
// the table of section 6 or 7 (a threat table) and the table of section 10 (the residual risks), by their columns
function pxIsThreat(b) {
  const cols = b.headers.map((x) => x.toLowerCase());
  return cols[0] === 'id' && cols.includes('risk summary') && cols.some((c) => c.startsWith('threat')) && cols.some((c) => c.startsWith('inherent risk'));
}
function pxIsResidual(b) {
  const cols = b.headers.map((x) => x.toLowerCase());
  return cols[0] === 'id' && cols.includes('source') && cols.some((c) => c.startsWith('residual risk'));
}
// the two lines the cover and the marking read, in the forms the format sheet gives (references/mysbd-format.md): the date after
// "Date:" on the section 1 status line, and the classification named in the section 3 bullet. A design may say "of its data" or "of the design".
const PX_DATE_LINE = /(?:^|\W)Date: (\d{4}-\d{2}-\d{2})(?!\d)/;
const PX_CLASS_LINE = /^Classification of the solution and (?:of )?(?:its|the) (?:data|design):\s*(.+)$/i;
// an appendix title that repeats gets a page number, "(k of n)", in the order the slides run, so a pair always reads (1 of n)
// before (2 of n). A title that appears once is left as it is.
function pxNumberRepeats(slides) {
  const bare = (t) => String(t ?? '').replace(/ \(\d+ of \d+\)$/, '');
  const total = new Map();
  for (const s of slides) if (s.title) total.set(bare(s.title), (total.get(bare(s.title)) ?? 0) + 1);
  const done = new Map();
  for (const s of slides) {
    if (!s.title) continue;
    const base = bare(s.title);
    const n = total.get(base);
    if (n < 2) continue;
    const k = (done.get(base) ?? 0) + 1;
    done.set(base, k);
    s.title = `${base} (${k} of ${n})`;
  }
}
// The deck spec of one assessment, by the jqit:ppt standard (references/structure.md): cover, executive summary, one section per area, decisions
// requested (never dropped), appendix. The deck's words are the assessment's own. opts.branding is on unless it is false.
export function pptxSpec(mdIn, opts = {}) {
  const branded = opts.branding !== false;
  const footer = branded ? FOOTER_LINE : '';
  const a = pxRead(cutToReport(mdIn));
  const summary = a.sections.find((s) => /^summary$/i.test(s.name)) || null;
  const rest = a.sections.filter((s) => s !== summary);
  const flat = (s) => (s ? s.blocks.flatMap((b) => (b.kind === 'bullets' ? b.items : b.kind === 'para' ? [b.text] : [])) : []);
  const summaryLines = flat(summary);
  // the cover date and the marking are read from the two forms the format sheet gives (references/mysbd-format.md): the date on
  // the section 1 status line, the classification in section 3. The reader and the format sheet are tested against each other.
  const dated = flat(a.sections.find((s) => s.num === '1')).map((l) => l.match(PX_DATE_LINE)).find(Boolean);
  const cut = a.title.indexOf(': ');
  const solution = cut > 0 && cut <= 60 ? a.title.slice(cut + 2).trim() : (a.title || 'Secure by Design assessment');
  const paper = cut > 0 && cut <= 60 ? a.title.slice(0, cut).trim() : 'Secure by Design assessment';
  // the marking: the classification the assessment states for the solution, else a plain statement that it states none
  const stated = flat(a.sections.find((s) => s.num === '3')).map((l) => l.match(PX_CLASS_LINE)).find(Boolean);
  const value = stated ? stated[1].split(/[.(;,]/)[0].trim() : '';
  const marking = value && !PX_NOT_STATED.test(value) ? value.slice(0, 60) : 'Draft - classification not stated';
  // the decisions: each bullet of the summary that asks one
  const asks = summaryLines.map((l) => l.match(/^Decisions?(?:\s+(?:asked|requested))?:\s*(.+)$/i)).filter(Boolean).map((m) => m[1].trim()).filter((t) => !/^(none|no decision)\b/i.test(t));
  const decisions = asks.length ? asks : ['For noting only. The assessment asks for no decision.'];
  const outcome = summaryLines.map((l) => l.match(/^Proposed outcome:\s*(.+)$/i)).find(Boolean);
  const outcomeTitle = outcome ? `Proposed outcome: ${outcome[1].replace(/[.\s]+$/, '')}` : '';

  const slides = [];
  // a solution name too long for the cover's one-line title (the checker refuses a title PowerPoint would wrap) goes on the subtitle line, whole
  // (the checker measures the title as the file writes it, so a mark such as & counts as five characters)
  const longName = solution.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').length > 30;
  slides.push({ archetype: 'cover', footer, title: longName ? paper : solution, subtitle: longName ? solution : paper, run: dated ? dated[1] : '', classification: marking, paperType: asks.length ? 'For Decision' : 'For Noting', ...(branded ? { preparedBy: 'JQiT My Secure by Design' } : {}) });
  // the executive summary: every bullet of the summary section, under the assessment's own outcome line
  const sumPages = pxTextPages(summaryLines.length ? summaryLines : ['The assessment has no summary section.']);
  sumPages.forEach((lines, k) => {
    const base = outcomeTitle && outcomeTitle.length <= 110 ? outcomeTitle : 'Executive summary';
    slides.push({ archetype: 'summary', footer, title: sumPages.length > 1 ? `${base} (${k + 1} of ${sumPages.length})` : base, lines });
  });
  // the sections: a section with a diagram, a wide table (seven columns or more) or a list of references is operational detail, so it goes behind the ask
  const body = [];
  const back = [];
  // send-back item 8: the residual risk of each threat ID, from the residual table (section 10): the first row whose Source is that ID
  const residualById = new Map();
  for (const s of a.sections) for (const b of s.blocks) if (b.kind === 'table' && pxIsResidual(b)) {
    const col = b.headers.map((x) => x.toLowerCase());
    const src = col.findIndex((c) => c === 'source');
    const res = col.findIndex((c) => c.startsWith('residual risk'));
    // a Source cell can name several IDs ("T1, D1"), and each named ID takes the row's residual risk; the first row that names it wins
    for (const r of b.rows) for (const id of String(r[src] || '').split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean)) if (r[res] && !residualById.has(id)) residualById.set(id, r[res].trim());
  }
  // the lines that go with the decisions: a line that follows a table alone, and the assessment's Proposed outcome line
  const carried = [];
  for (const s of rest) {
    const detail = s.blocks.some((b) => b.kind === 'code' || (b.kind === 'table' && b.headers.length >= 7)) || /reference/i.test(s.name);
    const made = pxSectionSlides(s, footer, detail, residualById, carried);
    (detail ? back : body).push(...made);
  }
  // no one-line slide: a one-line section is folded into the text slide beside it (see pxFoldOneLine)
  slides.push(...pxFoldOneLine(body));
  slides.push({ archetype: 'decisions', footer, title: 'Decisions requested', items: [...decisions, ...carried, ...(outcomeTitle ? [outcomeTitle] : [])] });
  slides.push({ archetype: 'divider', footer, title: 'Appendix', subtitle: 'Appendix', question: 'What sits behind the findings: the tables, the diagram and the references', appendix: true });
  if (!back.length) back.push({ archetype: 'summary', footer, title: 'About this deck', lines: ['The words on these slides are the words of the assessment. Nothing was added or reworded.'], appendix: true });
  const appendix = pxFoldOneLine(back);
  pxNumberRepeats(appendix);
  slides.push(...appendix);
  return { meta: { organisation: solution, classification: marking, asOf: dated ? dated[1] : '', source: 'Secure by Design assessment' }, slides };
}
// a text slide that holds one line alone (a section whose body is one line, such as "Use cases" or "Notes") is folded into the
// nearest text slide beside it, with the section's name in front of its line. The fold stops at a table or figure, and it never takes a
// slide past the page's line count. A deck with no text slide beside the one-liner keeps it as it is.
function pxFoldOneLine(slides) {
  const isText = (s) => s && s.archetype === 'summary' && Array.isArray(s.lines);
  const out = [...slides];
  for (let i = 0; i < out.length; i++) {
    const s = out[i];
    if (!isText(s) || s.lines.length !== 1) continue;
    const text = typeof s.lines[0] === 'string' ? s.lines[0] : s.lines[0].text;
    const line = { text: `${s.title}: ${text}`, bullet: 'none' };
    // the slide directly before (step -1) or after (step 1): only that one, so a fold never jumps over a table
    const beside = (step) => {
      const j = i + step;
      return j >= 0 && j < out.length && isText(out[j]) && out[j].lines.length < PX_TEXT_LINES ? j : null;
    };
    const before = beside(-1);
    if (before !== null) { out[before].lines.push(line); out.splice(i, 1); i--; continue; }
    const after = beside(1);
    if (after !== null) { out[after].lines.unshift(line); out.splice(i, 1); i--; }
  }
  return out;
}
// the threat table's real bottom. The engine draws the "Risk scale" footnote at a fixed place under the table, and PowerPoint
// makes each row as tall as its wrapped text needs, so the table can run into the footnote. The estimate below gives each row the taller of
// its engine height and its wrapped lines (at a wide 0.6 em per character, so it errs high); a table whose estimate would reach the footnote
// is split over more slides, each with fewer threats.
const PX_THREAT_TOP_IN = 1.97; // the table's top: the engine's title rule (1.34 in), its body gap (0.25 in) and 0.38 in below that
const PX_THREAT_STOP_IN = 6.19; // the lowest the table may reach: the footnote's top (6.29 in) less a gap of 0.1 in
const PX_THREAT_WIDTH_IN = 11.95; // the engine's text width across the slide
const PX_THREAT_COL = [0.13, 0.15, 0.26, 0.11, 0.24, 0.11]; // the engine's column shares of that width
const PX_THREAT_FONT = [10, 10, 9, 10, 9, 10]; // the engine's cell sizes, in points, by column
function pxThreatBottom(threats) {
  const widths = PX_THREAT_COL.map((f) => f * PX_THREAT_WIDTH_IN - 0.2);
  const given = Math.min(0.9, (6.59 - PX_THREAT_TOP_IN - 0.62) / Math.max(1, threats.length));
  let y = PX_THREAT_TOP_IN + 0.34;
  for (const t of threats) {
    const cells = [t.category, t.threat, t.description, t.inherent.rating, (t.controls ?? []).join('\n'), t.residual.rating];
    const lines = Math.max(1, ...cells.map((text, k) => String(text).split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(part.length / Math.floor(widths[k] / ((PX_THREAT_FONT[k] * 0.6) / 72)))), 0)));
    y += Math.max(given, lines * ((Math.max(...PX_THREAT_FONT) * 1.25) / 72) + 0.12);
  }
  return y;
}
function pxThreatPages(threats) {
  const pages = [];
  let page = [];
  for (const t of threats) {
    if (page.length && pxThreatBottom([...page, t]) > PX_THREAT_STOP_IN) { pages.push(page); page = []; }
    page.push(t);
  }
  if (page.length) pages.push(page);
  return pages.length ? pages : [[]];
}
// the slides of one section: its text, in the order of the assessment, then each table on slides of its own
function pxSectionSlides(s, footer, appendix, residualById = new Map(), carry = []) {
  const out = [];
  const flag = appendix ? { appendix: true } : {};
  const pending = [];
  const flush = () => {
    if (!pending.length) return;
    const pages = pxBalancedPages(pending.splice(0));
    pages.forEach((lines, k) => out.push({ archetype: 'summary', footer, title: pages.length > 1 ? `${s.name} (${k + 1} of ${pages.length})` : s.name, lines, ...flag }));
  };
  for (const b of s.blocks) {
    if (b.kind === 'bullets') pending.push(...b.items);
    else if (b.kind === 'para') pending.push({ text: b.text, bullet: 'none' });
    else if (b.kind === 'code') {
      // a line that leads into a figure ("Logical diagram (...):") is set on the figure's own slide, never alone on a slide of its own
      const leadIn = pending.splice(0).map((l) => (typeof l === 'string' ? { text: l, bullet: 'none' } : l));
      const pages = pxBalancedPages([...leadIn, ...b.lines.map((l) => ({ text: l, bullet: 'none', fontSizePt: 11 }))]);
      pages.forEach((lines, k) => out.push({ archetype: 'summary', footer, title: pages.length > 1 ? `${s.name} (${k + 1} of ${pages.length})` : s.name, lines, ...flag }));
    } else if (b.kind === 'table') {
      // a short lead-in that ends in a colon ("Component table:") goes on the table's own slide, not on a slide of its own. the
      // lead-in may follow a short line of text (the whole run is set on the table's slide), so the heading always sits with its table
      const leadText = (x) => (typeof x === 'string' ? x : x.text);
      // a short run of text before a table goes on the table's slide, colon or not. A group heading ("Architecture debt")
      // and the NIST SP 800-53 line are not a heading-only slide when their table is on the same slide
      const lead = pending.length && pending.map(leadText).join(' ').length <= PX_TEXT_CHARS
        ? pending.splice(0).map(leadText).join(' ') : null;
      flush();
      // send-back item 8: the engine's own slide types for the two tables the assessment fixes by their columns. Section 5 (Pattern | Aligned |
      // Comment) is an alignment table; section 8 (the security controls) is a control walk. Every other table keeps the comparison slide.
      const cols = b.headers.map((x) => x.toLowerCase());
      // the yes-or-no table takes only a column of Yes and No. A word such as "Partly" keeps the table's own
      // words on the comparison slide, because the yes-or-no table would print "No" for it
      if (cols.length === 3 && cols[0] === 'pattern' && cols[1] === 'aligned' && b.rows.every((r) => /^(yes|no)$/i.test(String(r[1] ?? '').trim()))) {
        out.push({ archetype: 'alignment-table', footer, title: s.name, patterns: b.rows.map((r) => ({ pattern: r[0], aligned: /^yes\b/i.test(r[1] ?? ''), note: r[2] || undefined })), ...flag });
        continue;
      }
      // the controls slide carries the threat IDs answered and the standard name, and a blank owned field reads "Not
      // stated" (never "-."). A lead-in line goes on the table's own slide, and the control walk has no place for one, so a controls table with
      // a lead-in keeps the comparison slide (its columns, the lead-in on the same slide)
      if (cols[0] === 'control id' && cols.includes('control name') && lead === null) {
        const at = (name) => cols.indexOf(name);
        // the format sheet names the standard column "Standard referred to (its name)", so the lookup takes any header that starts with "standard"
        const atStandard = cols.findIndex((c) => c.startsWith('standard'));
        const owned = (t) => (t && !PX_BLANK_OWNED.test(String(t).trim()) ? String(t).trim() : '');
        const met = (r) => [r[at('implementation status')], r[at('comments')], at('threat ids answered') >= 0 ? `Threat IDs answered: ${owned(r[at('threat ids answered')]) || 'Not stated'}` : '', atStandard >= 0 ? `Standard: ${owned(r[atStandard]) || 'Not stated'}` : '']
          .map(owned).filter(Boolean).join('. ') || 'Not stated';
        // each control name carries its control ID beside it (the DE.AE style), so the reader can find the control in the report
        const named = (r) => [owned(r[at('control id')]), r[at('control name')] ?? r[1]].filter(Boolean).join(' ');
        out.push({ archetype: 'control-walk', footer, title: s.name, itemHeading: 'Control', items: b.rows.map((r) => ({ item: named(r), required: r[at('how it applies to this solution')] ?? '', met: met(r) })), ...flag });
        continue;
      }
      // the deviations table (section 9) is NOT the engine's exceptions slide. That slide has fixed headings (Cannot be patched,
      // Reason, Scope, Approved, Expires) that do not match section 9's columns, so the deviation summary, the risk reference and the rest landed
      // under the wrong headings. The table keeps its own headings on the comparison slide below, so every column reads under its own name.
      // send-back item 8: the threat model (sections 6 and 7) and the status grid (section 10). A table that does not parse keeps the comparison slide,
      // and the slide's one line names its section, so the reader knows why the table is not a drawing.
      let note = null;
      if ((s.num === '6' || s.num === '7') && b.rows.length && pxIsThreat(b)) {
        const col = b.headers.map((x) => x.toLowerCase());
        const at = (p) => col.findIndex((c) => c.startsWith(p));
        const iThreat = at('threat');
        const iSum = col.indexOf('risk summary');
        const iInh = at('inherent risk');
        const iCtl = at('recommended controls');
        const threats = b.rows.map((r) => ({
          category: pxStride(r[iThreat]) || 'not stated',
          threat: r[iThreat] || 'not stated',
          description: r[iSum] || 'not stated',
          inherent: pxRating(r[iInh]),
          residual: pxRating(residualById.get((r[0] || '').trim())),
          controls: [r[iCtl] || 'not stated'],
        }));
        // a table that would run into the risk scale footnote is split over slides, numbered "(k of n)"
        const tpages = pxThreatPages(threats);
        tpages.forEach((page, k) => out.push({ archetype: 'threat-model', footer, title: tpages.length > 1 ? `${s.name} (${k + 1} of ${tpages.length})` : s.name, framework: 'stride', scale: PX_SCALE, threats: page, ...flag }));
        continue;
      }
      if ((s.num === '6' || s.num === '7')) note = `Section ${s.num} is shown as a table, because its table does not parse as a threat model.`;
      if (s.num === '10' && b.rows.length && pxIsResidual(b)) {
        const col = b.headers.map((x) => x.toLowerCase());
        const iRes = col.findIndex((c) => c.startsWith('residual risk'));
        const cell = (value) => (value ? { value, status: PX_TONE[value], label: PX_BAND[value] } : { value: 'not stated', status: 'black', label: 'not stated' });
        const rows = b.rows.map((r) => {
          const lv = pxLevels(r[iRes]);
          // the row carries its risk text and its source from section 10, not the ID alone
          const risk = r[col.indexOf('risk')] || '';
          const source = r[col.indexOf('source')] || '';
          const label = [(r[0] || 'not stated').trim(), risk.trim()].filter(Boolean).join(': ') + (source.trim() ? ` (source: ${source.trim()})` : '');
          return { label, cells: lv ? [cell(lv.likelihood), cell(lv.impact), cell(lv.rating)] : [cell(null), cell(null), cell(null)] };
        });
        out.push({ archetype: 'status-grid', footer, title: s.name, columns: ['Likelihood', 'Impact', 'Rating'], rows, ...flag });
        continue;
      }
      if (s.num === '10') note = `Section ${s.num} is shown as a table, because its table does not parse as a status grid.`;
      const font = pxFont(b.headers.length);
      // a blank owned field of a controls table reads "Not stated"
      const rowsOut = cols[0] === 'control id' ? b.rows.map((r) => r.map((c) => (PX_BLANK_OWNED.test(String(c).trim()) || String(c).trim() === '' ? 'Not stated' : c))) : b.rows;
      const pages = pxPages(rowsOut, b.headers.length, font);
      const leadLine = [lead, note].filter(Boolean).join(' ') || null;
      // a table whose first column is its ID takes a narrow first column (about 0.9 inch, in the box's inches), so the ID sits on one
      // line and the text columns get the width; without it the engine gives the first column about a quarter of the slide
      // every column whose heading ends in ID is narrowed the same way (Control ID, Decision ID, Threat ID)
      const idCols = b.headers.map((h, k) => (/\bid$/i.test(String(h).trim()) || (k === 0 && cols[0] === 'id') ? PX_ID_COL_IN : undefined));
      const idFirst = idCols.some((w) => w !== undefined) ? { wrapWidthByColumn: idCols } : {};
      pages.forEach((rows, k) => out.push({ archetype: 'comparison', footer, title: pages.length > 1 ? `${s.name} (${k + 1} of ${pages.length})` : s.name, headers: b.headers, rows, table: { fontSize: font, ...idFirst }, ...(leadLine && k === 0 ? { leadLine } : {}), ...flag }));
    }
  }
  // a single line of text after a table (section 10's assumption line after its status grid) is not a slide of its own. It goes with the
  // decisions, in the assessment's own words. section 9's Proposed outcome line after its deviation tables goes the same way
  // (it was folded onto the References slide), and a line the decisions already hold is not repeated
  if (pending.length === 1 && out.length) {
    const only = pending[0];
    const text = typeof only === 'string' ? only : only.text;
    const afterGrid = out[out.length - 1].archetype === 'status-grid';
    const outcome = out[out.length - 1].archetype === 'comparison' && /^Proposed outcome:/i.test(text);
    if (afterGrid || outcome) {
      pending.pop();
      if (!carry.includes(text)) carry.push(text);
    }
  }
  flush();
  return out;
}

// The engine places an image by its path, and pptxgenjs reads a path as a file (in Node it cannot read a data address). The logo is a data address
// from brandLogo(), so this constructor hands pptxgenjs the same address as its `data` instead (the browser build loads `data` as an address, so the prefix stays): no file is written, and the browser takes the same route.
// Every other image the engine could place is passed through unchanged.
export function logoPlacer(pptxgen) {
  return function PlacingPptx() {
    const pres = new pptxgen();
    const addSlide = pres.addSlide.bind(pres);
    pres.addSlide = (...args) => {
      const slide = addSlide(...args);
      const addImage = slide.addImage.bind(slide);
      slide.addImage = (o) => addImage(o && typeof o.path === 'string' && o.path.startsWith('data:') ? { ...o, path: undefined, data: o.path } : o);
      return slide;
    };
    return pres;
  };
}

// The PowerPoint file for one assessment, as bytes. opts.branding is on unless it is false (the HTML report's own rule): the branded deck carries the
// JQiT brand colour and font, the JQiT name on the cover and the footer line on every slide; the plain deck carries none of them.
// engine is { buildDeck, pptxgen }: the jqit:ppt deck engine and the pptxgenjs constructor it draws with.
export async function pptxBytes(md, opts = {}, engine) {
  const branded = opts.branding !== false;
  const spec = pptxSpec(md, { branding: branded });
  // the status grid prints its key from these bands (the skill's rating scale); the engine refuses a status grid with no key
  // the one picture (send-back item 8): the brand logo on the cover; the engine repeats it on the closing slide. The plain deck carries none.
  const logo = branded ? brandLogo() : null;
  const assets = logo ? { cover: { logoCard: { path: logo.path, aspect: logo.aspect, kind: 'wordmark' } } } : undefined;
  // the engine puts its closing slide before the last divider flagged appendix, and the closing
  // slide goes last. So the engine is given the spec with that flag left off the appendix divider; the spec itself keeps the flag.
  const engineSpec = { ...spec, slides: spec.slides.map((s) => (s.archetype === 'divider' && s.appendix ? { ...s, appendix: undefined } : s)) };
  const deck = await engine.buildDeck(engineSpec, { ...(branded ? { brand: PPTX_BRAND, assets } : {}), thresholds: PPTX_BANDS, pptxgen: logoPlacer(engine.pptxgen) });
  deck.title = spec.meta.organisation;
  const out = await deck.write({ outputType: 'uint8array' });
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}
// pptx-end

// ---- the engine: the baked copy, after its pinned file is checked ------------------------------------------------------------------------------------
// opts.vendorDir lets the selftest stand a made-up folder in for vendor/deckcore/
export async function loadEngine(opts = {}) {
  const dir = opts.vendorDir || path.join(skillDir, 'vendor', 'deckcore');
  const bundleFile = path.join(dir, 'pptxgen.bundle.js');
  let bytes;
  let pin;
  try { bytes = fs.readFileSync(bundleFile); } catch { throw new Error('pptxgen.bundle.js is missing from vendor/deckcore/'); }
  try { pin = fs.readFileSync(path.join(dir, 'pptxgen.bundle.js.sha256'), 'utf8').trim().split(/\s+/)[0]; } catch { throw new Error('pptxgen.bundle.js.sha256 (the pin) is missing from vendor/deckcore/'); }
  const got = crypto.createHash('sha256').update(bytes).digest('hex');
  if (!/^[0-9a-f]{64}$/.test(pin) || got !== pin) throw new Error(`pptxgen.bundle.js is not the pinned file: its SHA-256 is ${got.slice(0, 12)}... and the pin holds ${String(pin).slice(0, 12)}...`);
  // the bundle is a browser script that makes a PptxGenJS constructor; it runs once, here, as the function body it is
  const PptxGenJS = new Function(`${bytes.toString('utf8')}\nreturn PptxGenJS;`)();
  const core = await import(pathToFileURL(path.join(dir, 'deckcore.mjs')).href);
  return { buildDeck: core.buildDeck, pptxgen: PptxGenJS };
}

// ---- the run ---------------------------------------------------------------------------------------------------------------------------------
function failed(code, mode, ...lines) { return { code, mode, lines }; }

// buildPptx: check the assessment (through the report builder's own door), then write the one PowerPoint file.
// opts: output, design | designAttached, packs, libs, ai, latest, outDir, plain. Returns { code, mode, lines, file? }.
// mode is 'pptx', 'refused' (the checker said no, code 1) or 'error' (the run did not happen, code 2).
export async function buildPptx(opts = {}) {
  if (!opts.output) return failed(2, 'error', 'ERROR --output is required');
  if (!opts.packs) return failed(2, 'error', 'ERROR --packs is required');
  if (!opts.outDir) return failed(2, 'error', 'ERROR --out-dir is required: name the folder for the PowerPoint file');
  let outDir;
  try { outDir = fs.realpathSync(path.resolve(opts.outDir)); } catch { return failed(2, 'error', 'ERROR the PowerPoint file folder does not exist; make it first, then run again'); }
  if (!fs.statSync(outDir).isDirectory()) return failed(2, 'error', 'ERROR the PowerPoint file folder is not a folder');
  // opts.skillFolder lets the selftest stand a made-up folder in for the skill's own folder
  if (isInsideFolder(outDir, opts.skillFolder || skillDir)) return failed(2, 'error', "ERROR the PowerPoint file folder is inside this skill's own folder; name another folder");
  const r = buildReport({ ...opts, md: true });
  if (r.mode !== 'markdown') return r;
  let bytes;
  try {
    const engine = await loadEngine({ vendorDir: opts.vendorDir });
    bytes = await pptxBytes(r.markdown, { branding: !opts.plain }, engine);
  } catch (e) { return failed(2, 'error', `ERROR the deck could not be made: ${String(e && e.message ? e.message : e).split('\n')[0]}`); }
  // the whole file is made in memory, written beside its final name, then renamed: a half-built file is never left under its name
  const file = path.join(outDir, PPTX_FILE);
  const part = path.join(outDir, `.mysbd-report.${crypto.randomBytes(8).toString('hex')}.part`);
  try {
    fs.writeFileSync(part, bytes, { flag: 'wx' });
    fs.renameSync(part, file);
  } catch (e) {
    try { fs.rmSync(part, { force: true }); } catch { /* nothing to remove */ }
    return failed(2, 'error', `ERROR the PowerPoint file could not be written: ${e && e.code ? e.code : 'write failed'}`);
  }
  return { code: 0, mode: 'pptx', lines: [], file };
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

async function main(argv) {
  const p = parseArgs(argv);
  if (p.error) { console.log(`ERROR ${p.error}`); console.log('verdict: error'); return 2; }
  const r = await buildPptx(p.opts);
  if (r.mode === 'pptx') { console.log(`report: ${r.file}`); console.log('verdict: pass'); return 0; }
  for (const l of r.lines) console.log(l);
  console.log(r.mode === 'refused' ? 'verdict: refuse' : 'verdict: error');
  return r.code;
}

// The entry-point test compares real paths, so a run through a junction or a symlink path runs main. A script run as the
// entry point that still does not match says so on stderr and exits 2; a script imported by another module stays quiet.
const realPath = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
const selfFile = fileURLToPath(import.meta.url);
if (process.argv[1] && realPath(process.argv[1]) === realPath(selfFile)) process.exit(await main(process.argv.slice(2)));
if (process.argv[1] && path.basename(process.argv[1]) === path.basename(selfFile)) {
  process.stderr.write(`build-pptx.mjs did not run main: entry ${realPath(process.argv[1])} is not ${realPath(selfFile)}\n`);
  process.exit(2);
}
