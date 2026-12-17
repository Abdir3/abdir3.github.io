"""Build the two staff-only locality indexes. Run from the repo root.

    python -m pip install pyproj shapely
    python server/build-places.py [--refresh]

Source downloads stay in .coco/places. Run manually when the source releases
change. Ship the two generated files together with assets/places-notice.txt.
"""
import argparse
import json
import math
from collections import defaultdict
from datetime import date
from pathlib import Path
import re
import sqlite3
import unicodedata
import urllib.request
import xml.etree.ElementTree as ET
from zipfile import ZipFile

import shapely
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.coco' / 'places'
ASSETS = ROOT / 'street-duo' / 'assets'
SWEDEN = 'https://geodata.scb.se/geoserver/stat/wfs?service=WFS&REQUEST=GetFeature&version=1.1.0&TYPENAMES=stat:'
NORWAY = 'https://nedlasting.geonorge.no/geonorge/'
SOURCES = {
    'NO.zip': 'https://download.geonames.org/export/dump/NO.zip',
    'SE.zip': 'https://download.geonames.org/export/dump/SE.zip',
    'SJ.txt': 'https://download.geonames.org/export/dump/SJ.zip',
    'kommuner.txt': 'https://ws.geonorge.no/kommuneinfo/v1/kommuner',
    'seno.txt': 'https://ws.geonorge.no/kommuneinfo/v1/fylker',
    'senew.txt': 'https://api.scb.se/OV0104/v1/doris/sv/ssd/START/BE/BE0101/BE0101A/BefolkningNy',
    'seUrb.txt': SWEDEN + 'Tatorter_2025&outputFormat=geopackage',
    'seHam.txt': SWEDEN + 'Smaorter_2025&outputFormat=geopackage',
    'noPlaces.txt': NORWAY + 'Basisdata/Stedsnavn/PostGIS/Basisdata_0000_Norge_25833_Stedsnavn_PostGIS.zip',
    'noUrb.txt': NORWAY + 'Befolkning/Tettsteder2026/GML/Befolkning_0000_Norge_25833_Tettsteder2026_GML.zip',
}
NO_WGS = Transformer.from_crs(25833, 4326, always_xy=True)
SE_WGS = Transformer.from_crs(3006, 4326, always_xy=True)


def download(refresh):
    CACHE.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        file = CACHE / name
        if refresh or not file.is_file():
            print('Fetching', name, flush=True)
            tmp = file.with_suffix('.part')
            request = urllib.request.Request(url, headers={'User-Agent': 'COCO locality index/1.0'})
            with urllib.request.urlopen(request, timeout=180) as response, tmp.open('wb') as out:
                while chunk := response.read(1024 * 1024):
                    out.write(chunk)
            tmp.replace(file)


def load(name):
    return json.loads((CACHE / name).read_text(encoding='utf-8-sig'))


def fold(name):
    name = name.lower().translate(str.maketrans({'ø': 'o', 'æ': 'ae', 'đ': 'd', 'ŋ': 'n'}))
    return ''.join(c for c in unicodedata.normalize('NFKD', name) if c.isalnum())


def distance(a, b):
    return 111.2 * math.hypot(a[0]-b[0], (a[1]-b[1]) * math.cos(math.radians(a[0])))


def center(geom, projection):
    if hasattr(geom, 'geoms'):
        geom = max(geom.geoms, key=lambda g: g.area)
    pt = geom.representative_point()
    lon, lat = projection.transform(pt.x, pt.y)
    return lat, lon


def administrations(cc):
    if cc == 'NO':
        names = load('kommuner.txt')
        towns = {r['kommunenummer']: r['kommunenavnNorsk'] for r in names}
        aliases = {r['kommunenummer']: r['kommunenavn'] for r in names}
        regions = {r['fylkesnummer']: r['fylkesnavn'] for r in load('seno.txt')}
        return towns, regions, aliases
    meta = load('senew.txt')['variables'][0]
    names = dict(zip(meta['values'], meta['valueTexts']))
    return ({k: v for k, v in names.items() if len(k) == 4},
            {k: v for k, v in names.items() if len(k) == 2 and k != '00'}, {})


