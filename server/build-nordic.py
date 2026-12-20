"""Build the regional relief map using elevation samples, country geometry and
the same place directory as COCO search. Run from the repository root with
Python 3, numpy, pyshp, rasterio (with WebP), scipy and shapely 2. Data is
cached in .coco/terrain for rebuilds. No street map tiles are harvested.
"""
import argparse
import json
import math
import shutil
import urllib.request
from pathlib import Path
from zipfile import ZipFile

CACHE = Path('.coco/terrain')
ASSETS = Path('street-duo/assets')
BASE = 'https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/'
NE = 'https://naturalearth.s3.amazonaws.com/'


def get(url):
    target = CACHE / url.rsplit('/', 1)[-1]
    if not target.is_file():
        print('Fetching', target.name, flush=True)
        partial = target.with_suffix('.part')
        with urllib.request.urlopen(url, timeout=90) as source, partial.open('wb') as dest:
            shutil.copyfileobj(source, dest)
            if source.headers.get('Content-Length') and dest.tell() != int(source.headers['Content-Length']):
                raise IOError('Incomplete file ' + url)
        partial.replace(target)
    return target


def etopo(north, west):
    ew = 'E' if west >= 0 else 'W'
    return get(BASE + f'ETOPO_2022_v1_15s_N{north}{ew}{abs(west):03}_surface.tif')


def download():
    CACHE.mkdir(parents=True, exist_ok=True)
    get(NE + '10m_cultural/ne_10m_admin_0_countries.zip')
    get(NE + '10m_physical/ne_10m_lakes.zip')
    # Tile names give the top left corner. The northern extension covers Svalbard.
    for north in [75, 60, 90]:
        for west in [0, 15, 30, -15]:
            etopo(north, west)


def shape_transform(fn, g):
    return transform(g, fn, interleaved=False)


def vector(name):
    with ZipFile(CACHE / (name + '.zip')) as data:
        parts = {ext: BytesIO(data.read(name + '.' + ext)) for ext in ['shp', 'shx', 'dbf']}
        with shapefile.Reader(**parts) as shp:
            for record in shp.iterShapeRecords(bbox=[-12, 48, 46, 83]):
                g = geometry.shape(record.shape.__geo_interface__)
                if not g.is_valid:
                    g = g.buffer(0)
                yield record.record.as_dict(), g


def inv_mercator(y):
    return np.degrees(np.arctan(np.sinh(np.pi * (1 - y / 16))))


def mercator(x, y, z=None):
    return (np.array(x)+180)/11.25, 16*(1-np.arcsinh(np.tan(np.radians(y)))/np.pi)


def surface(cols, rows, tile):
    """Sample numeric NOAA heights on a Web Mercator grid using pixel centres."""
    width, height = tile * (cols[1]-cols[0]), tile * (rows[1]-rows[0])
    x = (cols[0] + (np.arange(width) + .5) / tile) * 11.25 - 180
    y = inv_mercator(rows[0] + (np.arange(height)+.5)/tile)
    dem = np.zeros((height, width), dtype='float32')
    for n in [90, 75, 60]:
        for w in [-15, 0, 15, 30]:
            j = np.flatnonzero((y < n) & (y >= n-15))
            i = np.flatnonzero((x >= w) & (x < w+15))
            if not i.size or not j.size:
                continue
            with rio.open(etopo(n, w)) as src:
                values = src.read(1)
                c = (n-y[j])*240-.5, (x[i]-w)*240-.5
                dem[np.ix_(j,i)] = map_coordinates(values, np.broadcast_arrays(c[0][:,None], c[1]), order=1, mode='nearest')
    if dem.min() < -12000 or dem.max() > 6000:
        raise ValueError('Check elevation coverage')
    return dem, y


def save(file, data, driver='WEBP', **kwargs):
    data = np.atleast_3d(data).clip(0,255).astype('uint8')
    h,w,b = data.shape
    with rio.open(ASSETS / file, 'w', driver=driver, width=w, height=h, count=b, dtype='uint8', **kwargs) as dest:
        dest.write(np.moveaxis(data, 2, 0))
    print(file, (ASSETS / file).stat().st_size)


