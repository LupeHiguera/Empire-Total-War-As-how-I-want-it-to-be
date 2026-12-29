# Österbottens from reload to ready

[Choose a comparison](../../local/coordination/movement.html) · [See four lines together](../../local/coordination/movement.html#g1) · [Inspect the ready poses](../../local/coordination/movement.html#guard) · [Measure an existing clip](track/index.html)

**Try M01 Control against M02 Steady first, after checking the original.** As a soldier raises his musket, follow his left hand and right boot. The largest calculated hand gap drops by about 21% at this join. The boot can move farther. Those are measurements of possible poses before any blending. We still need a battle to find out whether the change looks good.

## Build without playing

Use Node.js 22 or newer, the project database reader, the supported Empire and DarthMod installation and the [same inputs as the transition audit](../animation/TRANSITIONS.md). Run these commands from the project root.

```powershell
node research/movement/check.cjs
node research/movement/report.cjs
```

The check builds the comparison, runs disposable tests, reads the local result back and writes the page. The second command refreshes an existing page from its verified kit. The [shared desk](../../coordination/README.md) runs the check as part of `node coordination/empire.cjs check`. All three commands leave Empire closed and the profile alone.

Keep the resulting `local/coordination/movement/` directory and HTML report local. The [preset reader](../paired/presets.cjs) looks for a matching original Late, Dry, Grassy Flatlands I setup. It reads the approved settings prefix only for generation. It skips our temporary setups. The comparison also works without that prefix. In that case choose the units by hand. The two approved item lists cover the pack alone or the same pack plus 16 temporary setups.

## The shortest useful session

1. Start with the unmodified DarthMod baseline in a separate attended session. Check the original Österbottens march, turn, discharge and reload. Exit and verify restoration.
2. When the player is ready and a movement request is pending, the lead can run `node coordination/empire.cjs start movement cards`. This launches Empire through the display wrapper. Use only single-player custom land battles. There is no automatic battle driver.
3. Load **Svea_M00_Source** and **Svea_M01_Control** in separate fresh battles. Keep the same route, camera, orders, formation and speed. Check the officer, flag, drummer, weapons and two volleys. Stop on missing equipment, missing actors or broken poses. A visual match alone cannot establish whether the engine accepted a private alias.
4. For a quick look, load **Svea_G1_Ready**. Place the four lines left to right as shown below. Order a halt, aim and turn. If the transition looks promising, compare **M01** with **M02** in separate fresh battles. There is no need to play every setup.
5. If replay saving is available, save one new recording under a fresh name per selected lineup. Keep the original recordings. Capture the game window alone for visual checks. Exit normally. The request stays pending until the lead records the result.

Use Late, Dry, Grassy Flatlands I, Sweden versus Bavarian line infantry. Keep each line at 300 in three ranks, with equal experience and limited ammunition. The presets supply the roster and battle settings. They do not arrange the units, issue orders or guarantee the AI’s route.

### Four optional group previews

| Setup | Swedish order from left to right | What to look for |
|---|---|---|
| Svea_G1_Ready | M00, M01, M02, M03 | Left hand as the barrel rises, boots at the halt, stock angle entering a 90° turn |
| Svea_G2_Move | M01, M04, M05 | Differences in marching stride, transition into a run and first contact |
| Svea_G3_Fire | M01, M06, M07 | Shoulder at discharge, then hands at the start of a standing reload |
| Svea_G4_Kneel | M08, M09, M10, M11 | Where the ramrod begins and ends, only if the soldiers actually kneel |

The opposing army has the same number of Bavarian cards. Each unit retains its own target, collision and morale. The replay reader labels these group previews separately. It never uses them to award a matched comparison.

### Individual setups

Use a single Swedish card against one Bavarian line. Each pair below isolates one change. Prices help identify units because they share the original art. The first price uses the same column observed in the [earlier firing setup](../paired/README.md). The second is the alternate database cost. Verify the displayed name and funds in the lobby.

| Setup | Prices | Reference | Single change to watch |
|---|---:|---|---|
| Svea_M00_Source | 690 / 650 | Clean DarthMod | Original card with this pack present |
| Svea_M01_Control | 681 / 641 | M00 | Private table with the same motion commands |
| Svea_M02_Steady | 682 / 642 | M01 | High guard 1 replaces high guard 3 |
| Svea_M03_High | 683 / 643 | M02 | Primary high guard replaces vertical guard |
| Svea_M04_Charge | 684 / 644 | M01 | Five charge blend settings go from 0.25 to 0.50 |
| Svea_M05_March | 685 / 645 | M01 | First three trained walking slots each gain three alternatives |
| Svea_M06_Shot | 686 / 646 | M01 | Standing and kneeling shot blend goes from 0.50 to 0 |
| Svea_M07_Load | 687 / 647 | M01 | Two standing reload preparations go from 0.65 to 0.25 blend |
| Svea_M08_Short | 688 / 648 | M10 | Only the 0.40 s kneeling ramrod stroke |
| Svea_M09_Return | 689 / 649 | M08 | With that stroke, return goes from 3.20 to 1.50 s |
| Svea_M10_Long | 671 / 631 | M08 | Only the 1.10 s kneeling ramrod stroke |
| Svea_M11_Prep | 672 / 632 | M10 | With that stroke, preparation goes from 5.50 to 14.50 s |

Use the [kneeling study](../company/README.md) to inspect the two ramrod joins. If the line reloads standing, use M01 and M07. A shorter clip can repeat. A change to a blend field or nominal motion length cannot establish a faster combat reload.

## Why these guards

The study reads six installed 2.70 s ready loops, each with 55 sampled poses at 20 Hz. All three cards keep three distinct choices and a 0.25 blend. M02 and M03 each replace a single filename relative to their reference across 475 commands. M01 keeps vertical guard, high guard 3 and high guard 4. M02 keeps the vertical guard. M03 removes the vertical choice.

For five incoming actions we compare the last pose to the first ready pose. For 17 outgoing actions we compare every ready pose to the start of the next action. Two advances count separately. That gives 5,640 comparisons in each coordinate frame. The first uses positions as stored. The second subtracts each pose’s horizontal hip position, keeping height and orientation. Neither assumes a particular engine blend, root movement or chance of selecting a pose.

| Largest gap | M01 | M02 | M03 |
|---|---:|---:|---:|
| Hand going into aim, hips aligned | 0.40070 | 0.31534 | 0.22793 |
| Hand going into aim, as stored | 0.40335 | 0.32236 | 0.24965 |
| Foot going into aim, hips aligned | 0.07914 | 0.08463 | 0.08463 |
| Musket going into aim | 61.70° | 49.95° | 22.38° |
| Musket entering a 90° left turn | 40.49° | 40.49° | 49.54° |

Of 20 possible three-pose sets, only M02 reduces the largest hand distance at 17 or more joins without increasing it or the largest weapon rotation anywhere, in both coordinate frames. Five hand gaps stay the same. With the hips aligned, all 22 worst foot distances increase by up to 0.00676 clip units. As stored, five increase by up to 0.01026, five decrease and twelve stay equal. M03 adds up to 9.05° on four turns and the second advance relative to M02. Check the hands and boots separately.

The body measurement uses the root mean square over 22 joint distances. Hands and feet each use the worse of the two sides. Weapon position uses the attachment and rotation uses the shortest quaternion angle. Distances are in clip units. The page names the first pose and sample attaining each rounded maximum. For example, the left hand’s aligned maximum entering aim is at 1.10 s on M01 and M02, while the right boot’s is at 1.90 and 1.95 s respectively. Those times locate poses in the loop. They cannot predict the moment an order takes effect.

## Inspect a recording

Open [Did the boot slide?](track/index.html) directly in a local browser. Its default drawing simulates 12 and 3 pixels of travel with a shared camera shift. It has no bearing on the game result.

1. Load a short seekable MP4 or WebM into clip A. Set the start before placing points. Pick a part of the action where the boot should stay planted. Choose a 250–1,500 ms interval ending before the heel lifts.
2. Mark a buckle or visible seam and two distinct, stationary ground details near the same depth. Use the arrows to nudge the selected point in source pixels. Avoid smoke, nearby shadows and moving legs. Choose the smallest patch that uniquely identifies each detail.
3. Measure. Inspect the three paths with the sample slider. Compare **Before largest step** and **Largest step**. A sliding boot and a single snap can reach the same peak but have different steps. For a hand, ordinary movement can also be large.
4. Repeat for clip B with matching camera, action, speed, resolution, interval and patch size. Confirm both sets of crops before accepting the differences. The optional JSON export contains measurements and review status. It omits media, filenames, absolute positions and paths.

The tracker searches at integer pixels in small native-resolution crops. It uses normalized grayscale correlation, a minimum contrast of 7 and a search radius six pixels beyond the template radius. It rejects a match below 0.86, a competitor within 0.06 outside the peak neighborhood, a match on the search boundary, a reverse error above one pixel or similarity below 0.78 against the original. It rejects ground disagreement over 1.5 pixels. The corrected displacement subtracts the mean shift of the two references. Zoom, rotation, perspective and false matches can still bias the result. Browser seeks request 50 ms intervals and can repeat or skip decoded frames. Do not infer animation speed, a firing event or physical distance from these numbers.

## What is verified

The builder creates one 28-entry private pack. It adds eleven units, eleven land rows, faction and grouping permissions, abilities, labels and private table and fragment references. The land fields other than the key and animation alias are byte-identical to the original. The original unit, shared fragments, campaign recruitment and art are untouched. Can Skirmish stays off. No portrait, audio, model or motion binaries are included.

The [pack comparison](../../local/responsiveness/conflicts.json) distinguishes direct file or row collisions from changes to our baseline. In the current set, 19 other experiments can write the original Österbottens land row, plus two more when the private casualty pair is present. This matters for both M00 here and the A card of the firing comparison. Even a control can supply a full replacement row. The report counts these relationships separately for each kit. It cannot infer the active pack priority or clear the combination of two tests.

The attended launcher uses a fixed item list and hashes, a shared reservation and the display receipt. Keep all standalone motion packs, entity, firing, command, casualty, uniform and sound experiments out. If interrupted, follow [display recovery](../../coordination/README.md#when-a-session-is-interrupted) in the owning checkout after Empire and DME exit. Do not remove unfamiliar files or launch again over an unresolved receipt.

The desk associates at most 16 fresh distinct recordings with one clean session. The folder limit is 48 replay files and 32 MiB combined, with at most 16 MiB per file. Earlier recordings must remain unchanged. Repeated, unreadable or unexpected lineups withhold the automatic comparison. To inspect two selected replay files separately, run `node research/movement/compare.cjs first.empire_replay second.empire_replay` with their actual paths. The comparison checks both seats, map, terrain, unit order, strength, rank assignments, flags and selected other settings. It substitutes the original Swedish key in memory only after identifying the private card. Order and time control counts are separate warnings. Verify the period, weather, formation, route, actual pose and discharge by observation.

For the pure tracking tests run `node research/movement/track/check.cjs`. With Playwright and Chromium available, run `node research/movement/check-browser.cjs` after the full desk check. The browser test uses local pages and silent recordings made from the illustration in memory. Add `--preview` for local screenshots.
