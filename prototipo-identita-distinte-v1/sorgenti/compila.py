"""Compila ../index.html da index.sorgente.html: font e immagini incorporati, video in ../opere/.

Uso: python3 -I sorgenti/compila.py   (richiede Pillow e fontTools)
"""
import base64
import hashlib
import html
import io
import re
import sys
from pathlib import Path

from PIL import Image
from fontTools import subset
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from lezioni import LEZIONI  # noqa: E402

OUT = HERE.parent / 'index.html'
OPERE = HERE.parent / 'opere'
H = Path.home()
FONTS = H / 'Library/Fonts'
SV = H / 'AI/PROGETTI/_in-corso/lavoro/sito-vetrina'
LOGO_AM = SV / '01_materiali/loghi/artificialmarvin-logo.jpg'
LOGO_CC = H / 'AI/PROGETTI/_in-corso/canali/coding-canvas/02_assets/brand/logo_v2.png'
OFL = SV / '04_render/home-a-prototipo-locale/poppins-ofl.txt'

# Latino di base e Latin-1, punteggiatura tipografica, frecce e segni usati nelle pagine.
UNICODES = list(range(0x20, 0x7F)) + list(range(0xA0, 0x100)) + [
    0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x2190, 0x2192, 0x2197, 0x2212, 0x25A0, 0x25B6, 0x2022, 0x00D7, 0x03C3, 0x03C1, 0x03B2]


def data(mime, content):
    return f'data:{mime};base64,' + base64.b64encode(content).decode('ascii')


def font_face(family, path, weight, ps_name):
    font = TTFont(path)
    assert font['name'].getDebugName(6) == ps_name, (path, font['name'].getDebugName(6))
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['kern', 'liga', 'calt']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=UNICODES)
    sub.subset(font)
    out = io.BytesIO()
    font.flavor = 'woff2'
    font.save(out)
    return (f'@font-face {{ font-family:"{family}"; src:url({data("font/woff2", out.getvalue())}) format("woff2"); '
            f'font-weight:{weight}; font-display:swap; }}')


def font_faces():
    lic = OFL.read_text(encoding='utf-8')
    faces = [font_face('Poppins', FONTS / f'Poppins-{n}.ttf', w, f'Poppins-{n}')
             for n, w in [('Regular', 400), ('Medium', 500), ('SemiBold', 600), ('Bold', 700), ('ExtraBold', 800)]]
    faces += [font_face('JetBrains Mono', FONTS / f'JetBrainsMonoNerdFontMono-{n}.ttf', w, f'JetBrainsMonoNFM-{n}')
              for n, w in [('Regular', 400), ('Bold', 700)]]
    head = ('/* Poppins: SIL Open Font License 1.1 (testo sotto). JetBrains Mono (build Nerd Font Mono, '
            'sottoinsieme latino): SIL Open Font License 1.1, Copyright 2020 The JetBrains Mono Project Authors. */\n')
    return head + '/*\n' + lic.replace('*/', '* /') + '*/\n' + '\n'.join(faces)


def picture(path, size, fmt='WEBP', crop=None, quality=82):
    with Image.open(path) as im:
        im = im.convert('RGBA' if fmt == 'PNG' else 'RGB')
        if crop:
            im = im.crop(crop)
        im = im.resize(size, Image.Resampling.LANCZOS)
        out = io.BytesIO()
        im.save(out, format=fmt, quality=quality, method=6) if fmt == 'WEBP' else im.save(out, format=fmt, optimize=True)
        return data('image/webp' if fmt == 'WEBP' else 'image/png', out.getvalue())


def poster(slug, t):
    """Fotogramma reale dal file dell'opera (ffmpeg), ridotto a 540 px di larghezza."""
    import subprocess
    png = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(t), '-i', str(OPERE / f'{slug}.mp4'), '-frames:v', '1',
                          '-vf', 'scale=540:-2', '-f', 'image2pipe', '-vcodec', 'png', '-'],
                         check=True, capture_output=True).stdout
    with Image.open(io.BytesIO(png)) as im:
        out = io.BytesIO()
        im.convert('RGB').save(out, format='WEBP', quality=78, method=6)
        return data('image/webp', out.getvalue()), im.size


def csp(text):
    return "'sha256-" + base64.b64encode(hashlib.sha256(text.encode('utf-8')).digest()).decode('ascii') + "'"


