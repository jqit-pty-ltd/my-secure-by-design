#!/usr/bin/env node
// live-send.test.mjs - the fail-fast rule of live-send.mjs. Node only: a fake page stands in for the browser, with no
// real key, no real network and no real browser.
//
//   node live-send.test.mjs > <log> 2>&1
//
// The last line is "N assertions, F failures"; the exit code is 1 when F is not 0.
import { reportStatusIsFailure, waitForReport } from './live-send.mjs';
import { sendingStatus } from './page-logic.mjs';

let assertions = 0;
let failures = 0;
function ok(cond, label, detail = '') {
  assertions++;
  if (!cond) { failures++; console.log(`FAIL ${label}${detail ? ' :: ' + detail : ''}`); }
}
// a group that throws (for example a missing export) is one FAIL row, and the rest of the file still runs
async function group(name, fn) {
  try { await fn(); } catch (e) { assertions++; failures++; console.log(`FAIL ${name}: the group stopped :: ${e && e.message}`); }
}

// the texts the page really shows (page-logic.mjs sendingStatus, page-ui.js READY_NOTE and MADE_NOTE, and the no-model guard)
const SENDING = 'Sending... 4 s. A full design can take more than 5 minutes. Keep this page open until the file is saved.';
const MADE = 'The file mysbd-report.html is made and saved to your Downloads folder. Open it in your browser. For a PDF, use Print, then Save as PDF. Your report is ready. Choose another format to save it again, with no new request.';
const BLOCK = 'The page has no model for Google (Gemini) yet. Connect again in step 2, then generate. Nothing was sent.';

// a fake page: status() gives the text the report status shows now; the download arrives after downloadAfterMs, or never when null.
// The never-arriving timer is unref'd, so a finished test does not wait for it.
function fakePage({ status, downloadAfterMs = null }) {
  return {
    innerText: async (sel) => {
      if (sel !== '#rep-status') throw new Error(`unexpected selector ${sel}`);
      return status();
    },
    waitForEvent: (name, opts) => new Promise((resolve, reject) => {
      if (name !== 'download') { reject(new Error(`unexpected event ${name}`)); return; }
      if (downloadAfterMs === null) {
        setTimeout(() => reject(new Error('timed out')), opts.timeout).unref();
        return;
      }
      setTimeout(() => resolve({ suggestedFilename: () => 'mysbd-report.html' }), downloadAfterMs);
    }),
  };
}

await group('the status rule: only a send in progress or a saved file is allowed', async () => {
  ok(reportStatusIsFailure(BLOCK) === true, 'the no-model message is a failure', BLOCK);
  ok(reportStatusIsFailure(SENDING) === false, 'the Sending status keeps the wait going');
  // the pinned wait text must be the text the page shows now
  ok(SENDING === sendingStatus(4), 'the pinned Sending text equals the page wait text', SENDING);
  ok(reportStatusIsFailure(MADE) === false, 'the made-file note keeps the wait going');
  ok(reportStatusIsFailure('') === false, 'an empty status (before the send starts) is not a failure');
  ok(reportStatusIsFailure('Could not reach Google. Check your connection.') === true, 'any other status text is a failure');
});

await group('a block message ends the wait at once, not after the 600 s download wait', async () => {
  const started = Date.now();
  const r = await waitForReport(fakePage({ status: () => BLOCK }));
  const elapsed = Date.now() - started;
  ok(r.failedFast === true && r.download === null, 'the block message is a failure with no file', JSON.stringify({ failedFast: r.failedFast, download: r.download }));
  ok(elapsed < 5000, 'the block message ends the wait in under 5 s, with the default 600 s wait still ahead', `${elapsed} ms`);
  ok(r.status === BLOCK, 'the failure reports the status text the page showed', String(r.status));
});

await group('a status that turns into a block message mid-wait also ends the wait', async () => {
  const started = Date.now();
  const r = await waitForReport(fakePage({ status: () => (Date.now() - started < 1500 ? SENDING : BLOCK) }), { timeoutMs: 20000, pollMs: 200 });
  ok(r.failedFast === true && r.download === null, 'Sending, then the block message: the wait ends as a failure');
  ok(Date.now() - started < 5000, 'the wait ended soon after the block message showed', `${Date.now() - started} ms`);
});

await group('a send in progress is waited for, and the saved file is returned', async () => {
  const started = Date.now();
  const r = await waitForReport(fakePage({ status: () => SENDING, downloadAfterMs: 1500 }), { timeoutMs: 10000, pollMs: 200 });
  const elapsed = Date.now() - started;
  ok(r.failedFast === false && r.download !== null && r.download.suggestedFilename() === 'mysbd-report.html', 'the Sending status is not a failure: the file is waited for and returned');
  ok(elapsed >= 1400, 'the wait lasted until the file arrived, not a moment', `${elapsed} ms`);
});

await group('the made-file note with the file arriving is a pass', async () => {
  const r = await waitForReport(fakePage({ status: () => MADE, downloadAfterMs: 300 }), { timeoutMs: 5000, pollMs: 100 });
  ok(r.failedFast === false && r.download !== null, 'the made-file note keeps the wait and the file is returned');
});

console.log(`${assertions} assertions, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
