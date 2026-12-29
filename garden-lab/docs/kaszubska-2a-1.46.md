# Kaszubska 2A · Sopot, Kamienny Potok

[Open the property in Garden Lab](https://paweltroka.github.io/TROKA.Software.SmartHouse/?site=kaszubska-2a&v=1.46.0)

Select **Plan** to inspect the boundary, **Sightline** for a section from the selected viewpoint, or **Sun & shade** to compare the garden across the day. Use **Save A** before changing foliage or screening to compare the same viewpoint. Each property keeps its own scenarios. Shared links use state version 39.

## What is included

The [GUGiK address point](https://services.gugik.gov.pl/uug?request=GetAddress&address=Sopot%2C+Kaszubska+2A) falls inside the mapped house and [parcel 226401_1.0006.187](https://uldk.gugik.gov.pl/?request=GetParcelById&id=226401_1.0006.187&result=teryt,geom_wkt). The link between this address and the sale photographs remains an inference. Confirm it with the seller.

| Evidence | Treatment |
| --- | --- |
| Parcel 187 | The original boundary encloses 668.42 m². Its frontage spans about 24.21 m and the longest local depth is 29.94 m. The plan keeps the street at the top, so north points down. The rear axis is 356.61° true. |
| Advertised 821 m² | The additional 152.58 m² remains unverified. Parcel 26/3 adds only about 22.51 m² even if included. The model excludes it, the higher land on 91/5 and the eastern lawn on 27/9 from the selected property. Check parcel numbers, title and access rights. |
| Buildings | GUGiK LoD1 supplies the retained house and eight nearby footprints. Two further buildings above the bank use OpenStreetMap outlines. The house has 390 sampled roof points. Five neighbouring buildings have sampled roof and façade targets for privacy analysis. Individual windows are unverified. |
| Heights | The 1 m ground grid and coarser 4 m surroundings use PL-EVRF2007-NH elevations. The living floor starts 0.40 m above the garden reference as an editable assumption. Verify the slope, retaining works, threshold and drainage on site. |
| Vegetation | The 23 September 2024 laser scan provides 83,703 selected vegetation returns grouped into 29 canopy envelopes. One centre lies inside the parcel. Each group may contain multiple plants or part of a crown. Use both leaf-on and leaf-off views. |
| Water and gazebo | Dashed blue and brown shapes in the plan approximate the visible pond and gazebo from an orthophoto. They are reference outlines only. The cascade, structures and water depths require a survey. These marks contribute no shadows, collision checks or costs. |

## Starting layout

A proposed 9 × 3.2 m terrace follows the rear façade, with a 2.2 × 2.2 m jacuzzi on the deck. A 7.5 × 3 m pool runs across the lawn. Its outer edging is about 4.48 m from the nearest parcel edge. This geometric clearance does not establish that construction is permitted.

The starting pool footprint including edging overlaps about 14.9 m² of projected crown envelopes. A classified shrub group overlaps the terrace and spa. Check stems, root protection zones and whether vegetation has changed since the survey. No removal is assumed. Confirm local Sopot planning conditions, utilities, soil stability and excavation access. The exterior concept has no measured room layout or basement conversion. Garden estimates exclude acquisition costs, unpriced bank works, tree work and pond or gazebo alterations.

## Data and reproduction

[Source snapshot](../data/kaszubska-source.json) records the original coordinates, survey metadata and SHA-256 digests. The [derived model](../data/kaszubska-2a.json) includes the source links, assumptions and local frame. Address, parcel and elevation data come from GUGiK. The supplementary northern footprints are [way 125604622](https://www.openstreetmap.org/way/125604622) and [way 125611027](https://www.openstreetmap.org/way/125611027), [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). The transformed coordinates are available in [north.json](../data/sources/kaszubska-2a/north.json).

From the garden-lab directory, use Python with NumPy, SciPy, pyproj, Shapely and laspy with lazrs. Large source files stay outside the repository. Use a separate cache for this property.

```sh
python scripts/build-kaszubska-data.py --source-dir /tmp/kaszubska-sources --download --refresh-derived
npm test
npm run build
```

The tests check raw source hashes, the native parcel vertices, address containment, bearing, solar location, terrain, observer positions, design limits, plan overlays and saved state. The browser checks exercise switching between Gdańsk and Sopot.
