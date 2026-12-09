#!/usr/bin/env node
// build-report.mjs - the HTML report writer of the mysbd skill (T-3719). It fails closed: a text the checker has not passed is never written.
//
//   node build-report.mjs --output <assessment.md> (--design <design.md> | --design-attached) --packs <folder> [--libs <folder>] [--ai] [--latest]
//                         --out-dir <folder> [-md]
//
// The assessment is drafted in Markdown and passed by scripts/check-output.mjs first; this file runs that check itself and turns the passed
// Markdown into ONE offline HTML page, written only into the folder the user names (never into this skill's own folder). With -md it writes no
// file and prints the passed Markdown instead. The assessment is data: every character of it is escaped, and the page holds no script, no
// image, no font, no link and no address, so it opens with no network.
// Exit 0: the report was written (or, with -md, the Markdown was printed). Exit 1: the checker refused the text. Exit 2: the run did not happen.
// Node 20 or later; only node: built-ins.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const checker = path.join(here, 'check-output.mjs');
export const REPORT_FILE = 'mysbd-report.html';
const BOM_START = new RegExp('^' + String.fromCharCode(0xFEFF));

// ---- Markdown to HTML --------------------------------------------------------------------------------------------------------------
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ESC[c]); }

// One line of text: escaped first, then the few forms the assessment uses. A link or an image is text with its address in brackets, never an anchor.
function inlineText(raw, cell) {
  let s = esc(raw);
  s = s.replace(/!?\[([^\]]*)\]\(([^)\s]*)\)/g, (_, label, url) => (label ? `${label} (${url})` : url));
  s = s.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])/g, '<em>$1</em>');
  if (cell) s = s.replace(/&lt;br\s*\/?&gt;/gi, '<br>');
  return s;
}
function inline(raw, cell = false) {
  const parts = String(raw).split('`');
  if (parts.length % 2 === 0) return inlineText(raw, cell);
  return parts.map((p, i) => (i % 2 === 1 ? `<code>${esc(p)}</code>` : inlineText(p, cell))).join('');
}

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
function cellsOf(line) {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  return t.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

export function markdownToHtml(md) {
  const lines = String(md).replace(BOM_START, '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  const n = lines.length;
  let i = 0;
  let para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  while (i < n) {
    const line = lines[i];
    if (/^\s*<!--/.test(line)) {
      // a one-line comment is dropped, and any text after its closing mark stays. A comment that does not close on its own line is kept as
      // escaped text: nothing the checker passed goes missing from the report in silence.
      const at = line.indexOf('-->', line.indexOf('<!--') + 4);
      if (at >= 0) {
        flush();
        lines[i] = line.slice(at + 3);
        if (lines[i].trim() === '') i++;
        continue;
      }
    }
    if (/^\s*```/.test(line)) {
      flush();
      const buf = [];
      i++;
      while (i < n && !/^\s*```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(buf.join('\n'))}\n</code></pre>`);
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*?)\s*$/);
    if (h) { flush(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); i++; continue; }
    if (line.trim() === '') { flush(); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); out.push('<hr>'); i++; continue; }
    if (/^\s*\|/.test(line) && i + 1 < n && TABLE_SEP.test(lines[i + 1])) {
      flush();
      const head = cellsOf(line);
      i += 2;
      const rows = [];
      while (i < n && /^\s*\|/.test(lines[i])) rows.push(cellsOf(lines[i++]));
      out.push('<table><thead><tr>' + head.map((c) => `<th>${inline(c, true)}</th>`).join('') + '</tr></thead><tbody>'
        + rows.map((r) => '<tr>' + r.map((c) => `<td>${inline(c, true)}</td>`).join('') + '</tr>').join('') + '</tbody></table>');
      continue;
    }
    if (/^\s*>/.test(line)) {
      flush();
      const buf = [];
      while (i < n && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote><p>${inline(buf.join(' '))}</p></blockquote>`);
      continue;
    }
    if (LIST_RE.test(line)) {
      flush();
      const html = [];
      const stack = [];
      let text = null;
      const flushText = () => { if (text !== null) { html.push(inline(text)); text = null; } };
      const closeList = () => { flushText(); const top = stack.pop(); html.push(`</li></${top.tag}>`); };
      while (i < n) {
        const cur = lines[i];
        const m = cur.match(LIST_RE);
        if (m) {
          const indent = m[1].length;
          const tag = /^\d/.test(m[2]) ? 'ol' : 'ul';
          while (stack.length && indent < stack[stack.length - 1].indent) closeList();
          const top = stack[stack.length - 1];
          if (top && indent === top.indent && tag !== top.tag) { closeList(); }
          const now = stack[stack.length - 1];
          if (!now || indent > now.indent) { flushText(); html.push(`<${tag}><li>`); stack.push({ indent, tag }); }
          else { flushText(); html.push('</li><li>'); }
          text = m[3];
          i++;
          continue;
        }
        if (cur.trim() === '') {
          let j = i + 1;
          while (j < n && lines[j].trim() === '') j++;
          if (j < n && LIST_RE.test(lines[j])) { i = j; continue; }
          break;
        }
        if (/^\s+\S/.test(cur) && text !== null) { text += ' ' + cur.trim(); i++; continue; }
        break;
      }
      while (stack.length) closeList();
      out.push(html.join(''));
      continue;
    }
    para.push(line.trim());
    i++;
  }
  flush();
  return out.join('\n');
}

