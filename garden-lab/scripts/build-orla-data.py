#!/usr/bin/env python3
"""Build Orla 1 from official address, parcel, LoD1, DTM and LiDAR records.

Requires numpy, pyproj, shapely and laspy[lazrs]. Large originals remain outside
git. The output source snapshot retains native coordinates and source hashes.
Garden furniture, paving, terrace, pool and floor offset are explicit proposals.

Example:
  python scripts/build-orla-data.py --source-dir /tmp/orla-1 \
    --shared-source-dir /tmp/gdansk-originals --download
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

import laspy
import numpy as np
from pyproj import Proj, Transformer
from shapely import wkt
from shapely.geometry import Point, Polygon

DATE = '2026-12-01'
PARCEL = '226101_1.0034.197'
HOUSE = 'ID-2261-26BC7443-22B9-FAF6-E053-CA2BA8C0FAE4'
OUTBUILDING = 'ID-2261-26BC7443-65BA-FAF6-E053-CA2BA8C0FAE4'
TILE = '2261_N-34-50-c-d-1-1.gml'
URLS = {
    'address': 'https://services.gugik.gov.pl/uug?' + urllib.parse.urlencode({'request': 'GetAddress', 'address': 'Gdańsk, Orla 1'}),
    'parcel': f'https://uldk.gugik.gov.pl/?request=GetParcelById&id={PARCEL}&result=geom_wkt&srid=2180',
    'buildings': 'https://opendata.geoportal.gov.pl/InneDane/Budynki3D/LOD1/2024/22/2261.zip',
    'terrain': 'https://opendata.geoportal.gov.pl/NumDaneWys/NMT/81008/81008_1561323_N-34-50-C-d-1-1.asc',
    'lidar': 'https://opendata.geoportal.gov.pl/NumDaneWys/DanePomiaroweLAZ/81005/81005_1559925_N-34-50-C-d-1-1-1-4.laz',
    'orthophoto': 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/HighResolution',
}
TARGETS = {
    'ID-2261-26BC7442-D50F-FAF6-E053-CA2BA8C0FAE4': (1, 'Rear neighbour · west'),
    'ID-2261-26BC7443-2378-FAF6-E053-CA2BA8C0FAE4': (3, 'Right neighbour · north'),
    'ID-2261-26BC7443-22AF-FAF6-E053-CA2BA8C0FAE4': (8, 'Left neighbour · south'),
    'ID-2261-26BC7443-448A-FAF6-E053-CA2BA8C0FAE4': (9, 'Apartment building across Orla · east'),
    'ID-2261-26BC7443-23D8-FAF6-E053-CA2BA8C0FAE4': (12, 'Rear-right neighbour · northwest'),
}
NS = {'b': 'http://www.opengis.net/citygml/building/2.0', 'g': 'http://www.opengis.net/gml', 'a': 'http://www.opengis.net/citygml/generics/2.0'}


def sha(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        while chunk := stream.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def fetch(path, url, download):
    if not path.exists():
        if not download:
            raise FileNotFoundError(f'{path}; obtain {url} or pass --download')
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(path.suffix + '.part')
        with urllib.request.urlopen(url, timeout=90) as response, temporary.open('wb') as stream:
            while chunk := response.read(1024 * 1024):
                stream.write(chunk)
        temporary.replace(path)
    return path


def inside(x, y, ring):
    result = np.zeros(np.shape(x), dtype=bool)
    for a, b in zip(ring, ring[1:]):
        result ^= ((a[1] > y) != (b[1] > y)) & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] + 1e-99) + a[0])
    return result


def thin(points, cell):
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
    parser.add_argument('--output', type=Path, default=Path('data/orla-1.json'))
    parser.add_argument('--source-snapshot', type=Path, default=Path('data/orla-source.json'))
    parser.add_argument('--download', action='store_true')
    args = parser.parse_args()
    paths = {
        'address': args.source_dir / 'address-uug.json',
        'parcel': args.source_dir / 'parcel-197.txt',
        'buildings': args.shared_source_dir / 'gdansk_lod1_2024.zip',
        'terrain': args.shared_source_dir / 'gdansk_dtm_2024.asc',
        'lidar': args.shared_source_dir / 'gdansk_lidar_1559925.laz',
    }
    for key, path in paths.items():
        fetch(path, URLS[key], args.download)

    address_record = json.loads(paths['address'].read_text())
    address = address_record['results']['1']
    assert (address['city'], address['street'], address['number']) == ('Gdańsk', 'Orla', '1')
    assert float(address['accuracy']) == 1
    address_en = np.array([float(address['x']), float(address['y'])])
    parcel_text = paths['parcel'].read_text()
    plot = wkt.loads(re.search(r'POLYGON.*', parcel_text).group(0))
    assert plot.is_valid and abs(plot.area - 669.156427) < .001
    assert plot.covers(Point(address_en)), 'The exact official address must lie in parcel 197'

    # Orla is east of this long plot. Starting at the NE street corner, +x runs
    # south (physical left looking into the garden), +y west into the garden.
    ring = np.array(plot.exterior.coords[:-1])
    assert len(ring) == 6
    origin, front_left = ring[1], ring[0]
    ux = (front_left - origin) / np.linalg.norm(front_left - origin)
    uy = np.array([ux[1], -ux[0]])
    ordered = np.array([ring[i] for i in [1, 0, 5, 4, 3, 2, 1]])

    def local(points):
        points = np.asarray(points)
        delta = points[..., :2] - origin
        xy = np.stack([delta @ ux, delta @ uy], axis=-1)
        return np.concatenate([xy, points[..., 2:]], axis=-1) if points.shape[-1] > 2 else xy

    def native(x, y):
        return origin + x * ux + y * uy

    def rnd(value):
        return np.round(value, 8).tolist()

    boundary = local(ordered)
    local_plot = Polygon(boundary)
    assert np.linalg.det([ux, uy]) < 0 and abs(boundary[1, 1]) < 1e-7
    with paths['terrain'].open() as stream:
        header = {k.lower(): float(v) for k, v in (stream.readline().split() for _ in range(6))}
        grid = np.loadtxt(stream)[::-1]

    def ground_en(east, north):
        x = (east - header['xllcenter']) / header['cellsize']
        y = (north - header['yllcenter']) / header['cellsize']
        ix, iy = math.floor(x), math.floor(y)
        dx, dy = x - ix, y - iy
        values = grid[iy:iy + 2, ix:ix + 2]
        if values.shape != (2, 2) or np.any(values == header['nodata_value']):
            raise ValueError('Missing DTM coverage; no synthetic terrain is substituted')
        return float((1 - dy) * ((1 - dx) * values[0, 0] + dx * values[0, 1]) + dy * ((1 - dx) * values[1, 0] + dx * values[1, 1]))

    def ground(x, y):
        return ground_en(*native(x, y))

    with zipfile.ZipFile(paths['buildings']) as archive:
        xml = archive.read(TILE)
    raw = []
    for element in ET.fromstring(xml).findall('.//b:Building', NS):
        pos = element.find('.//g:surfaceMember/g:Polygon/g:exterior/g:LinearRing/g:posList', NS)
        if pos is None:
            continue
        xyz = np.array(list(map(float, pos.text.split()))).reshape(-1, 3)
        footprint = Polygon(xyz[:, :2])
        distance = footprint.distance(plot)
        if distance > 145:
            continue
        attrs = {a.attrib['name']: a.find('a:value', NS).text for a in element.findall('a:stringAttribute', NS)}
        raw.append({'officialId': element.attrib['{' + NS['g'] + '}id'], 'footprintEN': xyz[:, :2].tolist(),
                    'baseZ': float(xyz[0, 2]), 'measuredHeight': float(element.find('b:measuredHeight', NS).text),
                    'attributes': attrs, 'distanceToPlot': distance})
    raw.sort(key=lambda b: (b['distanceToPlot'], b['officialId']))
    own = next(b for b in raw if b['officialId'] == HOUSE)
    outbuilding = next(b for b in raw if b['officialId'] == OUTBUILDING)
    assert Polygon(own['footprintEN']).covers(Point(address_en))
    assert plot.covers(Polygon(own['footprintEN'])) and plot.covers(Polygon(outbuilding['footprintEN']))
    assert set(TARGETS) <= {b['officialId'] for b in raw}
    sampled_ids = {HOUSE, OUTBUILDING, *TARGETS}
    sampled = [b for b in raw if b['officialId'] in sampled_ids]
    clouds = {b['officialId']: [] for b in sampled}
    with laspy.open(paths['lidar']) as reader:
        cloud_bounds = {'min': reader.header.mins.tolist(), 'max': reader.header.maxs.tolist(), 'pointCount': reader.header.point_count}
        for b in sampled:
            points = np.array(b['footprintEN'])
            assert np.all(points.min(axis=0) >= reader.header.mins[:2]) and np.all(points.max(axis=0) <= reader.header.maxs[:2]), 'A sampled roof crosses the LiDAR tile; partial roofs are not accepted'
        for chunk in reader.chunk_iterator(1_000_000):
            mask = np.asarray(chunk.classification) == 6
            east, north, z = np.asarray(chunk.x)[mask], np.asarray(chunk.y)[mask], np.asarray(chunk.z)[mask]
            for b in sampled:
                footprint = np.array(b['footprintEN'])
                box = (east >= footprint[:, 0].min()) & (east <= footprint[:, 0].max()) & (north >= footprint[:, 1].min()) & (north <= footprint[:, 1].max())
                x, y, height = east[box], north[box], z[box]
                keep = inside(x, y, footprint) & (height > b['baseZ'] + 1.5)
                if keep.any():
                    clouds[b['officialId']].append(np.stack([x[keep], y[keep], height[keep]], axis=1))

    center = np.array(Polygon(own['footprintEN']).centroid.coords[0])
    center_xy = local(center)
    buildings, counts = [], {}
    next_index = 100
    house = None
    for b in raw:
        oid = b['officialId']
        footprint = local(b['footprintEN'])
        centroid = np.array(Polygon(footprint).centroid.coords[0])
        delta = np.array(Polygon(b['footprintEN']).centroid.coords[0]) - center
        compass = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][int((math.degrees(math.atan2(delta[0], delta[1])) + 371.25) // 22.5) % 16]
        side = 'across-street' if centroid[1] < 0 else 'rear' if centroid[1] > boundary[:, 1].max() else 'left' if centroid[0] > boundary[:, 0].max() else 'right' if centroid[0] < boundary[:, 0].min() else 'neighbour-side'
        if oid == HOUSE:
            index, label, kind = 0, 'Orla 1', 'house'
        elif oid == OUTBUILDING:
            index, label, kind = 20, 'Retained mapped outbuilding · use unverified', 'context'
            side = 'on-parcel'
        elif oid in TARGETS:
            index, label = TARGETS[oid]
            kind = 'target'
        else:
            index, label, kind = next_index, f'Mapped neighbour · {compass} · {np.linalg.norm(delta):.0f} m', 'context'
            next_index += 1
        parts = clouds.get(oid, [])
        cloud = np.concatenate(parts) if parts else np.empty((0, 3))
        if oid in sampled_ids:
            assert len(cloud) > 50, f'Missing class-6 roof evidence for {oid}'
        counts[oid] = len(cloud)
        cell = .65 if oid == HOUSE else 1.4 if index == 9 else .9
        roof = local(thin(cloud, cell)) if len(cloud) else np.empty((0, 3))
        roof_z = b['baseZ'] + b['measuredHeight']
        samples = roof.tolist() if kind == 'target' else []
        if kind == 'target':
            for a, q in zip(footprint, footprint[1:]):
                steps = max(1, math.ceil(np.linalg.norm(q - a) / 1.6))
                for step in range(steps):
                    p = a + (q - a) * (step + .5) / steps
                    for zz in np.arange(b['baseZ'] + 1.5, roof_z + .01, 1.7):
                        samples.append([p[0], p[1], zz])
        result = {'id': f'building-{index}', 'index': index, 'officialId': oid, 'label': label, 'kind': kind,
                  'footprint': rnd(footprint), 'baseZ': b['baseZ'], 'roofZ': round(roof_z, 3),
                  'roofTopZ': round(float(cloud[:, 2].max()) if len(cloud) else roof_z, 3),
                  'roofPoints': rnd(roof), 'highFeatures': [], 'samples': rnd(samples), 'roofSampleCount': len(roof) if kind == 'target' else 0,
                  'source': '2024 GUGiK class-6 LiDAR + LoD1 footprint' if len(cloud) else '2024 GUGiK LoD1 median roof',
                  'sourceDetails': {'dataset': 'GUGiK LoD1 2024', 'tile': TILE, 'sourceMeasuredHeightM': b['measuredHeight'],
                                    'geometryVersion': b['attributes'].get('wersjaId'), 'roofSourceYear': b['attributes'].get('aktZrodla')},
                  'context': {'streetSide': side, 'compassDirection': compass, 'centroidXY': rnd(centroid),
                              'centroidDistanceM': round(float(np.linalg.norm(delta)), 3),
                              'nearestFootprintDistanceM': round(Polygon(footprint).distance(Point(center_xy)), 3)}}
        if oid == HOUSE:
            house = result
        else:
            buildings.append(result)

    hp = np.array(house['footprint'])
    house['rearEdge'] = rnd([hp[7], hp[6]])
    rear = [6.0, float(hp[:, 1].max())]
    floor_xy = [rear[0], rear[1] + 1]
    terrace = {'x': 2.8, 'y': rear[1], 'width': 6.0, 'depth': 3.8, 'maxDepth': 5.2, 'thresholdDepth': .18, 'stairOffset': .3, 'stairWidth': 2.4}
    pool = {'x': 2.0, 'y': 22.5, 'width': 3.0, 'length': 8.0}
    furniture = {'loungers': [[2.3, 32.0], [3.45, 32.0]], 'dining': {'x': 7.0, 'y': 32.4, 'width': 3.4, 'length': 3.1},
                 'path': [[6.0, y] for y in [19.2, 20.5, 21.8, 23.1, 24.4, 25.7, 27.0, 28.3, 29.6, 30.9]]}
    approach = [{'id': 'entry-walk-proposal', 'x': 7.8, 'y': .1, 'width': 1.2, 'length': 2.15},
                {'id': 'entry-parking-proposal', 'x': 14.6, 'y': .1, 'width': 3.0, 'length': 5.0}]
    # Access distances follow the inset hedge edge, not the un-inset parcel
    # corner. Match the fixed paving at the application's default 0.50 m inset.
    front_hedge_start = min(p[0] for p in local_plot.buffer(-.5).exterior.coords if abs(p[1] - .5) < 1e-5)
    hp_poly, retained_poly = Polygon(hp), Polygon(local(outbuilding['footprintEN']))

    def rect(x, y, width, length):
        return Polygon([(x, y), (x + width, y), (x + width, y + length), (x, y + length)])

    proposals = {'pool with coping': rect(pool['x'] - .28, pool['y'] - .28, pool['width'] + .56, pool['length'] + .56),
                 'terrace': rect(terrace['x'], rear[1], terrace['width'], terrace['depth']),
                 'stairs': rect(terrace['x'] + .3, rear[1] + terrace['depth'], 2.4, 3 * .29),
                 'dining': rect(**furniture['dining'])}
    proposals.update({f'lounger-{i}': rect(x, y, .86, 2.2) for i, (x, y) in enumerate(furniture['loungers'])})
    proposals.update({f'path-{i}': rect(x, y, 1.15, .9) for i, (x, y) in enumerate(furniture['path'])})
    proposals.update({p['id']: rect(p['x'], p['y'], p['width'], p['length']) for p in approach})
    for label, polygon in proposals.items():
        assert local_plot.covers(polygon), f'{label} outside mapped parcel'
        assert polygon.intersection(hp_poly).area < 1e-6 and polygon.intersection(retained_poly).area < 1e-6, f'{label} overlaps a retained mapped building'
    for i, (name_a, a) in enumerate(proposals.items()):
        for name_b, b in list(proposals.items())[i + 1:]:
            assert a.intersection(b).area < 1e-6, f'{name_a} overlaps {name_b}'
    observers = {'sofa': [6.0, 10.6], 'standing': [6.0, 10.6], 'garden': [8.0, 29.2], 'front': [8.4, 1.1]}
    assert hp_poly.covers(Point(observers['sofa']))
    for key in ['garden', 'front']:
        assert local_plot.covers(Point(observers[key])) and not hp_poly.covers(Point(observers[key])) and not retained_poly.covers(Point(observers[key]))

    def crop(rings, margin, cell):
        vertices = np.array([p for ring in rings for p in ring])
        lo = np.floor((vertices.min(axis=0) - margin) / cell).astype(int) * cell
        hi = np.ceil((vertices.max(axis=0) + margin) / cell).astype(int) * cell
        elevations = [round(ground_en(e, n), 2) for n in range(lo[1], hi[1] + 1, cell) for e in range(lo[0], hi[0] + 1, cell)]
        corners = local([[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]])
        return {'originEN': lo.tolist(), 'columns': int((hi[0] - lo[0]) // cell + 1), 'rows': int((hi[1] - lo[1]) // cell + 1),
                'cellSize': cell, 'rowOrder': 'north-increasing', 'elevations': elevations,
                'outside': 'Clamp to crop edge; context buildings retain source base elevations.',
                'bounds': {'minX': float(corners[:, 0].min()), 'maxX': float(corners[:, 0].max()), 'minY': float(corners[:, 1].min()), 'maxY': float(corners[:, 1].max())}}

    terrain = crop([ordered], 12, 1)
    context_terrain = crop([b['footprintEN'] for b in raw], 12, 4)
    context_terrain.update({'purpose': 'rendering-only', 'sourceUrl': URLS['terrain'], 'sourceAcquisitionDate': '2024-10-01'})
    longitude, latitude = Transformer.from_crs(2180, 4326, always_xy=True).transform(*address_en)
    convergence = Proj('EPSG:2180').get_factors(longitude, latitude).meridian_convergence
    azimuth = math.degrees(math.atan2(uy[0], uy[1])) % 360
    points = np.array([p for b in buildings for p in b['footprint']])
    bounds = {'minX': float(points[:, 0].min()), 'maxX': float(points[:, 0].max()), 'minY': float(points[:, 1].min()), 'maxY': float(points[:, 1].max())}
    sources = [
        {'title': 'GUGiK official address lookup — Orla 1', 'url': URLS['address'], 'details': 'Exact Gdańsk / Orla / 1 match, accuracy 1. Address point falls inside parcel 197 and the selected official house footprint.'},
        {'title': f'GUGiK ULDK — parcel {PARCEL}', 'url': URLS['parcel'], 'details': f'Official EPSG:2180 polygon retrieved {DATE}; polygon-derived area {plot.area:.2f} m². Geometry does not verify ownership.'},
        {'title': 'GUGiK 2024 3D buildings (LoD1)', 'url': URLS['buildings'], 'details': f'Official house, retained outbuilding and neighbour footprints; source tile {TILE}. Other context retains median ALS roof heights.'},
        {'title': 'GUGiK 1 m digital terrain model', 'url': URLS['terrain'], 'details': 'Acquired 2024-10-01, EPSG:2180 / PL-EVRF2007-NH. Separate native 1 m analytical and 4 m rendering crops.'},
        {'title': 'GUGiK 2024 LiDAR roof returns', 'url': URLS['lidar'], 'details': 'Acquired 2024-10-01. Class 6 within the house, retained outbuilding and five privacy-target footprints; every sampled footprint is fully covered by this tile.'},
        {'title': 'GUGiK official orthophoto', 'url': URLS['orthophoto'], 'details': 'Cross-check of east-side Orla frontage and westward garden. Trees and existing landscaping are not separately inventoried or used as measured occluders.'},
    ]
    data = {
        'schemaVersion': 1, 'created': DATE, 'roofEvidence': '2024 class-6 LiDAR for house, retained outbuilding and five privacy targets; LoD1 medians for other context',
        'coordinates': {'localOriginEN': origin.tolist(), 'xUnitEN': ux.tolist(), 'yUnitEN': uy.tolist(), 'horizontalCRS': 'EPSG:2180',
                        'verticalDatum': 'PL-EVRF2007-NH', 'latitude': latitude, 'longitude': longitude, 'yGridAzimuth': azimuth,
                        'gridConvergenceDegrees': convergence, 'meridianConvergence': convergence, 'yTrueAzimuth': (azimuth + convergence) % 360},
        'site': {'id': 'orla-1', 'address': 'Orla 1, Gdańsk Brzeźno', 'streetLabel': 'ORLA',
                 'sideLabels': {'left': 'south', 'right': 'north'}, 'edgeLabels': {'front': 'Orla · east', 'left': 'South boundary', 'rear': 'West boundary', 'right': 'North boundary'},
                 'boundary': rnd(boundary), 'boundaryNames': ['street', 'left', 'left', 'rear', 'rear', 'right'], 'parcels': [PARCEL],
                 'area': round(plot.area, 2), 'frontage': float(boundary[1, 0]), 'depth': float(boundary[:, 1].max()), 'frontSetback': float(hp[:, 1].min()),
                 'house': house, 'garage': None, 'retainedBuildingIds': ['building-20'], 'rearMidpoint': rear,
                 'floorReference': {'xy': floor_xy, 'z': ground(*floor_xy)}, 'observers': observers, 'terrace': terrace, 'pool': pool,
                 'jacuzzi': {'x': terrace['x'] + .15, 'y': rear[1] + 1.45, 'width': 2.2, 'length': 2.2},
                 'furniture': furniture, 'approachPads': approach, 'frontHedgeEnabled': True,
                 'frontAccessOpenings': [{'id': 'front-pedestrian-opening', 'kind': 'pedestrian', 'label': 'Pedestrian opening · proposed', 'from': 7.8 - front_hedge_start, 'to': 9.0 - front_hedge_start},
                                         {'id': 'front-vehicle-opening', 'kind': 'vehicle', 'label': 'Vehicle opening · proposed', 'from': 14.6 - front_hedge_start, 'to': 17.6 - front_hedge_start}],
                 'frontAccessNote': 'The 1.20 m pedestrian and 3.00 m vehicle gaps and their paving are planning proposals on the Orla frontage; existing gate positions and access rights are not surveyed.',
                 'defaultFloorHeight': .45, 'defaultGardenRaise': 0, 'defaultHedges': {'rear': 2.4, 'left': 2.4, 'right': 2.4, 'front': 1.8},
                 'gardenBudgetScope': 'pool-and-jacuzzi', 'floorHeightEvidence': 'Editable 0.45 m floor-to-garden planning assumption; no interior drawings or threshold survey supplied.',
                 'floorHeightNote': 'The 0.45 m floor offset is an editable assumption, not a measured threshold.',
                 'designNotes': ['Orla runs along the east frontage; the garden extends west behind the mapped house.',
                                 'The 669.16 m² polygon is the official single parcel 197. No adjacent parcel is incorporated.',
                                 'The separately mapped 49.50 m² outbuilding remains in place. Its use is unverified and it is not treated as a removable garage.',
                                 'The 6 × 3.8 m terrace, 8 × 3 m pool, jacuzzi, furniture, front paving and gate gaps are fitted proposals, not existing surveyed amenities.',
                                 'Living-room position, floor offset, facade openings and finishes are illustrative; no room-by-room interior plan is supplied.',
                                 'Existing trees visible on orthophoto are not inventoried. Proposed landscaping does not establish tree-removal feasibility.']},
        'buildings': buildings, 'terrain': terrain, 'contextTerrain': context_terrain,
        'neighborhood': {'expanded': DATE, 'radiusM': 145, 'radius': 145, 'referenceXY': rnd(center_xy), 'referenceEN': rnd(center), 'bounds': bounds,
                         'originalBuildingCount': len(buildings), 'addedBuildingCount': 0, 'totalBuildingCount': len(buildings),
                         'acrossStreetCount': sum(b['context']['streetSide'] == 'across-street' for b in buildings),
                         'originalBuildingIds': [b['id'] for b in buildings], 'addedBuildingIds': [], 'labelsById': {}, 'originalContextById': {},
                         'sourceUrl': URLS['buildings'], 'sourceTile': TILE, 'sourceSnapshot': 'data/orla-source.json',
                         'selectionMethod': 'All LoD1 footprints within 145 m of parcel 197, excluding the principal house. The on-parcel outbuilding is retained.',
                         'labelMethod': 'Main house matched to exact official UUG point; other labels describe direction and distance, not verified postal addresses.',
                         'heightMethod': 'House, outbuilding and five privacy targets use class-6 LiDAR. Other context retains LoD1 median roofs.',
                         'analysisScope': 'Five privacy targets are pre-sampled. All mapped neighbours remain available for individual inspection.',
                         'terrainScope': 'Native 1 m terrain for analysis and separate 4 m terrain for rendering.'},
        'sources': sources,
        'limitations': ['Cadastral geometry and an address lookup do not establish ownership, current boundary staking or access rights.',
                        '2024 building, terrain and roof data may differ from current conditions; LoD1-only context has no surveyed ridge or facade.',
                        'Windows, interior positions, floor offsets, finishes, night occupation and all garden amenities are illustrative proposals.',
                        'The retained outbuilding has not been identified as a garage and no removal proposal is assumed.',
                        'Existing vegetation is not inventoried. Opaque hedge comparisons omit foliage gaps and do not guarantee privacy.',
                        'Pool and terrace fit does not establish planning, tree, drainage, utility or structural approval.'],
        'provenance': {'generator': 'scripts/build-orla-data.py', 'sourceTile': TILE, 'houseOfficialId': HOUSE, 'retainedOutbuildingOfficialId': OUTBUILDING,
                       'rawClass6PointCounts': {k: v for k, v in counts.items() if v}, 'parcelGeometryRetrieved': DATE,
                       'frameDefinition': 'Origin at the NE corner of the east Orla frontage; +x south (physical left), +y west into garden.',
                       'addressMatch': {'city': address['city'], 'street': address['street'], 'number': address['number'], 'accuracy': float(address['accuracy']), 'pointEN': address_en.tolist()}}
    }
    snapshot = {'provider': 'Główny Urząd Geodezji i Kartografii (GUGiK)', 'created': DATE, 'horizontalCRS': 'EPSG:2180', 'verticalDatum': 'PL-EVRF2007-NH',
                'address': {'url': URLS['address'], 'response': address_record, 'responseSha256': sha(paths['address'])},
                'parcels': [{'id': PARCEL, 'url': URLS['parcel'], 'geometryWKT': plot.wkt, 'areaM2': plot.area, 'responseSha256': sha(paths['parcel'])}],
                'buildingSource': {'url': URLS['buildings'], 'archiveSha256': sha(paths['buildings']), 'tile': TILE, 'tileSha256': hashlib.sha256(xml).hexdigest()},
                'terrainSource': {'url': URLS['terrain'], 'sha256': sha(paths['terrain']), 'acquisitionDate': '2024-10-01', 'cellSizeM': 1},
                'lidarSource': {'url': URLS['lidar'], 'sha256': sha(paths['lidar']), 'acquisitionDate': '2024-10-01', 'class': 6, 'bounds': cloud_bounds,
                                'rawClass6PointCounts': {k: v for k, v in counts.items() if v}},
                'buildings': raw, 'proposalChecks': {'insideParcel': list(proposals), 'retainedBuildingIds': [HOUSE, OUTBUILDING], 'pairwiseOverlapAreaM2': 0},
                'attribution': 'Derived from public GUGiK UUG, ULDK, LoD1, DTM and LiDAR products. Building-source documentation describes CC BY 4.0.',
                'modelledFeatures': 'Terrace, pool, jacuzzi, furniture, paving, gate gaps, floor offset, windows, lighting and hedges are illustrative proposals.'}
    for path, obj in [(args.output, data), (args.source_snapshot, snapshot)]:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(json.dumps({'output': str(args.output), 'areaM2': data['site']['area'], 'houseFootprintM2': hp_poly.area,
                      'retainedOutbuildingM2': retained_poly.area, 'buildings': len(buildings), 'roofPointCounts': {k: v for k, v in counts.items() if v},
                      'terrainRange': [min(terrain['elevations']), max(terrain['elevations'])], 'gardenBearing': data['coordinates']['yTrueAzimuth']}, indent=2))


if __name__ == '__main__':
    main()
