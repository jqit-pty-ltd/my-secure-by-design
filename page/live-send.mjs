#!/usr/bin/env node
// live-send.mjs - one live send through the built OFFLINE page, in a real browser, to Google (Gemini).
//
//   MYSBD_LIVE_KEY=<key> MYSBD_LIVE_DESIGN=<design.pdf> node live-send.mjs > <log> 2>&1
//
// This is not a selftest row: selftests stay hermetic. It runs by hand on the machine where the owner's key lives. The key is read
// from MYSBD_LIVE_KEY only (never a file, never printed, never in a trace or screenshot: tracing is not switched on here). The design
// is a PDF the architect names in MYSBD_LIVE_DESIGN (a blank public solution architecture template is the intended one; this script
// does not pick a file). It asserts: the step 2 connect succeeds, the send returns a reply, and a HTML file is saved. It prints the
// seconds the send took and the token counts the provider reports for the reply. Exit 0 is a pass, 1 a failure, and 2 NOT RUN.
// The playwright package is found at MYSBD_PLAYWRIGHT (its folder), else as `playwright`. MYSBD_BROWSER_CHANNEL (for example msedge)
// picks an installed browser.
// the wait for the saved file ends at once when the page shows any status that is not a send in progress or a saved
// file (for example the no-model message), so a block is a FAIL in seconds, not after the 600 s download wait. live-send.test.mjs
// proves that with a fake page. The run below starts only when this file is run as a script, never when the test imports it.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

// the status texts the page may show while a send is still running or after the file is saved
export const WAIT_STATUSES = [/^Sending\.\.\./, /^The file .+ is made and saved to your Downloads folder\./];
// true for any status text that is not one of WAIT_STATUSES; an empty status is not a failure (the page clears it before a send)
export function reportStatusIsFailure(text) {
  const t = String(text || '').trim();
  return t !== '' && !WAIT_STATUSES.some((re) => re.test(t));
}
// Waits for the saved file. Resolves to { download, status, failedFast }: failedFast is true when the page showed a failing status first.
// It polls the report status every pollMs; the download wait is the same one the script always had (timeoutMs, 600 s by default).
export async function waitForReport(page, { timeoutMs = 600000, pollMs = 1000 } = {}) {
  const started = Date.now();
  let finished = false;
  const downloaded = page.waitForEvent('download', { timeout: timeoutMs }).then((d) => d, () => null).finally(() => { finished = true; });
  while (!finished && Date.now() - started < timeoutMs) {
    const status = await page.innerText('#rep-status');
    if (reportStatusIsFailure(status)) return { download: null, status, failedFast: true };
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
  const download = await downloaded;
  return { download, status: await page.innerText('#rep-status'), failedFast: false };
}

async function runLiveSend() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const htmlPath = path.join(here, 'mysbd.html');
  const key = process.env.MYSBD_LIVE_KEY || '';
  const design = process.env.MYSBD_LIVE_DESIGN ? path.resolve(process.env.MYSBD_LIVE_DESIGN) : '';

  function notRun(why) {
    console.log(`NOT RUN, not a pass: ${why}`);
    process.exit(2);
  }
  if (!key) notRun('MYSBD_LIVE_KEY is not set in this environment');
  if (!design || !fs.existsSync(design) || !design.toLowerCase().endsWith('.pdf')) notRun('MYSBD_LIVE_DESIGN must name an existing PDF file');
  if (!fs.existsSync(htmlPath)) notRun('the built offline page (mysbd.html) is missing; run node build-page.mjs first');

  async function loadPlaywright() {
    const req = createRequire(import.meta.url);
    for (const t of [process.env.MYSBD_PLAYWRIGHT, 'playwright'].filter(Boolean)) {
      try { return req(t); } catch { /* next */ }
    }
    return null;
  }
  const pw = await loadPlaywright();
  if (!pw) notRun('the playwright package is not found (set MYSBD_PLAYWRIGHT to its folder)');

  const channel = process.env.MYSBD_BROWSER_CHANNEL;
  const browser = await pw.chromium.launch(channel ? { channel } : {});
  let failures = 0;
  const check = (cond, label, detail = '') => {
    console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${detail ? ` :: ${detail}` : ''}`);
    if (!cond) failures++;
  };
  try {
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    // the provider's reply: the token counts it reports are read from the response body, which is never printed or saved
    let usage = null;
    page.on('response', async (res) => {
      if (!res.url().startsWith('https://generativelanguage.googleapis.com/') || res.request().method() !== 'POST') return;
      try {
        const j = JSON.parse(await res.text());
        if (j.usageMetadata) usage = { prompt: j.usageMetadata.promptTokenCount, reply: j.usageMetadata.candidatesTokenCount, total: j.usageMetadata.totalTokenCount };
      } catch { /* not the reply */ }
    });
    await page.goto(pathToFileURL(htmlPath).href);
    await page.waitForLoadState('load');
    await page.check('#kind-skill');
    await page.selectOption('#kw-provider', { value: 'google' });
    await page.fill('#kw-key', key);
    await page.check('#kw-confirm');
    await page.setInputFiles('#kw-files', design);
    await page.click('#kw-send');
    await page.waitForFunction(() => !document.getElementById('kw-send').classList.contains('connecting'));
    const connected = (await page.innerText('#kw-send')).includes('Connected to Google');
    check(connected, 'step 2 connects to Google (Gemini)', connected ? '' : 'the connect line did not read Connected');
    if (!connected) { await browser.close(); console.log(`RESULT ${failures ? 'FAIL' : 'PASS'}`); process.exit(1); }
    const started = Date.now();
    await page.click('#rep-make');
    const outcome = await waitForReport(page);
    const dl = outcome.download;
    const seconds = Math.round((Date.now() - started) / 1000);
    check(dl !== null && dl.suggestedFilename() === 'mysbd-report.html', 'the reply is saved as mysbd-report.html', dl ? dl.suggestedFilename() : 'no file saved');
    const status = outcome.status || await page.innerText('#rep-status');
    check(!outcome.failedFast && !/could not|did not answer|timed out|Could not/i.test(status), 'the page reports no send error', status.slice(0, 160));
    console.log(`SECONDS ${seconds}`);
    console.log(`TOKENS ${usage ? `prompt ${usage.prompt}, reply ${usage.reply}, total ${usage.total}` : 'not reported by the provider reply'}`);
    check(usage !== null, 'the provider reports the token counts of the reply');
    await context.close();
  } finally {
    await browser.close();
  }
  console.log(`RESULT ${failures ? 'FAIL' : 'PASS'}`);
  process.exit(failures ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await runLiveSend();
