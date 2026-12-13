#!/usr/bin/env node
// send-back-034.test.mjs - the 0.3.4 send-back rows for the online and offline page (PR 1: page and CSS items).
//
//   node send-back-034.test.mjs > <log> 2>&1
//
// Node only: reads the page sources and the page logic. No browser, no network, no key.
// The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import * as logic from './page-logic.mjs';
import * as report from '../scripts/build-report.mjs';
import * as docxWriter from '../scripts/build-docx.mjs';
import * as pptxWriter from '../scripts/build-pptx.mjs';
import * as docxChecker from '../scripts/check-docx.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(here, name), 'utf8');

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) { failures++; console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`); }
}

const template = read('page.template.html');
const css = read('page.style.css');
const ui = read('page-ui.js');

// item 5: the button text
ok(template.includes('Generate the Secure by Design Assessment'), 'item 5: the step 4 button reads "Generate the Secure by Design Assessment"');
ok(!template.includes('Generate the Secure by Design Document'), 'item 5: the old button text "Generate the Secure by Design Document" is gone');

// item 6: the wait text, with the 5 minutes the owner's run needed
const wait = logic.sendingStatus(4);
ok(wait === 'Sending... 4 s. A full design can take more than 5 minutes. Keep this page open until the file is saved.', 'item 6: the wait text reads "more than 5 minutes" as the owner asked', wait);

// item 12: say() must not throw when the element is absent (the online page has no status-* spans)
ok(/function say\(id, text\) \{ const el = \$\(id\); if \(el\) el\.textContent = text; \}/.test(ui), 'item 12: say() skips an absent element, so Clear reaches its final render()');

// item 13: the online page's Skill radio has an accessible name (a label around the card, as on the offline page)
ok(/<input type="radio" name="kind" id="kind-skill" value="skill" disabled aria-labelledby="kind-skill-name">/.test(template) && /id="kind-skill-name"/.test(template), 'item 13: the disabled Skill radio on the online page is named by its title (aria-labelledby), so it has an accessible name');

// item 7: one card rule, so the two descriptions start the same gap under their titles
ok(/\.mode-card\s*\{[^}]*align-content:\s*start/.test(css), 'item 7: .mode-card has align-content:start, so the Prompt description does not start lower');

// item 14: the greyed Skill card keeps its text readable (it used to sit at 55% opacity)
ok(!/\.mode-card\.off > \.mode-text > :not\(\.dl\) \{ opacity: \.55/.test(css), 'item 14: the greyed card text is not dropped to 55% opacity');

// item 15: the Connect button's error text reads at least 4.5:1 on white (the light theme)
function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrastOnWhite(hex) { return 1.05 / (lum(hex) + 0.05); }
// the light theme's value is the one in the light override block, which comes after the dark :root values
const badAll = [...css.matchAll(/--bad-text:\s*(#[0-9A-Fa-f]{6})/g)];
const badLight = badAll.length > 1 ? [null, badAll[badAll.length - 1][1]] : null;
ok(/button\.bad \{[^}]*color: var\(--bad-text\)/.test(css), 'item 15: button.bad reads its text colour from --bad-text, not the raw #f87171');
ok(badLight !== null && contrastOnWhite(badLight[1]) >= 4.5, 'item 15: the light --bad-text meets 4.5:1 on white', badLight ? contrastOnWhite(badLight[1]).toFixed(2) : 'no --bad-text token');

// item 1: the Skill strip has no hyphenation and does not cap its width at 44rem
ok(!/&shy;/.test(template.split('<ol class="flow"')[1]?.split('</ol>')[0] ?? ''), 'item 1: no soft hyphen inside the step strip (Customi-sation)');
ok(!/\.flow\s*\{[^}]*max-width:\s*44rem/.test(css), 'item 1: .flow is not capped at 44rem (704px), so the titles fit one line');

// send-back item 2: the report's look is the jqit.com.au site's. The site's brand-tokens.css is read from its repository (origin/main) and
// copied into the report at build time; the logo is the site's master-brand file, inline; no capitalised "JQIT" text; no network reference.
// The site clone is read here, never written. A missing clone fails the rows, never passes them.
const SITE_REPO = process.env.JQIT_SITE_REPO || join(homedir(), 'site-repo');
const FOOTER = 'Made with My Secure by Design by JQiT. Not reviewed by JQiT.';
let siteCss = null;
let siteCommit = null;
let siteLogo = null;
try {
  siteCss = execFileSync('git', ['-C', SITE_REPO, 'show', 'origin/main:brand-tokens.css'], { encoding: 'utf8' });
  siteCommit = execFileSync('git', ['-C', SITE_REPO, 'log', '-1', '--format=%H', 'origin/main', '--', 'brand-tokens.css'], { encoding: 'utf8' }).trim();
  siteLogo = execFileSync('git', ['-C', SITE_REPO, 'show', 'origin/main:assets/logos/jqit/jqit-logo-pos-tight.svg'], { encoding: 'utf8' }).trim();
} catch (e) { siteCss = null; }
ok(siteCss !== null && /^[0-9a-f]{40}$/.test(siteCommit || ''), 'item 2: the site clone is readable (brand-tokens.css and the logo at origin/main)', SITE_REPO);
const base = 'Assessment text for the branding rows.';
const branded = report.htmlPage(`# Secure by Design assessment\n\n## 1. Scope\n\nA paragraph.\n`, { branding: true });
const plainPage = report.htmlPage(`# Secure by Design assessment\n\n## 1. Scope\n\nA paragraph.\n`, { branding: false });
if (siteCss !== null) {
  ok(branded.includes(siteCommit.slice(0, 12)), 'item 2: the report names the site commit (its 12-character short form) its tokens were copied from');
  const tokens = [...siteCss.matchAll(/--(jqit-[a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)];
  const missing = tokens.filter(([, name, hex]) => !branded.includes(`--${name}:${hex}`)).map(([, name]) => name);
  ok(tokens.length > 20 && missing.length === 0, 'item 2: every master-brand token of the site file is in the report with the same value', `${tokens.length} tokens, missing: ${missing.slice(0, 5).join(', ') || 'none'}`);
  ok(branded.includes(siteLogo), 'item 2: the site master-brand logo is inline in the report, byte for byte');
  ok(!branded.includes('JQIT'), 'item 2: no capitalised "JQIT" text in the branded report');
  ok(!/<svg[^>]*>\s*<text/.test(branded) && !/<text[^>]*>[^<]*JQIT/.test(branded), 'item 2: the logo carries no text element spelled JQIT');
}
ok(branded.includes(`<p>${FOOTER}</p>`), 'item 2: the footer line stays on the branded report');
const noNetwork = branded.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
ok(!/https?:\/\//.test(noNetwork) && !/@import|<script|<link|<img/i.test(branded) && !/url\((?!#)/.test(branded), 'item 2: the branded report is one file with no network reference, no external font, no script and no image');
ok(!plainPage.includes('<svg') && !plainPage.includes('--jqit-violet') && !plainPage.includes(FOOTER), 'item 2: a plain report holds none of the brand (no logo, no site tokens, no footer)');
// the page copies the renderer (build-page.mjs renderer markers): the copy must make the same bytes as the module
{
  const { rendererText } = await import('./build-page.mjs');
  const src = readFileSync(join(here, '..', 'scripts', 'build-report.mjs'), 'utf8');
  const copy = rendererText(src).replace(/^export (class|function|async function|const|let) /gm, '$1 ');
  const fromCopy = new Function(`${copy}\nreturn { htmlPage };`)();
  const sample = `# Secure by Design assessment\n\n## 1. Scope\n\nA paragraph with \`code\`.\n`;
  ok(fromCopy.htmlPage(sample, { branding: true }) === report.htmlPage(sample, { branding: true }), 'item 2: the page renderer copy makes the same branded bytes as build-report.mjs (byte for byte)');
  ok(fromCopy.htmlPage(sample, { branding: false }) === report.htmlPage(sample, { branding: false }), 'item 2: the page renderer copy makes the same plain bytes as build-report.mjs (byte for byte)');
}

// send-back item 2: the copy in build-report.mjs is the site's file now. A fresh bake from the site repository at origin/main must equal the copy.
// When the site clone is not on this machine the bake reports a named skip (exit 3); that is printed, never counted as a pass.
{
  const bake = spawnSync(process.execPath, [join(here, '..', 'vendor', 'brand-bake.mjs'), '--check'], { encoding: 'utf8' });
  if (bake.status === 3) console.log(`  SKIP (named) item 2: the site repository is not on this machine, so the copy was not compared with a fresh bake :: ${bake.stdout.trim()}`);
  else ok(bake.status === 0, 'item 2: the committed brand copy equals a fresh bake from the site repository at its recorded commit', bake.stdout.trim() || bake.stderr.trim());
}

// send-back item 2, Word and PowerPoint: one colour source. The Word and PowerPoint writers and the Word checker read the site violet from the
// same token copy the report uses (report.brandToken), never a second hand-typed hex list. Red first: these rows fail before the change.
{
  const violet = typeof report.brandToken === 'function' ? report.brandToken('jqit-violet-500') : null;
  const violetDeep = typeof report.brandToken === 'function' ? report.brandToken('jqit-violet-700') : null;
  ok(violet === '7C3AED' && violetDeep === '5B21B6', 'send-back item 2: the token reader returns the site violet (7C3AED) and its deep violet (5B21B6) from the copy', `${violet} ${violetDeep}`);
  ok(docxWriter.DOCX_BRAND_COLOUR === '#7C3AED', 'send-back item 2: the Word writer takes its brand colour from the site violet token', docxWriter.DOCX_BRAND_COLOUR);
  ok(pptxWriter.PPTX_BRAND.primary === '7C3AED' && pptxWriter.PPTX_BRAND.deep === '5B21B6', 'send-back item 2: the PowerPoint writer takes its primary and deep colours from the site violet tokens', `${pptxWriter.PPTX_BRAND.primary} ${pptxWriter.PPTX_BRAND.deep}`);
  const wordBranded = docxWriter.docxBytes(base, { branding: true });
  const wordPlain = docxWriter.docxBytes(base, { branding: false });
  ok(docxChecker.checkDocx(wordBranded, { expect: 'branded' }).ok === true, 'send-back item 2: the Word checker passes a branded file in the site violet', JSON.stringify(docxChecker.checkDocx(wordBranded, { expect: 'branded' }).problems ?? []));
  ok(docxChecker.checkDocx(wordPlain, { expect: 'plain' }).ok === true, 'send-back item 2: the Word checker passes a plain file, which keeps none of the brand');
}

// send-back item 4, the fallback: a Mermaid diagram that the report cannot draw keeps its source as text, with one caption line that says so.
// A fenced block with no language keeps its plain code block. Ruled 2026-12-12: a fence anywhere inside section 4 carries the caption,
// whatever its language, so this plain block in section 4 carries the caption too.
{
  const mermaidReply = '# Secure by Design assessment: X\n\n## 4. Logical diagram\n\n```mermaid\nflowchart LR\n  A[Web app] --> B[API]\n```\n';
  const plainReply = '# Secure by Design assessment: X\n\n## 4. Logical diagram\n\n```\nA -> B\n```\n';
  const mh = report.htmlPage(mermaidReply, { branding: false });
  ok(mh.includes('<pre><code>') && mh.includes('A[Web app] --&gt; B[API]'), 'send-back item 4: a Mermaid block keeps its source as escaped text in a code block');
  ok(mh.includes('<p><em>This diagram could not be drawn') && mh.includes('shown above as text.</em></p>'),'send-back item 4: a Mermaid block the report cannot draw carries one caption line saying it could not be drawn');
  ok(/could not be drawn/.test(report.htmlPage(plainReply, { branding: false })), 'send-back item 4: a plain code block without a language inside section 4 carries the caption');
}

// send-back item 8, first slice: the PowerPoint uses the engine's own slide types. A pattern table (section 5) is an alignment-table slide, and a
// security controls table (section 8) is a control-walk slide. Red first: both are plain text tables before the change.
{
  const md = [
    '# Secure by Design assessment: Parcel Locker Notifier', '',
    '## 5. Architecture alignment', '',
    '| Pattern | Aligned | Comment |', '|---|---|---|',
    '| Zero trust | Yes | none |', '| Least privilege | No | Shared service account |', '',
    '## 8. Security controls', '',
    '| Control ID | Control name | How it applies to this solution | Threat IDs answered | Standard referred to | Implementation status | Comments |',
    '|---|---|---|---|---|---|---|',
    '| C-01 | Encryption at rest | Disk encryption on every store | T-01 | NIST CSF | Implemented | none |', '',
  ].join('\n');
  const spec = pptxWriter.pptxSpec(md, { branding: true });
  const align = spec.slides.find((s) => s.archetype === 'alignment-table');
  const walk = spec.slides.find((s) => s.archetype === 'control-walk');
  ok(align && align.patterns.length === 2 && align.patterns[0].pattern === 'Zero trust' && align.patterns[0].aligned === true && align.patterns[1].aligned === false, 'send-back item 8: section 5 gives an alignment-table slide with one row per pattern, Yes or No', JSON.stringify(align?.patterns ?? null));
  ok(walk && walk.items.length === 1 && walk.items[0].item === 'C-01 Encryption at rest' && /Disk encryption/.test(walk.items[0].required), 'send-back item 8: section 8 gives a control-walk slide with one row per control', JSON.stringify(walk?.items ?? null));
}

// send-back item 8, the deviation slides: a deviations table (section 9, the one with the exception column) is a comparison slide with section 9's
// own eleven headings, in their order (ruled 2026-12-12: the old exceptions-slide row is stale; the table never was an exceptions slide).
{
  const md = [
    '# Secure by Design assessment: Parcel Locker Notifier', '',
    '## 9. Deviations', '',
    '| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    '| D-01 | Legacy TLS 1.0 | Standard S-2 | Existing | Vendor cannot patch | Weaker link | Network segment | Upgrade in 2027 | Review | Ops lead | EX-12 |', '',
  ].join('\n');
  const spec = pptxWriter.pptxSpec(md, { branding: true });
  const headings = ['ID', 'Summary', 'Departs from', 'New or existing', 'Reason', 'Implications', 'Compensating controls', 'Mitigation plan', 'Actions', 'Owner', 'Exception or risk reference'];
  const dev = spec.slides.filter((s) => (s.headers ?? []).includes('Exception or risk reference'));
  ok(!spec.slides.some((s) => s.archetype === 'exceptions'), 'send-back item 8: section 9 is no longer an exceptions slide (the engine\'s fixed headings did not match its columns)');
  ok(dev.length === 1 && dev[0].archetype === 'comparison', 'send-back item 8: section 9 gives one comparison slide with its own columns', JSON.stringify(dev.map((s) => s.archetype)));
  ok(dev.length === 1 && JSON.stringify(dev[0].headers) === JSON.stringify(headings), 'send-back item 8: the deviation slide shows the table\'s eleven columns in their order', JSON.stringify(dev[0]?.headers ?? null));
  ok(dev.length === 1 && dev[0].rows.length === 1 && dev[0].rows[0][0] === 'D-01' && dev[0].rows[0][10] === 'EX-12' && dev[0].rows[0][4] === 'Vendor cannot patch', 'send-back item 8: the deviation row sits under its own headings (ID D-01, reason, risk reference EX-12)', JSON.stringify(dev[0]?.rows ?? null));
}

// send-back item 8, the threat-model and status-grid slides (ruled by the seat). The threat table (section 6) is a threat-model slide; its residual
// risk comes from the residual table (section 10) by threat ID, and its category from the STRIDE prefix. Section 10 is a status grid with the
// three bands of the skill's rating scale as its key. A table that does not parse is the comparison slide, with a one-line note naming its section.
// Red first: before the change there are no threat-model or status-grid slides, and the fallback names no section.
{
  const md = [
    '# Secure by Design assessment: Parcel Locker Notifier', '',
    '## 6. Threat model - standard, ordered by inherent risk', '',
    '| ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path | Inherent risk (likelihood, impact, rating) | Recommended controls | Agreed controls | Notes |',
    '|---|---|---|---|---|---|---|---|---|',
    '| T-01 | Spoofed login | STRIDE-S-01 Spoofing of a user | External attacker | C-01 to F-01 | Moderate, High, High | C-02 Multi-factor sign-in | Yes | none |',
    '| T-02 | Unlisted threat | XX-9 Something else | Insider | F-02 | High, High, High | C-03 Logging | No | none |', '',
    '## 10. Residual risks', '',
    '| ID | Risk | Source | Residual risk (likelihood, impact, rating) | Why rated so | Who accepts |',
    '|---|---|---|---|---|---|',
    '| R-01 | Spoofed login | T-01 | Low, Moderate, Low | Multi-factor sign-in in place | Service owner |', '',
  ].join('\n');
  const spec = pptxWriter.pptxSpec(md, { branding: true });
  const tm = spec.slides.find((s) => s.archetype === 'threat-model');
  ok(tm && tm.threats.length === 2, 'send-back item 8: section 6 gives a threat-model slide with one row per threat, none dropped', JSON.stringify(tm?.threats?.map((t) => t.threat) ?? null));
  const t1 = tm && tm.threats[0];
  const t2 = tm && tm.threats[1];
  ok(t1 && t1.category === 'Spoofing' && t1.inherent.rating === 'High' && t1.residual.rating === 'Low', 'send-back item 8: the residual risk comes from section 10 by threat ID, and the category is the STRIDE prefix', JSON.stringify(t1 ?? null));
  ok(t2 && t2.category === 'not stated' && t2.residual.rating === 'not stated' && /XX-9/.test(t2.threat), 'send-back item 8: a row with no section 10 match or no known prefix shows "not stated" and is kept', JSON.stringify(t2 ?? null));
  const sg = spec.slides.find((s) => s.archetype === 'status-grid');
  ok(sg && sg.rows.length === 1 && sg.rows[0].label.split(': ')[0] === 'R-01' &&sg.rows[0].cells.map((c) => c.value).join(',') === 'Low,Moderate,Low', 'send-back item 8: section 10 gives a status grid, one row per risk ID with likelihood, impact and rating', JSON.stringify(sg?.rows ?? null));
  ok(Array.isArray(pptxWriter.PPTX_BANDS) && pptxWriter.PPTX_BANDS.map((b) => b.label).join(',') === 'Low,Moderate,High', 'send-back item 8: the status grid key names the three bands of the skill rating scale', JSON.stringify(pptxWriter.PPTX_BANDS ?? null));
  // the fallback: a threat table with the wrong columns is the comparison slide, with one line that names section 6
  const bad = ['# Secure by Design assessment: Parcel Locker Notifier', '', '## 6. Threat model - standard, ordered by inherent risk', '', '| ID | Threat |', '|---|---|', '| T-01 | Spoofing |', ''].join('\n');
  const sb = pptxWriter.pptxSpec(bad, { branding: true });
  const cmp = sb.slides.find((s) => s.archetype === 'comparison' && /^Threat model/.test(s.title));
  ok(cmp && /section 6/i.test(cmp.leadLine || '') && !sb.slides.some((s) => s.archetype === 'threat-model'), 'send-back item 8 fallback: a threat table that does not parse is the comparison slide, with one line naming section 6', JSON.stringify(cmp?.leadLine ?? null));
}

// The browser rows measure the built pages in a headless browser. They need the playwright
// package: found as `playwright`, or at the folder named by MYSBD_PLAYWRIGHT. Without it the rows fail closed.
async function browserRows() {
  let pw = null;
  try { pw = createRequire(import.meta.url)(process.env.MYSBD_PLAYWRIGHT || 'playwright'); } catch { pw = null; }
  ok(!!pw, 'the browser rows find playwright (set MYSBD_PLAYWRIGHT to its folder); a missing browser is never a pass');
  if (!pw) return;
  const browser = await pw.chromium.launch();
  try {
    const offline = pathToFileURL(join(here, 'mysbd.html')).href;
    const online = pathToFileURL(join(here, 'mysbd-online.html')).href;

    // item 1: the Skill strip is as tall as the Prompt strip, and every Skill title sits on one line
    for (const width of [1024, 1280, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.goto(offline);
      await page.check('#kind-prompt');
      const hPrompt = await page.evaluate(() => document.querySelector('ol.flow').getBoundingClientRect().height);
      await page.check('#kind-skill');
      const m = await page.evaluate(() => {
        const strip = document.querySelector('ol.flow');
        const lines = [...strip.querySelectorAll('li[data-mode="skill"] .flow-t')].map((t) => {
          const fs = parseFloat(getComputedStyle(t).fontSize);
          return t.getBoundingClientRect().height / fs;
        });
        return { h: strip.getBoundingClientRect().height, lines };
      });
      ok(Math.abs(m.h - hPrompt) <= 1, `At ${width}px, the Skill strip is as tall as the Prompt strip`, `skill ${m.h.toFixed(1)} px, prompt ${hPrompt.toFixed(1)} px`);
      // a one-line title is about 1.3 em tall; two lines are about 2.6 em
      ok(m.lines.length === 4 && m.lines.every((l) => l <= 1.6), `At ${width}px, every Skill title sits on one line`, `title heights in em: ${m.lines.map((l) => l.toFixed(2)).join(', ')}`);
      await page.close();
    }

    // item 7: the two mode cards start their descriptions the same gap under their titles
    for (const width of [412, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.goto(online);
      // only the cards a visitor sees (the offline-only card sits in a hidden block on this page)
      const gaps = await page.evaluate(() => [...document.querySelectorAll('.mode-card')].filter((card) => card.getClientRects().length > 0).map((card) => {
        const t = card.querySelector('.mode-t');
        const d = card.querySelector('.mode-d');
        return d.getBoundingClientRect().top - t.getBoundingClientRect().bottom;
      }));
      ok(gaps.length >= 2 && Math.max(...gaps) - Math.min(...gaps) <= 1, `At ${width}px, the mode cards start their descriptions the same gap under the title`, `gaps ${gaps.map((g) => g.toFixed(1)).join(' and ')} px`);
      await page.close();
    }

    // item 14: the greyed Skill card's words read at 4.5 to 1 or more against the card, in both themes.
    // The contrast is computed from the card's colour, with each ancestor's opacity multiplied in. The grayscale filter is not
    // part of the sum (it removes colour, not the difference in lightness the ratio measures).
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (x, y) => { const a = lum(x); const b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme });
      const page = await context.newPage();
      await page.goto(online);
      const rows = await page.evaluate(() => {
        const parse = (s) => { const p = s.match(/[\d.]+/g).map(Number); return { rgb: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 }; };
        const card = document.querySelector('.mode-card.off');
        const bg = parse(getComputedStyle(card).backgroundColor);
        const out = { bgAlpha: bg.a, bg: bg.rgb };
        for (const sel of ['.mode-t', '.mode-d']) {
          const el = card.querySelector(sel);
          let o = 1;
          for (let n = el; n && n !== document.body; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
          const c = parse(getComputedStyle(el).color);
          const a = c.a * o;
          out[sel] = c.rgb.map((v, i) => a * v + (1 - a) * bg.rgb[i]);
        }
        return out;
      });
      ok(rows.bgAlpha === 1, `In the ${scheme} scheme, the card background is opaque, so the ratio is read against a fixed colour`, `alpha ${rows.bgAlpha}`);
      for (const sel of ['.mode-t', '.mode-d']) {
        const r = ratio(rows[sel], rows.bg);
        ok(r >= 4.5, `In the ${scheme} scheme, the greyed Skill card's ${sel === '.mode-t' ? 'title' : 'description'} reads at 4.5 to 1 or more`, `${r.toFixed(2)} to 1`);
        console.log(`  witness (item 14, ${scheme}, ${sel}): ${r.toFixed(2)} to 1`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

try { await browserRows(); } catch (e) { assertions++; failures++; console.log(`FAIL the browser rows stopped :: ${e && e.message}`); }

console.log(`${assertions} assertions, ${failures} failures`);
process.exitCode = failures ? 1 : 0;
