#!/usr/bin/env python3
"""Rebuild Emilii Plater 43 from official address, parcel, LoD1, DTM and LiDAR data.

Requires numpy, pyproj, shapely and laspy[lazrs]. Large originals remain outside
git. The compact source snapshot records native geometry and file SHA-256 hashes.

Example, from garden-lab:
  python scripts/build-plater-data.py --source-dir /tmp/plater-sources \
    --shared-source-dir /tmp/gdansk-sources --download

The 467.72683 m2 ULDK parcel is never resized to a listing or registry area.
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
from shapely.ops import unary_union

DATE = '2026-12-01'
PARCEL = '226101_1.0034.250'
STREET_PARCEL = '226101_1.0034.246'
HOUSE = 'ID-2261-26BC7443-1A3F-FAF6-E053-CA2BA8C0FAE4'
TILE = '2261_N-34-50-c-d-1-1.gml'
ADDRESS_URL = 'https://services.gugik.gov.pl/uug?request=GetAddress&address=Gda%C5%84sk%2C+Emilii+Plater+43'
PARCEL_URL = 'https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0034.250&result=geom_wkt&srid=2180'
STREET_URL = 'https://uldk.gugik.gov.pl/?request=GetParcelByXY&xy=475996%2C727035%2C2180&result=id%2Cgeom_wkt&srid=2180'
ARCHIVE_URL = 'https://opendata.geoportal.gov.pl/InneDane/Budynki3D/LOD1/2024/22/2261.zip'
DTM_URL = 'https://opendata.geoportal.gov.pl/NumDaneWys/NMT/81008/81008_1561323_N-34-50-C-d-1-1.asc'
LIDAR_URLS = {
    '1559924': 'https://opendata.geoportal.gov.pl/NumDaneWys/DanePomiaroweLAZ/81005/81005_1559924_N-34-50-C-d-1-1-1-3.laz',
    '1559930': 'https://opendata.geoportal.gov.pl/NumDaneWys/DanePomiaroweLAZ/81005/81005_1559930_N-34-50-C-d-1-1-3-1.laz',
}
ORTHO_URL = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/HighResolution'
NS = {'b': 'http://www.opengis.net/citygml/building/2.0', 'g': 'http://www.opengis.net/gml',
      'a': 'http://www.opengis.net/citygml/generics/2.0'}
TARGETS = {
    'ID-2261-26BC7443-17CA-FAF6-E053-CA2BA8C0FAE4': (1, 'Left neighbour · ESE'),
    'ID-2261-26BC7443-1CB2-FAF6-E053-CA2BA8C0FAE4': (3, 'Right neighbour · WNW'),
    'ID-2261-26BC7443-4444-FAF6-E053-CA2BA8C0FAE4': (8, 'Large rear building · SSW'),
    'ID-2261-26BC7443-196F-FAF6-E053-CA2BA8C0FAE4': (9, 'Across Emilii Plater · NNE'),
    'ID-2261-26BC7443-250C-FAF6-E053-CA2BA8C0FAE4': (12, 'Across Emilii Plater · ENE'),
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', type=Path, required=True)
    parser.add_argument('--shared-source-dir', type=Path, required=True)
    parser.add_argument('--output', type=Path, default=Path('data/emilii-plater-43.json'))
    parser.add_argument('--source-snapshot', type=Path, default=Path('data/emilii-plater-source.json'))
    parser.add_argument('--download', action='store_true')
    args = parser.parse_args()
    base, shared = args.source_dir, args.shared_source_dir
    address_path = fetch(base / 'address-uug.json', ADDRESS_URL, args.download)
    parcel_path = fetch(base / 'parcel-250.txt', PARCEL_URL, args.download)
    street_path = fetch(base / 'street-parcel-point.txt', STREET_URL, args.download)
    archive = fetch(shared / 'gdansk_lod1_2024.zip', ARCHIVE_URL, args.download)
    dtm = fetch(shared / 'gdansk_dtm_2024.asc', DTM_URL, args.download)
    laz_paths = {key: fetch(shared / f'gdansk_lidar_{key}.laz', url, args.download) for key, url in LIDAR_URLS.items()}
    address_response = json.loads(address_path.read_text())
    address = next(value for value in address_response['results'].values()
                   if value['city'] == 'Gdańsk' and value['street'] == 'Emilii Plater' and value['number'] == '43')
    assert float(address['accuracy']) == 1
    address_en = np.array([float(address['x']), float(address['y'])])
    plot, road = read_polygon(parcel_path), read_polygon(street_path)
    assert plot.is_valid and 467 < plot.area < 468 and plot.covers(Point(address_en))
    assert STREET_PARCEL in street_path.read_text()

    # Street-facing north/northeast edge. +x points ESE (physical left), +y SSW.
    origin = np.array([475988.680868377, 727031.50297756])
    front_left = np.array([476003.732758177, 727025.162622061])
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
    assert len(boundary) == 5 and abs(boundary[1, 1]) < 1e-7
    assert abs(road.boundary.intersection(LineString([origin, front_left])).length - np.linalg.norm(front_left - origin)) < .001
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
    assert set(TARGETS) <= {b['officialId'] for b in raw}
    roof_sources = [b for b in raw if b['officialId'] == HOUSE or b['officialId'] in TARGETS]
    clouds = {b['officialId']: [] for b in roof_sources}
    cloud_metadata = {}
    coverage_boxes = []
    for key, path in laz_paths.items():
        with laspy.open(path) as source:
            bounds = {'min': source.header.mins.tolist(), 'max': source.header.maxs.tolist(),
                      'pointCount': source.header.point_count}
            cloud_metadata[key] = {'url': LIDAR_URLS[key], 'sha256': sha(path), 'bounds': bounds}
            coverage_boxes.append(box(*source.header.mins[:2], *source.header.maxs[:2]))
            for chunk in source.chunk_iterator(1_000_000):
                selected = np.asarray(chunk.classification) == 6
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
    coverage = unary_union(coverage_boxes)
    for building in roof_sources:
        assert coverage.covers(Polygon(building['footprintEN'])), 'A target roof lies outside the downloaded source coverage'

    center = np.array(Polygon(own['footprintEN']).centroid.coords[0])
    center_xy = local(center)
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
            index, label, kind = 0, 'Emilii Plater 43', 'house'
        elif target:
            index, label = target
            kind = 'target'
        else:
            index, kind = next_index, 'context'
            label = f'{"Across Emilii Plater" if side == "across-street" else "Mapped neighbour"} · {compass} · {np.linalg.norm(centroid - center_xy):.0f} m'
            next_index += 1
        parts = clouds.get(oid, [])
        cloud = np.unique(np.concatenate(parts), axis=0) if parts else np.empty((0, 3))
        if is_house or target:
            assert len(cloud) > 50, f'Missing target roof evidence: {oid}'
        counts[oid] = len(cloud)
        roof = local(thin_max(cloud, .65 if is_house else 1.4 if index == 8 else .9)) if len(cloud) else np.empty((0, 3))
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
    rear_edge = max(((a, b) for a, b in zip(hp, hp[1:]) if min(a[1], b[1]) > 15.1),
                    key=lambda pair: np.linalg.norm(pair[1] - pair[0]))
    house['rearEdge'] = rnd(sorted(rear_edge, key=lambda p: p[0]))
    rear = [float((hp[:, 0].min() + hp[:, 0].max()) / 2), float(hp[:, 1].max())]
    floor_xy = [rear[0], rear[1] + .7]
    terrace = {'x': 4.1, 'y': rear[1], 'width': 7.7, 'depth': 3.6, 'maxDepth': 5.2, 'thresholdDepth': 1.1,
               'stairOffset': 3.7, 'stairWidth': 2.8}
    pool = {'x': 1.5, 'y': 19.4, 'width': 2.2, 'length': 7.3}
    jacuzzi = {'x': 4.45, 'y': rear[1] + 1.0, 'width': 2.2, 'length': 2.2}
    furniture = {'loungers': [[6.5, 22.4], [7.65, 22.4]],
                 'dining': {'x': 11.3, 'y': 23.1, 'width': 3.2, 'length': 3.0},
                 'path': [[9.0, 21.3], [9.0, 22.5], [9.0, 23.7], [9.0, 24.9]]}
    approach_pads = [{'x': 6.7, 'y': .2, 'width': 1.2, 'length': 4.95},
                     {'x': 12.8, 'y': .2, 'width': 3.0, 'length': 8.0}]
    observers = {'sofa': [6.8, 13.8], 'standing': [6.8, 13.8], 'garden': [10.7, 26.8], 'front': [7.3, 2.3]}

    def rect(x, y, width, length):
        return box(x, y, x + width, y + length)

    pool_coping = rect(pool['x'] - .28, pool['y'] - .28, pool['width'] + .56, pool['length'] + .56)
    deck = rect(terrace['x'], terrace['y'], terrace['width'], terrace['depth'])
    assert local_plot.covers(pool_coping) and not house_polygon.intersects(pool_coping) and not deck.intersects(pool_coping)
    assert local_plot.covers(rect(terrace['x'], terrace['y'] - 1.1, terrace['width'], terrace['depth'] + 1.1))
    assert deck.covers(rect(**jacuzzi))
    for pad in [*approach_pads, furniture['dining']]:
        assert local_plot.covers(rect(**pad)) and not house_polygon.intersects(rect(**pad))
    for x, y in furniture['loungers']:
        assert local_plot.covers(rect(x, y, .9, 2.05))
    for name, point in observers.items():
        assert local_plot.covers(Point(point))
        assert house_polygon.covers(Point(point)) if name in ['sofa', 'standing'] else not house_polygon.covers(Point(point))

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
    context_terrain = crop([b['footprintEN'] for b in raw], 12, 4)
    context_terrain.update({'purpose': 'rendering-only', 'sourceUrl': DTM_URL, 'sourceYear': 2024})
    longitude, latitude = Transformer.from_crs(2180, 4326, always_xy=True).transform(*center)
    convergence = Proj('EPSG:2180').get_factors(longitude, latitude).meridian_convergence
    azimuth = math.degrees(math.atan2(uy[0], uy[1])) % 360
    all_points = np.array([p for b in buildings for p in b['footprint']])
    bounds = {'minX': float(all_points[:, 0].min()), 'maxX': float(all_points[:, 0].max()),
              'minY': float(all_points[:, 1].min()), 'maxY': float(all_points[:, 1].max())}
    sources = [
        {'title': 'GUGiK UUG — Emilii Plater 43 address', 'url': ADDRESS_URL,
         'details': f'Exact official address match retrieved {DATE}; point is inside parcel 250 and the selected LoD1 house footprint.'},
        {'title': 'GUGiK ULDK — ' + PARCEL, 'url': PARCEL_URL,
         'details': f'Official EPSG:2180 polygon retrieved {DATE}; computed area {plot.area:.2f} m². Geometry does not verify ownership.'},
        {'title': 'GUGiK ULDK — Emilii Plater street parcel 246', 'url': STREET_URL,
         'details': 'Official street parcel shares the complete front plot edge. Carriageway, gates and paving details are not surveyed.'},
        {'title': 'GUGiK 2024 3D buildings (LoD1)', 'url': ARCHIVE_URL,
         'details': 'Official footprints and median ALS roof/base elevations; tile ' + TILE + '. Native extract retained in data/emilii-plater-source.json.'},
        {'title': 'GUGiK 1 m digital terrain model', 'url': DTM_URL,
         'details': '2024 native EPSG:2180 ground grid, PL-EVRF2007-NH. Separate 1 m analytical and 4 m context-rendering crops.'},
        *[{'title': 'GUGiK 2024 LiDAR roof returns — tile ' + key, 'url': url,
           'details': 'Class 6 roof returns from two adjacent tiles cover the whole house and five selected neighboring footprints; maxima per plan voxel retain sampled roof edges.'}
          for key, url in LIDAR_URLS.items()],
        {'title': 'GUGiK official orthophoto', 'url': ORTHO_URL,
         'details': 'Cross-check of the NNE street frontage, SSW rear garden and existing building arrangement. Vegetation and facade details are not separately surveyed.'},
    ]
    data = {'schemaVersion': 1, 'created': DATE, 'roofEvidence': '2024 LiDAR for house and five privacy targets; LoD1 median roofs for other context',
            'coordinates': {'localOriginEN': origin.tolist(), 'xUnitEN': ux.tolist(), 'yUnitEN': uy.tolist(),
                            'horizontalCRS': 'EPSG:2180', 'verticalDatum': 'PL-EVRF2007-NH', 'latitude': latitude, 'longitude': longitude,
                            'yGridAzimuth': azimuth, 'gridConvergenceDegrees': convergence, 'meridianConvergence': convergence,
                            'yTrueAzimuth': (azimuth + convergence) % 360},
            'site': {'id': 'emilii-plater-43', 'address': 'Emilii Plater 43, Gdańsk Brzeźno', 'streetLabel': 'EMILII PLATER',
                     'sideLabels': {'left': 'ESE', 'right': 'WNW'},
                     'edgeLabels': {'front': 'Emilii Plater · NNE', 'left': 'Neighbour boundary · ESE', 'rear': 'Rear garden · SSW', 'right': 'Neighbour boundary · WNW'},
                     'viewLabels': {'garden': 'Rear garden', 'opposite': 'Emilii Plater', 'left': 'Left neighbour', 'right': 'Right neighbour'},
                     'frontLabel': 'Emilii Plater · NNE', 'frontageLabel': 'street-facing plot edge', 'planTopLabel': 'Emilii Plater',
                     'boundary': rnd(boundary), 'boundaryNames': ['front', 'left', 'rear', 'right'], 'parcels': [PARCEL],
                     'parcelAreas': [{'id': PARCEL, 'area': round(plot.area, 6)}], 'area': round(plot.area, 2),
                     'frontage': float(boundary[1, 0]), 'depth': float(boundary[:, 1].max()), 'frontSetback': float(hp[:, 1].min()),
                     'house': house, 'garage': None, 'rearMidpoint': rear, 'floorReference': {'xy': floor_xy, 'z': ground(*floor_xy)},
                     'observers': observers, 'terrace': terrace, 'pool': pool, 'jacuzzi': jacuzzi, 'furniture': furniture,
                     'approachPads': approach_pads, 'gardenRange': [rear[1], float(boundary[:, 1].max())],
                     'gardenBudgetScope': 'pool-and-jacuzzi', 'frontHedgeEnabled': True,
                     'frontAccessOpenings': [{'from': 6.2, 'to': 7.4, 'id': 'front-pedestrian-opening', 'kind': 'pedestrian', 'label': 'Proposed pedestrian opening'},
                                             {'from': 12.3, 'to': 15.3, 'id': 'front-vehicle-opening', 'kind': 'vehicle', 'label': 'Proposed side access opening'}],
                     'frontAccessNote': 'Concept 1.2 m pedestrian and 3.0 m side-access gaps, measured along the inset front hedge; their positions are unverified and receive no screening credit.',
                     'defaultFloorHeight': .65, 'defaultGardenRaise': 0,
                     'defaultHedges': {'rear': 2.5, 'left': 2.5, 'right': 2.5, 'front': 1.6},
                     'floorHeightNote': 'The 0.65 m terrace/living-floor offset is an editable proposal; no measured interior floor levels have been supplied.',
                     'floorHeightEvidence': 'Unmeasured concept offset 0.65 m above the local 2024 DTM floor-reference point.',
                     'designNotes': ['The official address point lies within parcel 250 and the complete selected house footprint. The street is NNE and the rear garden is SSW.',
                                     'The 467.73 m² mapped parcel is used without scaling to advertised or registry area figures.',
                                     'The 7.7 × 3.6 m terrace, 7.3 × 2.2 m pool, 2.2 m jacuzzi, entrance paving, furnishings, hedge heights and access gaps are fitted design proposals.',
                                     'The terrace threshold bridge spans the mapped stepped rear facade; the house outline is retained.',
                                     'A 0.65 m floor offset and living observer position are illustrative and editable. No room arrangement or detailed interior plan is implied.',
                                     'No detached garage footprint is present inside the selected parcel in this LoD1 extract; small sheds and later alterations may be missing.']},
            'buildings': buildings, 'terrain': terrain, 'contextTerrain': context_terrain,
            'neighborhood': {'expanded': DATE, 'radiusM': 155, 'radius': 155, 'referenceXY': rnd(center_xy), 'referenceEN': rnd(center),
                             'bounds': bounds, 'originalBuildingCount': len(buildings), 'addedBuildingCount': 0, 'totalBuildingCount': len(buildings),
                             'acrossStreetCount': sum(b['context']['streetSide'] == 'across-street' for b in buildings),
                             'originalBuildingIds': [b['id'] for b in buildings], 'addedBuildingIds': [], 'labelsById': {}, 'originalContextById': {},
                             'roads': [{'id': 'emilii-plater-street', 'label': 'Emilii Plater', 'labelPosition': [8, -6], 'footprint': rnd(local(road.exterior.coords)),
                                        'source': 'Official ULDK street parcel; carriageway and paving detail are illustrative', 'parcel': STREET_PARCEL, 'sourceUrl': STREET_URL}],
                             'sourceUrl': ARCHIVE_URL, 'sourceTile': TILE, 'sourceSnapshot': 'data/emilii-plater-source.json',
                             'selectionMethod': 'All LoD1 footprints within 155 m of the official parcel, excluding the house.',
                             'labelMethod': 'Measured direction and centroid distance; neighbouring address numbers are not inferred.',
                             'heightMethod': 'House and five privacy targets use class 6 LiDAR. Other context uses median LoD1 roofs.',
                             'analysisScope': 'Five nearby volumes are pre-sampled; all mapped neighbours can be inspected individually.',
                             'terrainScope': 'Native 1 m terrain is analytical; separate 4 m grid is for rendering.'},
            'sources': sources,
            'limitations': ['Official cadastral geometry is not ownership/title verification, boundary staking or a current land survey.',
                            'The 2024 footprints, roof returns and bare-ground model may differ from current conditions; context without roof samples is shown at LoD1 median height.',
                            'The interior arrangement, floor offsets, windows, finishes, night occupation, terrace, pool, jacuzzi, furniture and access openings are assumptions or design proposals.',
                            'Existing vegetation visible on the orthophoto has not been reconstructed as surveyed screening; opaque new hedges omit foliage gaps.',
                            'Blocked target rays describe one observer and selected building samples, not guaranteed privacy over the whole garden.',
                            'A fitted concept does not establish structural, drainage, utility or planning feasibility.'],
            'provenance': {'generator': 'scripts/build-plater-data.py', 'sourceTile': TILE, 'houseOfficialId': HOUSE,
                           'rawClass6PointCounts': {key: value for key, value in counts.items() if value},
                           'frameDefinition': 'Origin at WNW end of the NNE street frontage; +x ESE is physical left, +y perpendicular SSW into rear garden. East/North basis determinant −1.',
                           'addressRetrieved': DATE, 'parcelGeometryRetrieved': DATE, 'sourceSnapshot': 'data/emilii-plater-source.json'}}
    snapshot = {'provider': 'Główny Urząd Geodezji i Kartografii (GUGiK)', 'created': DATE, 'horizontalCRS': 'EPSG:2180', 'verticalDatum': 'PL-EVRF2007-NH',
                'address': {'url': ADDRESS_URL, 'response': address_response, 'responseSha256': sha(address_path)},
                'parcels': [{'id': PARCEL, 'url': PARCEL_URL, 'geometryWKT': plot.wkt, 'areaM2': plot.area, 'responseSha256': sha(parcel_path)}],
                'roads': [{'parcel': STREET_PARCEL, 'url': STREET_URL, 'geometryWKT': road.wkt, 'responseSha256': sha(street_path)}],
                'buildingSource': {'url': ARCHIVE_URL, 'archiveSha256': sha(archive), 'tile': TILE, 'tileSha256': hashlib.sha256(xml).hexdigest()},
                'terrainSource': {'url': DTM_URL, 'sha256': sha(dtm), 'sourceYear': 2024, 'cellSizeM': 1},
                'lidarSources': cloud_metadata, 'rawClass6PointCounts': {key: value for key, value in counts.items() if value},
                'buildings': raw, 'attribution': 'Derived from public GUGiK UUG, ULDK, LoD1, DTM and LiDAR products.',
                'modelledFeatures': 'Interior floor offset, observer positions, gates, paving, terrace, pool, jacuzzi, furniture, facade openings, lighting and hedges are illustrative proposals.'}
    for path, obj in [(args.output, data), (args.source_snapshot, snapshot)]:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(json.dumps({'output': str(args.output), 'area': data['site']['area'], 'houseFootprintArea': house_polygon.area,
                      'frontage': data['site']['frontage'], 'depth': data['site']['depth'], 'rearBearing': data['coordinates']['yTrueAzimuth'],
                      'houseRoofTop': house['roofTopZ'], 'contextBuildings': len(buildings), 'acrossStreet': data['neighborhood']['acrossStreetCount'],
                      'terrainRange': [min(terrain['elevations']), max(terrain['elevations'])],
                      'targets': [(b['index'], b['label'], len(b['samples'])) for b in buildings if b['kind'] == 'target'],
                      'roofCounts': {key: value for key, value in counts.items() if value}}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
