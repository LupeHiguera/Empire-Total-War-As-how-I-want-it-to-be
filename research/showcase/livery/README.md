# Uppland dress fittings

## Officer and ensign movement

[Front](../../../local/showcase/livery/movement.png) · [Back](../../../local/showcase/livery/movement-back.png) · [Close views](../../../local/showcase/livery/movement-detail.png) · [Matched native coat](../../../local/showcase/livery/movement-baseline.png) · [Six texture levels](../../../local/showcase/livery/distance.png) · [Move the models](../../../local/showcase/motion/index.html)

A captain’s gold-trimmed waist belt and gorget and an ensign’s red shoulder belt are fitted to the two existing coat variants at all four geometry levels. The original head, facial joints, hat and hands remain in place. Each added surface follows the stock skeleton. The lieutenant keeps his own installed outfit.

The [early officer dress account](https://www.svenskalifcomp.se/artiklar/den-karolinska-officersuniformen-1700-1721/) describes gold braid on a captain’s sword belt and a gilded gorget. The [Swedish Academy entry for the sword belt](https://www.saob.se/artikel/?unik=G_0001-0392.lG3t) helps distinguish the equipment. The simplified crown, exact belt pattern, ensign colours and reuse of this command group in 1775 are artistic choices. A parade account for 1700–21 cannot authenticate field dress in both periods.

### Test results

The scan covers all 566 stored frames of 14 selected clips. Two coats and four detail levels give 4,528 moving fits. The additional triangles avoid the coat, head, teeth and hat in the tested frames. There are zero self-intersections, inverted or collapsed triangles. The largest ratio of posed to fitted edge length is 1.51 in the ensign’s guard cut, second detail level, first coat, frame 13.

The arms and cuffs still pass through the equipment in some poses. The captain’s hands and legs occasionally intersect it too. A high arm can hide part of the belt. Compare the matching original pose to separate stock sleeve openings from new issues. The motion sheets omit handheld items. The tests cover recorded samples. Engine interpolation, attachment, movement transitions, lighting and actual distant appearance remain open.

Run `node research/showcase/command/check.cjs` to rebuild the checks including the [complete scan](../../../local/showcase/livery/fit-audit.json) and [head clearance](../../../local/showcase/livery/fit-heads.json). Run `node research/showcase/livery/movement.cjs` and `node research/showcase/identity/distance.cjs` with `@napi-rs/canvas` available for the plates.

## Field musicians

[Compare the uniforms](../../../local/showcase/livery/comparison.png) · [Check shoulders and backs](../../../local/showcase/livery/angles.png) · [Inspect alternate sleeves](../../../local/showcase/livery/variants.png)

These are private studio fittings of Empire models. Colour choices follow the local command-dress study as a proposed interpretation. Historical issue, engine lighting and movement still need independent review.

The fifer has a yellow coat over a blue waistcoat, blue cuffs and blue hose. The drummer has pale-edged gold bars around dark sleeves and dark hose. The drummer's alternate leg model already has black boots, so the painter reserves it. Existing laces, straps, equipment and hat marks remain visible. The yellow/blue contrast uses the native cloth brightness to retain folds. The patterned sleeves follow the unfolded garment during motion.

## Colour samples

Measurements are decoded RGB at mip zero, origin at the top left of the 1024 × 1024 sheet, before studio lighting.

| Part | X | Y | Before | After |
|---|---:|---:|---|---|
| Fifer coat | 196 | 216 | #242D3A | #D6A23F |
| Waistcoat | 31 | 250 | #B58A4A | #194173 |
| Cuff | 557 | 206 | #B8884D | #194379 |
| Fifer hose | 80 | 870 | #9C7942 | #193963 |
| Drummer gold braid | 560 | 90 | #1E2431 | #C39437 |
| Braid edge | 560 | 94 | #293142 | #F7EFCE |
| Drummer sleeve | 560 | 98 | #21283A | #162845 |
| Drummer hose | 80 | 870 | #815E31 | #192E4D |

## Technical checks

From the project root, run `node research/showcase/livery/check.cjs` for the independent triangle and texture audit. Run `node research/showcase/livery/proof.cjs` with `@napi-rs/canvas` available to rebuild the three proof sheets. No installation or launch is involved.

`musicians(maps, game)` in `research/showcase/livery/music.cjs` accepts the private maps from `wardrobe({livery:false})` and Empire's data directory. It returns a new map and report. Apply it once to unpainted maps. Only two existing BC1 diffuse sheets change. Their sizes and their alpha cutouts are preserved. No geometry, head, hand, hat, gloss or normal data is replaced.

All four detail levels and all selectable parts contribute to the protected area. Any block used by more than one garment type or a protected part is excluded. The mask covers repeated UV tiles and the half-texel footprint of bilinear filtering. Mip levels 0–5 receive pigment where safe and the remaining four small levels keep their original colours. Far enough away, the new colours will fade. The variant comparison deliberately shows the highest-resolution colour map on all geometry levels so you can inspect the mapping.
