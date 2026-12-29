"""Refresh Brzeźno tree envelopes, after regenerating the underlying property files.
Run with the source directory containing dtm.asc and the three <tile-id>.laz files.
"""
from pathlib import Path
from datetime import datetime, timedelta, timezone
import sys, hashlib, json
import laspy
import numpy as np
from shapely.geometry import Point, box
from shapely.ops import unary_union
from scipy.ndimage import map_coordinates
from classified_canopy import canopy_groups

root = Path(__file__).resolve().parents[1] / 'data'
base = Path(sys.argv[1])
radius = 43

def verified(file, sha):
    with file.open('rb') as inp:
        assert hashlib.file_digest(inp, 'sha256').hexdigest() == sha, file
    return file

def refresh(name, source):
    path = root / (name + '.json')
    data = json.loads(path.read_text())
    raw = json.loads((root / (source + '-source.json')).read_text())
    tiles = raw.get('lidarSources') or {'1559925': raw['lidarSource']}
    dtm_file = verified(base / 'dtm.asc', raw['terrainSource']['sha256'])
    dtm = np.loadtxt(dtm_file, skiprows=6)[::-1]
    frame = data['coordinates']
    o = np.array(frame['localOriginEN'])
    rotation = np.array([frame['xUnitEN'], frame['yUnitEN']])
    center = np.array(data['neighborhood']['referenceXY'])
    boundary = np.array(data['site']['boundary'])
    def native(x,y):
        return o + np.array([x,y]) @ rotation
    def elevations(en):
        return map_coordinates(dtm, (en[:, ::-1] - [725809,475660]).T, order=1, cval=-9999)
    def ground(x,y):
        return float(elevations(native(x,y)[None,:])[0])
    selected, coverage, dates, sources = [], [], set(), []
    for key, tile in tiles.items():
        file = verified(base / (key + '.laz'), tile['sha256'])
        with laspy.open(file) as source_file:
            hdr = source_file.header
            coverage.append(box(*hdr.mins[:2], *hdr.maxs[:2]))
            sources.append({k: tile[k] for k in ['url','sha256','bounds']})
            for chunk in source_file.chunk_iterator(1000000):
                c = np.asarray(chunk.classification)
                en = np.column_stack([np.asarray(chunk.x), np.asarray(chunk.y)])
                keep = (c >= 3) & (c <= 5) & ~np.asarray(chunk.withheld,dtype=bool)
                keep &= np.sum((en - native(*center))**2,axis=1) <= (radius+3)**2
                if not keep.any():
                    continue
                en = en[keep]
                xy = (en-o) @ rotation.T
                z = np.asarray(chunk.z)[keep]
                h = z-elevations(en)
                use = (h >= 1) & (h <= 45)
                rgb = np.column_stack([np.asarray(ch)[keep] for ch in [chunk.red,chunk.green,chunk.blue]])
                selected.append(np.column_stack([xy,z,h,rgb])[use].astype(np.float32))
                for seconds in np.quantile(np.asarray(chunk.gps_time)[keep],[0,1]):
                    dates.add((datetime(1980,1,6,tzinfo=timezone.utc) + timedelta(seconds=float(seconds)+1e9-18)).date().isoformat())
    assert unary_union(coverage).covers(Point(native(*center)).buffer(radius+3))
    acquired = ' / '.join(sorted(dates))
    assert all(t.startswith('2024-') for t in dates)
    points = np.concatenate(selected)
    crowns = canopy_groups(points,center,ground,native,boundary,radius,acquired)
    meta = dict(id='gugik-als-2024',title='GUGiK · classified laser returns',provider='GUGiK',
                url='https://www.geoportal.gov.pl/pl/dane/dane-pomiarowe-lidar-lidar/',acquired=acquired,
                classes=[3,4,5],tiles=sources)
    notes = ['The laser scan locates groups of crowns. Tree numbers, trunks, root protection areas and species are unverified.',
             'Dense ellipsoids approximate foliage. Compare the same view with crown analysis off.']
    data['existingVegetation'] = dict(schemaVersion=1,generated='2026-12-29',siteId=name,coordinates=frame,
        selection=dict(centreXY=center.tolist(),radiusM=radius,excludeProperty=False,acquired=acquired),
        sources=[meta],limitations=notes,inventory=[],canopies=crowns,
        counts=dict(vegetationReturnsSelected=len(points),canopyAggregates=len(crowns),
                    centresOnParcel=sum(c['centreOnParcel'] for c in crowns),municipalInventoryRecords=0))
    data['limitations'] = [('Classified crowns approximate existing vegetation. Check stems and roots on site before excavation.' if
        t.startswith('Existing vegetation') else t) for t in data['limitations']]
    path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
    print(name,acquired,data['existingVegetation']['counts'],flush=True)

refresh('orla-1','orla')
refresh('emilii-plater-43','emilii-plater')
