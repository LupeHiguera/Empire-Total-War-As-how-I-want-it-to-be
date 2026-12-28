# When should the line fire?

Open [the standalone comparison](index.html) locally. It runs without Empire, a server, downloads or network access. The exercise models the opening cycle of 36 muskets in three ranks. It never reads a save or sends orders to the game.

Both formations receive the same men, commands and threat. The reference can wait for every man to form, wait for every musket to load, admit only the front rank against a mounted target, or use an earlier AI that chooses a drill by time alone. Both lines check individual readiness and clearance at release. This compares design choices outside Empire.

## Seven useful comparisons

| Situation | What to try | Expected in this model |
|---|---|---|
| Cavalry charge | Toggle AI, Ranks and Volley. Inspect the late man in rank I. | AI and Volley release 31 at 1.1 s. Firing by rank releases 21 before the cutoff. The alignment reference misses the opening. |
| [Kneel under charge](index.html#blocked) | Leave AI on. Change travel time from 4 s to 3 s, then 6 s. | At 4 s a standing volley only has 12 clear lanes. The first rank fires at 1.1 s, kneels at 1.7 s and opens 12 lanes for the second release at 3.2 s. The revised AI fires 24. At 3 s both fire 12. At 6 s both fire 36. |
| Slow reloads | Select the first discharge in each event list. | The responsive line opens 5.5 s earlier but fires 32 muskets to the reference's 35. Speed has a cost. |
| [One late man](index.html#trade) | Select rank II, file 5 on both sides at 4.7 s. | He finishes loading at 3.9 s and aiming at 4.6 s. The revised order releases at 4.4 s and misses him. The earlier model fires at 4.7 s. Totals are 14 and 15. |
| Sudden charge | Compare two seconds of travel with one. | With two, the first 12 fire by rank and the remaining 24 switch to a volley. With one, the replacement order cannot arrive in time. The second rank keeps its existing signal. |
| Straight files | Turn off kneeling, then turn on staggering. | Straight, standing files obstruct the rear ranks. Either clearance assumption can change the result. |
| Officer losses | Allow withdrawal, then manually request a volley. | A shaken line may request withdrawal. A manual order takes priority. The model stops at the request and never predicts an escape. |

The totals cover the full opening. Move the clock to see readiness at one instant. Select a man and use the arrow keys to inspect neighbors. Research switches limit the drills available independently of the choice between AI and player control.

## Decision rules

- Training, morale and the surviving share of two officers and six NCOs contribute 35%, 25%, 20% and 20% to a design score. The staff counts are illustrative and separate from the 36 muskets. Losses here affect command timing and grouping only.
- Every 0.1 simulated seconds the AI compares **current** time to contact with the time needed for remaining ranks. It reserves the last 0.6 seconds for melee and avoids sending a replacement order that would arrive too late. A halted horse alone does not trigger a volley.
- If the full sequence would run out of time, the AI checks which ranks could see past the one in front. With straight files and kneeling enabled, two sequential ranks can beat a volley that has only the front rank clear. An existing rank signal can stand when its release fits and switching offers no extra lanes. A volley already signalled stays committed through the closing approach. Hold, withdrawal eligibility, learned drills and manual orders are checked first.
- The lane forecast only projects the geometry of a kneeling rank. A musket that missed its shot never opens a lane. When only the front can shoot and the line as a whole meets the volley readiness threshold, the ready men in front can fire by rank on that signal. This avoids adding a wait for a second readiness threshold.
- A group waits for a signal, then aims for 60–90% readiness depending on the score. After a short grace period or with contact imminent it can release a smaller ready group. No deadline bypasses individual formation, reload, aim, lane or contact checks. Late men wait for a future cycle outside this exercise.
- The optional withdrawal needs AI control, permission, morale below 30, a score below 0.4 and time for the signal plus 1.5 seconds within an eight-second approach. Explicit Hold always suppresses fire. An unavailable firing drill falls back to the learned one, or to Hold if neither is learned.
- The diagram uses straight, parallel lanes. File centers are 0.85 units apart, stagger offsets are one third of that, and a standing friendly within 0.182 units of a lane blocks release. A moving soldier conservatively occupies the intended lane. Optional kneeling clears the lane 0.6 seconds after that soldier fires by rank. Actual target angles, animation and collision geometry can differ.

## What needs a battle

The player reported all three ranks of Österbottens firing against Russian horse in two Late openings with **Can Skirmish** enabled. No individual shot count or synchronized release was measured. The timings above are hypothetical. The regular observer has yet to establish reliable per-man readiness or control of a live firing drill.

The next useful comparison keeps the target, unit, angle and drill fixed while changing **initial alignment**. Compare a preformed line with the same regiment finishing a short move. From a side view record halt, last soldier in place, first aim, first visible discharge per rank, kneeling, standing reload and contact. Leave unseen events blank. Separate a never-moved control from a halt after firing so reloads do not masquerade as alignment delay.

## Checks

Run `node research/doctrine/check.cjs` from the project root. Node executes the model embedded in the page, checks the examples and audits 1,600 seeded situations for duplicate shots, late discharges and obstructed lanes. No installation is needed.

The same command compares both AI policies in 2,892 matched situations. The first 792 vary immediate and delayed cavalry charges, staggering, kneeling, 2–12 seconds of approach, three training levels and three initial readiness patterns. Another 2,100 seeded cases vary formation, reloads, command losses, morale, training and infantry or cavalry approaches. They deliberately favour blocked files and kneeling to exercise the change. They do not estimate the frequency of situations in the game.

| Opening in this model | More shots | Same | Fewer | First shot earlier | First shot later |
|---|---:|---:|---:|---:|---:|
| 792 fixed comparisons | 31 | 760 | 1 | 5 | 0 |
| 2,892 combined | 304 | 2,570 | 18 | 88 | 0 |

In the combined sample the earlier AI reversed its own signal in 21 situations. The new AI did so in none. No opening that previously produced a shot lost all its shots. First-shot times compare cases in which both lines fired. The counts measure release opportunities. A hit, a kill, sustained fire and the ability to change a live drill all need other evidence.

Optional `node research/doctrine/check-browser.cjs` verifies controls, keyboard navigation, event seeking, playback and eleven widths from 320 to 3,840 pixels when Playwright and a local Chromium browser are already available. Set `CHROME_PATH` for another installed binary. Add `--preview` for two local images of the kneeling example.
