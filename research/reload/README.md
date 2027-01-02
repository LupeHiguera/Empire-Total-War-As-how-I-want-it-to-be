# Watch the barrel rise

[Open the standing reload study](../../local/coordination/reload.html) after the checks. At **3.50 s**, one barrel is about **18°** above horizontal and the other about **81°**. The longer preparation lifts first. Use the slider to see where the two motions diverge. The dials show measurements from the local clips. They do not play animation or audio.

## What the player can test

Does a different standing preparation change the time between shots, or does a soldier finish the motion earlier and wait? Does a sound seem late only when he uses one motion? Use one uninterrupted side view at constant speed. Pick a soldier whose right hand, barrel and muzzle flashes stay visible. A busy formation makes this hard. Leave ambiguous sounds blank.

The [four individual setups](../../local/coordination/reload.html#cards) use Late, Grassy Flatlands, a Swedish player and one Bavarian line. Use the same flat deployment, frontage, firing drill, target and range. At the selected scale each card has 300 men. The two prices distinguish the card even if names or icons fail to load.

| Setup | Prices | What to check |
|---|---|---|
| Svea_R00_Source | 690 / 650 | Start with the original Österbottens. Verify the stance, three ranks and equipment. |
| Svea_R01_Control | 661 / 621 | The private copy should look and behave like the original. Stop on a difference. |
| Svea_R02_Short | 662 / 622 | Both preparation commands request the 4.90 s motion. Look for a late lift. |
| Svea_R03_Long | 663 / 623 | Both request the 6.50 s motion. Look for the earlier lift and longer hold. |
| Svea_R04_Together | Three cards per side | See Control, Short and Long at once. Do not use this preview to measure an isolated shot interval. |

R01, R02 and R03 are additional cards. The original row stays intact. Each test fragment differs from Control by **one byte** in one filename. Both preparation commands keep a 0.65 blend. All 475 commands are checked. The two ramrod options, kneeling, weapons, training, fire eligibility, projectile, ammunition and reload statistics are unchanged. The model and equipment references stay on their original keys. There are no motion, sound, model, texture or portrait assets in this pack.

### Use a local recording

1. [Open the clip reviewer](../../local/coordination/reload.html#clip). Try **Short example**, **Keep take and clear fields**, then **Long example**. Both examples have an invented nine-second shot interval. Their hand-to-rod intervals differ by 1.60 s. The remaining wait absorbs the difference. This is a demonstration of the calculation.
2. Forget the example and reset. Choose a clip or enter seconds. Mark the right hand closest to the head on its first approach, the barrel nearly upright and the transition to the first ramrod stroke. The quoted 3.50 s starts at the beginning of the motion. A recording rarely starts at exactly that instant.
3. Pick an uncertainty per mark. If the timeline is continuous and the view clear, check the box. The reviewer divides time from hand to rise by time from hand to rod. This removes a constant recording offset and speed. The reference bands are about 71–84% for Short and 33–42% for Long. A partial overlap, a gap or an obscured landmark leaves the result open.
4. Use **Go to midpoint** for a second check. Pause halfway from hand to rod. In the low side projections, Short is about 3–19° above horizontal and Long about 80–88° across the ±75 ms window. Let the reviewer know if the view disagrees or is unclear. A mismatch withholds a timing candidate. If you leave the midpoint unchecked the timing alone remains available.
5. **Find sudden sounds** scans the selected local clip for changes in the mix. The video starts paused and muted. Select a time to seek there. Mark a tear or pour only if it can be distinguished. The viewer never labels an event automatically. A flash, a nearby shout or another soldier's ramrod can all produce a peak.
6. To compare R02 and R03, mark consecutive flashes from the same shooter around the reload. Keep one take, load the other and verify the conditions. The table shows Long minus Short. A positive range for the full interval means the next shot came sooner in Short. If the range includes zero the comparison is unresolved. Distinguish the time before the hand approaches the face, time from hand to rod and remaining time to discharge. Do not infer the engine cause from one pair.
7. Save the JSON for measurements only. The export omits the video, waveform, filenames, profile and player names. A kept take stays in the current tab until forgotten or the page reloads. The study cannot verify which kit produced a clip. The current local revision is recorded separately. Examples remain marked as illustrations and cannot be paired with observations.

## How to reproduce

Use Node 22 or newer in the project root with the supported local DarthMod installation. The first command checks and rebuilds the isolated kit. The second refreshes the page using an already verified kit. The desk also runs the check alongside the linked studies. Playwright with Chrome is needed only for the browser test.

```powershell
node research/reload/check.cjs
node research/reload/report.cjs
node coordination/empire.cjs check
node research/reload/check-browser.cjs --preview
```

Output stays under `local/coordination/`. The two approved configurations are one independently verified pack, or that pack with all five setups. A matching dry Late settings header is optional. If absent, select cards manually. The builder verifies the 12 pack paths, every changed and unchanged column, all animation references, the five roster tables, labels and saved settings. Individual setups differ only at one Swedish key. The pack stays separate from movement M cards, firing A/B, Uppland, sound replacements and private casualty trials.

### Later attended session only

After a clean DarthMod baseline and with a pending movement request specifically for the reload study, the lead may deliberately run `node coordination/empire.cjs start movement reload`. This is a separate opt-in from `movement cards`. The short form cannot launch. Do not use a manual launcher for unattended testing. Use single-player custom land battles only. Leave other experiments off. Exit normally. If interrupted, use the [display recovery instructions](../../coordination/README.md).

Save at most one fresh Empire replay per setup during this session. The desk checks the map, terrain, player side, ordered rosters, starting strengths, rank-fire assignments, Can Skirmish state and selected unit fields. It reports order and clock counts separately. Duplicate or foreign lineups prevent a comparison. Group previews are identified separately. The page shows the last matching session only after a clean close and one matching receipt. Verify Late, camera, actual orders, discharges, sound and poses separately. An Empire replay file and a video serve different purposes.

## Measurements and limits

The lookup checks 22 known archives including the 14 DarthMod selections. The short motion appears in ten command fragments. Twenty-eight animation table names can reference these fragments. Among the 794 DarthMod land records, 685 link through at least one observed table definition, 537 through every observed definition for their table. The difference consists of 148 rider-sabre rows. The ordinary musket table accounts for 292 records. These counts describe possible references. The actual number of soldiers who play the motion is unknown. Personality references can also affect commanders and musicians. Both trial cards avoid all shared event overrides.

The method samples rigid bone poses at 20 Hz. It measures from the right hand to the head pivot, the first weapon root and a point 1.14 clip units along its local positive X axis. Barrel elevation uses the Y component of that axis. The head estimate includes positions within 0.04 units of the closest early approach. The barrel must reach a Y component of 0.94 for three samples, with thresholds 0.88 and 0.98 for sensitivity. Both landmarks allow an extra sample on each side. The nominal preparation end approximates the ramrod join, with two samples of latitude. The bands describe those choices. Camera projection, equipment variation, blending, playback speed changes or interruption can invalidate them.

A second implementation reconstructs all 230 standing samples with local rotation matrices and checks four scalar measurements against the quaternion reader. The [camera table](../../local/coordination/reload.html#angles) uses both sides, nine heading offsets in either direction, eight elevation angles, three distances and one parallel projection. It follows the projected closest approach before the projected barrel rises and holds the join at the nominal end. The midpoint check requires an angle within 35° of horizontal for Short or at least 65° up for Long over the whole timing window, rounding outward to sample times.

At ±75 ms, the 192 views within 5° of broadside and up to 20° above level all agreed. Across all 2,176 projections the time bands alone returned 1,114 correct, seven wrong and 1,055 unresolved results. All seven false matches came from views at least 60° up. Requiring the midpoint excluded those seven along with 45 correct results. At ±25 ms even that check retained eleven wrong results. Avoid high views. These counts describe the test geometry and assume visibility. They are not accuracy estimates on real footage.

The body gap across 22 joints from either preparation into either standing ramrod motion is under 0.009 clip units. Chaining the two preparations gives a gap above 0.19. That makes alternatives a plausible interpretation. The unused 4.70 s preparation has a gap above 0.154 into both strokes. The study keeps it out. The 1.40 s and 0.70 s ramrod actions both join the return to ready closely. The number of repetitions and timing of the next shot remain unknown.

[Compare the cue times](../../local/coordination/reload.html#sounds). Installed tear, pour and clothing times of 5.412, 6.509 and 10.936 s exceed the short preparation. The long option has no corresponding event file in this lookup. Runtime event selection and time scaling remain open. The **Uniform** example scales all six markers so the last falls one sample before the end. **Gesture** sets preparation just after the blend, interpolates the two grips up to hand-to-head minimum and tries the pour on the first subsequent approach within 0.15 units of the weapon root. Both retain order and IDs. No proposed event times are installed or packed. The gesture model brings the tear nearer the head. Uniform brings the pour slightly nearer the root. Neither result establishes which sound is correct. The kneeling references are contextual. Both stock and DarthMod select the fast preparation in the ordinary musket fragment. The longer kneeling preparation is an alternative in the M11 study.

Sound scanning is optional. The browser locally decodes a supported clip up to 60 seconds and 64 MiB at 24 kHz. It sums power across channels before comparing 10 ms bins of full-band energy and sample differences. A candidate needs a 9 dB rise over a recent median and 4 dB over the two preceding bins. Very low bins and changes less than 90 ms apart are suppressed. The 12 strongest changes in the window are offered for review. Audio and picture durations more than 80 ms apart disable suggestions. Matching durations cannot guarantee synchronization. Mark times manually if decoding fails or the clocks differ.

For two flashes each marked within ±e, the interval allows ±2e. The difference of two intervals allows twice the sum of their individual mark uncertainties. The total uses only the outer timestamps, so internal uncertainties do not multiply. There is no scoring across a game speed change. For sound comparisons the hand and rod marks define a local linear clock. Only cues between them are projected. A close match allows two mark errors and says nothing about emitter identity.
