# Orla 1 and Emilii Plater 43 · Garden Lab 1.44

Two additional Gdańsk Brzeźno properties are available in the property selector. Each uses a separate measured dataset and local coordinate frame. Property-specific URLs, saved designs, comparison A and exported scenarios retain the selected property's identity. The saved-state schema remains 39.

## Address and parcel identity

| Property | Official parcel | Polygon-derived area | Street-edge frontage | Local depth | Rear-garden direction |
| --- | --- | ---: | ---: | ---: | --- |
| Orla 1 | 226101_1.0034.197 | 669.16 m² | 18.71 m | 42.98 m | West, true bearing 269.08° |
| Emilii Plater 43 | 226101_1.0034.250 | 467.73 m² | 16.33 m | 28.99 m | SSW, true bearing 202.54° |

The frontage is the selected mapped street edge; depth is the extent along the local garden axis. These are irregular cadastral polygons, so multiplying frontage by depth does not give their area. No advertised area is used to stretch either outline. Cadastral geometry identifies the mapped parcel and does not establish ownership or a sale boundary.

The official UUG address service returned exact city, street and number matches, with accuracy 1, on 1 December 2026:

- [Orla 1 address](https://services.gugik.gov.pl/uug?request=GetAddress&address=Gda%C5%84sk%2C+Orla+1): EPSG:2180 point 476332.65 E, 727070.81 N.
- [Emilii Plater 43 address](https://services.gugik.gov.pl/uug?request=GetAddress&address=Gda%C5%84sk%2C+Emilii+Plater+43): EPSG:2180 point 475993.39 E, 727022.95 N.

Each point lies inside both the selected official parcel and the selected LoD1 house footprint. The raw address responses, parcel rings, source identifiers and SHA-256 digests are retained in the source snapshots.

## Measured context

The cadastral outlines come from [ULDK parcel 197](https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0034.197&result=geom_wkt&srid=2180) and [ULDK parcel 250](https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0034.250&result=geom_wkt&srid=2180). House and surrounding-building footprints come from the [GUGiK 2024 Gdańsk LoD1 archive](https://opendata.geoportal.gov.pl/InneDane/Budynki3D/LOD1/2024/22/2261.zip), tile `2261_N-34-50-c-d-1-1.gml`.

The [official 1 m terrain model](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/81008/81008_1561323_N-34-50-C-d-1-1.asc) supplies an analytical crop around each property and a separate coarser context-rendering crop. Coordinates use EPSG:2180 horizontally and PL-EVRF2007-NH vertically. Solar position uses each site's geographic latitude and longitude; compass labels also account for grid convergence.

Class-6 LiDAR returns supply reduced roof samples for each house and five selected privacy targets. Orla also samples its retained outbuilding. The Orla source is tile [1559925](https://opendata.geoportal.gov.pl/NumDaneWys/DanePomiaroweLAZ/81005/81005_1559925_N-34-50-C-d-1-1-1-4.laz). Emilii Plater combines [1559924](https://opendata.geoportal.gov.pl/NumDaneWys/DanePomiaroweLAZ/81005/81005_1559924_N-34-50-C-d-1-1-1-3.laz) and [1559930](https://opendata.geoportal.gov.pl/NumDaneWys/DanePomiaroweLAZ/81005/81005_1559930_N-34-50-C-d-1-1-3-1.laz) so the large rear target is fully covered. Other surrounding buildings retain their official LoD1 median roof heights. Source footprints and elevations are preserved through the local coordinate transforms.

Orthophotos were used to cross-check frontage, garden orientation and building arrangement. Existing vegetation has not been separately inventoried for these two sites. Façade windows and finishes are illustrative; neither property has an imported measured interior plan or an inferred basement conversion.

## Fitted garden proposals

The terrace, pool, jacuzzi, furniture, hedges, glazing and entrance paving are proposals fitted to the measured outlines. Their placement is not evidence that these features already exist. Floor offsets and upper-floor viewpoint heights are explicitly adjustable assumptions.

Orla uses a west-facing 6.0 × 3.8 m terrace and an 8.0 × 3.0 m pool, with a garden route and seating in the remaining clear space. Its separately mapped low outbuilding is retained as `building-20`; its use is not established. The model renders that structure, excludes its footprint from garden fill and lawn quantities, filters conflicting styled furniture, and reports conflicts when proposed features overlap it.

Emilii Plater uses a SSW-facing 7.7 × 3.6 m terrace and a narrower 7.3 × 2.2 m pool along the side of the garden. A threshold connector follows the stepped rear house envelope. Both proposals include a compact jacuzzi and their own entrance pads, observers and boundary-access assumptions.

The existing renovation catalogue applies to each mapped building envelope. Original and renovated exterior views, night lighting, plan measurements, sunlight and privacy comparisons use the selected dataset. Detailed interior navigation, Sternicza's basement-garage conversion and its specialized spa layouts remain tied to their documented source property.

Budgets use a pool-and-jacuzzi scope for these proposals. Quantities use the actual dimensions; existing dated whole-installation planning benchmarks remain clearly marked as allowances rather than current contractor quotations. Turning allowances off leaves missing work as quote-required. There is no sauna, firepit or refrigerated-plunge cost added to either proposal.

## Reproducibility and validation

- [Orla dataset](../data/orla-1.json), [native source snapshot](../data/orla-source.json), and [builder](../scripts/build-orla-data.py).
- [Emilii Plater dataset](../data/emilii-plater-43.json), [native source snapshot](../data/emilii-plater-source.json), and [builder](../scripts/build-plater-data.py).

The builders retain original source URLs and file hashes, verify address/parcel/house agreement, require full LiDAR coverage for sampled roofs, and check proposed footprints against the parcel and retained structures. Large official archives remain downloadable originals rather than duplicate repository binaries.

The property tests independently pin raw cadastral rings, exact address points and house identifiers. They check coordinate recovery, terrain coverage, actual proposal fit, retained-outbuilding behavior, budgets, compass/solar calculations and share-state isolation. A dedicated real-WebGL browser suite exercises both properties through the public controls and captures original daytime, renovated daytime and renovated nighttime views. The existing release checks remain in place.
