#!/usr/bin/env node
// bake-deckcore.mjs - writes vendor/deckcore/ from the jqit:ppt deck engine, and says when the baked copy has drifted.
//
//   node bake-deckcore.mjs            write (or refresh) vendor/deckcore/ beside this file
//   node bake-deckcore.mjs --check    write nothing; exit 1 when a baked file is missing, differs or is not expected
//
// The skill carries the engine as a baked copy so the published skill has no live link to a sibling skill. The published skill is public, so the copy
// is the engine's CODE only: the engine's own scripts/emit-deckcore.mjs writes the files, this step copies the one layout file the emitter does not
// write yet (the layout file imports it, so the emitted folder does not load without it), and then removes every comment from the three modules the
// deck needs (the comments name clients, products and tickets of ours). Type files are not baked: nothing here reads them. The pptxgenjs file beside
// them is not touched by this step: it is one pinned file, held by its SHA-256 (see deckcore.check.selftest.mjs).
// A baked file is "<one provenance line>\n" + the engine file with its comments removed. The drift row of the selftest runs this check.
// Exit 0: the baked folder is current (or was written). Exit 1: --check found a difference. Exit 2: the run did not happen.
// Node 20 or later; only node: built-ins.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const BAKED_DIR = path.join(here, 'deckcore');
export const PPT_DIR = path.resolve(here, '..', '..', 'ppt');
export const BAKED_FILES = ['deckcore.mjs', 'diagram-layout.mjs', 'diagram-router-ortho.mjs'];
export const PROVENANCE = '// Baked from the jqit:ppt deck engine with its comments removed by vendor/bake-deckcore.mjs. Never edit it by hand.';

const KEYWORDS_BEFORE_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
const REGEX_AFTER = '([{,;:=!&|?+-*%<>~^';

// Remove every comment from a JavaScript module and nothing else. The scanner knows the four places a comment mark is not a comment: a string, a
// template (and the code inside its ${ }), a regular expression and a comment itself. A line that held only a comment is removed whole.
export function stripComments(src) {
  const text = String(src).replace(/\r\n/g, '\n');
  const n = text.length;
  let out = '';
  let i = 0;
  let lineStart = 0; // index in out where the current output line starts
  let lineHadComment = false;
  let prevSig = '';
  let prevWord = '';
  const stack = []; // one entry for each open ${ }: the depth of braces inside it
  const emit = (s) => { out += s; };
  const isWordChar = (c) => /[A-Za-z0-9_$]/.test(c);
  const endLine = () => {
    const line = out.slice(lineStart);
    if (lineHadComment && line.trim() === '') out = out.slice(0, lineStart);
    else out += '\n';
    lineStart = out.length;
    lineHadComment = false;
  };
  const copyString = (q) => {
    let j = i + 1;
    while (j < n && text[j] !== q) { if (text[j] === '\\') j++; j++; }
    emit(text.slice(i, j + 1));
    i = j + 1;
    prevSig = q; prevWord = '';
  };
  // a template from the character after its opening tick (or after the } that closes a ${ }) to its closing tick or its next ${
  const copyTemplate = () => {
    let j = i;
    while (j < n) {
      const c = text[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '`') { emit(text.slice(i, j + 1)); i = j + 1; prevSig = '`'; prevWord = ''; return; }
      if (c === '$' && text[j + 1] === '{') { emit(text.slice(i, j + 2)); i = j + 2; stack.push(0); prevSig = '{'; prevWord = ''; return; }
      if (c === '\n') { emit(text.slice(i, j)); i = j; /* a newline inside a template is text, kept as it is */ emit('\n'); i = j + 1; lineStart = out.length; j = i; continue; }
      j++;
    }
    emit(text.slice(i)); i = n;
  };
  const copyRegex = () => {
    let j = i + 1;
    let inClass = false;
    while (j < n) {
      const c = text[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) break;
      j++;
    }
    j++;
    while (j < n && /[A-Za-z]/.test(text[j])) j++;
    emit(text.slice(i, j));
    i = j; prevSig = '/'; prevWord = '';
  };
  while (i < n) {
    const c = text[i];
    const d = text[i + 1];
    if (c === '\n') { i++; endLine(); continue; }
    if (c === '/' && d === '/') { while (i < n && text[i] !== '\n') i++; lineHadComment = true; continue; }
    if (c === '/' && d === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? n : end + 2;
      // a block that spans lines is dropped with its newlines, so the line it began on and the line it ended on become one line; a space
      // stands where it was only when two words it separated would otherwise join
      lineHadComment = true;
      if (isWordChar(out[out.length - 1] || ' ') && isWordChar(text[stop] || ' ')) emit(' ');
      i = stop; continue;
    }
    if (c === '"' || c === "'") { copyString(c); continue; }
    if (c === '`') { i++; emit('`'); copyTemplate(); continue; }
    if (c === '/') {
      const regexAllowed = prevSig === '' || REGEX_AFTER.includes(prevSig) || KEYWORDS_BEFORE_REGEX.has(prevWord);
      if (regexAllowed) { copyRegex(); continue; }
      emit(c); i++; prevSig = c; prevWord = ''; continue;
    }
    if (c === '{' && stack.length) stack[stack.length - 1]++;
    if (c === '}' && stack.length) {
      if (stack[stack.length - 1] === 0) { stack.pop(); emit('}'); i++; copyTemplate(); continue; }
      stack[stack.length - 1]--;
    }
    if (/\s/.test(c)) { emit(c); i++; continue; }
    if (isWordChar(c)) {
      let j = i;
      while (j < n && isWordChar(text[j])) j++;
      const word = text.slice(i, j);
      emit(word); i = j; prevSig = word[word.length - 1]; prevWord = word; continue;
    }
    emit(c); i++; prevSig = c; prevWord = '';
  }
  const line = out.slice(lineStart);
  if (lineHadComment && line.trim() === '') out = out.slice(0, lineStart);
  return out.replace(/[ \t]+$/gm, '');
}

