# Room for recoil

The gun at Swedish station 57 has a clear line out of the port. At the station coordinates in the model table, the back of the barrel reaches the inner screen 0.65 seconds into the fire animation. The wheels and carriage body get there first.

This is a **placement experiment**. Empire’s attachment transform, scale and response to a visual overlap remain unverified. All distances below are model units. Contact means that two surfaces meet in the calculation.

## Watch the shot

From the repository root, use Node 22 or newer with the same Empire and DarthMod data as the [broadside study](../README.md).

```sh
node research/broadside/recoil/check.cjs
```

Open `local/broadside/recoil/index.html` in a modern browser. The [shared report](../../../coordination/README.md) also links to the verified file. On a different installation, pass the data directory as the first argument. The page works from disk with no network access.

Choose **Play side by side** to step both versions together. Each strip covers one part for the selected clip. A dark cursor marks the current sample. Press Escape to return. Append `#compare` to the local address to open that view directly. The Swedish shortcuts are `#screen`, `#stair`, `#rise` and `#light`. Use `#fittings` with a matching refit and `#sight` for the British reference.

With a checked Swedish build, try these views in order.

1. **The screen** opens on No. 57 at the first barrel contact. Step back one frame. The body and rear wheels already touch the screen. Select **Compare with Clearance trial** and play through the recoil. The dashed outline keeps the original screen visible. Try **Other side** for No. 70.
2. **The stair** shows the second light gun from the stern at −6° heel and −8° aim. Toggle **Cut through contact**. A centre slice misses the relevant edge of the stair. The paired slice passes through the original contact point and stays at that same depth on the trial.
3. **Muzzle rise** uses No. 30, +6° heel, +6° aim and a +0.370 placement. Only the 0.10 s fire sample touches at detail 1. Try detail 2, then restore detail 1 and compare **Lower mounts**. This second test changes only height.
4. **Light gun** uses No. 8 at +2° on both axes, with an intentionally large +0.600 placement. A refit comparison appears when verified refit inputs are available. **Outer fittings** compares the two refit versions at +1.000.
5. **Long sight line** shows the British controls. At station 15 the level line reaches a surface at +1.374. The muzzle starts near +0.994. Under the zero placement assumption, the whole barrel clears both clips.

The angle grid and numbered map show angle pairs with at least one barrel contact. A green angle covers all samples of both clips at the selected detail and placement. The orange time chart shows all 1,001 positions for one direction. Click inside it or use the two sliders. Fire and Return have separate clocks. Their playback speeds are adjustable.

The deck map is ordered from the stern to the bow, with opposite sides marked by the signs of the hull X coordinate. Station numbers are model table identifiers. The two British sources each have four stations in the comparison. The original Swedish ship and the clearance trial have 70 each. The refit, raised fittings and alternate height each show eight aft stations. The smaller selections cannot stand in for their full ships.

## What changed

Each of the 70 Swedish stations has 63 directions, seven heel values from −6° through +6° and nine aim values from −8° through +8°. Both advance in 2° steps. Positive heel lowers the selected side. Positive aim points toward the bow.

| At zero placement | Current hull | Clearance trial |
| --- | ---: | ---: |
| Stations with a barrel contact | 4 | 0 |
| Directions with a barrel contact at detail 1, out of 4,410 | 136 | 0 |
| Barrel contacts over four detail levels and 128 poses | 32,038 | 0 |
| Carriage body contacts with the two edited fixtures | 74,906 | 0 |
| Rear wheel contacts with those fixtures | 71,734 | 0 |
| Front wheel contacts with those fixtures | 0 | 0 |
| Centre contacts along the 2.55 reference at rest height | 8 | 8 |

The two lower guns contribute 126 of the 136 directions. The light guns at 7 and 15 contribute five apiece. The barrel starts clear in all 136. At level aim, No. 57 first touches at a point about 1.833 units behind its station. Contact continues through the last sample of Fire, then from the start of Return to 2.60 s in that separate clip. Neither a live blockage nor a firing delay can be inferred from these counts.

The trial moves a short section of each inner screen 0.38 units toward the keel. It brings each stairway inward by 0.06 and increases its fore-and-aft run by 12% while retaining the width and tread heights. Four lower posts extend by 0.1342 to 0.1389 to follow the sloping planks. The feet sit 0.0001 below the surface to avoid a visible gap. This changes 306 distinct positions in one display model. The study checks duplicate corners, shading frames, all 948 contacts between the edited panels, 356 existing contacts with stationary triangles and 34 new contacts at the feet. It reverses the permitted float writes and recovers the original archive byte for byte.

The movement comparison covers 2,257,920 combinations of mount, aim, heel, barrel detail and recorded pose for each full Swedish hull. The trial removes 3,378,083 individual barrel contacts across the slider and adds zero. It shares the results of 54 stations whose working area excludes every altered triangle, both before and after the edit. The older static survey also agrees at all 20,230 samples. Gun types, station records, crew, firing orders and animations stay unchanged.

## Where the gun might sit

The model table gives an origin and a point along the direction of aim. The marker preset uses the distance between them, rounded to a thousandth. The +1.000 preset uses the size of the recorded recoil. Both are sensitivity tests. The actual game could use a different placement.

| Placement test on the original Swedish hull | All barrels clear | Carriage clears the studied furniture |
| --- | --- | --- |
| Table height | +0.198 through +0.327 | +0.475 through +1.000 |
| Origin placed on the measured planking | +0.179 through +0.497 | +0.349 through +1.000 |