def typo(s):
    return s.replace("'", '’')


MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']


def data_it(iso):
    y, m, d = map(int, iso.split('-'))
    return f'{d} {MESI[m - 1]} {y}'


def date_en(iso):
    y, m, d = map(int, iso.split('-'))
    return f'{d} {MONTHS[m - 1]} {y}'


def code_html(src):
    """Escape del codice e commenti // in grigio (solo fuori dalle stringhe, che qui non contengono //)."""
    out = []
    for line in src.rstrip('\n').split('\n'):
        esc = html.escape(line, quote=False)
        m = re.search(r'//.*$', esc)
        if m and "'" not in esc[:m.start()].replace("\\'", '')[-1:]:
            esc = esc[:m.start()] + '<span class="c">' + m.group(0) + '</span>'
        out.append(esc)
    return '\n'.join(out)


# ------------------------------------------------------------------ Coding Canvas
def cc_header(logo):
    return (f'<header class="top"><div class="wrap"><a class="brand" href="#coding"><img src="{logo}" width="34" height="34" alt="">Coding Canvas</a>'
            '<nav class="topnav" aria-label="Coding Canvas"><a href="#video">Video</a><a href="#raggio">Percorso guidato</a><a href="#esercizi">Esercizi</a></nav></div></header>')


def cc_cards():
    rows = []
    for i, l in enumerate(LEZIONI, 1):
        rows.append(
            f'            <li><a id="card-{l["slug"]}" href="#v-{l["slug"]}"><span class="thumb" aria-hidden="true"><span class="n">{i:02d}</span>'
            f'<span class="t">{html.escape(l["tema"])}</span><span class="d">{l["durata"]} s · short</span></span>'
            f'<span class="card-body"><span class="card-title">{typo(html.escape(l["titolo"]))}</span>'
            f'<span class="card-meta">{data_it(l["data"])} · {l["durata"]} s</span></span></a></li>')
    return '\n'.join(rows)


# Percorso 02, ordine didattico 1→22 (scheda t_201a00ab): ID YouTube, titolo e durata in secondi come da
# elenco di Sidney; lingua del titolo per lo screen reader; data di uscita già presente nella versione precedente.
SERIE = [
    ('NXQaHnjsXi0', 'benvenuti a Coding Basics - programmazione con P5js', 61, 'it', '2023-06-15'),
    ('Betto3qXHMw', 'Coding Basics! Programming from scratch with p5.js', 487, 'en', '2023-06-15'),
    ('WKIKSPs73gU', 'Drawing with SHAPES - P5js tutorial', 538, 'en', '2023-06-15'),
    ('tNACXgC6hxA', 'Finalmente Colori - P5js tutorial', 610, 'it', '2023-06-17'),
    ('OdrM3caAxXw', 'Handling Errors, Console, and Comments - P5js Tutorial', 591, 'en', '2023-06-21'),
    ('9Icw051s68I', 'VARIABLES and INCREMENT OPERATORS in Javascript - P5js Tutorial', 974, 'en', '2023-06-30'),
    ('x2ZXMumUyw8', 'La Funzione random() - P5js tutorial', 698, 'it', '2023-07-07'),
    ('4IQ1046KyzI', 'Funzione map() - P5js tutorial', 360, 'it', '2023-07-14'),
    ('4YYLZUShv38', 'Creare nuovi livelli con createGraphics - p5js tutorial', 497, 'it', '2023-07-21'),
    ('Fcrnv5hZs3g', 'Operatori Condizionali - P5js tutorial', 654, 'it', '2023-07-29'),
    ('LrHAo7TbDVE', 'Else, Else if, AND, OR e NOT - p5js Tutorial', 555, 'it', '2024-04-19'),
    ('nDPu_p94bQo', 'Approfondiamo le variabili - p5js tutorial', 783, 'it', '2024-04-24'),
    ('yn97Sdg1-i8', 'WHILE and FOR loops - p5js tutorial', 563, 'en', '2024-05-03'),
    ('-whWiUDtWfo', 'NESTED LOOPS - p5js tutorial', 491, 'en', '2024-05-14'),
    ('DJZL5ZiVikc', 'FUNZIONI - Javascript tutorial con p5js', 663, 'it', '2024-05-28'),
    ('ohGjLxobGzY', 'CLASSI e OGGETTI: cosa sono e a cosa servono - p5js tutorial', 1081, 'it', '2025-05-24'),
    ('FaLoLXfSEgo', "Arrays in JavaScript: What They Are and What They're Used For - p5js tutorial", 1150, 'en', '2025-11-26'),
    ('3sr_JTcRt_E', 'Solving the Advent of Code Puzzle - Day 1', 2414, 'en', '2025-12-11'),
    ('6LfAfkVwTyo', "Let's solve the second puzzle of Advent of Code! AoC Day 2", 2375, 'en', '2025-12-17'),
    ('w3DPe9uRZg8', 'PROMESSE in #javascript - p5js #tutorial', 722, 'it', '2025-12-16'),
    ('zmyxbcNk5LY', 'Image Classification with AI - p5js and ml5 javascript tutorial', 1225, 'en', '2025-12-21'),
    ('-NFMywh3aYQ', "POSE DETECTION con l'AI - p5js ml5 tutorial", 949, 'it', '2026-01-21'),
]
assert len(SERIE) == 22 and len({s[0] for s in SERIE}) == 22
assert all(re.fullmatch(r'[A-Za-z0-9_-]{11}', s[0]) for s in SERIE)


