# Three footfalls for the high thrust

[Watch the recovery](../../../local/melee/footwork/index.html) · [See the rear heel at 900 ms](../../../local/melee/footwork/index.html?view=boots&ms=900) · [Inspect the last cue](../../../local/melee/footwork/index.html?ms=1913) · [Compare the uniforms](../../../local/melee/footwork/index.html?dress=compare&wool=1&ms=0)

At 1,700 ms the man on the left has both feet planted. The man on the right is drawing his left foot back under him. They use the [same wide guard](../thrust/README.md) and the same four sound triggers. The last walking cue in the earlier guard falls long after the movement stops. The new take gives it a step.

This is an offline comparison of one high bayonet attack. The pack changes no weapon statistics, unit AI, combat timing, hit calculation or sound mix. **In-game selection, blending and playback remain unverified.**

## Open the study

Use Node 22 or newer from the project root with the matching installed Empire and DarthMod data. The first command also builds the earlier takes. The [test desk](../../../coordination/README.md) runs both checks.

```sh
node research/melee/thrust/check.cjs
node research/melee/footwork/check.cjs
```

Open `local/melee/footwork/index.html` directly. The page is silent and self-contained. It starts paused. Select **2nd step**, then **See heel lift**. Use **Feet** to see the soles, **3rd step** for the last cue and **−** or **+** beside the clock to step between stored poses. Drag the view to orbit. The graph marks the three walking cues and one rattle. **Impact** is a separate marker in the motion.

