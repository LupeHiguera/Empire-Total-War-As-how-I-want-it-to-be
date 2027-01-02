# Two infantry lines against cavalry

[Open the local comparison](../../../local/coordination/support.html) · [Shared report](../../../local/coordination/index.html) · [Order logic](rules.lua) · [Scenario adapter](trial.lua)

**When does the supporting line lose its chance?** Try **Long approach**. Toggle **Hold orders to 86 m**. Then try **Turn back** and compare **Fixed wait** with **Responsive**. The moving trace is a diagram. The order switches on fire at will for a whole unit. No test here can force a shot, choose a rank or tell whether a soldier obeyed.

## Why two units?

The historical single-player Brandywine scenario already has two distinct British line units with the same 80-man strength, 29.58 m declared width, experience, socket bayonets, rank drill and square capability. Its American general’s bodyguard has 16 riders. We can control these units separately using the scenario’s battle script interface. We have no verified equivalent for ordinary custom or campaign battles. This exercise also cannot switch the drill within one regiment. The [Swedish custom comparison](../../paired/README.md) remains a separate question.

The earlier tests observed one infantry unit at a time. In one frontal test the infantry received an attack order on entering range. The line then moved. A fresh comparison omits that order. Each line moves to its own waypoint, queues a last leg parallel to the other and receives guard mode. The mounted unit alone gets an attack order, queued against A. B is 38 m from A on the planned frontage, leaving 8.42 m between adjacent ends **if** the XML widths and final headings hold. The other 32 units are held in place with fire at will disabled. No unit is teleported.

The builder checks the distance from each reserve’s starting centre to both final legs. The smallest is about 48.3 m. That cannot establish a clear route from deployment, a visible target, no terrain obstruction or the absence of friendly fire. The initial layout is tight. Film should show whether the lines separate cleanly and end up facing the riders.

## A comparison that can expose the difference

In the **drawn** long approach, the riders are initially 134 m ahead of A and close at 8 m/s. The lines stand still, 38 m apart. These are controlled inputs. The riders are not replaying an earlier battle. Times start when the model first allows a range flag.

| Permission plan | No common hold, A / B | Hold to 86 m, A / B | With hold, complete windows |
| --- | --- | --- | --- |
| Earliest | 0 / 1 s | 6 / 6 s | Both |
| Fixed wait | 0 / 3 s | 6 / 9 s | A only |
| Responsive | 0 / 3 s | 6 / 7 s | Both |

With the hold off, fixed and responsive issue the same orders. With it on, B loses its sector at 10 s. Its 9 s order needs the sector through 11 s. Moving permission to 7 s gives B until 9 s with room to spare. The field still shows the permission outline when the opportunity disappears. A missing window does not prove a missed shot.

In **Straight charge**, the same 86 m problem starts at zero. **A still moving** lets B lead. **A in the way** shows the difference between a safety return and a well-positioned order. In **Turn back**, the early forecast fails when the riders change course. A later check can recover the opportunity.

### Does a short-range hold improve the result?

In the longer straight approaches, removing the hold is the simplest choice if the only aim is two uninterrupted opportunities. The new warning asks a narrower question. If the player wants to save the order for closer range, can a warning help when B is running out of time?

- **Fast riders** starts 129 m out at 12 m/s with the units 40 m apart. Both responsive units receive permission at 4 s under the ordinary hold. B loses the sector at 6 s, exactly at the required endpoint. With **Break hold on danger**, the common wait ends at 3 s and both windows finish in time.
- **Swerve and return** reverses the finding. The warning allows immediate orders but a sudden lateral movement interrupts B. Under the ordinary hold A receives the order at 1 s and B at 2.5 s, after the riders come back into its sector. Both windows then finish.

The reference set combines eight starting depths from 128 to 135 m, seventeen speeds from 4 to 12 m/s in 0.5 m/s steps and seven spacings from 35 to 41 m. All 952 cases use the same paths across all nine choices. The numbers below count paired clear windows.

