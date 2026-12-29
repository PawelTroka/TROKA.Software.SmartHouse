"""Shared classification, roof thinning and canopy grouping in local metres."""
import math
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree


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


def canopy_groups(points, centre, ground, native, boundary, radius, acquired):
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
        if np.linalg.norm(xy - centre) > radius:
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
                       'sourceId': 'gugik-als-2024', 'acquired': acquired})
    return sorted(crowns, key=lambda crown: crown['id'])
