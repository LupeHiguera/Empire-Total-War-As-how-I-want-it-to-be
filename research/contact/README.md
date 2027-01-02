# Volley review

Open [the offline viewer](index.html) in a browser that supports video frame callbacks. The sample shows six artificial light pulses in three rows. The viewer works directly from the checkout. No game files, server, installation or microphone are needed.

The useful question for Österbottens is **which ranks show a flash before the horses make contact, and what happens on the next cycle?** A separate measurement checks whether aiming starts while stragglers are still forming up. The same controls can review naval fire from a single side.

## Try it without a recording

1. In **A · Control**, confirm the first three pulses at 0.400, 0.500 and 0.600 s. The first bright frames span 200 ms. With 50 ms between pictures the possible onset span is roughly 150–250 ms.
2. Exclude those three and confirm the three at 1.700 s. The samples coincide. The interval could still be as large as 50 ms.
3. Select **B · Trial** and **Try sample**. Set a **Halt** time on each clip. Confirm one area in each. A positive **B − A** means that the trial's flash came later relative to the selected mark.
4. Switch to **Gun decks** to see another arrangement. **Warm and white** admits an extra white pulse. A persistent white block is screened out in both samples.

The examples are test signals. No Empire footage was used to tune the detector. Its accuracy on real battles is unknown.

### Why record more than the first flash?

