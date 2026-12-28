# Svea • Sweden in Empire, 1700–1721

Experimental add-ons for Empire: Total War with DarthMod Empire Platinum. The project builds packs locally. Pack structure and table contents have been checked. Load priority, visuals and gameplay still need in-game verification.

[Regimental models](models/README.md) · [Firing research](research/firing/README.md) · [Displays, forts and field tests](Field/Guide.md) · [Backlog](BACKLOG.md)

## Testing across projects

[Shared test queue](coordination/README.md) · [Infantry response trials](research/responsiveness/README.md) · [Drill decisions](research/doctrine/README.md) · [Animation study](research/animation/README.md)

Use **Empire-Tests.cmd** on Windows for an offline check and a local report. The queue keeps models, ships, sound and battle experiments separate. Adding a request never starts the game.

## Build from source

Use Node.js 22 or newer on Windows with a local copy of Empire and the matching DarthMod installation. The builders check the core pack hash and expect the active DarthMod packs in the game's data directory. No npm dependencies are required.

```powershell
node build.cjs
node check.cjs
node research/firing/lab.cjs
```

If Steam uses a different library, pass the full path to the game's `data` directory as a quoted argument to both builders. The firing lab is optional. These commands generate or check local files without installing anything. Packs, reports, manifests and extracted game data are excluded from Git. All output paths below refer to files created after building.

**Start with the muster roll (`Roster.html`)** in a browser. It opens on the 43 records with explicit positive Swedish links in Patch 5 or DarthMod. Reset shows all 924 records. Shared units, restrictions, garrisons and regional variants make this a database browser rather than a definitive list of recruitable units. It shows the original values, even after building the add-ons.

Read [the Swedish field guide](Sweden/Field-guide.md) for uniforms, tactics and campaign design. `Research.md` lists 49 army, artillery and naval technologies and their recorded effects. [sweden.json](sweden.json) is the editable design.

## Choose one experiment

