#!/usr/bin/env node
// check-three-page-links.selftest.mjs - the link check's own cases (T-3651), red first, on made-up pages.
//
//   node check-three-page-links.selftest.mjs > <log> 2>&1
//
// Everything here is made up: the pages are built in a temp folder, the map is a made-up row, and the check
// reads files only. No network, no real page, no store. The last line is "N assertions, F failures"; the
// exit code is 1 when F is not 0.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const checker = path.join(here, 'check-three-page-links.mjs');
const realMap = path.join(skillDir, 'references', 'product-map.json');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'three-page-links-'));

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}

// a made-up product row, in the shape of the real map
const ROW = { id: 'made-up', name: 'Made Up', landing: 'https://example.invalid/products/made-up/', home: 'https://example.invalid/git/made-up', pages: 'https://example.invalid/pages/made-up/' };
const mapFile = path.join(tmp, 'map.json');
fs.writeFileSync(mapFile, JSON.stringify({ products: [ROW] }, null, 2));

function write(name, text) {
  const f = path.join(tmp, name);
  fs.writeFileSync(f, text);
  return f;
}
function run(page, file, extra = []) {
  const r = spawnSync(process.execPath, [checker, '--map', mapFile, '--product', ROW.id, '--page', page, '--file', file, ...extra], { encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

const a = (href, label) => `<a href="${href}">${label}</a>`;
const filler = (n) => '<p>' + 'Plain words about the product. '.repeat(Math.ceil(n / 31)).slice(0, n) + '</p>';
// a made-up web page: a header, a hero with the given links, a long body, and a footer with the given links
const web = ({ hero = [], foot = [], tail = '', body = 4000 }) =>
  `<!doctype html><html><body><header><a href="https://example.invalid/">Home</a></header><main>` +
  `<section class="cover"><h1>Made Up</h1>${hero.join(' ')}</section>` +
  `<section class="band">${filler(body)}</section><section class="band">${filler(body)}${tail}</section></main>` +
  `<footer>${foot.join(' ')}</footer></body></html>`;
const both = (x) => [a(x.home, 'GitHub'), a(x.pages, 'Pages')];

// ---------- the check exists and the real map is a map ----------
ok(fs.existsSync(checker), 'the link check file exists', checker);
ok(fs.existsSync(realMap), 'the product map file exists', realMap);
let real = null;
try { real = JSON.parse(fs.readFileSync(realMap, 'utf8')); } catch { /* the row below fails on it */ }
const sbd = real?.products?.find((p) => p.id === 'my-secure-by-design');
ok(sbd && sbd.landing === 'https://jqit.com.au/products/secure-by-design/' && sbd.home === 'https://github.com/jqit-pty-ltd/my-secure-by-design' && sbd.pages === 'https://jqit-pty-ltd.github.io/my-secure-by-design/',
  'the real map has one row for My Secure by Design with its three addresses (landing, home, pages)');

// ---------- Done When 1: a landing page that lost a link is refused ----------
{
  const noPages = write('landing-no-pages.html', web({ hero: [a(ROW.home, 'GitHub')], foot: [a(ROW.home, 'GitHub')] }));
  const r = run('landing', noPages);
  console.log(`row 1 refusal: ${r.out.trim().split('\n').join(' | ')}`);
  ok(r.code === 1, 'landing page with the GitHub link and no Pages link exits 1', `exit ${r.code}`);
  ok(r.out.includes(ROW.pages), 'the refusal names the missing Pages address read from the map', r.out);
  ok(!r.out.includes(`link to the GitHub home page (${ROW.home})`), 'the refusal does not name the link that is there', r.out);
  const noHome = write('landing-no-home.html', web({ hero: [a(ROW.pages, 'Pages')], foot: [a(ROW.pages, 'Pages')] }));
  const r2 = run('landing', noHome);
  ok(r2.code === 1 && r2.out.includes(ROW.home), 'landing page with the Pages link and no GitHub link exits 1 and names the GitHub address', r2.out);
  const good = write('landing-good.html', web({ hero: both(ROW), foot: both(ROW) }));
  const r3 = run('landing', good);
  ok(r3.code === 0, 'landing page with both links near the top and in the foot exits 0 (positive control)', r3.out);
}

// ---------- Done When 2: a README that lost a link is refused ----------
{
  const readme = (top, foot, mid = 60) => `# Made Up\n\n${top.join('\n')}\n\n` + Array.from({ length: mid }, (_, i) => `Line ${i} about the product.`).join('\n') + `\n\n---\n${foot.join('\n')}\n`;
  const lp = `[Landing page](${ROW.landing})`;
  const pg = `[Pages site](${ROW.pages})`;
  const noPages = write('readme-no-pages.md', readme([lp], [lp]));
  const r = run('home', noPages);
  console.log(`row 2 refusal (no Pages link): ${r.out.trim().split('\n').join(' | ')}`);
  ok(r.code === 1 && r.out.includes(ROW.pages) && !r.out.includes(`(${ROW.landing})`), 'README with the landing link and no Pages link exits 1 and names only the Pages address', r.out);
  const noLanding = write('readme-no-landing.md', readme([pg], [pg]));
  const r2 = run('home', noLanding);
  console.log(`row 2 refusal (no landing link): ${r2.out.trim().split('\n').join(' | ')}`);
  ok(r2.code === 1 && r2.out.includes(ROW.landing) && !r2.out.includes(`(${ROW.pages})`), 'README with the Pages link and no landing link exits 1 and names only the landing address', r2.out);
  const good = write('readme-good.md', readme([lp, pg], [lp, pg]));
  ok(run('home', good).code === 0, 'README with both links near the top and in the foot exits 0 (positive control)');
  // a link to a longer address on the same site is not the home page link
  const prefix = write('readme-prefix.md', readme([lp, `[Pages](${ROW.pages}extra)`], [lp, `[Pages](${ROW.pages}extra)`]));
  ok(run('home', prefix).code === 1, 'a link that only starts with the Pages address does not count as the Pages link');
}

// ---------- Done When 3: placement is judged ----------
{
  const tail = both(ROW).join(' ');
  const endOnly = write('landing-end-only.html', web({ hero: [], foot: both(ROW), tail, body: 20000 }));
  const size = fs.statSync(endOnly).size;
  const r = run('landing', endOnly);
  console.log(`row 3 end-only page: ${size} bytes; refusal: ${r.out.trim().split('\n').join(' | ')}`);
  ok(r.code === 1 && /hero or first section/.test(r.out), 'a link only at the very end of a long page is refused for the top', r.out);
  ok(/character \d+ of \d+/.test(r.out), 'the refusal quotes the link position and the page size', r.out);
  const noFoot = write('landing-no-foot.html', web({ hero: both(ROW), foot: [] }));
  const r2 = run('landing', noFoot);
  console.log(`row 3 no-foot page: ${fs.statSync(noFoot).size} bytes; refusal: ${r2.out.trim().split('\n').join(' | ')}`);
  ok(r2.code === 1 && /footer/.test(r2.out), 'a page with the top links and no footer link is refused for the foot', r2.out);
  ok(!/hero or first section/.test(r2.out), 'the no-footer page is not also refused for the top', r2.out);
  // the Pages page is judged the same way once its file exists, against the other two addresses
  const pagesPage = write('pages-good.html', web({ hero: [a(ROW.landing, 'Site'), a(ROW.home, 'GitHub')], foot: [a(ROW.landing, 'Site'), a(ROW.home, 'GitHub')] }));
  ok(run('pages', pagesPage).code === 0, 'a Pages page with the landing and GitHub links near the top and in the foot exits 0');
  const pagesBad = write('pages-bad.html', web({ hero: [a(ROW.landing, 'Site')], foot: [a(ROW.landing, 'Site')] }));
  const rp = run('pages', pagesBad);
  ok(rp.code === 1 && rp.out.includes(ROW.home), 'a Pages page without the GitHub link is refused and names it', rp.out);
  // a README with the top links and no foot link is judged on its foot as well
  const lines = Array.from({ length: 80 }, (_, i) => `Line ${i}.`).join('\n');
  const rn = write('readme-no-foot.md', `# Made Up\n\n[Landing](${ROW.landing}) [Pages](${ROW.pages})\n\n${lines}\n`);
  const rr = run('home', rn);
  ok(rr.code === 1 && /foot/.test(rr.out), 'a README with the top links and no foot link is refused for the foot', rr.out);
}

// ---------- Done When 4: offline, deterministic, one source ----------
{
  const bad = write('det.html', web({ hero: [a(ROW.home, 'GitHub')], foot: [] }));
  const h = (s) => crypto.createHash('sha256').update(s).digest('hex');
  const one = run('landing', bad);
  const two = run('landing', bad);
  console.log(`row 4 output hash twice: ${h(one.out)} ${h(two.out)}`);
  ok(h(one.out) === h(two.out) && one.out.length > 0, 'two runs on the same inputs print the same lines');
  const src = fs.existsSync(checker) ? fs.readFileSync(checker, 'utf8') : '';
  const banned = ['fetch(', 'node:http', 'node:https', 'node:net', 'node:dgram', 'node:dns', 'XMLHttpRequest', 'WebSocket'];
  ok(src.length > 0 && banned.every((w) => !src.includes(w)), 'the check source has no network call (no fetch, http, https, net, dgram or dns)');
  const typed = src.split('https' + ':' + '//').slice(1);
  ok(src.length > 0 && typed.length === 0, 'the check source types no address (every address is read from the map)');
  // change the Pages address in the map: the check follows it
  const moved = path.join(tmp, 'map-moved.json');
  fs.writeFileSync(moved, JSON.stringify({ products: [{ ...ROW, pages: 'https://example.invalid/pages/moved/' }] }));
  const good = write('follow.html', web({ hero: both(ROW), foot: both(ROW) }));
  const rm = spawnSync(process.execPath, [checker, '--map', moved, '--product', ROW.id, '--page', 'landing', '--file', good], { encoding: 'utf8' });
  ok(rm.status === 1 && (rm.stdout || '').includes('https://example.invalid/pages/moved/'), 'a changed Pages address in the map makes the old link refused and names the new address', rm.stdout);
  // a copy of the map that differs from the source is refused
  const copySame = path.join(tmp, 'copy-same.json');
  fs.writeFileSync(copySame, fs.readFileSync(mapFile));
  ok(run('landing', good, ['--copy', copySame]).code === 0, 'a copy that equals the source passes (positive control)');
  const copyDiff = path.join(tmp, 'copy-diff.json');
  fs.writeFileSync(copyDiff, JSON.stringify({ products: [{ ...ROW, pages: 'https://example.invalid/pages/other/' }] }));
  const rc = run('landing', good, ['--copy', copyDiff]);
  ok(rc.code === 1 && /differs from the source/.test(rc.out) && /pages/.test(rc.out), 'a copy that differs from the source fails and names the field', rc.out);
  // usage errors exit 2, not 0 or 1
  ok(run('landing', path.join(tmp, 'no-such-file.html')).code === 2, 'a missing page file exits 2');
  const rx = spawnSync(process.execPath, [checker, '--map', mapFile, '--product', 'nobody', '--page', 'landing', '--file', good], { encoding: 'utf8' });
  ok(rx.status === 2, 'a product the map does not hold exits 2');
}

// ---------- Done When 6: the mode writes both links, and its eval holds it ----------
{
  const mode = fs.readFileSync(path.join(skillDir, 'references', 'github-mode.md'), 'utf8');
  ok(/product-map\.json/.test(mode) && /Pages site/.test(mode) && /landing page/i.test(mode) && /near the top/.test(mode) && /foot/.test(mode),
    'the -github recipe says to write the landing page link and the Pages site link from the product map, near the top and in the foot');
  const evals = JSON.parse(fs.readFileSync(path.join(skillDir, 'evals', 'github-evals.json'), 'utf8'));
  const texts = evals.evals.flatMap((e) => e.assertions.map((x) => x.text));
  ok(texts.some((t) => /product map/.test(t) && /landing page/.test(t) && /Pages site/.test(t) && /foot/.test(t)),
    'the -github evals hold one assertion that a README the mode makes carries both links from the map');
}

console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures ? 1 : 0);
