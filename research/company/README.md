# Kneeling reloads and the Uppland command group

Open [the local comparison](../../local/coordination/company.html) after running the test desk. Select **Short** and **Long** to see where the two kneeling reload paths disagree. Scroll down to check the command party and English names when the separate Uppland project is available.

## One movement to check first

For Österbottens, compare **KneelShort** with **MatchedShort** in separate sessions after the private Control has passed. The two builds keep the same fast preparation, single short ramrod movement, blend settings and ramrod directive. The matched version points the return to the installed fast clip. Observe a formation that actually kneels. Look at hands and planted feet just as the ramrod motion ends. Record the last shot, first kneel, ramrod strokes, recovery to a ready position and next discharge. Leave hidden actions unscored.

The recorded motions for these three commands form the following sequences. In each case the duration sums one pass through each clip. The gap is a comparison of the two sampled endpoints before any in-game blending. The choices made at runtime are unknown.

| Independent trial | Preparation | Ramrod | Return | Larger body gap | Join to inspect |
|---|---:|---:|---:|---:|---|
| KneelShort | 5.5 s | 0.4 s | 3.2 s | 0.35275 | After the ramrod |
| MatchedShort | 5.5 s | 0.4 s | 1.5 s | 0.00013 | After the ramrod |
| KneelLong | 5.5 s | 1.1 s | 3.2 s | 0.35272 | Before the ramrod |
| MatchedLong | 14.5 s | 1.1 s | 3.2 s | 0.00001 | Before the ramrod |

The second pair changes only the preparation reference. Watch for an overlong wait. None of these settings edits the combat reload countdown. A sequence may be shortened, repeated or skipped. The short stroke and returns lack a matching trigger file in this lookup. The two preparation files have different sound events. Check timing and sound together.

The measurement uses 20 Hz samples. Joint positions come from a rigid hierarchy with normalized quaternions and translations, using the first seven transform components. Body distance is the root mean square of the distances between the 22 corresponding joint positions. The sample includes hips, three spine joints, neck, head and eight joints on each side. Hand and foot distances use the worse side. Weapon 1 is measured separately. Displacements are in clip units. Root motion, blending, placement on terrain and slot selection can change what is visible. The analysis exports no motion tracks. See [motion trials](../animation/TRANSITIONS.md) and [sound cues](../animation/CUES.md).

## Fewer launches for the command party

Use the original six-card **Plates** build first. Compare early prices 692 and 696 or late 652 and 656. The second card of that pair swaps all three command slots. It cannot isolate a single role. After a clean exit, the optional private **Command** build offers the six originals and six diagnostic cards together. It stands alone. Never stack it with Plates, Menu, Review or other experimental packs.

Use the same map, weather, difficulty, experience, deployment and width. Keep one reference in view alongside the selected unit. Compare on level ground while stationary, during a turn, through three volleys and separately on entering and leaving wall. Check weapons, hands, feet, flag and the first visible snap. A match between two stationary formations says little about a turn. Use prices for identification if the English heading is absent.

| Early | Late | Reference | Difference on the test card |
|---|---|---|---|
| 697 | 657 | 692 | First officer key from 696 |
| 698 | 658 | 692 | Drummer key from 696 |
| 699 | 659 | 692 | Standard bearer key from 696 |
| 701 | 661 | 692 | The lieutenant’s private table omits only the explicit wall fragment |
| 702 | 662 | 703 | The captain’s private foot table omits the same 27 wall commands |
| 703 | 663 | 702 | The captain has the explicit wall fragment |

Only the first three comparisons use the three individual command references from 696. The final pair uses the same first officer model, equipment and role with two private animation tables. The original Pike Wall combat row and abilities are identical apart from one command reference and the new identifier. The menu data changes the key, title and price. These cards are for custom battle observations. They do not establish role counts, casualties, morale penalties or drill selection.

The linked project supplies the artwork. The additional cards deliberately reuse the wall portrait. The generated diagnostic directory retains the project's **CREDITS.md**, including the Armémuseum and artist attributions. Keep the package private. The two installed definitions found for the first officer on card 696 disagree about the equipment and animation table. Inspect his weapon before interpreting a result.

## Why the card heading can be blank

The optional read-only check `lookup.py` follows the supported executable's startup path. It observes the initial virtual file system pass handling kinds 1, 2 and 4. The database constructs its string table from `text/localisation.loc` before a subsequent mod pass that processes kind 3. The reader checks the LOC header and inserts the counted records into a lookup table. The unit builder requests `units_on_screen_name_` followed by the unit key. A missed lookup on this path supplies an empty string. The first description uses a separate key. A title in a unit record or in a second arbitrary LOC path gives no guarantee that the game displays it.

The English UPC catalogue here contains 47,024 rows. Of 924 exact DarthMod core unit keys, 920 have nonblank names and 314 have more than one distinct nonblank choice. The stock Swedish line key appears five times. The original order, duplicate rows and flags matter. Do not rebuild the whole file from a dictionary. The four missing names are listed for diagnosis only.

On the supported linked build the test creates a reconstruction in memory for Plates and a separate one for Command. Each changes only the archive entry length, LOC count and additional row bytes. The checker reverses the changes and requires the exact original bytes. Optional `prepare.cjs` also writes the two local reconstructions with an inert `.candidate` suffix for inspection. Each contains a complete private catalogue. They are **not installable add-ons**. Never rename them in a live data folder or replace the original file. A future isolated copy must have a known catalogue selection and rollback plan. Normal mod-list precedence, the winning duplicate title, independent loading of other text resources and actual UI results remain unverified.

## Reproduction

Run from the project root with Node.js 22 or newer and the matching English DarthMod installation. The last two commands are optional. The Python reader uses Capstone 5 and accepts the executable as its first argument. The browser checks use local Playwright and Chrome. All outputs remain under the ignored local directory.

```powershell
node research/animation/check-transition.cjs
node research/company/check.cjs
node research/responsiveness/compatibility.cjs
node coordination/empire.cjs check
python research/company/lookup.py
node research/company/check-browser.cjs
```

The optional card checks require the exact linked Plates project and credit file. The default tests still check the installed names and kneeling joins when those inputs are absent. A changed source archive, ambiguous owner or changed credit file stops the optional build for review. The workflow does not change the selected launcher or open Empire.
