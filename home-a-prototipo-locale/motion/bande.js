/* Classico o defer; nessuna inizializzazione automatica. */
(() => {
  const active = new WeakSet();
  const claimed = new Set();
  const noop = () => {};
  const duration = 340;
  const ys = [0, 17, 33, 54, 69, 84, 100];
  const stops = [
    [0,    [24, 35, 44, 32, 38, 23], 'cubic-bezier(.25,.55,.44,1)'],
    [.32,  [56, 64, 75, 58, 68, 51], 'cubic-bezier(.29,.23,.55,1)'],
    [.70,  [85, 91, 96, 86, 93, 82], 'cubic-bezier(.2,.52,.45,1)'],
    [1,    [100,100,100,100,100,100], 'linear'],
  ];
  // Sei rettangoli chiusi; il raccordo sul bordo viene ripercorso al contrario.
  const polygon = widths => {
    const coords = [];
    for (let i = 0; i < widths.length; i++) {
      const a = ys[i], b = ys[i + 1];
      const [l, r] = i % 2 ? [100 - widths[i], 100] : [0, widths[i]];
      coords.push([0,a], [l,a], [r,a], [r,b], [l,b], [l,a], [0,a]);
    }
    coords.push([0,0]);
    return `polygon(evenodd, ${coords.map(([x,y]) => `${x}% ${y}%`).join(',')})`;
  };
  const frames = stops.map(([offset, widths, easing]) => ({offset, clipPath: polygon(widths), easing}));

  function mount(root, {key = 'home-a:fascia:v1'} = {}) {
    if (!root || active.has(root) || claimed.has(key)) return noop;
    const imgs = [...root.querySelectorAll('img[data-bande-visual]')];
    if (!imgs.length) return noop;
    const storeKey = `marta:bande:${key}`;
    let store;
    const claim = () => {
      if (claimed.has(key)) return false;
      try {
        if (store.getItem(storeKey)) return false;
        store.setItem(storeKey, '1');
        claimed.add(key);
        return true;
      } catch { return false; } // Persistenza non garantita: statico, non replay.
    };
    try {
      store = window.sessionStorage;
      if (store.getItem(storeKey)) return noop;
    } catch { return noop; }
    if (!window.matchMedia || !window.IntersectionObserver || !imgs[0].animate ||
        !window.CSS?.supports('clip-path', frames[0].clipPath)) return noop;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches || document.hidden) { claim(); return noop; }

    // Non ritagliare retroattivamente un'immagine già potenzialmente dipinta.
    // Per above the fold: montare il frammento DOM prima dell'inserimento.
    if (root.isConnected) {
      const r = root.getBoundingClientRect();
      if ((!r.width || !r.height) ||
          (r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth)) {
        claim();
        return noop;
      }
    }

    const animations = [];
    let observer, timer, closed = false;
    const stop = () => {
      if (closed) return;
      closed = true;
      observer?.disconnect();
      clearTimeout(timer);
      reduced.removeEventListener?.('change', onReduced);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', stop);
      animations.forEach(a => a.cancel());
      active.delete(root);
    };
    const onReduced = () => { if (reduced.matches) { claim(); stop(); } };
    const onVisibility = () => { if (document.hidden) stop(); };
    try {
      if (!reduced.addEventListener) return noop;
      for (const img of imgs) {
        const a = img.animate(frames, {duration, fill: 'backwards'});
        animations.push(a);
        a.pause();
        a.currentTime = 0;
      }
      observer = new IntersectionObserver(entries => {
        if (closed || !entries.some(e => e.isIntersecting)) return;
        observer.disconnect();
        if (!claim() || reduced.matches || document.hidden ||
            !imgs.every(img => img.complete && img.naturalWidth > 0)) { stop(); return; }
        timer = setTimeout(stop, duration + 120); // fail-open se il motore si arresta
        try {
          animations.forEach(a => a.play());
          Promise.all(animations.map(a => a.finished)).then(stop, stop);
        } catch { stop(); }
      }, {threshold: 0});
      observer.observe(root);
      reduced.addEventListener('change', onReduced);
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', stop);
      active.add(root);
      return stop;
    } catch { stop(); return noop; }
  }
  window.HomeABande = {mount};
})();