const STYLE = `
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;line-height:1.5;color:#1b1f23;background:#fff;margin:0}
main{max-width:64rem;margin:0 auto;padding:1.5rem 1rem 3rem}
h1{font-size:1.8rem;margin:0 0 1rem}
h2{font-size:1.3rem;margin:2rem 0 .5rem;padding-bottom:.25rem;border-bottom:1px solid #d0d7de}
h3{font-size:1.1rem;margin:1.25rem 0 .4rem}
table{border-collapse:collapse;width:100%;margin:.75rem 0;font-size:.9rem}
th,td{border:1px solid #d0d7de;padding:.35rem .5rem;text-align:left;vertical-align:top;overflow-wrap:anywhere}
th{background:#f3f4f6}
pre{background:#f6f8fa;padding:.75rem;overflow-x:auto;border-radius:4px}
code{font-family:ui-monospace,Consolas,Menlo,monospace;font-size:.9em}
blockquote{margin:.75rem 0;padding:.1rem 1rem;border-left:4px solid #d0d7de;color:#444}
@media print{main{max-width:none;padding:0}th{background:#eee}pre{white-space:pre-wrap}}
`.trim();

export function htmlPage(md) {
  const body = markdownToHtml(md);
  const t = String(md).replace(/\r\n?/g, '\n').match(/^#\s+(.*?)\s*$/m);
  const title = esc(t ? t[1] : 'Secure by Design assessment');
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
${STYLE}
</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>
`;
}

// Is the folder, or any folder above it, the very same folder as `folder` on the disk? Device and file id are compared, so a short
// name, an extended prefix, a share path, a link or a folder called "..x" cannot read as another folder.
export function isInsideFolder(dir, folder) {
  let target;
  try { target = fs.statSync(folder, { bigint: true }); } catch { return true; }
  let cur;
  try { cur = fs.realpathSync(path.resolve(dir)); } catch { return true; }
  for (;;) {
    let st;
    try { st = fs.statSync(cur, { bigint: true }); } catch { return true; }
    if (st.dev === target.dev && st.ino === target.ino) return true;
    const up = path.dirname(cur);
    if (up === cur) return false;
    cur = up;
  }
}

// ---- the run ---------------------------------------------------------------------------------------------------------------------------
function failed(code, mode, ...lines) { return { code, mode, lines }; }

// buildReport: check the assessment, then write the one HTML report (or, with md, hand the passed Markdown back).
// opts: output, design | designAttached, packs, libs, ai, latest, outDir, md. Returns { code, mode, lines, file?, markdown? }.
// mode is 'html', 'markdown', 'refused' (the checker said no, code 1) or 'error' (the run did not happen, code 2).
export function buildReport(opts = {}) {
  if (!opts.output) return failed(2, 'error', 'ERROR --output is required');
  if (!opts.packs) return failed(2, 'error', 'ERROR --packs is required');
  let outDir = null;
  if (!opts.md) {
    if (!opts.outDir) return failed(2, 'error', 'ERROR --out-dir is required: name the folder for the report');
    try { outDir = fs.realpathSync(path.resolve(opts.outDir)); } catch { return failed(2, 'error', 'ERROR the report folder does not exist; make it first, then run again'); }
    if (!fs.statSync(outDir).isDirectory()) return failed(2, 'error', 'ERROR the report folder is not a folder');
    // opts.skillFolder lets the selftest stand a made-up folder in for the skill's own folder
    if (isInsideFolder(outDir, opts.skillFolder || skillDir)) return failed(2, 'error', "ERROR the report folder is inside this skill's own folder; name another folder");
  }
  let before;
  try { before = fs.readFileSync(opts.output); } catch { before = null; }
  const args = [checker, 'check', '--output', opts.output, '--packs', opts.packs];
  if (opts.design) args.push('--design', opts.design);
  if (opts.designAttached) args.push('--design-attached');
  if (opts.libs) args.push('--libs', opts.libs);
  if (opts.ai) args.push('--ai');
  if (opts.latest) args.push('--latest');
  const r = spawnSync(process.execPath, args, { encoding: 'utf8' });
  const said = ((r.stdout || '') + (r.stderr || '')).split('\n').map((l) => l.trim()).filter((l) => l !== '' && !/^verdict: /.test(l));
  if (r.status === 1) return { code: 1, mode: 'refused', lines: said.filter((l) => /^REFUSED /.test(l)) };
  if (r.status !== 0 || !/^verdict: pass$/m.test(r.stdout || '')) return { code: 2, mode: 'error', lines: said.length ? said : ['ERROR the check did not run'] };
  // the checker passed these bytes; read them again and make sure they are the same ones
  let after;
  try { after = fs.readFileSync(opts.output); } catch { after = null; }
  if (!before || !after || !before.equals(after)) return failed(2, 'error', 'ERROR the assessment changed while it was checked; run again');
  let markdown;
  try { markdown = new TextDecoder('utf-8', { fatal: true }).decode(after).replace(/\r\n/g, '\n'); } catch { return failed(2, 'error', 'ERROR the assessment is not UTF-8 text'); }
  if (opts.md) return { code: 0, mode: 'markdown', lines: [], markdown };
  // build the whole page in memory, write it beside its final name, then rename: a half-built report is never left under its name
  const html = htmlPage(markdown);
  const file = path.join(outDir, REPORT_FILE);
  const part = path.join(outDir, `.mysbd-report.${crypto.randomBytes(8).toString('hex')}.part`);
  try {
    fs.writeFileSync(part, html, { flag: 'wx' });
    fs.renameSync(part, file);
  } catch (e) {
    try { fs.rmSync(part, { force: true }); } catch { /* nothing to remove */ }
    return failed(2, 'error', `ERROR the report could not be written: ${e && e.code ? e.code : 'write failed'}`);
  }
  return { code: 0, mode: 'html', lines: [], file };
}

// ---- the command line ------------------------------------------------------------------------------------------------------------------
function parseArgs(list) {
  const o = {};
  const bool = { '--ai': 'ai', '--latest': 'latest', '--design-attached': 'designAttached', '--md': 'md', '-md': 'md' };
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
  const r = buildReport(p.opts);
  if (r.mode === 'markdown') { process.stdout.write(r.markdown); return 0; }
  if (r.mode === 'html') { console.log(`report: ${r.file}`); console.log('verdict: pass'); return 0; }
  for (const l of r.lines) console.log(l);
  console.log(r.mode === 'refused' ? 'verdict: refuse' : 'verdict: error');
  return r.code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
