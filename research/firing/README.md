# Can Swedish infantry keep firing at cavalry?

This is a research folder inside the existing Empire project. It runs separately from the main build. **File checks passed. No battle results yet.** These are mutually exclusive diagnostic packs, separate from the playable Swedish add-ons.

## What changed our approach

The [Tournament of Shadows description](https://www.moddb.com/mods/tournament-of-shadows) reports a Minutemen-inspired volley that depends on angle, terrain and visibility. That gave us a comparison to inspect. It does not document a guaranteed cavalry fix.

Our local table audit (`evidence.json`) compares ordinary Swedish Line Infantry and American Minutemen in stock Patch 5 and DarthMod. Both use the same flintlock projectile. Within each source their file and rank spacing match. The following differences persist across both sources.

| Unit | Drill set | Can skirmish |
|---|---|---|
| Ordinary Swedish line | Infantry line | No |
| Minutemen | Infantry light | Yes |

DarthMod has **zero** direct unit assignments to `mass_fire` in its core pack, and the two classes above have no such assignment there. Its volley research mapping specifies “disable”. So adding an ability named mass_fire, as in our earlier trial, is an independent hypothesis. It does not reproduce the Minutemen setup. The unit class, equipment, skill, animation and other fields could also matter. Keep them unchanged while testing these two factors. There are 41 DarthMod land rows combining the Swedish unit’s musket animation with light drill and skirmish eligibility.

## Can a script tell rank two to shoot?

Empire’s own event list and advice scripts include unit attack, wall attack and rout events. A notification is insufficient for commanding an individual rank. The [WALI Lua interface](https://github.com/szmania/WALI_2/blob/master/WALI.lua) and [Battle Chronicler](https://github.com/szmania/WALI_2/blob/master/mach_battle_chronicler.lua) were read as text. They show campaign state and battle-history functionality. I found no exposed rank-fire command in those files. Other interfaces may exist. No third-party executable was run.

## In-game experiment

Use the same profile, map, unit scale, difficulty, research era, veteran level, weather, distance, angle and fire-at-will setting. Start with a fresh custom battle, using **ordinary** Swedish Line Infantry, key `euro_line_infantry_sweden`. The Poltava unit and garrison have separate keys. Disable both previous volley packs, other experimental overrides and any conflicting unit edits.

Follow the [manual launch and rollback steps](../../README.md#reversible-first-launch) with one lab pack at a time. For example, use `mod FireLab_B.pack;` for B. Keep the full DarthMod profile. Restart the game between variants. Never use the check pack in a campaign.

1. Compare unmodified DarthMod to **FireLab_Check** on the unit card. It changes only base morale, 7 to 17. Confirm the change under otherwise identical conditions. If the card conceals the value or it stays unchanged, load priority is unverified. A failed visibility check is not evidence that the engine forbids a drill.
2. Remove the check pack. Verify morale returns to baseline. Run A, B, C and D separately. All use the same internal path. Never stack them.
3. Use a fresh three-rank line on flat ground, fully formed and loaded. Disable automatic skirmishing wherever possible. If the unit withdraws or changes formation, record that as a side effect. Avoid comparing moving and stationary lines.
4. For each variant observe stationary infantry, stationary cavalry, then charging cavalry. A human-controlled opponent gives the best repeatability. If an AI opponent fails to provide a case, leave it unmeasured. Record each rank’s first visible discharge, not just casualties. Use a side view and keep uncertain observations blank. [Trials.csv](Trials.csv) provides three repeats per case.

| Pack | Drill | Can skirmish | Comparison |
|---|---|---|---|
| A | Line | No | Same row as original DarthMod |
| B | Light | No | B vs A isolates drill set |
| C | Line | Yes | C vs A isolates skirmish eligibility |
| D | Light | Yes | Compare with B and C for interaction |

If only stationary infantry receive rear-rank fire, investigate mounted-target handling. If stationary cavalry also receive it, measure time to contact and alignment. If a variant helps, repeat against ordinary infantry, check for excess firing through friendly ranks and verify square, reload and melee transitions. Compare against square on a separate run. If no variant helps, don't roll out a global change.

## Reproduce

From the project root run `node research/firing/lab.cjs`. Requires Node and the matching local data folder. A different data path can be supplied as the first argument. The script reads Patch 5 and the hash-checked DarthMod core. It builds only the five lab packs and evidence file in this folder. It verifies one unit row per pack, the exact changed fields, and byte identity of A's row to the original. It never modifies the game, calls WALI or overwrites the trial log.