The first row has no common position. The second has a shared interval from +0.349 to +0.497, including the +0.370 marker. The lowered wheels still sink into the deck. This interval covers the metal and the studied furniture only. With the clearance trial at table height, the barrel interval starts at zero and runs through +0.327. The carriage clears the changed fixtures throughout the slider.

On the aftermost light and lower stations on each side, the original barrel interval looks wider at +0.145 through +0.486. Testing the other stations matters. At +0.370 and table height, 127 directions touch at detail 1 across the ship. At zero, only the four named stations touch. The slider can move a problem from the breech toward the front.

The optional full height check uses the original interior. It interpolates the deck below each station and tests two short rays against the same planking. The table origins are 0.0708 to 0.0800 above it. Both height fields move together on an in-memory copy. The check reparses all 70 records and reverses all 140 writes. The station height assumption affects what looks like a gap under the wheels. This check cannot establish contact with a moving deck in game.

## Why the wheels matter

Open **Inspect the wheels** or append `#wheels` to the local address. At No. 57 and detail 1, compare the front axle before firing. The view looks along the gun with the stern on the left. Positive numbers show the vertical gap at the closest part of each wheel. Negative numbers measure how far that part goes through the deck.

| At rest | Stern wheel | Bow wheel |
| --- | ---: | ---: |
| Table height | +0.03120 | +0.10427 |
| Lower to the centre by 0.0722 | −0.04101 | +0.03205 |
| Tilt −5.65° and lower by 0.0711 | 0.00000 | +0.00009 |

At the closest detail, lowering each centre puts 140 of 280 wheels through the planks across the ship. The same count occurs at details 2 and 3. At detail 4 it is 104. Moving the carriage outward by +0.370 leaves this problem intact.

In the third view the measured tilt follows the deck between points 0.37 units on either side of the centre. A single drop per station just clears the planks for all four wheel models in the initial pose. At detail 1 the largest remaining gap is 0.00090. Hold that tilt and height through the clips. There are now 17,698 wheel positions below the planks out of 35,840 at detail 1, by as much as 0.00392. At detail 4 the maximum depth reaches 0.01272. Raising each station enough to clear all these poses would leave a gap as large as 0.06565. This calculation treats a penetration of at most 0.0000001 as zero.

This panel holds both angles level. The reader checks that pairs of plank triangles cover the entire wheel footprint. At any one fore-and-aft position the plank height is constant across that strip. All four wheel models remain over these strips from zero to +0.853 outward, so gaps stay the same over that range. Direct distance checks at +0.370 and +0.853 give the same results in 26,880 comparisons. Another 430,080 checks put the displayed rim gaps within 0.000006 of the indexed measurements.

The tilted axle is an illustration of sensitivity to the deck slope. It has no verified counterpart in the engine. It does not change the barrel test, ship table or clearance pack.

## How the measurement works

- The local reader verifies three motion inputs and four detail levels for each of five barrel weights. It checks 675 bone transforms with a separate matrix calculation. A shot contributes 21 fire samples and 107 return samples at 20 Hz. The 24 lb tip rises by 0.1048 at 0.15 s, with about +3.43° of pitch. At 0.35 s the pitch is about −3.23°.
- For each direction the calculation rotates the hull into a local frame aligned with the bore at its estimated rest height. The whole indexed metal group moves, including the breech and trunnions. A group of poses can share work only if rotation and transverse translation agree exactly. The body and wheel groups have their own motion. The sweep assumes that the entire assembly turns with the sight around the estimated bore centre.
- For two triangles, feasible axial translations form an interval. Projecting across the axis gives its extrema at vertices and edge crossings. The code merges the intervals before sampling the slider. A second method uses separating axes on 4,096 synthetic pairs. The installed-data check also transforms the indexed vertices back into hull coordinates and tests edges directly at selected poses and slider boundaries.
- The contact ring interpolates between two measured points on a single pair of triangles. The paired sections cover all 32,038 original zero-placement contact poses. The largest difference between the projected ring and a matched hull section is below 0.00008. The displayed silhouettes use 29 spans and decorative bands. They can bridge holes. The original triangle calculations supply the classifications.
- The British controls include their display and damage surfaces. The Swedish tests use the original display or the validated refit with its separate damage panels. The carriage test covers only the screens and stair assemblies involved in this comparison. The separate wheel test uses only the planks at level aim. Other equipment, the crew, rigging, shot physics, interpolation between samples and animation blending remain outside the clearance claim.

## Verification and private output

```sh
node research/broadside/recoil/check-math.cjs
node research/broadside/recoil/check.cjs
node research/broadside/recoil/check-browser.cjs --preview
node research/broadside/recoil/deck.cjs
```

The maths test needs no game files. The viewer check uses an existing Playwright and headless Chrome installation with networking and audio disabled. Omit `--preview` to skip screenshots. The final command runs the full 70-station height check and writes `deck.json` when the matching Swedish build exists. Without that hull the main page still contains both British controls. The refit pair is optional.

The regular check builds no installable comparison. To generate the independent clearance experiment privately, run `node research/broadside/recoil/screen.cjs`. It reruns the comparison and verifies the original ship before writing a separate `Svea_Sea_Clearance_TEST.pack` and a manifest under a versioned folder in `local/broadside`. The only eligible parent is the checked `0e64e7714e2a` build. The height experiment stays in memory. Keep all local measurements, previews and packs out of Git.

The first attended naval request remains **Nordstjernan alone**. Keep the clearance trial out of that profile. A future comparison needs separate launches and the same camera, aim and target, with a clean control first. Look for the tip at rest relative to the port, wheel height, movement behind the gun, the muzzle flash, an outgoing projectile and the return. Record those observations separately before drawing conclusions about the engine.