# The archive is read as tab-separated text. Never execute downloaded SQL.
def table_rows(tables):
    with ZipFile(CACHE / 'noPlaces.txt') as archive, archive.open(archive.namelist()[0]) as stream:
        table = ''
        for raw in stream:
            if raw.startswith(b'COPY '):
                table = raw.split(b'.', 1)[1].split(b' ', 1)[0].decode()
                continue
            if table in tables:
                if raw.startswith(b'\\.'):
                    table = ''
                    continue
                yield table, raw.rstrip(b'\r\n').split(b'\t')


def norwegian_names():
    # Includes hamlets, neighbourhoods and villages. Keep current public names.
    kinds = {'grend', 'bygdelagBygd', 'by', 'tettsted', 'tettbebyggelse', 'bydel', 'boligfelt',
             'fiskevær', 'tettsteddel', 'bebyggelse'}
    places, names = {}, {}
    for table, a in table_rows({'sted', 'stedsnavn'}):
        if table == 'sted' and a[12] == b'Norge' and a[15].decode() in kinds and a[8] != b'\\N':
            geom = shapely.from_wkb(bytes.fromhex(a[8].decode()))
            places[a[0]] = [center(geom, NO_WGS), '', []]
        if table == 'stedsnavn' and a[-1] in places and a[2] == b't':
            names[a[0]] = (a[-1], a[4] != b'hovednavn', a[6] != b'norsk')
    for table, a in table_rows({'kommune', 'skrivemate'}):
        if table == 'kommune' and a[-1] in places:
            places[a[-1]][1] = a[2].decode()
        if table == 'skrivemate' and a[-1] in names and a[3] not in (b'historisk', b'avslatt'):
            key, secondary, local = names[a[-1]]
            places[key][2].append((secondary, local, a[2].decode()))
    for coords, code, variants in places.values():
        if variants:
            text = [v[-1] for v in sorted(variants)]
            yield text[0], code, coords, text[1:]


def norwegian_urban():
    with ZipFile(CACHE / 'noUrb.txt') as archive, archive.open(archive.namelist()[0]) as stream:
        for _, node in ET.iterparse(stream):
            if not node.tag.endswith('}Tettsted'):
                continue
            # Use an internal point on the largest polygon, never the bounding box midpoint.
            rings = [n.text for n in node.findall('.//{*}exterior//{*}posList')]
            patches = []
            for ring in rings:
                numbers = iter(map(float, ring.split()))
                patches.append(shapely.Polygon(list(zip(numbers, numbers))))
            poly = max(patches, key=lambda p: p.area)
            yield (node.findtext('.//{*}tettstednavn'), center(poly, NO_WGS),
                   int(node.findtext('{*}totalBefolkning')))
            node.clear()


def swedish_areas(name, layer, official):
    path = CACHE / name
    db = sqlite3.connect(path.resolve().as_uri() + '?mode=ro&immutable=1', uri=True)
    try:
        field = 'officielltnamn' if official else 'NULL'
        for code, title, count, blob in db.execute(
                f'select kod,{field},befolkning,sp_geometry from "{layer}" order by kod'):
            header = 8 + (0, 32, 48, 48, 64)[(blob[3] >> 1) & 7]
            geom = shapely.from_wkb(blob[header:])
            yield code, title, count, center(geom, SE_WGS)
    finally:
        db.close()


def gazetteer(cc):
    file = 'SJ.txt' if cc == 'SJ' else cc + '.zip'
    with ZipFile(CACHE / file) as archive, archive.open(cc + '.txt') as stream:
        for line in stream:
            a = line.decode('utf-8').split('\t')
            if a[7] in ('ADM1', 'ADM2', 'PPLC', 'PPLA', 'PPLA2', 'PPLA3', 'PPL',
                        'PPLL', 'PPLX', 'PPLF', 'PPLR'):
                yield a

