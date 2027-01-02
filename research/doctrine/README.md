# When should the line fire?

Open [the standalone comparison](index.html) locally. It runs without Empire, a server, downloads or network access. The exercise models the opening cycle of 36 muskets in three ranks. It never reads a save or sends orders to the game.

Start with [Last call](index.html#rally). Each formation opens with four shots at 3.0 seconds. At 7.1 seconds, four more men from the front join the second rank on one side. The two lines end on 10 and 6 shots. **The first flash time in each rank is identical.** [Compare the light pulses](../contact/index.html#rally) to see why observing only the first shot could miss the difference.

[Can one man fire late?](#one-late-shot) tests a second option for the same exercise. Inspect a full rank pause alongside a single conditional shot.

For a controlled short move, [compare one late file](#one-late-file) and test a bounded wait for a rear lane.

## Eleven useful comparisons

| Situation | What to try | Expected in this model |
|---|---|---|
| Cavalry charge | Toggle AI, Ranks and Volley. Inspect the late man in rank I. | AI and Volley release 31 at 1.1 s. Firing by rank releases 21 before the cutoff. The alignment reference misses the opening. |
| [Kneel under charge](index.html#blocked) | Leave AI on. Change travel time from 4 s to 3 s, then 6 s. | At 4 s a standing volley only has 12 clear lanes. The first rank fires at 1.1 s, kneels at 1.7 s and opens 12 lanes for the second release at 3.2 s. The revised AI fires 24. At 3 s both fire 12. At 6 s both fire 36. |
| Slow reloads | Select the first discharge in each event list. | The responsive line opens 5.5 s earlier but fires 32 muskets to the reference's 35. Speed has a cost. |
| [One late man](index.html#trade) | Select Steady. Step twice with **+**. | Rank II, file 5 finishes loading at 3.9 s. The group waits from 4.4 s to 4.6 s while he finishes aiming. The opening gains one shot, 15 to 14. |
| [Last call](index.html#rally) | Inspect rank I, file 1. Check the call and the second gold button in his row. | He misses the first release at 3.0 s, hears the signal at 5.7 s and finishes aiming at 5.9 s. He joins the 7.1 s release. The man behind him stays blocked. |
| [Too soon](index.html#early) | Compare the order changes after the cavalry turn. | Time alone reverses its signal and eventually fires 28. The new AI fires 27. Its earlier second release still costs a shot. |
| [Early contact](index.html#pressure) | Inspect the cutoff, then enable the half-second allowance. | A 0.1 s pause brings 19 shots against 18 on schedule. Contact 0.4 s early leaves 10 against 18 before the revised cutoff. The cautious option cancels the pause and keeps 18. |
| [Narrow escape](index.html#reserve) | Keep **Earlier by** at 0.6 s. Raise **Plan allowance** from 0.5 s to 0.6 s. | In shuffled case 413, the last 21 shots coincide with the cutoff at 6.8 s and all miss it. Dropping the pause lets 20 fire at 6.6 s. The score rises from 10 to 30 against the earlier AI’s 29. |
| Sudden charge | Compare two seconds of travel with one. | With two, the first 12 fire by rank and the remaining 24 switch to a volley. With one, the replacement order cannot arrive in time. The second rank keeps its existing signal. |
| Straight files | Turn off kneeling, then turn on staggering. | Straight, standing files obstruct the rear ranks. Either clearance assumption can change the result. |
| Officer losses | Allow withdrawal, then manually request a volley. | A shaken line may request withdrawal. A manual order takes priority. The model stops at the request and never predicts an escape. |

The boards show the selected instant. The totals cover the whole opening. Select a soldier and use the arrow keys to inspect his neighbours. **Who fired in each rank?** lists each release with a count. **Delay pattern** redistributes the same initial delays without moving the men. Draw zero restores the original assignment.

The references can wait for alignment, wait for loading, admit only the front against horse, choose by time alone or check firing lanes without the last call. The final two references keep the previous automatic decisions available for direct comparison. Both sides obey manual orders.

## Decision rules

- Training, morale and the surviving share of two officers and six NCOs contribute 35%, 25%, 20% and 20% to a design score. The staff counts are illustrative and separate from the 36 muskets. Losses here affect command timing and grouping only.
- Every 0.1 simulated seconds the AI compares **current** time to contact with the time needed for remaining ranks. It reserves the last 0.6 seconds for melee and avoids sending a replacement order that would arrive too late. A halted horse alone does not trigger a volley.
- If the full sequence would run out of time, the AI checks which ranks could see past the one in front. With straight files and kneeling enabled, two sequential ranks can beat a volley that has only the front rank clear. An existing rank signal can stand when its release fits and switching offers no extra lanes. A volley already signalled stays committed through the closing approach. Hold, withdrawal eligibility, learned drills and manual orders are checked first.
- The lane forecast only projects the geometry of a kneeling rank. A musket that missed its shot never opens a lane. When only the front can shoot and the line as a whole meets the volley readiness threshold, the ready men in front can fire by rank on that signal. This avoids adding a wait for a second readiness threshold.
- A group waits for a signal, then aims for 60–90% readiness depending on the score. After a short grace period or with contact imminent it can release a smaller ready group. No deadline bypasses individual formation, reload, aim, lane or contact checks.
- The optional withdrawal needs AI control, permission, morale below 30, a score below 0.4 and time for the signal plus 1.5 seconds within an eight-second approach. Explicit Hold always suppresses fire. An unavailable firing drill falls back to the learned one, or to Hold if neither is learned.
- The diagram uses straight, parallel lanes. File centers are 0.85 units apart, stagger offsets are one third of that, and a standing friendly within 0.182 units of a lane blocks release. A moving soldier conservatively occupies the intended lane. Optional kneeling clears the lane 0.6 seconds after that soldier fires by rank. Actual target angles, animation and collision geometry can differ.

### The last signal before contact

Only the AI with both drills learned can call earlier ranks or add a pause. It has to see the enemy closing. It cannot act on a future change of course. Neither change delays the first discharge.

1. If a rank fires a partial group, remember the men who missed it. When a rank interval plus a signal delay reaches the time left before bracing, the AI can send a conditional call. Both groups need a possible clear lane before bracing. The forecast counts only kneels already ordered. A man has to receive the call in time. He remains standing, occupies his lane and still needs to form, reload, aim and see past every friendly ahead.
2. A called man can join one final release within a rank interval of bracing. The main group must be able to fire on its own. A rank with another possible signal still to come holds the extra men back. This matters because a switch to a volley can take less time than a full rank interval.
3. If a clear man in the main group is already finishing his aim, the group can pause once. It uses elapsed preparation and an upper bound on aiming time. The budget is 0.2–0.4 s depending on cohesion and shrinks as contact approaches. It does not wait for a man who is still moving or loading. Every musket fires at most once.
4. **Earlier by** scores the existing plans against a different deadline. Only shots strictly before bracing count. This slider never informs the AI. Enable **Allow for early contact** to change the plan itself. **Plan allowance** runs from 0.5 to 1.0 s in tenths and can shorten or cancel the final pause. It cannot rescue a shot that was already too late without the pause.

The standard pause leaves at least 0.3 s before bracing. With the option enabled, a delayed release must leave the allowance plus one more 0.1 s step. For example, a 0.5 s allowance requires 0.6 s of room. The extra step excludes a shot exactly on the deadline. The 0.6 s reserved for melee stays fixed. In Narrow escape, move contact 0.8 s earlier. Even a full second of allowance leaves only 10 shots on both sides because the unpaused release misses that deadline too.

The signal delay represents travel through the line. Calls to different ranks can overlap. A call promises only permission. In the original 2,892 cases, 317 of 1,280 calls added no shot. In the shuffled set, 96 of 476 did the same. Men might still be loading or their signal might arrive after the group fired. These are simulated decisions. They do not trigger in-game audio.

## One late file

Run `node research/doctrine/check-alignment.cjs` from the repository root. Open `local/coordination/alignment.html` or choose **Should the line wait for one man?** in the local field report after the shared checks. The standalone page includes the same drill model as this study. Its timing exercise works without Empire or a recording.

The clock starts at a fire order with the main body halted and the target in range. Move a single loaded man in file 6 from the start to any tenth through 8 seconds. The other 35 retain their positions and load schedules across all 81 arrivals. Training, morale and threat stay fixed within each comparison.

- **A · Already formed** places the test man on the line at zero.
- **B · Wait for all** allows everyone to prepare but blocks release until the last arrival.
- **C · Ready ranks** uses the responsive rule in the main study. Each man must still be aimed and clear.
- **D · Clear the file** adds one decision for the AI. Once the first rank has fired, a late man in rank II may be blocking a ready man in rank III. If the second rank can fire and kneel, it can wait up to three tenths for him. He must be in position, loaded, aiming, clear ahead and within three ticks of the drill’s maximum preparation time. The original budget cannot restart. A closing threat cancels this pause. It cannot stack with the closing pause on the same release.

Try these links by appending the fragment to the local page address.

| Experiment | A · B · C · D shots | What the difference means in this model |
|---|---|---|
| `#file` · Open a rear lane | 36 · 36 · 34 · 36 | C and D start at 1.1 s. D waits from 3.2 to 3.4 s for file 6. He kneels at 4.0 s and the man behind him fires at 5.5 s. Select that rear man to compare all four lines. |
| `#charge` · Cavalry closing | 36 · 0 · 35 · 35 | The last arrival at 3.4 s meets the brace cutoff. Tap **−** once and B fires 35 at 3.3 s. Arrival is separate from being aimed. |
| `#lane` · Kneel under charge | 24 · 23 · 23 · 23 | The late front man answers a later call at 3.2 s. His scheduled kneel falls beyond the firing window. |
| `#reload` · Slow loaders | 27 · 30 · 24 · 24 | Waiting gives other men time to load. Set the loaders to zero and the totals become 36 · 33 · 33 · 33. |
| `#surprise` · Sudden charge | 24 · 12 · 23 · 24 | This example deliberately permits D to pause against halted horse. Its second release lands at 2.9 s. With contact 0.5 s early the cutoff also falls at 2.9 s, leaving D with 12 while C keeps 23. Clear the checkbox and D keeps 23 at either deadline. |

The default declines the extra pause against mounted targets, even stationary riders. In a stress test with five command profiles, all twelve files and six arrival offsets close to rank II’s scheduled release, the pause gained shots on 120 of 360 stationary infantry cases. The mounted guard forgoes the same gains against 360 halted cavalry cases. Across **2,160** sudden charges with one to six seconds of travel after the turn, the optional pause improved 264 on-time plans. When the same plans were scored half a second early, 232 improved but 40 lost shots, for a net loss of 100. The protected rule matched C in every mounted comparison. The study selects timing boundaries on purpose. These fractions cannot estimate battle frequency or outcomes.

The automated check also sweeps 1,377 matched arrivals across 17 configurations, checking each firing lane, preparation time, kneel and strict cutoff. Counts include repeated controls. Run `node research/doctrine/check-alignment-browser.cjs --preview` after building to exercise the five experiments, soldier selection and real export route with two small, silent test clips at 17 layout widths. It uses the same local Playwright setup as the main study.

To observe actual movement, follow the [matched recording procedure](../contact/README.md#check-a-short-move). Manual aim marks describe barrels starting to level. The model reports completion of preparation. Neither establishes an internal engine timer. The extra decision is limited to the offline comparison and has no effect on the deployed mod or the other eleven scenarios.

## One late shot

Run `node research/doctrine/check-release.cjs` from the project root. This builds both local comparisons, including `local/coordination/release.html`. The field report calls this one **Can one man fire late?**. Each column here has the same late file. Letters differ from the alignment page.

| Column | Who waits |
|---|---|
| A · Wait for all | The line waits until every man has arrived. Loading and aiming can continue during the wait. |
| B · Ready ranks | The ordinary automatic rule uses its readiness threshold and checks each shooter’s lane. |
| C · Pause rank II | A brief wait for a man who can free the next rank. This comparison accepts the risk even with stationary horses. |
| D · One late shot | The ready men fire on schedule. One man has permission to finish his shot on the original signal. |

For D the first shot must already have happened. Only an automatic order with both drills learned, kneeling enabled and a stationary target can qualify. There must be exactly one eligible late man in the second rank. He must already have formed and loaded, be aiming with a clear lane, and be the obstacle in front of a prepared third rank man. The decision uses elapsed preparation and the maximum aim delay. Each tick checks his actual readiness and lane. Permission expires within three tenths, and an observed approach cancels it immediately. The next signal stays on the original clock. The usual closing response can still act later.

Use **Play** or the clock to inspect the ranks. A striped disc marks a planned discharge that missed the selected deadline. The map compares D with any of the other columns. Click a cell to set both sliders, or use their arrow keys. Changing the deadline scores the same orders. It never warns the men of a future turn.

| Local fragment | A · B · C · D | Watch |
|---|---|---|
| `#surprise` | 12 · 23 · 12 · 23 | With half a second less, the 2.9 s deadline excludes the whole paused rank. Change the slider to 0.4 s and both C and D reach 24. |
| `#cancel` | 12 · 23 · 24 · 23 | At 3.0 s the horses move just as aim completes. D cancels the extra shot. C still releases its rank on the normal order. |
| `#file` | 36 · 34 · 36 · 36 | D fires eleven at 3.2 s and one at 3.4 s. He kneels at 4.0 s. Rank III fires at 5.3 s, two tenths before C. |
| `#charge` | 0 · 35 · 35 · 35 | The final arrival lands exactly at the brace cutoff. A tenth earlier, A reaches 35. |
| `#lane` | 23 · 23 · 23 · 23 | Straight files restrict who can see past a standing man. |
| `#reload` | 30 · 24 · 24 · 24 | With eight men still loading, waiting can help. |

With 0.5 s less time, the 2,160 sudden turns give C 232 gains and 40 losses against B, a net loss of 100 shots. D has 200 gains and no losses against B, a net gain of 296. D can still lose to C, as the cancellation example shows. The 360 stationary infantry and 360 stationary horse examples each give D 120 gains against B. These are targeted cases near a timing boundary. They cannot estimate how often a situation occurs in actual battles.

**D against C directly.** With the half-second shift D gains 444 shots across 40 plans, gives up 48 across 32, and ties the other 2,088. Those 396 additional discharges are concentrated in very few cases. With the original deadline D gives up 64 shots overall. At a full second early it gives up 56. Moving the deadline past another cluster of shots can change which option wins. Select a time under **One late shot against a rank pause** to compare all eleven cutoffs without adding the same plans together.

The mixed series seeds 1,632 more draws with one to twelve unfinished reloads. It excludes 283 draws that put both delays on the same man, leaving 673 turns, 341 foot and 335 stationary horse plans. At the same earlier cutoff D gains 14 shots in nine of the 673 turns, with no losses against B. These counts exclude casualties, accuracy and subsequent cycles. No live order, shot permission or engine patch is provided.

The checks compare all 36 shot times with B and check readiness, kneeling, line of sight, order timing, canceled permissions and duplicate shots. `node research/doctrine/check-release-browser.cjs --preview` exercises six scenarios in a local headless browser with Playwright, tests all three map choices and saves two private previews.

## What needs a battle

The player reported all three ranks of Österbottens firing against Russian horse in two Late openings with **Can Skirmish** enabled. No individual shot count or synchronized release was measured. The timings above are hypothetical. The regular observer has yet to establish reliable per-man readiness or control of a live firing drill.

The next useful comparison keeps the target, unit, angle and drill fixed while changing **initial alignment**. Compare a preformed line with the same regiment finishing a short move. From a side view record halt, last soldier in place, first aim, first visible discharge per rank, kneeling, standing reload and contact. Leave unseen events blank. Separate a never-moved control from a halt after firing so reloads do not masquerade as alignment delay. Record all visible flashes in a rank within the opening, including any later front flashes. Use the [video reviewer](../contact/README.md) to mark the end of the opening and exclude a later cycle.

## Checks

Run `node research/doctrine/check.cjs` from the project root. Node executes the model embedded in the page. It checks the examples and 1,600 seeded situations, then compares the same men with the same approach, morale, officers and drill settings. The checks reconstruct firing lanes and verify readiness, signal arrival, blocked files, command precedence, the original first shot and the time available to brace.

The first 792 comparisons vary immediate and delayed cavalry charges, staggering, kneeling, 2–12 seconds of approach, three training levels and three initial readiness patterns. Another 2,100 seeded cases vary command losses, morale, training and infantry or cavalry approaches. These deliberately favour blocked files and kneeling. The separate 1,188 cases use 99 shuffled assignments with 12 travel times each. These samples exercise the decisions and do not predict how often situations occur in Empire.

| Opening shots in the model | More | Same | Fewer |
|---|---:|---:|---:|
| Original 2,892 · earlier AI vs time alone | 304 | 2,570 | 18 |
| Original 2,892 · last call vs time alone | 802 | 2,087 | 3 |
| Original 2,892 · last call vs earlier AI | 679 | 2,213 | 0 |
| Shuffled 1,188 · earlier AI vs time alone | 69 | 1,110 | 9 |
| Shuffled 1,188 · last call vs time alone | 305 | 877 | 6 |
| Shuffled 1,188 · last call vs earlier AI | 285 | 903 | 0 |

The earlier AI and last call have the same first discharge and drill orders in all 4,080 situations. Compared with time alone, the first shot came earlier in 88 original and 21 shuffled cases and later in none. The AI avoided 21 and 12 reversals of its own signal respectively. The earlier AI produced 51,359 and 19,872 shots. Last call produced 54,109 and 21,118. Called men accounted for 2,704 and 1,201 shots. The main groups paused 41 and 42 times. These totals measure opportunities to fire. They cannot establish hits, casualties, sustained performance or live engine control.

**Uncertainty matters.** Move contact 0.5 s earlier and the standard pause loses to the earlier AI in 8 original and 4 shuffled cases. A 0.5 s allowance eliminates those losses through that shift. At 0.6 s early, it loses in one shuffled case. Here is the cost of a larger allowance across both samples. Each column counts plans that fire fewer shots than the earlier AI at the specified shift. No allowance in this table lost a comparison between 0 and 0.5 s early.

| Plan allowance | Shots on schedule | 0.6 s early | 0.7 s | 0.8 s | 0.9 s | 1.0 s |
|---|---:|---:|---:|---:|---:|---:|
| 0.5 s | 75,202 | 1 | 6 | 10 | 18 | 9 |
| 0.6 s | 75,195 | 0 | 1 | 8 | 17 | 9 |
| 0.7 s | 75,183 | 0 | 0 | 2 | 10 | 9 |
| 0.8 s | 75,177 | 0 | 0 | 0 | 5 | 5 |
| 0.9 s | 75,165 | 0 | 0 | 0 | 0 | 0 |
| 1.0 s | 75,163 | 0 | 0 | 0 | 0 | 0 |

An allowance of 1.0 s gives up 39 on-schedule shots compared with 0.5 s. At 0.9 s the sample also happens to have no losses at 1.0 s early. The rule itself only protects the chosen interval. The same case can recur across columns. These shifts score a fixed plan and do not simulate fresh AI decisions during an accelerating charge.

Run `node research/doctrine/check.cjs --all-allowances` to rebuild each of the 24,480 plans and independently count the shots at eleven cutoffs per plan. The quicker check reuses an unpaused 0.5 s plan at intermediate settings when shrinking the pause budget cannot change that decision. It always reruns the full second.

Open **Revisit the cases** to try the 18 original and 9 shuffled situations where the earlier AI fell behind time alone. Every situation has a stable link, including [case 876](index.html#case-876) and [shuffled case 51](index.html#draw-51). The list also retains examples where the new AI still falls short.

Of the 679 and 285 gains over the earlier AI, **638 and 243 had unchanged first shots in every rank**. Run `node research/contact/check-doctrine.cjs` to test 83 synthetic scans against the individual plans. A detected light can stand for many muskets. Even when the first times coincide, a later flash in the same rank may distinguish two plans.

Optional `node research/doctrine/check-browser.cjs --preview` verifies controls, keyboard navigation, event seeking, case links, playback and 17 widths from 320 to 3,840 pixels. It needs an existing Playwright installation and local Chromium browser. Set `CHROME_PATH` for another installed binary. The preview images stay under `local/coordination/`.