def mmss(sec):
    return f'{sec // 60}:{sec % 60:02d}'


def cc_series():
    """Ogni puntata: titolo che apre il video su YouTube; «Guarda qui» (solo con JS) carica il lettore dopo il clic."""
    rows = []
    for i, (vid, t, sec, lang, d) in enumerate(SERIE, 1):
        titolo = typo(html.escape(t))
        lang_attr = ' lang="en"' if lang == 'en' else ''
        rows.append(
            f'            <li id="ep-{i:02d}"><span class="num">{i:02d}</span>'
            f'<span><a class="ep-link" href="https://www.youtube.com/watch?v={vid}" rel="noopener"{lang_attr}>{titolo}</a>'
            f'<br><span class="card-meta">{data_it(d)}</span></span>'
            f'<span class="dur"><time datetime="PT{sec // 60}M{sec % 60}S">{mmss(sec)}</time></span>'
            f'<button type="button" class="play ep-play" data-yt="{vid}" data-frame="ep-{i:02d}-lettore" data-titolo="{titolo} (YouTube)" '
            f'aria-controls="ep-{i:02d}-lettore" aria-expanded="false" hidden>▶ Guarda qui</button>'
            f'<div class="player-frame wide" id="ep-{i:02d}-lettore" hidden></div></li>')
    return '\n'.join(rows)


def cc_lessons(header):
    pages = []
    n = len(LEZIONI)
    for i, l in enumerate(LEZIONI):
        s = l['slug']
        code = (HERE / 'sketch' / f'{s}.js').read_text(encoding='utf-8')
        prev_l, next_l = LEZIONI[i - 1] if i else None, LEZIONI[i + 1] if i + 1 < n else None
        idea = '\n'.join(f'          <p>{typo(p)}</p>' for p in l['idea'])
        passi = '\n'.join(f'            <li>{typo(p)}</li>' for p in l['passi'])
        fix = (f'\n          <div class="fix"><p class="meta">Precisazione sul video</p><p>{typo(l["precisazione"])}</p></div>'
               if l['precisazione'] else '')
        pager = ''.join([
            f'<a href="#v-{prev_l["slug"]}">← {html.escape(prev_l["tema"])}</a>' if prev_l else '<span></span>',
            f'<a href="#v-{next_l["slug"]}">{html.escape(next_l["tema"])} →</a>' if next_l else '<a href="#video">Tutti i video →</a>',
        ])
        titolo = typo(html.escape(l['titolo']))
        pages.append(f'''  <section class="page canvas lesson" id="v-{s}" aria-labelledby="h-v-{s}" data-title="{html.escape(l["tema"])} · Coding Canvas">
    {header}
    <div class="wrap">
      <div class="back"><a class="hit" href="#video">← Tutti i video</a></div>
      <div class="block">
        <p class="meta kicker">Cos’è? · {i + 1:02d} di {n} · {l["durata"]} s · {data_it(l["data"])}</p>
        <h1 id="h-v-{s}" tabindex="-1">{titolo}</h1>
        <div class="lesson-grid">
          <div class="player">
            <div class="player-frame">
              <span class="meta accent">[{i + 1:02d}] short</span>
              <span class="t">{html.escape(l["tema"])}</span>
              <button type="button" class="play" data-yt="{l["id"]}" data-titolo="{titolo} (YouTube)" hidden>▶ Guarda qui</button>
            </div>
            <p>Il video si carica da YouTube solo dopo «Guarda qui»: premendolo, Google riceve dati sulla tua visita. Oppure <a href="https://www.youtube.com/shorts/{l["id"]}" rel="noopener">apri il video su YouTube</a>.</p>
          </div>
          <article class="post" aria-label="Lezione scritta">
          <h2>La lezione</h2>
{idea}
          <h2>Come funziona</h2>
          <ol>
{passi}
          </ol>{fix}
          <div class="code-head"><h2>Il codice</h2><button type="button" class="copy" data-copia="codice-{s}" data-stato="stato-{s}" hidden>Copia il codice</button></div>
          <pre class="code" tabindex="0" aria-label="Codice p5.js: {html.escape(l["tema"])}"><code id="codice-{s}">{code_html(code)}</code></pre>
          <p class="code-note">Sketch p5.js minimo, scritto per questa pagina: non è il codice mostrato nel video. Incollalo nell’editor di p5.js e premi Play. <span id="stato-{s}" role="status"></span></p>
          <h2>Prova tu</h2>
          <p>{typo(l["prova"])}</p>
          </article>
        </div>
        <nav class="pager" aria-label="Altri video del percorso">{pager}</nav>
      </div>
    </div>
  </section>''')
    return '\n'.join(pages)