def make_index(cc, vintage):
    towns, regions, alternate = administrations(cc)
    raw = list(gazetteer(cc))
    mapping = {r[10]: r[11][:2] for r in raw if r[7] == 'ADM2' and r[11] in towns}
    assert set(towns) == {r[11] for r in raw if r[7] == 'ADM2'}
    assert set(regions) == set(mapping.values())
    result, by_name = [], defaultdict(list)

    def add(name, code, coords, pop=0, aliases=(), kind='', radius=0.5, official=False):
        # Preserve distinct namesakes, particularly on either side of a municipality boundary.
        name = name.strip()
        lat, lon = coords
        assert name and 54 < lat < 82 and -11 < lon < 34
        if code not in towns and code not in regions:
            code = ''
        other = {s.strip() for s in aliases if s and s.strip()}
        key = fold(name)
        match = None
        if not kind:
            candidates = (r for r in by_name[key] if not r['kind'] and
                          (not code or len(code) == 2 or len(r['code']) < 4 or r['code'] == code))
            match = min(candidates, key=lambda r: distance(r['point'], coords), default=None)
            if match and distance(match['point'], coords) > radius:
                match = None
        if not match:
            match = {'name': name, 'code': code, 'point': coords, 'rank': 0, 'aliases': set(), 'kind': kind}
            result.append(match)
        if official:
            other.add(match['name'])
            match['name'] = name
        if len(code) > len(match['code']):
            match['code'] = code
        match['rank'] = max(match['rank'], pop)
        for alias in other:
            if not re.fullmatch(r"[\w\u00C0-\u024F\u0600-\u06FF .’()/-]{2,55}", alias):
                continue
            if not re.search(r'[a-zA-Z\u00C0-\u024F\u0600-\u06FF]', alias):
                continue
            if fold(alias) != key and not alias.isupper() and not alias.startswith('http'):
                match['aliases'].add(alias)
        for value in [name, *sorted(match['aliases'])]:
            rows = by_name[fold(value)]
            if match not in rows:
                rows.append(match)
        return match

    for r in raw:
        typ, code = r[7], r[11] or mapping.get(r[10], '')
        pos = float(r[4]), float(r[5])
        if typ == 'ADM2':
            add(towns[code], code, pos, aliases=[alternate.get(code)], kind='m')
        elif typ == 'ADM1':
            add(regions[code], code, pos, kind='r')
        else:
            add(r[1], code, pos, int(r[14]), r[3].split(','))
    urban, areas = 0, 0
    if cc == 'NO':
        regions.update({'21': 'Svalbard', '22': 'Jan Mayen'})
        for r in gazetteer('SJ'):
            if r[7].startswith('P'):
                add(r[1], r[10], (float(r[4]), float(r[5])), int(r[14]), r[3].split(','))
        for name, code, coords, variants in norwegian_names():
            if code in towns:
                add(name, code, coords, aliases=variants, radius=1.1, official=True)
        for name, coords, count in norwegian_urban():
            add(name, '', coords, count, radius=6, official=True)
            urban += 1
    else:
        for code, name, count, coords in swedish_areas('seUrb.txt', 'Tatorter_2025', True):
            assert code[:4] in towns
            add(name, code[:4], coords, count, radius=12, official=True)
            urban += 1
        # SCB does not assign place names to the 2025 statistical small areas.
        # Keep the codes distinct, never invent a town name from another nearby entry.
        for code, _, count, coords in swedish_areas('seHam.txt', 'Smaorter_2025', False):
            add(code, code[:4], coords, kind='s')
            areas += 1

    def row(r):
        a, b = r['point']
        aliases = '|'.join(s for s in sorted(r['aliases']) if fold(s) != fold(r['name']))
        values = [r['name'], r['code'], round(a, 4), round(b, 4), r['kind'], aliases]
        while not values[-1]:
            values.pop()
        return values

    # An earlier row wins equal search scores. No population cut-off.
    result.sort(key=lambda r: (-r['rank'], r['kind'], r['name'], r['code'], r['point']))
    places = [row(r) for r in result]
    meta = dict(country=cc, version=1, updated=vintage, notice='places-notice.txt',
                urban=urban, smallAreas=areas, towns=dict(sorted(towns.items())), regions=dict(sorted(regions.items())))
    def compact(o):
        return json.dumps(o, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    content = compact(meta)[:-1] + ',"places":[\n' + ',\n'.join(map(compact, places)) + '\n]}\n'
    assert len(places) > 10000 and urban > 900
    print(cc, len(places), 'records,', len(towns), 'municipalities,', urban, 'urban areas,', areas, 'small areas')
    return content


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--refresh', action='store_true')
    args.add_argument('--date', type=date.fromisoformat, default=date.today())
    options = args.parse_args()
    download(options.refresh)
    data = {k: make_index(k, options.date.isoformat()) for k in ('NO', 'SE')}
    for country, payload in data.items():
        (ASSETS / ('places-' + country.lower() + '.json')).write_text(payload, encoding='utf-8', newline='\n')
