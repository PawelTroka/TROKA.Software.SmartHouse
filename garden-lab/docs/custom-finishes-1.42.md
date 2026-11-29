# Distinct renovation finishes and a custom style · 1.42

## What changes

The 34 renovation presets now specify **19 finish categories each** (646 authored finishes). Each category has a separate material selection, pigment and fabrication-texture recipe. A preset can still use an appropriate material family such as oak, linen or limestone; its stain, grain/weave/tooling, normal response and roughness are specified independently. This is a collection of distinct finishes, not a claim that 646 unrelated manufacturer products or photographic scans have been sourced.

The editable categories are:

- Exterior: façade walls, roof, exterior timber, terrace and paving, outdoor upholstery, metalwork, boundary fence, window frames and trim.
- Interior: walls, ceilings, timber joinery, living floors, bathroom/spa floors, worktops and stone, cabinet fronts, seating upholstery, bedlinen and shades, rugs, ceramics.

Functional glass and privacy glass, water, appliances/electronics, plants and the observed neighbouring buildings retain their own materials. The original **Current design** retains its original material construction.

## Real differences, not renamed swatches

`style-finishes.js` resolves each curated finish. All 646 pigment values are unique. Within each category, any two preset pigments are at least **3.2 CIE Lab ΔE76** apart; the palette generator selects the nearest usable warm/cool-consistent shade rather than counting a one-byte RGB difference as a visibly new finish. The minimum measured separation is approximately **3.2013**.

`style-texture-variants.js` generates periodic grain, veins, tooling, weave or metal finishing from an explicit recipe. The renderer combines those fields with the documented photographed substrate in **all three PBR channels: diffuse, normal and roughness**. Finishes that have no photographed substrate retain the existing material-specific procedural base. Wood remains wood, masonry retains its mortar/geometry treatment, and numeric normal/roughness channels remain linear.

Tests hash the actual generated pixel arrays from the same neutral substrate. Every one of the 646 finishes is different in each of the three channels. A distinct style ID or filename is not accepted as texture evidence. Global duplicate checks cover pigment and physical recipe values as well.

Photographic sources are shared and cached. A derived finish is a 256 px source; rendering a frame or walking does not regenerate the texture. Loaded source images and derived sources use the existing bounded idle cache. Both the main house and the interior viewer receive the same resolved style object. Colour and texture changes invalidate the appropriate model/finish signature while preserving the camera.

The calibrated catalogue is regenerated from production pigments and production fabrication recipes. Its 280 lazy-loaded samples remain under the existing 2 MB catalogue budget.

## Custom renovation

Choose **Custom renovation** in the main style selector or **Customize this style** below the Design Studio. Choose a base architecture (for example, Hidden Bali) to retain that design's shell, openings and furniture. For each category select:

1. A material family appropriate to that category. The boundary fence remains metal-only.
2. An exact RGB colour using the picker.
3. A fabrication texture, independently of the colour.

Exterior and Interior categories are separate collapsible groups. The mobile layout uses two columns, readable labels and controls at least 44 px high. **Reset** restores one category; **Restore base finishes** removes every override. Changing the base architecture preserves deliberate overrides. Choosing a regular preset turns custom mode off while retaining the stored overrides for the next custom session.

`designStyle` keeps the stable base style ID. `customStyleEnabled` and the sparse `customMaterials` record store the edits. They are validated against known category/material/texture IDs and strict six-digit RGB colours. Arbitrary keys, URLs and invalid values are discarded. Saved A/B designs, undo/redo, share links and JSON exports therefore carry the actual finish choices without global mutable material state or custom-ID aliases.

Custom choices are allowed to repeat a colour or material if the user selects that combination. The no-duplicate and perceptual-spacing guarantees apply to the curated presets, not to intentional user customisation.
