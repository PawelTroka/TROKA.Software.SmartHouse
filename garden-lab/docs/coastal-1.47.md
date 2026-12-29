# Three coastal gardens · 1.47.0

[Compare the three designs](https://paweltroka.github.io/TROKA.Software.SmartHouse/?site=kaszubska-2a&v=1.47.0&compare=coast&trees=works) · [SKM and mainline](https://paweltroka.github.io/TROKA.Software.SmartHouse/?site=kaszubska-2a&v=1.47.0&rail=1) · [Orla road noise](https://paweltroka.github.io/TROKA.Software.SmartHouse/?site=orla-1&v=1.47.0&rail=1&layer=DrogiLDWN) · [Emilii Plater tram](https://paweltroka.github.io/TROKA.Software.SmartHouse/?site=emilii-plater-43&v=1.47.0&rail=1)

The comparison covers fixed, hypothetical starting designs. Changing your own saved layout leaves these results unchanged. For a personalised run, use the main garden controls and the Sun & shade or Sightline view. The property selector keeps the seven existing designs independent.

## What drives the result

| Starting layout | Kaszubska 2A | Orla 1 | Emilii Plater 43 |
| --- | ---: | ---: | ---: |
| Rear garden after buildings | 297 m² | 386 m² | 204 m² |
| Remaining after proposed deck, pool and other deductions | 216 m² | 333 m² | 155 m² |
| Gentler subset of remaining ground | 95 m² | 256 m² | 108 m² |
| Water surface | 7.5 × 3 m | 8 × 3 m | 7.3 × 2.2 m |
| Pool edging to nearest boundary | 4.48 m | 3.14 m | 1.35 m |
| June pool hours with 3D canopy envelopes | 9.37 | 0.32 | 0.74 |
| June pool hours with recorded laser cells | 8.41 | 0.07 | 0.50 |
| June pool hours with only the work footprints cleared vertically | 9.15 | 3.44 | 3.46 |
| Same test, pool hours after 16:00 | 2.14 | 0.18 | 0.00 |
| June pool hours with only off-parcel vegetation cells retained | 10.10 | 10.15 | 8.45 |

The Sopot pool gets afternoon sun even with most neighbouring vegetation in place. Orla offers the largest area for relocation or a different planting design. Its result depends heavily on how much canopy can be retained or altered. Confirm actual tree positions and rights before treating any open-sky result as achievable. The 821 m² Sopot listing is unverified. Only parcel 187 contributes to the 668.42 m² model.

## Geometry and screening

Rear area is the portion of each mapped parcel behind the model's rear terrace reference line, excluding the mapped house and retained buildings. Orla keeps the 49.50 m² outbuilding. The remaining area deducts the deck, pool with its 28 cm coping, spa where applicable, and the two approximate Sopot pond and gazebo outlines. The gentler subset uses 25 cm samples at least 1 m inside the parcel, with local slope up to 10% from the 1 m terrain surface over a 2 m baseline. This is an analysis convention. Trees, roots, utility routes, steps, paths and planting can further reduce usable area. None of these measurements establish permissions, setbacks or title.

Each design uses 2.5 m side and rear hedges, a 1.6 m front hedge, original ground and its own starting floor and terrace. Sunlight uses Garden Lab's direct-ray engine on a nominal 1 m grid, with a sample on the clipped part of each pool edge cell. Retained outbuilding footprints are excluded from outdoor samples. A daily equivalent hour is one hour of direct sun across the full sampled zone. Ten-minute samples are integrated using composite Simpson's rule, Europe/Warsaw local time in 2026. These are potential direct-sun hours. Weather, reflections and diffuse light are excluded.

For comparability the table reports the percentage of façade rays blocked from each eye position. The main interface also counts roof and high-feature rays. Five selected neighbouring buildings per site have different sampling densities. A visible ray may end on a blank wall and a single real window can overlook a pool. Sopot has a shorter mapped neighbourhood extent, so distant obstructions may be missed. Hedges and crown groups are idealised. Leaf-off comparisons treat species without information as deciduous.

GUGiK laser data from 23 September 2024 in Sopot and 1 October 2024 in Brzeźno provides respectively 29, 21 and 28 modelled crown groups for Kaszubska, Orla and Emilii Plater. The scan can predate garden changes. Species, individual stems and their ownership are unverified. The alternative laser-cell test uses opaque 0.5 m cubes containing classified vegetation returns at 1–45 m above terrain within 46 m of each reference point. This can fill small gaps and miss unsampled branches. The clearance scenario omits cubes whose horizontal centres fall over the proposed pool including coping or terrace. The outside-only scenario omits all cubes over the parcel, including any branches projecting in from outside. These sensitivity tests do not assume that trees can be removed.

## Transport and sound

Open **Rail & noise · 3D** inside any of these properties. The selected line is cyan. The dotted measurement joins the fixed garden viewpoint to its nearest selected centreline. Rail, tram, platform edges and streets use [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). Local converted geometry is in the three rail JSON files. Source ways for the Sopot main line are [1415860074](https://www.openstreetmap.org/way/1415860074) and [1415860075](https://www.openstreetmap.org/way/1415860075). SKM uses [27651943](https://www.openstreetmap.org/way/27651943) and [375219713](https://www.openstreetmap.org/way/375219713). The nearest Brzeźno tram alignment is [61415115](https://www.openstreetmap.org/way/61415115). The layer covers a local window of these networks. Heights use GUGiK bare terrain, with graphical offsets for track visibility. Distances are horizontal, measured to centrelines.

**Relative rail level** uses −10 log₁₀(distance / 25 m) for an ideal long line. The coloured bands show horizontal distance, with about a 3 dB change per doubling. This illustrates geometric spreading only. It cannot rank the absolute loudness of trams and trains, estimate pass-by peaks, combine services, predict sleep disturbance or account for structures, cuttings, rolling stock, horns, speed, ground absorption or vibration. See [FHWA noise fundamentals](https://www.fhwa.dot.gov/environment/noise/regulations_and_guidance/polguide/polguide02.cfm). [SKM](https://bip.skm.pkp.pl/c102/strategiczne-mapy-halasu) makes the detailed Sopot sheets for line 250 available on request. The Sopot layer supplies no official dB level.

The [Gdańsk municipal 2022–27 noise map](https://www.gdansk.pl/urzad-miejski/wydzial-ekologii-i-energetyki/Portal-mapy-akustycznej-Gdanska-2022-2027,a,255680) provides separate tram and road layers for the day-evening-night and night indices. These long-term noise bands are independent of the rail-distance demonstration. The Orla front sample falls in the 55–59.9 dB road band for the day-evening-night index. At the two rear garden viewpoints the selected services returned no band. Blank cells carry no numeric value. At boundaries the sampled layer may differ from the original by a few metres.

## Reproduction

Run the two original Brzeźno property generators first if starting from raw building data. For the checked-in properties, prepare a working directory outside the repository with the survey files from the source JSON snapshots, using the names below. Python dependencies include NumPy, SciPy, Shapely 2, Pillow for reading the classified rasters, pyproj, laspy and lazrs.

- Save the Sopot and Gdańsk terrain sheets as 2264.asc and 2261.asc. Copy or symlink 2261.asc to dtm.asc. The laser tiles are 1559653.laz, 1559924.laz, 1559925.laz and 1559930.laz. The scripts verify Brzeźno tile hashes.
- Save the OSM XML responses referenced by mapUrl in the rail datasets as sopot and map, respectively. As map data changes, fresh extracts can differ.
- For each GeoGdańsk source URL in the city section of the rail datasets, save /0?f=pjson as desc followed by the service name. Save the matching /export response as img followed by the service name. Use bbox=475660,726700,476630,727370 with bboxSR=2180, imageSR=2180, size=970,670, transparent=true, format=png32, f=image. A 2 m display grid samples the nearest published colour class. Transparent pixels remain unclassified.

```sh
python scripts/build-coastal-canopies.py "$SURVEY"
python scripts/coastal-returns.py "$SURVEY"
python scripts/build-rail-context.py "$SURVEY"
COASTAL_CELLS="$SURVEY" node scripts/coastal-comparison.mjs
npm test
npm run build
```
