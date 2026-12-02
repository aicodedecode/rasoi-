#!/usr/bin/env python3
"""Fetch the recipe photos from Wikimedia Commons and write tools/photos.json + assets/photos/.

    python3 tools/fetch_photos.py                 # refresh metadata for every pick, download missing photos
    python3 tools/fetch_photos.py --force         # re-download and re-encode every photo
    python3 tools/fetch_photos.py --check         # offline: verify photos.json against assets/photos (used by tests)

The picks live in tools/photos.json under "photos" (slug -> {"file": "File:…", optional "focus_y": 0..1}).
Each pick is a real photo of that dish, chosen by hand from Commons; recipes with no good free photo are listed
under "fallback" with the reason, and keep their generated SVG plate.

For every pick the script asks the Commons API (imageinfo + extmetadata) for the author, licence and source page,
refuses anything that is not CC0, public domain, CC BY or CC BY-SA, downloads a 1600px rendition (never hotlinked
at runtime), centre-crops it to 4:3 and writes <slug>-800.webp, <slug>-400.webp and <slug>-og.jpg (800x600, for
link previews that do not take WebP), each kept under ~80 KB.
"""
import hashlib, html, io, json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHOTOS_JSON = os.path.join(ROOT, 'tools', 'photos.json')
OUT = os.path.join(ROOT, 'assets', 'photos')
UA = 'RasoiPhotoBuild/1.0 (https://github.com/aicodedecode/rasoi-; upsccsein10min@gmail.com)'
API = 'https://commons.wikimedia.org/w/api.php'
SIZES = [(800, 600), (400, 300)]
MAX_BYTES = 80 * 1024

# Licences whose terms allow reuse here (attribution is shown per photo and on /credits/).
FREE = re.compile(r'^(cc0( 1\.0)?|public domain|pd[- ].*|cc by( [0-9.]+)?|cc by-sa( [0-9.]+)?( [a-z]+)?)$', re.I)


def allowed_license(short):
    """True for CC0, public domain, CC BY x.y and CC BY-SA x.y (any port); False for GFDL-only, NC, ND, fair use."""
    s = re.sub(r'\s+', ' ', (short or '').strip())
    if re.search(r'\b(nc|nd|non-?commercial|no ?deriv|fair use|gfdl)\b', s, re.I) and not s.lower().startswith('cc by'):
        return False
    if re.search(r'-nc|-nd', s, re.I):
        return False
    return bool(FREE.match(s))


def strip(s):
    s = re.sub(r'<[^>]+>', '', s or '')
    return html.unescape(re.sub(r'\s+', ' ', s)).strip()


def clean_author(s):
    s = strip(s)
    m = re.match(r'No machine-readable author provided\. (.+?) assumed', s)
    if m:
        s = m.group(1)
    s = re.sub(r'^(w:)?[a-z]{2,3}:User:', '', s)
    return s.strip() or 'Unknown author'


def first_href(s):
    m = re.search(r'href="([^"]+)"', s or '')
    if not m:
        return ''
    u = html.unescape(m.group(1))
    u = 'https:' + u if u.startswith('//') else u
    r = re.match(r'^(https://[a-z.]+)/w/index\.php\?title=([^&]+)&action=edit&redlink=1$', u)
    return f'{r.group(1)}/wiki/{r.group(2)}' if r else u


def get(url, binary=False):
    last = None
    for i in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            return data if binary else json.loads(data)
        except Exception as e:  # rate limit or a blip: back off and retry
            last = e
            time.sleep(3 * (i + 1))
    raise RuntimeError(f'{url}: {last}')


def commons_info(titles):
    out = {}
    for i in range(0, len(titles), 25):
        q = dict(action='query', format='json', formatversion='2', prop='imageinfo', iiprop='url|size|extmetadata|sha1|mime',
                 iiurlwidth='1600', titles='|'.join(titles[i:i + 25]))
        d = get(API + '?' + urllib.parse.urlencode(q))
        norm = {n['to']: n['from'] for n in d['query'].get('normalized', [])}
        for p in d['query']['pages']:
            if 'imageinfo' not in p:
                continue
            ii = p['imageinfo'][0]
            m = ii.get('extmetadata', {})
            v = lambda k: (m.get(k) or {}).get('value', '')
            out[norm.get(p['title'], p['title'])] = {
                'title': p['title'], 'page': ii['descriptionurl'], 'render': ii.get('thumburl') or ii['url'],
                'width': ii['width'], 'height': ii['height'], 'sha1': ii.get('sha1', ''), 'mime': ii.get('mime', ''),
                'author': clean_author(v('Artist')), 'author_url': first_href(v('Artist')),
                'license': strip(v('LicenseShortName')), 'license_url': v('LicenseUrl'),
                'restrictions': strip(v('Restrictions')), 'description': strip(v('ImageDescription'))[:240],
            }
    return out


