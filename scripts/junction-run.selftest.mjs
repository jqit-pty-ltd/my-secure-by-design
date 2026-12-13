#!/usr/bin/env node
// junction-run.selftest.mjs - the verifier's cases for the four mysbd scripts run through a junction or a symlink path.
//
//   node junction-run.selftest.mjs [--tmp <folder>] > <log> 2>&1
//
// A junction is a folder name that points at another folder. Node resolves import.meta.url to the real path while process.argv[1]
// keeps the path as typed, so the old guard of each script was false here: main never ran and the script exited 0 with no output.
// Every case below is made up: the made-up assessment and design live under ../cases, the output folders and the junctions are made
// in a temp folder (--tmp, else the system temp folder). The junction is removed with rmdir on the link, never a recursive delete of its
// target. The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const casesDir = path.join(skillDir, 'cases');
const packsDir = path.join(skillDir, 'packs');
const okOutput = path.join(casesDir, 'ok-design-only', 'output.md');
const okDesign = path.join(casesDir, 'ok-design-only', 'design.md');

const tmpArg = process.argv.indexOf('--tmp');
const tmpRoot = fs.mkdtempSync(path.join(tmpArg > 0 ? path.resolve(process.argv[tmpArg + 1]) : os.tmpdir(), 'mysbd-junction-selftest-'));

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}
let tmpN = 0;
function fresh() { const d = path.join(tmpRoot, 'c' + (++tmpN)); fs.mkdirSync(d, { recursive: true }); return d; }
function listing(dir) { try { return fs.readdirSync(dir).sort(); } catch { return []; } }
function run(file, args) {
  const r = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}

// a junction (a symlink where the host has no junctions) to the scripts folder; removed in finally with rmdir, never recursively
const scriptsDir = here;
const junctionDirs = [];
function junctionTo(target) {
  const link = path.join(fresh(), 'via-junction');
  fs.symlinkSync(target, link, 'junction');
  junctionDirs.push(link);
  return link;
}
function removeJunction(link) {
  try { fs.rmdirSync(link); } catch { /* already gone */ }
}

// the four scripts, their output file (the checker writes none: its verdict line is its output)
const writers = [
  { name: 'build-report.mjs', file: 'mysbd-report.html' },
  { name: 'build-docx.mjs', file: 'mysbd-report.docx' },
  { name: 'build-pptx.mjs', file: 'mysbd-report.pptx' },
];
const writerArgs = (outDir) => ['--output', okOutput, '--design', okDesign, '--packs', packsDir, '--out-dir', outDir];

try {
  // ---- 1. the three writers, run through a junction, make their file -------------------------------------------------------------
  const J = junctionTo(scriptsDir);
  for (const w of writers) {
    const outDir = fresh();
    const r = run(path.join(J, w.name), writerArgs(outDir));
    ok(r.code === 0, `${w.name} run through a junction exits 0`, `exit ${r.code}, stderr ${r.err.split('\n')[0]}`);
    ok(listing(outDir).includes(w.file), `${w.name} run through a junction makes ${w.file}`, `folder holds ${listing(outDir).join(',') || 'nothing'}`);
    ok(/verdict: pass/.test(r.out), `${w.name} run through a junction prints its pass verdict`, r.out.split('\n').slice(-2).join(' | '));
  }

  // ---- 2. the checker, run through a junction, reads a Word file and gives its verdict ----------------------------------------------
  {
    const docxDir = fresh();
    const made = run(path.join(scriptsDir, 'build-docx.mjs'), writerArgs(docxDir));
    ok(made.code === 0 && listing(docxDir).includes('mysbd-report.docx'), 'a Word file is made for the checker row (direct run, no junction)', `exit ${made.code}`);
    const docx = path.join(docxDir, 'mysbd-report.docx');
    const r = run(path.join(J, 'check-docx.mjs'), [docx]);
    ok(r.code === 0, 'check-docx.mjs run through a junction exits 0 on a good file', `exit ${r.code}, stderr ${r.err.split('\n')[0]}`);
    ok(/verdict: pass/.test(r.out), 'check-docx.mjs run through a junction prints its pass verdict', r.out.split('\n').slice(-2).join(' | '));
  }

  // ---- 3. a script run as the entry point, but not matched after real-path resolution, says so and exits non-zero ---------------
  // The wrapper file has the same name as the script and imports it, so argv[1] is the wrapper: the real-path test is false, and the
  // basename test tells this is the entry point, not an import.
  const scripts = [...writers.map((w) => w.name), 'check-docx.mjs'];
  for (const name of scripts) {
    const wrapDir = fresh();
    const wrapper = path.join(wrapDir, name);
    const realUrl = pathToFileURL(path.join(scriptsDir, name)).href;
    fs.writeFileSync(wrapper, `import '${realUrl}';\n`);
    const r = run(wrapper, []);
    ok(r.code !== 0, `${name} run as an unmatched entry point exits non-zero`, `exit ${r.code}`);
    ok(r.err.includes(name) && /did not run/.test(r.err), `${name} run as an unmatched entry point names itself on stderr`, r.err.split('\n')[0]);
  }

  // ---- 4. a script imported by another module stays quiet -----------------------------------------------------------------------
  for (const name of scripts) {
    const impDir = fresh();
    const importer = path.join(impDir, 'importer.mjs');
    fs.writeFileSync(importer, `import '${pathToFileURL(path.join(scriptsDir, name)).href}';\n`);
    const r = run(importer, []);
    ok(r.code === 0 && r.err === '', `${name} imported by another module stays quiet and exits 0`, `exit ${r.code}, stderr ${r.err.split('\n')[0]}`);
  }
} finally {
  for (const j of junctionDirs) removeJunction(j);
}

console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
