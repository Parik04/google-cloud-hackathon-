// Dev-only smoke page: plain DOM, no React.
import { Schema } from 'firebase/ai';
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
