# Outdoor usability — 1.43

The owner feedback is implemented in shared geometry, rendered objects, physical/free walking, export and schema 39 share state. Active Sternicza adopts the new landscape. Archived schema 38 and earlier keep their literal previous lawn, entry route, loungers, open pool without a new cassette, unsealed garage portal and plunge alternative.

## Continuous grass instead of the rear-fill cliff

`garden-grading.js` uses the full available side-garden run: 18 m from site depth 0.6175 to 18.6175 m. A continuous cut-and-fill profile joins the original front grade to the raised rear lawn, with 0.75 m eased ends. Both 1.5 m-wide side routes use this actual terrain; there is no decorative ramp over an unchanged collision surface.

The default 0.5 m raise has at most approximately 3.44% longitudinal grade across the sampled route widths, with centre lines 2.34% west / 3.29% east. At the maximum 1 m raise, the maximum sampled longitudinal grade is approximately 6.34%. These percentages describe the proposed transition, not the entire existing terrain or cross slope. Native surveyed-grid variation remains outside the transition, and a landscape contractor must resolve final crossfalls, drainage, soil compaction and levels at the house. The proposal removes the previous sudden rear-fill step. Tests walk both routes physically at 0.5 and 1 m raise and check continuous elevations.

The mowing rationale is to use a broad lawn transition and maintain access without steps. Mower capability is model-specific. Husqvarna's [riding-mower hill guidance](https://us-support.husqvarna.com/en/riding-lawn-mower/How-to-Operate-on-hills-223) specifies a 15° limit for that class and directs travel up/down rather than across slopes. Its [Automower troubleshooting guidance](https://www.husqvarna.com/uk/support/articles/no-drive-automower-error-message-ka-01452/) also identifies wet grass and excessive slope as causes of lost traction. These sources do not certify every mower, wet-weather walking, or this site's final landscaping. The lawn is not represented as a regulatory accessible ramp.

A separate `costSideGardenGradingQuote` covers the additional front/side landscape work. Existing rear bulk-fill quantities are retained to avoid charging for the same rear fill twice; the additional work remains unpriced until quoted.

## Straight entrance and pool-facing loungers

The front route has one centreline from the actual pedestrian gate to the foot of the real entrance stair. The default has 10 equal slabs, approximately 1.20 × 0.791 m, with 55 mm joints. All footprints rotate with the same line, and the final slab clears the first riser by a narrow joint. The renderer uses those polygons, including subtraction of any garage excavation. Stair levels use the same proposed ground as the lawn and walking model.

Garden loungers share one aligned row on the west side of the pool. Heads face west and feet face east toward the water, with consistent 1.10 m centre pitch and 0.32 m clear gap between 0.78 m-wide units. The existing 2/3/4-bed count control is retained. The exposed right-side garden stays without dining or extra seating. The pool route now reaches the near coping corner before the bed row; its light moves to the clear near side of that route. All five destinations remain connected, with six route fixtures.

## Pool cover

`poolCoverEnabled` adds six rigid slatted leaves, with the same slide-then-lift principle as the existing spa covers. `poolCoverClosed` is independent of the jacuzzi and optional plunge. Leaves retract below a fixed near-end apron, leaving no parked deck over the lawn or sunbeds. The default apron is site x 15.41–18.79 m and depth 23.1833–24.50 m, approximately 3.38 × 1.317 m. The default cassette check confirms it stays inside the parcel, clears the actual path and furniture polygons, and keeps the selected 0.75 m trunk-centre buffer. This buffer is a layout assumption, not a tree-root protection survey.

Rendered vertices and exposed footprints update together. Only exposed leaves create walking supports. Open water returns to swimming behavior; a closed pool preset stands on the cover. Plan and section drawings and shade occluders use the same cover. Tests sample all water area when closed, compare mesh bounds at five travel positions, and check open/closed walking behavior.

The [US EPA WaterSense pool guidance](https://www.epa.gov/watersense/pool-water-efficiency) supports covering unused water to reduce evaporation and retain heat. No project-specific energy saving is claimed. This visualizer's supported sliding-deck concept is not a certified safety cover: the final supplier must design load capacity, supports, interlocks and entrapment protection. Its price is not established by the old generic pool package allowance; the installed quote must explicitly include it.

## Rinse station or cold plunge

The default uses the retained small spa footprint beside the sauna as an on-demand rinse station: a real metal shower column, rain head, hand rinse, linear drain, dry flush pad and small standing toiletries shelf. It adds no garden seating, standing chilled basin or simulated chiller. Pool users and sauna guests can rinse there without maintaining another refrigerated pool.

`coldPlungeUse` selects `shower` or `plunge`; the existing footprint and route anchor remain compatible. Shower mode has no water surface, basin excavation, plunge cover, swimming state, water-depth dimension or cold-plunge quote. Selecting plunge restores the existing water, depth, excavation, cover and quotation. `costSpaRinseStation` is a separate installed quote including supply, drain, shutoff and frost draining; zero remains quote-needed. The former plunge quote survives switching but cannot price the shower.

## Sectional garage door

Eight actual hinged sections follow vertical tracks, a curved return and ceiling tracks in the existing garage portal. This matches the general sectional mechanism described by [Hörmann](https://www.hormann.co.uk/home-owners-and-renovators/garage-doors/sectional-garage-doors/); it is not a reproduction or specification of a particular product. The closed panels block physical navigation. Opening moves them overhead and permits entry. Free exploration remains free.

The default entire rendered assembly, including tracks and operator, has a sampled maximum elevation 3.3251 m below the actual slab underside 3.3376 m. The maximum panel top during its sweep is 3.3016 m. Fully open panels have underside 3.2296 m, above the 2.10 m-high portal's top 3.1864 m. These are geometry checks, not construction clearance certification. A supplier must specify springs, mounting, obstruction detection, restraints and the finished opening. Insufficient modeled headroom is reported and does not animate an impossible fit.

## Verification

- `tests/outdoor-usability.test.mjs`: seven focused regressions covering actual geometry, walking, alternatives, quote separation and sharing.
- Existing garden-living, spa-cover and spa-cost tests explicitly retain their historical plunge fixtures; no previous coverage is replaced by the new defaults.
- `scripts/outdoor-usability-browser-check.mjs`: one bounded CI-only WebGL session, using public controls, export and renderer diagnostics. Captures the graded garden/lounger layout, covered pool, closed/overhead garage and rinse alternative; verifies Save A / Compare / Share / reload.
- Scene diagnostics expose constructed front-paving groups, constructed styled loungers, actual rinse group presence, visible pool leaves and sectional-door position. Browser screenshots require review; syntax checking alone does not count as a browser pass.
