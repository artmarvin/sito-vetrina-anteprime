(() => {
  'use strict';
  const root = document.documentElement;
  const opener = document.getElementById('apri-colorspaces');
  const back = document.getElementById('indietro');
  const heading = document.getElementById('titolo-colorspaces');
  const source = document.getElementById('fotogramma');
  const hero = document.getElementById('fermo');
  const nav = document.getElementById('nav-lavoro');
  const fascia = document.querySelector('.fascia');
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const canAnimate = !!(media?.addEventListener && window.IntersectionObserver && Element.prototype.animate &&
    window.CSS?.supports('clip-path', 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)') &&
    CSS.supports('clip-path', 'polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%)'));
  const stamp = 'home-a:v1';
  let stopIntro = () => {};
  let stopFrame = () => {};
  let viewportSettled = location.href;
  let view;
  let leaving = false;

  function updateMotion() {
    root.toggleAttribute('data-motion', canAnimate && !media.matches);
    if (!root.hasAttribute('data-motion')) stopFrame();
  }
  function show(next) {
    view = next;
    root.dataset.view = next;
    document.title = next === 'case' ? 'Colorspaces — Giovanni Nuzzi' : 'Giovanni Nuzzi — Portfolio';
    viewportSettled = location.href;
  }
  function focusAt(element, y) {
    element.focus({preventScroll:true});
    window.scrollTo(0, y);
  }
  const onCase = () => location.hash === '#colorspaces';
  const ready = img => img.complete && img.naturalWidth > 0;
  const plainClick = event => !event.defaultPrevented && event.button === 0 &&
    !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
  const isOwned = (state, route) => state?.prototype === stamp && state.route === route;

  // Continua nello stesso sistema di coordinate: ricava posizione dell'immagine
  // intera dietro il crop CSS, non ingrandisce un bitmap del ritaglio.
  function sourceGeometry() {
    if (!root.hasAttribute('data-motion') || !ready(source) || !ready(hero)) return null;
    const r = source.getBoundingClientRect();
    if (!r.width || !r.height || r.top >= innerHeight || r.bottom <= 0) return null;
    const crop = getComputedStyle(source.parentNode).clipPath;
    const points = [...crop.matchAll(/([\d.]+)%\s+([\d.]+)%/g)].map(([,x,y]) => [r.x+r.width*x/100, r.y+r.height*y/100]);
    if (points.length !== 4) return null;
    const scale = Math.max(r.width/source.naturalWidth, r.height/source.naturalHeight);
    const w = source.naturalWidth*scale, h = source.naturalHeight*scale;
    const [ox,oy] = getComputedStyle(source).objectPosition.split(' ').map(value => value.endsWith('%') ? parseFloat(value)/100 : NaN);
    if (![ox,oy].every(Number.isFinite)) return null;
    return {points, rect:[r.x+(r.width-w)*ox, r.y+(r.height-h)*oy, w, h]};
  }
  function expand(from) {
    if (!from) return;
    const r = hero.getBoundingClientRect();
    if (!r.width || !r.height || r.top >= innerHeight) return;
    const end = [[r.left,r.top],[r.right,r.top],[r.right,r.bottom],[r.left,r.bottom]];
    const layer = document.createElement('div');
    layer.dataset.raccordo = '';
    layer.setAttribute('aria-hidden', 'true');
    const still = new Image();
    still.src = source.currentSrc;
    still.alt = '';
    layer.append(still);
    document.body.append(layer);
    const animations = [];
    let watchdog;
    const close = () => {
      clearTimeout(watchdog);
      root.removeAttribute('data-raccordo-attivo');
      layer.remove();
      animations.forEach(anim => anim.cancel());
      stopFrame = () => {};
    };
    const clip = points => ({clipPath:`polygon(${points.map(([x,y]) => `${x}px ${y}px`).join(',')})`});
    const rect = ([x,y,w,h]) => ({left:`${x}px`,top:`${y}px`,width:`${w}px`,height:`${h}px`});
    try {
      stopFrame = close;
      const opts = {duration:280,easing:'cubic-bezier(.22,.61,.36,1)',fill:'both'};
      animations.push(layer.animate([clip(from.points),clip(end)],opts));
      animations.push(still.animate([rect(from.rect),rect([r.x,r.y,r.width,r.height])],opts));
      root.dataset.raccordoAttivo = '';
      watchdog = setTimeout(close, 380);
      Promise.all(animations.map(animation => animation.finished)).then(close, () => {if (layer.isConnected) close();});
    } catch { close(); }
  }
  function open(event) {
    if (!plainClick(event)) return;
    const y = window.scrollY;
    try {
      history.replaceState({prototype:stamp,route:'home',y}, '', location.href);
      history.pushState({prototype:stamp,route:'case'}, '', opener.href);
    } catch { return; } // href e :target restano utilizzabili.
    event.preventDefault();
    stopIntro();
    const from = sourceGeometry();
    show('case');
    focusAt(heading, 0);
    expand(from);
  }
  function focusAnchor(element) {
    element.focus({preventScroll:true});
    element.scrollIntoView({block:'start'});
  }
  function explicitBack(event) {
    if (!plainClick(event)) return;
    if (isOwned(history.state, 'case')) {
      event.preventDefault();
      if (leaving) return;
      leaving = true;
      stopFrame();
      history.back();
    } else {
      // Ingresso diretto: non mandare l'utente a una pagina estranea.
      try { history.pushState(null, '', back.href); } catch { return; }
      event.preventDefault();
      stopFrame();
      show('home');
      focusAnchor(opener);
    }
  }
  function sync() {
    leaving = false;
    if (onCase()) {
      stopIntro();
      show('case');
      focusAt(heading, 0);
    } else if (view === 'case') {
      stopFrame();
      show('home');
      if (isOwned(history.state, 'home') && Number.isFinite(history.state.y)) {
        focusAt(opener, history.state.y);
      } else if (location.hash === '#lavori') {
        focusAnchor(document.getElementById('titolo-lavori'));
      } else {
        focusAnchor(opener);
      }
    } else {
      viewportSettled = location.href;
    }
  }

  // Se History non è utilizzabile (alcune preview sandbox), resta la rotta a frammenti CSS.
  try { history.replaceState(history.state, '', location.href); } catch { return; }
  try { history.scrollRestoration = 'manual'; } catch { /* opzionale */ }
  updateMotion();
  show(onCase() ? 'case' : 'home');
  if (view === 'home' && root.hasAttribute('data-motion')) {
    // Prima del paint: mount staccato, reinserimento sincrono, nessuna attesa di decode.
    const parent = fascia.parentNode;
    const after = fascia.nextSibling;
    fascia.remove();
    stopIntro = window.HomeABande.mount(fascia);
    parent.insertBefore(fascia, after);
  }
  opener.addEventListener('click', open);
  back.addEventListener('click', explicitBack);
  nav.addEventListener('click', event => {
    if (view !== 'case' || !plainClick(event)) return;
    try { history.pushState(null, '', nav.href); } catch { return; }
    event.preventDefault();
    sync();
  });
  window.addEventListener('popstate', sync);
  window.addEventListener('hashchange', () => { if (location.href !== viewportSettled) sync(); });
  window.addEventListener('resize', () => stopFrame());
  window.addEventListener('pagehide', () => stopFrame());
  media?.addEventListener?.('change', updateMotion);
})();
