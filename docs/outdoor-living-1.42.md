# Terrace, boundary and personal finishes · 1.42.0

This update implements the owner's November 2026 feedback for Sternicza 11.
The geometry is a planning proposal within the existing mapped model.

## Terrace and balcony

The full-width renovation terrace has two sunbeds at its far left and a dining
table with six separate chairs at its far right, with left and right named
looking out from the living room towards the garden. The two sunbeds share a
headrest direction. The central jacuzzi, its service space, threshold route,
garden-edge route and concealed cover cassette remain clear. A deliberately
narrowed terrace only shows the furniture that fits and explains any omission.

The balcony uses two minimal outer metal columns, one at each garden-facing
corner. They are real geometry, and the same columns and illustrative front
edge beam enter sightline, shade and circulation calculations. The 180 mm square
column reservations, 240 mm edge beam and 250 mm slab are **not engineered
sections**. Loads, spans, bracing, connections to the house and foundations need
a structural design before those dimensions can be accepted. Transparent
balcony guard glazing provides no opaque screening credit.

Two physical column speakers aim towards people seated in the jacuzzi. Two
separate overhead speakers face down from the roof. Their positions follow the
selected cover: when a shallower roof no longer covers the whole spa, the
overhead devices stay attached within the roof footprint and the app explains
the reduced overlap. The **Terrace / jacuzzi audio** switch controls this outdoor
zone independently of the indoor cinema. Equipment weather ratings, cable
routes and electrical protection require project selection; this is a placement
model, not a sound-pressure or acoustic-coverage simulation.

## Kitchen and cinema

The 60 cm wine cooler is replaced by closed storage drawers for shakers,
containers and kitchen supplies. Both dishwashers and the rest of the fitted
kitchen remain in the coordinated layout. Original archived designs can still
show their historical wine appliance.

Cinema layouts A, B and D retain their 7.2.4 channel arrangement. Surrounds may
move to a real wall only where their mounting envelope clears every actual
window, HST opening and passage. The search permits a small angular compromise:
side surrounds use 90–110°, rear surrounds 135–150°. Wall-end clearances,
mounting height and distance to listeners are also checked.

| Layout | Feasible on-wall surround | Other surrounds |
|---|---|---|
| A · Right-wall cinema | Right side surround on the inner crosswall | Slim stands |
| B · Left-wall cinema | None within the allowed positions | Slim stands |
| D · Crosswall cinema | Left back surround on a solid side-wall section | Slim stands |

Layout C remains the bright living-room alternative without cinema equipment.
An existing HST panel is never treated as a mounting wall. Speaker placement is
a layout study; final bracket, wiring, calibration and listening checks remain
part of the audio installation.

## Metal fence

The new 2.20 m fence and matching gates use vertical metal profiles with no
opaque backing or timber infill. Fixed spans target 64.95% solid projected area,
including posts and rails, against the general Gdańsk requirement for at least
35% openwork. This is the applicable general single-family design basis, not
parcel-specific legal approval. Special-area and heritage conditions still
need confirmation for the actual fabrication brief.

The [fence specification and legal sources](metal-boundary-1.42.md) explain the
orthographic-area calculation, gate openings, material choices and limitations.
The general national 2.20 m notification threshold is distinct from the city's
local maximum-height rule.

## Three pines closer to the boundary

The default three pines now have trunk centres 0.756, 0.999 and 0.996 m from the
mapped boundary, with 4.26–8.15 m separation. Their size is unchanged. A bounded
comparison of 6,026 admissible trios prioritized the living room and jacuzzi,
then the occupied terrace and pool, with lower weight for the upper balcony.

The requested boundary placement improves dining and firepit screening but
does **not** recover the old jacuzzi result: the mean sampled blocked-ray
fraction changes from 93.20% to 82.61%. The old positions remain selectable as
**Previous 1.41 pines · stronger jacuzzi screen**. The tree panel discloses this
tradeoff and links to the full [viewpoint comparison](priority-pines-1.42.md).

The reported fractions are sampled rays towards PCK3, not guaranteed privacy or
facade area. They include the actual cover and existing summer foliage. Crowns
overhang the boundary; the study also supplies boundary-clipped and
no-existing-foliage sensitivity cases. The search is bounded and does not claim
a continuous global optimum or a nursery installation specification.

## Distinct presets and Custom renovation

The 34 renovation presets now define 19 finish categories each. Their pigments
and fabrication recipes are unique, with at least 3.2 CIE Lab ΔE76 separation
between preset colours in each category. Actual diffuse, normal and roughness
pixel arrays are checked for duplicate results. Appropriate families such as
oak or linen may recur with a different authored finish; the catalogue does not
claim 646 separately sourced photographic scans or manufacturer products.

Choose **Custom renovation**, or **Customize this style**, to keep a base
architecture and independently choose a material, colour and texture in every
finish category. Exterior and Interior groups keep the editor manageable.
Individual Reset controls and **Restore base finishes** remove overrides. The
boundary category offers metal materials so its structure remains consistent.
The [finish documentation](custom-finishes-1.42.md) describes the category list,
photographic substrate treatment and state handling.

## Saved designs and verification

State schema **38** adopts the new features once for the active Sternicza saved
design. Only an unedited previous three-pine preset adopts the new tree
positions. Deliberate tree moves and specimen changes remain intact. Versioned
older share links and saved comparison A retain their geometry and equipment
choices. Custom materials survive undo/redo, A/B, share links and JSON export.

The previous release's empty right-hand garden seating area, aligned pool
sunbeds, closed street-facing ground-floor bathroom wall and reflective side
glazing remain. Reflective glass still needs a blind when the bathroom is
brighter than outdoors.

`npm test` checks geometry, clearances, state migration, actual rendered object
construction, tree visibility and finish uniqueness. The bounded
`outdoor-living-browser-check.mjs` CI scenario checks actual WebGL scene
diagnostics, wall mounts, custom material edits, A/B, Share and reload, and
captures review screenshots. Existing rendering and walking acceptance gates
remain in place.
