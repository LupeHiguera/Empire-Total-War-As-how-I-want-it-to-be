# Between volleys

Open the [local motion study](../../local/coordination/musket.html) after the offline checks. Pick **Standing preparation 1**, then **Standing shot** and **Kneeling ramrod**. The yellow circles and orange diamonds are sound cues attached to a motion. The white line marks its nominal end. Select any marker to see its position in milliseconds. No audio plays.

## The reload question

A shot has several independent requirements. The unit must have a valid order and a firing group. The soldier must be able to take part and finish reloading. Empire also chooses a motion, blends into it and may play sound cues. A short pose can repeat. A long sound schedule can extend into another action. A shorter animation therefore cannot promise an earlier shot.

- The standing and kneeling firing clips have muzzle positions and an equipment rattle. Neither has a fire time tag. The rattle cannot establish when a projectile left the weapon.
- One standing preparation lasts 4.90 seconds. The cartridge tear at 5.412, powder pour at 6.509 and last clothing sound at 10.936 all have timestamps after that clip ends. The other standing preparation lasts 6.50 seconds and has no matching sound-event file in this lookup. Check which movement plays before judging any of those sounds.
- DarthMod lists two kneeling ramrod clips under one command. The 1.10 second entry has a ramrod marker at 202 ms. The 0.40 second entry has no matching trigger file here. Both use the ramrod equipment directive. The installed data cannot tell us which one the engine chooses or how many times it repeats.

[Watch the barrel rise](../../local/coordination/reload.html) puts both standing preparations on the same clock. At 3.50 seconds the short motion is at about 18° and the long one at about 81°. The [separate R cards](../reload/README.md) each select a single preparation while retaining the original sound references. The reviewer compares local clip timings and optional audio marks. Measure the next shot separately.

The [private trials](TRANSITIONS.md) keep the firing flag, weapon, training, movement fields and ammunition unchanged. Test the original unit and private motion Control separately first. Compare one blend change at a time. Compare the two kneeling entries only if the unit visibly kneels. Never combine a motion test with a firing flag, alternate entity, spacing or casualty pack. Each can replace the same regiment record even if their archive paths differ.

Useful observations are the order, the turn, the first soldier aiming, first muzzle flash, start of reloading, ramrod appearances, return to ready and next discharge. A gap before the first aim calls for the [formation comparison](../responsiveness/FORMATION.md). A visible snap after the first shot suggests checking the blend. A silent ramrod needs the motion and audio compared together. Save the outcome with build identity. Leave a missing or unobservable phase unscored.

## What the reader checks

The tool resolves the matching core and unit-pack musket fragment, the common death fragment, the base animation files, marker text and base or patch triggers. It reads only the named installation sources. It uses the patch copy in a comparison when one exists and checks the base timing independently. Runtime priority remains unverified.

The supported build contains 577 command references to 557 distinct clips in these fragments. Of those paths, 404 have binary sound events and 151 have neither individual markers nor event files. Two have marker text without a matching trigger file. The trained standing death numbered 3 has one unnamed marker among ten, and the left half-turn has three unnamed markers. The tool does not guess missing sounds. The parser retains whole-second markers, including the initial footsteps at zero in two running clips.

All 2,570 timed events match the corresponding text timestamps. Across 231 paths with both base and patch files, 682 event numbers differ. The event identifiers alone cannot establish which sample was heard. The study flags eight timestamps after the nominal end of six clips. Five are more than a 50 ms sample past the end. Retiming them without a live comparison could interrupt a longer sequence.

## Optional private casualty comparison

If the separate local casualty project is present, the study compares its paired Control and Trial directly. It verifies both hashes, the two authorized unit rows, the private table, all 102 action references, the nine changed clips and their private sound-event files. The clips must preserve their rig, exact entry pose, duration and impact information. All 48 trigger entries on those clips must match the patch bytes. This comparison uses no individual shared-path overrides.

The landing study samples joint positions at 20 Hz and records the earliest time both the hips and upper spine pass below two chosen heights. It subtracts the heavy body cue time. Negative values mean the pose came first. The three threshold pairs test whether a result depends on the definition of settling. The first such pose is a measurement convention. It cannot determine audible synchronization, true ground contact or wound selection.

