# Jaśkowa Dolina 51 · Garden Lab 1.45.0

Jaśkowa Dolina 51 is the sixth independent Garden Lab property. Its address, parcel, house, surrounding buildings, terrain and canopy observations come from property-specific public data. The terrace, pool, jacuzzi, floor offset, openings, furniture, lighting and planting are adjustable exterior proposals.

[Open the property](https://paweltroka.github.io/TROKA.Software.SmartHouse/?site=jaskowa-dolina-51&v=1.45.0) · [Runtime dataset](../data/jaskowa-dolina-51.json) · [Native source snapshot](../data/jaskowa-dolina-source.json)

## Address, parcel and frontage strip

The official UUG response matches **Gdańsk, Jaśkowa Dolina 51** with accuracy 1. Its EPSG:2180 address point is **E 473915.84, N 723081.22**. That point lies inside both the selected ULDK parcel and the complete selected LoD1 house footprint.

| Item | Mapped value | Treatment in Garden Lab |
|---|---:|---|
| Main parcel `226101_1.0041.492/2` | 935.19527 m² | The complete unscaled polygon is the selected site; the interface rounds its area to 935.20 m². |
| Separate frontage strip `226101_1.0041.492/1` | 59.01399 m² | Shown as cadastral context in Plan and 3D; excluded from site area and garden quantities. |
| Main parcel plus strip | 994.20926 m² | Arithmetic only; this does not establish common ownership, sale inclusion or access rights. |
| Main parcel frontage | 22.64180 m | Edge adjoining the separate frontage strip. |
| Maximum local depth | 47.26178 m | Derived from the irregular parcel, not a rectangular plot assumption. |
| Road parcel | `226101_1.0054.1/1` | Street context beyond the separate strip. |

The matching MARGO listing reports approximately 990 m², with a 23 m front, 45 m depth and 18 m rear. Its retrieved text does not show house number 51. Those figures remain reported context, while the official address point establishes the exact site identity. The apparent similarity between 990 m² and the sum of two parcels is not evidence that both parcels belong to the sale.

The separate strip is labelled explicitly, carries `includedInSite: false` and `saleScopeVerified: false`, and is exported under `siteContext`. Proposed pedestrian and side-access gaps do not establish a right to cross it.

Sources: [UUG exact address](https://services.gugik.gov.pl/uug?request=GetAddress&address=Gda%C5%84sk%2C+Ja%C5%9Bkowa+Dolina+51), [ULDK main parcel](https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0041.492/2&result=geom_wkt&srid=2180), [ULDK frontage strip](https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0041.492/1&result=geom_wkt&srid=2180), and [MARGO listing MO04283](https://ogloszenia.trojmiasto.pl/nieruchomosci-sprzedam-rynek-wtorny/dom-wolnostojacy-gdansk-wrzeszcz-ogl66136834.html). Retrieved 2 December 2026; the listing reports an update on 23 November 2026.

## House, orientation and terrain

The selected house is LoD1 object `ID-2261-26BC7443-0B9F-FAF6-E053-CA2BA8C0FAE4`, from tile `2261_N-34-50-c-c-4-2.gml`. Its native footprint is retained at approximately **115.33 m²**. The source base is **36.61 m**, the LoD1 median roof elevation **44.80 m**, and the highest retained building-class return **47.86 m**, all in the documented national height datum. A maximum roof return is not a surveyed ridge or approved building height.

Class-6 LiDAR returns provide 305 reduced house roof points from 3,248 source returns. Five neighbouring privacy targets also have sampled roof detail. Forty surrounding LoD1 building volumes are retained, including 25 across the street. No second LoD1 building intersects the selected parcel; this does not exclude small sheds or later changes missing from the source.

The local origin is the northeast end of the southeast-facing frontage. Positive x points southwest, to the physical left when looking out of the house; positive y runs northwest into the garden. The rear axis is **315.12858° true** after the grid-convergence correction. Plan keeps the street at the top and displays true north. No reflection or arbitrary parcel rotation is used to imitate another property.

The 1 m DTM was acquired on **30 September 2024**, in EPSG:2180 / PL-EVRF2007-NH. The main parcel's sampled ground is approximately **35.89–37.84 m**. The garden is relatively level, while the forest beyond its rear boundary rises sharply. A separate 4 m terrain crop supplies the wider rendered hillside; the 1 m crop remains the local analysis surface. The broker's approximate altitude is not substituted for the measured elevations.

Sources: [GUGiK 2024 LoD1 archive](https://opendata.geoportal.gov.pl/InneDane/Budynki3D/LOD1/2024/22/2261.zip), [DTM tile 1561320](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/81008/81008_1561320_N-34-50-C-c-4-2.asc), and [LiDAR tile 1559874](https://opendata.geoportal.gov.pl/NumDaneWys/DanePomiaroweLAZ/81005/81005_1559874_N-34-50-C-c-4-2-1-1.laz). Native geometry, acquisition records and hashes are preserved in the source snapshot.

## Forest and existing canopy

The same LiDAR tile covers the complete house, the five selected neighbouring targets and a 120 m radius around the house. The derivation selects **2,269,967 vegetation returns** in classes 3–5 and reduces them to **206 canopy aggregates**. Five aggregate centres lie inside the selected parcel. This is a count of grouped envelopes, not a count of individual trees.

The reproducible reduction uses occupied 1 m cells, a 7-cell local-maximum filter, 7 m minimum peak spacing, connected components, and nearest-maximum partitioning within a component. Crown extents use the 1st–99th percentiles plus 0.35 m padding; crown tops use the 99.5th percentile. The compact dataset preserves the sampling and derivation parameters.

The controls show the measured canopy by default and can independently exclude it from shade/privacy analysis, hide it, or compare leaf-on and leaf-off conditions. Unknown species follow the existing May–October foliage assumption unless the user selects an override. Leaf-off crowns receive no opaque-foliage credit. Reconstructed trunks receive no numerical trunk-screening credit. All observed groups remain present, including on-plot groups, and they never become planting purchases.

The opening 3D camera uses an elevated street-side view because the previous general-purpose camera position fell inside the forest canopy. The authored view sits outside every measured crown and keeps representative roof and pool rays clear. This changes the presentation camera only: the measured trees and selected privacy-analysis observer remain unchanged. The other five properties retain their previous opening camera poses.

The nearest BDOT woodland polygon, `26BC7444-78D0-FAF6-E053-CA2BA8C0FAE4`, is labelled mixed forest and supports the wooded rear context. It does not establish individual species, trunk positions, root protection areas, ownership, a protected-area boundary or removal permissions.

Source: [GUGiK BDOT10k Gdańsk county](https://opendata.geoportal.gov.pl/bdot10k/schemat2021/22/2261_GML.zip), woodland feature version 12 August 2024, plus the classified LiDAR cited above.

## Reported stream: alignment remains unknown

Potok Jaśkowy is reported to cross the property. Its channel position, width, banks, levels and crossing have not been georeferenced here. The runtime therefore contains **`watercourses: []`** and **`watercourseStatus: "reported-unlocated"`**. It does not draw an assumed channel, culvert or bridge, and it does not claim that a pool fits clear of the stream.

The evidence checks were:

| Source | Result and limit |
|---|---|
| MARGO listing | Reports a stream crossing and forest adjacency, but retrieved text omits number 51 and supplies no registered channel geometry. |
| Gdańskie Wody | Lists Potok Jaśkowy as a 2.05 km watercourse draining to Potok Królewski. This confirms the named watercourse, not its position on this plot. |
| BDOT10k hydrography | No stream, ditch or canal feature within 200 m in the inspected classes. This coverage gap is not evidence that the reported stream is absent. |
| Wody Polskie INSPIRE | Public capabilities were available; feature retrieval redirected to sign-in. No geometry was obtained. |
| Gdańsk IIP WMS | The inspected cadastral, land-use, building and utility layers show rear woodland but do not establish a natural channel axis. |
| GUGiK orthophoto | Dense canopy obscures the rear ground. No defensible stream trace was digitized; the request did not establish the image acquisition date. |

A local DTM depression is not converted into a stream line. The visible property note, Design checks, About section and JSON export preserve the uncertainty. Channel/bank survey, existing crossings, tree stems and roots must be resolved before setting excavation or fixed garden positions.

Sources: [Gdańskie Wody watercourse list](https://www.gdmel.pl/potoki-i-rowy/lista-potokow-i-rowow), [Wody Polskie INSPIRE documentation](https://isok.gov.pl/inspire.html), [Gdańsk IIP WMS](https://ewid-wms.gdansk.gda.pl/iip/ows), and [GUGiK orthophoto service](https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/HighResolution). The raw fixture directory preserves the bounded evidence record and inspected images.

## Initial exterior proposal

| Element | Initial concept |
|---|---|
| Terrace | 9.0 × 3.2 m, adjustable to a 3.6 m depth, starting at local x 6.0 and y 15.61610. |
| Threshold connection | A proposed 0.70 m bounding strip meets the slanted rear façade; approximately 2.85 m² lies outside the retained house footprint. |
| Pool | 10.0 × 3.5 m at local x 11.2, y 31.2. |
| Jacuzzi | 2.2 × 2.2 m on the terrace. |
| Living/terrace floor | Editable assumption, initially 0.45 m above the local DTM reference. |
| Garden fill | Initially zero; the mapped garden grade is retained. |
| Hedges and access | Proposed 2.5 m rear/side hedges and 1.6 m front hedge, with illustrative 1.2 m pedestrian and 3.0 m side-access gaps. |
| Furniture | Two fitted pool loungers, a dining area and a short path concept. |

The pool was positioned after comparing its coping footprint with the measured canopy envelopes. Its remaining crown-projection overlap is approximately **8.0 m²**. This comparison does not locate trunks or roots and does not establish excavation feasibility. No observed trees are removed from the dataset to make the proposal appear clear.

The threshold bridges the actual slanted source façade without changing the house polygon. Its shape, support and waterproofing are construction assumptions. Room arrangements, surveyed floor levels, interior structural work and a basement conversion are not supplied for this property. Upper-floor cameras and façade openings remain labelled concepts.

The budget uses the existing **pool-and-jacuzzi** scope with editable planning allowances and quote gaps. It excludes stream survey, crossing/channel/bank works, water-related excavation, associated retaining structures and unknown utility or tree works. The frontage strip contributes no site area or planting quantity. Crown visibility and seasonal settings do not add a purchase cost.

## State and validation

The property selector contains all six properties. Jaśkowa has independent defaults, local saved designs, comparison A, undo/redo and share-link identity. State schema 39 remains compatible; adding the site does not migrate or replace another property's saved design. Sternicza-only measured interiors, sea-view tools, pavilion and basement-garage proposals remain property-scoped.

Unit coverage verifies the exact address/parcel/house relationship, native-to-local coordinate reconstruction, excluded frontage strip, terrain and solar frame, proposal fit, observer placement, cost scope, measured canopy activation and seasonal exclusion, context rendering/export, and saved-state isolation. An independent Shapely calculation supplies the sixth property's nearest-boundary regression fixture.

The dedicated `jaskowa-property` real-WebGL CI suite verifies the six-property picker, property-specific labels and source links, canopy controls, saved/A/B/shared designs across Jaśkowa and Orla, plan and scenario exports, the exterior-only scope, and completed current/day/renovation/night captures. Screenshot capture waits for the submitted scene and GPU-completion fence. Its report records the exact source commit and tree.

All forty existing CI jobs and their checks, image tolerances, performance requirements and time bounds are retained. The new property suite is the forty-first job. Local verification uses `npm test` and `npm run build`; release publication uses the static build artifact associated with the validated source tree. Release evidence records the actual CI outcome and capture provenance.

## Reproducibility and retained evidence

Run the builder from `garden-lab/` with Python packages `numpy`, `scipy`, `pyproj`, `shapely`, and `laspy[lazrs]` available:

```bash
python scripts/build-jaskowa-data.py --source-dir /tmp/jaskowa-sources --download
```

The builder records native address/parcel/building evidence, frame transforms, acquisition metadata, reduction parameters and raw-source hashes in `data/jaskowa-dolina-source.json`. Small verbatim responses, source extracts, context evidence and inspected map images live in `data/sources/jaskowa-dolina-51/`. Large original elevation and building archives are retrieved from their recorded public URLs and are not duplicated in the repository.

| Original source | SHA-256 |
|---|---|
| LoD1 county archive | `1d4b108e07ed44ed630f493bceec9452ebbd6a2fe6cb44a88032281ccd0a0da2` |
| LoD1 selected tile | `6b425e4f66c91f1722027dc3c3097e952814aca6e215c9a85be5f783989a11a2` |
| DTM tile 1561320 | `dcb8a7e48bf1f62d357925c431b0042b21183c283655058c9e13d801559884e9` |
| LiDAR tile 1559874 | `7a6f6f6aeef6c78364261627a6e5c1039b2b0168efd54c80f42c28fb74c10c92` |
| BDOT10k county archive | `e8aa3bc24a74ac339d0d6182fc01486ab04420f2f26974f9ee1557084fcfa0f8` |

The dataset is a dated, sampled planning model. Its exact source identities and explicit unknowns make the proposal reviewable; they do not replace a current boundary, building, tree or watercourse survey.