// what the baked folder should hold now, as { name: text }: the emitter's output, the one file it misses, each module with its comments removed
export function bakedNow(pptDir = PPT_DIR) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mysbd-bake-'));
  try {
    const emitter = path.join(pptDir, 'scripts', 'emit-deckcore.mjs');
    const r = spawnSync(process.execPath, [emitter, tmp], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`emit-deckcore.mjs failed: ${String(r.stdout || r.stderr).split('\n').slice(0, 2).join(' ')}`);
    fs.copyFileSync(path.join(pptDir, 'diagram-router-ortho.mjs'), path.join(tmp, 'diagram-router-ortho.mjs'));
    const files = {};
    for (const name of BAKED_FILES) files[name] = `${PROVENANCE}\n${stripComments(fs.readFileSync(path.join(tmp, name), 'utf8')).replace(/^\n+/, '')}`;
    return files;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

function main(argv) {
  const check = argv.includes('--check');
  let want;
  try { want = bakedNow(); } catch (e) { console.log(`ERROR ${e.message}`); return 2; }
  const problems = [];
  for (const [name, text] of Object.entries(want)) {
    const file = path.join(BAKED_DIR, name);
    let have = null;
    try { have = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'); } catch { have = null; }
    if (have === text) continue;
    if (check) problems.push(have === null ? `${name} is missing` : `${name} is not what the bake writes now`);
    else { fs.mkdirSync(BAKED_DIR, { recursive: true }); fs.writeFileSync(file, text); console.log(`  wrote ${name}`); }
  }
  if (check) {
    const extra = fs.existsSync(BAKED_DIR) ? fs.readdirSync(BAKED_DIR).filter((f) => /\.(mjs|mts)$/.test(f) && !BAKED_FILES.includes(f)) : [];
    for (const f of extra) problems.push(`${f} is not a baked file`);
    for (const p of problems) console.log(p);
    console.log(problems.length ? 'verdict: drift' : 'verdict: current');
    return problems.length ? 1 : 0;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
