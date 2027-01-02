# Two Österbottens cards in one launch

[Open the local scorecard](../../local/coordination/paired.html) after running `node research/paired/check.cjs` from the project root. The check builds a private diagnostic, tests recovery with disposable files and writes the offline page. It does not open Empire. The menu, custom presets and gameplay still need a live check.

The purpose is to test whether the previous three-rank opening against cavalry costs us normal rank fire against infantry. This version keeps the normal regiment and adds one alternative to the same session. Pick **one** Swedish card per battle. Use fresh battles so two firing lines cannot influence each other's targets.

| Swedish card | Key | Loaded setup cost | Can Skirmish |
|---|---|---:|---|
| A · Existing Österbottens | Osterbottens | 690 | Off |
| B · Österbottens B | svea_ost_b01 | 691 | On |

The loaded Late infantry setup showed 9,309 of 10,000 funds remaining for B. That matches the first cost in the unit row. Look for 9,310 for A under the same conditions. The second cost pair is 650 and 651. Check the portrait or name as well if selecting units manually.

The price difference helps identify B even if a custom label is blank. The existing officer, standard, drummer, model, portraits, equipment, rank-fire and square links stay in place. The combat row is identical after the key except for one byte, field 53. Separate faction and military group permissions match the original. The new card has no campaign building, government or technology entries of its own. The original has conflicting government permissions. Copying those into a custom battle diagnostic would introduce an unrelated variable. No original record, artwork, language archive or AI script is replaced.

**This is a choice at army setup.** A cavalry target can still cause a volley. The flag broadens which men that volley can consider. It cannot promise simultaneous discharge, disable automatic withdrawal or force sequential rank fire at cavalry. Replays show the starting assignment. Record actual shots independently.

## Live use by the lead

Only for an attended single-player custom battle with a pending firing request and no other active session. The following command starts Empire. Avoid campaigns, multiplayer, other trial packs and old replays.

```powershell
node coordination/empire.cjs start firing paired
```

The shared launcher uses the existing borderless wrapper, verified DarthMod list, unit scale 3 and limited ammunition. It launches without the observer. Use one pair per comparison. The other setups are optional.

| Load first | Load next | Human army | Opponent |
|---|---|---|---|
| Svea_1A_Line | Svea_1B_Line | Sweden, 300 | Bavarian line, 300, Late cost 810 |
| Svea_2A_Horse | Svea_2B_Horse | Sweden, 300 | Russian Regiment of Horse, 120 |
| Svea_3A_Riders | Svea_3B_Riders | Russian Regiment of Horse, 120 | Sweden, 300 |

1. Choose Play Battle → Land. Look for **Load** and check the name, armies, costs, weather and period on screen. If a preset is absent, select the units manually. If B is missing, changes the original, loses equipment or cannot load, stop and report the failure. The older two-launch comparison is still available.
2. Use Late, Grassy Flatlands I, Dry, the same difficulty, no extra experience, open ground and three settled ranks. Keep fire at will on and melee off. Turn skirmishing off if offered. Do not issue an attack or movement order during the stationary comparison.
3. Start with 1A and 1B. Check two cycles from the side, including the order of discharges, kneeling and unwanted movement. If both are stable, compare 2A and 2B. For 3A and 3B, halt inside range in both battles or charge from outside range in both. Keep the other approach in a separate session. The game can move the AI line.
4. Save one **new** recording per lineup if available. Return to army setup between battles. A restart can retain the same roster. Never overwrite a recording or temporary setup. Exit Empire normally and leave the terminal open for cleanup. Refresh the scorecard to read the saved setup result.
5. For formation timing, repeat a matched pair in a different session with a short identical move. Compare first aim to the last man reaching position. A man who looks out of place can still be ready internally.

The scorecard is manual. Start unknown, mark a rank only when visible and use **Front only** or **All three** only if the entire formation was observable. Use **No time before contact** for an interrupted second cycle. Mark withdrawal separately. Notes persist in the browser when local storage is available. Export before resetting. The [clip tool](../contact/index.html) can help resolve timing. Smoke, posture and sampling in the same video frame cannot establish perfect synchronization.

