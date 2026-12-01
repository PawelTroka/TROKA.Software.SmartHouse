# Seasonal garden and coordinated smart lighting · 1.43

## Visible changes

The selected solar date now controls a seasonal visual layer. January has snow on eligible open garden ground and the actual house roof planes; December and February fade into and out of that peak. Canopy and sauna roofs receive a dusting. Spring has small blossom accents and fresher deciduous colour, summer retains a lighter flower scatter, and autumn has fallen leaves and warmer deciduous foliage.

Snow is a designed seasonal scenario, **not measured or forecast weather**. The ground patches follow the modeled terrain. Water openings, the house, the occupied terrace/balcony, terrace stairs, garden routes, sauna, plunge/shower and sunken fire lounge are excluded. Snow is not placed on pool covers in this release. The three screening pines remain evergreen, and the explicit summer/winter foliage-analysis overrides retain exactly their prior meaning. Visual snow, blossoms and leaves receive no extra privacy, shade, structural-load or walking-surface credit.

Smart lighting adds continuous interior cove runs, kitchen under-cabinet strips, a bias outline using the real TV position and dimensions, and slim floor accents where a free location fits. Cove runs stop at ceiling-mounted speaker reservations and tall cupboard tops. The exterior has eaves nodes, terrace soffit runs and a terrace-edge outline which leaves its stair opening clear. The existing landscape lights remain available alongside this additional layer.

| Scene | Intended use | Visual behaviour |
| --- | --- | --- |
| Warm everyday | Evening cooking, dining and relaxation | Warm white interior and terrace lighting |
| Cinema | Watching the TV | Lower indirect light with restrained cool-neutral bias; kitchen task light remains usable |
| Jacuzzi party | Social evening | Magenta, cyan and gold accents |
| Aurora | Quiet decorative atmosphere | Teal, blue and violet accents |
| Festive | Seasonal evening scene | Warm gold with ruby and emerald accents |

Interior and exterior dimmers are independent. The smart system uses the existing solar-elevation fade from twilight to night, rather than a fixed clock time. Disabling the legacy garden lights does not disable the new interior lighting. Party, Aurora and Festive can drift slowly through their palette; motion off or reduced motion holds the palette steady. Falling flakes are hidden when motion is paused; accumulated snow remains visible.

## Official product references

Reviewed 30 November 2026. These are product-family references for the visual proposal; the rendered fixtures are simplified design geometry, not supplier CAD or an order schedule. Pricing and availability are deliberately omitted.

| Role | Official EU product | Relevant manufacturer capability |
| --- | --- | --- |
| Eaves | [Govee Permanent Outdoor Lights Pro, H706A](https://eu.govee.com/products/govee-permanent-outdoor-lights-pro) | RGBICWW segmented colours, 2700–6500 K white range and outdoor eaves installation |
| Interior coves and under-cabinet light | [Govee COB Strip Light 2 Pro, H1AA5](https://eu.govee.com/products/govee-cob-strip-light-2-pro) | Continuous COB appearance, RGBWWIC and tunable white; manufacturer lists Matter support |
| The 85-inch TV | [Govee TV Backlight 3 Pro, H66A1, 75–85-inch variant](https://eu.govee.com/pl-pl/products/govee-tv-backlight-3-pro?variant=51761592205496) | Camera-based RGBWWIC backlighting and DreamView coordination with up to ten devices |
| Floor accent | [Govee Floor Lamp 3, H16B0](https://eu.govee.com/products/govee-floor-lamp-3) | Colour lighting, tunable white, dimming and Matter support |
| Terrace outline | [Govee RGBIC Outdoor Neon Rope Light, H61A8](https://eu.govee.com/products/govee-rgbic-outdoor-neon-rope-light) | Segmented RGBIC outdoor rope; the official specification lists IP67 for the strip and says the adapter is indoor-use only |

The preview does **not** connect to Govee, Matter, a television, a microphone, or a home-automation account. Party is a simulated colour scene, not audio synchronisation. Govee outdoor rope is not represented as an underwater pool light; existing pool luminaires remain a separate generic pool-light proposal. Final installation needs product-specific lengths, mounting details, cable routes, protected power-supply locations and compatible equipment. Renderer intensity values are illustrative and do not establish lux levels, glare compliance or manufacturer photometry.

## Rendering limits and compatibility

- Ground snow uses at most 4,096 eligible grid cells, rendered as one mesh. Roof dusting uses a second mesh. The illustrated geometry is thin and does not model snow drift, melting, weight or ground ice.
- Seasonal ground accents are limited to 144 and batched into one mesh. At most 128 falling flakes use one reusable position buffer, updated at 10 Hz. There are no seasonal lights or shadow maps.
- Smart emitters are merged by colour channel. There is no light, texture, shader or timer per LED. The exterior adds at most two unshadowed point sources, and the shared house retains its three main-floor/upstairs sources plus two basement sources.
- The dedicated interior viewer uses at most three task sources. On selecting a room, it repositions this existing pool to the room and nearby spaces rather than adding more lights. The shared exterior source positions remain fixed.
- Smart exterior colour updates are limited to 5 Hz and a complete palette cycle takes 90 seconds. They add no shadow-map pass or full-screen bloom pass.
- `seasonalEffects` and `smartLightsEnabled` require explicit `true`. Archived configurations with these fields absent or disabled keep their original daylight palette, geometry and lighting. The new date tint does not affect evergreen records or the analysis foliage model.
- Exact house-roof snow and eaves geometry use the registered Sternicza envelope. A different site without that supported envelope is not assigned the Sternicza roof shape.

## Validation and integration

`tests/seasonal-smart-lighting.test.mjs` verifies dates, malformed input, snow clearance and exact roof coordinates, finite geometry, deterministic scatter, motion pause, independent dimmers, scene differences, real TV placement, cupboard/speaker clearance and the light budgets. Existing lighting and shared-house tests cover historical task-light behaviour and resource disposal.

`scripts/seasons-smart-browser-check.mjs` uses public UI controls and real Chromium WebGL. It saves `test-results/seasons-smart/browser-report.json` and PNG evidence for peak winter, snow disabled, spring, autumn, three night scenes and the interior at night. It checks actual changed pixels for snow and light scenes, independent dimmers, the motion-off state and reported source budgets. Garden captures wait for the public scene's GPU completion fence. The dedicated interior capture uses that renderer's completed-frame readout. A script being present is not a recorded pass; the CI report supplies the executed outcome.

Scene modules expose `createSeasonalEffects`, `createSmartExteriorLighting` and `createSmartInteriorLighting`. Each owns and disposes its own GPU resources. Shared house `updateLighting(legacyStrength, smartState)` and the interior context's `lighting.smartLighting` carry the same scene and interior dimmer into both views. The public diagnostics distinguish the simulated smart state from the bounded fixture and seasonal geometry counts.
