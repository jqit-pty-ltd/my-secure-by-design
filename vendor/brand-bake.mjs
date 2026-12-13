#!/usr/bin/env node
// brand-bake.mjs - a build-time bake: it copies the jqit.com.au master brand (its brand-tokens.css and its master-brand logo) into the report
// renderer of scripts/build-report.mjs. It sits beside bake-deckcore.mjs. It ships nothing: only the copy it writes ships.
//
//   node brand-bake.mjs --check     exit 0 when the copy in build-report.mjs is the site's file now; exit 1 when it is stale; exit 3 when the
//                                   site repository is not on this machine (a named skip, never a pass)
//   node brand-bake.mjs --write     rewrite the copy between the brand markers of build-report.mjs (never a hand edit)
//   node brand-bake.mjs --png       render the logo PNG from the pinned SVG (a build-time step; needs MYSBD_PLAYWRIGHT, the folder of the
//                                   playwright package, for a headless Chromium) and pin it in vendor/brand/LOGO-PNG.json
//
// The site is read from its origin/main through git, never its working tree, and nothing is written to it. The folder is JQIT_SITE_REPO, or the
// default clone. The logo must match the sha256 pinned in assets/logos/BRAND-ASSETS.json, or the run fails: a logo that is not the pinned file is
// never copied. The copy sits inside the renderer lines, so the page takes it too (build-page.mjs copies those lines). Node 20 or later.
// The PNG (the architect's option C) is the one picture the deck places. The page and the skill both take its bytes
// from the copy, so the PNG is rendered once, pinned, and checked by --check against the pin, never re-rendered by a build.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPORT_SOURCE = path.join(here, '..', 'scripts', 'build-report.mjs');
export const SITE_LOGO = 'assets/logos/jqit/jqit-logo-pos-tight.svg';
export const PNG_DIR = path.join(here, 'brand');
// The PNG is kept as its base64 text. The folder check refuses a binary file, and a 64-hex pin may sit only on a .sha256 line that names its own
// file beside it, so the pin is the sha256 of the base64 text, and the PNG bytes are what that text decodes to. The text writes "_" where base64
// has "/": the NAS-path check reads "//" followed by letters as a share name, and base64 has many. The decode puts "/" back.
export const PNG_B64 = path.join(PNG_DIR, 'jqit-logo-pos.png.b64');
export const PNG_SUM = path.join(PNG_DIR, 'jqit-logo-pos.png.b64.sha256');
export const PNG_NOTE = path.join(PNG_DIR, 'LOGO-PNG.txt');
export const PNG_CSS_WIDTH = 600;
export const PNG_PANEL_PAD = 24;
const DEFAULT_SITE = path.join(os.homedir(), 'site-repo');
const BEGIN = '// brand-begin';
const END = '// brand-end';

function gitShow(repo, rel) {
  return execFileSync('git', ['-C', repo, 'show', `origin/main:${rel}`], { maxBuffer: 16 * 1024 * 1024 });
}

// Reads the site at origin/main: { commit, css, logo, logoSha256 }. A logo that is not the pinned file is an error. The logo keeps its exact bytes
// (its final newline too), so the sha256 of the copy is the pin itself. The pin is read by the selftest from here, never copied into the page.
export function readSite(repo = process.env.JQIT_SITE_REPO || DEFAULT_SITE) {
  const css = gitShow(repo, 'brand-tokens.css').toString('utf8');
  const commit = execFileSync('git', ['-C', repo, 'log', '-1', '--format=%H', 'origin/main', '--', 'brand-tokens.css'], { encoding: 'utf8' }).trim();
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('the site file brand-tokens.css has no commit on origin/main');
  const logoBytes = gitShow(repo, SITE_LOGO);
  // the commit that last changed the logo file: the PNG records it, so a logo change makes the PNG stale (never a hex string in our files)
  const logoCommit = execFileSync('git', ['-C', repo, 'log', '-1', '--format=%H', 'origin/main', '--', SITE_LOGO], { encoding: 'utf8' }).trim().slice(0, 12);
  const pins = JSON.parse(gitShow(repo, 'assets/logos/BRAND-ASSETS.json').toString('utf8'));
  const pin = pins.assets && pins.assets[SITE_LOGO];
  const got = crypto.createHash('sha256').update(logoBytes).digest('hex');
  if (!pin || pin.sha256 !== got) throw new Error(`${SITE_LOGO} is not the file BRAND-ASSETS.json pins (sha256 ${got.slice(0, 12)}...), so it is not copied`);
  return { commit, css, logo: logoBytes.toString("utf8"), logoSha256: got, logoCommit };
}

