# The Uppland grenadier’s crossbelt

[Open the private fitting](../../../local/melee/belts/index.html) · [Uniform sources](../../showcase/grenadiers/README.md) · [Throw recordings](../../showcase/grenadier-motion/README.md) · [Bayonet footwork](../footwork/README.md)

**The exhibition gets the basic regimental colours right.** In the 1775 Uppland setup, the blue coat, yellow cuffs and yellow breeches fit the regiment’s 1770 description. The exhibition gives the soldier a dark collar and short gold tabs. The yellow collar and breast facings in the second study follow that description more closely. Their cut, the cap plate and shape, shoulder trim and precise belt arrangement still need evidence specific to Uppland’s grenadiers. The study paints a folded collar onto the existing cut.

This is a private fitting using local game files. It changes no installed model, generates no pack and makes no selection for a battle. The European grenadier mesh serves other units too. Neither the geometry trial nor the alternative uniform has been cleared for that shared path.

## Try it

* Start with **Chest**, body **02**, detail **1**, at the opening of **High thrust · E**. The light brown strap vanishes partway across the blue coat. **Trace overlap** draws the covered section in orange by default. At this pose the coat hides 73.5 mm along the measured line on body 02 and 34.79 mm on body 01. Both measurements drop to zero on the refit. The numbers describe the covered length. Penetration depth is a separate measurement.
* **Belt fit** shows the exhibition and the refit with the same cloth. **Uniform** keeps the refitted geometry on both sides and changes the collar and breast facings on figure II. The original game heads, faces, cap and normal map are the same on both figures.
* Drag to turn, Shift-drag to pan and scroll or pinch to zoom. Reset returns to the selected view. Use the arrows to step or Space to play with focus outside a control. Playback advances through the stored poses. Selecting **Back** switches the length measurement from the chest line to the rear line. Turning the camera alone leaves the measurement unchanged.
* In **Full figure**, the camera tracks the hips horizontally. In close views it follows the spine so a bent torso can appear upright. A musket can leave the frame. **Torso only** and **Musket** change visibility. Measurements continue to include the checked neighbours.
* **Inspect all 22 motions** jumps to a case with an added contact if one exists. Otherwise it finds a remaining intersection or the greatest measured coverage in the original. The installed bayonet attack contributes measurements only. The viewer includes the three authored attacks, both installed throw variants and 17 more installed movements. It is silent.

## What improved

Each case combines one stored pose, one of two bodies and one of four detail levels. A contact here means the lighter strap meets the coat or either section of the crossing strap. Several triangles or both surfaces can count in one case. The six main motions have 406 poses, including both endpoints. The game may use different transitions, equipment and playback speeds.

| Detail | Cases | Exhibition | Refit | Smallest sampled separation |
| --- | ---: | ---: | ---: | ---: |
| 1 | 812 | 801 | 0 | 0.2692 mm |
| 2 | 812 | 635 | 0 | 0.1347 mm |
| 3 | 812 | 812 | 0 | 0.2730 mm |
| 4 | 812 | 765 | 0 | 0.2168 mm |

* In the attacks and throws, contact with the coat occurs in 2,650 original cases, contact with the second strap in 1,725. Together they account for 3,013 of 3,248 cases. The refit clears both at every stored pose. The centre line is covered in 967 cases before fitting and zero after.
* A 0.1347 mm gap leaves little margin. The refit still touches sleeves in 430 cases and the front of the second strap still intersects the coat in 1,653. The test detected no new contacts with the checked parts in these six motions at the stored poses. Contacts that move within the same pair of parts can escape that comparison.
* The remaining 17 movements give a tougher test. Across 6,440 cases the main count drops from 6,367 to 1,092. Centre-line coverage falls from 4,587 to 1,711. All 184 cases of the short kneeling reload still meet the coat. At the change into a kneel, parts of the trace can lie behind a fold without touching its surface.
* There are 36 cases with an added contact in these movements. Eight involve a new main surface and 28 involve other parts. They include two on the march, 11 in standing fire, one in kneeling fire, two during entry into a standing reload and 20 across the three kneeling reload clips. Count the outcomes separately. A new contact can occur even when a different one disappears.
* The slower sweep adds 41,600 cases between stored poses. It uses linear interpolation for positions and spherical interpolation for rotations. The four attacks were sampled every 2.5 ms and both throws every 5 ms, excluding the 50 ms poses already counted. Contacts with the coat or other strap drop from 39,238 to zero. Covered lines drop from 16,546 to zero. No new contact appeared in the 24,320 attack cases. In the 17,280 throw cases the refit introduces 95 additional combinations with a sleeve, cuff or musket contact. Of these, 32 are on the original throw and 63 on the patch. These observations cannot guarantee continuous clearance.
* Are these entirely new collisions? In every one of the 95 cases the original strap already touches the same part at the preceding or following stored pose. In 87 cases we find at least one matching original contact within 25 ms when we sample every 5 ms. A shift in timing could explain these observations. The precise point on the surface can change. Of the 95 cases, 55 involve a sleeve or cuff and 40 a musket. The musket shown in the viewer accounts for 30 of those 40 cases. The other ten occur only with alternative muskets.
* To check that finding, split the 95 cases by the affected strap and individual neighbour, including each alternative musket. A separate triangle test confirms all 229 additions at the sampled times. It finds the same contact on the original geometry at just the preceding stored pose in 101 instances and just the following one in 128. These counts describe pairs of surfaces. They cannot tell us how many separate impacts a player would see.
* Across the stored attacks and throws, affected edges measure 81.09% to 115.82% of their original length and the largest change in face direction is 27.58°. The additional drills reach 76.49% to 121.18% and 41.55°. Check the folds in the kneeling reload before considering any battle trial.

