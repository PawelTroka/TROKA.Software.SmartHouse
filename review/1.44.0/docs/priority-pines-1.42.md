# Boundary pine placement · 1.42

The new default moves all three Austrian pines to within approximately **0.76–1.00 m of the mapped parcel boundary**. It follows the owner's requested edge placement and spreads the trunks farther apart. The existing pool, garden seating, species and specimen dimensions are retained.

This is a boundary-constrained design choice with a privacy tradeoff. **The new arrangement improves the sampled terrace dining and firepit views, but the previous 1.41 arrangement protects the jacuzzi better.** Both are available in **Start with a scenario**. The tree panel repeats this tradeoff when the new default is selected.

## Positions and clearances

Left and right are described from the house looking into the garden. Increasing x points left/east toward PCK3; increasing y points toward the rear boundary. Coordinates are metres in the existing mapped site system.

| Tree | Previous x, y | New x, y | Nearest parcel boundary | Illustrative distance to fixed hardscape |
|---|---|---|---:|---:|
| Inner rear pine | 13.00, 34.10 | 12.81, 37.25 | 0.76 m | 2.76 m |
| East / pool-end pine | 19.30, 32.25 | 19.31, 32.33 | 1.00 m | 1.10 m |
| Outer rear pine | 17.60, 34.90 | 17.06, 36.94 | 1.00 m | 5.66 m |

Every tree retains the same **9.5 m height, 2.5 m crown base and 5 × 5 m nominal crown**. Pairwise trunk spacing is approximately 4.26, 5.13 and 8.15 m. The pool remains at x=15.50, y=24.50 with its 3.20 × 6.50 m water footprint.

All three nominal crowns cross the property boundary. Their maximum radial overhang relative to the nearest boundary is approximately 1.50–1.74 m. A tree being accepted by the visualizer means its modeled trunk is outside the fixed structures; it does not establish a suitable root ball, excavation clearance or right to retain a crown over a neighbour's land. Nursery stock, underground utilities, pool and fence foundations, maintenance access and the adjoining ownership need project-specific checks.

## Matched comparison

Both sets of trees were evaluated on the **same full-width 10.77 × 4.00 m renovated terrace and supported balcony**, with the same new dining setting, two terrace loungers, 4 m hedges, garden levels, pool, firepit and mapped surrounding buildings. The reference includes the app's enabled reconstructed existing summer foliage. The old-tree column therefore isolates tree movement; it is not a historical screenshot with a different terrace.

The numbers below are the mean percentage of sampled PCK3 target rays hidden within each occupied activity. They are **not façade-area percentages or guarantees of real privacy**. The living room's very high number includes the overhead balcony; it must not be attributed to the pines alone.

| Occupied area | Previous 1.41 pines | New boundary pines | New pines, crown credit clipped at boundary |
|---|---:|---:|---:|
| Living room, seated + standing | 99.85% | 99.82% | 99.76% |
| Jacuzzi, three seats | 93.20% | 82.61% | 82.22% |
| Terrace dining, four seats | 85.10% | 89.99% | 89.99% |
| Terrace, three standing positions | 82.11% | 81.99% | 81.26% |
| Terrace sunbeds, two reclined positions | 82.49% | 79.88% | 77.75% |
| Pool, three swimming positions | 99.53% | 98.97% | 98.97% |
| Firepit, three seated positions | 89.19% | 99.25% | 99.25% |
| First-floor balcony, three standing positions | 57.28% | 59.82% | 59.21% |

The mean also hides variation between seats. For example, terrace dining's weakest sampled position improves from **69.79% to 84.29%**, while the jacuzzi's weakest position changes from **91.51% to 80.53%**. The raw report retains every one of the 23 viewpoints and both counts for each case.

Boundary clipping tests tree intersections only up to the ray's first exit from the parcel, so outside crown volume receives no credit. It describes an ideal opaque crown clipped at the boundary, not the density or health of a repeatedly pruned real tree. The existing neighbourhood foliage is also an uncertain screen; separate matched cases with that foliage disabled are retained in the report.

## Search and selection

The search sampled the actual east and rear boundary segments, starting with 0.5 m along-edge spacing and a 0.75 m inward offset. It then refined candidate positions at 0.25 m intervals. It enforced the owner's 0.5–1.0 m boundary offset, an illustrative 1.0 m centre-to-hardscape allowance and at least 3.0 m between trunks.

The final default search compared **6,026 admissible three-tree arrangements from 55 eligible candidate positions**. It maximized a weighted mean of the fixed-view sample fractions: living room and jacuzzi weight 3 each; dining, terrace, sunbeds and pool weight 2 each; firepit weight 1; and the lower-priority balcony weight 0.25. Multiple samples in a group share its weight. An exact score tie is broken by the least-protected primary viewpoint.

This is a bounded search, **not a continuous global optimum**. The prior layout has the higher overall priority-weighted score, 90.56% versus 89.39%, but two of its trunks fail the owner's new boundary-offset requirement. Within the searched admissible edge positions, maximizing jacuzzi coverage alone reaches only 84.02% and loses dining and terrace coverage. A separate unvalidated comparison reduces the hardscape allowance to 0.5 m; its weighted winner still gives only 83.48% jacuzzi coverage, so it is not adopted as the default.

The production visibility engine supplies finite crown/trunk intersections, mapped ground, hedge and structure screening and registered building geometry. Initial ranking uses a 1 m wall grid; final ranking and verification use a 0.5 m wall grid plus the original measured roof samples. Dense opaque crown envelopes remain optimistic. No larger trees, additional trees, moved pool or changed structure are used to claim a gain. Seasonal pool sunlight has not been re-optimized by this study.

## Reproduce and compare

Run from `garden-lab`:

```sh
node scripts/analyze-priority-pines.mjs
```

The machine-readable [study report](../data/priority-pine-screening-1.42.json) includes source-data hashes, settings, individual observers, candidate coordinates, selection weights, placement checks, all measured views and the sensitivity cases. The [script](../scripts/analyze-priority-pines.mjs) uses the same geometry and tree-intersection functions as the application.

Fresh designs use **Austrian pines · boundary-priority trio**. Choose **Previous 1.41 pines · stronger jacuzzi screen** to restore the exact prior positions on the same current garden layout. Only the active session's complete, unedited old three-pine preset automatically adopts the new positions. Manually moved trees, other species, specimen dimensions, quoted prices, identities and record order are retained. Archived links and saved A/B comparisons keep their versioned planting.
