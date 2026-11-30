// Dev-only smoke page: plain DOM, no React.
import { Schema } from 'firebase/ai';
import { previewImport, importWithMapping } from '../services/importer';
import { defaultDeps } from '../services/categorize';
import { categorizeWith } from '../services/categorizeCore';
import { db } from '../services/store';
import type { Category, Goal, Transaction } from '../types';
import { realApi } from '../services/real';
import { onDeviceStatus, startDownload, generate, getCloudCalls, type Where } from '../services/ai';

const root = document.getElementById('app')!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const section = (title: string) => {
  const s = el('section', {}, el('h2', {}, title));
  root.append(s);
  return s;
};

// --- On-device status + download ---
const statusSec = section('On-device model');
const statusOut = el('pre', {}, 'checking…');
const cloudOut = el('pre', {}, '');
const refreshStatus = async () => {
  statusOut.textContent = `status: ${await onDeviceStatus()}   (LanguageModel global: ${'LanguageModel' in globalThis})`;
  cloudOut.textContent = `cloud calls this page: ${getCloudCalls()}`;
};
const dlBtn = el('button', { textContent: 'Download model' });
const dlOut = el('pre', {}, '');
dlBtn.onclick = async () => {
  dlBtn.disabled = true;
  try {
    await startDownload((p) => (dlOut.textContent = `downloading… ${p}%`));
    dlOut.textContent = 'download complete';
  } catch (e) {
    dlOut.textContent = `download failed: ${String(e)}`;
  }
  dlBtn.disabled = false;
  refreshStatus();
};
statusSec.append(statusOut, cloudOut, dlBtn, dlOut);
refreshStatus();

// --- Generate tests ---
const genSec = section('Generate');
const tinySchema = Schema.object({ properties: { status: Schema.enumString({ enum: ['ready', 'not_ready'] }) } });
const run = (label: string, where: Where, schema?: Schema) => {
  const out = el('pre', {}, '—');
  const btn = el('button', { textContent: label });
  btn.onclick = async () => {
    btn.disabled = true;
    out.className = '';
    out.textContent = 'running…';
    const t0 = performance.now();
    try {
      const prompt = schema ? 'Reply with JSON. Set status to "ready".' : 'Reply with one word: ready';
      const r = await generate(where, prompt, schema);
      out.className = 'ok';
      out.textContent = `text: ${r.text.trim()}\nsource: ${r.source}\nlatency: ${Math.round(performance.now() - t0)} ms`;
      console.log(`[smoke] ${label}`, r);
    } catch (e) {
      out.className = 'err';
      out.textContent = `ERROR after ${Math.round(performance.now() - t0)} ms: ${String(e)}`;
      console.error(`[smoke] ${label}`, e);
    }
    btn.disabled = false;
    refreshStatus();
  };
  genSec.append(el('div', {}, btn), out);
};
run('On-device', 'device');
run('Cloud', 'cloud');
run('Structured on-device', 'device', tinySchema);

// --- Parse sample ---
const parseSec = section('Parse sample');
const parseOut = el('pre', {}, '—');
const showParse = async (name: string, file: File) => {
  parseOut.className = '';
  parseOut.textContent = `parsing ${name}…`;
  try {
    const t0 = performance.now();
    const p = await previewImport(file);
    const tx = await importWithMapping(file, p.mapping);
    parseOut.className = 'ok';
    parseOut.textContent = [
      `${name}: ${tx.length} transactions in ${Math.round(performance.now() - t0)} ms`,
      `mapping: ${JSON.stringify(p.mapping, null, 2)}`,
      `warnings: ${p.warnings.length ? p.warnings.join(' | ') : 'none'}`,
      `headers: ${p.headers.join(' | ')}`,
      'first 5 transactions:',
      ...tx.slice(0, 5).map((t) => `  ${t.date}  ${String(t.amount).padStart(10)}  ${t.merchantKey.padEnd(22)} ${t.rawDescription}`),
    ].join('\n');
  } catch (e) {
    parseOut.className = 'err';
    parseOut.textContent = `ERROR: ${String(e)}`;
  }
};
for (const s of ['india', 'us', 'uk']) {
  const b = el('button', { textContent: `${s}.csv` });
  b.onclick = async () => {
    const text = await fetch(`/samples/${s}.csv`).then((r) => r.text());
    showParse(`${s}.csv`, new File([text], `${s}.csv`, { type: 'text/csv' }));
  };
  parseSec.append(b);
}
const fileIn = document.createElement('input');
fileIn.type = 'file';
fileIn.accept = '.csv,text/csv';
fileIn.onchange = () => { const f = fileIn.files?.[0]; if (f) showParse(f.name, f); };
const fileRow = document.createElement('div');
fileRow.append('Your own statement (stays in this browser): ', fileIn);
parseSec.append(fileRow, parseOut);

