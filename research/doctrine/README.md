# When should the line fire?

Open [the standalone comparison](index.html) locally. It runs without Empire, a server, downloads or network access. The exercise models the opening cycle of 36 muskets in three ranks. It never reads a save or sends orders to the game.

Start with [Last call](index.html#rally). Each formation opens with four shots at 3.0 seconds. At 7.1 seconds, four more men from the front join the second rank on one side. The two lines end on 10 and 6 shots. **The first flash time in each rank is identical.** [Compare the light pulses](../contact/index.html#rally) to see why observing only the first shot could miss the difference.

## Ten useful comparisons

| Situation | What to try | Expected in this model |
|---|---|---|
| Cavalry charge | Toggle AI, Ranks and Volley. Inspect the late man in rank I. | AI and Volley release 31 at 1.1 s. Firing by rank releases 21 before the cutoff. The alignment reference misses the opening. |
| [Kneel under charge](index.html#blocked) | Leave AI on. Change travel time from 4 s to 3 s, then 6 s. | At 4 s a standing volley only has 12 clear lanes. The first rank fires at 1.1 s, kneels at 1.7 s and opens 12 lanes for the second release at 3.2 s. The revised AI fires 24. At 3 s both fire 12. At 6 s both fire 36. |
| Slow reloads | Select the first discharge in each event list. | The responsive line opens 5.5 s earlier but fires 32 muskets to the reference's 35. Speed has a cost. |
| [One late man](index.html#trade) | Select Steady. Step twice with **+**. | Rank II, file 5 finishes loading at 3.9 s. The group waits from 4.4 s to 4.6 s while he finishes aiming. The opening gains one shot, 15 to 14. |
| [Last call](index.html#rally) | Inspect rank I, file 1. Check the call and the second gold button in his row. | He misses the first release at 3.0 s, hears the signal at 5.7 s and finishes aiming at 5.9 s. He joins the 7.1 s release. The man behind him stays blocked. |
| [Too soon](index.html#early) | Compare the order changes after the cavalry turn. | Time alone reverses its signal and eventually fires 28. The new AI fires 27. Its earlier second release still costs a shot. |
| [Early contact](index.html#pressure) | Inspect the cutoff, then enable the half-second allowance. | A 0.1 s pause brings 19 shots against 18 on schedule. Contact 0.4 s early leaves 10 against 18 before the revised cutoff. The cautious option cancels the pause and keeps 18. |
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
4. The **earlier contact** slider moves the deadline alone. It counts planned discharges strictly before bracing would begin. It never tells the AI what will happen. The separate **half-second allowance** changes the plan by shortening or cancelling the extra pause. It protects only the time added by that pause.

The standard pause reserves at least 0.3 s between the delayed release and bracing. The cautious one leaves at least 0.6 s, enough to keep a delayed shot strictly before a cutoff moved 0.5 s earlier at this model's 0.1 s resolution. Neither setting changes the 0.6 s reserved for melee.

The signal delay represents travel through the line. Calls to different ranks can overlap. A call promises only permission. In the original 2,892 cases, 317 of 1,280 calls added no shot. In the shuffled set, 96 of 476 did the same. Men might still be loading or their signal might arrive after the group fired. These are simulated decisions. They do not trigger in-game audio.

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

**Uncertainty matters.** Keep the plans fixed and score them with contact 0.5 s earlier. The standard pause now loses to the earlier AI in 8 original and 4 shuffled cases. With the cautious option there were zero such losses at every tested shift from 0 to 0.5 s. Its on-time totals fell to 54,095 and 21,107. Both results depend on the timing model.

Open **Revisit the cases** to try the 18 original and 9 shuffled situations where the earlier AI fell behind time alone. Every situation has a stable link, including [case 876](index.html#case-876) and [shuffled case 51](index.html#draw-51). The list also retains examples where the new AI still falls short.

Of the 679 and 285 gains over the earlier AI, **638 and 243 had unchanged first shots in every rank**. Run `node research/contact/check-doctrine.cjs` to test 83 synthetic scans against the individual plans. A detected light can stand for many muskets. Even when the first times coincide, a later flash in the same rank may distinguish two plans.

Optional `node research/doctrine/check-browser.cjs --preview` verifies controls, keyboard navigation, event seeking, case links, playback and 17 widths from 320 to 3,840 pixels. It needs an existing Playwright installation and local Chromium browser. Set `CHROME_PATH` for another installed binary. The preview images stay under `local/coordination/`.
