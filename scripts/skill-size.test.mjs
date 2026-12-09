#!/usr/bin/env node
// skill-size.test.mjs - the size rows of the mysbd skill (T-3717).
//
//   node skill-size.test.mjs > <log> 2>&1
//
// SKILL.md must stay at or under 12,500 bytes, so it sits well under the R3 line (13,000 bytes, Skills Standard).
// Every byte cap that guards SKILL.md must read 13,000: the two in check-output.selftest.mjs and the one in
// mysbd-move.selftest.ps1. The caps are read from those files by their pattern, not by line number, so a row that
// moves does not break this test. Read only; no network, no real design, no store.
// The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const read = (p) => fs.readFileSync(p, 'utf8');

const SKILL_CAP = 12500;
const R3_CAP = 13000;

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}

// 1. the size of SKILL.md
const skillBytes = Buffer.byteLength(read(path.join(skillDir, 'SKILL.md')));
ok(skillBytes <= SKILL_CAP, `SKILL.md is at most ${SKILL_CAP.toLocaleString('en-AU')} bytes`, `${skillBytes.toLocaleString('en-AU')} bytes`);

// 2. the byte caps in check-output.selftest.mjs, read by pattern
const checkOutput = read(path.join(here, 'check-output.selftest.mjs'));
const nodeCaps = [...checkOutput.matchAll(/Buffer\.byteLength\((?:skill|realSkill)\) < (\d+)/g)].map((m) => Number(m[1]));
ok(nodeCaps.length >= 2, 'check-output.selftest.mjs carries its SKILL.md byte caps (two rows)', `found ${nodeCaps.length}`);
for (const cap of nodeCaps) {
  ok(cap === R3_CAP, `a check-output.selftest.mjs byte cap reads ${R3_CAP.toLocaleString('en-AU')}`, `reads ${cap.toLocaleString('en-AU')}`);
}

// 3. the byte cap in mysbd-move.selftest.ps1, read by pattern
const moveSuite = read(path.join(here, 'mysbd-move.selftest.ps1'));
const psCaps = [...moveSuite.matchAll(/Get-Item -LiteralPath \(Join-Path \$my 'SKILL\.md'\)\)\.Length -lt (\d+)/g)].map((m) => Number(m[1]));
ok(psCaps.length === 1, 'mysbd-move.selftest.ps1 carries its SKILL.md byte cap (one row)', `found ${psCaps.length}`);
for (const cap of psCaps) {
  ok(cap === R3_CAP, `the mysbd-move.selftest.ps1 byte cap reads ${R3_CAP.toLocaleString('en-AU')}`, `reads ${cap.toLocaleString('en-AU')}`);
}

console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
