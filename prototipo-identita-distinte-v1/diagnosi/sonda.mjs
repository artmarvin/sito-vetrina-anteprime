import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const dir = dirname(fileURLToPath(import.meta.url));
const file = join(dir, '..', 'index.html');
const base = pathToFileURL(file).href;
const [mode, prefix] = process.argv.slice(2);
assert.ok(['focus', 'senza-testo', 'rete'].includes(mode), 'Uso: node sonda.mjs focus|senza-testo|rete [prefisso-nuovo]');
// Il tasto Invio, su Chromium, ha sia un codice fisico sia testo CR.
const enterText = mode === 'senza-testo' ? {} : { text:'\r', unmodifiedText:'\r' };
assert.ok(prefix === undefined || /^[a-z0-9-]+$/.test(prefix), 'Prefisso: lettere minuscole, numeri e trattini');
const fd = prefix && join(dir, `${prefix}.ndjson`);
if (fd) writeFileSync(fd, '', { flag: 'wx' });
function log(step, data) {
  const line = JSON.stringify({ step, data });
  console.log(line);
  if (fd) writeFileSync(fd, line + '\n', { flag: 'a' });
}
const profileRoot = join(dir, '.profili');
mkdirSync(profileRoot, { recursive: true });
const browser = spawn('/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', [
  '--headless', '--remote-debugging-pipe', `--user-data-dir=${mkdtempSync(join(profileRoot, 'brave-'))}`,
  '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
  '--disable-component-update', '--disable-sync', '--disable-extensions', '--no-pings',
  '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', 'about:blank'
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const pending = new Map();
const handlers = new Map();
let id = 0;
let data = '';
function abort(error) { for (const { reject } of pending.values()) reject(error); }
browser.on('error', abort);
browser.on('exit', (code, signal) => abort(new Error(`Brave chiuso: ${code ?? signal}`)));
browser.stdio[3].on('error', abort);
browser.stdio[4].setEncoding('utf8');
browser.stdio[4].on('data', chunk => {
  data += chunk;
  let end;
  while ((end = data.indexOf('\0')) !== -1) {
    const msg = JSON.parse(data.slice(0, end));
    data = data.slice(end + 1);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
      else p.resolve(msg.result);
    } else handlers.get(msg.sessionId)?.(msg);
  }
});
function call(method, params = {}, sessionId) {
  return new Promise((ok, fail) => {
    const n = ++id;
    function done(fn, value) { clearTimeout(timer); pending.delete(n); fn(value); }
    const timer = setTimeout(() => done(fail, new Error(`Timeout CDP: ${method}`)), 8000);
    pending.set(n, { method, resolve: v => done(ok, v), reject: e => done(fail, e) });
    browser.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0');
  });
}
async function view(width, height, { mobile = false, noJs = false, trace = false } = {}) {
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => call(method, params, sessionId);
  const requests = [], errors = [];
  handlers.set(sessionId, ({ method, params }) => {
    if (method === 'Network.requestWillBeSent') requests.push(params.request.url);
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.text);
    if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(params.entry.text);
  });
  for (const domain of ['Page', 'Runtime', 'Log', 'Network']) await send(`${domain}.enable`);
  await send('Network.emulateNetworkConditions', { offline:true, latency:0, downloadThroughput:0, uploadThroughput:0 });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor:1, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled:true, maxTouchPoints:1 });
  if (noJs) await send('Emulation.setScriptExecutionDisabled', { value:true });
  if (trace) await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.diagnosiEventi = [];
    for (const type of ['focusin','focusout','keydown','keypress','keyup','click','popstate','hashchange']) {
      window.addEventListener(type, event => diagnosiEventi.push({
        type, target: event.target.id || event.target.tagName || 'window',
        key: event.key, trusted: event.isTrusted, active: document.activeElement?.id || document.activeElement?.tagName,
        hash: location.hash, status: document.getElementById('etichetta-demo')?.textContent
      }), true);
    }
  ` });
  async function js(expression) {
    const res = await send('Runtime.evaluate', { expression, returnByValue:true, awaitPromise:true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  }
  async function wait(expression) {
    for (let i = 0; i < 60; i++) {
      if (await js(expression)) return;
      await delay(35);
    }
    assert.fail(`Condizione non raggiunta: ${expression}`);
  }
  async function go(hash = '') {
    const url = base + hash;
    const res = await send('Page.navigate', { url });
    assert.equal(res.errorText, undefined);
    await wait(`document.readyState === 'complete' && location.href === ${JSON.stringify(url)}`);
    return Boolean(res.loaderId);
  }
  async function key(key) {
    const windowsVirtualKeyCode = { Tab:9, Enter:13, ArrowLeft:37, ArrowRight:39 }[key];
    assert.ok(windowsVirtualKeyCode);
    const printable = key === 'Enter' ? enterText : {};
    await send('Input.dispatchKeyEvent', { type:'keyDown', key, code:key, windowsVirtualKeyCode, ...printable });
    await send('Input.dispatchKeyEvent', { type:'keyUp', key, code:key, windowsVirtualKeyCode });
  }
  async function tabTo(selector) {
    for (let n = 0; n < 35; n++) {
      if (await js(`document.activeElement?.matches(${JSON.stringify(selector)})`)) return n;
      await key('Tab');
    }
    assert.fail(`Tab non raggiunge ${selector}`);
  }
  const visible = id => `Boolean(document.getElementById('${id}').getClientRects().length)`;
  async function snap(name) {
    if (!prefix) return;
    const { data } = await send('Page.captureScreenshot', { format:'png', captureBeyondViewport:false });
    writeFileSync(join(dir, `${prefix}-${name}.png`), Buffer.from(data, 'base64'), { flag:'wx' });
  }
  async function state() {
    return js(`({
      hash:location.hash, pageFocus:document.hasFocus(),
      focus:document.activeElement.id || document.activeElement.tagName,
      focusVisible:document.activeElement.matches(':focus-visible'),
      status:document.getElementById('etichetta-demo').textContent,
      toggleHidden:document.getElementById('stato-demo').hidden,
      controlsHidden:document.getElementById('controllo-demo').hidden,
      noticeVisible:${visible('avviso-demo')}, diskVisible:${visible('disco-demo')},
      cx:document.getElementById('disco-demo').getAttribute('cx')
    })`);
  }
  return { send, js, wait, go, key, tabTo, snap, state, requests, errors };
}

async function focus() {
  const p = await view(1440, 1000, { trace:true });
  log('Page.navigate ingresso', { newDocument:await p.go() });
  log('Page.navigate demo', { newDocument:await p.go('#demo') });
  await p.wait(`document.getElementById('demo').classList.contains('is-current')`);
  try {
    log('Tab verso il comando', { count:await p.tabTo('#stato-demo') });
    const before = await p.state();
    log('prima di Invio', before);
    assert.equal(before.pageFocus, true);
    assert.equal(before.focus, 'stato-demo');
    assert.equal(before.status, '01 / Vista statica');
    log('comando CDP', { key:'Enter', windowsVirtualKeyCode:13, events:['keyDown','keyUp'], ...enterText });
    await p.key('Enter');
    const after = await p.state();
    log('dopo Invio', after);
    assert.equal(after.status, '02 / Interazione attiva', 'Invio non ha attivato la demo');
    await p.wait(`document.getElementById('controllo-demo').contains(document.activeElement)`);
    assert.equal((await p.state()).focus, 'punto-centro');
    await p.key('ArrowRight');
    await p.wait(`document.activeElement.id === 'punto-destro' && document.getElementById('disco-demo').getAttribute('cx') === '360'`);
    const moved = await p.state();
    log('prima del guasto', moved);
    assert.equal(moved.focus, 'punto-destro');
    assert.equal(moved.status, '02 / Interazione attiva');
    log('iniezione guasto SVG', await p.js(`Boolean(Object.defineProperty(document.getElementById('disco-demo'), 'cx', { get() {
      window.diagnosiGuasti = (window.diagnosiGuasti || 0) + 1;
      throw new Error('test capacità SVG assente');
    } }))`));
    await p.key('ArrowLeft');
    const restored = await p.state();
    log('dopo il guasto', restored);
    const hit = await p.js('window.diagnosiGuasti');
    log('letture SVG guaste', hit);
    assert.equal(hit, 1);
    assert.deepEqual(restored, { hash:'#demo', pageFocus:true, focus:'avviso-demo', focusVisible:true,
      status:'01 / Vista statica', toggleHidden:true, controlsHidden:true, noticeVisible:true, diskVisible:true, cx:'240' });
    const inView = await p.js(`(() => { const r = document.activeElement.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })()`);
    assert.ok(inView, 'Avviso focalizzato fuori viewport');
    await p.snap('recupero-statico');
    await p.tabTo('#demo .return-foot a');
    await p.key('Enter');
    await p.wait(`location.hash === '#galleria' && document.activeElement.id === 'h-galleria'`);
    log('PASS uscita a tastiera dopo il guasto', await p.state());
  } finally {
    log('eventi DOM', await p.js('window.diagnosiEventi'));
  }
}

async function network() {
  const html = readFileSync(file, 'utf8');
  const digest = kind => createHash('sha256').update(html.match(new RegExp(`<${kind}>([\\s\\S]*?)</${kind}>`))[1]).digest('base64');
  const csp = `default-src 'none'; script-src 'sha256-${digest('script')}'; style-src 'sha256-${digest('style')}'; base-uri 'none'; form-action 'none'`;
  assert.ok(html.includes(`content="${csp}"`), 'Impronte CSP non allineate');
  for (const spec of [
    { width:1440, height:1000, mobile:false }, { width:390, height:844, mobile:true },
    { width:390, height:844, mobile:true, noJs:true }
  ]) {
    const p = await view(spec.width, spec.height, spec);
    const routes = spec.noJs ? ['demo', 'galleria'] : ['', 'coding', 'raggio', 'esercizi', 'galleria', 'sala-1', 'sala-2', 'demo'];
    for (const route of routes) {
      await p.go(route ? `#${route}` : '');
      assert.deepEqual(await p.js(`[...document.querySelectorAll('main > .page')].filter(el=>el.getClientRects().length).map(el=>el.id)`), [route || 'giovanni']);
    }
    await p.js('document.fonts.ready.then(() => true)');
    const local = p.requests.filter(u => u === base || u.startsWith(base + '#'));
    const unexpected = p.requests.filter(u => u !== base && !u.startsWith(base + '#') && u !== 'about:blank');
    log('rete pagina', { ...spec, routes, local:local.length, unexpected, errors:p.errors });
    assert.ok(local.length > 0, 'Nessun caricamento locale rilevato: monitor non dimostrato');
    assert.deepEqual(unexpected, []);
    assert.deepEqual(p.errors, []);
  }
  log('PASS rete indipendente', 'CSP allineata; osservate solo richieste del documento locale');
}

try {
  const { product } = await call('Browser.getVersion');
  log('ambiente', { product, node:process.version, mode, offline:'CDP + proxy di scarto + DNS disabilitato', pipe:true });
  if (mode === 'rete') await network();
  else await focus();
} catch (error) {
  log('FAIL', { message:error.message });
  process.exitCode = 1;
} finally {
  await call('Browser.close').catch(() => browser.kill());
}
