# The coat at the knee

[Compare the skirts in ten movements](../../../../local/coordination/orders/stance/index.html) after the local build. The gallery opens on a kneeling soldier. Switch from **Kneeling fire** to **Standing fire** and back. Turn from −90° to +90° and change the mesh detail from 1 to 2. A cut that looks promising from one direction can still cross the leg from another.

**Keep both colours separate from both cuts.** The [uniform evidence](../README.md#compare-the-fronts-before-changing-the-length) compares the straight and turned skirts on the stored bodies. A and B change the collar and chest on both shapes. The material edit cannot resolve contact between two surfaces.

## What the red patch means

The pictures are categorical diagrams of isolated game parts. They use the matching torso and leg number on the same recorded pose. Blue represents the nearest torso surface. Gold marks the legs. Red is a subset of the gold. The method does not draw an actual uniform, test historical dyes or report an observation in Empire.

Each pixel samples a horizontal line of sight in an orthographic view. From the camera towards the soldier, a marked ray must meet all these conditions.

1. The first two leg faces point outward towards and away from the viewer in that order.
2. The nearest torso surface faces the viewer and falls strictly between those leg faces.
3. Both gaps exceed two model millimetres. The two smaller numbers repeat the test at five and one millimetres. The larger gap is stricter.

This is evidence of a possible crossing in that view. Open edges, folded or disconnected parts and intersections of the legs themselves can affect the result. No assumption of a watertight trouser volume is made. A zero means no qualifying sample. The square centimetres refer to the red area on the projection plane. The method cannot measure actual cloth area, penetration depth or visible pixels in a complete battle. Body variants, draw order, camera perspective, equipment, terrain, animation blending and level selection in Empire remain open.

## What changes in the stored poses?

Each entry below averages eight directions at the middle recorded pose. The two values in each cell follow the straight and turned skirts, respectively. The selected pose is a timing reference. It need not be the shot, release or impact.

| Pose | Time | Detail 1, cm² | Detail 2, cm² | Detail 3, cm² | Detail 4, cm² |
| --- | ---: | ---: | ---: | ---: | ---: |
| Standing fire | 0.50 s | 0 / 0 | 0 / 0 | 0 / 0 | 1.3 / 0 |
| Kneeling fire | 0.80 s | 77.8 / 16.3 | 6.3 / 8.9 | 12.3 / 13.2 | 92.5 / 2.5 |
| Standing reload | 0.70 s | 0 / 0 | 0 / 0 | 0 / 0 | 10.3 / 0.2 |
| Kneeling reload | 0.55 s | 56.3 / 35.2 | 23.3 / 29.1 | 33.6 / 39.3 | 49.2 / 0.2 |
| Original thrust | 1.00 s | 116.8 / 7.5 | 107.7 / 92.3 | 6.2 / 4.3 | 60.4 / 0.2 |
| Thrust E | 1.00 s | 147.1 / 0 | 65.5 / 42.6 | 1.9 / 0.6 | 169.5 / 0 |
| Original throw | 2.70 s | 0 / 0 | 0 / 0 | 0.1 / 0.4 | 6.3 / 0 |
| Patched throw | 3.30 s | 110.7 / 0 | 0 / 0 | 0.4 / 0 | 103.9 / 0.4 |

The opening side view gives 215.5 and 0 cm². The same pose from the opposite side gives 38 and 63.25. Across eight angles the apparent advantage of cut 2 at detail 1 reverses at detail 2. In the middle of the thrust, the [E comparison](../../../melee/thrust/README.md) is worse than the original on the straight front at detail 1 and better on the turned skirt. Those results argue for checking both cuts at multiple distances before changing weights. They do not justify shortening the whole coat.

## Rebuild and verify

Use the matching Empire and DarthMod installation, the existing project motion sources and a current Node environment. The browser check needs Playwright and a local Chrome. Run from the project root.

```sh
node research/showcase/grenadiers/stance/build.cjs
node research/showcase/grenadiers/stance/check-browser.cjs --preview
```

Five frames per movement use the nearest stored poses at the beginning, quarters and end. The reference axes stay fixed, with forward along positive Z. Eight horizontal views follow the midpoint of the two hips. The frame spans 1.5 × 1 model metres. Centre samples on a 300 × 200 grid cover 0.25 cm² each. The display enlarges these cells without filtering. Each of the 3,200 cases also runs on a 150 × 100 grid. The 640 middle-pose cases run again at 600 × 400. The largest absolute differences from the displayed grid were 9.75 and 2.37 cm², respectively.

Nine artificial depth controls check face order, orientation, thresholds and occlusion. A second calculation uses direct ray and triangle plane intersections for 21,482 samples across all four labels. It shares the posed vertices. The reference stance is almost clear under this metric. One front view of cut 2 at detail 4 has a single marked cell, 0.25 cm². The finer grid gives 0.19 cm². Treat tiny readings cautiously.

The code reads the same pinned motion and mesh sources as the [crossbelt study](../../../melee/belts/README.md). The two questions are independent. This test changes no geometry or sound and creates no game pack. All generated diagrams, measurements and captures stay under `local/`.