| Opening | Earliest | Fixed | Responsive | Responsive pairs with separate order times |
| --- | --- | --- | --- | --- |
| No hold | 952 | 952 | 952 | 952 |
| Hold to 86 m | 946 | 366 | 946 | 684 |
| Hold with early warning | 952 | 366 | 952 | 684 |

The warning brings the lead order forward on 92 paths. It recovers six responsive pairs. This does not prove a closer shot is preferable. A more difficult set introduces irregular velocities, motion of the second unit, reversals and range dropouts. Under the same default settings only **475 of 1,200** paths give a clear or interrupted outcome for each line in both responsive plans. At least one order changed time in 121 of those 475. With early warning 35 changed to a pass, six to a failure, 192 passed in both and 242 failed in both. The other 725 paths include a missing order, a fallback or an unresolved window and are excluded from this comparison.

### The rule

1. Sample both centres and the riders together on a nominal 500 ms timer. Ask each line for its own range flag. In the diagram only, the flag requires a gap of at most 135 m from time zero. The missing-flag example also removes B’s flag for one sample. No diagram radius is used by the live script.
2. Require the current line centre to be within 0.75 m of each of the last four readings. Project the riders along the last planned march direction. Require more than 15.05 m of depth and a position inside a 35° half-angle, with 5 cm subtracted from the permitted lateral offset. Veto a near overlap when the other line’s centre is within 16.79 m of the finite line-to-rider segment. This uses half of the declared width plus 2 m. It cannot check individual files.
3. In the hold series, wait for at least one flag and a rider depth of 86 m or less ahead of A. A 60 m approach to either in-range unit or six continuous seconds with at least one flag also ends the hold. Losing both flags resets the timer before release. Once it ends the hold stays off. In the warning series, a qualifying projection from either otherwise ready line can lift the hold early. The order rules thereafter are identical.
4. The first eligible unit receives permission. A wins an exact tie. **Earliest** lets the other unit take its first opportunity. **Fixed** waits at least three seconds from the lead order. **Responsive** can shorten that wait when the riders would reach the depth or sector limit. It projects rider motion over the preceding 0.5 and 2 seconds separately. Either forecast can trigger the order. The horizon is another 0.5 s until the next decision, 2 s for preparation and 0.5 s of margin. Motion of the shooters does not count as rider speed.
5. An in-range unit failing a position test gets ordinary permission back within 60 m or after four continuous seconds in range, even during the hold. That fallback cannot start the second unit’s clock and earns no score. For each unit the first permission stays on, including if the riders turn.
6. After all decisions, check each opening at the order and every half second through the endpoint. A failure interrupts that window. Insufficient follow-up leaves it unknown. Later opportunities, formation changes, kneeling, muzzle flashes, reloads, hits and casualties are outside this score.

The green portion of each bar marks a complete window. Rust stripes show an interrupted one. The faint track marks eligibility. Time runs left to right. The dark vertical cursor follows the diagram. The dashed forecast uses a projected rider position, never a future sample. Movement history can miss a turn, another line can move and a range flag can disappear without warning.

## What the checks show

At default geometry without the common hold, the 91 straight paths pair 13 depths from 60 to 120 m with seven speeds from 2 to 14 m/s. **Earliest** and **Responsive** each give both units two clear seconds on 73 paths. **Fixed** gives 42. Responsive separates the orders on 61 of those 73 paths and keeps the full three seconds on 35. On the 91 turn-back examples, fixed succeeds where responsive fails 19 times. These counts describe the chosen grid. They do not estimate success rates in Empire.

The 86 m boundary allows 1 mm for numerical rounding. As a sensitivity check, translating both map axes by 7 cm before rounding positions to 32-bit floats used to shift the ordinary held responsive order by a half-second in 56 of the long cases and change six scores. With the tolerance, all nine treatments reproduce their original orders and scores on that translated set. This checks one rounding problem. It cannot remove sensitivity to inputs close to other thresholds or establish how Empire stores coordinates.

