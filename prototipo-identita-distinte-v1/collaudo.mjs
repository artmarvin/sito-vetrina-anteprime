import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const file = join(dir, 'index.html');
const base = pathToFileURL(file).href;
const phase = process.argv[2] ?? 'tutto';
if (existsSync(file)) {
  const html = readFileSync(file, 'utf8');
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const hash = value => `sha256-${createHash('sha256').update(value, 'utf8').digest('base64')}`;
  const csp = `default-src 'none'; script-src '${hash(script)}'; style-src '${hash(style)}'; base-uri 'none'; form-action 'none'`;
  if (phase === '--impronte') { console.log(csp); process.exit(0); }
  assert.ok(html.includes(`content="${csp}"`), 'Impronte CSP non allineate');
}
const captures = process.argv[3] && resolve(process.argv[3]);
if (captures) mkdirSync(captures);
const work = join(dir, '.collaudo');
mkdirSync(work, { recursive: true });
const profile = mkdtempSync(join(work, 'brave-'));
const browser = spawn(process.env.BROWSER || '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', [
  '--headless', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
  '--disable-component-update', '--disable-sync', '--disable-extensions', '--no-pings',
  '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9',
  'about:blank'
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const pending = new Map();
const handlers = [];
let i = 0;
let buffer = '';
browser.on('error', err => { for (const { fail } of pending.values()) fail(err); });
browser.on('exit', (code, signal) => {
  for (const { fail } of pending.values()) fail(new Error(`Brave chiuso: ${code ?? signal}`));
});
browser.stdio[3].on('error', err => { for (const { fail } of pending.values()) fail(err); });
browser.stdio[4].setEncoding('utf8');
browser.stdio[4].on('data', chunk => {
  buffer += chunk;
  for (let at; (at = buffer.indexOf('\0')) >= 0;) {
    const msg = JSON.parse(buffer.slice(0, at));
    buffer = buffer.slice(at + 1);
    if (msg.id) pending.get(msg.id)?.[msg.error ? 'fail' : 'ok'](msg.error ? new Error(msg.error.message) : msg.result);
    else for (const handler of handlers) handler(msg);
  }
});
function call(method, params = {}, sessionId) {
  return new Promise((ok, fail) => {
    const id = ++i;
    function done(fn, value) { clearTimeout(timer); pending.delete(id); fn(value); }
    const timer = setTimeout(() => done(fail, new Error(`Timeout CDP: ${method}`)), 8000);
    pending.set(id, { ok: value => done(ok, value), fail: error => done(fail, error) });
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}
const delay = ms => new Promise(ok => setTimeout(ok, ms));
let count = 0;
function pass(message) { console.log(`PASS ${++count} ${message}`); }

async function view({ width, height, mobile = false, reduced = false }) {
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => call(method, params, sessionId);
  const requests = [], errors = [];
  handlers.push(msg => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Network.requestWillBeSent') requests.push(msg.params.request.url);
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(msg.params.entry.text);
  });
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await send('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  async function js(expression) {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  }
  async function wait(expression) {
    for (let n = 0; n < 60; n++) { const value = await js(expression); if (value) return value; await delay(35); }
    assert.fail(`Condizione non raggiunta: ${expression}`);
  }
  const $ = sel => `document.querySelector(${JSON.stringify(sel)})`;
  async function go(hash = '') {
    const url = existsSync(file) ? base + hash : 'about:blank';
    const res = await send('Page.navigate', { url });
    assert.equal(res.errorText, undefined);
    await wait(`document.readyState === 'complete' && location.href === ${JSON.stringify(url)}`);
  }
  async function key(key) {
    const code = key === ' ' ? 'Space' : key;
    const windowsVirtualKeyCode = { Tab:9, Enter:13, Escape:27, Space:32, PageDown:34, ArrowLeft:37, ArrowUp:38, ArrowRight:39, ArrowDown:40 }[code];
    await send('Input.dispatchKeyEvent', { type:'keyDown', key, code, windowsVirtualKeyCode });
    await send('Input.dispatchKeyEvent', { type:'keyUp', key, code, windowsVirtualKeyCode });
  }
  async function tabTo(selector) {
    for (let k = 0; k < 35; k++) {
      if (await js(`document.activeElement?.matches(${JSON.stringify(selector)})`)) return;
      await key('Tab');
    }
    assert.fail(`Tab non raggiunge ${selector}`);
  }
  async function target(selector) {
    return js(`(() => { const el=${$(selector)}; el.scrollIntoView({block:'center'}); const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height}; })()`);
  }
  async function tap(selector) {
    const { x, y, w, h } = await target(selector);
    assert.ok(w >= 44 && h >= 44, `Bersaglio ${selector}: ${w}×${h}`);
    await send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x, y }] });
    await send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
  }
  async function snap(name) {
    if (!captures) return;
    await wait(`document.fonts.status === 'loaded'`);
    const { data } = await send('Page.captureScreenshot', { format:'png', captureBeyondViewport:false });
    writeFileSync(join(captures, `${name}.png`), Buffer.from(data, 'base64'), { flag: 'wx' });
  }
  async function route(id) {
    await wait(`${$('#'+id)}?.getClientRects().length > 0 && location.hash === '#${id}'`);
    assert.deepEqual(await js(`[...document.querySelectorAll('main > .page')].filter(el=>el.getClientRects().length).map(el=>el.id)`), [id]);
  }
  function network() {
    assert.deepEqual(requests.filter(u => u !== base && !u.startsWith(base+'#') && u !== 'about:blank'), []);
    assert.deepEqual(errors, []);
    return requests.length;
  }
  async function dimensions() {
    const layout = await js(`({w:innerWidth, scroll:document.documentElement.scrollWidth})`);
    assert.deepEqual(layout, { w:width, scroll:width });
  }
  return { send, js, $, go, wait, key, tabTo, target, tap, snap, route, network, dimensions };
}

