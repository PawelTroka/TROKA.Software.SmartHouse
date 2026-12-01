# Metal boundary and gate proposal — 1.42

Research and model check: 29 November 2026. Applies to the Sternicza 11 concept.

## Design

The current proposal uses a 2.20 m high all-metal boundary with vertical profiles,
80 mm posts, top and bottom rails and matching gates. There is no opaque backing,
solid plinth, timber infill or intermediate horizontal climbing brace. Profile
tops are blunt. Finish colours and actual surface textures follow the dedicated
**Metal boundary fence** category, including the Custom renovation style.

The separate pedestrian and basement-ramp openings remain 1.20 m and 6.60 m wide.
Both gates start closed. The pedestrian leaf opens into the plot; the two vehicle
leaves telescope beside the opening. Walking collision uses the fence/leaf
envelope, while visibility and sunlight use every actual metal member and gap.
The new fence is merged into one finish mesh to limit rendering draw calls.

The geometry is a design proposal; it does not establish structural strength,
security certification, manufacturer installation tolerances or parcel-specific
legal approval. Foundation, anchorage, wind loading, motor safety and street
access remain fabrication/design tasks.

## Height and projected area

Gdańsk's general landscape-resolution rules for new single-family fences impose
2.20 m maximum height and at least 35% openwork in orthographic view. The model
targets **64.95% solid area / 35.05% open area** in fixed bays and individual gate
leaves, leaving a 0.05 percentage-point numerical margin below 65%. Whole gate
spans include their jambs and operating clearances and are slightly more open.
This very small model margin does not stand in for fabrication tolerances.

The calculation is the union of the actual projected silhouettes, clipped to the
span measured between post axes. It counts posts, infill, rails, gate frames and
handles. Overlapping members count once. It follows the sloping finished-ground
line; discrete grade steps retain separate posts. Bar width is solved after the
fixed structural silhouette is measured. Merely using a 65% bar-to-pitch ratio
would overfill the fence once rails and posts were added.

`boundaryProjectedCoverage` computes polygon union area with an exact piecewise
linear sweep, rather than a raster estimate. `layout.projectedCoverage.spans`
records each fixed bay and the whole current gate opening. Independent ray-grid
tests check the resulting silhouette of a sloping bay and both closed gates.
Only the actual open gates receive their corresponding open-state coverage.

## Legal basis and limits

- **Gdańsk Resolution XLVIII/1465/18, 22 February 2018:** §4(2)(6) defines the
  openwork area calculation; §6(1)(3) provides the 2.20 m single-family height
  cap; §6(1)(5) provides the 35% minimum openwork. §6(2) permits customary metal
  construction materials. [Official provincial journal, 2018 item 1034](https://edziennik.gdansk.uw.gov.pl/WDU_G/2018/1034/oryginal/akt.pdf).
- **The local cap is separate from the national notification threshold.**
  Building Law art.29(1)(21) generally requires notification above 2.20 m, while
  art.29(2)(20) generally exempts fences no higher than 2.20 m from permission and
  notification. Notification does not override Gdańsk's local height cap.
  [Official consolidated Building Law, updated 8 October 2026](https://eli.gov.pl/api/acts/DU/2026/524/text/U/D20260524Lj.pdf).
- **New fences must follow the resolution.** The city's 2026 explanation confirms
  its application to newly erected fences across the municipality. Existing
  fences present when it took effect have different transitional treatment.
  [Official municipal explanation, March 2026](https://download.cloudgdansk.pl/gdansk-pl/d/202603271315/uzas-657.pdf).
- **No general neighbour-boundary opacity exemption was found in §6.** The same
  metal profile is used on every side. Specific zone exceptions exist: SR allows
  solid masonry and excludes mesh/thin rod panels; SP allows arbitrary opacity.
  Heritage and faithful-reconstruction cases also have specific provisions.
  The exact Sternicza parcel's subzone/heritage conditions were not independently
  established during this check; the model uses the general metal-fence profile.
- **2026 technical-rule transition:** ELI marks the former technical-conditions
  regulation as repealed in September 2026. Current Building Law arts.102a–102b
  permit use of the earlier technical provisions during an 18-month transition
  beginning 20 September 2026. The model follows the earlier fence provisions:
  no hazardous elements, no sharp elements below 1.80 m, no outward gate swing,
  vehicle entrance at least 2.40 m and wicket at least 0.90 m, subject to separate
  fire-access rules where applicable. [Former regulation, §§41–43](https://eli.gov.pl/api/acts/DU/2022/1225/text/O/D20221225.pdf)
  and [official legal-status record](https://eli.gov.pl/eli/DU/2022/1225/ogl).

## Compatibility and verification

The `metalPalisadeFence` flag selects the new geometry. Saved pre-1.42 designs
retain their prior style-specific fence recipes when migrated with this flag
false. `BOUNDARY_GEOMETRY_KEYS` includes the flag so visibility, sunlight and
physical walking invalidate their geometry when the proposal changes.

Tests cover polygon unions with overlap, slope and rotation; every fixed bay and
complete gate span; all preset styles; unchanged clear openings; gate toggles;
plot containment; member heights; ray/area agreement; and one-mesh rendering.