If the saved setup report changes, the scorecard keeps earlier marks visible and pauses edits for each marked pair. Notes from older scorecards without a report date get the same reminder. Choose **Keep working on these notes** to resume, or export the marks and confirm **Reset this pair** for a new comparison. The other pairs keep their own notes. In the export, `needsReview` follows the order of `pairs`. A report date never assigns a replay or battle to a manual observation.

## Does card B start skirmishing?

The prediction for a settled Swedish line is that B can involve more shooters while skirmishing stays off. **Watch for retreat independently.** A missing button leaves the order unknown. Record “Visible and off” only if you can check the order. An active order, a turn or a withdrawal makes the stationary comparison unreliable.

| Path checked in the supported build | Effect on a line regiment |
|---|---|
| Volley selection | Can Skirmish in land field 53 broadens the shooter list. Each soldier can still fail other checks. |
| Mode reset | The path that starts with skirmishing on requires horse artillery and additional conditions. Infantry starts this reset with the order off. |
| Automatic order | The class check accepts irregular, light and skirmisher infantry. It skips line infantry even when the flag is enabled. |
| Orders from the HUD and scenario controller | The two inputs request a change to the active order. The setter can decline and does not write the volley flag. The skirmish interrupt checks the active order. |

All twelve national candidates use the line class and line drill. Of 184 flagged land records in this installation, 115 meet the automatic class filter before further checks. Three flagged records have line drill and a different class. Two have line class and light drill. Filtering by drill alone would conflate these cases.

The HUD script maps the skirmish action to `Current_Selection_Enable_Skirmish`. The generic button slots do not establish that Empire will display a button for B. Likewise, the scenario binding does not establish that custom or campaign battles expose a controller. These checks cannot rule out routing, AI orders or other movement paths. They do not establish a live rank-fire switch.

Run the first check with the local game data. The second reads the fingerprinted Empire executable with Python 3 and Capstone 5. It accepts the executable path as an optional argument. Neither starts Empire.

```powershell
node research/paired/skirmish.cjs
python -B research/firing/engine/skirmish.py
```

## What gets checked

The launcher accepts only a pinned pack and either six known disposable setups or none. A supported Dry header in an existing classic preset supplies the map settings. The builder checks its digest, takes only the settings before either player, supplies neutral seat labels and writes one unit per army. The two setups of each pair differ only by a twelve-character unit ID. Without that exact header the manual selection path still works. All build products stay in the ignored local folder.

The launcher reserves the shared profile. It refuses conflicting packs, setup names or an active mod list. The display receipt tracks file identities and hashes. Changed or replaced files require review. Original setups, campaign saves and replay files are never rewritten by the helper. If interrupted, first check `node coordination/empire.cjs status`. Once both programs are closed and the lock is free, use `node display/play.cjs restore` for this mode. Do not use a FireLab restore command for a display receipt.

The fresh replay check allows one to six new supported recordings in a clean session. It identifies the six exact rosters by faction, seat, terrain, map and key. It requires the expected strengths, both Swedish rank assignments, the flag off then on, a consistent opponent and a matching Bavarian drill. It normalizes only the trial card key and applies the [standard measured-field comparison](../replays/README.md). Duplicate, ambiguous or unrelated recordings invalidate the batch. Missing partners stay incomplete. Weather, period, orders, facing, approach and firing sequence must be checked separately. Setup matches do not identify the drill at discharge.

**Check the recorded requests too.** After exit the scorecard lists supported requests for each card. A difference in recorded orders or clock counts gets a separate warning even when the two starting rosters match. Look for an attack, a move, a change to Fire at Will or a Skirmish request. The two phase markers describe file order. Check the video before treating a move between them as movement under fire. The [reader guide](../replays/README.md#which-orders-were-recorded) explains coverage and unknowns. A match, a missing command or an unavailable queue never sets a manual mark.

For independent review, pass one file per planned lineup, in either order. This reads existing files only.

```powershell
node research/paired/compare.cjs A.empire_replay B.empire_replay
node research/paired/check.cjs
node research/paired/check-browser.cjs --preview
```

The optional browser check uses an existing Playwright and Chrome installation. The session rehearsal simulates Windows, the game, clock delays and Steam in a disposable tree. It exercises the real launcher code without starting programs or touching the Windows registry.