// --- Eval: categorization accuracy against labels.json ---
const evalSec = section('Eval (clears the merchant cache)');
const evalOut = el('pre', {}, '—');
const evalBtn = el('button', { textContent: 'Run eval on all samples' });
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : 'n/a');
evalBtn.onclick = async () => {
  evalBtn.disabled = true;
  evalOut.className = '';
  const lines: string[] = [];
  const log = (l: string) => { lines.push(l); evalOut.textContent = lines.join('\n'); };
  try {
    const labels: Record<string, Category> = await fetch('/samples/labels.json').then((r) => r.json());
    const cloudBefore = getCloudCalls();
    log(`on-device status: ${await onDeviceStatus()}`);
    const tot = { merchants: 0, correct: 0, rows: 0, rowsCorrect: 0, calls: 0, ms: 0 };
    const bySrc: Record<string, { n: number; ok: number }> = {};
    const misses: string[] = [];
    for (const name of ['india', 'us', 'uk']) {
      await db.merchantCache.clear();
      const text = await fetch(`/samples/${name}.csv`).then((r) => r.text());
      const file = new File([text], `${name}.csv`);
      const txns = await importWithMapping(file, (await previewImport(file)).mapping);
      const deps = await defaultDeps();
      const batchMs: number[] = [];
      const classify = deps.classify;
      deps.classify = async (prompt) => {
        const t0 = performance.now();
        try { return await classify(prompt); } finally { batchMs.push(performance.now() - t0); }
      };
      const t0 = performance.now();
      const out = await categorizeWith(deps, txns, (p) => { evalOut.textContent = [...lines, `${name}: ${p.done}/${p.total} rows…`].join('\n'); });
      const ms = performance.now() - t0;
      const merchants = new Map(out.map((t) => [t.merchantKey, t]));
      let correct = 0;
      for (const [k, t] of merchants) {
        const ok = t.category === labels[k];
        if (ok) correct++;
        bySrc[t.categorySource] ??= { n: 0, ok: 0 };
        bySrc[t.categorySource].n++;
        if (ok) bySrc[t.categorySource].ok++;
        else if (t.categorySource === 'on_device') misses.push(`${k.padEnd(26)} model: ${t.category?.padEnd(18)} label: ${labels[k]}`);
      }
      const rowsCorrect = out.filter((t) => t.category === labels[t.merchantKey]).length;
      Object.assign(tot, { merchants: tot.merchants + merchants.size, correct: tot.correct + correct, rows: tot.rows + out.length, rowsCorrect: tot.rowsCorrect + rowsCorrect, calls: tot.calls + batchMs.length, ms: tot.ms + ms });
      log(`${name}: ${out.length} rows, ${merchants.size} merchants, accuracy ${pct(correct, merchants.size)} (merchants) / ${pct(rowsCorrect, out.length)} (rows), ${batchMs.length} model calls, ${(batchMs.reduce((a, b) => a + b, 0) / Math.max(1, batchMs.length) / 1000).toFixed(1)} s/batch, ${(ms / 1000).toFixed(1)} s total`);
    }
    log('');
    log(`OVERALL merchant accuracy: ${pct(tot.correct, tot.merchants)} (${tot.correct}/${tot.merchants}); row accuracy: ${pct(tot.rowsCorrect, tot.rows)}`);
    for (const [src, v] of Object.entries(bySrc)) log(`  ${src.padEnd(14)} ${pct(v.ok, v.n).padStart(6)}  (${v.ok}/${v.n} merchants)`);
    log(`model calls: ${tot.calls}; total time: ${(tot.ms / 1000).toFixed(1)} s`);
    log(`CLOUD CALLS DURING EVAL: ${getCloudCalls() - cloudBefore} (must be 0)`);
    if (misses.length) { log(''); log('on-device misses:'); misses.slice(0, 10).forEach((m) => log('  ' + m)); }
    evalOut.className = getCloudCalls() - cloudBefore === 0 ? 'ok' : 'err';
  } catch (e) {
    evalOut.className = 'err';
    log(`ERROR: ${String(e)}`);
  }
  evalBtn.disabled = false;
};
evalSec.append(evalBtn, evalOut);