The close-pass study measures body and musket centre lines against eight vertical lines of height 1.8 around the original position. It compares a file pitch of 0.85 with 1.10, keeping rank spacing at 2. The musket line extends from −0.38 to 1.14 along the first weapon root's local X axis. The neighbouring lines can stand still or move in positive Z at a constant 1.8 or 4.1 clip units per second. These are sensitivity tests. The engine can steer, stop, blend or transform root motion. A close pass identifies a view to inspect for clipping. It does not prove physical contact.

### Does the body keep moving after the cue?

Open [After the landing cue](../../local/coordination/musket.html#settling) when the private pair is available. Try **Charge**, **Run** and **March** from the same side. The two comparisons below use the same clip and marker as the first low pose above. They answer different questions.

**When does the pose last?** Track the pelvis, upper spine and both shoulder centres. The origins of the upper arms are farther apart than the collar joints and show the shoulder roll. Choose **Height** for vertical movement alone or **3D position** to include horizontal travel. Each point is compared with its own final position at tolerances of 0.03, 0.06 and 0.10 clip units. These are sensitivity settings, with no ground or collision model.

A bar runs from the last sample outside the tolerance to the first sample that stays inside through the final frame. A valid hold needs at least 150 ms of remaining coverage. A joint already inside throughout has no measured entry. The four-joint row requires all four to stay inside together. The view flags an earlier brief entry and keeps the time scale fixed across settings for each motion.

The six-setting table compares the smallest and largest absolute offsets compatible with each 50 ms bracket. It gives either side a closer result only if its largest possible gap is smaller than the other side’s smallest gap. Touching brackets count as overlap. Closeness to a sound trigger alone cannot establish natural motion.

**How much motion follows?** Start from the frame just before or just after the cue. Compare the next 250 ms using one scale across all nine motions. Pelvis travel is the horizontal distance between endpoints. Torso shift is the largest change in a spine or shoulder vector relative to the pelvis anywhere in that interval. Translation alone leaves that second measure at zero. Rotation can change it. The comparison excludes the hands, feet and weapon.

Three examples from the measured pair give useful shots to check during a future attended test.

- **Charge.** At 0.06 the sustained height interval for all four landmarks spans −21 to +29 ms in both versions. From 0.70 to 0.95 s the pelvis travels 0.008 clip units in Control and 0.232 in Trial. Watch for an overly rigid slide after the shoulder drops.
- **Run.** From 0.80 to 1.05 s the pelvis travels 0.286 and 0.303. Torso shift changes from 0.539 to 0.026. Compare the shoulder turn while the belt continues forward.
- **Chest check.** At 0.06 the Control briefly meets the height limit 450 ms before staying inside. Check the roll after the first low pose. The fold, chest check, reload and run put the sustained pose closer to the cue in Trial at all six settings.

The optional silent illustration opens paused at the selected marker only when its trial identifier, slot list, impact and landing times, lengths and sampled landmarks match. The check reads the embedded data without executing the illustration. It compares 5,892 coordinate values at the preview’s rounding precision. Drawn equipment and facial details are outside that comparison. An independent matrix traversal also verifies both motion sources, including the ranges and the 250 ms movement measurements. No motion tracks are included in the report.

## Local reproduction

Run with Node 22 or newer from the project root. Each of the first two commands accepts the Empire data directory as an optional first argument. The combined test desk also runs both in order.

```powershell
node research/animation/check-transition.cjs
node research/animation/check-cues.cjs
node research/animation/check-settling.cjs
node research/responsiveness/compatibility.cjs
node coordination/empire.cjs check
```

The standalone settling check uses synthetic movement and preview data. The cue check also runs it and compares the private motions when available. The optional browser test is `node research/animation/check-cue-browser.cjs` with Playwright and Chrome already available. The reports remain under `local/coordination/`. The reader exports measurements only and does not stage files, launch Empire, play sounds or change the profile.

## Bayonet steps and equipment

[The high attack](../melee/footwork/README.md) tests the same timing question on a two-second thrust. Three walking cues surround one equipment rattle. The rattle changes numeric ID between the installed base and patch tables while keeping its name and time. The [silent viewer](../../local/melee/footwork/index.html#events) separates that change from the impact marker, contact estimates and the onset of local project recordings.
