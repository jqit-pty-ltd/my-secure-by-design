#!/usr/bin/env node
// build-pptx.selftest.mjs - the verifier's own cases for the PowerPoint writer of the mysbd skill.
//
//   node build-pptx.selftest.mjs [--tmp <folder>] > <log> 2>&1
//
// The deck is built by the jqit:ppt deck engine (the baked copy in ../vendor/deckcore/) and judged by that skill's own checker,
// scripts/verify-pptx.mjs, which this file runs on every deck: it fails on any error the checker names. Everything here is made up: the made-up
// assessments live under ../cases, the output folders are built in a temp folder (--tmp, else the system temp folder). No network, no real design,
// no store. The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const pptDir = path.resolve(skillDir, '..', 'ppt');
const writerPath = path.join(here, 'build-pptx.mjs');
const reportPath = path.join(here, 'build-report.mjs');
const verifyPath = path.join(pptDir, 'scripts', 'verify-pptx.mjs');
const casesDir = path.join(skillDir, 'cases');
const packsDir = path.join(skillDir, 'packs');
const vendorDir = path.join(skillDir, 'vendor', 'deckcore');
const okOutput = path.join(casesDir, 'ok-design-only', 'output.md');
const okDesign = path.join(casesDir, 'ok-design-only', 'design.md');

