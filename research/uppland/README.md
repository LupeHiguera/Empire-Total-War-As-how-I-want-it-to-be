# Upplands in a single custom battle

From **Single Player → Play Battle → Land → Load**, choose **Svea_Uppland**. Sweden has two 300-man units facing two Bavarian line units. Select each regiment separately, give a short move order and listen before firing begins. Move the camera behind the flags during a turn to check whether the officer, drummer and standard bearer keep their feet on the ground.

| Portrait | What to look for |
|---|---|
| Standing blue musketeer | Standard Swedish line model. One sword officer, an ordinary drummer in place of the second sword officer and the original ensign. |
| Drummer | The installed DarthMod Upplands uniform, officer, drummer and standard bearer. Look for plumed hats, crossed white straps and white or blue breeches. |

Both units keep the same combat statistics and firing flag. The first attended session with this revision reached the battlefield with both cards and a visible change in clothing. The unit name was blank in the hover panel. Use the portraits. The appearance is an existing DarthMod interpretation. Historical accuracy and any change in officer movement need separate evidence.

## Three optional setups

| Setup | What it isolates |
|---|---|
| Svea_Officers | Three Swedish units against three Bavarians. The blue pikeman is the original Pike Wall control. The standing musketeer changes only the second command slot to a drummer. The gold captain changes only the first officer to a private foot animation table. |
| Svea_Drum | Upplands alone against one Bavarian line. Listen to repeated selections, slow and fast movement, Guard and Fire at Will. |
| Svea_Six_Cards | Six distinct portraits. The sixth now has the installed Upplands command group and uniform. The blue pike retains the original two-officer setup for comparison. |

The combat-row comparisons exclude the unit identifier. The test variants also have different menu names, prices and portraits. The separate [command study](../company/README.md) has additional controls for individual animation fragments. The combined pack uses only the two comparison variants above. A single successful turn cannot establish that a particular fragment caused the original floating problem.

## What the sound test covers

The pack keeps 116 weapon effects, including 25 musket paths. It puts 25 edited Swedish performances in 47 voice slots. Several actions share a response. Play single and group orders separately. Selection can include *Manskapet är redo* and marching can include *Framåt!* Some Fire at Will responses are encouragements. Other events may still use the game's voices. Any faction using the same voice paths can hear the edits during the test.

The builder checks the installed event list, compiled bank and available Swedish paths. It matches active 20 ms speech blocks, softens loud peaks and decodes every finished MP3 to check duration, peak and signal level. The private `mix.json` lists the assignments and decoded levels. These measurements cannot predict in-game distance attenuation or masking by gunfire. The launch leaves the audio sliders and system volume alone.

## Louder replies

The attended `replies` comparison and the [two-period showcase](../showcase/README.md) retain the louder selection and move orders. Seven shared sound events point to an existing setting with a gain field of 0.3 instead of 0.1. This affects every faction using those events. Guard, fire commands and weapons keep their original event references. The effects and 47 Swedish paths described above remain. These values do not predict perceived volume.

Run `node research/uppland/check-replies.cjs` to compare the event stream byte by byte and check recovery offline. The lead can launch the four-setup comparison with `node coordination/empire.cjs start models replies` during a scheduled, attended session. Use `models sound` for the earlier mix.

### Why a grenadier can still sound different

The [compiled comparison](../showcase/orders/README.md#which-events-change) finds the louder value on the line selection. Grenadier selection keeps 0.1. The two rows share four edited Swedish replies. The grenadier row retains two more paths that still refer to the original recordings. Those are possible explanations until a battle links a click to its response.

[Check a short recording](../../local/coordination/orders/index.html#clip) with the same edited reply in two sessions. Use **Show test mix** to see a known level difference and **Show trial mix** for two recordings added only in the separate voice comparison. The page is silent. All three earlier Uppland setups and the seven louder exhibition events stay as they were.

## Local build and recovery

Use the primary checkout with Node.js 22 or later, the supported English Empire and DarthMod installation, one linked Plates checkout, its matching credits, the private Sound packs and WAV library, the matching local FFmpeg build and an existing supported Late Grassy Flatlands I preset. The builder reads the preset header and writes neutral names and new rosters. Assets and local build products stay out of Git.

```powershell
node research/uppland/check.cjs
```

This offline check validates the inputs, reads back the pack and presets, then rehearses staging and recovery in a disposable directory. It expects the local inputs above. A fresh source checkout alone cannot reproduce the licensed and private inputs.

For the lead's attended single-player session with a pending models request, the following command **launches Empire**.

```powershell
node coordination/empire.cjs start models sound
```

Use only custom land battles. Leave other trials, campaigns and multiplayer closed. The shared display wrapper stages one checked pack and four temporary setups, uses unit scale 3, limited ammunition and the test shader settings, then restores the previous profile on exit. Do not overwrite the temporary setups in game. A replacement or an edited file blocks automatic removal.

After an interruption follow [display recovery](../../coordination/README.md#when-a-session-is-interrupted) with the game closed. This launch belongs to **display** in the primary checkout. Keep the original English catalogue and all game archives unchanged. Do not install a private catalogue reconstruction to resolve the missing names.
