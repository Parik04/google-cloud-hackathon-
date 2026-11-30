// Dev-only smoke page: plain DOM, no React.
import { Schema } from 'firebase/ai';
import { previewImport, importWithMapping } from '../services/importer';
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
