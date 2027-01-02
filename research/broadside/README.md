# Which guns are in range?

Run `node research/broadside/check.cjs` from the project root, then open the [broadside study](../../local/coordination/broadside.html). The tool reads a matching local Empire and DarthMod installation with Node 22 or newer. It does not start the game. The [field report](../../local/coordination/index.html) links here after `node coordination/empire.cjs check`. For an alternate installation, pass the data directory as the first argument to the study command.

Choose **Grape** and compare distances **150**, **160** and **170**. Then try **Improved grape**. If only the installed ships are available, select the generic third rate. A compatible local Swedish build adds Nordstjernan, three alternative fittings, a hull clearance study and the build identity. The earlier Baltic trial appears separately when its local pack and register are available.

## Why a broadside may look incomplete

The standard and long-range 12-pounders use the same ordinary grape projectile. Its range reads 150. Other ordinary naval grape entries inspected here reach 170. A ship can therefore carry a battery with different limits by deck. The 150 value also appears in the base game, Patch 1, Patch 2 and Patch 5.

The reader resolves each station's deck slot against the naval unit record. It checks the two sides for equal counts, excludes empty mounts, bow and stern markers and special weapons, and counts one side. It finds the 12-pounder grape link at 427 positions across 47 of 132 records in the supported installation. This includes flagships and other variants. A count of records cannot establish the number of ships available to a nation.

For the Swedish trial the light, upper and lower batteries have 8, 14 and 13 guns on one side. The table predicts the following at a common distance of 160.

| Fitting | Light | Upper | Lower | In range with ordinary grape |
|---|---:|---:|---:|---:|
| Current hull or private Control | 8 × 9 | 14 × 12 | 13 × 24 | 21 of 35 |
| Private Range trial | 8 × 9 | 14 × 12 | 13 × 24 | 35 of 35 |
| Mass trial | 8 × 9 | 14 × 9 | 13 × 24 | 35 of 35 |

The numbers are **table eligibility at a common distance**. Empire may choose a different ammunition entry, use one ship-wide decision, wait for another battery or evaluate a different distance from each mount. The first live question is whether the centre row actually falls silent. Improved grape has other differences, including pellet count. Its observed effects would be a poor stand-in for a single-field range test.

## Choosing a distance for the Swedish comparison

