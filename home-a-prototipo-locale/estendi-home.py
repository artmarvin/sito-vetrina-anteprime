"""Estende index.html di Home A (19/12): logo, altri lavori dal portfolio, blog e newsletter.

index.html è la versione corrente (home.sorgente.html è fermo al 17/12 e non contiene le
correzioni dei percorsi), quindi le modifiche si applicano a index.html con sostituzioni
ancorate: ogni ancora deve comparire una sola volta. Rieseguire sul file già esteso fallisce
apposta. Poi si ricalcolano gli hash CSP di stile e script.

Uso: python3 -I estendi-home.py   (richiede Pillow)
"""
import base64
import hashlib
import io
import re
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
INDEX = HERE / 'index.html'
SV = HERE.parent.parent
LOGO = SV / '01_materiali/loghi/giovanninuzzi-logo.png'
PAGINE = SV.parent / 'cv-portfolio/_cache/pagine'
V1 = '../prototipo-identita-distinte-v1/index.html'

# Pagine del portfolio PDF (45 pp.) scelte con la mappa delle sezioni in
# cv-portfolio/03_lavoro/portfolio/crea-varianti.py; evitate le pagine di confine fra sezioni.
ALTRI = [
    (9, 'Copertine di libri', 'Grafica'),
    (11, 'T-shirt', 'Grafica'),
    (20, 'Animazioni di prodotto', 'Prodotto 3D'),
    (23, 'Motion graphics', 'Video e motion'),
    (26, 'Installazioni e videomapping', 'Video e spazio'),
    (29, 'Live visuals', 'Video e spazio'),
    (34, 'Stampa 3D, parametrico e gioielli', 'Prodotto 3D'),
    (38, 'Web', 'Sviluppo web'),
]
# Ultime lezioni pubblicate nell'area Coding Canvas (stesse date dei short).
POST = [
    ('lorenz-attractor', '7 luglio 2026', 'Cos’è l’attrattore di Lorenz?'),
    ('markov-chain', '30 giugno 2026', 'Cos’è una catena di Markov?'),
    ('frattale', '18 aprile 2026', 'Cos’è un frattale?'),
    ('erosion', '10 aprile 2026', 'Procedural terrain erosion'),
]


def data_uri(mime, raw):
    return f'data:{mime};base64,' + base64.b64encode(raw).decode('ascii')