Open [Last call](index.html#rally) in a fresh tab. Both slots start with a known synthetic signal at 3.000 s in Front and at 7.100 s in Second. The first offsets agree. Only B has another front signal at 7.100 s. Choose its gold button under **All confirmed flashes** to inspect the three sampled pictures. Exclude it, then confirm it again. You can see the sequence change while the first offsets stay the same.

The [36-man exercise](../doctrine/index.html#rally) gives the reason for the extra pulse. Four men miss their front rank's first release and join the second rank later. The plans contain 6 and 10 shots respectively. A camera cannot recover those counts from the flashes alone.

Last call and the rank actions example start with known marks and reviews. A new scan requires review. Opening a recording in either slot clears the sample data from that slot. Different practice exercises cannot be paired.

### One flash, two possible explanations

Open [the rank actions example](index.html#duties) in a fresh tab. Both practice clips contain exactly the same light at 0.400 s in Front. All motion notes are invented. In A a rider is closing, Second is partly hidden and someone in Front starts to reload at 1.050 s. In B the line is behind works. The notes describe a musket passing from Front to Second, a pass from Second to Third and a reload in Third. You cannot identify a particular musket from the two passes.

1. Select **Pass to Third** to check the time in B. Only the light pulses are drawn in the practice clips. The rear reload adds no shot.
2. In **Rank actions and visibility**, change B’s setting to match A. The first visible samples in Front now agree. The two rear timings remain open.
3. Change the end of B’s cycle to 0.800 s. Two action notes move outside the interval. Expand the outside list to inspect them. Check each sightline again whenever you change a boundary.

### Record what each area shows

Work on one cycle per export. Save your notes before replacing a clip, switching studies or changing the boxes. The viewer keeps the current notes in this tab only.

- Choose the setting and **Opening cycle** or **Later cycle**. Keep infantry, stationary horse, closing horse, works and other cover distinct. A stationary target that later charges in the same battle is a different setup from a fresh charge.
- Mark both cycle boundaries. Rate each area over its entire interval. Use **Clear throughout** only if earlier flashes would have been visible too. An area obscured even briefly can still have a confirmed flash. Its first-flash timing stays open.
- Stop on a recognizable motion, choose the area and mark the action. For a musket transfer choose the giving rank and its visible neighbour. To log a reload elsewhere, change the area and mark that motion separately. Use **Other light** for a possible missed signal. A manual tag never counts as a shot. Confirm clear flashes in the candidate list.
- In **Gun deck actions and visibility**, choose a side. Mark recoil, reload motion or run out on the deck where you see it. A motion in one gun port cannot identify which gun fired.
- Tags use approximate clip times. You can inspect or remove each one. The limit is 96 per clip. Start is included and end is excluded. Moving a controlling boundary clears visibility ratings but retains timed tags. Redrawing or reversing boxes clears their action records. Changing a filter clears scan decisions and retains manual actions.

With an action record, the viewer compares first flashes only inside matching cycles with the same setting, full scan coverage and clear views on both sides. If an earlier signal is unresolved, check it first. The whole-scan timing difference is withheld. Older reviews with no action records keep their existing comparison.

The delay in A runs from the first reviewed flash to the **first marked reload motion in the same area**. The last dark sample was at 0.350 s, so the flash occurred after 0.350 s and by 0.400 s. Against the chosen motion time of 1.050 s the gap is 650 to under 700 ms. On ships this uses the first marked recoil. The interval covers sampling uncertainty only. A prior or simultaneous motion, another intervening candidate, a scan gap or an incomplete view leaves the delay open. This cannot measure one soldier’s reload duration or the engine timer.

## Compare two recordings

Use existing clips of the game window alone. MP4 and WebM require a compatible decoder, a finite timeline and files up to 1 GiB. Set the camera and keep it still for each interval. Match the game speed, opponent, orders, formation, strength and period. Write down which pack and run correspond to A and B separately.

- **Cavalry.** Use a side view where the three groups of musket barrels can be distinguished. Compare Late Österbottens with Can Skirmish off and on against the same opponent. Mark **In range** when there is a visible cue and **Contact** on the first clear collision. Keep a halted target and a fresh charge in separate runs. Check for kneeling, turning and unsolicited movement. Use a matching infantry comparison over two cycles before expanding the trial.
- **Reforming.** Use the same turn and frontage in each run. Choose a consistent definition of **Halt**, for example when the body of the line stops. Mark **Line formed** when the last visible stragglers settle and **First aim** when barrels start to level. A negative **Line formed → First aim** means aiming began earlier. Manual timing works even if there is no usable flash. **First flash → Reload end** measures the visible interval you marked. Animation, ammunition and the engine reload timer can differ.
- **Naval fire.** Use three distinguishable bands on one side. Mark **Order**, **In range**, **First flash**, **First impact** and **Out of range** only where visible. Attribute impacts to a gun group only with separate evidence. Heel, waves and turning can move ports between areas. Leave a missing deck unconfirmed.

### Check a deck after the ship moves

Open [the moving target](index.html#drift). Both test lights come from one opening on the highest rail. Slot A stays still. In B the target moves down 30 sample pixels between 0.300 s and 1.300 s. The viewer finds Upper and then Middle. There is no broad scene change large enough to interrupt this synthetic scan. The local check beside the second signal points back to Upper. Both suggestions start **Unsure**.

For your own clip, open [empty gun deck slots](index.html#decks). Keep one broadside visible. Set three boxes around separate bands and start the scan a few frames before firing. Compare the first sampled image with a signal in that same scan. The gold rings mark the lit pixel and its estimated earlier position when available. The pictures include neighbouring rows, so you can see the ship pass a box boundary. Toggle **Guides** to see the unmarked sample pixels.

- Look for a distinct hull fitting near the muzzle. Check whether the same fitting is visible in both crops. Avoid waves, crew, smoke and repeated ports. A shared camera motion can affect different parts of a rolling ship differently.
- To measure the shift yourself, select the same fitting in each crop. The points appear as crosses. You can also focus a crop and use Enter or the arrow keys. **Clear markers** returns to the automatic estimate.
- If reversing the shift moves the sampled point outside the original box or within two pixels of its edge, inspect the assignment. Use **Unsure** unless you can identify the muzzle. Mark a partly hidden band under **Gun deck actions and visibility**. Returning to the same box cannot prove the source was the same weapon.
- The check is advisory. It leaves your review decisions and timing calculations alone. The app never exports markers, automatic shifts or images. Save any relevant observation separately.

For up to the first 100 deck candidates the viewer keeps two additional crops of at most 96 × 112 sample pixels. The start and signal crops show matching coordinates from decoded samples. They are independent of the later approximate seek preview. Timing, box labels and shifts use the sampled frame. A tightly cropped scan can have a different scale from the full frame. Approximate vertical source displacement uses the actual crop height divided by its sampled height.

The matcher searches up to 10 pixels horizontally and 34 vertically for a translation in each of two patches on either side of the signal. It requires texture, at least 65 samples per patch, normalized correlation of at least 0.90 and a lead of 0.08 over separated alternatives. For a close competitor, a horizontal contrast filter can corroborate the original peak. Both sides must agree on the same integer shift. A scan interruption, a peak at the search limit or an ambiguous pattern can leave the match open. Similar fittings, movement outside the search and perspective changes can fool this check. It does not track rotation or recover trajectories.

In generated fixtures the matcher recovered all 1,273 interior translations of a textured patch. On a target with partially repeating ports, brightness alone resolved 51 of 335 translations. Checking local contrast resolved all 335. A perfectly repeating texture remained unresolved, as did 156 tested shifts at or beyond the search edge. These are controlled calibration cases. Actual battle footage remains unverified.

The [side view study](../broadside/README.md#which-deck-lit-up) shows how the same problem can affect the Swedish range comparison even if every active light is detected.

### Check a short move

Use a separate pair for the alignment question. A and B use the **same card and firing variant**. Comparing different cards here would confound movement with equipment or drill. Leave the scheduled Can Skirmish comparison separate.

1. Choose two fresh, fully loaded openings at the same speed, frontage, strength, drill, period, target and viewing angle. A starts formed. B finishes a short, straight move. Keep fire at will off until the explicit order. Give it only after the body has halted and the target is in range.
2. In [Volley review](index.html#ranks), mark **In range**, **Fire order**, **First flash** and **End cycle** or **Contact** in each clip. In B mark **Halt** for the main body and **Line formed** for the last visible man. Add **First aim** and **Reload end** only when clear. Omit reload completion if melee prevents observing it. A missing required mark leaves the comparison open.
3. Save timing notes for both slots together. Run `node research/doctrine/check-alignment.cjs`, open `local/coordination/alignment.html#recordings` and load those notes. The reader uses the manual marks alone. A scan is optional. Two distinguishable files cannot establish two fresh battles, so confirm the match before reading the result.
4. Choose a conservative uncertainty per mark. At ±50 ms, comparing a flash with the last arrival allows ±100 ms. Comparing the two order-to-flash intervals allows ±200 ms. Bounds touching zero leave the order unresolved. If a flash overlaps the order or end boundary, timing stays withheld.

A flash clearly before the last visible arrival would count against a strict visual wait in that opening. A later flash could reflect the signal, aim, loading, view or drill. Neither result reveals which rank fired or how the engine decided. See [the four simulated lines](../doctrine/README.md#one-late-file) for controlled examples.

### Take an opening cycle to the field report

[Start with two empty rank slots](index.html#ranks) to avoid mixing a practice example into a battle review. Put the control in A and the trial in B. Scan both with matching light and detail settings, mark the opening cycle and review the suggested flashes. Choose **Save timing notes**. After the offline checks, use **Load timing notes** on the [Battle evidence page](../../local/coordination/evidence.html#fire).

The field report rebuilds action cards from a single rank recording or a pair, even before matching any replays. An unscanned recording shows only manual observations. It accepts real rank slots only. Later cycles, covered positions and a different target from the selected matchup cannot supply an open-ground opening comparison. Review the individual cards separately from the shorter shared timing interval.

The export adds `mediaPair` without including names, frames or media fingerprints. Different byte lengths establish a file difference. For equal sizes, the browser compares up to 64 KiB each at the start, middle and end of both clips. Identical samples leave the files indistinguishable. A file difference alone cannot establish separate battles. Older exports, manual marks without a scan, practice examples and unresolved copies cannot establish a matched timing comparison in the field report.

## One cycle at a time

The [gun deck shortcut](index.html#decks) opens both slots empty in deck mode. The [sea trial planner](../../local/coordination/broadside.html#sea-plan) can suggest an ordinary grape comparison. On the Swedish trial hull, align **Upper** with the light guns, **Middle** with the 14 guns of the upper battery and **Lower** with the lower battery. The labels follow the three image regions. The shortcut does not load a recording, select a ship or identify a deck for you.

Use the timing marks to isolate a single approach or broadside. **End cycle** is a manual cutoff for a stationary target. If the second cycle begins before contact, mark the end of the first one separately. Use the same event definitions on A and B.

| Study | Start at the later available mark | Stop at the earliest available mark |
| --- | --- | --- |
| Musket ranks | In range, Fire order | Contact, End cycle |
| Gun decks | In range, Order | Turn, Out of range, End cycle |

Once a start and stop are marked, the green band shows the interval in the active scan. If a stop comes before the start, check for leftover marks. A flash counts here only if the previous picture is at or after the start and the first lit picture is strictly before the stop. A flash crossing a boundary needs separate review. The whole-scan results remain available below.

**Inside the marked interval** uses the shorter duration when both slots have the same start and stop labels, study, source type, filter and framing. The offsets run from each clip’s own start mark. An interruption or missing coverage inside that shared interval leaves the timing difference blank. An earlier unresolved or boundary flash also withholds the difference for its area. The export keeps each full interval under `cycle` and the matched part under `cycleComparison`. A blank value cannot show that a gun or soldier failed to fire.

**All confirmed flashes** shows each visible onset wholly inside the marked interval. On paired recordings both timelines start at the same relative zero and use the shorter duration. A dot marks the first bright sample. The strip leading to the dot spans the sampling interval. Hatching marks coverage gaps. Select an offset to switch to the corresponding slot and inspect the candidate. Gold identifies later onsets in the same area. It cannot distinguish a late group from a second cycle, a different gun or a reflection. Leave ambiguous candidates unconfirmed.

Every row in `cycle.rows` and the matched `cycleComparison.a.rows` and `cycleComparison.b.rows` has a `flashes` array. Each entry keeps its zero-based candidate index, absolute clip time `at`, offset from the start mark and the relative sampling `interval`, all times in milliseconds. The onset is after the lower endpoint and no later than the upper one. These arrays exclude unconfirmed, rejected and boundary signals. The scan and quality flags remain available when an interval has gaps.

Select **Try sample** in both deck slots. In A mark **Order** at 0.300 s and **End cycle** at 1.000 s. In B mark them at 1.600 s and 2.200 s. Confirm the visible sample pulses. The tool compares 600 ms on each side. The middle pulse at 1.900 s counts in B at +300 ms. The same pulse lies outside A’s interval. It stays visible in A’s whole-scan summary.

### Review a cycle

Choose **Open game clip**. Drag a rectangle over each group of muzzles or use percentages. **Draw all three** lets you place the first box over an old one and cancel before replacing the old layout. **Reverse order** swaps the outer groups. In B, **Use A’s areas** copies percentages. Check registration, especially with different aspect ratios. Separate the rectangles and leave space around them for a background check.

Use **Around areas** for small signals in 4K. It cuts a single rectangle around all three boxes before resizing. The field preview still shows the full recording. If the groups occupy most of the frame, the viewer keeps the original view. Check the dimensions above the scan controls. A closer camera can help if cropping gives little improvement.

Choose the same framing and light filter for both runs. Start at least a few frames before the action and allow time for flashes to fade. Keep each firing cycle in its own scan and save the notes before rescanning. **Scan clip** plays the interval silently at half speed. The tab must stay visible. A cancelled or failed scan keeps the last completed scan on that view.

If the browser missed samples or part of a boundary, **Recheck at ¼ speed** repeats the last scan’s exact time range. Save your timing notes before rechecking. The slower pass leaves the start and length you entered for a future scan alone. It keeps the manual marks, sightline ratings and action notes. On success it replaces the candidate list and clears the old flash decisions for that slot. Review the new candidates before comparing. A cancelled, interrupted or failed recheck preserves the earlier result.

A change across much of the image can indicate camera movement. Those interruptions stay flagged even when all frames arrive. Camera movement alone does not offer a slower pass. An uninterrupted recheck still cannot recover frames missing from the original recording. The viewer never fills in missing shots or merges detections between passes.

Select a dot or a time button. Check the sampled crops, then **Show frame** for context. The crop strip preserves the scanner’s pixels, while normal video seeking and step buttons can land on a neighbouring picture. Check for a barrel, brief light and disappearance at the same location. Use **Visible flash**, **Exclude** or **Unsure**, then **Next unsure**. An unsupported sighting can stay unsure. Individual glints, officers’ weapons, enemy fire and overlapping smoke can all mislead the filter.

**Save timing notes** writes a local JSON with relative areas, media times in milliseconds from the start of each recording, manual intervals, sample dimensions, candidates, reviews and gaps. The file omits paths, filenames, pixels and audio. A manual mark never confirms a rank. Changing the areas, filter or framing clears that slot's scan and decisions. Changing study, replacing the recording or loading a sample clears the slot’s marks too. Nothing is uploaded. Keep notes and recordings outside version control.

## Read the timing carefully

- **Suggested** is the earliest candidate still under consideration. **Visible** uses only reviewed confirmations. Missing evidence stays blank or unconfirmed. A mark coinciding with the first bright sample cannot establish that the shot came first.
- Each confirmed onset is bounded by its preceding sample and first bright sample. The displayed windows only address this time resolution. They assume exact manual marks and do not include missed shots, incorrect identification, variable playback, compression or recording delays. The user’s chosen mark has its own uncertainty.
- The comparison subtracts the reference time in each clip, then subtracts A from B. Different studies, mixed synthetic and recorded inputs, or unmatched filter or framing choices suppress the flash comparison. Manual intervals are independent of the detector.
- A moving camera, a sampling interruption or a cut can hide a flash. Check the shaded sections and the list of interruptions. A flash in each box says something about three regions of the picture. It cannot establish how many soldiers fired, which drill was active or whether a projectile did damage.

## Limits and verification

The scanner uses a maximum of 768 × 432 pixels, 30 seconds and 2,000 samples per scan. It rejects widely changing frames, missing callbacks and sample gaps over 125 ms. A bright change must include at least four newly bright pixels with several neighbours, increase the total bright area and fade within 205 ms. Candidates in the same area within 275 ms of an accepted signal are grouped. This deliberately loses detail in long rippling volleys. The first 100 candidates retain three crops up to 160 × 96 pixels in memory each. Later candidates use an approximate seek preview. A shorter scan restores the crop strip.

Run from the project root with Node. The browser test also needs an existing Playwright and Chromium or Chrome installation. It runs in an offline, muted browser and constructs two tiny silent WebM fixtures in memory.

~~~powershell
node research/contact/check.cjs
node research/contact/check-browser.cjs --preview
node research/contact/check-duties-browser.cjs --preview
node research/contact/check-motion-browser.cjs --preview
node research/contact/check-recheck-browser.cjs
node coordination/empire.cjs check
node coordination/check-page.cjs
~~~

The unit checks include 288 planted pulses, dark and white blocks, travelling light, motion, gaps, ambiguous timing, unequal sample windows and crop coordinates. The browser test checks local decoding, stopping a scan, retaining prior decisions, two layouts, privacy of exported notes and widths from 320 to 3840 pixels. The optional preview writes synthetic screenshots and `local/coordination/contact-resolution.json` locally.

The optional motion test runs a two-pulse geometric target through a muted WebM scan. It checks fourteen display widths, both marker controls, changing slots, cancellation and private image handling.

The recheck test deliberately withholds video frame callbacks for an artificial flash. It checks that the missing interval remains visible, a failed recheck retains prior evidence and a later complete scan has fresh undecided candidates. The other browser fixtures use the slower pass once if the browser reports missing samples. They print any such recheck and still require the full expected events and timings.

The action tests exercise all 729 visibility combinations across A and B. The optional browser test follows two silent film exports into a private fixture of the field report. This checks ten widths, the partially obscured second rank, replacement of an invalid import and the difference between displaying observations and permitting a comparison.

`node research/contact/check.cjs` also runs `node research/contact/check-doctrine.cjs`. This compares 213 onsets in 83 synthetic scans with the [firing model](../doctrine/README.md). Two scans check the 20 fps example. The other 81 test three decisions in each of 27 situations at 10 fps, one sample per model tick. Every pulse is planted, bright and unobstructed. Use real footage to assess false positives and missed flashes.

The resolution chart uses solid warm squares at four positions per size without video compression. On the development browser a 3840 × 2160 full frame retained one of four 8-pixel squares and four of four 10-pixel squares. A second chart put three 3-pixel squares close together. The full view found none and a tight native-size crop found all three. These are illustrative sampling tests. Use a recording to evaluate the actual game.