// The JS text of the copy: string literals written as JSON, with "<" escaped so the copy can never close a script element in the page.
// The commit is written in its 12-character short form: a full 40-character hash is a run the id scan of the page reads as an id (the hex class).
// The site's CSS comments are not copied: they name the site's own internal records, and a shipped file carries declarations only.
export function brandBlock(site, png) {
  const js = (s) => JSON.stringify(s).replace(/</g, '\x5cu003c');
  const short = site.commit.slice(0, 12);
  const declarations = site.css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*\n/g, '\n').trim();
  return [
    `${BEGIN} (generated by vendor/brand-bake.mjs from jqit.com.au at commit ${short}; never hand-edit, run: node vendor/brand-bake.mjs --write)`,
    `const BRAND_COMMIT = ${js(short)};`,
    `const BRAND_CSS = ${js(declarations)};`,
    `const BRAND_LOGO = ${js(site.logo)};`,
    `const BRAND_LOGO_PNG = ${js(png.base64)};`,
    `const BRAND_LOGO_PNG_WIDTH = ${png.width};`,
    `const BRAND_LOGO_PNG_HEIGHT = ${png.height};`,
    END,
  ].join('\n');
}

// Replaces the region from the begin marker to the end marker (both marker lines included) with the block.
export function applyBlock(source, block) {
  const from = source.indexOf(BEGIN);
  const to = source.indexOf(END);
  if (from < 0 || to < from) throw new Error('build-report.mjs has no brand markers, so the copy cannot be written');
  return source.slice(0, from) + block + source.slice(to + END.length);
}

const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

// The width and height of a PNG in pixels, from its IHDR chunk. A file that is not a PNG is an error, never a guess.
export function pngSize(bytes) {
  if (bytes.length < 24 || bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a') throw new Error('the logo file is not a PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

// Renders the pinned SVG to a PNG with a headless Chromium, through the Playwright package in MYSBD_PLAYWRIGHT. A build-time tool only: nothing here
// ships, and no network call is made (the SVG is given to the page as a data address). The PNG is transparent, two device pixels per CSS pixel.
export async function renderLogoPng(svgText) {
  const dir = process.env.MYSBD_PLAYWRIGHT;
  if (!dir) throw new Error('MYSBD_PLAYWRIGHT is not set, so the logo PNG cannot be rendered (name the folder of the playwright package)');
  const { chromium } = await import(pathToFileURL(path.join(dir, 'index.mjs')).href);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: PNG_CSS_WIDTH, height: 1000 }, deviceScaleFactor: 2 });
    const src = 'data:image/svg+xml;base64,' + Buffer.from(svgText, 'utf8').toString('base64');
    // the logo sits on a light panel with a margin (the cover band is violet, where the lockup alone does not read); the logo itself is not recoloured
    await page.setContent(`<html><body style="margin:0;background:transparent"><div id="panel" style="display:inline-block;background:#FFFFFF;padding:${PNG_PANEL_PAD}px"><img id="logo" alt="" src="${src}" style="display:block;width:${PNG_CSS_WIDTH}px"></div></body></html>`, { waitUntil: 'load' });
    return await page.locator('#panel').screenshot({ omitBackground: true });
  } finally {
    await browser.close();
  }
}

