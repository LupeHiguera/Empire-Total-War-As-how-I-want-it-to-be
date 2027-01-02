# The grenadier’s orders

Open [the local comparison](../../../local/coordination/orders/index.html) after the checks. Four 48-man wings account for **192 of 1,200** men on the 1775 cards. Two things are easy to miss when looking at the coats. The grenadier selection event still uses the lower gain. The named throw flag is off on all four wings.

**Dress is partly accurate.** Blue cloth, yellow cuffs and yellow breeches agree with the dated regimental description. The dark collar and short tabs in A miss the yellow collar and breast facings. B illustrates those colours over the same cut. The original head stays in both. The cap plate, shoulder trim and stockings remain open. The [dress evidence](../grenadiers/README.md) distinguishes the 1770 Uppland coat from a specific 1775 grenadier issue. [Compare A and B on both cuts](../../../local/coordination/orders/index.html#plate) with the existing local portraits. The [length diagrams](../../../local/coordination/orders/index.html#cut) work with just the installed game and DarthMod. They show why the yellow edge of the turned skirt cannot establish the length of the blue cloth. The three voice and order comparisons keep A. A fourth comparison changes the colour and gloss alone.

## Listen for the same performance

1. In [Voice orders](../../../local/coordination/orders/index.html#calls), choose Grenadiers and the third slot. Follow it to the line selection row. The final four slots of each row use the same edited performances. Two Swedish paths specific to grenadier selection retain the original files.
2. In [Check a clip](../../../local/coordination/orders/index.html#clip), look at the demonstration first. One edited response appears at factors of 0.3, 0.1 and 0.3. A musket overlaps the third occurrence. The measured drop between the first two is 9.5 dB. A linear 3 to 1 change predicts 9.54 dB in this artificial mix. Game routing, volume curves, camera distance and masking remain unmeasured.
3. For a future attended comparison, keep the camera still. Select one card at a time a few seconds apart. Use a short game-window recording with complete replies at normal speed. Start with a single clip. For separate sessions choose A and B in either order, using the same recording settings. The page measures audio without playback. Files, results and comparison hashes stay in memory. Clear discards both results.
4. Compare the same response across both clips. A result can identify a recorded performance without identifying its order or unit. A missing match cannot establish that Empire used an original recording. Keep the two game builds and observed clicks in the field notes.

The reader accepts 1–45 seconds, up to 64 MiB, mono or stereo. Use 16-bit PCM WAV at 12–96 kHz, or a browser-supported MP4 or WebM with a readable duration and audio stream. Compressed formats depend on the local offline decoder. Match format, channel layout, capture gain and recording speed. Encoder delay can move the first detected time. Channel conversion alone can shift absolute levels.

For each repeated take the summary uses the median usable level in each clip. It withholds a difference if a level is missing or if the spread within either clip exceeds 3 dB. Identical downmixed audio, incompatible reported formats or a missing duplicate check also leave the comparison open. Different cuts and encodings can evade duplicate detection. Confirm the source of each take separately.

### Which events change?

The [usual louder replies](../../uppland/README.md) change seven shared event settings. Looking up the Swedish counterpart of each UK path in the compiled Patch 2 bank gives **123 possible voice rows** referring to at least one of the exhibition’s 47 paths. Of these, 116 retain the 0.1 setting. A single performance can supply several paths and many orders. No installed speech recording is read.

| Selection event | Compiled row | Swedish paths found | Edited | Exhibition gain |
|---|---:|---:|---:|---:|
| Grenadiers | 3135 | 6 of 6 | 4 | 0.1 |
| Line | 3138 | 6 of 6 | 6 | 0.3 |
| Generic infantry | 3133 | 5 of 7 | 5 | 0.3 |
| Pikemen | 3145 | 3 of 3 | 1 | 0.1 |
| Melee | 3139 | 6 of 7 | 5 | 0.1 |

The 93 infantry selection rows list 414 references. Of those, 349 point to 51 distinct Swedish paths. On 57 rows the exhibition replaces every **found** Swedish path. Only Line has a replacement for every listed slot. Four rows disagree with the source sheet even after the Swedish availability check. The reader prefers the compiled list and flags those rows. No selection probabilities or fallback rules are inferred. For example, the pike has both melee and pikemen labels in different fields.

### Can we identify a grenadier click?

**Show trial mix** demonstrates two existing project recordings assigned only in the separate **Two replies** test. They replace the two Swedish alternatives that the exhibition leaves alone. Each path occurs just once among all 3,579 compiled events, on row 3135. Neither performance occurs anywhere else in the comparison archive. That gives us a way to check which selection Empire may be using. The game can still play any of the other four replies or a fallback. Missing both distinctive replies leaves the question open.

For a future comparison, select a grenadier wing, wait, then select one line unit at the same distance. Check the build, active sound packs and game-window video before attributing a match. In **Check a clip**, enable **Include the two trial replies** before choosing a file. This adds two reference profiles only for the measurement. Switching the checkbox clears both results. The project’s faction list also assigns the Swedish bank to Denmark and Scandinavian rebels. Which bank is actually chosen in a battle remains open.

The separate recordings both matched in the clean, AAC, masked and echo tests. In the masked case one level could not be measured. Muted speech with isolated shots, the two unlisted takes, reversed takes and middle fragments produced no extra matches. The 25 exhibition performances were also checked against the two additions.

### How the detector works

The local reference library starts with the 25 distinct project speech files in the reviewed kit. The two private trial sources are checked separately. The page carries sparse numerical profiles. No waveform is embedded. All comparisons use a 12 kHz mono measurement stream.

* Each reference contributes 24 samples of its active sound. Each sample uses a 512-point tapered transform, 24 frequency bands and 32 comparisons between short sums of nearby samples. The time search starts on a 10 ms grid.
* A candidate needs a spectral score of 0.44 and a margin of 0.09 against nearby alternatives. A second pass aligns the short comparisons within 12.5 ms of the grid time. It requires 70% agreement and 55% in each quarter, with one polarity across the take. The average spectrum match in every quarter must reach 0.16. These are conservative tests for the same recording. The scores are not probabilities.
* Levels use the three strongest bands of each reference window. At least 16 of 24 windows need a spectral match of 0.64. The median power ratio in dB is shown only when the interquartile range is at most 3 dB. The level is relative to the edited file. A loud sound over a reply can bias it.

In the checked synthetic mixes the detector recovered all 25 clean, all 25 AAC and all 25 lightly masked takes. The heavy mix with three overlapping musket effects and noise yielded 22 matches and 14 usable levels. The separate echo test found 47 of 50 with four levels left open. No incorrect take was reported. Each of the 25 held-out, reversed and middle-fragment controls also gave no match. The mixtures are controlled tests on the same reference set. They do not estimate detection rates on live gameplay.

## Could the grenadiers throw?

The bundled editor schemas agree after grouping optional strings. The 97 labels describe 84 reader fields. Zero-based field **52** is `Can Throw Grenades`, followed by 53 for `Can Skirmish`. Patch 5 has 12 positive land records out of 432. The DarthMod core has **zero of 794**. All 12 stock identifiers are present in the core, across 13 rows. The separate grenade launchers use a projectile assignment with the throw flag off.

The core has 38 units classed as infantry grenadiers and 37 land records with grenadier drill. Only 35 distinct keys occur in both sets. The shared musket controller contains the throw action. A class label, drill or animation alone cannot show whether the player has the order. The stock and core European grenadiers differ in **11 fields**. All 12 stock throwers also have an unnamed flag at 80. Its role is unresolved.

### Follow the boots

Open [The throw](../../../local/coordination/orders/index.html#steps) at the last footstep on the matching path. The white points are step cues. The pink points mark equipment. The two curves use recorded poses in model metres. Each foot follows the midpoint between the ankle and toe joints. Sum horizontal distances along each path to the end. Both feet contribute. This differs from how far the hips finish from the start.

| Recording | Fire marker | Highest wrist sample | Foot travel after 4.820 s | Hip displacement at end |
|---|---:|---:|---:|---:|
| Original | 3.120 s | 3.150 s | 0.272 m | 0.924 m |
| Patch | 3.500 s | 3.300 s | 1.044 m | 0.000 m |

The last step leaves more foot movement in the patch even when the inspection time varies by 100 ms on either side. Poses are 50 ms apart. Between them the graph interpolates the scalar measurements. Two solvers check 9,922 joint positions using normalized quaternions. Root motion handling, terrain, blending and audible timing in Empire remain open.

Seven filename references under the inspected battle configurations use the same motion key. Both DarthMod musket fragments specify a 0.5 blend and the installed base fragment specifies 0.1. The matching cue file has seven entries. The rattle at 3.060 changes ID from 31 to 29. There are no named release, fuse or burst sounds in that timeline. The separate `_02` timeline has eight entries. Its last walk at 5.794 s leaves just 0.060 m in the patch, but exceeds the original clip length. No matching `_02` motion or explicit reference was found. Treat that overlay as hypothetical. See [the fitted motion study](../grenadier-motion/README.md) for the visibility tags.

The exhibition replaces none of the 41 identified grenade effect paths. The separate Battery module supplies eight fuse recordings and six bursts. The onset comparison uses the [same five-millisecond method](../../melee/footwork/README.md) at 12 dB below the strongest block of each recording. A path match gives no timing link to a particular animation event.

## Independent offline tests

[Compare the changes](../../../local/coordination/orders/index.html#trials) in the signed exhibition. Each starts with the same 254-entry archive and restores it byte for byte on reversal. All preserve the original heads, firing drill, animations, profile and launchers.

* **Coat B** changes just the grenadier colour and gloss. It checks the four wing assignments, six other outfits, original meshes and the two cuts at all four detail levels. The proposed neck fold remains painted on the original mesh.
* **Gain only** redirects row 3135 from setting 261 to 265. Only the gain differs between the two settings. This would affect every faction using that event. Compare the same edited response from the same card against the original exhibition.
* **Flag only** changes field 52 on card 4, the left wing of battalion II. Card 1 is the matched control. Both have 48 men, a lieutenant, a fifer and an ensign. Check for a usable order before scoring an animation. An enabled button, a visible object, a projectile, an audible effect and a return to the line are separate observations.
* **Two replies** adds two Swedish paths. It keeps all 254 original entries including gain settings and the common replies. It does not include the gain change above.

Use a clean DarthMod baseline first. These are complete alternatives for a future attended comparison. Do not combine them with each other, the normal exhibition or another experimental pack. There is no launch action or queue change here.

## Reproduce locally

Run from the project root with Node 22 or newer, the supported Empire installation, DarthMod and its editor schemas. The installed comparison works without the private kit. The reviewed [exhibition](../README.md), project sound files, approved local FFmpeg build and galleries enable additional checks. The browser test uses Playwright and Chrome.

```sh
node research/showcase/orders/check-signal.cjs
node research/showcase/grenadiers/check-hem.cjs
node research/showcase/orders/check.cjs
node research/showcase/orders/check-browser.cjs --preview
node coordination/empire.cjs check
```

The signal fixtures run without game data. The hem check measures both cuts without the private exhibition. The desk runs `check.cjs`, including both checks, and verifies the page fingerprint before offering the link. The optional browser test creates local reference images with `--preview` and passes generated fixtures through the file picker without playing audio.

Optional local commands with the signed exhibition and the relevant private inputs follow. They save inert `.candidate` files under `local/coordination/orders/trials/`. The desk runs the reversible tests in memory. It never saves or stages any of these alternatives.

| Command | Private output |
| --- | --- |
| `node research/showcase/orders/fitting.cjs` | Colour and gloss, 252 unchanged entries |
| `node research/showcase/orders/proof.cjs` | Two separate one-byte edits for gain and the wing flag, each with 253 unchanged entries |
| `node research/showcase/orders/selection.cjs` | Two assignment additions on the Swedish bank, all 254 original entries retained |

Keep generated reports, speech profiles, images and candidate bytes private.
