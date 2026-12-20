"""Produce un solo HTML, senza rete e senza intermedi fuori dalla consegna."""
import base64
import hashlib
import io
from pathlib import Path

from PIL import Image, ImageCms, ImageOps
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
ORIGINALS = HERE.parent / 'home-direzione-statica/a-poppins-portfolio/.lavorazione'


def data(mime, content):
    return 'data:' + mime + ';base64,' + base64.b64encode(content).decode('ascii')


def face(name, weight):
    path = Path.home() / 'Library/Fonts' / f'Poppins-{name}.ttf'
    with TTFont(path) as font:
        assert font['name'].getDebugName(6) == f'Poppins-{name}'
        assert font['OS/2'].usWeightClass == weight
        font.flavor = 'woff2'
        out = io.BytesIO()
        font.save(out)
    return f'@font-face {{ font-family:Poppins; src:url({data("font/woff2",out.getvalue())}) format("woff2"); font-weight:{weight}; font-display:swap; }}'


def picture(name, *, crop=None, size=None, lossless=False):
    with Image.open(ORIGINALS / name) as original:
        img = ImageOps.exif_transpose(original)
        profile = img.info.get('icc_profile')
        if profile:
            img = ImageCms.profileToProfile(img, ImageCms.ImageCmsProfile(io.BytesIO(profile)), ImageCms.createProfile('sRGB'), outputMode='RGB')
        else:
            img = img.convert('RGB')
        if crop:
            img = img.crop(crop)
        if size:
            img = img.resize(size,Image.Resampling.LANCZOS)
        out = io.BytesIO()
        img.save(out, format='WEBP', lossless=lossless, method=6, quality=91)
        return data('image/webp', out.getvalue())


def csp(inline):
    return "'sha256-" + base64.b64encode(hashlib.sha256(inline.encode('utf-8')).digest()).decode('ascii') + "'"


def main():
    html = (HERE / 'home.sorgente.html').read_text(encoding='utf-8')
    for key, value in {
        'FONT_FACES':'/*\n'+(HERE/'poppins-ofl.txt').read_text(encoding='utf-8')+'*/\n'+'\n'.join(
            face(name, weight) for name, weight in [('Regular',400),('Medium',500),('SemiBold',600),('Bold',700)]
        ),
        'BNB':picture('B&B interior 02.jpg'),
        'LOKHEN':picture('lokhen_ad.png',size=(1080,1440)),
        'COLORSPACES':picture('colorspaces-frame372.png',lossless=True),
        'MAGGICO':picture('maggico-page5.png',crop=(1530,391,2019,936),lossless=True),
        'BANDE_CSS':(HERE/'motion/bande.css').read_text(encoding='utf-8'),
        'BANDE_JS':(HERE/'motion/bande.js').read_text(encoding='utf-8'),
        'APP_JS':(HERE/'navigazione.js').read_text(encoding='utf-8'),
    }.items():
        html = html.replace(f'@@{key}@@',value)
    style = html.split('<style>',1)[1].split('</style>',1)[0]
    scripts = [chunk.split('</script>',1)[0] for chunk in html.split('<script>')[1:]]
    assert len(scripts)==2 and '\r' not in html
    html = html.replace('@@STYLE_HASH@@',csp(style)).replace('@@SCRIPT_HASHES@@',' '.join(map(csp,scripts)))
    assert '@@' not in html
    out = HERE / 'index.html'
    out.write_text(html,encoding='utf-8')
    print(f'{out.name} {out.stat().st_size} byte')


if __name__ == '__main__':
    main()