// --- Plan: full pipeline on a sample ---
const planSec = section('Plan (full pipeline)');
const planOut = el('pre', {}, '—');
const sampleSel = document.createElement('select');
for (const n of ['india', 'us', 'uk']) sampleSel.append(new Option(`${n}.csv`, n));
const useLabels = document.createElement('input');
useLabels.type = 'checkbox';
useLabels.checked = true;
const labelRow = document.createElement('label');
labelRow.append(useLabels, ' use labels.json for categories (skip model; for machines without Nano)');
const planBtn = el('button', { textContent: 'Run plan' });
const insBtn = el('button', { textContent: 'Insights only' });
const loadSample = async () => {
  const name = sampleSel.value;
  const text = await fetch(`/samples/${name}.csv`).then((r) => r.text());
  const file = new File([text], `${name}.csv`);
  const preview = await realApi.previewImport(file);
  let txns: Transaction[] = await realApi.importWithMapping(file, preview.mapping);
  if (useLabels.checked) {
    const labels: Record<string, Category> = await fetch('/samples/labels.json').then((r) => r.json());
    txns = txns.map((t) => ({ ...t, category: labels[t.merchantKey], categorySource: 'cache' as const }));
  } else {
    txns = await realApi.categorize(txns, () => {});
  }
  return txns;
};
planBtn.onclick = async () => {
  planBtn.disabled = true;
  planOut.className = '';
  const lines: string[] = [];
  const log = (l: string) => { lines.push(l); planOut.textContent = lines.join('\n'); };
  try {
    const txns = await loadSample();
    const agg = realApi.aggregate(txns);
    const avgIncome = agg.income.reduce((a, b) => a + b, 0) / Math.max(1, agg.months.length);
    const goal: Goal = { kind: 'emergency_fund', targetAmount: Math.round(avgIncome * 2), targetDate: '2027-06-30' };
    const payload = realApi.buildPayload(agg, goal, 'en');
    log(`PRIVACY RECEIPT (the only thing sent to the cloud), ${JSON.stringify(payload).length} chars:`);
    log(JSON.stringify(payload, null, 2));
    const cloudBefore = getCloudCalls();
    const t0 = performance.now();
    const { plan, source } = await realApi.generatePlan(payload);
    log('');
    log(`PLAN (source: ${source}, ${Math.round(performance.now() - t0)} ms, cloud calls +${getCloudCalls() - cloudBefore}):`);
    log(JSON.stringify(plan, null, 2));
    log('');
    log('PERSONALIZED LOCALLY (never sent):');
    for (const a of realApi.personalize(plan, txns)) {
      log(`  [${a.category}] ${a.title}: save ${a.monthlySaving}/mo (${a.difficulty})`);
      log(`     where: ${a.topMerchants.map((m) => `${m.displayName} ~${m.monthlyAverage}/mo`).join(', ') || '—'}`);
    }
    planOut.className = 'ok';
  } catch (e) {
    planOut.className = 'err';
    log(`ERROR: ${String(e)}`);
  }
  planBtn.disabled = false;
  refreshStatus();
};
insBtn.onclick = async () => {
  insBtn.disabled = true;
  try {
    const agg = realApi.aggregate(await loadSample());
    const t0 = performance.now();
    const ins = await realApi.insights(agg);
    planOut.className = 'ok';
    planOut.textContent = `INSIGHTS (${Math.round(performance.now() - t0)} ms):\n` + ins.map((i) => `  [${i.source}] ${i.text}`).join('\n');
  } catch (e) {
    planOut.className = 'err';
    planOut.textContent = `ERROR: ${String(e)}`;
  }
  insBtn.disabled = false;
  refreshStatus();
};
planSec.append(sampleSel, ' ', labelRow, el('div', {}, planBtn, insBtn), planOut);