const tmpArg = process.argv.indexOf('--tmp');
const tmpRoot = fs.mkdtempSync(path.join(tmpArg > 0 ? path.resolve(process.argv[tmpArg + 1]) : os.tmpdir(), 'mysbd-pptx-selftest-'));

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) {
    failures++;
    console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`);
  }
}
function read(p) { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } }
let tmpN = 0;
function fresh() { const d = path.join(tmpRoot, 'c' + (++tmpN)); fs.mkdirSync(d, { recursive: true }); return d; }
function listing(dir) { try { return fs.readdirSync(dir).sort(); } catch { return null; } }
function cli(args) {
  const r = spawnSync(process.execPath, [writerPath, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}

const base = read(okOutput);

// ---- 0. the writer exists, imports only node: built-ins and the report builder, and says what it is ----------------------------------------
ok(fs.existsSync(writerPath), 'build-pptx.mjs exists');
let lib = null;
let checker = null;
let report = null;
let engine = null;
try { lib = await import(pathToFileURL(writerPath).href); } catch (e) { ok(false, 'build-pptx.mjs loads', String(e.message || e).split('\n')[0]); }
try { checker = await import(pathToFileURL(verifyPath).href); } catch (e) { ok(false, 'the jqit:ppt checker loads', String(e.message || e).split('\n')[0]); }
try { report = await import(pathToFileURL(reportPath).href); } catch (e) { ok(false, 'build-report.mjs loads', String(e.message || e).split('\n')[0]); }
ok(!!lib && typeof lib.pptxBytes === 'function' && typeof lib.pptxSpec === 'function' && typeof lib.buildPptx === 'function' && typeof lib.loadEngine === 'function', 'build-pptx.mjs exports pptxSpec, pptxBytes, loadEngine and buildPptx');
{
  const src = read(writerPath);
  const specs = [...src.matchAll(/^\s*import\s[^'"\n]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  ok(specs.length > 0 && specs.every((s) => s.startsWith('node:') || s === './build-report.mjs'), 'build-pptx.mjs imports only node: built-ins and the report builder, so it adds no package', specs.join(','));
  ok(!/(?<!\w)require\(|(?<!\w)fetch\(|node:https?|node:net|node:dgram|node:dns|XMLHttpRequest/.test(src), 'build-pptx.mjs holds no network call');
  const region = src.slice(src.indexOf('// pptx-begin'), src.indexOf('// pptx-end'));
  ok(region.length > 500 && !/(?<![A-Za-z])(import|process|Buffer|require)(?![A-Za-z])|node:/.test(region), 'the pptx region (the lines the page copies) holds no import, no Node call and no Buffer');
}
if (lib && typeof lib.loadEngine === 'function') {
  try { engine = await lib.loadEngine(); } catch (e) { ok(false, 'the baked engine loads (the pinned bundle and the deck engine)', String(e.message || e).split('\n')[0]); }
}

// the one picture the writer may draw: the brand logo, by its pinned sha256 (send-back item 8). The checker is given a manifest that names it,
// so no image is refused by the checker's --no-images default; the picture RULE (which slide, how many) is judged by pictureBreaks below.
// the sha256 of the logo bytes the report copy holds (decoded from its own data address): the one hash the picture rule and the checker both use
function logoSha256(logo) {
  return createHash('sha256').update(Buffer.from(logo.path.split(',')[1], 'base64')).digest('hex');
}
function logoManifest() {
  const logo = typeof report?.brandLogo === 'function' ? report.brandLogo() : null;
  return { assets: logo ? [{ id: 'jqit-brand-logo', sha256: logoSha256(logo), source: 'jqit.com.au assets/logos/jqit/jqit-logo-pos-tight.svg (pinned in assets/logos/BRAND-ASSETS.json)' }] : [] };
}
// the checker, run on the bytes of one deck: { errors, warnings, findings }
function judge(bytes, marking) {
  const r = checker.verify(Buffer.from(bytes), { manifest: logoManifest(), marking });
  const errors = r.findings.filter((f) => f.level === 'error');
  const warnings = r.findings.filter((f) => f.level !== 'error');
  return { errors, warnings, slides: r.slides, said: r.findings.map((f) => `${f.level} ${f.rule}: ${f.message}`.slice(0, 200)).join(' | ') };
}
// every text run of every slide, in slide order
function slideTexts(bytes) {
  const z = checker.readZip(Buffer.from(bytes));
  const names = [...z.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
  return names.map((n) => [...z.get(n)().toString('utf8').matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' '));
}
function allParts(bytes) {
  const z = checker.readZip(Buffer.from(bytes));
  const o = {};
  for (const [k, v] of z) o[k] = v().toString('latin1');
  return o;
}
const CASES = ['ok-design-only', 'ok-ai', 'ok-user-libs', 'page-two-libs'];

if (lib && checker && report && engine) {
  // ---- 1. (d) the deck passes the jqit:ppt checker with no error, for every made-up assessment, branded and plain -------------------------------
  const built = {};
  for (const name of CASES) {
    const md = read(path.join(casesDir, name, 'output.md'));
    const spec = lib.pptxSpec(md, { branding: true });
    for (const branding of [true, false]) {
      const bytes = await lib.pptxBytes(md, { branding }, engine);
      built[`${name}:${branding}`] = bytes;
      const j = judge(bytes, spec.meta.classification);
      ok(bytes instanceof Uint8Array && bytes[0] === 0x50 && bytes[1] === 0x4b, `${name} (${branding ? 'branded' : 'plain'}): the deck is a zip package`);
      ok(j.errors.length === 0, `${name} (${branding ? 'branded' : 'plain'}): the jqit:ppt checker names no error`, j.said);
      ok(j.warnings.length === 0, `${name} (${branding ? 'branded' : 'plain'}): the jqit:ppt checker names no warning`, j.said);
    }
  }
  // ---- 2. (e) the standard's order: cover, executive summary, sections, decisions requested, appendix; the marking on the cover and in the meta -------
  {
    const spec = lib.pptxSpec(base, { branding: true });
    const kinds = spec.slides.map((s) => s.archetype);
    const at = (k) => kinds.indexOf(k);
    ok(kinds[0] === 'cover', 'the first slide is the cover', kinds.join(','));
    ok(kinds[1] === 'summary', 'the second slide is the executive summary', kinds.join(','));
    const dec = kinds.lastIndexOf('decisions');
    const div = kinds.findIndex((k, i) => k === 'divider' && spec.slides[i].appendix);
    ok(dec > 1 && div > dec, 'decisions requested come after every section and before the appendix divider', kinds.join(','));
    ok(div >= 0 && div < kinds.length - 1 && kinds.slice(div + 1).every((k) => k !== 'divider' && k !== 'cover') && spec.slides.slice(div + 1).every((s) => s.appendix === true), 'the appendix divider is followed by appendix slides only, and is not the last slide');
    ok(at('divider') === div, 'the one divider is the appendix divider (no section divider is made up: the assessment gives no question for one)');
    ok(typeof spec.meta.classification === 'string' && spec.meta.classification.length > 3 && spec.slides[0].classification === spec.meta.classification && spec.slides.every((s) => typeof s.footer === 'string'), 'the classification marking is set, on the cover and in the meta', spec.meta.classification);
    ok(spec.slides[0].title === 'Parcel Locker Notifier' && spec.slides[0].subtitle === 'Secure by Design assessment' && spec.slides[0].run === '2026-12-02', 'the cover names the solution, the paper and the assessment date, all from the assessment', JSON.stringify([spec.slides[0].title, spec.slides[0].subtitle, spec.slides[0].run]));
    ok(spec.slides[1].title.startsWith('Proposed outcome: Non-compliant') && spec.slides[1].lines.length === 3, 'the executive summary is titled with the assessment\'s own outcome line and holds its three bullets', JSON.stringify([spec.slides[1].title, spec.slides[1].lines.length]));
    // the deck itself, read back: the closing page the engine adds is the last slide, after the appendix, and the marking is on every slide
    const texts = slideTexts(built['ok-design-only:true']);
    const closing = texts.findIndex((t) => /Thank you/.test(t));
    const appendixAt = texts.findIndex((t) => /Appendix/.test(t));
    ok(texts.length === spec.slides.length + 1 && closing === texts.length - 1 && closing > appendixAt, 'the deck holds the spec\'s slides and the closing page last, after the appendix', `${texts.length} slides, closing ${closing}, appendix ${appendixAt}`);
    ok(texts.every((t) => t.toUpperCase().includes(spec.meta.classification.toUpperCase())), 'the classification marking is on every slide of the deck', spec.meta.classification);
  }
  // ---- 3. the decisions slide: never dropped ------------------------------------------------------------------------------------------------
  {
    const spec = lib.pptxSpec(base, { branding: true });
    const d = spec.slides.find((s) => s.archetype === 'decisions');
    ok(!!d && d.items.length === 2 && /missing authentication of the courier system/.test(d.items[0]) && /^Proposed outcome:/.test(d.items[1]), 'the decision the assessment asks is on the decisions slide, in its own words', JSON.stringify(d && d.items));
    ok(spec.slides[0].paperType === 'For Decision', 'a paper that asks a decision is marked For Decision on the cover');
    const noAsk = base.replace(/^- Decision asked:.*\n/m, '');
    const s2 = lib.pptxSpec(noAsk, { branding: true });
    const d2 = s2.slides.find((s) => s.archetype === 'decisions');
    ok(!!d2 && d2.items.length === 2 && /^For noting only/.test(d2.items[0]) && /^Proposed outcome:/.test(d2.items[1]) && s2.slides[0].paperType === 'For Noting', 'with no decision asked the decisions slide stays and says "For noting only"', JSON.stringify(d2 && d2.items));
  }
  // ---- 4. the words are the assessment's, passed as plain text -------------------------------------------------------------------------------
  {
    const spec = lib.pptxSpec(base, { branding: true });
    const flat = JSON.stringify(spec);
    ok(flat.includes('Notifier web service, Locker controller, Resident phone flow') && flat.includes('Owned by the courier; not described in the inputs.'), 'a table cell of the assessment is on a slide word for word');
    ok(flat.includes('R-01') && flat.includes('Authenticate the courier system on every event'), 'the threat model and control rows are in the deck');
    const hostile = [
      '# Secure by Design assessment: <script>alert(1)</script> & "Co"',
      '',
      '## 0. Summary',
      '- Proposed outcome: **Compliant** with `code` and a [link](https://evil.example/x) & <b>tag</b> ]]> end.',
      '- Decision asked: none.',
      '',
      '## 1. Scope',
      '| A | B |',
      '| --- | --- |',
      '| <img src=x onerror=alert(1)> | "quoted" & more |',
      '',
    ].join('\n');
    const bytes = await lib.pptxBytes(hostile, { branding: true }, engine);
    const parts = allParts(bytes);
    const names = Object.keys(parts);
    const slideXml = names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).map((n) => parts[n]).join('\n');
    ok(!/<script|<img /i.test(slideXml) && /&lt;script&gt;alert\(1\)&lt;[/]script&gt;/i.test(slideXml), 'the assessment\'s markup is text in the deck, never markup');
    const files = names.filter((n) => !n.endsWith('/'));
    ok(!files.some((n) => /^ppt\/(embeddings|activeX)\//.test(n) || /vbaProject|\.bin$|\.js$|\.exe$/i.test(n)), 'the deck holds no object, no macro and no script part (its one picture is the brand logo, row 7b)', files.filter((n) => /embed|vba|\.bin|\.js$/i.test(n)).join(','));
    ok(!Object.entries(parts).some(([n, t]) => /\.rels$/.test(n) && /TargetMode="External"/.test(t)), 'no relationship in the deck points outside the file');
    ok(!/<a:hlinkClick|<a:hlinkMouseOver|<p:oleObj|<p:custDataLst/.test(slideXml), 'no slide holds a link, an action or an embedded object');
    ok(/link \(https:\/\/evil\.example\/x\)/.test(slideXml.replace(/&amp;/g, '&')) || /link/.test(slideXml), 'a link in the assessment keeps its words, as text');
    const j = judge(bytes, lib.pptxSpec(hostile, { branding: true }).meta.classification);
    ok(j.errors.length === 0, 'the hostile text still passes the jqit:ppt checker with no error', j.said);
  }
  // ---- 5. (f) the branded deck carries the JQiT brand and the footer line; the plain deck carries neither --------------------------------------
  {
    const B = allParts(built['ok-design-only:true']);
    const P = allParts(built['ok-design-only:false']);
    const joined = (o) => Object.values(o).join('\n');
    ok(joined(B).includes(report.FOOTER_LINE), 'the branded deck carries the footer line the HTML report carries');
    ok(/JQiT/.test(joined(B)) && joined(B).toUpperCase().includes(lib.PPTX_BRAND.primary), 'the branded deck carries the JQiT name and the brand colour', lib.PPTX_BRAND.primary);
    ok(!/JQiT/i.test(joined(P)) && !joined(P).toUpperCase().includes(lib.PPTX_BRAND.primary) && !joined(P).includes('Not reviewed by'), 'the plain deck carries no JQiT name, no brand colour and no footer line');
    const slidesOf = (o) => Object.entries(o).filter(([n]) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).map(([, t]) => t).join('\n');
    ok(/typeface="Segoe UI"/.test(slidesOf(B)) && !/Segoe UI/.test(slidesOf(P)), 'the slides of the branded deck are drawn in the brand font; the slides of the plain deck are not');
    ok(/^#[0-9A-Fa-f]{6}$/.test('#' + lib.PPTX_BRAND.primary) && report.htmlPage(base, { branding: true }).toUpperCase().includes(lib.PPTX_BRAND.primary), 'the brand colour is the one the HTML report uses (no drift between the writers)', lib.PPTX_BRAND.primary);
  }
  // ---- 6. the same assessment makes the same structure every time ---------------------------------------------------------------------------------
  {
    const again = await lib.pptxBytes(base, { branding: true }, engine);
    ok(JSON.stringify(slideTexts(again)) === JSON.stringify(slideTexts(built['ok-design-only:true'])), 'two builds of one assessment have the same slides, word for word');
    ok(JSON.stringify(lib.pptxSpec(base, { branding: true })) === JSON.stringify(lib.pptxSpec(base, { branding: true })), 'the deck spec of one assessment is the same every time');
  }
  // ---- 7. a long table is cut across slides, a wide one goes to the appendix ----------------------------------------------------------------------------
  {
    const spec = lib.pptxSpec(read(path.join(casesDir, 'ok-ai', 'output.md')), { branding: true });
    // send-back item 8: the threat model and the status grid are table slides too (their cells are checked by their own rows)
    const tableSlides = spec.slides.filter((s) => s.archetype === 'comparison' || s.archetype === 'threat-model' || s.archetype === 'status-grid');
    const tables = tableSlides.filter((s) => s.archetype === 'comparison');
    ok(tableSlides.length >= 6 && tables.every((s) => s.rows.length >= 1 && s.rows.every((r) => r.length === s.headers.length)), 'every table is a table slide whose rows each have a cell for every column', String(tableSlides.length));
    const wide = tables.filter((s) => s.headers.length >= 7);
    ok(wide.length >= 2 && wide.every((s) => s.appendix === true), 'a table of seven columns or more is in the appendix', wide.map((s) => s.title).join(','));
  }
}

// ---- 7b. the one picture: the brand logo on the cover and the closing slide, nowhere else (send-back item 8) -------------------------------------
// The rule. A branded deck holds one picture on the cover, the same picture on the closing slide, and no other picture on any slide. That
// picture is the jqit.com.au master logo, judged by its pinned sha256 (the bake copy in build-report.mjs). A plain deck holds no picture.
{
  const LOGO = typeof report?.brandLogo === 'function' ? report.brandLogo() : null;
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  const logoSha = LOGO ? logoSha256(LOGO) : null;
  ok(!!LOGO && /^[0-9a-f]{64}$/.test(logoSha) && LOGO.aspect > 2 && LOGO.aspect < 3, 'the report copy offers the brand logo: its bytes and its shape (about 2.5 to 1)', LOGO ? `${logoSha.slice(0, 12)} ${LOGO.aspect}` : 'report.brandLogo is missing');
  // the pin itself is the site's (BRAND-ASSETS.json, read by the bake). The bake check (--check) and this row both need the site on this machine.
  // the site's pin of the logo (BRAND-ASSETS.json, read by the bake) and the commit that last changed it: the PNG records that commit
  let site = null;
  try { site = (await import(pathToFileURL(path.join(skillDir, 'vendor', 'brand-bake.mjs')).href)).readSite(); } catch { site = null; }
  // the PNG is rendered from the pinned logo (architect's option C): LOGO-PNG.txt records the logo's commit and the PNG's size, and the copy holds the PNG
  const pngNote = (() => { try { return Object.fromEntries(fs.readFileSync(path.join(skillDir, 'vendor', 'brand', 'LOGO-PNG.txt'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('='))); } catch { return null; } })();
  ok(!!LOGO && !!pngNote && LOGO.path.startsWith('data:image/png;base64,') && String(LOGO.width) === pngNote.width && String(LOGO.height) === pngNote.height && /^[0-9a-f]{64}$/.test(logoSha), 'the logo is one PNG, with its width and height declared as its record says', `${String(LOGO && LOGO.width)} x ${String(LOGO && LOGO.height)}`);
  if (site) ok(!!pngNote && pngNote.logoCommit === site.logoCommit, 'the PNG was rendered from the logo the site has now (the same logo commit)', `${String(pngNote && pngNote.logoCommit)} vs ${site.logoCommit}`);
  else console.log('SKIP the logo commit: the jqit.com.au site is not on this machine, so the PNG record is not checked against it here (the bake check names the same skip)');
  const WRONG = { path: 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 4"><rect width="10" height="4" fill="#000000"/></svg>').toString('base64'), aspect: 2.5, kind: 'wordmark' };
  const asset = LOGO ? { path: LOGO.path, aspect: LOGO.aspect, kind: 'wordmark' } : null;
  // the picture breaks of one deck: [] when the rule holds, else one line per break
  const pictureBreaks = (bytes) => {
    const z = checker.readZip(Buffer.from(bytes));
    const names = [...z.keys()].filter((n) => !n.endsWith('/'));
    const breaks = [];
    for (const m of names.filter((n) => /^ppt\/media\//.test(n))) if (!LOGO || sha(z.get(m)()) !== logoSha) breaks.push(`${m} is not the brand logo`);
    const slideNames = names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
    const closing = slideTexts(bytes).findIndex((t) => /Thank you/.test(t));
    slideNames.forEach((n, i) => {
      // a picture is one <p:pic> on the slide; pptxgenjs stores an SVG with a fallback part, so a picture has two image relationships
      const pictures = (z.get(n)().toString('utf8').match(/<p:pic\b/g) || []).length;
      const want = i === 0 || i === closing ? 1 : 0;
      if (pictures !== want) breaks.push(`slide ${i + 1} holds ${pictures} picture(s), the rule wants ${want}`);
    });
    if (closing < 0) breaks.push('no closing slide was found');
    return breaks;
  };
  // the writer's own deck engine call, with the given assets (the writer passes the logo on the cover; a row may pass other ones)
  const spec = lib ? lib.pptxSpec(base, { branding: true }) : null;
  const build = async (assets) => {
    const d = await engine.buildDeck(spec, { brand: lib.PPTX_BRAND, thresholds: lib.PPTX_BANDS, pptxgen: lib.logoPlacer(engine.pptxgen), assets });
    return new Uint8Array(await d.write({ outputType: 'uint8array' }));
  };
  if (lib && engine && asset) {
    const real = await lib.pptxBytes(base, { branding: true }, engine);
    const breaksReal = pictureBreaks(real);
    ok(breaksReal.length === 0, 'the branded deck holds the brand logo once on the cover and once on the closing slide, and no other picture', breaksReal.join(' | '));
    const jr = judge(real, spec.meta.classification);
    ok(jr.errors.length === 0, 'the jqit:ppt checker passes the branded deck with the logo manifest and no --no-images', jr.said);
    const plain = await lib.pptxBytes(base, { branding: false }, engine);
    ok(!Object.keys(allParts(plain)).some((n) => /^ppt\/media\/.+[^/]$/.test(n)), 'the plain deck holds no picture at all');
    const wrongCover = await build({ cover: { logoCard: { ...WRONG }, background: null } });
    ok(pictureBreaks(wrongCover).some((b) => /is not the brand logo/.test(b)), 'a different image on the cover fails the rule (a user-supplied picture is refused the same way)', pictureBreaks(wrongCover).join(' | '));
    // the engine's per-page logo mark puts the same logo on every content slide, slide 3 among them
    const slide3 = await build({ cover: { logoCard: asset }, logoMark: asset });
    ok(pictureBreaks(slide3).some((b) => /slide 3 holds 1/.test(b)), 'the right logo on slide 3 (a per-page mark) fails the rule', pictureBreaks(slide3).join(' | '));
    const twoOnCover = await build({ cover: { logoCard: asset, logoSecondary: asset } });
    ok(pictureBreaks(twoOnCover).some((b) => /slide 1 holds 2/.test(b)), 'two logos on the cover fail the rule', pictureBreaks(twoOnCover).join(' | '));
  } else {
    ok(false, 'the logo rows can run (the report copy, the writer and the engine load)', `${!!LOGO} ${!!lib} ${!!engine}`);
  }
}

// ---- 8. the command line: the file, the options and the refusals -------------------------------------------------------------------------------
{
  const out = fresh();
  const r = cli(['--output', okOutput, '--design', okDesign, '--packs', packsDir, '--out-dir', out]);
  ok(r.code === 0 && /^verdict: pass$/m.test(r.out), 'the command line writes the deck and says verdict: pass', `${r.code} ${r.out.slice(0, 200)} ${r.err.slice(0, 200)}`);
  ok(JSON.stringify(listing(out)) === JSON.stringify(['mysbd-report.pptx']), 'the folder holds mysbd-report.pptx and nothing else (no half-built part is left)', String(listing(out)));
  if (checker && listing(out) && listing(out).includes('mysbd-report.pptx')) {
    const file = path.join(out, 'mysbd-report.pptx');
    const spec = lib ? lib.pptxSpec(base, { branding: true }) : null;
    const manifestFile = path.join(tmpRoot, 'logo-manifest.json');
    fs.writeFileSync(manifestFile, JSON.stringify(logoManifest()));
    const v = spawnSync(process.execPath, [verifyPath, file, '--manifest', manifestFile, '--marking', spec ? spec.meta.classification : 'x'], { encoding: 'utf8' });
    ok(v.status === 0 && /0 error\(s\)/.test(v.stdout || ''), 'the jqit:ppt checker, run on the file as its own command line with the logo manifest, exits 0 with 0 errors', `${v.status} ${String(v.stdout).trim()}`);
    ok(fs.readFileSync(file).includes(Buffer.from(report.FOOTER_LINE)) || /JQiT/.test(allParts(fs.readFileSync(file))['ppt/slides/slide1.xml'] || ''), 'the default file is the branded deck');
  }
  const outPlain = fresh();
  const rp = cli(['--output', okOutput, '--design', okDesign, '--packs', packsDir, '--out-dir', outPlain, '-plain']);
  ok(rp.code === 0 && listing(outPlain) && listing(outPlain).includes('mysbd-report.pptx'), '-plain writes the plain deck', `${rp.code} ${rp.out.slice(0, 200)}`);
  if (listing(outPlain) && listing(outPlain).includes('mysbd-report.pptx')) {
    const parts = allParts(fs.readFileSync(path.join(outPlain, 'mysbd-report.pptx')));
    ok(!/JQiT/i.test(Object.values(parts).join('\n')), '-plain leaves the JQiT name out of every part of the file');
  }
  const refused = fresh();
  const rr = cli(['--output', path.join(casesDir, 'old-numbering', 'output.md'), '--design', path.join(casesDir, 'old-numbering', 'design.md'), '--packs', packsDir, '--out-dir', refused]);
  ok(rr.code === 1 && /verdict: refuse/.test(rr.out) && JSON.stringify(listing(refused)) === '[]', 'an assessment the checker refuses makes no deck (exit 1, the folder stays empty)', `${rr.code} ${rr.out.slice(0, 160)}`);
  const noDir = cli(['--output', okOutput, '--design', okDesign, '--packs', packsDir]);
  ok(noDir.code === 2 && /--out-dir is required/.test(noDir.out), 'no --out-dir is an error (exit 2)', `${noDir.code} ${noDir.out.slice(0, 120)}`);
  const inside = cli(['--output', okOutput, '--design', okDesign, '--packs', packsDir, '--out-dir', path.join(skillDir, 'cases')]);
  ok(inside.code === 2 && /inside this skill/.test(inside.out), 'a folder inside the skill\'s own folder is refused (exit 2)', `${inside.code} ${inside.out.slice(0, 120)}`);
  const missing = cli(['--output', okOutput, '--design', okDesign, '--packs', packsDir, '--out-dir', path.join(tmpRoot, 'no-such-folder')]);
  ok(missing.code === 2 && /does not exist/.test(missing.out), 'a folder that does not exist is an error (exit 2)', `${missing.code} ${missing.out.slice(0, 120)}`);
  const unknown = cli(['--output', okOutput, '--bogus']);
  ok(unknown.code === 2 && /unknown option/.test(unknown.out), 'an unknown option is an error (exit 2)', `${unknown.code} ${unknown.out.slice(0, 120)}`);
}

// ---- 9. the pinned bundle: an engine whose pptxgenjs file is not the pinned one is never run ------------------------------------------------------
if (lib && typeof lib.loadEngine === 'function') {
  const tmp = fresh();
  if (fs.existsSync(vendorDir)) fs.cpSync(vendorDir, tmp, { recursive: true });
  const bundle = path.join(tmp, 'pptxgen.bundle.js');
  fs.writeFileSync(bundle, fs.existsSync(bundle) ? fs.readFileSync(bundle, 'utf8') + '\n// changed\n' : '// none\n');
  let message = '';
  try { await lib.loadEngine({ vendorDir: tmp }); } catch (e) { message = String(e.message || e); }
  ok(/pptxgen\.bundle\.js/.test(message) && /SHA-256|pinned/i.test(message), 'a changed bundle is refused before it runs, naming the file and the pin', message.slice(0, 200));
  const tmp2 = fresh();
  if (fs.existsSync(vendorDir)) fs.cpSync(vendorDir, tmp2, { recursive: true });
  fs.writeFileSync(path.join(tmp2, 'pptxgen.bundle.js.sha256'), `${'0'.repeat(64)}  pptxgen.bundle.js\n`);
  let message2 = '';
  try { await lib.loadEngine({ vendorDir: tmp2 }); } catch (e) { message2 = String(e.message || e); }
  ok(message2 !== '', 'a changed pin file is refused too (the bundle no longer matches it)', message2.slice(0, 200));
}

// ---- the threat slide's "Risk scale" footnote never runs into a table that PowerPoint grows to fit its text ----------------
// The engine draws the footnote at a fixed place under the table (bodyBottom minus 0.3 inch), and PowerPoint makes each row as tall as its
// wrapped text needs. So the builder splits a threat table whose estimated bottom would reach the footnote. The estimate here is written out
// on its own, with a wider character (0.6 em) than the builder's, so a rendered table never reaches the footnote.
{
  const long = 'A made-up threat description that keeps on going so that it wraps onto many lines in a narrow column of the table';
  const rowsMd = [1, 2, 3, 4, 5, 6].map((k) => `| T${k} | ${long} ${k} | STRIDE-S Spoofing | TS-A1 Individual outsider | C-0${k} over F-01 | Moderate, High, Moderate | PR.AA Access control, with a longer name for the control | - | none |`).join('\n');
  const footMd = ['# Secure by Design assessment: Made-up Footnote', '', '## 6. Threat model - standard', '', '| ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |', rowsMd, ''].join('\n');
  const threatSlides = lib.pptxSpec(footMd, { branding: true }).slides.filter((s) => s.archetype === 'threat-model');
  // the table's top and the footnote's top, in inches, as the engine places them (title rule 1.34, body gap 0.25, the table 0.38 lower)
  const tableTop = 1.34 + 0.25 + 0.38;
  const footTop = 6.59 - 0.3;
  const gap = 0.1;
  const estimatedBottom = (threats) => {
    const widths = [0.13, 0.15, 0.26, 0.11, 0.24, 0.11].map((f) => f * 11.95 - 0.2);
    const sizes = [10, 10, 9, 10, 9, 10];
    const given = Math.min(0.9, (6.59 - tableTop - 0.62) / Math.max(1, threats.length));
    let y = tableTop + 0.34;
    for (const t of threats) {
      const cells = [t.category, t.threat, t.description, t.inherent.rating, (t.controls ?? []).join('\n'), t.residual.rating];
      const lines = Math.max(1, ...cells.map((text, k) => String(text).split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(part.length / Math.floor(widths[k] / (sizes[k] * 0.6 / 72)))), 0)));
      y += Math.max(given, lines * (Math.max(...sizes) * 1.25 / 72) + 0.12);
    }
    return y;
  };
  const counted = threatSlides.reduce((n, s) => n + s.threats.length, 0);
  ok(threatSlides.length >= 1 && counted === 6, 'the made-up threat table keeps all six threats across its slides (a positive control)', `${threatSlides.length} slide(s), ${counted} threats`);
  for (const s of threatSlides) {
    const bottom = estimatedBottom(s.threats);
    ok(bottom + gap <= footTop, `the footnote's top edge (${footTop.toFixed(2)} in) is below the estimated table bottom plus the gap, on "${s.title}"`, `estimated table bottom ${bottom.toFixed(2)} in, with gap ${(bottom + gap).toFixed(2)} in`);
    ok(bottom <= 6.84, `the table on "${s.title}" stays inside the footer band (above 6.84 in)`, bottom.toFixed(2));
  }
}

console.log(`${assertions} assertions, ${failures} failures`);
fs.rmSync(tmpRoot, { recursive: true, force: true });
process.exit(failures === 0 ? 0 : 1);
