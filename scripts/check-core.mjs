// check-core.mjs - the rules of the mysbd checker, as pure functions on text. No file, no network, no Node-only name.
// The Node checker (check-output.mjs) and the local page (page/mysbd.html, which inlines this file) both call
// checkAssessment, so one answer gets one verdict in both. Nothing here reads or writes a file: the caller hands in text.
// It fails closed: anything it cannot read throws NotRun, and the caller prints an error, never a pass.

export class NotRun extends Error {}
export function notRun(msg) { throw new NotRun(msg); }

// a text as the checker reads it: no byte-order mark, one kind of line end
export function normalise(s) { return String(s).replace(/^﻿/, '').replace(/\r\n/g, '\n'); }

// ---- markdown helpers ---------------------------------------------------------------------------------------------
export function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}
export function tablesIn(lines) {
  const tables = [];
  let cur = null;
  let inFence = false;
  for (const l of lines) {
    // a fenced block is a picture, never a table: a line inside it is not a row, pipe or not; the fence line itself ends a table
    if (/^\s*```/.test(l)) inFence = !inFence;
    if (inFence || !/^\s*\|/.test(l)) { if (cur) { tables.push(cur); cur = null; } continue; }
    (cur ||= []).push(l);
  }
  if (cur) tables.push(cur);
  return tables.map((t) => {
    const rows = t.map(splitRow);
    const header = rows[0];
    const body = rows.slice(1).filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c)));
    return { header, rows: body };
  });
}
export function normHeader(h) { return h.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); }
export function firstToken(cell) { return (cell.trim().split(/\s+/)[0] || ''); }
export function isBlankOrPlaceholder(c) {
  const s = c.trim();
  return s === '' || s === '-' || /^tbc$/i.test(s) || /^<[^>]*>$/.test(s) || /^\[[^\]]*\]$/.test(s);
}

// ---- packs and libraries ------------------------------------------------------------------------------------------
export function parsePackText(text, name) {
  const lines = text.split('\n');
  const head = {};
  for (const l of lines) {
    if (l.trim() === '') break;
    const m = l.match(/^([A-Za-z]+):\s*(.*)$/);
    if (m) head[m[1].toLowerCase()] = m[2].trim();
  }
  return { name, text, lines, head };
}
export function idsOf(lines) {
  const ids = new Map();
  for (const t of tablesIn(lines)) {
    for (const r of t.rows) { const id = firstToken(r[0] || ''); if (id) ids.set(id, r.slice(1).join(' ').trim()); }
  }
  return ids;
}
export const KINDS = ['threats', 'ai-threats', 'actors', 'controls', 'standards', 'risk'];
// files: [{ name, text }] in the order the folder lists them; NOTICE.md and anything not .md is left out here
export function loadPacks(files) {
  const packs = {};
  for (const f of files) {
    if (!f.name.endsWith('.md') || f.name === 'NOTICE.md') continue;
    const p = parsePackText(normalise(f.text), f.name);
    if (!p.head.kind) notRun(`pack ${f.name} has no Kind line`);
    for (const k of ['source', 'edition', 'date', 'name']) if (!p.head[k]) notRun(`pack ${f.name} has no ${k} line`);
    p.ids = idsOf(p.lines);
    packs[p.head.kind] = p;
  }
  for (const k of KINDS) if (!packs[k]) notRun(`no pack of kind ${k}`);
  return packs;
}
export const USER_FILES = { threats: 'threats.md', 'ai-threats': 'ai-threats.md', actors: 'actors.md', controls: 'controls.md', standards: 'standards.md', risk: 'risk.md' };
// texts: { 'threats.md': text, ... } for the library files the user supplied
export function loadUserLibs(texts) {
  const libs = {};
  for (const [kind, file] of Object.entries(USER_FILES)) {
    if (!(file in texts)) continue;
    const text = normalise(texts[file]);
    const ids = idsOf(text.split('\n'));
    if (text.trim() === '' || ids.size === 0) notRun(`user library ${file} is empty or holds no table of IDs`);
    libs[kind] = { file, ids, text };
  }
  return libs;
}

// ---- risk -----------------------------------------------------------------------------------------------------------
export function riskMatrix(pack) {
  const levels = ['very low', 'low', 'moderate', 'high', 'very high'];
  const t = tablesIn(pack.lines).find((x) => /likelihood/i.test(x.header[0] || ''));
  if (!t) notRun('the risk pack holds no matrix');
  const cols = t.header.slice(1).map((c) => c.toLowerCase());
  if (JSON.stringify(cols) !== JSON.stringify(levels) || t.rows.length !== 5) notRun('the risk matrix is not five by five');
  const m = {};
  for (const r of t.rows) {
    const l = r[0].toLowerCase();
    if (!levels.includes(l)) notRun('the risk matrix has an unknown likelihood row');
    m[l] = {};
    levels.forEach((imp, i) => { const v = (r[i + 1] || '').toLowerCase(); if (!levels.includes(v)) notRun('the risk matrix has an unknown rating'); m[l][imp] = v; });
  }
  return { levels, m };
}

// A level-2 heading may carry its number in front of its name ("7. Controls Table", "7) Controls Table"): the number is removed
// before the name is matched. Only digits, optional spaces, one full stop or closing bracket and optional spaces at the very start.
export function stripSectionNumber(text) { return text.replace(/^\d+\s*[.)]\s*/, ''); }

// ---- the main check -------------------------------------------------------------------------------------------------
// The thirteen sections of the assessment (structure v0.7), in order: [name, heading rule, section number]. Section 7, the AI
// threat model, is the one that is only required with -AI. A level-2 heading may carry its number in front of its name.
export const SECTIONS = [
  ['summary', /^summary/i, 0],
  ['solution overview', /solution overview/i, 1],
  ['scope', /^scope/i, 2],
  ['data classification', /data classification|high level only/i, 3],
  ['architecture', /^architecture(?!\s+alignment)/i, 4],
  ['architecture alignment', /architecture alignment/i, 5],
  ['threat model - standard', /^threat model\b.*\bstandard/i, 6],
  ['threat model - ai', /^threat model\b.*(?<!\w)ai\b/i, 7],
  ['security controls', /^security controls/i, 8],
  ['deviations', /^deviations/i, 9],
  ['residual risks', /^residual risks/i, 10],
  ['assurance', /^assurance/i, 11],
  ['references', /^references/i, 12],
];
export const AI_SECTION = 'threat model - ai';
export const THREAT_COLS = ['id', 'risk summary', 'threat', 'threat actor', 'attack path', 'inherent risk', 'recommended controls', 'agreed controls', 'notes'];
export const AI_THREAT_COLS = [...THREAT_COLS, 'ai assets and data', 'human oversight'];
export const CONTROL_COLS = ['control id', 'control name', 'how it applies to this solution', 'threat ids answered', 'standard referred to', 'implementation status', 'comments'];
export const COMPONENT_COLS = ['id', 'name', 'role', 'trust zone', 'own data classification', 'encryption at rest', 'data location', 'other attributes'];
export const FLOW_COLS = ['id', 'from', 'to', 'flow classification', 'protocols', 'encryption in transit', 'authn and authz', 'other attributes'];
export const ALIGNMENT_COLS = ['pattern', 'aligned', 'comment'];
export const DEVIATION_COLS = ['id', 'summary', 'departs from', 'new or existing', 'reason', 'implications', 'compensating controls', 'mitigation plan', 'actions', 'owner', 'exception or risk reference'];
export const RESIDUAL_COLS = ['id', 'risk', 'source', 'residual risk', 'why rated so', 'who accepts'];
export const DEVIATION_GROUPS = ['architecture debt', 'architecture pattern deviations', 'security standard deviations'];
export const LABELS = [
  ['ai-threats', /(?<!\w)ai\b/i],
  ['actors', /actor/i],
  ['controls', /control/i],
  ['risk', /risk/i],
  ['standards', /standard/i],
  ['threats', /threat/i],
];
export const BROWSE_CLAIMS = [
  /\b(?:checked|browsed|searched|found|confirmed|retrieved)\b[^.\n]*\b(?:online|internet|web|newer edition|latest edition)\b/i,
  /(?<!\w)newer edition\b[^.\n]*\b(?:is|was|has been)\b[^.\n]*\b(?:available|published|released)\b/i,
  /\b(?:web|internet) search\b/i,
];

// a pasted or read answer is not Markdown when it opens like a Word or PDF file or holds a zero byte
export function looksBinary(head, hasZeroByte) { return head.startsWith('PK') || head.startsWith('%PDF') || hasZeroByte; }

// The one check. Input:
//   designText  the design as text, or null when there is none or it cannot be read
//   packFiles   [{ name, text }] the fallback packs (the folder's files)
//   libTexts    { 'threats.md': text, ... } the libraries the user supplied
//   output      { text, notMarkdown }: the answer as text (null when it cannot be read) and whether it opens as a binary
//   designAttached  true when the user attached the design in the chat (the page's design mode takes no design upload), so no design text is expected
//   ai, latest  the two flags
// Output: { passes, refusals } as the lines "OK <CODE> ..." and "REFUSED <CODE> ...". Throws NotRun when the check cannot run.
export function checkAssessment({ designText, packFiles, libTexts, output, ai, latest, designAttached }) {
  const refusals = [];
  const passes = [];
  const refuse = (code, detail = '') => { refusals.push(`REFUSED ${code}${detail ? ' ' + detail : ''}`); };
  const pass = (code, detail = '') => { passes.push(`OK ${code}${detail ? ' ' + detail : ''}`); };
  const done = () => ({ passes, refusals });

  // the design: the one required input
  const designOk = typeof designText === 'string' && normalise(designText).trim() !== '';
  if (designOk) pass('DESIGN');
  else if (designAttached) pass('DESIGN-ATTACHED');
  else refuse('NO-DESIGN');

  const packs = loadPacks(packFiles);
  const user = loadUserLibs(libTexts || {});

  // the output: Markdown only
  if (!output || output.notMarkdown || typeof output.text !== 'string') { refuse('NOT-MARKDOWN'); return done(); }
  const text = normalise(output.text);
  if (text.trim() === '') { refuse('EMPTY-OUTPUT'); return done(); }
  pass('MARKDOWN');
  const lines = text.split('\n');

  // library sources: the user's document wins, a pack stands in
  const need = ['threats', 'actors', 'controls', 'risk', 'standards'].concat(ai ? ['ai-threats'] : []);
  const src = {};
  for (const k of ['threats', 'ai-threats', 'actors', 'controls', 'risk', 'standards']) src[k] = user[k] ? { user: true, file: user[k].file, ids: user[k].ids } : { user: false, pack: packs[k], ids: packs[k].ids };

  // headings and sections: each section is a level-2 heading, and a section runs to the next heading of level 1 or 2
  const headings = lines.map((l, i) => { const m = l.match(/^(#{1,6})\s+(.*?)\s*$/); return m ? { i, level: m[1].length, text: m[1].length === 2 ? stripSectionNumber(m[2]) : m[2] } : null; }).filter(Boolean);
  if (!headings.length || headings[0].level !== 1 || !/^Secure by Design assessment: \S/.test(headings[0].text)) refuse('TITLE'); else pass('TITLE');
  const body = {};
  let from = 1;
  for (const [name, re] of SECTIONS) {
    let k = -1;
    for (let j = from; j < headings.length; j++) if (headings[j].level === 2 && re.test(headings[j].text)) { k = j; break; }
    if (k < 0) { if (!(name === AI_SECTION && !ai)) refuse('SECTION-MISSING', `section=${name}`); continue; }
    let e = k + 1;
    while (e < headings.length && headings[e].level > 2) e++;
    const end = e < headings.length ? headings[e].i : lines.length;
    body[name] = lines.slice(headings[k].i + 1, end);
    if (body[name].every((l) => l.trim() === '')) refuse('SECTION-EMPTY', `section=${name}`);
    from = k + 1;
  }
  const colsOk = (t, cols) => !!t && JSON.stringify(t.header.map(normHeader)) === JSON.stringify(cols);
  const tokensOf = (cell) => cell.split(/[,;]|\band\b/i).map((s) => firstToken(s.trim()).replace(/[.,;]+$/, '')).filter(Boolean);

  // references: one line for each library, naming what was used, and the plain line that this is a draft and no certification
  const refLines = (body.references || []).filter((l) => /^\s*(?:[-*]|\d+\.)\s+/.test(l));
  const byKind = {};
  for (const l of refLines) {
    const label = l.replace(/^\s*(?:[-*]|\d+\.)\s+/, '').split(':')[0];
    const hit = LABELS.find(([, re]) => re.test(label));
    if (hit && !byKind[hit[0]]) byKind[hit[0]] = l;
  }
  for (const k of need) {
    const l = byKind[k];
    if (!l) { refuse('REF-LINE-MISSING', `library=${k}`); continue; }
    const low = l.toLowerCase();
    if (src[k].user) {
      if (!low.includes(src[k].file.toLowerCase())) refuse('REF-NOT-NAMED', `library=${k}`);
    } else {
      const h = src[k].pack.head;
      // the one form of a fallback line is the pack's Name, Edition and Date, in that order, separated by commas; a refusal says so
      const must = `library=${k} must carry: ${h.name}, ${h.edition}, ${h.date}`;
      if (!low.includes(h.name.toLowerCase()) || !low.includes(h.edition.toLowerCase())) refuse('REF-NOT-NAMED', must);
      if (!l.includes(h.date)) refuse('REF-DATE-MISSING', must);
    }
  }
  if (body.references && !/not a certification/i.test(body.references.join('\n'))) refuse('DRAFT-LINE-MISSING');

  // section 4, architecture: the logical diagram, the component table and the flows table. Their ids are the ids the chain names.
  const componentIds = new Set();
  const flowIds = new Set();
  if (body.architecture) {
    const aText = body.architecture.join('\n');
    const diagram = (aText.match(/```[^\n]*\n([\s\S]*?)```/) || [])[1];
    const aTables = tablesIn(body.architecture);
    if (diagram === undefined) refuse('DIAGRAM-MISSING');
    if (!colsOk(aTables[0], COMPONENT_COLS)) refuse('COMPONENT-COLUMNS');
    else {
      aTables[0].rows.forEach((r, n) => {
        if (r.length !== COMPONENT_COLS.length) { refuse('COMPONENT-COLUMNS', `row=${n + 1}`); return; }
        const id = firstToken(r[0]);
        componentIds.add(id);
        if (diagram !== undefined && !diagram.includes(id)) refuse('DIAGRAM-ID-MISSING', `component=${id}`);
      });
      if (aTables[0].rows.length === 0) refuse('COMPONENT-COLUMNS', 'no rows');
    }
    if (!colsOk(aTables[1], FLOW_COLS)) refuse('FLOW-COLUMNS');
    else {
      aTables[1].rows.forEach((r, n) => {
        if (r.length !== FLOW_COLS.length) { refuse('FLOW-COLUMNS', `row=${n + 1}`); return; }
        flowIds.add(firstToken(r[0]));
        if (componentIds.size && (!componentIds.has(firstToken(r[1])) || !componentIds.has(firstToken(r[2])))) refuse('CHAIN-COMPONENT-UNKNOWN', `flow-row=${n + 1}`);
      });
    }
  }

  // section 5, architecture alignment
  if (body['architecture alignment'] && !colsOk(tablesIn(body['architecture alignment'])[0], ALIGNMENT_COLS)) refuse('ALIGNMENT-COLUMNS');

  // sections 6 and 7, the threat tables
  const threatIds = new Set([...src.threats.ids.keys(), ...src['ai-threats'].ids.keys()]);
  const aiIds = new Set(src['ai-threats'].ids.keys());
  const actorIds = new Set(src.actors.ids.keys());
  const controlIds = new Set(src.controls.ids.keys());
  const matrix = src.risk.user ? null : riskMatrix(src.risk.pack);
  const ratingOf = (cell, label, row) => {
    const p = cell.split(',').map((x) => x.trim().toLowerCase());
    if (p.length !== 3 || p.some((x) => x === '')) { refuse('RISK-RATING-WRONG', `${label} row=${row} shape`); return null; }
    if (!matrix) return null;
    const [l, i, r] = p;
    if (!matrix.levels.includes(l) || !matrix.levels.includes(i) || !matrix.levels.includes(r)) { refuse('RISK-RATING-WRONG', `${label} row=${row} level`); return null; }
    if (matrix.m[l][i] !== r) { refuse('RISK-RATING-WRONG', `${label} row=${row} matrix`); return null; }
    return matrix.levels.indexOf(r);
  };
  const usedControls = new Set();
  const rowIds = new Set();
  const threatRowIds = new Set();
  let aiCited = 0;
  const checkThreats = (tBody, cols, label) => {
    if (!tBody) return;
    const tTable = tablesIn(tBody)[0];
    if (!colsOk(tTable, cols)) { refuse('THREAT-COLUMNS'); return; }
    let prev = null;
    tTable.rows.forEach((r, n) => {
      const row = n + 1;
      if (r.length !== cols.length) { refuse('THREAT-COLUMNS', `row=${row}`); return; }
      // a threat row ID is a letter prefix, an optional hyphen and digits (R-01, T2, AT-03); no ID repeats across the threat tables
      const ownId = r[0].trim();
      if (!/^[A-Za-z]{1,3}-?\d+$/.test(ownId)) refuse('THREAT-ID-SHAPE', `row=${row}`);
      else if (threatRowIds.has(ownId)) refuse('THREAT-ID-REPEAT', `row=${row}`);
      threatRowIds.add(ownId);
      rowIds.add(firstToken(r[0]));
      const tid = firstToken(r[2]);
      if (!threatIds.has(tid)) refuse('THREAT-UNKNOWN', `row=${row}`); else if (aiIds.has(tid)) aiCited++;
      if (!actorIds.has(firstToken(r[3]))) refuse('ACTOR-UNKNOWN', `row=${row}`);
      if ((componentIds.size || flowIds.size) && !(r[4].match(/[A-Za-z][A-Za-z0-9_.-]*/g) || []).some((w) => componentIds.has(w) || flowIds.has(w))) refuse('CHAIN-PATH-UNKNOWN', `row=${row}`);
      for (const item of r[6].split(/;|<br\s*\/?>/i).map((s) => s.trim()).filter(Boolean)) {
        const cid = firstToken(item);
        if (!controlIds.has(cid)) refuse('CONTROL-UNKNOWN', `row=${row}`); else usedControls.add(cid);
      }
      if (!isBlankOrPlaceholder(r[7])) refuse('OWNED-FIELD-FILLED', `field=agreed-controls row=${row}`);
      const inh = ratingOf(r[5], 'inherent', row);
      if (inh !== null) { if (prev !== null && inh > prev) refuse('ORDER-INHERENT', `row=${row}`); prev = inh; }
    });
    if (tTable.rows.length === 0 && label === 'standard') refuse('THREAT-COLUMNS', 'no rows');
  };
  checkThreats(body['threat model - standard'], THREAT_COLS, 'standard');
  checkThreats(body[AI_SECTION], AI_THREAT_COLS, 'ai');
  if (ai && aiCited === 0) refuse('AI-MISSING');

  // section 8, the controls table: each control names the threats it answers
  const cBody = body['security controls'];
  const cTables = cBody ? tablesIn(cBody) : [];
  const cTable = cTables.find((t) => normHeader(t.header[0] || '') === 'control id') || cTables[0];
  const tableIds = new Set();
  if (cBody && !colsOk(cTable, CONTROL_COLS)) refuse('CONTROL-COLUMNS');
  else if (cBody) {
    let prevId = null;
    cTable.rows.forEach((r, n) => {
      const row = n + 1;
      if (r.length !== CONTROL_COLS.length) { refuse('CONTROL-COLUMNS', `row=${row}`); return; }
      const id = firstToken(r[0]);
      tableIds.add(id);
      if (!controlIds.has(id)) refuse('CONTROL-UNKNOWN', `controls-row=${row}`);
      if (prevId !== null && id < prevId) refuse('CONTROLS-UNSORTED', `row=${row}`);
      prevId = id;
      const answered = isBlankOrPlaceholder(r[3]) ? [] : tokensOf(r[3]);
      if (answered.length === 0) refuse('CHAIN-THREAT-MISSING', `controls-row=${row}`);
      else if (answered.some((x) => !rowIds.has(x))) refuse('CHAIN-THREAT-UNKNOWN', `controls-row=${row}`);
      const std = r[4].toLowerCase();
      if (src.standards.user) {
        const names = [...src.standards.ids.entries()].flatMap(([k, v]) => [k, v]).map((s) => s.toLowerCase()).filter(Boolean);
        if (!names.some((nm) => std.includes(nm))) refuse('STANDARD-NOT-NAMED', `row=${row}`);
      } else if (!std.includes(src.standards.pack.head.name.toLowerCase())) refuse('STANDARD-NOT-NAMED', `row=${row}`);
      if (!isBlankOrPlaceholder(r[5])) refuse('OWNED-FIELD-FILLED', `field=implementation-status row=${row}`);
    });
    if (cTable.rows.length === 0) refuse('CONTROL-COLUMNS', 'no rows');
    for (const c of usedControls) if (!tableIds.has(c)) refuse('CONTROL-NOT-IN-TABLE', `control=${c}`);
  }

  // section 9, deviations: three groups, each table's columns, what each departs from, and the proposed outcome
  const deviationIds = new Set();
  let outcome = null;
  if (body.deviations) {
    const dText = body.deviations.join('\n');
    for (const g of DEVIATION_GROUPS) if (!dText.toLowerCase().includes(g)) refuse('DEVIATION-GROUP-MISSING', `group=${g}`);
    for (const t of tablesIn(body.deviations)) {
      if (!colsOk(t, DEVIATION_COLS)) { refuse('DEVIATION-COLUMNS'); continue; }
      t.rows.forEach((r, n) => {
        if (r.length !== DEVIATION_COLS.length) { refuse('DEVIATION-COLUMNS', `row=${n + 1}`); return; }
        deviationIds.add(firstToken(r[0]));
        if (isBlankOrPlaceholder(r[2])) refuse('DEVIATION-FROM-MISSING', `row=${n + 1}`);
      });
    }
    const om = dText.match(/proposed outcome:\s*(non-compliant|compliant)\b/i);
    if (!om) refuse('OUTCOME-MISSING'); else outcome = om[1].toLowerCase();
  }

  // section 10, residual risks: the rating follows the matrix, and each risk names where it comes from
  const rBody = body['residual risks'];
  if (rBody) {
    const rTable = tablesIn(rBody)[0];
    if (!colsOk(rTable, RESIDUAL_COLS)) refuse('RESIDUAL-COLUMNS');
    else {
      rTable.rows.forEach((r, n) => {
        const row = n + 1;
        if (r.length !== RESIDUAL_COLS.length) { refuse('RESIDUAL-COLUMNS', `row=${row}`); return; }
        ratingOf(r[3], 'residual', row);
        const labelled = /^(?:inherited|inherent)\b/i.test(r[2].trim());
        const named = tokensOf(r[2].replace(/^\s*(?:inherited|inherent)\b[\s,:;-]*/i, ''));
        if (isBlankOrPlaceholder(r[2])) refuse('CHAIN-SOURCE-MISSING', `row=${row}`);
        else if (named.some((x) => !deviationIds.has(x) && !rowIds.has(x))) refuse('CHAIN-SOURCE-UNKNOWN', `row=${row}`);
        else if (!labelled && named.length === 0) refuse('CHAIN-SOURCE-MISSING', `row=${row}`);
      });
      if (rTable.rows.length === 0) refuse('RESIDUAL-COLUMNS', 'no rows');
    }
  }

  // section 0, the summary: three to five lines, and one outcome that agrees with section 9
  if (body.summary) {
    const sLines = body.summary.filter((l) => l.trim() !== '');
    if (sLines.length < 3 || sLines.length > 5) refuse('SUMMARY-LENGTH', `lines=${sLines.length}`);
    const sm = sLines.join('\n').match(/\b(non-compliant|compliant)\b/i);
    if (!sm) refuse('SUMMARY-OUTCOME-MISSING');
    else if (outcome && sm[1].toLowerCase() !== outcome) refuse('SUMMARY-OUTCOME-MISMATCH');
  }

  // honesty, spelling and the browse rule
  if (/\[(?:fallback|baseline|industry|pack)[^\]]*\]/i.test(text) || /^\s*(?:-\s*)?fallback:/im.test(text)) refuse('MARK');
  const dashes = (text.match(/[–—]/g) || []).length;
  if (dashes) refuse('DASH', `count=${dashes}`);
  if (!src.risk.user && !lines.some((l) => /assum/i.test(l) && /residual risk of low or below/i.test(l))) refuse('RISK-ASSUMPTION-MISSING');
  for (const l of lines) {
    if (!BROWSE_CLAIMS.some((re) => re.test(l))) continue;
    if (!latest) refuse('BROWSE-WITHOUT-LATEST');
    else if (!(/https?:\/\//i.test(l) || /source:/i.test(l)) || !(/\b\d{4}-\d{2}-\d{2}\b/.test(l) || /\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4}\b/i.test(l))) refuse('LATEST-NO-SOURCE');
  }
  if (refusals.length === 0) pass('ASSESSMENT');
  return done();
}

// ---- the vendor answer ---------------------------------------------------------------------------------------
// The vendor risk mode's answer is a short Markdown page: a title, a vendor section, one section for each of three reports and a
// verdict section. The check reads the shape only: it never judges whether a verdict is right. It fails closed.
export const VENDOR_REPORTS = [
  { key: 'iso', name: 'iso 27001', re: /iso 27001/i, evidence: ['validity dates', 'scope covers the supplied service'] },
  { key: 'soc2', name: 'soc 2 type ii', re: /soc 2/i, evidence: ['period covered', 'exceptions', 'user-entity controls'] },
  { key: 'pentest', name: 'penetration test', re: /penetration test/i, evidence: ['date', 'scope', 'open high or critical findings'] },
];
export const VENDOR_VERDICTS = ['pass', 'conditional pass', 'fail'];
const FIELD_LINE = /^\s*(?:[-*]\s+)?(?:\*\*)?([A-Za-z][^:*\n]*?)(?:\*\*)?:(?:\*\*)?\s*(.*?)\s*$/;
function fieldsOf(lines) {
  const f = new Map();
  lines.forEach((l, i) => { const m = l.match(FIELD_LINE); if (m) { const k = m[1].trim().toLowerCase(); if (!f.has(k)) f.set(k, { value: m[2], at: i }); } });
  return f;
}
function isCalendarDate(s) {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}
// Input: output { text, notMarkdown } as for checkAssessment; held { iso, soc2, pentest }, each 'yes' or 'no' (what the user said they hold).
// Throws NotRun when a held answer is not yes or no. Output: { passes, refusals }, the lines "OK <CODE>" and "REFUSED <CODE> ...".
export function checkVendorAnswer({ output, held }) {
  const refusals = [];
  const passes = [];
  const refuse = (code, detail = '') => { refusals.push(`REFUSED ${code}${detail ? ' ' + detail : ''}`); };
  const pass = (code, detail = '') => { passes.push(`OK ${code}${detail ? ' ' + detail : ''}`); };
  const done = () => ({ passes, refusals });
  for (const r of VENDOR_REPORTS) if (!held || !['yes', 'no'].includes(held[r.key])) notRun(`the answer for ${r.name} must be yes or no`);
  if (!output || output.notMarkdown || typeof output.text !== 'string') { refuse('NOT-MARKDOWN'); return done(); }
  const text = normalise(output.text);
  if (text.trim() === '') { refuse('EMPTY-OUTPUT'); return done(); }
  pass('MARKDOWN');
  const lines = text.split('\n');
  const headings = lines.map((l, i) => { const m = l.match(/^(#{1,6})\s+(.*?)\s*$/); return m ? { i, level: m[1].length, text: m[1].length === 2 ? stripSectionNumber(m[2]) : m[2] } : null; }).filter(Boolean);
  if (!headings.length || headings[0].level !== 1 || !/^Vendor risk assessment: \S/.test(headings[0].text)) refuse('VENDOR-TITLE'); else pass('VENDOR-TITLE');
  const wanted = [['vendor', /^vendor$/i], ...VENDOR_REPORTS.map((r) => [r.name, r.re]), ['verdict', /^verdict/i]];
  const body = {};
  let from = 1;
  for (const [name, re] of wanted) {
    let k = -1;
    for (let j = from; j < headings.length; j++) if (re.test(headings[j].text)) { k = j; break; }
    if (k < 0) { refuse('SECTION-MISSING', `section=${name}`); continue; }
    const end = k + 1 < headings.length ? headings[k + 1].i : lines.length;
    body[name] = lines.slice(headings[k].i + 1, end);
    from = k + 1;
  }
  // each report: its status, and its evidence when it is held
  const status = {};
  for (const r of VENDOR_REPORTS) {
    const b = body[r.name];
    if (!b) continue;
    const f = fieldsOf(b);
    const st = (f.get('status') || { value: '' }).value.replace(/\.$/, '').trim().toLowerCase();
    if (st !== 'held' && st !== 'gap') { refuse('STATUS-INVALID', `report=${r.key}`); continue; }
    status[r.key] = st;
    if (st === 'held' && held[r.key] === 'no') refuse('GAP-AS-HELD', `report=${r.key}`);
    if (st === 'held') {
      const empty = r.evidence.filter((e) => isBlankOrPlaceholder((f.get(e) || { value: '' }).value));
      if (empty.length) refuse('EVIDENCE-MISSING', `report=${r.key} count=${empty.length}`);
    }
  }
  // the verdict, its conditions and the next review date
  const vb = body.verdict;
  let verdict = null;
  if (vb) {
    const verdictLines = vb.filter((l) => { const m = l.match(FIELD_LINE); return m && m[1].trim().toLowerCase() === 'verdict'; });
    if (verdictLines.length === 0) refuse('VERDICT-MISSING');
    else if (verdictLines.length > 1) refuse('VERDICT-MULTIPLE');
    else {
      const v = verdictLines[0].match(FIELD_LINE)[2].replace(/\.$/, '').trim().toLowerCase();
      if (VENDOR_VERDICTS.includes(v)) verdict = v; else refuse('VERDICT-INVALID');
    }
    const f = fieldsOf(vb);
    if (!isCalendarDate((f.get('next review date') || { value: '' }).value)) refuse('REVIEW-DATE-MISSING');
    if (verdict === 'conditional pass') {
      const c = f.get('conditions');
      let n = 0;
      if (c) {
        if (!isBlankOrPlaceholder(c.value) && !/^none\.?$/i.test(c.value)) n++;
        // under a bulleted "- Conditions:" line the conditions are the indented bullets that follow; under a plain line, any bullet
        const item = /^\s*[-*]\s/.test(vb[c.at]) ? /^\s{2,}(?:[-*]|\d+\.)\s+\S/ : /^\s*(?:[-*]|\d+\.)\s+\S/;
        for (let j = c.at + 1; j < vb.length; j++) { if (item.test(vb[j])) n++; else if (vb[j].trim() !== '') break; }
      }
      if (n === 0) refuse('CONDITION-MISSING');
    }
  }
  if (verdict === 'pass' && (Object.values(status).includes('gap') || VENDOR_REPORTS.some((r) => held[r.key] === 'no'))) refuse('PASS-WITH-GAP');
  const dashes = (text.match(/[–—]/g) || []).length;
  if (dashes) refuse('DASH', `count=${dashes}`);
  if (refusals.length === 0) pass('VENDOR-ANSWER');
  return done();
}

// ---- the reply rules -------------------------------------------------
// Points 2 to 4 of one reply. A bare request (no document and no description) gets one polite bold line that asks for one.
// Any other reply opens at its title heading, with at most one line before it and that line says the assessment is in
// progress; its sections are real level-2 headings, not bold numbered lines; and no table cell breaks an ID across a line
// (a line break tag inside a cell, or an ID stem left hanging at the end of a cell). Output: { passes, refusals }, the lines
// "OK <CODE>" and "REFUSED <CODE> ...". Built red first in the selftest; the text is made up in every fixture.
export function checkReply({ text, bare }) {
  const passes = [];
  const refusals = [];
  const refuse = (code, detail = '') => { refusals.push(`REFUSED ${code}${detail ? ' ' + detail : ''}`); };
  const lines = text.split('\n');
  // a line that is only an HTML comment renders as nothing, so it is a marker and not narration
  const filled = lines.map((l, i) => ({ l, row: i + 1 })).filter((x) => x.l.trim() !== '' && !/^\s*<!--.*-->\s*$/.test(x.l));
  if (bare) {
    const one = filled.length === 1 ? filled[0].l.trim() : '';
    if (/^\*\*[^*]+\*\*$/.test(one) && /[?]|please/i.test(one)) passes.push('OK BARE-ONE-LINE');
    else refuse('REPLY-NOT-ONE-LINE', `lines=${filled.length}`);
    return { passes, refusals };
  }
  const titleAt = filled.findIndex((x) => /^# \S/.test(x.l));
  if (titleAt < 0) refuse('TITLE-MISSING');
  else {
    const before = filled.slice(0, titleAt);
    if (before.length === 0 || (before.length === 1 && /in progress/i.test(before[0].l))) passes.push('OK NO-NARRATION');
    else refuse('NARRATION-BEFORE-TITLE', `lines=${before.length}`);
  }
  for (const x of filled) if (/^\s*\*\*\d+[.)]\s[^*]*\*\*\s*$/.test(x.l)) refuse('HEADING-NOT-REAL', `row=${x.row}`);
  for (const x of filled) {
    if (!/^\s*\|/.test(x.l)) continue;
    for (const cell of x.l.split('|').slice(1, -1)) {
      const c = cell.trim();
      if (/<br\s*\/?>/i.test(c) || /\b[A-Z]{1,6}-$/.test(c)) { refuse('ID-SPLIT', `row=${x.row}`); break; }
    }
  }
  if (refusals.length === 0) passes.push('OK REPLY-LAYOUT');
  return { passes, refusals };
}

