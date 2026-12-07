#!/usr/bin/env node
// check-three-page-links.mjs - the three pages of a public product link to each other (T-3651, architect
// decision 2026-12-07#legion7-138). It reads one page's text and the product map, and says which of the page's
// two links are missing, or placed where a reader will not find them.
//
//   node check-three-page-links.mjs --map <product-map.json> --product <id> --page <landing|home|pages>
//        --file <page file> [--copy <a copy of the map>]
//
// landing = the product's page on the company site; home = the README of the GitHub repository (markdown);
// pages = the GitHub Pages page. Each must carry a link to the other two: the landing page and the Pages page
// (web pages) in the hero or first section and again in the footer; the README near the top (its first 40
// lines) and again in its foot (its last 12 lines). A link whose address only starts with the wanted address
// does not count. --copy names a copy of the map held in another repository: it is refused when its row for the
// product differs from the source. The check reads files only and makes no network call, so it is offline and
// deterministic. Exit 0 when every link is placed, 1 when one is missing or the copy differs, 2 on a usage error.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const KINDS = {
  landing: { web: true, label: 'landing page', needs: ['home', 'pages'] },
  pages: { web: true, label: 'GitHub Pages page', needs: ['landing', 'home'] },
  home: { web: false, label: 'GitHub home page (README)', needs: ['landing', 'pages'] },
};
const WHAT = { landing: 'landing page', home: 'GitHub home page', pages: 'GitHub Pages site' };
const README_TOP_LINES = 40;
const README_FOOT_LINES = 12;
const WEB_TOP_FALLBACK = 0.2; // a web page with no section closes its top at this share of its text

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// an address counts only when what follows it does not continue the address
const tail = '/?(?![A-Za-z0-9_/#?-]|[.][A-Za-z0-9])';

// every position where the address is linked: in an <a href> on a web page, anywhere in a README
function linkAt(text, address, web) {
  const bare = escape(address.replace(/\/$/, ''));
  const sp = '[ ' + String.fromCharCode(9, 10, 13) + ']'; // white space inside a tag
  const quote = '[' + String.fromCharCode(34, 39) + ']';
  const re = web ? new RegExp('<a' + sp + '(?:[^>]*' + sp + ')?href' + sp + '*=' + sp + '*' + quote + bare + tail, 'gi') : new RegExp(bare + tail, 'g');
  return [...text.matchAll(re)].map((m) => m.index);
}

// the span of a web page that is its hero or first section, and the span of its footer
function webSpans(html) {
  const main = html.search(/<main\b/i);
  const start = main >= 0 ? main : 0;
  const firstClose = html.indexOf('</section>', start);
  const topEnd = firstClose >= 0 ? firstClose + '</section>'.length : start + Math.floor((html.length - start) * WEB_TOP_FALLBACK);
  const lower = html.toLowerCase();
  const open = lower.lastIndexOf('<footer');
  const close = open >= 0 ? lower.indexOf('</footer>', open) : -1;
  return { top: [start, topEnd], foot: open >= 0 ? [open, close >= 0 ? close + '</footer>'.length : html.length] : null };
}

// the span of a README that is near its top and the span that is its foot
function readmeSpans(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  const lines = starts.length;
  const topEnd = lines > README_TOP_LINES ? starts[README_TOP_LINES] : text.length;
  const footStart = lines > README_FOOT_LINES ? starts[lines - README_FOOT_LINES] : 0;
  return { top: [0, topEnd], foot: [footStart, text.length] };
}

export function loadRow(mapText, product) {
  const map = JSON.parse(mapText);
  const row = (map.products || []).find((p) => p.id === product);
  if (!row) throw new Error(`the product map holds no row for "${product}"`);
  for (const k of ['landing', 'home', 'pages']) if (typeof row[k] !== 'string' || !row[k]) throw new Error(`the row for "${product}" has no "${k}" address`);
  return row;
}

// the problems with one page: [] when every wanted link is placed
export function judge({ row, page, text }) {
  const kind = KINDS[page];
  const spans = kind.web ? webSpans(text) : readmeSpans(text);
  const problems = [];
  for (const want of kind.needs) {
    const address = row[want];
    const at = linkAt(text, address, kind.web);
    const named = `the link to the ${WHAT[want]} (${address})`;
    if (!at.length) { problems.push(`${kind.label}: ${named} is missing`); continue; }
    const inside = (span) => span && at.some((p) => p >= span[0] && p < span[1]);
    const where = `found at character ${at[0]} of ${text.length}`;
    const topWords = kind.web ? 'in the hero or first section' : `near the top (the first ${README_TOP_LINES} lines)`;
    const footWords = kind.web ? 'in the footer' : `in the foot (the last ${README_FOOT_LINES} lines)`;
    if (!inside(spans.top)) problems.push(`${kind.label}: ${named} is not ${topWords}; ${where}`);
    if (!spans.foot) problems.push(`${kind.label}: ${named} is not ${footWords}; the page has no footer`);
    else if (!inside(spans.foot)) problems.push(`${kind.label}: ${named} is not ${footWords}; ${where}`);
  }
  return problems;
}

// the fields where a copy of the map row differs from the source row, in a fixed order
export function copyDiff(sourceRow, copyRow) {
  return ['landing', 'home', 'pages', 'name', 'id'].filter((k) => sourceRow[k] !== copyRow[k]);
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1];
  return o;
}

export function main(argv) {
  const o = args(argv);
  const usage = (m) => { console.log(`usage error: ${m}`); return 2; };
  if (!o.map || !o.product || !o.page || !o.file) return usage('--map, --product, --page and --file are all needed');
  if (!KINDS[o.page]) return usage(`--page is landing, home or pages, not "${o.page}"`);
  let row, text;
  try { row = loadRow(fs.readFileSync(o.map, 'utf8'), o.product); } catch (e) { return usage(e.message); }
  try { text = fs.readFileSync(o.file, 'utf8'); } catch { return usage(`cannot read the page file ${o.file}`); }
  const lines = judge({ row, page: o.page, text });
  if (o.copy) {
    let copyRow;
    try { copyRow = loadRow(fs.readFileSync(o.copy, 'utf8'), o.product); } catch (e) { return usage(`the map copy: ${e.message}`); }
    const diff = copyDiff(row, copyRow);
    if (diff.length) lines.push(`the map copy ${o.copy} differs from the source in: ${diff.join(', ')}`);
  }
  if (lines.length) {
    for (const l of lines) console.log(`REFUSED ${l}`);
    console.log(`${KINDS[o.page].label}: ${lines.length} problem(s)`);
    return 1;
  }
  console.log(`${KINDS[o.page].label}: both links are placed, near the top and in the foot`);
  return 0;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.exitCode = main(process.argv.slice(2));
}