Open [the sea trial planner](../../local/coordination/broadside.html#sea-plan). Try **Separate ranges** with ordinary grape. On the checked reconstruction the middle row has fourteen 12-pounders. With the example settings, **165** gives a clearer test of their shot range than 160. The upper battery is the middle of the three visible bands. The light battery is above it.

The planner compares two starting points, the ship model’s origin and the recorded position of each carriage. Each can measure to the target centre or the nearest edge of a circle. The example allows a distance error of one game unit, two degrees either side of the beam and a target radius of six. The radius, scale and errors are assumptions. The target is stationary and the calculation is horizontal. No live distance convention, firing arc, projectile path or hit box has been identified.

| Centre distance | What the four assumptions predict on the checked Swedish hull |
| ---: | --- |
| 149 | All 35 guns are in reach with Control and Range. Use this to check that the middle battery can fire. |
| 152 | The 12-pounders in Control have zero guns in reach from the origin to the centre, versus 9–14 from the individual carriages to the centre. Measuring to the edge can also admit these guns. |
| 160 | Three rules still give 21 guns for Control. The carriage-to-edge rule allows 21–31. Eleven individual ports can switch, with at most ten of them in reach at a single bearing. |
| 165 | Throughout 162–169, Control has 21 eligible guns and the private Range build has 35. All four rules agree over the selected tolerances. |
| 182 | Both builds are beyond reach under every selected rule. A flash here would call the setup or assumptions into question. |

Higher error or a larger radius can narrow or remove the gap. **Exact point** sets all three controls to zero. The ship and gun starting points can still disagree. **Restore defaults** keeps the selected vessel, ammunition and fitting. **Save test plan** downloads a local JSON of the selected inputs, model counts, numbered positions and suggested tests. It records predictions only. The Swedish hull digest identifies the common source hull. The [controlled builds](#reproducible-controls) have their own checksums.

Across the 121 armed records, 46 mix ordinary grape limits of 150 and 170. The remaining record with the short projectile uses it throughout. The example tolerances give all 46 a shared separation band of **164–168**. At 160 only one of those 46 separates the two ranges under every rule. These counts exclude the custom Swedish hull. They can change with the inputs.

For a clip, open [two empty deck slots](../contact/index.html#decks). Set **Upper** over the light guns, **Middle** over the 12-pounders and **Lower** over the 24-pounders. Compare visible flashes after the order and before a turn or the end of that firing cycle. A missing flash alone cannot establish whether a deck was out of range. The [clip guide](../contact/README.md#one-cycle-at-a-time) covers interrupted samples and equal-duration comparisons.

### How the intervals are calculated

For target centre distance `d` and bearing `b`, the target centre is `d × (cos b, sin b)` on the horizontal X/Z plane. The carriage position is `p = (x, z)` on the +X side. Let `q` be its projection on the bearing. A circular target adds its radius to the projectile limit `R` when measuring to the edge. With this effective limit, the last reachable centre distance is `q + sqrt(R² − |p|² + q²)`. All supported shot limits exceed the distance from each carriage to the model origin.

Each station gets its own earliest and latest cutoff. The table separately counts guns that can reach at the **same** bearing. At each distance extreme it sweeps the start and end angles of each gun’s reach, counting closed endpoints together. No deck maximum is added to another deck maximum. The solver excludes unknown shot links and withholds whole-side suggestions in that case.

`node research/broadside/check-reach.cjs` runs without game data. An independent calculation bisects the angles where direct distances cross the limit and tests the intervening arcs. Cases include tangency, a shared endpoint, incompatible headings and zero angular uncertainty. `node research/broadside/check.cjs` adds 605 installed ship and ammunition combinations and checks the optional Swedish Control and Range windows.

## Which deck lit up?

Open [the camera study](../../local/coordination/deckwatch.html). The current Nordstjernan input adds a Swedish view. The installed galleon is a separate control and works without the private Swedish build. The diagram uses local mount coordinates and artificial light pulses. Nothing in it confirms a gun fired in Empire.

1. Choose **Nordstjernan**, **Ordinary grape · 160**, **Fixed image** and **Level**. At one common distance of 160 the table allows eight light guns and thirteen heavy ones. The 14 upper battery guns in **Middle** get no test pulse.
2. Select **Heel**. The near side drops by a modelled 12°. Inspect No. 6. Its light moves from sample row 185 to 202, inside Middle. No. 7 straddles two boxes. For these 21 isolated pulses, nine stay in their own box, six trigger only another box, one triggers two and five are missed. Seven lights reach Middle even though none originate there. If the lights appear together, the same detector flags all three boxes.
3. Compare **Follow one fitting** and **Follow both ends**. Both recover all 21 labels in this example. Now choose **Tilt**. One fixed point cannot undo a rotation. Following both ends assumes two known references and a rigid view. The diagram applies this to its own projected points only. The clip viewer never moves the recording.
4. Reset, open **How precise do the two marks need to be?** and try **Show nearest mistake**. Of 169 vertical endpoint offsets, 81 keep every square entirely inside its own box, 59 preserve the expected labels with at least one clipped square and 29 change or lose a label. In this pose the first mistake needs at least five pixels of error at one end. The selected example puts both marks too high by two and five pixels respectively, splitting No. 3 across Upper and Middle.

For the existing attended trial keep the current Swedish hull alone. Use a steady side view with a clear rail or port fitting near the aftermost light guns. Check which screen row each muzzle occupies throughout the broadside. Compare a flash with nearby structure, then inspect recoil and return separately. If two rows cross a boundary, use a shorter stable clip or leave the attribution open. A mislabel can imitate a range change. A missing flash cannot prove one.

### How the camera study works

- Project the positive X side, with Z toward the bow and Y upward. Add the firing marker offsets of 1.00 outward and 0.74 up to the carriage. For heel angle `h`, the vertical coordinate is `(y + 0.74) cos h − (x + 1) sin h`. This rotates the marker rigidly about the model axis. It does not model independent barrel compensation. The model centre is the midpoint of the level Z and marker-height extrema. Map the longitudinal span to 672 pixels in a 768 × 432 frame. Roll the picture around the frame centre, then add vertical drift.
- The three boxes cover the same horizontal span. Their inner boundaries run midway between the initial deck extents, with two blank sample rows between boxes. Each artificial light is a 5 × 5 square centred on its rounded position. Even a single five-pixel row can satisfy the four-pixel and neighbour checks. The diagram enlarges markers to make them easier to select. The production detector checks the selected pulse and the combined frame. Offline checks compare the individual predictions with 245 Swedish and 135 galleon probes.
- The bars include every station across 21 evenly spaced poses from level, including unlit stations. They ask whether one set of full-width boxes could contain all the squares on the sampled poses. At 12° heel on Nordstjernan the fixed paths overlap by four and eight pixel rows. With ideal two-point alignment the gaps are ten and five. The study makes no guarantee about unseen intermediate frames.
- One reference removes the displacement of a middle fitting. Two references use the line between the aft and forward fittings in Middle, aligning its midpoint and angle without changing scale. The error study offsets each final reading vertically by −6 through +6 pixels, keeping the initial positions exact. The full-move error then grows linearly from zero. The nearest mistake minimizes the larger of the two absolute errors, breaking ties by total absolute error.
- The full grid tests every integer heel from −16° to +16°, picture roll from −4° to +4° and downward shift from −32 to +32 pixels. At ordinary grape 160, all expected labels survived in 1,321 of 19,305 Swedish poses with fixed boxes, 7,150 with one ideal reference and 19,305 with two. The galleon gave 2,507, 9,620 and 19,305. The grid weights are arbitrary. These counts cannot estimate the likelihood of mistakes in a battle.

Run `node research/broadside/check.cjs` to rebuild the local pages and run the projection tests. `node research/broadside/check-sight-browser.cjs --preview` exercises the controls and handoff at 19 widths with an existing Playwright and Chrome installation. Geometry, generated reports and screenshots stay local. See [the moving target](../contact/index.html#drift) for a separate exercise with actual sampled images.

## Reproducible controls

With a verified local Nordstjernan source pack and its receipt in `local/naval`, run `node research/broadside/ship.cjs` to build three standalone alternatives. The output stays in a content-specific subfolder of `local/broadside/`. Run the study again to verify the files and display their receipt. The builder preserves changed or unexpected files and stops on an inconsistent build. It never writes to the source hull or the game.

| Independent build | What changes |
|---|---|
| Svea_Sea_Control_TEST.pack | The Swedish captain and admiral use a private 12-pounder. Its five projectile links retain their original assignments except that ordinary grape uses a private copy with the original values. |
| Svea_Sea_Range_TEST.pack | The Control's private ordinary grape range rises from 150 to 170. The two complete archives must differ by a single byte. |
| Svea_Sea_Mass_TEST.pack | Compared with the original hull, only the upper gun type in each Swedish naval record changes to the existing 9-pounder. This replaces a complete gun type, so it changes more than range. |

Keep **one pack per session**. The current custom hull, every derivative and the Baltic comparison share the same two Swedish ship keys. The derivatives include the original local custom hull. No extra pack is needed. No launch, pack staging, or unattended driver is provided here. Keep these experiments out of campaigns.

First verify the untouched custom hull with a captain and an admiral, on an open map against a single stationary side-on target. Hold experience, technology, wind, heading, target and distance constant. Use the same broadside. Try ordinary grape before improved grape is available. If the order or ammunition is absent, record that instead of scoring a failure.

Compare the unmodified hull with Control. A missing ship, missing gun, changed model, unavailable order or unexpected loadout invalidates the pair. If they agree, repeat Control and Range separately at the suggested inside, split and outside distances. Use 152 and 160 separately to examine the distance assumptions. Mark the first and second discharges by deck, whether the entire ship waits, which guns fire, and any turn or change of target. Check the opposite side in fresh runs. Preserve game-only captures and report uncertain distances.

The Mass trial asks a different question. Multiply the game labels by 0.45359237 to compare full round-shot broadsides with the source project's dated kilogram reference. The result says nothing about in-game damage. The lighter upper battery brings the sum closer while losing a distinct gun type. The historical fit and interpretation remain in the local naval project's design notes.

## Hull clearance

The optional geometry check reads exact floating-point carriage positions and the custom display triangles. A horizontal reference axis starts 0.60 units above each mount, extends 2.55 units and has a rounded envelope. Light, upper and lower radii are 0.14, 0.16 and 0.18. Positive heel lowers the selected side. Positive bearing points toward the bow. The grid samples both angles independently from −16° to +16° in steps of 2°. The diagram orders mounts by longitudinal position with a lane per deck.

For each sample the test clips the line against the prism above and below a triangle, then measures the distance to its three edges. It distinguishes centre line contact from the thicker envelope touching the hull. The checks include tangency, reversed winding, degenerate edges and 600 comparisons with a slower independent convex search. It cannot establish whether the game turns a gun this far, moves it back, blocks a shot or allows the barrel to clip through a fitting. No animated rig, crew, sea state or collision mesh is included.

## Test the height assumption

Open [How high is the gun?](../../local/coordination/gunports.html). With the local Swedish build, the first view shows **station 8, +2° heel, +2° aim**. Switch from **Hull study** to **Fire tag** and **Muzzle**. At that angle, the first centre obstruction in the displayed height range starts near **0.7273**. The tag at 0.74 reaches it. The light muzzle estimate at 0.7205 clears it, though its surrounding radius touches. **Other side** selects station 16. At +4° heel and +2° aim, both higher centre lines reach a surface.

The grid distinguishes four results. Clear means both rounded envelopes missed. Wide only means the original envelope touched. Rim touches means even the smaller estimate touched. Line crosses means contact with the line itself, including tangency. Select a cell or use the arrow keys. The height ruler shades the starting heights where the line would meet the display surface at that angle. **Next change** cycles through the cases in which varying the height alone can change the centre result. The totals table can also include either envelope.

### What changes on the Swedish hull?

Each row below covers the same 70 stations, seven heel values from −6° to +6° and nine aim values from −8° to +8°. The first three counts are **centre contacts** among 4,410 samples per height. The last column counts **stations** with a numerical clearance bound across the entire height and angle range, including the gaps between grid points.

| Hull | 0.60 | 0.74 | Measured muzzle | Clear throughout |
|---|---:|---:|---:|---:|
| Current Nordstjernan | 0 | 12 | 8 | 68 of 70 |
| Private refit | 0 | 0 | 0 | 70 of 70 |
| Raised fittings | 0 | 0 | 0 | 70 of 70 |
| Empire British third rate | 78 | 180 | 122 | 49 of 70 |
| DarthMod British third rate | 78 | 180 | 122 | 49 of 70 |

All twelve Swedish tag contacts occur at **8 and 16**, the aftermost light guns, at positive heels of 2°, 4° and 6° with aim 2° or 4° toward the bow. The measured 9 lb muzzle height drops the four contacts at 2° heel. At level aim and no heel, the wide and narrower envelopes can touch there, but the centre stays clear.

The two British references use the same third-rate gun assignments from DarthMod and the same station definitions. Only the hull file changes. The identical sample counts are a useful control. At the tag height even the installed Empire model shows two level centre contacts, stations 15 and 43. We have no observed in-game result for those positions. A warning identifies a camera angle to inspect. It cannot establish that a gun cannot fire.

Keep **only the current Swedish hull** for the existing attended request. Check the two aftermost light guns against their neighbours at rest and during a slight roll. Try level aim and then just toward the bow. Track the muzzle, flash and return as separate observations. The link under the study opens [two empty deck slots](../contact/index.html#decks) for game-window recordings. The original wide-envelope bound for the raised fittings applies only at 0.60. No result here changes a mount or selects a different pack.

### What the rig tells us

The reader follows eleven ordinary naval gun records to their animated models. The 6 lb load uses the 9 lb model and the 42 lb load uses the 32 lb model. It inspects 24 model files across six weights, including a 3 lb model without an ordinary naval link. The two carronade records belong to another model family. It checks the model links against the base table and three patch snapshots, then checks the firing and return paths in Empire and DarthMod. Only the step and turn blend settings differ between those action lists.

The reader composes bone translations and normalized quaternions at rest. It leaves the three unclassified values per transform unused. The barrel group’s foremost indexed vertices within 0.001 of the tip give a vertical midpoint. The high-detail values for 9, 12 and 24 lb are 0.7205, 0.7344 and 0.7372. The rim estimate uses the largest sampled radial distance within 0.10 of the tip over all four levels of detail. The outer radius remains the first study’s deck allowance. Neither radius models the entire moving gun.

The firing marker reads 0.74 up and 1.00 forward in the clip’s coordinates. The visible tips are roughly 0.99 forward in the rest pose. The longer 2.55 line tests a route through the hull and can extend well beyond the muzzle. The game may apply a different origin, scale or aim transform.

At 20 samples per second, the base first passes half of its one-unit recoil at 0.30 s in the one-second fire clip. In the separate 5.30 s return clip it first recovers 0.01 at 2.45 s and reaches halfway at 3.15 s. These are clip-local thresholds. The intervals cannot establish the game’s firing cadence. The extra idle clip after firing exists on disk but is absent from the inspected action list.

### Room for recoil

Run `node research/broadside/recoil/check.cjs` and open the [recoil viewer](../../local/broadside/recoil/index.html). It follows the moving barrel in both clips. At the nominal table position on Nordstjernan, four guns meet the interior during recoil. The clearance trial changes the two screens and stairs. **Muzzle rise** compares a separate height assumption. **Inspect the wheels** shows the cost of lowering the centre on a sloping deck. At a British lower port, the longer line can meet wood beyond the tip while the metal stays clear. The [measurement guide](recoil/README.md) covers the samples, independent checks and the limits of both comparisons.

### Cross-checking the geometry

For each fixed direction the reader slices triangles in the vertical plane of aim, clips to the finite line length and merges the blocked height intervals. It checks the three centre results independently with the original triangle-distance test. Swedish cases at 0.60 must reproduce the original survey exactly. The ruler covers heights 0.40–1.00. Its rounded endpoints have no effect on scoring.

For the continuous check, zero-width paths from 0.60 through 0.74 fit inside a capsule of radius 0.07 at height 0.67 for any given direction. The angular bound below expands that capsule and subdivides uncertain cells. Clearance of the enclosing shape covers the full range. A nearby lateral surface can touch the capsule without reaching any centre line. In that case a separate line intersection is required to confirm a contact. Otherwise the station remains unresolved. The continuous result covers the centre only.

Run `node research/broadside/check-height.cjs` for synthetic cases without game files. These include malformed input, a surface between sampled heights, a sideways near miss and 1,600 comparisons with an independent convex distance search. The main study command adds the installed files, both reference hulls when available and any verified local Swedish comparisons. The browser check exercises the angle grid, keyboard, contacts table, opposite side and review link. The generated page contains only measurements and classifications. No gun mesh, texture, clip, frame track or recording is exported.

### Inspecting the aftermost lower guns

With the matching local builds, open [When the ship heels](../../local/coordination/broadside.html#hull). Select **Aft hinge · 6°**. Look at the lower gun nearest the stern and switch between **Refit** and **Raised fittings**. Select **−X side** to check its opposite. **Light deck · 2°** returns to the current hull and **Beyond 6°** shows a case where clipping remains a concern. The ammunition and geometry controls are independent.

The optional input is the Swedish refit in `local/naval/Sweden/Refit`. It has 79,402 fixed display triangles and 21,336 damage triangles. Both enter this comparison, including potentially transparent details. The current hull has 38,440 display triangles. It has fewer surfaces for the model to touch. A low overall contact count alone would be a poor reason to choose a hull.

| Hull | Clear at ±4° heel and ±8° aim | Clear at ±6° heel and ±8° aim | Clear at ±16° on both axes |
| --- | ---: | ---: | ---: |
| Current, `0e64e7714e2a` | 3,132 / 3,150 | 4,378 / 4,410 | 8,654 / 20,230 |
| Refit, `d262d9d3dd04` | 3,150 / 3,150 | 4,404 / 4,410 | 7,498 / 20,230 |
| Raised fittings, `8e0319f67a0d` | 3,150 / 3,150 | 4,410 / 4,410 | 7,510 / 20,230 |

Each column counts the 2° samples across all 70 carriages. At +6° heel the original refit touches the outer barrel envelope at +4°, +6° and +8° forward aim on both sides. Panel numbers follow file order while carriage IDs run in reverse. Panel 14 serves **gun 57** on +X and panel 01 serves **gun 70** on −X. The reader checks this mapping for every panel against the nearest carriage and the original bounds.

The variant moves each of those two upper lips and the forward hinge pin, strap and studs up by 0.025 model units. The hinge assembly also moves 0.016 toward the stern to preserve its contacts with the surrounding hardware. The program matches 288 damage vertices to 288 reflection vertices and changes only 1,056 coordinate fields. It verifies all other bytes, the original bounding spheres and the assembly contacts. Carriages, textures, damage assignments, ammunition and crew stay unchanged. Twelve contacts clear and eight centre-line contacts become outer contacts. No sampled class gets worse relative to the refit.

The two close views project the affected parts along the reference barrel. Their gap is the shortest distance from the **finite** axis to those triangles, minus the lower gun radius. A negative value indicates overlap. At +6° heel and +8° aim the gaps change from −0.0165 to +0.0084 on gun 57 and from −0.0143 to +0.0106 on gun 70. A positive local gap says nothing about other parts of the ship. The wider diagram includes all tested surfaces.

The additional check bounds angles **between** samples through ±6° heel and ±8° aim. On a cell with half-widths `dh` and `db` in radians, the maximum displacement along the axis is bounded by `2.55 × hypot(dh, db)`. The direction derivatives are perpendicular, with lengths no greater than one. The check adds that displacement, 0.005 extra radius and a small numerical allowance. If the inflated sweep misses a triangle, that triangle can be excluded for the whole cell. Potential intersections trigger subdivision. An unresolved cell prevents a pass. All 70 paths cleared in 3,786 cells on this build. This is a numerical check of static geometry. Only a battle can show actual recoil, gun movement, damage and visibility.

### Reproducing the optional comparison

1. Run `node research/broadside/check-fittings.cjs` for synthetic cases including a small obstruction between two grid points. This needs no ship files.
2. Run `node research/broadside/refit.cjs` with the two verified local hulls and the refit’s `nord-check.json` and `clearance.json`. A different refit needs a fresh inspection. The broader report omits the optional comparison when the required inputs are missing.
3. Only to make the independent private variant, use `node research/broadside/refit.cjs --build`. It writes `Svea_Sea_Fittings_TEST.pack` and a manifest to a content-specific folder under `local/broadside`. Existing changed output is preserved and fails verification.
4. Run `node research/broadside/check.cjs` to refresh the report. It compares 24 measured gaps with a separate convex distance search. The 3D links, when present, identify the original refit by its preview header. They show the ship before the lift.

The shared naval request still calls for the **current hull alone**. Keep the refit and raised fittings separate from each other, the current hull, the Baltic comparison and all ammunition trials. Follow a clean control with the unmodified refit before testing the raised fittings. Compare the same two lower ports on both sides, including the reflections, open lids, damage sequence and recoil. All variants remain local. None of these tools launch Empire.

## Reading uncertain results

The report keeps shot assignment separate from the gun rating. Patch 2 has five cross-calibre rifled links absent from the earlier patch. An unfamiliar link may be intentional. An ambiguous or missing same-calibre choice receives no range score. The tool does not pick a winner, edit shared ammunition records or infer unlock priority.

The control reader checks the installed core identity, table versions, weapon counts and finished pack contents. Local output contains game-specific observations. Keep it private. The optional `node research/broadside/check-browser.cjs` uses an existing Playwright and Chrome installation in offline mode. The geometry tests also run independently with `node research/broadside/check-math.cjs`.
