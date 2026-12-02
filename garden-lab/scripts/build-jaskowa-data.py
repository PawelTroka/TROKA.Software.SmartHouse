#!/usr/bin/env python3
"""Rebuild Jaśkowa Dolina 51 from official address, parcel, LoD1, DTM and LiDAR data.

Requires numpy, scipy, pyproj, shapely and laspy[lazrs]. Large originals remain outside
git. The compact source snapshot records native geometry and file SHA-256 hashes.

Example, from garden-lab:
  python scripts/build-jaskowa-data.py --source-dir /tmp/jaskowa-sources --download

The 935.19527 m2 ULDK parcel is never resized to a listing or registry area.
The separate 59.01399 m2 frontage strip is shown only as unverified context.
Interior plans and measured floor levels have not been supplied for this house.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

import laspy
import numpy as np
from pyproj import Proj, Transformer
from shapely.geometry import LineString, Point, Polygon, box
from shapely.affinity import scale
from shapely.ops import unary_union
from scipy import ndimage
from scipy.spatial import cKDTree
import shutil

DATE = '2026-12-02'
ACQUIRED = '2024-09-30'
SITE_ID = 'jaskowa-dolina-51'
CANOPY_RADIUS = 120
PARCEL = '226101_1.0041.492/2'
STREET_PARCEL = '226101_1.0054.1/1'
HOUSE = 'ID-2261-26BC7443-0B9F-FAF6-E053-CA2BA8C0FAE4'
TILE = '2261_N-34-50-c-c-4-2.gml'
ADDRESS_URL = 'https://services.gugik.gov.pl/uug?request=GetAddress&address=Gda%C5%84sk%2C+Ja%C5%9Bkowa+Dolina+51'
PARCEL_URL = 'https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0041.492/2&result=geom_wkt&srid=2180'
STREET_URL = 'https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0054.1/1&result=id,geom_wkt&srid=2180'
STRIP = '226101_1.0041.492/1'
STRIP_URL = 'https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0041.492/1&result=geom_wkt&srid=2180'
ARCHIVE_URL = 'https://opendata.geoportal.gov.pl/InneDane/Budynki3D/LOD1/2024/22/2261.zip'
DTM_URL = 'https://opendata.geoportal.gov.pl/NumDaneWys/NMT/81008/81008_1561320_N-34-50-C-c-4-2.asc'
LIDAR_URLS = {'1559874': 'https://opendata.geoportal.gov.pl/NumDaneWys/DanePomiaroweLAZ/81005/81005_1559874_N-34-50-C-c-4-2-1-1.laz'}
BDOT_URL = 'https://opendata.geoportal.gov.pl/bdot10k/schemat2021/22/2261_GML.zip'
ORTHO_URL = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/HighResolution'
NS = {'b': 'http://www.opengis.net/citygml/building/2.0', 'g': 'http://www.opengis.net/gml',
      'a': 'http://www.opengis.net/citygml/generics/2.0'}
TARGETS = {
    'ID-2261-26BC7443-0C79-FAF6-E053-CA2BA8C0FAE4': (1, 'Right neighbour · NE'),
    'ID-2261-26BC7443-093B-FAF6-E053-CA2BA8C0FAE4': (2, 'Left neighbour · SW'),
    'ID-2261-26BC7442-BDC3-FAF6-E053-CA2BA8C0FAE4': (3, 'Across Jaśkowa Dolina · S'),
    'ID-2261-26BC7442-CD5C-FAF6-E053-CA2BA8C0FAE4': (4, 'Across Jaśkowa Dolina · E'),
    'ID-2261-26BC7443-0E0A-FAF6-E053-CA2BA8C0FAE4': (5, 'Further right neighbour · NE'),
}


def fetch(path, url, download):
    if not path.exists():
        if not download:
            raise FileNotFoundError(f'{path}; use --download or obtain {url}')
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(path.suffix + '.download')
        with urllib.request.urlopen(url, timeout=90) as response, temporary.open('wb') as output:
            while block := response.read(1024 * 1024):
                output.write(block)
        temporary.replace(path)
    return path


def sha(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        while block := stream.read(1024 * 1024):
            digest.update(block)
    return digest.hexdigest()


def read_polygon(path):
    match = re.search(r'POLYGON\s*\(\(([^)]+)\)\)', path.read_text())
    if not match:
        raise ValueError(f'ULDK did not return a polygon: {path}')
    return Polygon([[float(value) for value in p.split()] for p in match[1].split(',')])


def mask_inside(x, y, ring):
    result = np.zeros(np.shape(x), dtype=bool)
    for a, b in zip(ring, ring[1:]):
        result ^= ((a[1] > y) != (b[1] > y)) & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] + 1e-99) + a[0])
    return result


def thin_max(points, cell):
    buckets = {}
    for p in points:
        key = (math.floor(p[0] / cell), math.floor(p[1] / cell))
        if key not in buckets or p[2] > buckets[key][2]:
            buckets[key] = p
    return np.array([buckets[key] for key in sorted(buckets)])


def canopy_groups(points, centre, ground, native, boundary):
    """Aggregate measured vegetation cells, without asserting trunks/species.

    On-parcel observations remain present: a proposed pool does not authorize
    deleting an existing crown. This is a scan envelope, not a tree inventory.
    """
    if not len(points):
        raise ValueError('No classified vegetation returns in the context area')
    grid_origin = np.floor(points[:, :2].min(axis=0)) - 1
    shape = np.ceil(points[:, :2].max(axis=0) - grid_origin + 2).astype(int)
    ix = np.floor(points[:, 0] - grid_origin[0]).astype(int)
    iy = np.floor(points[:, 1] - grid_origin[1]).astype(int)
    top = np.zeros((shape[1], shape[0]))
    count = np.zeros_like(top, dtype=np.int32)
    np.maximum.at(top, (iy, ix), points[:, 3])
    np.add.at(count, (iy, ix), 1)
    occupied = (top >= 2.5) & (count >= 3)
    components, n = ndimage.label(occupied, structure=np.ones((3, 3)))
    smooth = ndimage.gaussian_filter(top, .65)
    local_max = (smooth == ndimage.maximum_filter(smooth, size=7)) & occupied
    assignments = np.zeros_like(components)
    seeds_with_labels = []
    label = 0
    for component in range(1, n + 1):
        cells = np.argwhere(components == component)
        if len(cells) < 4:
            continue
        candidates = [tuple(c) for c in cells if local_max[tuple(c)]]
        candidates.sort(key=lambda c: (-float(smooth[c]), c[0], c[1]))
        if not candidates:
            candidates = [tuple(cells[np.argmax(top[tuple(cells.T)])])]
        peaks = []
        for cell in candidates:
            if not peaks or all((cell[0] - p[0]) ** 2 + (cell[1] - p[1]) ** 2 >= 49 for p in peaks):
                peaks.append(cell)
        nearest = cKDTree(np.array(peaks)).query(cells)[1]
        for index, peak in enumerate(peaks):
            members = cells[nearest == index]
            if len(members) < 4:
                continue
            label += 1
            assignments[tuple(members.T)] = label
            seeds_with_labels.append((label, peak, len(members)))
    point_labels = assignments[iy, ix]
    order = np.argsort(point_labels, kind='stable')
    sorted_labels = point_labels[order]
    crowns = []
    for cluster, peak, cells in seeds_with_labels:
        lo_index, hi_index = np.searchsorted(sorted_labels, cluster, side='left'), np.searchsorted(sorted_labels, cluster, side='right')
        p = points[order[lo_index:hi_index]]
        if len(p) < 35:
            continue
        lo, hi = np.quantile(p[:, :2], [.01, .99], axis=0)
        xy = (lo + hi) / 2
        if np.linalg.norm(xy - centre) > CANOPY_RADIUS:
            continue
        base = ground(*xy)
        q10, q99, maximum = float(np.quantile(p[:, 2], .1)), float(np.quantile(p[:, 2], .995)), float(p[:, 2].max())
        if q99 < base + 2.8:
            continue
        radii = np.maximum(.65, (hi - lo) / 2 + .35)
        rgb = np.median(p[:, 4:7], axis=0)
        if rgb.max() > 255:
            rgb /= 256
        color = '#' + ''.join(f'{int(np.clip(value, 0, 255)):02x}' for value in rgb)
        peak_xy = grid_origin + np.array([peak[1] + .5, peak[0] + .5])
        peak_en = native(*peak_xy)
        crowns.append({'id': f'als-canopy-{round(peak_en[0] * 10)}-{round(peak_en[1] * 10)}',
                       'x': round(float(xy[0]), 3), 'y': round(float(xy[1]), 3),
                       'baseZ': round(base, 3), 'topZ': round(q99, 3), 'observedMaxZ': round(maximum, 3),
                       'crownBaseZ': round(max(base + .6, min(q10, q99 - .8)), 3),
                       'radiusX': round(float(radii[0]), 3), 'radiusY': round(float(radii[1]), 3),
                       'rotation': 0, 'pointCount': len(p), 'occupiedAreaM2': cells, 'sourceColor': color,
                       'kind': 'canopy' if q99 - base >= 4 else 'shrub', 'species': None, 'leafType': 'unknown',
                       'centreOnParcel': bool(mask_inside(xy[0], xy[1], boundary)),
                       'positionMeaning': 'ALS canopy aggregate centre; not surveyed trunk',
                       'heightMethod': '99.5th percentile vegetation return above interpolated DTM',
                       'sourceId': 'gugik-als-2024', 'acquired': ACQUIRED})
    return sorted(crowns, key=lambda crown: crown['id'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', type=Path, required=True)
    parser.add_argument('--raw-output', type=Path, default=Path('data/sources/jaskowa-dolina-51'))
    parser.add_argument('--output', type=Path, default=Path('data/jaskowa-dolina-51.json'))
    parser.add_argument('--source-snapshot', type=Path, default=Path('data/jaskowa-dolina-source.json'))
    parser.add_argument('--download', action='store_true')
    parser.add_argument('--refresh-derived', action='store_true', help='Ignore source-hash-checked classified-return cache')
    args = parser.parse_args()
    base = shared = args.source_dir
    bundled_sources = Path(__file__).resolve().parents[1] / 'data/sources/jaskowa-dolina-51'

    def evidence_file(name):
        candidate = base / name
        return candidate if candidate.exists() else bundled_sources / name

    address_path = fetch(base / 'address.json', ADDRESS_URL, args.download)
    parcel_path = fetch(base / 'parcel.txt', PARCEL_URL, args.download)
    street_path = fetch(base / 'road-parcel.txt', STREET_URL, args.download)
    archive = fetch(shared / '2261.zip', ARCHIVE_URL, args.download)
    dtm = fetch(shared / 'dtm.asc', DTM_URL, args.download)
    laz_paths = {key: fetch(shared / f'lidar-{key}.laz', url, args.download) for key, url in LIDAR_URLS.items()}
    address_response = json.loads(address_path.read_text())
    address = next(value for value in address_response['results'].values()
                   if value['city'] == 'Gdańsk' and value['street'] == 'Jaśkowa Dolina' and value['number'] == '51')
    assert float(address['accuracy']) == 1
    address_en = np.array([float(address['x']), float(address['y'])])
    plot, road = read_polygon(parcel_path), read_polygon(street_path)
    strip_path = fetch(base / 'parcel-492-1.txt', STRIP_URL, args.download)
    strip = read_polygon(strip_path)
    assert strip.is_valid and abs(strip.area - 59.01398817915833) < 1e-6 and plot.intersection(strip).area < 1e-8
    assert plot.is_valid and 935 < plot.area < 936 and plot.covers(Point(address_en))
    assert STREET_PARCEL in street_path.read_text()

    # Southeast frontage. +x is SW (physical left); +y is NW into the garden.
    origin = np.array([473929.019866497, 723085.035596346])
    front_left = np.array([473912.883018011, 723069.153120453])
    ux = (front_left - origin) / np.linalg.norm(front_left - origin)
    uy = np.array([ux[1], -ux[0]])
    assert np.linalg.det([ux, uy]) < 0

    def local(points):
        values = np.asarray(points)
        delta = values[..., :2] - origin
        xy = np.stack([delta @ ux, delta @ uy], axis=-1)
        return np.concatenate([xy, values[..., 2:]], axis=-1) if values.shape[-1] > 2 else xy

    def native(x, y):
        return origin + x * ux + y * uy

    def rnd(values):
        return np.round(values, 8).tolist()

    ring = np.array(plot.exterior.coords[:-1])
    start = int(np.argmin(np.linalg.norm(ring - origin, axis=1)))
    nxt = int(np.argmin(np.linalg.norm(ring - front_left, axis=1)))
    step = 1 if (nxt - start) % len(ring) == 1 else -1
    ordered = np.array([ring[(start + step * i) % len(ring)] for i in range(len(ring))] + [ring[start]])
    boundary = local(ordered)
    local_plot = Polygon(boundary)
    assert len(boundary) == 6 and abs(boundary[1, 1]) < 1e-7
    assert abs(strip.boundary.intersection(LineString([origin, front_left])).length - np.linalg.norm(front_left - origin)) < .001
    assert road.distance(plot) > 0, 'The independently mapped frontage strip is not part of this modeled parcel'
    with dtm.open() as stream:
        header = {key.lower(): float(value) for key, value in (stream.readline().split() for _ in range(6))}
        grid = np.loadtxt(stream)[::-1]

    def ground_en(east, north):
        gx = (east - header['xllcenter']) / header['cellsize']
        gy = (north - header['yllcenter']) / header['cellsize']
        ix, iy = math.floor(gx), math.floor(gy)
        dx, dy = gx - ix, gy - iy
        values = grid[iy:iy + 2, ix:ix + 2]
        if values.shape != (2, 2) or np.any(values == header['nodata_value']):
            raise ValueError('Missing source DTM inside property/context crop')
        return float((1 - dy) * ((1 - dx) * values[0, 0] + dx * values[0, 1])
                     + dy * ((1 - dx) * values[1, 0] + dx * values[1, 1]))

    def ground(x, y):
        return ground_en(*native(x, y))

    def ground_array(east, north):
        gx = (east - header['xllcenter']) / header['cellsize']
        gy = (north - header['yllcenter']) / header['cellsize']
        ix, iy = np.floor(gx).astype(int), np.floor(gy).astype(int)
        if np.any(ix < 0) or np.any(iy < 0) or np.any(ix + 1 >= grid.shape[1]) or np.any(iy + 1 >= grid.shape[0]):
            raise ValueError('LiDAR context extends beyond this DTM tile')
        dx, dy = gx - ix, gy - iy
        values = np.stack([grid[iy, ix], grid[iy, ix + 1], grid[iy + 1, ix], grid[iy + 1, ix + 1]])
        if np.any(values == header['nodata_value']):
            raise ValueError('LiDAR context contains missing source DTM cells')
        return (1 - dy) * ((1 - dx) * values[0] + dx * values[1]) + dy * ((1 - dx) * values[2] + dx * values[3])

    with zipfile.ZipFile(archive) as source:
        xml = source.read(TILE)
    raw = []
    for element in ET.fromstring(xml).findall('.//b:Building', NS):
        pos = element.find('.//g:surfaceMember/g:Polygon/g:exterior/g:LinearRing/g:posList', NS)
        if pos is None:
            continue
        xyz = np.array(list(map(float, pos.text.split()))).reshape(-1, 3)
        polygon = Polygon(xyz[:, :2])
        distance = polygon.distance(plot)
        if distance > 155:
            continue
        attributes = {a.attrib['name']: a.find('a:value', NS).text for a in element.findall('a:stringAttribute', NS)}
        raw.append({'officialId': element.attrib['{' + NS['g'] + '}id'], 'footprintEN': xyz[:, :2].tolist(),
                    'baseZ': float(xyz[0, 2]), 'measuredHeight': float(element.find('b:measuredHeight', NS).text),
                    'attributes': attributes, 'distanceToPlot': distance})
    raw.sort(key=lambda b: (b['distanceToPlot'], b['officialId']))
    own = next(b for b in raw if b['officialId'] == HOUSE)
    assert plot.covers(Polygon(own['footprintEN'])) and Polygon(own['footprintEN']).covers(Point(address_en))
    assert {building['officialId'] for building in raw if Polygon(building['footprintEN']).intersection(plot).area > .01} == {HOUSE}, 'Do not omit a mapped on-plot structure'
    assert set(TARGETS) <= {b['officialId'] for b in raw}
    center = np.array(Polygon(own['footprintEN']).centroid.coords[0])
    center_xy = local(center)
    roof_sources = [b for b in raw if b['officialId'] == HOUSE or b['officialId'] in TARGETS]
    expected_hashes = {key: sha(path) for key, path in laz_paths.items()}
    cache_key = {'algorithm': 'jaskowa-classified-return-envelopes-v1', 'sources': expected_hashes,
                 'dtm': sha(dtm), 'parcel': sha(parcel_path), 'radius': CANOPY_RADIUS,
                 'frame': [origin.tolist(), ux.tolist(), uy.tolist()], 'roofIds': sorted([HOUSE, *TARGETS])}
    cache_path = base / 'derived-lidar-v1.json'
    cached = json.loads(cache_path.read_text()) if cache_path.exists() and not args.refresh_derived else None
    if cached and cached.get('key') == cache_key:
        clouds = {key: [np.array(points)] for key, points in cached['clouds'].items()}
        cloud_metadata, canopies, vegetation_count = cached['metadata'], cached['canopies'], cached['vegetationCount']
        print('Reused hash-checked classified-return extraction', flush=True)
    else:
        clouds = {b['officialId']: [] for b in roof_sources}
        vegetation = []
        cloud_metadata = {}
        coverage_boxes = []
        for key, path in laz_paths.items():
            with laspy.open(path) as source:
                bounds = {'min': source.header.mins.tolist(), 'max': source.header.maxs.tolist(),
                          'pointCount': source.header.point_count}
                cloud_metadata[key] = {'url': LIDAR_URLS[key], 'sha256': expected_hashes[key], 'bounds': bounds}
                coverage_boxes.append(box(*source.header.mins[:2], *source.header.maxs[:2]))
                for chunk in source.chunk_iterator(1_000_000):
                    classification = np.asarray(chunk.classification)
                    usable = ~np.asarray(chunk.withheld, dtype=bool)
                    selected = (classification == 6) & usable
                    x, y, z = np.asarray(chunk.x)[selected], np.asarray(chunk.y)[selected], np.asarray(chunk.z)[selected]
                    for building in roof_sources:
                        p = np.array(building['footprintEN'])
                        mask = (x >= p[:, 0].min()) & (x <= p[:, 0].max()) & (y >= p[:, 1].min()) & (y <= p[:, 1].max())
                        if not mask.any():
                            continue
                        xx, yy, zz = x[mask], y[mask], z[mask]
                        keep = mask_inside(xx, yy, p) & (zz > building['baseZ'] + 2)
                        if keep.any():
                            clouds[building['officialId']].append(np.stack([xx[keep], yy[keep], zz[keep]], axis=1))
                    selected = (classification >= 3) & (classification <= 5) & usable
                    if selected.any():
                        en = np.stack([np.asarray(chunk.x)[selected], np.asarray(chunk.y)[selected]], axis=1)
                        xy = local(en)
                        near = ((xy - center_xy) ** 2).sum(axis=1) <= (CANOPY_RADIUS + 3) ** 2
                        if near.any():
                            en, xy = en[near], xy[near]
                            z = np.asarray(chunk.z)[selected][near]
                            height = z - ground_array(en[:, 0], en[:, 1])
                            measured = (height >= 1) & (height <= 45)
                            rgb = np.stack([np.asarray(chunk.red)[selected][near], np.asarray(chunk.green)[selected][near], np.asarray(chunk.blue)[selected][near]], axis=1)
                            vegetation.append(np.column_stack([xy[measured], z[measured], height[measured], rgb[measured]]).astype(np.float32))
                print('Read classified LiDAR:', key, flush=True)
        coverage = unary_union(coverage_boxes)
        for building in roof_sources:
            assert coverage.covers(Polygon(building['footprintEN'])), 'A target roof lies outside the downloaded source coverage'
        assert coverage.covers(Point(center).buffer(CANOPY_RADIUS + 3)), 'Canopy search circle is not fully covered'
        vegetation_points = np.concatenate(vegetation)
        canopies = canopy_groups(vegetation_points, center_xy, ground, native, boundary)
        vegetation_count = len(vegetation_points)
        del vegetation_points, vegetation
        print('Derived canopy aggregates:', len(canopies), flush=True)
        cache_path.write_text(json.dumps({'key': cache_key, 'metadata': cloud_metadata,
            'clouds': {key: np.concatenate(parts).tolist() if parts else [] for key, parts in clouds.items()},
            'canopies': canopies, 'vegetationCount': vegetation_count}, separators=(',', ':')))

    buildings, house, counts, next_index = [], None, {}, 100
    for building in raw:
        oid = building['officialId']
        is_house, target = oid == HOUSE, TARGETS.get(oid)
        fp = local(building['footprintEN'])
        centroid = np.array(Polygon(fp).centroid.coords[0])
        dn = np.array(Polygon(building['footprintEN']).centroid.coords[0]) - center
        compass = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][int((math.degrees(math.atan2(dn[0], dn[1])) + 360 + 11.25) // 22.5) % 16]
        side = 'across-street' if centroid[1] < 0 else 'garden-side' if centroid[1] > boundary[:, 1].max() else 'neighbour-side'
        if is_house:
            index, label, kind = 0, 'Jaśkowa Dolina 51', 'house'
        elif target:
            index, label = target
            kind = 'target'
        else:
            index, kind = next_index, 'context'
            label = f'{"Across Jaśkowa Dolina" if side == "across-street" else "Mapped neighbour"} · {compass} · {np.linalg.norm(centroid - center_xy):.0f} m'
            next_index += 1
        parts = clouds.get(oid, [])
        cloud = np.unique(np.concatenate(parts), axis=0) if parts else np.empty((0, 3))
        if is_house or target:
            assert len(cloud) > 50, f'Missing target roof evidence: {oid}'
        counts[oid] = len(cloud)
        roof = local(thin_max(cloud, .65 if is_house else .9)) if len(cloud) else np.empty((0, 3))
        roof_z = building['baseZ'] + building['measuredHeight']
        samples = roof.tolist() if target else []
        if target:
            for a, b in zip(fp, fp[1:]):
                subdivisions = max(1, math.ceil(np.linalg.norm(b - a) / 1.6))
                for i in range(subdivisions):
                    point = a + (b - a) * (i + .5) / subdivisions
                    for z in np.arange(building['baseZ'] + 1.5, roof_z + .01, 1.7):
                        samples.append([point[0], point[1], z])
        attrs = building['attributes']
        result = {'id': f'building-{index}', 'index': index, 'officialId': oid, 'label': label, 'kind': kind,
                  'footprint': rnd(fp), 'baseZ': building['baseZ'], 'roofZ': round(roof_z, 3),
                  'roofTopZ': round(float(cloud[:, 2].max()) if len(cloud) else roof_z, 3),
                  'roofPoints': rnd(roof), 'highFeatures': [], 'samples': rnd(samples), 'roofSampleCount': len(roof) if target else 0,
                  'source': '2024 GUGiK LiDAR + LoD1 footprint' if len(cloud) else '2024 GUGiK LoD1 median roof',
                  'sourceDetails': {'dataset': 'GUGiK LoD1 2024', 'tile': TILE, 'sourceMeasuredHeightM': building['measuredHeight'],
                                    'heightMethod': '2024 class-6 LiDAR roof returns' if len(cloud) else 'ALS building-class median',
                                    'roofSourceYear': attrs.get('aktZrodla'), 'roofSourceType': attrs.get('zrodloDach'),
                                    'geometryVersion': attrs.get('wersjaId'), 'buildingId': attrs.get('buildingId')},
                  'context': {'streetSide': side, 'compassDirection': compass, 'centroidXY': rnd(centroid),
                              'centroidDistanceM': round(float(np.linalg.norm(centroid - center_xy)), 3),
                              'nearestFootprintDistanceM': round(Polygon(fp).distance(Point(center_xy)), 3)}}
        if is_house:
            house = result
        else:
            buildings.append(result)

    hp = np.array(house['footprint'])
    house_polygon = Polygon(hp)
    rear_edge = max(((a, b) for a, b in zip(hp, hp[1:]) if min(a[1], b[1]) > 14.8),
                    key=lambda pair: np.linalg.norm(pair[1] - pair[0]))
    house['rearEdge'] = rnd(sorted(rear_edge, key=lambda p: p[0]))
    rear = [float((hp[:, 0].min() + hp[:, 0].max()) / 2), float(hp[:, 1].max())]
    floor_xy = [rear[0], rear[1] + .7]
    # Fitted proposals, not measured construction. Stream bank and root-zone
    # surveys are still needed before accepting any excavation or crossing.
    terrace = {'x': 6.0, 'y': rear[1], 'width': 9.0, 'depth': 3.2, 'maxDepth': 3.6, 'thresholdDepth': .7,
               'stairOffset': 6.0, 'stairWidth': 2.4}
    pool = {'x': 11.2, 'y': 31.2, 'width': 3.5, 'length': 10.0}
    jacuzzi = {'x': 6.15, 'y': rear[1] + .8, 'width': 2.2, 'length': 2.2}
    furniture = {'loungers': [[6.8, 31.0], [8.2, 31.0]],
                 'dining': {'x': 14.9, 'y': 26.0, 'width': 3.2, 'length': 3.0},
                 'path': [[13.4, 25.8], [13.4, 27.1], [13.4, 28.4], [13.4, 29.7]]}
    approach_pads = [{'x': 9.6, 'y': .3, 'width': 1.2, 'length': 4.8},
                     {'x': 1.0, 'y': .3, 'width': 3.0, 'length': 9.0}]
    observers = {'sofa': [11.0, 13.5], 'standing': [11.0, 13.5], 'garden': [17.5, 40.0], 'front': [10.5, 2.3]}

    def rect(x, y, width, length):
        return box(x, y, x + width, y + length)

    pool_coping = rect(pool['x'] - .28, pool['y'] - .28, pool['width'] + .56, pool['length'] + .56)
    deck = rect(terrace['x'], terrace['y'], terrace['width'], terrace['depth'])
    assert local_plot.covers(pool_coping) and not house_polygon.intersects(pool_coping) and not deck.intersects(pool_coping)
    assert local_plot.covers(rect(terrace['x'], terrace['y'] - terrace['thresholdDepth'], terrace['width'], terrace['depth'] + terrace['thresholdDepth']))
    assert deck.covers(rect(**jacuzzi))
    for pad in [*approach_pads, furniture['dining']]:
        assert local_plot.covers(rect(**pad)) and not house_polygon.intersects(rect(**pad))
    for x, y in furniture['loungers']:
        assert local_plot.covers(rect(x, y, .9, 2.05))
    for name, point in observers.items():
        assert local_plot.covers(Point(point))
        assert house_polygon.covers(Point(point)) if name in ['sofa', 'standing'] else not house_polygon.covers(Point(point))
    threshold = rect(terrace['x'], terrace['y'] - terrace['thresholdDepth'], terrace['width'], terrace['thresholdDepth'])
    facade_join = LineString(house['rearEdge']).intersection(box(terrace['x'], -100, terrace['x'] + terrace['width'], 100))
    assert threshold.covers(facade_join), 'The threshold connector must reach the mapped slanted rear edge across the terrace width'
    crown_projection = unary_union([scale(Point(crown['x'], crown['y']).buffer(1), crown['radiusX'], crown['radiusY']) for crown in canopies])
    canopy_projection_overlap = pool_coping.intersection(crown_projection).area

    def crop(rings, margin, cell):
        points = np.array([point for ring in rings for point in ring])
        lo = np.floor((points.min(axis=0) - margin) / cell).astype(int) * cell
        hi = np.ceil((points.max(axis=0) + margin) / cell).astype(int) * cell
        values = [round(ground_en(e, n), 2) for n in range(lo[1], hi[1] + 1, cell) for e in range(lo[0], hi[0] + 1, cell)]
        corners = local([[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]])
        return {'originEN': lo.tolist(), 'columns': int((hi[0] - lo[0]) // cell + 1), 'rows': int((hi[1] - lo[1]) // cell + 1),
                'cellSize': cell, 'rowOrder': 'north-increasing', 'elevations': values,
                'outside': 'Clamp to crop edge; context buildings retain source base elevations.',
                'bounds': {'minX': float(corners[:, 0].min()), 'maxX': float(corners[:, 0].max()),
                           'minY': float(corners[:, 1].min()), 'maxY': float(corners[:, 1].max())}}

    terrain = crop([ordered], 12, 1)
    display_road = road.intersection(Point(center).buffer(170))
    assert display_road.geom_type == 'Polygon'
    # The scene builds one local-axis rectangle. Include observed crown extents
    # as well as masonry, then cover that complete rectangle in the rotated
    # native DTM frame. Cropping native point bounds alone can leave a rendered
    # corner outside the real raster and clamp uphill forest to an edge level.
    canopy_extent_points = [point for crown in canopies for point in
                            [[crown['x'] - crown['radiusX'], crown['y'] - crown['radiusY']],
                             [crown['x'] + crown['radiusX'], crown['y'] + crown['radiusY']]]]
    all_points = np.array([*[point for building in buildings for point in building['footprint']],
                           *local(display_road.exterior.coords).tolist(), *canopy_extent_points])
    bounds = {'minX': float(all_points[:, 0].min()), 'maxX': float(all_points[:, 0].max()),
              'minY': float(all_points[:, 1].min()), 'maxY': float(all_points[:, 1].max())}
    rendered_bounds = {key: value + (-12 if key.startswith('min') else 12) for key, value in bounds.items()}
    rendered_corners = [native(x, y) for x in [rendered_bounds['minX'], rendered_bounds['maxX']]
                        for y in [rendered_bounds['minY'], rendered_bounds['maxY']]]
    context_terrain = crop([rendered_corners], 4, 4)
    context_terrain.update({'purpose': 'rendering-only', 'sourceUrl': DTM_URL, 'sourceYear': 2024,
                            'renderedBoundsLocal': rendered_bounds,
                            'coverageNote': 'Native 4 m crop covers the complete rendered local rectangle, including every measured crown extent and the renderer 12 m margin.'})
    longitude, latitude = Transformer.from_crs(2180, 4326, always_xy=True).transform(*plot.centroid.coords[0])
    convergence = Proj('EPSG:2180').get_factors(longitude, latitude).meridian_convergence
    azimuth = math.degrees(math.atan2(uy[0], uy[1])) % 360
    sources = [
        {'title': 'GUGiK UUG — Jaśkowa Dolina 51 address', 'url': ADDRESS_URL,
         'details': f'Exact official address match retrieved {DATE}; point is inside parcel 492/2 and the selected LoD1 house footprint.'},
        {'title': 'GUGiK ULDK — ' + PARCEL, 'url': PARCEL_URL,
         'details': f'Official EPSG:2180 polygon retrieved {DATE}; computed area {plot.area:.2f} m². Geometry does not verify ownership.'},
        {'title': 'GUGiK ULDK — separate frontage strip 492/1', 'url': STRIP_URL,
         'details': f'Separate {strip.area:.2f} m² parcel between the modelled plot and street. Not included in site area; sale scope and access rights are unverified.'},
        {'title': 'GUGiK ULDK — Jaśkowa Dolina road parcel 1/1', 'url': STREET_URL,
         'details': 'Official road parcel is shown as context, separated from the modelled plot by parcel 492/1. Carriageway, gates and paving details are not surveyed.'},
        {'title': 'GUGiK 2024 3D buildings (LoD1)', 'url': ARCHIVE_URL,
         'details': 'Official footprints and median ALS roof/base elevations; tile ' + TILE + '. Native extract retained in data/jaskowa-dolina-source.json.'},
        {'title': 'GUGiK 1 m digital terrain model', 'url': DTM_URL,
         'details': 'Acquired 2024-09-30; native EPSG:2180 ground grid, PL-EVRF2007-NH. Separate 1 m analytical and 4 m context-rendering crops retain the rising forest terrain.'},
        *[{'title': 'GUGiK 2024 classified LiDAR — tile ' + key, 'url': url,
           'details': 'Acquired 2024-09-30. Class 6 covers the complete house and five selected neighboring roofs. Classes 3–5 support measured canopy aggregates within 120 m; no surveyed stems or species are inferred.'}
          for key, url in LIDAR_URLS.items()],
        {'title': 'GUGiK BDOT10k Gdańsk county', 'url': BDOT_URL,
         'details': 'Forest landcover polygons support the wooded rear context. The current national hydrography extract has no stream, canal or ditch feature within 200 m of the address and cannot locate the reported crossing.'},
        {'title': 'MARGO property listing MO04283',
         'url': 'https://ogloszenia.trojmiasto.pl/nieruchomosci-sprzedam-rynek-wtorny/dom-wolnostojacy-gdansk-wrzeszcz-ogl66136834.html',
         'details': 'Broker listing updated 2026-11-23 matches the supplied property description and reports Potok Jaśkowy crossing and forest backing. The retrieved text does not state number 51; its claims remain reported context, not independent exact-address verification. Advertised areas do not replace cadastral geometry.'},
    ]
    data = {'schemaVersion': 1, 'created': DATE, 'roofEvidence': '2024 LiDAR for house and five privacy targets; LoD1 median roofs for other context',
            'coordinates': {'localOriginEN': origin.tolist(), 'xUnitEN': ux.tolist(), 'yUnitEN': uy.tolist(),
                            'horizontalCRS': 'EPSG:2180', 'verticalDatum': 'PL-EVRF2007-NH', 'latitude': latitude, 'longitude': longitude,
                            'yGridAzimuth': azimuth, 'gridConvergenceDegrees': convergence, 'meridianConvergence': convergence,
                            'yTrueAzimuth': (azimuth + convergence) % 360},
            'site': {'id': 'jaskowa-dolina-51', 'address': 'Jaśkowa Dolina 51, Gdańsk Wrzeszcz Górny', 'district': 'Wrzeszcz Górny', 'streetLabel': 'JAŚKOWA DOLINA',
                     'sideLabels': {'left': 'SW', 'right': 'NE'},
                     'edgeLabels': {'front': 'Jaśkowa Dolina · SE', 'left': 'Neighbour boundary · SW', 'rear': 'Forest-side garden · NW', 'right': 'Neighbour boundary · NE'},
                     'viewLabels': {'garden': 'Rear garden', 'opposite': 'Jaśkowa Dolina', 'left': 'Left neighbour', 'right': 'Right neighbour'},
                     'frontLabel': 'Jaśkowa Dolina · SE', 'frontageLabel': 'plot edge adjoining separate frontage strip', 'planTopLabel': 'Jaśkowa Dolina',
                     'boundary': rnd(boundary), 'boundaryNames': ['front', 'left', 'left', 'rear', 'right'], 'parcels': [PARCEL],
                     'parcelAreas': [{'id': PARCEL, 'area': round(plot.area, 6)}], 'area': round(plot.area, 2),
                     'areaNote': 'The model uses mapped parcel 492/2: 935.20 m². Separate frontage strip 492/1 is 59.01 m² and is excluded. The reported approximately 990 m² listing figure does not establish sale scope; the matching listing text does not state number 51.',
                     'frontage': float(boundary[1, 0]), 'depth': float(boundary[:, 1].max()), 'frontSetback': float(hp[:, 1].min()),
                     'house': house, 'garage': None, 'rearMidpoint': rear, 'floorReference': {'xy': floor_xy, 'z': ground(*floor_xy)},
                     'overviewCamera': {'position': [0, -15, 100], 'target': [11, 25, 39],
                                        'label': 'Elevated street-side overview',
                                        'coordinates': 'Local x/y metres; z is absolute PL-EVRF2007-NH elevation.',
                                        'purpose': 'Authored opening presentation view above the measured crowns; retains all existing vegetation and does not change any analysis observer.'},
                     'observers': observers, 'terrace': terrace, 'pool': pool, 'jacuzzi': jacuzzi, 'furniture': furniture,
                     'approachPads': approach_pads, 'gardenRange': [rear[1], float(boundary[:, 1].max())],
                     'gardenBudgetScope': 'pool-and-jacuzzi', 'frontHedgeEnabled': True,
                     'frontAccessOpenings': [{'from': 9.6, 'to': 10.8, 'id': 'front-pedestrian-opening', 'kind': 'pedestrian', 'label': 'Proposed pedestrian opening'},
                                             {'from': 1.0, 'to': 4.0, 'id': 'front-vehicle-opening', 'kind': 'vehicle', 'label': 'Proposed side access opening'}],
                     'frontAccessNote': 'Concept 1.2 m pedestrian and 3.0 m side-access gaps are measured along the inset front hedge. Their positions and access rights over separate parcel 492/1 are unverified; gaps receive no screening credit.',
                     'defaultFloorHeight': .45, 'defaultGardenRaise': 0,
                     'defaultHedges': {'rear': 2.5, 'left': 2.5, 'right': 2.5, 'front': 1.6},
                     'floorHeightNote': 'The 0.45 m terrace/living-floor offset is an editable proposal; no measured interior floor levels have been supplied.',
                     'floorHeightEvidence': 'Unmeasured concept offset 0.45 m above the local 2024 DTM floor-reference point.',
                     'retainedBuildingIds': [],
                     'watercourseStatus': 'reported-unlocated',
                     'contextNote': 'Potok Jaśkowy is reported to cross this property. The matching broker listing does not state number 51, and the channel position, banks and levels have not been georeferenced here. No stream line or bridge is modelled; terrace, pool and route clearance from water remains unverified.',
                     'excludedAdjacentParcels': [{'id': STRIP, 'areaM2': strip.area, 'footprint': rnd(local(strip.exterior.coords)),
                         'reason': 'Ownership, sale inclusion and access rights are not established; excluded from the modelled parcel.'}],
                     'designNotes': ['The exact official address point lies within parcel 492/2 and the complete selected house footprint. The street is SE and the rear garden is NW.',
                                     'The 935.20 m² mapped parcel is used without scaling. Separate frontage strip 492/1 is 59.01 m²; the combined 994.21 m² does not establish common ownership or sale scope.',
                                     'The 9.0 × 3.2 m terrace, 10.0 × 3.5 m pool, 2.2 m jacuzzi, entrance paving, furnishings, hedge heights and access gaps are fitted provisional proposals.',
                                     'The terrace threshold connector meets the slanted mapped rear facade; the source house outline is retained.',
                                     'The 0.70 m bounding threshold connector spans the 0.04–0.60 m gap to the slanted rear facade across the terrace width. It is an unmeasured construction proposal, not a change to the house footprint.',
                                     'A 0.45 m floor offset and living observer position are illustrative and editable. No room arrangement, basement conversion or detailed interior plan is implied.',
                                     'No detached garage footprint is present inside the selected parcel in this LoD1 extract; small sheds and later alterations may be missing.',
                                     'The reported stream has no defensible georeferenced line in the available sources. Water clearance, excavation, crossings and retaining works require site survey and are excluded from this garden budget.',
                                     'Measured canopy groups on and around the plot are retained. The proposal does not authorize removal; stem positions and root protection need a field survey.']},
            'buildings': buildings, 'terrain': terrain, 'contextTerrain': context_terrain,
            'neighborhood': {'expanded': DATE, 'radiusM': 155, 'radius': 155, 'referenceXY': rnd(center_xy), 'referenceEN': rnd(center),
                             'bounds': bounds, 'boundsScope': 'Union of mapped building and clipped road footprints with measured canopy envelope extents; scene adds a 12 m rendering margin.',
                             'originalBuildingCount': len(buildings), 'addedBuildingCount': 0, 'totalBuildingCount': len(buildings),
                             'acrossStreetCount': sum(b['context']['streetSide'] == 'across-street' for b in buildings),
                             'originalBuildingIds': [b['id'] for b in buildings], 'addedBuildingIds': [], 'labelsById': {}, 'originalContextById': {},
                             'roads': [{'id': 'jaskowa-dolina-street', 'label': 'Jaśkowa Dolina', 'labelPosition': [11.0, -6.0], 'footprint': rnd(local(display_road.exterior.coords)), 'displayClipRadiusM': 170,
                                        'source': 'Official ULDK road parcel clipped to 170 m context radius; carriageway and paving detail are illustrative', 'parcel': STREET_PARCEL, 'sourceUrl': STREET_URL}],
                             'sourceUrl': ARCHIVE_URL, 'sourceTile': TILE, 'sourceSnapshot': 'data/jaskowa-dolina-source.json',
                             'selectionMethod': 'All LoD1 footprints within 155 m of the official parcel, excluding the house.',
                             'labelMethod': 'Measured direction and centroid distance; neighbouring address numbers are not inferred.',
                             'heightMethod': 'House and five privacy targets use class 6 LiDAR. Other context uses median LoD1 roofs.',
                             'analysisScope': 'Five nearby volumes are pre-sampled; all mapped neighbours can be inspected individually.',
                             'terrainScope': 'Native 1 m terrain is analytical; separate 4 m grid is for rendering.'},
            'sources': sources,
            'limitations': ['Official cadastral geometry is not ownership/title verification, boundary staking or a current land survey.',
                            'Parcel 492/1 is a separately mapped frontage strip, excluded from the 935.20 m² modelled site. Sale inclusion, ownership and access rights across it are unverified.',
                            'The 2024 footprints, roof returns and bare-ground model may differ from current conditions; context without roof samples is shown at LoD1 median height.',
                            'Potok Jaśkowy is reported to cross the plot, but no georeferenced axis or surveyed banks are available. Watercourse clearance is unverified for all proposals; no stream, bridge, culvert or bank geometry is invented.',
                            'Stream survey, crossing works, channel alteration, water-related excavation and retaining structures are excluded from the pool-and-jacuzzi garden budget.',
                            'The interior arrangement, floor offsets, windows, facade details, finishes, night occupation, terrace, pool, jacuzzi, furniture and access openings are assumptions or design proposals.',
                            'LiDAR canopy aggregates can combine several crowns and are not surveyed trunks or a tree census. Species, root zones and seasonal foliage density are unknown; existing on-plot crowns are not assumed removable.',
                            'Opaque proposed hedges omit foliage gaps. Blocked target rays describe one observer and selected building samples, not guaranteed privacy over the whole garden.',
                            'A fitted concept does not establish structural, drainage, utility, tree-removal or planning feasibility.'],
            'provenance': {'generator': 'scripts/build-jaskowa-data.py', 'sourceTile': TILE, 'houseOfficialId': HOUSE,
                           'rawClass6PointCounts': {key: value for key, value in counts.items() if value},
                           'frameDefinition': 'Origin at NE end of southeast-facing parcel edge; +x SW is physical left, +y perpendicular NW into the rear garden. East/North basis determinant −1.',
                           'addressRetrieved': DATE, 'parcelGeometryRetrieved': DATE, 'sourceSnapshot': 'data/jaskowa-dolina-source.json'}}
    data['contextParcels'] = [{'id': STRIP, 'label': 'Separate frontage strip 492/1 · sale/access unverified',
                               'boundary': rnd(local(strip.exterior.coords)), 'area': strip.area,
                               'includedInSite': False, 'saleScopeVerified': False, 'sourceUrl': STRIP_URL}]
    data['watercourses'] = []
    data['site']['vegetationClearanceStatus'] = 'survey-required'
    data['site']['proposalVegetationReview'] = {
        'poolCanopyProjectionOverlapM2': round(canopy_projection_overlap, 3),
        'method': 'Plan intersection of proposed pool coping and union of measured aggregate crown ellipses, including their 0.35 m visual padding.',
        'meaning': 'The provisional pool position reduces overlap with observed canopy envelopes. Remaining crown projection is not a surveyed trunk/root zone or permission for tree removal.'}
    data['site']['thresholdConnection'] = {
        'mappedFacadeJoin': rnd(facade_join.coords),
        'boundingDepthM': terrace['thresholdDepth'],
        'outsideHouseConnectorAreaM2': round(threshold.difference(house_polygon).area, 6),
        'status': 'proposed-unmeasured',
        'meaning': 'A rectangular bounding connector meets the slanted source facade; its overlapping part is hidden within the existing house volume.'}
    data['site']['designNotes'].append(f'The pool coping still intersects approximately {canopy_projection_overlap:.1f} m² of aggregate crown projection. This is a sampled envelope comparison, not a tree-removal or root-clearance assessment.')
    data['existingVegetation'] = {
        'schemaVersion': 1, 'generated': DATE, 'siteId': SITE_ID,
        'coordinates': data['coordinates'],
        'selection': {'centreXY': rnd(center_xy), 'radiusM': CANOPY_RADIUS, 'excludeProperty': False, 'acquired': ACQUIRED},
        'sources': [{'id': 'gugik-als-2024', 'provider': 'GUGiK', 'title': 'Classified airborne LiDAR, 2024-09-30',
                     'url': 'https://www.geoportal.gov.pl/pl/dane/dane-pomiarowe-lidar-lidar/',
                     'retrieved': DATE, 'acquired': ACQUIRED, 'classes': [3, 4, 5], 'nominalDensityPerM2': 12,
                     'tiles': [dict(meta, acquired=ACQUIRED, verticalDatum='PL-EVRF2007-NH') for meta in cloud_metadata.values()],
                     'terrain': {'url': DTM_URL, 'sha256': sha(dtm), 'spacingM': 1, 'datum': 'PL-EVRF2007-NH'}}],
        'derivation': {'rasterM': 1, 'minimumPointsPerCell': 3, 'minimumCanopyCellHeightM': 2.5,
                       'localMaximumFilterCells': 7, 'minimumPeakSpacingM': 7, 'minimumClusterPoints': 35,
                       'minimumClusterAreaM2': 4, 'topPercentile': 99.5, 'crownExtentPercentiles': [1, 99],
                       'crownExtentPaddingM': .35, 'method': 'Connected occupied 1 m vegetation cells; local height maxima; nearest-maximum partition within each component'},
        'counts': {'vegetationReturnsSelected': vegetation_count, 'canopyAggregates': len(canopies),
                   'centresOnParcel': sum(crown['centreOnParcel'] for crown in canopies), 'municipalInventoryRecords': 0},
        'limitations': ['A canopy aggregate may represent part of one crown or overlapping crowns from multiple trees; the count is not a tree census.',
                        'Canopy centres are not surveyed trunk positions; generated trunks and leaf forms are visual approximations and receive no trunk-screening credit.',
                        'Species and deciduous/evergreen identity cannot be established from these classified returns. Unknown groups use the app seasonal foliage assumption.',
                        'The scan was acquired 2024-09-30; later growth, removals and planting are not represented.',
                        'Crown extents and top are robust sampled envelopes, with 0.35 m visual padding; foliage gaps and root protection areas are not measured.',
                        'On-plot observations remain present. A proposed excavation does not establish permission to remove trees or clearance from roots.'],
        'canopies': canopies, 'inventory': []}
    bdot_path = evidence_file('bdot-jaskowa-context.json')
    bdot = json.loads(bdot_path.read_text())
    stream_evidence_path = evidence_file('jaskowa-environment-evidence.json')
    stream_evidence = json.loads(stream_evidence_path.read_text())
    snapshot = {'provider': 'Główny Urząd Geodezji i Kartografii (GUGiK)', 'created': DATE, 'horizontalCRS': 'EPSG:2180', 'verticalDatum': 'PL-EVRF2007-NH',
                'address': {'url': ADDRESS_URL, 'response': address_response, 'responseSha256': sha(address_path)},
                'parcels': [{'id': PARCEL, 'url': PARCEL_URL, 'geometryWKT': plot.wkt, 'areaM2': plot.area, 'responseSha256': sha(parcel_path)}],
                'excludedAdjacentParcels': [{'id': STRIP, 'url': STRIP_URL, 'geometryWKT': strip.wkt, 'areaM2': strip.area, 'responseSha256': sha(strip_path), 'reason': 'Ownership, sale inclusion and access rights unverified; excluded from modelled area.'}],
                'roads': [{'parcel': STREET_PARCEL, 'url': STREET_URL, 'geometryWKT': road.wkt, 'responseSha256': sha(street_path)}],
                'buildingSource': {'url': ARCHIVE_URL, 'archiveSha256': sha(archive), 'tile': TILE, 'tileSha256': hashlib.sha256(xml).hexdigest()},
                'terrainSource': {'url': DTM_URL, 'sha256': sha(dtm), 'sourceYear': 2024, 'acquired': ACQUIRED, 'cellSizeM': 1},
                'lidarSources': cloud_metadata, 'rawClass6PointCounts': {key: value for key, value in counts.items() if value},
                'buildings': raw, 'forestAndHydrographyContext': bdot, 'reportedStreamEvidence': stream_evidence,
                'vegetationDerivation': {key: value for key, value in data['existingVegetation'].items() if key != 'canopies'},
                'attribution': 'Derived from public GUGiK UUG, ULDK, LoD1, DTM and LiDAR products.',
                'modelledFeatures': 'Interior floor offset, observer positions, gates, paving, terrace, pool, jacuzzi, furniture, facade openings, lighting and hedges are illustrative proposals.'}
    # Preserve the verbatim small authoritative responses, source service
    # indices and a native XML feature subset. Large archives stay outside git;
    # full archive/tile hashes and URLs make the extracted records traceable.
    args.raw_output.mkdir(parents=True, exist_ok=True)
    files = {'address.json': address_path, 'parcel-492-2.txt': parcel_path,
             'parcel-492-1.txt': strip_path, 'road-parcel.txt': street_path}
    for name in ['dtm-index.html', 'lidar-index.html', 'dtm-index-url.txt', 'lidar-index-url.txt',
                 'bdot-jaskowa-context.json', 'jaskowa-environment-evidence.json',
                 'jaskowa-orthophoto.png', 'gdansk-landuse-map.png',
                 'gdansk-wms-capabilities.xml', 'isok-hydro-capabilities.xml']:
        if evidence_file(name).exists():
            files[name] = evidence_file(name)
    raw_manifest = []
    for name, source in files.items():
        destination = args.raw_output / name
        if source.resolve() != destination.resolve():
            shutil.copyfile(source, destination)
        raw_manifest.append({'file': name, 'sha256': sha(destination), 'bytes': destination.stat().st_size})
    selected_ids = {building['officialId'] for building in raw}
    source_tree = ET.fromstring(xml)
    subset = ET.Element('sourceExtract', {'sourceTile': TILE, 'sourceArchive': ARCHIVE_URL,
                                         'selection': 'Native LoD1 Building elements within 155 m of parcel 492/2'})
    for element in source_tree.findall('.//b:Building', NS):
        if element.attrib.get('{' + NS['g'] + '}id') in selected_ids:
            subset.append(element)
    subset_path = args.raw_output / 'lod1-native-buildings.xml'
    ET.ElementTree(subset).write(subset_path, encoding='utf-8', xml_declaration=True)
    raw_manifest.append({'file': subset_path.name, 'sha256': sha(subset_path), 'bytes': subset_path.stat().st_size,
                         'meaning': 'Verbatim source feature values; XML namespace serialization may differ from original archive bytes.'})
    snapshot['rawSourceDirectory'] = str(args.raw_output)
    snapshot['rawSourceFiles'] = raw_manifest
    (args.raw_output / 'manifest.json').write_text(json.dumps({'created': DATE, 'files': raw_manifest}, ensure_ascii=False, indent=2) + '\n')
    for path, obj in [(args.output, data), (args.source_snapshot, snapshot)]:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(json.dumps({'output': str(args.output), 'area': data['site']['area'], 'houseFootprintArea': house_polygon.area,
                      'frontage': data['site']['frontage'], 'depth': data['site']['depth'], 'rearBearing': data['coordinates']['yTrueAzimuth'],
                      'houseRoofTop': house['roofTopZ'], 'canopies': data['existingVegetation']['counts'], 'contextBuildings': len(buildings), 'acrossStreet': data['neighborhood']['acrossStreetCount'],
                      'terrainRange': [min(terrain['elevations']), max(terrain['elevations'])],
                      'targets': [(b['index'], b['label'], len(b['samples'])) for b in buildings if b['kind'] == 'target'],
                      'roofCounts': {key: value for key, value in counts.items() if value}}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
