#!/usr/bin/env python3
"""Generate the Kaszubska 2A Garden Lab dataset.

Use --source-dir for large GUGiK originals. Small inputs are checked in.
Run from garden-lab with numpy, scipy, pyproj, shapely and laspy[lazrs].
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
from classified_canopy import canopy_groups, mask_inside, thin_max

DATE = '2026-12-29'
ACQUIRED = '2024-09-23'  # Adjusted standard GPS time of site returns
SITE_ID = 'kaszubska-2a'
CANOPY_RADIUS = 43
PARCEL = '226401_1.0006.187'
STREET_PARCEL = '226401_1.0006.188'
STRIP = '226401_1.0006.26/3'
HOUSE = 'ID-2264-2C94AF2E-32DA-7C27-E053-CA2BA8C0C808'
TILE = '2264_N-34-50-c-a-3-2.gml'
ADDRESS_URL = 'https://services.gugik.gov.pl/uug?request=GetAddress&address=Sopot%2C+Kaszubska+2A'
ULDK = 'https://uldk.gugik.gov.pl/?request=GetParcelById&id={}&result=teryt,geom_wkt'
STREET_URL = 'https://uldk.gugik.gov.pl/?request=GetParcelByXY&xy=470960,732705&result=teryt,geom_wkt&srid=2180'
ARCHIVE_URL = 'https://opendata.geoportal.gov.pl/InneDane/Budynki3D/LOD1/2024/22/2264.zip'
DTM_URL = 'https://opendata.geoportal.gov.pl/NumDaneWys/NMT/81008/81008_1561300_N-34-50-C-a-3-2.asc'
LIDAR_URLS = {'1559653': 'https://opendata.geoportal.gov.pl/NumDaneWys/DanePomiaroweLAZ/81005/81005_1559653_N-34-50-C-a-3-2-2-1.laz'}
NS = {'b': 'http://www.opengis.net/citygml/building/2.0', 'g': 'http://www.opengis.net/gml',
      'a': 'http://www.opengis.net/citygml/generics/2.0'}

TARGETS = {
    'ID-2264-2C94AF2E-30EE-7C27-E053-CA2BA8C0C808': (1, 'West neighbour'),
    'ID-2264-2C94AF2E-341E-7C27-E053-CA2BA8C0C808': (3, 'Uphill neighbour · NE'),
    'OSM-way-125604622': (8, 'Above the bank · north'),
    'OSM-way-125611027': (9, 'Above the bank · NW'),
    'ID-2264-2C94AF2E-322B-7C27-E053-CA2BA8C0C808': (12, 'Across Kaszubska · SW'),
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', type=Path, required=True)
    parser.add_argument('--download', action='store_true')
    parser.add_argument('--refresh-derived', action='store_true')
    args = parser.parse_args()
    base = args.source_dir
    evidence = Path(__file__).resolve().parents[1] / 'data/sources' / SITE_ID
    archive = fetch(base / '2264.zip', ARCHIVE_URL, args.download)
    dtm = fetch(base / 'dtm.asc', DTM_URL, args.download)
    laz_paths = {'1559653': fetch(base / 'lidar.laz', LIDAR_URLS['1559653'], args.download)}
    parcel_path = evidence / '187.raw'
    address = json.loads((evidence / 'addr.txt').read_text())['results']['1']
    assert (address['city'], address['street'], address['number'].lower(), address['accuracy']) == ('Sopot', 'Kaszubska', '2a', '1')
    address_en = np.array([float(address['x']), float(address['y'])])
    plot = read_polygon(parcel_path)
    road = read_polygon(evidence / 'street.txt')
    strip = read_polygon(evidence / 'par6263.txt')
    assert PARCEL in parcel_path.read_text() and plot.covers(Point(address_en))
    assert plot.is_valid and 668.41 < plot.area < 668.43
    assert 22.50 < strip.area < 22.52 and plot.intersection(strip).area < 1e-6
    # +x faces west as seen from the house looking into the garden.
    # Keep the small, almost collinear 0.83 m street return in the exact ring.
    corners = np.array(plot.exterior.coords)
    origin, front_left = corners[2], corners[0]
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

    ordered = corners[[1, 0, 5, 4, 3, 2, 1]]
    boundary = local(ordered)
    local_plot = Polygon(boundary)
    assert abs(local_plot.area - plot.area) < 1e-6
    assert road.intersection(plot.boundary).length > 24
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
        if distance > 30:
            continue
        attributes = {a.attrib['name']: a.find('a:value', NS).text for a in element.findall('a:stringAttribute', NS)}
        raw.append({'officialId': element.attrib['{' + NS['g'] + '}id'], 'footprintEN': xyz[:, :2].tolist(),
                    'baseZ': float(xyz[0, 2]), 'measuredHeight': float(element.find('b:measuredHeight', NS).text),
                    'attributes': attributes, 'distanceToPlot': distance})

    # Two scanned buildings opposite the bank have no matching LoD1 features.
    # Separate OSM footprints supply plan geometry only, never a guessed roof.
    for way, ring in json.loads((evidence / 'north.json').read_text()).items():
        footprint = Polygon(ring)
        assert not any(footprint.intersection(Polygon(b['footprintEN'])).area > .1 for b in raw)
        raw.append({'officialId': 'OSM-way-' + way, 'footprintEN': ring,
                    'baseZ': round(ground_en(*footprint.centroid.coords[0]), 2),
                    'attributes': {}, 'distanceToPlot': footprint.distance(plot)})
    raw.sort(key=lambda b: (b['distanceToPlot'], b['officialId']))
    own = next(b for b in raw if b['officialId'] == HOUSE)
    assert plot.covers(Polygon(own['footprintEN'])) and Polygon(own['footprintEN']).covers(Point(address_en))
    assert {building['officialId'] for building in raw if Polygon(building['footprintEN']).intersection(plot).area > .01} == {HOUSE}, 'Do not omit a mapped on-plot structure'
    assert set(TARGETS) <= {b['officialId'] for b in raw}
    center = np.array(Polygon(own['footprintEN']).centroid.coords[0])
    center_xy = local(center)
    roof_sources = [b for b in raw if b['officialId'] == HOUSE or b['officialId'] in TARGETS]
    expected_hashes = {key: sha(path) for key, path in laz_paths.items()}
    cache_key = {'algorithm': 'kaszubska-classified-return-envelopes-v1', 'sources': expected_hashes,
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
        canopies = canopy_groups(vegetation_points, center_xy, ground, native, boundary, CANOPY_RADIUS, ACQUIRED)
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
            index, label, kind = 0, 'Kaszubska 2A', 'house'
        elif target:
            index, label = target
            kind = 'target'
        else:
            index, kind = next_index, 'context'
            label = f'{"Across Kaszubska" if side == "across-street" else "Mapped neighbour"} · {compass} · {np.linalg.norm(centroid - center_xy):.0f} m'
            next_index += 1
        parts = clouds.get(oid, [])
        cloud = np.unique(np.concatenate(parts), axis=0) if parts else np.empty((0, 3))
        if is_house or target:
            assert len(cloud) > 50, f'Missing target roof evidence: {oid}'
        counts[oid] = len(cloud)
        roof = local(thin_max(cloud, .65 if is_house else .9)) if len(cloud) else np.empty((0, 3))
        if oid.startswith('OSM-way-'):
            building['measuredHeight'] = round(float(np.median(cloud[:, 2])) - building['baseZ'], 2)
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
        if oid.startswith('OSM-way-'):
            result['source'] = '© OpenStreetMap contributors (ODbL) + GUGiK class-6 roof returns'
            result['sourceDetails'] = {'dataset': 'OpenStreetMap', 'url': 'https://www.openstreetmap.org/way/' + oid[8:],
                                       'heightMethod': 'Median scanned roof above centroid terrain'}
        if is_house:
            house = result
        else:
            buildings.append(result)


    hp = np.array(house['footprint'])
    house_polygon = Polygon(hp)
    edge = max(((a,b) for a,b in zip(hp,hp[1:]) if min(a[1],b[1]) > 15), key=lambda e: np.linalg.norm(e[1]-e[0]))
    house['rearEdge'] = rnd(sorted(edge, key=lambda p:p[0]))
    rear = [14.7, 15.55]
    floor_xy = [14.7, 16.25]
    terrace = {'x': 10.21, 'y': rear[1], 'width': 9.0, 'depth': 3.2, 'maxDepth': 3.6,
               'thresholdDepth': .18, 'stairOffset': 4.2, 'stairWidth': 2.4}
    pool = {'x': 6.01, 'y': 20.0, 'width': 7.5, 'length': 3.0}
    jacuzzi = {'x': 10.36, 'y': 16.4, 'width': 2.2, 'length': 2.2}
    furniture = {'loungers': [[3.1, 20.35], [4.3, 20.35]],
                 'dining': {'x': 17.6, 'y': 19.1, 'width': 3.1, 'length': 2.5},
                 'path': [[15.6, 20.1], [14.7, 20.7], [14.6, 21.75]]}
    approach_pads = [{'x': 13.3, 'y': .3, 'width': 1.2, 'length': 5.65},
                     {'x': 1.45, 'y': .3, 'width': 2.8, 'length': 8.5}]
    observers = {'sofa': [14.7, 13.8], 'standing': [14.7, 13.8], 'garden': [14.6, 21.5], 'front': [13.9, 2.5]}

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
    display_road = road.intersection(Point(center).buffer(50))
    display_road = display_road.simplify(.01)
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

    # Hand-traced visible extents on a 69 m ORTO crop at 20 pixels/m.
    # These are reference overlays, not title lines or measured structures.
    def trace(points):
        return rnd(local([[470923 + x/20, 732764 - y/20] for x, y in points]))
    pond = trace([(532,613),(550,596),(597,593),(614,619),(594,669),(559,680),(530,645),(532,613)])
    gazebo = trace([(438,550),(473,536),(517,543),(500,588),(470,608),(440,613),(438,550)])
    for footprint in [pond, gazebo]:
        assert local_plot.covers(Polygon(footprint))
        assert Polygon(footprint).disjoint(pool_coping)
    sources = [
        {'title': 'GUGiK address register · Sopot, Kaszubska 2A', 'url': ADDRESS_URL,
         'details': 'Exact address point inside the mapped house and parcel. Listing match inferred from imagery.'},
        {'title': 'ULDK · parcel 187', 'url': ULDK.format(PARCEL)},
        {'title': 'ULDK · separate wedge 26/3', 'url': ULDK.format(STRIP)},
        {'title': 'GUGiK · Sopot LoD1 2024', 'url': ARCHIVE_URL, 'details': TILE},
        {'title': 'GUGiK · 1 m elevation model', 'url': DTM_URL},
        {'title': 'GUGiK · laser survey, 23 September 2024', 'url': LIDAR_URLS['1559653']},
        {'title': '© OpenStreetMap contributors · ODbL', 'url': 'https://www.openstreetmap.org/copyright',
         'details': 'Supplementary building outlines, ways 125604622 and 125611027. Heights from the laser survey.'},
        {'title': 'GUGiK · garden orthophoto', 'url': 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolution?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=Raster&STYLES=&SRS=EPSG:2180&BBOX=470923,732695,470992,732764&WIDTH=1380&HEIGHT=1380&FORMAT=image/jpeg'},
        {'title': 'Sopot plan M-2/01 · check the current extract', 'url': 'https://edziennik.gdansk.uw.gov.pl/WDU_G/2020/4084/akt.pdf'},
        {'title': 'InVilla IN771768 · advertised plot size', 'url': 'https://domy.pl/dom/sopot-kamienny_potok-4-pokoje-3485000-pln-253m2-sba/dol1743004651'}
    ]
    data = {'schemaVersion': 1, 'created': DATE, 'roofEvidence': '2024 LiDAR for house and five privacy targets; LoD1 median roofs for other context',
            'coordinates': {'localOriginEN': origin.tolist(), 'xUnitEN': ux.tolist(), 'yUnitEN': uy.tolist(),
                            'horizontalCRS': 'EPSG:2180', 'verticalDatum': 'PL-EVRF2007-NH', 'latitude': latitude, 'longitude': longitude,
                            'yGridAzimuth': azimuth, 'gridConvergenceDegrees': convergence, 'meridianConvergence': convergence,
                            'yTrueAzimuth': (azimuth + convergence) % 360},

            'site': {'id': SITE_ID, 'address': 'Kaszubska 2A, Sopot Kamienny Potok', 'city': 'Sopot',
                     'district': 'Kamienny Potok', 'streetLabel': 'KASZUBSKA',
                     'sideLabels': {'left': 'west', 'right': 'east'},
                     'edgeLabels': {'front': 'Kaszubska · S', 'left': 'West neighbour', 'rear': 'Bank below Łowicka · N', 'right': 'East lawn · E'},
                     'viewLabels': {'garden': 'Rear garden', 'opposite': 'Kaszubska', 'left': 'West neighbour', 'right': 'East lawn'},
                     'frontLabel': 'Kaszubska · S', 'frontageLabel': 'street frontage', 'planTopLabel': 'Kaszubska',
                     'boundary': rnd(boundary), 'boundaryNames': ['front','left','rear','right','right','right-return'],
                     'parcels': [PARCEL], 'parcelAreas': [{'id':PARCEL, 'area':round(plot.area,6)}],
                     'area': round(plot.area,2), 'advertisedArea': 821,
                     'areaNote': 'Mapped parcel 187 measures 668.42 m². The listing reports 821 m². Verify the additional 152.58 m² and the inferred listing match.',
                     'frontage': float(np.linalg.norm(origin - front_left)), 'depth': float(boundary[:,1].max()),
                     'frontSetback': float(hp[:,1].min()),
                     'contextNote': 'The bank rises towards Łowicka. Rights to the upper garden on 26/3 and 91/5 are unverified. The open eastern lawn on 27/9 is excluded. Check the shrub group at the proposed terrace and roots beneath the pool before excavation.',
                     'gardenTraces': {'pond': pond, 'gazebo': gazebo, 'source': 'Approximate ORTO traces, field verification required'},
                     'excludedAdjacentParcels': [{'id':STRIP,'areaM2':strip.area,'footprint':rnd(local(strip.exterior.coords)),
                                                  'reason':'Separate northern wedge. Confirm title and use.'}],
                     'house': house, 'garage': None, 'rearMidpoint': rear, 'floorReference': {'xy': floor_xy, 'z': ground(*floor_xy)},
                     'overviewCamera': {'position': [-3, 8, 72], 'target': [12, 15, 31],
                                        'label': 'Elevated eastern overview',
                                        'coordinates': 'Local x/y metres; z is absolute PL-EVRF2007-NH elevation.',
                                        'purpose': 'Authored opening presentation view above the measured crowns; retains all existing vegetation and does not change any analysis observer.'},
                     'observers': observers, 'terrace': terrace, 'pool': pool, 'jacuzzi': jacuzzi, 'furniture': furniture,
                     'approachPads': approach_pads, 'gardenRange': [rear[1], float(boundary[:, 1].max())],
                     'gardenBudgetScope': 'pool-and-jacuzzi', 'frontHedgeEnabled': True,

                     'frontAccessOpenings': [{'from': 12.47, 'to': 13.67, 'id':'front-pedestrian-opening','kind':'pedestrian','label':'Pedestrian gate'},
                                             {'from': .62, 'to': 3.42, 'id':'front-vehicle-opening','kind':'vehicle','label':'Single carport access'}],
                     'frontAccessNote':'Proposed 1.2 m and 2.8 m access gaps on the main street edge. Gate positions and vehicle clearance require a survey.',
                     'defaultFloorHeight': .4, 'defaultGardenRaise': 0,
                     'defaultHedges': {'rear': 2.5, 'left': 2.5, 'right': 2.5, 'front': 1.6},
                     'floorHeightNote':'The 0.4 m floor offset is an editable proposal. Upper-floor viewpoints are hypothetical.',
                     'floorHeightEvidence':'Floor levels unmeasured. Ground follows the national 1 m DTM.',
                     'retainedBuildingIds': [],
                     'designNotes':['The pool runs across the lawn. A 2.2 m spa sits on the terrace in this layout.',
                                    'Check the existing pond and gazebo traces on site. The cascade is not surveyed.',
                                    'The carport is represented by an approach, without inferred garage or basement geometry.']},
            'buildings': buildings, 'terrain': terrain, 'contextTerrain': context_terrain,
            'neighborhood': {'expanded': DATE, 'radiusM': 30, 'radius': 30, 'referenceXY': rnd(center_xy), 'referenceEN': rnd(center),
                             'bounds': bounds, 'boundsScope': 'Union of mapped building and clipped road footprints with measured canopy envelope extents; scene adds a 12 m rendering margin.',
                             'originalBuildingCount': len(buildings), 'addedBuildingCount': 0, 'totalBuildingCount': len(buildings),
                             'acrossStreetCount': sum(b['context']['streetSide'] == 'across-street' for b in buildings),
                             'originalBuildingIds': [b['id'] for b in buildings], 'addedBuildingIds': [], 'labelsById': {}, 'originalContextById': {},

                             'roads': [{'id':'kaszubska-street','label':'Kaszubska','labelPosition':[12,-3.3],
                                        'footprint':rnd(local(display_road.exterior.coords)),'displayClipRadiusM':50,
                                        'source':'ULDK road parcel. The paving is illustrative.','parcel':STREET_PARCEL,'sourceUrl':STREET_URL}],
                             'sourceUrl': ARCHIVE_URL, 'sourceTile': TILE, 'sourceSnapshot': 'data/kaszubska-source.json',
                             'selectionMethod': 'LoD1 within 30 m plus two separate OSM footprints across Łowicka.',
                             'labelMethod': 'Direction and centroid distance.',
                             'heightMethod': 'House and five targets use class 6 LiDAR. Remaining context uses LoD1 median roofs.',
                             'analysisScope':'Five nearby buildings are sampled. Road users and future buildings require separate assessment.',
                             'terrainScope':'Native 1 m terrain for analysis and 4 m for context rendering.'},
            'sources': sources,
            'limitations':['Only parcel 187 is counted. Confirm the title, sale boundary and control of the slope.',
                           'The mapped house matches the address. Confirm the inference connecting it to the sales photographs.',
                           'Garden traces are illustrative. Verify the pond, gazebo and tree roots before excavating.',
                           'Check Sopot planning and utility constraints. The design does not establish permission.',
                           'Neighbouring windows, the carport and interior arrangement have not been surveyed.'],
            'provenance': {'generator':'scripts/build-kaszubska-data.py', 'sourceTile':TILE, 'houseOfficialId':HOUSE,
                           'rawClass6PointCounts':{k:v for k,v in counts.items() if v},
                           'frameDefinition':'Origin at SE corner. Local x points west along frontage and y points into the garden.',
                           'addressRetrieved':'2026-12-28','parcelGeometryRetrieved':'2026-12-28','sourceSnapshot':'data/kaszubska-source.json'}}
    data['contextParcels'] = [{'id': STRIP, 'label': 'Rear wedge 26/3 · rights unverified', 'boundary':rnd(local(strip.exterior.coords)),
                               'area':strip.area,'includedInSite':False,'saleScopeVerified':False,'sourceUrl':ULDK.format(STRIP)}]
    data['watercourses'] = []
    data['site']['vegetationClearanceStatus'] = 'survey-required'
    data['site']['proposalVegetationReview'] = {
        'poolCanopyProjectionOverlapM2': round(canopy_projection_overlap, 3),
        'method': 'Plan intersection of proposed pool coping and union of measured aggregate crown ellipses, including their 0.35 m visual padding.',
        'meaning': 'Crown projection is not a surveyed trunk/root zone or permission for tree removal.'}
    data['site']['thresholdConnection'] = {
        'mappedFacadeJoin': rnd(facade_join.coords),
        'boundingDepthM': terrace['thresholdDepth'],
        'outsideHouseConnectorAreaM2': round(threshold.difference(house_polygon).area, 6),
        'status': 'proposed-unmeasured',
        'meaning': 'A rectangular bounding connector meets the slanted source facade; its overlapping part is hidden within the existing house volume.'}
    data['site']['designNotes'].append(f'In the starting layout, the pool including its edging overlaps approximately {canopy_projection_overlap:.1f} m² of projected canopy. A classified shrub group overlaps the proposed spa. Check root and stem positions on site.')
    data['existingVegetation'] = {
        'schemaVersion': 1, 'generated': DATE, 'siteId': SITE_ID,
        'coordinates': data['coordinates'],
        'selection': {'centreXY': rnd(center_xy), 'radiusM': CANOPY_RADIUS, 'excludeProperty': False, 'acquired': ACQUIRED},
        'sources': [{'id': 'gugik-als-2024', 'provider': 'GUGiK', 'title': 'Classified airborne LiDAR, 2024-09-23',
                     'url': 'https://www.geoportal.gov.pl/pl/dane/dane-pomiarowe-lidar-lidar/',
                     'retrieved': DATE, 'acquired': ACQUIRED, 'classes': [3, 4, 5],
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
                        'The scan was acquired 2024-09-23; later growth, removals and planting are not represented.',
                        'Crown extents and top are robust sampled envelopes, with 0.35 m visual padding; foliage gaps and root protection areas are not measured.',
                        'On-plot observations remain present. A proposed excavation does not establish permission to remove trees or clearance from roots.'],
        'canopies': canopies, 'inventory': []}

    snapshot = {'siteId':SITE_ID, 'address': address, 'nativeParcelEN':ordered.tolist(), 'plotAreaM2':plot.area,
                'sourceFiles':{item.name:sha(item) for item in sorted(evidence.iterdir()) if item.is_file()},
                'sources':sources, 'roads':[{'parcel':STREET_PARCEL,'url':STREET_URL,'geometryWKT':road.wkt}],
                'adjacentParcelIds':['226401_1.0003.91/5','226401_1.0006.27/9',STRIP],
                'nativeBuildings':raw, 'roofReturnCounts':counts,'scan':cloud_metadata,
                'terrainSha256':sha(dtm),'archiveSha256':sha(archive),'tileSha256':hashlib.sha256(xml).hexdigest()}
    for name, obj in [(SITE_ID,data),('kaszubska-source',snapshot)]:
        (evidence.parents[1] / (name+'.json')).write_text(json.dumps(obj, ensure_ascii=False, separators=(',',':'),allow_nan=False)+'\n')
    print(len(buildings), 'context buildings,', len(canopies), 'canopy groups,', len(house['roofPoints']), 'house roof samples')


if __name__ == '__main__':
    main()
