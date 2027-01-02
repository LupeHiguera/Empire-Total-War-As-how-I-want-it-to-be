# Reading the Uppland grenadier’s coat

[Inspect both cuts](../../../../local/coordination/orders/sight/index.html) · [Turn to the rear](../../../../local/coordination/orders/sight/index.html?angle=180) · [Check the seam](../../../../local/coordination/orders/sight/index.html?angle=180&mip=32) · [Midpoint](../../../../local/coordination/orders/sight/index.html?angle=180&mip=32&variant=1) · [Uniform evidence](../README.md)

**For an attended comparison, start with stationary grenadiers, near the front, before they bring their muskets up.** A rear view is a poor test of whether the new breast facings loaded. The first figure wears the straight skirt. The second wears the turned one. Both diagrams compare the same two colours, exhibition A and study B.

For the 1775 setting, the [Uppland record for 1770](https://sfhm.se/wp-content/uploads/2021/11/SFHM-skriftserie_Svenska-armens-uniformer-del2-Infanteriet.pdf#page=20) supports a yellow collar and yellow breast facings. These are the main changes in B. The fold is painted on the original shape. The cap, badge, shoulder trim and stocking colour remain open. The study uses the same heads and hands as A. The test can neither verify the exact uniform issued to a grenadier nor tell which outfit Empire displays.

## What reaches the camera?

At the closest mesh detail, a level camera and the full colour map, these counts are for changes of at least 32 in the strongest channel. Each pair gives the two cuts.

| View | Exposed samples | More under other parts |
| --- | ---: | ---: |
| At rest, front | 1,282 / 960 | 498 / 405 |
| At rest, rear | 111 / 108 | 66 / 65 |
| Standing fire, front | 238 / 204 | 95 / 69 |
| Kneeling fire, front | 685 / 542 | 310 / 251 |
| Kneeling reload, front | 744 / 583 | 165 / 139 |
| Charge, front | 745 / 580 | 144 / 119 |
| Original high thrust, front | 958 / 715 | 606 / 544 |

At rest, all 111 and 108 rear samples are inside the collar brush outline. The front has 294 and 270 in the same outline. The separate crossbelt and musket each cover more than 170 changes on the front of each body. Turning the soldier, the angle of his torso, and occlusion all affect the final counts. A shot in a different pose does not isolate the effect of the weapon alone.

## A seam between two different bodies

The two upper garment patterns share one texture sheet. On the small colour maps, interpolation near the back of body 01 can reach the yellow front of 02. To see why this matters, pick **32 px seam**, switch between the three **Boundary test** options and choose **Opposite view**. The changes in these diagrams come from actual colour choices in the compressed data. No game file or pack is written.

1. **Yellow study** uses the proposed colour surface as it is. Between A and B, the ten colour levels have 1,696, 471, 134, 38, 6, 1, 0, 0, 0 and 0 changed BC1 blocks, respectively. The gloss map has no changed block at 32 or below. Over the 32 pixel sheet the only different colour block has its upper left corner at (8, 4). Body 1 loses the front change on this sheet. The 31 rear marks in the example at rest fall beside the join.
2. **Midpoint** tries to keep colour on body 2. In that block and three blocks along the same boundary at width 64, take the first column at u = 0.25. For each texel choose the existing palette entry nearest the halfway colour between A and B. The distance is the largest difference in the three channels. Ties favour the existing choice if it is among the closest.
3. **Closest to original** chooses the palette entry nearest A instead. Both alternatives change just ten 2-bit selectors. All compressed endpoints, other columns, opacity, gloss and higher detail images remain the same as B. Both alternatives stay in memory and inside blocks already changed by B. The tests do not weaken the mask protecting other garments and faces.

Across 384 views per body, the comparison strip is 240 ≤ x < 256, 100 ≤ y < 240 on the reference 1,024 sheet. This isolates the back edge below the collar. Counts below sum projected samples with repetition across the poses, bearings and details. They are not distinct texels or probability estimates.

| Width and region | Yellow study | Midpoint | Closest to original |
| --- | ---: | ---: | ---: |
| 64 · Body 1 strip | 1,166 | 0 | 0 |
| 64 · Body 2 total | 107,018 | 104,199 | 99,577 |
| 32 · Body 1 strip | 4,844 | 0 | 0 |
| 32 · Body 2 total | 68,610 | 62,657 | 38,443 |

**A zero depends on the threshold.** At a more sensitive 8 out of 255, the 32 pixel strip still gives 29,338, 21,783 and 0 respectively. At a stricter 64, body 2 at the same width drops from 33,090 to 11,998 or 5,431. At 32 out of 255, the midpoint keeps more of the front than the closest-original test, while a small residual remains on the back. Neither test returns the front on body 1 at this width. The sixteen-pixel colour and gloss levels are identical across all treatments.

Keep the alternatives out of the kit while the actual game texture choice and filter remain unknown. This is a way to test the tradeoff without moving a face, changing a silhouette or editing a shared model.

## Reproduce the comparison

From the project root with the matching Empire and DarthMod files available, run the commands below. Only the browser test uses Playwright and Chrome. The optional preview switch saves local page captures.

```sh
node research/showcase/grenadiers/sight/verify.cjs
node research/showcase/grenadiers/sight/check.cjs
node research/showcase/grenadiers/sight/check-browser.cjs --preview
```

The sources regenerate both colour maps in memory and check their complete digests. The geometry and motion reader uses the pinned inputs from [the belt fitting](../../../melee/belts/README.md). Both shapes keep their original straps. Six stored poses at 20 Hz, two bodies, four mesh levels, eight horizontal directions and two elevations give 768 projections. The reference front is +Z. The camera looks at a common torso box for both garments, with no pan towards the head or gun. The musket and plug bayonet use their recorded attachment. Displaying both is a comparison assumption.

* Each projection samples the centre of 224 × 224 cells across 1.4 model metres. The nearest opaque triangle wins, with both sides considered. Opacity uses the original full-size nearest texel for all comparisons. A separate depth record stores the closest torso hit even when a hand, arm or other piece blocks it. A strap integrated into the torso already affects that surface.
* The observer bilinearly interpolates the signed B−A differences in encoded RGB with texture wrap. It tests the greatest absolute channel difference against 8, 32 and 64. The viewer uses 32. The marked area includes both new colours and removal of old trim. We exclude light, normal and gloss effects. The chart holds the mesh and pose fixed while varying the stored level. The game can mix adjacent levels or make different choices. The numbers cannot map an image level to a distance or a monitor resolution.
* An independent 3D intersection test samples the projections and a separate BC1 decoder checks the colour difference at those hits. The original study has 7,657 direct ray checks and 32,095 colour comparisons. All three treatments share vertices and the opacity test. Doubling the linear grid density for the 192 highest mesh detail views changes the 1,024 level count by at most 24 after scaling to the first grid. Small counts deserve caution.
* The browser check verifies 16,128 layer counts from the stored categorical diagrams, samples canvas pixels for all 768 views, exercises the controls, and checks 31 widths and three 4K display scales. The page, local numbers and screenshots remain under `local/`. Only sources and this guide belong in version control.
