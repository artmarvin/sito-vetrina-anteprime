import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, mkdirSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join, dirname} from 'node:path';
import assert from 'node:assert/strict';
const dir = dirname(fileURLToPath(import.meta.url));
const url = new URL('./index.html', import.meta.url).href;
assert(existsSync(fileURLToPath(url)), 'RED: manca index.html da aprire in file://');
const root = join(dir, '.collaudo');
mkdirSync(root, {recursive:true});
const run = mkdtempSync(join(root, 'run-'));
const chrome = spawn('/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', [
  '--headless=new','--remote-debugging-pipe','--no-first-run','--disable-background-networking',
  '--disable-component-update','--disable-sync','--disable-domain-reliability','--disable-extensions',
  '--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND',
  `--user-data-dir=${run}`,'about:blank'
], {stdio:['ignore','ignore','pipe','pipe','pipe'],env:{...process.env,MAC_CHROMIUM_TMPDIR:root}});
let id = 0, buf = '', stderr = '';
const pending = new Map(), events = [], screenHandlers = new Map();
chrome.stderr.on('data', x => {stderr += x});
chrome.on('exit', () => {for (const [, p] of pending) p.reject(new Error(`Brave chiuso: ${stderr}`));});
chrome.on('error', e => {for (const [, p] of pending) p.reject(e);});
chrome.stdio[4].setEncoding('utf8');
chrome.stdio[4].on('data', x => {
  buf += x;
  for (let i; (i = buf.indexOf('\0')) >= 0;) {
    const m = JSON.parse(buf.slice(0,i)); buf = buf.slice(i+1);
    if (m.method === 'Page.screencastFrame') {screenHandlers.get(m.sessionId)?.(m.params); continue;}
    if (!m.id) {events.push(m); continue;}
    const p = pending.get(m.id); pending.delete(m.id);
    if (p) m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
  }
});
function send(method, params={}, sessionId) {
  const n = ++id;
  return new Promise((resolve,reject) => {
    const timer = setTimeout(() => {pending.delete(n); reject(new Error(`${method}: timeout ${stderr}`));},8000);
    pending.set(n,{resolve:r=>{clearTimeout(timer); resolve(r)},reject:e=>{clearTimeout(timer); reject(e)}});
    chrome.stdio[3].write(JSON.stringify({id:n,method,params,sessionId})+'\0');
  });
}
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
async function until(fn, msg) {
  for (let i=0;i<100;i++) {const result=await fn(); if (result) return result; await wait(25);}
  assert.fail(msg);
}
const ok = s => console.log(`OK ${s}`);
try {
  const version = await send('Browser.getVersion');
  console.log(version.product);
  if (process.argv.includes('--sonda')) process.exitCode = 0;
  else await suite();
} finally {try {await send('Browser.close')} catch {} chrome.kill();}
async function suite() {
  const init = `window.prove={ingressi:0,raccordi:0};
  const play=Animation.prototype.play;
  Animation.prototype.play=function(...args){if(this.effect?.target?.matches('img[data-bande-visual]')) prove.ingressi++; return play.apply(this,args)};
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(...args){if(this.matches('[data-raccordo]')) prove.raccordi++; return animate.apply(this,args)};`;
  async function tab(width,height,{mobile=false,reduced=false,compat=true,js=true}={}) {
    const {targetId} = await send('Target.createTarget',{url:'about:blank'});
    const {sessionId} = await send('Target.attachToTarget',{targetId,flatten:true});
    const c = (m,p={}) => send(m,p,sessionId);
    for (const d of ['Page','Runtime','Network','Log','DOM']) await c(d+'.enable');
    await c('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await c('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
    if (mobile) await c('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    if (reduced) await c('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    if (js) await c('Page.addScriptToEvaluateOnNewDocument',{source:init+(compat?'':'\nElement.prototype.animate=undefined;')});
    else await c('Emulation.setScriptExecutionDisabled',{value:true});
    const ev = async expression => {
      const r=await c('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
      return r.result.value;
    };
    const go = href => c('Page.navigate',{url:href});
    await go(url);
    await until(()=>ev(`location.href===${JSON.stringify(url)} && document.readyState==='complete'`),'file:// non aperto');
    await ev('document.fonts.ready.then(()=>true)');
    const shot = async (name, full=false) => {
      let clip;
      if (full) {
        const {cssContentSize:{width,height}}=await c('Page.getLayoutMetrics');
        clip={x:0,y:0,width,height,scale:1};
      }
      const {data} = await c('Page.captureScreenshot',{format:'png',captureBeyondViewport:full,clip});
      writeFileSync(join(dir,name),Buffer.from(data,'base64'));
    };
    const hit = async (target,touch=false) => {
      const [x,y] = await ev(`(()=>{const r=document.querySelector(${JSON.stringify(target)}).getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]})()`);
      assert(x>0 && x<width && y>0 && y<height, `hit fuori viewport: ${x},${y}`);
      if(touch) {
        await c('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        await c('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      } else {
        await c('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
        await c('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
      }
    };
    const key = async (k,code) => {for(const type of ['keyDown','keyUp']) await c('Input.dispatchKeyEvent',{type,key:k,code:k,windowsVirtualKeyCode:code});};
    const nav = async delta => {
      const {currentIndex,entries}=await c('Page.getNavigationHistory');
      const entry=entries[currentIndex+delta]; assert(entry);
      await c('Page.navigateToHistoryEntry',{entryId:entry.id});
    };
    const errors = () => events.filter(e=>e.sessionId===sessionId && (e.method==='Runtime.exceptionThrown' || (e.method==='Runtime.consoleAPICalled' && ['error','assert'].includes(e.params.type)) || (e.method==='Log.entryAdded' && e.params.entry.level==='error')));
    const requests = () => events.filter(e=>e.sessionId===sessionId && e.method==='Network.requestWillBeSent').map(e=>e.params.request.url);
    const observeCast = fn => fn ? screenHandlers.set(sessionId,fn) : screenHandlers.delete(sessionId);
    return {c,ev,go,hit,key,nav,shot,errors,requests,observeCast};
  }
  const layout = `(()=>{const s=document.querySelector('.sviluppo').getBoundingClientRect(), l=document.querySelector('.fascia').getBoundingClientRect(),
    t=document.querySelector('.sviluppo a').getBoundingClientRect();return {width:innerWidth, height:innerHeight, scroll:document.documentElement.scrollWidth,
      service:[s.top,s.bottom], label:[t.top,t.bottom], works:l.top, faces:[...document.fonts].map(f=>[f.family,f.status]),
      cta:(()=>{const a=document.querySelector('a.cta'), r=a.getBoundingClientRect(), c=getComputedStyle(a);return [r.y,r.bottom,c.color,c.backgroundColor,a.hash];})(),
      palette:[getComputedStyle(document.body).backgroundColor,getComputedStyle(document.querySelector('.sviluppo')).borderTopColor],
      all:[...document.querySelectorAll('.fascia img')].every(i=>i.complete&&i.naturalWidth),
      projects:[...document.querySelectorAll('.fascia .titolo')].map(e=>e.textContent), links:document.querySelectorAll('.fascia a').length}})()`;
  const state = t => t.ev(`({hash:location.hash,title:document.title,y:scrollY,focus:document.activeElement?.id,
     home:document.querySelector('#home').getClientRects().length,case:document.querySelector('#colorspaces').getClientRects().length,
     same:document.querySelector('#fermo').currentSrc===document.querySelector('#fotogramma').currentSrc,
     frame:document.querySelector('[data-raccordo]')?.getAnimations()[0]?.playState, prova:window.prove})`);
  const page = async (t,hash) => until(async()=>{const s=await state(t);return s.hash===hash && (hash==='#colorspaces'?s.case&&!s.home:s.home&&!s.case) && s;},`Vista non coerente con ${hash}`);
  const restore = async (t,y,hash='') => {
    const s=await page(t,hash);
    assert.equal(s.focus,'apri-colorspaces'); assert.equal(s.y,y); return s;
  };
  const targets = [];
  for (const [w,h,m] of [[1440,1000,false],[390,844,true]]) {
    const t=await tab(w,h,{mobile:m}); targets.push(t);
    const l=await t.ev(layout);
    assert.equal(l.width,w); assert.equal(l.scroll,w);
    assert(l.label[0]>=0 && l.label[1]<=h && l.service[1]<l.works,JSON.stringify(l));
    assert.deepEqual(l.cta.slice(2),['rgb(255, 255, 255)','rgb(16, 16, 16)','#lavori']);
    assert(l.cta[0]>=0 && l.cta[1]<=l.service[0]);
    assert.deepEqual(l.palette,['rgb(248, 248, 248)','rgb(16, 16, 16)']);
    assert(l.all && l.faces.every(([face,status])=>face==='Poppins' && status==='loaded'));
    assert.deepEqual(l.projects,['Interno B&B','Lokhen','Colorspaces','Maggico']); assert.equal(l.links,1);
    ok(`${w}×${h} Sviluppo web y=${l.label.join('–')}, fascia y=${l.works}, scrollWidth=${l.scroll}, Poppins e 4 immagini`);
    await t.ev(`document.querySelector('#apri-colorspaces').scrollIntoView({block:'center'})`);
    const y=await t.ev('scrollY'); assert(y>0);
    await until(()=>t.ev('prove.ingressi===4'),`${w}: ingresso non osservato`);
    await wait(380);
    await t.shot(m?'home-390-fascia.png':'home-desktop-fascia.png');
    await t.ev('scrollTo(0,0)');
    await t.shot(m?'home-390-primo-schermo.png':'home-desktop.png');
    await t.ev(`scrollTo(0,${y})`);
    const medias = await t.ev(`(()=>{const r=document.querySelector('#fotogramma').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];})()`);
    assert(await t.ev(`document.elementFromPoint(${medias.join(',')})?.closest('a')?.id==='apri-colorspaces'`));
    const before = (await state(t)).prova;
    await t.hit('#fotogramma',m);
    const s=await page(t,'#colorspaces');
    assert(s.same); assert.equal(s.focus,'titolo-colorspaces'); assert.equal(s.y,0);
    assert(s.prova.raccordi>before.raccordi,`${w}: raccordo non osservato`);
    assert.equal(s.frame,'running',`${w}: il raccordo deve essere in corso all'Indietro`);
    assert(await t.ev(`(()=>{const z=e=>Number(getComputedStyle(document.querySelector(e)).zIndex), frame=z('[data-raccordo]');
      return z('#indietro')>frame && z('#titolo-colorspaces')>frame;})()`), 'titolo e Indietro devono rimanere sopra il visual in transito');
    const {entries,currentIndex}=await t.c('Page.getNavigationHistory');
    assert.equal(entries[currentIndex].url,url+'#colorspaces'); assert.equal(entries[currentIndex-1].url,url);
    await t.nav(-1);
    const r=await restore(t,y); assert.equal(r.prova.ingressi,4);
    assert.equal(await t.ev('document.querySelectorAll("[data-raccordo]").length'),0);
    ok(`${w}: ${m?'primo tap CDP':'primo clic'} → #colorspaces, Indietro subito a y=${y} e focus, ingresso 4→4`);
    await t.nav(1); await page(t,'#colorspaces');
    await wait(330);
    assert.equal(await t.ev('document.documentElement.scrollWidth'),w);
    await t.shot(m?'colorspaces-390.png':'colorspaces-desktop.png',!m);
    await t.hit('#indietro',m);
    await restore(t,y);
    const preKey=await state(t); assert.equal(preKey.focus,'apri-colorspaces');
    await t.key('Enter',13); await page(t,'#colorspaces');
    await t.hit('#indietro',m);
    const rr=await restore(t,y); assert.equal(rr.prova.ingressi,4);
    ok(`${w}: Avanti del browser + Indietro esplicito, Invio sul link + Indietro esplicito, y=${y} e focus ripristinati`);
    if (!m) {
      if (process.argv.includes('--cattura')) await capture(t);
      await t.ev('scrollTo(0,0)');
      await t.hit('a.cta');
      const works=await page(t,'#lavori'); assert.notEqual(works.focus,'apri-colorspaces'); assert(works.y>0);
      await t.hit('#fotogramma'); await page(t,'#colorspaces');
      await t.hit('#indietro'); await restore(t,works.y,'#lavori');
      ok(`1440: Vedi i lavori non preseleziona; il ritorno conserva anche #lavori e y=${works.y}`);
    }
  }
  for (const [mode,opts] of [['ridotto',{reduced:true}],['incompatibile',{compat:false}]]) {
    const t=await tab(390,844,{mobile:true,...opts}); targets.push(t);
    assert.equal(await t.ev(`matchMedia('(prefers-reduced-motion: reduce)').matches`),!!opts.reduced);
    assert.deepEqual(await t.ev(`[...document.querySelectorAll('.fascia img')].map(i=>getComputedStyle(i).objectFit)`),Array(4).fill('contain'));
    await t.ev(`document.querySelector('#apri-colorspaces').scrollIntoView({block:'center'})`);
    const y=await t.ev('scrollY');
    await t.hit('#fotogramma',true);
    assert.deepEqual((await page(t,'#colorspaces')).prova,{ingressi:0,raccordi:0});
    await t.hit('#indietro',true); await restore(t,y);
    ok(`${mode}: 4 immagini intere, cambio netto, ritorno con posizione e focus`);
  }
  const direct=await tab(390,844,{mobile:true}); targets.push(direct);
  await direct.go(url+'#colorspaces'); await page(direct,'#colorspaces');
  await direct.hit('#indietro',true);
  const dest=await page(direct,'#apri-colorspaces');
  assert.equal(dest.focus,'apri-colorspaces'); assert(dest.y>0);
  ok('URL diretto #colorspaces → Indietro esplicito alla voce, senza usare pagina precedente');
  const statico=await tab(390,844,{mobile:true,js:false}); targets.push(statico);
  assert.equal(await statico.ev('document.documentElement.hasAttribute("data-view")'),false);
  assert.deepEqual(await statico.ev(`[...document.querySelectorAll('.fascia img')].map(i=>getComputedStyle(i).objectFit)`),Array(4).fill('contain'));
  await statico.ev(`document.querySelector('#apri-colorspaces').scrollIntoView({block:'center'})`);
  await statico.hit('#fotogramma',true);
  await page(statico,'#colorspaces');
  await statico.hit('#indietro',true);
  await page(statico,'#apri-colorspaces');
  ok('senza JavaScript: immagini complete, link a frammenti apre e riporta alla voce');
  for (const t of targets) {
    const errors=t.errors(); assert.deepEqual(errors,[]);
    const network=t.requests(); assert(network.includes(url),JSON.stringify(network.map(u=>u.slice(0,120))));
    assert.deepEqual(network.filter(u=>!u.startsWith('data:') && u!==url && !u.startsWith(url+'#')),[]);
  }
  ok(`${targets.length} sessioni offline CDP: nessuna richiesta esterna e nessun errore console`);
}
async function capture(t) {
  const frames = join(run,'frames'); mkdirSync(frames);
  const images = [];
  t.observeCast(({data,metadata,sessionId}) => {
    void t.c('Page.screencastFrameAck',{sessionId}).catch(()=>{});
    images.push({data, time:metadata.timestamp});
  });
  await t.c('Page.startScreencast',{format:'jpeg',quality:90,maxWidth:1120,maxHeight:780,everyNthFrame:1});
  await until(()=>images.length,'screencast senza primo fotogramma');
  const t0 = Date.now()/1000;
  await wait(550); await t.hit('#fotogramma');
  await wait(1100); await t.hit('#indietro');
  await wait(700);
  const end = Date.now()/1000;
  await t.c('Page.stopScreencast'); t.observeCast(null);
  assert(images.length>=8,`cattura insufficiente: ${images.length} fotogrammi`);
  const list = [];
  for(const [i,image] of images.entries()) {
    const name=`f${String(i).padStart(4,'0')}.jpg`;
    writeFileSync(join(frames,name),Buffer.from(image.data,'base64'));
    const next=images[i+1]?.time ?? end;
    list.push(`file '${name}'`,`duration ${Math.max(.001,next-Math.max(t0,image.time)).toFixed(6)}`);
  }
  list.push(`file 'f${String(images.length-1).padStart(4,'0')}.jpg'`);
  writeFileSync(join(frames,'tempi.ffconcat'),'ffconcat version 1.0\n'+list.join('\n')+'\n');
  console.log(`CATTURA CDP ${images.length} fotogrammi ${frames}`);
}
