# Österbottens movement trials

For a single attended launch with separate unit cards, use the [movement comparison](../movement/README.md). It checks these same nine command lists and adds two guard variants without overriding Österbottens. Keep every standalone pack below out of a card session.

Use `node research/animation/check-transition.cjs` to build and read back nine independent local PFH0 mod packs. The command accepts an optional Empire data directory as its first argument. It uses Node.js 22 or newer, the project database reader and the same locally installed core as the [animation audit](README.md). No game launch or profile change occurs.

The local output directory is `local/animation/line-transitions/`. Its manifest lists the scanned packs, private paths, SHA-256 hashes and action counts. Keep these outputs local because they include configuration derived from the installed game. The builder never exports animation clips, audio, meshes or images.

## One regiment, nine alternatives

Every test redirects the animation table field of the `Osterbottens` land row to `svea_ost_motion`. This covers every instance using that key. It leaves the shared `man_musket` definition, global musket fragment and other unit rows untouched. The private table links to the existing common, death and climbing fragments and to a private musket configuration. Every motion reference must resolve to a clip in the scanned installation.

| Pack suffix | Charge blend | Trained walk references in slots 1, 2, 3 | Purpose |
|---|---:|---|---|
| Control | 0.25 | 2, 2, 2 | Validate the private table using unaltered DarthMod commands |
| Charge | 0.50 | 2, 2, 2 | Restore the stock blend on the five charge references |
| Walk | 0.25 | 5, 5, 5 | Add the nine unused stock alternatives to the three trained walking slots |
| FireBlend | 0.25 | 2, 2, 2 | Reset only the standing and kneeling shot blends from 0.50 to the stock value of 0 |
| ReloadBlend | 0.25 | 2, 2, 2 | Reset only the two standing reload preparation blends from 0.65 to the stock value of 0.25 |
| KneelLong | 0.25 | 2, 2, 2 | Leave only the 1.10 s ramrod command, with its original equipment setting |
| KneelShort | 0.25 | 2, 2, 2 | Leave only the 0.40 s ramrod command, with its original equipment setting |
| MatchedLong | 0.25 | 2, 2, 2 | Use KneelLong with the installed 14.50 s preparation in place of the 5.50 s preparation |
| MatchedShort | 0.25 | 2, 2, 2 | Use KneelShort with the 1.50 s return in place of the 3.20 s return |

The full naming pattern is `Svea_OsterMotion_<suffix>_TEST.pack`. The builder reads each pack back, checks its three internal paths, compares all decoded land fields and command sequences, and rejects changes outside the trial. It checks for private key and path conflicts in the specified stock and DarthMod set. Other unlisted mods and runtime precedence remain outside this check.

## Live validation is pending

1. Reserve an isolated single-player custom battle through the lead test queue. Use **one pack at a time**. Every trial defines the same private names and overrides the same row. Keep other Österbottens overrides, firing experiments and alternate charge-distance tests out of the comparison.
2. Start with unmodified DarthMod and the Control on separate launches. Match the map, formation width, unit size, drill, camera, speed, enemy and route. Stop on missing actors, broken poses, missing weapons or unexpected movement. Visual similarity alone cannot prove the alias loaded. Treat null results as inconclusive until the private table is independently confirmed.
3. Compare Charge with Control. Mark the order, first movement, charge pose, first contact and first paired attack. Review several fresh formations. The configured blend is separate from the order gate, movement speed, charge distance and damage timing.
4. Compare Walk with Control on the same flat route. Follow several adjacent soldiers, first at a march and then after a halt and a 90° turn. Compare repeated poses, foot sliding and time to resume movement. Some speed bands may never select these three walk slots.
5. Compare FireBlend and ReloadBlend separately with Control. Mark the last turn, the first levelled weapon, discharge, loss of aim, ramrod and next ready position. Keep the number of eligible ranks constant. A sharper transition can also produce a visible snap.
6. Compare KneelLong and KneelShort on a formation that actually kneels. Track the ramrod, number of cycles, return to ready and next discharge. The [sound and motion study](CUES.md) shows where to listen. A shorter ram motion may simply repeat more often.
7. Compare KneelShort with MatchedShort first, then KneelLong with MatchedLong. The [endpoint study](../company/README.md) explains which boundary to inspect and how the motion lengths change.
8. Record the result with the manifest hash. Confirm normal profile restoration before any next trial.

The offline checks establish configuration scope only. The engine’s handling of new animation table aliases, the selected clips, actual timing and perceived quality still require battle evidence.