| File | Change | First check in game |
|---|---|---|
| `Sweden/Svea_Regiments.pack` | Gives Dalregementet, Västmanland and early Västerbotten six new officer and drummer records. Each pair references its own regiment’s soldier model and retains the original officer or drummer equipment and behavior. | Compare command figures with the same regiment in unmodified DarthMod. Inspect the drum, hands, sword and coats at several zoom levels. |
| `Sweden/Svea_Drill.pack` | Adds nine higher-building recruitment entries for those three units. The original Drill School entries remain at 0 experience. Military Academy and Army Board add entries at 1, Army Staff College at 2. | In a Swedish home region, compare fresh recruits across building levels. Check for duplicate cards and stacking bonuses. |
| `Sweden/Svea_GaPa.pack` | Changes the Poltava Swedish line variant’s charge from 12 to 14 and reload skill from 25 to 23. The numbers are balance choices. | Compare a short advance into melee with an extended firefight. Orders remain manual. |
| `Sweden/Svea_Cadence.pack` | Adds Cadenced Marching as a recruitment requirement for the Poltava Värmland variant. Other troops keep their prerequisites. | Check availability before and after research in a new campaign. If already researched, this campaign cannot test the transition. |
| `Sweden/Svea_Volley_TEST.pack` | Assigns the existing `mass_fire` ability to the Poltava Swedish line variant. Experimental. May be ignored or displace a working drill. | Use the controlled cavalry trial below. Disable if volleys stall, reload breaks or ordinary line fire regresses. |
| `prototypes/Drill_SuperiorLine.pack` | Sets generic Superior Line Infantry’s campaign limit from 8 to 0. [DarthMod modding guidance](https://steamcommunity.com/app/10500/discussions/0/360670708787250428) describes zero as unlimited. This unit has links to **Sweden and Prussia**. Named guards and multiplayer caps stay unchanged. | Verify that a ninth battalion can be queued, with sufficient money, access and slots. Watch AI recruitment too. |

The three named regiments still have a cap of one each. Higher-building training applies to newly recruited units. Existing battalions use the game’s own experience system. Distinct command references use the installed clothing and can leave an officer visually close to a private. Bespoke officer textures, new motion capture and an automatic two-stage firing order are future work.

## Reversible first launch

The last launcher log used Early, four turns per year and the BSM effects pack. Its settings say forts on while the listed pack is called `DME_Forts_OFF.pack`. Check a fort on the map before drawing conclusions from that filename. No live `user.empire_script.txt` was present between launches during this inspection.

1. Start with a baseline custom battle or a separate new campaign. Keep a backup of any saves you intend to keep outside the game’s save folder. Close Empire before changing activation.
2. Use the launcher's **manual game start** setting if available. Let DarthMod prepare the same profile, then pause before starting Empire in Steam. This option is documented in [DarthMod’s Platinum patch notes](https://www.moddb.com/mods/darthmod-empire/news/darthmod-empire-v801-platinum-patch-released).
3. Copy only the chosen test pack into `C:\Program Files (x86)\Steam\steamapps\common\Empire Total War\data`. Keep the original DME packs intact. These are type 3 mod packs. [Total War’s pack guide](https://wiki.totalwar.com/w/Community_hints,_tips_and_tutorials) explains script activation.
4. Check `%APPDATA%\The Creative Assembly\Empire\scripts\user.empire_script.txt` for the prepared list containing `mod DME_darthmod.pack;`. Back it up outside the scripts folder. If that list is absent, stop there and check the launcher’s generated profile. The empty DME placeholder is insufficient. Keep the existing encoding and insert one line above the DME entries, using the exact chosen filename. For the first visual test use

   ```text
   mod Svea_Regiments.pack;
   ```

5. Start Empire manually with the prepared DME profile. Check the same units on the same settings. A successful launch alone cannot establish which database row won. If nothing changes, check whether DME regenerated the script and whether the correct unit variant was used. The `000_` fragment names are a priority experiment.
6. To undo, exit the game, remove only the added script line if still present, and move the test pack back out of the game folder. Let DME prepare the original profile again. Use the baseline save when going back. Keep the launcher's original automatic/manual setting after testing.

## Reproducing the cavalry issue

A [community unit guide](https://steamcommunity.com/sharedfiles/filedetails/?id=1407453103) reports front-rank fire against cavalry in line and participation by both ranks in square. That is a lead to test on this build. For immediate play, form square early if researched and guard its flanks with a second unit. For a single clear approach, widening the line puts more muskets in front but leaves less depth if contact comes.

Use the **Poltava Swedish line variant** (`poltava_line_infantry_sweden`, cap 6, base size 300). Ordinary `euro_line_infantry_sweden` and named regiments are different rows. If a custom battle hides the Poltava variant, use a disposable campaign where it is available. The roster includes the model and soldier keys to help distinguish variants.

- Keep the same battle difficulty, unit scale, flat terrain, weather, facing, veteran level, technology and general distance. The saved settings showed the lowest unit scale and Hard battle difficulty. Hold those constant for the first comparison. Then try Normal separately.
- Use a stationary, fully formed three-rank line with a clear view. Keep fire-at-will consistent. Use an opposing player for repeatable movement where possible. Treat inconsistent AI charges as separate observations.
- Compare each case three times under stock DarthMod and three times under **only** Svea_Volley_TEST. Use [the trial sheet](Sweden/Trials.csv). Check the actual firing poses or muzzle flashes from the side. Record rear-rank participation separately from kills and reload time.

| Case | Formation and target | What it isolates |
|---|---|---|
| A | Line facing stationary infantry | Can this unit perform its expected drill at all? |
| B | Line facing stationary cavalry at the same range | Does the target being mounted change the drill? |
| C | Line facing a frontal cavalry charge | Compare with B to distinguish target type from the time left before impact. |
| D | Completed square facing the same charge | Does the formation change participation on the threatened face? |
| E | Two ranks facing the same charge | Does frontage help even if the game keeps its front-rank rule? |

If A works and B fails, the target class is implicated. If B works while C fails, repeat with a longer approach and pre-aligned infantry. If only D works, treat square as the practical counter. If the test pack changes nothing, verify that it loaded before inferring an engine limit. No fix is claimed.

## Rebuild and inspect

Run `node build.cjs` in this folder using Node 22 or newer. The optional first argument is a different Empire data directory. The builder checks the exact DarthMod core hash, reads the database and skin index, and rewrites only generated project outputs. It never installs packs. Sweden/manifest.json (`Sweden/manifest.json`) records each pack’s hash and row counts.

The Swedish builder verifies positive faction links, original field values, four model detail levels, named texture paths, command roles and new recruitment links. It round-trips each edited source row before changing it, reads back every generated table and compares the decoded values against the design. Generated packs contain database entries only. Additional early experiments under `prototypes` are separate from the Swedish set. The British and global technology trials there should stay disabled for the Swedish comparison.