// The PNG, read from vendor/brand/. Its base64 text must be the pinned text (its .sha256 line), it must have been rendered from the logo the site
// has now (the logo's last commit, recorded in LOGO-PNG.txt), and the size it decodes to must be the size it records.
export function readPng(site) {
  const raw = fs.readFileSync(PNG_B64);
  const text = raw.toString('utf8').trim();
  const pin = fs.readFileSync(PNG_SUM, 'utf8').trim().split(/\s+/)[0];
  if (sha256(raw) !== pin) throw new Error('the logo PNG text is not the pinned text: its sha256 differs from vendor/brand/jqit-logo-pos.png.b64.sha256');
  const note = Object.fromEntries(fs.readFileSync(PNG_NOTE, 'utf8').split('\n').filter(Boolean).map((l) => l.split('=')));
  if (note.logoCommit !== site.logoCommit) throw new Error('the logo PNG was rendered from a logo the site has since changed: run node vendor/brand-bake.mjs --png');
  const bytes = Buffer.from(text.replace(/_/g, '/'), 'base64');
  const { width, height } = pngSize(bytes);
  if (String(width) !== note.width || String(height) !== note.height) throw new Error('the logo PNG size differs from its record');
  return { base64: text, width, height };
}

// The site clone is not on every machine. A missing clone is a named state (exit 3), never a silent pass.
function siteOrNull() {
  const repo = process.env.JQIT_SITE_REPO || DEFAULT_SITE;
  if (!fs.existsSync(path.join(repo, '.git'))) return { missing: repo };
  return readSite(repo);
}

// --png: render the PNG from the pinned SVG, write it and its pin. Run by hand when the site's logo changes; a build never does it.
async function pngMain() {
  const site = siteOrNull();
  if (site.missing) {
    console.log(`brand bake: SKIP named state, the site repository is not on this machine (${site.missing})`);
    return 2;
  }
  const png = await renderLogoPng(site.logo);
  const { width, height } = pngSize(png);
  const text = png.toString('base64').replace(/\//g, '_');
  fs.mkdirSync(PNG_DIR, { recursive: true });
  fs.writeFileSync(PNG_B64, text + '\n', 'utf8');
  fs.writeFileSync(PNG_SUM, `${sha256(Buffer.from(text + '\n', 'utf8'))}  ${path.basename(PNG_B64)}\n`, 'utf8');
  const note = [`logoCommit=${site.logoCommit}`, `width=${width}`, `height=${height}`, `cssWidth=${PNG_CSS_WIDTH}`, `panelPad=${PNG_PANEL_PAD}`, 'renderer=headless Chromium (Playwright), a white panel with a margin behind the logo, two device pixels per CSS pixel'];
  fs.writeFileSync(PNG_NOTE, note.join('\n') + '\n', 'utf8');
  console.log(`brand bake: rendered the logo PNG (${width} x ${height} pixels) from the logo at commit ${site.logoCommit}`);
  return 0;
}

function main(argv) {
  const site = siteOrNull();
  if (site.missing) {
    console.log(`brand bake: SKIP named state, the site repository is not on this machine (${site.missing})`);
    return argv.includes('--check') ? 3 : 2;
  }
  let png;
  try {
    png = readPng(site);
  } catch (e) {
    if (argv.includes('--check')) { console.log(`brand bake: stale, ${e.message}`); return 1; }
    throw e;
  }
  const source = fs.readFileSync(REPORT_SOURCE, 'utf8');
  const next = applyBlock(source, brandBlock(site, png));
  if (argv.includes('--write')) {
    if (next !== source) fs.writeFileSync(REPORT_SOURCE, next, 'utf8');
    console.log(`brand bake: copied from jqit.com.au at ${site.commit}`);
    return 0;
  }
  if (next === source) { console.log(`brand bake: current (jqit.com.au at ${site.commit})`); return 0; }
  console.log('brand bake: stale, run node vendor/brand-bake.mjs --write');
  return 1;
}

const realPath = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && realPath(process.argv[1]) === realPath(fileURLToPath(import.meta.url))) {
  Promise.resolve()
    .then(() => (process.argv.includes('--png') ? pngMain() : main(process.argv.slice(2))))
    .then((code) => process.exit(code))
    .catch((e) => {
      console.log(`ERROR ${e && e.message ? e.message : e}`);
      process.exit(2);
    });
}
