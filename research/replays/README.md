# What drill was assigned to each army?

The game can save a regiment with **rank fire** and still select a **volley** against cavalry. These tools read each unit's starting assignment, including the AI's, and the separate **Can Skirmish** flag. A video or live observation still has to establish which ranks discharged, whether they knelt, whether they withdrew and how the next cycle went.

## Read the local report

Run these from the project root with Node 22 or newer.

```powershell
node research/replays/check.cjs
node research/replays/catalog.cjs
```

The first command uses synthetic data. The second uses the local Windows profile and the same installed DarthMod core and Patch 5 as the main build. Give it the game data directory as an optional first argument for a custom location. The [shared checks](../../coordination/README.md) also refresh the [saved setups](../../local/coordination/replays.html) and [machine-readable results](../../local/coordination/replays.json).

The report groups recordings by map, player seats, factions and ordered unit keys. Under each group, identical measured settings count once. The troop number is unit count × starting strength. It is possible for two distinct settings to look alike in the table since the comparison checks additional numeric fields. The two armies may use different drills.

An assigned drill, a saved flag and a saved army list answer different questions.

- **Assigned drill** comes from the first unsigned integer in the unit's capabilities record. Its six values select volley, mass fire, three platoon variants or rank fire. Every supported unit has this field, even a gun or a mounted unit. A value of zero by itself tells us nothing about that unit's weapons.
- **Can Skirmish** is field 27 of the saved land stats, matching field 53 of the land table. Both indices start at zero. This setting can affect who is considered during a volley. It does not establish that a skirmish order was given.
- **Preset hint** comes from a separate preferences file. The same list can be reused, left over from an earlier session or saved under a different period. Matching the map and ordered roster never assigns a date or period to a replay.

## Compare an experiment

1. Use two fresh, separate custom battles in Late. Keep the same map, weather, difficulty, deployment, formations, opponent, experience and orders. Use one Österbottens regiment. Record once with the normal profile and again with just its flag change. Keep experimental animations and movement settings out of this comparison.
2. Save a distinct replay for each battle if Empire offers it. Do not overwrite the control. A previous recording includes its own settings, so loading it under a different pack cannot substitute for a fresh trial.
3. Refresh the local report. It checks every supported pair with one Österbottens entry per side of the comparison and opposite flag values. Control means off and trial means on. Their order in the list does not establish chronology. Confirm rank fire was assigned in both. Look at the opponent's assignment separately.
4. Compare the first and second cycles on video. Record any movement away from the enemy independently. For a timing test, changing the infantry opponent to cavalry is a new comparison.

To check a specific pair, including other national regiments, use two local file paths and an optional case-sensitive unit key. This command does not require a game installation.

```powershell
node research/replays/compare.cjs control.empire_replay trial.empire_replay Osterbottens
```

Exit 0 means the target’s flag changed from off to on with the same map, terrain identifier, human and AI seats, factions, ordered unit IDs, strengths, all other saved land stats, numeric unit settings and capability lists. It does not require a particular drill, so check `drillBefore` and `drillAfter` in the result. Exit 2 means a mismatch, missing or duplicated target, reversed comparison or unchanged flag. Exit 1 means a file or invocation could not be read safely. Commander details, names, environment options, random seeds, player commands and actual battlefield events are outside this check. Ordered capability lists compare byte for byte. Even a reordered list requires review.

## Format and limitations

The reader supports the observed ABCE v1 battle replay layout with a preset terrain, two alliances, one human, one AI, one land army per alliance and no ships or reinforcements. Setup and results must agree on factions, unit counts and initial strengths. The parser requires version 2 of the land statistics and version 1 of unit capabilities. It follows record boundaries, checks primitive types and skips command payloads. It accepts classic 1v1 army preferences in Early or Late. Other layouts are unscored.

The inventory reads up to 48 replay files of up to 16 MiB each within a 32 MiB total and up to 64 preset files of at most 64 KiB each. It checks the newest files first. A changing, unreadable or malformed input is unscored. Supported files with new settings may differ from the core intentionally. The matching boolean indices are a cross-check against the current installation and can disappear when a mod deliberately changes a flag. A single-state sample cannot distinguish the indices.

The optional schema check needs Python and Capstone 5. It reads a known local Empire build and verifies the stat types in both serialization paths, the adjacent land flags and the capabilities field that the unit constructor copies into the configured drill. The drill name lookup and reverse lookup must agree. A different build fails closed.

```powershell
python research/replays/verify_schema.py
```

No command here launches the game, edits a replay, stages a pack or writes to an Empire profile. The inventory keeps the measurements under the ignored `local/coordination` folder. Player names, battle titles, file names, commands and original files remain outside the inventory. Keep the folder and recordings private.