# ------------------------------------------------------------------ Art Marvin
OPERE_AM = [
    # slug, titolo pubblicato, data IG, permalink, tecnica dalla didascalia, secondo del poster
    ('hybrid-space', 'Hybrid Space', '2025-05-14', 'https://www.instagram.com/reel/DJpJEnttMOt/', 'TouchDesigner · sound design', 1.5),
    ('whirl', 'Whirl', '2025-05-27', 'https://www.instagram.com/reel/DKKu8Sgt0hv/', 'TouchDesigner · sound design', 1.5),
    ('swirl-02', 'Swirl 02', '2025-05-30', 'https://www.instagram.com/reel/DKSQ7IhttGq/', 'TouchDesigner · sound design', 1.5),
    ('eyeception-05', 'Eyeception 05', '2025-06-17', 'https://www.instagram.com/reel/DLAm0SzNwFB/', 'generative · sound design', 4.5),
    ('crawling-stones', 'crawling stones', '2025-06-21', 'https://www.instagram.com/reel/DLKyUimt20s/', 'Blender · geometry nodes', 1.5),
]
CAPTIONS = {
    'hybrid-space': 'Hybrid Space #generative #touchdesigner #sounddesign …',
    'whirl': 'Whirl #generative #touchdesigner #sounddesign …',
    'swirl-02': 'Swirl 02 #generative #touchdesigner #sounddesign …',
    'eyeception-05': 'Eyeception 05 #generative #sounddesign #digitalart …',
    'crawling-stones': 'crawling stones · Artwork made in #Blender using #geometrynodes …',
}


def probe(slug):
    import json
    import subprocess
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
                        '-show_entries', 'format=duration', '-of', 'json', str(OPERE / f'{slug}.mp4')],
                       check=True, capture_output=True, text=True)
    j = json.loads(r.stdout)
    return j['streams'][0]['width'], j['streams'][0]['height'], float(j['format']['duration'])


def am_header(logo):
    return (f'<header class="top"><div class="wrap"><a class="am-brand" href="#galleria"><img src="{logo}" width="44" height="44" alt="">artmarvin</a>'
            '<nav class="am-nav" aria-label="artmarvin"><a href="#works">works</a><span class="sep" aria-hidden="true">/</span>'
            '<a href="#sandbox">sandbox</a><span class="sep" aria-hidden="true">/</span><a href="#about">about</a>'
            '<button type="button" class="bg-toggle" aria-pressed="true" hidden>background</button></nav></div></header>')