* The default compares the wider guard D and the new recovery E. Each view samples 404 times over two seconds. A diagram of the two authored motions works without the optional fitted model. It also takes over if WebGL 2 is unavailable.
* [Sound cues](../../../local/melee/footwork/index.html#events) compares the installed editions. [Recordings](../../../local/melee/footwork/index.html#samples) separates sample onsets from their possible triggers. The table still shows catalogue paths and counts without the optional local sound modules.
* With the matching [exhibition](../../showcase/README.md) and [guard viewer](../thrust/README.md), choose **Compare** for the dress study. Both figures use motion E. The lower graph continues to show D and E. **Reset** restores the movement comparison.
* With Playwright and Chrome available, run `node research/melee/footwork/check-browser.cjs --preview` to test the controls, 32 widths, diagram fallback, offline loading and the fitted comparison when present. Set `CHROME_PATH` to select an executable. Omit `--preview` to skip the local stills.

## What happens underfoot

The 41 poses are 50 ms apart. A return needs two samples at least 25 mm above that ankle’s starting height during the excursion, then two consecutive samples within the upper limit. The first low sample gives the return time. Only a single return within 75 ms either side of a cue can match it. Two candidates leave the foot ambiguous. These are movement estimates. Actual ground contact depends on the engine and terrain.

| Motion | 716 ms walk | 1,519 ms walk | 1,913 ms walk |
| --- | --- | --- | --- |
| Installed reference | Left 700 | Right 1,550 | Left 1,950 |
| A, first authored thrust | Left 700 | Left 1,500 | No return |
| D, wider guard | Left 700 | Left 1,500 | No return |
| E, rolling heel | Left 700 | Right 1,500 | Left 1,900 |

All times are in milliseconds at the default 6 mm limit. At 3 mm the reference ends before a second low sample confirms the last step. The three authored results hold at 3, 6 and 10 mm. In E the markers follow the estimated returns by 16, 19 and 13 ms. The 50 ms spacing limits the precision of those estimates.

E rolls the right heel up with the forefoot down. At 900 ms the right ankle is about 37 mm above entry. The lowest fitted heel points rise 53–63 mm. The forefoot reference moves less than 1 mm through the sweep. As the right heel settles, the hips and musket shift together. The left foot returns 400 ms later than in D. D and E share the opening poses through 550 ms and the last pose. Only the right leg changes through 1,050 ms. The checked upper body and weapon transforms agree at 716, 730 and 770 ms.

### A second measurement at the heel

For each of 16 line and eight grenadier leg sets, the check takes vertices with ankle or toe weight, at most 60 mm high in guard and behind the ankle along the foot axis. It follows the lowest heel point relative to its own entry height. This measurement uses fitted geometry independently of the ankle test.

| Return limit | 716 ms | 1,519 ms | 1,913 ms |
| --- | ---: | ---: | ---: |
| 3 mm | 20 / 24 | 20 / 24 | 20 / 24 |
| 6 mm | 20 / 24 | 20 / 24 | 24 / 24 |
| 10 mm | 24 / 24 | 20 / 24 | 24 / 24 |

All eight grenadier fittings agree. On four distant line models the lowest heel vertices also follow the shin. A stricter test can miss the step on those models. The test leaves the models alone.

The sweep checks 144 coat and musket combinations at 801 times, 2.5 ms apart. Minimum sampled clearance is 9.23 mm at the grenadier coat and at least the 15 mm search limit on the line coat. At stored poses the sampled legs and other clothing remain clear and both hands meet the stock. Between poses the grip checks reach 5.83 and 6.17 mm of drift. At the 730 ms marker the reference point misses the target by 10.8 mm. Fitting the plug, ring and socket blades gives 38.8, 56.7 and 127.8 mm. The [blade study](../thrust/README.md) explains the target and the uncertainty about which item is drawn.

## Why the rattle changed number

The clip has a motion marker at 730 ms. The separate 40-byte trigger file has four entries. The patch changes one byte at offset 20. The equipment sound keeps its name and time.

| Time | Marker | Base ID | Patch and private ID |
| --- | --- | ---: | ---: |
| 716 ms | `footstep_walk` | 22 | 22 |
| 770 ms | `equipment_rattle` | 31 | 29 |
| 1,519 ms | `footstep_walk` | 22 | 22 |
| 1,913 ms | `footstep_walk` | 22 | 22 |

The rattle comes 40 ms after the impact marker. It does not identify a hit. In A, D and E the musket pivot reaches its furthest stored position at 750 ms and has come back 5.08 mm at 770 ms. The installed reference still has about 109 mm to go at that time and reaches its maximum at 900 ms. A common rattle marker does not guarantee identical physical motion.

The [edition check](events.cjs) uses marker text available **at that edition**, comparing the full sequence of names and times before pooling IDs. It finds 2,638 distinct paths across the selected installation archives. Of 3,866 trigger files, 3,864 have matching text. Two base campaign files have only later text. Five sequences changed. Across 1,221 matching sequence pairs there are 1,374 rattle entries changing from 31 to 29 and 3,112 walk entries staying at 22. The old 29 identifies a heavy fall and the patched 31 identifies sword sheathing. Borrowing later labels can give the wrong interpretation.

The checker preserves the trigger bytes exactly. Encoding 0.770 seconds again puts the single-precision value one step below the stored value. The installed reference also has three variable channels beyond position and rotation. For that exact file hash the reader checks the stride, hierarchy and finite fields, and uses only position and normalized rotation for aggregate measurements. It leaves the private animation decoder strict and exports no installed animation.

### What the recordings can tell us

The [sound check](foley.cjs) reads catalogue metadata and optionally measures known project effects. Directly indexing the 3,579 compiled rows by trigger ID would lead to wildlife at rows 22, 29 and 31. The catalogue can confirm a file path without establishing when Empire uses it. The two flesh-contact rows share eight paths. The steel row has twelve recordings and a silent placeholder. Eight wood recordings complete the 28 bayonet paths.

With all three local modules, all 1,003 paths resolve after normalizing case and separators. The exhibition includes the 116 arms files, including all 28 bayonet effects. It contains none of the optional 832 footfall or 55 equipment files. The seven altered reply settings are separate. The check measures 262 boot walks on eleven surfaces, 45 movement sounds, ten hand grips and 28 bayonet effects. It neither plays nor modifies the recordings.

| Group | Recordings | Median onset at −20 dB | Median onset at −12 dB |
| --- | ---: | ---: | ---: |
| Boot walk | 262 | 15 ms | 20 ms |
| Equipment movement | 45 | 65 ms | 100 ms |
| Bayonet contact | 28 | 20 ms | 25 ms |

Each onset is the first 5 ms block reaching that level relative to the strongest block of the same file. The calculation sums channel power. The last walking cue leaves 87 ms in the animation. Of the 262 optional boot walks, 195 take longer than that to deliver 95% of their energy. This flags a possible tail to listen for if those sounds are used in a later test. These estimates establish neither perceived loudness nor where playback ends.

## How accurate is the grenadier?

**The exhibition gets the broad colours right.** Uppland’s 1770 record gives a blue coat with yellow breast facings, collar, cuffs and lining, and yellow breeches. The exhibition has a dark collar and narrow gold tabs. The right side of the [coat view](../../../local/melee/footwork/index.html?view=coat&dress=compare&ms=0) brings the collar and facings closer to the description. The model retains its cut, cap and shoulder trim. The precise 1775 grenadier issue remains uncertain.

[White wool](../../../local/melee/footwork/index.html?view=boots&ms=900&dress=compare&wool=1) follows a general enlisted pattern. The regimental entry leaves the stocking colour open. See [the museum and regimental sources](../../showcase/grenadiers/README.md) for the distinction between yellow breeches and stockings, and the evidence still missing for the cap plate.

Both figures use the original head and hands. The viewer restricts the coat study to the torso. A separate shader uses height and cloth colour on the connected leg surface to suggest wool below the knee straps. Both options are visual studies. Neither writes a texture or changes a playable uniform.

## Private trials

`check.cjs` writes `report.json`, the viewer and `Svea_Thrust_E_TEST.pack` under `local/melee/footwork/`. The ordinary Swedish line trials A, D and E differ only in the private high attack clip. They share all 475 controller slots and the patch triggers.

For an optional Uppland comparison, first build the matching exhibition and run both checks above. Then run the following commands in sequence.

```sh
node research/melee/thrust/uppland.cjs
node research/melee/footwork/uppland.cjs
```

The second command verifies the first builder’s D pack and writes E with a comparison receipt under `local/melee/footwork/uppland/`. Each complete alternative occupies about 56 MB. Both omit the exhibition’s shared motion override, keep 252 entries intact and change only the controller field of six musketeer and four grenadier rows. Both pike rows stay unchanged. Two archive readers verify the files. Only the private high attack differs between D and E. A current exhibition or ordinary line trial must never be layered over these alternatives.

The builders leave the launcher, queue, profile and selected exhibition alone. For a future isolated comparison, check the wider guard against the first take before comparing D and E. Keep the same grenadier wing and centre musketeers. Record the blade, rear heel, returning front foot, wrist and audible gear in a side view through the end of the recovery. If the high attack never appears, record the result as inconclusive. Change one pack per session after verified cleanup. Keep all generated material local.
