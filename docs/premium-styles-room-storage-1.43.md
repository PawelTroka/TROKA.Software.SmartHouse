# More renovation styles and practical room storage · 1.43

## Eight additional complete styles

The catalogue now contains **42 renovation presets**, the original **Current design**, and the existing **Custom renovation** editor. The eight additions supply construction, opening, furnishing and garden recipes as well as colours. They are appended to the registry so the previous 34 presets retain their exact authored finish records.

| Style | Material and colour direction | Distinct construction and furniture choices |
| --- | --- | --- |
| Parisian Atelier | Cream limestone, ink-blue velvet, walnut parquet, fine bronze | French window grids, two cornice bands, framed joinery, coffered ceilings and twin-pedestal tables |
| Milanese Gallery | Warm travertine, tobacco leather, walnut and oxblood | Broad walnut fluting, wide glazing, sculptural low seating and stone tables |
| Portuguese Courtyard | Chalk limewash, cobalt metal, terracotta, canvas and washed linen | Oak shutters, small terracotta base courses, built-in seating, cane chairs and glazed wet-room tiles |
| Cotswold Estate | Honey limestone, olive joinery, oak and wool | Deep stone reveals, projecting crossheads, divided timber windows and substantial framed furniture |
| Patagonian Retreat | Grey mineral stone, slate, warm cedar and storm-blue wool | Broad sheltered glazing, mineral bases, timber beams and low slatted furniture |
| Kyoto Indigo | Grey clay, charred cedar, walnut, indigo linen and dark stone | Closely divided timber glazing, paired screens, low platforms, shoji features and paper lighting |
| Barcelona Mosaic | Sea green, terracotta, coral upholstery, terrazzo and brass | Stepped trim, curved furniture, sculpted tables and small mosaic wet-room surfaces |
| Bronze Pavilion | Bronze, dark marble, smoked walnut and warm pale linen | Metallic facade panels, thin-framed glazing, linear furniture and monolithic stone details |

Across 19 categories, the presets now contain **798 authored finishes**. All pigments are globally unique, and pigments within each category remain at least 3.2 CIE Lab ΔE76 apart; the measured minimum after these additions is approximately 3.20093. The actual generated diffuse, normal and roughness arrays each have 798 distinct hashes on the same neutral substrate. Construction recipes, exterior fitting geometry and interior furnishing geometry are independently checked for differences.

These are distinct architectural finishes built from appropriate material families and the documented source library, rather than a claim of 798 separate photographic scans or catalogue products. Fabric construction remains coherent: woven cloth does not acquire a leather-grain preset, velvet retains pile, and boucle retains loops. Custom users can still intentionally repeat colours or choose independent textures. All 42 presets are available as custom base architectures.

The static colour-calibrated catalogue expands from 280 to **344 role samples**. They are regenerated through the production material resolver and remain subject to the existing 2 MB total budget. No photographic source library is added for these styles, and derived finish maps retain the existing deferred loading and bounded source cache.

## Three modest guest cupboards

Each guest room receives a compact 1.90 m high cupboard with four internal shelves, three visible folded-clothes stacks and a lower overnight-bag cubby. These are folded-clothes cupboards, not shallow substitutes for full hanging wardrobes. The existing 140 × 200 cm mattresses and lift-up under-bed storage remain.

| Room | Cupboard footprint | Layout adjustment |
| --- | ---: | --- |
| Garden guest I | 44 × 40 cm | Shorter desk beside the new cupboard; west-side entry and balcony approach remain clear |
| Front guest II | 56 × 30 cm | Compact desk moves beside the cupboard; the proposed room door hinges away from it |
| Front guest III | 54 × 30 cm | Cupboard beside the mattress foot, 76 × 43 cm laptop desk on the other side, and the proposed doorway 22 cm farther toward the front |

The two shallow front rooms still have foot-only double-bed access. Guest III's desk chair and fully open door leave a connected 0.60 m walking route, and the complete articulated television screen remains visible from both pillow positions. The door's full-width swept leaf is checked against the new furniture, not just its fully open position.

## Wardrobe without side windows

The owner's correction removes the two assumed side windows from the first-floor bay. Its retained front window stays open above the low drawer unit. Two fitted side-wall runs, each **58 cm deep × 148 cm long × 244 cm high**, leave **1.87 m** between their fronts.

The west run has double hanging; the east run has long hanging. Both include shelves, folded clothes, drawers and shoes. The actual model contains 18 hanging garments, five shoe pairs, eight internal shelves and seven drawer units, including three below the front window. The 52 cm high window unit stays below the 80 cm sill. There is no added light source: its integrated strip uses the existing emissive material.

Storage meshes are batched by the existing calibrated materials. Each built fixture reports shelf, drawer, garment, folded-stack and shoe counts; the architecture preserves this evidence in `root.userData.roomStorageRender` before floor batching. Tests also measure the actual oriented mesh bounds against the walking footprints.

## Historical state and validation

`roomStorageUpgrade` is an explicit setting. New active state uses the corrected walls and storage; archived links use `false` and retain the earlier side apertures, two small wardrobe banks, desks and doorway positions. The house-model cache key and shared plan resolver include this setting, so plans, the main house and Interior studio agree.

Focused validation covers the new storage geometry and archive contract, every fixture approach and room route in all 42 styles, guest television visibility, all style material channels, facade openings and fitting geometry, boundary recipes, pavilion access and calibrated catalogue bytes. The browser style sweep has a dedicated `styles-premium` group for the eight new concepts, alongside the original 22-style and 12-minimal-style groups.