def relief(cols, rows, tile, countries, lakes, arctic=False):
    dem, lat = surface(cols, rows, tile)
    h, w = dem.shape
    trans = rio.Affine(1/tile,0,cols[0],0,1/tile,rows[0])
    def grid(shapes):
        return rasterize(shapes, out_shape=dem.shape, transform=trans, dtype='uint8')
    coast = grid([(g, {'NOR':2,'SWE':3}.get(code,1)) for code,g in countries])
    inland = grid([(g,1) for g in lakes]) if not arctic else np.zeros_like(coast)
    land = (coast > 0) & (inland == 0)
    # Retain fine fjords in the relief that are smaller than the vector coastline.
    land &= (dem > -5)
    t = np.maximum(dem, 0)
    if not arctic:
        # This single-channel height grid is split into DEM tiles on demand by the client.
        # A step of 10 m leaves headroom up to 2550 m in the two countries.
        values = np.where(land,t,0).reshape(h//2,2,w//2,2).mean(axis=(1,3))
        save('nord-elevation.png', np.rint(values / 10), 'PNG', zlevel=9)
    # Northwest illumination with a small amount of sky light from the opposite ridge.
    # Derivatives at two scales keep both fjord walls and major massifs legible.
    slope = np.zeros_like(dem)
    for sigma, mult, weight in [(.42,190,.78),(2.5,75,.45),(10,40,.23)]:
        a = gaussian_filter(dem, sigma)
        dy, dx = np.gradient(a)
        slope += np.tanh((dy + dx*.85) / mult) * weight
    lat = lat.astype('float32')[:,None]
    snow = np.clip(t + np.maximum(lat-60,0)*52 + np.maximum(lat-70,0)*69, 0, 2600)
    # Geographic colour ramp. The ocean uses measured depth with a turquoise shelf.
    bands = np.array([
        (0, 46,108,88),(180,41,97,77),(390,50,108,78),(580,61,119,85),
        (790,91,132,98),(960,105,139,114),(1120,123,140,128),
        (1270,157,171,164),(1480,206,225,225),(1740,244,250,255),(2600,254,254,254)])
    ocean = np.array([
        (0,19,86,100),(52,16,72,89),(170,12,59,79),(490,10,47,69),
        (1350,9,38,60),(3500,6,30,51),(5500,4,26,45)])
    distance = distance_transform_edt(~land).astype('float32')
    shelf = np.where(inland, .05, np.exp(-distance / 5))
    # A soft falloff around the two countries puts the regional map in context.
    zone = gaussian_filter((coast >= 2).astype('float32'),sigma=2)
    glow = np.exp(-distance_transform_edt(coast<2).astype('float32')/(tile*.42))
    depth = np.maximum(0,-dem)
    x = (np.arange(w,dtype='float32')+.5)/tile + cols[0]
    y = (np.arange(h,dtype='float32')[:,None]+.5)/tile + rows[0]
    edge = np.minimum(np.minimum(x-cols[0],cols[1]-x),np.minimum(y-rows[0],rows[1]-y))
    edge = np.clip(edge / (.26 if arctic else .72),0,1)
    edge *= edge*(3-2*edge)
    rgb = np.empty((h,w,3), dtype='uint8')
    for ch in range(3):
        low = [6,25,40][ch]
        elevated = np.interp(snow,bands[:,0],bands[:,ch+1]).astype('float32')
        elevated *= np.maximum(.32, 1 + .69*slope)
        elevated += np.maximum(0, slope)*[22,24,27][ch]
        elevated += [14,9,-2][ch]*(coast==3)
        elevated = elevated*(.38+.62*zone) + (1-zone)*[1,6,14][ch]
        sea = np.interp(depth,ocean[:,0],ocean[:,ch+1]).astype('float32')
        sea *= 1+.18*slope
        sea += shelf*[3,19,18][ch]
        body = np.where(land,elevated,sea)
        body = body*(.67+.33*glow)+[0,6,8][ch]*(1-glow)
        rgb[:,:,ch] = (low + (body-low)*edge).clip(0,255)
    save('nord-'+('arctic' if arctic else 'terrain')+'.webp', rgb, quality=81)


def add_area_index(data):
    # Use the full directory to rule out ambiguous place names, even when the
    # smaller map label set would have shown only one of them. Include the
    # highest-ranked localities plus municipalities as a separate fallback.
    # This is staff map context only. No stall address or routing coordinates.
    from collections import defaultdict
    from unicodedata import normalize
    data['areas'] = {}
    data['municipalities'] = {}
    for cc in ('NO', 'SE'):
        dataset = json.loads((ASSETS / ('places-'+cc.lower()+'.json')).read_text(encoding='utf8'))
        grouped = defaultdict(list)
        councils = []
        by_code = {}
        for rank, row in enumerate(dataset['places']):
            name, code, lat, lon, *rest = row
            kind = rest[0] if rest else ''
            region = dataset['regions'].get(code[:2])
            if kind not in ('', 'm') or region not in data['regions'][cc]:
                continue
            key = (data['regions'][cc].index(region), normalize('NFC', name).lower())
            grouped[key].append((kind, code, name, lat, lon, rank))
            if kind == 'm':
                by_code[code] = len(councils)
                councils.append([name, key[0], round(lat, 3), round(lon, 3)])
        points = []
        for (idx, _), rows in grouped.items():
            towns = [r for r in rows if not r[0]]
            if len(towns) > 1 or len({r[1] for r in rows}) > 1:
                continue
            kind, code, name, lat, lon, rank = (towns or rows)[0]
            if rank >= dataset['urban'] + 400 and not any(r[0] == 'm' for r in rows):
                continue
            # Keep the municipality for labels such as “village fairground, council”.
            # An index is much smaller than repeating the name for every village.
            points.append([name, idx, round(lat, 3), round(lon, 3), by_code.get(code)])
        data['areas'][cc] = points
        data['municipalities'][cc] = councils


def write_map(data):
    add_area_index(data)
    content = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('],[[', '],\n[[')
    (ASSETS / 'nord-data.json').write_text(content + '\n', encoding='utf8')


def geo():
    countries = list(vector('ne_10m_admin_0_countries'))
    region = geometry.box(-12,48,46,83)
    country_coords = {}
    areas = []
    for row, shape in countries:
        code = row['ADM0_A3']
        cropped = shape.intersection(region)
        if cropped.is_empty:
            continue
        areas.append((code, shape_transform(mercator,cropped)))
        if code in ('NOR','SWE'):
            parts = [g.simplify(.018) for g in get_parts(cropped) if g.area > .006]
            country_coords[code[:2] if code=='NOR' else 'SE'] = geometry.mapping(
                set_precision(geometry.MultiPolygon(parts),grid_size=.001))['coordinates']
    lakes = [shape_transform(mercator,g.intersection(region)) for _,g in vector('ne_10m_lakes') if g.intersects(region)]
    locations, regions = {}, {}
    # Priority towns spread across the north and the south, then population rank.
    first = {'NO':'Oslo Bergen Trondheim Tromsø Bodø Stavanger Kristiansand Ålesund Alta Narvik Hammerfest Longyearbyen Lillehammer Kirkenes Seljord'.split(),
             'SE':'Stockholm Göteborg Malmö Kiruna Umeå Sundsvall Östersund Luleå Karlstad Visby Örebro Uppsala Gävle Abisko'.split()}
    for cc in ['NO','SE']:
        dataset = json.loads((ASSETS / ('places-'+cc.lower()+'.json')).read_text(encoding='utf8'))
        regions[cc] = list(dataset['regions'].values())
        places, taken = [], set()
        for item in dataset['places']:
            name, code, lat, lon, *rest = item
            if (rest and rest[0]) or '/' in name or name in taken:
                continue
            if len(places) >= 380 and name not in first[cc]:
                continue
            if len(name) > 22:
                continue
            taken.add(name)
            places.append([name, lat, lon, dataset['regions'].get(code[:2],'')])
        places.sort(key=lambda p: first[cc].index(p[0]) if p[0] in first[cc] else 1000)
        locations[cc] = places
    data = {'countries':country_coords, 'cities':locations, 'regions':regions}
    write_map(data)
    return areas, lakes


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--names-only',action='store_true')
    parser.add_argument('--areas-only', action='store_true',
                        help='Refresh just the town index from the existing local files.')
    opts = parser.parse_args()
    if opts.areas_only:
        write_map(json.loads((ASSETS / 'nord-data.json').read_text(encoding='utf8')))
        raise SystemExit
    import numpy as np
    import rasterio as rio
    from rasterio.features import rasterize
    from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates
    from shapely import geometry, get_parts, set_precision, transform
    import shapefile
    from io import BytesIO
    if not opts.names_only:
        download()
    countries, lakes = geo()
    if not opts.names_only:
        relief([15,20],[6,11],512,countries,lakes)
        relief([15,20],[2,6],256,countries,lakes,True)
