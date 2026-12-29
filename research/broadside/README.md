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
