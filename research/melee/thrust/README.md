# A smoother high thrust

Start with the [grenadier comparison](../../../local/melee/thrust/index.html#guard). Choose **Draw back**. At 250 ms the original trial brings the musket into contact with all 48 tested combinations of grenadier coats and muskets. Moving the stock 25 mm outward clears the ordinary line coat, yet leaves 42 grenadier combinations touching. The fourth take, D, brings the elbow back and lets the stock pass the right hip. It keeps the original attack at the impact cue.

**Compare motions A and D first in a future isolated Uppland test.** There is no live result yet. This work concerns one high thrust. The AI, attack selection, hit calculation and damage are unchanged. The motion letters here are independent of the [uniform studies](../../showcase/grenadiers/README.md). Both Uppland alternatives retain the current exhibition dress.

With the local exhibition gallery, [see the two motions on the fitted grenadier](../../../local/melee/thrust/guard.html), [inspect the hip at 250 ms](../../../local/melee/thrust/guard.html?view=hip&ms=250) or [compare the two coats on motion D](../../../local/melee/thrust/guard.html?view=coat&dress=compare).

For the [next comparison](../footwork/README.md), hold that wider guard fixed and follow the feet. Take D has two left steps for three walking cues. Take E rolls the rear heel and delays the left foot’s return. [See the difference at 1,700 ms](../../../local/melee/footwork/index.html?ms=1700) or [compare the uniforms](../../../local/melee/footwork/index.html?dress=compare&wool=1&ms=0) on the same recovery.

## Build and watch

Use Node 22 or newer at the project root with the installed game and the matching DarthMod data available to the [Bayonet 01 builder](../README.md). The first command also accepts the path of the installed data directory as its only argument.

```sh
node research/melee/thrust/check.cjs
node research/melee/thrust/check-browser.cjs --preview
```

The first command creates four private test packs, `report.json` and a self-contained `index.html` in `local/melee/thrust/`. Open that HTML file directly. The optional second command runs a muted offline Playwright check with Chrome. Set `CHROME_PATH` to choose its executable. Omit `--preview` to skip the eight local screenshots. Nothing is deployed. The full `node coordination/empire.cjs check` includes the motion, geometry and archive tests.

* **[Arm motion](../../../local/melee/thrust/index.html#arm)** opens between stored poses during recovery. Choose **Elbow gap** and switch between A and B. At 450 ms the elbows are 69.7 mm apart while the hands meet the same grips. Choose **Return** to inspect the right palm at 975 ms.
* **[Line coat](../../../local/melee/thrust/index.html#coat)** isolates the first half second. Use **First touch**, **Closest** and **Rejoin**. Each row compares two coat bodies against six muskets each. The overhead costume is illustrative. The dots come from weighted geometry.
* **[Grenadiers](../../../local/melee/thrust/index.html#guard)** covers the full movement. Compare the joints at **Entry**, the grid at **Draw back**, and the step back at 1,450 ms. Each of the four rows represents a level of detail.
* **[Blade fit](../../../local/melee/thrust/index.html#fit)** follows the shared A and B weapon path. Change the bayonet, look from above and jump to the nearest sampled point. The menu below the chart compares six possible aims numerically. It leaves the drawing and all packs unchanged.

Playback starts on request. Step 50 ms with the buttons or arrow keys outside controls. Use the slider for 2.5 ms steps. A time between keys describes an interpolation estimate.

## See it in 3D

The main check also makes `guard.html` when the verified exhibition and its [local grenadier gallery](../../showcase/grenadier-motion/README.md) are present. It reuses the existing fitted display materials, including the original head, hands and cap. The guard view uses the first body, first musket and a plug bayonet. The two poses come from the authored private attacks. No grenade or throwing animation is in this view. A browser with WebGL 2 and DecompressionStream is needed. The measured comparison works separately.

* **Exhibition** and **1770 study** show the same outfit on both motions. Select **Right hip**, then **Draw back**. The ring marks an actual edge crossing a triangle on the displayed coat or stock. For this combination, 194 of 401 sample times in A show a crossing. D has none.
* **Compare** holds both figures to movement D. Select **Coat** to see the change at the collar and breast. The 1770 description supports this study. The exact 1775 cut, cap badge and shoulder trim remain unresolved. The [evidence table](../../showcase/grenadiers/README.md) separates reports on Uppland from comparisons with other regiments.
* Drag to orbit, Shift-drag to pan, scroll or pinch to zoom. The 3D slider moves by 5 ms. The arrow keys outside the controls step 50 ms. A single playthrough stops at two seconds.

The builder checks every stored joint transform against a second solver. The optional muted `node research/melee/thrust/check-studio.cjs --preview` exercises five camera presets, both viewer modes, playback, the ring and the rendered pixels. It saves five local screenshots. Omit `--preview` to skip them. The headless check requires Playwright with a WebGL 2 capable browser.

## Four independent takes

| Private file | Motion | SHA-256 prefix |
| --- | --- | --- |
| `Svea_Thrust_A_TEST.pack` | Identical to the first authored Bayonet 01 Trial | `b546358c4f51` |
| `Svea_Thrust_B_TEST.pack` | Adjust the guide for the right elbow in approach and withdrawal | `735ef5611820` |
| `Svea_Thrust_C_TEST.pack` | Move the stock sideways and solve both arms again in nine early poses | `a578df8db5b0` |
| `Svea_Thrust_D_TEST.pack` | Solve a wider guard with new elbow and knee guides and a revised stock path | `433120478766` |

For stock movements use the original Bayonet 01 **Control** separately. Never stack these packs with each other, the earlier experiment or the exhibition. Each changes land field 9 for the ordinary `euro_line_infantry_sweden` row. Any unit using that row can inherit the change. Only `ATTACK_1` among 475 musket commands routes to the authored motion. Two readers reopen each pack. Pairwise archive checks allow only the private animation file to differ. The boot targets, duration, the 730 ms impact cue and all four patch sound triggers at 716, 770, 1519 and 1913 ms stay fixed.

B changes three right-arm rotations across 21 of 41 stored poses. The largest local joint turn over 50 ms drops from 35.22° at the right hand to 24.57° at the left upper arm. The greatest estimated right palm drift drops from 11.00 mm at 975 ms to 5.95 mm at 625 ms. The root mean square falls from 2.38 mm to 1.55 mm. Some intervals still favor A. The left palm peaks at 6.49 mm in all three takes. C retains B's peak values.

## Where the stock touches

The check decodes the written pose data and samples every 2.5 ms across two seconds. Local rotations follow the shortest spherical arc and translations are linear. All distances assume one model unit per metre. The game may blend differently.

The test crosses two sources of line infantry models, four levels of detail, two coat bodies and six rigid muskets. It verifies that A and B share every joint that can move the coat shells and weapon. It then transforms the weighted triangles into the musket frame. Bounding boxes narrow the search. Point projections, edge crossings and edge distances decide surface contact within 0.001 mm. Gaps above 15 mm are capped. Contact gives no penetration depth.

In A and B, 432 of 3,936 stored comparisons touch. Including intermediate samples, 8,808 of 76,896 touch between 112.5 and 400 ms. C clears all 76,896. The closest sample is 7.617 mm at 250 ms. A separate check at the 41 stored poses finds 48 leg contacts in A and B at 200 and 250 ms, and none in C. Each hand meets the musket in all 1,968 comparisons per hand per take. These tests cannot establish continuous clearance between samples, finger placement or contact with an opponent.

## The grenadier guard

The [1775 wings](../../showcase/README.md) use the installed European grenadier bodies. Their 48 combinations use a single model source, four detail levels, two bodies each and the same six muskets. The comparison tests each geometry combination equally. It cannot establish which combinations appear or how often.

| Observed in the offline model | A and B | C | D |
| --- | ---: | ---: | ---: |
| Grenadier contacts among 1,968 stored comparisons | 792 | 726 | 0 |
| Grenadier contacts among 38,448 comparisons including interpolation | 14,790 | 13,348 | 0 |
| Grenadier contacts at 250 ms | 48 | 42 | 0 |
| Line contacts among 76,896 comparisons including interpolation | 8,808 | 0 | 0 |

D moves the stock outward by up to 69 mm relative to A. The point turns toward its reference position while the arms and knees follow the bend directions measured in one transition pose. The minimum sampled gap is 9.25 mm at the grenadier coat and at least 15 mm at the line coat. Both palms still meet the stock at all 41 keys on each model set. Peak right palm drift is 5.83 mm between poses.

The two ends of each movement match each other. Relative to the available transition pose, the right elbow gap falls from 228.6 to 21.1 mm and the left knee gap from 113.9 mm to less than 0.01 mm. The marker at the point goes from 49.9 to 2.1 mm away. The stock still needs 37.0 mm of room away from its reference position. D matches B at every stored pose from 700 to 1,150 ms. Real entry and exit blends remain a battle question.

## Which bayonet reaches the cue?

The [fitted review](../fitted/README.md) uses a plug. The source motion uses a marker 1.57 units along Weapon1. Here the leading pair of coincident vertices defines each rigid tip. The table measures three-dimensional distances to the authored impact position. Maximum forward extension comes at 750 ms for all four points.

| Point | Gap to marker | Gap at 730 ms | Nearest sampled gap | Time |
| --- | ---: | ---: | ---: | ---: |
| Marker | 0 mm | 10.8 mm | 0 mm | 750 ms |
| Plug | 36.0 mm | 38.8 mm | 35.2 mm | 770 ms |
| Ring | 63.7 mm | 56.7 mm | 41.3 mm | 687.5 ms |
| Socket | 135.3 mm | 127.8 mm | 28.0 mm | 877.5 ms |

The regular line and grenadier source rows share fields 9, 10, 33 and 38 with 230 rows in total out of 794. Those fields name `man_musket`, `x_euro_musket`, `plug_bayonet` and `foot_bayonet`. Five theme entries point to the European musket. Research effects enable plug, ring and socket, yet the fragment contains one generic `rifle_bayonet` command. The DME item table declares 146 entries and ends after 146 counted strings. Both stock tables declare 76 and end after 152 strings. The reader bounds each string and verifies the adjacent names without rewriting a header or inferring which table the engine uses.

A common translation that minimizes the largest proportional error gives 37.6, 55.0 and 118.5 mm in blade order. Minimizing the worst absolute distance gives 72.8, 57.5 and 72.8 mm. Fitting each tip separately can align it exactly at the cue, but straight shifts for ring and socket violate the required 150 mm shaft clearance from the torso axis. A quarter-degree turn restores that margin. These solves are diagnostic only. Actual blade selection remains open.

## Two private Uppland alternatives

When the local exhibition manifest exists, the check verifies its six musket and four grenadier cards share the four equipment fields. Both pike cards differ. The exhibition currently uses motion A at a shared path that can serve pitchforks too. The checker confirms the rank coat surfaces match the tested sources and all four grenadier model references resolve to the checked paths.

For an optional local build, run `node research/melee/thrust/uppland.cjs` after the checks above. It requires the verified exhibition, its original head and skin checks, and a current motion report. It writes two complete private packs under `local/melee/thrust/uppland/` in a directory identified by the input revision and motions. Each is about 56 MB. `comparison.json` records the source revision and both file hashes. No launcher reads that receipt.

* `Svea_Uppland_Thrust_A_TEST.pack` uses the first authored motion.
* `Svea_Uppland_Thrust_D_TEST.pack` uses the wider guard.

Both omit the shared attack override and the ordinary Swedish line override. They change only field 9 on ten exhibition rows and use four private animation paths. Both pike rows remain byte-identical. The builder preserves 252 entries, including uniforms, officers, heads and audio, and checks that only the private attack differs across the pair. Two archive readers verify each finished file. The selected exhibition, saved setups, test queue and profile stay unchanged.

Use one alternative by itself in place of the exhibition for a separately coordinated comparison. Never combine it with the active exhibition or an ordinary line trial. Existing exhibition compatibility and launcher approval do not extend to the new pack hashes. The controller and sound routing still need confirmation in the game.

## Future observation

The launch coordinator should compare one private take per isolated single-player session under identical conditions. For the exhibition, focus on a 1775 grenadier wing and keep the centre musketeers in view. Record the fitted blade, a side view and a view along the line. Look for a stock passing through cloth before the lunge, wrist snapping on recovery, slipping feet, loose hands and mistimed equipment sounds. Record an inconclusive result if the high attack never plays. Verify cleanup before changing takes.
