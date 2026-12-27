# Field tests • Displays, forts and infantry

All items are optional. Start with one change at a time. The game has not been launched for validation. Back up important saves and use a new campaign for campaign-level changes.

## Displays

Open [Display-and-forts.cmd](../Display-and-forts.cmd) from the extracted folder, with Empire closed. The menu uses Node.js 22 or newer. The menu previews edits and asks before applying them. Select **6** to restore the previous display settings before changing profiles.

| Option | What to try |
|---|---|
| 1 • Dual | 3200 × 1800 window on the primary screen. Open the regimental return (`Command.html`) on the portrait display to the left. Use keyboard panning. |
| 2 • Fullscreen | 3840 × 2160 for detail. Test text, tooltip size, click alignment and switching applications. |
| 3 • Smaller window | 2560 × 1440 if the large window clips or battles slow down. |
| 4 • Compact | 1920 × 1080 if Windows scaling makes the game see only about 2194 × 1234 logical pixels. |

The test PC reported 3840 × 2160 on the primary monitor and 2160 × 3840 on the left. The saved game configuration used 1920 × 1080 fullscreen, 8× antialiasing, ambient occlusion and the lowest unit scale. These trials turn off antialiasing, SSAO and depth of field. Windowed modes allow movement and disable edge panning. No monitor settings, GPU configuration, unit counts or thread settings change. Window coordinates are requests, and Empire may reinterpret them under DPI scaling. These are ordinary windows. Cursor capture, focus behavior and true borderless mode need separate checks.

Compare the same 60-second battle segment with the same camera, effects, weather and unit scale. Watch for tiny text, cursor mismatch, panning when crossing monitors, flashing or stutter. Try one larger font step in the DarthMod launcher if needed. Check diplomacy and unit cards for clipping. [Empire Modern UI](https://www.nexusmods.com/empiretotalwar/mods/29) advertises scaled UI and borderless support. It is an external candidate with unverified compatibility with this setup and is excluded from this kit.

## Forts

The test installation’s launcher log lists Forts on and loads `DME_Forts_OFF.pack`. The database comparison (`manifest.json`) finds a single changed pair among 124 slot rows. The pack replaces the normal settlement fortification slot with an empty string. The independent fort chain retains its fort slot. This can explain missing settlement defenses. It does not explain all stalls or routing failures inside a siege.

1. Prepare the same Early profile using [DarthMod manual start](https://www.moddb.com/mods/darthmod-empire/news/darthmod-empire-v801-platinum-patch-released). Leave the launcher open before starting Empire.
2. Select **5** in the menu. It checks the generated script for the DarthMod core and the forts pack, then offers to omit only that mod line. If the line is already absent, no edit is needed. The tool never creates an empty substitute list. The launcher can regenerate the list on later runs.
3. Start the game manually. Test whether a new campaign can build settlement fortifications under the usual economic and technology requirements. Check an already fortified settlement separately from a freestanding fort. A settlement without defenses will not gain walls automatically.
4. In an available assault, compare a single unit entering a wide breach, several units ordered through together, then a gate attack. Repeat at low and high unit scale. Note the route, time stuck and whether the AI completed its assault. A failure only in a crowded breach suggests congestion. A lone unit unable to traverse an open breach suggests a different navigation problem.
5. After closing Empire, use **7** to restore the previous list while it is still present. If the launcher already replaced or removed it, inspect the regenerated list before making more changes. Avoid restoring a stale list over a different campaign configuration.

Backups reside beside the original files in `%APPDATA%\The Creative Assembly\Empire\scripts` with suffixes `.svea-backup` and `.svea-applied`. The tool refuses to overwrite a conflicting change. Keep the backup when resolving conflicts. For a read-only preview run `node profiles.cjs preview dual` or `node profiles.cjs preview forts` from the project folder.

## Test packs

Use the [main activation guide](../README.md) with one filename below. Run a baseline first. These are mod packs, so copying them without activating their script entry is insufficient.

| Pack | Experiment | Boundaries |
|---|---|---|
| `Svea_OfficerMotion_TEST.pack` | Switches three regiments’ officers to DarthMod’s existing spontoon animation and equipment set. Compare parade, marching, volleys, melee, turning and routing. | Alternative to Svea_Regiments. Use one or the other. No newly authored motion clips, extra men or NCO ranks. |
| `CommandShock_TEST.pack` | Slightly increases global morale penalties for general death, multiple exposed flanks and sustained casualties at two thresholds. Compare time to rout and rally against the same opponent. | Applies to both sides. The trigger is aggregate pressure. It cannot see the death of a particular regimental officer. Roll back if entire lines collapse too readily. |
| `LineVolley_AllNations_TEST.pack` | Adds the existing mass-fire link for 124 eligible records, including 118 flintlock and six matchlock units. See coverage (`Volley-units.csv`). | Alternative to Svea_Volley_TEST. Test by itself. Nationality is unrestricted, but guns, drill sets and unit classes limit coverage. Activation can interfere with rank fire or be ignored. |

Run the [five firing cases](../README.md) for Sweden and a second army before wider use. DarthMod maps the volley unlock to disable, sets the mass-fire reload modifier to 140 and links mass fire to superseding basic volley fire. That combination makes this a diagnostic experiment. Compare shots in the first minute and regular fire at infantry as well as the cavalry response.

## Command breakdown

The report (`Command.html`) accepts manual counts. Keep unobserved fields blank, especially NCO and wound status. An animation alone does not establish a soldier’s fate. Figures are entered observations, separate from the game. Save each return and export CSV for portability. Browser file storage may vary across machines or paths.

The inspected land rows have officer, musician and standard-bearer references. The inspected personality tables and Lua files did not establish an individual rank casualty feed, an NCO succession model or a general-purpose replacement for campaign battle AI. Reported behavior is recorded separately from the personnel counts. A future implementation would need reliable role identifiers, injury events, command transfer and an engine-supported way to change unit orders. [Memorable generals](../BACKLOG.md) are deferred.

## Validation

Run `node build.cjs` and `node check.cjs` in the root. The first command rebuilds the data-only packs and reports. The second checks pack hashes, indices and row counts, then exercises profile changes, conflicting edits and restoration on temporary fixtures. Neither command activates gameplay changes.