try {
  const info = await call('Browser.getVersion');
  console.log(`${info.product} · viewport offline · CDP pipe`);
  const desktop = await view({ width:1440, height:1000 });
  const { js, $, go, wait, key, tabTo, route, snap } = desktop;
  await go();
  assert.ok(await js(`${$('#giovanni h1')}?.textContent.includes('Giovanni Nuzzi')`), 'ingresso di raccordo Giovanni Nuzzi mancante');
  await tabTo('#giovanni a[href="#coding"]'); await key('Enter'); await route('coding');
  await snap('desktop-01-coding');
  await tabTo('#coding a[href="#raggio"]'); await key('Enter'); await route('raggio');
  await tabTo('#valore-raggio'); await key('ArrowRight');
  assert.deepEqual(await js(`[${$('#valore-raggio')}.value, ${$('#cerchio-raggio')}.getAttribute('r'), ${$('#numero-raggio')}.textContent.trim()]`), ['42','42','42']);
  await snap('desktop-02-raggio');
  pass('ingresso Giovanni → Coding Canvas → Inizia qui; freccia 40 → 42, disegno e valore aggiornati');
  await desktop.dimensions();
  await tabTo('#raggio a[href="#coding"]'); await key('Enter'); await route('coding');
  await tabTo('#coding a[href="#esercizi"]'); await key('Enter'); await route('esercizi');
  assert.match(await js(`${$('#esercizi')}.innerText`), /catalogo autonomo non è ancora assegnato/);
  assert.equal(await js(`${$('#esercizi')}.querySelectorAll('input,select,button').length`), 0);
  await tabTo('#esercizi a[href="#coding"]'); await key('Enter'); await route('coding');
  await tabTo('#coding a[href="#giovanni"]'); await key('Enter'); await route('giovanni');
  await tabTo('#giovanni a[href="#galleria"]'); await key('Enter'); await route('galleria');
  for (const id of ['giovanni','coding','galleria']) {
    assert.deepEqual(await js(`[...${$('#'+id+' .areas ul')}.children].map(el=>el.innerText.replace(/\\s*Area corrente/, '').trim())`), ['Giovanni Nuzzi','Art Marvin','Coding Canvas']);
    assert.match(await js(`${$('#'+id+' [aria-current="page"]')}.textContent`), /Area corrente/);
  }
  pass('orientamento: ordine e area corrente, raccordo raggiungibile, Esercizi senza filtri finti');
  if (phase === 'coding') process.exitCode = 0;
  else {
    await snap('desktop-03-galleria');
    await desktop.send('Emulation.setDeviceMetricsOverride', { width:1440, height:680, mobile:false, deviceScaleFactor:1 });
    const origin = '#titolo-sala-2';
    for (const method of ['link', 'indietro']) {
      await tabTo(origin); await desktop.target(origin);
      const y = await js('scrollY'); assert.ok(y > 0);
      await key('Enter'); await route('sala-2');
      await key('PageDown');
      await wait('scrollY > 0');
      await delay(350);
      const sheetY = await js('scrollY');
      assert.ok(sheetY >= 44);
      if (method === 'link') { await tabTo('#sala-2 .return-foot a'); await key('Enter'); }
      else {
        const history = await desktop.send('Page.getNavigationHistory');
        await desktop.send('Page.navigateToHistoryEntry', { entryId:history.entries[history.currentIndex - 1].id });
      }
      await route('galleria');
      await wait(`document.activeElement.id === 'titolo-sala-2' && Math.abs(scrollY - ${y}) <= 1`);
      assert.equal(await js(`document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle === 'solid'`), true);
      pass(`sala non iniziale → scheda scorsa (${sheetY} px) → ${method}: focus visibile sul titolo e scroll ripristinato (${y} px)`);
    }
    await desktop.send('Emulation.setDeviceMetricsOverride', { width:1440, height:1000, mobile:false, deviceScaleFactor:1 });
    await go('#demo'); await route('demo'); await snap('desktop-04-demo');
    await tabTo('#stato-demo'); await key(' ');
    await wait(`${$('#controllo-demo')}.contains(document.activeElement)`);
    await key('ArrowRight');
    await wait(`${$('#disco-demo')}.getAttribute('cx') === '360'`);
    await wait(`Math.abs(parseFloat(getComputedStyle(${$('#disco-demo')}).cx) - 360) < 1`);
    await snap('desktop-05-demo-attiva');
    await key('Escape');
    await wait(`document.activeElement.id === 'stato-demo' && ${$('#disco-demo')}.getAttribute('cx') === '240'`);
    await key('Enter'); await tabTo('#stato-demo'); await key('Enter');
    await wait(`document.activeElement.id === 'stato-demo' && ${$('#controllo-demo')}.hidden`);
    await tabTo('#demo a[href="#galleria"]'); await key('Enter'); await route('galleria');
    pass('scheda demo diretta: anteprima, attivazione, freccia, Esc, disattivazione esplicita e ritorno senza origine');

    const phone = await view({ width:390, height:844, mobile:true, reduced:true });
    await phone.go('#coding');
    assert.equal(await phone.js(`matchMedia('(prefers-reduced-motion: reduce)').matches && matchMedia('(pointer: coarse)').matches`), true);
    await phone.snap('mobile-01-coding'); await phone.tap('#coding a[href="#raggio"]'); await phone.route('raggio');
    await phone.tap('#valore-raggio');
    assert.notEqual(await phone.js(`${phone.$('#valore-raggio')}.value`), '40');
    await phone.snap('mobile-02-raggio');
    await phone.go('#galleria'); await phone.snap('mobile-03-galleria');
    await phone.tap('#galleria a[href="#demo"]'); await phone.route('demo');
    await phone.snap('mobile-04-demo');
    await phone.tap('#stato-demo');
    await phone.tap('#punto-destro');
    assert.deepEqual(await phone.js(`[${phone.$('#disco-demo')}.getAttribute('cx'),getComputedStyle(${phone.$('#disco-demo')}).transitionDuration]`), ['360','0s']);
    await phone.snap('mobile-05-demo-attiva');
    const point = await phone.target('#punto-destro');
    const beforeSwipe = await phone.js('scrollY');
    await phone.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x:point.x,y:point.y }] });
    for (let d=20; d<=160; d+=20) {
      await phone.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{ x:point.x,y:point.y-d }] });
    }
    await phone.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
    await phone.wait(`scrollY > ${beforeSwipe}`);
    await phone.tap('#stato-demo');
    await phone.wait(`${phone.$('#disco-demo')}.getAttribute('cx') === '240'`);
    await phone.tap('#demo a[href="#galleria"]'); await phone.route('galleria');
    pass('touch emulato: tap distinti su CTA, raggio, scheda, attivazione, punto e ritorno; swipe sul punto scorre; moto ridotto senza interpolazione');
    for (const page of [desktop, phone]) {
      for (const hash of ['', '#coding','#raggio','#esercizi','#galleria','#sala-1','#sala-2','#demo']) {
        await page.go(hash); await page.dimensions();
      }
    }
    pass('8 viste per viewport senza overflow a 1440 e 390 CSS px');

    const fallback = await view({ width:390, height:844, mobile:true });
    await fallback.send('Emulation.setScriptExecutionDisabled', { value:true });
    await fallback.go('#demo'); await fallback.route('demo');
    assert.deepEqual(await fallback.js(`[${fallback.$('#stato-demo')}.hidden, !!${fallback.$('#avviso-demo')}.getClientRects().length, !!${fallback.$('#disco-demo')}.getClientRects().length]`), [true,true,true]);
    await fallback.snap('mobile-06-fallback');
    await fallback.tap('#demo a[href="#galleria"]'); await fallback.route('galleria');
    pass('JavaScript disabilitato: anteprima statica, avviso e ritorno funzionanti; nessun comando inattivo');
    await desktop.send('Page.bringToFront');
    await go(); await go('#demo'); await route('demo');
    await tabTo('#stato-demo'); await key('Enter');
    await wait(`${$('#controllo-demo')}.contains(document.activeElement)`);
    await key('ArrowRight');
    await js(`!!Object.defineProperty(${$('#disco-demo')}, 'cx', { get() { throw new Error('test capacità SVG assente'); } })`);
    await key('ArrowLeft');
    await wait(`document.activeElement.id === 'avviso-demo' && ${$('#stato-demo')}.hidden && ${$('#controllo-demo')}.hidden && ${$('#disco-demo')}.getAttribute('cx') === '240' && ${$('#disco-demo')}.getClientRects().length > 0`);
    await tabTo('#demo .return-foot a'); await key('Enter'); await route('galleria');
    pass('errore SVG indotto dopo la scelta: disco statico centrato, focus sull’avviso, uscita disponibile');
    pass(`rete della pagina: nessuna richiesta esterna, nessun errore non gestito (${[desktop,phone,fallback].map(p=>p.network()).join('/')} navigazioni di rete locali rilevate); impronte CSP allineate`);
  }
} finally {
  await call('Browser.close').catch(() => browser.kill());
}