## A problem the attack test missed

An earlier version looked clear in the attack but turned a small triangle on the darker strap through more than 90° during a kneeling reload. The two earlier points on detail 1 now move with the same spine joint as the next control. On that one triangle, the slower check follows all three kneeling reload clips at 2.5 ms intervals, including the stored poses. The 7,523 samples stay on the original side of the surface normal. The largest turn is 38.15°. The original triangle becomes very narrow. Its refitted area reaches 4.29 times the original at one sample, so a visible texture stretch is still possible.

## How the trial works

1. Read the four pinned meshes, reference pose, animation channels and rigid equipment in memory. Reject changed file digests, unexpected archive sources or incompatible rigs. The charge example uses the 41-joint 651 cm recording. The shorter-named charge file has a different hierarchy. Including a recording here does not establish that a unit selects it in battle.
2. Follow the lighter loop from the hip up the chest, over the shoulder and down the back. The four meshes have 20, 11, 11 and 8 paired control stations. Duplicated seam and bevel points move with their station. A small region of the darker diagonal is part of each body mesh. The lighter strap passes under it on the front and over it on the back. This is a fitting choice.
3. Apply a fixed set of authored offsets measured in millimetres in the reference pose. During development we projected proposed offsets against contact, edge length and face direction constraints, then retested the rounded result against the stored motions. The source contains the chosen offsets. No solver or per-frame adjustment is needed to apply them.
4. For six two-joint vertices, add opposite corrections weighted by the other joint’s share. With weights `a` and `b`, the additional displacements `b*d` and `-a*d` cancel in the reference pose. The second mesh uses four of these at the sleeve and returning musket. The fourth uses two on the other diagonal by the shouldered gun. At the nearest detail two points on the first body follow the middle spine joint with just its own position changed. A separate pair on the second mesh follows the lower spine. These changes keep the corner of the strap from flipping as the man folds forward.
5. Only the position triples for 297 joint influences on 206 vertices change, including 164 on the lighter loop. The largest vertex displacement after applying its joint weights is 39.061 mm in the reference pose. Reparse the trial with a second reader and check the full set of materials, rig influences, weights, directions, UVs, triangle order and all 13 original head pieces. The display uses head 03 through detail 3 and head 01 at detail 4. The clothing checks keep 23,942 protected texture blocks per map. None of the original normals are recalculated, so the appearance of highlights also needs in-game review.
6. Restore only the altered 12-byte triples to an in-memory copy. The result must match every byte of the input. Restoration rejects a changed trial. Closing the viewer requires no cleanup.

A separate check decodes 243,908 rendered vertex positions from the private cache and compares them with the measured poses. The collision test uses skinned triangles, bounding boxes and point, edge and face distances. A squared distance at most `1e-16` in model units counts as contact. An independent separating-axis check rechecks 1,040 selected cases, including the two fittings. The nearest-gap search is capped at 2 mm. One model unit is assumed to represent one metre.

For the line test, use a fixed projection in the spine frame and the actual triangulation of the strap, including its diagonal edges. Merge overlapping intervals before adding the lengths that lie at least 1 mm behind the coat. The trace samples part of the chest and back and omits the shoulder and hip turns. A hand, the crossing strap and equipment do not contribute to this length. They can still hide the strap on screen.

The equipment checks include six alternative muskets and a plug bayonet. The viewer draws the first musket when enabled. It draws the grenade on frames 26 through 61 of the original throw. The patch recording lacks equivalent visibility tags. The fitting makes no inference about archive priority, grenade release, flight or damage. The optional bag, other attachments, engine cloth behaviour and unit selection remain outside this test.

## Reproduce

Use the local Empire and DarthMod installation configured for the other melee studies. The basic check uses Node and the existing project readers. The optional browser check needs Playwright and Chrome. Set `CHROME_PATH` if necessary. Run the commands from the project root.

```powershell
node research/melee/belts/check.cjs
node research/melee/belts/check-browser.cjs --preview
node research/melee/belts/sweep.cjs
```

The first command builds and verifies the private page and measurements. The browser check uses a muted offline headless session. Omit `--preview` to skip the seven still images. The optional slower sweep runs one worker, records per-clip intervals and checks each additional contact against both neighbouring original poses. Its report includes the page fingerprint. Rebuild that report if the page changes.

Keep the generated page, JSON and images under `local/melee/belts/`. The HTML includes reduced local rendering data. Only the source and instructions belong in version control.