def logo():
    with Image.open(LOGO) as im:
        im = im.convert('RGBA').crop((70, 70, 430, 430)).resize((96, 96), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        im.save(out, format='PNG', optimize=True)
        return data_uri('image/png', out.getvalue())


def pagina(n):
    with Image.open(PAGINE / f'p{n:02d}.jpg') as im:
        assert im.size == (2480, 1754), im.size
        im = im.convert('RGB').resize((800, 566), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        im.save(out, format='WEBP', quality=76, method=6)
        return data_uri('image/webp', out.getvalue())


CSS = '''
.brand { align-items:center; }
.brand img { width:2.1rem; height:2.1rem; flex:none; }
.more,.blog { margin-inline:var(--gutter); border-top:1px solid var(--ink); padding-block:1rem 2rem; }
.more-head { display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:.3rem 1rem; margin-bottom:1rem; }
:is(.more,.blog) h2 { margin:0; font-size:clamp(1rem,1.6vw,1.3rem); font-weight:500; }
:is(.more,.blog) h2:focus-visible { outline:2px solid var(--ink); outline-offset:3px; }
.more-head p,.blog-head p { margin:0; font-size:.875rem; }
.more-grid { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:1.4rem 1rem; }
.more-grid img { width:100%; height:auto; background:#000; }
.more-grid b { display:block; margin-top:.55rem; font-weight:600; line-height:1.3; }
.more-grid small { display:block; font-size:.75rem; margin-top:.15rem; }
.blog-head { display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:.3rem 1rem; margin-bottom:1rem; }
.blog-grid { display:grid; grid-template-columns:minmax(0,1.6fr) minmax(0,1fr); gap:1.5rem clamp(1rem,3vw,2.5rem); align-items:start; }
.posts { list-style:none; margin:0; padding:0; border-top:1px solid var(--ink); }
.posts li { border-bottom:1px solid var(--ink); }
.posts a { display:grid; grid-template-columns:8.5rem minmax(0,1fr); gap:.15rem 1rem; padding:.8rem 0; min-height:2.75rem; text-decoration:none; }
.posts a:hover .post-title { text-decoration:underline; }
.post-date,.post-area { font-size:.8rem; }
.post-title { font-weight:600; font-size:clamp(1rem,1.5vw,1.2rem); }
.post-area { grid-column:2; }
.blog-grid > p { margin:.8rem 0 0; font-size:.875rem; grid-column:1; }
.letter { border:1px solid var(--ink); padding:1rem 1.1rem 1.2rem; }
.letter h3 { margin:0 0 .6rem; font-size:1.13rem; font-weight:600; }
.letter ul { margin:0; padding:0; list-style:none; }
.letter li { padding:.55rem 0; border-top:1px solid var(--ink); }
.letter li b { display:block; font-weight:600; }
.letter p { margin:.8rem 0 0; font-size:.875rem; }
.letter .stato { display:inline-block; margin-top:.9rem; padding:.3rem .6rem; border:1px dashed var(--ink); font-size:.8rem; font-weight:500; }
@media (max-width:640px) {
  .more-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .blog-grid { grid-template-columns:1fr; }
  .posts a { grid-template-columns:1fr; }
  .post-area { grid-column:auto; }
}
'''


def blocchi():
    altri = '\n'.join(
        f'        <li><img src="{pagina(n)}" width="800" height="566" alt="Pagina {n} del portfolio di Giovanni Nuzzi, sezione {t}">'
        f'<b>{t}</b><small>{a} · portfolio, pagina {n}</small></li>' for n, t, a in ALTRI)
    post = '\n'.join(
        f'          <li><a href="{V1}#v-{slug}"><span class="post-date">{d}</span><span class="post-title">{t}</span>'
        f'<span class="post-area">Coding Canvas · lezione scritta con il codice</span></a></li>' for slug, d, t in POST)
    return f'''    <section class="more" aria-labelledby="altri-lavori">
      <div class="more-head"><h2 id="altri-lavori" tabindex="-1">Altri lavori</h2><p>Otto pagine dal portfolio completo, una per tipo di lavoro.</p></div>
      <ul class="more-grid">
{altri}
      </ul>
    </section>
    <section class="blog" aria-labelledby="blog">
      <div class="blog-head"><h2 id="blog" tabindex="-1">Blog e newsletter</h2><p>Gli articoli diventano anche la newsletter: un numero per ogni nuovo post.</p></div>
      <div class="blog-grid">
        <ol class="posts" aria-label="Ultimi articoli">
{post}
        </ol>
        <aside class="letter" aria-labelledby="titolo-newsletter">
          <h3 id="titolo-newsletter">Due newsletter, gratuite</h3>
          <ul>
            <li><b>Giovanni Nuzzi</b>Nuovi lavori e casi raccontati, passo per passo.</li>
            <li><b>Coding Canvas</b>Ogni settimana: creative coding, musica in codice, strumenti creativi.</li>
          </ul>
          <p>Nessun modulo in questa pagina. L’iscrizione aprirà su una pagina del servizio, con doppia conferma e informativa.</p>
          <span class="stato">Iscrizioni non ancora aperte</span>
        </aside>
        <p>Il blog principale partirà con i primi casi raccontati; intanto qui compaiono le lezioni di Coding Canvas.</p>
      </div>
    </section>
'''


def once(html, old, new):
    assert html.count(old) == 1, (html.count(old), old[:80])
    return html.replace(old, new)


def csp(text):
    return "'sha256-" + base64.b64encode(hashlib.sha256(text.encode('utf-8')).digest()).decode('ascii') + "'"


def main():
    html = INDEX.read_text(encoding='utf-8')
    if 'id="altri-lavori"' in html:
        sys.exit('index.html è già esteso: nessuna modifica.')
    html = once(html, '<div class="brand"><strong>GN.</strong><span>Portfolio</span></div>',
                f'<div class="brand"><img src="{logo()}" width="96" height="96" alt="Giovanni Nuzzi"><span>Portfolio</span></div>')
    html = once(html, '<a id="nav-lavoro" href="#lavori">Lavoro</a>',
                '<a id="nav-lavoro" href="#lavori">Lavoro</a><a id="nav-blog" href="#blog">Blog</a>')
    html = once(html, '    <div class="secondary">\n', blocchi() + '    <div class="secondary">\n')
    html = once(html, '@media (max-width:640px) {\n  .site-header', CSS.lstrip('\n') + '@media (max-width:640px) {\n  .site-header')
    # Rientro da Contatto o dalla scheda verso un'ancora della Home: #blog come #lavori.
    html = once(html, "      else if (location.hash === '#lavori') focusAnchor(document.getElementById('titolo-lavori'));\n      else focusAt(document.getElementById('firma'), 0);",
                "      else if (homeAnchor()) focusAnchor(homeAnchor());\n      else focusAt(document.getElementById('firma'), 0);")
    html = once(html, "      } else if (location.hash === '#lavori') {\n        focusAnchor(document.getElementById('titolo-lavori'));",
                "      } else if (homeAnchor()) {\n        focusAnchor(homeAnchor());")
    html = once(html, "  const page = () => ({'#colorspaces':'case', '#contatto':'contact'}[location.hash] || 'home');",
                "  const page = () => ({'#colorspaces':'case', '#contatto':'contact'}[location.hash] || 'home');\n"
                "  const homeAnchor = () => document.getElementById({'#lavori':'titolo-lavori', '#blog':'blog'}[location.hash] || '');")
    # Il link «Blog» dalla scheda o da Contatto si comporta come «Lavoro».
    html = once(html, "  nav.addEventListener('click', event => {\n    if (view === 'home' || !plainClick(event)) return;\n    try { history.pushState(null, '', nav.href); } catch { return; }\n    event.preventDefault();\n    sync();\n  });",
                "  for (const link of [nav, document.getElementById('nav-blog')]) link.addEventListener('click', event => {\n    if (view === 'home' || !plainClick(event)) return;\n    try { history.pushState(null, '', link.href); } catch { return; }\n    event.preventDefault();\n    sync();\n  });")
    style = html.split('<style>', 1)[1].split('</style>', 1)[0]
    scripts = [c.split('</script>', 1)[0] for c in html.split('<script>')[1:]]
    assert len(scripts) == 2
    html, n = re.subn(r"script-src [^;]+;", 'script-src ' + ' '.join(map(csp, scripts)) + ';', html)
    assert n == 1
    html, n = re.subn(r"style-src [^;]+;", 'style-src ' + csp(style) + ';', html)
    assert n == 1
    ids = re.findall(r'\sid="([^"]+)"', html)
    assert len(ids) == len(set(ids)), [i for i in ids if ids.count(i) > 1]
    INDEX.write_text(html, encoding='utf-8')
    print(f'{INDEX.name}: {INDEX.stat().st_size} byte')


if __name__ == '__main__':
    main()