The assumed time matters. Keep preparation at two seconds and require a full three seconds after each order. Earliest now gives 61 pairs while both other plans give 32. Increasing the assumed preparation can change the orders. Changing the observation window alone never changes them. Measure actual preparation before recommending timings.

Local one-line records are optional. The viewer reads up to twelve bounded, sequential earlier v3 and v4 traces if present. It reports range, headcount changes and movement summaries. The v3 march direction is an estimate. The v4 direction comes from the planned final leg. Recorded distance can include height. The motion check uses only horizontal coordinates. A recorded attack marker is not evidence of causation. No second unit is invented for those records.

## Rebuild offline

Run the main check from the project root using Node 22 or later and the matching Empire and DarthMod installation. It reads the installed pack indexes and requires the known main and patch copies of the two relevant single-player entries. Missing, changed or additional copies stop the build. No installed script is executed. A local historical scenario with a different roster needs a new review.

```powershell
node research/firing/support/check.cjs
python -B research/firing/support/verify.py
node research/firing/support/check-browser.cjs --preview
```

The first command is part of the shared offline suite. It tests independent straight-line crossing times, irregular approaches, rotations, reflections, late range flags, safety returns, interposed units, endpoints and altered future samples. It generates the private HTML viewer. Earlier recordings are optional and excluded from source control.

The second command is a separate cross-check with Python and Lupa’s Lua 5.1 runtime. The third uses an existing Playwright installation and headless Chrome. Set `CHROME_PATH` for a nonstandard executable. Omit `--preview` to skip writing private screenshots. The browser runs offline with audio muted.

### What gets built

The output stays in the ignored `local/coordination/support/<series>/` directory. Use the series printed by the latest successful check. Older folders are historical. A receipt binds the nine packs, paths, settings and hashes. Each is a complete alternative with **one** script entry. Any two packs in the series differ by one option byte. No XML, multiplayer scenario, stock script, unit row, texture, voice, executable, preference or save is included. No launcher, automation or queue entry selects them.

| Plan | Ordinary permission | With 86 m hold | Hold with early warning |
| --- | --- | --- | --- |
| Earliest | U | u | 1 |
| Fixed wait | S | s | 2 |
| Responsive | R | r | 3 |

The hold filenames include `HOLD_` or `FLEX_` to distinguish them even on case-insensitive disks. The packs replace the historical scenario script, so normal mission logic would be absent during a trial. Never stack alternatives, combine them with an earlier Brandywine override or stage XML. An actual test still needs controlled single-player isolation, an observed clean baseline, a bounded exit and verified cleanup. A reserve released to the AI may move. A script cleanup does not restore the original mission or a player’s previous commands.

The Lua adapter resolves the entire pinned roster, methods and controller identities before taking control. It suppresses duplicate deployments and re-entrant samples. On loss or routing of an active group, error or the 480th sample it tries to remove the timer, return muted permissions and release every acquired controller, continuing past individual failures. This is a limit of 480 callbacks. A stalled engine requires an external watchdog. The optional verifier checks every pack against the current source and then executes only freshly generated code with fake controllers. It compares Lua decisions with JavaScript and reads the resulting diagnostic messages through the same parser as the browser.

### Evidence needed from Empire

If the engine exposes the `SveaSupport` messages, choose one local log in the viewer. The parser checks the series, mode, deployment, sequential samples, range flags, decision reasons, orders and ending. A missing end or reported cleanup failure stays incomplete. Mixed runs and mismatched decisions fail. Limited numeric precision could cause a boundary mismatch. The optional engine clock is retained as a raw number. No conversion to seconds is assumed. A matching report can come from the test double and cannot establish provenance.

If a live comparison becomes available, verify both units’ actual headings and positions, the first range flag for each, whether B gets an earlier order, and side-on flashes before contact. Check the near and far ends of each unit. Compare fixed and responsive with the same hold setting, then use earliest for reference. A run where the two policies matched is a useful control. If no reliable command log appears, a film can still show what fired but cannot time the change from permission to discharge.