def encode(img, w, h, focus_y, fmt):
    from PIL import Image
    src_w, src_h = img.size
    target = w / h
    if src_w / src_h > target:  # too wide: crop the sides
        cw, ch = int(round(src_h * target)), src_h
        x, y = (src_w - cw) // 2, 0
    else:  # too tall: crop top/bottom around focus_y
        cw, ch = src_w, int(round(src_w / target))
        x, y = 0, int(max(0, min(src_h - ch, focus_y * src_h - ch / 2)))
    crop = img.crop((x, y, x + cw, y + ch)).resize((w, h), Image.LANCZOS)
    from PIL import ImageFilter
    for blur in (0, 0.6, 1.0):  # very grainy photos: a whisper of blur before giving up on quality
        img2 = crop.filter(ImageFilter.GaussianBlur(blur)) if blur else crop
        for q in (75, 70, 65, 60, 55, 50, 45, 40, 35):
            buf = io.BytesIO()
            if fmt == 'webp':
                img2.save(buf, 'WEBP', quality=q, method=6)
            else:
                img2.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
            if buf.tell() <= MAX_BYTES:
                return buf.getvalue(), q
    return buf.getvalue(), q


def files_for(slug):
    return [f'{slug}-800.webp', f'{slug}-400.webp', f'{slug}-og.jpg']


def check(data):
    """Offline consistency check: every pick has its metadata, an allowed licence and its three files, each small."""
    errors = []
    slugs = {r['slug'] for r in json.load(open(os.path.join(ROOT, 'tools', 'recipes.json')))['recipes']}
    photos, fallback = data.get('photos', {}), data.get('fallback', {})
    for slug in slugs:
        if slug not in photos and slug not in fallback:
            errors.append(f'{slug}: neither a photo nor a listed fallback')
    for slug, p in photos.items():
        if slug not in slugs:
            errors.append(f'{slug}: no such recipe')
        for k in ('file', 'page', 'author', 'license', 'width', 'height'):
            if not p.get(k):
                errors.append(f'{slug}: missing {k}')
        if not allowed_license(p.get('license', '')):
            errors.append(f'{slug}: licence {p.get("license")!r} not allowed')
        if p.get('license', '').lower().startswith('cc') and not p.get('license_url'):
            errors.append(f'{slug}: CC licence without a licence URL')
        if not str(p.get('page', '')).startswith('https://commons.wikimedia.org/wiki/File:'):
            errors.append(f'{slug}: source page is not on Wikimedia Commons')
        for f in files_for(slug):
            fp = os.path.join(OUT, f)
            if not os.path.exists(fp):
                errors.append(f'{slug}: missing assets/photos/{f}')
            elif os.path.getsize(fp) > MAX_BYTES:
                errors.append(f'{slug}: {f} is {os.path.getsize(fp)} bytes (> {MAX_BYTES})')
    stray = [f for f in os.listdir(OUT) if not any(f in files_for(s) for s in photos)] if os.path.isdir(OUT) else []
    errors += [f'stray file assets/photos/{f}' for f in stray]
    return errors


def main(argv):
    data = json.load(open(PHOTOS_JSON))
    if '--check' in argv:
        errs = check(data)
        print('\n'.join(errs) if errs else f"photos.json ok: {len(data['photos'])} photos, {len(data.get('fallback', {}))} fallbacks")
        return 1 if errs else 0
    from PIL import Image, ImageOps
    force = '--force' in argv
    os.makedirs(OUT, exist_ok=True)
    photos = data['photos']
    meta = commons_info([p['file'] for p in photos.values()])
    bad = []
    for slug in sorted(photos):
        p = photos[slug]
        m = meta.get(p['file'])
        if not m:
            bad.append(f'{slug}: {p["file"]} not found on Commons')
            continue
        if not allowed_license(m['license']) or m['restrictions']:
            bad.append(f'{slug}: licence {m["license"]!r} {m["restrictions"]!r}')
            continue
        keep = {k: p[k] for k in ('file', 'focus_y', 'alt', 'author_override') if k in p}
        p.clear()
        p.update(keep)
        p.update({k: m[k] for k in ('page', 'author', 'author_url', 'license', 'license_url', 'width', 'height', 'sha1', 'description')})
        p['source'] = 'Wikimedia Commons'
        if p.get('author_override'):  # Commons' Artist field names the uploader, not the photographer
            p['author'] = p['author_override']
        targets = [os.path.join(OUT, f) for f in files_for(slug)]
        if not force and all(os.path.exists(t) for t in targets):
            continue
        raw = get(m['render'], binary=True)
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert('RGB')
        fy = float(p.get('focus_y', 0.5))
        (w8, h8), (w4, h4) = SIZES
        b800, q8 = encode(img, w8, h8, fy, 'webp')
        b400, q4 = encode(img, w4, h4, fy, 'webp')
        bog, qo = encode(img, w8, h8, fy, 'jpeg')
        for t, b in zip(targets, (b800, b400, bog)):
            open(t, 'wb').write(b)
        print(f'{slug}: {len(b800)//1024} KB (q{q8}) / {len(b400)//1024} KB (q{q4}) / og {len(bog)//1024} KB (q{qo})')
        time.sleep(0.3)
    if bad:
        print('\n'.join(bad), file=sys.stderr)
        return 1
    data['photos'] = dict(sorted(photos.items()))
    with open(PHOTOS_JSON, 'w') as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
        f.write('\n')
    errs = check(data)
    print('\n'.join(errs) if errs else f'ok: {len(photos)} photos, {len(data.get("fallback", {}))} fallbacks')
    return 1 if errs else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