def art_marvin(header):
    reels, index, pages = [], [], []
    k = len(OPERE_AM)
    for i, (slug, title, day, permalink, tech, t) in enumerate(OPERE_AM):
        w, h, dur = probe(slug)
        src_poster, _ = poster(slug, t)
        nxt = OPERE_AM[(i + 1) % k]
        reels.append(
            f'        <li><a id="reel-{slug}" href="#opera-{slug}"><span class="reel-frame"><video muted loop playsinline preload="none" '
            f'poster="{src_poster}" src="opere/{slug}.mp4" width="{w}" height="{h}" aria-hidden="true" tabindex="-1"></video></span>'
            f'<span class="reel-cap"><b>{html.escape(title)}</b><span>{tech.split(" · ")[0]}</span></span></a></li>')
        index.append(f'        <li><span>{day[:4]}</span><a href="#opera-{slug}">{html.escape(title)}</a><span>{tech}</span></li>')
        pages.append(f'''  <section class="page art" id="opera-{slug}" lang="en" aria-labelledby="h-opera-{slug}" data-title="{html.escape(title)} · artmarvin">
    {header}
    <div class="wrap">
      <a class="hit back" href="#galleria">← all works</a>
      <div class="detail-head"><p class="meta kicker">Reel · {day[:4]} · {dur:.1f} s</p><h1 id="h-opera-{slug}" tabindex="-1">{html.escape(title)}</h1></div>
      <div class="detail-grid">
        <figure><video class="opera-video" controls playsinline preload="none" poster="{src_poster}" src="opere/{slug}.mp4" width="{w}" height="{h}" aria-label="{html.escape(title)}, video with sound"></video>
          <figcaption>Original file, {w} × {h} px, with sound. Nothing plays until you press play.</figcaption></figure>
        <div>
          <dl class="facts"><dt>Published</dt><dd>{date_en(day)}, Instagram</dd><dt>Made with</dt><dd>{tech}</dd><dt>Format</dt><dd>Loop, {dur:.1f} s, {"vertical" if h > w else "near square"}</dd></dl>
          <p><a href="{permalink}" rel="noopener">View the reel on Instagram <svg width="14" height="14" aria-hidden="true"><use href="#freccia-su"/></svg></a></p>
          <details><summary>Info</summary><p>Instagram caption: “{html.escape(CAPTIONS[slug])}”</p></details>
        </div>
      </div>
      <div class="return-foot"><a class="hit back" href="#galleria">← all works</a><a class="hit" href="#opera-{nxt[0]}">next: {html.escape(nxt[1])} →</a></div>
    </div>
  </section>''')
    return '\n'.join(reels), '\n'.join(index), '\n'.join(pages)


def main():
    src = (HERE / 'index.sorgente.html').read_text(encoding='utf-8')
    logo_cc = picture(LOGO_CC, (68, 68), fmt='PNG')
    logo_am = picture(LOGO_AM, (88, 88))
    cc_h = cc_header(logo_cc)
    am_h = am_header(logo_am)
    reels, index, am_pages = art_marvin(am_h)
    repl = {
        'FONT_FACES': font_faces(),
        'CC_HEADER': cc_h,
        'CC_CARDS': cc_cards(),
        'CC_SERIES': cc_series(),
        'CC_LESSONS': cc_lessons(cc_h),
        'AM_HEADER': am_h,
        'AM_REELS': reels,
        'AM_INDEX': index,
        'AM_PAGES': am_pages,
        'LOGO_AM_BIG': picture(LOGO_AM, (240, 240)),
    }
    for key, value in repl.items():
        assert f'@@{key}@@' in src, key
        src = src.replace(f'@@{key}@@', value)
    style = src.split('<style>', 1)[1].split('</style>', 1)[0]
    scripts = [c.split('</script>', 1)[0] for c in src.split('<script>')[1:]]
    assert len(scripts) == 1 and '\r' not in src
    src = src.replace('@@STYLE_HASH@@', csp(style)).replace('@@SCRIPT_HASHES@@', ' '.join(map(csp, scripts)))
    assert '@@' not in src
    ids = re.findall(r'\sid="([^"]+)"', src)
    dup = {i for i in ids if ids.count(i) > 1}
    assert not dup, dup
    OUT.write_text(src, encoding='utf-8')
    print(f'{OUT.name}: {OUT.stat().st_size} byte, {len(ids)} id unici')


if __name__ == '__main__':
    main()
